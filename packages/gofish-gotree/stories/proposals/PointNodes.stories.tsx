import type { Meta, StoryObj } from "@storybook/html";
import { circle, Coord, Curve, datum } from "gofish-graphics";
import { tree, combine, perDepth } from "../../src";
import { flareVis, gotreeBlues } from "../data";
import { initializeContainer } from "../helper";

// PROTOTYPE stories for proposals/point-nodes/proposal.md. Not for merge.
// They run against the prototype library changes on this branch:
//  - a circle's box is its room, and its ink is a round circle at the
//    centroid of the room as drawn (`ellipse.tsx`, `circle` in `chart.ts`).
//    `r` sets the ink radius; `w`/`h` with no `r` make a box whose ink is the
//    largest circle centered in it as drawn; `r` with `w`/`h` is a dot of
//    radius `r` in a room of `w` by `h`. A data `r` in a coordinate space is a
//    glyph in its room: one σ for all of them, the largest at which each fits.
//  - refs read a mark inside a coordinate space where it is drawn
//    (`_ref.tsx`, ported from origin/withbounds-prototype 01b3c983d).
//  - tree() draws its links outside the coord (`gofish-gotree/src/tree.tsx`).
// `__pointInkRule = "radial"` swaps in candidate (b) for one comparison.
const meta: Meta = { title: "GoTree / Proposals / PointNodes" };
export default meta;

const mount = (spec: any, size: any = { w: 500, h: 500 }, rule = "fit") => {
  const c = initializeContainer();
  (globalThis as any).__pointInkRule = rule;
  try {
    tree(spec, flareVis).render(c, size);
  } catch (e) {
    c.textContent = `render error: ${String(e)}`;
    c.style.color = "#c00";
  }
  return c;
};

const link = { curve: Curve.linear(), stroke: "#5f6b7a", strokeWidth: 1.5 };
const paint = (d: any) => ({
  fill: gotreeBlues[Math.min(d.depth, 2)],
  stroke: "white",
  strokeWidth: 1.5,
});

// ---- Question 1: what r: datum(1) means in polar (RadialTree) ----------

// Parent centered over its children on θ, one ring per level on r.
const radial = {
  parentChild: combine({
    x: { kind: "align", alignment: "middle" },
    y: { kind: "distribute", spacing: 40 },
  }),
  sibling: combine({
    x: { kind: "distribute", spacing: 0 },
    y: { kind: "align", alignment: "start" },
  }),
};

// (a) GoTree's rule: a box, and the largest circle centered in it as drawn.
export const RadialA: StoryObj = {
  render: () =>
    mount({
      node: (d: any) => circle({ w: datum(2), h: datum(2), ...paint(d) }),
      link,
      ...radial,
      coord: Coord.clock(),
    }),
};

// (b) The ink radius on the radial scale alone.
export const RadialB: StoryObj = {
  render: () =>
    mount(
      {
        node: (d: any) => circle({ r: datum(1), ...paint(d) }),
        link,
        ...radial,
        coord: Coord.clock(),
      },
      undefined,
      "radial"
    ),
};

// (c) A data radius is a glyph in its room: one σ, the largest that fits.
export const RadialC: StoryObj = {
  render: () =>
    mount({
      node: (d: any) => circle({ r: datum(1), ...paint(d) }),
      link,
      ...radial,
      coord: Coord.clock(),
    }),
};

// (c), with the root's room the whole turn: the root nests its children on
// θ, so its room as drawn is a disc and its ink sits at the pole.
const rootRoom = (d: any) =>
  d.depth === 0
    ? circle({ r: datum(1), h: datum(2), ...paint(d) })
    : circle({ r: datum(1), ...paint(d) });
const rootNests = {
  parentChild: perDepth((depth) =>
    combine({
      x: depth === 0 ? "nest" : { kind: "align", alignment: "middle" },
      y: { kind: "distribute", spacing: 40 },
    })
  ),
  sibling: radial.sibling,
};
export const RadialTree: StoryObj = {
  render: () =>
    mount({
      node: rootRoom,
      link: { ...link, strokeWidth: 2.5 },
      ...rootNests,
      coord: Coord.clock(),
    }),
};

// ---- Question 2: circles that grow around their children ---------------

// Jewelry (cartesian): nest on x, align on y. A parent circle has no size of
// its own: its room is what nest gives it on x and what align gives it on y,
// and its ink is the largest circle in that room.
export const Jewelry: StoryObj = {
  render: () =>
    mount(
      {
        node: (d: any) =>
          d.height === 0
            ? circle({
                r: datum(Math.sqrt(d.data.value / 1000)),
                fill: "#2171b5",
                stroke: "white",
                strokeWidth: 1.5,
              })
            : circle({
                fill: d.depth === 0 ? "#deebf7" : "#84aed8",
                stroke: "white",
                strokeWidth: 2,
              }),
        link: "none",
        parentChild: combine({
          x: { kind: "nest", pad: 0.2 },
          y: { kind: "align", alignment: "middle" },
        }),
        sibling: combine({
          x: { kind: "distribute", spacing: 0 },
          y: { kind: "align", alignment: "middle" },
        }),
      },
      { w: 900, h: 360 }
    ),
};

