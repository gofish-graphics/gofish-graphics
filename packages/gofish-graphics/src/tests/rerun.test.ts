/**
 * Re-runs of a live chart (`interaction/steps.ts`): a run draws what a fresh
 * chart at the same input does, whatever it kept from the run before, and it
 * does again only the steps whose inputs changed. The DOM draws nothing on a
 * canvas, so a context that records what is drawn on it stands in.
 *
 * Run: `pnpm build && node --conditions browser --import tsx
 * src/tests/rerun.test.ts` (wired as `pnpm test:rerun`).
 */
import { settle } from "./interactionDomSetup";
// @ts-ignore -- dist may not exist at typecheck time; the test script builds first.
import * as GoFish from "../../dist/index.js";
import { currentRun, step, Steps } from "../interaction/steps";
import { check, report, seeded } from "./testHelpers";

const {
  chart,
  circle,
  rect,
  line,
  blank,
  text,
  scatter,
  spread,
  group,
  partition,
  derive,
  filter,
  layer,
  field,
  datum,
  firstFit,
  selectAll,
  signal,
  live,
  time,
  typed,
  gofish,
  Binning,
  Coord,
  Animation,
} = GoFish as any;

/* -------------------------------- the DOM -------------------------------- */

/** How wide a letter is, which a font that loads changes. */
let letter = 6;
/** What is drawn on each canvas, as text. */
const drawnOn = new WeakMap<object, string[]>();
/** The last drawing on `canvas`, which starts with its scale. */
const drawingOn = (canvas: object): string => {
  const calls = drawnOn.get(canvas) ?? [];
  return calls
    .slice(calls.findLastIndex((c) => c.startsWith("scale")))
    .join("\n");
};
const Canvas = Object.getPrototypeOf(document.createElement("canvas"));
Canvas.getContext = function (this: HTMLCanvasElement) {
  let calls = drawnOn.get(this);
  if (calls === undefined) drawnOn.set(this, (calls = []));
  const to = calls;
  return new Proxy({} as any, {
    get: (own, name) =>
      name in own
        ? own[name]
        : name === "measureText"
          ? (s: string) => ({
              width: letter * s.length,
              fontBoundingBoxAscent: 8,
              fontBoundingBoxDescent: 2,
            })
          : name === "isPointInPath" || name === "isPointInStroke"
            ? () => true
            : (...given: unknown[]) =>
                void to.push(`${String(name)}(${given})`),
    set: (own, name, v) => {
      own[name] = v;
      to.push(`${String(name)}=${v}`);
      return true;
    },
  });
};
(globalThis as any).Path2D = class {
  constructor(readonly d: string) {}
  toString() {
    return this.d;
  }
};

const freshEl = (): HTMLElement => {
  const el = document.createElement("div");
  document.body.appendChild(el);
  return el;
};
const stateOf = (el: Element) => (el as any).__gofishState;

/** `s` with its ids numbered in the order they come, and its numbers to 6
 *  decimals. */
const normalized = (s: string): string => {
  const ids = new Map<string, number>();
  return s
    .replace(/node-\d+|gf-?[a-z]*-?\d+/g, (id) => {
      if (!ids.has(id)) ids.set(id, ids.size);
      return `#${ids.get(id)}`;
    })
    .replace(/-?\d+\.\d+(e-?\d+)?/g, (v) => String(+Number(v).toFixed(6)));
};

/** Every layer of the chart in `el`, bottom to top, as text. */
const picture = (el: Element): string => {
  const { root } = stateOf(el).painted;
  const layers =
    root.tagName.toLowerCase() === "svg" ? [root] : [...root.children];
  return normalized(
    `${el.children.length} ${root.getAttribute("style")}\n` +
      layers
        .map((l: Element) =>
          l.tagName.toLowerCase() === "canvas"
            ? `${l.outerHTML}\n${drawingOn(l)}`
            : l.outerHTML
        )
        .join("\n---\n")
  );
};

/** What a pointer over each thing drawn is over: the datum of every element
 *  with an id, and of rows of every canvas. */
