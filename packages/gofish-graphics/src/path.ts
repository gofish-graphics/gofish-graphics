import { DisplayList } from "gofish-ir";
import { CoordinateTransform } from "./ast/coordinateTransforms/coord";
import { lerp } from "./util";
import { adaptiveResamplePath } from "./adaptive-resampling";
import type { BoundingBox } from "./util/bbox";

export const lerpPoint = (point1: Point, point2: Point, t: number): Point => {
  return [lerp(point1[0], point2[0], t), lerp(point1[1], point2[1], t)];
};

export type Point = [number, number];

/** Whether two points are the same, allowing for rounding. */
export const samePoint = (p: Point, q: Point): boolean =>
  Math.abs(p[0] - q[0]) < 1e-9 && Math.abs(p[1] - q[1]) < 1e-9;
export type LineSegment = {
  type: "line";
  points: [Point, Point];
};

export const segment = (point1: Point, point2: Point): LineSegment => ({
  type: "line",
  points: [point1, point2],
});

export type BezierCurve = {
  type: "bezier";
  start: Point;
  control1: Point;
  control2: Point;
  end: Point;
};

export const curve = (
  start: Point,
  control1: Point,
  control2: Point,
  end: Point
): BezierCurve => ({
  type: "bezier",
  start,
  control1,
  control2,
  end,
});

/** A quadratic bezier (SVG `Q`), written as the cubic that draws the same
 *  curve: each cubic control sits 2/3 of the way from its end to `control`. */
export const quadratic = (
  start: Point,
  control: Point,
  end: Point
): BezierCurve =>
  curve(
    start,
    lerpPoint(start, control, 2 / 3),
    lerpPoint(end, control, 2 / 3),
    end
  );

export type PathSegment = LineSegment | BezierCurve;

export type Path = PathSegment[];

/**
 * One step of a threaded run: the segments drawn from one point to the next,
 * and how the step's time is shared out among them. `spans[j]` is the share
 * of the step's time segment `j` takes, a fraction of the step, and the
 * shares add up to 1. Inside a segment with a nonzero share, time moves
 * linearly with the segment's own parameter. A segment with a share of 0 is
 * an instant: it is drawn all at once, at the moment the shares before it add
 * up to (`windowPath` in `timeWindow.ts`).
 */
export type Step = { segments: PathSegment[]; spans: number[] };

/** A step whose segments split its time evenly. */
export const evenStep = (segments: PathSegment[]): Step => ({
  segments,
  spans: segments.map(() => 1 / segments.length),
});

/** A segment traversed from its end to its start: the same points. */
export const reverseSegment = (seg: PathSegment): PathSegment =>
  seg.type === "line"
    ? segment(seg.points[1], seg.points[0])
    : curve(seg.end, seg.control2, seg.control1, seg.start);

/** A path traversed from its end to its start: the same points. */
export const reversePath = (path: Path): Path =>
  path.map(reverseSegment).reverse();

/** A segment with every point (and control point) mapped through `f`. */
const mapSegmentPoints = (
  seg: PathSegment,
  f: (p: Point) => Point
): PathSegment =>
  seg.type === "line"
    ? segment(f(seg.points[0]), f(seg.points[1]))
    : curve(f(seg.start), f(seg.control1), f(seg.control2), f(seg.end));

/** A path with every point (and control point) mapped through `f`. */
export const mapPathPoints = (path: Path, f: (p: Point) => Point): Path =>
  path.map((seg) => mapSegmentPoints(seg, f));

/** A path drawn one segment at a time: it hands `draw` its segments in
 *  order. A path of a million segments is then never held as one, when its
 *  reader takes each segment as it comes ({@link pathToSVGPath}). */
export type PathTrace = (draw: (seg: PathSegment) => void) => void;

/** The segments a trace draws, as one path; a path is itself. */
export const pathOfTrace = (path: Path | PathTrace): Path => {
  if (typeof path !== "function") return path;
  const out: Path = [];
  path((seg) => out.push(seg));
  return out;
};

