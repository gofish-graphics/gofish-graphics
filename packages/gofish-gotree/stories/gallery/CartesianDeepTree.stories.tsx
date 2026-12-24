import type { Meta, StoryObj } from "@storybook/html";
import { circle, Curve } from "gofish-graphics";
import { tree, combine } from "../../src";
import { byDepth, flareVis, gotreeBlues } from "../data";
import { initializeContainer } from "../helper";

// GoTree gallery port — cartesian-deep-tree.
// dsl: node=circle, color=depth, link=curve, mode=top-down, StaticSize 6.
//   X.Root include / X.Subtree flatten ; Y.Root juxtapose(0r) / Y.Subtree align(bottom).
// Mapped (include→nest, juxtapose/flatten→distribute, align→align):
//   parentChild = combine({ x: nest (parent spans/centers over its subtree),
//                           y: distribute (level stacked vertically) })
//   sibling     = combine({ x: distribute (siblings spread horizontally),
//                           y: align "end" (Alignment "bottom": siblings
//                              share their bottom edge, so a childless
//                              depth-1 node sits on its siblings' row) })
// nest is on X ONLY: the parent is centered horizontally over the whole subtree
// span while levels stack on Y. distribute order is "forward", so the parent
// (child 0 of [parent, group]) lands at LOW y = bottom and leaves climb upward —
// matching the reference png (dark root at the bottom center, light leaves on top).
//
// COMPROMISES (noted, no hacks):
//  - Nodes are fixed-size circles. A circle can't be "unsized" on the nest axis,
//    so nest-x doesn't grow the parent — it just CENTERS the parent circle over
//    its subtree span. This matches the reference (all nodes are equal-size dots).
//  - Links: the dsl's "curve" is the `bezier` route, and LinkWidth "depth"
//    is read off the link's parent: links out of the root are the thickest.
//  - X.Subtree SortingCriteria "height" (childless siblings first) is not
//    expressible: siblings keep the data's order.

// circle nodes, depth-colored. Sizes chosen for flare-vis: 35 leaves across
// about 640 px.
const node = (d: any) => circle({ r: 5, fill: byDepth(gotreeBlues)(d) });
const linkWidths = [6, 3];

export const CartesianDeepTree: StoryObj = {
  tags: ["gallery"],
  parameters: {
    gallery: {
      title: "GoTree: Cartesian Deep Tree",
      description:
        "A deep cartesian node-link tree showing many levels of hierarchy with curved parent-child links.",
    },
  },
  render: () => {
    const container = initializeContainer();
    tree(
      {
        node,
        link: (source: any) => ({
          curve: Curve.bezier(),
          stroke: "#606060",
          strokeWidth: linkWidths[source.depth],
        }),
        parentChild: combine({
          x: { kind: "nest", pad: 0 },
          // order "reverse" puts the parent at HIGH y = the bottom in y-down
          // free space, so the root sits at the bottom and leaves climb upward
          // (matching the reference). See issue #143/#16.
          y: { kind: "distribute", spacing: 104, order: "reverse" },
        }),
        sibling: combine({
          x: { kind: "distribute", spacing: 8 },
          y: { kind: "align", alignment: "end" },
        }),
      },
      flareVis
    ).render(container);
    return container;
  },
};

const meta: Meta = {
  title: "GoTree / Gallery / cartesian-deep-tree",
};
export default meta;
