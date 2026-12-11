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
import type { BoundingBox } from "../../util/bbox";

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

/** The box of a plane map's image of its whole budget, sampled on a
 *  lattice. */
export const planeImage = (
  map: (u: number, v: number) => PlanePoint,
  budget: [number, number],
  N = 96
): BoundingBox => {
  const box = {
    minX: Infinity,
    minY: Infinity,
    maxX: -Infinity,
    maxY: -Infinity,
  };
  // v outermost: a map that caches per v (`along`'s folded lines) reads
  // each v once.
  for (let j = 0; j <= N; j++)
    for (let i = 0; i <= N; i++) {
      const [x, y] = map((i / N) * budget[0], (j / N) * budget[1]);
      box.minX = Math.min(box.minX, x);
      box.minY = Math.min(box.minY, y);
      box.maxX = Math.max(box.maxX, x);
      box.maxY = Math.max(box.maxY, y);
    }
  return box;
};

/**
 * The fit every space built on a plane map shares (`along`, `envelope`,
 * `spiral`). The map is never scaled: a pixel of the map is a pixel on
 * the page, so a size or an offset in pixels stays one. The space sizes
 * its map to its plot instead (an inline shape is laid out in the plot's
 * room, a spiral solves its budget). The transform puts the low corner of
 * the box on the plane the coord fits to its plot at 0, and `extent` is
 * that box: the box of the shape the space is built on, at 0 and
 * `plotSize`, or else the map's image.
 * `image` is the image of the whole budget in the same frame, which may
 * reach past it: the band of an `along` beside its path. A space whose
 * lanes keep a measure the map does not (`along`'s length) gives them as
 * `lane` ({@link CoordinateTransform.lane}), placed the same way, and the
 * image holds them too.
 */
export const placePlane = (
  map: (u: number, v: number) => PlanePoint,
  budget: [number, number],
  plotSize?: [number, number],
  lane?: (u: number, v: number) => PlanePoint
): {
  transform: (p: [number, number]) => [number, number];
  lane?: (p: [number, number]) => [number, number];
  extent: { width: number; height: number };
  image: BoundingBox;
} => {
  const image = planeImage(map, budget);
  if (lane !== undefined) {
    const lanes = planeImage(lane, budget);
    image.minX = Math.min(image.minX, lanes.minX);
    image.minY = Math.min(image.minY, lanes.minY);
    image.maxX = Math.max(image.maxX, lanes.maxX);
    image.maxY = Math.max(image.maxY, lanes.maxY);
  }
  const box = plotSize
    ? { minX: 0, minY: 0, maxX: plotSize[0], maxY: plotSize[1] }
    : image;
  const placed =
    (f: (u: number, v: number) => PlanePoint) =>
    ([u, v]: [number, number]): [number, number] => {
      const [x, y] = f(u, v);
      return [x - box.minX, y - box.minY];
    };
  return {
    transform: placed(map),
    ...(lane !== undefined ? { lane: placed(lane) } : {}),
    extent: { width: box.maxX - box.minX, height: box.maxY - box.minY },
    image: {
      minX: image.minX - box.minX,
      maxX: image.maxX - box.minX,
      minY: image.minY - box.minY,
      maxY: image.maxY - box.minY,
    },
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
