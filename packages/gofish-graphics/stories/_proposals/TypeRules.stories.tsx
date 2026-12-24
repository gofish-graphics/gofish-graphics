/**
 * The examples of the type rules proposal (`proposals/type-rules`): each is an
 * ordinary spec, drawn as GoFish draws it today, so a wrong picture here is what
 * a user gets.
 */
import type { Meta, StoryObj } from "@storybook/html";
import { initializeContainer, renderRefused } from "../helper";
import {
  chart,
  circle,
  Color,
  Coord,
  Domain,
  group,
  line,
  rect,
  scatter,
  selectAll,
  spread,
  stack,
  Trait,
  typed,
  Unit,
} from "../../src/lib";

const meta: Meta = { title: "Proposals/Type Rules" };
export default meta;

// Cups sold at a café, by day and drink, and each day's noon temperature.
const cafe = [
  { day: "Mon", drink: "tea", cups: 10 },
  { day: "Mon", drink: "coffee", cups: 20 },
  { day: "Tue", drink: "tea", cups: 30 },
  { day: "Tue", drink: "coffee", cups: 5 },
  { day: "Wed", drink: "tea", cups: 9 },
  { day: "Wed", drink: "coffee", cups: 15 },
];
const noon = [
  { day: "Mon", i: 0, celsius: 10, fahrenheit: 50 },
  { day: "Tue", i: 1, celsius: 20, fahrenheit: 68 },
  { day: "Wed", i: 2, celsius: 15, fahrenheit: 59 },
];

const draw = (c: any): HTMLElement => {
  const container = initializeContainer();
  c.render(container);
  return container;
};
const story = (make: () => any): StoryObj => ({ render: () => draw(make()) });
const refused = (make: () => any): StoryObj => ({
  render: () => {
    const container = initializeContainer();
    renderRefused(container, make(), 460);
    return container;
  },
});
const size = { w: 240, h: 200 };
const drinks = {
  scales: {
    discrete: { color: Color.palette({ tea: "#7aa874", coffee: "#8a5a3b" }) },
  },
} as any;

export const SpreadOfStacks = story(() =>
  chart(cafe, { ...size, ...drinks })
    .flow(spread({ by: "drink", dir: "x" }), stack({ by: "day", dir: "y" }))
    .mark(rect({ h: "cups", fill: "drink", stroke: "white", strokeWidth: 2 }))
);
export const StackOfSpreads = story(() =>
  chart(cafe, { ...size, ...drinks })
    .flow(stack({ by: "day", dir: "y" }), spread({ by: "drink", dir: "x" }))
    .mark(rect({ h: "cups", fill: "drink", stroke: "white", strokeWidth: 2 }))
);
export const StackOfStacks = story(() =>
  chart(cafe, { ...size, ...drinks })
    .flow(stack({ by: "day", dir: "y" }), stack({ by: "drink", dir: "y" }))
    .mark(
      rect({ w: 60, h: "cups", fill: "drink", stroke: "white", strokeWidth: 2 })
    )
);
export const BarsCelsius = story(() =>
  chart(noon, size)
    .flow(spread({ by: "day", dir: "x" }))
    .mark(rect({ h: "celsius", fill: "#c8553d" }))
);
export const BarsFahrenheit = story(() =>
  chart(noon, size)
    .flow(spread({ by: "day", dir: "x" }))
    .mark(rect({ h: "fahrenheit", fill: "#c8553d" }))
);
export const DotsCelsius = story(() =>
  chart(noon, size)
    .flow(scatter({ by: "day", x: "i", y: "celsius" }))
    .mark(circle({ r: 6, fill: "#c8553d" }))
);
export const DotsFahrenheit = story(() =>
  chart(noon, size)
    .flow(scatter({ by: "day", x: "i", y: "fahrenheit" }))
    .mark(circle({ r: 6, fill: "#c8553d" }))
);

const line3 = (order: string[]) => () => {
  const rows = order.map((drink) => ({
    drink,
    cups: { tea: 49, coffee: 40, juice: 12 }[drink],
  }));
  return chart(rows, size)
    .flow(spread({ by: "drink", dir: "x", spacing: 60 }))
    .mark(circle({ r: 5, cy: "cups", fill: "#3d5a80" } as any).name("dots"))
    .layer(
      chart(selectAll("dots")).mark(line({ stroke: "#3d5a80", strokeWidth: 2 }))
    );
};
export const LineOverNames = story(line3(["tea", "coffee", "juice"]));
export const LineOverNamesReordered = story(line3(["coffee", "juice", "tea"]));

