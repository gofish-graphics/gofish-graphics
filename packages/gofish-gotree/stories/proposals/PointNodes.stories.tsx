import type { Meta, StoryObj } from "@storybook/html";
import { circle, Coord, Curve, datum, fr, rect, spread } from "gofish-graphics";
import { tree, combine, perDepth } from "../../src";
import { flareVis, gotreeBlues } from "../data";
import { initializeContainer } from "../helper";

// PROTOTYPE stories for proposals/point-nodes/proposal.md. Not for merge.
// They run against the prototype library changes on this branch:
//  - inside a coordinate space, a pixel size is ink only: the mark is a point
//    there, claims nothing, and is drawn round at the mapped point
//    (`point` in `_node.ts` resolveEmbedding, read in `ellipse.tsx`);
//  - a circle sized in data embeds as an ellipse bent through the map, with
//    its aspect held in data units (`ellipse.tsx`);
//  - refs read a mark inside a coordinate space where it is drawn, and tree()
//    draws its links outside the coord (`_ref.tsx`, `gofish-gotree/src/tree.tsx`).
// The gap between points is `fr(1)`: one share of the coord's room, fitted
// as wedge widths are. Nothing else is new.
const meta: Meta = { title: "GoTree / Proposals / PointNodes" };
export default meta;

const mount = (spec: any, size: any = { w: 500, h: 500 }) => {
  const c = initializeContainer();
  try {
    tree(spec, flareVis).render(c, size);
  } catch (e) {
    c.textContent = `render error: ${String(e)}`;
    c.style.color = "#c00";
  }
  return c;
};

const blue = (d: any) => gotreeBlues[Math.min(d.depth, 2)];
const link = { curve: Curve.linear(), stroke: "#5f6b7a", strokeWidth: 1.5 };
const dot =
  (r = 6) =>
  (d: any) =>
    circle({ r, fill: blue(d), stroke: "white", strokeWidth: 1 });

// One share of the room between neighbors, on both axes.
const gap = fr(1);
const siblingsAround = combine({
  x: { kind: "distribute", spacing: gap },
  y: { kind: "align", alignment: "start" },
});

// ---- The rule: size decides, not shape ----------------------------------

// RadialTree's layout with three kinds of node. A data size is a length of
// the space; a pixel size is a point.
const radialLayout = (node: any, spacing: any) => ({
  node,
  link,
  parentChild: combine({
    x: { kind: "align", alignment: "middle" },
    y: { kind: "distribute", spacing },
  }),
  sibling: combine({
    x: { kind: "distribute", spacing },
    y: { kind: "align", alignment: "start" },
  }),
  coord: Coord.clock(),
});

export const DataRect: StoryObj = {
  render: () =>
    mount(
      radialLayout(
        (d: any) =>
          rect({ w: datum(1), h: datum(1), fill: blue(d), stroke: "white" }),
        0
      )
    ),
};

export const DataCircle: StoryObj = {
  render: () =>
    mount(
      radialLayout(
        (d: any) => circle({ r: datum(0.5), fill: blue(d), stroke: "white" }),
        0
      )
    ),
};

// ---- The missing piece: room between points ------------------------------

export const RadialTree: StoryObj = {
  render: () => mount(radialLayout(dot(6), gap)),
};

// Per-level fill: each node's children share its slot evenly. A point has
// no slot, so each node carries one as data: the root's is 1, a child's is
// its parent's divided by the number of children. The dot sits at its
// slot's middle.
const shares = new Map<any, number>();
const fillShares = (n: any, share: number) => {
  shares.set(n, share);
  const kids = n.children ?? [];
  kids.forEach((k: any) => fillShares(k, share / kids.length));
};
fillShares(flareVis, 1);
export const RadialTreeFillEvenly: StoryObj = {
  render: () =>
    mount({
      node: (d: any) =>
        spread({ dir: "y", alignment: "middle", spacing: 0 }, [
          rect({ w: datum(shares.get(d.data)!), h: 0, fill: "none" }),
          dot(6)(d),
        ]),
      link,
      parentChild: combine({
        x: { kind: "align", alignment: "middle" },
        y: { kind: "distribute", spacing: gap },
      }),
      sibling: combine({
        x: { kind: "distribute", spacing: 0 },
        y: { kind: "align", alignment: "start" },
      }),
      coord: Coord.clock(),
    }),
};

