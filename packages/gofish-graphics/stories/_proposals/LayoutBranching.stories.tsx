import type { Meta, StoryObj } from "@storybook/html";
import { initializeContainer } from "../helper";
import { seafood } from "../../src/data/catch";
import {
  blank,
  chart,
  Constraint,
  layer,
  line,
  rect,
  scatter,
  spread,
  stack,
  text,
  tile,
  Tiling,
  v,
  withBounds,
} from "../../src/lib";

// PROTOTYPE stories for branching a layout on its bounds: `cases` over
// conditions written as data, and `chooseFit`, both thin helpers over
// `withBounds`. Every alternative is built before layout, as a child of one
// `withBounds`, and its function returns the one that is drawn. Not
// gallery-tagged.
const meta: Meta = { title: "Proposals/Layout Branching" };
export default meta;

// ─── Throwaway helpers (not library code) ────────────────────────────────

type Env = { w: number; h: number };
type Arg = Expr | number;
class Expr {
  constructor(readonly ev: (env: Env) => any) {}
  private op(o: Arg, f: (a: any, b: any) => any) {
    const other = lit(o);
    return new Expr((e) => f(this.ev(e), other.ev(e)));
  }
  gt = (o: Arg) => this.op(o, (a, b) => a > b);
  gtEq = (o: Arg) => this.op(o, (a, b) => a >= b);
  lt = (o: Arg) => this.op(o, (a, b) => a < b);
  ltEq = (o: Arg) => this.op(o, (a, b) => a <= b);
  and = (o: Arg) => this.op(o, (a, b) => a && b);
  or = (o: Arg) => this.op(o, (a, b) => a || b);
  not = () => new Expr((e) => !this.ev(e));
  add = (o: Arg) => this.op(o, (a, b) => a + b);
  sub = (o: Arg) => this.op(o, (a, b) => a - b);
  mul = (o: Arg) => this.op(o, (a, b) => a * b);
  div = (o: Arg) => this.op(o, (a, b) => a / b);
}
const lit = (x: Arg): Expr => (typeof x === "number" ? new Expr(() => x) : x);

/** The bounds as expression leaves. */
const bounds = { w: new Expr((e) => e.w), h: new Expr((e) => e.h) };

/** `cases([cond, layout], ...).otherwise(layout)`: every alternative is a
 *  child of one `withBounds`, and its function returns the first whose
 *  condition holds on the bounds, else the fallback. */
const cases = (...branches: [Expr, any][]) => ({
  otherwise: (fallback: any) =>
    withBounds([...branches.map(([, alt]) => alt), fallback], (b, alts) => {
      const i = branches.findIndex(([cond]) => cond.ev(b));
      return alts[i === -1 ? alts.length - 1 : i];
    }),
});

/** The first alternative whose fixed parts fit the bounds, else the last. */
const chooseFit = (alternatives: any[]) =>
  withBounds(
    alternatives,
    (_b, alts, { fits }) =>
      alts.slice(0, -1).find((alt) => fits(alt)) ?? alts[alts.length - 1]
  );

const show =
  (node: any, w: number, h: number, opts: Record<string, unknown> = {}) =>
  () => {
    const container = initializeContainer();
    node.render(container, { w, h, axes: false, legend: false, ...opts });
    return container;
  };

// ─── Shared data and pieces ──────────────────────────────────────────────

type Item = { label: string; group: string; count: number };
const sum = (ws: number[]) => ws.reduce((a, b) => a + b, 0);
const lakeNames = ["Lake A", "Lake B", "Lake C", "Lake D", "Lake E", "Lake F"];
const hues = ["#4e79a7", "#f28e2b", "#e15759", "#76b7b2", "#59a14f", "#edc948"];
const lakeColor = (lake: string) => hues[lakeNames.indexOf(lake)];

/** Total catch per lake, in lake order. */
const totals = lakeNames.map((lake) => ({
  lake,
  count: sum(seafood.filter((d) => d.lake === lake).map((d) => d.count)),
}));
const byCount = [...totals].sort((a, b) => b.count - a.count);

const cell = (d: Item) =>
  layer([
    rect({ fill: lakeColor(d.group), stroke: "white", strokeWidth: 2 }).name(
      "box"
    ),
    text({ text: d.label, fontSize: 10, fill: "white" }).name("label"),
  ]).relate(({ box, label }) => [
    Constraint.align({ x: "middle", y: "middle" }, [box, label]),
  ]);

const split = (dir: "x" | "y", weights: number[], children: any[]) =>
  stack(
    {
      dir,
      reverse: dir === "y",
      size: weights.map((w) => v(w / sum(weights))),
    },
    children
  );

// ─── 1. A binary split, wide or tall ─────────────────────────────────────

