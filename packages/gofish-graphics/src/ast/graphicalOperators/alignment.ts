// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Underlying Space — /internals/core/underlying-space
// </gofish-wiki>

import {
  UNDEFINED,
  isCONTINUOUS,
  isORDINAL,
  isUNDEFINED,
  joinAllUnits,
  dataWidth,
  allMirrored,
  allHaveVector,
  withVector,
  mergeCells,
  mergeAxisCells,
  withCells,
  mirrored,
  type CONTINUOUS_TYPE,
  type MeasureSite,
  type Origin,
  UnderlyingSpace,
  CONTINUOUS,
  originIs,
  crossSectionOf,
  withProfile,
} from "../underlyingSpace";
import {
  add,
  constant,
  field,
  lowerEnvelope,
  record,
  upperEnvelope,
  type Fun,
} from "../fun";
import { unionInOrder } from "../measure";
import { Extent, hullExtent } from "../extent";
import * as Pwl from "../solver/pwl";
import type { Size } from "../dims";
import * as Interval from "../../util/interval";

export type Alignment = "start" | "middle" | "end" | "baseline";

/**
 * How a fold seats a child whose position on the axis is not fixed by its
 * own data: on its baseline at the shared data 0 (`"baseline"`: an overlay, a
 * baseline alignment), or by an edge of its box (`"box"`: a start, end, or
 * middle alignment). A pinned child sits at its own data position either way.
 */
type Seat = "baseline" | "box";

/** Whether a child sits in its parent's frame at its own data coordinates:
 *  a pinned child always, a free child when seated on its baseline. An
 *  origin-less child has no data 0 to seat, so it is always a box. */
const atOwnData = (s: CONTINUOUS_TYPE, seat: Seat): boolean =>
  s.origin === "pinned" || (seat === "baseline" && s.origin === "free");

/** The data interval a child covers in its parent's frame, seated by `seat`
 *  (see {@link Seat}): its own interval, or a box `[0, width]`. */
const seatedInterval = (s: CONTINUOUS_TYPE, seat: Seat): Interval.Interval =>
  atOwnData(s, seat) ? s.dataInterval : Interval.interval(0, dataWidth(s));

/** The cross-section of a child in its parent's frame, seated by `seat`:
 *  its own, or moved so its box starts at 0, as {@link seatedInterval}
 *  moves its interval. */
const seatedCrossSection = (
  s: CONTINUOUS_TYPE,
  seat: Seat
): Fun<Interval.Interval> => {
  const cs = crossSectionOf(s);
  if (atOwnData(s, seat)) return cs;
  const by = -s.dataInterval.min;
  return add(cs, constant({ min: by, max: by }, cs.domain));
};

/** The children of an overlay of `conts` whose result has origin `origin`
 *  that count toward its data. When the result is pinned it has data
 *  coordinates, and an origin-less child has none to give it (it has no data
 *  0), so it adds nothing to the result's data interval; it still takes room
 *  through its claim. Otherwise every child counts. */
const counted = (conts: CONTINUOUS_TYPE[], origin: Origin) =>
  conts.filter((s) => origin !== "pinned" || s.origin !== "none");

/** The data interval of an overlay of `conts` seated by `seat`, whose result
 *  has origin `origin`: the union of the seated intervals of the children
 *  that count ({@link counted}). */
export const seatedUnion = (
  conts: CONTINUOUS_TYPE[],
  seat: Seat,
  origin: Origin
): Interval.Interval =>
  Interval.unionAll(
    ...counted(conts, origin).map((s) => seatedInterval(s, seat))
  );

/** The cross-section of an overlay: at each u, the union of the seated
 *  cross-sections of the children that count, as {@link seatedUnion} is the
 *  union of their intervals. */
const seatedProfileUnion = (
  conts: CONTINUOUS_TYPE[],
  seat: Seat,
  origin: Origin
): Fun<Interval.Interval> | undefined => {
  const children = counted(conts, origin);
  // Children with no profile are boxes, and the union of boxes is the box of
  // the union, which the interval already is. Skipping them saves building
  // a constant function per child of a large overlay (a scatter's points).
  if (!children.some((s) => s.profile !== undefined)) return undefined;
  const parts = children.map((s) => seatedCrossSection(s, seat));
  return record({
    min: lowerEnvelope(parts.map((p) => field(p, "min"))),
    max: upperEnvelope(parts.map((p) => field(p, "max"))),
  });
};

/**
 * The one overlay fold: the union of the children's seated intervals, with
 * the origin the operator gives the result and the children's measures
 * unified as types, whatever their origin (a clash is an error; see
 * {@link joinUnits}), and at each u across, the union of their
 * cross-sections ({@link CONTINUOUS_TYPE.profile}). Children that all hold
 * amounts on both sides of 0 still do together, when the result has a 0.
 */
