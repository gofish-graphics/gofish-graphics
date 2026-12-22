import type { Meta, StoryObj } from "@storybook/html";
import { initializeContainer } from "../helper";
import { seafood } from "../../src/data/catch";
import {
  chart,
  spread,
  stack,
  rect,
  ribbon,
  field,
  fr,
  percent,
  Coord,
} from "../../src/lib";

const meta: Meta = {
  title: "Forward Syntax/Ribbon",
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

export const Basic: StoryObj<Args> = {
  args: { w: 400, h: 400 },
  tags: ["gallery"],
  parameters: {
    gallery: {
      title: "Ribbon Chart",
      description:
        "A ribbon chart tracking fish catch by species across six lakes, where each species' band is reordered at every lake so the largest sits on top and ribbons cross as rankings change.",
    },
  },
  render: (args: Args) => {
    const container = initializeContainer();

    chart(seafood, { w: args.w, h: args.h })
      .flow(
        spread({ by: "lake", dir: "x", spacing: fr(3) }),
        stack({ by: field("species").sort("count"), dir: "y" })
      )
      .mark(rect({ h: "count", fill: "species" }))
      .layer(ribbon({ opacity: 0.8 }))
      .render(container);

    return container;
  },
};

export const Polar: StoryObj<Args> = {
  args: { w: 400, h: 400 },
  tags: ["gallery"],
  parameters: {
    gallery: {
      title: "Polar Ribbon Chart",
      description:
        "The lake-by-lake fish catch ribbons wrapped around a polar layout, coiling each species into a swirling spiral of nested colored bands.",
    },
  },
  render: (args: Args) => {
    const container = initializeContainer();

    chart(seafood, {
      w: args.w,
      h: args.h,
      coord: Coord.clock({ innerRadius: percent(20) }),
    })
      .flow(
        spread({ by: "lake", dir: "x", spacing: fr(3) }),
        stack({ by: field("species").sort("count"), dir: "y" })
      )
      .mark(rect({ h: "count", fill: "species" }))
      .layer(ribbon({ opacity: 0.8 }))
      .render(container);

    return container;
  },
};
