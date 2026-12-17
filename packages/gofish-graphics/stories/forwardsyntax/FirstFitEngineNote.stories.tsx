import type { Meta, StoryObj } from "@storybook/html";
import { initializeContainer } from "../helper";
import { seafood } from "../../src/data/catch";
import {
  chart,
  createMark,
  firstFit,
  layer,
  rect,
  spread,
} from "../../src/lib";

// Hard cases for the firstFit engine design note (branch
// firstfit-engine-note only; not part of PR #1488).
const meta: Meta = { title: "Engine Note/First Fit" };
export default meta;

const show = (spec: () => any, w: number, h: number) => () => {
  const container = initializeContainer();
  spec().render(container, { w, h });
  return container;
};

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

// `label.angle: "auto"` on a grouped x axis and on the y axis: one choice
// per label row, 4 x 4 x 3 straightline specs.
const autoGrouped = () =>
  chart(regionProduct, {
    axes: {
      x: { label: { angle: "auto" } },
      y: { label: { angle: "auto" } },
    },
  })
    .flow(
      spread({ by: "region", dir: "x", spacing: 24 }),
      spread({ by: "product", dir: "x", spacing: 0 })
    )
    .mark(rect({ h: "sales", fill: "product" }));

export const AutoGroupedWithY: StoryObj = {
  render: show(autoGrouped, 420, 260),
};
export const AutoGroupedWithYShort: StoryObj = {
  render: show(autoGrouped, 420, 160),
};
export const AutoGroupedWithYTall: StoryObj = {
  render: show(autoGrouped, 420, 400),
};
export const AutoGroupedWithYWide: StoryObj = {
  render: show(autoGrouped, 900, 400),
};

const lakes = ["Lake A", "Lake B", "Lake C", "Lake D", "Lake E", "Lake F"];
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const totals = lakes.map((lake) => {
  const count = sum(seafood.filter((d) => d.lake === lake).map((d) => d.count));
  return { lake, count, caption: `${count} fish` };
});

// Captions, axes and an angle: three choices, 2 x 2 x 3.
const captionsAxesAngle = () =>
  chart(
    totals,
    firstFit([
      { axes: { x: { label: { angle: firstFit([0, 45, 90]) } } } },
      { axes: false },
    ])
  )
    .flow(spread({ by: "lake", dir: "x", spacing: 4 }))
    .mark(
      firstFit([
        rect({ h: "count", fill: "#e15759" }).label("caption"),
        rect({ h: "count", fill: "#e15759" }),
      ])
    );

export const CaptionsAxesAngle: StoryObj = {
  render: show(captionsAxesAngle, 200, 300),
};
export const CaptionsAxesAngleWide: StoryObj = {
  render: show(captionsAxesAngle, 420, 300),
};

// A firstFit inside a component body: one choice per item.
const perItem = (n: number, w: number) => () => {
  const rows = Array.from({ length: n }, (_, t) => ({ t }));
  const Card = createMark(() =>
    layer([firstFit([rect({ w, h: 20 }), rect({ w: 40, h: 20 })])])
  );
  return chart(rows, { axes: false })
    .flow(spread({ by: "t", dir: "x", spacing: 4 }))
    .mark(Card({}));
};

export const PerItem4Fits: StoryObj = { render: show(perItem(4, 60), 400, 40) };
export const PerItem4: StoryObj = { render: show(perItem(4, 400), 100, 40) };
export const PerItem6: StoryObj = { render: show(perItem(6, 400), 100, 40) };
export const PerItem8: StoryObj = { render: show(perItem(8, 400), 100, 40) };

// What settling one row at a time picks for AutoGroupedWithY: product
// labels turned 90 degrees, region labels upright, y labels turned.
const sequentialPick = () =>
  chart(regionProduct, {
    axes: { x: { label: { angle: [90, 0] } }, y: { label: { angle: 90 } } },
  })
    .flow(
      spread({ by: "region", dir: "x", spacing: 24 }),
      spread({ by: "product", dir: "x", spacing: 0 })
    )
    .mark(rect({ h: "sales", fill: "product" }));

export const SequentialPick: StoryObj = {
  render: show(sequentialPick, 420, 260),
};

// Where solving each row's angle from its tick spacing settles for
// AutoGroupedWithY: product labels at 90 degrees, region labels upright, y
// labels at 45 degrees. The y labels still overlap.
const solveSettles = () =>
  chart(regionProduct, {
    axes: { x: { label: { angle: [90, 0] } }, y: { label: { angle: 45 } } },
  })
    .flow(
      spread({ by: "region", dir: "x", spacing: 24 }),
      spread({ by: "product", dir: "x", spacing: 0 })
    )
    .mark(rect({ h: "sales", fill: "product" }));

export const SolveSettles: StoryObj = {
  render: show(solveSettles, 420, 260),
};

// ─── Which way turned labels read ─────────────────────────────────────────
// One chart, four label directions, for the label direction question.
const fruit = [
  { fruit: "Strawberries", boxes: 42 },
  { fruit: "Blueberries", boxes: 35 },
  { fruit: "Watermelons", boxes: 18 },
  { fruit: "Pineapples", boxes: 23 },
  { fruit: "Raspberries", boxes: 29 },
  { fruit: "Clementines", boxes: 31 },
];
const fruitAt = (angle: number) => () =>
  chart(fruit, { axes: { x: { label: { angle } } } })
    .flow(spread({ by: "fruit", dir: "x", spacing: 6 }))
    .mark(rect({ h: "boxes", fill: "#f28e2b" }));

export const DirectionPlus45: StoryObj = { render: show(fruitAt(45), 320, 260) };
export const DirectionMinus45: StoryObj = {
  render: show(fruitAt(-45), 320, 260),
};
export const DirectionPlus90: StoryObj = { render: show(fruitAt(90), 320, 260) };
export const DirectionMinus90: StoryObj = {
  render: show(fruitAt(-90), 320, 260),
};
