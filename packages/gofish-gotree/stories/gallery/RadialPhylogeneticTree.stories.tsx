import type { Meta, StoryObj } from "@storybook/html";
import { circle, Coord, Curve, fr } from "gofish-graphics";
import { tree, combine } from "../../src";
import { flareVis } from "../data";
import { initializeContainer } from "../helper";

// GoTree gallery port — RadialPhylogeneticTree (links only, nodes hidden).
// dsl: X = { Subtree: flatten, Root: include }; Y = { Subtree: align,
//      Root: juxtapose }; CoordinateSystem polar; Node hidden, Link
//      straight, StaticThickness 2.
//   parentChild = (x: nest, y: distribute)       ← include / juxtapose
//   sibling     = (x: distribute, y: align start) ← flatten / align
// A hidden node is a circle of radius 0: a point the links meet at. Every
// `fr(1)` gap is one share of the turn on the angle and one ring out on the
// radius.
const meta: Meta = { title: "GoTree / Gallery / RadialPhylogeneticTree" };
export default meta;

export const RadialPhylogeneticTree: StoryObj = {
  render: () => {
    const container = initializeContainer();
    tree(
      {
        node: () => circle({ r: 0 }),
        link: { curve: Curve.linear(), stroke: "#5f5f5f", strokeWidth: 1.1 },
        parentChild: combine({
          x: "nest",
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
