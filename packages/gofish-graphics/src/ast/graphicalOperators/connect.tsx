import {
  type Path,
  type PathTrace,
  type Point,
  type Points,
  type Step,
  type StepTrace,
  evenStep,
  reversePath,
  samePoint,
  mapPathPoints,
  pathBounds,
  pathOfSteps,
  pathOfTrace,
  stepsOfTrace,
  transformPath,
} from "../../path";
import { GoFishAST } from "../_ast";
import type { BlendMode } from "../blendMode";
import { projectBy, type SplitBy } from "../datumProjection";
import { sameUnit } from "../measure";
import {
  GoFishNode,
  defaultGeometry,
  outlineOverhang,
  type ToPixel,
} from "../_node";
import { outlinePaint, pathOutline } from "../geometry";
import { shapeColor, resolvePaint, type PaintValue } from "../paint";
import type { DisplayList } from "gofish-ir";
import {
  lowerStyle,
  pathItem,
  pathToPixelSVG,
  roleFor,
} from "../displayList/lowerHelpers";
import { Dimensions, elaborateDirection, FancyDirection, Size } from "../dims";
import {
  type BoundingBox,
  bbox,
  empty,
  isEmptyInfinity,
  union,
} from "../../util/bbox";
import { linear } from "../coordinateTransforms/linear";
import { MaybeValue } from "../data";
import { Domain, axisScale } from "../domain";
import {
  UNDEFINED,
  UnderlyingSpace,
  isPositioningSpace,
  originIs,
} from "../underlyingSpace";
import { createNodeOperator } from "../withGoFish";
import {
  resolveCurve,
  sequenceCurve,
  sequenceCurveNames,
  curveName,
  type RunParameter,
} from "./routers";
import {
  bezier,
  linear as linearCurve,
  monotone,
  type Curve,
} from "../../families/curve";
import { GoFishRef } from "../_ref";
import { targetOf } from "../constraints/relationalPaint";
import { readLive } from "../../interaction/live";
import { setLiveSlots } from "../../interaction/liveSlots";
import {
  historyOf,
  keyframeOf,
  lifetimeOf,
  lifetimeRule,
  unrollOrder,
  windowPath,
  type Keyframe,
  type SequenceWindow,
} from "../../timeWindow";
import { maxOf, minOf } from "../../util/arrays";

// Per-axis bbox anchor. A literal number is the raw fraction in [0, 1]; the
// keywords map to {start: 0, middle: 0.5, end: 1}, in the connector's axis
// order (see `axisDirection.ts`): on a y that grows upward `start` is the
// bottom, on one that reads top-down it is the top.
export type AnchorAlignment = "start" | "middle" | "end";
export type AnchorAxis = number | AnchorAlignment;
// One of:
//   - a single keyword applied to both axes  (`"middle"` ≡ `[0.5, 0.5]`)
//   - a per-axis tuple                       (`["start", "middle"]`)
//   - an axis-keyed object                   (`{ x: "start", y: 0.5 }`)
// In the object form, omitted axes default to `"middle"` (0.5).
export type AnchorSpec =
  | AnchorAlignment
  | [AnchorAxis, AnchorAxis]
  | { x?: AnchorAxis; y?: AnchorAxis };

const resolveAnchorAxis = (a: AnchorAxis): number =>
  typeof a === "number" ? a : a === "start" ? 0 : a === "middle" ? 0.5 : 1;

const resolveAnchor = (a: AnchorSpec): [number, number] => {
  if (typeof a === "string") {
    const v = resolveAnchorAxis(a);
    return [v, v];
  }
  if (Array.isArray(a)) {
    return [resolveAnchorAxis(a[0]), resolveAnchorAxis(a[1])];
  }
  return [
    a.x !== undefined ? resolveAnchorAxis(a.x) : 0.5,
    a.y !== undefined ? resolveAnchorAxis(a.y) : 0.5,
  ];
};

/**
 * The keyframes a connector's operands are part of, when every operand is
 * part of a keyframe of ONE `time.sequence` (the record the sequence leaves on
 * its keyframe groups, see `src/timeWindow.ts`). Undefined otherwise, and the
 * connector is drawn whole, as any connector is.
 */
function sequenceKeyframes(
  children: readonly GoFishAST[]
): Keyframe[] | undefined {
  // The first operand decides whether there is anything to find, so a chart
  // with no sequence walks up from one operand, not from every one.
  const first =
    children.length === 0 ? undefined : keyframeOf(targetOf(children[0]));
  if (first === undefined) return undefined;
  const found: Keyframe[] = [first];
  for (let i = 1; i < children.length; i++) {
    const keyframe = keyframeOf(targetOf(children[i]));
    if (keyframe?.sequence !== first.sequence) return undefined;
    found.push(keyframe);
  }
  return found;
}

/** Whether `node` sits under a `time.history`. */
function underHistory(node: GoFishNode): boolean {
  for (let n = node.parent; n !== undefined; n = n.parent) {
    if (historyOf(n) !== undefined) return true;
  }
  return false;
}

/** A line threaded through a sequence's keyframes: each knot's time, in time
 *  order, the step of the path from each knot to the next, drawn forward in
 *  time, the sequence whose window it is drawn over, and the lifetime of the
 *  marks it connects, which picks the window. */
