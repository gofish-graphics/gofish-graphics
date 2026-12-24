import type { Meta, StoryObj } from "@storybook/html";
import { rect, datum, percent, Coord } from "gofish-graphics";
import { tree, combine } from "../../src";
import { byDepth, flareVis, gotreeBlues } from "../data";
import { initializeContainer } from "../helper";

// GoTree gallery port — outside-in-tree (a sunburst whose root is the outer
// ring, with the tree growing toward the center).
// dsl: X = { Subtree: flatten, Root: include }; Y = { Subtree: align,
//      Root: juxtapose, Position: bottom }; CoordinateSystem polar.
//   parentChild = (x: nest, y: distribute, reversed) ← include / juxtapose
//   sibling     = (x: distribute, y: align)          ← flatten / align
// The dsl says Node circle and Link curve, but the picture shows wedges and no
// links, so this port draws wedges.
//
// Each leaf is one share of the turn and each level one share of the radius.
// `order: "reverse"` puts a parent outside its children, and children meet it
// at their outer edges. The hole is measured off the picture: the dsl's
// InnerRadius is 0.
const meta: Meta = { title: "GoTree / Gallery / outside-in-tree" };
export default meta;

export const OutsideInTree: StoryObj = {
  render: () => {
    const container = initializeContainer();
    tree(
      {
        node: (d) =>
          rect({
            w: d.height === 0 ? datum(1) : undefined,
            h: datum(1),
            fill: byDepth(gotreeBlues)(d),
            stroke: "white",
            strokeWidth: 2,
          }),
        link: "none",
        parentChild: combine({
          x: "nest",
          y: { kind: "distribute", order: "reverse" },
        }),
        sibling: combine({
          x: "distribute",
          y: { kind: "align", alignment: "end" },
        }),
        // Counter-clockwise from 12 o'clock.
        coord: Coord.polar({
          baselineAngle: Math.PI / 2,
          innerRadius: percent(46),
        }),
      },
      flareVis
    ).render(container, { w: 520, h: 520 });
    return container;
  },
};
