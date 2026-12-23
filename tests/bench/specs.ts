/**
 * Synthetic micro-benchmark spec generators.
 *
 * Each family is a function of a single scale parameter `n` that builds a
 * `chart(...)` and returns a `BenchSpec` whose `render` paints it into a
 * container. The bench runner (`tests/harness/bench-runner.ts`) sweeps `n` over
 * a family and records the per-pass timings reported by the engine's perf
 * instrumentation, so we can read off the practical asymptotics of each layout
 * pass (resolve / solve / lower / paint) against problem size.
 *
 * Families are chosen to isolate distinct layout-engine stressors:
 *  - `spread` / `stack` — a flat array of `n` sibling marks under one operator
 *    (the common "many leaves, one branch point" case; stack additionally sums
 *    `n` sizes into a position).
 *  - `scatter` — `n` independently positioned points (posScale over `n` rows).
 *  - `grid` — ⌈√n⌉ groups × ⌈√n⌉ leaves: a two-level nest, i.e. many *branch
 *    points* each with many children (the σ-solve fan-out case).
 *  - `nest` — a chain of `depth` nested single-child facets: pure recursion /
 *    scope-nesting depth, swept independently of leaf count.
 *  - `axes` — the `scatter` workload with its default axes, so the cost of
 *    axis inference and rendering is tracked as its own number.
 *  - `line` — one path through the `scatter` points: `n` rows and `n` placed
 *    points, drawn as a single mark.
 *  - `bars` / `histogram` — many rows, few marks: `n` rows summed into 48
 *    stacked bars, or counted into 40 bins. The mark count stays fixed as `n`
 *    grows, so they time the data part (grouping, channel aggregation).
 *    That part runs before the first instrumented pass, so read it off
 *    `wallMs`: the per-pass times and their total stay flat.
 *  - `grid-axes` — the `grid` workload with its default axes: a chart nested
 *    in every group, each drawing its own axes, so the cost of axes on by
 *    default (#1110) across nested charts is tracked too.
 *
 * Each entry of `countFamilies` states its own `maxN`, where its normal sweep
 * ends: the families whose scene stays small go to a million rows.
 *
 * Every other family pins `axes: false`. `chart()` draws axes by default
 * (#1110), and that per-chart cost, multiplied by the nested `chart()` per
 * cell in `grid` and `nest`, would swamp the layout work these families
 * exist to measure.
 *
 * This module is imported by the harness Vite server (which aliases
 * `gofish-graphics` to the package source), so it always runs against
 * instrumented engine code.
 */

import {
  Binning,
  chart,
  circle,
  field,
  line,
  partition,
  rect,
  scatter,
  spread,
  stack,
} from "gofish-graphics";

export type RenderOpts = { w: number; h: number };

export type BenchSpec = {
  /** Render into `container`; resolves when the chart has painted. */
  render: (container: HTMLElement, opts: RenderOpts) => Promise<unknown>;
};

/** The spec of a family at scale `n`. */
export type CountSpec = (n: number) => BenchSpec;

/** A family parameterized by a single scale `n`. */
export type CountFamily = {
  spec: CountSpec;
  /** The largest `n` of the family's normal sweep (`--n` overrides it). */
  maxN: number;
};

/** Deterministic synthetic value in [10, 60) — no RNG, so sweeps are stable. */
const val = (i: number): number => 10 + (i % 50);

const rows = (n: number): { i: number; v: number }[] =>
  Array.from({ length: n }, (_, i) => ({ i, v: val(i) }));

/** `n` rects spread along x — flat fan-out, one branch point. */
const spreadFamily: CountSpec = (n) => ({
  render: (container, { w, h }) =>
    chart(rows(n), { axes: false })
      .flow(spread({ dir: "x", spacing: 1 }))
      .mark(rect({ w: 4, h: "v" }))
      .render(container, { w, h }),
});

/** `n` rects stacked along y — flat fan-out plus an `n`-way position sum. */
const stackFamily: CountSpec = (n) => ({
  render: (container, { w, h }) =>
    chart(rows(n), { axes: false })
      .flow(stack({ dir: "y" }))
      .mark(rect({ w: 20, h: "v" }))
      .render(container, { w, h }),
});

const points = (n: number): { x: number; y: number }[] =>
  Array.from({ length: n }, (_, i) => ({ x: i, y: val(i) + (i % 7) }));

/** `n` independently positioned points — posScale over `n` rows — with or
 *  without the chart's axes: `axes` minus `scatter` is the axis cost. */
