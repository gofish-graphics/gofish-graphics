// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Axes — /internals/frontend/axes
// </gofish-wiki>

/**
 * Axes and grid lines under a coordinate transform, by one rule for every
 * coord (#1290). Nothing here knows which coord it draws in: it reads the
 * coord's box, the map from data to its coordinates, and its transform.
 *
 * - A grid line is a line of constant coordinate across the box. It is
 *   drawn through the coord's transform as the midline of a rect that
 *   embeds one axis is (resampled), so it bends with the coord.
 * - An axis is the grid line on one edge of the box (or at a value of the
 *   other coordinate, `at`), with ticks and tick labels.
 * - A tick is a straight segment on the page, `TICK_LEN` pixels long. It
 *   continues the grid line of its value out of the box: it leaves the axis
 *   in the direction its own coordinate's line of constant value takes at
 *   that point (`pageDirection`), which is square to the axis where grid
 *   lines cross at right angles.
 * - A tick label is a label (`LabelText`) whose mark is its tick, placed
 *   as every label inside a coordinate space is (`placeOnPage`): upright, a
 *   gap past the segment the tick draws, along the tick.
 * - An axis title is a label at the middle of its axis line, by length on
 *   the page, turned to run along the axis there and kept readable (never
 *   upside down). It sits outward of the axis, a gap past its tick labels.
 *   An axis that cycles has no end but still has a start (its line runs
 *   from where its data starts), so its middle is halfway around from there.
 *
 * The coord builds these after it has fit its content (they read the map
 * its scopes solved), lays them out in its own frame, and lowers them
 * through its transform under and over its content. They are not among its
 * children, so the type, claim and paint passes over the content never see
 * them: they map no data and take no room in the coord's fit. The coord's
 * box holds them (`pageBox`), past its plot, as a chart's box holds its
 * axes.
 */

import { ticksIn } from "../steps";
import type { DisplayList } from "gofish-ir";
import { GoFishNode } from "../_node";
import type { GoFishAST } from "../_ast";
import { path, transformPath } from "../../path";
import { DEFAULT_STYLE } from "../roles";
import type { ResolvedFont } from "../font";
import { LabelText, placeOnPage, type LabelNode } from "../labels/labelNode";
import { linear } from "../coordinateTransforms/linear";
import { itemsContain } from "../displayList/reach";
import type { HalfSize, Pt } from "../labels/collide";
import {
  displayDims,
  keyBySlot,
  resolveCoordinateName,
  type AxisScope,
} from "../dims";
import { boxExtent } from "../extent";
import { scalesData } from "../domain";
import {
  UNDEFINED,
  isCONTINUOUS,
  isORDINAL,
  isUNDEFINED,
  spaceSteps,
  spaceTitle,
  type UnderlyingSpace,
} from "../underlyingSpace";
import type { HasUnit } from "../schema";
import { scopeFrame, type ScopeSolution } from "../solver/scopes";
import { yDirection } from "../axisDirection";
import {
  lowerStyle,
  pageDirection,
  pathToPixelSVG,
} from "../displayList/lowerHelpers";
import { fmtNum } from "../elaborationUtils";
import type { CoordAxesOptions, AxisOptions } from "../gofish";
import type * as IntervalLib from "../../util/interval";
import {
  inPixels,
  whollyPastFrame,
  type AxisTraits,
  type CoordinateTransform,
} from "../coordinateTransforms/coord";
import {
  axisOfCoordinate,
  coordinateAt,
  pointWhere,
  stepWhere,
  type CoordinateMap,
} from "../coordinateTransforms/coordinateMap";
import {
  AXIS_COLOR,
  LABEL_TICK_GAP,
  ORDINAL_LABEL_GAP,
  TICK_LEN,
  TITLE_CONTENT_GAP,
  axisTitle,
  collectKeyMap,
} from "./elaborate";
import { empty, type BoundingBox } from "../../util/bbox";
import { segDist } from "../geometry/plane";
import { halfAlong, pathLength } from "../labels/collide";
import { pushAll } from "../../util/arrays";

/** A chart's `grid` option: `true` for a grid line at every tick of every
 *  continuous axis, or per coordinate, keyed by the coordinate's name. */
export type GridOptions = boolean | Record<string, boolean>;

const GRID_COLOR = "#e3e3e3";
/** The width of an axis line, a grid line and a tick, as on a Cartesian
 *  axis. */
const LINE_WIDTH = 1;
/** Pixels of the page each tick asks for along its axis, so a short axis
 *  (a radius) gets few ticks and a long one (a ring) more, up to
 *  `MAX_TICKS`, as many as a Cartesian axis asks for
 *  (`DEFAULT_AXIS_TICKS`). A label that would overlap one before it is
 *  dropped (`coordGuides`). */
const PX_PER_TICK = 30;
const MAX_TICKS = 10;
/** Two tick points nearer than this on the page are one point: the first
 *  and last tick of an axis that cycles (0 and 2π) land on one spot. */
const SAME_POINT = 1;
/** Samples along an axis line for its page length and its shape. */
const LINE_SAMPLES = 64;
/** Lines across a grid drawn with no axis, measured to find the longest. */
const ACROSS_SAMPLES = 8;

