import type { Meta, StoryObj } from "@storybook/html";
import { packEnclose, packSiblings } from "d3-hierarchy";
import { initializeContainer } from "../helper";
import { seafood } from "../../src/data/catch";
import {
  chart,
  circle,
  Constraint,
  createOperator,
  datum,
  enclose,
  type LayoutBox,
  type LayoutChild,
  type LayoutPlacedChild,
  layer,
  line,
  measure,
  type MeasureArgs,
  type PlaceArgs,
  pack,
  rect,
  Shape,
  ref,
  spread,
  stack,
  text,
  tile,
  Tiling,
  v,
  withBounds,
} from "../../src/lib";
// The children a `withBounds` function is handed are `GoFishNode`s, which
// the constraint factories do not accept by type (they want a
// `ConstraintRef`), though they work: hence the `as any` on them below.
// Internal imports: what a public API for user layouts would have to expose.
import type { Ring } from "../../src/ast/geometry/ring";
import type { CellsFn } from "../../src/ast/graphicalOperators/tile";
import { createFlowOperator } from "../../src/ast/marks/createFlowOperator";
import { splitEntries } from "../../src/ast/datumProjection";
import { getValue } from "../../src/ast/data";
import {
  trialLayouts,
  type Scales,
} from "../../src/ast/graphicalOperators/createOperator";
import { packRuns } from "../../src/ast/graphicalOperators/pack";

// PROTOTYPE stories: a treemap, circle packing and a force layout written
// by a user, outside the engine, each beside the built-in where there is
// one. Not gallery-tagged. Lowercase exports are helpers; Storybook skips
// them.
const meta: Meta = {
  title: "Proposals/Custom Layouts",
  excludeStories: /^[a-z]/,
};
export default meta;

// ─── Shared data and helpers ─────────────────────────────────────────────

type Dir = "x" | "y";
type Item = { label: string; group: string; count: number };
const sum = (ws: number[]) => ws.reduce((a, b) => a + b, 0);

const lakeNames = ["Lake A", "Lake B", "Lake C", "Lake D", "Lake E", "Lake F"];
const speciesNames = ["Bass", "Trout", "Catfish", "Perch", "Salmon"];
const hues = ["#4e79a7", "#f28e2b", "#e15759", "#76b7b2", "#59a14f", "#edc948"];
const lakeColor = (lake: string) => hues[lakeNames.indexOf(lake)];
const speciesColor = (s: string) => hues[speciesNames.indexOf(s)];

/** The fourteen largest catches, by lake and species, largest first. */
const catches: Item[] = [...seafood]
  .sort((a, b) => b.count - a.count)
  .slice(0, 14)
  .map((d) => ({
    label: `${d.lake.slice(5)} ${d.species}`,
    group: d.lake,
    count: d.count,
  }));

/** A cell that fills its room: a filled rect with its label centered. */
const cell = (d: Item) =>
  layer([
    rect({ fill: lakeColor(d.group), stroke: "white", strokeWidth: 2 }).name(
      "box"
    ),
    text({ text: d.label, fontSize: 10, fill: "white" }).name("label"),
  ]).relate(({ box, label }) => [
    Constraint.align({ x: "middle", y: "middle" }, [box, label]),
  ]);

/** The cell of a group of one row. (Typed `any`: a `.mark` function that
 *  returns a related layer does not type-check, as in WithBounds.stories.) */
const cellOf = (rows: any): any => cell(Array.isArray(rows) ? rows[0] : rows);

const show = (node: any, w: number, h: number) => () => {
  const container = initializeContainer();
  node.render(container, { w, h, axes: false, legend: false });
  return container;
};

/** Two graphics side by side, each with the size it was given. */
const beside = (a: any, b: any) => () => {
  const container = initializeContainer();
  spread({ dir: "x", spacing: 32, alignment: "start" }, [a, b]).render(
    container,
    { axes: false, legend: false }
  );
  return container;
};

const W = 460;
const H = 300;
const builtinTreemap = (rows: Item[] = catches, opts: object = {}) =>
  chart(rows, { w: W, h: H })
    .flow(
      tile({
        by: "label",
        size: "count",
        tiling: Tiling.squarify(),
        round: false,
        ...opts,
      })
    )
    .mark(cellOf);

// ─── Job 2a. Treemap as a plan of nested stacks ──────────────────────────

const PHI = (1 + Math.sqrt(5)) / 2;
type Plan = { dir: Dir; row: number[]; rest?: Plan };

/** Children along `dir`, each with its weight's share of the length. A
 *  stack along y runs upward, so it is reversed to put the first on top. */
const split = (dir: Dir, weights: number[], children: any[]) =>
  stack(
    {
      dir,
      reverse: dir === "y",
      size: weights.map((w) => v(w / sum(weights))),
    },
    children
  );

/** The squarify row rule (Bruls et al. 2000, as d3's squarifyRatio). */
export function squarifyPlan(
  weights: number[],
  idx: number[],
  [w, h]: [number, number]
): Plan | undefined {
  if (idx.length === 0) return undefined;
  const tot = (is: number[]) => sum(is.map((i) => weights[i]));
  const alpha = Math.max(w / h, h / w) / (tot(idx) * PHI);
  const worst = (row: number[]) => {
    const beta = tot(row) ** 2 * alpha;
    const ws = row.map((i) => weights[i]);
    return Math.max(Math.max(...ws) / beta, beta / Math.min(...ws));
  };
  let k = 1;
  while (k < idx.length && worst(idx.slice(0, k + 1)) <= worst(idx.slice(0, k)))
    k++;
  const dir: Dir = w < h ? "y" : "x";
  const share = tot(idx.slice(0, k)) / tot(idx);
  const rest: [number, number] =
    dir === "x" ? [w * (1 - share), h] : [w, h * (1 - share)];
  return {
    dir,
    row: idx.slice(0, k),
    rest: squarifyPlan(weights, idx.slice(k), rest),
  };
}

const across = (dir: Dir): Dir => (dir === "x" ? "y" : "x");
const planWeight = (plan: Plan | undefined, weights: number[]): number =>
  plan
    ? sum(plan.row.map((i) => weights[i])) + planWeight(plan.rest, weights)
    : 0;

/** A plan as nested stacks over the children. */
export const drawPlan = (plan: Plan, cells: any[], weights: number[]): any => {
  const row = split(
    across(plan.dir),
    plan.row.map((i) => weights[i]),
    plan.row.map((i) => cells[i])
  );
  if (!plan.rest) return row;
  return split(
    plan.dir,
    [sum(plan.row.map((i) => weights[i])), planWeight(plan.rest, weights)],
    [row, drawPlan(plan.rest, cells, weights)]
  );
};

/** The children by weight, largest first, as squarify wants them. */
const byWeight = (weights: number[]) =>
  weights.map((_, i) => i).sort((a, b) => weights[b] - weights[a]);

// The user code.
const weights = catches.map((d) => d.count);
const treemapAsPlan = withBounds(
  catches.map(cell),
  ({ w, h }, cells) =>
    drawPlan(squarifyPlan(weights, byWeight(weights), [w, h])!, cells, weights),
  { w: W, h: H }
);

