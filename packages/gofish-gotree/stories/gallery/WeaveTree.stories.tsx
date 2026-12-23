import type { Meta, StoryObj } from "@storybook/html";
import { circle, Curve } from "gofish-graphics";
import { combine, byDepth, mount, flareVis, gotreeBlues } from "./_shared";

// GoTree gallery port — WeaveTree.
// dsl: X.Root juxtapose(margin 0) / X.Subtree flatten(margin 0.15) ;
//      Y.Root within(top) / Y.Subtree flatten ; mode bottom-up.
//   parentChild = (distribute x, align y top)   sibling = (distribute x, distribute y)
// Mapping: juxtapose/flatten→distribute, within→align, "top"→high y in y-up→"end".
// Each parent sits left of its subtree (distribute x) and aligns to its
// subtree's top edge (align y "end"); siblings spread on BOTH axes (distribute
// x and y) so every sibling steps diagonally — the woven, braided look.
// The dsl's Link is "curve" (a d3 curve through the endpoints); the nearest
// GoFish route is `bezier`, which makes an S where GoTree's bows to one side.
const meta: Meta = { title: "GoTree / Gallery / WeaveTree" };
export default meta;

// Sizes chosen for flare-vis: 47 nodes down one diagonal.
const node = (d: any) => circle({ r: 4, fill: byDepth(gotreeBlues)(d) });

export const WeaveTree: StoryObj = {
  render: () =>
    mount(
      {
        node,
        link: { curve: Curve.bezier(), stroke: "#555", strokeWidth: 1 },
        parentChild: combine({
          x: { kind: "distribute", spacing: 6 },
          y: { kind: "align", alignment: "start" },
        }),
        sibling: combine({
          x: { kind: "distribute", spacing: 6 },
          y: { kind: "distribute", spacing: 2 },
        }),
      },
      {},
      flareVis
    ),
};
