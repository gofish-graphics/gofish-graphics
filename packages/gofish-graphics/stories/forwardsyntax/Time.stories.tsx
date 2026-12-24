import type { Meta, StoryObj } from "@storybook/html";
import { initializeContainer } from "../helper";
import {
  chart,
  scatter,
  line,
  circle,
  rect,
  derive,
  spread,
  Domain,
  Trait,
  Unit,
  Calendar,
  typed,
  Cell,
  partition,
  stack,
} from "../../src/lib";

const meta: Meta = {
  title: "Forward Syntax/Time",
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

const DAY = 864e5;

// Fourteen months of daily prices, Nov 2023 to Dec 2024, as date strings: a
// slow swell with faster wiggles on top.
const prices = (() => {
  const start = Date.UTC(2023, 10, 1);
  const end = Date.UTC(2024, 11, 31);
  const out: { date: string; price: number }[] = [];
  for (let t = start, i = 0; t <= end; t += DAY, i++) {
    const p =
      100 +
      6 * Math.sin(i / 45) +
      2.5 * Math.sin(i / 9.3) +
      1.2 * Math.sin(i / 2.7) +
      0.6 * Math.sin(i * 1.9);
    out.push({
      date: new Date(t).toISOString().slice(0, 10),
      price: Math.round(p * 100) / 100,
    });
  }
  return out;
})();

export const DailyLine: StoryObj<Args> = {
  args: { w: 560, h: 200 },
  tags: ["gallery"],
  parameters: {
    gallery: {
      title: "Daily Price Line",
      description:
        "Fourteen months of daily prices drawn as a line on a time axis, with months labeled in the inner row and years in the outer row.",
    },
  },
  render: (args: Args) => {
    const container = initializeContainer();
    chart(typed(prices, { values: { date: Unit.time() } }), {
      w: args.w,
      h: args.h,
    })
      .mark(
        line({ x: "date", y: "price", stroke: "steelblue", strokeWidth: 2 })
      )
      .render(container);
    return container;
  },
};

// Hourly temperatures from Feb 28 00:00 to Mar 2 12:00, 2024 (UTC, a leap
// year), as JS Dates: a Date column is a time without a `typed` entry.
const readings = (() => {
  const start = Date.UTC(2024, 1, 28);
  const out: { time: Date; temp: number }[] = [];
  for (let h = 0; h <= 84; h++) {
    const temp =
      4 - 5 * Math.cos(((h - 3) / 24) * 2 * Math.PI) + 0.4 * Math.sin(h * 1.7);
    out.push({
      time: new Date(start + h * 36e5),
      temp: Math.round(temp * 10) / 10,
    });
  }
  return out;
})();

export const HourlyLine: StoryObj<Args> = {
  args: { w: 560, h: 200 },
  tags: ["gallery"],
  parameters: {
    gallery: {
      title: "Hourly Temperature Line",
      description:
        "Three and a half days of hourly temperatures across Feb 29 and the turn of the month, with hours in the inner axis row and days in the outer row.",
    },
  },
  render: (args: Args) => {
    const container = initializeContainer();
    chart(readings, { w: args.w, h: args.h })
      .mark(line({ x: "time", y: "temp", stroke: "steelblue", strokeWidth: 2 }))
      .render(container);
    return container;
  },
};

// Hourly readings in New York across the spring daylight saving change: the
// clock jumps from 2 AM to 3 AM on Mar 10, so that day is 23 hours long and
// its 12 AM to 6 AM cell is 5 hours wide. The values are instants (epoch
// milliseconds); the axis reads them in the zone they are typed with.
const newYork = Array.from({ length: 72 }, (_, h) => {
  const t = Date.UTC(2024, 2, 9, 5) + h * 36e5; // Mar 9, midnight in New York
  return {
    time: t,
    load: Math.round(50 + 30 * Math.sin((h / 24) * 2 * Math.PI)),
  };
});

export const DaylightSavingZone: StoryObj<Args> = {
  args: { w: 560, h: 200 },
  render: (args: Args) => {
    const container = initializeContainer();
    chart(
      typed(newYork, {
        values: { time: Unit.time({ zone: "America/New_York" }) },
      }),
      { w: args.w, h: args.h }
    )
      .mark(line({ x: "time", y: "load", stroke: "steelblue", strokeWidth: 2 }))
      .render(container);
    return container;
  },
};

// Release dates over about six years.
const releases = [
  ["v1.0", "2018-03-12"],
  ["v1.1", "2018-09-03"],
  ["v1.2", "2019-02-18"],
  ["v2.0", "2019-10-07"],
  ["v2.1", "2020-05-25"],
  ["v2.2", "2020-12-01"],
  ["v3.0", "2021-08-16"],
  ["v3.1", "2022-04-04"],
  ["v3.2", "2022-10-31"],
  ["v4.0", "2023-06-19"],
  ["v4.1", "2024-01-08"],
  ["v5.0", "2024-06-24"],
].map(([name, date]) => ({ name, date }));

export const EventTimeline: StoryObj<Args> = {
  args: { w: 560 },
  render: (args: Args) => {
    const container = initializeContainer();
    chart(typed(releases, { values: { date: Unit.time() } }), {
      axes: { x: true, y: false },
      w: args.w,
    })
      .flow(scatter({ by: "name", x: "date" }))
      .mark(circle({ r: 5, fill: "steelblue" }))
      .render(container);
    return container;
  },
};

// Daily counts over ten weeks, with a week row over a month row: the rows are
// independent partitions of the time line, so they need not nest.
const visits = (() => {
  const start = Date.UTC(2024, 0, 22);
  return Array.from({ length: 70 }, (_, i) => ({
    day: new Date(start + i * DAY).toISOString().slice(0, 10),
    visits: Math.round(
      120 + 40 * Math.sin((i / 7) * 2 * Math.PI) + 15 * Math.sin(i * 1.3)
    ),
  }));
})();

export const WeekOverMonthRows: StoryObj<Args> = {
  args: { w: 560, h: 200 },
  render: (args: Args) => {
    const container = initializeContainer();
    chart(typed(visits, { values: { day: Unit.time() } }), {
      axes: { x: { levels: [Calendar.week, Calendar.month] }, y: true },
      w: args.w,
      h: args.h,
    })
      .mark(line({ x: "day", y: "visits", stroke: "steelblue", strokeWidth: 2 }))
      .render(container);
    return container;
  },
};

// Revenue per calendar quarter, each bar spanning its quarter, with one
// Tableau-style label row whose labels come from a format function (the
// inferred year row is hidden).
const revenue = [
  ["2023-10-01", "2024-01-01", 342],
  ["2024-01-01", "2024-04-01", 325],
  ["2024-04-01", "2024-07-01", 402],
  ["2024-07-01", "2024-10-01", 393],
  ["2024-10-01", "2025-01-01", 444],
  ["2025-01-01", "2025-04-01", 431],
  ["2025-04-01", "2025-07-01", 451],
  ["2025-07-01", "2025-10-01", 547],
  ["2025-10-01", "2026-01-01", 577],
].map(([start, end, amount]) => ({ start, end, amount }));

export const QuarterlyBars: StoryObj<Args> = {
  args: { w: 560, h: 200 },
  render: (args: Args) => {
    const container = initializeContainer();
    chart(
      typed(revenue, { values: { start: Unit.time(), end: Unit.time() } }),
      {
        axes: {
          x: {
            title: false,
            levels: [
              Calendar.quarter.format((cell) =>
                cell.kind === "cell"
                  ? `Q${cell.quarter} '${String(cell.year % 100).padStart(2, "0")}`
                  : `Q${cell.quarter}`
              ),
              false,
            ],
          },
          y: true,
        },
        w: args.w,
        h: args.h,
      }
    )
      // The two ends are times, whose unit is an instant, so they share
      // the x axis.
      .flow(scatter({ by: "start", xMin: "start", xMax: "end" }))
      .mark(rect({ h: "amount" }))
      .render(container);
    return container;
  },
};

// The daily prices as dots with time running up the y axis: the month and
// year rows stand side by side, left of the axis.
export const VerticalDailyDots: StoryObj<Args> = {
  args: { w: 300, h: 480 },
  render: (args: Args) => {
    const container = initializeContainer();
    chart(typed(prices, { values: { date: Unit.time() } }), {
      w: args.w,
      h: args.h,
    })
      .flow(scatter({ by: "date", x: "price", y: "date" }))
      .mark(circle({ r: 1.5, fill: "steelblue" }))
      .render(container);
    return container;
  },
};

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

// The highest price of each month of 2024. The derive returns its months
// highest first, typed with the month order, so the bars run January to
// December.
export const MonthlyHighs: StoryObj<Args> = {
  args: { w: 480, h: 200 },
  render: (args: Args) => {
    const container = initializeContainer();
    chart(prices.filter((p) => p.date.startsWith("2024")), { w: args.w, h: args.h })
      .flow(
        derive(
          (rows: { date: string; price: number }[]) => {
            const high = new Map<string, number>();
            for (const r of rows) {
              const month = MONTHS[Number(r.date.slice(5, 7)) - 1];
              high.set(month, Math.max(high.get(month) ?? -Infinity, r.price));
            }
            return typed(
              [...high]
                .map(([month, price]) => ({ month, price }))
                .sort((a, b) => b.price - a.price),
              {
                values: {
                  month: Unit({ domain: Domain.discrete(MONTHS), traits: [Trait.ordered()] }),
                },
              }
            );
          }
        ),
        spread({ by: "month", dir: "x" })
      )
      .mark(rect({ h: "price", fill: "steelblue" }))
      .render(container);
    return container;
  },
};

// Units shipped from two warehouses each month of 2025, one row per
// warehouse and month. The month column is already binned, so it is typed
// as a column of month cells, and the two keys pick out one row. No row
// holds August (a stocktake), so its cell stays empty.
const shipped = [
  [1, 120, 80],
  [2, 135, 90],
  [3, 150, 110],
  [4, 160, 105],
  [5, 170, 125],
  [6, 185, 140],
  [7, 175, 150],
  [9, 190, 160],
  [10, 205, 170],
  [11, 230, 190],
  [12, 260, 210],
].flatMap(([m, north, south]) => {
  const month = `2025-${String(m).padStart(2, "0")}`;
  return [
    { warehouse: "North", month, units: north },
    { warehouse: "South", month, units: south },
  ];
});

export const MonthlyShipmentsByWarehouse: StoryObj<Args> = {
  args: { w: 560, h: 220 },
  render: (args: Args) => {
    const container = initializeContainer();
    chart(
      typed(shipped, {
        keys: { warehouse: {}, month: Cell([Calendar.year, Calendar.month]) },
        values: { units: Unit("units", { traits: [Trait.summable()] }) },
      }),
      { w: args.w, h: args.h }
    )
      .flow(
        partition({ by: "month", dir: "x" }),
        stack({ by: "warehouse", dir: "y" })
      )
      .mark(rect({ h: "units", fill: "warehouse" }))
      .render(container);
    return container;
  },
};
