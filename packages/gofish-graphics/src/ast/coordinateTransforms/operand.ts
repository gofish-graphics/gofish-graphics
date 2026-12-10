// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Flattening the Scenegraph — /internals/layout/coord-flattening
// </gofish-wiki>

/**
 * How a coordinate space reads the shape it is built from, its operand
 * (`CoordinateTransform.operand`: `Coord.along(path)`,
 * `Coord.envelope(shape)`). A space reads a shape and never draws it.
 *
 * The operand is a node the space holds, first among its children (an
 * inline shape), or a `ref` to a shape drawn elsewhere. Either way the
 * space reads its outlines (`geometry/outline.ts`), the one description of
 * a shape every node gives: a rect's rounded box, an ellipse, a polygon's
 * ring, a line's path. A node whose own outline only stands in for what it
 * draws (a group, a chart: `bounds`) is read as the shapes its children
 * draw, so a chart that draws one line is read as that line.
 */
import type { GoFishAST } from "../_ast";
import { GoFishNode } from "../_node";
import { GoFishRef } from "../_ref";
import { translateOutline, type Outline } from "../geometry/outline";
import type { AxisScale } from "../domain";
import { displayTranslate } from "../dims";

/** How far the samples of a curved operand may stray from it, in pixels. */
const TOLERANCE = 0.1;

/**
 * The shape `operand` draws, laid out in `room` (an inline shape with no
 * size of its own fills it, its data fit by `fit` as a chart's is to its
 * canvas; a `ref` keeps its target's box): its outlines
 * in its own box, pixels with y down and the box's top-left corner at 0,
 * the box's size, and where that corner lies in the frame of the node that
 * holds the operand (a `ref` stands where its target is).
 */
export const readOperand = (
  operand: GoFishAST,
  room: [number, number],
  fit: (axis: 0 | 1, room: number) => AxisScale | undefined
): {
  outlines: Outline[];
  size: [number, number];
  at: [number, number];
} => {
  operand.layout(room, [fit(0, room[0]), fit(1, room[1])]);
  const { box } = operand.geometry();
  const [x0, y0] = box.min;
  // A space reads the shape its operand traces, never a box standing in
  // for it: a shape that has one but could not give it says why.
  const reasons: string[] = [];
  const outlines = drawnOutlines(operand, reasons).map((o) =>
    translateOutline(o, [-x0, -y0])
  );
  if (outlines.length === 0 && reasons.length > 0)
    throw new Error(
      `[gofish] a coordinate space reads the outline of its shape: ` +
        reasons[0]
    );
  if (outlines.length === 0)
    throw new Error(
      "[gofish] a coordinate space's shape draws nothing to read: give it a " +
        "shape that draws an outline, such as a polygon, a rect or a line."
    );
  const [tx, ty] = displayTranslate(operand.transform);
  return {
    outlines,
    size: [box.max[0] - x0, box.max[1] - y0],
    at: [x0 + tx, y0 + ty],
  };
};

/** A point of the plane a space maps to, whose y runs up. */
export type PlanePoint = [number, number];

/** Outline points of a box of height `height` (pixels, y down) as points
 *  of the plane, whose y runs up from the box's bottom edge. */
export const flipToPlane = (
  points: readonly (readonly [number, number])[],
  height: number
): PlanePoint[] => points.map(([x, y]) => [x, height - y]);

/**
 * The fit every space built on a plane map shares (`along`, `envelope`,
 * `spiral`): the map's image of the whole budget, scaled uniformly to fit
 * the room inside the padding and centered in the box, so what the content
 * may fill is drawn whole. A map in pixels whose image already fits is
 * kept as it is (a straight path across the room is the plain chart). The
 * map of a shape drawn elsewhere (`placed`, a `ref`) is kept where it is,
 * since the space lands on that shape.
 */
export const fitPlane = (
  map: (u: number, v: number) => PlanePoint,
  budget: [number, number],
  size: [number, number],
  padding: number,
  placed: boolean
): {
  transform: (p: [number, number]) => [number, number];
  extent: { width: number; height: number };
} => {
  const extent = { width: size[0], height: size[1] };
  if (placed) return { transform: ([u, v]) => map(u, v), extent };
  // Measured once the map is first called: a map may read the scopes its
  // content is fit with, which are solved after `fit` returns.
  let fitted: [k: number, ox: number, oy: number] | undefined;
  const measure = (): [number, number, number] => {
    const N = 96;
    let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
    for (let i = 0; i <= N; i++)
      for (let j = 0; j <= N; j++) {
        const [x, y] = map((i / N) * budget[0], (j / N) * budget[1]);
        [x0, y0, x1, y1] = [
          Math.min(x0, x),
          Math.min(y0, y),
          Math.max(x1, x),
          Math.max(y1, y),
        ];
      }
    const room = [size[0] - 2 * padding, size[1] - 2 * padding];
    const k = Math.min(
      1,
      room[0] / Math.max(x1 - x0, 1e-9),
      room[1] / Math.max(y1 - y0, 1e-9)
    );
    // Center the image in the box.
    return [
      k,
      size[0] / 2 - (k * (x0 + x1)) / 2,
      size[1] / 2 - (k * (y0 + y1)) / 2,
    ];
  };
  return {
    transform: ([u, v]) => {
      const [k, ox, oy] = (fitted ??= measure());
      const [x, y] = map(u, v);
      return [ox + k * x, oy + k * y];
    },
    extent,
  };
};

/** An outline whose points all coincide (a `blank`): it draws nothing. */
const isPoint = (o: Outline): boolean =>
  o.points.every(([x, y]) => x === o.points[0][0] && y === o.points[0][1]);

/** The outlines `n` draws, in its own local frame: its own, or, where its
 *  own only bound what it draws, its children's, each moved by its
 *  translate. Why a stand-in it skips stood in is added to `reasons`. */
const drawnOutlines = (n: GoFishAST, reasons: string[]): Outline[] => {
  const node = n instanceof GoFishRef ? n.targetNode : n;
  if (!(node instanceof GoFishNode)) return [];
  const own = node.geometry().outline(TOLERANCE);
  if (!own.every((o) => o.bounds) || node.children.length === 0) {
    for (const o of own) if (o.bounds && o.reason) reasons.push(o.reason);
    return own.filter((o) => !o.bounds && !isPoint(o));
  }
  return node.children.flatMap((c) => {
    const t = c instanceof GoFishNode ? c.transform?.translate : undefined;
    return drawnOutlines(c, reasons).map((o) =>
      translateOutline(o, [t?.[0] ?? 0, t?.[1] ?? 0])
    );
  });
};
