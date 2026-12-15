import type { Meta, StoryObj } from "@storybook/html";
import { initializeContainer } from "../../helper";
import {
  chart,
  spread,
  stack,
  rect,
  Unit,
  Trait,
  typed,
  Cell,
  Calendar,
  Merge,
} from "../../../src/lib";

const meta: Meta = {
  title: "Forward Syntax/Bar/Merges",
  argTypes: {
    w: {
      control: { type: "number", min: 100, max: 1000, step: 10 },
    },
    h: {
      control: { type: "number", min: 100, max: 1000, step: 10 },
    },
  },
};
export default meta;

type Args = { w: number; h: number };

// Two warehouses over three months: the cans on the shelf at each month's
// end (stock), the cans sold in the month (sold), and the price per can sold.
// Each value says how it combines along each key: sold sums along both,
// stock does not combine along month (the same cans are on the shelf in more
// than one month), and price is per can sold, so it combines by the mean
// weighted by sold.
const rows = [
  { warehouse: "North", month: "2026-01", stock: 400, sold: 100, price: 10 },
  { warehouse: "North", month: "2026-02", stock: 300, sold: 300, price: 12 },
  { warehouse: "North", month: "2026-03", stock: 350, sold: 90, price: 11 },
  { warehouse: "South", month: "2026-01", stock: 200, sold: 50, price: 8 },
  { warehouse: "South", month: "2026-02", stock: 250, sold: 50, price: 9 },
  { warehouse: "South", month: "2026-03", stock: 150, sold: 30, price: 8 },
];

const Items = Unit("items", { traits: [Trait.summable()] });

const keys = {
  warehouse: {},
  month: Cell([Calendar.year, Calendar.month]),
};

const inventory = typed(rows, {
  keys,
  values: {
    sold: Items,
    stock: { unit: Items, merge: { month: Merge.none("overlapping") } },
    price: { unit: Unit("USD"), per: "sold" },
  },
});

/** Show the error a refused spec throws in place of its chart. */
const showRefusal = (container: HTMLElement, w: number) => (err: unknown) => {
  const box = document.createElement("pre");
  box.style.cssText =
    `width: ${w}px; box-sizing: border-box; margin: 0; ` +
    "padding: 12px 16px; white-space: pre-wrap; " +
    "font: 14px/1.4 monospace; color: #8a1c1c; background: #fdecec; " +
    "border: 1px solid #e3a0a0; border-radius: 4px;";
  box.textContent = err instanceof Error ? err.message : String(err);
  container.replaceChildren(box);
};

export const SoldStackedByMonth: StoryObj<Args> = {
  args: { w: 360, h: 300 },
  render: (args: Args) => {
    const container = initializeContainer();
    chart(inventory, { w: args.w, h: args.h })
      .flow(
        spread({ by: "warehouse", dir: "x" }),
        stack({ by: "month", dir: "y" })
      )
      .mark(rect({ h: "sold", stroke: "white", strokeWidth: 2 }))
      .render(container);
    return container;
  },
};

// The spec is meant to be refused: stock does not combine along month, so
// stacking it by month would count the same cans more than once. A stack is
// checked when the chart is laid out, which `render` does after its promise
// resolves, so the story lays the chart out with `toDisplayList` to catch
// the error.
export const StockStackedByMonthRefused: StoryObj<Args> = {
  args: { w: 560, h: 300 },
  render: (args: Args) => {
    const container = initializeContainer();
    chart(inventory)
      .flow(
        spread({ by: "warehouse", dir: "x" }),
        stack({ by: "month", dir: "y" })
      )
      .mark(rect({ h: "stock", stroke: "white", strokeWidth: 2 }))
      .toDisplayList({ w: args.w, h: args.h })
      .then(
        () => console.error("Stacking stock by month was expected to throw"),
        showRefusal(container, args.w)
      );
    return container;
  },
};

// Each bar covers both warehouses, so it draws price's merge along
// warehouse: the mean weighted by sold (9.33 USD in January).
export const PricePerMonth: StoryObj<Args> = {
  args: { w: 360, h: 300 },
  render: (args: Args) => {
    const container = initializeContainer();
    chart(inventory, { w: args.w, h: args.h })
      .flow(spread({ by: "month", dir: "x" }))
      .mark(rect({ h: "price" }))
      .render(container);
    return container;
  },
};

// Stock declared as the balance at a month's end: along month it combines
// by the last month's entry, so a bar over the quarter draws March.
export const StockAtQuarterEnd: StoryObj<Args> = {
  args: { w: 300, h: 300 },
  render: (args: Args) => {
    const container = initializeContainer();
    chart(
      typed(rows, {
        keys,
        values: { stock: { unit: Items, merge: { month: Merge.last } } },
      }),
      { w: args.w, h: args.h }
    )
      .flow(spread({ by: "warehouse", dir: "x" }))
      .mark(rect({ h: "stock" }))
      .render(container);
    return container;
  },
};

// Daily highs at two stations: along day a high combines by the max, along
// station by the mean.
const highs = typed(
  [
    { station: "A", day: 1, high: 10 },
    { station: "A", day: 2, high: 20 },
    { station: "B", day: 1, high: 22 },
    { station: "B", day: 2, high: 12 },
  ],
  {
    keys: { station: {}, day: {} },
    values: {
      high: {
        unit: Unit("°C"),
        merge: { day: Merge.max, station: Merge.mean },
      },
    },
  }
);

// One bar per station combines along day only: the station's highest high.
export const HighestPerStation: StoryObj<Args> = {
  args: { w: 300, h: 300 },
  render: (args: Args) => {
    const container = initializeContainer();
    chart(highs, { w: args.w, h: args.h })
      .flow(spread({ by: "station", dir: "x" }))
      .mark(rect({ h: "high" }))
      .render(container);
    return container;
  },
};

// The spec is meant to be refused: one bar over every row combines along
// station and along day, and the max of the means differs from the mean of
// the maxes.
export const OneBarOfHighsRefused: StoryObj<Args> = {
  args: { w: 560, h: 300 },
  render: (args: Args) => {
    const container = initializeContainer();
    chart(highs, { w: args.w, h: args.h })
      .mark(rect({ h: "high" }))
      .render(container)
      .then(
        () => console.error("One bar of highs was expected to throw"),
        showRefusal(container, args.w)
      );
    return container;
  },
};