const datums = (el: Element): string => {
  const { painted, runtime } = stateOf(el);
  const at = (id: string) => runtime.placed(id)?.item.datum;
  const ids = [...painted.root.querySelectorAll("[data-gf-id]")].map((e) =>
    e.getAttribute("data-gf-id")
  );
  for (const drawings of painted.canvases.values())
    for (const { item } of drawings)
      if (item.kind === "rows" || item.kind === "labels")
        for (let i = 0; i < item.rows.length; i += 97)
          ids.push(`${item.id}/${item.rows[i]}`);
      else ids.push(item.id);
  return JSON.stringify(
    ids.map((id) => at(id) ?? null),
    (_, v) => (v instanceof GoFish.GoFishRef ? v.datum : v)
  );
};

// What a layout warns of is not checked here.
console.warn = console.info = () => {};

/* ------------------------------- the data -------------------------------- */

type Row = { id: number; k: string; x: number; y: number; v: number };
const random = seeded(5);
const cloud = (n: number): Row[] =>
  Array.from({ length: n }, (_, id) => {
    const k = "abc"[id % 3];
    // Group c lies past the others on x.
    const x = random() * 10 + (k === "c" ? 12 : k === "b" ? 5 : 0);
    return { id, k, x, y: random() * 50, v: 1 + (id % 5) };
  });
const some = cloud(60);
const many = cloud(5200);

/* ------------------------------ the charts ------------------------------- */

const at = () => scatter({ x: "x", y: "y" });
const bins = () => partition({ by: field("x").bin(Binning.step(2)), dir: "x" });
/** The rows `keep` keeps. A `derive` makes a table of its own, whose x values
 *  reach as far as its rows do; a `filter`'s reach as far as its input's. */
const only = (keep: (r: Row) => boolean) =>
  derive((d: Row[]) => d.filter(keep));
/** Dots, and the histogram of the rows `keep` keeps, on one x axis. */
const linked = (
  d: Row[],
  keep: (r: Row) => boolean,
  dots = d,
  kept: (keep: (r: Row) => boolean) => any = filter
) =>
  spread({ dir: "y", spacing: 24, alignment: "baseline" }, [
    chart(dots, { axes: { x: { title: false }, y: true } })
      .flow(at())
      .mark(circle({ r: 1, fill: "k", opacity: 0.25 }).tooltip()),
    chart(d, { h: 70, axes: false })
      .flow(kept(keep), bins())
      .mark(rect({ h: field("x").count(), fill: "k" })),
  ]);

/** What every run of a component has, as the constants of its file are, so the
 *  rows its mark holds are kept from run to run. */
const PLACED = chart(some).flow(at());
const DOTS = circle({ r: 2, fill: "k" });
/** The id of a dot in the middle, whose label is in the plot at any option, so
 *  the dots stay where they are. */
const MIDDLE = (d: Row[]) =>
  Math.abs(d[0].x - 10) < 5 && Math.abs(d[0].y - 25) < 15
    ? `${d[0].id}`
    : undefined;
/** `PLACED` dots with labels whose options are read from the input. */
const labeled = (options: (v: any) => object) => (input: () => any) =>
  PLACED.mark(DOTS.label(MIDDLE, options(input())));

type Spec = {
  /** The chart that reads its input with `input`. */
  spec: (input: () => any) => any;
  values: any[];
  options?: object;
  /** Whether the spec reads the input as it is written, as a component does. */
  component?: true;
};
const groups = ["a", "b", "c", "b", "b", "a"];

