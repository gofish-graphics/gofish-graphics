import type { Meta, StoryObj } from "@storybook/html";
import { initializeContainer } from "../helper";
import { seafood } from "../../src/data/catch";
import {
  chart,
  spread,
  stack,
  table,
  rect,
  text,
  derive,
  layer,
  field,
  Color,
  percent, Coord,
} from "../../src/lib";
import type { LabelPosition } from "../../src/ast/labels/labelPlacement";
import data from "vega-datasets";
import { titanicPassengers } from "../../src/data/titanicPassengers";

const meta: Meta = {
  title: "Forward Syntax/Labels",
  argTypes: {
    w: { control: { type: "number", min: 100, max: 1000, step: 10 } },
    h: { control: { type: "number", min: 100, max: 1000, step: 10 } },
  },
};
export default meta;

type Args = { w: number; h: number };

// ─── default (no position) ────────────────────────────────────────────────────
// Infers the best position based on shape geometry.

export const Default: StoryObj<Args> = {
  name: "Position: default",
  args: { w: 400, h: 300 },
  render: (args) => {
    const container = initializeContainer();
    chart(seafood, { w: args.w, h: args.h })
      .flow(spread({ by: "lake",  dir: "x" }))
      .mark(rect({ h: "count" }).label(field("count").sum()))
      .render(container);
    return container;
  },
};

// ─── center ───────────────────────────────────────────────────────────────────
// Centred within the shape. Auto-contrasts against the fill.

export const Center: StoryObj<Args> = {
  name: "Position: center",
  args: { w: 400, h: 300 },
  tags: ["gallery"],
  parameters: {
    gallery: {
      title: "Stacked Bar with Centered Labels",
      description: "Catch counts by lake stacked by species, with each segment's value centered inside it in auto-contrasting text.",
    },
  },
  render: (args) => {
    const container = initializeContainer();
    chart(seafood, { w: args.w, h: args.h })
      .flow(
        spread({ by: "lake",  dir: "x" }),
        stack({ by: "species",  dir: "y" })
      )
      .mark(
        rect({ h: "count", fill: "species" }).label("count", {
          placement: "center",
          font: { size: 10 },
        })
      )
      .render(container);
    return container;
  },
};

// ─── outset (top) ─────────────────────────────────────────────────────────────
// Sits above the top edge of the shape.

export const Above: StoryObj<Args> = {
  name: "Position: outset (top)",
  args: { w: 400, h: 300 },
  render: (args) => {
    const container = initializeContainer();
    chart(seafood, { w: args.w, h: args.h })
      .flow(spread({ by: "lake",  dir: "x" }))
      .mark(rect({ h: "count" }).label(field("count").sum(), { placement: "outset" }))
      .render(container);
    return container;
  },
};

// ─── outset-bottom ────────────────────────────────────────────────────────────
// Sits below the bottom edge of each segment.

export const Below: StoryObj<Args> = {
  name: "Position: outset-bottom",
  args: { w: 400, h: 390 },
  render: (args) => {
    const container = initializeContainer();
    chart(seafood, { axes: false, w: args.w, h: args.h })
      .flow(
        spread({ by: "lake", dir: "y", spacing: 48 }),
        stack({ by: "species",  dir: "x" })
      )
      .mark(
        rect({ w: "count", fill: "species" }).label("count", {
          placement: "outset-bottom",
          font: { size: 9 },
        })
      )
      .render(container);
    return container;
  },
};

// ─── outset-left ──────────────────────────────────────────────────────────────
// Sits to the left of each segment.

export const Left: StoryObj<Args> = {
  name: "Position: outset-left",
  args: { w: 400, h: 300 },
  render: (args) => {
    const container = initializeContainer();
    chart(seafood, { axes: false, w: args.w, h: args.h })
      .flow(
        spread({ by: "lake",  dir: "y" }),
        spread({ by: "species",  dir: "x", spacing: 25 })
      )
      .mark(
        rect({ w: "count", fill: "species" }).label("count", {
          placement: "outset-left",
          font: { size: 9 },
          offset: 13,
        })
      )
      .render(container);
    return container;
  },
};

