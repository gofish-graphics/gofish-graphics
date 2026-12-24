import type { Meta, StoryObj } from "@storybook/html";
import { rect, datum, percent, Coord, Curve } from "gofish-graphics";
import { combine, byDepth, mount, flareVis, gotreeBlues } from "./_shared";

// GoTree gallery port — ClockTreeWithLink (a clock-face ring of nodes whose
// links step across the disc).
// dsl: Element{Node:rectangle, Color:depth, Link:curveStepBefore} ;
//   CoordinateSystem polar {InnerRadius:0.79} ;
//   Layout bottom-up  X{Root:juxtapose, Subtree:flatten}
//                     Y{Root:within(bottom), Subtree:align(bottom)}.
//   Element also has RootHeight:rdepth.
//
// MAPPING. Under polar(): x = θ, y = r. The layout is ClockTree's:
//   parentChild = (distribute θ, align r) ; sibling = (distribute θ, align r)
//   Every node gets its own angular slot on one ring. Mode bottom-up puts a
//   parent AFTER its children (the parentChild distribute runs in reverse), and
//   Y within/align bottom sits every node on the OUTER rim ("end" on r), growing
//   inward by its reverse depth (RootHeight: rdepth).
//
// SIZES. A unit θ weight per node and the reverse depth as a radial weight; the
// coord fits both, so the ring closes and the root reaches the 0.79 hub.
//
// NOTES:
//  - Link: curveStepBefore. GoTree draws each link as a step in SCREEN space
//    (a vertical trunk under the root and horizontal branches across the hub).
//    tree() draws its links on the screen too, between where the wedges are
//    drawn, so `Curve.orthogonal({ turn: "start", bend: "x" })` is the
//    same step: down the parent's x, then across to the child.
const meta: Meta = { title: "GoTree / Gallery / ClockTreeWithLink" };
export default meta;

const LEVELS = 3; // flare-vis: root + 2 levels

const node = (d: any) =>
  rect({
    w: datum(1),
    h: datum(LEVELS - d.depth),
    fill: byDepth(gotreeBlues)(d),
    stroke: "white",
    strokeWidth: 1.5,
  });

export const ClockTreeWithLink: StoryObj = {
  render: () =>
    mount(
      {
        node,
        // curveStepBefore: down the parent's x first, then across to the
        // child, so the links out of one parent share a vertical bus.
        link: {
          curve: Curve.orthogonal({ turn: "start", bend: "x" }),
          stroke: "#5f5f5f",
          strokeWidth: 1,
        },
        parentChild: combine({
          // θ: the child group, then the parent (bottom-up), in adjacent slots.
          x: { kind: "distribute", spacing: 0, order: "reverse" },
          // r: parent and subtree share the outer rim.
          y: { kind: "align", alignment: "end" },
        }),
        sibling: combine({
          // θ: siblings tile angularly (edge mode sums θ-widths).
          x: { kind: "distribute", spacing: 0 },
          // r: siblings share the outer rim.
          y: { kind: "align", alignment: "end" },
        }),
        // InnerRadius:0.79 — the thin outer clock rim with an empty center,
        // counter-clockwise from 12 o'clock, as the reference turns.
        coord: Coord.polar({
          baselineAngle: Math.PI / 2,
          innerRadius: percent(79),
        }),
      },
      { w: 520, h: 520 },
      flareVis
    ),
};
