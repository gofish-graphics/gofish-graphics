import type { Meta, StoryObj } from "@storybook/html";
import { circle, Coord, Curve, fr } from "gofish-graphics";
import { tree, combine } from "../../src";
import { flareVis, gotreeBlues } from "../data";
import { initializeContainer } from "../helper";

// GoTree gallery port — OrthogonalGridEmbedding (radial layout, step links on
// the screen grid).
// dsl: CoordinateSystem polar; Node circle; Link orthogonal; Color depth.
//   Layout X (= θ): Root within / Subtree flatten ;
//          Y (= r): Root juxtapose / Subtree align.
//   parentChild = (x: align middle, y: distribute) ← within / juxtapose
//   sibling     = (x: distribute, y: align start)  ← flatten / align
// The layout is RadialTree's: circles sized in pixels are points on the
// angle, so the `fr(1)` gaps fill the turn. The links are drawn on the
// screen: GoTree's orthogonal link runs across the parent's y first and then
// along to the child, so the links out of one parent share a horizontal bus.
// That is `Curve.orthogonal({ turn: "start" })` with `dir: "y"`.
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
            fill: gotreeBlues[Math.min(d.depth, 2)],
            stroke: "white",
            strokeWidth: 1,
          }),
        link: {
          curve: Curve.orthogonal({ turn: "start" }),
          dir: "y",
          stroke: "#5f5f5f",
          strokeWidth: 1.4,
        },
        parentChild: combine({
          x: { kind: "align", alignment: "middle" },
          y: { kind: "distribute", spacing: fr(1) },
        }),
        sibling: combine({
          x: { kind: "distribute", spacing: fr(1) },
          y: { kind: "align", alignment: "start" },
        }),
        coord: Coord.clock(),
      },
      flareVis
    ).render(container, { w: 500, h: 500 });
    return container;
  },
};