const specs: Record<string, Spec> = {
  "a linked histogram": {
    spec: (input) => linked(some, (r) => r.k === input()),
    values: groups,
  },
  "a linked histogram, on canvases": {
    spec: (input) => linked(many, (r) => r.k === input()),
    values: groups,
  },
  "the histogram extends the axis and brings a color": {
    spec: (input) =>
      linked(
        many,
        (r) => r.k === input(),
        many.filter((r) => r.k === "a"),
        only
      ),
    values: groups,
  },
  "the histogram comes first, and orders the colors": {
    spec: (input) =>
      spread({ dir: "y", spacing: 24, alignment: "baseline" }, [
        chart(many, { h: 70, axes: false })
          .flow(
            filter((r: Row) => r.k === input()),
            bins()
          )
          .mark(rect({ h: field("x").count(), fill: "k" })),
        chart(many)
          .flow(at())
          .mark(circle({ r: 1, fill: "k" })),
      ]),
    values: groups,
  },
  "a chart whose size changes": {
    spec: (input) =>
      layer([
        chart(many, { w: 300, h: 200 })
          .flow(at())
          .mark(circle({ r: 1, fill: "k" })),
        rect({ w: input(), h: 20, fill: "red" }),
      ]),
    values: [10, 900, 900, 10],
    options: { w: undefined, h: undefined },
    component: true,
  },
  "a function mark that reads the input": {
    spec: (input) =>
      chart(some)
        .flow(spread({ by: "k", dir: "x" }))
        .mark((d: Row[]) =>
          rect({ h: "v", fill: d[0].k === input() ? "red" : "gray" })
        ),
    values: groups,
  },
  "a function mark of charts": {
    spec: (input) =>
      chart(some)
        .flow(spread({ by: "k", dir: "x" }))
        .mark((d: Row[]) =>
          chart(d)
            .flow(at())
            .mark(circle({ r: d[0].k === input() ? 4 : 2 }))
        ),
    values: groups,
  },
  "a fill that reads the input, over many rows": {
    spec: (input) =>
      chart(many)
        .flow(at())
        .mark(
          circle({
            r: 2,
            fill: (r: Row) => (r.k === input() ? "red" : "gray"),
          })
        ),
    values: groups,
  },
  "a map in a field that reads the input": {
    spec: (input) =>
      chart(some)
        .flow(
          scatter({ x: "x", y: field("y").map((y: number) => y * input()) })
        )
        .mark(
          circle({ r: 2, fill: "k" }).label(
            field("v").map((v: number) => v * input())
          )
        ),
    values: [1, 2, 2, 3, 1],
  },
  "a slider that filters the dots": {
    spec: (input) =>
      chart(many)
        .flow(
          filter((r: Row) => r.id < input()),
          at()
        )
        .mark(circle({ r: 1.5, fill: "k" }).tooltip()),
    values: [5200, 5100, 20, 0, 5100, 5200],
  },
  "a derive that reads the input, and sorts": {
    spec: (input) =>
      chart(some)
        .flow(
          derive((d: Row[]) =>
            d.toSorted((a, b) => (input() ? a.x - b.x : b.y - a.y))
          ),
          spread({ dir: "x" })
        )
        .mark(rect({ h: "v", fill: "k" })),
    values: [true, false, false, true],
  },
  "an async derive before one that reads the input": {
    spec: (input) =>
      chart(some)
        .flow(
          derive(async (d: Row[]) => {
            await settle(1);
            return d.map((r) => ({ ...r, x: r.x + 1 }));
          }),
          filter((r: Row) => r.k === input()),
          at()
        )
        .mark(circle({ r: 2, fill: "k" })),
    values: groups,
  },
  "typed rows": {
    spec: (input) =>
      chart(
        typed(
          some.map((r) => ({ ...r, day: `2026-01-${10 + (r.id % 9)}` })),
          { values: { day: GoFish.Unit.time() } }
        )
      )
        .flow(
          filter((r: any) => r.k !== input()),
          scatter({ x: "day", y: "y" })
        )
        .mark(circle({ r: 2, fill: "k" })),
    values: groups,
  },
  "charts in cells": {
    spec: (input) =>
      chart(many)
        .flow(spread({ by: "k", dir: "x", spacing: 8 }), at())
        .mark(circle({ r: input(), fill: "k" })),
    values: [1, 2, 2, 1],
    component: true,
  },
  "charts in cells, beside one that changes": {
    spec: (input) =>
      layer([
        chart(many)
          .flow(spread({ by: "k", dir: "x", spacing: 8 }), at())
          .mark(circle({ r: "v", fill: "k" }).name("dots")),
        chart(some)
          .flow(
            filter((r: Row) => r.k === input()),
            spread({ by: "k", dir: "x", spacing: 8 }),
            at()
          )
          .mark(circle({ r: 5, stroke: "k", fill: "none" })),
      ]),
    values: groups,
  },
  polar: {
    spec: (input) =>
      layer({ coord: Coord.polar() }, [
        chart(many)
          .flow(at())
          .mark(circle({ r: 1, fill: "k" })),
        chart(some)
          .flow(
            filter((r: Row) => r.k === input()),
            at()
          )
          .mark(circle({ r: 4, fill: "k" })),
      ]),
    values: groups,
  },
  "a map with rows past its frame": {
    spec: (input) =>
      layer(
        { coord: Coord.geo("equalEarth", { lon: [0, 15], lat: [0, 30] }) },
        [
          chart(many)
            .flow(at())
            .mark(circle({ r: 1, fill: "k" })),
          chart(some)
            .flow(
              filter((r: Row) => r.k === input()),
              at()
            )
            .mark(circle({ r: 4, fill: "k" })),
        ]
      ),
    values: groups,
  },
  "a line through many rows": {
    spec: (input) =>
      layer([
        chart(many)
          .flow(scatter({ x: "id", y: "y" }))
          .mark(blank())
          .layer(line({ stroke: "gray" })),
        chart(some)
          .flow(
            filter((r: Row) => r.k === input()),
            scatter({ x: "id", y: "y" })
          )
          .mark(circle({ r: 3, fill: "k" })),
      ]),
    values: groups,
  },
  "names, labels, orders and hidden rows": {
    spec: (input) =>
      layer([
        chart(some)
          .flow(at())
          .mark(
            circle({ r: 3, fill: "k" })
              .name("dots")
              .label("id")
              .zOrder((d: Row[]) => d[0].v)
              .hidden((d: Row[]) => d[0].k === "c")
          ),
        chart(selectAll("dots"))
          .flow(
            filter((r: any) => r.datum[0].k === input()),
            group({ by: "k" })
          )
          .mark(line()),
      ]),
    values: groups,
  },
  "labels of many rows, by the chooser and beside their marks": {
    spec: (input) =>
      layer([
        chart(many)
          .flow(at())
          .mark(
            circle({ r: 2, fill: "k" })
              .label("id")
              .label("k", { placement: "outset-right" })
          ),
        chart(some)
          .flow(
            filter((r: Row) => r.k === input()),
            at()
          )
          .mark(circle({ r: 5, stroke: "k", fill: "none" })),
      ]),
    values: groups,
  },
  "labels drawn on a canvas": {
    spec: (input) =>
      layer([
        chart(many)
          .flow(at())
          .mark(circle({ r: 2, fill: "k" }).label("id")),
        chart(some)
          .flow(
            filter((r: Row) => r.k === input()),
            at()
          )
          .mark(circle({ r: 5, stroke: "k", fill: "none" })),
      ]),
    values: groups,
  },
  "text marks": {
    spec: (input) =>
      layer([
        chart(many)
          .flow(at())
          .mark(text({ text: "id", fill: "k" }).name("words")),
        chart(some)
          .flow(
            filter((r: Row) => r.k === input()),
            at()
          )
          .mark(circle({ r: 5, stroke: "k", fill: "none" })),
      ]),
    values: groups,
  },
  "text marks whose texts read the input": {
    spec: (input) =>
      chart(many.slice(0, 400))
        .flow(at())
        .mark(
          text({
            text: (r: Row) => (r.k === input() ? `row ${r.id}` : r.k),
            textAnchor: "middle",
          })
        ),
    values: groups,
  },
  "text marks whose angle, anchor and font read the input": {
    spec: (input) =>
      PLACED.mark(
        text({
          text: "id",
          rotate: input() * 10,
          textAnchor: input() > 2 ? "end" : "start",
          font: { size: 8 + input() },
        })
      ),
    values: [0, 4, 4, 1],
    component: true,
  },
  "sizes that are missing in the rows the input names": {
    spec: (input) =>
      chart(many.slice(0, 400))
        .flow(at())
        .mark(
          circle({
            r: (r: Row) => (r.k === input() ? null : 2) as number,
            fill: "k",
          }).tooltip()
        ),
    values: groups,
  },
  "marks with a missing size, beside a filter that reads the input": {
    spec: (input) =>
      layer([
        chart(many.map((r) => ({ ...r, s: r.id % 7 === 3 ? null : r.y })))
          .flow(at())
          .mark(circle({ r: "s", fill: "k" }).label(MIDDLE)),
        chart(some)
          .flow(
            filter((r: Row) => r.k === input()),
            at()
          )
          .mark(circle({ r: 5, stroke: "k", fill: "none" })),
      ]),
    values: groups,
  },
  "labels whose marks and texts read the input": {
    spec: (input) =>
      chart(many.slice(0, 400))
        .flow(at())
        .mark(
          circle({ r: (r: Row) => (r.k === input() ? 6 : 2), fill: "k" }).label(
            (d: Row[]) => (d[0].k === input() ? `row ${d[0].id}` : undefined)
          )
        ),
    values: groups,
  },
  "labels whose texts read the input, beside a filter that does": {
    spec: (input) =>
      layer([
        chart(some)
          .flow(at())
          .mark(
            circle({ r: 2, fill: "k" }).label((d: Row[]) =>
              d[0].k === input() ? `row ${d[0].id}` : undefined
            )
          ),
        chart(some)
          .flow(
            filter((r: Row) => r.k === input()),
            at()
          )
          .mark(circle({ r: 5, stroke: "k", fill: "none" })),
      ]),
    values: groups,
  },
  "labels whose offset reads the input": {
    spec: labeled((offset) => ({ placement: "inset-top", offset })),
    values: [6, 20, 20, 6],
    component: true,
  },
  "labels whose placement reads the input": {
    spec: labeled((placement) => ({ placement })),
    values: ["outset-top", "center", "inset-bottom", "outset-right"],
    component: true,
  },
  "labels whose angle reads the input": {
    spec: labeled((rotate) => ({ placement: "outset-left", rotate })),
    values: [0, 40, 40, 90],
    component: true,
  },
  "labels whose padding reads the input": {
    spec: labeled((padding) => ({
      placement: "outset-left",
      background: { padding },
    })),
    values: [1, 8, 8, 0],
    component: true,
  },
  "one mark and one list twice": {
    spec: (input) => {
      const dot = circle({ r: 2, fill: "k" });
      const place = at();
      const one = chart(many).flow(place).mark(dot);
      return spread({ dir: "x", spacing: 10 }, [
        one,
        one,
        chart(some)
          .flow(
            filter((r: Row) => r.k === input()),
            place
          )
          .mark(dot),
      ]);
    },
    values: groups,
  },
  "a choice of labels": {
    spec: (input) =>
      layer([
        chart(
          some,
          firstFit([
            { w: 60, axes: { x: { label: { angle: "auto" } } } },
            { w: 200, axes: { x: { label: { angle: "auto" } } } },
          ])
        )
          .flow(
            derive((d: Row[]) =>
              d.map((r) => ({ ...r, k: r.k.repeat(input()) }))
            ),
            spread({ by: "k", dir: "x" })
          )
          .mark(rect({ h: "v" })),
      ]),
    values: [1, 30, 30, 2],
  },
  "a time.sequence": {
    spec: (input) =>
      chart(some)
        .flow(
          filter((r: Row) => r.k !== input()),
          time.sequence({ by: "v", playing: false, at: 3 }),
          at()
        )
        .mark(circle({ r: 3, fill: "k" })),
    values: groups,
  },
  "marks that enter": {
    spec: (input) =>
      chart(some)
        .flow(
          filter((r: Row) => r.k !== input()),
          at()
        )
        .mark(
          circle({ r: 3, fill: "k" }).transition({ enter: Animation.fadeIn() })
        ),
    values: groups,
    options: { playing: false, at: 100000 },
    // Marks enter only on the first render. Until then their opacity is live,
    // so a fresh chart draws them in an svg, and a run after it on a canvas.
    renderers: [undefined, "svg"],
  },
  "a live channel beside a read": {
    spec: (input) =>
      layer([
        chart(many)
          .flow(at())
          .mark(circle({ r: 1, fill: "k" })),
        chart(some)
          .flow(
            filter((r: Row) => r.k === input()),
            at()
          )
          .mark(
            circle({
              r: 3,
              fill: live((d: Row[]) => (d[0].k === input() ? "red" : "blue")),
            })
          ),
      ]),
    values: groups,
  },
};

