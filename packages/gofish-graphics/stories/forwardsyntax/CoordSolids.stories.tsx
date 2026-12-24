/**
 * The world drawn on a solid seen from one side, after Ágnes Dénes's "Map
 * Projections" (1973-79): `Coord.geo` with a projection object
 * `{ project, facing, outline }` that `solid` (./solids.ts) builds for a
 * solid of revolution. The coord draws only the side that faces the reader,
 * cutting the land and the grid where the surface turns away, and `grid`
 * draws the graticule and the solid's outline.
 */
import type { Meta, StoryObj } from "@storybook/html";
import { initializeContainer } from "../helper";
import { world110m } from "../../src/data/world110m";
import { chart, polygon, Coord } from "../../src/lib";
import { solid, lemon, hotDog, egg } from "./solids";

const meta: Meta = {
  title: "Forward Syntax/Coord Solids",
  argTypes: {
    w: { control: { type: "number", min: 100, max: 1200, step: 10 } },
    h: { control: { type: "number", min: 100, max: 1200, step: 10 } },
  },
};
export default meta;

type Args = { w: number; h: number };

export const Lemon: StoryObj<Args> = {
  args: { w: 420, h: 420 },
  render: (args: Args) => {
    const container = initializeContainer();
    chart(world110m, {
      coord: Coord.geo(solid(lemon, { rotate: [20, -18] })),
      grid: true,
      w: args.w,
      h: args.h,
    })
      .mark(
        polygon({
          points: "ring",
          fill: "#e4dcc8",
          stroke: "#1a1a1a",
          strokeWidth: 0.8,
        })
      )
      .render(container);
    return container;
  },
};

export const HotDog: StoryObj<Args> = {
  args: { w: 420, h: 420 },
  render: (args: Args) => {
    const container = initializeContainer();
    chart(world110m, {
      coord: Coord.geo(
        solid(hotDog, { rotate: [110, -12, -90], axis: [90, 0] })
      ),
      grid: true,
      w: args.w,
      h: args.h,
    })
      .mark(
        polygon({
          points: "ring",
          fill: "#e4dcc8",
          stroke: "#1a1a1a",
          strokeWidth: 0.8,
        })
      )
      .render(container);
    return container;
  },
};

export const Egg: StoryObj<Args> = {
  tags: ["gallery"],
  parameters: {
    gallery: {
      title: "The world on an egg",
      description:
        "The world map drawn on an egg and seen from one side, the land and the graticule cut where the shell turns away, after Ágnes Dénes's idea of projecting the globe onto a lemon, a hot dog and an egg.",
    },
  },
  args: { w: 420, h: 420 },
  render: (args: Args) => {
    const container = initializeContainer();
    chart(world110m, {
      coord: Coord.geo(solid(egg, { rotate: [10, -25, -12] })),
      grid: true,
      w: args.w,
      h: args.h,
    })
      .mark(
        polygon({
          points: "ring",
          fill: "#e4dcc8",
          stroke: "#1a1a1a",
          strokeWidth: 0.8,
        })
      )
      .render(container);
    return container;
  },
};
