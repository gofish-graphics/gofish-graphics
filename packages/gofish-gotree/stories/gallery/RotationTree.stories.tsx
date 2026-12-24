import type { Meta, StoryObj } from "@storybook/html";
import { circle, Coord, Curve, fr, layer, Spacing } from "gofish-graphics";
import { tree, combine, perDepth } from "../../src";
import { byDepth, flareVis, gotreeBlues } from "../data";
import { initializeContainer } from "../helper";

// GoTree gallery port — RotationTree (every node on one ring around the root,
// with links that swirl).
// dsl: X = { Subtree: flatten, Root: juxtapose }; Y = { Subtree: align,
//      Root: within }; CoordinateSystem polar; Node circle, Link arccurve.
//   parentChild = (x: distribute, y: align) ← juxtapose / within
//   sibling     = (x: distribute, y: align) ← flatten / align
// Every node has a slot of its own on the angle, one share of the turn: a
// parent's comes before its children's, and the root's is the gap at 12
// o'clock. Nothing sets a parent apart from its children on the radius, so
// they share one ring. GoTree draws the root of a polar tree at the pole, so
// the first level is one share of the radius past it.
//
// GoTree's `arccurve` is a half circle on the screen from one node to the
// other, always bowed to the same side of the link. The links on the ring bow
// past it, outside the 520 px the nodes are laid out in, so the canvas is
// given no size and wraps the drawing.
const meta: Meta = { title: "GoTree / Gallery / RotationTree" };
export default meta;

const ownSlot = { kind: "distribute", slot: fr(1) } as const;
const sameRing = { kind: "align", alignment: "baseline" } as const;
const nextRing = {
  kind: "distribute",
  spacing: Spacing.pitch(fr(1)),
} as const;

export const RotationTree: StoryObj = {
  render: () => {
    const container = initializeContainer();
    layer({ w: 520, h: 520 }, [
      tree(
        {
          node: (d) =>
            circle({
              r: 12.5,
              fill: byDepth(gotreeBlues)(d),
              stroke: "white",
              strokeWidth: 2,
            }),
          link: {
            curve: Curve.arc({ direction: "down" }),
            stroke: "#5f5f5f",
            strokeWidth: 2.4,
          },
          parentChild: perDepth((depth) =>
            combine({ x: ownSlot, y: depth === 0 ? nextRing : sameRing })
          ),
          sibling: combine({ x: ownSlot, y: sameRing }),
          // Counter-clockwise from 12 o'clock.
          coord: Coord.polar({ baselineAngle: Math.PI / 2 }),
        },
        flareVis
      ),
    ]).render(container);
    return container;
  },
};
