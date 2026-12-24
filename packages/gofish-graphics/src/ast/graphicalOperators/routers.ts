/**
 * Curve registry — the path-shaping algorithms for the `line`/`ribbon`
 * mark (and any connector). The public `curve` option resolves (via
 * `resolveCurve`) to a *router*: a function that shapes the stroke between two
 * already-resolved endpoints (their bboxes). All of these are screen-space and
 * pure geometry of the resolved point sequence — the data-space cousin
 * (statistical smoothing: loess/regression) is a separate `derive` operator
 * (see issue #635), not a curve.
 *
 * Built-ins below are the *routing* curves (linear / bezier / orthogonal /
 * arc — the GoTree link styles, Li et al. CHI 2020 — plus perfect-arrows), each
 * pairwise, and the *sequence* curves (step, monotone, smooth,
 * catmullRom), which thread the whole point run (`sequenceCurve`). The set is
 * closed: the kinds of the Curve family in gofish-ir's STRATEGIES table.
 */
import { extent } from "d3-array";
import {
  type Path,
  type Point,
  type BezierCurve,
  type Points,
  type StepTrace,
  evenStep,
  segment,
  curve,
  quadratic,
} from "../../path";
import type { Dimensions } from "../dims";
import type { Curve } from "../../families/curve";
import type { CoordinateTransform } from "../coordinateTransforms/coord";
import { getBoxToBoxArrow } from "perfect-arrows";
import { Frontend } from "gofish-ir";
import { kindValue } from "../strategyKind";
import {
  SMOOTH_CURVES,
  catmullRomPath,
  centripetalKnots,
  stepPath,
  threadPath,
} from "../../spline";

/** Context handed to a router for one endpoint pair. */
export type RouteContext = {
  /** The axis the line runs along: 0 = x, 1 = y. Its `dir`, or else the axis
   *  its flow runs along, or else the one its points spread over more. It is
   *  one axis for the whole line, so a bezier leaves each point the way it
   *  arrived. */
  dir: 0 | 1;
  /** Active coordinate transform, for coordinate-aware routes. */
  coord?: CoordinateTransform;
  /** Free-form per-route options (e.g. `arcDirection`, perfect-arrows `bow`). */
  opts?: Record<string, any>;
};

/**
 * A router turns the resolved bboxes of two endpoints into a `Path` (a list of
 * line/bezier segments). It reads only resolved geometry, never data.
 */
export type Router = (
  b0: Dimensions,
  b1: Dimensions,
  ctx: RouteContext
) => Path;

/**
 * `curve` is the single screen-space path-shaping key on `line`/`ribbon` — it
 * holds both interpolating curves that thread the point sequence (linear,
 * bezier, step, monotone, smooth, catmullRom) and routing curves that shape the stroke between two
 * anchors (orthogonal, arc, perfectArrows). Its value is a `Curve`, made by a
 * call in the `Curve` family (`families/curve.ts`). A curve resolves to a
 * `Router`.
 */

/** The name of a curve value, or undefined when it is omitted. A bare kind
 *  (`Curve.monotone`) is read as its call. Anything that is not a
 *  Curve-family value (an unknown kind, an undeclared or out-of-bounds param)
 *  throws, naming `where` the option was written. */
export function curveName(
  given: Curve | undefined,
  where: string
): string | undefined {
  if (given === undefined) return undefined;
  const curve = kindValue(given);
  Frontend.checkStrategy("Curve", curve, where);
  return curve.kind;
}

/**
 * A sequence curve threads the *whole* run of points as one spline, rather
 * than routing each consecutive pair independently. `connect` builds these
 * from the full point sequence instead of the pairwise router loop.
 */
export type SequenceCurve = {
  /** Thread the run, as one step per interval between neighboring points.
   *  A step is one or more segments from the one point to the next, each
   *  with its share of the step's time (`Step`). The run's parameter is only
   *  passed when `takesKnots`. */
  thread: (points: Points, parameter: RunParameter) => StepTrace;
  /** Whether the curve is read over the run's parameter (so `connect` works
   *  one out), or is a shape on screen that ignores it. */
  takesKnots: boolean;
};

/** What a sequence curve knows of the parameter a run is read over. */
export type RunParameter = {
  /** The run's own parameter, one value per point, strictly ascending; or
   *  undefined when it has none. */
  knots?: ArrayLike<number>;
  /** The coordinate (0 = x, 1 = y) that draws the parameter itself, when one
   *  does: the x of a line chart over years, when the years are the
   *  parameter. Undefined when no coordinate does. */
  parameterAxis?: 0 | 1;
};

// TODO(#1101): user-defined strategies (a route of one's own) are designed
// in #1101, one extensibility model for the strategy families. Until then the
// curves are the built-ins below, and nothing outside this module adds one.

