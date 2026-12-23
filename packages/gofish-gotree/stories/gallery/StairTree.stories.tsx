import type { Meta, StoryObj } from "@storybook/html";
import { rect } from "gofish-graphics";
import { tree, combine } from "../../src";
import { byDepth, flareVis, gotreeBlues } from "../data";
import { initializeContainer } from "../helper";

// GoTree gallery port — StairTree.
// dsl: X.Root juxtapose / X.Subtree flatten ; Y.Root include / Y.Subtree flatten.
//   parentChild = (distribute x, nest y)   sibling = (distribute x, distribute y)
// Each parent sits left of its subtree (distribute x) and its box wraps the
// subtree vertically (nest y); siblings step diagonally (distribute on both
// axes) — producing the cascading staircase.
const meta: Meta = {
  title: "GoTree / Gallery / StairTree",
};
export default meta;

// rectangle nodes, colored by depth. Internal nodes are left UNSIZED on y (the
// nest axis) so the parent box grows to wrap its subtree; leaves are fixed.
// Sizes chosen for flare-vis: 47 steps of 14 px.
const node = (d: any) =>
  d.height === 0
    ? rect({ w: 14, h: 14, fill: byDepth(gotreeBlues)(d) })
    : rect({ w: 14, fill: byDepth(gotreeBlues)(d) });

export const StairTree: StoryObj = {
  tags: ["gallery"],
  parameters: {
    gallery: {
      title: "GoTree: Stair Tree",
      description:
        "A staircase tree where each level steps outward, nesting children along one axis while distributing along the other.",
    },
  },
  render: () => {
    const container = initializeContainer();
    tree(
      {
        node,
        link: "none",
        parentChild: combine({
          x: { kind: "distribute", spacing: 0 },
          y: { kind: "nest", pad: 0 },
        }),
        sibling: combine({
          x: { kind: "distribute", spacing: 0 },
          y: { kind: "distribute", spacing: 0 },
        }),
      },
      flareVis
    ).render(container);
    return container;
  },
};
