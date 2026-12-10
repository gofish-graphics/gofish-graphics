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
 * - A tick label is a label (`LabelText`) whose mark is its tick, and the
 *   tick places it (`tickLabelCenter`): upright, a gap past the end of the
 *   tick, along the tick. An axis title is a label past the end of its axis
 *   line, in the direction the axis runs there.
 *
 * The coord builds these after it has fit its content (they read the map
 * its scopes solved), lays them out in its own frame, and lowers them
 * through its transform under and over its content. They are not among its
 * children, so the type, claim and paint passes over the content never see
 * them: they map no data and take no room in the coord's fit.
 */

import { ticks as d3Ticks } from "d3-array";
import type { DisplayList } from "gofish-ir";
import { GoFishNode } from "../_node";
import type { GoFishAST } from "../_ast";
import { path, transformPath } from "../../path";
import { FALLBACK_FONT_FAMILY } from "../shapes/fontUtils";
import { LabelText, type LabelNode } from "../labels/labelNode";
import type { HalfSize } from "../labels/collide";
import { displayDims } from "../dims";
import { boxExtent } from "../extent";
import {
  UNDEFINED,
  isCONTINUOUS,
  isORDINAL,
  isUNDEFINED,
  spaceTitle,
  type UnderlyingSpace,
} from "../underlyingSpace";
import { scopeFrame, type ScopeSolution } from "../solver/scopes";
import { yDirection } from "../axisDirection";
import {
  lowerStyle,
  pageDirection,
  pathToPixelSVG,
} from "../displayList/lowerHelpers";
import { fmtNum } from "../elaborationUtils";
import type { CoordAxesOptions, AxisOptions } from "../gofish";
import type {
  AxisTraits,
  CoordinateTransform,
} from "../coordinateTransforms/coord";
import {
  AXIS_COLOR,
  LABEL_FONT_SIZE,
  LABEL_TICK_GAP,
  ORDINAL_LABEL_GAP,
  TICK_LEN,
  TITLE_COLOR,
  TITLE_CONTENT_GAP,
  TITLE_FONT_SIZE,
  axisTitle,
  collectKeyMap,
} from "./elaborate";
import type { BoundingBox } from "../../util/bbox";
import { segDist } from "../geometry/plane";
import { pathLength } from "../labels/collide";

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

type Pt = [number, number];

/** Where an axis sits along the coordinate before its own: its start edge,
 *  its end edge, or a data value of that coordinate (a floating axis). */
export type GuideAt = "start" | "end" | number | string;

/** One coordinate's guide options, as read. */
type GuideRead = {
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
 * the coordinate's names: its own name (`theta`, `r`, `lon`, ...), or, for
 * the coordinates on the box's two axes, the `x` / `y` every space also has.
 * A key that names no coordinate, or one coordinate named twice, is an
 * error.
 */
export function readGuideOptions(
  axes: CoordAxesOptions | undefined,
  grid: GridOptions | undefined,
  names: readonly string[]
): GuideRead[] {
  const xy = ["x", "y"];
  const keyed = <T,>(
    opt: Record<string, T>,
    what: string
  ): (T | undefined)[] => {
    for (const key of Object.keys(opt))
      if (!names.includes(key) && !xy.includes(key))
        throw new Error(
          `[gofish] ${what}: "${key}" is not a coordinate of this space; ` +
            `its coordinates are ${listNames(names)}.`
        );
    return names.map((name, k) => {
      const own = opt[name];
      const plain = k >= xy.length || name === xy[k] ? undefined : opt[xy[k]];
      if (own !== undefined && plain !== undefined)
        throw new Error(
          `[gofish] ${what}: "${name}" and "${xy[k]}" name the same ` +
            `coordinate; give one.`
        );
      return own ?? plain;
    });
  };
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

/** `"a"`, `"a" and "b"`, `"a", "b" and "c"`. */
const listNames = (names: readonly string[]): string => {
  const quoted = names.map((n) => `"${n}"`);
  return quoted.length < 2
    ? quoted.join("")
    : `${quoted.slice(0, -1).join(", ")} and ${quoted[quoted.length - 1]}`;
};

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
        if (svg === undefined) return [];
        return [
          {
            kind: "path",
            d: svg,
            role: "overlay",
            style: lowerStyle({
              fill: "none",
              stroke,
              strokeWidth: LINE_WIDTH,
            }),
          },
        ];
      },
    },
    []
  );
}

/** Where a tick runs from its point: along `dir`, a direction in the
 *  coord's coordinates (math-handed), `length` pixels. Its label sits `gap`
 *  pixels past the tick's point. */
type TickOptions = { at: Pt; dir: Pt; length: number; gap: number };