/** The pairwise routes, by curve kind. */
const routes = new Map<string, Router>();

/** The sequence curves, by curve kind: `connect` threads them over the whole
 *  run, which a router never sees. */
const sequenceCurves = new Map<string, SequenceCurve>();

/** The sequence curve registered under `name`, or undefined when `name` is a
 *  pairwise route (or nothing). */
export function sequenceCurve(
  name: string | undefined
): SequenceCurve | undefined {
  return name === undefined ? undefined : sequenceCurves.get(name);
}

/** The names of the registered sequence curves. */
export const sequenceCurveNames = (): string[] => [...sequenceCurves.keys()];

/** Resolve a `Curve` to its router fn + options: the params beside its
 *  `kind`. */
export function resolveCurve(curve: Curve): {
  router: Router;
  options: Record<string, any>;
} {
  const { kind, ...options } = curve;
  const router = routes.get(kind);
  if (router === undefined)
    throw new Error(
      `[gofish] Curve.${kind}() is not a pairwise route (${[...routes.keys()].join(", ")}).`
    );
  return { router, options };
}

// --- geometry helpers -------------------------------------------------------

const center = (b: Dimensions, axis: 0 | 1): number =>
  (b[axis].min! + b[axis].max!) / 2;

export const centerPoint = (b: Dimensions): Point => [
  center(b, 0),
  center(b, 1),
];

/** The axis the centers of `boxes` spread over more, so a link tracks the
 *  growth direction of a layout that names none (a gotree diagonal cascade,
 *  a tree under a coord). Ties take the vertical axis (y = 1), as a top-down
 *  tree does. */
export const widerAxis = (boxes: readonly Dimensions[]): 0 | 1 => {
  const spread = (axis: 0 | 1): number => {
    const [min, max] = extent(boxes, (b) => center(b, axis));
    return max! - min!;
  };
  return spread(0) > spread(1) ? 0 : 1;
};

/** Build a point from a main-axis and cross-axis coordinate. */
const byAxis = (dir: 0 | 1, mainVal: number, crossVal: number): Point => {
  const p: [number, number] = [0, 0];
  p[dir] = mainVal;
  p[1 - dir] = crossVal;
  return p;
};

/** The axis a bezier or an elbow runs along at its two ends. The curve names
 *  it (`bend: "x" | "y"`), asks for the one that separates the two points
 *  more ("auto"), or leaves it to the line's. */
const bendAxis = (
  b0: Dimensions,
  b1: Dimensions,
  { dir, opts }: RouteContext
): 0 | 1 =>
  opts?.bend === "x"
    ? 0
    : opts?.bend === "y"
      ? 1
      : opts?.bend === "auto"
        ? widerAxis([b0, b1])
        : dir;

// --- built-in routers -------------------------------------------------------

/** Straight center-to-center line (≡ the old `linear` center mode). */
const linearRouter: Router = (b0, b1) => [
  segment(centerPoint(b0), centerPoint(b1)),
];

/**
 * Cubic bezier with both control points at the midpoint of its axis
 * ({@link bendAxis}) — the
 * d3.linkVertical/linkHorizontal convention, and GoTree's `curve` link (`se`).
 * This is the correct center-mode bezier (the old inline center-mode bezier
 * degraded to a straight line).
 */
const bezierRouter: Router = (b0, b1, ctx) => {
  const c0 = centerPoint(b0);
  const c1 = centerPoint(b1);
  const axis = bendAxis(b0, b1, ctx);
  const mid = (c0[axis] + c1[axis]) / 2;
  const control1 = byAxis(axis, mid, c0[1 - axis]);
  const control2 = byAxis(axis, mid, c1[1 - axis]);
  return [curve(c0, control1, control2, c1)];
};

/**
 * Right-angle elbow — GoTree's `orthogonal` link (`ue`): `c0 → [turn, c0cross]
 * → [turn, c1cross] → c1`, as a plain polyline. `bend` is the axis it runs
 * along at its two ends, and it crosses on the other axis at `turn` on
 * `bend`: the midpoint (`"center"`, the default), or the start's or the
 * end's own coordinate (`"start"`, `"end"`; d3 `curveStepBefore` /
 * `curveStepAfter`), where the leg along `bend` at that end has no length
 * and is left out.
 */