console.log("# a re-run draws what a fresh chart does");
for (const [
  name,
  {
    spec,
    values,
    options = {},
    component,
    renderers = [undefined, "canvas", "svg"],
  },
] of Object.entries(specs))
  for (const renderer of renderers) {
    const given = { w: 300, h: 300, renderer, ...options };
    const input = signal(values[0]);
    const drawn = async (value: () => any) => {
      const el = freshEl();
      const view = component
        ? await gofish(el, given, () => spec(value))
        : await spec(value).render(el, given);
      await settle();
      return { el, view };
    };
    const { el, view } = await drawn(input);
    const wrong: unknown[] = [];
    for (const value of values) {
      input.set(value);
      await settle(20);
      // Read as an input too, so the chart is a live one.
      const other = signal(value);
      const { el: fresh, view: once } = await drawn(other);
      const [a, b] = [picture(el), picture(fresh)];
      if (a !== b) {
        const i = [...a].findIndex((c, i) => c !== b[i]);
        wrong.push([value, a.slice(i - 80, i + 120), b.slice(i - 80, i + 120)]);
      }
      if (datums(el) !== datums(fresh)) wrong.push([value, "datums"]);
      once.unmount();
      fresh.remove();
    }
    check(`${name} (${renderer ?? "by size"})`, wrong.length === 0, wrong[0]);
    view.unmount();
    el.remove();
  }

