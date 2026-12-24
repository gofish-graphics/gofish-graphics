import type { Meta, StoryObj } from "@storybook/html";
import { rect, circle, Curve } from "gofish-graphics";
import { tree, combine, perDepth } from "../../src";
import { byDepth, flareVis, gotreeBlues } from "../data";
import { initializeContainer } from "../helper";

// GoTree gallery port — ElasticHierarchy (a node-link tree whose subtrees
// below the first level are drawn as treemaps).
// dsl0 applies two templates by depth: NodeLinkTree to the root's level
// (depth == 1 children) and Treemap, recursively, to every subtree below it.
//   NodeLinkTree (dsl1, bottom-up): X.Root juxtapose / X.Subtree align;
//     Y.Root within / Y.Subtree flatten. Circle nodes, straight links.
//   Treemap (dsl2, bottom-up): X.Root include (pad 0.06) / X.Subtree flatten
//     (margin 0.12); Y.Root include (pad 0.25/0.24) / Y.Subtree align.
// The picture draws the root as a circle above a row of its children: a
// childless child is a circle, and a child with children is a box that
// encloses them, stacked in a column.
// MAPPING (include → nest, juxtapose/flatten → distribute, align → align):
//   depth 0: parentChild = (align x, distribute y): the root above the row.
//            sibling     = (distribute x, align y middle): the row.
//   depth 1: parentChild = (nest x, nest y): the box wraps its leaves.
//            sibling     = (align x, distribute y): the leaves in a column.
// Links are drawn under the nodes, so the links inside a box are hidden by it.
const meta: Meta = {
  title: "GoTree / Gallery / ElasticHierarchy",
};
export default meta;

// Sizes chosen for flare-vis: 19 children across about 800 px.
const node = (d: any) => {
  const fill = byDepth(gotreeBlues)(d);
  if (d.depth === 0 || (d.depth === 1 && d.height === 0))
    return circle({ r: 14, fill, stroke: "white", strokeWidth: 2 });
  if (d.depth === 1) return rect({ fill });
  return rect({ w: 30, h: 46, fill, stroke: "white", strokeWidth: 2 });
};

export const ElasticHierarchy: StoryObj = {
  tags: ["gallery"],
  parameters: {
    gallery: {
      title: "GoTree: Elastic Hierarchy",
      description:
        "A node-link tree whose root links to a row of children, each child with children of its own drawn as a box that stretches to hold them.",
    },
  },
  render: () => {
    const container = initializeContainer();
    tree(
      {
        node,
        link: { curve: Curve.linear(), stroke: "#606060", strokeWidth: 2 },
        parentChild: perDepth((depth) =>
          depth === 0
            ? combine({
                x: { kind: "align", alignment: "middle" },
                y: { kind: "distribute", spacing: 60 },
              })
            : combine({
                x: { kind: "nest", pad: 11 },
                y: { kind: "nest", pad: 11 },
              })
        ),
        sibling: perDepth((depth) =>
          depth === 0
            ? combine({
                // The picture lays the row out last child first.
                x: { kind: "distribute", spacing: 4, order: "reverse" },
                y: { kind: "align", alignment: "middle" },
              })
            : combine({
                x: { kind: "align", alignment: "middle" },
                y: { kind: "distribute", spacing: 8 },
              })
        ),
      },
      flareVis
    ).render(container);
    return container;
  },
};