const orthogonalRouter: Router = (b0, b1, ctx) => {
  const c0 = centerPoint(b0);
  const c1 = centerPoint(b1);
  const axis = bendAxis(b0, b1, ctx);
  switch (ctx.opts?.turn) {
    case "start": {
      const corner = byAxis(axis, c0[axis], c1[1 - axis]);
      return [segment(c0, corner), segment(corner, c1)];
    }
    case "end": {
      const corner = byAxis(axis, c1[axis], c0[1 - axis]);
      return [segment(c0, corner), segment(corner, c1)];
    }
    default: {
      const mid = (c0[axis] + c1[axis]) / 2;
      const bend0 = byAxis(axis, mid, c0[1 - axis]);
      const bend1 = byAxis(axis, mid, c1[1 - axis]);
      return [segment(c0, bend0), segment(bend0, bend1), segment(bend1, c1)];
    }
  }
};

/**
 * Cubic-bezier approximation of a circular arc from angle `a0` to `a1` about
 * center `M` with radius `r` (standard k = 4/3·tan(Δ/4) construction).
 */
const arcBezier = (
  M: Point,
  r: number,
  a0: number,
  a1: number
): BezierCurve => {
  const k = (4 / 3) * Math.tan((a1 - a0) / 4);
  const p0: Point = [M[0] + r * Math.cos(a0), M[1] + r * Math.sin(a0)];
  const p1: Point = [M[0] + r * Math.cos(a1), M[1] + r * Math.sin(a1)];
  const c1: Point = [
    p0[0] - k * r * Math.sin(a0),
    p0[1] + k * r * Math.cos(a0),
  ];
  const c2: Point = [
    p1[0] + k * r * Math.sin(a1),
    p1[1] - k * r * Math.cos(a1),
  ];
  return curve(p0, c1, c2, p1);
};

/**
 * Semicircular arc whose diameter is the chord between the two centers —
 * GoTree's `arccurve` link (`re`): center = midpoint, radius = half the chord,
 * so it passes through both endpoints. `direction` ("up"|"down") flips which
 * side it bulges. Split into two 90° beziers for accuracy.
 */
const arcRouter: Router = (b0, b1, { opts }) => {
  const c0 = centerPoint(b0);
  const c1 = centerPoint(b1);
  const M: Point = [(c0[0] + c1[0]) / 2, (c0[1] + c1[1]) / 2];
  const r = Math.hypot(c1[0] - c0[0], c1[1] - c0[1]) / 2;
  if (r < 1e-6) return [segment(c0, c1)];
  // Sweep ±π from c0 to c1 (antipodal on the circle). Sign picks the bulge side.
  const sign = opts?.direction === "down" ? -1 : 1;
  const a0 = Math.atan2(c0[1] - M[1], c0[0] - M[0]);
  const sweep = sign * Math.PI;
  const aMid = a0 + sweep / 2;
  const a1 = a0 + sweep;
  return [arcBezier(M, r, a0, aMid), arcBezier(M, r, aMid, a1)];
};

/**
 * Box-to-box arrow arc via the `perfect-arrows` library. Returns just the arc
 * path; an arrowhead, if wanted, is a separate decoration (the `arrow`
 * operator draws its own on this route).
 */
export const perfectArrowsRouter: Router = (b0, b1, { opts }) => {
  const [sx, sy, cx, cy, ex, ey] = getBoxToBoxArrow(
    b0[0].min!,
    b0[1].min!,
    b0[0].size!,
    b0[1].size!,
    b1[0].min!,
    b1[1].min!,
    b1[0].size!,
    b1[1].size!,
    opts
  );
  // perfect-arrows returns a quadratic arc (start, control, end).
  return [quadratic([sx, sy], [cx, cy], [ex, ey])];
};

routes.set("linear", linearRouter);
routes.set("bezier", bezierRouter);
routes.set("orthogonal", orthogonalRouter);
routes.set("arc", arcRouter);
routes.set("perfectArrows", perfectArrowsRouter);

/** The points of a run in a list, for a curve that works out its knots from
 *  where they are on screen. */
const pointsOf = (points: Points): Point[] =>
  Array.from({ length: points.length }, (_, i) => points.at(i)!);

// The data-space curves are read over the run's parameter. A smooth one
// threads a run with none with centripetal knots. `step` holds every
// coordinate but the one that draws the parameter, which a run with no
// parameter of its own has none of. The Catmull-Rom is a shape on screen: its
// knots are always centripetal.
sequenceCurves.set("step", {
  thread: (points, { parameterAxis }) => stepPath(points, parameterAxis),
  takesKnots: true,
});
for (const smooth of SMOOTH_CURVES) {
  sequenceCurves.set(smooth, {
    thread: (points, { knots }) =>
      threadPath(points, knots ?? centripetalKnots(pointsOf(points)), smooth),
    takesKnots: true,
  });
}
sequenceCurves.set("catmullRom", {
  thread: (points) => {
    const drawn = catmullRomPath(pointsOf(points));
    return (draw) => drawn.forEach((seg) => draw(evenStep([seg])));
  },
  takesKnots: false,
});
