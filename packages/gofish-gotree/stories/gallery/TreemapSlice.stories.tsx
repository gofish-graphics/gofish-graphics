import type { Meta, StoryObj } from "@storybook/html";
import { rect, datum } from "gofish-graphics";
import { tree, combine } from "../../src";
import { byDepth, flareVis, gotreeBlues } from "../data";
import { initializeContainer } from "../helper";

// GoTree gallery port — treemap-slice (slice-and-dice treemap).
// dsl: X.Root include (pad ~0.02) / X.Subtree flatten (margin 0.26);
//      Y.Root include (pad ~0.09) / Y.Subtree align (middle). Mode top-down.
//   parentChild = combine({ x: nest, y: nest })  → parent box contains its
//     subtree on BOTH axes (so every level is a slice within its parent).
//   sibling     = combine({ x: distribute, y: align middle }) → siblings are
//     sliced side by side along x and centered vertically.
// SubtreeWidth = value, SubtreeHeight = adaptive: leaves are sized in x by
// their datum value and given a fixed height; internal nodes are UNSIZED on
// both axes (the nest constraint grows each parent box to wrap its subtree).
// include → nest, flatten → distribute, align(middle) → align(middle).

// Leaves are sized by data: a leaf's width is its value, as a weight the
// layout fits to the render width. Internal/parent rects are left UNSIZED on
// both axes so each nest grows the box to wrap its sliced subtree. Heights are
// chosen for flare-vis: a childless child of the root is as tall as a
// grandchild plus its parent's padding, so the root's children line up.
const LEAF_H = 100;
const PAD_Y = 10;
const node = (d: any) => {
  const style = {
    fill: byDepth(gotreeBlues)(d),
    stroke: "white",
    strokeWidth: 1,
  };
  if (d.height > 0) return rect(style);
  const h = d.depth === 1 ? LEAF_H + 2 * PAD_Y : LEAF_H;
  return rect({ w: datum(d.data.value), h, ...style });
};

export const TreemapSlice: StoryObj = {
  tags: ["gallery"],
  parameters: {
    gallery: {
      title: "GoTree: Slice Treemap",
      description:
        "A slice-and-dice treemap subdividing each parent rectangle into value-proportional child slices.",
    },
  },
  render: () => {
    const container = initializeContainer();
    tree(
      {
        node,
        link: "none",
        parentChild: combine({
          x: { kind: "nest", pad: 6 },
          y: { kind: "nest", pad: PAD_Y },
        }),
        sibling: combine({
          x: { kind: "distribute", spacing: 10 },
          y: { kind: "align", alignment: "middle" },
        }),
      },
      flareVis
    ).render(container, { w: 800 });
    return container;
  },
};

const meta: Meta = {
  title: "GoTree / Gallery / treemap-slice",
};
export default meta;
