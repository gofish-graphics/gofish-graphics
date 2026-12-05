import type { Meta, StoryObj } from "@storybook/html";
import { initializeContainer } from "../helper";
import { chart, Color, Domain, field, rect, spread, Unit } from "../../src/lib";

// PROTOTYPE stories for the scale scopes proposal (proposals/scale-scopes/):
// a grouped bar chart where some groups are missing some keys, in today's
// API. Not gallery-tagged.
const meta: Meta = { title: "Proposals/Scale Scopes" };
export default meta;

type Row = { group: string; key: string; value: number };

// Four groups, keys a to d. South has no c, and West has only b and c.
const sales: Row[] = [
  { group: "North", key: "a", value: 5 },
  { group: "North", key: "b", value: 8 },
  { group: "North", key: "c", value: 6 },
  { group: "North", key: "d", value: 3 },
  { group: "South", key: "a", value: 7 },
  { group: "South", key: "b", value: 4 },
  { group: "South", key: "d", value: 6 },
  { group: "East", key: "a", value: 3 },
  { group: "East", key: "b", value: 6 },
  { group: "East", key: "c", value: 9 },
  { group: "East", key: "d", value: 5 },
  { group: "West", key: "b", value: 7 },
  { group: "West", key: "c", value: 4 },
];

const KEYS = ["a", "b", "c", "d"];
const GROUPS = ["North", "South", "East", "West"];

// The same rows with a 0 for every missing key.
const filled: Row[] = GROUPS.flatMap((group) =>
  KEYS.map(
    (key) =>
      sales.find((r) => r.group === group && r.key === key) ?? {
        group,
        key,
        value: 0,
      }
  )
);

const W = 420;
const H = 220;
const color = Color.palette("tableau10");

/** What GoFish draws today with the obvious spec. */
export const Today: StoryObj = {
  render: () => {
    const container = initializeContainer();
    chart(sales, { w: W, h: H, color })
      .flow(
        spread({ by: "group", dir: "x", spacing: 24 }),
        spread({ by: "key", dir: "x", spacing: 0 })
      )
      .mark(rect({ h: "value", fill: "key" }))
      .render(container);
    return container;
  },
};

/** Fill in the missing rows with 0 in the data. */
export const FilledRows: StoryObj = {
  render: () => {
    const container = initializeContainer();
    chart(filled, { w: W, h: H, color })
      .flow(
        spread({ by: "group", dir: "x", spacing: 24 }),
        spread({ by: "key", dir: "x", spacing: 0 })
      )
      .mark(rect({ h: "value", fill: "key" }))
      .render(container);
    return container;
  },
};

/** Declare the key's levels in the schema. */
export const DeclaredLevels: StoryObj = {
  render: () => {
    const container = initializeContainer();
    chart(sales, {
      w: W,
      h: H,
      color,
      schema: { key: Unit({ domain: Domain.discrete(KEYS) }) },
    })
      .flow(
        spread({ by: "group", dir: "x", spacing: 24 }),
        spread({ by: "key", dir: "x", spacing: 0 })
      )
      .mark(rect({ h: "value", fill: "key" }))
      .render(container);
    return container;
  },
};

/** A literal bar width. */
export const FixedBarWidth: StoryObj = {
  render: () => {
    const container = initializeContainer();
    chart(sales, { w: W, h: H, color })
      .flow(
        spread({ by: "group", dir: "x", spacing: 24 }),
        spread({ by: "key", dir: "x", spacing: 0 })
      )
      .mark(rect({ w: 20, h: "value", fill: "key" }))
      .render(container);
    return container;
  },
};

/** Each group's width from its count of keys, on the outer spread. */
export const GroupSizeByCount: StoryObj = {
  render: () => {
    const container = initializeContainer();
    chart(sales, { w: W, h: H, color })
      .flow(
        spread({
          by: "group",
          dir: "x",
          spacing: 24,
          size: field("key").count(),
        }),
        spread({ by: "key", dir: "x", spacing: 0 })
      )
      .mark(rect({ h: "value", fill: "key" }))
      .render(container);
    return container;
  },
};

