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
 *   leaves the axis in the direction the other coordinate's grid line takes
 *   at that point (`pageDirection`): square to the axis where grid lines
 *   cross at right angles.
 * - A tick label is a label (`LabelText`) whose mark is its tick, so it is
 *   placed as any label under a coord is (`placedCenter`): upright, a gap
 *   past the end of its tick. An axis title is a label past the end of its
 *   axis line, in the direction the axis runs there.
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
import { LabelText, placedCenter, type LabelNode } from "../labels/labelNode";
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

const AXES = [0, 1] as const;
const other = (k: 0 | 1): 0 | 1 => (1 - k) as 0 | 1;
type Pt = [number, number];

/** Where an axis sits along the other coordinate: its start edge, its end
 *  edge, or a data value of the other coordinate (a floating axis). */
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
 * the coordinate's names: its own name (`theta`, `r`, `lon`, ...), or the
 * `x` / `y` every space also has. A key that names neither coordinate, or
 * one coordinate named twice, is an error.
 */
export function readGuideOptions(
  axes: CoordAxesOptions | undefined,
  grid: GridOptions | undefined,
  names: readonly [string, string]
): [GuideRead, GuideRead] {
  const keyed = <T,>(opt: Record<string, T>, what: string): [T?, T?] => {
    const xy = ["x", "y"];
    for (const key of Object.keys(opt))
      if (!names.includes(key) && !xy.includes(key))
        throw new Error(
          `[gofish] ${what}: "${key}" is not a coordinate of this space; ` +
            `its coordinates are ${names.map((n) => `"${n}"`).join(" and ")}.`
        );
    return AXES.map((k) => {
      const own = opt[names[k]];
      const plain = names[k] === xy[k] ? undefined : opt[xy[k]];
      if (own !== undefined && plain !== undefined)
        throw new Error(
          `[gofish] ${what}: "${names[k]}" and "${xy[k]}" name the same ` +
            `coordinate; give one.`
        );
      return own ?? plain;
    }) as [T?, T?];
  };
  const axisOpts: [AxisOptions?, AxisOptions?] =
    axes === undefined || typeof axes === "boolean"
      ? [axes, axes]
      : keyed(axes as Record<string, AxisOptions>, "axes");
  const gridOpts: [boolean?, boolean?] =
    grid === undefined || typeof grid === "boolean"
      ? [grid, grid]
      : keyed(grid, "grid");
  return AXES.map((k) => {
    // An axes object turns on each coordinate it leaves out, as a
    // Cartesian chart's does.
    const opt =
      axisOpts[k] ??
      (typeof axes === "object" && axes !== null ? true : undefined);
    const axis = typeof opt === "object" && opt !== null ? opt : undefined;
    for (const key of CARTESIAN_ONLY)
      if (axis?.[key] !== undefined)
        throw new Error(
          `[gofish] axes.${names[k]}.${key} is not supported under a ` +
            `coordinate transform yet.`
        );
    return {
      axis,
      on: opt !== undefined && opt !== false,
      grid: gridOpts[k] === true,
    };
  }) as [GuideRead, GuideRead];
}

/**
 * A tick: a straight segment `length` pixels long on the page, from its
 * point along the page direction one coordinate takes there, `sign` saying
 * which way along it (in the node's axis order). Its box is that point, of
 * no size, so a label that marks it is placed from the point. A tick of
 * length 0 draws nothing: it is the point an ordinal label or a title is
 * placed from.
 */
function GuideTick(opts: {
  at: Pt;
  axis: 0 | 1;
  sign: 1 | -1;
  length: number;
}): GoFishNode {
  const node: GoFishNode = new GoFishNode(
    {
      type: "guideTick",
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
        transform: { translate: [opts.at[0], opts.at[1]] },
      }),
      lower: (
        { intrinsicDims, transform, coordinateTransform, toPixel },
        _children,
        self
      ): DisplayList.DisplayItem[] => {
        if (opts.length === 0) return [];
        const [a, b] = tickSegment(
          self,
          displayDims(intrinsicDims, transform),
          coordinateTransform
        );
        const [ax, ay] = toPixel(a);
        const [bx, by] = toPixel(b);
        return [
          {
            kind: "path",
            d: `M${ax},${ay} L${bx},${by}`,
            role: "overlay",
            style: lowerStyle({
              fill: "none",
              stroke: AXIS_COLOR,
              strokeWidth: LINE_WIDTH,
            }),
          },
        ];
      },
    },
    []
  );
  tickOptions.set(node, opts);
  return node;
}

/**
 * A line of constant coordinate: the segment from `from` to `to` in the
 * coord's coordinates, which differ on one axis only. Under a transform it
 * is resampled as it is drawn (`transformPath`), as the midline of a rect
 * that embeds one axis is, so it bends with the coord.
 */