const scatterWith =
  (axes: boolean): CountSpec =>
  (n) => ({
    render: (container, { w, h }) =>
      chart(points(n), { axes })
        .flow(scatter({ x: "x", y: "y" }))
        .mark(circle({ r: 2 }))
        .render(container, { w, h }),
  });

/** One line path through the same `n` points as `scatter`. */
const lineFamily: CountSpec = (n) => ({
  render: (container, { w, h }) =>
    chart(points(n), { axes: false })
      .flow(scatter({ x: "x", y: "y" }))
      .mark(line())
      .render(container, { w, h }),
});

/** `n` catches summed into 6 lakes × 8 species = 48 stacked bars (all present
 *  from `n` = 48), plus the legend of the species. The rows are built outside
 *  `render`, so they are not timed. */
const barsFamily: CountSpec = (n) => {
  const data = Array.from({ length: n }, (_, i) => ({
    lake: `lake ${i % 6}`,
    species: `species ${Math.floor(i / 6) % 8}`,
    count: val(i),
  }));
  return {
    render: (container, { w, h }) =>
      chart(data, { axes: false })
        .flow(
          spread({ by: "lake", dir: "x" }),
          stack({ by: "species", dir: "y" })
        )
        .mark(rect({ h: "count", fill: "species" }))
        .render(container, { w, h }),
  };
};

/** `n` values in [0, 100) counted into 40 bins (all present from `n` = 100).
 *  The rows are built outside `render`, so they are not timed. */
const histogramFamily: CountSpec = (n) => {
  // 37 and 400 share no factor, so the values cover [0, 100) out of order.
  const data = Array.from({ length: n }, (_, i) => ({
    x: ((i * 37) % 400) / 4,
  }));
  return {
    render: (container, { w, h }) =>
      chart(data, { axes: false })
        .flow(partition({ by: field("x").bin(Binning.step(2.5)), dir: "x" }))
        .mark(rect({ h: field("x").count() }))
        .render(container, { w, h }),
  };
};

/** ⌈√n⌉ groups × ⌈√n⌉ leaves — many branch points, each with many children
 *  — with or without every chart's axes: `grid-axes` minus `grid` is the
 *  axis cost across nested charts. */
const gridWith =
  (axes: boolean): CountSpec =>
  (n) => {
    const side = Math.max(1, Math.ceil(Math.sqrt(n)));
    return {
      render: (container, { w, h }) => {
        const data = Array.from({ length: side * side }, (_, k) => ({
          g: Math.floor(k / side),
          i: k % side,
          v: val(k),
        }));
        return chart(data, { axes })
          .flow(spread({ by: "g", dir: "x", spacing: 4 }))
          .mark((d: any) =>
            chart(d, { axes })
              .flow(spread({ by: "i", dir: "y", spacing: 1 }))
              .mark(rect({ w: 4, h: 4 }))
          )
          .render(container, { w, h });
      },
    };
  };

/** A family that places every row: past this the DOM and paint take many
 *  seconds per render. */
const PER_ROW_MAX_N = 30_000;
/** A family whose scene stays small, so only the data grows. */
const FEW_MARKS_MAX_N = 1_000_000;

/** All count-parameterized families, keyed by name. */
export const countFamilies: Record<string, CountFamily> = {
  spread: { spec: spreadFamily, maxN: PER_ROW_MAX_N },
  stack: { spec: stackFamily, maxN: PER_ROW_MAX_N },
  scatter: { spec: scatterWith(false), maxN: PER_ROW_MAX_N },
  line: { spec: lineFamily, maxN: PER_ROW_MAX_N },
  grid: { spec: gridWith(false), maxN: PER_ROW_MAX_N },
  axes: { spec: scatterWith(true), maxN: PER_ROW_MAX_N },
  "grid-axes": { spec: gridWith(true), maxN: PER_ROW_MAX_N },
  bars: { spec: barsFamily, maxN: FEW_MARKS_MAX_N },
  histogram: { spec: histogramFamily, maxN: FEW_MARKS_MAX_N },
};

/**
 * A chain of `depth` nested single-child facets (each level spreads a one-row
 * partition into the next), terminating in a single rect. Isolates recursion /
 * scope-nesting depth from leaf count.
 */
export const nestFamily = (depth: number): BenchSpec => {
  const build = (level: number): any => {
    const data = [{ i: 0, v: 30 }];
    if (level <= 0) {
      return chart(data, { axes: false })
        .flow(spread({ dir: "x" }))
        .mark(rect({ w: 8, h: "v" }));
    }
    return chart(data, { axes: false })
      .flow(spread({ dir: "x" }))
      .mark(() => build(level - 1));
  };
  return {
    render: (container, { w, h }) => build(depth).render(container, { w, h }),
  };
};
