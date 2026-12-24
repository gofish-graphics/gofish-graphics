/**
 * Tests for adaptive resampling in path transformations.
 *
 * Compares adaptive resampling against uniform fine subdivision
 * to verify that adaptive resampling produces similar visual quality
 * with fewer segments.
 */

import {
  Path,
  Point,
  PathSegment,
  BezierCurve,
  segment,
  curve,
  transformPath,
  subdividePath,
  lerpPoint,
  pathBounds,
  quadratic,
  mapPathPoints,
  pathOfTrace,
  pathToSVGPath,
  type PathTrace,
} from "../path";
import { isEmptyInfinity } from "../util/bbox";
import { polar } from "../ast/coordinateTransforms/polar";
import { CoordinateTransform } from "../ast/coordinateTransforms/coord";

/**
 * Evaluates a cubic bezier curve at parameter t using de Casteljau's algorithm.
 * @param curve The bezier curve to evaluate
 * @param t Parameter value in [0, 1]
 * @returns The point on the curve at parameter t
 */
function evaluateBezierAt(curve: BezierCurve, t: number): Point {
  // Apply de Casteljau's algorithm
  const p01 = lerpPoint(curve.start, curve.control1, t);
  const p12 = lerpPoint(curve.control1, curve.control2, t);
  const p23 = lerpPoint(curve.control2, curve.end, t);

  const p012 = lerpPoint(p01, p12, t);
  const p123 = lerpPoint(p12, p23, t);

  // Final interpolation point - this is the point on the curve at parameter t
  return lerpPoint(p012, p123, t);
}

/**
 * Evaluates a point on a path at parameter t ∈ [0, 1].
 * The parameter is distributed uniformly across segments.
 * @param path The path to evaluate
 * @param t Parameter value in [0, 1]
 * @returns The point on the path at parameter t
 */
function evaluatePathAt(path: Path, t: number): Point {
  if (path.length === 0) {
    throw new Error("Cannot evaluate empty path");
  }

  // Clamp t to [0, 1]
  t = Math.max(0, Math.min(1, t));

  const numSegments = path.length;
  const segmentIndex = Math.floor(t * numSegments);
  const clampedIndex = Math.min(segmentIndex, numSegments - 1);
  const seg = path[clampedIndex];

  // Calculate local parameter within the segment
  const segmentT = t * numSegments - clampedIndex;

  if (seg.type === "line") {
    const [p0, p1] = seg.points;
    return lerpPoint(p0, p1, segmentT);
  } else {
    // For bezier curves, use proper de Casteljau evaluation
    return evaluateBezierAt(seg, segmentT);
  }
}

/**
 * Computes the squared Euclidean distance between two points.
 */
function distanceSquared(p0: Point, p1: Point): number {
  const dx = p1[0] - p0[0];
  const dy = p1[1] - p0[1];
  return dx * dx + dy * dy;
}

/**
 * Computes the Euclidean distance between two points.
 */
function distance(p0: Point, p1: Point): number {
  return Math.sqrt(distanceSquared(p0, p1));
}

/**
 * Computes the distance from a point to a line segment.
 * @param point The point
 * @param lineStart Start point of the line segment
 * @param lineEnd End point of the line segment
 * @returns The minimum distance from the point to the line segment
 */
function pointToLineDistance(
  point: Point,
  lineStart: Point,
  lineEnd: Point
): number {
  const [px, py] = point;
  const [x0, y0] = lineStart;
  const [x1, y1] = lineEnd;

  const dx = x1 - x0;
  const dy = y1 - y0;
  const len2 = dx * dx + dy * dy;

  if (len2 === 0) {
    // Line segment is a point
    return distance(point, lineStart);
  }

  // Project point onto line
  const t = Math.max(0, Math.min(1, ((px - x0) * dx + (py - y0) * dy) / len2));
  const projX = x0 + t * dx;
  const projY = y0 + t * dy;

  return distance(point, [projX, projY]);
}

/**
 * Computes the minimum distance from a point to a bezier curve.
 * Uses sampling to approximate the distance.
 * @param point The point
 * @param curve The bezier curve
 * @param numSamples Number of samples to use (default: 20)
 * @returns The approximate minimum distance from the point to the curve
 */