/* ---------------------------- a font that loads --------------------------- */

console.log("# a run after a font loaded measures the texts again");
{
  const words = { text: "id", textAnchor: "middle" } as const;
  const marks: Record<string, any> = {
    "text marks": text(words),
    labels: circle({ r: 2 }).label("id", { placement: "outset-right" }),
  };
  const fonts = Object.assign(new EventTarget(), {
    status: "loaded",
    ready: Promise.resolve(),
  });
  (document as any).fonts = fonts;
  for (const [name, mark] of Object.entries(marks)) {
    const input = signal("a");
    const spec = (value: () => string) =>
      layer([
        chart(some).flow(at()).mark(mark),
        chart(some)
          .flow(
            filter((r: Row) => r.k === value()),
            at()
          )
          .mark(circle({ r: 5, stroke: "k", fill: "none" })),
      ]);
    const drawn = async (value: () => string) => {
      const el = freshEl();
      const view = await spec(value).render(el, { w: 300, h: 300 });
      await settle();
      return { el, view };
    };
    const { el, view } = await drawn(input);
    const wrong: unknown[] = [];
    // A run while the font is on its way, and one once it is there.
    for (const [value, status, width] of [
      ["b", "loading", 6],
      ["c", "loaded", 9],
    ] as const) {
      if (status === "loading") fonts.ready = Promise.resolve();
      fonts.status = status;
      letter = width;
      input.set(value);
      await settle(20);
      const { el: fresh, view: once } = await drawn(signal(value));
      if (picture(el) !== picture(fresh)) wrong.push(status);
      once.unmount();
      fresh.remove();
    }
    check(name, wrong.length === 0, wrong);
    letter = 6;
    view.unmount();
    el.remove();
  }
  delete (document as any).fonts;
}

