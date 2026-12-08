/**
 * The `effect` option every mark and `layer` take (#1267): an `Effect`
 * strategy (`families/effect.ts`), a list of them applied in order, or a raw
 * CSS filter string. The node keeps it as the filter it draws with
 * (`GoFishNode._filter`), and `INTERNAL_lower` draws the node's whole
 * drawing in one group under it. A node with an effect is a bake boundary
 * (`coordinateTransforms/bake.ts`), so a `layer` with an effect is lowered
 * as one drawing too.
 *
 * Every strategy is drawn as SVG filter primitives, never as a CSS filter
 * function, which WebKit ignores on SVG elements (#1330). A list is one
 * chain of primitives inside one `<filter>`: each strategy reads the result
 * of the one before it, the first reads the drawing, and one strategy alone
 * is a list of one. The filter runs after layout, over a region of the
 * node's box grown by what its strategies reach past it (a shadow's
 * offset and blur, a wobble), so it never moves a box.
 */
import { Frontend, type DisplayList } from "gofish-ir";
import type { Effect } from "../families/effect";
import { kindValue } from "./strategyKind";
import type { GoFishNode } from "./_node";

/** What the `effect` option takes. */
export type EffectValue = Effect | readonly Effect[] | string;

/** The `effect` option, as every mark's and `layer`'s options hold it. */
export type WithEffect = { effect?: EffectValue };

/**
 * The filter a node draws with: a raw CSS value, or a chain of SVG
 * primitives with the pixels (`pad`) it reaches past the node's box. The
 * node's lowering makes it a display-list filter over its box
 * (`GoFishNode.filtered`).
 */
export type NodeFilter =
  | { kind: "css"; value: string }
  | { kind: "svg"; pad: number; primitives: DisplayList.FilterPrimitive[] };

/** How far past its box a node's drawing may ink before any effect: half a
 *  stroke and a pixel of antialiasing. */
const INK_PAD = 4;

/** One strategy's primitives, reading `input` and writing `out`, and how
 *  far it reaches past what it reads. Its inner results are named after
 *  `out`, so two stages never share a name. */
type Stage = { pad: number; primitives: DisplayList.FilterPrimitive[] };

const fe = (
  tag: string,
  attrs: Record<string, string | number>,
  children?: DisplayList.FilterPrimitive[]
): DisplayList.FilterPrimitive => ({
  tag,
  attrs,
  ...(children ? { children } : {}),
});

const merge = (out: string, ins: string[]) =>
  fe(
    "feMerge",
    { result: out },
    ins.map((i) => fe("feMergeNode", { in: i }))
  );

/** A matrix whose only output is alpha, read from the row `alpha`. */
const alphaFrom = (alpha: string) =>
  `0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  ${alpha}`;

/** The `feColorMatrix` values of CSS `grayscale(amount)`, as the Filter
 *  Effects spec defines it: each channel mixes toward the luminance, with
 *  the `[r, g, b]` weights, by `amount`. */
function grayscaleMatrix(amount: number): string {
  const [r, g, b] = [0.2126, 0.7152, 0.0722];
  const inv = 1 - amount;
  const rows = [
    [r + (1 - r) * inv, g - g * inv, b - b * inv, 0, 0],
    [r - r * inv, g + (1 - g) * inv, b - b * inv, 0, 0],
    [r - r * inv, g - g * inv, b + (1 - b) * inv, 0, 0],
    [0, 0, 0, 1, 0],
  ];
  return rows.map((row) => row.map((x) => +x.toFixed(6)).join(" ")).join(" ");
}

/** Where the threshold's level wanders over the figure: a slow noise of
 *  its own, the same on every render. */
const THRESHOLD_NOISE = { baseFrequency: 0.09, seed: 12 };

