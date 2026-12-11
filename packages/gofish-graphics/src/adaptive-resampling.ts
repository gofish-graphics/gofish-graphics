/**
 * Adaptive resampling algorithm for paths under coordinate transformations.
 *
 * Based on D3's adaptive resampling algorithm:
 * https://github.com/d3/d3-geo/blob/8c53a90ae70c94bace73ecb02f2c792c649c86ba/src/projection/resample.js
 * https://observablehq.com/@d3/adaptive-sampling
 *
 * This implementation is a generalized version (not specialized to spherical coordinates) and
 * written in a more readable and functional style. It also works with PathSegments (lines and
 * bezier curves).
 */

import { CoordinateTransform } from "./ast/coordinateTransforms/coord";
import { catmullRomPath } from "./spline";
import { cutPath } from "./ast/coordinateTransforms/cut";
import {
  Path,
  PathSegment,
  LineSegment,
  BezierCurve,
  Point,
  segment,
  lerpPoint,
  subdivideCurve1,
} from "./path";

export interface ResamplingOptions {
  /** Squared distance threshold in projected space */
  delta2: number;
  /** Maximum recursion depth */
  maxDepth: number;
  /** Minimum source distance threshold for forced subdivision */
  minSourceDistance: number;
}

const DEFAULT_OPTIONS: ResamplingOptions = {
  delta2: 0.25,
  maxDepth: 16,
  minSourceDistance: 10,
};

/**
 * Computes Euclidean distance between two points
 */
function distance(p0: Point, p1: Point): number {
  const dx = p1[0] - p0[0];
  const dy = p1[1] - p0[1];
  return Math.sqrt(dx * dx + dy * dy);
}

/**
 * Source space operations for line segments
 */
function lineSourceMidpoint(seg: LineSegment): Point {
  return lerpPoint(seg.points[0], seg.points[1], 0.5);
}

function lineSourceDistance(seg: LineSegment): number {
  return distance(seg.points[0], seg.points[1]);
}

/**
 * Source space operations for bezier curves
 * Uses subdivideCurve1 to get midpoint efficiently (avoids redundant de Casteljau)
 */
function bezierSourceDistance(curve: BezierCurve): number {
  // Use chord length for simplicity
  return distance(curve.start, curve.end);
}

/**
 * Whether a piece of a path whose ends map to `p0` and `p1` and whose source
 * midpoint maps to `pMid` is split at that midpoint.
 *
 * Where the ends land more than a pixel apart, the piece is split when its
 * midpoint lands off the chord or away from its middle, or when the piece is
 * long in source space (d3-geo's test). Where they land on one point (a full
 * turn of a polar angle maps both ends of a ring to one spot), there is no
 * chord to measure against, so the piece is split when its midpoint lands
 * away from them: its image is a loop, not a point.
 */
function shouldSplit(
  p0: Point,
  p1: Point,
  pMid: Point,
  sourceDistance: number,
  options: ResamplingOptions
): boolean {
  const [x0, y0] = p0;
  const dx = p1[0] - x0;
  const dy = p1[1] - y0;
  const d2 = dx * dx + dy * dy; // squared distance in projected space
  const dx2 = pMid[0] - x0;
  const dy2 = pMid[1] - y0;

  if (d2 <= 4 * options.delta2)
    return dx2 * dx2 + dy2 * dy2 > 4 * options.delta2;

  // Perpendicular distance (cross product)
  const dz = dy * dx2 - dx * dy2;
  // 1. Perpendicular distance exceeds threshold
  const perpendicularCheck = (dz * dz) / d2 > options.delta2;
  // 2. Midpoint is too close to an endpoint (not near center)
  const midpointCheck = Math.abs((dx * dx2 + dy * dy2) / d2 - 0.5) > 0.3;
  // 3. Source space distance exceeds threshold
  const sourceDistanceCheck = sourceDistance > options.minSourceDistance;
  return perpendicularCheck || midpointCheck || sourceDistanceCheck;
}

