import type { Meta, StoryObj } from "@storybook/html";
import { circle, Coord, Curve, fr, Spacing } from "gofish-graphics";
import { tree, combine } from "../../src";
import { flareVis, gotreeBlues } from "../data";
import { initializeContainer } from "../helper";

// GoTree gallery port — SpiralLayout (polar spiral node-link).
// dsl: X = { Subtree: flatten, Root: juxtapose }; Y = { Subtree: flatten,
//      Root: juxtapose }; CoordinateSystem polar; Node circle, Link
//      straight, StaticThickness 1.
//   parentChild = (x: distribute, y: distribute)
//   sibling     = (x: distribute, y: distribute)
// Every relation steps one share around and one share out, so the nodes walk
// a spiral. Circles sized in pixels are points on the angle, so the shares
// around fill the turn. GoTree winds the other way round, so the steps
// around run in reverse.
const meta: Meta = { title: "GoTree / Gallery / SpiralLayout" };
export default meta;

const around = {
  kind: "distribute" as const,
  spacing: fr(1),
  order: "reverse" as const,
};
// A share out from center to center: the nodes' pixel sizes would sum past
// the radius along a chain of 48 siblings, so they are not stacked edge to
// edge.
const out = {
  kind: "distribute" as const,
  spacing: Spacing.pitch(fr(1), { at: "middle" }),
};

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
            fill: gotreeBlues[Math.min(d.depth, 2)],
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
