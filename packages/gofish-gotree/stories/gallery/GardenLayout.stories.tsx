import type { Meta, StoryObj } from "@storybook/html";
import { circle, Curve } from "gofish-graphics";
import { tree, combine, perDepth } from "../../src";
import { flareVis } from "../data";
import { initializeContainer } from "../helper";

// GoTree gallery port — GardenLayout.
// dsl0 applies two templates by depth: SequenceLayout to the root's level and
// ReadableTreeLayout, recursively, below it.
//   SequenceLayout (dsl1): X.Root juxtapose / X.Subtree flatten; Y.Root within
//     (top) / Y.Subtree align (top). Straight links.
//   ReadableTreeLayout (dsl2): X.Root within / X.Subtree flatten; Y.Root
//     juxtapose / Y.Subtree align. Orthogonal links.
//   Both: circle nodes, Color = class.
// The picture puts the root and its children on one line, the root first,
// each child's own children in a row below it.
// MAPPING (juxtapose/flatten → distribute, within/align → align):
//   depth 0: parentChild = (distribute x, align y top): the root, then the line.
//            sibling     = (distribute x, align y top): the line.
//   depth 1: parentChild = (align x middle, distribute y): a child above its row.
//            sibling     = (distribute x, align y middle): the row.
//
// Color = class: one color per flare-vis `class` letter, from the
// ColorBrewer "Paired" scheme, in the order the classes first appear.
const classColors: Record<string, string> = {
  O: "#a6cee3",
  B: "#1f78b4",
  C: "#b2df8a",
  D: "#33a02c",
  E: "#fb9a99",
  F: "#e31a1c",
  G: "#fdbf6f",
  H: "#ff7f00",
  I: "#cab2d6",
  J: "#6a3d9a",
};

// Sizes chosen for flare-vis: about 36 nodes across 650 px.
const node = (d: any) => circle({ r: 7, fill: classColors[d.data.class] });

export const GardenLayout: StoryObj = {
  tags: ["gallery"],
  parameters: {
    gallery: {
      title: "GoTree: Garden Layout",
      description:
        "A garden layout: the root and its children in one row, each child's own children hanging below it on elbow links, colored by class.",
    },
  },
  render: () => {
    const container = initializeContainer();
    tree(
      {
        node,
        // Straight links along the root's line, elbows below it.
        link: (source: any) => ({
          curve: source.depth === 0 ? Curve.linear() : Curve.orthogonal(),
          stroke: "#606060",
          strokeWidth: 1,
        }),
        parentChild: perDepth((depth) =>
          depth === 0
            ? combine({
                x: { kind: "distribute", spacing: 4 },
                y: { kind: "align", alignment: "start" },
              })
            : combine({
                x: { kind: "align", alignment: "middle" },
                y: { kind: "distribute", spacing: 22 },
              })
        ),
        sibling: perDepth((depth) =>
          combine({
            x: { kind: "distribute", spacing: 4 },
            y: {
              kind: "align",
              alignment: depth === 0 ? "start" : "middle",
            },
          })
        ),
      },
      flareVis
    ).render(container);
    return container;
  },
};

const meta: Meta = {
  title: "GoTree / Gallery / GardenLayout",
};
export default meta;
