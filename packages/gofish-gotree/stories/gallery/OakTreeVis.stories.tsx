import type { Meta, StoryObj } from "@storybook/html";
import { circle, Coord, Curve, fr } from "gofish-graphics";
import { tree, combine } from "../../src";
import { byDepth, flareVis, gotreeBlues, type FlareNode } from "../data";
import { initializeContainer } from "../helper";

// GoTree gallery port — OakTreeVis (polar node-link with step links).
// dsl: Node=circle, Color=depth, StaticSize=8, Link=curveStepBefore,
//   CoordinateSystem=polar, PolarAxis=x-axis, PolarCenter=right,
//   Layout AxisIndependent (bottom-up):
//     X: Root=within/align(left)  Subtree=flatten (→ distribute)
//     Y: Root=include  (→ nest)   Subtree=flatten (→ distribute)
//   parentChild = (x: nest, y: align end)
//   sibling     = (x: distribute, y: distribute, reversed)
// PolarAxis: x-axis puts the layout's X on the RADIUS and its Y on the ANGLE,
// written here as GoFish's y and x. PolarCenter: right puts the pole at the
// far end of X, so the root is at the rim and the last sibling is nearest the
// pole: `alignment: "end"` and `order: "reverse"` on y. On the angle `nest`
// sets a parent in the middle of its children, so the root is half a turn from
// the first leaf, at the foot of the trunk.
// Circles sized in pixels are points, so the `fr(1)` gaps fill the turn and
// the radius. The links are drawn on the screen: curveStepBefore runs along
// the parent's x first and then across to the child, so the links out of one
// parent share a vertical trunk:
// `Curve.orthogonal({ turn: "start", bend: "x" })`.
const meta: Meta = { title: "GoTree / Gallery / OakTreeVis" };
export default meta;

// Half of one leaf's share of the turn. GoTree sets each leaf in the middle of
// its share, which puts the trunk on the vertical through the pole.
const leafCount = (d: FlareNode): number =>
  d.children ? d.children.reduce((n, c) => n + leafCount(c), 0) : 1;
const halfLeaf = Math.PI / leafCount(flareVis);

export const OakTreeVis: StoryObj = {
  render: () => {
    const container = initializeContainer();
    tree(
      {
        node: (d) =>
          circle({
            r: 8,
            fill: byDepth(gotreeBlues)(d),
            stroke: "white",
            strokeWidth: 1,
          }),
        link: {
          curve: Curve.orthogonal({ turn: "start", bend: "x" }),
          stroke: "#5f5f5f",
          strokeWidth: 1.5,
        },
        parentChild: combine({
          x: "nest",
          y: { kind: "align", alignment: "end" },
        }),
        sibling: combine({
          x: { kind: "distribute", spacing: fr(1) },
          y: { kind: "distribute", spacing: fr(1), order: "reverse" },
        }),
        coord: Coord.clock({
          direction: 1,
          baselineAngle: Math.PI / 2 + halfLeaf,
        }),
      },
      flareVis
    ).render(container, { w: 500, h: 500 });
    return container;
  },
};
