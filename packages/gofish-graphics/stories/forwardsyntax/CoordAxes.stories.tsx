/**
 * Axes and grid lines under coordinate transforms: one rule for every coord
 * (`axes/coordGuides.tsx`). The same `axes` and `grid` options, keyed by the
 * coord's coordinate names, under clock, wavy and geo.
 */
import type { Meta, StoryObj } from "@storybook/html";
import { initializeContainer } from "../helper";
import { world110m } from "../../src/data/world110m";
import {
  chart,
  circle,
  polygon,
  rect,
  scatter,
  spread,
  percent,
  Coord,
} from "../../src/lib";

const meta: Meta = {
  title: "Forward Syntax/Coord Axes",
  argTypes: {
    w: { control: { type: "number", min: 100, max: 1200, step: 10 } },
    h: { control: { type: "number", min: 100, max: 1200, step: 10 } },
  },
};
export default meta;

type Args = { w: number; h: number };

const points = [
  [0.5, 12],
  [1.4, 30],
  [2.2, 22],
  [3.1, 48],
  [4.0, 41],
  [4.8, 63],
  [5.9, 55],
  [6.7, 78],
  [7.6, 70],
  [8.8, 88],
  [9.9, 81],
  [11.2, 94],
].map(([x, y]) => ({ x, y }));

const bars = ["A", "B", "C", "D", "E"].map((k, i) => ({
  k,
  value: [42, 78, 55, 90, 30][i],
}));

export const ClockPoints: StoryObj<Args> = {
  args: { w: 360, h: 300 },
  render: (args: Args) => {
    const container = initializeContainer();
    chart(points, {
      coord: Coord.clock({ innerRadius: percent(30) }),
      axes: true,
      grid: true,
      w: args.w,
      h: args.h,
    })
      .flow(scatter({ x: "x", y: "y" }))
      .mark(circle({ r: 3.5, fill: "#3d7cc9" }))
      .render(container);
    return container;
  },
};

export const ClockBars: StoryObj<Args> = {
  args: { w: 360, h: 300 },
  render: (args: Args) => {
    const container = initializeContainer();
    chart(bars, {
      coord: Coord.clock({ innerRadius: percent(30) }),
      axes: true,
      grid: true,
      w: args.w,
      h: args.h,
    })
      .flow(spread({ by: "k", dir: "x", spacing: 0 }))
      .mark(
        rect({
          w: (Math.PI * 2) / bars.length,
          emX: true,
          h: "value",
          fill: "#3d7cc9",
          stroke: "white",
        })
      )
      .render(container);
    return container;
  },
};

export const ClockAxisAt: StoryObj<Args> = {
  args: { w: 360, h: 300 },
  render: (args: Args) => {
    const container = initializeContainer();
    chart(points, {
      coord: Coord.clock(),
      axes: { theta: { at: 50 }, r: { at: 6, title: "y" } },
      w: args.w,
      h: args.h,
    })
      .flow(scatter({ x: "x", y: "y" }))
      .mark(circle({ r: 3.5, fill: "#3d7cc9" }))
      .render(container);
    return container;
  },
};

export const Wavy: StoryObj<Args> = {
  args: { w: 360, h: 300 },
  render: (args: Args) => {
    const container = initializeContainer();
    chart(points, {
      coord: Coord.wavy(),
      axes: true,
      grid: true,
      w: args.w,
      h: args.h,
    })
      .flow(scatter({ x: "x", y: "y" }))
      .mark(circle({ r: 3.5, fill: "#3d7cc9" }))
      .render(container);
    return container;
  },
};

export const GeoGrid: StoryObj<Args> = {
  args: { w: 600, h: 400 },
  render: (args: Args) => {
    const container = initializeContainer();
    chart(world110m, {
      coord: Coord.geo("equalEarth"),
      grid: true,
      w: args.w,
      h: args.h,
    })
      .mark(polygon({ points: "ring", fill: "#f7f7f7", stroke: "#aaa" }))
      .render(container);
    return container;
  },
};

export const GeoAxes: StoryObj<Args> = {
  args: { w: 600, h: 500 },
  render: (args: Args) => {
    const container = initializeContainer();
    chart(world110m, {
      coord: Coord.geo("equalEarth", { lon: [-180, -30], lat: [-60, 84] }),
      axes: true,
      grid: true,
      w: args.w,
      h: args.h,
    })
      .mark(polygon({ points: "ring", fill: "#f7f7f7", stroke: "#aaa" }))
      .render(container);
    return container;
  },
};
