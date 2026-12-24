// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Flattening the Scenegraph — /internals/layout/coord-flattening
// </gofish-wiki>

import { GoFishAST } from "../_ast";
import { GoFishNode, type ToPixel } from "../_node";
import type { DisplayList } from "gofish-ir";
import {
  axisScopeFor,
  BASE_AXIS_SCOPE,
  displayTranslate,
  elaborateOwnDims,
  FancyDims,
  Interval,
  Size,
  type SpaceDeclaration,
} from "../dims";
import {
  lengthIn,
  rejectLength,
  type Length,
  type LengthValue,
} from "../length";
import { bakeChildren } from "./bake";
import * as IntervalLib from "../../util/interval";
import { computeSize } from "../../util";
import {
  UnderlyingSpace,
  UNDEFINED,
  isCONTINUOUS,
  continuousInterval,
  CONTINUOUS,
} from "../underlyingSpace";
import { boxExtent, Extent, hullExtent, impliedExtent } from "../extent";
import * as Pwl from "../solver/pwl";
import {
  unionChildExtents,
  unionChildSpaces,
} from "../graphicalOperators/alignment";
import { axisScale, scalesData, type AxisMap } from "../domain";
import { reflectInterval, yDirection } from "../axisDirection";
import {
  getScopeRegistry,
  seatInScope,
  seatOrigin,
  type ScopeSolution,
} from "../solver/scopes";
import {
  coordGuides,
  readGuideOptions,
  type GridOptions,
  type GuideRead,
  type Guides,
  type GuideSet,
} from "../axes/coordGuides";
import { createNodeOperator } from "../withGoFish";
import { axisOfCoordinate, coordinateMap, type Affine } from "./coordinateMap";
import { joinAllUnits, valueUnits } from "../underlyingSpace";
import type { MaybeValue } from "../data";
import { computeTransformedBoundingBox } from "./coordUtils";
import { readOperand } from "./operand";
import { itemsBox } from "../displayList/reach";
import { planPlacement, planPlacementInChild } from "../solver/plan";
import { GoFishRef } from "../_ref";
import type { Outline } from "../geometry/outline";
import { empty, flipY, union, type BoundingBox } from "../../util/bbox";
import type { CoordAxesOptions } from "../gofish";
import type { HasEnds, HasUnit } from "../schema";
import { checkLengths } from "./axisEnds";
import { measuredInPixels, PIXEL } from "../measure";
import { noRing, pastBudget, warnLayout } from "../layoutWarnings";

/**
 * The traits one axis of a coordinate space's domain has: a record keyed by
 * trait name, as a column type is (`ColumnType` in schema.ts). `HasEnds` is a
 * column's own record. `HasCycle` also says how long a turn is, since a space
 * may show less than one, and a column's domain is its turn. `HasZero` is the
 * axis's own: a column has a zero when its unit names no difference unit
 * (`HasUnit`). `HasZero` and `HasCycle` say what the coord's fit (`fitAxis`)
 * must preserve on that axis, and `HasEnds` which values it can hold. Each is
 * optional and independent of the others. An axis with none of them
 * (identity, wavy and geo axes) may shift and scale: its content fits the
 * budget as at the root, so its claim, pixel offsets included, starts at the
 * start of the budget.
 */
export type AxisTraits = {
  /**
   * Coordinate 0 is a fixed point (the polar center, radius 0). The
   * content's data starts there, whatever value it starts at, and a literal
   * pixel offset stays a distance from it, so a ring moved out with
   * `.translate()` keeps its gap. No content reaches below 0, so an offset
   * inward is taken up as on an axis with no traits.
   */
  HasZero?: Record<string, never>;
  /**
   * The axis is a loop: one `period`, in coordinate units, is one full
   * turn (2π for a polar angle). Coordinate 0 is a fixed angle (the polar
   * baseline angle), and data 0 sits there, whatever the data range, so a
   * centered stack centers on the baseline angle. The space may show less
   * than one period (its `sweep`), and then its two ends do not meet
   * (`isFullTurn`).
   */
  HasCycle?: { period: number };
  /**
   * The axis has ends, declared as a column's are (`HasEnds` in schema.ts),
   * from coordinate 0. A length drawn from 0 and a share of a whole must lie
   * within them (`axisEnds.ts`), or it is an error. The content is scaled to
   * the axis, so the end that data values can be held to is 0: polar's
   * radius and a ternary space's shares are never below it.
   */
  HasEnds?: HasEnds;
};

/**
 * A coordinate space. Its `transform` is MATH-HANDED: it maps a point of the
 * coordinate space, whose y runs upward, to a point of the plane, whose y
 * also runs upward (polar's θ is measured counter-clockwise from 3 o'clock,
 * geo's north is up). The `coord` node is where that meets the canvas: it
 * gives its interior the coordinate space's upward y as its axis order (see
 * `axisDirection.ts`), and reflects y on the way in and out (`inPixels`) so
 * the warped geometry lands in y-down pixels.
 */
export type CoordinateTransform = {
  type: string;
  transform: (point: [number, number]) => [number, number];
  // inferDomain: ({ width, height }: { width: number; height: number }) => Interval[];
  domain: [Interval, Interval];
  /**
   * The coordinates this space declares for its subtree, in axis order
   * (polar: `theta`, `r`; geo: `lon`, `lat`; `x`, `y` for a space that
   * names none, {@link coordinatesOf}), each a {@link Coordinate}. Their
   * names are, on top of the `x`/`y` every
   * space has, the only names a mark's `dims` option, an operator's `dir`
   * and the `axes` and `grid` options may use inside this space.
   *
   * The first two coordinates are the box's two axes, in order: they are
   * what `transform` takes. A third, if any, is a function of the box point
   * ({@link Dependent}): the box has two dimensions, so a third coordinate
   * is not free (a ternary space's `c` is 100 less `a` and `b`). The
   * coordinates and the box are one map ({@link coordinateMap}), which places
   * a point, a polygon's data ring and the guides.
   */
  coordinates?: [Coordinate, Coordinate] | [Coordinate, Coordinate, Dependent];
  /**
   * Set by the polar family (`polar()`, `clock()`; see `polarPreset`): axis 0
   * is an angle θ and axis 1 a radius r. Polar geometry (petals, the arc
   * sampling of a warped box) applies only here.
   */
  polar?: true;
  /**
   * Hole radius in pixels or a percentage of the outer radius (polar family).
   * Default 0 (filled disc). `coord.layout` insets the radial range by this.
   */
  innerRadius?: number | Length | LengthValue;
  /**
   * How the space turns its pixel allocation into the coordinate budget its
   * children lay out in. Absent ⇒ the polar-family rule: an angular budget
   * (`domain[0].size`) by a radial budget (half the shorter side, less padding
   * and the donut hole).
   *
   * A space whose coordinate units ARE its data units (`geo`: degrees)
   * implements this instead. It is handed the resolved data window and returns
   * the budget in those units plus the transform that maps the budget onto the
   * pixel box — which is what makes the children's position scale the identity
   * in data units, with no nicing, zero inclusion or padding, since the domain
   * and the range then have the same width by construction.
   *
   * A space built from a shape (`along`, `envelope`) or whose map reads the
   * fitted content (`spiral`) implements it too, with a budget in its own
   * units that the content is fit to like any axis: it reads no window, so
   * its content may be ordinal. `fit` hands it the shape it reads
   * (`operand`) and the scopes that fit the content to a budget
   * (`scopes`), solved when called, so an option may be in data units.
   */
  fit?: (args: {
    size: [number, number];
    padding: number;
    /** The data window on each axis, read when the space asks for it: a
     *  space that lays out in data units has one, and reading it where
     *  nothing in scope carries a continuous position is an error. */
    readonly window: [IntervalLib.Interval, IntervalLib.Interval];
    /** What the content holds on each axis, its resolved space: a space
     *  whose map depends on whether an axis holds lengths or positions
     *  (`along`) reads it. */
    readonly spaces: readonly [
      UnderlyingSpace | undefined,
      UnderlyingSpace | undefined,
    ];
    /** The room the content claims on `axis` when it is all pixels, with no
     *  data in it (a lane of pixel bars); 0 when it holds nothing (no rows);
     *  undefined when it scales with the data or fills the room. */
    pixels: (axis: 0 | 1) => number | undefined;
    /** The shape the space reads ({@link CoordinateTransform.operand}): the
     *  outlines it draws, in its own box (pixels, y down, the box's top-left
     *  corner at 0), and the box's size. The box is the space's plot: an
     *  inline shape is laid out in the room inside the padding, and a
     *  shape drawn elsewhere (a `ref`) is its box there, which the space
     *  lands on. Absent for a space that reads none. */
    operand?: { outlines: Outline[]; size: [number, number] };
    /** The scopes that fit the content to `budget` on each axis, solved
     *  when called: a space whose map reads its content's scales (an
     *  option in data units) builds the map from them. */
    scopes: (
      budget: [number, number]
    ) => readonly [ScopeSolution | undefined, ScopeSolution | undefined];
  }) => {
    budget: [number, number];
    transform: (point: [number, number]) => [number, number];
    /**
     * The window's extent in PIXELS under `transform` — the very measurement
     * `fit` already had to take to compute its scale factor, handed back so the
     * framed screen bbox below is the same box the fit was computed against.
     * Measuring it a second time out here would not give the same answer: a
     * projection's extremum can sit strictly inside the window (Equal Earth is
     * widest at the equator), which the boundary-only sampler misses, so the
     * centering would be computed against a box smaller than what is drawn.
     */
    extent: { width: number; height: number };
    /**
     * The image of the whole budget under `transform`, in pixels, where it
     * reaches past `extent`: the band of an `along` beside its path, drawn
     * past the path, which is the plot. Absent: the extent holds it.
     */
    image?: BoundingBox;
    /** Which way the surface faces the reader at a point of the budget
     *  ({@link CoordinateTransform.facing}). */
    facing?: (point: [number, number]) => number;
    /** The edge of what is seen, in the budget
     *  ({@link CoordinateTransform.outline}). */
    outline?: [number, number][];
  };
  /**
   * Which way the space's surface faces the reader at a point, in the
   * frame `transform` reads (a geo projection onto a solid): positive where
   * it faces the reader, negative where it faces away. What is drawn
   * through the space is cut where it changes sign, and only the part that
   * faces the reader is drawn (`adaptiveResamplePath`); a mark placed at a
   * point that faces away is not drawn. Set by `fit`. Absent: every point
   * faces the reader.
   */
  facing?: (point: [number, number]) => number;
  /**
   * The edge of what is seen, a closed ring of points in the frame
   * `transform` reads, in order around it. A closed shape that `facing`
   * cuts is joined along it, and the space's grid draws it. Set by `fit`.
   */
  outline?: [number, number][];
  /**
   * The frame of a space that frames a window it declares (`geo`'s lon/lat
   * box, `ternary`'s), in the plane `transform` maps to: the box of the
   * window's image. What is drawn through the space is cut to it
   * (`cutPath`), as a map is cut to its frame. Set by `coord`. Absent:
   * nothing is cut there, as under a space whose frame is only the budget
   * it fits its content to (`along`, `envelope`, `spiral`).
   */
  frame?: BoundingBox;
  /**
   * The shape the space reads to build its map, and never draws
   * (`Coord.along(path)`, `Coord.envelope(shape)`): an inline shape (a
   * mark, or a chart that draws one), laid out in the coord's room, so a
   * shape with no size of its own fills it; or a `ref` to a mark drawn
   * elsewhere, read where it is laid out, and the coord lands on it. The
   * layer that holds the coord makes it a node; `fit` reads its outlines.
   */
  operand?: unknown;
};

