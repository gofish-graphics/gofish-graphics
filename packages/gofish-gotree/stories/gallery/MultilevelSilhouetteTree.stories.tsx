import type { Meta, StoryObj } from "@storybook/html";
import {
  rect,
  blank,
  circle,
  layer,
  datum,
  normalize,
  Constraint,
  Coord,
  Curve,
} from "gofish-graphics";
import { tree, combine } from "../../src";
import { byDepth, flareVis, gotreeBlues } from "../data";
import { initializeContainer } from "../helper";

// GoTree gallery port — MultilevelSilhouetteTree (two templates on one tree:
// wedges for most of the root's children, a node-link fan for four of them).
// dsl1 (wedges): Node rectangle, Link hidden; X = { Subtree: flatten,
//      Root: include }; Y = { Subtree: align, Root: juxtapose }.
// dsl2 (fans): Node circle, Link straight; X = { Subtree: flatten,
//      Root: within }; Y = { Subtree: align, Root: juxtapose, Margin: 0.2 }.
//   parentChild = (x: nest, y: distribute)  ← include / juxtapose
//   sibling     = (x: distribute, y: align) ← flatten / align
// The two templates relate their nodes in the same way, so they are one tree
// here, and each node picks its own mark and link. A fan's node is a circle in
// the middle of the cell a wedge would fill, which is GoTree's "within".
//
// The committed dsl0.json gives every level the same template, so which
// children are fans, and how wide a fan's leaf is beside a wedge, are read off
// the picture. The picture also draws a fan's leaves half a ring farther out,
// which is probably the margin of dsl2. A combiner is chosen by depth, not by
// subtree, so the fans here take no margin.
const meta: Meta = {
  title: "GoTree / Gallery / MultilevelSilhouetteTree",
};
export default meta;

const FANS = ["heap", "math", "palette", "Strings"];

// `value` is a node's share of the turn: 1 for each of the root's children,
// which the leaves of a wedge divide by their values. A fan's leaf takes 1/3.
const silhouette = {
  ...flareVis,
  children: flareVis.children!.map((child) => {
    const fan = FANS.includes(child.name);
    const leaves = child.children ?? [];
    return {
      ...child,
      fan,
      value: 1,
      children: fan
        ? leaves.map((leaf) => ({ ...leaf, fan, value: 1 / 3 }))
        : normalize(leaves, "value"),
    };
  }),
};

const node = (d: any) => {
  const cell = {
    w: d.height === 0 ? datum(d.data.value) : undefined,
    h: datum(1),
  };
  const fill = byDepth(gotreeBlues)(d);
  return d.data.fan
    ? layer([
        blank(cell).name("cell"),
        circle({ r: 12, fill, stroke: "white", strokeWidth: 2 }).name("dot"),
      ]).relate(({ cell, dot }: any) => [
        Constraint.align({ x: "middle", y: "middle" }, [cell, dot]),
      ])
    : rect({ ...cell, fill, stroke: "white", strokeWidth: 3 });
};

export const MultilevelSilhouetteTree: StoryObj = {
  tags: ["gallery"],
  parameters: {
    gallery: {
      title: "GoTree: Multilevel Silhouette Tree",
      description:
        "A multi-template radial tree: a filled-wedge silhouette for most branches with a few node-link fans, radiating from one central disc.",
    },
  },
  render: () => {
    const container = initializeContainer();
    tree(
      {
        node,
        // A wedge has no link.
        link: (_, target) =>
          target.data.fan
            ? { curve: Curve.linear(), stroke: "#5f5f5f", strokeWidth: 2 }
            : null,
        parentChild: combine({ x: "nest", y: "distribute" }),
        sibling: combine({
          x: "distribute",
          y: { kind: "align", alignment: "start" },
        }),
        // Counter-clockwise from 12 o'clock.
        coord: Coord.polar({ baselineAngle: Math.PI / 2 }),
      },
      silhouette
    ).render(container, { w: 660, h: 660 });
    return container;
  },
};
