import type { Meta, StoryObj } from "@storybook/html";
import { initializeContainer } from "../helper";
import { tile, circle, chart, Tiling, Color } from "../../src/lib";
import {
  titanicPassengers,
  type TitanicPassenger,
} from "../../src/data/titanicPassengers";

const meta: Meta = {
  title: "atom/TitanicUnitDots",
  argTypes: {
    w: { control: { type: "number", min: 200, max: 900, step: 10 } },
    h: { control: { type: "number", min: 200, max: 900, step: 10 } },
    spacing: { control: { type: "number", min: 0, max: 6, step: 0.5 } },
  },
};

export default meta;

type Args = { w: number; h: number; spacing: number };

export const Default: StoryObj<Args> = {
  args: { w: 1000, h: 320, spacing: 0 },
  tags: ["gallery"],
  parameters: {
    gallery: {
      title: "Titanic Fare Circle Treemap",
      description: "Each Titanic passenger drawn as a circle sized by fare paid and colored by survival, packed into a squarified treemap and faceted by passenger class.",
    },
  },
  render: (args: Args) => {
    const container = initializeContainer();
    chart(titanicPassengers, {
      scales: { survived: { color: Color.palette(["#2b8cbe", "#ff8408"]) } },
      w: args.w,
      h: args.h,
    }).facet({by: "pclass", dir: "x"})
      .flow(tile({ h: "fare", size: "fare", spacing: args.spacing, tiling: Tiling.squarify({ ratio: 1 }), sort: "desc" }))
      .mark(circle({ fill: "survived", stroke: "#ccc", strokeWidth: 1 }))
      .render(container);
    return container;
  },
};
