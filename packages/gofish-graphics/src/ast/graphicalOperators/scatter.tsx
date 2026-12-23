import { axisOverrideOf, GoFishNode } from "../_node";
import type { AxisOptions } from "../gofish";
import { MaybeValue, type PositionValue } from "../data";
import {
  FancyDims,
  type Direction,
  mapAxisDims,
  mergeAxisDims,
  type AxisDims,
  type AxisDimsForm,
  type AxisScope,
  type Interval,
} from "../dims";
import { createNodeOperator } from "../withGoFish";
import { GoFishAST } from "../_ast";
import { Collection } from "lodash";
import { SplitBy, splitEntries, scatterPositions } from "../datumProjection";
import { Alignment } from "./alignment";
import { createOperator } from "../marks/createOperator";
import { layer } from "./layer";
import { Constraint, type ConstraintSpec } from "../constraints";
import { axisName, childSlots } from "../constraints/shared";
import { createOverlapConstraint } from "../constraints/overlap";
import type { Overlap } from "../../families/overlap";
import { columnOf } from "../columns";
import { needsNodes, type NeedsNodes, type RowPlaces } from "../marks/rowMarks";

const unwrapLodashArray = function <T>(value: T[] | Collection<T>): T[] {
  if (typeof value === "object" && value !== null && "value" in value) {
    return (value as Collection<T>).value() as T[];
  }
  return value as T[];
};

export type ScatterProps = {
  key?: string;
  x?: PositionValue[];
  y?: PositionValue[];
  /** Range form: position each child so it spans [xMin[i], xMax[i]] in data space. */
  xMin?: MaybeValue<number>[];
  xMax?: MaybeValue<number>[];
  yMin?: MaybeValue<number>[];
  yMax?: MaybeValue<number>[];
  /** Per-child placement by axis name; see {@link ScatterOptions}. */
  dims?: AxisDims<PositionValue[]>;
  alignment?: Alignment;
  /** How children on a free axis keep clear of each other; see
   *  {@link ScatterOptions.overlap}. */
  overlap?: Overlap;
  axes?: boolean | { x?: AxisOptions; y?: AxisOptions };
} & Omit<FancyDims<MaybeValue<number>>, "dims">;

/** One axis of a scatter's placement: a point per child (`center`), or a
 *  span (`min`, `max`). */
type AxisPlacement = Interval<any[]>;

/** How a scatter reads `dims`: a bare value is the point, like `x`, and a
 *  scatter sizes nothing, so `size` is not a key. */
const SCATTER_DIMS: AxisDimsForm = {
  where: "scatter dims",
  perChild: true,
  bare: "center",
  topLevel: {
    center: ["x", "y"],
    min: ["xMin", "yMin"],
    max: ["xMax", "yMax"],
  },
  badKey:
    "It is not a scatter placement. A scatter puts each child at a point " +
    "(a bare value or { center }) or across a span ({ min, max }); size the " +
    "child mark instead.",
};

/**
 * Merge a scatter's top-level x/y/xMin/... with its axis-name-keyed `dims`
 * into one placement per axis, resolving the names against `scope`. Each slot
 * may be set once, and every array must have one entry per child.
 */
function scatterAxes(
  xy: Pick<ScatterProps, "x" | "y" | "xMin" | "xMax" | "yMin" | "yMax">,
  dims: AxisDims<PositionValue[]> | undefined,
  scope: AxisScope,
  count: number
): AxisPlacement[] {
  const axes: AxisPlacement[] = [
    { center: xy.x, min: xy.xMin, max: xy.xMax },
    { center: xy.y, min: xy.yMin, max: xy.yMax },
  ];
  const origin = mergeAxisDims(axes, dims ?? {}, scope, SCATTER_DIMS);
  for (const axis of [0, 1] as const) {
    // Checked on the merged axis, so the two ends may come from different
    // spellings (`xMin` with `dims.x.max`).
    const { min, max } = axes[axis];
    if ((min === undefined) !== (max === undefined)) {
      const [set, unset] = min !== undefined ? ["min", "max"] : ["max", "min"];
      throw new Error(
        `${origin(set as "min" | "max", axis)} sets one end of a scatter ` +
          `span on axis ${axis}, but nothing sets its ${unset}. A span ` +
          `needs both ends.`
      );
    }
  }
  for (const axis of [0, 1] as const) {
    for (const key of ["center", "min", "max"] as const) {
      const arr = axes[axis][key];
      if (arr !== undefined && arr.length !== count) {
        throw new Error(
          `Scatter operator ${origin(key, axis)} array must match ` +
            `children length`
        );
      }
    }
  }
  if (!axes.some((_, axis) => isPlaced(axes, axis as Direction))) {
    throw new Error("Scatter operator requires at least one of x or y");
  }
  return axes;
}