const first: Item = {
  label: byCount[0].lake,
  group: byCount[0].lake,
  count: byCount[0].count,
};
const others: Item = {
  label: "the other lakes",
  group: byCount[1].lake,
  count: sum(byCount.slice(1).map((d) => d.count)),
};
const weights = [first.count, others.count];

const binarySplit = () =>
  cases([
    bounds.w.gtEq(bounds.h),
    split("x", weights, [cell(first), cell(others)]),
  ]).otherwise(split("y", weights, [cell(first), cell(others)]));

export const SplitWide: StoryObj = { render: show(binarySplit(), 420, 220) };
export const SplitTall: StoryObj = { render: show(binarySplit(), 220, 420) };

// ─── 2. Transpose the axes when narrow ───────────────────────────────────

const transposed = () =>
  cases([
    bounds.w.gtEq(400),
    chart(totals, { axes: true })
      .flow(spread({ by: "lake", dir: "x", spacing: 8 }))
      .mark(rect({ h: "count", fill: "#4e79a7" })),
  ]).otherwise(
    chart(totals, { axes: true })
      .flow(spread({ by: "lake", dir: "y", spacing: 6 }))
      .mark(rect({ w: "count", fill: "#4e79a7" }))
  );

export const TransposeWide: StoryObj = {
  render: show(transposed(), 520, 300),
};
export const TransposeNarrow: StoryObj = {
  render: show(transposed(), 260, 420),
};

// ─── 3. Small multiples in a row or a column ─────────────────────────────

/** One lake's catch by species, the species cut to three letters so the
 *  labels fit a narrow panel. */
const panel = (lake: string) =>
  chart(
    seafood
      .filter((d) => d.lake === lake)
      .map((d) => ({ ...d, species: d.species.slice(0, 3) })),
    { axes: true }
  )
    .flow(spread({ by: "species", dir: "x", spacing: 4 }))
    .mark(rect({ h: "count", fill: lakeColor(lake) }));
const panels = () => lakeNames.slice(0, 3).map(panel);

const facets = () =>
  cases([
    bounds.w.gtEq(bounds.h),
    spread({ dir: "x", spacing: 24 }, panels()),
  ]).otherwise(spread({ dir: "y", spacing: 24 }, panels()));

export const FacetWide: StoryObj = { render: show(facets(), 640, 280) };
export const FacetTall: StoryObj = { render: show(facets(), 300, 560) };

// ─── 4. Root axes on a drawn alternative (the fact check) ────────────────

const columns = () =>
  spread(
    { dir: "x", spacing: 8, alignment: "start" },
    totals.map((d) =>
      rect({ key: d.lake, w: 28, h: v(d.count), fill: "#4e79a7" })
    )
  );
const rows = () =>
  spread(
    { dir: "y", spacing: 6, alignment: "start" },
    totals.map((d) =>
      rect({ key: d.lake, h: 18, w: v(d.count), fill: "#e15759" })
    )
  );

export const AxesOnAlternative: StoryObj = {
  render: show(
    cases([bounds.w.gtEq(400), columns()]).otherwise(rows()),
    480,
    300,
    { axes: true }
  ),
};

/** The same `cases` at a narrow size, where the rows are drawn. */
export const AxesOnAlternativeNarrow: StoryObj = {
  render: show(
    cases([bounds.w.gtEq(400), columns()]).otherwise(rows()),
    300,
    300,
    { axes: true }
  ),
};

/** The columns alone, with no branch: the control. */
export const AxesNoBranch: StoryObj = {
  render: show(columns(), 480, 300, { axes: true }),
};

// FINDING: the drawn alternative gets its key labels (the lakes) but not
// its count axis: `withBounds` has a scale of its own and claims no data
// space, so the root has no count domain to draw. The spread built at
// place time below gets neither.

/** The same columns, arranged by a spread built at place time. */
export const AxesOnLateOperator: StoryObj = {
  render: show(
    withBounds(
      totals.map((d) =>
        rect({ key: d.lake, w: 28, h: v(d.count), fill: "#4e79a7" })
      ),
      ({ w }, bars) =>
        spread({ dir: w >= 400 ? "x" : "y", spacing: 8, alignment: "start" }, bars)
    ),
    480,
    300,
    { axes: true }
  ),
};

// ─── 5. Root legend on a drawn alternative ───────────────────────────────

export const LegendOnAlternative: StoryObj = {
  render: show(
    cases([
      bounds.w.gtEq(400),
      chart(seafood)
        .flow(
          spread({ by: "lake", dir: "x", spacing: 8 }),
          stack({ by: "species", dir: "y" })
        )
        .mark(rect({ h: "count", fill: "species" })),
    ]).otherwise(
      chart(seafood)
        .flow(
          spread({ by: "species", dir: "y", spacing: 6 }),
          stack({ by: "lake", dir: "x" })
        )
        .mark(rect({ w: "count", fill: "lake" }))
    ),
    480,
    300,
    { legend: true }
  ),
};