export const TreemapAsPlan: StoryObj = {
  render: beside(treemapAsPlan, builtinTreemap()),
};

// ─── Job 2b. Treemap as a user tiling function ───────────────────────────

/** A rectangle as a ring. */
const box = (x: number, y: number, w: number, h: number): Ring => [
  [x, y],
  [x + w, y],
  [x + w, y + h],
  [x, y + h],
];

// The user code: squarify as a `tile` strategy. The operator hands it the
// weights in order (largest first) and its size; it returns one ring each.
export const mySquarify: CellsFn = (_region, weights, { size }) => {
  const rings: Ring[] = [];
  let [x, y, w, h] = [0, 0, size[0], size[1]];
  let rest = sum([...weights]);
  for (let i = 0; i < weights.length; ) {
    const alpha = Math.max(w / h, h / w) / (rest * PHI);
    const worst = (s: number, lo: number, hi: number) =>
      Math.max(hi / (s * s * alpha), (s * s * alpha) / lo);
    let [k, s, lo, hi] = [i + 1, weights[i], weights[i], weights[i]];
    for (; k < weights.length; k++) {
      const [s2, lo2, hi2] = [
        s + weights[k],
        Math.min(lo, weights[k]),
        Math.max(hi, weights[k]),
      ];
      if (worst(s2, lo2, hi2) > worst(s, lo, hi)) break;
      [s, lo, hi] = [s2, lo2, hi2];
    }
    const across = w < h ? h * (s / rest) : w * (s / rest);
    let at = w < h ? x : y;
    for (let j = i; j < k; j++) {
      const len = ((w < h ? w : h) * weights[j]) / s;
      rings.push(w < h ? box(at, y, len, across) : box(x, at, across, len));
      at += len;
    }
    if (w < h) [y, h] = [y + across, h - across];
    else [x, w] = [x + across, w - across];
    [rest, i] = [rest - s, k];
  }
  return rings;
};

const treemapAsTiling = (rows: Item[] = catches, opts: object = {}) =>
  chart(rows, { w: W, h: H })
    .flow(
      tile({ by: "label", size: "count", tiling: mySquarify as any, ...opts })
    )
    .mark(cellOf);

export const TreemapAsTiling: StoryObj = {
  render: beside(treemapAsTiling(catches, { round: false }), builtinTreemap()),
};

// The same, with the operator's own options: spacing, padding and sorting.
export const TreemapAsTilingOptions: StoryObj = {
  render: beside(
    treemapAsTiling(catches, { spacing: 4, padding: 10, sort: "asc" }),
    builtinTreemap(catches, { spacing: 4, padding: 10, sort: "asc" })
  ),
};

// Two levels: lakes, then species in each lake.
const nestedTreemap = (tiling: any) =>
  chart(seafood, { w: W, h: H })
    .flow(
      tile({ by: "lake", size: "count", tiling }),
      tile({ by: "species", size: "count", tiling })
    )
    .mark(rect({ fill: "species", stroke: "white", strokeWidth: 1 }));

export const TreemapAsTilingNested: StoryObj = {
  render: beside(nestedTreemap(mySquarify), nestedTreemap(Tiling.squarify())),
};

// ─── Job 2c. The plan treemap as an operator in a flow ───────────────────

type TreemapOptions = { by?: string; weight?: any };

// The user code: an operator whose layout is a `withBounds` over the
// children the flow made. The weight channel hands it one Value per entry.
export const userTreemap = createFlowOperator<any, TreemapOptions>(
  ((opts: { weight: unknown[] }, children: any[]) => {
    const ws = opts.weight.map((x) => Number(getValue(x as any)));
    return withBounds(children, ({ w, h }, cells) =>
      drawPlan(squarifyPlan(ws, byWeight(ws), [w, h])!, cells, ws)
    )([] as any);
  }) as any,
  {
    split: ({ by }, d) => splitEntries(by, d),
    channels: { weight: { type: "size", entry: true } } as any,
  }
);

export const TreemapInFlow: StoryObj = {
  render: beside(
    chart(catches, { w: W, h: H })
      .flow(userTreemap({ by: "label", weight: "count" }))
      .mark(cellOf),
    builtinTreemap()
  ),
};

// ─── Job 3a. Circle packing as a plain function ──────────────────────────

const P = 360;
type Disc = { x: number; y: number; r: number };

/** A disc at a packed position, every number a datum. */
const dataDisc = (c: Disc, style: object) =>
  circle({ x: v(c.x - c.r), y: v(c.y - c.r), r: v(c.r), ...style });

// The user code: d3 packs the radii; every position and radius is data.
const packPlain = (rows: typeof seafood) => {
  const discs = packSiblings(
    rows.map((d) => ({ r: Math.sqrt(d.count), x: 0, y: 0, d }))
  );
  return layer(
    { w: P, h: P },
    discs.map((c) => dataDisc(c, { fill: lakeColor(c.d.lake), opacity: 0.85 }))
  );
};

/** The built-in `pack` works in pixels and does not fit its box, so the
 *  user finds the scale that fits: the enclosing circle of the same pack. */
const builtinPack = (rows: typeof seafood) => {
  const R = packEnclose(
    packSiblings(rows.map((d) => ({ r: Math.sqrt(d.count), x: 0, y: 0 })))
  )!.r;
  const k = P / 2 / R;
  return chart(rows, { w: P, h: P })
    .flow(pack())
    .mark((d: any): any => {
      const row = Array.isArray(d) ? d[0] : d;
      return circle({
        r: k * Math.sqrt(row.count),
        fill: lakeColor(row.lake),
        opacity: 0.85,
      });
    });
};

export const PackPlain: StoryObj = {
  render: beside(packPlain(seafood), builtinPack(seafood)),
};

// ─── Job 3b. Packing with a 3 px gap: search the scale ───────────────────

const GAP = 3;
let packsRun = 0;

/** The pack of the radii at scale `k`, each grown to `k r + gap / 2`, and
 *  the smallest circle around the circles themselves (not their grown
 *  ones), so the gap is between siblings only, as the built-in `pack`'s. */
export function packAt(radii: number[], k: number, gap: number) {
  packsRun++;
  const cs = packSiblings(
    radii.map((r) => ({ r: k * r + gap / 2, x: 0, y: 0 }))
  );
  const e = packEnclose(
    cs.map((c, i) => ({ x: c.x, y: c.y, r: k * radii[i] }))
  )!;
  return { cs, e };
}

/** The largest scale `k` whose pack fits a circle of diameter `side`; at
 *  most 32 packs, by bisection. */
export function fitPack(radii: number[], side: number, gap: number) {
  return fitScale(side, (k) => packAt(radii, k, gap));
}

