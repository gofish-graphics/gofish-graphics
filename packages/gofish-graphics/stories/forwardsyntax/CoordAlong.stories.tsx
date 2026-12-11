/**
 * `Coord.along(path)`: x is length along a path, y the distance to its
 * left. The path is a shape the coord reads and never draws.
 */
import type { Meta, StoryObj } from "@storybook/html";
import { initializeContainer } from "../helper";
import {
  chart,
  circle,
  Color,
  ellipse,
  layer,
  line,
  rect,
  scatter,
  spread,
  Coord,
} from "../../src/lib";

const meta: Meta = {
  title: "Forward Syntax/Coord Along",
};
export default meta;

/** Du Bois, assessed value of household and kitchen furniture owned by
 *  Georgia Negroes, in dollars (1900 Paris Exposition). */
const furniture = [
  { year: "1875", value: 21186 },
  { year: "1880", value: 498532 },
  { year: "1885", value: 736170 },
  { year: "1890", value: 1173624 },
  { year: "1895", value: 1322694 },
  { year: "1899", value: 1434975 },
];

const YEARS = Color.palette({
  1875: "#e8a0a8",
  1880: "#9fa8cf",
  1885: "#b8a58f",
  1890: "#e8b830",
  1895: "#cfc8b8",
  1899: "#dc143c",
});

/** A spiral in from 12 o'clock, clockwise, `pitch` apart per turn, after a
 *  straight run to the right as long as the labels that hang before the
 *  bars: the points of a line, in pixels. Its
 *  first turn eases in, so its lanes start level. */
const spiralPoints = (
  R: number,
  pitch: number,
  turns: number,
  leadIn: number
) => {
  const ease = Math.PI / 4;
  const pts = [{ x: -leadIn, y: R }];
  const n = Math.ceil(turns * 360);
  for (let i = 0; i <= n; i++) {
    const th = (2 * Math.PI * turns * i) / n;
    const r =
      R - (pitch / (2 * Math.PI)) * (th - ease * (1 - Math.exp(-th / ease)));
    pts.push({ x: r * Math.sin(th), y: r * Math.cos(th) });
  }
  return pts;
};

// Six lanes of 8 px, 4 px apart, are one turn's pitch: 72 px. The line is
// drawn in a room the size of its points' extent, so one unit of its data is
// one pixel and the pitch stays 72 px.
const PITCH = 72;
const spiralPts = spiralPoints(230, PITCH, 3, 110);
const span = (k: "x" | "y") =>
  Math.max(...spiralPts.map((p) => p[k])) -
  Math.min(...spiralPts.map((p) => p[k]));
const spiral = chart(spiralPts, { axes: false })
  .flow(scatter({ x: "x", y: "y" }))
  .mark(line());

const yearValue = (rows: { year: string; value: number }[]) =>
  `${rows[0].year}: $${rows[0].value.toLocaleString("en-US")}`;

export const FurnitureSpiral: StoryObj = {
  tags: ["gallery"],
  parameters: {
    gallery: {
      title: "Du Bois furniture spiral",
      description:
        "W. E. B. Du Bois's spiral of the assessed value of furniture owned by Black Georgians, 1875 to 1899: each year's bar runs along one lane of a spiral path.",
    },
  },
  render: () => {
    const container = initializeContainer();
    container.style.background = "#e8d9c5";
    container.style.display = "inline-block";
    // Outward from the path is up in the coord, so the first year, on the
    // outside, is last in its lanes; down the page, it is first.
    const lanes = spread({ by: "year", dir: "y", spacing: 4, reverse: true });
    chart(furniture, {
      coord: Coord.along(spiral, { width: PITCH }),
      w: span("x"),
      h: span("y"),
      padding: 0,
      color: YEARS,
      legend: false,
    })
      .flow(lanes)
      .mark(
        rect({ w: "value", h: 8, fill: "year" }).label(yearValue, {
          placement: "outset-left",
          fontSize: 10,
        })
      )
      .render(container, { legend: false });
    return container;
  },
};

const bars = ["A", "B", "C", "D", "E"].map((k, i) => ({
  k,
  value: [42, 78, 55, 90, 30][i],
}));

