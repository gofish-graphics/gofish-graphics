import type { Meta, StoryObj } from "@storybook/html";
import { initializeContainer } from "../helper";
import { chart, tile, rect, field, Tiling } from "../../src/lib";
import { gray } from "../../src/color";
import data from "vega-datasets";

const meta: Meta = {
  title: "Low Level Syntax/Treemap",
  argTypes: {
    w: { control: { type: "number", min: 100, max: 1000, step: 10 } },
    h: { control: { type: "number", min: 100, max: 1000, step: 10 } },
    spacing: { control: { type: "number", min: 0, max: 20, step: 1 } },
  },
};
export default meta;

type Args = { w: number; h: number; spacing: number };

type Movie = {
  Title: string;
  "Major Genre": string | null;
  "Worldwide Gross": number | null;
};

export const Default: StoryObj<Args> = {
  args: { w: 700, h: 420, spacing: 2 },
  loaders: [async () => ({ movies: await data["movies.json"]() })],
  tags: ["gallery"],
  parameters: {
    gallery: {
      title: "Treemap",
      description:
        "Movie counts by major genre laid out as a treemap of nested rectangles whose areas encode each genre's frequency.",
    },
  },
  render: (args: Args, context: any) => {
    const container = initializeContainer();
    const moviesRaw = context.loaded.movies as Movie[];

    chart(moviesRaw, { axes: false, w: args.w, h: args.h })
      .flow(
        tile({
          by: field("Major Genre").dropNulls(),
          size: "Worldwide Gross",
          spacing: args.spacing,
          padding: args.spacing,
          round: true,
          tiling: Tiling.squarify(),
        })
      )
      .mark(
        rect({
          fill: "Major Genre",
          stroke: gray,
          strokeWidth: 1,
          rx: 2,
          ry: 2,
        }).label("Major Genre", { placement: "center", color: "white", font: { size: 12 } })
      )
      .render(container);

    return container;
  },
};
