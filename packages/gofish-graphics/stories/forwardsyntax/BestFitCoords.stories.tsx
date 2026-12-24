import type { Meta, StoryObj } from "@storybook/html";
import { initializeContainer } from "../helper";
import { seattleWeather } from "../../src/data/seatle-weather";
import {
  atLeast,
  bestFit,
  chart,
  Coord,
  Cost,
  ellipse,
  fr,
  layer,
  percent,
  rect,
  Slack,
  spread,
  stack,
} from "../../src/lib";

// `bestFit` with coordinate spaces: a choice of the space a chart is drawn in,
// and a choice inside a polar space. Each group renders one spec at a few sizes.
const meta: Meta = { title: "Forward Syntax/Best Fit Coordinates" };
export default meta;

const show = (spec: () => any, w: number, h: number) => () => {
  const container = initializeContainer();
  spec().render(container, { w, h });
  return container;
};

// ─── A chart round a clock, or straight ──────────────────────────────────
// The two alternatives differ in their `coord` and its padding alone. The months
// go round a clock where the clock, without its names, fills at least 60% of the
// room, and straight where it does not. Names past the canvas are compared before
// that, so a tall room too narrow for the names of the columns gets the clock.

const MONTHS = [
  ...["Jan", "Feb", "Mar", "Apr", "May", "Jun"],
  ...["Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
];
/** Precipitation in Seattle by month, in mm: the mean of 2012 to 2015, from the
 *  NOAA records in vega-datasets. */
const rain = MONTHS.map((month, i) => ({
  month,
  mm:
    seattleWeather
      .filter((d) => Number(d.date.slice(5, 7)) === i + 1)
      .reduce((sum, d) => sum + d.precipitation, 0) / 4,
}));

const fillsRoom: Cost.CostTerm = {
  box: ({ root, width, height, room, tall }) =>
    root ? Math.max(0, 0.6 - (width * height) / (room! * tall!)) : 0,
};
const minimize = [Cost.overflow(), fillsRoom];
// The padding is room for the names outside the wedges.
const clockOrStraight = bestFit([
  { minimize, axes: false, coord: Coord.clock({ innerRadius: percent(20) }), padding: 26 },
  { minimize, axes: false },
]);
const months = (options: any = clockOrStraight) =>
  chart(rain, options)
    .flow(spread({ by: "month", dir: "x", spacing: 0 }))
    .mark(
      rect({ h: "mm", fill: "steelblue", stroke: "white" }).label("month", {
        placement: "outset",
      })
    );

export const MonthsSquare: StoryObj = {
  tags: ["gallery"],
  parameters: {
    gallery: {
      title: "Rain Round a Clock or Straight",
      description:
        "Seattle's rain by month, drawn round a clock where the room is close to square and as columns where it is not.",
    },
  },
  render: () => {
    const container = initializeContainer();
    months().render(container, { w: 300, h: 300 });
    return container;
  },
};
export const MonthsWide: StoryObj = { render: show(months, 600, 170) };
export const MonthsTall: StoryObj = { render: show(months, 280, 520) };

// ─── A parliament ────────────────────────────────────────────────────────
// The choice is the number of rings. A seat is as wide as its ring is deep, so
// fewer rings have larger seats, and the fewest whose seats fit are drawn.

type Party = { party: string; seats: number; color: string };

/** The 21st Bundestag, from left to right: the final result of the election of
 *  23 February 2025 (bundeswahlleiterin.de). */
const bundestag: Party[] = [
  { party: "Left", seats: 64, color: "#a6006b" },
  { party: "SPD", seats: 120, color: "#e3000f" },
  { party: "Greens", seats: 85, color: "#46962b" },
  { party: "SSW", seats: 1, color: "#003c8f" },
  { party: "CDU/CSU", seats: 208, color: "#222222" },
  { party: "AfD", seats: 152, color: "#009ee0" },
];

/** The radius of the empty middle, as a share of the whole. */
const HOLE = 0.35;

/** Every seat, with its party and with its width as a percent of its ring. A
 *  seat is 9 parts deep and the gap to the next ring 1 part. Each ring has seats
 *  in proportion to its radius, and the parties take the seats in order of their
 *  angle, so each is one wedge. */
const seatsIn = (parties: Party[], rings: number, sweep: number) => {
  const part = (1 - HOLE) / (10 * rings - 1);
  const radii = Array.from(
    { length: rings },
    (_, i) => HOLE + part * (10 * i + 4.5)
  );
  const all = radii.reduce((a, b) => a + b, 0);
  const order = parties.flatMap((p) => Array<Party>(p.seats).fill(p));
  let [length, taken] = [0, 0];
  return radii
    .flatMap((radius, ring) => {
      length += radius;
      const count = Math.round((order.length * length) / all) - taken;
      taken += count;
      const width = (100 * 9 * part) / (radius * sweep);
      return Array.from({ length: count }, (_, i) => ({
        ring,
        width,
        turn: (i + 0.5) / count,
      }));
    })
    .sort((a, b) => a.turn - b.turn)
    .map((seat, i) => ({ ...seat, ...order[i] }))
    .sort((a, b) => a.ring - b.ring);
};

/** A chart in the round space of the parliament, with room for the names. */
const inTheRound = (sweep: number) => ({
  coord: Coord.clock({
    innerRadius: percent(100 * HOLE),
    centralAngle: sweep,
    baselineAngle: (Math.PI + sweep) / 2,
  }),
  w: percent(100),
  h: percent(100),
  padding: 48,
  axes: false,
});

const seats = (parties: Party[], sweep: number) => (rings: number) =>
  chart(seatsIn(parties, rings, sweep), inTheRound(sweep))
    .flow(
      spread({ by: "ring", dir: "r", spacing: fr(1) }),
      spread({
        dir: "theta",
        w: percent(100),
        h: fr(9),
        spacing: atLeast(0),
        slack: Slack.even(),
      })
    )
    .mark(([seat]: any) =>
      ellipse({ w: percent(seat.width), fill: seat.color })
    );

/** The names, outside the wedges. The SSW has one seat, the dark blue one, and
 *  no room for its name. */
const names = (parties: Party[], sweep: number) =>
  chart(
    parties.map((p) => ({
      ...p,
      name: p.seats > 5 ? `${p.party} ${p.seats}` : "",
    })),
    inTheRound(sweep)
  )
    .flow(stack({ by: "party", dir: "theta" }))
    .mark(
      rect({ w: "seats", fill: "transparent" }).label("name", {
        placement: "outset",
      })
    );

const ringCounts = Array.from({ length: 16 }, (_, i) => i + 3);
const parliament = (parties: Party[], sweep: number) => () =>
  layer({ minimize: [Cost.overflow()] }, [
    bestFit(ringCounts, seats(parties, sweep)),
    names(parties, sweep),
  ]);
const half = parliament(bundestag, Math.PI);

export const ParliamentSquare: StoryObj = {
  tags: ["gallery"],
  parameters: {
    gallery: {
      title: "Parliament With the Largest Seats",
      description:
        "The 630 seats of the Bundestag elected in 2025, in as few rings as hold them, so that every seat is as large as it can be.",
    },
  },
  render: () => {
    const container = initializeContainer();
    half().render(container, { w: 400, h: 400 });
    return container;
  },
};
export const ParliamentWide: StoryObj = { render: show(half, 640, 320) };
export const ParliamentSmall: StoryObj = { render: show(half, 240, 240) };
export const ParliamentCircle: StoryObj = {
  render: show(parliament(bundestag, 2 * Math.PI), 400, 400),
};