// ---- The hard examples ----------------------------------------------------

// GoTree: x root juxtapose, subtree flatten; y root juxtapose, subtree
// align. The parent steps one share around from its children.
export const RadialTreeIncline: StoryObj = {
  render: () =>
    mount({
      node: dot(6),
      link,
      parentChild: combine({
        x: { kind: "distribute", spacing: gap },
        y: { kind: "distribute", spacing: gap },
      }),
      sibling: siblingsAround,
      coord: Coord.clock(),
    }),
};

// GoTree: x root include (nest), subtree flatten; y root juxtapose.
const nested = {
  parentChild: combine({
    x: "nest",
    y: { kind: "distribute", spacing: gap },
  }),
  sibling: siblingsAround,
  coord: Coord.clock(),
};

export const RadialDeep: StoryObj = {
  render: () =>
    mount({
      node: dot(7),
      link: (s: any) => ({
        curve: Curve.linear(),
        stroke: "#5f6b7a",
        strokeWidth: 6 - 2 * s.depth,
      }),
      ...nested,
    }),
};

export const RadialPhylogeneticTree: StoryObj = {
  render: () => mount({ node: dot(0), link, ...nested }),
};

// GoTree: flatten and juxtapose on both axes, so every relation steps one
// share around and one share out.
export const SpiralLayout: StoryObj = {
  render: () =>
    mount({
      node: dot(5),
      link: { ...link, strokeWidth: 1 },
      parentChild: combine({
        x: { kind: "distribute", spacing: gap, order: "reverse" },
        y: { kind: "distribute", spacing: gap },
      }),
      sibling: combine({
        x: { kind: "distribute", spacing: gap, order: "reverse" },
        y: { kind: "distribute", spacing: gap },
      }),
      coord: Coord.clock(),
    }),
};

// RadialTree's layout with orthogonal links.
export const OrthogonalGridEmbedding: StoryObj = {
  render: () =>
    mount({
      ...radialLayout(dot(5), gap),
      link: { curve: Curve.orthogonal(), stroke: "#5f6b7a", strokeWidth: 2 },
    }),
};

// GoTree: x root within (align start), subtree flatten; y root include
// (nest), subtree flatten.
export const OakTreeVis: StoryObj = {
  render: () =>
    mount({
      node: dot(4),
      link: { curve: Curve.orthogonal(), stroke: "#5f6b7a", strokeWidth: 2 },
      parentChild: combine({
        x: { kind: "align", alignment: "start" },
        y: "nest",
      }),
      sibling: combine({
        x: { kind: "distribute", spacing: gap },
        y: { kind: "distribute", spacing: gap },
      }),
      coord: Coord.clock(),
    }),
};

// FlowerTree: GoTree draws every circle as a glyph sized from its flat box.
// Here a parent is a pixel glyph too, sized from its leaf count, so it
// cannot follow the fitted gap between its leaves (the wall). The ring sits
// one share out from the root; the root's disc is a pixel glyph.
export const FlowerTree: StoryObj = {
  render: () =>
    mount({
      node: (d: any) =>
        d.height === 0
          ? dot(6)(d)
          : circle({
              r: d.depth === 0 ? 230 : 5 + 7 * d.width,
              fill: d.depth === 0 ? "#deebf7" : "#84aed8",
              stroke: "white",
              strokeWidth: 2,
            }),
      link: "none",
      parentChild: perDepth((depth) =>
        combine({
          x: "nest",
          y:
            depth === 0
              ? { kind: "distribute", spacing: gap }
              : { kind: "align", alignment: "middle" },
        })
      ),
      sibling: combine({
        x: { kind: "distribute", spacing: gap },
        y: { kind: "align", alignment: "middle" },
      }),
      coord: Coord.clock(),
    }),
};
