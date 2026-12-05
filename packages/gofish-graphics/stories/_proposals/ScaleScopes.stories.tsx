import type { Meta, StoryObj } from "@storybook/html";
import { initializeContainer } from "../helper";
import {
  Binning,
  blank,
  chart,
  circle,
  Color,
  Domain,
  field,
  rect,
  scatter,
  spread,
  stack,
  text,
  Unit,
} from "../../src/lib";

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

/** (e) A palette at the top, a different one in panel C's chart. */
export const RangeOverride: StoryObj = {
  render: () => {
    const container = initializeContainer();
    chart(rain, { w: 440, h: 140, color })
      .flow(spread({ by: "station", dir: "x", spacing: 40 }))
      .mark((d: Rain[]) =>
        chart(d, d[0].station === "C" ? { color: greys } : {})
          .flow(spread({ by: "quarter", dir: "x", spacing: 2 }))
          .mark(rect({ h: "rain", fill: "quarter" }))
      )
      .render(container);
    return container;
  },
};

// ---------------------------------------------------------------------------
// Domains and types (round 3).

// The same rows with the key as a number, 0 to 3, for a binned key.
const KEY_INDEX: Record<string, number> = { a: 0, b: 1, c: 2, d: 3 };
const salesN = sales.map((r) => ({ ...r, k: KEY_INDEX[r.key] }));

/** A binned key's cells come from the column's type, so every group has
 *  every cell, empty ones included. The gaps fall out today. */
export const BinnedKeyGaps: StoryObj = {
  render: () => {
    const container = initializeContainer();
    chart(salesN, { w: W, h: H, color })
      .flow(
        spread({ by: "group", dir: "x", spacing: 24 }),
        spread({ by: field("k").bin(Binning.step(1)), dir: "x", spacing: 0 })
      )
      .mark(rect({ h: "value", fill: "key" }))
      .render(container);
    return container;
  },
};

/** The y domain of a stack is the sum of its parts, which no column holds. */
export const StackedDomain: StoryObj = {
  render: () => {
    const container = initializeContainer();
    chart(sales, { w: 300, h: H, color })
      .flow(
        spread({ by: "group", dir: "x", spacing: 24 }),
        stack({ by: "key", dir: "y" })
      )
      .mark(rect({ h: "value", fill: "key" }))
      .render(container);
    return container;
  },
};

// Approval in percent by month. The column is the same in both stories;
// only the mark differs.
const approval = [
  { month: 1, pct: 52 },
  { month: 2, pct: 48 },
  { month: 3, pct: 44 },
  { month: 4, pct: 41 },
  { month: 5, pct: 46 },
  { month: 6, pct: 55 },
];

/** Bars: the y domain includes 0, because a bar is a length from 0. */
export const PercentBars: StoryObj = {
  render: () => {
    const container = initializeContainer();
    chart(approval, { w: 260, h: 160 })
      .flow(spread({ by: "month", dir: "x", spacing: 6 }))
      .mark(rect({ h: "pct" }))
      .render(container);
    return container;
  },
};

/** Dots: the same column, and the y domain is only the data's extent. */
export const PercentDots: StoryObj = {
  render: () => {
    const container = initializeContainer();
    chart(approval, { w: 260, h: 160 })
      .flow(scatter({ by: "month", x: "month", y: "pct" }))
      .mark(circle({ r: 4 }))
      .render(container);
    return container;
  },
};

// ---------------------------------------------------------------------------
// Round 4: empty keys are blank marks. The gaps default written by hand in
// today's API. Every group gets a row for every key; a missing key's row is a
// placeholder, and `orEmpty` draws `empty` for a group with no real rows.

type Full = Row & { n?: number; empty?: boolean };
const N: Record<string, number> = { a: 2, b: 5, c: 3, d: 1 };
const LABEL: Record<string, string> = {
  a: "apple",
  b: "fig",
  c: "banana",
  d: "kiwi",
};
const full: (Full & { label: string })[] = GROUPS.flatMap((group) =>
  KEYS.map((key) => {
    const row = sales.find((r) => r.group === group && r.key === key);
    return row
      ? { ...row, n: N[key], label: LABEL[key] }
      : { group, key, value: 0, label: "", empty: true };
  })
);

type AnyMark = (rows: any, ...rest: any[]) => any;
const orEmpty =
  (mark: AnyMark, empty: AnyMark): AnyMark =>
  (rows: Full[], ...rest: any[]) => {
    const real = rows.filter((r) => !r.empty);
    return (real.length ? mark : empty)(real, ...rest);
  };

