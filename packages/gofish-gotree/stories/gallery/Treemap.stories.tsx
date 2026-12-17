import type { Meta, StoryObj } from "@storybook/html";
import { rect, datum } from "gofish-graphics";
import { tree, combine, alternate } from "../../src";
import { byDepth, flareVis } from "../data";
import { initializeContainer } from "../helper";

// GoTree gallery port — Treemap (gallery/Treemap/dsl1.json ⇄ dsl2.json).
// The original alternates two templates by depth (axes swapped):
//   dsl1: X flatten / Y align   → siblings stack side-by-side on X  (DICE)
//   dsl2: X align  / Y flatten  → siblings stack on Y               (SLICE)
// parentChild is CONSTANT nest×nest (every parent box wraps its subtree on both
// axes); only the SIBLING subdivision alternates slice↔dice every level via
// `alternate([dice, slice])`. That swap is the essence of a squarified-looking
// treemap — it avoids the tall-thin-column look of a single fixed template.
// Node = rectangle, link = none, color = depth (blue ramp, dark root → light leaf).
const meta: Meta = {
  title: "GoTree / Gallery / Treemap",
};
export default meta;

// Internal/parent nodes nest on BOTH axes, so the rect grows to wrap its
// subtree. A leaf's width is its value, as a weight the layout fits to the
// render width. Heights are chosen for flare-vis: every child of the root is
// one column as tall as four leaves (the most any child holds), and its own
// children sit centered in it.
// Depth colors from the dsl's ColorRange, #0c497d → #deebf7.
const treemapBlues = ["#0c497d", "#759bba", "#deebf7"];
const LEAF_H = 80;
const COL_H = 4 * LEAF_H + 3 * 10 + 2 * 10;
const node = (d: any) => {
  const style = {
    fill: byDepth(treemapBlues)(d),
    stroke: "white",
    strokeWidth: 1.5,
  };
  const h = d.depth === 1 ? COL_H : d.height === 0 ? LEAF_H : undefined;
  const w = d.height === 0 ? datum(d.data.value) : undefined;
  return rect({ w, h, ...style });
};

const P = 10; // parent→subtree pad (small, constant)
const G = 10; // sibling spacing

// DICE: siblings side-by-side on x, centered on y.
const dice = combine({
  x: { kind: "distribute", spacing: G },
  y: { kind: "align", alignment: "end" },
});
// SLICE: siblings stacked on y, centered on x.
const slice = combine({
  x: { kind: "align", alignment: "middle" },
  y: { kind: "distribute", spacing: G },
});

export const Treemap: StoryObj = {
  tags: ["gallery"],
  parameters: {
    gallery: {
      title: "GoTree: Treemap",
      description:
        "A space-filling treemap that recursively alternates slice and dice subdivision to size rectangles by value.",
    },
  },
  render: () => {
    const container = initializeContainer();
    tree(
      {
        node,
        link: "none",
        // Parent box wraps its subtree on both axes at every depth (constant).
        parentChild: combine({
          x: { kind: "nest", pad: P },
          y: { kind: "nest", pad: P },
        }),
        // Siblings subdivide the parent, swapping dice↔slice every level.
        sibling: alternate([dice, slice]),
      },
      flareVis
    ).render(container, { w: 800 });
    return container;
  },
};
