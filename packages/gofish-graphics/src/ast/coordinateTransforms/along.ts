// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Flattening the Scenegraph — /internals/layout/coord-flattening
// </gofish-wiki>

import { CoordinateTransform, PIXEL_COORDINATES } from "./coord";
import { withWire, type CoordWire } from "../wire";
import { placePlane, flipToPlane } from "./operand";
import type { PlanePoint } from "../geometry/plane";
import { hasVector } from "../underlyingSpace";

export type AlongOptions = {
  /**
   * How far `y` reaches across the path, in pixels: the budget the content
   * on `y` is fit to. Default: the pixels the content takes on `y`, when it
   * has no data there (a lane of pixel bars); with data on `y`, or marks
   * that fill their room there (no `h`), give it.
   */
  width?: number;
};

/**
 * Coordinates along a path: `x` runs along the path, and `y` is the
 * distance to its left, in a frame whose y runs up (a path's left is the
 * screen's left of travel when the path runs up the page). Along a straight
 * line from left to right `y` is up, so it is the plain chart.
 *
 * What `x` holds picks the one map for everything in the coord. When it
 * holds positions (a scatter's, a spread's slots), `x` is length along the
 * path, and a line of one `x` is the path's normal there: a bar standing on
 * the path has square sides, and marks at one `x` lie on one normal however
 * far out they are. When it holds lengths ({@link hasVector}: bars
 * measured from 0, a stack of them), every line at distance `y` is measured by its own length, from the path's normal at its start:
 * a unit of `x` is the same distance on the page at every `y`, and a line
 * of one `x` leans where the path bends.
 *
 * Its content is fit to the path like any axis: on `x`, positions fill
 * the path, and lengths the shortest line in the band (the path is one),
 * so the longest bar fits at every `y`; on `y`, the `width` across. A path
 * with ends goes on straight past them, along its tangents, for content
 * that reaches past the budget.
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
      // Length along the path and distance from it, in pixels (lengths
      // keep their pixels in every lane).
      coordinates: PIXEL_COORDINATES,
      operand: path,
      // Used only before `fit` runs.
      transform: (p) => p,
      domain: [
        { min: 0, max: 100, size: 100 },
        { min: 0, max: 100, size: 100 },
      ],
      fit: ({ operand, spaces, pixels }) => {
        const { outlines, size: box } = operand!;
        const [first] = outlines;
        const points = flipToPlane(first.points, box[1]);
        if (first.closed) points.push(points[0]);
        const band = pathBand(points);
        // The band is as wide as its content's pixels (none when it holds
        // nothing, so it draws nothing); data on `y`, or a size that fills
        // its room there, has no width of its own, and the room is the
        // path's, so it needs one.
        const w = width ?? pixels(1);
        if (w === undefined)
          throw new Error(
            "[gofish] Coord.along(path): y holds data, or fills its room, " +
              "here, so give { width }, how many pixels y reaches across " +
              "the path."
          );
        // What x holds picks the map: lengths are true in every lane, and
        // the longest fits the shortest lane; positions lie on the normals,
        // and they fill the path.
        const lengths = hasVector(spaces[0]);
        const budget: [number, number] = [
          lengths ? band.shortest(w) : band.length,
          w,
        ];
        // The path is the plot: its box is what the coord fits, and the
        // band beside it is drawn past it, in pixels.
        const map = lengths ? "lane" : "at";
        return {
          budget,
          ...placePlane(band[map], budget, box, band.corners[map]),
        };
      },
    },
    { kind: "coord", type: "along", opts: { path, ...opts } }
  );
};

/**
 * A polyline as a band. `at(s, d)` is the point `s` along the path, moved
 * `d` along its normal there, to its left. The pieces of the line at
 * distance `d` meet at mitered corners, so it is the path's offset curve,
 * and `lane(x, d)` is the point `x` along that curve by its own length,
 * from the path's normal at its start (`(1 - κd)` per unit of the path, κ
 * its turning, summed over a table of the path's corners and inverted by
 * bisection). Past the ends the band goes on along the first and last
 * tangents.
 */
