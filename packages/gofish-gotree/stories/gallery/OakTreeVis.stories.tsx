import type { Meta, StoryObj } from "@storybook/html";
import { circle, Coord, Curve, fr, Spacing } from "gofish-graphics";
import { tree, combine } from "../../src";
import { flareVis, gotreeBlues } from "../data";
import { initializeContainer } from "../helper";

// GoTree gallery port — OakTreeVis (polar node-link with step links).
// dsl: Node=circle, Color=depth, StaticSize=8, Link=curveStepBefore,
//   CoordinateSystem=polar, PolarAxis=x-axis, PolarCenter=right,
//   Layout AxisIndependent (bottom-up):
//     X: Root=within/align(left)  Subtree=flatten (→ distribute)
//     Y: Root=include  (→ nest)   Subtree=flatten (→ distribute)
//   parentChild = (x: align start, y: nest)
//   sibling     = (x: distribute,  y: distribute)
// Siblings step around and out, so each level winds outward. Circles sized in
// pixels are points on the angle, so the `fr(1)` gaps fill the turn; on the
// radius `nest` sets a parent in the middle of its children's span. The links
// are drawn on the screen: curveStepBefore runs along the parent's x first
// and then across to the child, so the links out of one parent share a
// vertical trunk: `Curve.orthogonal({ turn: "start" })` with `dir: "x"`.
//
// NOTES:
//  - GoTree's root sits at the bottom of a straight trunk, because its
//    PolarAxis and PolarCenter options move the pole off the root. Here the
//    root is at the pole, the center of the clock, so the trunk runs through
//    the middle of the spiral. Neither option is expressible (no θ/r swap,
//    and `center` is a screen offset, not a polar anchor).
const meta: Meta = { title: "GoTree / Gallery / OakTreeVis" };
export default meta;

export const OakTreeVis: StoryObj = {
  render: () => {
    const container = initializeContainer();
    tree(
      {
        node: (d) =>
          circle({
            r: 8,
            fill: gotreeBlues[Math.min(d.depth, 2)],
            stroke: "white",
            strokeWidth: 1,
          }),
        link: {
          curve: Curve.orthogonal({ turn: "start" }),
          dir: "x",
          stroke: "#5f5f5f",
          strokeWidth: 1.5,
        },
        parentChild: combine({
          x: { kind: "align", alignment: "start" },
          y: "nest",
        }),
        sibling: combine({
          x: { kind: "distribute", spacing: fr(1) },
          // A share out from center to center, so the nodes' pixel sizes
          // do not sum along a level's 16 siblings.
          y: {
            kind: "distribute",
            spacing: Spacing.pitch(fr(1), { at: "middle" }),
          },
        }),
        coord: Coord.clock(),
      },
      flareVis
    ).render(container, { w: 500, h: 500 });
    return container;
  },
};
