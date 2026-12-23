import type { Meta, StoryObj } from "@storybook/html";
import { circle, Coord, Curve, fr, Spacing } from "gofish-graphics";
import { tree, combine } from "../../src";
import { byDepth, flareVis, gotreeBlues } from "../data";
import { initializeContainer } from "../helper";

// GoTree gallery port — OrthogonalGridEmbedding (radial layout, step links on
// the screen grid).
// dsl: CoordinateSystem polar; Node circle; Link orthogonal; Color depth.
//   Layout X (= θ): Root within / Subtree flatten ;
//          Y (= r): Root juxtapose / Subtree align.
//   parentChild = (x: align middle, y: distribute) ← within / juxtapose
//   sibling     = (x: distribute, y: align)        ← flatten / align
// The layout is RadialTree's: a slot of one share of the turn for each leaf,
// and one share of the radius for each ring. The links are drawn on the
// screen: GoTree's orthogonal link runs across the parent's y first and then
// along to the child, so the links out of one parent share a horizontal bus.
// That is `Curve.orthogonal({ turn: "start", bend: "y" })`.
const meta: Meta = { title: "GoTree / Gallery / OrthogonalGridEmbedding" };
export default meta;

export const OrthogonalGridEmbedding: StoryObj = {
  render: () => {
    const container = initializeContainer();
    tree(
      {
        node: (d) =>
          circle({
            r: 7,
            fill: byDepth(gotreeBlues)(d),
            stroke: "white",
            strokeWidth: 1,
          }),
        link: {
          curve: Curve.orthogonal({ turn: "start", bend: "y" }),
          stroke: "#5f5f5f",
          strokeWidth: 1.4,
        },
        parentChild: combine({
          x: { kind: "align", alignment: "middle" },
          y: { kind: "distribute", spacing: Spacing.pitch(fr(1)) },
        }),
        sibling: combine({
          x: { kind: "distribute", slot: fr(1) },
          y: { kind: "align", alignment: "baseline" },
        }),
        coord: Coord.clock(),
      },
      flareVis
    ).render(container, { w: 500, h: 500 });
    return container;
  },
};
