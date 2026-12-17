// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Flattening the Scenegraph — /internals/layout/coord-flattening
// </gofish-wiki>

import { CoordinateTransform, type Coordinate } from "./coord";
import { PIXEL } from "../measure";
import type { HasUnit } from "../schema";
import { withWire, type CoordWire } from "../wire";
import { placePlane, flipToPlane } from "./operand";
import type { PlanePoint } from "../geometry/plane";
import { ringExtent } from "../geometry/box";

/** How a coordinate of an envelope measures its data: by length along it,
 *  or by the area it fills. */
export type EnvelopeMeasure = "length" | "area";

export type EnvelopeOptions = {
  /** How `x` measures its data. `"area"`: equal steps of `x` fill equal
   *  areas of the shape, which is cut into columns. Default `"length"`. */
  x?: EnvelopeMeasure;
  /** How `y` measures its data. `"area"`: equal steps of `y` fill equal
   *  areas of the shape, as a liquid fills a glass. Default `"length"`. */
  y?: EnvelopeMeasure;
};

/** How many levels a shape is cut into to read its silhouette. */
const LEVELS = 512;

/** The unit of the envelope's coordinate along the cut: a share of each
 *  level's span, its budget the shape's box. A pixel of it is a pixel only
 *  where the shape is widest. */
const SPAN_SHARE = { unit: "share of a span", traits: {} } satisfies HasUnit;
/** The unit of the envelope's coordinate across the cut when it measures
 *  area: a share of the shape's area, its budget the shape's box. */
const AREA_SHARE = { unit: "share of the area", traits: {} } satisfies HasUnit;

/**
 * Coordinates inside a closed shape: the shape cut into rows (or, with
 * `x: "area"`, columns), each row's span from its left edge to its right
 * edge being all of `x`. `y` runs up from the shape's bottom to its top by
 * length, or with `y: "area"` by the area under it, so the content fills
 * the shape as a liquid fills a glass. Cut one way, the other coordinate
 * measures area too, since each row is cut in the same proportions.
 *
 * The shape is the operand ({@link CoordinateTransform.operand}): an
 * inline shape, which with no size of its own fills the coord's room, or a
 * `ref` to a shape drawn elsewhere, which the coord lands on. A shape that
 * curves back on itself across a row is read by its outermost edges.
 */
export const envelope = (
  shape: unknown,
  opts: EnvelopeOptions = {}
): CoordinateTransform => {
  if (shape === undefined || shape === null)
    throw new Error(
      "Coord.envelope(shape): give the shape, an inline shape or a ref to one."
    );
  const { x = "length", y = "length" } = opts;
  for (const [name, m] of [
    ["x", x],
    ["y", y],
  ] as const)
    if (m !== "length" && m !== "area")
      throw new Error(
        `Coord.envelope(shape, { ${name} }): ${name} is "length" or "area", ` +
          `but it is ${JSON.stringify(m)}.`
      );
  if (x === "area" && y === "area")
    throw new Error(
      'Coord.envelope(shape, { x: "area", y: "area" }): give one of them: ' +
        "the shape is cut along the one that measures area, and the other " +
        "then measures area too."
    );
  // The shape is cut across the coordinate that measures area: rows by
  // default, columns for `x: "area"`.
  const across: 0 | 1 = x === "area" ? 0 : 1;
  const byArea = x === "area" || y === "area";
  return withWire<CoordinateTransform, CoordWire>(
    {
      type: "envelope",
      // Across the cut, a level is in pixels, or a share of the area when
      // it measures area; along it, a share of the level's span.
      coordinates: (["x", "y"] as const).map((name, k) => ({
        name,
        unit: k !== across ? SPAN_SHARE : byArea ? AREA_SHARE : PIXEL,
      })) as [Coordinate, Coordinate],
      operand: shape,
      // Used only before `fit` runs.
      transform: (p) => p,
      domain: [
        { min: 0, max: 100, size: 100 },
        { min: 0, max: 100, size: 100 },
      ],
      fit: ({ operand }) => {
        const { outlines, size: box } = operand!;
        const ring = outlines.find((o) => o.closed);
        if (ring === undefined)
          throw new Error(
            "[gofish] Coord.envelope(shape): the shape draws no closed " +
              "outline to fill: give it a closed shape, such as a polygon, " +
              "an ellipse or a rect."
          );
        const cut = silhouette(flipToPlane(ring.points, box[1]), across);
        const level = byArea ? areaLevels(cut) : (t: number) => t * cut.length;
        const budget: [number, number] = [box[0], box[1]];
        const along: 0 | 1 = across === 1 ? 0 : 1;
        // (u, v): the level `across` the cut, then the share of that level's
        // span along it.
        const map = (u: number, v: number): PlanePoint => {
          const uv = [u, v];
          const h = level(uv[across] / budget[across]);
          const [lo, hi] = cut.span(h);
          const s = lo + (uv[along] / budget[along]) * (hi - lo);
          return across === 1 ? [s, cut.start + h] : [cut.start + h, s];
        };
        // The shape is the plot.
        return {
          budget,
          ...placePlane(map, budget, box),
        };
      },
    },
    { kind: "coord", type: "envelope", opts: { shape, ...opts } }
  );
};

