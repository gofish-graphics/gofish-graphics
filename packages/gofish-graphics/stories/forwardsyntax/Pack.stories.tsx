import type { Meta, StoryObj } from "@storybook/html";
import { initializeContainer } from "../helper";
import { seafood, type CatchData } from "../../src/data/catch";
import { chart, circle, enclose, pack, Shape } from "../../src/lib";

// Nested circle packing: one pack per lake, and the lakes packed together.
//
// A pack of pixel sizes keeps them, and its size follows from them. A pack
// of data sizes fits the box it is given (#967): the stories at the end.
const meta: Meta = {
  title: "Forward Syntax/Pack",
};
export default meta;

// One circle per catch record, all the same size, colored by species.
export const Nested: StoryObj = {
  render: () => {
    const container = initializeContainer();

    chart(seafood)
      .flow(pack({ by: "lake" }), pack())
      .mark(circle({ r: 12, fill: "species" }))
      .render(container);

    return container;
  },
};

// Circle area proportional to the catch count, with the radius computed in
// pixels. `FitsItsBox` below draws the same sizes from data.
export const NestedByCount: StoryObj = {
  render: () => {
    const container = initializeContainer();

    chart(seafood)
      .flow(pack({ by: "lake" }), pack())
      .mark((d: CatchData[]) =>
        circle({ r: 3 * Math.sqrt(d[0].count), fill: "species" })(d)
      )
      .render(container);

    return container;
  },
};

// Circle area proportional to the catch count, from data: the pack finds
// the size scale at which it, with a 2 px gap between circles, fills the
// 400 by 300 px it is given (#967).
export const FitsItsBox: StoryObj = {
  tags: ["gallery"],
  parameters: {
    gallery: {
      title: "Seafood Catch Bubbles",
      description:
        "Circles sized by catch count and colored by species, packed to fill a fixed 400 by 300 px box.",
    },
  },
  render: () => {
    const container = initializeContainer();

    chart(seafood, { w: 400, h: 300 })
      .flow(pack({ spacing: 2 }))
      .mark(circle({ area: "count", fill: "species" }))
      .render(container);

    return container;
  },
};

// The same circles packed by lake, with an outline around each lake. Every
// circle is on one size scale, which the outer pack fits to the box; the
// inner packs draw at it.
export const NestedFitsItsBox: StoryObj = {
  render: () => {
    const container = initializeContainer();

    chart(seafood, { w: 400, h: 400 })
      .flow(
        pack({ by: "lake", spacing: 6 }),
        enclose({
          shape: Shape.fillet({ radius: 8 }),
          padding: 3,
          fill: "none",
          stroke: "#999",
        }),
        pack({ spacing: 2 })
      )
      .mark(circle({ area: "count", fill: "species" }))
      .render(container);

    return container;
  },
};
