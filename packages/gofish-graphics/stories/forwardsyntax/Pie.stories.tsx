import type { Meta, StoryObj } from "@storybook/html";
import { initializeContainer } from "../helper";
import { seafood } from "../../src/data/catch";
import { nightingale } from "../../src/data/nightingale";
import {
  chart,
  rect,
  stack,
  spread,
  derive,
  field,
  Coord,
} from "../../src/lib";

const meta: Meta = {
  title: "Forward Syntax/Pie",
  argTypes: {
    w: {
      control: { type: "number", min: 100, max: 1000, step: 10 },
    },
    h: {
      control: { type: "number", min: 100, max: 1000, step: 10 },
    },
    padding: {
      control: { type: "number", min: 10, max: 150, step: 5 },
    },
  },
};
export default meta;

type Args = { w: number; h: number; padding: number };

export const Basic: StoryObj<Args> = {
  args: { w: 400, h: 400, padding: 80 },
  tags: ["gallery"],
  parameters: {
    gallery: {
      title: "Pie Chart",
      description:
        "A pie chart breaking down total fish catch by species, with each wedge's angle proportional to its share of the catch.",
    },
  },
  render: (args: Args) => {
    const container = initializeContainer();

    chart(seafood, { coord: Coord.clock(), axes: true, padding: args.padding, w: args.w, h: args.h })
      .flow(stack({ by: "species",  dir: "x" }))
      .mark(rect({ w: "count", fill: "species" }))
      .render(container);

    return container;
  },
};

export const Donut: StoryObj<Args> = {
  args: { w: 400, h: 400, padding: 60 },
  tags: ["gallery"],
  parameters: {
    gallery: {
      title: "Donut Chart",
      description:
        "A donut chart of fish catch by species, where the open center leaves a ring of wedges sized by each species' share of the total.",
    },
  },
  render: (args: Args) => {
    const container = initializeContainer();

    chart(seafood, { coord: Coord.clock(), axes: true, padding: args.padding, w: args.w, h: args.h })
      .flow(stack({ by: "species",  dir: "x", y: 50, h: 50 }))
      .mark(rect({ w: "count", fill: "species" }))
      .render(container);

    return container;
  },
};

export const SmallMultiples: StoryObj<Args> = {
  args: { w: 700, h: 140 },
  tags: ["gallery"],
  parameters: {
    gallery: {
      title: "Small Multiple Pie Charts",
      description:
        "One pie chart per lake, side by side, each breaking that lake's fish catch down by species.",
    },
  },
  render: (args: Args) => {
    const container = initializeContainer();

    // One pie per lake: the spread lays the lakes out, and each lake is a
    // nested chart, a polar space where its species stack around a circle.
    // Each species is its share of the lake's catch, so every pie is a
    // full circle.
    chart(seafood, { w: args.w, h: args.h })
      .flow(spread({ by: "lake", dir: "x", spacing: 20 }))
      .mark(
        chart({ coord: Coord.clock(), w: 100, h: 100, padding: 0 })
          .flow(
            stack({
              by: "species",
              dir: "x",
              size: field("count").normalize(),
            })
          )
          .mark(rect({ fill: "species" }))
      )
      .render(container);

    return container;
  },
};

export const Rose: StoryObj<Args> = {
  args: { w: 400, h: 400 },
  tags: ["gallery"],
  parameters: {
    gallery: {
      title: "Nightingale Rose Chart",
      description:
        "A recreation of Florence Nightingale's polar-area diagram of Crimean War mortality, with each month's wedge extending by cause of death (disease, wounds, and other).",
    },
  },
  render: (args: Args) => {
    const container = initializeContainer();

    // A wider polar inset, so the rotated radial title fits until the coord
    // reserves what its axes draw (#1165).
    chart(nightingale, {
      coord: Coord.clock(),
      axes: true,
      padding: 40,
      w: args.w,
      h: args.h,
    })
      .flow(
        spread({ by: "Month", dir: "x", spacing: 0, axes: {x: false, y: true} }),
        stack({ by: "Type", dir: "y" }),
        /* TODO: push this into the h encoding of rect */
        derive((d) => d.map((d) => ({ ...d, Death: Math.sqrt(d.Death) })))
      )
      .mark(
        /* TODO: remove emX wart */
        rect({ w: (Math.PI * 2) / 12, emX: true, h: "Death", fill: "Type" })
      )
      .render(container);

    return container;
  },
};