/**
 * A closed ring's silhouette cut across `axis`: at each level `h` from 0
 * to `length` along `axis`, up from the ring's lowest point `start`, the lowest and highest point of the ring on
 * the other axis (`span`), read between `LEVELS` levels.
 */
export const silhouette = (
  ring: readonly PlanePoint[],
  axis: 0 | 1
): {
  start: number;
  length: number;
  span: (h: number) => [number, number];
} => {
  const other = axis === 0 ? 1 : 0;
  const box = ringExtent(ring);
  const lo0 = axis === 0 ? box.minX : box.minY;
  const length = (axis === 0 ? box.maxX : box.maxY) - lo0;
  const lows: number[] = [];
  const highs: number[] = [];
  for (let i = 0; i <= LEVELS; i++) {
    // A level just inside the ends, where a flat edge still has a span.
    const h = lo0 + Math.min(Math.max(i / LEVELS, 1e-6), 1 - 1e-6) * length;
    let lo = Infinity;
    let hi = -Infinity;
    for (let j = 0; j < ring.length; j++) {
      const a = ring[j];
      const b = ring[(j + 1) % ring.length];
      if ((a[axis] - h) * (b[axis] - h) > 0 || a[axis] === b[axis]) continue;
      const t = (h - a[axis]) / (b[axis] - a[axis]);
      const s = a[other] + t * (b[other] - a[other]);
      lo = Math.min(lo, s);
      hi = Math.max(hi, s);
    }
    lows.push(lo === Infinity ? 0 : lo);
    highs.push(hi === -Infinity ? 0 : hi);
  }
  const span = (h: number): [number, number] => {
    const f = Math.min(Math.max(h / (length || 1), 0), 1) * LEVELS;
    const i = Math.min(Math.floor(f), LEVELS - 1);
    const t = f - i;
    return [
      lows[i] + t * (lows[i + 1] - lows[i]),
      highs[i] + t * (highs[i + 1] - highs[i]),
    ];
  };
  return { start: lo0, length, span };
};

/** The level under which a share `t` of the silhouette's area lies: the
 *  inverse of its cumulative area, by the trapezoid rule between levels. */
const areaLevels = (cut: ReturnType<typeof silhouette>) => {
  const dh = cut.length / LEVELS;
  const width = (i: number) => {
    const [lo, hi] = cut.span(i * dh);
    return Math.max(hi - lo, 0);
  };
  const cum = [0];
  for (let i = 1; i <= LEVELS; i++)
    cum.push(cum[i - 1] + ((width(i - 1) + width(i)) / 2) * dh);
  const total = cum[LEVELS] || 1;
  return (t: number): number => {
    const a = t * total;
    if (a <= 0) return (a / total) * cut.length;
    if (a >= total) return cut.length + ((a - total) / total) * cut.length;
    let lo = 0;
    let hi = LEVELS;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (cum[mid] <= a) lo = mid;
      else hi = mid;
    }
    // Within a level the width is nearly constant: linear in area.
    const f = (a - cum[lo]) / (cum[hi] - cum[lo] || 1);
    return (lo + f) * dh;
  };
};
