import type { Meta, StoryObj } from "@storybook/html";
import { initializeContainer } from "../helper";
import {
  chart,
  circle,
  Color,
  Coord,
  Domain,
  fr,
  group,
  line,
  ribbon,
  scatter,
  selectAll,
  Spacing,
  spread,
  stack,
  Trait,
  typed,
  Unit,
} from "../../src/lib";

const meta: Meta = {
  title: "Forward Syntax/Cyclic",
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

// A wind direction is a place on a loop: 360 degrees is 0 again. The numbers
// are illustrative.
const Degrees = Unit("°", {
  domain: Domain.continuous({ min: 0, max: 360 }),
  traits: [Trait.cyclic()],
});
const readings = typed(
  [
    { from: 350, speed: 6 },
    { from: 10, speed: 6 },
    { from: 100, speed: 6 },
  ],
  { values: { from: { name: "From", unit: Degrees } } }
);

// The readings at 350 and 10 degrees are 20 degrees apart, one on each side of
// north, and the third is a quarter of a turn on from the second.
export const WindReadings: StoryObj<Args> = {
  args: { w: 320, h: 320 },
  render: (args: Args) => {
    const container = initializeContainer();
    chart(readings, { w: args.w, h: args.h, coord: Coord.clock(), axes: true })
      .flow(scatter({ x: "from", y: "speed" }))
      .mark(circle({ r: 5, fill: "#3d5a80" }))
      .render(container);
    return container;
  },
};

// The same directions written from -180 to 180. North, 0, is at the top still.
const Bearing = Unit("bearing", {
  domain: Domain.continuous({ min: -180, max: 180 }),
  traits: [Trait.cyclic()],
});
export const WindReadingsFromSouth: StoryObj<Args> = {
  args: { w: 320, h: 320 },
  render: (args: Args) => {
    const container = initializeContainer();
    chart(
      typed(
        [
          { from: -10, speed: 6 },
          { from: 10, speed: 6 },
          { from: 100, speed: 6 },
        ],
        { values: { from: Bearing } }
      ),
      { w: args.w, h: args.h, coord: Coord.clock(), axes: true }
    )
      .flow(scatter({ x: "from", y: "speed" }))
      .mark(circle({ r: 5, fill: "#3d5a80" }))
      .render(container);
    return container;
  },
};

// The mean speed of the wind from each direction it was measured in. The line
// goes on from the last direction to the first.
const speeds = typed(
  [
    { from: 20, speed: 5 },
    { from: 75, speed: 3 },
    { from: 130, speed: 4 },
    { from: 190, speed: 8 },
    { from: 240, speed: 11 },
    { from: 285, speed: 9 },
    { from: 335, speed: 7 },
  ],
  { values: { from: { name: "From", unit: Degrees }, speed: "m/s" } }
);
export const SpeedByDirection: StoryObj<Args> = {
  args: { w: 320, h: 320 },
  render: (args: Args) => {
    const container = initializeContainer();
    chart(speeds, {
      w: args.w,
      h: args.h,
      coord: Coord.clock(),
      axes: true,
      scales: { "m/s": { domain: [0, 12] } },
    })
      .mark(line({ x: "from", y: "speed", stroke: "#3d5a80", strokeWidth: 2 }))
      .render(container);
    return container;
  },
};

// On a straight axis the ends of the loop are apart, so the line stays open.
export const SpeedByDirectionStraight: StoryObj<Args> = {
  args: { w: 420, h: 240 },
  render: (args: Args) => {
    const container = initializeContainer();
    chart(speeds, {
      w: args.w,
      h: args.h,
      axes: true,
      scales: { "m/s": { domain: [0, 12] } },
    })
      .mark(line({ x: "from", y: "speed", stroke: "#3d5a80", strokeWidth: 2 }))
      .render(container);
    return container;
  },
};

// Hours of wind a week from each compass point, in two seasons. The points are
// levels on a loop, laid out in this order, and north-west is next to north.
const points = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
const Compass = Unit({
  domain: Domain.discrete(points),
  traits: [Trait.cyclic()],
});
const Hours = Unit("h", { traits: [Trait.summable()] });
const hours = {
  winter: [9, 6, 3, 2, 4, 8, 11, 12],
  summer: [4, 5, 6, 5, 7, 9, 6, 4],
};
const rose = typed(
  Object.entries(hours).flatMap(([season, h]) =>
    points.map((point, i) => ({ season, point, hours: h[i] }))
  ),
  { values: { point: Compass, hours: Hours } }
);
const season = {
  color: Color.palette({ winter: "#3d5a80", summer: "#d98f3f" }),
};

export const WindRose: StoryObj<Args> = {
  tags: ["gallery"],
  parameters: {
    gallery: {
      title: "Wind Rose",
      description:
        "The hours a week the wind blows from each compass point, one closed line around the compass for winter and one for summer.",
    },
  },
  args: { w: 360, h: 360 },
  render: (args: Args) => {
    const container = initializeContainer();
    chart(rose, {
      w: args.w,
      h: args.h,
      coord: Coord.clock(),
      axes: true,
      grid: true,
      legend: true,
      scales: { season, h: { domain: [0, 12] } },
    })
      .flow(
        group({ by: "season" }),
        spread({
          by: "point",
          dir: "x",
          spacing: Spacing.pitch(fr(1), { at: "middle" }),
        })
      )
      .mark(circle({ y: "hours", r: 3.5, fill: "season" }).name("dots"))
      .layer(
        chart(selectAll("dots"))
          .flow(group({ by: "season" }))
          .mark(line({ stroke: "season", strokeWidth: 2 }))
      )
      .render(container);
    return container;
  },
};

// A ribbon over a cyclic column closes too, and so does one stacked on another.
const turns = typed(
  Object.entries(hours).flatMap(([season, h]) =>
    h.map((hours, i) => ({ season, from: 20 + 45 * i, hours }))
  ),
  { values: { from: { name: "From", unit: Degrees }, hours: Hours } }
);
export const StackedRibbons: StoryObj<Args> = {
  args: { w: 360, h: 360 },
  render: (args: Args) => {
    const container = initializeContainer();
    chart(turns, {
      w: args.w,
      h: args.h,
      coord: Coord.clock(),
      axes: true,
      legend: true,
      scales: { season },
    })
      .flow(stack({ by: "season", dir: "y" }))
      .mark(ribbon({ x: "from", h: "hours", fill: "season" }))
      .render(container);
    return container;
  },
};