/** The largest scale `k` whose pack (`at`) fits a circle of diameter
 *  `side`, as #967 searches it: from the linear guess, double until the
 *  pack no longer fits, then halve the bracket (its lower end `k = 0`,
 *  which fits whenever anything does) until the pack is within 0.01 px of
 *  `side`; at most 32 packs in all. The result is the lower end, which
 *  fits. (#967 stops at 0.5 px. Here each level fits its own box, so a
 *  level drawn short widens every gap around it, and that compounds down
 *  the levels: 0.5 px left the lakes' gaps 0.4 px wide at three levels.) Children that do not grow fit at any `k` that fits. When nothing
 *  tried fits, warn and draw them at `k = 0`. */
function fitScale(side: number, at: (k: number) => ReturnType<typeof packAt>) {
  const size = (k: number) => 2 * at(k).e.r;
  let [lo, loSize, hi, packs] = [0, -Infinity, side / size(1), 1];
  for (let s = size(hi); s <= side && packs < 32; s = size(hi)) {
    if (s === loSize) return { k: hi, ...at(hi) };
    [lo, loSize, hi, packs] = [hi, s, 2 * hi, packs + 1];
  }
  for (; packs < 32 && !(side - loSize <= 0.01); packs++) {
    const mid = (lo + hi) / 2;
    const s = size(mid);
    if (s <= side) [lo, loSize] = [mid, s];
    else hi = mid;
  }
  if (lo === 0)
    console.warn(
      `[custom-layouts] a pack does not fit in ${side} px at any scale ` +
        `tried; it draws its children at their least (k = 0).`
    );
  return { k: lo, ...at(lo) };
}

// The user code: the children have data radii, so the engine sizes them;
// the function places their centers in pixels.
const radii = seafood.map((d) => Math.sqrt(d.count));
const packWithGaps = withBounds(
  seafood.map((d, i) =>
    circle({ r: v(radii[i]), fill: lakeColor(d.lake), opacity: 0.85 })
  ),
  ({ w, h }, discs) => {
    packsRun = 0;
    const t0 = performance.now();
    const { k, cs, e } = fitPack(radii, Math.min(w, h), GAP);
    console.log(
      `[custom-layouts] PackWithGaps: ${packsRun} packs, k = ${k.toFixed(3)}, ` +
        `${(performance.now() - t0).toFixed(1)} ms`
    );
    return layer(discs).relate(() =>
      discs.map((disc, i) =>
        Constraint.position(
          { x: w / 2 + cs[i].x - e.x, y: h / 2 + cs[i].y - e.y },
          [disc as any]
        )
      )
    );
  },
  { w: P, h: P }
);

/** The built-in with the same gap: pixel radii, at the scale the search
 *  found for this size (computed by the user, outside). */
const gapK = fitPack(radii, P, GAP).k;
export const PackWithGaps: StoryObj = {
  render: beside(
    packWithGaps,
    chart(seafood, { w: P, h: P })
      .flow(pack({ spacing: GAP }))
      .mark((d: any): any => {
        const row = Array.isArray(d) ? d[0] : d;
        return circle({
          r: gapK * Math.sqrt(row.count),
          fill: lakeColor(row.lake),
          opacity: 0.85,
        });
      })
  ),
};

// ─── Job 3c. Packing marks with sizes of their own ───────────────────────

/** A lake's panel: its name over a bar per species, in pixels, the panel
 *  as large as the lake's catch. */
const lakeTotal = (lake: string) =>
  sum(seafood.filter((d) => d.lake === lake).map((d) => d.count));
const lakePanel = (lake: string) => {
  const s = 0.8 * lakeTotal(lake);
  return spread({ dir: "y", spacing: 2, alignment: "middle" }, [
    text({ text: lake, fontSize: 10 }),
    chart(
      seafood.filter((d) => d.lake === lake),
      { w: s, h: s * 0.6, axes: false }
    )
      .flow(spread({ by: "species", dir: "x", spacing: 2 }))
      .mark(rect({ h: "count", fill: lakeColor(lake) })),
  ]);
};

// The user code: read each child's size, pack the circles around them, and
// put each child's center at its circle's center.
const packOfMarks = withBounds(
  lakeNames.map(lakePanel),
  ({ w, h }, panels) => {
    const sizes = panels.map((p) => {
      const size = measure(p);
      return [size.w.pixels, size.h.pixels];
    });
    const cs = packSiblings(
      sizes.map(([pw, ph]) => ({ r: Math.hypot(pw, ph) / 2 + GAP, x: 0, y: 0 }))
    );
    const e = packEnclose(cs)!;
    return layer(panels).relate(() =>
      panels.map((p, i) =>
        Constraint.position(
          { x: w / 2 + cs[i].x - e.x, y: h / 2 + cs[i].y - e.y },
          [p as any]
        )
      )
    );
  },
  { w: P, h: P }
);

export const PackOfMarks: StoryObj = { render: show(packOfMarks, P, P) };

// ─── Job 3d. Nested packing as a plain function ──────────────────────────

// The user code: pack each lake's species, enclose them, pack the lakes'
// circles, and move each lake's species with its circle. All in data units.
const PAD = 1.5;
const packNested = () => {
  const lakes = lakeNames.map((lake) => {
    const kids = packSiblings(
      seafood
        .filter((d) => d.lake === lake)
        .map((d) => ({ r: Math.sqrt(d.count), x: 0, y: 0, d }))
    );
    const e = packEnclose(kids)!;
    return { lake, kids, cx: e.x, cy: e.y, r: e.r + PAD, x: 0, y: 0 };
  });
  packSiblings(lakes);
  return layer(
    { w: P, h: P },
    lakes.flatMap((L) => [
      dataDisc(L, { fill: lakeColor(L.lake), opacity: 0.18 }),
      ...L.kids.map((k) =>
        dataDisc(
          { x: L.x + k.x - L.cx, y: L.y + k.y - L.cy, r: k.r },
          { fill: speciesColor(k.d.species) }
        )
      ),
    ])
  );
};

export const PackNested: StoryObj = { render: show(packNested(), P, P) };

// ─── Job 4. A force layout ───────────────────────────────────────────────

/** The graph: six lakes and five species; each lake is linked to the two
 *  species it catches most of, and two pairs of lakes are linked. */
type GNode = { id: string; r: number; fill: string };
const speciesTotal = (s: string) =>
  sum(seafood.filter((d) => d.species === s).map((d) => d.count));
const gNodes: GNode[] = [
  ...lakeNames.map((id) => ({
    id,
    r: 2 + Math.sqrt(lakeTotal(id)) * 1.2,
    fill: lakeColor(id),
  })),
  ...speciesNames.map((id) => ({
    id,
    r: 2 + Math.sqrt(speciesTotal(id)) * 1.1,
    fill: "#8c8c8c",
  })),
];
const gLinks: [string, string][] = [
  ...lakeNames.flatMap((lake) =>
    seafood
      .filter((d) => d.lake === lake)
      .sort((a, b) => b.count - a.count)
      .slice(0, 2)
      .map((d): [string, string] => [lake, d.species])
  ),
  ["Lake A", "Bass"],
  ["Lake C", "Lake D"],
];
const ids = gNodes.map((n) => n.id);
const linkIdx = gLinks.map(([a, b]): [number, number] => [
  ids.indexOf(a),
  ids.indexOf(b),
]);

