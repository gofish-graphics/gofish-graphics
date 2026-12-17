import type { Meta, StoryObj } from "@storybook/html";
import { circle, Coord, Curve, fr } from "gofish-graphics";
import { tree, combine } from "../../src";
import { flareVis, gotreeBlues } from "../data";
import { initializeContainer } from "../helper";

// GoTree gallery port — RadialTreeIncline (radial node-link tree whose
// parents lean ahead of their children).
// dsl: X = { Subtree: flatten, Root: juxtapose }; Y = { Subtree: align,
//      Root: juxtapose }; CoordinateSystem polar; Node circle, Link straight.
//   parentChild = (x: distribute, y: distribute) ← juxtapose / juxtapose
//   sibling     = (x: distribute, y: align start) ← flatten / align
// The parent steps one share around from its children as well as one share
// out, so each fan inclines. Circles sized in pixels are points on the angle,
// so every `fr(1)` gap is one share of the turn.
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
            fill: gotreeBlues[Math.min(d.depth, 2)],
            stroke: "white",
            strokeWidth: 1,
          }),
        link: { curve: Curve.linear(), stroke: "#5f5f5f", strokeWidth: 1.6 },
        parentChild: combine({
          x: { kind: "distribute", spacing: fr(1) },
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