/** One coordinate's guide options, as read. */
export type GuideRead = {
  axis: Exclude<AxisOptions, boolean> | undefined;
  /** Draw the axis. */
  on: boolean;
  /** Draw grid lines at its ticks. */
  grid: boolean;
};

/** The options the Cartesian axes take that a coord's axes do not, yet. */
const CARTESIAN_ONLY = ["side", "label", "levels", "divider"] as const;

/**
 * Each coordinate's options, read from the chart's `axes` and `grid` keyed by
 * the coordinate's names as the space's scope resolves them, as a mark's
 * `dims` are (`resolveCoordinateName`): its own name (`theta`, `r`, `lon`,
 * ...), or, for the coordinates on the box's two axes, the `x` / `y` every
 * space also has. A key the scope does not declare, or one coordinate named
 * twice, is an error.
 */
export function readGuideOptions(
  axes: CoordAxesOptions | undefined,
  grid: GridOptions | undefined,
  names: readonly string[],
  scope: AxisScope
): GuideRead[] {
  const keyed = <T,>(opt: Record<string, T>, what: string) =>
    keyBySlot(
      opt,
      names.length,
      (key, where) => resolveCoordinateName(scope, key, where),
      `[gofish] ${what}`
    );
  const axisOpts: (AxisOptions | undefined)[] =
    axes === undefined || typeof axes === "boolean"
      ? names.map(() => axes)
      : keyed(axes as Record<string, AxisOptions>, "axes");
  const gridOpts: (boolean | undefined)[] =
    grid === undefined || typeof grid === "boolean"
      ? names.map(() => grid)
      : keyed(grid, "grid");
  return names.map((name, k) => {
    // An axes object turns on each coordinate it leaves out, as a
    // Cartesian chart's does.
    const opt =
      axisOpts[k] ??
      (typeof axes === "object" && axes !== null ? true : undefined);
    const axis = typeof opt === "object" && opt !== null ? opt : undefined;
    for (const key of CARTESIAN_ONLY)
      if (axis?.[key] !== undefined)
        throw new Error(
          `[gofish] axes.${name}.${key} is not supported under a ` +
            `coordinate transform yet.`
        );
    return {
      axis,
      on: opt !== undefined && opt !== false,
      grid: gridOpts[k] === true,
    };
  });
}

/** The path item a guide draws: its path data stroked in `stroke`. */
const guidePath = (d: string, stroke: string): DisplayList.DisplayItem => ({
  kind: "path",
  d,
  role: "overlay",
  style: lowerStyle({ fill: "none", stroke, strokeWidth: LINE_WIDTH }),
});

/**
 * A guide node of no size at a point in the coord's frame, which lowers
 * `draw` through the coord's transform from that point as it is stored.
 */
function guideNode(
  type: string,
  at: Pt,
  draw: (
    p: Pt,
    self: GoFishNode,
    space: CoordinateTransform,
    toPixel: (p: Pt) => Pt
  ) => string | undefined,
  stroke: string
): GoFishNode {
  return new GoFishNode(
    {
      type,
      resolveUnderlyingSpace: () => [UNDEFINED, UNDEFINED],
      resolveExtent: (_ce, _cs, spaces) => [
        boxExtent(spaces[0], 0, 0),
        boxExtent(spaces[1], 0, 0),
      ],
      layout: () => ({
        intrinsicDims: [
          { min: 0, size: 0, embedded: false },
          { min: 0, size: 0, embedded: false },
        ],
        transform: { translate: [at[0], at[1]] },
      }),
      lower: (
        { intrinsicDims, transform, coordinateTransform, toPixel },
        _children,
        self
      ): DisplayList.DisplayItem[] => {
        const d = displayDims(intrinsicDims, transform);
        const svg = draw(
          [d[0].center!, d[1].center!],
          self,
          coordinateTransform!,
          toPixel
        );
        return svg === undefined ? [] : [guidePath(svg, stroke)];
      },
    },
    []
  );
}

/** The page direction square to the axis that runs along `along` at the
 *  tick's point, on the side the tick leaves to: the way out of the box. */
function outward(
  opts: TickOptions,
  along: Pt,
  tick: GoFishNode,
  p: Pt,
  space: CoordinateTransform
): Pt {
  return normalToward(
    pageDirection(space, p, [along[0], along[1] * yDirection(tick)]),
    tickDirection(opts, tick, p, space)
  );
}

/** The normal of the page direction `t` on the side `u` points to. */
function normalToward(t: Pt, u: Pt): Pt {
  const n: Pt = [-t[1], t[0]];
  return n[0] * u[0] + n[1] * u[1] < 0 ? [-n[0], -n[1]] : n;
}

/** Where a title lands on the page `space` maps into: `reach` pixels out of
 *  the box from its tick's point, square to its axis (`outward`). */
function titleCenter(
  opts: TickOptions,
  along: Pt,
  tick: GoFishNode,
  space: CoordinateTransform,
  reach: number
): Pt {
  const t = tick.dims;
  const p: Pt = [t[0].center!, t[1].center!];
  const n = outward(opts, along, tick, p, space);
  const a = space.transform(p);
  return [a[0] + n[0] * reach, a[1] + n[1] * reach];
}