/** A literal width on the inner spread. */
export const FixedGroupWidth: StoryObj = {
  render: () => {
    const container = initializeContainer();
    chart(sales, { w: W, h: H, color })
      .flow(
        spread({ by: "group", dir: "x", spacing: 24 }),
        spread({ by: "key", dir: "x", spacing: 0, w: 80 })
      )
      .mark(rect({ h: "value", fill: "key" }))
      .render(container);
    return container;
  },
};

/** The prototype's stand-in option on the outer spread. */
export const StandInIndependent: StoryObj = {
  render: () => {
    const container = initializeContainer();
    chart(sales, { w: W, h: H, color })
      .flow(
        spread({ by: "group", dir: "x", spacing: 24, scales: "independent" }),
        spread({ by: "key", dir: "x", spacing: 0 })
      )
      .mark(rect({ h: "value", fill: "key" }))
      .render(container);
    return container;
  },
};

// ---------------------------------------------------------------------------
// Does stating a range make a chart own the scale? Rain by quarter at three
// stations. Station C is a desert station and has no Q1 reading.
type Rain = { station: string; quarter: string; rain: number };
const rain: Rain[] = [
  { station: "A", quarter: "Q1", rain: 82 },
  { station: "A", quarter: "Q2", rain: 64 },
  { station: "A", quarter: "Q3", rain: 40 },
  { station: "A", quarter: "Q4", rain: 71 },
  { station: "B", quarter: "Q1", rain: 95 },
  { station: "B", quarter: "Q2", rain: 88 },
  { station: "B", quarter: "Q3", rain: 52 },
  { station: "B", quarter: "Q4", rain: 60 },
  { station: "C", quarter: "Q2", rain: 5 },
  { station: "C", quarter: "Q3", rain: 2 },
  { station: "C", quarter: "Q4", rain: 7 },
];
const at = (s: string) => rain.filter((r) => r.station === s);
const greys = Color.palette(["#222", "#555", "#888", "#bbb"]);

const panel = (s: string, opts: Record<string, unknown>) =>
  chart(at(s), { w: 120, h: 140, ...opts })
    .flow(spread({ by: "quarter", dir: "x", spacing: 2 }))
    .mark(rect({ h: "rain", fill: "quarter" }));

/** (a) One panel states a different palette for the same column. */
export const RangeOtherPalette: StoryObj = {
  render: () => {
    const container = initializeContainer();
    spread({ dir: "x", spacing: 40 }, [
      panel("A", { color }),
      panel("B", { color }),
      panel("C", { color: greys }),
    ]).render(container, { w: 720, h: 200 });
    return container;
  },
};

/** (b) Every panel restates the same palette; C, which has no Q1, first. */
export const RangeSamePalette: StoryObj = {
  render: () => {
    const container = initializeContainer();
    spread({ dir: "x", spacing: 40 }, [
      panel("C", { color }),
      panel("A", { color }),
      panel("B", { color }),
    ]).render(container, { w: 720, h: 200 });
    return container;
  },
};

/** (d) One panel states a smaller height. */
export const RangePanelHeight: StoryObj = {
  render: () => {
    const container = initializeContainer();
    spread({ dir: "x", spacing: 40, alignment: "end" }, [
      panel("A", { color }),
      panel("B", { color }),
      panel("C", { color, h: 60 }),
    ]).render(container, { w: 720, h: 200 });
    return container;
  },
};

/** (b) The palette stated once, on the top chart; C first. */
export const RangeStatedOnce: StoryObj = {
  render: () => {
    const container = initializeContainer();
    chart([...at("C"), ...at("A"), ...at("B")], { w: 440, h: 140, color })
      .flow(spread({ by: "station", dir: "x", spacing: 40 }))
      .mark(
        chart()
          .flow(spread({ by: "quarter", dir: "x", spacing: 2 }))
          .mark(rect({ h: "rain", fill: "quarter" }))
      )
      .render(container);
    return container;
  },
};

/** The inner spread in a nested chart. */
export const NestedChart: StoryObj = {
  render: () => {
    const container = initializeContainer();
    chart(sales, { w: W, h: H, color })
      .flow(spread({ by: "group", dir: "x", spacing: 24 }))
      .mark(
        chart()
          .flow(spread({ by: "key", dir: "x", spacing: 0 }))
          .mark(rect({ h: "value", fill: "key" }))
      )
      .render(container);
    return container;
  },
};