// FlowerTree (polar): nest on θ, align on r, the same rule. The root's room
// is the whole turn, so its ink is the disc behind everything.
export const FlowerTree: StoryObj = {
  render: () =>
    mount({
      node: (d: any) =>
        d.height === 0
          ? circle({
              r: datum(1),
              fill: "#2171b5",
              stroke: "white",
              strokeWidth: 1.5,
            })
          : circle({
              fill: d.depth === 0 ? "#deebf7" : "#84aed8",
              stroke: "white",
              strokeWidth: 2,
            }),
      link: "none",
      parentChild: combine({
        x: "nest",
        y: { kind: "align", alignment: "middle" },
      }),
      sibling: combine({
        x: { kind: "distribute", spacing: 0 },
        y: { kind: "align", alignment: "middle" },
      }),
      coord: Coord.clock(),
    }),
};

// ---- Question 3: a dot of fixed size in a room by tree shape -----------

// A dot: radius 6 px of ink, in a room 1 unit by 1 unit.
const dot = (d: any) =>
  circle({ r: 6, w: datum(1), h: datum(1), ...paint(d), strokeWidth: 0.5 });

// OrthogonalGridEmbedding: RadialTree's layout, orthogonal links on screen.
export const OrthogonalGridEmbedding: StoryObj = {
  render: () =>
    mount({
      node: dot,
      link: { curve: Curve.orthogonal(), stroke: "#5f6b7a", strokeWidth: 2 },
      parentChild: combine({
        x: { kind: "align", alignment: "middle" },
        y: { kind: "distribute", spacing: 0 },
      }),
      sibling: combine({
        x: { kind: "distribute", spacing: 0 },
        y: { kind: "align", alignment: "start" },
      }),
      coord: Coord.clock(),
    }),
};

// SpiralLayout: every relation distributes on both axes.
export const SpiralLayout: StoryObj = {
  render: () =>
    mount({
      node: dot,
      link,
      parentChild: combine({
        x: { kind: "distribute", spacing: 0 },
        y: { kind: "distribute", spacing: 0 },
      }),
      sibling: combine({
        x: { kind: "distribute", spacing: 0 },
        y: { kind: "distribute", spacing: 0 },
      }),
      coord: Coord.clock(),
    }),
};

// OakTreeVis: parent aligned on θ, nesting its subtree on r; siblings
// distribute on both axes. A parent's room on r is what nest gives it.
export const OakTreeVis: StoryObj = {
  render: () =>
    mount({
      node: (d: any) =>
        circle({
          r: 6,
          w: datum(1),
          ...(d.height === 0 ? { h: datum(1) } : {}),
          ...paint(d),
          strokeWidth: 0.5,
        }),
      link: { curve: Curve.orthogonal(), stroke: "#5f6b7a", strokeWidth: 2 },
      parentChild: combine({
        x: { kind: "align", alignment: "start" },
        y: "nest",
      }),
      sibling: combine({
        x: { kind: "distribute", spacing: 0 },
        y: { kind: "distribute", spacing: 0 },
      }),
      coord: Coord.clock(),
    }),
};

// ---- Question 5: hand-computed radial stories in the grammar -----------

// radial-deep: the parent nests its children on θ; rings on r; 10 px dots.
export const RadialDeep: StoryObj = {
  render: () =>
    mount({
      node: (d: any) =>
        circle({ r: 7, w: datum(1), h: datum(1), ...paint(d), strokeWidth: 1 }),
      link: (s: any) => ({
        curve: Curve.linear(),
        stroke: "#5f6b7a",
        strokeWidth: 6 - 2 * s.depth,
      }),
      parentChild: combine({
        x: "nest",
        y: { kind: "distribute", spacing: 0 },
      }),
      sibling: combine({
        x: { kind: "distribute", spacing: 0 },
        y: { kind: "align", alignment: "start" },
      }),
      coord: Coord.clock(),
    }),
};

// RadialPhylogeneticTree: the same layout with hidden nodes.
export const RadialPhylogeneticTree: StoryObj = {
  render: () =>
    mount({
      node: () => circle({ r: 0, w: datum(1), h: datum(1) }),
      link: { curve: Curve.linear(), stroke: "#5f6b7a", strokeWidth: 1.5 },
      parentChild: combine({
        x: "nest",
        y: { kind: "distribute", spacing: 0 },
      }),
      sibling: combine({
        x: { kind: "distribute", spacing: 0 },
        y: { kind: "align", alignment: "start" },
      }),
      coord: Coord.clock(),
    }),
};

// RadialTreeIncline: below the root, a parent sits beside its children on θ
// (both relations distribute on θ); the root's room is the whole turn.
export const RadialTreeIncline: StoryObj = {
  render: () =>
    mount({
      node: (d: any) =>
        circle({
          r: 6,
          ...(d.depth === 0 ? {} : { w: datum(1) }),
          h: datum(1),
          ...paint(d),
          strokeWidth: 1,
        }),
      link: { curve: Curve.linear(), stroke: "#5f6b7a", strokeWidth: 1.5 },
      parentChild: perDepth((depth) =>
        combine({
          x: depth === 0 ? "nest" : { kind: "distribute", spacing: 0 },
          y: { kind: "distribute", spacing: 0 },
        })
      ),
      sibling: combine({
        x: { kind: "distribute", spacing: 0 },
        y: { kind: "align", alignment: "start" },
      }),
      coord: Coord.clock(),
    }),
};