/**
 * One coordinate of a space: its name, its traits, and the data window the
 * space imposes on it.
 */
export type Coordinate = {
  /** The name the coordinate is written by inside the space (`theta`). */
  name: string;
  /**
   * What the coord's fit must preserve on this coordinate ({@link
   * AxisTraits}), the one thing that decides how the coord fits its content
   * to it. Absent: none. The polar family declares
   * `{ HasCycle: { period: 2π } }` for θ, and
   * `{ HasZero: {}, HasEnds: { min: 0 } }` for r.
   */
  traits?: AxisTraits;
  /**
   * A data window the space imposes on this coordinate, replacing the union
   * of its children's POSITION domains (e.g. `geo`'s explicit lon/lat box).
   * Absent: the children's.
   */
  window?: IntervalLib.Interval;
  /**
   * What the coordinate is measured in: the unit of the budget the space
   * lays its content out in on this coordinate (`fit`). Absent: pixels, a
   * length on the screen (polar's radius, a path's lanes, a linear or wavy
   * space's x and y). A coordinate that is not one says so: polar's angle and a
   * spiral's turn in radians (`RADIAN`), geo's longitude and latitude in
   * degrees (`DEGREE`), a ternary space's shares in percent (`PERCENT`).
   *
   * A pixel size is a length only on a coordinate measured in pixels. On
   * any other, a mark sized in pixels has no edges for a relation to read,
   * and placed by its middle it is a point of the space, drawn at its pixel
   * size at the mapped point (`GoFishNode.pointSize`). A box's aspect lock holds only between sizes
   * in one unit (`lockAspect` in dims.ts). The space's guides tick on the
   * unit's steps (`HasUnit.steps`, a degree's 15 and 30) where the
   * content's own unit has none.
   */
  unit?: HasUnit;
};

/**
 * A coordinate that is not an axis of the box: an affine function of the box
 * point, in data units (`of`), read on its own `window`, since no content
 * is laid out along it to give it one. A point is written in every
 * coordinate at once and scaled to satisfy the relation the three have
 * (`pointOf` in coordinateMap.ts). Its data units are the box's, through the
 * scopes' maps, so a space with one frames its own window (`fit`).
 */
export type Dependent = Coordinate & {
  of: Affine;
  window: IntervalLib.Interval;
};

/** The coordinates of a space, in order: `x` and `y`, in pixels, for a
 *  space that names none of its own. */
export const coordinatesOf = (t: CoordinateTransform): Coordinate[] =>
  t.coordinates ?? [{ name: "x" }, { name: "y" }];

/** Where a chart nested in a coord's content lies on one axis of its box,
 *  in the coord's coordinates: its box, and the frame it places its
 *  content in (`nestedGuides`). */
type ChartWindow = {
  window: [number, number];
  scope: AxisMap | undefined;
};

/** A chart in a coord's content that says its own guides, with its
 *  options read per coordinate (`saidCharts`). */
type SaidChart = { chart: GoFishNode; read: GuideRead[] };

/** The two axes, for the loops that walk both. */
const AXES = [0, 1] as const;

/** A coord's interior once fit and laid out (`fitInterior`): the transform
 *  its content lowers through, and two boxes on the plane (math-handed):
 *  its window's, what it fits to its plot (the image of its budget: a
 *  polar disc or fan; a framed space's extent: a map's window, the shape
 *  an `along` or `envelope` is built on, a spiral), and that of all it
 *  draws, its content, its guides and the labels its content draws
 *  included. Both hold the outlines drawn inside. A space
 *  that lands on a shape drawn elsewhere (a `ref` operand) has that shape's
 *  box (`landsOn`): its top-left corner in the coord's own frame, in pixels
 *  with y down, and its size. Its plane is that box, y up from its bottom
 *  edge. */
type Interior = {
  transform: CoordinateTransform;
  window: BoundingBox;
  drawn: BoundingBox;
  landsOn?: { at: [number, number]; size: [number, number] };
};

/**
 * Where a coord's box lies on one axis of the plane, from its interior's
 * boxes (`window`, `drawn`: `[min, max]` there): its size, and the offset
 * that takes a plane point into it. With a plot (`plot`, its size of its
 * own, the room it fills, or the box of the shape it lands on), the box is
 * the plot and all the coord draws past it, as a Cartesian chart's box is
 * its plot and the axes around it, with the plane moved `shift` into the
 * plot: by default the window is centered in it. With no plot the box is
 * the tight box of what it draws.
 */
const boxOnAxis = (
  window: [number, number],
  drawn: [number, number],
  plot: number | undefined,
  shift = plot === undefined
    ? 0
    : (plot - (window[1] - window[0])) / 2 - window[0]
): { size: number; offset: number } => {
  if (plot === undefined)
    return { size: drawn[1] - drawn[0], offset: -drawn[0] };
  const lo = Math.min(0, drawn[0] + shift);
  const hi = Math.max(plot, drawn[1] + shift);
  return { size: hi - lo, offset: shift - lo };
};

/**
 * Whether `iv`, an interval on one axis of a space that frames its own
 * window, in coordinates, lies wholly past that frame, `[0, size]`. Such a
 * space does not draw what does (`pastFrame`), and does not tick a key
 * whose band does (`coordGuides.tsx`). Something only partly past is drawn.
 */
export const whollyPastFrame = (
  iv: IntervalLib.Interval,
  size: number
): boolean => !IntervalLib.overlaps(iv, { min: 0, max: size });

/** A point of the interior, in y-down pixels, through the math-handed `t`
 *  ({@link inPixels}). */
const pointInPixels = (
  t: CoordinateTransform,
  [x, y]: [number, number]
): [number, number] => {
  const [px, py] = t.transform([x, -y]);
  return [px, -py];
};

/**
 * A math-handed transform as the coord's interior lowers through it: the
 * interior stores its geometry in y-down pixels (y = −coordinate y), and the
 * plane point comes back in y-down pixels too. The one place a coordinate
 * space's handedness meets the canvas's.
 */
export const inPixels = (t: CoordinateTransform): CoordinateTransform => {
  const { facing, outline, frame } = t;
  return {
    ...t,
    transform: (p) => pointInPixels(t, p),
    facing: facing && (([x, y]) => facing([x, -y])),
    outline: outline?.map(([x, y]) => [x, -y]),
    frame: frame && flipY(frame),
  };
};

