import type { Meta, StoryObj } from "@storybook/html";
import { circle, Coord, Curve, fr, Spacing } from "gofish-graphics";
import { tree, combine } from "../../src";
import { byDepth, flareVis, gotreeBlues } from "../data";
import { initializeContainer } from "../helper";

// GoTree gallery port — RadialTreeIncline (radial node-link tree whose
// parents lean ahead of their children).
// dsl: X = { Subtree: flatten, Root: juxtapose }; Y = { Subtree: align,
//      Root: juxtapose }; CoordinateSystem polar; Node circle, Link straight.
//   parentChild = (x: distribute, y: distribute) ← juxtapose / juxtapose
//   sibling     = (x: distribute, y: align)      ← flatten / align
// Every node has a slot of its own on the angle, one share of the turn: a
// parent's is beside its children's and not over them, so each fan inclines.
const meta: Meta = { title: "GoTree / Gallery / RadialTreeIncline" };
export default meta;

export const RadialTreeIncline: StoryObj = {
  render: () => {
    const container = initializeContainer();
    tree(
      {
        node: (d) =>
          circle({
            r: 9.5,
            fill: byDepth(gotreeBlues)(d),
            stroke: "white",
            strokeWidth: 1,
          }),
        link: { curve: Curve.linear(), stroke: "#5f5f5f", strokeWidth: 1.6 },
        parentChild: combine({
          x: { kind: "distribute", slot: fr(1) },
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
