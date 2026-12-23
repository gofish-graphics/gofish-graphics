import type { Meta, StoryObj } from "@storybook/html";
import { rect, datum } from "gofish-graphics";
import { tree, combine } from "../../src";
import { byDepth, flareVis, gotreeBlues } from "../data";
import { initializeContainer } from "../helper";

// GoTree gallery port — IndentedTree.
// dsl: AxisIndependent, bottom-up.
//   X.Root = within / left    → align (alignment "start", flush-left)
//   X.Subtree = align         → align (flush-left to match the reference)
//   Y.Root = juxtapose        → distribute
//   Y.Subtree = flatten       → distribute
// The reference picture lays the same outline out sideways: every node is a
// column, in preorder from left to right (the root first), and a column's
// height is its reverse depth (Element.RootWidth = "rdepth"), so the root is
// the tallest bar and the leaves the shortest. The columns share their bottom
// edge. The picture decides, so this port draws it:
//   parentChild = sibling = combine({ x: distribute, y: align start })
// With data-sized heights the y axis points up, so "start" is the bottom edge.
const meta: Meta = {
  title: "GoTree / Gallery / IndentedTree",
};
export default meta;

const LEVELS = 3; // flare-vis: root + 2 levels

// A column's width is one unit and its height its reverse depth, both as
// weights that the layout fits to the render size.
const node = (d: any) =>
  rect({
    w: datum(1),
    h: datum(LEVELS - d.depth),
    fill: byDepth(gotreeBlues)(d),
    stroke: "white",
    strokeWidth: 1,
  });

const layout = combine({
  x: { kind: "distribute", spacing: 0 },
  y: { kind: "align", alignment: "start" },
});

export const IndentedTree: StoryObj = {
  tags: ["gallery"],
  parameters: {
    gallery: {
      title: "GoTree: Indented Tree",
      description:
        "An indented outline tree turned on its side: every node is a column in outline order, as tall as its distance from the leaves.",
    },
  },
  render: () => {
    const container = initializeContainer();
    tree(
      {
        node,
        // gotree link = "none" → no connectors in the indented/outline layout.
        link: "none",
        parentChild: layout,
        sibling: layout,
      },
      flareVis
    ).render(container, { w: 800, h: 160 });
    return container;
  },
};