// Two readings 20 degrees apart, either side of north, and one from the east.
const wind = [
  { hour: "6:00", degrees: 350 },
  { hour: "9:00", degrees: 10 },
  { hour: "12:00", degrees: 100 },
].map((d) => ({ ...d, angle: (d.degrees * Math.PI) / 180, one: 1 }));
export const WindOnClock = story(() =>
  chart(wind, { w: 220, h: 220, coord: Coord.clock() })
    .flow(scatter({ by: "hour", x: "angle", y: "one" }))
    .mark(circle({ r: 7, fill: "hour", opacity: 0.6 } as any))
);

// What it should draw, reached by adding two unseen readings at 0 and at a full
// turn, so that the data's range is the period.
const ends = [0, 2 * Math.PI].map((angle, i) => ({
  hour: `end ${i}`,
  angle,
  one: 1,
}));
export const WindOnClockWithPeriod = story(() =>
  chart([...wind, ...ends], {
    w: 220,
    h: 220,
    coord: Coord.clock(),
    legend: false,
  })
    .flow(scatter({ by: "hour", x: "angle", y: "one" }))
    .mark(
      circle({ r: 7, fill: "hour", opacity: 0.6 } as any).hidden((d: any) =>
        String(d.hour ?? d[0]?.hour).startsWith("end")
      )
    )
);

const equal = ["inner", "middle", "outer"].map((ring) => ({ ring, cups: 20 }));
export const EqualBarsOnRings = story(() =>
  chart(equal, {
    w: 240,
    h: 240,
    coord: Coord.clock({ centralAngle: (3 * Math.PI) / 2, innerRadius: 24 }),
    axes: false,
  })
    .flow(spread({ by: "ring", dir: "y", spacing: 6 }))
    .mark(rect({ w: "cups", fill: "ring" }))
);

// Three shops' sales as logs, counted in dollars and then in cents.
const sales = [
  { shop: "A", usd: 10 },
  { shop: "B", usd: 100 },
  { shop: "C", usd: 1000 },
].map((d) => ({
  ...d,
  log_usd: Math.log10(d.usd),
  log_cents: Math.log10(d.usd * 100),
}));
const logBars = (h: string) => () =>
  chart(sales, size)
    .flow(spread({ by: "shop", dir: "x" }))
    .mark(rect({ h, fill: "#6b7fa8" }));
export const LogBarsDollars = story(logBars("log_usd"));
export const LogBarsCents = story(logBars("log_cents"));

// Money in and out of an account over two weeks.
const account = [
  { week: "1", move: "in", usd: 30 },
  { week: "1", move: "out", usd: -25 },
  { week: "2", move: "in", usd: 10 },
];
export const SignedStackOfStacks = story(() =>
  chart(account, size)
    .flow(stack({ by: "week", dir: "y" }), stack({ by: "move", dir: "y" }))
    .mark(rect({ w: 60, h: "usd", fill: "week", stroke: "white" }))
);

const totals = cafe.map((d) => ({
  ...d,
  day_cups: cafe.filter((e) => e.day === d.day).reduce((n, e) => n + e.cups, 0),
}));
export const Mosaic = story(() =>
  chart(totals, { ...size, ...drinks })
    .flow(stack({ by: "day", dir: "x" }), stack({ by: "drink", dir: "y" }))
    .mark(
      rect({
        w: "day_cups",
        h: "cups",
        fill: "drink",
        stroke: "white",
        strokeWidth: 2,
      })
    )
);

// Profit goes below zero, and a radius does not.
const profit = [
  { shop: "A", usd: 20 },
  { shop: "B", usd: -10 },
  { shop: "C", usd: 15 },
];
export const ProfitOnStraight = story(() =>
  chart(profit, size)
    .flow(spread({ by: "shop", dir: "x" }))
    .mark(rect({ h: "usd", fill: "shop" }))
);
// Refused, so the story shows the message.
export const ProfitOnRadius = refused(() =>
  chart(profit, { w: 220, h: 220, coord: Coord.clock(), axes: false })
    .flow(spread({ by: "shop", dir: "x", spacing: 0 }))
    .mark(rect({ h: "usd", fill: "shop" }))
);