/* ------------------------------ what is kept ----------------------------- */

console.log("# what is kept");
{
  const input = signal("a");
  const calls = { fill: 0, by: 0, filter: 0, derive: 0, reads: 0 };
  const spec = spread({ dir: "y", spacing: 24, alignment: "baseline" }, [
    chart(many)
      .flow(
        derive((d: Row[]) => (calls.derive++, d)),
        filter(() => (calls.filter++, true)),
        scatter({ by: (r: Row) => (calls.by++, r.id), x: "x", y: "y" })
      )
      .mark(circle({ r: 1, fill: (r: Row) => (calls.fill++, r.k) })),
    chart(many, { h: 70, axes: false })
      .flow(
        filter((r: Row) => (calls.reads++, r.k === input())),
        bins()
      )
      .mark(rect({ h: field("x").count(), fill: "gray" })),
  ]);
  const el = freshEl();
  const view = await spec.render(el, { w: 300, h: 300 });
  await settle();
  const canvases = () => [...el.querySelectorAll("canvas")];
  const [canvas] = canvases();
  const first = { ...calls };
  const ops = drawnOn.get(canvas)!.length;
  const svg = el.querySelector("svg");
  input.set("b");
  await settle();
  check("one canvas", canvases().length === 1);
  check("the same canvas element", canvases()[0] === canvas);
  check("not drawn on again", drawnOn.get(canvas)!.length === ops);
  check("the same svg element", el.querySelector("svg") === svg);
  check(
    "the functions that read an input ran again",
    calls.reads === 2 * first.reads,
    calls
  );
  check(
    "the ones that read none did not",
    [calls.fill, calls.by, calls.filter, calls.derive].join() ===
      [first.fill, first.by, first.filter, first.derive].join() &&
      calls.fill > 0,
    [first, calls]
  );
  const { steps } = stateOf(el).runtime;
  const size = () =>
    [...steps.now.values()].reduce((n: number, l: any) => n + l.length, 0);
  const n = size();
  for (const k of ["a", "c", "b", "a"]) {
    input.set(k);
    await settle();
  }
  check(
    "only the last run's results are kept",
    size() === n && steps.last.size === 0,
    [n, size()]
  );
  view.unmount();
  check(
    "none after the chart is unmounted",
    size() === 0 && steps.last.size === 0
  );
}
{
  // Another chart of the same spec keeps results of its own.
  const input = signal("a");
  const spec = linked(many, (r) => r.k === input());
  const [one, two] = [freshEl(), freshEl()];
  const view = await spec.render(one, { w: 300, h: 300 });
  await spec.render(two, { w: 500, h: 200 });
  await settle();
  const canvasOf = (el: Element) => el.querySelector("canvas");
  const before = [canvasOf(one), canvasOf(two)];
  input.set("b");
  await settle();
  const alone = freshEl();
  await linked(many, (r) => r.k === input()).render(alone, { w: 500, h: 200 });
  await settle();
  check(
    "two charts of one spec: each keeps its canvas",
    canvasOf(one) === before[0] && canvasOf(two) === before[1]
  );
  check(
    "two charts of one spec: each its own picture",
    picture(two) === picture(alone) && picture(one) !== picture(two)
  );
  view.unmount();
  input.set("c");
  await settle();
  check(
    "one unmounted: the other runs on",
    stateOf(one) === undefined && canvasOf(two) === before[1]
  );
}
{
  // The scatter's axis grows: its canvas is another.
  const input = signal("a");
  const spec = linked(
    many,
    (r) => r.k === input(),
    many.filter((r) => r.k === "a"),
    only
  );
  const el = freshEl();
  // Under 5,000 dots, so ask for canvases.
  await spec.render(el, { w: 300, h: 300, renderer: "canvas" });
  await settle();
  const before = el.querySelector("canvas");
  input.set("c");
  await settle();
  check(
    "a longer axis draws the dots again",
    el.querySelector("canvas") !== before
  );
}