function pointToBezierDistance(
  point: Point,
  curve: BezierCurve,
  numSamples: number = 20
): number {
  let minDist = Infinity;

  for (let i = 0; i <= numSamples; i++) {
    const t = i / numSamples;
    const curvePoint = evaluateBezierAt(curve, t);
    const dist = distance(point, curvePoint);
    minDist = Math.min(minDist, dist);
  }

  return minDist;
}

/**
 * Computes the minimum distance from a point to a path.
 * @param point The point
 * @param path The path
 * @returns The minimum distance from the point to any segment in the path
 */
function pointToPathDistance(point: Point, path: Path): number {
  if (path.length === 0) {
    return Infinity;
  }

  let minDist = Infinity;

  for (const seg of path) {
    if (seg.type === "line") {
      const dist = pointToLineDistance(point, seg.points[0], seg.points[1]);
      minDist = Math.min(minDist, dist);
    } else {
      // For bezier curves, sample to approximate distance
      const dist = pointToBezierDistance(point, seg);
      minDist = Math.min(minDist, dist);
    }
  }

  return minDist;
}

/**
 * Compares adaptive and uniform resampling results by sampling the source path
 * uniformly in parameter space and measuring distances to both transformed paths.
 * @param sourcePath The original source path (before transformation)
 * @param adaptivePath The adaptively resampled and transformed path
 * @param uniformPath The uniformly resampled and transformed path (ground truth)
 * @param space The coordinate transform used
 * @param numSamples Number of sample points along the source path (default: 100)
 * @returns Comparison statistics
 */
function comparePaths(
  sourcePath: Path,
  adaptivePath: Path,
  uniformPath: Path,
  space: CoordinateTransform,
  numSamples: number = 100
): {
  maxDeviation: number;
  adaptiveMaxDist: number;
  uniformMaxDist: number;
} {
  let adaptiveMaxDist = 0;
  let uniformMaxDist = 0;

  // Sample the source path uniformly in parameter space
  for (let i = 0; i <= numSamples; i++) {
    const t = i / numSamples;

    // Evaluate point on source path at parameter t
    const sourcePoint = evaluatePathAt(sourcePath, t);

    // Transform to get reference point
    const referencePoint = space.transform(sourcePoint);

    // Measure distance to adaptive path
    const dAdaptive = pointToPathDistance(referencePoint, adaptivePath);
    adaptiveMaxDist = Math.max(adaptiveMaxDist, dAdaptive);

    // Measure distance to uniform path
    const dUniform = pointToPathDistance(referencePoint, uniformPath);
    uniformMaxDist = Math.max(uniformMaxDist, dUniform);
  }

  // Maximum deviation is the difference between the two max distances
  const maxDeviation = Math.abs(adaptiveMaxDist - uniformMaxDist);

  return {
    maxDeviation,
    adaptiveMaxDist,
    uniformMaxDist,
  };
}

/**
 * Samples points along a path by evaluating segments at regular intervals.
 * Used to compare paths by sampling and measuring distances.
 * @deprecated Use comparePaths instead for accurate comparison
 */
function samplePathPoints(path: Path, numSamples: number): Point[] {
  const points: Point[] = [];
  const totalSegments = path.length;

  if (totalSegments === 0) return points;

  for (let i = 0; i <= numSamples; i++) {
    const t = i / numSamples;
    const segmentIndex = Math.floor(t * totalSegments);
    const segmentT = t * totalSegments - segmentIndex;

    if (segmentIndex >= totalSegments) {
      // Use last segment's end point
      const lastSeg = path[totalSegments - 1];
      const endPoint =
        lastSeg.type === "line" ? lastSeg.points[1] : lastSeg.end;
      points.push(endPoint);
    } else {
      const seg = path[segmentIndex];
      if (seg.type === "line") {
        const [p0, p1] = seg.points;
        const x = p0[0] + (p1[0] - p0[0]) * segmentT;
        const y = p0[1] + (p1[1] - p0[1]) * segmentT;
        points.push([x, y]);
      } else {
        // For bezier, use de Casteljau at segmentT
        // Simplified: just use linear interpolation for testing
        const x = seg.start[0] + (seg.end[0] - seg.start[0]) * segmentT;
        const y = seg.start[1] + (seg.end[1] - seg.start[1]) * segmentT;
        points.push([x, y]);
      }
    }
  }

  return points;
}