/** The steps of a threaded run, handed to `draw` one at a time, as a
 *  {@link PathTrace} hands on segments. */
export type StepTrace = (draw: (step: Step) => void) => void;

/** The steps a trace draws, in a list. */
export const stepsOfTrace = (trace: StepTrace): Step[] => {
  const out: Step[] = [];
  trace((step) => out.push(step));
  return out;
};

/** The path a run's steps draw. */
export const pathOfSteps =
  (steps: StepTrace): PathTrace =>
  (draw) =>
    steps(({ segments }) => segments.forEach(draw));

/** The points of a run: a list of them, or anything read as one. */
export type Points = {
  readonly length: number;
  at(i: number): Point | undefined;
};

/** The parameters in (0, 1) where one coordinate of a cubic bezier turns
 *  around: the roots of that coordinate's derivative, a quadratic in t. */
const cubicTurns = (p0: number, p1: number, p2: number, p3: number) => {
  // B'(t)/3 = a·t² + b·t + c
  const a = -p0 + 3 * p1 - 3 * p2 + p3;
  const b = 2 * (p0 - 2 * p1 + p2);
  const c = p1 - p0;
  // `a` counts as zero when it is tiny next to the other coefficients: a
  // quadratic written as a cubic (`quadratic`) has `a` = 0 up to rounding.
  const tol = 1e-9 * Math.max(Math.abs(b), Math.abs(c));
  const roots: number[] = [];
  if (Math.abs(a) <= tol) {
    if (Math.abs(b) > tol) roots.push(-c / b);
  } else {
    const disc = b * b - 4 * a * c;
    if (disc >= 0) {
      // (-b ± √disc)/(2a) loses the smaller root to cancellation when 4ac is
      // small next to b². Take the root whose terms add, q/a, and get the
      // other from the product of the roots, c/a.
      const q = -(b + (b < 0 ? -1 : 1) * Math.sqrt(disc)) / 2;
      roots.push(q / a);
      if (q !== 0) roots.push(c / q);
    }
  }
  return roots.filter((t) => t > 0 && t < 1);
};

/** One coordinate of a cubic bezier at `t`, from its control values. */
export const cubicAt = (
  p0: number,
  p1: number,
  p2: number,
  p3: number,
  t: number
) => {
  const u = 1 - t;
  return (
    u * u * u * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t * p3
  );
};

/**
 * The exact box around the points a path draws (`empty()` for an empty path).
 * A line is bounded by its ends. A cubic is bounded by its ends and by its
 * points where a coordinate's derivative is zero, so the box is tight even
 * when the control points stick out past the curve (an arc's controls do).
 * A segment with a coordinate that is not a finite number throws: it comes
 * from a bad position upstream, and dropping it would hide that.
 */
export const pathBounds = (path: Path | PathTrace): BoundingBox => {
  const lo: Point = [Infinity, Infinity];
  const hi: Point = [-Infinity, -Infinity];
  const add = (axis: 0 | 1, v: number) => {
    if (v < lo[axis]) lo[axis] = v;
    if (v > hi[axis]) hi[axis] = v;
  };
  const bound = (seg: PathSegment) => {
    const points =
      seg.type === "line"
        ? seg.points
        : [seg.start, seg.control1, seg.control2, seg.end];
    if (!points.every((p) => Number.isFinite(p[0]) && Number.isFinite(p[1]))) {
      throw new Error(
        `[gofish] pathBounds: a ${seg.type} segment has a coordinate that ` +
          `is not a finite number: ${points.map(([x, y]) => `(${x}, ${y})`).join(" ")}. A position ` +
          `upstream is NaN or infinite.`
      );
    }
    if (seg.type === "line") {
      for (const p of seg.points) {
        add(0, p[0]);
        add(1, p[1]);
      }
      return;
    }
    const { start, control1, control2, end } = seg;
    for (const axis of [0, 1] as const) {
      const [p0, p1, p2, p3] = [
        start[axis],
        control1[axis],
        control2[axis],
        end[axis],
      ];
      add(axis, p0);
      add(axis, p3);
      for (const t of cubicTurns(p0, p1, p2, p3)) {
        add(axis, cubicAt(p0, p1, p2, p3, t));
      }
    }
  };
  if (typeof path === "function") path(bound);
  else path.forEach(bound);
  return { minX: lo[0], maxX: hi[0], minY: lo[1], maxY: hi[1] };
};