/* ------------------------------- the edges ------------------------------- */

console.log("# errors, overlaps and unmounting");
{
  const input = signal("a");
  const errors: unknown[] = [];
  const caught = (e: unknown) => void errors.push(e);
  process.on("unhandledRejection", caught);
  const spec = (value: () => string) =>
    linked(many, (r) => {
      if (value() === "error") throw new Error("no");
      return r.k === value();
    });
  const el = freshEl();
  await spec(input).render(el, { w: 300, h: 300 });
  await settle();
  const before = picture(el);
  input.set("error");
  await settle();
  check("an error in a run is reported", errors.length === 1, errors.length);
  check("the last picture stays", picture(el) === before);
  input.set("c");
  await settle();
  const fresh = freshEl();
  await spec(() => "c").render(fresh, { w: 300, h: 300 });
  await settle();
  check("the next run draws", picture(el) === picture(fresh));
  process.off("unhandledRejection", caught);
}
{
  // Writes while a slow run goes on: the last one is drawn.
  const input = signal("a");
  const spec = (value: () => string) =>
    chart(some)
      .flow(
        filter((r: Row) => r.k === value()),
        derive(async (d: Row[]) => {
          await settle(3);
          return d;
        }),
        at()
      )
      .mark(circle({ r: 2, fill: "k" }));
  const el = freshEl();
  const view = await spec(input).render(el, { w: 200, h: 200 });
  for (const k of ["b", "c", "a", "b"]) {
    input.set(k);
    await settle(2);
  }
  await settle(30);
  const fresh = freshEl();
  await spec(signal("b")).render(fresh, { w: 200, h: 200 });
  await settle();
  check(
    "writes during a run: the last is drawn",
    picture(el) === picture(fresh)
  );
  input.set("c");
  await settle(1);
  view.unmount();
  await settle(20);
  check("unmounted during a run: nothing is drawn", el.childNodes.length === 0);
}
{
  // The container's own content, and another chart taking over.
  const el = freshEl();
  el.innerHTML = "<p>Title</p>";
  const input = signal("a");
  const view = await linked(some, (r) => r.k === input()).render(el, {});
  await settle();
  check(
    "what the container held stays",
    el.querySelector("p") !== null && el.querySelectorAll("svg").length === 1
  );
  input.set("b");
  await rectChart().render(el, {});
  await settle(20);
  check(
    "another chart takes over",
    el.querySelectorAll("svg").length === 1 &&
      el.querySelectorAll("ellipse").length === 0,
    el.innerHTML.slice(0, 200)
  );
  view.unmount();
  check("the old view does not unmount it", el.querySelector("svg") !== null);
}
function rectChart() {
  return chart(some.slice(0, 3), { axes: false })
    .flow(spread({ dir: "x" }))
    .mark(rect({ h: "v" }));
}