/**
 * Computes maximum deviation between two paths by sampling points.
 */
function maxDeviation(
  path1: Path,
  path2: Path,
  numSamples: number = 100
): number {
  const points1 = samplePathPoints(path1, numSamples);
  const points2 = samplePathPoints(path2, numSamples);

  let maxDist = 0;
  for (let i = 0; i < Math.min(points1.length, points2.length); i++) {
    const [x1, y1] = points1[i];
    const [x2, y2] = points2[i];
    const dist = Math.sqrt((x1 - x2) ** 2 + (y1 - y2) ** 2);
    maxDist = Math.max(maxDist, dist);
  }

  return maxDist;
}

/**
 * Test: Line segments under polar transform
 */
function testLineSegmentsPolar() {
  console.log("Test 1: Line segments under polar transform");

  // Create a line path in polar coordinates (theta, r)
  const linePath: Path = [
    segment([0, 10], [Math.PI / 2, 50]), // From theta=0, r=10 to theta=π/2, r=50
  ];

  const space = polar();

  // Adaptive resampling
  const adaptiveResult = transformPath(linePath, space, { resample: true });

  // Uniform subdivision (reference)
  const uniformResult = transformPath(subdividePath(linePath, 1000), space);

  console.log(`  Adaptive segments: ${adaptiveResult.length}`);
  console.log(`  Uniform segments: ${uniformResult.length}`);

  const comparison = comparePaths(
    linePath,
    adaptiveResult,
    uniformResult,
    space,
    100
  );
  console.log(`  Max deviation: ${comparison.maxDeviation.toFixed(4)}`);
  console.log(
    `  Adaptive max distance: ${comparison.adaptiveMaxDist.toFixed(4)}`
  );
  console.log(
    `  Uniform max distance: ${comparison.uniformMaxDist.toFixed(4)}`
  );

  // Adaptive should use fewer segments but still be close
  const fewerSegments = adaptiveResult.length < uniformResult.length;
  const deviationOk = comparison.maxDeviation < 10;
  const passed = fewerSegments && deviationOk;

  if (!passed) {
    console.log(`  ✗ FAILED:`);
    if (!fewerSegments) {
      console.log(
        `    - Adaptive resampling produced ${adaptiveResult.length} segments, but uniform subdivision produced ${uniformResult.length}.`
      );
      console.log(
        `      Expected adaptive to use fewer segments (it should be more efficient).`
      );
    }
    if (!deviationOk) {
      console.log(
        `    - Maximum deviation ${comparison.maxDeviation.toFixed(4)} exceeds threshold of 10.`
      );
      console.log(
        `      The adaptive resampling result differs too much from the reference.`
      );
      console.log(
        `      This may indicate the resampling algorithm needs tuning (delta2, maxDepth, etc.).`
      );
    }
  } else {
    console.log(`  ✓ PASSED`);
  }
  console.log();

  return passed;
}

/**
 * Test: Bezier curves under polar transform
 */