/** The turn, in degrees clockwise on the page (y down), of text that runs
 *  along the page direction `t` (y up), kept readable: in [-90, 90), so it
 *  never reads right to left, and a vertical one reads upward, as a
 *  Cartesian chart's y title does. */
function readableAngle(t: Pt): number {
  // Rounded, so a vertical axis's tangent, a hair off vertical in floating
  // point, is not read as pointing down.
  const deg =
    Math.round(((Math.atan2(-t[1], t[0]) * 180) / Math.PI) * 1e6) / 1e6;
  return deg >= 90 ? deg - 180 : deg < -90 ? deg + 180 : deg;
}

/** The fraction of the way along a polyline at half its length. */
function halfwayAlong(line: Pt[]): number {
  const half = pathLength(line, false) / 2;
  let acc = 0;
  for (let i = 1; i < line.length; i++) {
    const l = Math.hypot(
      line[i][0] - line[i - 1][0],
      line[i][1] - line[i - 1][1]
    );
    if (acc + l >= half)
      return (i - 1 + (l > 0 ? (half - acc) / l : 0)) / (line.length - 1);
    acc += l;
  }
  return 1;
}

/** Where a tick runs from its point: along `dir`, a direction in the
 *  coord's coordinates (math-handed), `length` pixels. Its label sits `gap`
 *  pixels past the tick's end. */
type TickOptions = { at: Pt; dir: Pt; length: number; gap: number };

/**
 * A tick: a straight segment `length` pixels long on the page, from its
 * point along the page direction `dir` takes there. Its box is that point,
 * of no size. A tick of length 0 draws nothing: it is the point an ordinal
 * label or a title is placed from.
 */
function GuideTick(opts: TickOptions, stroke: string): GoFishNode {
  return guideNode(
    "guideTick",
    opts.at,
    (p, self, space, toPixel) => tickPath(opts, self, p, space, toPixel),
    stroke
  );
}

/** The path data of a tick (`GuideTick`) at its point `p` in the frame the
 *  node is stored in, through `toPixel`; undefined for a tick of length 0,
 *  which draws nothing. */
function tickPath(
  opts: TickOptions,
  tick: GoFishNode,
  p: Pt,
  space: CoordinateTransform,
  toPixel: (p: Pt) => Pt = (q) => q
): string | undefined {
  if (opts.length === 0) return undefined;
  const [a, b] = tickSegment(opts, tick, p, space);
  const [ax, ay] = toPixel(a);
  const [bx, by] = toPixel(b);
  return `M${ax},${ay} L${bx},${by}`;
}

/**
 * A line of constant coordinate: the segment from `from` to `to` in the
 * coord's coordinates. Under a transform it is resampled as it is drawn
 * (`transformPath`), as the midline of a rect that embeds one axis is, so it
 * bends with the coord.
 */
function GuideLine(opts: { from: Pt; to: Pt; color: string }): GoFishNode {
  return guideNode(
    "guideLine",
    opts.from,
    (a, self, space, toPixel) => {
      // The other end, in the frame the node is stored in.
      const b: Pt = [
        a[0] + opts.to[0] - opts.from[0],
        a[1] + (opts.to[1] - opts.from[1]) * yDirection(self),
      ];
      return pathToPixelSVG(
        transformPath(path([a, b], {}), space, { resample: true }),
        toPixel
      );
    },
    opts.color
  );
}

/**
 * The edge of what a space shows ({@link CoordinateTransform.outline}),
 * drawn as it is on the page: it is where the surface turns away, so it is
 * not cut there as the lines drawn through the space are. Its points are in
 * the frame the space is stored in, measured from the coord's origin, where
 * the node sits.
 */
function GuideOutline(stroke: string): GoFishNode {
  return guideNode(
    "guideOutline",
    [0, 0],
    (_p, _self, space, toPixel) =>
      space.outline &&
      pathToPixelSVG(
        path(space.outline.map(space.transform), { closed: true }),
        toPixel
      ),
    stroke
  );
}

/** A tick's direction on the page `space` maps into, from its point `p` in
 *  the frame the node is stored in. The direction is in coordinates, so its
 *  axis order is turned into that frame. */
function tickDirection(
  { dir }: TickOptions,
  tick: GoFishNode,
  p: Pt,
  space: CoordinateTransform
): Pt {
  return pageDirection(space, p, [dir[0], dir[1] * yDirection(tick)]);
}

/** A tick's two ends on the page `space` maps into, from its point `p` in
 *  the frame the node is stored in. */
function tickSegment(
  opts: TickOptions,
  tick: GoFishNode,
  p: Pt,
  space: CoordinateTransform
): [Pt, Pt] {
  const u = tickDirection(opts, tick, p, space);
  const a = space.transform(p);
  return [a, [a[0] + u[0] * opts.length, a[1] + u[1] * opts.length]];
}

/**
 * Where a tick's label lands on the page `space` maps into, before the tick
 * is drawn: by the rule every label inside a coordinate space is placed by
 * (`placeOnPage`), against the segment the tick draws there, `gap` pixels
 * past it. The label lowers here too (`at`).
 *
 * A tick is not bent along its coordinate's line: it is drawn straight on
 * the page, from its point along the direction that line takes there (at
 * the center of a polar space, where the line is a point, along the
 * direction it would take). So its frame is the page, and its label slides
 * along it there, through the identity.
 */
