import type { Meta, StoryObj } from "@storybook/html";
import { ellipse, datum } from "gofish-graphics";
import { tree, combine, alternate } from "../../src";
import { byDepth, flareVis, gotreeBlues } from "../data";
import { initializeContainer } from "../helper";

// GoTree gallery port — TreemapOval.
// The original alternates two templates by depth (gallery dsl1 ⇄ dsl2):
//   dsl1 DiceOval: X align / Y flatten  → siblings spread on Y, centered on X.
//   dsl2 SliceOval: X flatten / Y align → siblings spread on X, centered on Y.
// Expressed with `alternate([dice, slice])` so the subdivision swaps slice↔dice
// at every level — a rounder, more 2D-filled nesting than a single stretched
// template. Both root relations are `include` → parentChild nests on both axes.
// A treemap with ELLIPSE nodes instead of rectangles: nested ovals. Both axes
// nest so each parent oval grows to wrap its subtree's bounding box. Leaves are
// sized by their datum value. Because nest sizes a bounding BOX, an ellipse
// wrapping children overflows visually at its corners — expected for oval
// treemaps.
const meta: Meta = {
  title: "GoTree / Gallery / TreemapOval",
};
export default meta;

// ellipse nodes, colored by depth. Internal nodes are left UNSIZED on both x
// and y (the nest axes) so each parent oval grows to wrap its subtree. A
// leaf's width is its value, as a weight the layout fits to the render width;
// its height is its value too, at a scale chosen for flare-vis (values run
// from about 1,200 to 12,500).
const node = (d: any) => {
  const style = {
    fill: byDepth(gotreeBlues)(d),
    stroke: "white",
    strokeWidth: 1.5,
  };
  if (d.height > 0) return ellipse(style);
  return ellipse({ w: datum(d.data.value), h: d.data.value * 0.025, ...style });
};

const P = 0;
const G = 0;
// dice: siblings stack vertically (spread y), share an x-center.
const dice = combine({
  x: { kind: "align", alignment: "middle" },
  y: { kind: "distribute", spacing: G },
});
// slice: siblings spread horizontally (spread x), share a y-center.
// GoTree draws the root's children right to left here, as in ElasticHierarchy.
const slice = combine({
  x: { kind: "distribute", spacing: G, order: "reverse" },
  y: { kind: "align", alignment: "middle" },
});

export const TreemapOval: StoryObj = {
  tags: ["gallery"],
  parameters: {
    gallery: {
      title: "GoTree: Oval Treemap",
      description:
        "A treemap variant that nests value-sized ellipses, alternating slice and dice subdivision by depth.",
    },
  },
  render: () => {
    const container = initializeContainer();
    tree(
      {
        node,
        link: "none",
        // Both axes nest so each parent oval wraps its subtree's bbox.
        parentChild: combine({
          x: { kind: "nest", pad: P },
          y: { kind: "nest", pad: P },
        }),
        // Subdivision alternates slice↔dice every level (depth-indexed).
        sibling: alternate([slice, dice]),
      },
      flareVis
    ).render(container, { w: 800 });
    return container;
  },
};