function GuideLine(opts: { from: Pt; to: Pt; color: string }): GoFishNode {
  return new GoFishNode(
    {
      type: "guideLine",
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
        transform: { translate: [opts.from[0], opts.from[1]] },
      }),
      lower: (
        { intrinsicDims, transform, coordinateTransform, toPixel },
        _children,
        self
      ): DisplayList.DisplayItem[] => {
        // The ends in the frame the node is stored in.
        const d = displayDims(intrinsicDims, transform);
        const a: Pt = [d[0].center, d[1].center];
        const b: Pt = [
          a[0] + opts.to[0] - opts.from[0],
          a[1] + (opts.to[1] - opts.from[1]) * yDirection(self),
        ];
        const line = path([a, b], {});
        return [
          {
            kind: "path",
            d: pathToPixelSVG(
              coordinateTransform === undefined
                ? line
                : transformPath(line, coordinateTransform, { resample: true }),
              toPixel
            ),
            role: "overlay",
            style: lowerStyle({
              fill: "none",
              stroke: opts.color,
              strokeWidth: LINE_WIDTH,
            }),
          },
        ];
      },
    },
    []
  );
}

const tickOptions = new WeakMap<
  GoFishNode,
  { axis: 0 | 1; sign: 1 | -1; length: number }
>();

/** A tick's two ends on the page, in the frame `space` maps into (its
 *  point's frame where there is no transform). The step is in the frame the
 *  node is stored in, so its axis order is turned into it. */
function tickSegment(
  tick: GoFishNode,
  dims: readonly { center?: number }[],
  space: CoordinateTransform | undefined
): [Pt, Pt] {
  const { axis, sign, length } = tickOptions.get(tick)!;
  const p: Pt = [dims[0].center!, dims[1].center!];
  const s = axis === 1 ? sign * yDirection(tick) : sign;
  const dir: Pt = axis === 0 ? [s, 0] : [0, s];
  const u = space === undefined ? dir : pageDirection(space, p, dir);
  const a = space === undefined ? p : space.transform(p);
  return [a, [a[0] + u[0] * length, a[1] + u[1] * length]];
}

/** What a coord hands its guides once it has fit its content. */
export type GuideFrame = {
  /** The coord's node: the guides are laid out in its frame. */
  coord: GoFishNode;
  /** The transform the coord lowers through, math-handed (y up). */
  transform: CoordinateTransform;
  /** The box in coordinates: `[0, budget[k]]` on each axis. */
  budget: [number, number];
  spaces: [UnderlyingSpace, UnderlyingSpace];
  /** The scope the coord solved on each axis: its data-to-coordinate map. */
  scopes: [ScopeSolution | undefined, ScopeSolution | undefined];
  traits: [AxisTraits, AxisTraits];
  /** The coordinates' names (`theta`, `r`; `x`, `y` where none). */
  names: [string, string];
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
  k: 0 | 1;
  /** Where it sits on the other coordinate, and which way is out. */
  edge: number;
  sign: 1 | -1;
  /** Its ticks: coordinate on its own axis and label text. */
  ticks: { c: number; text: string }[];
  ordinal: boolean;
  /** Its line on the plane. */
  line: Pt[];
  title?: string;
};

/**
 * Build, lay out and place the guides of a coord.
 */