function testBezierCurvesPolar() {
  console.log("Test 2: Bezier curves under polar transform");

  // Create a bezier path in polar coordinates
  const bezierPath: Path = [
    curve(
      [0, 10], // start: theta=0, r=10
      [Math.PI / 6, 20], // control1
      [Math.PI / 3, 40], // control2
      [Math.PI / 2, 50] // end: theta=π/2, r=50
    ),
  ];

  const space = polar();

  // Adaptive resampling
  const adaptiveResult = transformPath(bezierPath, space, { resample: true });

  // Uniform subdivision (reference)
  const uniformResult = transformPath(subdividePath(bezierPath, 1000), space);

  console.log(`  Adaptive segments: ${adaptiveResult.length}`);
  console.log(`  Uniform segments: ${uniformResult.length}`);

  const comparison = comparePaths(
    bezierPath,
    adaptiveResult,
    uniformResult,
    space,
    100
  );
  console.log(`  Max deviation: ${comparison.maxDeviation.toFixed(4)}`);
  console.log(
    `  Adaptive max distance: ${comparison.adaptiveMaxDist.toFixed(4)}`
  );
  console.log(
    `  Uniform max distance: ${comparison.uniformMaxDist.toFixed(4)}`
  );

  const fewerSegments = adaptiveResult.length < uniformResult.length;
  const deviationOk = comparison.maxDeviation < 10;
  const passed = fewerSegments && deviationOk;

  if (!passed) {
    console.log(`  ✗ FAILED:`);
    if (!fewerSegments) {
      console.log(
        `    - Adaptive resampling produced ${adaptiveResult.length} segments, but uniform subdivision produced ${uniformResult.length}.`
      );
      console.log(
        `      Expected adaptive to use fewer segments (it should be more efficient).`
      );
    }
    if (!deviationOk) {
      console.log(
        `    - Maximum deviation ${comparison.maxDeviation.toFixed(4)} exceeds threshold of 10.`
      );
      console.log(
        `      The adaptive resampling result differs too much from the reference.`
      );
      console.log(
        `      This may indicate the resampling algorithm needs tuning (delta2, maxDepth, etc.).`
      );
    }
  } else {
    console.log(`  ✓ PASSED`);
  }
  console.log();

  return passed;
}

/**
 * Test: Mixed paths (lines and beziers)
 */
function testMixedPaths() {
  console.log("Test 3: Mixed paths (lines and beziers)");

  const mixedPath: Path = [
    segment([0, 10], [Math.PI / 4, 30]),
    curve(
      [Math.PI / 4, 30],
      [Math.PI / 3, 35],
      [Math.PI / 2, 40],
      [Math.PI, 50]
    ),
  ];

  const space = polar();

  // Adaptive resampling
  const adaptiveResult = transformPath(mixedPath, space, { resample: true });

  // Uniform subdivision (reference)
  const uniformResult = transformPath(subdividePath(mixedPath, 1000), space);

  console.log(`  Adaptive segments: ${adaptiveResult.length}`);
  console.log(`  Uniform segments: ${uniformResult.length}`);

  const comparison = comparePaths(
    mixedPath,
    adaptiveResult,
    uniformResult,
    space,
    100
  );
  console.log(`  Max deviation: ${comparison.maxDeviation.toFixed(4)}`);
  console.log(
    `  Adaptive max distance: ${comparison.adaptiveMaxDist.toFixed(4)}`
  );
  console.log(
    `  Uniform max distance: ${comparison.uniformMaxDist.toFixed(4)}`
  );

  const fewerSegments = adaptiveResult.length < uniformResult.length;
  const deviationOk = comparison.maxDeviation < 10;
  const passed = fewerSegments && deviationOk;

  if (!passed) {
    console.log(`  ✗ FAILED:`);
    if (!fewerSegments) {
      console.log(
        `    - Adaptive resampling produced ${adaptiveResult.length} segments, but uniform subdivision produced ${uniformResult.length}.`
      );
      console.log(
        `      Expected adaptive to use fewer segments (it should be more efficient).`
      );
    }
    if (!deviationOk) {
      console.log(
        `    - Maximum deviation ${comparison.maxDeviation.toFixed(4)} exceeds threshold of 10.`
      );
      console.log(
        `      The adaptive resampling result differs too much from the reference.`
      );
      console.log(
        `      This may indicate the resampling algorithm needs tuning (delta2, maxDepth, etc.).`
      );
    }
  } else {
    console.log(`  ✓ PASSED`);
  }
  console.log();

  return passed;
}

/**
 * Test: Edge cases
 */
