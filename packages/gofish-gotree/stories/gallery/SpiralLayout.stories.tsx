import type { Meta, StoryObj } from "@storybook/html";
import { circle, Coord, Curve, fr } from "gofish-graphics";
import { tree, combine } from "../../src";
import { byDepth, flareVis, gotreeBlues } from "../data";
import { initializeContainer } from "../helper";

// GoTree gallery port — SpiralLayout (polar spiral node-link).
// dsl: X = { Subtree: flatten, Root: juxtapose }; Y = { Subtree: flatten,
//      Root: juxtapose }; CoordinateSystem polar; Node circle, Link
//      straight, StaticThickness 1.
//   parentChild = (x: distribute, y: distribute)
//   sibling     = (x: distribute, y: distribute)
// Every relation steps one share around and one share out, so the nodes walk
// a spiral: each has a slot of one share on both axes and sits in its middle,
// so its pixel size takes no room. GoTree winds the other way round, so the
// steps around run in reverse.
const meta: Meta = { title: "GoTree / Gallery / SpiralLayout" };
export default meta;

const around = {
  kind: "distribute" as const,
  slot: fr(1),
  order: "reverse" as const,
};
const out = { kind: "distribute" as const, slot: fr(1) };

export const SpiralLayout: StoryObj = {
  tags: ["gallery"],
  parameters: {
    gallery: {
      title: "GoTree: Spiral Layout",
      description:
        "A spiral tree layout distributing nodes along both angular and radial axes to wind the hierarchy outward.",
    },
  },
  render: () => {
    const container = initializeContainer();
    tree(
      {
        node: (d) =>
          circle({
            r: 9,
            fill: byDepth(gotreeBlues)(d),
            stroke: "white",
            strokeWidth: 1,
          }),
        link: { curve: Curve.linear(), stroke: "#5f5f5f", strokeWidth: 1 },
        parentChild: combine({
          x: around,
          y: out,
        }),
        sibling: combine({
          x: around,
          y: out,
        }),
        coord: Coord.clock(),
      },
      flareVis
    ).render(container, { w: 500, h: 500 });
    return container;
  },
};
