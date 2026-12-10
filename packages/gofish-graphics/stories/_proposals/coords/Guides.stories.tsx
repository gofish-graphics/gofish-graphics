// Prototype for the coordinate-transforms proposal: one rule for axes and
// grid lines under any coord. The same data and the same `guides(...)` call
// under each space; no per-space drawing code. Throwaway.
import type { Meta, StoryObj } from "@storybook/html";
import { initializeContainer } from "../../helper";
import { chart, layer, scatter, circle, rect, Coord, v } from "../../../src/lib";
import type { CoordinateTransform } from "../../../src/ast/coordinateTransforms/coord";
import { guides, warpLabels } from "./guides";
import { cartesian, spiral, along, sCurve, wavyFitted, between } from "./protoCoords";

const meta: Meta = { title: "Proposals/Coords/Guides" };
export default meta;

const W = 360;
const H = 300;

// ─── data ──────────────────────────────────────────────────────────────────

const points = [
  [0.5, 12], [1.4, 30], [2.2, 22], [3.1, 48], [4.0, 41], [4.8, 63],
  [5.9, 55], [6.7, 78], [7.6, 70], [8.8, 88], [9.9, 81], [11.2, 94],
].map(([x, y]) => ({ x, y }));
const X: [number, number] = [0, 12];
const Y: [number, number] = [0, 100];

const bars = ["A", "B", "C", "D", "E"].map((k, i) => ({
  k,
  i: i + 1,
  value: [42, 78, 55, 90, 30][i],
}));
const BX: [number, number] = [0.5, 5.5];

// ─── the two content variants and their guides ─────────────────────────────

const scatterContent = () =>
  chart(points)
    .flow(scatter({ x: "x", y: "y" }))
    .mark(circle({ r: 3.5, fill: "#3d7cc9" }));

type At = {
  x?: "min" | "max";
  y?: "min" | "max";
  yTicks?: number[];
  /** The bars' x window, if not `BX`. */
  xWindow?: [number, number];
};
const Y_TICKS = [0, 25, 50, 75, 100];

const scatterGuides = (at: At = {}) =>
  guides({
    x: { window: X, ticks: [0, 2, 4, 6, 8, 10, 12], at: at.x },
    y: { window: Y, ticks: at.yTicks ?? Y_TICKS, at: at.y },
  });

// Bars: data width (`v(0.7)`) and data height, at numeric positions. A
// fitted space has no ordinal axis, so `spread` cannot place them.
const barContent = () =>
  chart(bars)
    .flow(scatter({ x: "i" }))
    .mark(rect({ w: v(0.7), h: "value", fill: "#3d7cc9" }));

const barGuides = (at: At = {}) =>
  guides({
    x: {
      window: at.xWindow ?? BX,
      ticks: [1, 2, 3, 4, 5],
      format: (t) => bars[t - 1].k,
      grid: false,
      at: at.x,
    },
    y: { window: Y, ticks: at.yTicks ?? Y_TICKS, at: at.y },
  });

/** Guides under the data, in one coord. */
const draw = (
  coord: CoordinateTransform,
  variant: "scatter" | "bars",
  at: At = {},
  padding = 30,
  shift?: { x: number; y: number }
) => {
  const container = initializeContainer();
  const g = variant === "scatter" ? scatterGuides(at) : barGuides(at);
  const content = variant === "scatter" ? scatterContent() : barContent();
  // WALL: a space without `fit` (the polar family) is as big as its content
  // warped (coord.tsx:595-621), which does not count labels moved at lower
  // time, and it sits at the top left; it is centered by hand (`shift`).
  layer({ coord: warpLabels(coord), padding }, [...g.lines, content, g.labels]).render(container, {
    transform: shift,
    w: W,
    h: H,
    axes: false,
  });
  return container;
};

const win = (w: [number, number]) => ({ min: w[0], max: w[1], size: w[1] - w[0] });
/** A library space with a declared window, so its guides have one. */
const pinned = (c: CoordinateTransform, x: [number, number], y: [number, number]) =>
  ({ ...c, dataWindow: [win(x), win(y)] }) as CoordinateTransform;

// ─── stories ───────────────────────────────────────────────────────────────

export const Cartesian: StoryObj = { render: () => draw(cartesian(X, Y), "scatter") };
export const CartesianBars: StoryObj = { render: () => draw(cartesian(BX, Y), "bars") };

// Half the slack around a 2 x 105 px disc in a 360 x 300 box.
const CLOCK_SHIFT = { x: 75, y: -45 }; // the root transform's y runs up

// The radius axis has no tick at 100: there it meets the rim, which runs
// out in the very direction its tick and label would.
const CLOCK_AT: At = { x: "max", yTicks: [0, 25, 50, 75] };
// An empty sector after E, for the radius axis's labels.
const CLOCK_BX: [number, number] = [0.5, 6];

export const Clock: StoryObj = {
  render: () => draw(pinned(Coord.clock({ innerRadius: 0.3 }), X, Y), "scatter", CLOCK_AT, 45, CLOCK_SHIFT),
};
export const ClockBars: StoryObj = {
  render: () =>
    draw(
      pinned(Coord.clock({ innerRadius: 0.3 }), CLOCK_BX, Y),
      "bars",
      { ...CLOCK_AT, xWindow: CLOCK_BX },
      45,
      CLOCK_SHIFT
    ),
};

/** Today: the library's built-in polar axes. */
export const ClockToday: StoryObj = {
  render: () => {
    const container = initializeContainer();
    chart(points, { coord: Coord.clock({ innerRadius: 0.3 }), axes: true })
      .flow(scatter({ x: "x", y: "y" }))
      .mark(circle({ r: 3.5, fill: "#3d7cc9" }))
      .render(container, { w: W, h: H });
    return container;
  },
};

// The band is about 25 px thick, too thin for five labels across it.
const SPIRAL_AT: At = { x: "max", yTicks: [0, 50, 100] };

export const Spiral: StoryObj = {
  render: () =>
    draw(spiral(X, Y, { turns: 2, gap: 0.7, hole: 0.8 }), "scatter", SPIRAL_AT, 20),
};
export const SpiralBars: StoryObj = {
  render: () =>
    draw(spiral(BX, Y, { turns: 1.5, gap: 0.7, hole: 0.8 }), "bars", SPIRAL_AT, 20),
};

// The band is too thin for five labels across it, as on the spiral.
const ALONG_AT: At = { yTicks: [0, 50, 100] };

export const Along: StoryObj = {
  render: () => draw(along(sCurve(), X, Y, { width: 1.3 }), "scatter", ALONG_AT),
};
export const AlongBars: StoryObj = {
  render: () => draw(along(sCurve(), BX, Y, { width: 1.3 }), "bars", ALONG_AT),
};

export const Wavy: StoryObj = {
  render: () => draw(pinned(Coord.wavy(), X, Y), "scatter"),
};
export const WavyFitted: StoryObj = {
  render: () => draw(wavyFitted(X, Y), "scatter"),
};

/** Between two curves: the unit box goes up from a bottom curve to a top
 *  curve, at each x. */
const BOTTOM = (s: number) => 0.25 * Math.sin(Math.PI * s);
const TOP = (s: number) => 1.1 - 0.35 * Math.sin(Math.PI * s);
export const Envelope: StoryObj = {
  render: () => draw(between(BOTTOM, TOP, X, Y), "scatter"),
};
export const EnvelopeBars: StoryObj = {
  render: () => draw(between(BOTTOM, TOP, BX, Y), "bars"),
};
