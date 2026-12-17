import { CoordinateTransform } from "./coord";
import { BoundingBox } from "../../util/bbox";

export type TransformedBoundingBox = BoundingBox & {
  width: number;
  height: number;
};

/** How many intervals each edge of the box is sampled at. */
const EDGE_SAMPLES = 64;
/** Golden-section steps that refine an edge's best sample: they shrink its
 *  bracket (two sample intervals) by 0.618⁴⁰ ≈ 4·10⁻⁹, so the extreme is
 *  found to the precision the layout keeps. */
const GOLDEN_STEPS = 40;
const GOLDEN = (Math.sqrt(5) - 1) / 2;

/**
 * The largest value `f` takes on `[lo, hi]`, where it has one peak there, by
 * golden-section search, at least `floor` (the best sample, which the search
 * starts beside).
 */
function goldenMax(
  f: (t: number) => number,
  lo: number,
  hi: number,
  floor: number
): number {
  let a = hi - GOLDEN * (hi - lo);
  let b = lo + GOLDEN * (hi - lo);
  let fa = f(a);
  let fb = f(b);
  for (let i = 0; i < GOLDEN_STEPS; i++) {
    if (fa < fb) {
      lo = a;
      a = b;
      fa = fb;
      b = lo + GOLDEN * (hi - lo);
      fb = f(b);
    } else {
      hi = b;
      b = a;
      fb = fa;
      a = hi - GOLDEN * (hi - lo);
      fa = f(a);
    }
  }
  return Math.max(floor, fa, fb);
}

/**
 * The bounding box of the image of the segment from `p0` to `p1` under
 * `transform`: evenly spaced samples, then, for each extreme (least and
 * largest x and y), a golden-section search between the neighbors of the
 * sample that attains it, which finds it exactly where the transformed edge
 * has one peak there (it does, at the spacing sampled).
 */
function edgeBox(
  transform: (p: [number, number]) => [number, number],
  [x0, y0]: [number, number],
  [x1, y1]: [number, number]
): BoundingBox {
  const at = (t: number) => transform([x0 + (x1 - x0) * t, y0 + (y1 - y0) * t]);
  const xs: number[] = [];
  const ys: number[] = [];
  for (let i = 0; i <= EDGE_SAMPLES; i++) {
    const [x, y] = at(i / EDGE_SAMPLES);
    xs.push(x);
    ys.push(y);
  }
  // The largest of `sign · values` refined, times `sign`: the maximum for
  // sign 1, the minimum for sign -1.
  const extreme = (axis: 0 | 1, values: number[], sign: 1 | -1): number => {
    let best = 0;
    for (let i = 1; i <= EDGE_SAMPLES; i++)
      if (sign * values[i] > sign * values[best]) best = i;
    const lo = Math.max(0, best - 1) / EDGE_SAMPLES;
    const hi = Math.min(EDGE_SAMPLES, best + 1) / EDGE_SAMPLES;
    const f = (t: number) => sign * at(t)[axis];
    return sign * goldenMax(f, lo, hi, sign * values[best]);
  };
  return {
    minX: extreme(0, xs, -1),
    maxX: extreme(0, xs, 1),
    minY: extreme(1, ys, -1),
    maxY: extreme(1, ys, 1),
  };
}

/**
 * The bounding box of the image of the box's boundary under `transform`: its
 * four edges, each measured exactly ({@link edgeBox}). A box collapsed on an
 * axis is a segment, and one collapsed on both is a point. For the affine
 * and polar warps this is the box of the whole image unless the box holds a
 * point where the transform folds (the polar center), which
 * {@link computeTransformedBoundingBox} adds.
 */