// ─── outset-right ─────────────────────────────────────────────────────────────
// Sits to the right of the shape. Natural for horizontal bars.

export const Right: StoryObj<Args> = {
  name: "Position: outset-right",
  args: { w: 400, h: 300 },
  render: (args) => {
    const container = initializeContainer();
    chart(seafood, { w: args.w, h: args.h })
      .flow(spread({ by: "lake",  dir: "y" }))
      .mark(rect({ w: "count" }).label(field("count").sum(), { placement: "outset-right", offset: 15 }))
      .render(container);
    return container;
  },
};

// ─── outset-top-start ─────────────────────────────────────────────────────────
// Above the bar, label anchored at the left edge (start). Good for x-stacked bars.

export const AboveStart: StoryObj<Args> = {
  name: "Position: outset-top-start",
  args: { w: 500, h: 300 },
  render: (args) => {
    const container = initializeContainer();
    chart(seafood, { w: args.w, h: args.h })
      .flow(
        spread({ by: "lake", dir: "x", spacing: 24 }),
        spread({ by: "species",  dir: "x", spacing: 0 })
      )
      .mark(
        rect({ h: "count", fill: "species" }).label("count", {
          placement: "outset-top-start",
          font: { size: 9 },
        })
      )
      .render(container);
    return container;
  },
};

// ─── outset-top-end ───────────────────────────────────────────────────────────
// Above the bar, label anchored at the right edge (end). Good for x-stacked bars.

export const AboveEnd: StoryObj<Args> = {
  name: "Position: outset-top-end",
  args: { w: 500, h: 300 },
  render: (args) => {
    const container = initializeContainer();
    chart(seafood, { w: args.w, h: args.h })
      .flow(
        spread({ by: "lake", dir: "x", spacing: 24 }),
        spread({ by: "species",  dir: "x", spacing: 0 })
      )
      .mark(
        rect({ h: "count", fill: "species" }).label("count", {
          placement: "outset-top-end",
          font: { size: 9 },
        })
      )
      .render(container);
    return container;
  },
};

// ─── All positions grid ────────────────────────────────────────────────────────
// The same bars once per position, each captioned with its position, two to
// a row (a position beside its counterpart) so they can be compared side by
// side. A row lines its cells up by their outer boxes, labels included, so the
// caption is layered at a fixed height above the chart rather than spread
// above the cell: labels above the bars then sit under the caption instead of
// pushing the plot down. A layer places the chart by its outer box, so the
// caption starts at its left edge and its height counts from its bottom edge,
// labels to the left of or below the bars included.

const ALL_POSITIONS: LabelPosition[] = [
  "center",
  "outset",
  "inset-top",
  "inset-bottom",
  "inset-left",
  "inset-right",
  "inset-top-start",
  "inset-top-end",
  "outset-top",
  "outset-bottom",
  "outset-left",
  "outset-right",
  "outset-top-start",
  "outset-top-end",
];

/** A chart captioned above with `caption`. */
const captioned = (caption: string, body: any) =>
  spread({ dir: "y", spacing: 16, alignment: "start" }, [
    text({ text: caption, font: { size: 12, family: "monospace" } }),
    body,
  ]);

export const AllPositions: StoryObj = {
  name: "All positions – comparison",
  render: () => {
    const container = initializeContainer();
    const cell = (position: LabelPosition) =>
      layer([
        chart(seafood, { axes: false, w: 300, h: 100 })
          .flow(spread({ by: "lake", dir: "x" }))
          .mark(
            rect({ h: "count" }).label(field("count").sum(), {
              placement: position,
              font: { size: 9 },
            })
          ),
        // 132 px above the bottom of the chart: 32 px above its 100 px plot
        // when no labels hang below the bars.
        text({
          x: 0,
          y: 132,
          text: position,
          font: { size: 12, family: "monospace" },
        }),
      ]);
    const rows = Array.from({ length: ALL_POSITIONS.length / 2 }, (_, i) =>
      spread({ dir: "x", spacing: 48, alignment: "start" }, [
        cell(ALL_POSITIONS[2 * i]),
        cell(ALL_POSITIONS[2 * i + 1]),
      ])
    );
    spread({ dir: "y", spacing: 40, alignment: "start" }, rows).render(
      container
    );
    return container;
  },
};