/** A seeded random number in [0, 1) (mulberry32). */
const seeded = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/** Springs on the links, repulsion between every pair, a pull to the
 *  middle that is weaker along the long side, and walls at the bounds.
 *  `radii` are in the units of `w` and `h`. A fixed seed and step count. */
export function simulate(
  radii: number[],
  links: [number, number][],
  w: number,
  h: number,
  steps = 400
): [number, number][] {
  const rand = seeded(7);
  const n = radii.length;
  const p = radii.map(() => [
    w * (0.3 + 0.4 * rand()),
    h * (0.3 + 0.4 * rand()),
  ]);
  const rest = Math.sqrt((w * h) / n);
  const m = Math.min(w, h);
  for (let step = 0; step < steps; step++) {
    const f = p.map(() => [0, 0]);
    const add = (i: number, fx: number, fy: number) => {
      f[i][0] += fx;
      f[i][1] += fy;
    };
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++) {
        const [dx, dy] = [p[j][0] - p[i][0], p[j][1] - p[i][1]];
        const d = Math.max(Math.hypot(dx, dy), 1e-3 * rest);
        const push = (0.1 * rest ** 3) / d ** 3;
        add(i, -push * dx, -push * dy);
        add(j, push * dx, push * dy);
      }
    for (const [i, j] of links) {
      const [dx, dy] = [p[j][0] - p[i][0], p[j][1] - p[i][1]];
      const pull = (Math.hypot(dx, dy) - rest) / (Math.hypot(dx, dy) || 1);
      add(i, pull * dx * 0.5, pull * dy * 0.5);
      add(j, -pull * dx * 0.5, -pull * dy * 0.5);
    }
    const a = 0.2 * (1 - step / steps);
    for (let i = 0; i < n; i++) {
      add(i, (w / 2 - p[i][0]) * (m / w) ** 2 * 0.02, 0);
      add(i, 0, (h / 2 - p[i][1]) * (m / h) ** 2 * 0.02);
      const clamp = (v: number, hi: number) =>
        Math.min(Math.max(v, radii[i]), hi - radii[i]);
      p[i][0] = clamp(p[i][0] + a * f[i][0], w);
      p[i][1] = clamp(p[i][1] + a * f[i][1], h);
    }
  }
  return p as [number, number][];
}

/** A node in pixels: its disc and its name, centered on each other. */
const gNode = (n: GNode) =>
  layer([
    circle({ r: n.r, fill: n.fill }).name("dot"),
    text({ text: n.id.replace("Lake ", ""), fontSize: 8, fill: "white" }).name(
      "label"
    ),
  ])
    .relate(({ dot, label }) => [
      Constraint.align({ x: "middle", y: "middle" }, [dot, label]),
    ])
    .name(n.id);
const gEdge = ([a, b]: [string, string]) =>
  line({ stroke: "#9aa7b1", strokeWidth: 1.5 }, [ref(a), ref(b)]);

// The user code: simulate in the bounds, in pixels, pin each node, and
// draw the edges as relations of the layer that holds the nodes.
const forceGraph = () =>
  withBounds(gNodes.map(gNode), ({ w, h }, nodes) => {
    const at = simulate(
      gNodes.map((n) => n.r),
      linkIdx,
      w,
      h
    );
    return layer(nodes).relate(() => [
      ...nodes.map((node, i) =>
        Constraint.position({ x: at[i][0], y: at[i][1] }, [node as any])
      ),
      ...gLinks.map((l) => gEdge(l).zOrder(-1)),
    ]);
  });

export const ForceGraphWide: StoryObj = {
  render: show(forceGraph(), 520, 300),
};
export const ForceGraphTall: StoryObj = {
  render: show(forceGraph(), 300, 420),
};

// The user code: simulate once in a unit square that knows no bounds, and
// draw each node at its data position; the scale stretches it to fit.
const unitAt = simulate(
  gNodes.map(() => 0.04),
  linkIdx,
  1,
  1
);
const forceAsData = () =>
  layer(
    gNodes.map((n, i) =>
      layer([
        circle({
          cx: v(unitAt[i][0]),
          cy: v(unitAt[i][1]),
          r: n.r,
          fill: n.fill,
        }),
        text({
          cx: v(unitAt[i][0]),
          cy: v(unitAt[i][1]),
          text: n.id.replace("Lake ", ""),
          fontSize: 9,
          fill: "white",
        }),
      ]).name(n.id)
    )
  ).relate(() => gLinks.map((l) => gEdge(l).zOrder(-1)));

export const ForceAsDataWide: StoryObj = {
  render: show(forceAsData(), 520, 300),
};
export const ForceAsDataTall: StoryObj = {
  render: show(forceAsData(), 300, 420),
};

// ═══ Place: a layout as `measure` and `place` functions ══════════════════
//
// `createOperator({ channels, measure, place })`: `place` returns one box per
// child in pixels; the engine lays each child out in its box. One
// definition is an operator in a flow and a combinator over a child list.

// ─── Place 1. Tile ───────────────────────────────────────────────────────

/** Squarify the weights (largest first) into boxes of `[0, w] × [0, h]`. */
export function squarifyBoxes(ws: number[], w: number, h: number) {
  const boxes: LayoutBox[] = [];
  let [x, y, rest] = [0, 0, sum(ws)];
  for (let i = 0; i < ws.length; ) {
    const alpha = Math.max(w / h, h / w) / (rest * PHI);
    const worst = (s: number, lo: number, hi: number) =>
      Math.max(hi / (s * s * alpha), (s * s * alpha) / lo);
    let [k, s, lo, hi] = [i + 1, ws[i], ws[i], ws[i]];
    for (; k < ws.length; k++) {
      const [s2, lo2, hi2] = [
        s + ws[k],
        Math.min(lo, ws[k]),
        Math.max(hi, ws[k]),
      ];
      if (worst(s2, lo2, hi2) > worst(s, lo, hi)) break;
      [s, lo, hi] = [s2, lo2, hi2];
    }
    const across = w < h ? h * (s / rest) : w * (s / rest);
    let at = w < h ? x : y;
    for (let j = i; j < k; j++) {
      const len = ((w < h ? w : h) * ws[j]) / s;
      boxes.push(
        w < h
          ? { x: at, y, w: len, h: across }
          : { x, y: at, w: across, h: len }
      );
      at += len;
    }
    if (w < h) [y, h] = [y + across, h - across];
    else [x, w] = [x + across, w - across];
    [rest, i] = [rest - s, k];
  }
  return boxes;
}