/* ------------------------------- the steps ------------------------------- */

console.log("# steps");
{
  const steps = new Steps();
  const of = {};
  let done = 0;
  const run = (given: unknown[], result: unknown = [], reads = false) =>
    steps.run(of, "s", given, () => {
      done++;
      if (reads) steps.read();
      return result;
    });
  steps.begin();
  const [a, b] = [run([1, { w: [2] }]), run([1, { w: [2] }])];
  check("each time a step is met has its own result", a !== b && done === 2);
  steps.begin();
  check(
    "given the same, in order",
    run([1, { w: [2] }]) === a && run([1, { w: [2] }]) === b && done === 2
  );
  steps.begin();
  check("given another", run([1, { w: [3] }]) !== a && done === 3);
  steps.begin();
  check(
    "a result not used in a run is gone",
    run([1, { w: [2] }]) !== a && done === 4
  );
  const list = [1];
  steps.begin();
  run([list]);
  steps.begin();
  const count = done;
  run([[1]]);
  check("a list is the same only as itself", done === count + 1);
  steps.begin();
  const kept = run([5], new Uint32Array([1, 2]), true);
  steps.begin();
  const again = run([5], new Uint32Array([1, 2]), true);
  check(
    "a step that read an input is done again, and an equal result is the last one",
    again === kept && done === count + 3
  );
  steps.begin();
  check("another is not", run([5], new Uint32Array([1, 3]), true) !== kept);
  steps.begin();
  const none = () => steps.run(of, "n", [], () => void done++);
  none();
  steps.begin();
  const before = done;
  none();
  check("no result is a result", done === before);
  check(
    "a render that keeps nothing does it",
    step(undefined, of, "s", [], () => 7) === 7
  );
  const failing = () =>
    steps.run(
      of,
      "p",
      [],
      () => (done++, Promise.reject(new Error("offline")))
    );
  steps.begin();
  await failing().catch(() => {});
  steps.begin();
  const failed = done;
  await failing().catch(() => {});
  check("a failure is tried again", done === failed + 1);
  const now = currentRun();
  steps.begin();
  check("runs are counted", currentRun() === now + 1);
}

console.log("# a chart unmounted while it runs");
for (const failing of [false, true]) {
  const name = failing ? "a run that fails" : "a run";
  const input = signal(10);
  const el = freshEl();
  let runs = 0;
  let resume = () => {};
  const view = await chart(some, { w: 200, h: 200 })
    .flow(
      derive(async (d: Row[]) => {
        const n = input();
        if (runs++ > 0) await new Promise<void>((r) => (resume = r));
        return d.filter((r) => r.id < n);
      }),
      // What a run does after it waited.
      filter((r: Row) => {
        if (failing && runs > 1) throw new Error("offline");
        return r.id < input();
      }),
      at()
    )
    .mark(circle({ r: 2 }).tooltip())
    .render(el, {});
  await settle();
  const state = stateOf(el);
  const { runtime } = state;
  const read = runtime.inputs.find((i: any) => i.specReaders.length > 0);
  const readers = () =>
    read.specReaders.reduce((n: number, s: Set<unknown>) => n + s.size, 0);
  check(`${name}: the input knows its reader`, readers() === 1);
  // A failed run is an unhandled rejection of the scheduler, as on main.
  const ignore = () => {};
  process.on("unhandledRejection", ignore);
  input.set(20);
  await settle();
  check(`${name}: it waits`, runs === 2, runs);
  view.unmount();
  resume();
  await settle();
  process.off("unhandledRejection", ignore);
  check(
    `${name}: nothing of it is kept`,
    runtime.steps.now.size === 0 &&
      runtime.inputs.length === 0 &&
      readers() === 0 &&
      state.painted === undefined,
    [runtime.steps.now.size, runtime.inputs.length, readers()]
  );
}

report();