function overlay(
  conts: CONTINUOUS_TYPE[],
  seat: Seat,
  origin: Origin,
  site: MeasureSite
): UnderlyingSpace {
  const measure = joinAllUnits(
    conts.map((s) => s.measure),
    true,
    site
  );
  const space = withVector(
    CONTINUOUS(seatedUnion(conts, seat, origin), origin, measure),
    allHaveVector(conts)
  );
  const profile = seatedProfileUnion(conts, seat, origin);
  return mirrored(
    withCells(
      profile === undefined ? space : withProfile(space, profile),
      mergeCells(conts.map((s) => s.cells))
    ),
    origin !== "none" && allMirrored(conts)
  );
}

/**
 * Union child underlying spaces along one axis for overlay-style operators
 * (layer, Porter-Duff). ORDINAL children with a non-empty domain take
 * precedence: if any such child exists, returns ORDINAL(union of keys).
 * Otherwise the result is the {@link overlay} of the continuous children,
 * each seated on its baseline, with the origin {@link overlayOrigin} gives
 * it. UNDEFINED children carry no opinion and are ignored throughout.
 */
export function unionChildSpaces(
  children: Size<UnderlyingSpace>[],
  axis: 0 | 1
): UnderlyingSpace {
  // ORDINAL with an empty/missing domain is a "no-position" placeholder
  // (e.g. from image shapes without a data-bound position), not a real axis.
  // Ignore those so sibling continuous contributions still count.
  const ordinals = children
    .map((c) => c[axis])
    .filter(isORDINAL)
    .filter((o) => o.domain && o.domain.length > 0);
  if (ordinals.length > 0) {
    const keys = new Set<string>();
    for (const ord of ordinals) {
      if (ord.domain) for (const k of ord.domain) keys.add(k);
    }
    // Carry the grouping fields through the union so a category axis keeps
    // naming itself off its own space — e.g. a `layer` wrapping a
    // `spread(lake)` preserves "lake".
    const titles = ordinals.reduce<string[]>(
      (acc, o) => unionInOrder(acc, o.titles ?? []),
      []
    );
    // Anonymous only if EVERY unioned ordinal is anonymous — one semantically
    // keyed child makes the union a real category axis.
    const anonymous = ordinals.every((o) => o.anonymous);
    // Over cells only if every unioned ordinal is: a union with a plain
    // category key is a plain category axis.
    const cells = mergeAxisCells(ordinals.map((o) => o.cells));
    // Its keys are a loop only if every unioned ordinal's are, and ordered
    // only if every one's follow each other.
    const orders = new Set(ordinals.map((o) => o.keyOrder));
    const keyOrder = orders.has(undefined)
      ? undefined
      : orders.has("ordered")
        ? "ordered"
        : "cyclic";
    return {
      kind: "ordinal",
      domain: Array.from(keys),
      titles: titles.length > 0 ? titles : undefined,
      anonymous,
      ...(cells !== undefined ? { cells } : {}),
      ...(keyOrder ? { keyOrder } : {}),
    };
  }

  const axisSpaces = children.map((c) => c[axis]);
  const conts = axisSpaces.filter(isCONTINUOUS);
  if (conts.length === 0) return UNDEFINED;
  return overlay(conts, "baseline", overlayOrigin(axisSpaces), {
    axis,
    where: "where marks are drawn on top of each other",
  });
}

/** The origin of an overlay of `spaces` (each seated on its baseline): pinned
 *  when any is pinned (the overlay has a concrete position, and its free
 *  members sit at data 0); free when every one with an opinion is free (a
 *  magnitude overlay, still placeable by its parent); none otherwise. A
 *  non-continuous member with an opinion (an empty `ORDINAL([])` from an
 *  unresolved `ref()`) has an unknown position, so it keeps the overlay from
 *  being free. UNDEFINED members carry no opinion. */
const overlayOrigin = (spaces: UnderlyingSpace[]): Origin => {
  const opinions = spaces.filter((s) => !isUNDEFINED(s));
  if (opinions.some((s) => originIs(s, "pinned"))) return "pinned";
  return opinions.every((s) => originIs(s, "free")) ? "free" : "none";
};

/**
 * The underlying space of an alignment axis: the {@link overlay} of the
 * children as the alignment seats them (on their baselines for `baseline`,
 * by their boxes otherwise). UNDEFINED children carry no opinion, as in an
 * overlay; any other non-continuous child (an ORDINAL) leaves the axis with
 * no continuous fold (UNDEFINED).
 *
 * Alignment establishes a shared baseline; it does not place it. So the
 * result's origin is the overlay's ({@link overlayOrigin}): free when every
 * child is free (a bar chart's bars, lined up on one baseline, are still one
 * magnitude a parent can place), pinned when a child is (it fixes the
 * position), and none when a child has no origin. `middle` drops it
 * (centering scrambles baselines). What places a free baseline is placement:
 * a parent constraint, a data anchor, or the scope root (see
 * `ScopeRegistry.solveScope`).
 */