function testEdgeCases() {
  console.log("Test 4: Edge cases");

  const space = polar();
  let allPassed = true;

  // Empty path
  const emptyPath: Path = [];
  const emptyResult = transformPath(emptyPath, space, { resample: true });
  const emptyPassed = emptyResult.length === 0;
  if (!emptyPassed) {
    console.log(`  Empty path: ✗ FAILED`);
    console.log(
      `    - Expected empty path to return 0 segments, but got ${emptyResult.length}`
    );
  } else {
    console.log(`  Empty path: ✓ PASSED`);
  }
  allPassed = allPassed && emptyPassed;

  // Single segment path
  const singlePath: Path = [segment([0, 10], [Math.PI / 4, 20])];
  const singleResult = transformPath(singlePath, space, { resample: true });
  const singlePassed = singleResult.length > 0;
  if (!singlePassed) {
    console.log(`  Single segment: ✗ FAILED`);
    console.log(
      `    - Expected single segment path to produce at least 1 segment, but got ${singleResult.length}`
    );
    console.log(
      `    - This suggests the resampling algorithm may be filtering out valid segments.`
    );
  } else {
    console.log(`  Single segment: ✓ PASSED`);
  }
  allPassed = allPassed && singlePassed;

  // Very short segment
  const shortPath: Path = [segment([0, 10], [0.001, 10.001])];
  const shortResult = transformPath(shortPath, space, { resample: true });
  const shortPassed = shortResult.length > 0;
  if (!shortPassed) {
    console.log(`  Very short segment: ✗ FAILED`);
    console.log(
      `    - Expected very short segment to produce at least 1 segment, but got ${shortResult.length}`
    );
    console.log(
      `    - This suggests the resampling algorithm may be incorrectly filtering short segments.`
    );
  } else {
    console.log(`  Very short segment: ✓ PASSED`);
  }
  allPassed = allPassed && shortPassed;

  if (allPassed) {
    console.log(`  ✓ ALL PASSED`);
  } else {
    console.log(`  ✗ SOME FAILED`);
  }
  console.log();

  return allPassed;
}

/**
 * A segment whose two ends map to one point (a full turn of the polar angle,
 * the ring a grid line of constant radius is) still draws its loop: the
 * resampler splits it because its midpoint lands away from its ends. The
 * ring's samples must lie on the circle and go all the way around.
 */
function testFullRing(): boolean {
  console.log("Test 6: A full ring as one segment");
  const space = polar();
  const r = 50;
  for (const seg of [
    segment([0, r], [2 * Math.PI, r]),
    curve(
      [0, r],
      [(2 * Math.PI) / 3, r],
      [(4 * Math.PI) / 3, r],
      [2 * Math.PI, r]
    ),
  ]) {
    const drawn = transformPath([seg], space, { resample: true });
    const points = samplePathPoints(drawn, 200);
    const off = Math.max(...points.map((p) => Math.abs(Math.hypot(...p) - r)));
    const xs = points.map((p) => p[0]);
    const ys = points.map((p) => p[1]);
    const spans =
      Math.max(...xs) - Math.min(...xs) > 1.9 * r &&
      Math.max(...ys) - Math.min(...ys) > 1.9 * r;
    if (drawn.length < 4 || off > 0.5 || !spans) {
      console.log(
        `  ${seg.type}: ✗ FAILED (${drawn.length} segments, ${off.toFixed(3)} px off the circle, spans both diameters: ${spans})`
      );
      return false;
    }
    console.log(`  ${seg.type}: ✓ PASSED (${drawn.length} segments)`);
  }
  console.log();
  return true;
}

/**
 * `pathBounds` is the exact box of what a path draws: a bezier's turning
 * points count, its control points do not.
 */