// ─── Label on spread (group label) ────────────────────────────────────────────
// `.label(accessor, options?)` chained on the operator (not the mark): each
// split leaf (a lake's rows) gets its produced node stamped with the leaf's
// own subdata and a deferred label — resolveLabels then keeps the label at
// the group level instead of propagating it down to each species bar.
// Result: one label per lake group, centred above the pair of bars. `"lake"`
// is constant across every row in the group (it's the `by` field itself), so
// the bare-string accessor just works — no aggregate needed.

export const LabelOnSpread: StoryObj<Args> = {
  name: "Label on Spread",
  args: { w: 500, h: 300 },
  render: (args) => {
    const container = initializeContainer();
    chart(seafood, { axes: false, w: args.w, h: args.h })
      .flow(
        spread({ by: "lake", dir: "x", spacing: 50 }).label("lake", {
          placement: "outset-top-start",
          font: { size: 13 },
          rotate: 60,
        })
      )
      .mark(async (d: any) => {
        return chart(d, { axes: false })
          .flow(spread({ by: "species", dir: "x", spacing: 0 }))
          .mark(rect({ h: "count" as any, fill: "species" as any }))
          .resolve();
      })
      .render(container);
    return container;
  }
};

// ─── Label on stack (per-group label, #702) ───────────────────────────────────
// `.label(accessor)` chained directly on a `stack({by, dir})` operator: each
// class's leaf produces one rect, stamped with that leaf's own rows and a
// deferred label reading `pclass` off the group's rows — one label per
// stacked segment, no manual datum-stamping workaround needed. `"pclass"` is
// constant across every row in the group (it's the `by` field itself), so
// the bare-string accessor just works — no aggregate needed.

export const LabelOnStackOperator: StoryObj<Args> = {
  name: "Label on Stack operator (per-group)",
  args: { h: 300 },
  render: (args) => {
    const container = initializeContainer();
    chart(titanicPassengers, { axes: false, h: args.h })
      .flow(
        stack({ by: "pclass", dir: "y" }).label("pclass", {
          placement: "center",
          font: { size: 14 },
          color: "white",
        })
      )
      .mark(rect({ w: 120, h: field("survived").count() }))
      .render(container);
    return container;
  }
};

// ─── Label on stack (group-total aggregate label, #702 redesign) ─────────────
// `.label(field("count").sum())` chained directly on a `stack({by, dir})`
// operator: the accessor is a `field(...)` aggregate, not a bare field name,
// so it folds each group's rows to their SUM rather than requiring the field
// to be constant across the group. One label per stacked class, showing the
// class's total passenger count (not any single row's value).

export const LabelOnStackAggregate: StoryObj<Args> = {
  name: "Label on Stack operator (group total)",
  args: { h: 300 },
  render: (args) => {
    const container = initializeContainer();
    chart(titanicPassengers, { axes: false, h: args.h })
      .flow(
        stack({ by: "pclass", dir: "y" }).label(field("survived").count(), {
          placement: "center",
          font: { size: 14 },
          color: "white",
        })
      )
      .mark(rect({ w: 120, h: field("survived").count() }))
      .render(container);
    return container;
  }
};

// ─── Heatmap center ────────────────────────────────────────────────────────────

const heatData = ["Mon", "Tue", "Wed", "Thu", "Fri"].flatMap((day, di) =>
  ["9am", "12pm", "3pm"].map((hour, hi) => ({
    day,
    hour,
    value: [42, 78, 55, 91, 33, 67, 24, 89, 61, 15, 74, 48, 36, 83, 70][
      di * 3 + hi
    ],
  }))
);

export const HeatmapWithLabels: StoryObj<Args> = {
  name: "Heatmap – center labels (auto-contrast)",
  args: { w: 420, h: 280 },
  tags: ["gallery"],
  parameters: {
    gallery: {
      title: "Labeled Heatmap",
      description: "A day-by-hour heatmap shaded along a blue gradient with each cell's value labeled in auto-contrasting text.",
    },
  },
  render: (args) => {
    const container = initializeContainer();
    chart(heatData, { scales: { continuous: { color: Color.gradient(["#e0f3ff", "#08519c"]) } }, w: args.w, h: args.h })
      .flow(table({ by: { x: "hour", y: "day" },  spacing: 4 }))
      .mark(
        rect({ fill: "value" }).label("value", { placement: "center", font: { size: 11 } })
      )
      .render(container);
    return container;
  },
};

