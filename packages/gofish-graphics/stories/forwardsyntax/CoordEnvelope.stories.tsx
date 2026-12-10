/**
 * `Coord.envelope(shape, { y })`: coordinates inside a closed shape, each
 * row of it the whole of x, and y up the shape by length or by area. The
 * shape is read, never drawn: here it is a bottle drawn beside, and named.
 */
import type { Meta, StoryObj } from "@storybook/html";
import { initializeContainer } from "../helper";
import {
  chart,
  Color,
  createName,
  layer,
  polygon,
  rect,
  ref,
  spread,
  stack,
  Coord,
} from "../../src/lib";

const meta: Meta = {
  title: "Forward Syntax/Coord Envelope",
};
export default meta;

const smooth = (a: number, b: number, h: number) => {
  const t = Math.max(0, Math.min(1, (h - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** A wine bottle's half width at height `h` (0 at the bottom, 1 at the
 *  top), as a share of its width: a rounded heel, a straight body, a
 *  shoulder, a long neck and a lip. */
const bottleHalf = (h: number) => {
  const body = 0.44 + Math.sqrt(Math.min(1, h / 0.03)) * 0.06;
  const lip = h > 0.93 ? 0.025 : 0;
  return body + (0.14 - body) * smooth(0.52, 0.72, h) + lip;
};

/** A `w` by `h` outline of the bottle, in pixels, y down. */
const bottle = (w: number, h: number, n = 120): [number, number][] => {
  const right: [number, number][] = [];
  const left: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    right.push([(0.5 + bottleHalf(t)) * w, (1 - t) * h]);
    left.push([(0.5 - bottleHalf(t)) * w, (1 - t) * h]);
  }
  return [...right, ...left.reverse()];
};

/** A bottle filled to `share` of its volume, labeled. */
const filledBottle = (share: number, measure: "length" | "area") => {
  const glass = createName(`bottle-${measure}-${share}`);
  const fill = [
    { part: "wine", amount: share },
    { part: "air", amount: 100 - share },
  ];
  return layer([
    polygon({
      points: bottle(80, 240),
      fill: "white",
      stroke: "#4a3b3b",
      strokeWidth: 1.5,
    }).name(glass),
    chart(fill, {
      coord: Coord.envelope(ref(glass), { y: measure }),
      axes: false,
      legend: false,
      // The air is the bottle's own white: what is left of 100 percent.
      color: Color.palette({ wine: "#8c1c3a", air: "white" }),
    })
      .flow(stack({ by: "part", dir: "y" }))
      .mark(rect({ h: "amount", fill: "part" })),
  ]);
};

const SHARES = [30, 60, 75, 100];

// TODO(coord-transforms step 4, wall d): the coord should land on the
// bottle it names. The claim walk now knows where (a literal polygon claims
// its box, so `placedFromRefs` is known), but layout seats the coord, whose
// y runs up inside a layer that reads down, from the bottom of the room it
// is given (`seatOf` in layer.tsx), not where its claim placed it. Until it
// does, the canvas is exactly as tall as the bottle, so the bottle (placed
// from the top) and the coord (seated from the bottom) coincide.
// Gallery-tag these once the coord lands on the bottle by itself.
export const BottlesByArea: StoryObj = {
  render: () => {
    const container = initializeContainer();
    spread(
      { dir: "x", spacing: 24 },
      SHARES.map((s) => filledBottle(s, "area"))
    ).render(container, { w: 420, h: 240, legend: false });
    return container;
  },
};

export const BottlesByLength: StoryObj = {
  render: () => {
    const container = initializeContainer();
    spread(
      { dir: "x", spacing: 24 },
      SHARES.map((s) => filledBottle(s, "length"))
    ).render(container, { w: 420, h: 240, legend: false });
    return container;
  },
};

/** A layered drink: three parts stacked by the share of the bottle each
 *  fills. */
export const StackedByArea: StoryObj = {
  render: () => {
    const container = initializeContainer();
    const glass = createName("layered");
    const parts = [
      { part: "grenadine", amount: 20 },
      { part: "juice", amount: 45 },
      { part: "rum", amount: 25 },
      { part: "air", amount: 10 },
    ];
    layer([
      polygon({
        points: bottle(120, 300),
        fill: "white",
        stroke: "#4a3b3b",
        strokeWidth: 1.5,
      }).name(glass),
      chart(parts, {
        coord: Coord.envelope(ref(glass), { y: "area" }),
        axes: false,
        color: Color.palette({
          grenadine: "#b3123a",
          juice: "#f2a33a",
          rum: "#c9822f",
          air: "white",
        }),
      })
        .flow(stack({ by: "part", dir: "y" }))
        .mark(rect({ h: "amount", fill: "part" })),
    ]).render(container, { w: 260, h: 300, legend: false });
    return container;
  },
};

/** The grid of a bottle's own coordinates, its rows by height and by the
 *  share of the bottle under them. The bottle is inline, inside the coord,
 *  where y runs up, so its points are turned over. */
const bottleGrid = (measure: "length" | "area") =>
  chart([{ part: "bottle", amount: 100 }], {
    coord: Coord.envelope(
      polygon({ points: bottle(100, 300).map(([x, y]) => [x, 300 - y]) }),
      { y: measure }
    ),
    axes: { x: false, y: { title: `share by ${measure}` } },
    grid: true,
    w: 200,
    h: 340,
  })
    .flow(stack({ by: "part", dir: "y" }))
    .mark(
      rect({ h: "amount", fill: "none", stroke: "#4a3b3b", strokeWidth: 1.5 })
    );

export const GridByLengthAndArea: StoryObj = {
  render: () => {
    const container = initializeContainer();
    spread({ dir: "x", spacing: 20 }, [
      bottleGrid("length"),
      bottleGrid("area"),
    ]).render(container, { w: 440, h: 360 });
    return container;
  },
};