/** How many parts of path data are joined at a time (as `polylineData` in
 *  gofish-ir joins them). */
const JOINED = 4096;

/**
 * `path` as it is drawn, with every point mapped through `f`: its points, as
 * x, y pairs, when it is one unbroken run of straight segments, else its path
 * data. A chart's largest paths are lines of many points, which a painter
 * reads as numbers.
 *
 * An empty path draws nothing, which is no points (a line cut to a window it
 * does not reach is one: see `windowPath` in `timeWindow.ts`). A segment that
 * does not start where the one before it ended starts a new piece (a path cut
 * at a space's horizon or frame has gaps: `cut.ts`).
 */
export const drawnPath = (
  path: Path | PathTrace,
  f: (p: Point) => Point = (p) => p
): Float64Array | string => {
  // The points so far, while the path is one straight run.
  let run: Float64Array | undefined = new Float64Array(
    typeof path === "function" ? 64 : 2 * path.length + 2
  );
  let n = 0;
  const addPoint = (run: Float64Array, [x, y]: Point): Float64Array => {
    let to = run;
    if (n + 2 > run.length) {
      to = new Float64Array(2 * run.length);
      to.set(run);
    }
    to[n++] = x;
    to[n++] = y;
    return to;
  };
  // Its path data, once it is not.
  const joined: string[] = [];
  let parts: (string | number)[] = [];
  const write = () => {
    if (run !== undefined)
      joined.push(DisplayList.polylineData(run.subarray(0, n)));
    run = undefined;
  };
  let last: { drawn: Point; at: Point } | undefined;
  const draw = (seg: PathSegment) => {
    const line = seg.type === "line";
    // A segment that starts at the very point the last one ended at is not
    // a new piece, and its start need not be mapped again.
    const drawn = line ? seg.points[0] : seg.start;
    if (last === undefined || drawn !== last.drawn) {
      const start = f(drawn);
      if (last === undefined) run = addPoint(run!, start);
      else if (!samePoint(start, last.at)) {
        write();
        parts.push(" M", start[0], ",", start[1]);
      }
    }
    if (!line) {
      write();
      const [c1, c2] = [f(seg.control1), f(seg.control2)];
      parts.push(" C", c1[0], ",", c1[1], " ", c2[0], ",", c2[1], " ");
    } else if (run === undefined) parts.push(" L");
    const end = line ? seg.points[1] : seg.end;
    const at = f(end);
    if (run !== undefined) run = addPoint(run, at);
    else parts.push(at[0], ",", at[1]);
    last = { drawn: end, at };
    if (parts.length > JOINED) {
      joined.push(parts.join(""));
      parts = [];
    }
  };
  if (typeof path === "function") path(draw);
  else path.forEach(draw);
  if (run !== undefined) return run.slice(0, n);
  joined.push(parts.join(""));
  return joined.join("");
};

/** The path data of `path`, with every point mapped through `f`. */
export const pathToSVGPath = (
  path: Path | PathTrace,
  f?: (p: Point) => Point
): string => {
  const drawn = drawnPath(path, f);
  return typeof drawn === "string" ? drawn : DisplayList.polylineData(drawn);
};

export const transformPath = (
  path: Path,
  space: CoordinateTransform,
  options?: { resample?: boolean }
): Path => {
  if (options?.resample) {
    // Use adaptive resampling which transforms as it resamples
    return adaptiveResamplePath(path, space);
  }

  // Default behavior: direct transformation without resampling
  return mapPathPoints(path, (p) => space.transform(p));
};

