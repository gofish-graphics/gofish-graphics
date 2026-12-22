import type { Meta, StoryObj } from "@storybook/html";
import { circle, rect, fr, percent, Coord } from "gofish-graphics";
import { combine, mount, flareVis, gotreeBlues } from "./_shared";
import { perDepth } from "../../src";

// GoTree gallery port — FlowerTree (a ring of leaves, each parent a circle
// around its own, the root the whole disc).
// dsl: Layout bottom-up; X = { Subtree: flatten, Root: include };
//      Y = { Subtree: align, Root: within }; CoordinateSystem polar;
//      Element { Node: circle, Link: straight }.
//
// Under polar x = θ and y = r. The leaves are even steps around the turn, each
// parent sits at the middle of its children on both axes, and the ring is
// halfway out.
//
// SIZES. GoTree lays the tree out flat, in a box 1.5 times as wide as it is
// high, and draws each node round, half the smaller side of its flat box as
// radius. A leaf's box is 1/37 of the width and a parent's is its leaves', so
// these radii are arithmetic on the leaf counts and the disc's radius. They
// are pixels, so a circle takes no room in the space. The root's box is the
// whole height, so it is the disc: here a wedge that is a full turn.
//
// GoTree's picture shows no links, though the dsl asks for straight ones.
const meta: Meta = { title: "GoTree / Gallery / FlowerTree" };
export default meta;

const LEAVES = 37; // flare-vis
const R = 260; // the disc's radius
const LEAF = (1.5 * R) / LEAVES; // a leaf's radius: its flat box is 3R / 37 wide
const STROKE = 2;
// The disc keeps room at its rim for the largest circle, a parent of 4.
const SIZE = 2 * (R + 4 * LEAF + STROKE / 2);

// GoTree colors a node by its height: a leaf is dark at either depth.
const byHeight = (d: any) => gotreeBlues[d.height];

const node = (d: any) =>
  d.depth === 0
    ? rect({ w: percent(100), fill: byHeight(d) })
    : circle({
        r: d.width * LEAF,
        fill: byHeight(d),
        stroke: "white",
        strokeWidth: STROKE,
      });

export const FlowerTree: StoryObj = {
  render: () =>
    mount(
      {
        node,
        link: "none",
        parentChild: perDepth((depth) =>
          combine({
            x: { kind: "align", alignment: depth === 0 ? "start" : "middle" },
            y: { kind: "align", alignment: "middle" },
          })
        ),
        sibling: combine({
          x: { kind: "distribute", spacing: fr(1) },
          y: { kind: "align", alignment: "middle" },
        }),
        // Counter-clockwise from half a step past 12 o'clock.
        coord: Coord.polar({ baselineAngle: Math.PI / 2 + Math.PI / LEAVES }),
      },
      { w: SIZE, h: SIZE },
      flareVis
    ),
};
