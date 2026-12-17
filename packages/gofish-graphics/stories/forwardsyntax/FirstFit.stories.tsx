import type { Meta, StoryObj } from "@storybook/html";
import { initializeContainer } from "../helper";
import { seafood } from "../../src/data/catch";
import { chart, firstFit, line, rect, spread } from "../../src/lib";

// `firstFit([a, b, c])` is a choice: the spec stands for the straightline
// specs that take one alternative for each choice, and the first of them
// whose layout draws nothing past the render's size and has no two labels
// overlapping is drawn. Each pair of stories renders one spec at two sizes,
// so the switch shows.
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

/** Boxes of fruit sold, by fruit. */
const fruit = [
  { fruit: "Strawberries", boxes: 42 },
  { fruit: "Blueberries", boxes: 35 },
  { fruit: "Watermelons", boxes: 18 },
  { fruit: "Pineapples", boxes: 23 },
  { fruit: "Raspberries", boxes: 29 },
  { fruit: "Clementines", boxes: 31 },
];

// ─── A full chart or a sparkline ─────────────────────────────────────────
// A choice of chart options: a chart 360 by 180 with axes, or a chart with
// no axes that takes whatever size the render gives it.

const fullOrSparkline = () =>
  chart(visits, firstFit([{ w: 360, h: 180, axes: true }, { axes: false }])).mark(
    line({ x: "day", y: "visitors", stroke: "#4e79a7", strokeWidth: 2 })
  );

export const SparklineWide: StoryObj = {
  render: show(fullOrSparkline, 480, 260),
};
export const SparklineNarrow: StoryObj = {
  render: show(fullOrSparkline, 200, 60),
};

// ─── Captions where they fit ─────────────────────────────────────────────
// A choice of marks, one for every bar: bars with a caption over each, or
// bars alone. The captions are dropped where two of them would overlap.

const captions = () =>
  chart(totals, { axes: true })
    .flow(spread({ by: "lake", dir: "x", spacing: 4 }))
    .mark(
      firstFit([
        rect({ h: "count", fill: "#59a14f" }).label("caption"),
        rect({ h: "count", fill: "#59a14f" }),
      ])
    );

export const CaptionsWide: StoryObj = { render: show(captions, 480, 260) };
export const CaptionsNarrow: StoryObj = { render: show(captions, 260, 260) };

// ─── An angle for the axis labels ────────────────────────────────────────
// A choice of `label.angle`: the first angle at which no two fruit names
// overlap.

const angled = () =>
  chart(fruit, { axes: { x: { label: { angle: firstFit([0, 45, 90]) } } } })
    .flow(spread({ by: "fruit", dir: "x", spacing: 6 }))
    .mark(rect({ h: "boxes", fill: "#f28e2b" }));

export const AngleWide: StoryObj = { render: show(angled, 560, 260) };
export const AngleNarrow: StoryObj = { render: show(angled, 300, 260) };

// ─── The whole label option, hidden last ─────────────────────────────────
// A choice of `label`: upright, slanted, turned, or no labels at all.

const labelRecord = () =>
  chart(fruit, {
    axes: {
      x: {
        label: firstFit([
          { angle: 0 },
          { angle: 45 },
          { angle: 90 },
          { hidden: true },
        ]),
      },
    },
  })
    .flow(spread({ by: "fruit", dir: "x", spacing: 2 }))
    .mark(rect({ h: "boxes", fill: "#76b7b2" }));

export const LabelRecordHidden: StoryObj = {
  render: show(labelRecord, 90, 200),
};

// ─── A grouped axis ──────────────────────────────────────────────────────
// One choice of angle for both rows of the axis: the region row turns with
// the product row.

const regionProduct = [
  "Laptops",
  "Smartphones",
  "Accessories",
  "Wearables",
].flatMap((product, i) =>
  ["North", "South", "West"].map((region, j) => ({
    region,
    product,
    sales: 30 + ((i * 17 + j * 11) % 40),
  }))
);

const grouped = () =>
  chart(regionProduct, {
    axes: { x: { label: { angle: firstFit([0, 45, 90]) } } },
  })
    .flow(
      spread({ by: "region", dir: "x", spacing: 24 }),
      spread({ by: "product", dir: "x", spacing: 0 })
    )
    .mark(rect({ h: "sales", fill: "product" }));

export const GroupedAxis: StoryObj = {
  render: show(grouped, 420, 400),
};

// ─── Two choices ─────────────────────────────────────────────────────────
// A choice of options and a choice of marks. The choice written later gives
// way first, so the straightline specs are tried as: axes and captions,
// axes and no captions, no axes and captions, no axes and no captions.
// Here the captions overlap with the axes in, so the second straightline
// spec is drawn: the axes stay and the captions go.

const twoChoices = () =>
  chart(totals, firstFit([{ axes: true }, { axes: false }]))
    .flow(spread({ by: "lake", dir: "x", spacing: 4 }))
    .mark(
      firstFit([
        rect({ h: "count", fill: "#e15759" }).label("caption"),
        rect({ h: "count", fill: "#e15759" }),
      ])
    );

export const TwoChoices: StoryObj = { render: show(twoChoices, 275, 300) };

// ─── None passes ─────────────────────────────────────────────────────────
// Both alternatives have a size of their own larger than the render, so
// none passes: the one that draws least past the render's size is drawn,
// and the layout warns that it overflows.

const nonePasses = () =>
  chart(
    visits,
    firstFit([
      { w: 360, h: 180, axes: true },
      { w: 260, h: 140, axes: true },
    ])
  ).mark(line({ x: "day", y: "visitors", stroke: "#4e79a7", strokeWidth: 2 }));

export const NonePasses: StoryObj = { render: show(nonePasses, 200, 120) };

// ─── Ticks thin with height ──────────────────────────────────────────────
// No choice is written: a number axis draws the densest 1-2-5 step of
// ticks whose labels do not overlap. The same chart, tall and short.

/** Visitors at one store, by the hour of a long day. */
const hourly = Array.from({ length: 16 }, (_, i) => ({
  hour: 6 + i,
  visitors: Math.round(22 + 18 * Math.sin((i / 15) * Math.PI)),
}));

const thinning = () =>
  chart(hourly)
    .flow(spread({ by: "hour", dir: "x", spacing: 2 }))
    .mark(rect({ h: "visitors", fill: "#4e79a7" }));

export const TicksTall: StoryObj = { render: show(thinning, 360, 420) };
export const TicksShort: StoryObj = { render: show(thinning, 360, 150) };

// ─── Automatic label angle ───────────────────────────────────────────────
// `label.angle: "auto"` tries 0, -45 and -90 degrees, then hides the row.
// A turned label reads up and ends at its tick.

const autoAngle = () =>
  chart(fruit, { axes: { x: { label: { angle: "auto" } } } })
    .flow(spread({ by: "fruit", dir: "x", spacing: 6 }))
    .mark(rect({ h: "boxes" }));

export const AutoWide: StoryObj = { render: show(autoAngle, 560, 260) };
export const AutoNarrow: StoryObj = { render: show(autoAngle, 300, 260) };
export const AutoNarrower: StoryObj = { render: show(autoAngle, 180, 260) };
