import type { Meta, StoryObj } from "@storybook/html";
import { rect, datum } from "gofish-graphics";
import { tree, combine, alternate } from "../../src";
import { byDepth, flareVis } from "../data";
import { initializeContainer } from "../helper";

// GoTree gallery port — CascadedTreemap.
// The original cascades two alternating templates by depth (gallery dsl1 ⇄ dsl2,
// axes swapped), mode top-down:
//   dsl1 (DiceLayout): X align, Y flatten   → align x, distribute y  ("slice")
//   dsl2 (SliceLayout): X flatten, Y align  → distribute x, align y  ("dice")
// Expressed with `alternate([dice, slice])` so subdivision swaps slice↔dice
// every level — THIS is the cascade: each depth subdivides on the opposite axis.
//
// parentChild = nest on BOTH axes (constant per depth) ⇒ internal nodes are
// UNSIZED on both axes (the parent box grows to enclose its subtree). A small
// nest pad adds a nested inset border at every level (the visible "cascade").
// Only LEAVES carry intrinsic size, driven by the datum value.
const meta: Meta = {
  title: "GoTree / Gallery / CascadedTreemap",
};
export default meta;

// Sizes chosen for flare-vis, as in the Treemap story: a leaf's width is its
// value, as a weight the layout fits to the render width; every child of the
// root is one column as tall as four leaves, its children centered in it.
// GoTree's cascade also shifts each box down and right past its parent's
// edge; `nest` pads both sides alike, so that overhang is not drawn.
// Depth colors from the reference picture.
const cascadeBlues = ["#4a5784", "#7489ab", "#9eb8d4"];
const LEAF_H = 80;
const COL_H = 4 * LEAF_H + 3 * 14 + 2 * 14;
const node = (d: any) => {
  const style = {
    fill: byDepth(cascadeBlues)(d),
    stroke: "white",
    strokeWidth: 1,
  };
  const h = d.depth === 1 ? COL_H : d.height === 0 ? LEAF_H : undefined;
  const w = d.height === 0 ? datum(d.data.value) : undefined;
  return rect({ w, h, ...style });
};

const P = 14; // small nest pad → visible cascade inset border per level
const G = 14; // sibling spacing

// dice: siblings spread on X, share a vertical center.
const dice = combine({
  x: { kind: "distribute", spacing: G },
  y: { kind: "align", alignment: "middle" },
});
// slice: siblings spread on Y, share a horizontal center.
const slice = combine({
  x: { kind: "align", alignment: "middle" },
  y: { kind: "distribute", spacing: G },
});

export const CascadedTreemap: StoryObj = {
  tags: ["gallery"],
  parameters: {
    gallery: {
      title: "GoTree: Cascaded Treemap",
      description:
        "A cascaded treemap that alternates slice and dice subdivision at each level to nest child rectangles inside their parents.",
    },
  },
  render: () => {
    const container = initializeContainer();
    tree(
      {
        node,
        link: "none",
        // nest on both axes → parent rect encloses its subtree with a small pad.
        parentChild: combine({
          x: { kind: "nest", pad: P },
          y: { kind: "nest", pad: P },
        }),
        // siblings alternate subdivision axis per depth (the cascade).
        sibling: alternate([dice, slice]),
      },
      flareVis
    ).render(container, { w: 800 });
    return container;
  },
};