/** Does this axis place the children (a point, or a full span)? The same
 *  test as the operator's `arrangement` (`scatterPositions`). */
const isPlaced = (axes: AxisPlacement[], axis: Direction): boolean => {
  const [x, y] = axes;
  const placed = scatterPositions({
    x: x.center,
    xMin: x.min,
    xMax: x.max,
    y: y.center,
    yMin: y.min,
    yMax: y.max,
  });
  return axis === 0 ? placed.x : placed.y;
};

/**
 * An overlap strategy keeps children clear of each other in the layout frame.
 * That frame is the screen only in a linear space: under polar or any other
 * warping space, layout happens in the data plane, and circles that do not
 * overlap there can overlap once warped (or the reverse). So refuse it there.
 * The axis scope carries the nearest such space (`warpedBy`).
 *
 * TODO(#1002): separate dots in screen space under a non-linear coordinate transform.
 */
function assertLinearSpace(scope: AxisScope): void {
  if (scope.warpedBy !== undefined)
    throw new Error(
      `scatter: \`overlap\` works only in a linear coordinate space, but ` +
        `this scatter is inside a "${scope.warpedBy}" space. It keeps children ` +
        `clear of each other in the layout frame, which a non-linear space ` +
        `warps (#1002).`
    );
}

/**
 * The children a scatter places, and their placements. A child is placed at
 * its values, so a child with no value in a placement it is given has no
 * place, and the scatter does not draw it: the position of a group with no
 * rows is the mean of nothing, which has no value (`meanOf`, fieldExpr.ts).
 * It is the mark factory's rule, no value means not drawn
 * (`buildCreatedMark` in withGoFish.ts), with one difference the domain
 * forces: a mark whose own channel has no value keeps its place in the
 * layout, but a child whose placement has no value has no place to keep, so
 * the scatter leaves it out of the layout too.
 * An array that does not have one entry per child is kept whole, for
 * {@link scatterAxes} to report.
 */
function placedChildren(
  children: GoFishAST[],
  xy: Pick<ScatterProps, "x" | "y" | "xMin" | "xMax" | "yMin" | "yMax">,
  dims: AxisDims<PositionValue[]> | undefined
): {
  children: GoFishAST[];
  xy: Pick<ScatterProps, "x" | "y" | "xMin" | "xMax" | "yMin" | "yMax">;
  dims: AxisDims<PositionValue[]> | undefined;
} {
  const count = children.length;
  const perChild = (a: unknown): a is unknown[] =>
    Array.isArray(a) && a.length === count;
  const given: unknown[][] = Object.values(xy).filter(perChild);
  if (dims !== undefined)
    mapAxisDims(dims, (a) => (perChild(a) ? given.push(a) : 0), SCATTER_DIMS);
  const kept = children.flatMap((_, i) =>
    given.every((a) => a[i] !== undefined) ? [i] : []
  );
  if (kept.length === count) return { children, xy, dims };
  const pick = <A,>(a: A): A =>
    perChild(a) ? (kept.map((i) => a[i]) as A) : a;
  return {
    children: kept.map((i) => children[i]),
    xy: Object.fromEntries(
      Object.entries(xy).map(([k, a]) => [k, pick(a)])
    ) as typeof xy,
    dims:
      dims === undefined ? undefined : mapAxisDims(dims, pick, SCATTER_DIMS),
  };
}

/**
 * How a scatter places its marks when each is centered at one datum on both
 * axes, so one mark can hold all of them (`RowPlaces`): the mark takes the
 * positions as its own centers, as `circle({ cx, cy })` does, and the
 * scatter's layer places nothing.
 */