type TimeRun = {
  knots: number[];
  pieces: Step[];
  sequence: SequenceWindow;
  last: number;
};

/** Where `values` first stops moving the way its first step goes: the index
 *  of the first value that does not go on up (or down) from the one before
 *  it, or -1 when every value does. The one check that a run moves one way. */
function firstStepBack(values: ArrayLike<number>): number {
  const sign = Math.sign(values[1] - values[0]);
  for (let i = 1; i < values.length; i++) {
    if (!(sign * values[i] > sign * values[i - 1])) return i;
  }
  return -1;
}

/**
 * A candidate parameter of a run, as the knots of its curve: one value per
 * operand in path order, which is a parameter of the run when every value is a
 * finite number and the values move strictly one way along it. A run that
 * moves backward in its parameter is the same curve with the parameter negated
 * (the monotone cubic is affine-invariant; see `monotoneSlopes`). Undefined
 * when the values are not a parameter of the run, including when two of them
 * are equal.
 */
function runKnots(
  values: ArrayLike<unknown> | undefined
): Float64Array | undefined {
  if (values === undefined || values.length < 2) return undefined;
  const numbers = new Float64Array(values.length);
  for (let i = 0; i < numbers.length; i++) {
    const v = values[i];
    if (typeof v !== "number" || !Number.isFinite(v)) return undefined;
    numbers[i] = v;
  }
  if (firstStepBack(numbers) >= 0) return undefined;
  if (numbers[1] < numbers[0])
    for (let i = 0; i < numbers.length; i++) numbers[i] = -numbers[i];
  return numbers;
}

/** The points whose coordinates are the columns `xs` and `ys`. */
const pointsAt = (xs: Float64Array, ys: Float64Array): Points => ({
  length: xs.length,
  at: (i) => [xs[i], ys[i]],
});

/** A connector's box as its intrinsic dims; an empty box (nothing to
 *  connect) is zero-sized at the origin. */
const boxDims = (box: BoundingBox): Size<{ min: number; size: number }> =>
  isEmptyInfinity(box)
    ? [
        { min: 0, size: 0 },
        { min: 0, size: 0 },
      ]
    : [
        { min: box.minX, size: box.maxX - box.minX },
        { min: box.minY, size: box.maxY - box.minY },
      ];

/** `operands` with every run of refs that are all the rows of one node, in
 *  their order, as the one ref to the node, which the connector reads by its
 *  rows (`GoFishNode.rowCount`): a child for each point of a long line would
 *  be a node for each. */
const joinRows = (operands: GoFishAST[]): GoFishAST[] => {
  const joined: GoFishAST[] = [];
  for (let i = 0; i < operands.length; ) {
    const first = operands[i];
    const node = first instanceof GoFishRef ? first.targetNode : undefined;
    const rows = node?.rowCount ?? 1;
    const isRow = (ref: GoFishAST | undefined, row: number) =>
      ref instanceof GoFishRef && ref.targetNode === node && ref._row === row;
    let row = 0;
    while (row < rows && isRow(operands[i + row], row)) row++;
    if (row === rows && rows > 1) {
      joined.push(new GoFishRef({ node }));
      i += rows;
    } else joined.push(operands[i++]);
  }
  return joined;
};