// FINDING: the legend lists the entries of both alternatives (species and
// lakes), though only one is drawn: it is built before layout.

// ─── 6. Bar labels inside the bar, or outside it ─────────────────────────

/** Totals with two lakes made small, so their labels do not fit inside. */
const barData = totals.map((d, i) => ({
  ...d,
  count: i === 2 ? 4 : i === 4 ? 9 : d.count,
}));

const labelInside = (d: (typeof barData)[0]) =>
  layer([
    rect({ w: v(d.count), h: 20, fill: "#4e79a7" }).name("bar"),
    text({ text: `${d.count}`, fontSize: 11, fill: "white" }).name("label"),
  ]).relate(({ bar, label }) => [
    Constraint.align({ x: "end", y: "middle" }, [bar, label]),
  ]);
const labelOutside = (d: (typeof barData)[0]) =>
  spread({ dir: "x", spacing: 4, alignment: "middle" }, [
    rect({ w: v(d.count), h: 20, fill: "#4e79a7" }),
    text({ text: `${d.count}`, fontSize: 11, fill: "#333" }),
  ]);

/** The real attempt: one `chooseFit` per bar, in a data-driven column.
 *  WALL: each `withBounds` claims nothing, so it fills an equal share of
 *  the column, and it has a scale of its own, so every bar fills the full
 *  width whatever its count. (Before the engine read a node that gives
 *  each child a room as filling where it claims nothing, the share was
 *  0 px tall.) */
export const BarLabelsChooseFit: StoryObj = {
  render: show(
    spread(
      { dir: "y", spacing: 6, alignment: "start" },
      barData.map((d) => chooseFit([labelInside(d), labelOutside(d)]))
    ),
    460,
    260
  ),
};

// HAND-MADE: which bars are too short is computed here, from a guessed
// scale (the widest bar takes the plot width) and a guessed label width.
const BAR_PLOT_W = 400;
const pxPerUnit = BAR_PLOT_W / Math.max(...barData.map((d) => d.count));
const labelFits = (d: (typeof barData)[0]) =>
  d.count * pxPerUnit >= `${d.count}`.length * 7 + 8;

export const BarLabelsInsideOrOutside: StoryObj = {
  render: show(
    spread(
      { dir: "y", spacing: 6, alignment: "start" },
      barData.map((d) => (labelFits(d) ? labelInside(d) : labelOutside(d)))
    ),
    460,
    260
  ),
};

// ─── 7. Treemap labels that fit ──────────────────────────────────────────

const catchItems = seafood.map((d) => ({ ...d, name: d.species }));
const tileCell = (d: (typeof catchItems)[0], withLabel: boolean) =>
  withLabel
    ? layer([
        rect({ fill: lakeColor(d.lake), stroke: "white", strokeWidth: 1 }).name(
          "box"
        ),
        text({ text: d.name, fontSize: 11, fill: "white" }).name("label"),
      ]).relate(({ box, label }) => [
        Constraint.align({ x: "middle", y: "middle" }, [box, label]),
      ])
    : rect({ fill: lakeColor(d.lake), stroke: "white", strokeWidth: 1 });

export const TreemapLabelsThatFit: StoryObj = {
  render: show(
    chart(catchItems, { w: 460, h: 300 })
      .flow(
        tile({ size: "count", tiling: Tiling.squarify(), spacing: 0, round: false })
      )
      .mark((rows: any): any => {
        const d = Array.isArray(rows) ? rows[0] : rows;
        return chooseFit([tileCell(d, true), tileCell(d, false)]);
      }),
    460,
    300
  ),
};

// ─── 8. A full chart from 400 px, a sparkline below ──────────────────────

const ordered = totals.map((d, i) => ({ i, ...d }));
const fullOrSparkline = () =>
  cases([
    bounds.w.gtEq(400),
    chart(seafood, { axes: true })
      .flow(
        spread({ by: "lake", dir: "x", spacing: 8 }),
        stack({ by: "species", dir: "y" })
      )
      .mark(rect({ h: "count", fill: "species" })),
  ]).otherwise(
    chart(ordered, { axes: false })
      .mark(line({ x: "i", y: "count", stroke: "#4e79a7", strokeWidth: 2 }))
  );

export const SparklineWide: StoryObj = {
  render: show(fullOrSparkline(), 520, 300),
};
export const SparklineNarrow: StoryObj = {
  render: show(fullOrSparkline(), 200, 90),
};