const placesRows = (
  { by }: ScatterOptions,
  layoutOptions: ScatterOptions,
  count: number
): RowPlaces | NeedsNodes => {
  const { key, x, y, xMin, xMax, yMin, yMax, dims, overlap, axes, ...box } =
    layoutOptions as ScatterProps;
  if (by !== undefined) return needsNodes("the scatter groups its rows");
  if (overlap !== undefined)
    return needsNodes("the scatter moves its marks apart");
  if ([xMin, xMax, yMin, yMax].some((ends) => ends !== undefined))
    return needsNodes("the scatter places its marks across a span");
  const centers = [x, y].filter((c) => c !== undefined) as any[][];
  let points = true;
  mapAxisDims(
    dims ?? {},
    (values, slot) => {
      points &&= slot === "center";
      centers.push(values as any[]);
    },
    SCATTER_DIMS
  );
  if (!points || centers.length !== 2)
    return needsNodes("the scatter does not center its marks on two axes");
  if (centers.some((c) => !Array.isArray(c) || c.length !== count))
    return needsNodes("a position is not one value per row");
  return {
    centers: [centers[0], centers[1]],
    arrange: async (mark, kept) => {
      const { alignment: _alignment, ...rest } = box;
      const node = (await layer({ key, ...rest } as any, [mark])) as GoFishNode;
      const pick = <A,>(a: A): A =>
        Array.isArray(a) ? (kept.map((i) => a[i]) as A) : a;
      // `dims` names its axes the way the enclosing coordinate space does, so
      // which center is on which axis waits for the resolveAliases pass.
      node._elaborateInAxisScope = async (_outer, inner) => {
        const placement = scatterAxes(
          { x: pick(x), y: pick(y) },
          dims && mapAxisDims(dims, pick, SCATTER_DIMS),
          inner,
          kept.length
        );
        placement.forEach(({ center }, axis) => {
          mark.ownDims![axis].center = columnOf(center!, true);
        });
      };
      if (axes !== undefined) node._axisOverride = axisOverrideOf(axes);
      return node;
    },
  };
};

const Scatter = createNodeOperator(
  async (
    options: ScatterProps,
    children: GoFishAST[] | Collection<GoFishAST>
  ) => {
    const {
      key,
      x,
      y,
      xMin,
      xMax,
      yMin,
      yMax,
      dims,
      alignment = "baseline",
      overlap,
      axes,
      ...fancyDims
    } = options;
    children = unwrapLodashArray(children);

    // Elaborate to a layer carrying per-child placement constraints (#546),
    // sharing the constraint path instead of a bespoke layout (as spread
    // delegates to distribute/align):
    //   - plain x / y      → point Constraint.position (centers the child on its
    //                        datum; `override` repositions a child that
    //                        self-placed in its own layout, e.g. a layer / coord
    //                        glyph).
    //   - range xMin/xMax  → interval Constraint.position ({ x: [min, max] }):
    //                        two edges DETERMINE the size via the linsys bbox
    //                        (#39) — the size-setting the bespoke layout used to
    //                        do by hand on intrinsicDims.
    //   - an axis with neither → a plain cross-axis align (data-positioned
    //                        children are already placed by their position
    //                        constraints, so the align walk skips them).
    // The layer derives the data→pixel posScale from the position datum coords
    // (point values plus interval endpoints — collectPositionDomains).
    const placed = placedChildren(
      children as GoFishAST[],
      { x, y, xMin, xMax, yMin, yMax },
      dims
    );
    const childList = placed.children;
    const node = (await layer(
      { key, ...fancyDims } as any,
      childList
    )) as GoFishNode;
    // `dims` names its axes the way the enclosing coordinate space does
    // (`theta`, `lon`, ...), so the per-axis placement, and the constraints
    // built from it, wait for the resolveAliases pass.
    node._elaborateInAxisScope = async (_outer, inner) => {
      if (overlap !== undefined) assertLinearSpace(inner);
      const placement = scatterAxes(
        placed.xy,
        placed.dims,
        inner,
        childList.length
      );
      const refs = childSlots(node);
      const cs: ConstraintSpec[] = [];
      childList.forEach((_, i) => {
        const pos: {
          x?: PositionValue;
          y?: PositionValue;
          override: boolean;
        } = { override: true };
        const span: {
          x?: [MaybeValue<number>, MaybeValue<number>];
          y?: [MaybeValue<number>, MaybeValue<number>];
        } = {};
        ([0, 1] as const).forEach((axis) => {
          const name = axisName(axis);
          const { center: point, min, max } = placement[axis];
          if (point?.[i] !== undefined) pos[name] = point[i];
          if (min?.[i] !== undefined && max?.[i] !== undefined)
            span[name] = [min[i], max[i]];
        });
        if (pos.x !== undefined || pos.y !== undefined)
          cs.push(Constraint.position(pos, [refs[i]]));
        if (span.x !== undefined || span.y !== undefined)
          cs.push(Constraint.position(span, [refs[i]]));
      });
      // A cross-axis align over the (data-positioned) points: it shares the
      // frame; `align` leaves the points where their own scale puts them by
      // reading their abstract placement (no guard flag needed). An overlap
      // strategy takes the align's place: it grows the children away from
      // the same line, keeping them clear of each other.
      const freeAxes = ([0, 1] as const).filter(
        (axis) => !isPlaced(placement, axis)
      );
      if (overlap !== undefined && freeAxes.length === 0)
        throw new Error(
          "scatter: `overlap` moves children along an axis no field " +
            "places, but both x and y are placed by fields here. Drop one " +
            "of them, or drop `overlap`."
        );
      for (const axis of freeAxes)
        cs.push(
          overlap !== undefined
            ? createOverlapConstraint(axisName(axis), alignment, overlap, refs)
            : Constraint.align({ [axisName(axis)]: alignment }, refs)
        );
      await node.INTERNAL_relate(cs);
    };
    if (axes !== undefined) node._axisOverride = axisOverrideOf(axes);
    return node;
  }
);