function stage(effect: Effect, input: string, out: string): Stage {
  const n = (s: string) => `${out}-${s}`;
  switch (effect.kind) {
    case "shadow": {
      const { x = 0, y = 2, blur = 4, color = "rgba(0, 0, 0, 0.35)" } = effect;
      // The input's coverage, blurred, moved, filled with the color, and
      // drawn under the input.
      return {
        pad: Math.max(Math.abs(x), Math.abs(y)) + 3 * blur,
        primitives: [
          fe("feGaussianBlur", {
            in: input,
            stdDeviation: blur,
            result: n("b"),
          }),
          fe("feOffset", { in: n("b"), dx: x, dy: y, result: n("o") }),
          fe("feFlood", { "flood-color": color, result: n("c") }),
          fe("feComposite", {
            in: n("c"),
            in2: n("o"),
            operator: "in",
            result: n("s"),
          }),
          merge(out, [n("s"), input]),
        ],
      };
    }
    case "blur":
      return {
        pad: 3 * effect.radius,
        primitives: [
          fe("feGaussianBlur", {
            in: input,
            stdDeviation: effect.radius,
            result: out,
          }),
        ],
      };
    case "roughen": {
      const { amount = 2, scale = 12, seed = 1 } = effect;
      // A pixel moves by `scale * (noise - 0.5)`, so twice `amount` moves
      // it `amount` at most.
      return {
        pad: amount,
        primitives: [
          fe("feTurbulence", {
            type: "fractalNoise",
            baseFrequency: +(1 / scale).toFixed(6),
            numOctaves: 2,
            seed,
            result: n("n"),
          }),
          fe("feDisplacementMap", {
            in: input,
            in2: n("n"),
            scale: 2 * amount,
            xChannelSelector: "R",
            yChannelSelector: "G",
            result: out,
          }),
        ],
      };
    }
    case "grain": {
      const { amount = 0.5, scale = 1.5, seed = 1 } = effect;
      // Black specks whose alpha is the noise's, kept inside the input's
      // coverage and drawn over it.
      return {
        pad: 0,
        primitives: [
          fe("feTurbulence", {
            type: "fractalNoise",
            baseFrequency: +(1 / scale).toFixed(6),
            numOctaves: 3,
            seed,
            result: n("n"),
          }),
          fe("feColorMatrix", {
            in: n("n"),
            type: "matrix",
            values: alphaFrom(`0 0 0 ${amount} ${-0.35 * amount}`),
            result: n("k"),
          }),
          fe("feComposite", {
            in: n("k"),
            in2: input,
            operator: "in",
            result: n("i"),
          }),
          merge(out, [input, n("i")]),
        ],
      };
    }
    case "threshold": {
      const { spread = 0.5, level = 0.4, jitter = 0.08 } = effect;
      return {
        pad: 3 * spread,
        primitives: [
          // Ink coverage: the input over white paper, whose darkness is how
          // dark times how opaque the input is. A white bar is paper.
          fe("feFlood", { "flood-color": "white", result: n("p") }),
          merge(n("w"), [n("p"), input]),
          fe("feColorMatrix", {
            in: n("w"),
            type: "matrix",
            values: alphaFrom("-0.2126 -0.7152 -0.0722 0 1"),
            result: n("k"),
          }),
          // Spread it, and move the cut by a slow noise.
          fe("feGaussianBlur", {
            in: n("k"),
            stdDeviation: spread,
            result: n("s"),
          }),
          fe("feTurbulence", {
            type: "fractalNoise",
            ...THRESHOLD_NOISE,
            numOctaves: 1,
            result: n("n"),
          }),
          fe("feColorMatrix", {
            in: n("n"),
            type: "matrix",
            values: alphaFrom("1 0 0 0 0"),
            result: n("j"),
          }),
          // Coverage + jitter * (noise - 1/2), shifted so the cut at 1/2
          // falls at `level`.
          fe("feComposite", {
            in: n("s"),
            in2: n("j"),
            operator: "arithmetic",
            k2: 1,
            k3: jitter,
            k4: +(0.5 - level - jitter / 2).toFixed(6),
            result: n("c"),
          }),
          fe("feComponentTransfer", { in: n("c"), result: n("i") }, [
            fe("feFuncA", { type: "discrete", tableValues: "0 1" }),
          ]),
          // Black ink on white paper.
          fe("feFlood", { "flood-color": "black", result: n("b") }),
          fe("feComposite", {
            in: n("b"),
            in2: n("i"),
            operator: "in",
            result: n("ink"),
          }),
          merge(out, [n("p"), n("ink")]),
        ],
      };
    }
    case "grayscale":
      return {
        pad: 0,
        primitives: [
          fe("feColorMatrix", {
            in: input,
            type: "matrix",
            values: grayscaleMatrix(effect.amount ?? 1),
            result: out,
          }),
        ],
      };
    case "luminanceToAlpha":
      return {
        pad: 0,
        primitives: [
          fe("feColorMatrix", {
            in: input,
            type: "luminanceToAlpha",
            result: out,
          }),
        ],
      };
  }
}

/** The filter an `effect` option draws with, checked once per spec:
 *  undefined when none is given. A raw string stays CSS; a strategy, or a
 *  list of them, is one chain of SVG primitives. */
export function displayFilter(
  value: EffectValue | undefined,
  where: string
): NodeFilter | undefined {
  if (value === undefined) return undefined;
  if (typeof value === "string") return { kind: "css", value };
  const effects = (Array.isArray(value) ? value : [value]).map(
    (v) => kindValue(v) as Effect
  );
  if (effects.length === 0)
    throw new Error(`[gofish] ${where}: an effect list needs an effect`);
  let input = "SourceGraphic";
  let pad = INK_PAD;
  const primitives: DisplayList.FilterPrimitive[] = [];
  effects.forEach((effect, i) => {
    Frontend.checkStrategy("Effect", effect, where);
    const out = `e${i}`;
    const s = stage(effect, input, out);
    pad += s.pad;
    primitives.push(...s.primitives);
    input = out;
  });
  return { kind: "svg", pad, primitives };
}

/** The display-list filter `filter` draws with over `box`, a node's box in
 *  page pixels: an `svg` chain runs over the box grown by its pad. */
export function filterOver(
  filter: NodeFilter,
  box: { x: number; y: number; w: number; h: number }
): DisplayList.DisplayFilter {
  if (filter.kind === "css") return filter;
  const { pad } = filter;
  return {
    kind: "svg",
    region: {
      x: box.x - pad,
      y: box.y - pad,
      w: box.w + 2 * pad,
      h: box.h + 2 * pad,
    },
    primitives: filter.primitives,
  };
}

/** Give `node` a filter made by {@link displayFilter}; `undefined` leaves
 *  it. */
export function applyFilter<N extends GoFishNode>(
  node: N,
  filter: NodeFilter | undefined
): N {
  if (filter !== undefined) node._filter = filter;
  return node;
}
