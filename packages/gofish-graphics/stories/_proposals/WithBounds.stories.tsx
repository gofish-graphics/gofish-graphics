import type { Meta, StoryObj } from "@storybook/html";
import { packSiblings } from "d3-hierarchy";
import { initializeContainer } from "../helper";
import { seafood } from "../../src/data/catch";
import {
  blank,
  chart,
  circle,
  Color,
  Constraint,
  Coord,
  fr,
  layer,
  line,
  maxLength,
  measure,
  rect,
  scatter,
  spread,
  Spacing,
  stack,
  text,
  tile,
  Tiling,
  v,
  withBounds,
} from "../../src/lib";

// PROTOTYPE stories for `withBounds(children, fn, options?)`: a node whose
// arrangement is a user function of its bounds, and for measured lengths in
// a plain function. Not gallery-tagged.
const meta: Meta = { title: "Proposals/With Bounds" };
export default meta;

type Dir = "x" | "y";
type Item = { label: string; group: string; count: number };
const sum = (ws: number[]) => ws.reduce((a, b) => a + b, 0);
const total = (items: Item[]) => sum(items.map((d) => d.count));

const lakeNames = ["Lake A", "Lake B", "Lake C", "Lake D", "Lake E", "Lake F"];
const speciesNames = ["Bass", "Trout", "Catfish", "Perch", "Salmon"];
const hues = ["#4e79a7", "#f28e2b", "#e15759", "#76b7b2", "#59a14f", "#edc948"];
const lakeColor = (lake: string) => hues[lakeNames.indexOf(lake)];

// Catch per lake, the largest first.
const lakes: Item[] = lakeNames
  .map((lake) => ({
    label: lake,
    group: lake,
    count: sum(seafood.filter((d) => d.lake === lake).map((d) => d.count)),
  }))
  .sort((a, b) => b.count - a.count);

// The twelve largest catches, by lake and species, largest first.
const catches: Item[] = [...seafood]
  .sort((a, b) => b.count - a.count)
  .slice(0, 12)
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

const show = (node: any, w: number, h: number) => () => {
  const container = initializeContainer();
  // The root's color legend is off: it is built before layout from every
  // child, drawn or not (see the report).
  node.render(container, { w, h, axes: false, legend: false });
  return container;
};

// ─── 1. A binary split at two sizes ──────────────────────────────────────

const others: Item = {
  label: "the other lakes",
  group: lakes[1].group,
  count: total(lakes.slice(1)),
};
const binarySplit = () =>
  withBounds([cell(lakes[0]), cell(others)], ({ w, h }, [a, b]) =>
    split(w >= h ? "x" : "y", [lakes[0].count, others.count], [a, b])
  );

export const BinarySplitWide: StoryObj = {
  render: show(binarySplit(), 420, 200),
};
export const BinarySplitTall: StoryObj = {
  render: show(binarySplit(), 200, 360),
};

// ─── 2. A binary treemap as a recursive user function ────────────────────

/** Halve `items` at the point whose first part's weight is nearest half,
 *  and split each half the same way inside its own bounds. */
const binaryTreemap = (items: Item[]): any => {
  if (items.length === 1) return cell(items[0]);
  const half = total(items) / 2;
  let k = 1;
  for (let i = 1; i < items.length; i++)
    if (
      Math.abs(total(items.slice(0, i)) - half) <
      Math.abs(total(items.slice(0, k)) - half)
    )
      k = i;
  const [first, second] = [items.slice(0, k), items.slice(k)];
  return withBounds(
    [binaryTreemap(first), binaryTreemap(second)],
    ({ w, h }, [a, b]) =>
      split(w >= h ? "x" : "y", [total(first), total(second)], [a, b])
  );
};

export const BinaryTreemap: StoryObj = {
  render: show(binaryTreemap(catches), 480, 320),
};

// ─── 3. Small multiples in as many columns as fit ────────────────────────

/** One panel per lake: its name over a bar per species. The bars have
 *  data heights and no size of their own, so every panel the arrangement
 *  holds shares one scale, fit to the bounds. */
const panel = (lake: string) =>
  spread({ dir: "y", spacing: 4, alignment: "start" }, [
    text({ text: lake, fontSize: 11 }),
    chart(seafood.filter((d) => d.lake === lake), { axes: { x: false } })
      .flow(spread({ by: "species", dir: "x", spacing: 4 }))
      .mark(rect({ w: 22, h: "count", fill: lakeColor(lake) })),
  ]);

