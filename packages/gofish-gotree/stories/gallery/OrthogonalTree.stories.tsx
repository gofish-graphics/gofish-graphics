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
// Links use the `orthogonal` route: right-angle elbows bending at the
// parent↔child midpoint (GoTree's orthogonal link, `ue`). The dsl asks for
// curveStepBefore, which turns at the parent (a spine down the left side);
// GoFish has no link route that turns at one end, so the elbows differ.
const meta: Meta = {
  title: "GoTree / Gallery / OrthogonalTree",
};
export default meta;

// Sizes chosen for flare-vis: 47 steps down a 600 px diagonal.
const node = (d: any) => circle({ r: 4, fill: byDepth(gotreeBlues)(d) });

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
          curve: Curve.orthogonal(),
          stroke: "#555555",
          strokeWidth: 1,
        },
        // parent up-left of its subtree: distribute x forward (parent at low x =
        // left), distribute y reverse (parent at high y = top, GoFish is y-up).
        parentChild: combine({
          x: { kind: "distribute", spacing: 5 },
          y: { kind: "distribute", spacing: 5 },
        }),
        // siblings step down-right: each later sibling further right (x forward)
        // and lower (y reverse) → the diagonal cascade.
        sibling: combine({
          x: { kind: "distribute", spacing: 5 },
          y: { kind: "distribute", spacing: 5 },
        }),
      },
      flareVis
    ).render(container);
    return container;
  },
};