const subdivideSegment = (
  lineSegment: LineSegment,
  n: number
): LineSegment[] => {
  const points: Point[] = [];
  for (let i = 0; i <= n; i++) {
    points.push(lerpPoint(lineSegment.points[0], lineSegment.points[1], i / n));
  }

  /* create a segment for each pair of points */
  const segments = [];
  for (let i = 0; i < points.length - 1; i++) {
    segments.push(segment(points[i], points[i + 1]));
  }

  return segments;
};

export const subdivideCurve1 = (
  c: BezierCurve,
  t: number = 0.5
): [BezierCurve, BezierCurve] => {
  // Apply de Casteljau's algorithm to find points on the curve

  // First level of interpolation
  const p01 = lerpPoint(c.start, c.control1, t);
  const p12 = lerpPoint(c.control1, c.control2, t);
  const p23 = lerpPoint(c.control2, c.end, t);

  // Second level of interpolation
  const p012 = lerpPoint(p01, p12, t);
  const p123 = lerpPoint(p12, p23, t);

  // Final interpolation point - this is the point on the curve at parameter t
  const splitPoint = lerpPoint(p012, p123, t);

  // Form the two new curves
  const leftCurve: BezierCurve = curve(c.start, p01, p012, splitPoint);
  const rightCurve: BezierCurve = curve(splitPoint, p123, p23, c.end);

  return [leftCurve, rightCurve];
};

const subdivideCurve = (
  curve: BezierCurve,
  numSegments: number
): BezierCurve[] => {
  if (numSegments <= 0) {
    throw new Error("Number of segments must be positive");
  }

  if (numSegments === 1) {
    return [curve];
  }

  const segments: BezierCurve[] = [];
  let currentCurve = curve;
  const step = 1 / numSegments;

  for (let i = 0; i < numSegments - 1; i++) {
    // Calculate parameter for this subdivision
    const t = step / (1 - i * step);

    // Subdivide the current curve
    const [leftCurve, rightCurve] = subdivideCurve1(currentCurve, t);

    // Add the left segment to our result
    segments.push(leftCurve);

    // Continue with the right segment
    currentCurve = rightCurve;
  }

  // Add the final segment
  segments.push(currentCurve);

  return segments;
};

export const subdividePath = (path: Path, n: number): Path => {
  const segments: PathSegment[] = [];
  for (const segment of path) {
    if (segment.type === "line") {
      segments.push(...subdivideSegment(segment, n));
    } else {
      segments.push(...subdivideCurve(segment, n));
    }
  }

  return segments;
};

/* TODO: probably want catmull-rom as well... */
export const path = (
  points: Point[],
  {
    subdivision = 0,
    closed = false,
    interpolation = "linear",
  }: {
    subdivision?: number;
    closed?: boolean;
    interpolation?: "linear" | "bezierX" | "bezierY";
  }
): Path => {
  let segments: PathSegment[] = [];
  if (closed === true) {
    points.push(points[0]);
  }
  if (interpolation === "linear") {
    for (let i = 0; i < points.length - 1; i++) {
      segments.push(segment(points[i], points[i + 1]));
    }
  } else {
    for (let i = 0; i < points.length - 1; i++) {
      const control1: Point =
        interpolation === "bezierX"
          ? [(points[i][0] + points[i + 1][0]) / 2, points[i][1]]
          : [points[i][0], (points[i][1] + points[i + 1][1]) / 2];
      const control2: Point =
        interpolation === "bezierX"
          ? [(points[i][0] + points[i + 1][0]) / 2, points[i + 1][1]]
          : [points[i + 1][0], (points[i][1] + points[i + 1][1]) / 2];
      segments.push(
        ...subdivideCurve(
          curve(points[i], control1, control2, points[i + 1]),
          subdivision
        )
      );
    }
  }
  return subdivision > 0 ? subdividePath(segments, subdivision) : segments;
};