// The user code: squarify the children by area, largest first, and move
// each box in by half the gap from every edge it shares with a sibling.
// `weight` is an area, as a circle's `area` is: `scales.weight(v)` is its
// square pixels. (A tile has no `measure`, so it fills its room, and its
// area scale is the one at which the weights fill the room exactly.)
export const myTile = createOperator({
  channels: { weight: "area" },
  place: ({
    bounds: { w, h },
    children,
    scales,
    options: { gap = 0 },
  }: PlaceArgs<{ gap?: number }, "weight">) => {
    const ws = children.map((c) => scales.weight!(c.weight));
    const order = byWeight(ws);
    const boxes = squarifyBoxes(
      order.map((i) => ws[i]),
      w,
      h
    );
    const out: LayoutBox[] = [];
    order.forEach((i, k) => {
      const b = boxes[k];
      const g = gap / 2;
      const [x0, y0] = [b.x > 1e-6 ? g : 0, b.y > 1e-6 ? g : 0];
      const x1 = b.x + b.w! < w - 1e-6 ? g : 0;
      const y1 = b.y + b.h! < h - 1e-6 ? g : 0;
      out[i] = {
        x: b.x + x0,
        y: b.y + y0,
        w: b.w! - x0 - x1,
        h: b.h! - y0 - y1,
      };
    });
    return out;
  },
});

const placeTile = (opts: object = {}) =>
  chart(catches, { w: W, h: H })
    .flow(myTile({ by: "label", weight: "count", ...opts }))
    .mark(cellOf);

export const PlaceTile: StoryObj = {
  render: beside(placeTile(), builtinTreemap()),
};

export const PlaceTileNested: StoryObj = {
  render: beside(
    chart(seafood, { w: W, h: H })
      .flow(
        myTile({ by: "lake", weight: "count" }),
        myTile({ by: "species", weight: "count" })
      )
      .mark(rect({ fill: "species", stroke: "white", strokeWidth: 1 })),
    nestedTreemap(Tiling.squarify())
  ),
};

export const PlaceTileSpacing: StoryObj = {
  render: beside(
    placeTile({ gap: 4 }),
    builtinTreemap(catches, { spacing: 4 })
  ),
};

// Two levels with 8 px between the lakes: the user tile (left) and the
// built-in (right). Each tile's area scale is its own room's, so a unit of
// catch is a little smaller in a small lake, whose gaps take a larger share
// of its room; the built-in does the same.
export const PlaceTileNestedGap: StoryObj = {
  render: beside(
    chart(seafood, { w: W, h: H })
      .flow(
        myTile({ by: "lake", weight: "count", gap: 8 }),
        myTile({ by: "species", weight: "count" })
      )
      .mark(rect({ fill: "species", stroke: "white", strokeWidth: 1 })),
    chart(seafood, { w: W, h: H })
      .flow(
        tile({
          by: "lake",
          size: "count",
          tiling: Tiling.squarify(),
          spacing: 8,
          round: false,
        }),
        tile({
          by: "species",
          size: "count",
          tiling: Tiling.squarify(),
          round: false,
        })
      )
      .mark(rect({ fill: "species", stroke: "white", strokeWidth: 1 }))
  ),
};

/** Render `node`, and log how many trial layouts the render ran and how
 *  long they took. */
const showCounted =
  (name: string, node: any, size: object = { w: P, h: P }) =>
  () => {
    const container = initializeContainer();
    const [n0, t0] = [trialLayouts.count, trialLayouts.ms];
    const [p0, b0] = [packsRun, packRuns.count];
    const start = performance.now();
    void Promise.resolve(
      node.render(container, { ...size, axes: false, legend: false })
    ).then(() =>
      console.log(
        `[custom-layouts] ${name}: ${trialLayouts.count - n0} trial layouts, ` +
          `${(trialLayouts.ms - t0).toFixed(1)} ms in them, ` +
          `${packsRun - p0} user packs, ` +
          `${packRuns.count - b0} built-in packs, render ` +
          `${(performance.now() - start).toFixed(1)} ms`
      )
    );
    return container;
  };

// ─── Place 2. Circle packing ─────────────────────────────────────────────

/** A box per packed disc, `2 k r` on a side, the pack centered in w × h. */
const discBoxes = (
  cs: Disc[],
  e: Disc,
  rs: number[],
  k: number,
  w: number,
  h: number
): LayoutBox[] =>
  cs.map((c, i) => ({
    x: w / 2 + c.x - e.x - k * rs[i],
    y: h / 2 + c.y - e.y - k * rs[i],
    w: 2 * k * rs[i],
    h: 2 * k * rs[i],
  }));

// The user code: a pack on a scale. `r` is a size channel, a radius on the
// scale (`scales.r(value)` is its pixels). A child with no `r` (a lake: an
// `enclose` around a pack of its own) is read at the same scale
// (`circleIn`). `measure` is the pack's size at the scale it is handed: the
// engine calls it at trial scales to know how the size grows, and the
// scope the pack is in solves the scale, as it solves a bar chart's. With
// no scale (no data sizes, or `scales: "independent"`: its children have
// scales of their own), it finds the `k` whose pack of its children's
// circles fits the bounds, so each child fills the room it is given.
const radiiOn = (children: LayoutChild<"r">[], scales: Scales) =>
  children.map((c) =>
    c.r !== undefined && scales.r
      ? scales.r(c.r)
      : c.circleIn({ w: 2, h: 2 })
  );
export const packLayout = createOperator({
  channels: { r: "r" },
  measure: ({
    children,
    scales,
    options: { gap = GAP },
  }: MeasureArgs<{ gap?: number }, "r">) => {
    const { e } = packAt(radiiOn(children, scales), 1, gap);
    return { w: 2 * e.r, h: 2 * e.r };
  },
  place: ({ bounds: { w, h }, children, scales, options: { gap = GAP } }) => {
    const rs = radiiOn(children, scales);
    const { k, cs, e } = scales.r
      ? { k: 1, ...packAt(rs, 1, gap) }
      : fitScale(Math.min(w, h), (k) => packAt(rs, k, gap));
    return discBoxes(cs, e, rs, k, w, h);
  },
  circleIn: ({ children, scales, options: { gap = GAP } }) =>
    packAt(radiiOn(children, scales), 1, gap).e.r,
  geometry: ({ children }) => packGeometry(children),
});

/** What a pack reports: the smallest circle around its children's, and
 *  their outlines as its own. */
function packGeometry<C extends string>(children: LayoutPlacedChild<C>[]) {
  const e = packEnclose(
    children.map(({ circle: c }) => ({ x: c.cx, y: c.cy, r: c.r }))
  )!;
  return {
    circle: { cx: e.x, cy: e.y, r: e.r },
    outline: (tolerance: number) =>
      children.flatMap((c) => c.outline(tolerance)),
  };
}

const seafoodR = seafood.map((d) => ({ ...d, r: Math.sqrt(d.count) }));
export const PlacePack: StoryObj = {
  render: beside(
    chart(seafoodR, { w: P, h: P })
      .flow(packLayout({ r: "r" }))
      .mark((d: any): any =>
        circle({ fill: lakeColor(d[0].lake), opacity: 0.85 })
      ),
    builtinPack(seafood)
  ),
};

// The user code: a pack whose discs are sized by area. `size` is an area,
// as a circle's `area` is: `scales.size(v)` is its square pixels on the
// scope's scale, so a disc's radius is √(area / π). The scope solves the
// scale from `measure`, as for `packLayout`.
const areaRadii = (children: LayoutChild<"size">[], scales: Scales<"size">) =>
  children.map((c) => Math.sqrt(scales.size!(c.size) / Math.PI));