// ─── Rotated labels ────────────────────────────────────────────────────────────
// Labels rotate clockwise for positive values, pivoting at the label's center.

export const Rotated: StoryObj = {
  name: "Rotate: diagonal labels",
  render: () => {
    const container = initializeContainer();
    spread(
      { dir: "y", spacing: 64, alignment: "start" },
      [45, -30, 0].map((rotate) =>
        captioned(
          `rotate: ${rotate}°`,
          chart(seafood, { w: 400, h: 180 })
            .flow(spread({ by: "lake", dir: "x" }))
            .mark(
              rect({ h: "count" }).label(field("count").sum(), {
                placement: "outset-top",
                rotate,
              })
            )
        )
      )
    ).render(container);
    return container;
  },
};

// ─── Normalized stacked bar (population by age + gender) ──────────────────────
// Mirrors https://vega.github.io/vega-lite/examples/stacked_bar_h_normalized_labeled.html
// Each horizontal bar represents one age group; segments are Male / Female,
// normalized so every row spans 100%. Labels show the raw people count inside
// each segment in white text.

export const NormalizedStackedBarWithLabels: StoryObj<Args> = {
  name: "Normalized stacked bar – center labels",
  // Vega-Lite's size: `height: {step: 17}` over the 19 age groups, and a
  // continuous x is 300 px wide, Vega-Lite's default (its compiled
  // stacked_bar_h_normalized_labeled plot is 300 × 323).
  args: { w: 300, h: 19 * 17 },
  loaders: [async () => ({ population: await data["population.json"]() })],
  tags: ["gallery"],
  parameters: {
    gallery: {
      title: "Normalized Stacked Bar with Labels",
      description: "US population by age group split into Male and Female shares, normalized so each horizontal bar spans 100% with raw counts labeled inside.",
    },
  },
  render: (args: Args, context: any) => {
    const container = initializeContainer();

    chart(
      context.loaded.population.filter((row: any) => row.year === 2000) as any[],
      {
        scales: { discrete: { color: Color.palette({ Female: "#675193", Male: "#ca8861" }) } },
        // Keep the continuous proportion x-axis at the bottom (y-end).
        axes: { x: { side: "end", title: "proportion" }, y: true },
        w: args.w,
        h: args.h,
      }
    )
      .flow(
        // Decode the sex field to a readable string
        derive((d: any[]) =>
          d.map((row) => ({ ...row, sex: row.sex === 1 ? "Male" : "Female" }))
        ),
        // One row per age group; y-down reads top→bottom, so age 0 lands at the
        // top (matching the Vega-Lite reference).
        spread({ by: "age", dir: "y", spacing: 2 }),
        // Female left, Male right; normalize within each age group so bars span 0→1
        stack({ by: field("sex").sort(), dir: "x", size: field("people").normalize() })
      )
      .mark(
        rect({ fill: "sex" }).label("people", {
          placement: "center",
          color: "white",
        })
      )
      .render(container);

    return container;
  },
};

// ─── two labels per bar (repeated .label(), #706) ─────────────────────────────
// Repeated `.label()` calls on the same mark append rather than overwrite:
// each bar carries both a bold white value label centered inside it AND a
// small category label above it, with independent styling (fontFamily/
// fontWeight/fontStyle round-trip through the wire IR the same way).

export const TwoLabelsPerBar: StoryObj<Args> = {
  name: "Two labels per bar (repeated .label())",
  args: { w: 400, h: 300 },
  render: (args) => {
    const container = initializeContainer();
    chart(seafood, { w: args.w, h: args.h })
      .flow(spread({ by: "lake", dir: "x", spacing: 40 }))
      .mark(
        rect({ h: field("count").sum() })
          .label(field("count").sum(), {
            placement: "center",
            color: "white",
            font: { weight: "bold" },
          })
          .label("lake", { placement: "outset-top", font: { size: 9 } })
      )
      .render(container);
    return container;
  },
};