export function boundaryImageBox(
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
  transform: (p: [number, number]) => [number, number]
): BoundingBox {
  const edges = [
    edgeBox(transform, [minX, minY], [maxX, minY]),
    edgeBox(transform, [minX, maxY], [maxX, maxY]),
    edgeBox(transform, [minX, minY], [minX, maxY]),
    edgeBox(transform, [maxX, minY], [maxX, maxY]),
  ];
  return {
    minX: Math.min(...edges.map((b) => b.minX)),
    maxX: Math.max(...edges.map((b) => b.maxX)),
    minY: Math.min(...edges.map((b) => b.minY)),
    maxY: Math.max(...edges.map((b) => b.maxY)),
  };
}

/**
 * Computes the transformed bounding box of a given bounding box using a
 * coordinate transform: the bounding box, in screen space, of the image of
 * the box.
 *
 * The affine and polar warps have their extremes on the box's boundary, so
 * by default each of the box's four edges is measured exactly ({@link
 * edgeBox}): sampled points fall between a curved edge's extremes (a polar
 * disc sampled every 7.2° misses its leftmost point by up to 0.2% of its
 * radius, which the outline drawn there then reaches past). A polar box also
 * holds the center (r = 0), where the transform folds the box: a donut's
 * hole is inside the box it draws. A map projection, which curves in both
 * axes at once, measures its own window instead (`geo`'s `fit`).
 */
export function computeTransformedBoundingBox(
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
  coordTransform: CoordinateTransform
): TransformedBoundingBox {
  const box = {
    minX: Infinity,
    maxX: -Infinity,
    minY: Infinity,
    maxY: -Infinity,
  };
  const add = (b: BoundingBox) => {
    box.minX = Math.min(box.minX, b.minX);
    box.maxX = Math.max(box.maxX, b.maxX);
    box.minY = Math.min(box.minY, b.minY);
    box.maxY = Math.max(box.maxY, b.maxY);
  };
  const addPoint = ([x, y]: [number, number]) =>
    add({ minX: x, maxX: x, minY: y, maxY: y });

  const transform = coordTransform.transform;
  add(edgeBox(transform, [minX, minY], [maxX, minY]));
  add(edgeBox(transform, [minX, maxY], [maxX, maxY]));
  add(edgeBox(transform, [minX, minY], [minX, maxY]));
  add(edgeBox(transform, [maxX, minY], [maxX, maxY]));
  if (coordTransform.polar) addPoint(transform([(minX + maxX) / 2, 0]));

  return { ...box, width: box.maxX - box.minX, height: box.maxY - box.minY };
}

/**
 * PROTOTYPE (proposals/point-nodes, not for merge): the centroid of the
 * image of the box `[minX, maxX] × [minY, maxY]` under `transform`, from its
 * sampled boundary (the shoelace formula). It is the center of a room as
 * drawn: a thin polar wedge's centroid is next to the image of its middle,
 * and a full turn that starts at r = 0 (a disc) has its centroid at the
 * pole. A box collapsed on an axis has no area; its centroid is the image
 * of its middle.
 */
export function imageCentroid(
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
  transform: (p: [number, number]) => [number, number],
  samples = 96
): [number, number] {
  const mid = transform([(minX + maxX) / 2, (minY + maxY) / 2]);
  if (!(maxX > minX) || !(maxY > minY)) return mid;
  const pts: [number, number][] = [];
  const edge = (a: [number, number], b: [number, number]) => {
    for (let i = 0; i < samples; i++) {
      const t = i / samples;
      pts.push(transform([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]));
    }
  };
  edge([minX, minY], [maxX, minY]);
  edge([maxX, minY], [maxX, maxY]);
  edge([maxX, maxY], [minX, maxY]);
  edge([minX, maxY], [minX, minY]);
  let a2 = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[(i + 1) % pts.length];
    const c = x0 * y1 - x1 * y0;
    a2 += c;
    cx += (x0 + x1) * c;
    cy += (y0 + y1) * c;
  }
  if (Math.abs(a2) < 1e-9) return mid;
  return [cx / (3 * a2), cy / (3 * a2)];
}
