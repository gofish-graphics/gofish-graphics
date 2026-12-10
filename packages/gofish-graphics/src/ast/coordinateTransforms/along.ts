// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Flattening the Scenegraph — /internals/layout/coord-flattening
// </gofish-wiki>

import { CoordinateTransform } from "./coord";
import { withWire, type CoordWire } from "../wire";
import { placePlane, flipToPlane, type PlanePoint } from "./operand";

export type AlongOptions = {
  /**
   * How far `y` reaches across the path, in pixels: the budget the content
   * on `y` is fit to. Default: the height of the room the coord is laid out
   * in, as a plain chart's `y` is fit to its height.
   */
  width?: number;
};

/**
 * Coordinates along a path: `x` is arc length along the path, and `y` is
 * the distance to its left, in a frame whose y runs up (a path's left is
 * the screen's left of travel when the path runs up the page). Along a
 * straight line from left to right `y` is up, so it is the plain chart;
 * along a clockwise circle `y` is out from the center, so it is the clock,
 * its angle measured as length.
 *
 * Its content is fit to the path like any axis: the budget on `x` is the
 * path's length, so the longest bar reaches the path's end, and on `y` the
 * `width` across. A path with ends goes on straight past them, along its
 * tangents, for content that reaches past the budget.
 *
 * The path is the operand ({@link CoordinateTransform.operand}): an inline
 * shape, laid out in the coord's room (with no size of its own it fills
 * it), or a `ref` to a shape drawn elsewhere. It is the first outline the
 * shape draws: an open path from its start to its end, or a closed one
 * around from its first point (a rect's top-left corner, clockwise on the
 * screen).
 */
export const along = (
  path: unknown,
  opts: AlongOptions = {}
): CoordinateTransform => {
  if (path === undefined || path === null)
    throw new Error(
      "Coord.along(path): give the path, an inline shape or a ref to one."
    );
  const { width } = opts;
  if (width !== undefined && !(width > 0))
    throw new Error(
      `Coord.along(path, { width }): width is a length in pixels greater ` +
        `than 0, but it is ${String(width)}.`
    );
  return withWire<CoordinateTransform, CoordWire>(
    {
      type: "along",
      operand: path,
      // Used only before `fit` runs.
      transform: (p) => p,
      domain: [
        { min: 0, max: 100, size: 100 },
        { min: 0, max: 100, size: 100 },
      ],
      fit: ({ size, padding, operand }) => {
        const { outlines, size: box } = operand!;
        const [first] = outlines;
        const points = flipToPlane(first.points, box[1]);
        if (first.closed) points.push(points[0]);
        const band = pathBand(points);
        const budget: [number, number] = [
          band.length,
          width ?? Math.max(size[1] - 2 * padding, 1),
        ];
        // The path is the plot: its box is what the coord fits, and the
        // band beside it is drawn past it, in pixels.
        return {
          budget,
          ...placePlane(band.at, budget, {
            minX: 0,
            minY: 0,
            maxX: box[0],
            maxY: box[1],
          }),
        };
      },
    },
    { kind: "coord", type: "along", opts: { path, ...opts } }
  );
};

/**
 * A polyline as a band: the point at arc length `s` along it, moved `d` to
 * its left. Each piece of the band at distance `d` is the piece of the path
 * moved `d` along its normal, and pieces meet at mitered corners, so a
 * line of constant `d` is the path's offset curve. Past the ends the path
 * goes on along its first and last tangents.
 */
export const pathBand = (
  input: readonly PlanePoint[]
): { length: number; at: (s: number, d: number) => PlanePoint } => {
  // Repeated points have no direction.
  const P: PlanePoint[] = [];
  for (const p of input) {
    const last = P[P.length - 1];
    if (last === undefined || Math.hypot(p[0] - last[0], p[1] - last[1]) > 1e-9)
      P.push([p[0], p[1]]);
  }
  if (P.length < 2)
    throw new Error(
      "[gofish] Coord.along: the path has no length: it needs two points " +
        "apart, at least."
    );
  const m = P.length - 1;
  const closed =
    input.length > 2 && Math.hypot(P[0][0] - P[m][0], P[0][1] - P[m][1]) < 1e-9;
  const cum = [0];
  const normals: PlanePoint[] = [];
  for (let i = 0; i < m; i++) {
    const dx = P[i + 1][0] - P[i][0];
    const dy = P[i + 1][1] - P[i][1];
    const len = Math.hypot(dx, dy);
    cum.push(cum[i] + len);
    // The left normal of travel, in a frame whose y runs up.
    normals.push([-dy / len, dx / len]);
  }
  // The miter at a corner: the point on both pieces' offsets at distance 1.
  const miter = (a: PlanePoint, b: PlanePoint): PlanePoint => {
    const k = 1 + a[0] * b[0] + a[1] * b[1];
    return k < 1e-6 ? a : [(a[0] + b[0]) / k, (a[1] + b[1]) / k];
  };
  // A closed path's two ends are one corner.
  const seam = closed ? miter(normals[m - 1], normals[0]) : undefined;
  const M: PlanePoint[] = P.map((_, i) =>
    i === 0
      ? (seam ?? normals[0])
      : i === m
        ? (seam ?? normals[m - 1])
        : miter(normals[i - 1], normals[i])
  );
  const length = cum[m];
  const at = (s: number, d: number): PlanePoint => {
    let lo = 0;
    let hi = m;
    if (s <= 0) hi = 1;
    else if (s >= length) lo = m - 1;
    else
      while (hi - lo > 1) {
        const mid = (lo + hi) >> 1;
        if (cum[mid] <= s) lo = mid;
        else hi = mid;
      }
    // Past an end, along that end's piece: its normal, not the miter.
    const t = (s - cum[lo]) / (cum[hi] - cum[lo]);
    const inside = t >= 0 && t <= 1;
    const na = inside ? M[lo] : normals[lo];
    const nb = inside ? M[hi] : normals[lo];
    return [
      P[lo][0] + (P[hi][0] - P[lo][0]) * t + d * (na[0] + (nb[0] - na[0]) * t),
      P[lo][1] + (P[hi][1] - P[lo][1]) * t + d * (na[1] + (nb[1] - na[1]) * t),
    ];
  };
  return { length, at };
};