/** One wave of a sine, left to right: the points of a line. */
const wave = chart(
  Array.from({ length: 201 }, (_, i) => ({
    x: (8 * i) / 200,
    y: Math.sin((Math.PI * 8 * i) / 200 / 4),
  })),
  { axes: false }
)
  .flow(scatter({ x: "x", y: "y" }))
  .mark(line());

export const WaveBars: StoryObj = {
  render: () => {
    const container = initializeContainer();
    chart(bars, {
      coord: Coord.along(wave, { width: 50 }),
      axes: true,
      grid: true,
      w: 560,
      h: 280,
    })
      .flow(spread({ by: "k", dir: "x" }))
      .mark(rect({ h: "value", fill: "#3d7cc9" }))
      .render(container);
    return container;
  },
};

// Lanes of pixels along a spiral, with data on x. What x holds picks the
// map: positions lie on the path's normals, and lengths are as long in
// every lane.
const lanePts = spiralPoints(150, 70, 1.6, 20);
const laneSpan = (k: "x" | "y") =>
  Math.max(...lanePts.map((p) => p[k])) - Math.min(...lanePts.map((p) => p[k]));
const laneSpiral = () =>
  chart(lanePts, { axes: false })
    .flow(scatter({ x: "x", y: "y" }))
    .mark(line({ stroke: "#bbb" }));
const onLaneSpiral = { w: laneSpan("x"), h: laneSpan("y"), padding: 0 };

const dots = ["p", "q", "r"].flatMap((lane) =>
  Array.from({ length: 7 }, (_, i) => ({ lane, t: 5 * i }))
);

/** Dots at data x in three pixel lanes: x holds positions, so the dots at
 *  one x lie on one grid line, the path's normal there. */
export const DotsInLanes: StoryObj = {
  render: () => {
    const container = initializeContainer();
    chart(dots, {
      coord: Coord.along(laneSpiral()),
      axes: true,
      grid: true,
      ...onLaneSpiral,
    })
      .flow(spread({ by: "lane", dir: "y", spacing: 14 }), scatter({ x: "t" }))
      .mark(circle({ r: 3, fill: "lane" }))
      .render(container);
    return container;
  },
};

const laneBars = [
  { k: "A", value: 30 },
  { k: "B", value: 50 },
  { k: "C", value: 80 },
];

/** Bars `w: value` in three pixel lanes: x holds lengths, so a unit of
 *  value is as long in every lane, and each bar ends on its grid line. */
export const BarsInLanes: StoryObj = {
  render: () => {
    const container = initializeContainer();
    chart(laneBars, {
      coord: Coord.along(laneSpiral()),
      axes: true,
      grid: true,
      ...onLaneSpiral,
    })
      .flow(spread({ by: "k", dir: "y", spacing: 6 }))
      .mark(rect({ w: "value", h: 10, fill: "k" }))
      .render(container);
    return container;
  },
};

/** The bars with dots at data x on the same x: lengths and positions on
 *  one axis are positions, so the bars stand on the normals. */
export const BarsAndDotsInLanes: StoryObj = {
  render: () => {
    const container = initializeContainer();
    layer(
      {
        coord: Coord.along(laneSpiral()),
        axes: true,
        grid: true,
        ...onLaneSpiral,
      },
      [
        chart(laneBars)
          .flow(spread({ by: "k", dir: "y", spacing: 6 }))
          .mark(rect({ w: "value", h: 10, fill: "k" })),
        chart(dots.filter((d) => d.lane === "p"))
          .flow(scatter({ x: "t" }))
          .mark(circle({ r: 4, fill: "#222" })),
      ]
    ).render(container);
    return container;
  },
};

export const Circle: StoryObj = {
  render: () => {
    const container = initializeContainer();
    chart(bars, {
      coord: Coord.along(ellipse({}), { width: 60 }),
      w: 300,
      h: 300,
    })
      .flow(spread({ by: "k", dir: "x" }))
      .mark(rect({ h: "value", fill: "#3d7cc9" }))
      .render(container);
    return container;
  },
};
