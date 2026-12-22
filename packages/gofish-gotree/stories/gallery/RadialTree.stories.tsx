import type { Meta, StoryObj } from "@storybook/html";
import { circle, Coord, Curve, fr } from "gofish-graphics";
import { tree, combine } from "../../src";
import { byDepth, flareVis, gotreeBlues } from "../data";
import { initializeContainer } from "../helper";

// GoTree gallery port — RadialTree (shallow radial node-link tree).
// dsl: X = { Subtree: flatten, Root: within }; Y = { Subtree: align,
//      Root: juxtapose }; CoordinateSystem polar; Node circle, Link straight.
//   parentChild = (x: align middle, y: distribute)  ← within / juxtapose
//   sibling     = (x: distribute,   y: align start) ← flatten / align
// Under the clock, x is the angle and y the radius. A circle sized in pixels
// is a point of the space, so it takes no room, and a gap of `fr(1)` is one
// share: of the turn on the angle, where the leaves go evenly around, and of
// the radius, where each ring is one share out.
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
        parentChild: combine({
          x: { kind: "align", alignment: "middle" },
          y: { kind: "distribute", spacing: fr(1) },
        }),
        sibling: combine({
          x: { kind: "distribute", spacing: fr(1) },
          y: { kind: "align", alignment: "start" },
        }),
        coord: Coord.clock(),
      },
      flareVis
    ).render(container, { w: 500, h: 500 });
    return container;
  },
};