function tickLabelCenter(
  opts: TickOptions,
  tick: GoFishNode,
  space: CoordinateTransform,
  half: HalfSize
): Pt {
  const t = tick.dims;
  const p: Pt = [t[0].center!, t[1].center!];
  const d = tickPath(opts, tick, p, space);
  const contains = itemsContain(d === undefined ? [] : [guidePath(d, "none")]);
  const move = {
    dir: tickDirection(opts, tick, p, space),
    outside: true,
    gap: opts.gap,
  };
  return placeOnPage(
    linear(),
    space.transform(p),
    [0, 0],
    [move],
    half,
    contains
  );
}

/** What a coord hands its guides once it has fit its content. Each array
 *  has one entry per coordinate, except `budget`, which has one per axis
 *  of the box. */
export type GuideFrame = {
  /** The coord's node: the guides are laid out in its frame. */
  coord: GoFishNode;
  /** The transform the coord lowers through, math-handed (y up). */
  transform: CoordinateTransform;
  /** The box in coordinates: `[0, budget[k]]` on each axis. */
  budget: [number, number];
  /** Whether the space frames its own window, so its budget is its frame
   *  and it draws nothing wholly past it (`whollyPastFrame`). */
  framed: boolean;
  traits: AxisTraits[];
  /** The unit each coordinate is in, when the space declares one
   *  (`Coordinate.unit`): its steps tick an axis whose content has none of
   *  its own. */
  units: (HasUnit | undefined)[];
  /** The coordinates' names (`theta`, `r`; `x`, `y` where none). */
  names: string[];
  /** How the coordinates sit in the box (`coordinateMap`). */
  map: CoordinateMap;
  /** The coord's content, laid out and placed in its frame; absent when
   *  the guides are only measured, before the content is laid out. */
  content?: readonly GoFishAST[];
};

/**
 * One set of guides a coord draws: its own, which the chart or layer with
 * the coord asks for, or those a chart nested in it says (`nestedGuides` in
 * coord.tsx), each drawn along that chart's box. `spaces` has one entry per
 * coordinate, `scopes` and `windows` one per axis of the box.
 */
export type GuideSet = {
  read: GuideRead[];
  /** What each coordinate holds: what the content laid out along it. */
  spaces: UnderlyingSpace[];
  /** The data-to-coordinate map on each axis: the scope the coord solved,
   *  or the frame a nested chart places its content in. */
  scopes: [ScopeSolution | undefined, ScopeSolution | undefined];
  /** Per axis of the box, the part of it the guides run over, in
   *  coordinates: a nested chart's box. Absent: the whole box,
   *  `[0, budget]`. */
  windows?: [[number, number], [number, number]];
  /** The nested chart the guides are drawn along, whose content holds the
   *  keys of its ordinal axes. Absent: the coord's own guides, whose keys
   *  are in all of its content. */
  chart?: GoFishNode;
};

/** The guides, laid out in the coord's frame: what draws under its content
 *  and what draws over it, and their reach on the page. */
export type Guides = {
  under: GoFishNode[];
  over: GoFishNode[];
  /** The box on the plane (math-handed, as `transform` maps into) that the
   *  ticks, labels and titles reach. */
  pageBox: BoundingBox;
};

/** One drawn axis, before its nodes are built. */
type AxisPlan = {
  /** Its coordinate. */
  k: number;
  /** The coordinate it sits at a value of (`edge`), and which way is out. */
  on: number;
  edge: number;
  sign: 1 | -1;
  /** Its ticks: its coordinate's value there, and label text. */
  ticks: { c: number; text: string }[];
  ordinal: boolean;
  /** Its line on the plane. */
  line: Pt[];
  title?: string;
};

/** A label with its tick and the axis it labels (`undefined` for a
 *  title), its turn, and where it lands on a page (`center`). */
type PlacedLabel = {
  label: LabelNode;
  tick: GoFishNode;
  tickOptions: TickOptions;
  axis: number | undefined;
  angle: number;
  center: (space: CoordinateTransform, half: HalfSize) => Pt;
};

/**
 * The geometry of a coord's coordinates in its box, in coordinate units,
 * read off its map (`coordinateMap`). `range(k)` is where coordinate k is
 * in the box: an axis's is the box's side, `[0, budget]`, and a coordinate
 * that is not an axis has its own window, since the box does not bound it.
 */
function coordinateGeometry(
  map: CoordinateMap,
  range: (k: number) => [number, number]
) {
  /** The box point where coordinate `i` is `ci` and coordinate `j` is
   *  `cj`. */
  const pointAt = (i: number, ci: number, j: number, cj: number): Pt =>
    pointWhere(map, i, ci, j, cj);
  /** The direction in the box in which coordinate `i` stays and coordinate
   *  `j` grows by `s`. */
  const step = (i: number, j: number, s: number): Pt => stepWhere(map, i, j, s);
  /** The values coordinate `i` takes in the box along the line where
   *  coordinate `j` is `cj`: where every coordinate is in its range. */
  const run = (i: number, j: number, cj: number): [number, number] => {
    const p0 = pointAt(i, 0, j, cj);
    const d = step(j, i, 1);
    let lo = -Infinity;
    let hi = Infinity;
    map.coordinates.forEach(({ gradient }, k) => {
      // Coordinate k is `beta + alpha * t` where coordinate i is t.
      const alpha = gradient[0] * d[0] + gradient[1] * d[1];
      if (alpha === 0) return;
      const beta = coordinateAt(map, k, p0);
      const [L, H] = range(k);
      const a = (L - beta) / alpha;
      const b = (H - beta) / alpha;
      lo = Math.max(lo, Math.min(a, b));
      hi = Math.min(hi, Math.max(a, b));
    });
    return [lo, hi];
  };
  return { pointAt, step, run };
}