const smallMultiples = () =>
  withBounds(lakeNames.map(panel), ({ w }, panels) => {
    const cols = Math.max(1, Math.floor(w / 165));
    const rows: any[][] = [];
    for (let i = 0; i < panels.length; i += cols)
      rows.push(panels.slice(i, i + cols));
    return spread(
      { dir: "y", spacing: 16, alignment: "start" },
      rows.map((row) =>
        spread({ dir: "x", spacing: 16, alignment: "start" }, row)
      )
    );
  });

export const SmallMultiplesWide: StoryObj = {
  render: show(smallMultiples(), 520, 300),
};
export const SmallMultiplesNarrow: StoryObj = {
  render: show(smallMultiples(), 340, 420),
};

// ─── 4. A full chart from 400 px, a sparkline below ──────────────────────

const ordered = lakeNames.map((lake, i) => ({
  i,
  lake,
  count: lakes.find((d) => d.label === lake)!.count,
}));

const fullOrSparkline = () =>
  withBounds(
    [
      chart(seafood, { axes: true })
        .flow(
          spread({ by: "lake", dir: "x", spacing: 8 }),
          stack({ by: "species", dir: "y" })
        )
        .mark(rect({ h: "count", fill: "species" })),
      chart(ordered, { axes: false })
        .flow(scatter({ by: "lake", x: "i", y: "count" }))
        .mark(blank())
        .layer(line({ stroke: "#4e79a7", strokeWidth: 2 })),
    ],
    ({ w }, [full, sparkline]) => (w >= 400 ? full : sparkline)
  );

export const FullChartWide: StoryObj = {
  render: show(fullOrSparkline(), 520, 260),
};
export const SparklineNarrow: StoryObj = {
  render: show(fullOrSparkline(), 240, 48),
};

// ─── 5. Squarify as rows of shares, beside the built-in ──────────────────

const PHI = (1 + Math.sqrt(5)) / 2;
type Plan = { dir: Dir; row: number[]; rest?: Plan };

/** The squarify row rule (Bruls et al. 2000, as d3's squarifyRatio), over
 *  child indices: add children to the row while its worst aspect ratio
 *  does not get worse. A wide room gets a column at its left, a tall room
 *  a row at its top. */
