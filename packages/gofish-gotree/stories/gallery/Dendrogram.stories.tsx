import type { Meta, StoryObj } from "@storybook/html";
import { rect, Curve } from "gofish-graphics";
import { tree, combine } from "../../src";
import { flareVis } from "../data";
import { initializeContainer } from "../helper";

// GoTree gallery port — dendrogram.
// dsl: node=hidden, link=curveStepAfter (orthogonal brackets), color=depth,
//      mode=bottom-up.
//   X.Root include  / X.Subtree flatten
//   Y.Root juxtapose / Y.Subtree align (alignment bottom)
// Mapping (include→nest, juxtapose/flatten→distribute, within/align→align):
//   parentChild = combine({ x: nest  (parent box grows to span its subtree),
//                           y: distribute (parent stacked above its subtree) })
//                  on y puts the root at the TOP (y-up); leaves
//                 fall to the bottom (mode=bottom-up).
//   sibling     = combine({ x: distribute (siblings laid out flat side-by-side),
//                           y: align (siblings share a baseline) })
//
// nest is on X ONLY → internal nodes are left UNSIZED on x (the nest axis) so
// the parent box grows horizontally to wrap its subtree, but keep a fixed
// height. Leaves are fully fixed-size.
//
// Alignment "bottom": siblings share their bottom edge ("end" on y, which
// points down), so every leaf, a childless depth-1 node too, sits on the
// baseline, as in ref/dendrogram.png.
//
// Links: curveStepAfter turns at the parent's level; `Curve.orthogonal()`
// turns halfway between the two levels instead, so the brackets sit lower.
// The reference draws every link in one gray.
// NOTE: node="hidden" → render a zero-area transparent rect so the tree still
//       has a node to position the links against.
const meta: Meta = {
  title: "GoTree / Gallery / dendrogram",
};
export default meta;

// Hidden node: a zero-area transparent rect that still gives the link endpoints
// something to anchor to. Internal nodes are unsized on x (the nest axis) so the
// parent box grows to span its subtree; they keep a fixed (tiny) height. Leaves
// are fully fixed-size.
const node = (d: any) =>
  d.height === 0
    ? rect({ w: 1, h: 1, fill: "transparent", strokeWidth: 0 })
    : rect({ h: 1, fill: "transparent", strokeWidth: 0 });

export const Dendrogram: StoryObj = {
  tags: ["gallery"],
  parameters: {
    gallery: {
      title: "GoTree: Dendrogram",
      description:
        "A dendrogram with hidden internal nodes and bracket-style links, as used for clustering trees.",
    },
  },
  render: () => {
    const container = initializeContainer();
    tree(
      {
        node,
        link: { curve: Curve.orthogonal(), stroke: "#555555", strokeWidth: 3 },
        parentChild: combine({
          x: { kind: "nest", pad: 0 },
          y: { kind: "distribute", spacing: 280 },
        }),
        sibling: combine({
          // Sized for flare-vis: 35 leaves across about 700 px.
          x: { kind: "distribute", spacing: 20 },
          // "bottom" alignment: siblings share their bottom edge.
          y: { kind: "align", alignment: "end" },
        }),
      },
      flareVis
    ).render(container);
    return container;
  },
};