/**
 * Build, lay out and place the guides of a coord.
 *
 * An axis of coordinate k sits at a value of the coordinate before it,
 * cyclically: in a box of two coordinates that is the other one.
 */
export function coordGuides(
  sets: readonly GuideSet[],
  frame: GuideFrame
): Guides {
  const { transform: T, budget, traits, units, names } = frame;
  const n = names.length;
  const before = (k: number): number => (k + n - 1) % n;
  const { map, coord } = frame;
  // Guides draw straight into the display list, in the muted tone of the
  // scopes around the coord (axis lines, ticks, their labels and titles).
  const muted = coord.roleColor(AXIS_COLOR) ?? "none";
  // The transform as the coord's interior lowers through it, its geometry
  // stored y-down.
  const stored = inPixels(T);
  const nodes = (frame.content ?? []).filter(
    (n): n is GoFishNode => n instanceof GoFishNode
  );
  const dirY = nodes.length > 0 ? yDirection(nodes[0]) : 1;
  const under: GoFishNode[] = [];
  const over: GoFishNode[] = [];
  const labels: PlacedLabel[] = [];
  /** A tick (`tickOptions`) and a label placed from it: past its end for a
   *  tick label, or by `center` for a title. */
  const place = (
    axis: number | undefined,
    tickOptions: TickOptions,
    text: string,
    font: ResolvedFont,
    angle = 0,
    center?: (tick: GoFishNode, label: LabelNode) => PlacedLabel["center"]
  ): PlacedLabel => {
    const tick = GuideTick(tickOptions, muted);
    const placed: PlacedLabel = {
      label: undefined!,
      tick,
      tickOptions,
      axis,
      angle,
      center: (space, half) => tickLabelCenter(tickOptions, tick, space, half),
    };
    placed.label = LabelText({
      text,
      font,
      fill: muted,
      rotate: angle || undefined,
      mark: {
        get dims() {
          return tick.dims;
        },
        node: tick,
      },
      // A tick label lowers where the guides placed it: against its tick by
      // `tickLabelCenter`, or past its axis's tick labels for a title.
      at: (space, half) => placed.center(space, half),
    });
    if (center !== undefined) placed.center = center(tick, placed.label);
    labels.push(placed);
    return placed;
  };
  const tickFont = coord.font(undefined, DEFAULT_STYLE.caption, "axis labels");
  const titleFont = coord.font(undefined, DEFAULT_STYLE.label, "axis title");

  // Each set draws its lines and places its ticks and labels; the labels of
  // every set are then kept or dropped together, below, so where two sets
  // meet (two sectors' axes along one ring) a label that would overlap one
  // of an earlier set is dropped as one of its own axis would be.
  for (const set of sets) addSet(set);
  // A space with an edge to what is seen (a solid's silhouette) draws it
  // with its grid, over the content, as an axis line.
  if (
    T.outline !== undefined &&
    sets.some((s) => s.windows === undefined && s.read.some((r) => r.grid))
  )
    over.push(GuideOutline(muted));

  /** Draw one set's lines, and place its ticks and labels. */
  function addSet({ read, spaces, scopes, windows, chart }: GuideSet): void {
    // The nodes that hold each key's band, collected once, on first use.
    let keys: Record<string, GoFishNode> | undefined;
    // Where an ordinal key sits on axis k, in coordinates: the center of the
    // node that holds its band in the set's content (a nested chart's, or
    // all of the coord's), read up to the coord. Before the content is
    // laid out (`content` absent: the coord measures how far its guides
    // reach at a plot size), the keys sit at the centers of equal bands
    // across the part of the axis the set runs over, the place a spread of
    // equal bands puts them. Only an axis of the box has bands: a
    // coordinate that is not an axis has no content laid out along it.
    const keyBand = (
      k: number,
      key: string
    ): IntervalLib.Interval | undefined => {
      const axis = axisOfCoordinate(k);
      if (axis === undefined) return undefined;
      if (frame.content === undefined) {
        const domain = (spaces[k] as { domain?: string[] }).domain ?? [];
        const i = domain.indexOf(key);
        const [lo, hi] = range(k);
        const w = (hi - lo) / domain.length;
        return i < 0 ? undefined : { min: lo + i * w, max: lo + (i + 1) * w };
      }
      if (keys === undefined) {
        keys = {};
        for (const n of chart === undefined ? nodes : [chart])
          Object.assign(keys, collectKeyMap(n));
      }
      const node = keys[key];
      if (node === undefined) return undefined;
      let { min, max } = node.dims[axis];
      if (min === undefined || max === undefined) return undefined;
      for (
        let p = node.parent;
        p !== undefined && p !== frame.coord;
        p = p.parent
      ) {
        min += p.projectedTranslate(axis) ?? 0;
        max += p.projectedTranslate(axis) ?? 0;
      }
      return axis === 1 && dirY < 0 ? { min: -max, max: -min } : { min, max };
    };
    const keyCenter = (k: number, key: string): number | undefined => {
      const band = keyBand(k, key);
      return band && (band.min + band.max) / 2;
    };
    // The data-to-coordinate map of a continuous coordinate. An axis's is its
    // scope's. A coordinate that is not an axis is `gradient · p + offset` in
    // coordinates as in data, so its map has the scale of the axes it reads,
    // which must share one, and the origin `gradient · O + offset (1 − σ)`.
    const frameOf = (k: number) => {
      if (!isCONTINUOUS(spaces[k])) return undefined;
      const axis = axisOfCoordinate(k);
      if (axis !== undefined) return scopeFrame(scopes[axis]);
      const { gradient, offset } = map.coordinates[k];
      let sigma: number | undefined;
      let origin = offset;
      for (const a of [0, 1] as const) {
        if (gradient[a] === 0) continue;
        const f = scopeFrame(scopes[a]);
        if (f === undefined) return undefined;
        if (sigma !== undefined && f.sigma !== sigma)
          throw new Error(
            `[gofish] the "${names[k]}" coordinate reads two axes of ` +
              `different scales, so it has no one scale of its own.`
          );
        sigma = f.sigma;
        origin += gradient[a] * f.originPx;
      }
      return sigma === undefined
        ? undefined
        : { sigma, originPx: origin - offset * sigma };
    };
    // Where each coordinate is in the box (`coordinateGeometry`).
    const range = (k: number): [number, number] => {
      const axis = axisOfCoordinate(k);
      if (axis !== undefined) return windows?.[axis] ?? [0, budget[axis]];
      const f = frameOf(k);
      const w = spaces[k];
      if (f === undefined || !isCONTINUOUS(w))
        throw new Error(
          `[gofish] the "${names[k]}" coordinate has no window in the box.`
        );
      return [
        f.sigma * w.dataInterval.min + f.originPx,
        f.sigma * w.dataInterval.max + f.originPx,
      ];
    };
    const { pointAt, step, run } = coordinateGeometry(map, range);
    /** The line where coordinate `j` is `cj`, running over coordinate `i`:
     *  its two ends in the box. */
    const segment = (i: number, j: number, cj: number): [Pt, Pt] => {
      const [lo, hi] = run(i, j, cj);
      return [pointAt(i, lo, j, cj), pointAt(i, hi, j, cj)];
    };
    const lineOn = (k: number, j: number, e: number): Pt[] => {
      const [lo, hi] = run(k, j, e);
      return Array.from({ length: LINE_SAMPLES + 1 }, (_, i) =>
        T.transform(pointAt(k, lo + ((hi - lo) * i) / LINE_SAMPLES, j, e))
      );
    };
    const mapOf = (k: number) => {
      const f = frameOf(k);
      return f === undefined
        ? undefined
        : (v: number) => f.sigma * v + f.originPx;
    };
    // A value of coordinate k (a number on a continuous one, a key on an
    // ordinal one) in coordinates.
    const coordinateOf = (k: number, v: number | string): number => {
      const map = mapOf(k);
      const c =
        map !== undefined && typeof v === "number"
          ? map(v)
          : isORDINAL(spaces[k])
            ? keyCenter(k, String(v))
            : undefined;
      if (c === undefined)
        throw new Error(
          `[gofish] axes: at: ${JSON.stringify(v)} is not a value of ` +
            `"${names[k]}" here.`
        );
      return c;
    };

    const plans: AxisPlan[] = [];
    const gridLines: { k: number; c: number }[] = [];
    for (let k = 0; k < n; k++) {
      const space = spaces[k];
      const { axis, on, grid } = read[k];
      if (isUNDEFINED(space) || (!on && !grid)) continue;
      const j = before(k);
      // With no `at`, the axis sits on the start edge of that coordinate,
      // except where it has a fixed zero (`HasZero`): its start is the point
      // the space grows out of (the polar center, or the rim of a donut's
      // hole), so the axis sits on its end edge (the outer ring of a polar
      // chart).
      const at: NonNullable<Exclude<AxisOptions, boolean>["at"]> =
        axis?.at ?? (traits[j].HasZero !== undefined ? "end" : "start");
      const [jLo, jHi] = run(j, k, 0);
      let edge =
        at === "start" ? jLo : at === "end" ? jHi : coordinateOf(j, at);
      const sign: 1 | -1 = at === "end" ? 1 : -1;
      let line = lineOn(k, j, edge);
      // An edge that is one point on the page (a pole of a solid, where every
      // meridian meets) has no room for an axis and its ticks: with no `at`,
      // the axis sits midway across the other coordinate instead (the
      // equator).
      if (axis?.at === undefined && pathLength(line, false) < SAME_POINT) {
        edge = (jLo + jHi) / 2;
        line = lineOn(k, j, edge);
      }
      // A grid drawn with no axis sits on no edge: its lines are counted
      // where they spread farthest apart, along the longest line across them
      // (a solid's equator, or its long side). Where every line across is as
      // long (a flat chart, the spokes of a polar one), that is the edge.
      if (!on)
        for (let i = 1; i <= ACROSS_SAMPLES; i++) {
          const e = jLo + ((jHi - jLo) * i) / ACROSS_SAMPLES;
          const l = lineOn(k, j, e);
          if (pathLength(l, false) > pathLength(line, false) + SAME_POINT)
            [edge, line] = [e, l];
        }
      const [lo, hi] = run(k, j, edge);

      let ticks: { c: number; text: string }[] = [];
      const ordinal = isORDINAL(space);
      const map = mapOf(k);
      // A tick of a continuous axis is drawn where its axis runs: on an axis
      // that cycles, a whole number of turns over.
      const cycle = traits[k].HasCycle?.period;
      const eps = 1e-9 * Math.max(1, Math.abs(hi));
      const inTurn = (c: number) =>
        cycle === undefined ? c : ((c % cycle) + cycle) % cycle;
      const onAxis = (c: number) =>
        inTurn(c) >= lo - eps && inTurn(c) <= hi + eps;
      if (ordinal) {
        // A key is ticked exactly when its marks are drawn: a space that
        // frames its own window (a spiral's turns) draws nothing wholly past
        // the frame, so a key whose band is has no tick; any other space
        // (polar, clock, wavy) draws every mark.
        const axis = axisOfCoordinate(k);
        for (const key of space.domain ?? []) {
          const band = keyBand(k, key);
          if (band === undefined) continue;
          if (
            frame.framed &&
            axis !== undefined &&
            whollyPastFrame(band, budget[axis])
          )
            continue;
          ticks.push({ c: (band.min + band.max) / 2, text: key });
        }
      } else if (map !== undefined) {
        // The ticks are the round values of the data the axis holds, on the
        // steps of its unit: the content's, else the coordinate's (degrees
        // on a geo space), else the decimal steps (`ticksIn`). On an
        // axis that cycles, the data may start anywhere in the turn and run
        // past its end, around again (a domain-inherent case: a coordinate
        // past one period is the same point as one inside it). Its ticks are
        // then one axis's length of data from where the data starts, each
        // kept where it lands on the axis, a whole number of turns over.
        // A scope over one value has no scale (σ 0): its axis ticks the data
        // itself, as a Cartesian axis ticks its domain.
        const f = frameOf(k)!;
        const scaled = scalesData(f);
        const data = isCONTINUOUS(space) ? space.dataInterval : undefined;
        let vLo: number;
        let vHi: number;
        if (!scaled && data !== undefined) [vLo, vHi] = [data.min, data.max];
        else {
          vLo =
            cycle !== undefined && data !== undefined
              ? data.min
              : (lo - f.originPx) / f.sigma;
          vHi = vLo + (hi - lo) / f.sigma;
        }
        const count = Math.max(
          2,
          Math.min(MAX_TICKS, Math.round(pathLength(line, false) / PX_PER_TICK))
        );
        ticks = ticksIn(
          Math.min(vLo, vHi),
          Math.max(vLo, vHi),
          count,
          spaceSteps(space) ?? units[k]?.steps
        )
          .map((v) => ({ c: map(v), text: fmtNum(v) }))
          .filter(({ c }) => onAxis(c));
      }
      // A tick that lands on the page where an earlier one did is the same
      // tick: the two ends of an axis that cycles.
      const seen: Pt[] = [];
      ticks = ticks.filter(({ c }) => {
        const p = T.transform(pointAt(k, c, j, edge));
        if (seen.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < SAME_POINT))
          return false;
        seen.push(p);
        return true;
      });
      if (grid && !ordinal) for (const { c } of ticks) gridLines.push({ k, c });
      if (!on) continue;
      // A title is placed past the end of its axis line. An axis that cycles
      // has no end, so it gets none unless one is asked for.
      const inferred =
        traits[k].HasCycle === undefined
          ? (spaceTitle(space) ?? names[k])
          : undefined;
      plans.push({
        k,
        on: j,
        edge,
        sign,
        ticks,
        ordinal,
        line,
        title: axisTitle(axis, inferred),
      });
    }

    // Lines: grid lines, then the axis lines over them. A grid line of
    // coordinate k runs over the coordinate before it.
    const lineOf = ([from, to]: [Pt, Pt], color: string): GoFishNode =>
      GuideLine({ from, to, color });
    // Grid lines draw under the content, axis lines over it, as an axis
    // drawn across the content (a radius axis on a spoke) must show.
    pushAll(
      under,
      gridLines.map(({ k, c }) => lineOf(segment(before(k), k, c), GRID_COLOR))
    );
    pushAll(
      over,
      plans.map((p) => lineOf(segment(p.k, p.on, p.edge), muted))
    );

    // Ticks and labels. A tick whose segment would lie along another axis's
    // line says nothing (the radius axis's last tick, at the outer ring of a
    // polar chart, runs along the ring): it and its label are not drawn.
    const nearLine = (q: Pt, line: Pt[]) =>
      line.some(
        (p, i) =>
          i > 0 &&
          segDist(q[0], q[1], line[i - 1][0], line[i - 1][1], p[0], p[1]) < 0.75
      );
    for (const plan of plans) {
      const { k, on: j, edge, sign } = plan;
      // A tick continues the grid line of its value out of the box: along
      // its own coordinate's line, away from the edge.
      const out = step(k, j, sign);
      const along = step(j, k, 1);
      // How far the axis's tick labels reach out of the box, square to the
      // axis at each tick: the title sits past the farthest.
      let reach = 0;
      const reachOf = ({ label, tickOptions }: PlacedLabel) => {
        const { at, dir, length, gap } = tickOptions;
        const half = label.halfSize(0);
        const u = pageDirection(T, at, dir);
        const n = normalToward(pageDirection(T, at, along), u);
        const d = length + gap + halfAlong(half, u);
        reach = Math.max(
          reach,
          d * (u[0] * n[0] + u[1] * n[1]) + halfAlong(half, n)
        );
      };
      for (const { c, text } of plan.ticks) {
        const at = pointAt(k, c, j, edge);
        // An ordinal axis's labels name bands, so they have no ticks, as on
        // a Cartesian chart.
        if (plan.ordinal) {
          reachOf(
            place(
              k,
              { at, dir: out, length: 0, gap: ORDINAL_LABEL_GAP },
              text,
              tickFont
            )
          );
          continue;
        }
        const p = T.transform(at);
        const u = pageDirection(T, at, out);
        const lies = (f: number) =>
          plans.some(
            (o) =>
              o !== plan &&
              nearLine(
                [p[0] + u[0] * TICK_LEN * f, p[1] + u[1] * TICK_LEN * f],
                o.line
              )
          );
        if (lies(0.5) && lies(1)) continue;
        reachOf(
          place(
            k,
            { at, dir: out, length: TICK_LEN, gap: LABEL_TICK_GAP },
            text,
            tickFont
          )
        );
      }
      if (plan.title !== undefined) {
        const [lo, hi] = run(k, j, edge);
        const at = pointAt(
          k,
          lo + (hi - lo) * halfwayAlong(plan.line),
          j,
          edge
        );
        const tickOptions = { at, dir: out, length: 0, gap: 0 };
        place(
          undefined,
          tickOptions,
          plan.title,
          titleFont,
          readableAngle(pageDirection(T, at, along)),
          (tick, label) => (space) =>
            titleCenter(
              tickOptions,
              along,
              tick,
              space,
              reach + TITLE_CONTENT_GAP + label.halfSize(0).hy
            )
        );
      }
    }
  }

  // Lay them out in the coord's frame, each at its tick's point (lines and
  // ticks place themselves; a label is drawn where its tick places it).
  const marks = [...under, ...over, ...labels.map(({ tick }) => tick)];
  for (const node of [...marks, ...labels.map(({ label }) => label.node)]) {
    node.parent = frame.coord;
    node.resolveUnderlyingSpace();
  }
  for (const node of marks) node.layout(budget, [undefined, undefined]);
  for (const { label, tickOptions } of labels) {
    const placeable = label.node.layout(budget, [undefined, undefined]);
    placeable.place("x", tickOptions.at[0], "center");
    placeable.place("y", tickOptions.at[1], "center");
  }

  // Their reach on the plane: each tick's segment and each label's box.
  // A label that would overlap an earlier one of its axis (or an earlier
  // title, for a title) is not drawn, nor is its tick: the ends of an axis
  // that cycles can hold two ticks a few pixels apart (0 and 650 on a turn
  // of 655).
  const box = empty();
  const add = ([x, y]: Pt) => {
    // Stored y runs down; the plane's runs up.
    box.minX = Math.min(box.minX, x);
    box.maxX = Math.max(box.maxX, x);
    box.minY = Math.min(box.minY, -y);
    box.maxY = Math.max(box.maxY, -y);
  };
  const boxOf = ({ label, angle, center }: PlacedLabel): BoundingBox => {
    const half = label.halfSize(angle);
    const [cx, cy] = center(stored, half);
    return {
      minX: cx - half.hx,
      maxX: cx + half.hx,
      minY: cy - half.hy,
      maxY: cy + half.hy,
    };
  };
  const overlaps = (a: BoundingBox, b: BoundingBox) =>
    a.minX < b.maxX && b.minX < a.maxX && a.minY < b.maxY && b.minY < a.maxY;
  const kept: { axis: number | undefined; box: BoundingBox }[] = [];
  const drawn = labels.filter((placed) => {
    const { tick, tickOptions, axis } = placed;
    const own = boxOf(placed);
    if (kept.some((o) => o.axis === axis && overlaps(o.box, own))) return false;
    kept.push({ axis, box: own });
    add([own.minX, own.minY]);
    add([own.maxX, own.maxY]);
    const t = tick.dims;
    const [a, b] = tickSegment(
      tickOptions,
      tick,
      [t[0].center!, t[1].center!],
      stored
    );
    add(a);
    add(b);
    return true;
  });
  pushAll(
    over,
    drawn.map(({ tick }) => tick)
  );
  pushAll(
    over,
    drawn.map(({ label }) => label.node)
  );
  return { under, over, pageBox: box };
}