export const packByArea = createOperator({
  channels: { size: "area" },
  measure: ({
    children,
    scales,
    options: { gap = GAP },
  }: MeasureArgs<{ gap?: number }, "size">) => {
    const { e } = packAt(areaRadii(children, scales), 1, gap);
    return { w: 2 * e.r, h: 2 * e.r };
  },
  place: ({ bounds: { w, h }, children, scales, options: { gap = GAP } }) => {
    const rs = areaRadii(children, scales);
    const { cs, e } = packAt(rs, 1, gap);
    return discBoxes(cs, e, rs, 1, w, h);
  },
  geometry: ({ children }) => packGeometry(children),
});

// The user pack by area (left) beside the built-in `pack` of circles with
// a data `area` (right): one scale, the same discs.
export const PlacePackByArea: StoryObj = {
  render: beside(
    chart(seafood, { w: P, h: P })
      .flow(packByArea({ size: "count" }))
      .mark((d: any): any =>
        circle({ fill: lakeColor(d[0].lake), opacity: 0.85 })
      ),
    chart(seafood, { w: P, h: P })
      .flow(pack({ spacing: GAP }))
      .mark((d: any): any =>
        circle({ area: "count", fill: lakeColor(d[0].lake), opacity: 0.85 })(d)
      )
  ),
};

// The user code: pack the children by their own circles, at their own
// size, `gap` apart: each circle's center where the pack puts it, the pack
// in the middle of the bounds. Its own size is the circle around them, and
// it reports what a pack reports.
export const packMarks = createOperator({
  measure: ({
    children,
    options: { gap = GAP },
  }: MeasureArgs<{ gap?: number }>) => {
    const cs = packSiblings(
      children.map((c) => ({ r: c.circle.r + gap / 2, x: 0, y: 0 }))
    );
    const e = packEnclose(cs)!;
    // The circle around the children themselves, not their grown circles.
    const R = Math.max(
      ...cs.map((c) => Math.hypot(c.x - e.x, c.y - e.y) + c.r - gap / 2)
    );
    return { w: 2 * R, h: 2 * R, cs, e };
  },
  place: ({ bounds: { w, h }, children, measured }) =>
    children.map(({ circle: c }, i) => ({
      x: w / 2 + measured!.cs[i].x - measured!.e.x - c.cx,
      y: h / 2 + measured!.cs[i].y - measured!.e.y - c.cy,
    })),
  geometry: ({ children }) => packGeometry(children),
});

export const PlacePackOfMarks: StoryObj = {
  render: show(packMarks({}, lakeNames.map(lakePanel)), P, P),
};

// Two levels: the lakes packed by their own circles, each lake a pack of
// its species: the same `packLayout` twice in one flow.
export const PlacePackNested: StoryObj = {
  render: showCounted(
    "PlacePackNested",
    chart(seafoodR, { w: P, h: P })
      .flow(packLayout({ by: "lake" }), packLayout({ by: "species", r: "r" }))
      .mark((d: any): any => circle({ fill: speciesColor(d[0].species) }))
  ),
};

// The same, each lake a layer of its circle and its pack of species.
export const PlacePackNestedCircle: StoryObj = {
  render: showCounted(
    "PlacePackNestedCircle",
    chart(seafoodR, { w: P, h: P })
      .flow(packLayout({ by: "lake" }))
      .mark((rows: any): any =>
        layer([
          circle({ fill: lakeColor(rows[0].lake), opacity: 0.18 }),
          packLayout(
            { r: rows.map((d: any) => d.r) },
            rows.map((d: any) => circle({ fill: speciesColor(d.species) }))
          ),
        ])
      )
  ),
};

// The same with `enclose`, as the bubble treemap writes it: the lakes
// packed, each enclosed, each a pack of its species. First the built-ins,
// which keep pixel radii. First with `Shape.oval()`, then with the
// prototype `Shape.disc()`.
const encloseLake = enclose({
  shape: Shape.oval(),
  padding: 2,
  fill: "#e8eef4",
  stroke: "#9aa7b1",
});
export const PackEncloseBuiltin: StoryObj = {
  render: show(
    chart(seafoodR)
      .flow(
        pack({ by: "lake", spacing: GAP }),
        encloseLake,
        pack({ spacing: GAP })
      )
      .mark((d: any): any =>
        circle({ r: 2.6 * d[0].r, fill: speciesColor(d[0].species) })
      ),
    P,
    P
  ),
};

// The user-space pack in the built-in's place.
export const PlacePackNestedEnclose: StoryObj = {
  render: showCounted(
    "PlacePackNestedEnclose",
    chart(seafoodR, { w: P, h: P })
      .flow(
        packLayout({ by: "lake" }),
        encloseLake,
        packLayout({ by: "species", r: "r" })
      )
      .mark((d: any): any => circle({ fill: speciesColor(d[0].species) }))
  ),
};

// The same two with `Shape.disc()`: each lake a circle around its
// species, the lakes' circles packed with a 3 px gap.
const circleLake = enclose({
  shape: Shape.disc(),
  padding: 2,
  fill: "#e8eef4",
  stroke: "#9aa7b1",
});
export const PackEncloseBuiltinCircle: StoryObj = {
  render: show(
    chart(seafoodR)
      .flow(
        pack({ by: "lake", spacing: GAP }),
        circleLake,
        pack({ spacing: GAP })
      )
      .mark((d: any): any =>
        circle({ r: 2.6 * d[0].r, fill: speciesColor(d[0].species) })
      ),
    P,
    P
  ),
};
export const PlacePackNestedEncloseCircle: StoryObj = {
  render: showCounted(
    "PlacePackNestedEncloseCircle",
    chart(seafoodR, { w: P, h: P })
      .flow(
        packLayout({ by: "lake" }),
        circleLake,
        packLayout({ by: "species", r: "r" })
      )
      .mark((d: any): any => circle({ fill: speciesColor(d[0].species) }))
  ),
};

// Three levels: lakes, species, and each species' catch in hauls of at
// most 8, every level a circle around a user pack, each pack at its
// children's own size (`packMarks`), as the built-in `pack` keeps them.
const hauls = seafood.flatMap((d) =>
  Array.from({ length: Math.ceil(d.count / 8) }, (_, i) => ({
    ...d,
    r: Math.sqrt(Math.min(8, d.count - 8 * i)),
  }))
);
const circleSpecies = enclose({
  shape: Shape.disc(),
  padding: 1.5,
  fill: "white",
  stroke: "#c3ccd3",
});
export const PlacePackThreeLevels: StoryObj = {
  render: show(
    chart(hauls, { w: P, h: P })
      .flow(
        packMarks({ by: "lake" }),
        circleLake,
        packMarks({ by: "species", gap: 2 }),
        circleSpecies,
        packMarks({ gap: 1 })
      )
      .mark((d: any): any =>
        circle({ r: 2.4 * d[0].r, fill: speciesColor(d[0].species) })
      ),
    P,
    P
  ),
};

