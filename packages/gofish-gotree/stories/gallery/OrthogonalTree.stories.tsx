import type { Meta, StoryObj } from "@storybook/html";
import { circle, Curve } from "gofish-graphics";
import { tree, combine } from "../../src";
import { byDepth, flareVis, gotreeBlues } from "../data";
import { initializeContainer } from "../helper";

// GoTree gallery port — OrthogonalTree.
// dsl: Mode bottom-up; X.Root juxtapose / X.Subtree flatten ; Y.Root juxtapose
//   / Y.Subtree flatten ; Node circle, Color depth, Link curveStepBefore.
//   parentChild = (distribute x, distribute y)   sibling = (distribute x, distribute y)
// Every relationship distributes on BOTH axes: a parent sits up-left of its
// subtree and each sibling steps further down-right, so the whole tree cascades
// along a diagonal — the classic orthogonal node-link "staircase" grid.
// Links are curveStepBefore, which turns at the parent (a spine down the left
// side): `Curve.orthogonal({ turn: "start" })` along x.
const meta: Meta = {
  title: "GoTree / Gallery / OrthogonalTree",
};
export default meta;

// Sizes chosen for flare-vis: 47 steps down a 600 px diagonal.
const node = (d: any) => circle({ r: 4, fill: byDepth(gotreeBlues)(d) });

// Parents and siblings both distribute on x and on y.
const layout = combine({
  x: { kind: "distribute", spacing: 5 },
  y: { kind: "distribute", spacing: 5 },
});

export const OrthogonalTree: StoryObj = {
  tags: ["gallery"],
  parameters: {
    gallery: {
      title: "GoTree: Orthogonal Tree",
      description:
        "A node-link tree drawn with orthogonal right-angle link routing between parents and children.",
    },
  },
  render: () => {
    const container = initializeContainer();
    tree(
      {
        node,
        link: {
          // curveStepBefore: down the parent's x, then across to the child,
          // so a parent's links share one vertical trunk.
          curve: Curve.orthogonal({ turn: "start" }),
          dir: "x",
          stroke: "#555555",
          strokeWidth: 1,
        },
        // A parent sits up-left of its subtree, and each later sibling steps
        // further down-right: the diagonal cascade.
        parentChild: layout,
        sibling: layout,
      },
      flareVis
    ).render(container);
    return container;
  },
};
