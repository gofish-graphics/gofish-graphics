import type { Meta, StoryObj } from "@storybook/html";
import { circle, rect, fr, layer, Coord, Unit } from "gofish-graphics";
import { combine, flareVis, gotreeBlues } from "./_shared";
import { tree } from "../../src";
import { initializeContainer } from "../helper";

// GoTree gallery port — FlowerTree (a ring of leaves, each parent a circle
// around its own, the root the whole disc).
// dsl: Layout bottom-up; X = { Subtree: flatten, Root: include };
//      Y = { Subtree: align, Root: within }; CoordinateSystem polar;
//      Element { Node: circle, Link: straight }.
//
// Under polar x = θ and y = r. Each leaf sits in the middle of a slot, one
// share of the turn, each parent sits at the middle of its children on both
// axes, and the ring is halfway out.
//
// SIZES. A node's radius is its leaf count, and the scale of that unit says
// how large the counts are drawn: the largest circle, over 4 leaves, is 84 px
// across. That is GoTree's own ratio to a disc 260 px in radius. It lays the
// tree out flat, in a box 1.5 times as wide as it is high, and draws each node
// round, half the smaller side of its flat box as radius, so a leaf of 37 is
// 1.5 * 260 / 37 = 10.5 px in radius. The scale makes pixels of the counts,
// and the circles are placed by their middles, so they take no room in the
// space. The disc keeps room at its rim for the largest one. The root has no
// size of its own, so it fills the space: a wedge that is a full turn.
//
// GoTree's picture shows no links, though the dsl asks for straight ones.
const meta: Meta = { title: "GoTree / Gallery / FlowerTree" };
export default meta;

const Leaves = Unit("leaves");

// GoTree colors a node by its height: a leaf is dark at either depth.
const byHeight = (d: any) => gotreeBlues[d.height];

const node = (d: any) =>
  d.depth === 0
    ? rect({ fill: byHeight(d) })
    : circle({
        r: Leaves(d.width),
        fill: byHeight(d),
        stroke: "white",
        strokeWidth: 2,
      });

export const FlowerTree: StoryObj = {
  render: () => {
    const container = initializeContainer();
    layer({ scales: { leaves: { size: 84 } } }, [
      tree(
        {
          node,
          link: "none",
          parentChild: combine({ x: "align", y: "align" }),
          sibling: combine({
            x: { kind: "distribute", slot: fr(1) },
            y: "align",
          }),
          // Counter-clockwise from 12 o'clock.
          coord: Coord.polar({ baselineAngle: Math.PI / 2 }),
        },
        flareVis
      ),
    ]).render(container, { w: 606, h: 606 });
    return container;
  },
};
