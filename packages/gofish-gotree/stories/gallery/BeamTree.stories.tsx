import type { Meta, StoryObj } from "@storybook/html";
import { rect } from "gofish-graphics";
import { tree, combine, alternate } from "../../src";
import { byDepth, flareVis, gotreeBlues } from "../data";
import { initializeContainer } from "../helper";

// GoTree gallery port — BeamTree (alternating nested beams).
// The original gallery alternates two templates by depth (dsl1 ⇄ dsl2, axes
// swapped):
//   dsl1 HorizontalBeamTree: X include/flatten, Y include/align → spread x
//   dsl2 VerticalBeamTree:   X include/align,   Y include/flatten → spread y
// Both include the subtree on both axes, but with NEGATIVE padding across the
// beam, so a parent spans its children along its length and they overhang it
// across it. Expressed with `alternate` on both relations, so the axis swaps
// at every depth: the root lays its children out in a row, they stack theirs
// in a column.
const meta: Meta = {
  title: "GoTree / Gallery / BeamTree",
};
export default meta;

// Every node is a beam that crosses its children. The root is a horizontal
// beam behind the row of its children; a depth-1 node is a vertical beam
// behind the column of its own children. A beam is sized only across its
// length (h for the root, w for a depth-1 node) and grows along its length to
// span its children (nest), so its children overhang it on the other axis.
// Sizes chosen for flare-vis: 19 beams across an 800 px row.
const node = (d: any) => {
  const fill = byDepth(gotreeBlues)(d);
  if (d.depth === 0) return rect({ h: 60, fill });
  if (d.depth === 1)
    return d.height === 0
      ? rect({ w: 20, h: 160, fill })
      : rect({ w: 20, fill });
  return rect({ w: 34, h: 22, fill, stroke: "white", strokeWidth: 1.5 });
};

// The root's beam spans its row (nest x) and is centered on it (align y); a
// depth-1 beam spans its column (nest y) and is centered on it (align x).
const parentChild = alternate([
  combine({
    x: { kind: "nest", pad: 16 },
    y: { kind: "align", alignment: "middle" },
  }),
  combine({
    x: { kind: "align", alignment: "middle" },
    y: { kind: "nest", pad: 16 },
  }),
]);
// Siblings alternate the spread axis by depth: a row, then a column.
const sibling = alternate([
  combine({
    x: { kind: "distribute", spacing: 20 },
    y: { kind: "align", alignment: "middle" },
  }),
  combine({
    x: { kind: "align", alignment: "middle" },
    y: { kind: "distribute", spacing: 14 },
  }),
]);

// NOTE: GoTree reaches the overhang with negative Root padding in data
// units; here a beam is simply sized only across its length.
export const BeamTree: StoryObj = {
  tags: ["gallery"],
  parameters: {
    gallery: {
      title: "GoTree: Beam Tree",
      description:
        "A nested beam treemap where each subtree is contained within its parent's bar, alternating horizontal and vertical splits by depth.",
    },
  },
  render: () => {
    const container = initializeContainer();
    tree(
      {
        node,
        link: "none",
        parentChild,
        sibling,
      },
      flareVis
    ).render(container);
    return container;
  },
};