// The same with `packLayout`: its `r` is a size on one scale for all three
// levels, which the scope above the outer pack solves. Each child says what
// its circle is at that scale (`circleIn`: an `enclose` around a pack is
// the pack's circle plus its padding and stroke), so the gaps between the
// circles' ink are the ones asked, with no trial layouts.
export const PlacePackThreeLevelsFitted: StoryObj = {
  render: showCounted(
    "PlacePackThreeLevelsFitted",
    chart(hauls, { w: P, h: P })
      .flow(
        packLayout({ by: "lake" }),
        circleLake,
        packLayout({ by: "species", gap: 2 }),
        circleSpecies,
        packLayout({ r: "r", gap: 1 })
      )
      .mark((d: any): any => circle({ fill: speciesColor(d[0].species) }))
  ),
};

// ─── Built-in pack, fit to its bounds (#967) ─────────────────────────────

// The built-in `pack` with circles whose radius is data (`r`, the square
// root of the catch): it finds the largest scale whose pack, with a 3 px
// gap, fits the size it is given: its scope solves the scale of its claim,
// as `packLayout`'s does.
const builtinFit = (w: number, h: number) =>
  chart(seafoodR, { w, h })
    .flow(pack({ spacing: GAP }))
    .mark((d: any): any =>
      circle({ r: "r", fill: lakeColor(d[0].lake), opacity: 0.85 })(d)
    );
export const BuiltinPackFit: StoryObj = {
  render: showCounted("BuiltinPackFit", builtinFit(P, P)),
};
export const BuiltinPackFitWide: StoryObj = {
  render: showCounted("BuiltinPackFitWide", builtinFit(520, 240), {
    w: 520,
    h: 240,
  }),
};

// Two levels, as the bubble treemap writes them: the lakes packed, each a
// circle around its pack of species. Every circle is on one scale, which
// the outer pack fits; the inner packs draw at it.
const builtinNested = chart(seafoodR, { w: P, h: P })
  .flow(pack({ by: "lake", spacing: GAP }), circleLake, pack({ spacing: GAP }))
  .mark((d: any): any =>
    circle({ r: "r", fill: speciesColor(d[0].species) })(d)
  );
export const BuiltinPackFitNested: StoryObj = {
  render: showCounted("BuiltinPackFitNested", builtinNested),
};
// The user-space pack (left) beside the built-in (right).
export const BuiltinPackFitNestedBeside: StoryObj = {
  render: beside(
    chart(seafoodR, { w: P, h: P })
      .flow(
        packLayout({ by: "lake" }),
        circleLake,
        packLayout({ by: "species", r: "r" })
      )
      .mark((d: any): any => circle({ fill: speciesColor(d[0].species) })),
    builtinNested
  ),
};

// Three levels: lakes, species, hauls.
const builtinThree = chart(hauls, { w: P, h: P })
  .flow(
    pack({ by: "lake", spacing: GAP }),
    circleLake,
    pack({ by: "species", spacing: 2 }),
    circleSpecies,
    pack({ spacing: 1 })
  )
  .mark((d: any): any =>
    circle({ r: "r", fill: speciesColor(d[0].species) })(d)
  );
export const BuiltinPackFitThreeLevels: StoryObj = {
  render: showCounted("BuiltinPackFitThreeLevels", builtinThree),
};
export const BuiltinPackFitThreeLevelsBeside: StoryObj = {
  render: beside(
    chart(hauls, { w: P, h: P })
      .flow(
        packLayout({ by: "lake" }),
        circleLake,
        packLayout({ by: "species", gap: 2 }),
        circleSpecies,
        packLayout({ r: "r", gap: 1 })
      )
      .mark((d: any): any => circle({ fill: speciesColor(d[0].species) })),
    builtinThree
  ),
};

// ─── Scale scopes: shared or independent sizes ───────────────────────────

// 1. One size scale through three levels: a haul of 8 fish is the same size
// in every lake. The user `packLayout` (left) and the built-in (right):
// every fish's radius agrees to 0.0001 px.
export const ScopeShared: StoryObj = {
  render: beside(
    chart(hauls, { w: P, h: P })
      .flow(
        packLayout({ by: "lake" }),
        circleLake,
        packLayout({ by: "species", gap: 2 }),
        circleSpecies,
        packLayout({ r: "r", gap: 1 })
      )
      .mark((d: any): any => circle({ fill: speciesColor(d[0].species) })),
    builtinThree
  ),
};

// 2. The same flow, each lake a scale of its own: every lake fills an equal
// circle, and sizes compare only inside a lake.
export const ScopeIndependent: StoryObj = {
  render: beside(
    chart(hauls, { w: P, h: P })
      .flow(
        packLayout({ by: "lake", scales: "independent" }),
        circleLake,
        packLayout({ by: "species", gap: 2 }),
        circleSpecies,
        packLayout({ r: "r", gap: 1 })
      )
      .mark((d: any): any => circle({ fill: speciesColor(d[0].species) })),
    chart(hauls, { w: P, h: P })
      .flow(
        pack({ by: "lake", spacing: GAP, scales: "independent" }),
        circleLake,
        pack({ by: "species", spacing: 2 }),
        circleSpecies,
        pack({ spacing: 1 })
      )
      .mark((d: any): any =>
        circle({ r: "r", fill: speciesColor(d[0].species) })(d)
      )
  ),
};

// 3. Where independent is what you want: lakes in a row, each a pack of
// its species, and Lake B's catch counted in units 20 times smaller (its
// counts times 20). On one scale Lake B fills its slot and every other
// lake is a few dots; each on its own, each lake is readable.
const unevenCatch = seafood.map((d) => {
  const count = d.lake === "Lake B" ? 20 * d.count : d.count;
  return { ...d, count, r: Math.sqrt(count) };
});
const RW = 640;
const RH = 150;
const lakeRow = (scales: "shared" | "independent") =>
  chart(unevenCatch, { w: RW, h: RH })
    .flow(
      spread({ by: "lake", dir: "x", spacing: 12, scales }),
      pack({ spacing: 2 })
    )
    .mark((d: any): any =>
      circle({ r: "r", fill: speciesColor(d[0].species) })(d)
    );
const lakeRowUser = (scales: "shared" | "independent") =>
  chart(unevenCatch, { w: RW, h: RH })
    .flow(
      spread({ by: "lake", dir: "x", spacing: 12, scales }),
      packLayout({ r: "r", gap: 2 })
    )
    .mark((d: any): any => circle({ fill: speciesColor(d[0].species) }));
/** Graphics one above the other, each with the size it was given. */
const stacked = (...nodes: any[]) => () => {
  const container = initializeContainer();
  spread({ dir: "y", spacing: 24, alignment: "start" }, nodes).render(
    container,
    { axes: false, legend: false }
  );
  return container;
};
export const ScopeRowShared: StoryObj = {
  render: stacked(lakeRowUser("shared"), lakeRow("shared")),
};
export const ScopeRowIndependent: StoryObj = {
  render: stacked(lakeRowUser("independent"), lakeRow("independent")),
};

// ─── Place 3. A force layout ─────────────────────────────────────────────