export function resolveAlignmentSpace(
  spaces: UnderlyingSpace[],
  alignment: Alignment,
  axis: 0 | 1
): UnderlyingSpace {
  const opinions = spaces.filter((s) => !isUNDEFINED(s));
  const conts = opinions.filter(isCONTINUOUS);
  if (conts.length === 0 || conts.length !== opinions.length) return UNDEFINED;
  const origin: Origin = alignment === "middle" ? "none" : overlayOrigin(conts);
  return overlay(conts, alignment === "baseline" ? "baseline" : "box", origin, {
    axis,
    where: "where marks are lined up",
  });
}

/**
 * The claim of an {@link overlay} with result type `space`: the children's
 * claims seated as their types are. Every claim is measured from data 0, so a
 * child at its own data coordinates reaches its own ascent above the shared 0
 * and its own descent below it; a continuous child placed elsewhere is its
 * box, `[0, width]`; and a child with no data coordinates (a text, a box of
 * literal size) sits at the overlay's origin, so it reaches its own ascent
 * and descent about it. So the pixel overhead the children carry (spacing,
 * padding) stays in the claim even though it is no part of the data
 * interval. The result keeps the larger reach on each side of 0, so a parent
 * can σ-solve it with every intercept intact.
 *
 * A result with no data coordinates (ordinal or undefined) still claims when
 * a child with no data coordinates does (a spread of magnitudes, whose room is
 * σ-dependent, or a box with a pixel size of its own): each such child sits at
 * the origin, so the claim is the envelope of their reaches. A continuous child
 * of such a result is no part of it on this axis (the type folded no
 * continuous space from it), so neither is its claim. With no such child
 * there is no claim.
 *
 * The plot's claim (`GoFishNode.resolvePlotExtent`) folds the same way,
 * given each child's plot claim as `plot`: a child seated at its own data or
 * at the origin sits where it does whatever its box, so it reaches as far as
 * its plot (undefined: it has none, and reaches nothing). A child seated by
 * its box is placed by the whole of it, so it counts whole, as a chain's
 * parts do.
 */
function overlayClaim(
  children: {
    space: UnderlyingSpace;
    extent: Extent | undefined;
    plot?: Extent | undefined;
  }[],
  seat: Seat,
  space: UnderlyingSpace,
  plots: boolean = false
): Extent | undefined {
  // How far a child seated where it does whatever its box reaches.
  const reach = (c: { extent?: Extent; plot?: Extent }) =>
    plots ? c.plot : c.extent;
  if (!isCONTINUOUS(space)) {
    const boxes = children
      .filter((c) => c.extent !== undefined && !isCONTINUOUS(c.space))
      .map(reach)
      .filter((e): e is Extent => e !== undefined);
    return boxes.length === 0 ? undefined : hullExtent(...boxes);
  }
  const above: Pwl.Value[] = [];
  const below: Pwl.Value[] = [];
  for (const c of children) {
    const { space: s, extent } = c;
    if (extent === undefined) continue;
    if (isCONTINUOUS(s) && !atOwnData(s, seat)) {
      above.push(extent.width);
      below.push(Pwl.ZERO);
      continue;
    }
    // A child at its own data reaches its own ascent above the shared 0
    // and its descent below; a box with no data sits at the overlay's
    // origin and reaches the same about it.
    const r = reach(c);
    if (r === undefined) continue;
    above.push(r.ascent);
    below.push(r.descent);
  }
  if (plots && above.length === 0) return undefined;
  return Extent(Pwl.envelope(above), Pwl.envelope(below));
}

/** The size claim of a {@link unionChildSpaces} overlay, given the overlay's
 *  resolved type `space` ({@link overlayClaim}). */
export function unionChildExtents(
  childExtents: Size<Extent | undefined>[],
  childSpaces: Size<UnderlyingSpace>[],
  axis: 0 | 1,
  space: UnderlyingSpace
): Extent | undefined {
  return overlayClaim(
    childSpaces.map((c, i) => ({
      space: c[axis],
      extent: childExtents[i][axis],
    })),
    "baseline",
    space
  );
}

/** The size claim of a {@link resolveAlignmentSpace} result `space`
 *  ({@link overlayClaim}), or its plot's claim given the children's plot
 *  claims `childPlots`. */
export function resolveAlignmentExtent(
  childExtents: (Extent | undefined)[],
  childSpaces: UnderlyingSpace[],
  alignment: Alignment,
  space: UnderlyingSpace,
  childPlots?: (Extent | undefined)[]
): Extent | undefined {
  return overlayClaim(
    childSpaces.map((s, i) => ({
      space: s,
      extent: childExtents[i],
      plot: childPlots?.[i],
    })),
    alignment === "baseline" ? "baseline" : "box",
    space,
    childPlots !== undefined
  );
}