/**
 * Recursively resamples a line segment adaptively.
 */
function resampleLineSegment(
  seg: LineSegment,
  transform: (p: Point) => Point,
  options: ResamplingOptions,
  depth: number,
  result: Sample[]
): void {
  if (depth <= 0) return;
  const sMid = lineSourceMidpoint(seg);
  const pMid = transform(sMid);
  if (
    !shouldSplit(
      transform(seg.points[0]),
      transform(seg.points[1]),
      pMid,
      lineSourceDistance(seg),
      options
    )
  )
    return;
  resampleLineSegment(
    segment(seg.points[0], sMid),
    transform,
    options,
    depth - 1,
    result
  );
  result.push({ src: sMid, out: pMid });
  resampleLineSegment(
    segment(sMid, seg.points[1]),
    transform,
    options,
    depth - 1,
    result
  );
}

/**
 * Recursively resamples a bezier curve adaptively.
 * Uses subdivideCurve1 to efficiently get midpoint and sub-curves in one operation.
 */
function resampleBezierCurve(
  curve: BezierCurve,
  transform: (p: Point) => Point,
  options: ResamplingOptions,
  depth: number,
  result: Sample[]
): void {
  if (depth <= 0) return;
  // subdivideCurve1 gives the midpoint AND the sub-curves in one operation,
  // avoiding a redundant de Casteljau evaluation.
  const [leftCurve, rightCurve] = subdivideCurve1(curve, 0.5);
  const pMid = transform(leftCurve.end); // the split point at t=0.5
  if (
    !shouldSplit(
      transform(curve.start),
      transform(curve.end),
      pMid,
      bezierSourceDistance(curve),
      options
    )
  )
    return;
  resampleBezierCurve(leftCurve, transform, options, depth - 1, result);
  result.push({ src: leftCurve.end, out: pMid });
  resampleBezierCurve(rightCurve, transform, options, depth - 1, result);
}

/** A point of a resampled segment: where it is in source space and where
 *  the transform puts it. */
export type Sample = { src: Point; out: Point };

/** The samples of one segment: its ends, and between them the points the
 *  adaptive test split it at, in order. */
function sampleSegment(
  seg: PathSegment,
  transform: (p: Point) => Point,
  opts: ResamplingOptions
): Sample[] {
  const start = seg.type === "line" ? seg.points[0] : seg.start;
  const end = seg.type === "line" ? seg.points[1] : seg.end;
  const samples: Sample[] = [{ src: start, out: transform(start) }];
  if (seg.type === "line")
    resampleLineSegment(seg, transform, opts, opts.maxDepth, samples);
  else resampleBezierCurve(seg, transform, opts, opts.maxDepth, samples);
  samples.push({ src: end, out: transform(end) });
  return samples;
}

/**
 * Adaptively resamples a path, transforming points as it goes.
 * Returns a path with transformed, resampled segments converted to smooth Bezier curves
 * using centripetal Catmull-Rom interpolation.
 *
 * Each input segment is processed independently to preserve piecewise smoothness
 * and prevent smoothing across segment boundaries.
 *
 * Under a space that faces the reader on one side only (`facing`), or one
 * that frames its window (`frame`), the path is cut to what the space
 * draws, the part seen inside its frame (`cutPath`): the result then has
 * gaps, each piece starting where the one before it did not end.
 */
export function adaptiveResamplePath(
  path: Path,
  space: CoordinateTransform,
  options?: Partial<ResamplingOptions>
): Path {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  const transform = (p: Point) => space.transform(p);
  const pieces = path.map((seg) => sampleSegment(seg, transform, opts));
  if (space.facing !== undefined || space.frame !== undefined)
    return cutPath(pieces, space);
  // Thread each segment's points with a centripetal Catmull-Rom (within
  // that segment only). This preserves boundaries - no smoothing across
  // segments.
  return pieces.flatMap((samples) => catmullRomPath(samples.map((s) => s.out)));
}