export const connect = createNodeOperator(
  (
    {
      direction,
      fill,
      curve,
      stroke,
      strokeWidth,
      strokeDasharray,
      opacity,
      mode = "edge",
      blendMode,
      source,
      target,
      along,
      parameterAxis,
    }: {
      // Optional in anchor mode (source/target), where it is ignored.
      direction?: FancyDirection;
      fill?: PaintValue;
      // The single screen-space path-shaping key: a call in the Curve family
      // (`Curve.linear()`, `Curve.bezier()`, `Curve.orthogonal()`,
      // `Curve.arc({ direction })`, `Curve.perfectArrows({ bow })`, …).
      // Center ("line") mode resolves it through the curve registry; edge
      // ("ribbon") mode only honors `linear` (linear band) vs `bezier`
      // (S-curve band). Omitted, it is chosen below.
      curve?: Curve;
      stroke?: PaintValue;
      strokeWidth?: number;
      strokeDasharray?: string;
      opacity?: number;
      mode?: "edge" | "center";
      blendMode?: BlendMode;
      // Per-endpoint anchor on each child's bbox. Accepts a per-axis tuple
      // `[fx, fy]` of numbers (`min + f * size`) or alignment keywords
      // (`start | middle | end` → `0 | 0.5 | 1`), with a single keyword as
      // shorthand for both axes (e.g. `"middle"` ≡ `[0.5, 0.5]`).
      //
      // When either is given, the connector runs straight between the
      // anchored points of each consecutive child pair, ignoring
      // `direction`/`mode`. If both are given, the line runs directly between
      // them. If only one is given, the other endpoint is the specified
      // point clamped onto the opposite bbox per axis (Bluefish `Line`
      // behavior) — yielding an axis-aligned line when the point lies within
      // that box on one axis.
      source?: AnchorSpec;
      target?: AnchorSpec;
      // The connection variable: the key of the flow tier the connector
      // threads (`along: "year"` names years). A smooth run reads each
      // operand's value of it as its knots (see `runKnots`), and only then.
      along?: SplitBy;
      // The axis that draws the connection variable itself, when one does:
      // the flow tier the connector threads places its groups on that axis
      // by the same field it groups them by (a line chart over years). Worked
      // out with the flow (`applyDefaultRelational`); a `step` curve reads it.
      parameterAxis?: "x" | "y";
    },
    operands: GoFishAST[]
  ) => {
    const children = joinRows(operands);
    const drawnAxis: 0 | 1 | undefined =
      parameterAxis === undefined ? undefined : parameterAxis === "x" ? 0 : 1;
    const resolvedSource =
      source !== undefined ? resolveAnchor(source) : undefined;
    const resolvedTarget =
      target !== undefined ? resolveAnchor(target) : undefined;
    const dir = elaborateDirection(direction ?? 0);
    // A curve that is not a Curve-family object fails here, where the
    // connector is made.
    curveName(curve, "line/ribbon({ curve })");
    // What it draws: a closed band per run for a ribbon (edge mode), and an
    // open path per run for a line (center mode, or a connector between two
    // anchors).
    const closed =
      mode !== "center" &&
      resolvedSource === undefined &&
      resolvedTarget === undefined;
    // How it paints its paths, from its fill color (its first child's when
    // it sets none) and its stroke color: a ribbon is filled, a line never,
    // and either is stroked with its stroke, or its fill when it sets none.
    // `lower` reads it with the colors resolved, `geometry` as given.
    const paintOf = <C,>(color: C | undefined, strokeColor: C | undefined) => ({
      fill: mode === "center" ? "none" : (color ?? "none"),
      stroke: strokeColor ?? color ?? "black",
      strokeWidth: strokeWidth ?? 0,
    });

    /** The mark it borrows its color from when it sets none: its first
     *  operand. The color is drawn in that mark's scale. */
    const lender = (): GoFishNode | undefined => {
      const [first] = node.children;
      return first === undefined ? undefined : targetOf(first);
    };
    const node: GoFishNode = new GoFishNode(
      {
        type: "connect",
        // Labeled by its outline: a line at its end, a band inside itself.
        labelPlacement: "outline",
        // The color it lends, and its paints, whose data values the color
        // pass binds to their scales (`GoFishNode.resolveColorScale`). By
        // the time Connect sees them, field-valued paints have already been
        // resolved to `Value`s by `resolveGroupFill` (chart.ts), so
        // `isValue` distinguishes data-driven from a literal color.
        color: shapeColor(fill, stroke),
        paints: [fill, stroke],
        // Its outline is drawn in the stroke, or else in its fill color
        // (`lower`).
        strokeOverhang: outlineOverhang(stroke ?? fill ?? "black", strokeWidth),
        resolveUnderlyingSpace: (
          children: Size<UnderlyingSpace>[],
          _childNodes: readonly GoFishAST[]
        ) => {
          return [UNDEFINED, UNDEFINED];
        },
        layout: (size, scales, children, node) => {
          // The color it borrows when it sets none: its first operand's,
          // drawn in the scale of the node it is borrowed from (`lender`).
          const defaultColor = children[0]?.color ?? "black";

          // The points the connector goes through: one for each row its
          // operands hold (`GoFishNode.rowCount`), in order. `operandAt[i]`
          // is the operand point `i` is a row of, and `rowAt[i]` that row.
          const operandAt: GoFishAST[] = [];
          const rowAt: number[] = [];
          for (const child of children) {
            const rows = child.rowCount;
            for (let row = 0; row < rows; row++) {
              operandAt.push(child);
              rowAt.push(row);
            }
          }

          const hasAnchors =
            resolvedSource !== undefined || resolvedTarget !== undefined;

          // A connector over a `time.sequence`'s keyframes is read in time as
          // well as in space, by the lifetime of the marks it connects (see
          // `src/timeWindow.ts`). Operands all inside ONE keyframe: the
          // connector is part of that keyframe's picture, so it shows while
          // its operands do, and is not cut. Operands in DIFFERENT keyframes:
          // it threads the time tier, so it draws only the stretch of its run
          // inside its operands' window, cut by data time at paint (see
          // `lower`). With no `time.history` over the operands that window is
          // the playhead alone, and the line draws nothing. Which case it is
          // comes from the keyframes themselves, not from the field names in
          // the spec.
          const keyframes = sequenceKeyframes(operandAt);
          const threadsTime =
            keyframes !== undefined &&
            keyframes.some((k) => k.t !== keyframes[0].t);
          // The lifetime the connector is read by is the union of its
          // operands' (`lifetimeOf`), as a mark's is the union of its parts'.
          const last =
            keyframes === undefined
              ? undefined
              : maxOf(children.map((c) => lifetimeOf(c as any)));
          if (keyframes !== undefined && !threadsTime) {
            node.INTERNAL_visibleWhile(
              keyframes[0].sequence,
              lifetimeRule(keyframes[0], last!)
            );
          }
          if (threadsTime && underHistory(node)) {
            throw new Error(
              `[gofish] time.history([line(...)]): a line threaded through ` +
                `the keyframes of a time.sequence is drawn over the window of ` +
                `the marks it connects, so a time.history around the line ` +
                `itself has nothing to set. Put the time.history around the ` +
                `keyframe marks (or in the flow) instead.`
            );
          }
          if (threadsTime && (mode !== "center" || hasAnchors)) {
            throw new Error(
              `[gofish] ${mode === "center" ? "line" : "ribbon"}(): this ` +
                `connector threads the keyframes of a time.sequence, so it ` +
                `is drawn only over the stretch of time the sequence shows, ` +
                `cut at the exact point in data time. That cut is built for ` +
                `a line through the keyframes' centers; ` +
                (mode === "center"
                  ? "a line pinned to `source`/`target` anchors"
                  : "a ribbon's band") +
                ` is not built yet.`
            );
          }

          if (mode === "edge" && !hasAnchors) {
            for (const child of children) {
              // toggle embedding on the direction axis
              (child as GoFishAST).embed(direction ?? 0);
            }
          }

          // A line threading a sequence's keyframes is cut by data time, so
          // it has to move through the keyframes one way in time. Forward or
          // backward are both fine: backward is the same path, and it is
          // built forward, from the keyframe earliest in time. It is built on
          // its run laid out along the time axis (`unrollOrder`): the run
          // itself, or on a cyclic axis the run repeated a cycle before and
          // after, which joins the last keyframe to the first across the
          // seam. The same mark stands at each of its copies: `order[j]` is the
          // point the path's `j`-th point is, and without an order they are
          // the points as they come.
          let order: readonly number[] | undefined;
          let timeKnots: number[] | undefined;
          if (threadsTime) {
            const times = keyframes!.map((k) => k.t);
            const back = firstStepBack(times);
            if (back >= 0) {
              throw new Error(
                `[gofish] line(): this line threads the keyframes of a ` +
                  `time.sequence, so each of its points is a moment in time, ` +
                  `and it goes from ${times[back - 1]} to ${times[back]}: ` +
                  `back and forth in time, or twice through one keyframe. A ` +
                  `line drawn in over time has to move through the keyframes ` +
                  `one way. If each keyframe holds several marks, split the ` +
                  `line so each run has one mark per keyframe (for example, ` +
                  `add \`by\` to the operator that places the marks).`
              );
            }
            const unrolled = unrollOrder(times, keyframes![0].sequence.cycle());
            order = unrolled.operand;
            timeKnots = unrolled.knots;
          }

          // Forward σ (size slope) but not the anchored map: connect places
          // endpoints by their own bboxes, not by data position. Each operand
          // is laid out once, however many points of the run it stands at.
          // The boxes are kept as columns: each point's least and greatest
          // place and its size, on x and then on y.
          const boxes = new Float64Array(6 * operandAt.length);
          let filled = 0;
          for (const child of children) {
            const placed = child.layout(size, [
              axisScale(scales?.[0]?.sigma, undefined),
              axisScale(scales?.[1]?.sigma, undefined),
            ]);
            for (let row = 0; row < placed.rowCount; row++)
              for (const { min, max, size } of placed.rowDims(row)) {
                boxes[filled++] = min ?? NaN;
                boxes[filled++] = max ?? NaN;
                boxes[filled++] = size ?? NaN;
              }
          }
          /** How many points the path goes through. */
          const count = order?.length ?? operandAt.length;
          /** The box of the path's `j`-th point. */
          const boxAt = (j: number): Dimensions => {
            const known = (v: number) => (Number.isNaN(v) ? undefined : v);
            const at = 6 * (order?.[j] ?? j);
            return [at, at + 3].map((k) => ({
              min: known(boxes[k]),
              max: known(boxes[k + 1]),
              size: known(boxes[k + 2]),
            }));
          };
          /** The boxes of each two neighboring points of the path. */
          function* boxPairs(): Generator<[Dimensions, Dimensions]> {
            for (let j = 1, b0 = count > 0 ? boxAt(0) : []; j < count; j++) {
              const b1 = boxAt(j);
              yield [b0, b1];
              b0 = b1;
            }
          }

          // Whether the connected points share a homogeneous *continuous*
          // space on the connection axis, i.e. they are samples of one
          // continuous variable. Both the `"auto"` curve and a smooth run's
          // knots ask it.
          //
          // The connection-axis *positioning* space lives on whatever placed
          // the connected marks: the mark itself (a data-bound
          // `ellipse({ x: value(…) })` reports POSITION) or an ancestor (a
          // `circle`/`blank` placed by `scatter` — the scatter reports
          // POSITION). So walk up from each mark to the nearest ancestor whose
          // connection-axis space is a *positioning* kind (POSITION = data
          // axis, ORDINAL = category axis), skipping the mark's own SIZE
          // (its extent, e.g. a circle's radius) and UNDEFINED.
          //
          // The children carry the space because `resolveReferences` runs before the
          // underlying-space pass, so a `ref` already proxies its target's space
          // (falling back to ORDINAL ⇒ discrete when unresolved).
          const connectionSpaceOf = (
            c: GoFishAST
          ): UnderlyingSpace | undefined => {
            let n: any = targetOf(c);
            while (n) {
              const s = n.resolveUnderlyingSpace?.()?.[dir];
              // Stop at the nearest *positioning* space — an ORDINAL ancestor
              // must win over a continuous grandparent (a grouped layout is
              // discrete even inside a continuous frame), so we can't skip it.
              if (s !== undefined && isPositioningSpace(s)) return s;
              n = n.parent;
            }
            return undefined;
          };
          let continuous: boolean | undefined;
          const continuousConnectionAxis = (): boolean =>
            (continuous ??=
              operandAt.length >= 2 &&
              children.every((c) => {
                const s = connectionSpaceOf(c);
                return originIs(s, "pinned");
              }));

          // Resolve the curve. An omitted curve smooths with the
          // monotone cubic over a continuous connection axis, for BOTH
          // lines and ribbons: a stacked area should curve like its
          // line-chart sibling. Otherwise it falls back to the mode's
          // always-drawable discrete connector: a *line* (center) is a
          // straight polyline between the points; a *ribbon* (edge) is a
          // bezier band between discrete regions (bezier is to a band what a
          // straight segment is to a line — the honest discrete-region
          // connector). Connecting two arbitrary points is therefore always
          // valid — it just isn't smoothed. Explicit curves always win.
          const resolvedCurve: Curve =
            curve !== undefined
              ? curve
              : continuousConnectionAxis()
                ? monotone()
                : mode === "center"
                  ? linearCurve()
                  : bezier();
          const resolvedCurveName = resolvedCurve.kind;
          // Edge ("ribbon") mode: bezier = S-curve band (discrete regions),
          // monotone / catmullRom = smoothed band, else linear band.
          const edgeBezier = resolvedCurveName === "bezier";

          // Anchor mode: connect normalized points on each endpoint's bbox.
          if (hasAnchors) {
            const paths: Path[] = [];
            const onlySource =
              resolvedSource !== undefined && resolvedTarget === undefined;
            const onlyTarget =
              resolvedTarget !== undefined && resolvedSource === undefined;

            // Resolve a normalized [fx, fy] anchor to an absolute point on a bbox.
            const anchorPoint = (
              b: Dimensions,
              f: [number, number]
            ): [number, number] => [
              b[0].min! + f[0] * b[0].size!,
              b[1].min! + f[1] * b[1].size!,
            ];

            // When one anchor is omitted, clamp the specified point's
            // coordinates into the other bbox's range (per-axis). This is
            // Bluefish's Line behavior: it produces an axis-aligned line when
            // the specified point lies within the other box on one axis, and
            // falls back to the nearest corner otherwise.
            const clamp = (v: number, lo: number, hi: number): number =>
              Math.max(lo, Math.min(hi, v));
            const clampOnto = (
              pt: [number, number],
              onto: Dimensions
            ): [number, number] => [
              clamp(pt[0], onto[0].min!, onto[0].max!),
              clamp(pt[1], onto[1].min!, onto[1].max!),
            ];

            for (const [b0, b1] of boxPairs()) {
              let p0: [number, number];
              let p1: [number, number];
              if (onlySource) {
                p0 = anchorPoint(b0, resolvedSource!);
                p1 = clampOnto(p0, b1);
              } else if (onlyTarget) {
                p1 = anchorPoint(b1, resolvedTarget!);
                p0 = clampOnto(p1, b0);
              } else {
                p0 = anchorPoint(b0, resolvedSource ?? [0.5, 0.5]);
                p1 = anchorPoint(b1, resolvedTarget ?? [0.5, 0.5]);
              }
              paths.push([{ type: "line", points: [p0, p1] }]);
            }
            return {
              intrinsicDims: boxDims(pathBounds(paths.flat())),
              transform: { translate: [0, 0] },
              renderData: { paths, defaultColor },
            };
          }
          /** A line's path, one step from each point to the next: one
           *  segment, or for a sequence curve the segments that draw one step,
           *  with their shares of its time (`SequenceCurve.thread`). */
          let steps: StepTrace | undefined;
          /** What it draws: a line's one path, or a ribbon's bands. */
          let paths: (Path | PathTrace)[] = [];

          /** The center of every point of the path, on one axis. */
          const centersOn = (axis: 0 | 1): Float64Array => {
            const out = new Float64Array(count);
            for (let j = 0; j < count; j++) {
              const at = 6 * (order?.[j] ?? j) + 3 * axis;
              out[j] = (boxes[at] + boxes[at + 1]) / 2;
            }
            return out;
          };
          const centers = [centersOn(0), centersOn(1)] as const;
          const centerPoints = pointsAt(...centers);

          // The box starts from the endpoints (their centers in center mode,
          // their boxes in edge mode). A run of one point draws nothing, and
          // its box is where the point is.
          let box = empty();
          if (count > 0 && mode === "center") {
            const [xs, ys] = centers;
            box = bbox(minOf(xs), maxOf(xs), minOf(ys), maxOf(ys));
          } else {
            for (let j = 0; j < count; j++) {
              const b = boxAt(j);
              box = union(
                box,
                bbox(b[0].min!, b[0].max!, b[1].min!, b[1].max!)
              );
            }
          }

          // A *sequence* curve (`monotone`, `smooth`,
          // `catmullRom`) threads the whole
          // run of points as one spline, bypassing the pairwise router loop.
          // A line (center) threads its centers; a ribbon (edge) threads BOTH
          // facing boundaries of the band — forward along the near edge, a
          // cap across, back along the far edge — so a continuous stacked
          // area curves like its line-chart sibling.
          const mainAxis = dir as 0 | 1;
          const edgePoint = (main: number, cross: number): [number, number] => {
            const p: [number, number] = [0, 0];
            p[mainAxis] = main;
            p[1 - mainAxis] = cross;
            return p;
          };
          const sequence = sequenceCurve(resolvedCurveName);
          if (sequence !== undefined) {
            const mains = centers[mainAxis];
            // A curve read over the run's parameter (a data-space curve)
            // takes the run's own parameter when it has one (#635), so the
            // curve follows the data rather than the distances between its
            // points on screen. A line through a sequence's keyframes uses
            // their times, which are what it is cut by and what a transition
            // reads it at, so the cut, the moving mark and the curve agree.
            // Otherwise the connection variable's values (the flow tier the
            // run threads, e.g. `along: "year"`), read only here; else the
            // operands' positions on the connection axis when that axis is
            // continuous (a line chart over x). A run with none of these has
            // no parameter of its own, so the curve threads it with
            // centripetal knots, and it then depends on where the points sit
            // on screen.
            //
            // The spline is evaluated here, in layout space, before any
            // coordinate transform. That equals evaluating it in data space
            // and placing the result because every position scale is affine
            // and every data-space curve commutes with an affine map of each
            // channel (see `monotoneSlopes`). A non-affine position scale (log, pow)
            // would need the spline evaluated upstream of the scale instead.
            //
            // A screen-space curve (`catmullRom`) takes no parameter. A
            // transition along the same run reads a data-space curve, so its
            // moving mark can sit slightly off a Catmull-Rom line (a known
            // gap, left open on purpose).
            //
            // The parameter is drawn on an axis in two cases: the knots are
            // the positions on the connection axis themselves, or the flow
            // tier the run threads places its groups on an axis by the same
            // field it groups them by (`parameterAxis`, worked out where the
            // flow is known), such as a line chart over years. `step` reads
            // it; the smooth curves do not need it.
            const dataKnots = (): RunParameter | undefined => {
              const time = runKnots(timeKnots);
              if (time !== undefined) {
                return { knots: time, parameterAxis: drawnAxis };
              }
              const byAlong =
                along === undefined
                  ? undefined
                  : runKnots(
                      operandAt.map((c, i) =>
                        projectBy(c.rowDatum(rowAt[i]), along)
                      )
                    );
              if (byAlong !== undefined) {
                return { knots: byAlong, parameterAxis: drawnAxis };
              }
              const byPosition = continuousConnectionAxis()
                ? runKnots(mains)
                : undefined;
              return byPosition === undefined
                ? undefined
                : { knots: byPosition, parameterAxis: mainAxis };
            };
            const parameter: RunParameter = sequence.takesKnots
              ? (dataKnots() ?? {})
              : {};
            // A path drawn back along the run (a ribbon's far edge) is the
            // same curve threaded forward, then reversed.
            const thread = (points: Points): StepTrace =>
              sequence.thread(points, parameter);
            if (mode === "center") {
              steps = thread(centerPoints);
              paths.push(pathOfSteps(steps));
            } else {
              const near: Point[] = [];
              const far: Point[] = [];
              for (let j = 0; j < count; j++) {
                const { min, max } = boxAt(j)[1 - mainAxis];
                near.push(edgePoint(mains[j], min!));
                far.push(edgePoint(mains[j], max!));
              }
              const edge = (points: Point[]): Path =>
                pathOfTrace(pathOfSteps(thread(points)));
              paths.push([
                ...edge(near),
                {
                  type: "line",
                  points: [near[near.length - 1], far[far.length - 1]],
                },
                ...reversePath(edge(far)),
                { type: "line", points: [far[0], near[0]] },
              ]);
            }
          } else if (mode === "center") {
            const { router, options: routeOpts } = resolveCurve(resolvedCurve);
            // The axis the line declares, or else the one its flow runs along
            // (`parameterAxis`), or else the one its points spread over more.
            // In a space whose axes are in different units the two spreads
            // do not compare, so it is x there.
            const runDir =
              direction !== undefined
                ? (dir as 0 | 1)
                : (drawnAxis ??
                  (sameUnit(node.measuredIn(0), node.measuredIn(1))
                    ? box.maxX - box.minX > box.maxY - box.minY
                      ? 0
                      : 1
                    : 0));
            steps = (draw) => {
              for (const [b0, b1] of boxPairs())
                draw(
                  evenStep(router(b0, b1, { dir: runDir, opts: routeOpts }))
                );
            };
            if (count > 1) paths.push(pathOfSteps(steps));
          } else if (dir === 0) {
            // Edge ("ribbon") mode: a filled quad between the facing edges.
            if (!edgeBezier) {
              for (const [b0, b1] of boxPairs()) {
                paths.push([
                  {
                    type: "line",
                    points: [
                      [b0[0].max!, b0[1].min!],
                      [b1[0].min!, b1[1].min!],
                    ],
                  },
                  {
                    type: "line",
                    points: [
                      [b1[0].min!, b1[1].min!],
                      [b1[0].min!, b1[1].max!],
                    ],
                  },
                  {
                    type: "line",
                    points: [
                      [b1[0].min!, b1[1].max!],
                      [b0[0].max!, b0[1].max!],
                    ],
                  },
                  {
                    type: "line",
                    points: [
                      [b0[0].max!, b0[1].max!],
                      [b0[0].max!, b0[1].min!],
                    ],
                  },
                ]);
              }
            } else {
              for (const [b0, b1] of boxPairs()) {
                const midX = (b0[0].max! + b1[0].min!) / 2;
                paths.push([
                  {
                    type: "bezier",
                    start: [b0[0].max!, b0[1].min!],
                    control1: [midX, b0[1].min!],
                    control2: [midX, b1[1].min!],
                    end: [b1[0].min!, b1[1].min!],
                  },
                  {
                    type: "line",
                    points: [
                      [b1[0].min!, b1[1].min!],
                      [b1[0].min!, b1[1].max!],
                    ],
                  },
                  {
                    type: "bezier",
                    start: [b1[0].min!, b1[1].max!],
                    control1: [midX, b1[1].max!],
                    control2: [midX, b0[1].max!],
                    end: [b0[0].max!, b0[1].max!],
                  },
                  {
                    type: "line",
                    points: [
                      [b0[0].max!, b0[1].max!],
                      [b0[0].max!, b0[1].min!],
                    ],
                  },
                ]);
              }
            }
          } else {
            if (!edgeBezier) {
              for (const [b0, b1] of boxPairs()) {
                paths.push([
                  {
                    type: "line",
                    points: [
                      [b0[0].min!, b0[1].max!],
                      [b1[0].min!, b1[1].min!],
                    ],
                  },
                  {
                    type: "line",
                    points: [
                      [b1[0].min!, b1[1].min!],
                      [b1[0].max!, b1[1].min!],
                    ],
                  },
                  {
                    type: "line",
                    points: [
                      [b1[0].max!, b1[1].min!],
                      [b0[0].max!, b0[1].max!],
                    ],
                  },
                  {
                    type: "line",
                    points: [
                      [b0[0].max!, b0[1].max!],
                      [b0[0].min!, b0[1].max!],
                    ],
                  },
                ]);
              }
            } else {
              for (const [b0, b1] of boxPairs()) {
                const midY = (b0[1].max! + b1[1].min!) / 2;
                paths.push([
                  {
                    type: "bezier",
                    start: [b0[0].min!, b0[1].max!],
                    control1: [b0[0].min!, midY],
                    control2: [b1[0].min!, midY],
                    end: [b1[0].min!, b1[1].min!],
                  },
                  {
                    type: "line",
                    points: [
                      [b1[0].min!, b1[1].min!],
                      [b1[0].max!, b1[1].min!],
                    ],
                  },
                  {
                    type: "bezier",
                    start: [b1[0].max!, b1[1].min!],
                    control1: [b1[0].max!, midY],
                    control2: [b0[0].max!, midY],
                    end: [b0[0].max!, b0[1].max!],
                  },
                  {
                    type: "line",
                    points: [
                      [b0[0].max!, b0[1].max!],
                      [b0[0].min!, b0[1].max!],
                    ],
                  },
                ]);
              }
            }
          }

          // Merge consecutive segments that meet at a zero-extent joint into a
          // single region/polyline (#520). Each pair was emitted as its own path,
          // but adjacent segments share an edge at exact coordinates, so rendering
          // them as separate <path>s lets antialiasing open hairline ~0.5px seams
          // off the pixel grid. One path per run is gap-proof by construction.
          //
          // The joint between paths[i] and paths[i+1] is child i+1; it "has no
          // extent" when that child collapses to a point on the connection
          // (direction) axis (area points are zero-width; bar-like children with
          // real width genuinely don't share an edge and must stay separate).
          const EPS = 1e-6;
          const jointMerges = (i: number): boolean => {
            // the joint between paths[i] and paths[i+1] is child i+1
            const b = boxAt(i + 1);
            return Math.abs((b[dir].max ?? 0) - (b[dir].min ?? 0)) < EPS;
          };

          const flushRun = (run: Path[]): Path => {
            if (run.length === 1) return run[0];
            // Each edge-mode segment is a quad
            // [leadingEdge, endCap, trailingEdge, startCap]. Trace every leading
            // edge forward, cap the last segment, trace every trailing edge back
            // (reverse order; interior caps are zero-length so segments chain
            // exactly), then cap the first — one closed region.
            return [
              ...run.map((p) => p[0]),
              run[run.length - 1][1],
              ...run
                .slice()
                .reverse()
                .map((p) => p[2]),
              run[0][3],
            ];
          };

          // A threaded line is cut inside one step of its path by data time
          // (`windowPath`), which needs each step to run from the one
          // keyframe's center to the next's, and to say how its time is
          // shared among its segments. A sequence curve's step says so
          // (`SequenceCurve.thread`). A pairwise route says nothing about
          // time, so its step can be cut only when it is ONE straight or
          // cubic segment, whose own parameter is then the time.
          let timeRun: TimeRun | undefined;
          if (timeKnots !== undefined) {
            const pieces = stepsOfTrace(steps!);
            const isAt = (p: Point, j: number) =>
              samePoint(p, centerPoints.at(j)!);
            const ends = (seg: Path[number]): [number, number][] =>
              seg.type === "line" ? seg.points : [seg.start, seg.end];
            const threads = pieces.every(({ segments }, i) => {
              if (sequence === undefined && segments.length !== 1) {
                return false;
              }
              const [start] = ends(segments[0]);
              const [, end] = ends(segments[segments.length - 1]);
              return isAt(start, i) && isAt(end, i + 1);
            });
            if (!threads) {
              // The two pairwise routes that draw one segment per step, and
              // every sequence curve.
              const threadingCurves = ["linear", "bezier"]
                .concat(sequenceCurveNames())
                .map((name) => `Curve.${name}()`)
                .join(", ");
              throw new Error(
                `[gofish] line({ curve: Curve.${resolvedCurveName}() }): this line ` +
                  `threads the keyframes of a time.sequence, so it is drawn ` +
                  `only over the stretch of time the sequence shows, cut at ` +
                  `the exact point in data time. That cut needs each step ` +
                  `from one keyframe to the next to run between the keyframes' ` +
                  `centers and to say how its time runs along it, which ` +
                  `${threadingCurves} draw and Curve.${resolvedCurveName}() does ` +
                  `not. Use one of those, or open an issue for ` +
                  `Curve.${resolvedCurveName}().`
              );
            }
            timeRun = {
              knots: timeKnots,
              pieces,
              sequence: keyframes![0].sequence,
              last: last!,
            };
          }

          // The drawn path can leave the endpoints' box: an arc bulges, a
          // perfect-arrows bow curves, a smooth curve overshoots (#1166).
          for (const path of paths) box = union(box, pathBounds(path));

          // A line is one path already; a ribbon's bands are merged.
          if (mode === "edge") {
            const bands = paths as Path[];
            paths = [];
            let run: Path[] = [];
            for (let i = 0; i < bands.length; i++) {
              run.push(bands[i]);
              if (i === bands.length - 1 || !jointMerges(i)) {
                paths.push(flushRun(run));
                run = [];
              }
            }
          }

          return {
            intrinsicDims: boxDims(box),
            transform: { translate: [0, 0] },
            // The box above is the WHOLE run's, cut or not: the room a line
            // uses over its run, the way a transition claims its whole
            // trajectory, so the window moving changes nothing above it.
            renderData: {
              paths,
              defaultColor,
              timeRun,
            },
          };
        },
        // IR lowering — mirror of `render`. Each connector path is offset by the
        // node's absolute translate (the legacy `<g transform>`), warped by any
        // coordinate transform, then mapped through `toPixel`. Paint order
        // (connector beneath the marks) is the connect node's zOrder(-1),
        // resolved globally by the bake — not this method's concern.
        lower: (
          { pageBox, renderData, coordinateTransform, toPixel, local },
          _children,
          node
        ): DisplayList.PaintItem[] => {
          const resolvedFill =
            fill !== undefined
              ? resolvePaint(fill, node, pageBox)
              : resolvePaint(
                  renderData.defaultColor as MaybeValue<string>,
                  lender() ?? node,
                  pageBox
                );
          const resolvedStroke = resolvePaint(stroke, node, pageBox);

          const style = lowerStyle({
            ...paintOf(resolvedFill, resolvedStroke),
            strokeDasharray,
            opacity: opacity ?? 1,
            // Normal (none) by default for both modes; a ribbon that wants
            // overlaps to darken opts into `blendMode: "multiply"` explicitly.
            mixBlendMode: blendMode,
          });

          const rest: DisplayList.BaseDisplayItem = {
            role: roleFor(node.datum),
            datum: node.datum,
            style,
          };
          /** A path as the page holds it, and the map from there to pixels.
           *  The paths were built in the connector's local frame and axis
           *  order; `local` places them. */
          const onPage = (
            path: Path | PathTrace
          ): [Path | PathTrace, ToPixel] =>
            coordinateTransform
              ? [
                  transformPath(
                    mapPathPoints(pathOfTrace(path), local),
                    coordinateTransform,
                    { resample: true }
                  ),
                  toPixel,
                ]
              : [path, (p) => toPixel(local(p))];

          const timeRun = renderData.timeRun as TimeRun | undefined;
          if (timeRun === undefined) {
            return (renderData.paths as (Path | PathTrace)[]).map((path) =>
              pathItem(...onPage(path), rest)
            );
          }
          // A line threading a sequence's keyframes: its steps, cut to
          // the window the sequence is showing. The window is read once here
          // for the value to lower, and then per frame in paint position by
          // the `d` slot, which patches the path data and nothing else — the
          // same split `tween` makes for its playhead.
          const { knots, pieces, sequence, last } = timeRun;
          const drawnOver = (): string =>
            pathToPixelSVG(
              ...onPage(
                windowPath(pieces, knots, sequence.showing(last).window)
              )
            );
          const item: DisplayList.PathItem = {
            kind: "path",
            d: readLive(drawnOver),
            ...rest,
          };
          setLiveSlots(item, { d: drawnOver });
          return [item];
        },
        // Its outline is what it draws, over its whole run, painted as
        // `lower` paints it (`paintOf`). The paths are kept in axis order;
        // the outline is in pixels.
        geometry: (laidOut, layoutChildren, node) => {
          const paint = outlinePaint(
            paintOf(fill ?? laidOut.renderData?.defaultColor, stroke)
          );
          return {
            ...defaultGeometry(laidOut, layoutChildren, node),
            outline: (tolerance) =>
              ((laidOut.renderData?.paths ?? []) as (Path | PathTrace)[]).map(
                (path) =>
                  pathOutline(
                    pathOfTrace(path),
                    tolerance,
                    node.yFrame.direction,
                    closed,
                    paint
                  )
              ),
          };
        },
      },
      children
    );
    // It draws between the nodes it reads, where they landed: its layout
    // places it, on both axes.
    node.placedByLayout = [true, true];
    if (fill === undefined && (mode !== "center" || stroke === undefined))
      node.lender = lender;
    return node;
  }
);
