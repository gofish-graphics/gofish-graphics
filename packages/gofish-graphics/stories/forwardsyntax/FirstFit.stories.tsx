import type { Meta, StoryObj } from "@storybook/html";
import { initializeContainer } from "../helper";
import { seafood } from "../../src/data/catch";
import { chart, firstFit, line, rect, spread, value } from "../../src/lib";

// `firstFit([a, b, c])` draws the first alternative that fits the room it
// is given. Each pair of stories below renders one spec at two sizes, so the
// switch shows.
const meta: Meta = { title: "Forward Syntax/First Fit" };
export default meta;

const show = (spec: () => any, w: number, h: number) => () => {
  const container = initializeContainer();
  spec().render(container, { w, h });
  return container;
};

const lakes = ["Lake A", "Lake B", "Lake C", "Lake D", "Lake E", "Lake F"];
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
/** Total catch per lake, in lake order, with a caption for each. */
const totals = lakes.map((lake) => {
  const count = sum(seafood.filter((d) => d.lake === lake).map((d) => d.count));
  return { lake, count, caption: `${count} fish` };
});

/** Daily visitors at one store over four weeks. */
const visits = Array.from({ length: 28 }, (_, day) => ({
  day,
  visitors: Math.round(120 + 40 * Math.sin(day / 3) + 25 * Math.cos(day / 1.7)),
}));

// ─── A full chart or a sparkline ─────────────────────────────────────────
// The full chart has a size of its own, so it fits only where the render
// has room for it and its axes. Both alternatives map the same data, so
// they share the render's scales.

const fullOrSparkline = () =>
  firstFit([
    chart(visits, { w: 360, h: 180, axes: true }).mark(
      line({ x: "day", y: "visitors", stroke: "#4e79a7", strokeWidth: 2 })
    ),
    chart(visits, { axes: false }).mark(
      line({ x: "day", y: "visitors", stroke: "#4e79a7", strokeWidth: 2 })
    ),
  ]);

export const SparklineWide: StoryObj = {
  render: show(fullOrSparkline, 480, 260),
};
export const SparklineNarrow: StoryObj = {
  render: show(fullOrSparkline, 200, 60),
};

// ─── Count labels where they fit ─────────────────────────────────────────
// One choice for the whole chart: bars wide enough for a caption over each,
// or bars alone, as wide as the room makes them.

const labeled = () =>
  firstFit([
    chart(totals, { axes: true })
      .flow(spread({ by: "lake", dir: "x", spacing: 4 }))
      .mark(rect({ w: 56, h: "count", fill: "#59a14f" }).label("caption")),
    chart(totals, { axes: true })
      .flow(spread({ by: "lake", dir: "x", spacing: 4 }))
      .mark(rect({ h: "count", fill: "#59a14f" })),
  ]);

export const LabelsWide: StoryObj = { render: show(labeled, 480, 260) };
export const LabelsNarrow: StoryObj = { render: show(labeled, 260, 260) };

// ─── One choice per bar, beside its siblings ─────────────────────────────
// A `firstFit` in each slot of the spread: a bar 40 px wide, or 10 px wide.
// Every bar shares the chart's count scale, so the one count axis holds
// every bar, wide or thin. The choices are made in order, each with the
// bars after it still wide, so the first bars turn thin first.

const wideOrThin = () =>
  chart(totals, { axes: true })
    .flow(spread({ by: "lake", dir: "x", spacing: 4 }))
    .mark((d: any[]) =>
      firstFit([
        rect({ w: 40, h: value(d[0].count), fill: "#e15759" }),
        rect({ w: 10, h: value(d[0].count), fill: "#e15759" }),
      ])
    );

export const PerBarWide: StoryObj = { render: show(wideOrThin, 360, 260) };
export const PerBarNarrow: StoryObj = { render: show(wideOrThin, 220, 260) };

// ─── None fits ───────────────────────────────────────────────────────────
// Both alternatives have a size of their own wider than the render, so
// neither fits: the one that overflows least is drawn, and the layout warns
// that it overflows.

const noneFits = () =>
  firstFit([
    rect({ w: 320, h: 120, fill: "#f28e2b" }),
    rect({ w: 260, h: 120, fill: "#76b7b2" }),
  ]);

export const NoneFits: StoryObj = { render: show(noneFits, 200, 160) };