function squarifyPlan(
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
const weightsOf = (plan?: Plan, weights: number[] = []): number =>
  plan ? sum(plan.row.map((i) => weights[i])) + weightsOf(plan.rest, weights) : 0;

const drawPlan = (plan: Plan, cells: any[], weights: number[]): any => {
  const row = split(
    across(plan.dir),
    plan.row.map((i) => weights[i]),
    plan.row.map((i) => cells[i])
  );
  if (!plan.rest) return row;
  return split(
    plan.dir,
    [sum(plan.row.map((i) => weights[i])), weightsOf(plan.rest, weights)],
    [row, drawPlan(plan.rest, cells, weights)]
  );
};

const SQ_W = 360;
const SQ_H = 300;
const weights = catches.map((d) => d.count);
const userSquarify = withBounds(
  catches.map(cell),
  ({ w, h }, cells) =>
    drawPlan(
      squarifyPlan(weights, weights.map((_, i) => i), [w, h])!,
      cells,
      weights
    ),
  { w: SQ_W, h: SQ_H }
);
const builtinSquarify = chart(catches, { w: SQ_W, h: SQ_H })
  .flow(
    tile({
      size: "count",
      tiling: Tiling.squarify(),
      spacing: 0,
      round: false,
    })
  )
  .mark((rows: any) => cell(Array.isArray(rows) ? rows[0] : rows));

export const SquarifyBesideBuiltin: StoryObj = {
  render: () => {
    const container = initializeContainer();
    spread({ dir: "x", spacing: 24, alignment: "start" }, [
      userSquarify,
      builtinSquarify,
    ]).render(container, { axes: false });
    return container;
  },
};

// ─── 6. A force layout inside the bounds ─────────────────────────────────

/** Discs that push apart where they overlap, are pulled to the middle,
 *  and are kept inside the bounds: a hand-written relaxation in pixels. */
function relax(radii: number[], w: number, h: number): [number, number][] {
  const p: [number, number][] = radii.map((_, i) => {
    const a = i * 2.39996;
    const d = 6 * Math.sqrt(i + 1);
    return [w / 2 + d * Math.cos(a), h / 2 + d * Math.sin(a)];
  });
  for (let step = 0; step < 300; step++) {
    for (let i = 0; i < p.length; i++) {
      // The pull is weaker along the long side, so the cloud takes the
      // shape of the bounds.
      p[i][0] += (w / 2 - p[i][0]) * 0.02 * (Math.min(w, h) / w) ** 2;
      p[i][1] += (h / 2 - p[i][1]) * 0.02 * (Math.min(w, h) / h) ** 2;
      for (let j = i + 1; j < p.length; j++) {
        const dx = p[j][0] - p[i][0];
        const dy = p[j][1] - p[i][1];
        const d = Math.hypot(dx, dy) || 1e-6;
        const overlap = radii[i] + radii[j] + 2 - d;
        if (overlap <= 0) continue;
        const ux = dx / d;
        const uy = dy / d;
        p[i][0] -= (ux * overlap) / 2;
        p[i][1] -= (uy * overlap) / 2;
        p[j][0] += (ux * overlap) / 2;
        p[j][1] += (uy * overlap) / 2;
      }
    }
    for (let i = 0; i < p.length; i++) {
      p[i][0] = Math.min(Math.max(p[i][0], radii[i]), w - radii[i]);
      p[i][1] = Math.min(Math.max(p[i][1], radii[i]), h - radii[i]);
    }
  }
  return p;
}

const discRadii = seafood.map((d) => 3 + Math.sqrt(d.count) * 2.2);
const forceLayout = () =>
  withBounds(
    seafood.map((d, i) =>
      circle({ r: discRadii[i], fill: lakeColor(d.lake), opacity: 0.85 })
    ),
    ({ w, h }, discs) => {
      const at = relax(discRadii, w, h);
      return layer(discs).relate(() =>
        discs.map((disc, i) =>
          Constraint.position({ x: at[i][0], y: at[i][1] }, [disc])
        )
      );
    }
  );

export const ForceWide: StoryObj = { render: show(forceLayout(), 480, 240) };
export const ForceTall: StoryObj = { render: show(forceLayout(), 240, 400) };

// ─── 7. One box with its own scale, beside a bar chart ───────────────────

const lakeBars = (rows: typeof seafood, fill: string) =>
  chart(rows)
    .flow(spread({ by: "lake", dir: "x", spacing: 6 }))
    .mark(rect({ w: 18, h: "count", fill }));

export const BesideABarChart: StoryObj = {
  render: () => {
    const container = initializeContainer();
    spread({ dir: "x", spacing: 32, alignment: "start" }, [
      lakeBars(seafood, "#4e79a7"),
      withBounds(
        [
          lakeBars(
            seafood.filter((d) => d.species === "Bass"),
            "#e15759"
          ),
          lakeBars(
            seafood.filter((d) => d.species === "Trout"),
            "#59a14f"
          ),
        ],
        ({ w, h }, [bass, trout]) =>
          spread(
            { dir: w >= h ? "x" : "y", spacing: 12, alignment: "start" },
            [bass, trout]
          ),
        { w: 300, h: 200 }
      ),
    ]).render(container, { w: 560, h: 240, axes: false, legend: false });
    return container;
  },
};

// ─── 8. The split under a polar coordinate space ─────────────────────────

// WALL: inside the coordinate space the bounds are in the space's units
// (w = 2π radians of theta, h = 120 of radius), so `w >= h` compares an
// angle with a length; the split runs along the radius.

export const BinarySplitPolar: StoryObj = {
  render: () => {
    const container = initializeContainer();
    layer({ coord: Coord.polar(), w: 300, h: 300 }, [binarySplit()]).render(
      container,
      { axes: false }
    );
    return container;
  },
};

// ─── 9. A row pitched by its widest child, as a plain function ───────────

/** Every child starts the same distance after the one before it: the
 *  widest child's width plus `gap`. The distance is a length read off the
 *  children, in the scale, so the row's claim is derived by the solver. */
const pitched = ({ gap = 8 }: { gap?: number }, children: any[]) => {
  const pitch = maxLength(...children.map((c) => measure(c).w)).add(gap);
  return layer(children).relate(() => [
    Constraint.align({ y: "start" }, children),
    Constraint.distribute(
      { dir: "x", spacing: Spacing.pitch(pitch, { at: "start" }) },
      children
    ),
  ]);
};

const barWidths = [3, 1, 4, 1, 5, 9, 2, 6];
export const PitchedBars: StoryObj = {
  render: show(
    withBounds(
      barWidths.map((w) => rect({ w: v(w), h: 100, fill: "#f2cf57" })),
      (_bounds, bars) => pitched({ gap: 6 }, bars)
    ),
    400,
    120
  ),
};

// ─── 10. Slice and dice with fr shares only ──────────────────────────────

/** Lakes side by side, each an fr share of the width by its catch, and in
 *  each lake its species one above the other, each an fr share of the
 *  height. WALL: `stack` adds data amounts and rejects an `fr` part, so the
 *  chains are spreads with no gap. */
const sliceDice = () =>
  spread(
    { dir: "x", spacing: 0 },
    lakes.map((lake) =>
      spread(
        { dir: "y", spacing: 0, w: fr(lake.count) },
        speciesNames.map((species) => {
          const count =
            seafood.find((d) => d.lake === lake.label && d.species === species)
              ?.count ?? 0;
          return rect({
            h: fr(count),
            fill: hues[speciesNames.indexOf(species)],
            stroke: "white",
            strokeWidth: 1,
          });
        })
      )
    )
  );

export const SliceDice: StoryObj = {
  render: () => {
    const container = initializeContainer();
    layer({ w: 480, h: 300 }, [sliceDice()]).render(container, {
      axes: false,
    });
    return container;
  },
};

// ─── 11. Circle packing without padding, as a plain function ─────────────

/** Front-chain packing (d3's packSiblings) of the radii in data units, so
 *  every position is a datum in the same unit as the radii, and the
 *  layer's claim is derived from them. WALL: the discs are drawn in one
 *  unit (they touch), but the layer claims only the hull of its datum
 *  positions, not the discs around them, so the fit maps the corners'
 *  range to the bounds and the discs spill past it. */
const packed = (items: typeof seafood) => {
  const discs = packSiblings(
    items.map((d) => ({ r: Math.sqrt(d.count), x: 0, y: 0, d }))
  );
  return layer(
    discs.map((c) =>
      circle({
        x: v(c.x - c.r),
        y: v(c.y - c.r),
        w: v(2 * c.r),
        fill: lakeColor(c.d.lake),
        opacity: 0.85,
      })
    )
  );
};

export const CirclePack: StoryObj = {
  render: show(packed(seafood), 360, 360),
};

// ─── 12. Legend beside the plot, or below it ─────────────────────────────

/** The first alternative whose fixed parts fit the bounds, else the last:
 *  a few lines on top of `withBounds` and its `fits` test. */
const choose = (children: any[], alternatives: ((kids: any[]) => any)[]) =>
  withBounds(children, (_bounds, kids, { fits }) => {
    for (const alt of alternatives.slice(0, -1)) {
      const layout = alt(kids);
      if (fits(layout)) return layout;
    }
    return alternatives[alternatives.length - 1](kids);
  });

const plot = () =>
  chart(seafood, { w: 300, h: 140, color: Color.palette(hues) })
    .flow(
      spread({ by: "lake", dir: "x", spacing: 8 }),
      stack({ by: "species", dir: "y" })
    )
    .mark(rect({ h: "count", fill: "species" }));
const legend = () =>
  spread(
    { dir: "y", spacing: 4, alignment: "start" },
    speciesNames.map((s, i) =>
      spread({ dir: "x", spacing: 4, alignment: "middle" }, [
        rect({ w: 10, h: 10, fill: hues[i] }),
        text({ text: s, fontSize: 11 }),
      ])
    )
  );
const plotAndLegend = () =>
  choose(
    [plot(), legend()],
    [
      ([p, l]) => spread({ dir: "x", spacing: 16, alignment: "end" }, [p, l]),
      ([p, l]) =>
        spread({ dir: "y", spacing: 12, alignment: "start" }, [p, l]),
    ]
  );

export const LegendBeside: StoryObj = {
  render: show(plotAndLegend(), 460, 300),
};
export const LegendBelow: StoryObj = {
  render: show(plotAndLegend(), 360, 320),
};