export function coordGuides(
  read: [GuideRead, GuideRead],
  frame: GuideFrame
): Guides {
  const { transform: T, budget, spaces, scopes, traits, names } = frame;
  const point = (k: 0 | 1, c: number, e: number): Pt =>
    k === 0 ? [c, e] : [e, c];
  const page = (k: 0 | 1, c: number, e: number): Pt =>
    T.transform(point(k, c, e));
  const lineOn = (k: 0 | 1, e: number): Pt[] =>
    Array.from({ length: LINE_SAMPLES + 1 }, (_, i) =>
      page(k, (budget[k] * i) / LINE_SAMPLES, e)
    );
  const length = (pts: Pt[]) =>
    pts.reduce(
      (s, p, i) =>
        i === 0
          ? 0
          : s + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]),
      0
    );

  // Where an ordinal key sits on axis k, in coordinates: the center of the
  // node that holds its band, read up to the coord.
  let keys: Record<string, GoFishNode> | undefined;
  const nodes = frame.content.filter(
    (n): n is GoFishNode => n instanceof GoFishNode
  );
  const dirY = nodes.length > 0 ? yDirection(nodes[0]) : 1;
  const keyCenter = (k: 0 | 1, key: string): number | undefined => {
    keys ??= Object.assign({}, ...nodes.map(collectKeyMap));
    const n = keys![key];
    if (n === undefined) return undefined;
    let c = n.dims[k].center;
    if (c === undefined) return undefined;
    for (let p = n.parent; p !== undefined && p !== frame.coord; p = p.parent)
      c += p.projectedTranslate(k) ?? 0;
    return k === 1 ? c * dirY : c;
  };
  // The data-to-coordinate map of a continuous axis.
  const mapOf = (k: 0 | 1) => {
    const f = isCONTINUOUS(spaces[k]) ? scopeFrame(scopes[k]) : undefined;
    return f === undefined
      ? undefined
      : (v: number) => f.sigma * v + f.originPx;
  };
  // A value of axis k (a number on a continuous axis, a key on an ordinal
  // one) in coordinates.
  const coordinateOf = (k: 0 | 1, v: number | string): number => {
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
  const gridLines: { k: 0 | 1; c: number }[] = [];
  for (const k of AXES) {
    const space = spaces[k];
    const { axis, on, grid } = read[k];
    if (isUNDEFINED(space) || (!on && !grid)) continue;
    const b = other(k);
    // With no `at`, the axis sits on the start edge of the other
    // coordinate, except where that coordinate has a fixed zero
    // (`HasZero`): its start is the point the space grows out of (the
    // polar center, or the rim of a donut's hole), so the axis sits on
    // its end edge (the outer ring of a polar chart).
    const at: GuideAt =
      (axis as { at?: GuideAt } | undefined)?.at ??
      (traits[b].HasZero !== undefined ? "end" : "start");
    const edge =
      at === "start" ? 0 : at === "end" ? budget[b] : coordinateOf(b, at);
    const sign: 1 | -1 = at === "end" ? 1 : -1;

    let ticks: { c: number; text: string }[] = [];
    const ordinal = isORDINAL(space);
    const map = mapOf(k);
    if (ordinal) {
      for (const key of space.domain ?? []) {
        const c = keyCenter(k, key);
        if (c !== undefined) ticks.push({ c, text: key });
      }
    } else if (map !== undefined) {
      // The ticks are the round values of the data the box holds. On an
      // axis that cycles, the data may start anywhere in the turn and run
      // past its end, around again (a domain-inherent case: a coordinate
      // past one period is the same point as one inside it). Its ticks are
      // then one box's length of data from where the data starts, each
      // kept where it lands in the box, a whole number of turns over.
      const f = scopeFrame(scopes[k])!;
      const cycle = traits[k].HasCycle?.period;
      const start = isCONTINUOUS(space) ? space.dataInterval.min : undefined;
      const lo =
        cycle !== undefined && start !== undefined
          ? start
          : (0 - f.originPx) / f.sigma;
      const hi = lo + budget[k] / f.sigma;
      const count = Math.max(
        2,
        Math.min(MAX_TICKS, Math.round(length(lineOn(k, edge)) / PX_PER_TICK))
      );
      const eps = 1e-9 * Math.max(1, Math.abs(budget[k]));
      const inTurn = (c: number) =>
        cycle === undefined ? c : ((c % cycle) + cycle) % cycle;
      ticks = d3Ticks(Math.min(lo, hi), Math.max(lo, hi), count)
        .map((v) => ({ c: map(v), text: fmtNum(v) }))
        .filter(({ c }) => inTurn(c) >= -eps && inTurn(c) <= budget[k] + eps);
    }
    // A tick that lands on the page where an earlier one did is the same
    // tick: the two ends of an axis that cycles.
    const seen: Pt[] = [];
    ticks = ticks.filter(({ c }) => {
      const p = page(k, c, edge);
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
      edge,
      sign,
      ticks,
      ordinal,
      line: lineOn(k, edge),
      title: axisTitle(axis, inferred),
    });
  }

  // Lines: grid lines, then the axis lines over them.
  const lineOf = (k: 0 | 1, e: number, color: string): GoFishNode =>
    GuideLine({ from: point(k, 0, e), to: point(k, budget[k], e), color });
  // Grid lines draw under the content, axis lines over it, as an axis
  // drawn across the content (a radius axis on a spoke) must show.
  const under = gridLines.map(({ k, c }) => lineOf(other(k), c, GRID_COLOR));
  const over = plans.map((p) => lineOf(p.k, p.edge, AXIS_COLOR));

  // Ticks and labels. A tick whose segment would lie along another axis's
  // line says nothing (the radius axis's last tick, at the outer ring of a
  // polar chart, runs along the ring): it and its label are not drawn.
  const nearLine = (q: Pt, line: Pt[]) =>
    line.some((p, i) => {
      if (i === 0) return false;
      const a = line[i - 1];
      const [dx, dy] = [p[0] - a[0], p[1] - a[1]];
      const l2 = dx * dx + dy * dy;
      const t =
        l2 === 0
          ? 0
          : Math.max(
              0,
              Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / l2)
            );
      return Math.hypot(q[0] - a[0] - t * dx, q[1] - a[1] - t * dy) < 0.75;
    });
  // Each label with its tick, and the axis it labels (-1 for a title).
  const labels: { label: LabelNode; tick: GoFishNode; group: number }[] = [];
  let group = -1;
  const ticks: GoFishNode[] = [];
  const centers: Pt[] = [];
  /** A tick at `at` running `length` pixels along `along` (`sign` saying
   *  which way), and a label whose center is `gap` pixels and its half box
   *  past the tick's point. The label's place on `along` is pixels added to
   *  a coordinate, as a label's beside its mark is under a coord:
   *  `placedCenter` reads it back as that gap. */
  const place = (
    at: Pt,
    along: 0 | 1,
    sign: 1 | -1,
    length: number,
    gap: number,
    text: string,
    font: { size: number; color: string }
  ) => {
    const tick = GuideTick({ at, axis: along, sign, length });
    const label = LabelText({
      text,
      fontSize: font.size,
      fontFamily: FALLBACK_FONT_FAMILY,
      fill: font.color,
      mark: tick,
    });
    const { hx, hy } = label.halfSize(0);
    const center: Pt = [at[0], at[1]];
    center[along] += sign * (gap + (along === 0 ? hx : hy));
    ticks.push(tick);
    labels.push({ label, tick, group });
    centers.push(center);
  };
  const tickFont = { size: LABEL_FONT_SIZE, color: AXIS_COLOR };
  for (const plan of plans) {
    const { k, edge, sign } = plan;
    const b = other(k);
    group = k;
    for (const { c, text } of plan.ticks) {
      const at = point(k, c, edge);
      // An ordinal axis's labels name bands, so they have no ticks, as on
      // a Cartesian chart.
      if (plan.ordinal) {
        place(at, b, sign, 0, ORDINAL_LABEL_GAP, text, tickFont);
        continue;
      }
      const p = T.transform(at);
      const u = pageDirection(T, at, b === 0 ? [sign, 0] : [0, sign]);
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
      place(at, b, sign, TICK_LEN, TICK_LEN + LABEL_TICK_GAP, text, tickFont);
    }
    group = -1;
    if (plan.title !== undefined)
      place(point(k, budget[k], edge), k, 1, 0, TITLE_CONTENT_GAP, plan.title, {
        size: TITLE_FONT_SIZE,
        color: TITLE_COLOR,
      });
  }

  over.push(...ticks, ...labels.map(({ label }) => label.node));

  // Lay them out in the coord's frame and place each at its point (lines
  // and ticks place themselves).
  const size = budget;
  for (const n of [...under, ...over]) {
    n.parent = frame.coord;
    n.resolveUnderlyingSpace();
  }
  for (const n of [...under, ...over])
    if (n.type !== "label") n.layout(size, [undefined, undefined]);
  labels.forEach(({ label }, i) => {
    const placeable = label.node.layout(size, [undefined, undefined]);
    placeable.place("x", centers[i][0], "center");
    placeable.place("y", centers[i][1], "center");
  });

  // Their reach on the plane: each tick's segment and each label's box.
  const inPlane: CoordinateTransform = {
    ...T,
    transform: ([x, y]) => {
      const [px, py] = T.transform([x, -y]);
      return [px, -py];
    },
  };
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
  // A tick label that would overlap an earlier one of its axis is not
  // drawn, nor is its tick: the ends of an axis that cycles can hold two
  // ticks a few pixels apart (0 and 650 on a turn of 655).
  const kept: { group: number; box: BoundingBox }[] = [];
  for (const { label, tick, group } of labels) {
    const d = label.node.dims;
    const half = label.halfSize(0);
    const [cx, cy] = placedCenter(
      inPlane,
      [d[0].center!, d[1].center!],
      d,
      tick.dims,
      half
    );
    const own = {
      minX: cx - half.hx,
      maxX: cx + half.hx,
      minY: cy - half.hy,
      maxY: cy + half.hy,
    };
    if (
      kept.some(
        (o) =>
          o.group === group &&
          o.box.minX < own.maxX &&
          own.minX < o.box.maxX &&
          o.box.minY < own.maxY &&
          own.minY < o.box.maxY
      )
    ) {
      label.state.hidden = true;
      tickOptions.get(tick)!.length = 0;
      continue;
    }
    kept.push({ group, box: own });
    add([own.minX, own.minY]);
    add([own.maxX, own.maxY]);
    const [a, b] = tickSegment(tick, tick.dims, inPlane);
    add(a);
    add(b);
  }
  return { under, over, pageBox: box };
}
