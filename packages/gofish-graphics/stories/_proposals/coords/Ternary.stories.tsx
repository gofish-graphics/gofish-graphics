// Prototype stories for the coordinate-transforms proposal: a ternary plot
// under a story-level `ternary` coord record (tcHelpers.ts). Throwaway.
//
// Intended user-facing code (NOT implemented):
//
//   chart(soils, { coord: Coord.ternary(), axes: true })
//     .flow(scatter({ a: "sand", b: "silt", c: "clay" }))
//     .mark(circle({ r: 3, fill: "texture" }))
//
// What runs today: the coord has two data axes, x = silt (right corner) and
// y = clay (top corner); sand is never stated, it is 100 − silt − clay. Every
// guide is an ordinary mark in those data coordinates: a grid line is a
// `line` between two points of constant share, a tick is a short `line`
// that extends a grid line past the edge, and a tick label is a `text` at a
// data point past the tick (moved through the coord by the `warpText`
// emulation, see tcHelpers.ts).
import type { Meta, StoryObj } from "@storybook/html";
import { initializeContainer } from "../../helper";
import {
  chart,
  layer,
  scatter,
  group,
  line,
  polygon,
  circle,
  text,
  Color,
} from "../../../src/lib";
import { ternary, warpText } from "./tcHelpers";
import {
  soils,
  textureRegions,
  textureNames,
  gridLines,
  frame,
  ticks,
  tickLabels,
  titles,
  TEXTURE_COLORS,
} from "./ternaryData";

const meta: Meta = {
  title: "Proposals/Coords/Ternary",
};
export default meta;

/** Darker hues for the points-only story, one per class that occurs. */
const POINT_COLORS: Record<string, string> = {
  clay: "#b5651d",
  "sandy clay": "#d4a017",
  "clay loam": "#6b8e23",
  "sandy clay loam": "#e07b39",
  loam: "#2e8b57",
  "silt loam": "#1f77b4",
  "sandy loam": "#c0392b",
  "silty clay loam": "#6a5acd",
  "silty clay": "#8e44ad",
  "loamy sand": "#e6a157",
  silt: "#17becf",
  sand: "#a0522d",
};

const W = 460;
const H = 420;

/** The coord: margin 22 percent so tick labels and titles stay inside the
 *  window the fitted space frames. */
const coord = () => warpText(ternary({ margin: 22 }));

/** Lines through pairs of rows with the same `id`. The connector form
 *  (`scatter` then `line()`), not the shape form `line({ x, y })`: the shape
 *  form is a function of x and throws on a line of constant silt (two rows
 *  at one x). `end` numbers the two rows of a line. */
const lines = (rows: any[], stroke: string, strokeWidth: number) =>
  chart(rows.map((r, i) => ({ ...r, end: i % 2 })))
    .flow(group({ by: "id" }), scatter({ by: "end", x: "silt", y: "clay" }))
    .mark(line({ stroke, strokeWidth }));

/** The three axes and the grid: grid lines, edges, ticks, tick labels,
 *  titles. All of them are rows in (silt, clay). */
const guides = () => [
  lines(gridLines, "#d0d0d0", 0.75),
  lines(frame, "#444", 1.25),
  lines(ticks, "#444", 1),
  chart(tickLabels)
    .flow(scatter({ by: "id", x: "silt", y: "clay" }))
    .mark(text({ text: "text", fontSize: 10, fill: "#444", textAnchor: "middle" })),
  // One chart per title: `rotate` is a literal option, not a channel.
  ...titles.map((t) =>
    chart([t])
      .flow(scatter({ by: "text", x: "silt", y: "clay" }))
      .mark(
        text({
          text: "text",
          fontSize: 12,
          fontWeight: 600,
          fill: "#222",
          textAnchor: "middle",
          rotate: t.rotate,
        })
      )
  ),
];

export const SoilTexture: StoryObj = {
  render: () => {
    const container = initializeContainer();
    container.style.width = `${W}px`;
    layer(
      {
        coord: coord(),
        w: W,
        h: H,
        padding: 4,
      },
      [
        chart(textureRegions, { color: Color.palette(TEXTURE_COLORS) })
          .flow(group({ by: "texture" }))
          .mark(
            polygon({ points: "ring", fill: "texture", stroke: "#8a7f72", strokeWidth: 0.75 })
          ),
        ...guides(),
        chart(textureNames)
          .flow(scatter({ by: "texture", x: "silt", y: "clay" }))
          .mark(text({ text: "texture", fontSize: 9, fill: "#5a4a3a", textAnchor: "middle" })),
        chart(soils)
          .flow(scatter({ by: "id", x: "silt", y: "clay" }))
          .mark(circle({ r: 3.5, fill: "#2b2b2b", stroke: "white", strokeWidth: 1 })),
      ]
    ).render(container, { legend: false });
    return container;
  },
};

export const Points: StoryObj = {
  render: () => {
    const container = initializeContainer();
    container.style.width = `${W}px`;
    layer({ coord: coord(), w: W, h: H, padding: 4 }, [
      ...guides(),
      chart(soils, { color: Color.palette(POINT_COLORS) })
        .flow(scatter({ by: "id", x: "silt", y: "clay" }))
        .mark(circle({ r: 4, fill: "texture", stroke: "white", strokeWidth: 0.75 })),
    ]).render(container, { legend: false });
    return container;
  },
};
