import type { Meta, StoryObj } from "@storybook/html";
import { circle, Coord, Curve, fr, Spacing } from "gofish-graphics";
import { tree, combine } from "../../src";
import { byDepth, flareVis, gotreeBlues } from "../data";
import { initializeContainer } from "../helper";

// GoTree gallery port — radial-deep (radial node-link tree with tapering
// curved links).
// dsl: X = { Subtree: flatten, Root: include }; Y = { Subtree: align,
//      Root: juxtapose }; CoordinateSystem polar; Node circle (StaticSize
//      10), Link curve, Thickness by depth.
//   parentChild = (x: align middle, y: distribute) ← include / juxtapose
//   sibling     = (x: distribute, y: align)        ← flatten / align
// GoTree's include centers a parent over its children. A circle sized in
// pixels has no length on the angle to hold them with, so it is aligned at
// their middle. Each leaf has a slot of one share of the turn, and each ring
// is one share of the radius past the one before. GoTree's `curve` link is a
// screen bezier that leaves and enters every node vertically (d3
// `linkVertical`), in a polar tree too, so it bends on y.
const meta: Meta = { title: "GoTree / Gallery / radial-deep" };
export default meta;

export const RadialDeep: StoryObj = {
  tags: ["gallery"],
  parameters: {
    gallery: {
      title: "GoTree: Radial Deep Tree",
      description:
        "A deep radial node-link tree fanning many hierarchy levels outward from the center.",
    },
  },
  render: () => {
    const container = initializeContainer();
    tree(
      {
        node: (d) =>
          circle({
            r: 12.5,
            fill: byDepth(gotreeBlues)(d),
            stroke: "white",
            strokeWidth: 1,
          }),
        // Thicker near the root: 4.7 px out of the root, 2.3 px below.
        link: (parent) => ({
          curve: Curve.bezier({ bend: "y" }),
          stroke: "#5f5f5f",
          strokeWidth: parent.depth === 0 ? 4.7 : 2.3,
        }),
        parentChild: combine({
          x: "align",
          y: { kind: "distribute", spacing: Spacing.pitch(fr(1)) },
        }),
        sibling: combine({
          x: { kind: "distribute", slot: fr(1) },
          y: { kind: "align", alignment: "baseline" },
        }),
        coord: Coord.clock(),
      },
      flareVis
    ).render(container, { w: 500, h: 500 });
    return container;
  },
};