/** Render one chart per empty-child candidate, each under a caption. */
const candidates = (
  draw: (empty: AnyMark | null, el: HTMLElement) => void,
  list: [string, AnyMark | null][]
) => {
  const container = initializeContainer();
  container.style.fontFamily = "system-ui, sans-serif";
  container.style.fontSize = "13px";
  // A render that throws leaves "Loading..." behind; show its error instead.
  const showError = (message: string) => {
    for (const el of container.querySelectorAll<HTMLElement>(".chart"))
      if (el.textContent === "Loading...") {
        el.textContent = `Throws: ${message}`;
        el.style.color = "#b00";
        el.style.maxWidth = "640px";
      }
  };
  window.addEventListener("error", (e) => showError(e.message));
  window.addEventListener("unhandledrejection", (e) =>
    showError(String(e.reason?.message ?? e.reason))
  );
  for (const [caption, empty] of list) {
    const cap = document.createElement("div");
    cap.textContent = caption;
    cap.style.margin = "10px 0 2px";
    const el = document.createElement("div");
    el.className = "chart";
    container.append(cap, el);
    draw(empty, el);
  }
  return container;
};

const E = (w: Record<string, number>): [string, AnyMark | null][] => [
  ["E1. blank()", blank() as AnyMark],
  ["E2. the mark over no rows", null],
  [
    `E3. blank(${JSON.stringify(w).replace(/"/g, "")})`,
    blank(w) as AnyMark,
  ],
];

const SW = 420;
const SH = 120;

/** (i) Bars that fill their slot. */
export const EmptyFill: StoryObj = {
  render: () =>
    candidates((empty, el) => {
      const mark = rect({ h: "value", fill: "key" }) as AnyMark;
      chart(full, { w: SW, h: SH, color })
        .flow(
          spread({ by: "group", dir: "x", spacing: 24 }),
          spread({ by: "key", dir: "x", spacing: 0 })
        )
        .mark(orEmpty(mark, empty ?? mark) as any)
        .render(el);
    }, E({ w: 20 })),
};

/** (ii) Bars with a pixel width. */
export const EmptyPixelWidth: StoryObj = {
  render: () =>
    candidates((empty, el) => {
      const mark = rect({ w: 20, h: "value", fill: "key" }) as AnyMark;
      chart(full, { w: SW, h: SH, color })
        .flow(
          spread({ by: "group", dir: "x", spacing: 24 }),
          spread({ by: "key", dir: "x", spacing: 0 })
        )
        .mark(orEmpty(mark, empty ?? mark) as any)
        .render(el);
    }, E({ w: 20 })),
};

/** (iii) Bars with a data width, as in a marimekko. */
export const EmptyDataWidth: StoryObj = {
  render: () =>
    candidates((empty, el) => {
      const mark = rect({ w: "n", h: "value", fill: "key" }) as AnyMark;
      chart(full, { w: SW, h: SH, color })
        .flow(
          spread({ by: "group", dir: "x", spacing: 24 }),
          spread({ by: "key", dir: "x", spacing: 0 })
        )
        .mark(orEmpty(mark, empty ?? mark) as any)
        .render(el);
    }, E({ w: 20 })),
};

/** (iv) Text labels of different lengths. */
export const EmptyText: StoryObj = {
  render: () =>
    candidates((empty, el) => {
      const mark = text({ text: "label", fill: "key" }) as AnyMark;
      chart(full, { w: 560, h: 40, color })
        .flow(
          spread({ by: "group", dir: "x", spacing: 24 }),
          spread({ by: "key", dir: "x", spacing: 4 })
        )
        .mark(orEmpty(mark, empty ?? mark) as any)
        .render(el);
    }, E({ w: 20 })),
};

/** (iv) E2 again, with the columns named by field(...) and not by a string.
 *  A string names a column only when the first row has it, so over no rows
 *  "label" is the literal text; field("label") over no rows is no value. */
export const EmptyTextField: StoryObj = {
  render: () =>
    candidates(
      (_empty, el) => {
        const mark = text({
          text: field("label"),
          fill: field("key"),
        }) as AnyMark;
        chart(full, { w: 560, h: 40, color })
          .flow(
            spread({ by: "group", dir: "x", spacing: 24 }),
            spread({ by: "key", dir: "x", spacing: 4 })
          )
          .mark(orEmpty(mark, mark) as any)
          .render(el);
      },
      [['E2 with field("label") and field("key")', null]]
    ),
};