/**
 * Scatter options. Each position field (`x`/`y`/`xMin`/etc.) accepts either:
 *   - a field-name accessor string (operator form; inferred per entry)
 *   - a pre-built positions array (combinator form; used as-is)
 *   - a scalar (applied to all children)
 * Per-entry channel inference handles the polymorphism.
 *
 * `dims` places children by axis NAME, the way the enclosing coordinate space
 * names its axes (`{ theta: "bearing", r: "distance" }` in polar,
 * `{ lon: "lon", lat: "lat" }` in geo; `x`/`y` always work). A bare value is
 * the point position, like `x`; `{ min, max }` is the span, like
 * `xMin`/`xMax`; `{ center }` is the point again.
 *
 * `by` is a groupBy field — omit for per-item scatter.
 */
export type ScatterOptions = {
  by?: SplitBy;
  x?: string | number | PositionValue[];
  y?: string | number | PositionValue[];
  dims?: AxisDims<string | number | PositionValue[]>;
  xMin?: string | MaybeValue<number>[];
  xMax?: string | MaybeValue<number>[];
  yMin?: string | MaybeValue<number>[];
  yMax?: string | MaybeValue<number>[];
  alignment?: "start" | "middle" | "end" | "baseline";
  /**
   * How children keep clear of each other on the free axis (the axis no field
   * places), made by a function call: `separate({ padding })` is a beeswarm,
   * `noise({ randomness, smoothing })` spreads dots inside a density outline,
   * `sina()` is noise with a violin outline, and `jitter()` is noise in a
   * flat band.
   * The strategy takes the place of the align on that axis and grows from the
   * `alignment` line: `"middle"` both ways, `"start"`/`"baseline"` to
   * the positive side, `"end"` to the negative side. Omit it, and every
   * child sits on the line. Only in a linear coordinate space.
   */
  overlap?: Overlap;
  debug?: boolean;
  axes?: boolean | { x?: AxisOptions; y?: AxisOptions };
  w?: MaybeValue<number>;
  h?: MaybeValue<number>;
};

export const scatter = createOperator<any, ScatterOptions>(Scatter as any, {
  split: ({ by }, d) => splitEntries(by, d),
  channels: {
    x: { type: "pos", entry: true, discrete: true },
    y: { type: "pos", entry: true, discrete: true },
    xMin: { type: "pos", entry: true },
    xMax: { type: "pos", entry: true },
    yMin: { type: "pos", entry: true },
    yMax: { type: "pos", entry: true },
    // Each `dims` slot infers exactly as its top-level counterpart above.
    dims: { type: "dims", form: SCATTER_DIMS },
  },
  axisFields: ({ x, y, xMin, xMax, yMin, yMax }) => {
    const fields: { x?: string; y?: string } = {};
    if (typeof x === "string") fields.x = x;
    else if (typeof xMin === "string") fields.x = xMin;
    else if (typeof xMax === "string") fields.x = xMax;
    if (typeof y === "string") fields.y = y;
    else if (typeof yMin === "string") fields.y = yMin;
    else if (typeof yMax === "string") fields.y = yMax;
    return fields;
  },
  // `x`/`y` are literal per-item coordinates — a continuous value channel.
  // `dims` is read only once the enclosing coordinate space is known, so the
  // travel-axis rule, which runs at build time, does not see it.
  // TODO(#838 follow-up): resolve the travel axis by name too.
  arrangement: { kind: "value", positions: scatterPositions },
  placesRows,
  serialize: "scatter",
});
