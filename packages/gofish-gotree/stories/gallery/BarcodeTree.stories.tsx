import type { Meta, StoryObj } from "@storybook/html";
import { rect, datum } from "gofish-graphics";
import { tree, combine } from "../../src";
import { byDepth, flareVis } from "../data";
import { initializeContainer } from "../helper";

// GoTree gallery port — barcodetree.
// dsl: mode bottom-up; node=rectangle, link=none, color=depth.
//   X: Root juxtapose (margin 0.25h) / Subtree flatten (margin 0.25h)
//   Y: Root include / Subtree align
//   parentChild = (distribute x, nest y)   sibling = (distribute x, align y)
// Mapping: include→nest, juxtapose/flatten→distribute, align→align(middle).
// Thin vertical bars packed left-to-right like a barcode. Each parent bar sits
// left of its subtree (distribute x); nest is on Y ONLY, so internal nodes are
// fixed-narrow-width but UNSIZED on y — the parent bar grows vertically to wrap
// its subtree (include). Siblings flatten along x and align on y. Color = depth
// (dark→light gray, matching the dsl ColorRange #070707 → #929598).
const meta: Meta = {
  title: "GoTree / Gallery / barcodetree",
};
export default meta;

// ColorRange #070707 → #929598, sampled at flare-vis's three depths.
const grays = ["#070707", "#4d4e50", "#929598"];
const LEVELS = 3; // flare-vis: root + 2 levels

// Thin rectangles. A bar's width is its reverse depth (RootWidth: rdepth) as a
// weight, which the layout fits to the render width. Leaves get a fixed
// height; internal nodes are UNSIZED on y (the nest axis) so the parent box
// grows to wrap its subtree vertically.
const node = (d: any) =>
  d.height === 0
    ? rect({ w: datum(LEVELS - d.depth), h: 40, fill: byDepth(grays)(d) })
    : rect({ w: datum(LEVELS - d.depth), fill: byDepth(grays)(d) });

export const BarcodeTree: StoryObj = {
  tags: ["gallery"],
  parameters: {
    gallery: {
      title: "GoTree: Barcode Tree",
      description:
        "A barcode tree that encodes the hierarchy as thin nested bars stacked along an axis.",
    },
  },
  render: () => {
    const container = initializeContainer();
    tree(
      {
        node,
        link: "none",
        parentChild: combine({
          x: { kind: "distribute", spacing: 4 },
          y: { kind: "nest", pad: 0 },
        }),
        sibling: combine({
          x: { kind: "distribute", spacing: 4 },
          y: { kind: "align", alignment: "middle" },
        }),
      },
      flareVis
    ).render(container, { w: 800 });
    return container;
  },
};