// Two sides that do not cancel, against two signs that do.
const people = [
  { side: "men", count: 10 },
  { side: "women", count: 12 },
];
export const TwoSides = story(() =>
  chart(
    typed(people, {
      values: {
        side: Unit({
          domain: Domain.discrete(["men", "women"]),
          traits: [Trait.diverging()],
        }),
      },
    }),
    { w: 240, h: 60 }
  )
    .flow(stack({ by: "side", dir: "x" }))
    .mark(rect({ w: "count", h: 40, fill: "side" }))
);
const flow = [
  { move: "in", usd: 12 },
  { move: "out", usd: -10 },
];
export const TwoSigns = story(() =>
  chart(flow, { w: 240, h: 60 })
    .flow(stack({ by: "move", dir: "x" }))
    .mark(rect({ w: "usd", h: 40, fill: "move", opacity: 0.6 } as any))
);

// Twice as much and half as much are the same size of change.
const change = [
  { shop: "A", factor: 2 },
  { shop: "B", factor: 0.5 },
  { shop: "C", factor: 1 },
].map((d) => ({ ...d, minus_one: d.factor - 1, log2: Math.log2(d.factor) }));
const factorBars = (h: string) => () =>
  chart(change, size)
    .flow(spread({ by: "shop", dir: "x" }))
    .mark(rect({ h, fill: "#6b7fa8" }));
export const FactorsFromOne = story(factorBars("minus_one"));
export const FactorsAsLogs = story(factorBars("log2"));

// A bar between two positions: its length is the gap, so °C is fine.
const ranges = [
  { day: "Mon", low: 6, high: 13 },
  { day: "Tue", low: 11, high: 22 },
  { day: "Wed", low: 9, high: 16 },
];
export const TempRanges = story(() =>
  chart(ranges, size)
    .flow(spread({ by: "day", dir: "x" }))
    .mark(rect({ y: "low", y2: "high", fill: "#c8553d" } as any))
);

// A humidity is a share of a whole, and no day reached the whole.
const humidity = [
  { day: "Mon", humidity: 0.42 },
  { day: "Tue", humidity: 0.61 },
  { day: "Wed", humidity: 0.55 },
];
const humidityBars = (scales?: any) => () =>
  chart(humidity, { ...size, ...(scales ? { scales } : {}) } as any)
    .flow(spread({ by: "day", dir: "x" }))
    .mark(rect({ h: "humidity", fill: "#4f86a6" }));
export const HumidityToData = story(humidityBars());
export const HumidityToFull = story(
  humidityBars({ humidity: { domain: [0, 1] } })
);

// Hours of wind from each compass point. The closed line repeats north, which
// a cyclic key would do by itself.
const points = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
const hours = [9, 6, 3, 2, 4, 8, 11, 12];
const rose = [...points, "N again"].map((point, i) => ({
  point,
  angle: (i * Math.PI) / 4,
  hours: hours[i % 8]!,
}));
const roseLine = (rows: typeof rose) => () =>
  chart(rows, {
    w: 220,
    h: 220,
    coord: Coord.clock(),
    scales: {
      angle: { domain: [0, 2 * Math.PI] },
      hours: { domain: [0, 12] },
    },
  } as any).mark(
    line({ x: "angle", y: "hours", stroke: "#3d5a80", strokeWidth: 2 } as any)
  );
export const RoseOpen = story(roseLine(rose.slice(0, 8)));
export const RoseClosed = story(roseLine(rose));

// A ship crosses the date line, where 180 and -180 are one place.
const ship = [
  { leg: 1, lon: 120, lat: 10 },
  { leg: 1, lon: 150, lat: 18 },
  { leg: 1, lon: 172, lat: 25 },
  { leg: 1, lon: -165, lat: 30 },
  { leg: 1, lon: -130, lat: 34 },
];
const cut = 25 + (30 - 25) * (8 / 23);
const wrapped = [
  ...ship.slice(0, 3),
  { leg: 1, lon: 180, lat: cut },
  { leg: 2, lon: -180, lat: cut },
  ...ship.slice(3).map((d) => ({ ...d, leg: 2 })),
];
const shipLine = (rows: typeof ship) => () =>
  chart(rows, {
    w: 260,
    h: 130,
    scales: { lon: { domain: [-180, 180] } },
  } as any)
    .flow(group({ by: "leg" }))
    .mark(
      line({ x: "lon", y: "lat", stroke: "#3d5a80", strokeWidth: 2 } as any)
    );
export const ShipJumps = story(shipLine(ship));
export const ShipWraps = story(shipLine(wrapped));
