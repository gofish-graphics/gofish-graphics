import type { Meta, StoryObj } from "@storybook/html";
import { circle, Coord, Curve } from "gofish-graphics";
import { tree } from "../../src";
import { byDepth, flareVis, gotreeBlues } from "../data";
import { initializeContainer } from "../helper";

// GoTree gallery port — RadialTree (shallow radial node-link tree).
// dsl: X = { Subtree: flatten, Root: within }; Y = { Subtree: align,
//      Root: juxtapose }; CoordinateSystem polar; Node circle, Link straight.
//   parentChild = (x: align middle, y: distribute)  ← within / juxtapose
//   sibling     = (x: distribute,   y: align)       ← flatten / align
// Under the clock, x is the angle and y the radius, and these are `tree`'s
// defaults there: each leaf sits in the middle of a slot, one share of the
// turn, a parent is centered over its children's slots, and each ring is one
// share of the radius past the one before. The relations read the circles at
// their centers, so their pixel sizes take no room.
// GoTree's subtree margin of -0.20w (neighboring fans overlap a little) is
// not reproduced: the gaps are equal.
const meta: Meta = { title: "GoTree / Gallery / RadialTree" };
export default meta;

export const RadialTree: StoryObj = {
  render: () => {
    const container = initializeContainer();
    tree(
      {
        node: (d) =>
          circle({
            r: 13,
            fill: byDepth(gotreeBlues)(d),
            stroke: "white",
            strokeWidth: 1.3,
          }),
        link: { curve: Curve.linear(), stroke: "#5f5f5f", strokeWidth: 1.9 },
        coord: Coord.clock(),
      },
      flareVis
    ).render(container, { w: 500, h: 500 });
    return container;
  },
};