export const coord = createNodeOperator(
  (
    {
      key,
      transform: coordTransform,
      grid,
      axes,
      padding = 0,
      operand,
      ...fancyDims
    }: {
      key?: string;
      transform: CoordinateTransform;
      /** The node the space reads its shape from (`transform.operand`,
       *  made a node by the layer that holds the space). */
      operand?: GoFishAST;
      grid?: GridOptions;
      axes?: CoordAxesOptions;
      padding?: number;
    } & FancyDims<number | LengthValue>,
    children: GoFishAST[]
  ) => {
    rejectLength("a coordinate space's padding", padding);
    // A length for its box's size (a polar chart's `w: percent(50)`) is laid
    // out in the room it is given, once it is in its tree (#1176 step 6).
    const own = elaborateOwnDims<number>(fancyDims);
    const { dims } = own;
    // The node's children are the operand, first, then the content. The
    // operand is a child so that it is in the tree (a `ref` resolves its
    // target there, a shape reads its scope), but it is not content: the
    // space lays it out in its room, reads it, and never draws it.
    const ofContent = <T,>(xs: readonly T[]): T[] =>
      operand === undefined ? [...xs] : xs.slice(1);
    /** Whether `n` is the operand or inside it: read, never drawn. */
    const readNotDrawn = (n: GoFishAST): boolean => {
      for (let c: GoFishAST | undefined = n; c; c = c.parent)
        if (c === operand) return true;
      return false;
    };
    // THE discriminator: does this space frame its own window? A `fit`-ted space
    // (geo) lays out in a data window, so its budget IS the frame — which decides
    // the budget rule, the box, the culling frame and whether the polar overlays
    // apply. One test, so those four cannot drift apart. (`coordTransform.fit` is
    // re-tested where the call needs the narrowing.)
    const framesOwnWindow = coordTransform.fit !== undefined;
    // A space that frames a window it declares on an axis of its box (`geo`'s
    // lon/lat box, `ternary`'s) cuts what it draws at that window's frame.
    // One whose frame is only the budget it fits its content to (`along`,
    // `envelope`, `spiral`) does not: what it draws past the budget's image
    // (a band beside a path, a label) is meant to be drawn.
    const framesDeclaredWindow =
      framesOwnWindow &&
      AXES.some((a) => coordinatesOf(coordTransform)[a].window !== undefined);
    // A space whose operand is a `ref` lands on a shape drawn elsewhere: its
    // plot is that shape's box, and it reads the shape where it is laid out.
    const onRef = operand instanceof GoFishRef;
    // The axes and grid lines the chart asked for, per coordinate, keyed by
    // the coordinate's names (`coordGuides`).
    const coordinates = coordinatesOf(coordTransform);
    const dependents = coordinates.slice(2) as Dependent[];
    const map = coordinateMap(dependents.map((c) => c.of));
    // What each coordinate is written with, heard from the points placed in
    // it (`PointCoordinates.wrote`): the quantity a coordinate that is not an
    // axis reads, for its axis's title.
    const written: MaybeValue<number>[][] = coordinates.map(() => []);
    const guideNames = coordinates.map((c) => c.name);
    // The names this space declares for its subtree (polar `theta`, `r`),
    // which `resolveAliases` reads to rebind the axis-name scope there.
    // Its own `axes` and `grid` are keyed in that scope, as a mark's `dims`
    // inside it are.
    const spaceDeclaration: SpaceDeclaration = {
      coordinates,
      sweep: AXES.map((axis) =>
        coordinates[axis].traits?.HasCycle === undefined
          ? undefined
          : coordTransform.domain[axis].size
      ) as Size<number | undefined>,
      // Coordinates that are not each an axis take a point in all of them.
      point:
        map.dependency === undefined
          ? undefined
          : {
              names: guideNames,
              map,
              ends: coordinates.map((c) => c.traits?.HasEnds),
              space: coordTransform.type,
              wrote: (k, v) => written[k].push(v),
            },
      type: coordTransform.type,
      operand,
    };
    const nameScope = axisScopeFor(spaceDeclaration, BASE_AXIS_SCOPE);
    // The radius of the hole (polar family), as a value in the outer radius.
    const holeIn = (outer: Pwl.Value) =>
      lengthIn(coordTransform.innerRadius ?? 0, () => outer);
    const hole = holeIn(Pwl.affine(1, 0));
    const hasHole = !(Pwl.isConstant(hole) && Pwl.at(hole, 0) === 0);
    /** The outer and inner radius of the disc a plot of this size holds
     *  (polar family). A hole of fixed pixels keeps them in any plot, so it
     *  can be the larger (`noRing`). */
    const radiiIn = ([w, h]: [number, number]) => {
      const outer = Math.max(0, Math.min(w, h) / 2 - padding);
      return {
        outer,
        inner: Math.max(0, Pwl.at(holeIn(Pwl.constant(outer)), 0)),
      };
    };
    const guideRead = readGuideOptions(axes, grid, guideNames, nameScope);
    const guidesOn = guideRead.some((g) => g.on || g.grid);
    const guidesRef: { current: Guides | undefined } = { current: undefined };
    const spaceRef: { current: Size<UnderlyingSpace> | null } = {
      current: null,
    };
    // The transform as `layout` resolved it — the donut-hole radial shift, or a
    // `fit`-ted space's budget-to-pixels map. `lower` must warp content through
    // exactly the transform the layout measured against, so it is stashed here
    // rather than rebuilt from `renderData` (the fitted map is a closure, not
    // data). Defaults to the declared transform until layout runs.
    const transformRef: { current: CoordinateTransform } = {
      current: coordTransform,
    };
    // The coordinate budget `layout` handed the children, for a FRAMED space
    // (one that declares its own window — see `cull` in `lower`). Null for the
    // polar family, whose budget is the content, not a frame.
    const frameRef: { current: [number, number] | null } = { current: null };
    // The outlines drawn inside the space (`GoFishNode.strokeOverhang`) are
    // in pixels, while the space lays its interior out in its own
    // coordinates, so the claim walk cannot tell which shape reaches the
    // space's edge. The largest outline inside bounds them all: the space
    // fits its content that much inside its box and widens the box it
    // measures by it, so its box holds every outline it draws. A space that
    // frames its own window (geo) clips what its window leaves out, as a map
    // frame does, outlines included. The search goes into a space nested
    // inside it too: the nested space's box is in this space's coordinates,
    // not pixels, so the outlines it holds are not room in this box. Read
    // once per claim pass, in `resolveExtent`, which `layout` resolves
    // first.
    let outline = 0;
    // The charts in the content that say their own guides (`saidCharts`),
    // found once per claim pass, as `outline` is: the content and the
    // guides it says are fixed once the axis names are resolved.
    let said: SaidChart[] = [];
    // The interior the claim fit, at the room it fit it in, for `layout` to
    // take instead of fitting it again, as a sized layer's claim solves its
    // scope once and its layout reuses it (`solveFixed`).
    let claimed: { room: [number, number]; interior: Interior } | undefined;
    // The shape the space reads, laid out once, in the room it was first
    // read in (`operandIn`), and on which axes it fills that room.
    let operandRead:
      | {
          room: [number, number];
          read: ReturnType<typeof readOperand>;
          fills: [boolean, boolean];
        }
      | undefined;
    // The coord's box on each axis from its interior (`boxOnAxis`), with
    // `plot` the room it fills on that axis, if any: its size, the offset
    // that takes a plane point into it, and where it starts in the coord's
    // own frame, in its upward axis order (`start`). A coord that lands on
    // a shape (`Interior.landsOn`) has that shape's box as its plot, the
    // plane where the shape is. A placed min puts the plane point at
    // that min at the box's start, and the box is the tight box of what it
    // draws. Any other box starts at the coord's origin.
    const boxOn = (
      { transform, window, drawn, landsOn }: Interior,
      plot: [number | undefined, number | undefined]
    ) =>
      AXES.map((axis) => {
        const span = (b: BoundingBox): [number, number] =>
          axis === 0 ? [b.minX, b.maxX] : [b.minY, b.maxY];
        if (landsOn !== undefined) {
          const { at, size } = landsOn;
          const box = boxOnAxis(span(window), span(drawn), size[axis], 0);
          // The plane's origin in the coord's frame: the box's left edge on
          // x, and its bottom edge on y, read upward.
          const origin = axis === 0 ? at[0] : -(at[1] + size[1]);
          return { ...box, start: origin - box.offset };
        }
        const min = dims[axis].min;
        if (min === undefined)
          return {
            ...boxOnAxis(span(window), span(drawn), plot[axis]),
            start: 0,
          };
        const [lo, hi] = span(drawn);
        const at = transform.transform(
          axis === 0 ? [min, dims[1].min ?? 0] : [dims[0].min ?? 0, min]
        )[axis];
        return { size: hi - lo, offset: at - lo, start: 0 };
      });
    /** A box on the plane grown by the largest outline drawn inside. */
    const withOutline = (b: BoundingBox): BoundingBox => ({
      minX: b.minX - outline,
      maxX: b.maxX + outline,
      minY: b.minY - outline,
      maxY: b.maxY + outline,
    });
    const largestOutline = (): number => {
      if (framesOwnWindow) return 0;
      let largest = 0;
      const stack = [...children];
      for (let n = stack.pop(); n !== undefined; n = stack.pop()) {
        if (!(n instanceof GoFishNode)) continue;
        largest = Math.max(largest, n.reach);
        stack.push(...n.children);
      }
      return largest;
    };

    // The content's domain on `axis`, with its claim: the domain of its unit
    // in the scope around the coord, widened and niced as every sized node's
    // is (`KeyedDomains.scope`), so coords that share a unit draw one domain
    // across their own ranges. A declared window (geo's lon/lat box) is the
    // domain the author asked for, and stays.
    const sharedDomain = (
      axis: 0 | 1,
      space: UnderlyingSpace | undefined,
      claim: Extent | undefined
    ): [UnderlyingSpace | undefined, Extent | undefined] => {
      const keyed = coordNode.tryGetRenderSession()?.keyedDomains;
      return keyed === undefined || coordinates[axis].window !== undefined
        ? [space, claim]
        : keyed.scope(coordNode, axis, space, claim, false);
    };

    const coordNode = new GoFishNode(
      {
        type: "coord",
        key,
        resolveUnderlyingSpace: (
          childSpaces: Size<UnderlyingSpace>[],
          childNodes: readonly GoFishAST[]
        ) => {
          const children = ofContent(childSpaces);
          // A space may DECLARE its own data window per axis (geo's lon/lat
          // box), in which case it replaces the children's union — the window
          // is the frame the user asked for, not a summary of what is in it.

          // Per axis, the coord's fold is the overlay fold every layer uses
          // (`unionChildSpaces`), carrying this coord's transform, with one
          // rule of its own: a declared window pins a continuous axis to that
          // window, keeping the children's measure.
          const axisSpace = (axis: 0 | 1): UnderlyingSpace => {
            const union = unionChildSpaces(children, axis);
            if (!isCONTINUOUS(union)) return union;
            const window = coordinates[axis].window;
            return window
              ? CONTINUOUS(window, "pinned", union.measure, coordTransform)
              : { ...union, coordinateTransform: coordTransform };
          };
          // The coord roots its own σ-scope on both axes, resolved against
          // the budget it is given (`layout`): its children's positions are
          // in the coordinate space, not in its parent's. Their domains are
          // the scope's around it (`keyedDomains.ts`). It keeps its type for
          // its axes and their titles, drawn here, in `lower`, and reports
          // nothing upward: to its parent it is a pixel box.
          spaceRef.current = [axisSpace(0), axisSpace(1)];
          // The lengths the content draws from an axis's 0 lie within the
          // axis's ends.
          for (const axis of AXES) {
            const { name, traits } = coordinates[axis];
            if (traits?.HasEnds !== undefined)
              for (const c of ofContent(childNodes))
                checkLengths(c, axis, {
                  ends: traits.HasEnds,
                  name,
                  space: coordTransform.type,
                });
          }
          return [UNDEFINED, UNDEFINED];
        },
        // To its parent a coord is a pixel box. With a size of its own, in
        // pixels on both axes, that size is its plot, as a chart's is: its
        // content is fit to it here, once, and it claims the plot and what
        // it draws past it, its guides and labels (`boxOn`), so they take
        // room as a Cartesian chart's axes do. A space that lands on a shape
        // drawn elsewhere (a `ref` operand) has that shape's box, not one of
        // its own, and reads the shape where it is laid out, after this.
        // When nothing in it scales with the box it is given (a polar glyph
        // of literal radius, no axes, no size of its own), the box has a
        // size of its own (#493): its content transformed, which it claims.
        // Otherwise it fills what it is given.
        resolveExtent: (allExtents, allSpaces) => {
          const childExtents = ofContent(allExtents);
          const childSpaces = ofContent(allSpaces);
          outline = largestOutline();
          said = saidCharts(coordNode);
          claimed = undefined;
          const resolved = spaceRef.current;
          const w = coordNode.fixedSize(0);
          const h = coordNode.fixedSize(1);
          if (
            resolved !== null &&
            typeof w === "number" &&
            typeof h === "number" &&
            !onRef
          ) {
            const room: [number, number] = [w, h];
            claimed = { room, interior: fitInterior(coordNode, room) };
            const [x, y] = boxOn(claimed.interior, room);
            return [
              boxExtent(UNDEFINED, 0, x.size),
              boxExtent(UNDEFINED, 0, y.size),
            ];
          }
          if (
            resolved === null ||
            framesOwnWindow ||
            drawsGuides() ||
            dims[0].size !== undefined ||
            dims[1].size !== undefined ||
            hasHole
          )
            return [undefined, undefined];
          const claim = (axis: 0 | 1) =>
            unionChildExtents(childExtents, childSpaces, axis, resolved[axis]);
          const r = claim(1);
          const theta = sharedDomain(0, resolved[0], claim(0))[1];
          if (r === undefined || !Pwl.isConstant(r.width) || !theta)
            return [undefined, undefined];
          // The angle fills the angular budget, as `layout` fits it.
          const budget = coordTransform.domain[0].size ?? 2 * Math.PI;
          const sigma = Pwl.isConstant(theta.width)
            ? 0
            : Pwl.solve(theta.width, budget);
          if (sigma === undefined) return [undefined, undefined];
          const box = computeTransformedBoundingBox(
            -Pwl.at(theta.descent, sigma),
            Pwl.at(theta.ascent, sigma),
            -Pwl.at(r.descent, 0),
            Pwl.at(r.ascent, 0),
            coordTransform
          );
          return [
            boxExtent(UNDEFINED, 0, box.maxX - box.minX + 2 * outline),
            boxExtent(UNDEFINED, 0, box.maxY - box.minY + 2 * outline),
          ];
        },
        layout: (size, scales, _laidOut, node) => {
          // The claim pass reads the outline inside the space (`outline`).
          node.resolveExtent();
          // An explicit `w`/`h` is the coord's box, as it is a layer's (#535).
          // A length's box is its pixels where its room is known before the
          // solve, and the room it is given where it is a share of its scope
          // (`fixedSize`).
          const sized = [
            node.fixedSize(0) !== undefined,
            node.fixedSize(1) !== undefined,
          ];
          const origW =
            computeSize(node.fixedSize(0), scales?.[0]?.sigma ?? 1, size[0]) ??
            size[0];
          const origH =
            computeSize(node.fixedSize(1), scales?.[1]?.sigma ?? 1, size[1]) ??
            size[1];
          // The interior the claim fit at this room, or a fresh fit.
          const ready = claimed;
          claimed = undefined;
          // With guides, or a size of its own on an axis, and no placed
          // min, the coord has a plot on that axis: its content is
          // centered in it, and its box is the plot and what it draws past
          // the plot, its guides and labels, as a Cartesian chart's box is
          // its plot and its axes (`boxOn`). Otherwise (a placed min, or no
          // guides and no size, e.g. pie glyphs in a scatter) the coord is
          // the tight box of what it draws.
          const guided = drawsGuides();
          const plotOf = (
            p: [number, number]
          ): [number | undefined, number | undefined] => [
            guided || sized[0] ? p[0] : undefined,
            guided || sized[1] ? p[1] : undefined,
          ];
          // The plot is its size of its own, or, with none on an axis, the
          // largest whose box fits the room it is given (`solvePlot`). A
          // space that lands on a shape drawn elsewhere has that shape's box.
          const room: [number, number] = [origW, origH];
          const free: [boolean, boolean] = [
            !sized[0] && !onRef,
            !sized[1] && !onRef,
          ];
          const reuse =
            ready !== undefined &&
            ready.room[0] === origW &&
            ready.room[1] === origH;
          const solved =
            !reuse && (free[0] || free[1])
              ? solvePlot(node, room, free, plotOf)
              : undefined;
          const plot = solved?.plot ?? room;
          const interior = reuse
            ? ready.interior
            : fitInterior(node, plot, solved?.frame);
          const [x, y] = boxOn(interior, plotOf(plot));
          // coord's box is `[start, start + size]` on each axis, with
          // `max`/`center` reported so consumers like the legend's
          // `distribute` (reads the placed `max`) and a `scatter` glyph
          // (placed by its `center`) get real values.
          const intrinsicDims = {
            x: x.start,
            y: y.start,
            w: x.size,
            h: y.size,
            x2: x.start + x.size,
            y2: y.start + y.size,
            cx: x.start + x.size / 2,
            cy: y.start + y.size / 2,
          };
          // The plane's origin in the box, in the coord's upward axis order.
          const [translateX, translateY] = [
            x.start + x.offset,
            y.start + y.offset,
          ];

          // coord does NOT self-place. `translateX/Y` is a CONTENT OFFSET — where
          // to draw the plane's origin within the box, in the coord's upward
          // axis order; `contentOffset` keeps it in pixels, which `lower`
          // draws — not placement: the polar
          // content is drawn centered on the origin (spanning negative screen
          // coords), so it must be shifted to sit inside `[0, size]`. Carrying it
          // as `transform.translate` (as before) collided with the parent placing
          // the node: a `scatter` positioning a polar glyph had to OVERRIDE that
          // self-placed translate, the one case no other node creates. So emit it
          // as `renderData.contentOffset`, applied in render, and leave
          // `transform.translate` unplaced — the parent places coord like any node.
          return {
            intrinsicDims,
            transform: { translate: [undefined, undefined] },
            renderData: {
              contentOffset: [translateX, -translateY] as [number, number],
            },
          };
        },
        // IR lowering. Everything lives under the coord's translate plus its
        // `contentOffset` (the plane origin inside the box, in the coord's
        // upward axis order), so a single `contentToPixel` maps a y-down plane
        // point to the canvas. Content children warp through `inPixels(...)`
        // in their own `lower` (rect/ellipse/petal emit paths), and so do
        // its axes and grid lines (`coordGuides`), under and over them.
        lower: ({ transform, renderData }, _children, node) => {
          const session = node.getRenderSession();
          const outer = session.toPixel!;
          const [coordTx, coordTy] = displayTranslate(transform);
          const [offsetX, offsetY] = (renderData?.contentOffset as
            | [number, number]
            | undefined) ?? [0, 0];
          const contentToPixel: ToPixel = ([cx, cy]) =>
            outer([coordTx + offsetX + cx, coordTy + offsetY + cy]);
          return lowerInterior(node, contentToPixel);
        },
      },
      operand === undefined ? children : [operand, ...children]
    );

    /**
     * The coord's frame at a room, before any of its content is laid out:
     * the budget its content lays out in, the transform that maps the
     * budget to the plane, and the scopes that fit the content to the
     * budget.
     */
    type Frame = {
      budget: [number, number];
      transform: CoordinateTransform;
      /** A fitted space's own measurement of its window in pixels, the
       *  box the framed screen bbox IS (see `fit`'s `extent`). */
      extent?: { width: number; height: number };
      /** What its window draws past `extent` (see `fit`'s `image`). */
      image?: BoundingBox;
      landsOn?: Interior["landsOn"];
      sigmas: [number | undefined, number | undefined];
      scopes: [ScopeSolution | undefined, ScopeSolution | undefined];
      /** The box on the plane of its window (`windowBox`). */
      window: BoundingBox;
    };

    /**
     * The content's type and claim on `axis`: its children's claims
     * overlaid as its type overlays their data, or, on an axis pinned to a
     * declared window, the window's own data width; each over the domain of
     * its unit in the scope around the coord (`sharedDomain`).
     */
    function contentOn(
      node: GoFishNode,
      axis: 0 | 1
    ): [UnderlyingSpace | undefined, Extent | undefined] {
      const own = spaceRef.current?.[axis];
      const content = ofContent(node.children);
      return sharedDomain(
        axis,
        own,
        own === undefined
          ? undefined
          : coordinates[axis].window !== undefined
            ? impliedExtent(own)
            : unionChildExtents(
                content.map((c) => c.resolveExtent()),
                content.map((c) => c.resolveUnderlyingSpace()),
                axis,
                own
              )
      );
    }

    /**
     * Fit one axis of the coord to `budget`, as the root fits content to
     * the canvas: its σ and its scope.
     */
    function fitAxis(
      node: GoFishNode,
      axis: 0 | 1,
      budget: number,
      // What is fit, its type and claim: the content, by default; or the
      // shape the space reads (`operand`), fit to the room as a chart is
      // fit to its canvas.
      [resolved, content]: [
        UnderlyingSpace | undefined,
        Extent | undefined,
      ] = contentOn(node, axis),
      traits: AxisTraits = coordinates[axis].traits ?? {},
      rootKey: string = node.key ?? node.type
    ): [number | undefined, ScopeSolution | undefined] {
      // Stage 6b: a coord boundary is a σ-scope root — it re-roots σ for
      // its subtree. Derive through the render's one registry, shared with
      // the render root and every layer scope.
      const scopes = getScopeRegistry(node.tryGetRenderSession());
      // The coord roots its axis's scope like the chart root: one σ
      // from the coord's own type and claim against its budget, and,
      // when the type has an origin, the frame its children sit in.
      // The axis's traits decide the fit (`AxisTraits`). An axis
      // with none fits the content's claim alone. One with `HasZero`
      // fits the hull of that claim and the point where the content's
      // data starts (its type's low end, which no pixel offset moves):
      // seated by the hull, the data start is coordinate 0, a pixel
      // offset outward is a gap inside the budget, and one inward is
      // taken up. One with `HasCycle` seats data 0 at its start
      // (`dataZero` below).
      const claim =
        traits.HasZero === undefined ||
        content === undefined ||
        resolved === undefined ||
        !isCONTINUOUS(resolved)
          ? content
          : hullExtent(
              content,
              Extent(
                Pwl.affine(resolved.dataInterval.min, 0),
                Pwl.affine(-resolved.dataInterval.min, 0)
              )
            );
      // The one scope fit (`ScopeRegistry.fit`): a claim with no σ in
      // it maps no data, so it is not solved and hands no σ down. The
      // claim and the budget are both in the coordinate's own unit. Where
      // that is not pixels the budget is all the space has (a full turn), so
      // a claim that needs more warns. In pixels it is room, as a canvas is:
      // the coord's box holds what it draws, and the slot around it warns.
      const unit = coordinates[axis].unit ?? PIXEL;
      const scope = scopes.fit(
        {
          kind: "coord",
          rootKey,
          axis,
          dataZero: traits.HasCycle === undefined ? "claim" : "start",
        },
        node,
        resolved,
        claim,
        { px: budget, limit: !measuredInPixels(unit), unit }
      )?.scope;
      return [scope?.sigma, scope];
    }

    /**
     * The shape the space reads (`readOperand`) as it is laid out in
     * `room`. A node is laid out once (its box ledger keeps the first size
     * it is given), so the shape is laid out in the first room it is read
     * in, and read in another room from that: on an axis where it has no
     * size of its own its data fills its room, scaled to it as its scope
     * is, so its outlines scale with the room; on an axis where its claim
     * is only pixels (a size of its own, or a `ref`'s target) it keeps its
     * size.
     */
    function operandIn(
      node: GoFishNode,
      operand: GoFishAST,
      room: [number, number]
    ): ReturnType<typeof readOperand> {
      operandRead ??= {
        room,
        read: readOperand(operand, room, (axis, r) => {
          const space = operand.resolveUnderlyingSpace()[axis];
          // The shape's own type and claim, in no scope around it.
          const claim =
            space === undefined
              ? undefined
              : unionChildExtents(
                  [operand.resolveExtent()],
                  [operand.resolveUnderlyingSpace()],
                  axis,
                  space
                );
          const [sigma, scope] = fitAxis(
            node,
            axis,
            r,
            [space, claim],
            {},
            `${node.key ?? node.type}:operand`
          );
          return axisScale(sigma, seatInScope(scope, space).childMap);
        }),
        fills: AXES.map((axis) => {
          if (onRef) return false;
          const claim = operand.resolveExtent()[axis];
          return claim === undefined || !Pwl.isConstant(claim.width);
        }) as [boolean, boolean],
      };
      const { read, fills } = operandRead;
      const [sx, sy] = AXES.map((axis) =>
        fills[axis] ? room[axis] / operandRead!.room[axis] : 1
      );
      if (sx === 1 && sy === 1) return read;
      return {
        ...read,
        outlines: read.outlines.map((o) => ({
          ...o,
          points: o.points.map(([x, y]) => [x * sx, y * sy]),
        })),
        size: [read.size[0] * sx, read.size[1] * sy],
      };
    }

    function frameAt(
      node: GoFishNode,
      [origW, origH]: [number, number]
    ): Frame {
      // The coordinate budget children lay out in, and the transform that
      // maps it to pixels. Two rules, chosen by whether the space supplies
      // its own `fit`:
      //
      //  - polar family (no `fit`): an angular budget — the transform's
      //    domain[0] size (CentralAngle) — by a radial budget of the outer
      //    radius less the inner-radius inset (donut hole). Children lay out
      //    in r ∈ [0, outerR − innerR] and are shifted out by innerR at
      //    transform time.
      //  - a `fit`-ted space (geo): the budget is in DATA units, so the
      //    space is handed its resolved data window and returns both the
      //    budget and the map from it onto the pixel box.
      let budget: [number, number];
      let effectiveTransform: CoordinateTransform;
      /** A fitted space's own measurement of its window in pixels — the box
       *  the framed screen bbox below IS (see `fit`'s `extent`). */
      let fittedExtent: { width: number; height: number } | undefined;
      let image: BoundingBox | undefined;
      let landsOn: Interior["landsOn"];
      // `framesOwnWindow`, re-tested so TS narrows `fit` for the call below.
      if (coordTransform.fit) {
        const windowOf = (axis: 0 | 1): IntervalLib.Interval => {
          const resolved = spaceRef.current?.[axis];
          const declared = coordinates[axis].window;
          const iv =
            declared ??
            (resolved !== undefined ? continuousInterval(resolved) : undefined);
          if (iv === undefined || iv.max === iv.min) {
            throw new Error(
              `[gofish] the "${coordTransform.type}" coordinate space has no ` +
                `data window on ${axis === 0 ? "x" : "y"}: nothing in scope ` +
                `carries a position there, and none was declared.`
            );
          }
          return iv;
        };
        // The shape the space reads: an inline one laid out in the room
        // inside the padding, or the shape a `ref` names, where it is
        // laid out. The room is then that shape's box, with no padding:
        // the coord lands on the shape (`placedFromRefs` below).
        const read =
          operand === undefined
            ? undefined
            : operandIn(node, operand, [
                Math.max(origW - 2 * padding, 1),
                Math.max(origH - 2 * padding, 1),
              ]);
        const fitted = coordTransform.fit({
          size: onRef ? read!.size : [origW, origH],
          padding: onRef ? 0 : padding,
          // Read only by a space that lays out in its data window.
          get window(): [IntervalLib.Interval, IntervalLib.Interval] {
            return [windowOf(0), windowOf(1)];
          },
          spaces: [spaceRef.current?.[0], spaceRef.current?.[1]],
          pixels: (axis) => {
            if (
              ofContent(node.children).every(
                (n) => n instanceof GoFishNode && n.isEmpty()
              )
            )
              return 0;
            const claim = contentOn(node, axis)[1];
            return claim !== undefined && Pwl.isConstant(claim.width)
              ? Pwl.at(claim.width, 0)
              : undefined;
          },
          operand: read,
          scopes: (b) => [fitAxis(node, 0, b[0])[1], fitAxis(node, 1, b[1])[1]],
        });
        budget = fitted.budget;
        fittedExtent = fitted.extent;
        image = fitted.image;
        if (onRef) landsOn = read;
        effectiveTransform = {
          ...coordTransform,
          transform: fitted.transform,
          facing: fitted.facing,
          outline: fitted.outline,
        };
      } else {
        const { outer, inner } = radiiIn([origW, origH]);
        budget = [
          coordTransform.domain[0].size ?? 2 * Math.PI,
          Math.max(0, outer - inner),
        ];
        // The radius shift for the donut hole. At inner=0 this is exactly
        // `coordTransform`, so the default disc is unchanged.
        effectiveTransform =
          inner > 0
            ? {
                ...coordTransform,
                transform: ([theta, r]: [number, number]) =>
                  coordTransform.transform([theta, r + inner]),
              }
            : coordTransform;
      }
      // Fit the subtree into the coordinate budget, exactly as the ROOT
      // fits content to the canvas (gofish.tsx) — here the budget plays the
      // role of the canvas: σ solves the coord's claim against the budget
      // so the children fill the ring, and a pinned axis also maps its
      // data onto the budget. Only DATA-bound channels consume the scale — a plain
      // number bypasses both σ and the map (see `computeAesthetic`) — so
      // hand-sized (radian/pixel) stories are unchanged. This is what lets a
      // mark say `w: datum(count)` and have the ring auto-fit.
      const [sfX, scopeX] = fitAxis(node, 0, budget[0]);
      const [sfY, scopeY] = fitAxis(node, 1, budget[1]);
      const window = windowBox(budget, effectiveTransform, fittedExtent);
      // A space that frames a window it declares cuts what it draws at the
      // window's frame (`CoordinateTransform.frame`).
      if (framesDeclaredWindow)
        effectiveTransform = { ...effectiveTransform, frame: window };
      return {
        budget,
        transform: effectiveTransform,
        extent: fittedExtent,
        image,
        landsOn,
        sigmas: [sfX, sfY],
        scopes: [scopeX, scopeY],
        window,
      };
    }

    /** The guides at a frame, built once the content is fit (they read
     *  the map the scopes solved), or none. With no `content` they are
     *  built before it is laid out, to measure how far they reach. */
    function guidesAt(
      node: GoFishNode,
      frame: Frame,
      content?: readonly GoFishAST[]
    ): Guides | undefined {
      const { transform, budget, scopes } = frame;
      const sets: GuideSet[] = [];
      if (guidesOn)
        sets.push({
          read: guideRead,
          // An axis's coordinate holds the domain its content is fit to; a
          // coordinate that is not an axis holds its window, in the
          // quantity its points were written with.
          spaces: coordinates.map((c, k) => {
            const axis = axisOfCoordinate(k);
            return axis !== undefined
              ? (contentOn(node, axis)[0] ?? UNDEFINED)
              : CONTINUOUS(
                  c.window!,
                  "pinned",
                  joinAllUnits(written[k].map(valueUnits), true, {
                    where: `the "${c.name}" coordinate`,
                  })
                );
          }),
          scopes,
        });
      sets.push(...nestedGuides(node, frame, content));
      if (sets.length === 0) return undefined;
      return coordGuides(sets, {
        coord: node,
        transform,
        budget,
        framed: framesOwnWindow,
        traits: coordinates.map((c) => c.traits ?? {}),
        units: coordinates.map((c) => c.unit ?? PIXEL),
        map,
        names: guideNames,
        content,
      });
    }

    /** Whether the coord draws guides: its own, or those a chart in its
     *  content says (`saidCharts`). */
    function drawsGuides(): boolean {
      return guidesOn || said.length > 0;
    }

    /**
     * The charts in the content that say their own `axes` or `grid`
     * (`_saidGuides`), each with its options read per coordinate: this
     * coord draws them along each one's box. A coord nested in the content
     * draws those inside it, and the shape the space reads draws none.
     */
    function saidCharts(node: GoFishNode): SaidChart[] {
      const out: SaidChart[] = [];
      const stack = [...ofContent(node.children)];
      for (let n = stack.pop(); n !== undefined; n = stack.pop()) {
        if (!(n instanceof GoFishNode) || readNotDrawn(n)) continue;
        if (n._space !== undefined) continue;
        const guides = n._saidGuides;
        if (guides !== undefined) {
          const read = readGuideOptions(
            guides.axes,
            guides.grid,
            guideNames,
            nameScope
          );
          if (read.some((g) => g.on || g.grid)) out.push({ chart: n, read });
        }
        for (const c of n.children) stack.push(c);
      }
      return out;
    }

    /**
     * The guides the charts in the content say (`saidCharts`), each drawn
     * along its own box: over the part of each axis of the box the chart's
     * box covers, ticked by the scale the chart places its content with,
     * from its data 0. Once the content is laid out they are read from the
     * laid-out boxes and frames (`placedWindow`); before, to measure how far
     * they reach at a trial plot, from the plans of the claim walk at the
     * frame's σ (`plannedWindow`), as the content's own reach is
     * (`claimImage`).
     */
    function nestedGuides(
      node: GoFishNode,
      frame: Frame,
      content?: readonly GoFishAST[]
    ): GuideSet[] {
      const sets: GuideSet[] = [];
      for (const { chart, read } of said) {
        const placed = AXES.map((axis) =>
          content === undefined
            ? plannedWindow(node, chart, axis, frame)
            : placedWindow(node, chart, axis)
        );
        if (placed.some((p) => p === undefined)) continue;
        const [px, py] = placed as ChartWindow[];
        sets.push({
          read,
          spaces: coordinates.map((_, k) => {
            const axis = axisOfCoordinate(k);
            if (axis === undefined) return UNDEFINED;
            const own = chart._underlyingSpace?.[axis];
            const { window, scope } = axis === 0 ? px : py;
            // A frame of σ 0 (a scope over one value), or of no finite σ,
            // maps no data across the box (`scalesData`): the chart's own
            // data is what it covers.
            if (
              own === undefined ||
              !isCONTINUOUS(own) ||
              scope === undefined ||
              !scalesData(scope)
            )
              return own ?? UNDEFINED;
            // The data its box covers, read through the chart's frame.
            const lo = (window[0] - scope.originPx) / scope.sigma;
            const hi = (window[1] - scope.originPx) / scope.sigma;
            return CONTINUOUS(
              { min: Math.min(lo, hi), max: Math.max(lo, hi) },
              "pinned",
              own.measure
            );
          }),
          scopes: [px.scope, py.scope],
          windows: [px.window, py.window],
          chart,
        });
      }
      return sets;
    }

    /**
     * Where a chart nested in the content lies on `axis` once it is laid
     * out, in the coord's coordinates: its box, and the frame it lays its
     * content out in (`layoutFrames`), each moved up through the
     * translates of the nodes between it and the coord.
     */
    function placedWindow(
      node: GoFishNode,
      chart: GoFishNode,
      axis: 0 | 1
    ): ChartWindow | undefined {
      const { min, max } = chart.dims[axis];
      if (min === undefined || max === undefined) return undefined;
      let shift = 0;
      for (let p = chart.parent; p !== undefined && p !== node; p = p.parent)
        shift += p.projectedTranslate(axis) ?? 0;
      // The boxes are stored in pixels, y down; the coordinates' y runs up
      // (`axisDirection.ts`), as the chart's frame reads it.
      const up = axis === 1 && yDirection(chart) < 0 ? -1 : 1;
      const local = chart.layoutFrames?.[axis];
      const origin = up * ((chart.projectedTranslate(axis) ?? 0) + shift);
      const [lo, hi] = [up * (min + shift), up * (max + shift)];
      return {
        window: [Math.min(lo, hi), Math.max(lo, hi)],
        scope: local && {
          sigma: local.sigma,
          originPx: local.originPx + origin,
        },
      };
    }

    /**
     * Where a chart nested in the content will lie on `axis` at a trial
     * frame, before the content is laid out: its box in its parent's plan,
     * read up the plans to the content child of the coord that holds it
     * (`planPlacementInChild`), at the frame's σ, from where the coord
     * seats that child. Its data 0 is the plan's, and its σ the frame's:
     * a chart whose content is a scope of its own between it and the coord
     * (a sized layer) has no plan the coord can read before layout, and is
     * not measured.
     */
    function plannedWindow(
      node: GoFishNode,
      chart: GoFishNode,
      axis: 0 | 1,
      frame: Frame
    ): ChartWindow | undefined {
      const sigma = frame.sigmas[axis];
      let top: GoFishNode = chart;
      while (top.parent !== undefined && top.parent !== node) top = top.parent;
      const claim = top.resolveExtent()[axis];
      if (top.parent !== node || sigma === undefined || claim === undefined)
        return undefined;
      // Where the coord seats the content child that holds the chart: its
      // data 0 at the seat, or its box's start there.
      const origin = seatOrigin(
        frame.scopes[axis],
        top.resolveUnderlyingSpace()[axis],
        Pwl.at(claim.descent, sigma)
      );
      // The chart's box and data 0 from that child's data 0.
      const at =
        chart === top
          ? {
              lo: Pwl.negate(claim.descent),
              hi: claim.ascent,
              zero: Pwl.ZERO,
            }
          : (() => {
              const p = planPlacementInChild(chart, top, axis);
              return (
                p && { ...p, zero: Pwl.add(p.hi, Pwl.negate(p.extent.ascent)) }
              );
            })();
      if (at === undefined) return undefined;
      return {
        window: [origin + Pwl.at(at.lo, sigma), origin + Pwl.at(at.hi, sigma)],
        scope: { sigma, originPx: origin + Pwl.at(at.zero, sigma) },
      };
    }

    /**
     * The interior at a plot size, measured before any of the content is
     * laid out, as a pure function of the plot: its content is the image
     * of its window (its budget, or a framed space's extent) and of its
     * content's claim (`claimImage`), and it draws past that what its
     * window draws past its plot (`fit`'s `image`) and its guides. The
     * labels its content draws are known only once the content is laid out
     * and drawn, so they are not in it, as a plain chart's data labels are
     * not in its plot's fit.
     */
    function measuredInterior(node: GoFishNode, frame: Frame): Interior {
      return interiorOf(
        frame,
        union(frame.window, claimImage(node, frame)),
        guidesAt(node, frame)
      );
    }

    /**
     * The image on the plane of the box the content claims at a frame: on
     * each axis, its claim at the frame's σ, in the space's units, or the
     * budget where it claims nothing (it fills). Content of a fixed pixel
     * size can reach past the window (a ring band wider than the room the
     * plot leaves it), and this is how far, before it is laid out, as
     * `fitInterior` reads it from the laid-out boxes after. A space that
     * frames its own window has the window as its content's box.
     */
    function claimImage(node: GoFishNode, frame: Frame): BoundingBox {
      if (framesOwnWindow) return empty();
      const [x, y] = AXES.map((axis): [number, number] => {
        const [space, claim] = contentOn(node, axis);
        if (claim === undefined) return [0, frame.budget[axis]];
        const sigma = frame.sigmas[axis] ?? 0;
        const descent = Pwl.at(claim.descent, sigma);
        const origin = seatOrigin(frame.scopes[axis], space, descent);
        return [origin - descent, origin + Pwl.at(claim.ascent, sigma)];
      });
      return withOutline(
        computeTransformedBoundingBox(x[0], x[1], y[0], y[1], frame.transform)
      );
    }

    /** The interior of a frame whose content draws `content` (math-handed),
     *  with `guides`: what it draws is that, what its window draws past its
     *  plot (`image`), and its guides. */
    function interiorOf(
      frame: Frame,
      content: BoundingBox,
      guides: { pageBox: BoundingBox } | undefined
    ): Interior {
      let drawn = content;
      if (frame.image !== undefined)
        drawn = union(drawn, withOutline(frame.image));
      if (guides !== undefined) drawn = union(drawn, guides.pageBox);
      return {
        transform: frame.transform,
        window: frame.window,
        drawn,
        landsOn: frame.landsOn,
      };
    }

    /** The box on the plane of a frame's window, what the coord fits to
     *  its plot (`Interior`): a framed space's extent, or the image of
     *  its budget, with the outlines drawn inside. */
    function windowBox(
      budget: [number, number],
      transform: CoordinateTransform,
      extent: Frame["extent"]
    ): BoundingBox {
      return withOutline(
        extent !== undefined
          ? { minX: 0, maxX: extent.width, minY: 0, maxY: extent.height }
          : computeTransformedBoundingBox(0, budget[0], 0, budget[1], transform)
      );
    }

    /**
     * The plot a coord with no size of its own on an axis (`free`) takes in
     * `room`: the largest whose box, the plot and what it draws past it,
     * fits the room (#1290). How far the guides and the window reach
     * past the plot depends on the plot (the tick count follows the axis's
     * length, the labels sit around curves, an `along`'s band is as wide
     * as the room's height by default), so the plot is solved by a few
     * rounds of a secant step on each free axis, each round measuring the
     * box at a trial plot (`measuredInterior`) with no layout. A plot that
     * cannot fit (a box that does not shrink with its plot) keeps the one
     * that overflows least, and the box reports the overflow. It returns
     * the plot with the frame it measured there, which the content is then
     * laid out in.
     */
    function solvePlot(
      node: GoFishNode,
      room: [number, number],
      free: [boolean, boolean],
      plotOf: (p: [number, number]) => [number | undefined, number | undefined]
    ): { plot: [number, number]; frame: Frame } {
      const frames = new Map<[number, number], Frame>();
      const solved = (plot: [number, number]) => ({
        plot,
        frame: frames.get(plot)!,
      });
      const sizeAt = (p: [number, number]): [number, number] => {
        const frame = frameAt(node, p);
        frames.set(p, frame);
        const [x, y] = boxOn(measuredInterior(node, frame), plotOf(p));
        return [x.size, y.size];
      };
      const overOf = (s: [number, number]) =>
        AXES.map((a) => (free[a] ? s[a] - room[a] : 0));
      const fits = (over: number[]) => over.every((o) => o <= 0.5);
      let p: [number, number] = [room[0], room[1]];
      let size = sizeAt(p);
      let over = overOf(size);
      if (fits(over)) return solved(p);
      let best: { p: [number, number]; worst: number } = {
        p,
        worst: Math.max(...over),
      };
      let fitted: [number, number] | undefined;
      let prev: { p: [number, number]; size: [number, number] } | undefined;
      for (let round = 0; round < 8; round++) {
        const next = AXES.map((a) => {
          if (!free[a]) return room[a];
          // The box's slope against the plot: 1 where what is drawn past
          // the plot does not change with it.
          const dp = prev === undefined ? 0 : p[a] - prev.p[a];
          const slope =
            prev === undefined || Math.abs(dp) < 1e-9
              ? 1
              : (size[a] - prev.size[a]) / dp;
          const step = over[a] / (slope > 0.1 ? slope : 1);
          return Math.min(room[a], Math.max(1, p[a] - step));
        }) as [number, number];
        prev = { p, size };
        p = next;
        size = sizeAt(p);
        over = overOf(size);
        const worst = Math.max(...over);
        if (fits(over)) {
          if (fitted === undefined || p[0] + p[1] > fitted[0] + fitted[1])
            fitted = p;
          if (over.every((o, a) => !free[a] || o > -0.5)) break;
        } else if (worst < best.worst) best = { p, worst };
      }
      return solved(fitted ?? best.p);
    }

    /**
     * Fit the content into the room and lay it out in the space, and build
     * its guides: the transform the content lowers through, and the box on
     * the plane (math-handed) of what it draws.
     */
    function fitInterior(
      node: GoFishNode,
      room: [number, number],
      frame = frameAt(node, room)
    ): Interior {
      const children = ofContent(node.children);
      const { budget, transform: effectiveTransform } = frame;
      const [sfX, sfY] = frame.sigmas;
      const [scopeX, scopeY] = frame.scopes;
      transformRef.current = effectiveTransform;
      // `fit` is THE discriminator for "this space frames its own window"
      // (see `frameRef`): a fitted space's budget IS the frame, the polar
      // family's budget is its content. A coordinate's `window` only carries
      // a DECLARED window — its presence says nothing about framing.
      frameRef.current = framesOwnWindow ? budget : null;
      // Each child sits in the coord's scope by the one seating rule
      // (`seatInScope`): a pinned child shares the frame and its map
      // places it; a free child's baseline sits at the frame's pixel of
      // data 0; a child with no 0 sits at 0; and in a scope with no
      // data 0 a child's box sits at the start. The coord and its
      // interior share one axis order, the coordinate space's upward y.
      const childPlaceables = children.map((child) => {
        const space = child.resolveUnderlyingSpace();
        const x = seatInScope(scopeX, space[0]);
        const y = seatInScope(scopeY, space[1]);
        const placeable = child.layout(budget, [
          axisScale(sfX, x.childMap),
          axisScale(sfY, y.childMap),
        ]);
        placeable.place("x", x.seat.px, x.seat.anchor);
        placeable.place("y", y.seat.px, y.seat.anchor);
        return placeable;
      });

      // A space that frames its own window (geo's lon/lat box) is FRAMED by
      // that window: its content's box is the window's extent, not the union
      // of whatever its children happen to draw. A country partly outside a
      // declared window is cut at its frame (`CoordinateTransform.frame`),
      // the way a map frame cuts it. Without this the frame would silently
      // zoom out to fit the rest of the world. Otherwise it is the union of
      // each child's transformed box. Either way it holds the outlines drawn
      // inside it (`outline`).
      let content = empty();
      if (framesOwnWindow) content = frame.window;
      else {
        for (const { dims } of childPlaceables)
          content = union(
            content,
            computeTransformedBoundingBox(
              dims[0].min!,
              dims[0].max!,
              dims[1].min!,
              dims[1].max!,
              effectiveTransform
            )
          );
        content = withOutline(content);
      }
      // Their ticks, labels and titles take room on the page beside the
      // content.
      guidesRef.current = guidesAt(node, frame, children);
      if (framesOwnWindow) warnPastBudget(node);
      else if (hasHole) {
        const { outer, inner } = radiiIn(room);
        if (inner > 0 && inner >= outer)
          warnLayout(node, noRing(node, inner, outer));
      }
      // What the coord draws: its content, what its window draws past its
      // plot, its guides, and the labels its content draws, each where it
      // is drawn.
      return interiorOf(
        frame,
        union(content, placedLabelsBox(node)),
        guidesRef.current
      );
    }

    /**
     * The axis on which a flattened item lies wholly past the coord's frame,
     * or undefined. A FRAMED space (one with its own window, e.g. `geo`'s
     * lon/lat box) draws only what falls inside the frame: an item whose
     * coordinate-space box lies wholly outside the budget is skipped, the
     * way a map frame excludes the continents it is not showing. An item
     * only PARTLY outside is drawn, and what it draws through the space is
     * cut at the frame of a window the space declares
     * (`CoordinateTransform.frame`).
     */
    function pastFrame(d: {
      node: GoFishAST;
      transform: { translate: (number | undefined)[] };
    }): 0 | 1 | undefined {
      const frame = frameRef.current;
      if (!frame) return undefined;
      const dims = (d.node as GoFishNode).intrinsicDims;
      if (!dims) return undefined;
      for (const axis of AXES) {
        const iv = dims[axis];
        if (iv?.min === undefined || iv?.size === undefined) return undefined;
        // The interior stores pixels; the frame is in the coordinate
        // space, whose y runs upward (see `axisDirection.ts`).
        const pxLo = (d.transform.translate[axis] ?? 0) + iv.min;
        const px = { min: pxLo, max: pxLo + iv.size };
        const { min, max } = axis === 1 ? reflectInterval(px) : px;
        if (whollyPastFrame({ min: min!, max: max! }, frame[axis])) return axis;
      }
      return undefined;
    }

    /**
     * Warn of the marks a space leaves undrawn past a frame that is only the
     * budget it fits its content to (no declared window on that axis, as a
     * spiral's turn): its content claims more there than the space holds,
     * and the marks past it are dropped, which the space never means.
     */
    function warnPastBudget(node: GoFishNode): void {
      const past = [0, 0];
      for (const d of bakeChildren(node)) {
        if (d.node.type === "label" || readNotDrawn(d.node)) continue;
        const axis = pastFrame(d);
        if (axis !== undefined && coordinates[axis].window === undefined)
          past[axis]++;
      }
      for (const axis of AXES)
        if (past[axis] > 0)
          warnLayout(
            node,
            pastBudget(node, axis, past[axis], coordTransform.type)
          );
    }

    /**
     * The box on the plane (math-handed) of the labels the content draws. A
     * label inside a coordinate space is drawn on the page, against what its
     * mark drew (`placeOnPage`), not where the content laid it out, so the
     * content's box does not hold it. It is read where it is drawn: by
     * lowering the interior once through the plane, which lowers each mark
     * before its labels. Empty when the content draws no label.
     */
    function placedLabelsBox(node: GoFishNode): BoundingBox {
      const labels: GoFishNode[] = [];
      const stack = [...ofContent(node.children)];
      for (let n = stack.pop(); n !== undefined; n = stack.pop()) {
        if (!(n instanceof GoFishNode) || readNotDrawn(n)) continue;
        if (n.type === "label") labels.push(n);
        else stack.push(...n.children);
      }
      if (labels.length === 0) return empty();
      const session = node.getRenderSession();
      const before = session.drawn;
      const drawnBy = new WeakMap<GoFishNode, DisplayList.DisplayItem[]>();
      session.drawn = drawnBy;
      try {
        lowerInterior(node, (p) => p);
      } finally {
        session.drawn = before;
      }
      // Their box in pixels, y down, turned to the plane's y up.
      return flipY(itemsBox(labels.flatMap((l) => drawnBy.get(l) ?? [])));
    }

    /**
     * The coord's interior as it draws through `contentToPixel`: its guides
     * under its content, the content, and the guides over it.
     */
    function lowerInterior(
      node: GoFishNode,
      contentToPixel: ToPixel
    ): DisplayList.DisplayItem[] {
      const session = node.getRenderSession();
      const outer = session.toPixel;
      // The transform layout resolved: the donut-hole radial shift (so
      // content and guides all sit past the hole) or a `fit`-ted space's
      // budget-to-pixels map.
      const effectiveTransform = transformRef.current;
      const pixelTransform = inPixels(effectiveTransform);
      const items: DisplayList.DisplayItem[] = [];

      // Content: warp each flattened child through the coord transform,
      // in pixels (`inPixels`), but what lies past its frame (`pastFrame`).
      // A mark placed at a point (no axis embedded: a dot, a text) is drawn
      // flat there, so it is not cut: where the space faces away at that
      // point (`facing`), it is behind the surface and is not drawn. What
      // bends through the space is cut as it is drawn
      // (`adaptiveResamplePath`).
      const { facing } = pixelTransform;
      const facesAway = (d: {
        node: GoFishAST;
        transform: { translate: (number | undefined)[] };
      }): boolean => {
        if (facing === undefined || !(d.node instanceof GoFishNode))
          return false;
        const dims = d.node.intrinsicDims;
        if (
          dims === undefined ||
          d.node.children.length > 0 ||
          !AXES.every((a) => dims[a]?.embedded === false)
        )
          return false;
        const center = AXES.map(
          (a) =>
            (d.transform.translate[a] ?? 0) +
            (dims[a].min ?? 0) +
            (dims[a].size ?? 0) / 2
        ) as [number, number];
        return facing(center) <= 0;
      };

      // The children bake the way the root does (`bakeChildren`): in the
      // shared paint order (#982), so a z constraint that parts at this
      // coord takes effect here, and stopping at each bake boundary (a
      // filtered node, a compositor, ...), which lowers its own subtree.
      // What lies past the frame or faces away is culled, before anything
      // lowers, so a label reads whether its mark was culled wherever the
      // two fall in the paint order. A label is drawn on the page against
      // its mark, not where it was laid out, so its own box says nothing of
      // whether it is drawn: it is drawn unless its mark was culled
      // (`labelNode.tsx`).
      const culled = new WeakSet<GoFishNode>();
      const drawn = bakeChildren(node).filter((d) => {
        if (readNotDrawn(d.node)) return false;
        if (d.node.type === "label") return true;
        if (pastFrame(d) === undefined && !facesAway(d)) return true;
        addSubtree(d.node, culled);
        return false;
      });

      const guides = guidesRef.current;
      const outerCulled = session.culled;
      session.toPixel = contentToPixel;
      session.culled = culled;
      try {
        for (const g of guides?.under ?? [])
          items.push(...g.INTERNAL_lower(pixelTransform));
        for (const d of drawn)
          items.push(...d.node.INTERNAL_lower(pixelTransform, d.transform));
        for (const g of guides?.over ?? [])
          items.push(...g.INTERNAL_lower(pixelTransform));
      } finally {
        session.toPixel = outer;
        session.culled = outerCulled;
      }
      return items;
    }

    coordNode._space = spaceDeclaration;
    // How it draws its interior into its own frame, as `lower` does: through
    // the transform layout resolved, in pixels, then shifted by the content
    // offset. A mark outside the space reads a mark inside it through this
    // (`GoFishRef`).
    coordNode.drawInterior = (p) => {
      const offset = coordNode.renderData?.contentOffset as
        | [number, number]
        | undefined;
      if (offset === undefined)
        throw new Error(
          `[gofish] a mark outside a "${spaceDeclaration.type}" coordinate ` +
            `space read a mark inside it before the space was laid out. ` +
            `Lay the space out first: put it before the reader in its layer.`
        );
      const [x, y] = pointInPixels(transformRef.current, p);
      return [offset[0] + x, offset[1] + y];
    };
    // The coord's own box lives in its parent's space, so its `dims` option
    // resolves against the parent's names (the hook's `outer` scope).
    own.bind(coordNode);
    // Its room is its own coordinates, so it is a scope of its own on both
    // axes: it fits its content to them, and claims its box.
    coordNode.ownsScopeOn = () => true;
    // A space built on a shape drawn elsewhere lands on that shape, as an
    // outline around placed members does (`enclose`).
    if (operand instanceof GoFishRef)
      coordNode.placedFromRefs = (frame, axis) =>
        operand.targetNode && planPlacement(operand.targetNode, frame, axis);
    return coordNode;
  }
);

/** Add `node` and every node under it to `set`. */
function addSubtree(node: GoFishAST, set: WeakSet<GoFishNode>): void {
  if (!(node instanceof GoFishNode)) return;
  set.add(node);
  for (const child of node.children) addSubtree(child, set);
}