export const pathBand = (
  input: readonly PlanePoint[]
): {
  length: number;
  shortest: (w: number) => number;
  at: (s: number, d: number) => PlanePoint;
  lane: (x: number, d: number) => PlanePoint;
  /** Per map, where its line at `d` bends, as the map reads `x` there:
   *  the band reaches farthest at those (`planeImage`). */
  corners: Record<"at" | "lane", (d: number) => Iterable<number>>;
} => {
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
  // On a piece, the band's line at `d` runs at speed `1 + d·c` per unit of
  // the path's length: its miters slide along the piece by `c` per unit
  // (`c` is minus the path's turning per unit of length, so a line on the
  // inside of a turn is shorter). `K` sums `c` over the length to each
  // corner, so with no fold the line at `d` is `cum + d·K` long there.
  const c: number[] = [];
  const K = [0];
  for (let i = 0; i < m; i++) {
    const L = cum[i + 1] - cum[i];
    const u = [(P[i + 1][0] - P[i][0]) / L, (P[i + 1][1] - P[i][1]) / L];
    const slide =
      (M[i + 1][0] - M[i][0]) * u[0] + (M[i + 1][1] - M[i][1]) * u[1];
    c.push(slide / L);
    K.push(K[i] + slide);
  }
  // The lines in (dLo, dHi) do not fold: their speed is positive on every
  // piece. Past them a line runs back on itself, inside a turn tighter than
  // its distance from the path; its length is still the length it draws.
  let dLo = -Infinity;
  let dHi = Infinity;
  for (const ci of c) {
    if (ci > 0) dLo = Math.max(dLo, -1 / ci);
    if (ci < 0) dHi = Math.min(dHi, -1 / ci);
  }
  // A folded line's lengths to each corner, a table per `d`, a few kept.
  const folded = new Map<number, Float64Array>();
  /** The length of the line at `d` from its start to the corner `i`'s
   *  normal, as a function of `i`. */
  const lengthsAt = (d: number): ((i: number) => number) => {
    if (d > dLo && d < dHi) return (i) => cum[i] + d * K[i];
    let table = folded.get(d);
    if (table === undefined) {
      table = new Float64Array(m + 1);
      for (let i = 0; i < m; i++)
        table[i + 1] =
          table[i] + (cum[i + 1] - cum[i]) * Math.abs(1 + d * c[i]);
      if (folded.size >= 64) folded.clear();
      folded.set(d, table);
    }
    const t = table;
    return (i) => t[i];
  };
  /** The length of the line at `d`, from the normal at the path's start to
   *  the one at its end. */
  const lengthOf = (d: number) => lengthsAt(d)(m);
  /** The point on the path whose normal meets the line at `d` `x` along
   *  it. Past the ends the lines run on straight, at speed 1. */
  const sAt = (x: number, d: number): number => {
    if (x <= 0) return x;
    const ell = lengthsAt(d);
    const total = ell(m);
    if (x >= total) return length + (x - total);
    let lo = 0;
    let hi = m;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (ell(mid) <= x) lo = mid;
      else hi = mid;
    }
    const a = ell(lo);
    const b = ell(hi);
    return b > a
      ? cum[lo] + ((x - a) / (b - a)) * (cum[hi] - cum[lo])
      : cum[lo];
  };
  const point = (s: number, d: number): PlanePoint => {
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
  /** The shortest line between `0` and `w` from the path: the lines'
   *  lengths are convex in `d`, so a golden-section search finds it. */
  const shortest = (w: number): number => {
    let a = Math.min(0, w);
    let b = Math.max(0, w);
    const g = (Math.sqrt(5) - 1) / 2;
    for (let i = 0; i < 40 && b - a > 1e-6; i++) {
      const p = b - g * (b - a);
      const q = a + g * (b - a);
      if (lengthOf(p) <= lengthOf(q)) b = q;
      else a = p;
    }
    return Math.min(lengthOf(0), lengthOf(w), lengthOf((a + b) / 2));
  };
  /** The corners of the line at `d`, measured along it by its own
   *  length: where `lane` bends it. */
  function* laneCorners(d: number): Iterable<number> {
    const ell = lengthsAt(d);
    for (let i = 0; i <= m; i++) yield ell(i);
  }
  return {
    length,
    shortest,
    at: point,
    lane: (x, d) => point(sAt(x, d), d),
    corners: { at: () => cum, lane: laneCorners },
  };
};