// ─── position showcase ────────────────────────────────────────────────────────
// One rect with a label at every position, each naming its own position.
// Blue = inset positions, amber = outset positions. An inset corner is the
// same spot from either edge (`inset-top-start` is `inset-left-start`), so
// each corner gets one label that names both. The single datum maps each
// position to its text, so `.label(position)` reads that text.

const SHOWCASE_LABELS: Partial<Record<LabelPosition, string>> = {
  center: "center",
  "inset-top": "inset-top",
  "inset-bottom": "inset-bottom",
  "inset-left": "inset-left",
  "inset-right": "inset-right",
  "inset-top-start": "inset-top-start = inset-left-start",
  "inset-top-end": "inset-top-end = inset-right-start",
  "inset-bottom-start": "inset-bottom-start = inset-left-end",
  "inset-bottom-end": "inset-bottom-end = inset-right-end",
  "outset-top": "outset-top",
  "outset-top-start": "outset-top-start",
  "outset-top-end": "outset-top-end",
  "outset-bottom": "outset-bottom",
  "outset-bottom-start": "outset-bottom-start",
  "outset-bottom-end": "outset-bottom-end",
  "outset-left": "outset-left",
  "outset-left-start": "outset-left-start",
  "outset-left-end": "outset-left-end",
  "outset-right": "outset-right",
  "outset-right-start": "outset-right-start",
  "outset-right-end": "outset-right-end",
};

export const PositionShowcase: StoryObj = {
  name: "Position showcase – all positions on one rect",
  render: () => {
    const container = initializeContainer();
    const positions = Object.keys(SHOWCASE_LABELS) as LabelPosition[];
    const mark = positions.reduce(
      (m, position) =>
        m.label(position, {
          placement: position,
          font: { size: 11, family: "monospace" },
          color: position.startsWith("outset") ? "#92400e" : "#1d4ed8",
        }),
      rect({ w: 660, h: 280, fill: "#dbeafe", stroke: "#3b82f6", strokeWidth: 1.5 })
    );
    chart([SHOWCASE_LABELS], { axes: false })
      .mark(mark)
      .render(container);
    return container;
  },
};

// ─── under a coordinate transform (#952) ─────────────────────────────────────
// A label inside a coord is placed: the point of the mark it attaches to goes
// through the transform, and the text stays upright, the gap in pixels.

const wedges = [
  { k: "a", v: 3 },
  { k: "b", v: 5 },
  { k: "c", v: 2 },
  { k: "d", v: 4 },
];

export const ClockDefault: StoryObj<Args> = {
  name: "Under a clock coord: default",
  args: { w: 200, h: 200 },
  render: (args) => {
    const container = initializeContainer();
    chart(wedges, {
      coord: Coord.clock({ innerRadius: percent(30) }),
      w: args.w,
      h: args.h,
    })
      .flow(spread({ by: "k", dir: "x", spacing: 0.1 }))
      .mark(rect({ h: "v", fill: "k" }).label("k"))
      .render(container);
    return container;
  },
};

export const ClockOutset: StoryObj<Args> = {
  name: "Under a clock coord: outset",
  args: { w: 200, h: 200 },
  render: (args) => {
    const container = initializeContainer();
    chart(wedges, {
      coord: Coord.clock({ innerRadius: percent(30) }),
      w: args.w,
      h: args.h,
    })
      .flow(spread({ by: "k", dir: "x", spacing: 0.1 }))
      .mark(rect({ h: "v", fill: "k" }).label("k", { placement: "outset" }))
      .render(container);
    return container;
  },
};

export const ClockCenter: StoryObj<Args> = {
  name: "Under a clock coord: center",
  args: { w: 200, h: 200 },
  render: (args) => {
    const container = initializeContainer();
    chart(wedges, {
      coord: Coord.clock({ innerRadius: percent(30) }),
      w: args.w,
      h: args.h,
    })
      .flow(spread({ by: "k", dir: "x", spacing: 0.1 }))
      .mark(rect({ h: "v", fill: "k" }).label("k", { placement: "center" }))
      .render(container);
    return container;
  },
};