function testPathBounds(): boolean {
  console.log("Testing pathBounds...");
  const close = (a: number, b: number) => Math.abs(a - b) < 1e-9;
  const cases: [string, Path, [number, number, number, number] | undefined][] =
    [
      ["empty", [], undefined],
      ["line", [segment([3, 4], [1, 7])], [1, 4, 3, 7]],
      // Symmetric hump: controls at y=4, the curve peaks at y=3.
      ["hump", [curve([0, 0], [0, 4], [4, 4], [4, 0])], [0, 0, 4, 3]],
      // S-curve whose controls stay between the ends: bounded by the ends.
      ["s-curve", [curve([0, 0], [5, 0], [5, 10], [10, 10])], [0, 0, 10, 10]],
      // Quadratic M0,0 Q2,4 4,0 (a perfect-arrows bow): peaks at y=2, half
      // way to its control.
      ["quadratic", [quadratic([0, 0], [2, 4], [4, 0])], [0, 0, 4, 2]],
    ];
  let ok = true;
  for (const [name, path, want] of cases) {
    const got = pathBounds(path);
    const pass =
      want === undefined
        ? isEmptyInfinity(got)
        : close(got.minX, want[0]) &&
          close(got.minY, want[1]) &&
          close(got.maxX, want[2]) &&
          close(got.maxY, want[3]);
    console.log(`  ${name}: ${pass ? "✓ PASSED" : "✗ FAILED"}`);
    if (!pass) console.log(`    got ${JSON.stringify(got)}, want ${want}`);
    ok = ok && pass;
  }
  // Densely sampled points of a curve stay inside, and touch, its box.
  const c = curve([0, 0], [-3, 6], [9, 8], [5, -2]);
  const box = pathBounds([c]);
  let lo: Point = [Infinity, Infinity];
  let hi: Point = [-Infinity, -Infinity];
  for (let i = 0; i <= 10000; i++) {
    const p = evaluateBezierAt(c, i / 10000);
    lo = [Math.min(lo[0], p[0]), Math.min(lo[1], p[1])];
    hi = [Math.max(hi[0], p[0]), Math.max(hi[1], p[1])];
  }
  const tight =
    Math.abs(lo[0] - box.minX) < 1e-6 &&
    Math.abs(lo[1] - box.minY) < 1e-6 &&
    Math.abs(hi[0] - box.maxX) < 1e-6 &&
    Math.abs(hi[1] - box.maxY) < 1e-6;
  console.log(`  sampled curve: ${tight ? "✓ PASSED" : "✗ FAILED"}`);
  ok = ok && tight;

  // A quadratic written as a cubic has a leading coefficient that is only
  // rounding noise; the naive root formula cancelled here and gave maxY 30.52.
  const q = pathBounds([
    quadratic([-958.99, -974.99], [546.81, 907.37], [137.91, -594.95]),
  ]);
  // Peak of the quadratic in y: t = (y0 - y1) / (y0 - 2·y1 + y2).
  const [y0, y1, y2] = [-974.99, 907.37, -594.95];
  const tq = (y0 - y1) / (y0 - 2 * y1 + y2);
  const peak = (1 - tq) ** 2 * y0 + 2 * (1 - tq) * tq * y1 + tq ** 2 * y2;
  const quadOk =
    Math.abs(q.maxY - peak) < 1e-6 && Math.abs(peak - 71.87) < 0.01;
  console.log(`  elevated quadratic: ${quadOk ? "✓ PASSED" : "✗ FAILED"}`);
  if (!quadOk) console.log(`    got maxY ${q.maxY}, want ${peak}`);
  ok = ok && quadOk;

  // Seeded random quadratics and cubics: the box matches dense sampling.
  let seed = 1166;
  const rand = () => {
    // mulberry32
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const randPoint = (): Point => [(rand() - 0.5) * 2000, (rand() - 0.5) * 2000];
  let outside = 0;
  let loose = 0;
  for (let i = 0; i < 10000; i++) {
    const c =
      i % 2 === 0
        ? quadratic(randPoint(), randPoint(), randPoint())
        : curve(randPoint(), randPoint(), randPoint(), randPoint());
    const b = pathBounds([c]);
    let lo: Point = [Infinity, Infinity];
    let hi: Point = [-Infinity, -Infinity];
    const n = 2000;
    for (let k = 0; k <= n; k++) {
      const p = evaluateBezierAt(c, k / n);
      lo = [Math.min(lo[0], p[0]), Math.min(lo[1], p[1])];
      hi = [Math.max(hi[0], p[0]), Math.max(hi[1], p[1])];
    }
    // Every sample is inside the box, and the box is no looser than the
    // sampling error: the curve is flat at an extreme, so a sample within
    // a few units of it along the curve is within far less than 0.01 of it.
    const gaps = [
      lo[0] - b.minX,
      lo[1] - b.minY,
      b.maxX - hi[0],
      b.maxY - hi[1],
    ];
    outside = Math.max(outside, ...gaps.map((g) => -g));
    loose = Math.max(loose, ...gaps);
  }
  const randOk = outside < 1e-9 && loose < 0.01;
  console.log(
    `  10k random curves vs sampling: ${randOk ? "✓ PASSED" : "✗ FAILED"} (outside ${outside}, loose ${loose})`
  );
  ok = ok && randOk;

  // A non-finite coordinate is an upstream bug: it throws.
  let threw = false;
  try {
    pathBounds([segment([0, 0], [NaN, 1])]);
  } catch {
    threw = true;
  }
  console.log(`  NaN throws: ${threw ? "✓ PASSED" : "✗ FAILED"}`);
  ok = ok && threw;
  console.log();
  return ok;
}

/**
 * A path drawn a segment at a time gives the path data and the box of the
 * path held as a list, and a long one is written whole.
 */
function testTraces(): boolean {
  console.log("Testing path traces...");
  let ok = true;
  const check = (name: string, cond: boolean) => {
    console.log(`  ${name}: ${cond ? "✓ PASSED" : "✗ FAILED"}`);
    ok = ok && cond;
  };
  // A gap before the last segment, and points that are equal but not shared.
  const list: Path = [
    segment([0, 0], [1, 2]),
    curve([1, 2], [2, 3], [3, 3], [4, 0.1]),
    segment([4, 0.1], [5, 5]),
    segment([6, 6], [7, -1]),
  ];
  const trace: PathTrace = (draw) => list.forEach(draw);
  const d = "M0,0 L1,2 C2,3 3,3 4,0.1 L5,5 M6,6 L7,-1";
  check("path data", pathToSVGPath(list) === d && pathToSVGPath(trace) === d);
  check(
    "path data through a map",
    pathToSVGPath(trace, ([x, y]) => [x + 1, -y]) ===
      pathToSVGPath(mapPathPoints(list, ([x, y]) => [x + 1, -y]))
  );
  check(
    "box",
    JSON.stringify(pathBounds(trace)) === JSON.stringify(pathBounds(list))
  );
  check(
    "back to a list",
    pathOfTrace(trace).every((seg, i) => seg === list[i])
  );
  check("an empty path draws nothing", pathToSVGPath(() => {}) === "");
  const n = 5000;
  const long = pathToSVGPath((draw) => {
    for (let i = 0; i < n; i++) draw(segment([i, 0.5], [i + 1, 0.5]));
  });
  check(
    "a long path",
    long ===
      "M0,0.5" + Array.from({ length: n }, (_, i) => ` L${i + 1},0.5`).join("")
  );
  console.log();
  return ok;
}

/**
 * Run all tests
 */
export function runTests() {
  console.log("Running adaptive resampling tests...\n");

  const results = [
    testLineSegmentsPolar(),
    testBezierCurvesPolar(),
    testMixedPaths(),
    testEdgeCases(),
    testPathBounds(),
    testTraces(),
    testFullRing(),
  ];

  const allPassed = results.every((r) => r);

  console.log();
  if (allPassed) {
    console.log("✓ All tests passed!");
  } else {
    console.log("✗ Some tests failed");
    console.log("\nSummary:");
    const testNames = [
      "Line segments under polar transform",
      "Bezier curves under polar transform",
      "Mixed paths (lines and beziers)",
      "Edge cases",
      "pathBounds",
      "Path traces",
      "Full ring",
    ];
    results.forEach((passed, i) => {
      console.log(`  ${passed ? "✓" : "✗"} ${testNames[i]}`);
    });
    console.log("\nTroubleshooting:");
    console.log(
      "  - If adaptive resampling uses more segments than uniform, check the subdivision criteria"
    );
    console.log(
      "  - If deviation is too high, try adjusting delta2 or maxDepth in adaptive-resampling.ts"
    );
    console.log(
      "  - If edge cases fail, check that empty/short paths are handled correctly"
    );
  }

  return allPassed;
}

// Run tests if this file is executed directly
if (import.meta.url.endsWith(process.argv[1]?.replace(/\\/g, "/") || "")) {
  const ok = runTests();
  process.exit(ok ? 0 : 1);
}
