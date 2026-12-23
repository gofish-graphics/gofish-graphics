import type { Meta, StoryObj } from "@storybook/html";
import { circle, Curve } from "gofish-graphics";
import { tree, combine } from "../../src";
import { byDepth, flareVis, gotreeBlues } from "../data";
import { initializeContainer } from "../helper";

// GoTree gallery port — NodeLinkTree (classic top-down node-link diagram).
// dsl: node=circle, link=straight, color=depth, mode=bottom-up.
//   X.Root within   / X.Subtree flatten (margin 0.3w)
//   Y.Root juxtapose (margin 0.2) / Y.Subtree align (alignment top)
// Mapping (include→nest, juxtapose/flatten→distribute, within/align→align):
//   parentChild = combine({ x: align middle (parent centered over subtree),
//                           y: distribute (parent stacked above its subtree) })
//                  on y puts the root at the TOP (y-up).
//   sibling     = combine({ x: distribute (siblings laid out flat side-by-side),
//                           y: align start (siblings share a baseline/row) })
const meta: Meta = {
  title: "GoTree / Gallery / NodeLinkTree",
};
export default meta;

// Circle nodes, colored by depth (dark root → light leaves). Sizes chosen for
// flare-vis: 35 leaves across about 750 px.
const node = (d: any) => circle({ r: 6, fill: byDepth(gotreeBlues)(d) });

export const NodeLinkTree: StoryObj = {
  tags: ["gallery"],
  parameters: {
    gallery: {
      title: "GoTree: Node-Link Tree",
      description:
        "A classic top-down node-link tree diagram with depth-colored circular nodes connected to their children.",
    },
  },
  render: () => {
    const container = initializeContainer();
    tree(
      {
        node,
        // straight links → linear interpolation.
        link: { curve: Curve.linear(), stroke: "#555", strokeWidth: 1 },
        parentChild: combine({
          x: { kind: "align", alignment: "middle" },
          y: { kind: "distribute", spacing: 260 },
        }),
        sibling: combine({
          x: { kind: "distribute", spacing: 10 },
          // Align siblings to the TOP of their bands so every depth-1 node (even
          // childless ones) sits on one row. In y-down free space the top is the
          // near edge → "start"; otherwise a childless node bottom-aligns down to
          // the leaf row. See issue #143/#16.
          y: { kind: "align", alignment: "start" },
        }),
      },
      flareVis
    ).render(container);
    return container;
  },
};