/** (iv) Circles sized by a column. */
export const EmptyCircles: StoryObj = {
  render: () =>
    candidates((empty, el) => {
      const mark = circle({ r: "value", fill: "key" }) as AnyMark;
      chart(full, { w: SW, h: 60, color })
        .flow(
          spread({ by: "group", dir: "x", spacing: 24 }),
          spread({ by: "key", dir: "x", spacing: 2 })
        )
        .mark(orEmpty(mark, empty ?? mark) as any)
        .render(el);
    }, E({ w: 20 })),
};

/** (v) An inner spread with spacing. */
export const EmptySpacing: StoryObj = {
  render: () =>
    candidates((empty, el) => {
      const mark = rect({ h: "value", fill: "key" }) as AnyMark;
      chart(full, { w: SW, h: SH, color })
        .flow(
          spread({ by: "group", dir: "x", spacing: 24 }),
          spread({ by: "key", dir: "x", spacing: 8 })
        )
        .mark(orEmpty(mark, empty ?? mark) as any)
        .render(el);
    }, E({ w: 20 })),
};

/** (vi) The same in dir: "y". */
export const EmptyDirY: StoryObj = {
  render: () =>
    candidates((empty, el) => {
      const mark = rect({ w: "value", fill: "key" }) as AnyMark;
      chart(full, { w: 300, h: 260, color })
        .flow(
          spread({ by: "group", dir: "y", spacing: 16 }),
          spread({ by: "key", dir: "y", spacing: 0 })
        )
        .mark(orEmpty(mark, empty ?? mark) as any)
        .render(el);
    }, E({ h: 20 })),
};

/** (vi) Inside a stack. */
export const EmptyStack: StoryObj = {
  render: () =>
    candidates((empty, el) => {
      const mark = rect({ h: "value", fill: "key" }) as AnyMark;
      chart(full, { w: 300, h: SH, color })
        .flow(
          spread({ by: "group", dir: "x", spacing: 24 }),
          stack({ by: "key", dir: "y" })
        )
        .mark(orEmpty(mark, empty ?? mark) as any)
        .render(el);
    }, E({ h: 20 })),
};

/** (vii) What main draws in an empty binned cell: the mark over no rows. */
const binned = (
  el: HTMLElement,
  mark: AnyMark,
  h: number,
  inner: "spread" | "stack" = "spread"
) => {
  const fullN = full
    .filter((r) => !r.empty)
    .map((r) => ({ ...r, k: KEY_INDEX[r.key] }));
  const by = field("k").bin(Binning.step(1));
  chart(fullN, { w: h === 40 ? 560 : SW, h, color })
    .flow(
      spread({ by: "group", dir: "x", spacing: 24 }),
      inner === "stack"
        ? stack({ by, dir: "y" })
        : spread({ by, dir: "x", spacing: h === SH ? 0 : 4 })
    )
    .mark(mark as any)
    .render(el);
};

export const EmptyBinned: StoryObj = {
  render: () =>
    candidates(
      (m, el) => {
        const [mark, h, inner] = (m as any)() as [
          AnyMark,
          number,
          "spread" | "stack",
        ];
        binned(el, mark, h, inner);
      },
      [
        [
          "rect({ h: \"value\", fill: \"key\" })",
          (() => [rect({ h: "value", fill: "key" }), SH]) as any,
        ],
        [
          "rect({ w: 20, h: \"value\", fill: \"key\" })",
          (() => [rect({ w: 20, h: "value", fill: "key" }), SH]) as any,
        ],
        [
          "rect({ w: \"n\", h: \"value\", fill: \"key\" })",
          (() => [rect({ w: "n", h: "value", fill: "key" }), SH]) as any,
        ],
        [
          "text({ text: \"label\", fill: \"key\" })",
          (() => [text({ text: "label", fill: "key" }), 40]) as any,
        ],
        [
          "circle({ r: \"value\", fill: \"key\" })",
          (() => [circle({ r: "value", fill: "key" }), 60]) as any,
        ],
        [
          "stack, rect({ h: \"value\", fill: \"key\" })",
          (() => [rect({ h: "value", fill: "key" }), SH, "stack"]) as any,
        ],
      ]
    ),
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