/**
 * A tick: a straight segment `length` pixels long on the page, from its
 * point along the page direction `dir` takes there. Its box is that point,
 * of no size. A tick of length 0 draws nothing: it is the point an ordinal
 * label or a title is placed from.
 */
function GuideTick(opts: TickOptions): GoFishNode {
  return guideNode(
    "guideTick",
    opts.at,
    (p, self, space, toPixel) => {
      if (opts.length === 0) return undefined;
      const [a, b] = tickSegment(opts, self, p, space);
      const [ax, ay] = toPixel(a);
      const [bx, by] = toPixel(b);
      return `M${ax},${ay} L${bx},${by}`;
    },
    AXIS_COLOR
  );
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

/** An upright box's half extent along the unit vector `u`. */
const halfAlong = (half: HalfSize, u: Pt): number =>
  Math.abs(u[0]) * half.hx + Math.abs(u[1]) * half.hy;

/**
 * Where a tick's label lands on the page `space` maps into: upright, `gap`
 * pixels past the tick's point along the tick's direction, and its half box
 * past that, measured along the same direction.
 */
function tickLabelCenter(
  opts: TickOptions,
  tick: GoFishNode,
  space: CoordinateTransform,
  half: HalfSize
): Pt {
  const t = tick.dims;
  const p: Pt = [t[0].center!, t[1].center!];
  const u = tickDirection(opts, tick, p, space);
  const a = space.transform(p);
  const reach = opts.gap + halfAlong(half, u);
  return [a[0] + u[0] * reach, a[1] + u[1] * reach];
}

/** What a coord hands its guides once it has fit its content. Each array
 *  has one entry per coordinate, except `budget` and `scopes`, which have
 *  one per axis of the box. */
export type GuideFrame = {
  /** The coord's node: the guides are laid out in its frame. */
  coord: GoFishNode;
  /** The transform the coord lowers through, math-handed (y up). */
  transform: CoordinateTransform;
  /** The same transform as the coord's interior lowers through it, its
   *  geometry stored y-down (`inPixels`). */
  stored: CoordinateTransform;
  /** The box in coordinates: `[0, budget[k]]` on each axis. */
  budget: [number, number];
  spaces: UnderlyingSpace[];
  /** The scope the coord solved on each axis: its data-to-coordinate map. */
  scopes: [ScopeSolution | undefined, ScopeSolution | undefined];
  traits: AxisTraits[];
  /** The coordinates' names (`theta`, `r`; `x`, `y` where none). */
  names: string[];
  /** What three coordinates are shares of (a ternary space's). */
  whole?: number;
  /** The coord's content, laid out and placed in its frame. */
  content: readonly GoFishAST[];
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
 *  title). */
type PlacedLabel = {
  label: LabelNode;
  tick: GoFishNode;
  tickOptions: TickOptions;
  axis: number | undefined;
};

/**
 * The geometry of a coord's coordinates in its box, in coordinate units: the
 * box's axis k holds coordinate k. A third coordinate is a share of `whole`,
 * the whole less the first two, and every coordinate is read on
 * [0, whole] (a ternary space, whose box is in data units).
 */
function coordinateGeometry(budget: [number, number], whole?: number) {
  /** All the coordinates where coordinate `i` is `ci` and coordinate `j`
   *  is `cj`. */
  const valuesAt = (i: number, ci: number, j: number, cj: number) => {
    const v = [0, 0];
    v[i] = ci;
    v[j] = cj;
    if (whole !== undefined) v[3 - i - j] = whole - ci - cj;
    return v;
  };
  /** The box point where coordinate `i` is `ci` and coordinate `j` is
   *  `cj`. */
  const pointAt = (i: number, ci: number, j: number, cj: number): Pt => {
    const v = valuesAt(i, ci, j, cj);
    return [v[0], v[1]];
  };
  /** The direction in the box in which coordinate `i` stays and coordinate
   *  `j` grows by `s` (the third, if any, takes up the change). */
  const step = (i: number, j: number, s: number): Pt => {
    const d = [0, 0];
    d[j] = s;
    if (whole !== undefined) d[3 - i - j] = -s;
    return [d[0], d[1]];
  };
  /** The values coordinate `i` takes in the box where coordinate `j` is
   *  `cj`. */
  const run = (i: number, _j: number, cj: number): [number, number] =>
    whole === undefined
      ? [0, budget[i]]
      : [Math.max(0, -cj), Math.min(whole, whole - cj)];
  return { pointAt, step, run };
}

/**
 * Build, lay out and place the guides of a coord.
 *
 * An axis of coordinate k sits at a value of the coordinate before it,
 * cyclically: in a box of two coordinates that is the other one.
 */
export function coordGuides(read: GuideRead[], frame: GuideFrame): Guides {
  const { transform: T, budget, spaces, scopes, traits, names } = frame;
  const n = names.length;
  const before = (k: number): number => (k + n - 1) % n;
  const { pointAt, step, run } = coordinateGeometry(budget, frame.whole);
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

  // Where an ordinal key sits on axis k, in coordinates: the center of the
  // node that holds its band, read up to the coord.
  let keys: Record<string, GoFishNode> | undefined;
  const nodes = frame.content.filter(
    (n): n is GoFishNode => n instanceof GoFishNode
  );
  const dirY = nodes.length > 0 ? yDirection(nodes[0]) : 1;
  const keyCenter = (k: number, key: string): number | undefined => {
    if (k > 1) return undefined;
    keys ??= Object.assign({}, ...nodes.map(collectKeyMap));
    const node = keys![key];
    if (node === undefined) return undefined;
    let c = node.dims[k].center;
    if (c === undefined) return undefined;
    for (
      let p = node.parent;
      p !== undefined && p !== frame.coord;
      p = p.parent
    )
      c += p.projectedTranslate(k as 0 | 1) ?? 0;
    return k === 1 ? c * dirY : c;
  };
  // The data-to-coordinate map of a continuous coordinate. A coordinate
  // past the box's axes is a share of the whole, in data units, as the box
  // of a space of shares is.
  const frameOf = (k: number) =>
    !isCONTINUOUS(spaces[k])
      ? undefined
      : k < 2
        ? scopeFrame(scopes[k])
        : { sigma: 1, originPx: 0 };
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
    const at: GuideAt =
      axis?.at ?? (traits[j].HasZero !== undefined ? "end" : "start");
    const [jLo, jHi] = run(j, k, 0);
    const edge =
      at === "start" ? jLo : at === "end" ? jHi : coordinateOf(j, at);
    const sign: 1 | -1 = at === "end" ? 1 : -1;
    const line = lineOn(k, j, edge);
    const [lo, hi] = run(k, j, edge);

    let ticks: { c: number; text: string }[] = [];
    const ordinal = isORDINAL(space);
    const map = mapOf(k);
    if (ordinal) {
      for (const key of space.domain ?? []) {
        const c = keyCenter(k, key);
        if (c !== undefined) ticks.push({ c, text: key });
      }
    } else if (map !== undefined) {
      // The ticks are the round values of the data the axis holds. On an
      // axis that cycles, the data may start anywhere in the turn and run
      // past its end, around again (a domain-inherent case: a coordinate
      // past one period is the same point as one inside it). Its ticks are
      // then one axis's length of data from where the data starts, each
      // kept where it lands on the axis, a whole number of turns over.
      const f = frameOf(k)!;
      const cycle = traits[k].HasCycle?.period;
      const start = isCONTINUOUS(space) ? space.dataInterval.min : undefined;
      const vLo =
        cycle !== undefined && start !== undefined
          ? start
          : (lo - f.originPx) / f.sigma;
      const vHi = vLo + (hi - lo) / f.sigma;
      const count = Math.max(
        2,
        Math.min(MAX_TICKS, Math.round(pathLength(line, false) / PX_PER_TICK))
      );
      const eps = 1e-9 * Math.max(1, Math.abs(hi));
      const inTurn = (c: number) =>
        cycle === undefined ? c : ((c % cycle) + cycle) % cycle;
      ticks = d3Ticks(Math.min(vLo, vHi), Math.max(vLo, vHi), count)
        .map((v) => ({ c: map(v), text: fmtNum(v) }))
        .filter(({ c }) => inTurn(c) >= lo - eps && inTurn(c) <= hi + eps);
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
  const under = gridLines.map(({ k, c }) =>
    lineOf(segment(before(k), k, c), GRID_COLOR)
  );
  const over = plans.map((p) => lineOf(segment(p.k, p.on, p.edge), AXIS_COLOR));

  // Ticks and labels. A tick whose segment would lie along another axis's
  // line says nothing (the radius axis's last tick, at the outer ring of a
  // polar chart, runs along the ring): it and its label are not drawn.
  const nearLine = (q: Pt, line: Pt[]) =>
    line.some(
      (p, i) =>
        i > 0 &&
        segDist(q[0], q[1], line[i - 1][0], line[i - 1][1], p[0], p[1]) < 0.75
    );
  const labels: PlacedLabel[] = [];
  /** A tick (`tickOptions`) and a label it places past its end. */
  const place = (
    axis: number | undefined,
    tickOptions: TickOptions,
    text: string,
    font: { size: number; color: string }
  ) => {
    const tick = GuideTick(tickOptions);
    const label = LabelText({
      text,
      fontSize: font.size,
      fontFamily: FALLBACK_FONT_FAMILY,
      fill: font.color,
      mark: {
        get dims() {
          return tick.dims;
        },
        placeLabel: (space, half) =>
          tickLabelCenter(tickOptions, tick, space, half),
      },
    });
    labels.push({ label, tick, tickOptions, axis });
  };
  const tickFont = { size: LABEL_FONT_SIZE, color: AXIS_COLOR };
  for (const plan of plans) {
    const { k, on: j, edge, sign } = plan;
    // A tick continues the grid line of its value out of the box: along
    // its own coordinate's line, away from the edge.
    const out = step(k, j, sign);
    for (const { c, text } of plan.ticks) {
      const at = pointAt(k, c, j, edge);
      // An ordinal axis's labels name bands, so they have no ticks, as on
      // a Cartesian chart.
      if (plan.ordinal) {
        place(
          k,
          { at, dir: out, length: 0, gap: ORDINAL_LABEL_GAP },
          text,
          tickFont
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
      place(
        k,
        { at, dir: out, length: TICK_LEN, gap: TICK_LEN + LABEL_TICK_GAP },
        text,
        tickFont
      );
    }
    if (plan.title !== undefined)
      place(
        undefined,
        {
          at: pointAt(k, run(k, j, edge)[1], j, edge),
          dir: step(j, k, 1),
          length: 0,
          gap: TITLE_CONTENT_GAP,
        },
        plan.title,
        { size: TITLE_FONT_SIZE, color: TITLE_COLOR }
      );
  }

  // Lay them out in the coord's frame, each at its tick's point (lines and
  // ticks place themselves; a label is drawn where its tick places it).
  const guides = [
    ...under,
    ...over,
    ...labels.map(({ tick }) => tick),
    ...labels.map(({ label }) => label.node),
  ];
  for (const node of guides) {
    node.parent = frame.coord;
    node.resolveUnderlyingSpace();
  }
  for (const node of guides)
    if (node.type !== "label") node.layout(budget, [undefined, undefined]);
  for (const { label, tickOptions } of labels) {
    const placeable = label.node.layout(budget, [undefined, undefined]);
    placeable.place("x", tickOptions.at[0], "center");
    placeable.place("y", tickOptions.at[1], "center");
  }

  // Their reach on the plane: each tick's segment and each label's box.
  // A label that would overlap an earlier one of its axis (or an earlier
  // title, for a title) is not drawn, nor is its tick: the ends of an axis
  // that cycles can hold two ticks a few pixels apart (0 and 650 on a turn
  // of 655). A title names its axis, so a tick label that would overlap a
  // title is not drawn either: in a ternary space an axis ends at a corner,
  // where the next axis's 0 is.
  const box: BoundingBox = {
    minX: Infinity,
    maxX: -Infinity,
    minY: Infinity,
    maxY: -Infinity,
  };
  const add = ([x, y]: Pt) => {
    // Stored y runs down; the plane's runs up.
    box.minX = Math.min(box.minX, x);
    box.maxX = Math.max(box.maxX, x);
    box.minY = Math.min(box.minY, -y);
    box.maxY = Math.max(box.maxY, -y);
  };
  const boxOf = ({ label, tick, tickOptions }: PlacedLabel): BoundingBox => {
    const half = label.halfSize(0);
    const [cx, cy] = tickLabelCenter(tickOptions, tick, frame.stored, half);
    return {
      minX: cx - half.hx,
      maxX: cx + half.hx,
      minY: cy - half.hy,
      maxY: cy + half.hy,
    };
  };
  const overlaps = (a: BoundingBox, b: BoundingBox) =>
    a.minX < b.maxX && b.minX < a.maxX && a.minY < b.maxY && b.minY < a.maxY;
  const titleBoxes = labels.filter(({ axis }) => axis === undefined).map(boxOf);
  const kept: { axis: number | undefined; box: BoundingBox }[] = [];
  const drawn = labels.filter((placed) => {
    const { tick, tickOptions, axis } = placed;
    const own = boxOf(placed);
    if (
      kept.some((o) => o.axis === axis && overlaps(o.box, own)) ||
      (axis !== undefined && titleBoxes.some((t) => overlaps(t, own)))
    )
      return false;
    kept.push({ axis, box: own });
    add([own.minX, own.minY]);
    add([own.maxX, own.maxY]);
    const t = tick.dims;
    const [a, b] = tickSegment(
      tickOptions,
      tick,
      [t[0].center!, t[1].center!],
      frame.stored
    );
    add(a);
    add(b);
    return true;
  });
  over.push(
    ...drawn.map(({ tick }) => tick),
    ...drawn.map(({ label }) => label.node)
  );
  return { under, over, pageBox: box };
}