// The user code: simulate in the bounds; each node's center where it ends.
export const force = createOperator({
  place: ({
    bounds: { w, h },
    children,
    options: { links },
  }: PlaceArgs<{ links?: [number, number][] }>) => {
    const at = simulate(
      children.map((c) => c.circle.r),
      links ?? [],
      w,
      h
    );
    return children.map(({ circle: c }, i) => ({
      x: at[i][0] - c.cx,
      y: at[i][1] - c.cy,
    }));
  },
});

// The layout node in a layer, the edges relations of the layer. (Edges as
// plain siblings in the layer fail: a string `ref` is legal only inside a
// `.relate()`.)
const placeForce = () =>
  layer([force({ links: linkIdx }, gNodes.map(gNode))]).relate(() =>
    gLinks.map((l) => gEdge(l).zOrder(-1))
  );

export const PlaceForceWide: StoryObj = {
  render: show(placeForce(), 520, 300),
};
export const PlaceForceTall: StoryObj = {
  render: show(placeForce(), 300, 420),
};

// ─── Place 4. A beeswarm ─────────────────────────────────────────────────

// The user code: each dot at its count on the parent's x scale, moved up
// or down from the middle until it overlaps no dot placed before. Its
// height is `height` when given (a row of a spread needs one), else the
// room it is given.
export const swarm = createOperator({
  channels: { x: "x" },
  measure: ({
    options: { height },
  }: MeasureArgs<{ height?: number }, "x">) => ({
    h: height,
  }),
  place: ({ bounds: { h }, children, scales }) => {
    const done: Disc[] = [];
    return children.map((c) => {
      const { r } = c.circle;
      const x = scales.x!(c.x);
      let y = h / 2;
      const hits = () =>
        done.some((d) => Math.hypot(d.x - x, d.y - y) < d.r + r + 1);
      for (let n = 1; hits(); n++)
        y = h / 2 + (n % 2 ? 1 : -1) * Math.ceil(n / 2) * 2;
      done.push({ x, y, r });
      return { x: x - r, y: y - r };
    });
  },
});

/** A chart with its axes, at the size it was given. */
const withAxes = (node: any) => () => {
  const container = initializeContainer();
  node.render(container, { axes: true, legend: false });
  return container;
};

const dot = (d: any): any => circle({ r: 5, fill: lakeColor(d[0].lake) });

export const PlaceBeeswarm: StoryObj = {
  render: withAxes(
    chart(seafood, { w: 460, h: 160 })
      .flow(swarm({ x: "count" }))
      .mark(dot)
  ),
};

// The same, with a rule at the mean count, a second layer on the same x
// scale.
const meanCount = sum(seafood.map((d) => d.count)) / seafood.length;
export const PlaceBeeswarmWithRule: StoryObj = {
  render: withAxes(
    chart(seafood, { w: 460, h: 160 })
      .flow(swarm({ x: "count" }))
      .mark(dot)
      .layer(rect({ x: datum(meanCount), w: 2, fill: "#333" }))
  ),
};

// Each dot's radius from its count (r = √count), on one size scale for
// every dot: a data size at a datum on x in another unit is a glyph, whose
// scale the engine keys by unit (#972). The swarm claims each dot's half
// size past its value, so the ends of the axis make room for the end dots.
export const PlaceBeeswarmSized: StoryObj = {
  render: withAxes(
    chart(seafoodR, { w: 460, h: 200 })
      .flow(swarm({ x: "count" }))
      .mark((d: any): any =>
        circle({ r: "r", fill: lakeColor(d[0].lake) })(d)
      )
  ),
};

// A beeswarm per lake, in rows, on one x axis.
export const PlaceBeeswarmFacets: StoryObj = {
  render: withAxes(
    chart(seafood, { w: 460, h: 352 })
      .flow(
        spread({ by: "lake", dir: "y", spacing: 8 }),
        swarm({ x: "count", height: 52 })
      )
      .mark(dot)
  ),
};

// ─── Place 5. A beeswarm that sizes itself (prototype) ──────────────────
//
// PROTOTYPE, not decided: `measure` gets the space on offer (`bounds`).
// The engine asks `measure` twice. In the size pass nothing is known yet:
// `bounds.w` and `bounds.h` are undefined and `scales.x` is missing, so the
// swarm claims no height and fills. In the layout pass it is asked again
// with its bounds and the parent's x map, and the height it gives there is
// its own (height for width).

type Dot = { x: number; y: number; r: number };
/** Each dot's center, up or down from 0, moved until it overlaps no dot
 *  placed before, and the top and height of the whole stack. */
const swarmStack = (
  children: { x: number; circle: { r: number } }[],
  x: (v: number) => number
): { h: number; top: number; dots: Dot[] } => {
  const dots: Dot[] = [];
  for (const c of children) {
    const { r } = c.circle;
    const cx = x(c.x);
    let y = 0;
    const hits = () =>
      dots.some((d) => Math.hypot(d.x - cx, d.y - y) < d.r + r + 1);
    for (let n = 1; hits(); n++) y = (n % 2 ? 1 : -1) * Math.ceil(n / 2) * 2;
    dots.push({ x: cx, y, r });
  }
  const top = Math.min(...dots.map((d) => d.y - d.r));
  const bottom = Math.max(...dots.map((d) => d.y + d.r));
  return { h: bottom - top, top, dots };
};

export const swarmSelfSized = createOperator({
  channels: { x: "x" },
  // No x map yet (the size pass): claim no height. With one (the layout
  // pass): the height the dots stack to at this width.
  measure: ({ children, scales }) =>
    scales.x === undefined ? {} : swarmStack(children, scales.x),
  // `measured` is the second call's answer: place runs in the layout pass.
  place: ({ measured }) => {
    const { top, dots } = measured as ReturnType<typeof swarmStack>;
    return dots.map(({ x, y, r }) => ({ x: x - r, y: y - top - r }));
  },
});

const rows = (w: number) =>
  withAxes(
    chart(seafood, { w })
      .flow(
        spread({ by: "lake", dir: "y", spacing: 8 }),
        swarmSelfSized({ x: "count" })
      )
      .mark(dot)
  );
export const PlaceBeeswarmSelfSizedRows: StoryObj = { render: rows(460) };
export const PlaceBeeswarmSelfSizedRowsNarrow: StoryObj = {
  render: rows(240),
};

// The same rows in a chart with a height of its own: the spread hands each
// row a share of 352 px, and each row is as tall as its dots.
export const PlaceBeeswarmSelfSizedRowsGivenHeight: StoryObj = {
  render: withAxes(
    chart(seafood, { w: 460, h: 352 })
      .flow(
        spread({ by: "lake", dir: "y", spacing: 8 }),
        swarmSelfSized({ x: "count" })
      )
      .mark(dot)
  ),
};

// Side by side: a spread in x hands each lake a share of the width, so
// each swarm has its own x map, and a narrower one stacks higher.
export const PlaceBeeswarmSelfSizedColumns: StoryObj = {
  render: withAxes(
    chart(seafood, { w: 460 })
      .flow(spread({ by: "lake", dir: "x", spacing: 12 }))
      .mark((d: any): any =>
        chart(d).flow(swarmSelfSized({ x: "count" })).mark(dot)
      )
  ),
};
