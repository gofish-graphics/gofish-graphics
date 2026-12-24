/**
 * The shape form of `ribbon` and `line` (`marks/chart.ts`): one node that
 * owns its rows and draws a band, or a path, over a parameter.
 *
 * The node holds two edges, each a function of the parameter in data units
 * (`fun.ts`): `lower` and `upper`. A `ribbon({ x, h })` has `lower` 0 and
 * `upper` the curve through its rows' `h`; a `line({ x, y })` has both
 * edges equal to the curve through its rows' `y` ({@link bandOfRows}). A
 * mark whose channels hold function expressions has the functions
 * themselves as its edges, read at one parameter t ({@link
 * bandOfFunctions}). Every pass reads the two edges from one place,
 * {@link BandProps.edges}:
 *
 * - Types: along the parameter's axis, a pinned space over the parameter's
 *   extent. Along the value axis, the hull of the two edges, free when the
 *   values are amounts from a baseline (a band's `h`) and pinned when they
 *   are positions (a line's `y`), with the cross-section as its `profile`.
 * - Layout reads the scales it is given and turns each edge into a function
 *   of the local pixel along the parameter, exactly
 *   ({@link reparameterize}, then an affine map of the values).
 * - Lowering draws those pixel edges: lines for linear and step pieces and
 *   cubic Béziers for monotone and smooth ones, then, under a coordinate
 *   transform, one adaptive resampling of the drawn path through it.
 * - Geometry gives the box, the outline of the same path, and the
 *   cross-section along the value axis; a line drawn through rows also
 *   gives each row's point (`rowPoints`), which lowering records where it
 *   draws it (`drawnRowPoints`), so a tooltip can focus one row of it.
 */
import { shapeColor, resolvePaint, type PaintValue } from "../paint";
import {
  curve as bezierCurve,
  mapPathPoints,
  reverseSegment,
  segment,
  transformPath,
  type Path,
  type PathSegment,
  type PathTrace,
  type Point,
} from "../../path";
import { GoFishNode, outlineOverhang } from "../_node";
import type { GoFishAST } from "../_ast";
import type { Size } from "../dims";
import { pxOf, type AxisScale } from "../domain";
import {
  breakpoints,
  constant,
  extent,
  lowerEnvelope,
  record,
  reparameterize,
  restrict,
  add,
  affine,
  polyOf,
  shiftPoly,
  through,
  type Fun,
  type Interval,
  type ParameterCurve,
  upperEnvelope,
} from "../fun";
import {
  boxCrossSection,
  boxOfDims,
  orderToPixel,
  outlinePaint,
  pathOutline,
} from "../geometry";
import {
  amounts,
  CONTINUOUS,
  quantityUnits,
  withDeferredProfile,
  type UnderlyingSpace,
} from "../underlyingSpace";
import type { Quantity } from "../measure";
import { interval, toJSON as showDomain } from "../../util/interval";
import type { DisplayList } from "gofish-ir";
import {
  lowerStyle,
  pathToPixelSVG,
  roleFor,
} from "../displayList/lowerHelpers";
import type { BlendMode } from "../blendMode";
import { evalFieldValues, isMissing } from "../fieldExpr";
import { resolveColumn } from "../channels";
import { groupFun } from "../groupExpr";
import { setDrawnRowPoints } from "../displayList/drawnRowPoints";
import { cellOn } from "../groupCell";
import { DEFAULT_TONE } from "../roles";

/** A band's or a path's two edges: functions of the parameter, in data
 *  units, over one domain (the parameter's extent). */
export type BandEdges = { lower: Fun<number>; upper: Fun<number> };

/** The rows a band is drawn through and their parameter values, one for one,
 *  in ascending order of the parameter. */
export type BandRows = {
  readonly rows: readonly unknown[];
  readonly t: Float64Array;
};

export type BandProps = {
  /** The axis the parameter runs along: 0 for `x`, 1 for `y`. The values
   *  run along the other. */
  axis: 0 | 1;
  edges: BandEdges;
  /** What the values are: `"free"` for amounts from a baseline (a band's
   *  `h`), which its parent places; `"pinned"` for positions (a line's
   *  `y`). */
  origin: "free" | "pinned";
  /** A band is filled between its edges and closed; a path is the upper
   *  edge alone, open. */
  closed: boolean;
  /** Pixels the band's ink is drawn in by from each end of the parameter.
   *  The values are not drawn in, as a bar's data height is never inset
   *  (`rect.inset`). The box is the band's own (ink only). A closed band
   *  only. */
  inset?: number;
  /** The rows the band is drawn through, in order, and each one's parameter
   *  value ({@link bandOfRows}); none when its edges are functions
   *  ({@link bandOfFunctions}). */
  rows?: BandRows;
  /** What the parameter's and the values' columns measure, read into
   *  units in the type walk. An amount's units are those of a difference of
   *  its values, as a rect's data size is (`magnitude`). */
  parameterQuantity?: Quantity;
  valueQuantity?: Quantity;
  fill?: PaintValue;
  stroke?: PaintValue;
  strokeWidth?: number;
  strokeDasharray?: string;
  opacity?: number;
  blendMode?: BlendMode;
};

/** The cross-section of two edges: from the lower envelope to the upper
 *  one, so an edge that crosses the other (a signed `h`) still gives an
 *  interval. Exact when both edges are. */
const crossSectionOfEdges = ({ lower, upper }: BandEdges): Fun<Interval> =>
  record({
    min: lowerEnvelope([lower, upper]),
    max: upperEnvelope([lower, upper]),
  });

/** The smallest and largest value of two edges, which are one function for a
 *  path. */
const hullOfEdges = ({ lower, upper }: BandEdges): [number, number] => {
  const { min, max } = extent(upper);
  if (lower === upper) return [min, max];
  const other = extent(lower);
  return [Math.min(other.min, min), Math.max(other.max, max)];
};

/** Whether a piece's end, read from its own polynomial, is the point the
 *  next piece starts at. The two are computed by different sums, so they
 *  agree only up to rounding, and the rounding grows with the size of the
 *  numbers: a few units in the last place of the larger coordinate. A
 *  step's jump is far larger than that. */
const meets = (p: Point, q: Point): boolean => {
  const tolerance =
    1e-9 * Math.max(1, Math.abs(p[0]), Math.abs(p[1]), Math.abs(q[1]));
  return (
    Math.abs(p[0] - q[0]) <= tolerance && Math.abs(p[1] - q[1]) <= tolerance
  );
};

/**
 * The path an edge draws, through `point(u, v)`. An exact edge is a line for
 * each piece of degree 0 or 1, a cubic Bézier for each piece of degree 2 or
 * 3, and a straight jump where one piece ends at a different value than the
 * next starts (a step). An affine `point` keeps it exact. Pieces that meet
 * share the point they meet at, so the path is one stroke there (a path
 * whose next segment starts elsewhere has a gap: `pathToSVGPath`). An opaque
 * edge is sampled ({@link sampledEdge}).
 */
export const traceEdge =
  (f: Fun<number>, point: (u: number, v: number) => Point): PathTrace =>
  (draw) => {
    if (f.pieces === undefined) return sampledEdge(f, point, draw);
    const { from, to, at0, terms, coeffs } = f.pieces;
    const [a0, a1, a2, a3] = coeffs;
    let at: Point | undefined;
    /** Where the next piece starts: the point the path is at when `p` meets
     *  it, else `p`, reached by a jump. */
    const jumpTo = (p: Point): Point => {
      if (at !== undefined && meets(at, p)) return at;
      if (at !== undefined) draw(segment(at, p));
      return (at = p);
    };
    for (let i = 0; i < from.length; i++) {
      const u0 = from[i];
      if (u0 === to[i]) {
        jumpTo(point(u0, a0[i]));
        continue;
      }
      if (terms[i] > 4)
        throw new Error(
          `[gofish] band: an edge piece of degree ${terms[i] - 1} cannot be ` +
            `drawn; pieces are at most cubic.`
        );
      // The piece's polynomial about its start, then over w in [0, 1] across
      // the piece (u = u0 + w · h).
      const h = to[i] - u0;
      let [c0, c1, c2, c3] = [a0[i], a1?.[i] ?? 0, a2?.[i] ?? 0, a3?.[i] ?? 0];
      if (u0 !== at0[i])
        [c0, c1, c2, c3] = shiftPoly([c0, c1, c2, c3], u0 - at0[i]);
      const [d0, d1, d2, d3] = [c0, c1 * h, c2 * h ** 2, c3 * h ** 3];
      const start = jumpTo(point(u0, d0));
      const end = point(to[i], d0 + d1 + d2 + d3);
      if (terms[i] <= 2) draw(segment(start, end));
      else
        draw(
          bezierCurve(
            start,
            point(u0 + h / 3, d0 + d1 / 3),
            point(u0 + (2 * h) / 3, d0 + (2 * d1) / 3 + d2 / 3),
            end
          )
        );
      at = end;
    }
  };

/** The segments a trace draws, as one path. */
export const pathOfTrace = (trace: PathTrace): Path => {
  const out: Path = [];
  trace((seg) => out.push(seg));
  return out;
};

/** How far a drawn opaque edge may stray from the function, in pixels: half
 *  a pixel, as the resampling under a coordinate transform reads it
 *  (`adaptive-resampling.ts`). */
const EDGE_TOLERANCE = 0.5;
/** The longest step a drawn opaque edge takes along its parameter before it
 *  checks the tolerance, in pixels, so a bump between two samples is not
 *  missed (d3's `minSourceDistance`). */
const EDGE_STEP = 10;
const EDGE_DEPTH = 16;

/**
 * Draw an opaque edge through `point(u, v)` with `u` and `v` in
 * pixels: a polyline whose vertices are on the function, split until each
 * segment's midpoint is within {@link EDGE_TOLERANCE} of the function there
 * and no segment is longer than {@link EDGE_STEP} along the parameter. It
 * starts at every knot, where the function may bend sharply.
 */
function sampledEdge(
  f: Fun<number>,
  point: (u: number, v: number) => Point,
  draw: (seg: PathSegment) => void
): void {
  const at = (u: number): Point => point(u, f.at(u));
  const starts = breakpoints(f);
  if (starts.length < 2) return;
  const split = (
    u0: number,
    p0: Point,
    u1: number,
    p1: Point,
    depth: number
  ) => {
    const um = (u0 + u1) / 2;
    const pm = at(um);
    const dx = pm[0] - (p0[0] + p1[0]) / 2;
    const dy = pm[1] - (p0[1] + p1[1]) / 2;
    if (
      depth > 0 &&
      (dx * dx + dy * dy > EDGE_TOLERANCE * EDGE_TOLERANCE ||
        u1 - u0 > EDGE_STEP)
    ) {
      split(u0, p0, um, pm, depth - 1);
      split(um, pm, u1, p1, depth - 1);
    } else draw(segment(p0, p1));
  };
  let prev = at(starts[0]);
  for (let i = 1; i < starts.length; i++) {
    const next = at(starts[i]);
    split(starts[i - 1], prev, starts[i], next, EDGE_DEPTH);
    prev = next;
  }
}

/** What layout leaves for lowering and geometry: the edges in the node's
 *  local pixels (along the parameter from 0), the path they draw, in the
 *  node's axis order, and the point of each row a line is drawn through. The
 *  path and the points are worked out from the edges when they are read. */
type LaidOutBand = {
  edges: BandEdges;
  path: PathTrace;
  points: () => { row: unknown; at: Point }[];
};

export const Band = ({
  axis,
  edges,
  origin,
  closed,
  inset = 0,
  rows,
  parameterQuantity,
  valueQuantity,
  fill = DEFAULT_TONE.accent,
  stroke,
  strokeWidth = closed ? 0 : 1,
  strokeDasharray,
  opacity = 1,
  blendMode,
}: BandProps): GoFishNode => {
  const across: 0 | 1 = axis === 0 ? 1 : 0;
  const strokeColor = stroke ?? fill;
  const paint = outlinePaint({
    fill: closed ? fill : "none",
    stroke: strokeColor,
    strokeWidth,
  });
  const domain = edges.upper.domain;
  /** The edges' hull in data units, which every type walk and layout reads. */
  let dataHull: [number, number] | undefined;
  const hullOfData = () => (dataHull ??= hullOfEdges(edges));
  if (!(Number.isFinite(inset) && inset >= 0))
    throw new Error(
      `[gofish] ribbon({ inset: ${inset} }): inset is a number of pixels, 0 ` +
        `or more.`
    );
  if (inset > 0 && !closed)
    throw new Error(
      "[gofish] line({ inset }): only a ribbon, a closed band, is drawn in."
    );
  /** A point in the node's axis order: `u` along the parameter, `v` along
   *  the values. */
  const point = (u: number, v: number): Point => {
    const p: Point = [0, 0];
    p[axis] = u;
    p[across] = v;
    return p;
  };
  /** The path two edges draw: the upper edge, and for a band the lower
   *  edge back, closed across each end. */
  const pathOf = (e: BandEdges): PathTrace => {
    const upper = traceEdge(e.upper, point);
    if (!closed) return upper;
    return (draw) => {
      const lower = pathOfTrace(traceEdge(e.lower, point));
      // A band of one row has no width: there is nothing to fill.
      if (lower.length === 0) return;
      let start: Point | undefined;
      let end: Point | undefined;
      upper((seg) => {
        start ??= startOf(seg);
        end = endOf(seg);
        draw(seg);
      });
      if (start === undefined || end === undefined) return;
      draw(segment(end, endOf(lower[lower.length - 1])));
      for (let i = lower.length - 1; i >= 0; i--)
        draw(reverseSegment(lower[i]));
      draw(segment(startOf(lower[0]), start));
    };
  };

  const node: GoFishNode = new GoFishNode(
    {
      type: closed ? "ribbon" : "line",
      // Labeled by its outline: a line at its end, a band inside itself.
      labelPlacement: "outline",
      color: shapeColor(fill, strokeColor),
      paints: [fill, stroke],
      strokeOverhang: outlineOverhang(strokeColor, strokeWidth),
      // A band of amounts can be moved by an offset that changes along its
      // parameter (a stack of bands), and draws it.
      shearAxis: origin === "free" ? across : undefined,
      resolveUnderlyingSpace: (
        _children: Size<UnderlyingSpace>[],
        _childNodes: readonly GoFishAST[]
      ) => {
        const [lo, hi] = hullOfData();
        const parameter = CONTINUOUS(
          interval(domain.min, domain.max),
          "pinned",
          quantityUnits(parameterQuantity)
        );
        const units = quantityUnits(valueQuantity);
        // Free, its values are amounts from its baseline, as a bar's are.
        const values = withDeferredProfile(
          origin === "free"
            ? amounts(interval(lo, hi), units)
            : CONTINUOUS(interval(lo, hi), origin, units),
          () => crossSectionOfEdges(edges)
        );
        return axis === 0 ? [parameter, values] : [values, parameter];
      },
      // Its path is drawn through the space, so its box embeds both axes.
      layout: (_size, scales: Size<AxisScale | undefined>) => {
        const along = scales[axis]?.map;
        if (along === undefined)
          throw new Error(
            `[gofish] ${node.type}: its parameter's axis has no position ` +
              `scale, so its rows cannot be placed.`
          );
        // The parameter in local pixels, from 0 at its first value.
        const start = pxOf(along, domain.min);
        const values = scales[across];
        // A position is read through its map, from 0 at its lowest value;
        // an amount from its baseline (local 0) through σ alone, as a
        // rect's data size is.
        const [lo] = hullOfData();
        let k: number;
        let c: number;
        if (origin === "pinned") {
          const map = values?.map;
          if (map === undefined)
            throw new Error(
              `[gofish] ${node.type}: its value axis has no position scale, ` +
                `so its rows cannot be placed.`
            );
          k = map.sigma;
          c = map.originPx - pxOf(map, lo);
        } else {
          const sigma = values?.map?.sigma ?? values?.sigma;
          if (sigma === undefined)
            throw new Error(
              `[gofish] ${node.type}: its value axis has no scale, so its ` +
                `amounts cannot be sized.`
            );
          k = sigma;
          c = 0;
        }
        // A stack that moves the band by an offset that changes along the
        // parameter (`AxisScale.shear`, in data units) moves both edges by
        // it at every u: each cross-section moves, and none is resized.
        const shear = values?.shear;
        const sheared = (f: Fun<number>): Fun<number> =>
          shear === undefined ? f : add(f, restrict(shear, f.domain));
        const local = (f: Fun<number>): Fun<number> =>
          affine(
            reparameterize(sheared(f), along.sigma, along.originPx - start),
            k,
            c
          );
        const upper = local(edges.upper);
        const px: BandEdges = {
          lower: edges.lower === edges.upper ? upper : local(edges.lower),
          upper,
        };
        const [vMin, vMax] = hullOfEdges(px);
        const width = px.upper.domain.max - px.upper.domain.min;
        const dims: any = {};
        dims[axis] = { min: 0, size: width, embedded: true };
        dims[across] = { min: vMin, size: vMax - vMin, embedded: true };
        const translate: [number | undefined, number | undefined] = [
          undefined,
          undefined,
        ];
        translate[axis] = start;
        if (origin === "pinned") translate[across] = pxOf(values!.map!, lo);
        const ink = inset > 0 ? insetEdges(px, inset) : px;
        // A line's rows, each on its drawn edge. A ribbon is a region (a
        // pointer anywhere inside it is on it), described as a whole, so it
        // gives none.
        const { min: u0, max: u1 } = px.upper.domain;
        const drawn = closed ? undefined : rows;
        const points = () =>
          (drawn?.rows ?? []).map((row, i) => {
            const u = Math.min(
              u1,
              Math.max(u0, pxOf(along, drawn!.t[i]) - start)
            );
            return { row, at: point(u, px.upper.at(u)) };
          });
        const renderData: LaidOutBand = {
          edges: ink ?? px,
          path: ink === undefined ? () => {} : pathOf(ink),
          points,
        };
        return {
          intrinsicDims: dims,
          transform: { translate },
          renderData,
        };
      },
      lower: (
        { toPageBox, renderData, coordinateTransform, toPixel, local },
        _children,
        node
      ): DisplayList.DisplayItem[] => {
        const { path, points, edges } = renderData as LaidOutBand;
        // What it draws is bounded by the hull of its edges (drawn in by
        // `inset`).
        const drawnPageBox = toPageBox(() => {
          const [v0, v1] = hullOfEdges(edges);
          const { min: u0, max: u1 } = edges.upper.domain;
          return [local(point(u0, v0)), local(point(u1, v1))];
        });
        const resolvedFill = resolvePaint(fill, node, drawnPageBox);
        const resolvedStroke =
          resolvePaint(stroke, node, drawnPageBox) ?? resolvedFill ?? "black";
        // Under a coordinate transform the exact path is resampled through
        // it, adaptively, to half a pixel; with none it is drawn as it is.
        const warped =
          coordinateTransform && coordinateTransform.type !== "linear"
            ? coordinateTransform
            : undefined;
        const d = warped
          ? pathToPixelSVG(
              transformPath(mapPathPoints(pathOfTrace(path), local), warped, {
                resample: true,
              }),
              toPixel
            )
          : pathToPixelSVG(path, (p) => toPixel(local(p)));
        const item: DisplayList.DisplayItem = {
          kind: "path",
          d,
          datum: node.datum,
          role: roleFor(node.datum),
          style: lowerStyle({
            fill: closed ? resolvedFill : "none",
            stroke: resolvedStroke,
            strokeWidth,
            strokeDasharray,
            opacity,
            mixBlendMode: blendMode,
          }),
        };
        // Each row's point, drawn as the path is: placed, through the
        // coordinate transform, to pixels.
        if (!closed && rows !== undefined)
          setDrawnRowPoints(item, () =>
            points().map(({ row, at }) => {
              const placedAt = local(at);
              const [x, y] = toPixel(
                warped ? warped.transform(placedAt) : placedAt
              );
              return { row, x, y };
            })
          );
        return [item];
      },
      geometry: ({ intrinsicDims, renderData }, _children, node) => {
        const { edges: px, path, points } = renderData as LaidOutBand;
        const box = boxOfDims(intrinsicDims, node.type);
        return {
          box,
          rowPoints: () =>
            points().map(({ row, at }) => ({
              row,
              at: orderToPixel([at], node.yFrame.direction)[0],
            })),
          outline: (tolerance) => [
            pathOutline(
              pathOfTrace(path),
              tolerance,
              node.yFrame.direction,
              closed,
              paint
            ),
          ],
          crossSection: (on) =>
            on === across ? crossSectionOfEdges(px) : boxCrossSection(box, on),
        };
      },
    },
    []
  );
  if (!closed && rows !== undefined) node.throughRows = true;
  return node;
};

const startOf = (seg: PathSegment): Point =>
  seg.type === "line" ? seg.points[0] : seg.start;
const endOf = (seg: PathSegment): Point =>
  seg.type === "line" ? seg.points[1] : seg.end;

/** Edges in local pixels drawn in by `inset`: `inset` in from each end of
 *  the parameter. The values are not drawn in: the lower edge stays on the
 *  baseline the data puts it on, as a bar's data height is never inset
 *  (`rect.inset`). Undefined when the band is no wider than twice `inset`. */
function insetEdges(px: BandEdges, inset: number): BandEdges | undefined {
  const { min, max } = px.upper.domain;
  if (!(max - min > 2 * inset)) return undefined;
  const over = { min: min + inset, max: max - inset };
  return { lower: restrict(px.lower, over), upper: restrict(px.upper, over) };
}

/** The edges of the curve `f` of values of `kind`: a position's are `f`
 *  twice, an amount's are 0 and `f`. */
const edgesOf = (
  f: Fun<number>,
  kind: "amount" | "position",
  parameterQuantity: Quantity | undefined,
  valueQuantity: Quantity | undefined
): Pick<BandProps, "edges" | "parameterQuantity" | "valueQuantity"> => ({
  edges:
    kind === "position"
      ? { lower: f, upper: f }
      : { lower: constant(0, f.domain), upper: f },
  parameterQuantity,
  valueQuantity,
});

/** One position channel of the shape form: the option's name and its
 *  accessor. */
type Channel = { name: string; accessor: unknown };

/** The rows whose parameter is in `over`. */
const rowsWithin = ({ rows, t }: BandRows, over: Interval): BandRows => {
  let start = 0;
  while (start < t.length && t[start] < over.min) start++;
  let end = t.length;
  while (end > start && t[end - 1] > over.max) end--;
  return { rows: rows.slice(start, end), t: t.subarray(start, end) };
};

/** The map `t ↦ a·t + b` that `f` is, when it is exact and one line over its
 *  whole domain: what a position channel at the mark's parameter must be
 *  for its cross-sections to be functions of the position (the identity of
 *  `domain()` is one, with `a = 1`, `b = 0`). */
function affineOf(f: Fun<number>): { a: number; b: number } | undefined {
  if (f.pieces === undefined) return undefined;
  const p = f.pieces;
  const { from, to } = p;
  const lineOf = (i: number) => {
    const [c0, c1 = 0, ...rest] = polyOf(p, i);
    return rest.some((c) => c !== 0)
      ? undefined
      : { a: c1, b: c0 - c1 * p.at0[i] };
  };
  const first = from.findIndex((t, i) => t !== to[i]);
  const line = first < 0 ? undefined : lineOf(first);
  if (line === undefined) return undefined;
  const on = (t: number, v: number) =>
    Math.abs(line.a * t + line.b - v) <= 1e-12 * Math.max(1, Math.abs(v));
  // Every piece is the same line: each span's ends, and each point piece's
  // value, lie on it.
  for (let i = 0; i < from.length; i++) {
    const l = lineOf(i);
    if (l === undefined) return undefined;
    if (!on(from[i], l.a * from[i] + l.b) || !on(to[i], l.a * to[i] + l.b))
      return undefined;
  }
  return line;
}

/**
 * The edges of a band or a path whose channels hold function expressions:
 * the mark has one parameter t, and every channel that holds a function is
 * read at the same t (`groupFun` reads each one's function for this group).
 *
 * - Their domains must be equal, or it is an error that names both.
 * - The position channel (`x`, or a vertical band's `y`) must hold a
 *   function: a column beside a function is an error, since rows are not
 *   read at t. The value channel may hold a number instead, a constant
 *   function over the parameter's domain.
 * - The position must be one increasing line in t (`f.domain()` is
 *   `t ↦ t`), so the band's cross-sections stay functions of its position.
 *   The values are then read through it exactly ({@link reparameterize}).
 *   TODO(#1374): a position that bends in t (a P-P plot,
 *   `line({ x: a.cdf(), y: b.cdf() })`) needs the values read through the
 *   inverse of the position; it is an error until then.
 * - `value` is an amount or a position, as for {@link bandOfRows}.
 */
export function bandOfFunctions(
  mark: string,
  rows: readonly unknown[],
  parameter: Channel,
  value: Channel & { kind: "amount" | "position" },
  group: string | number | undefined
): Pick<BandProps, "edges" | "parameterQuantity" | "valueQuantity"> {
  const where = group === undefined ? "" : ` in the group "${group}"`;
  const read = (c: Channel) =>
    groupFun(c.accessor, rows, resolveColumn(rows, c.accessor).quantity);
  const t = read(parameter);
  if (t === undefined)
    throw new Error(
      `[gofish] ${mark}({ ${parameter.name}, ${value.name} }): ` +
        `${value.name} holds a function of t, so ${parameter.name} must too: ` +
        `rows are not read at t. Give ${parameter.name} the function's ` +
        `domain, ${mark}({ ${parameter.name}: f.domain(), ${value.name}: f }).`
    );
  let v = read(value);
  if (v === undefined) {
    if (typeof value.accessor !== "number")
      throw new Error(
        `[gofish] ${mark}({ ${parameter.name}, ${value.name} }): ` +
          `${parameter.name} holds a function of t, so ${value.name} must ` +
          `hold a function too, or a number (a constant over t): rows are ` +
          `not read at t.`
      );
    v = { fun: constant(value.accessor, t.fun.domain) };
  } else if (
    v.fun.domain.min !== t.fun.domain.min ||
    v.fun.domain.max !== t.fun.domain.max
  )
    throw new Error(
      `[gofish] ${mark}({ ${parameter.name}, ${value.name} }): every function ` +
        `channel of a ${mark} is read at one t, so their domains must be ` +
        `equal, but${where} ${parameter.name} is over ` +
        `${showDomain(t.fun.domain)} and ${value.name} over ` +
        `${showDomain(v.fun.domain)}.`
    );
  const line = affineOf(t.fun);
  if (line === undefined || !(line.a > 0))
    throw new Error(
      `[gofish] ${mark}({ ${parameter.name} }): the position must be one ` +
        `increasing line in t, such as f.domain() (t itself), so each ` +
        `${parameter.name} has one value; a position that bends in t is not ` +
        `supported yet.`
    );
  const along =
    line.a === 1 && line.b === 0
      ? v.fun
      : reparameterize(v.fun, line.a, line.b);
  return edgesOf(along, value.kind, t.quantity, v.quantity);
}

/**
 * The edges of a band or a path built from `rows`: the rows sorted by the
 * parameter, one knot per row, the values between them read as `curve`
 * says. Rows missing either value are left out.
 *
 * - The parameter's column must hold numbers (a time column, in
 *   `Unit.time()`, holds epoch milliseconds); text or levels are an error.
 * - Two rows of one group at the same parameter value are an error.
 * - `value` is an amount from a baseline (`"amount"`, a band's `h`) or a
 *   position (`"position"`, a line's `y`): an amount's edges are 0 and the
 *   curve, in the difference unit of its column, as a rect's size is; a
 *   position's are the curve twice, in its column's unit.
 * - In a cell of the parameter's column (a partition by
 *   `field(x).bin(p)`, groupCell.ts), it is the band through the whole
 *   group's rows, restricted to the cell, so the cells of one band meet.
 */
export function bandOfRows(
  mark: string,
  rows: readonly unknown[],
  parameter: Channel,
  value: Channel & { kind: "amount" | "position" },
  curve: ParameterCurve,
  group: string | number | undefined
): Pick<BandProps, "edges" | "rows" | "parameterQuantity" | "valueQuantity"> {
  const a = parameter.accessor as { type?: string; name?: string; ops?: [] };
  const column =
    typeof a === "string"
      ? a
      : a?.type === "field" && (a.ops ?? []).length === 0
        ? a.name
        : undefined;
  const cell =
    column === undefined
      ? undefined
      : cellOn(rows, { kind: "column", name: column });
  if (cell !== undefined) {
    const whole = bandOfRows(mark, cell.whole, parameter, value, curve, group);
    const { domain } = whole.edges.upper;
    const over = {
      min: Math.max(domain.min, cell.cell.min),
      max: Math.min(domain.max, cell.cell.max),
    };
    if (!(over.min < over.max))
      throw new Error(
        `[gofish] ${mark}({ ${parameter.name} }): the cell ` +
          `[${cell.cell.min}, ${cell.cell.max}] of "${column}" holds none ` +
          `of the band, which runs over ${showDomain(domain)}.`
      );
    return {
      ...whole,
      edges: {
        lower: restrict(whole.edges.lower, over),
        upper: restrict(whole.edges.upper, over),
      },
      rows: whole.rows && rowsWithin(whole.rows, over),
    };
  }
  const read = (c: Channel) => {
    const column = resolveColumn(rows, c.accessor);
    const { values, folded, quantity } = evalFieldValues(
      c.accessor as any,
      rows as unknown[],
      column.quantity
    );
    if (folded)
      throw new Error(
        `[gofish] ${mark}({ ${c.name} }): the shape form reads one value per ` +
          `row, but this accessor folds the rows into one. Fold them first ` +
          `with derive, or pass a column.`
      );
    return {
      values,
      column,
      quantity: quantity ?? column.quantity,
    };
  };
  const t = read(parameter);
  const v = read(value);
  const where = group === undefined ? "" : ` in the group "${group}"`;
  if (t.column.type?.HasLevels !== undefined)
    throw new Error(
      `[gofish] ${mark}({ ${parameter.name} }): the column` +
        ` "${parameter.accessor}" has levels, so it has no positions in ` +
        `between to draw a curve over. Use a numeric or time column, or the ` +
        `connector form (${mark}() after a spread or scatter over the levels).`
    );
  // The rows that have both values, by index, and their values as columns.
  let kept = new Uint32Array(rows.length);
  let ts = new Float64Array(rows.length);
  let vs = new Float64Array(rows.length);
  let n = 0;
  let ascending = true;
  for (let i = 0; i < rows.length; i++) {
    const ti = t.values[i];
    const vi = v.values[i];
    if (isMissing(ti) || isMissing(vi)) continue;
    if (typeof ti !== "number")
      throw new Error(
        `[gofish] ${mark}({ ${parameter.name} }): the parameter must be a ` +
          `number or a time, but a row${where} has ${JSON.stringify(ti)}. ` +
          `Use a numeric column, a time column (declare it with ` +
          `Unit.time() with typed), or the connector form ` +
          `(${mark}() after a spread or scatter over the levels).`
      );
    if (typeof vi !== "number")
      throw new Error(
        `[gofish] ${mark}({ ${value.name} }): the values must be numbers, ` +
          `but a row${where} has ${JSON.stringify(vi)}.`
      );
    if (Number.isNaN(ti) || Number.isNaN(vi)) continue;
    if (n > 0 && ti < ts[n - 1]) ascending = false;
    kept[n] = i;
    ts[n] = ti;
    vs[n++] = vi;
  }
  if (n === 0)
    throw new Error(
      `[gofish] ${mark}: no row${where} has both a ` +
        `${parameter.name} and a ${value.name}, so there is nothing to draw.`
    );
  [kept, ts, vs] = [kept.subarray(0, n), ts.subarray(0, n), vs.subarray(0, n)];
  if (!ascending) {
    const order = Uint32Array.from(ts, (_, i) => i).sort(
      (i, j) => ts[i] - ts[j]
    );
    [kept, ts, vs] = [
      order.map((i) => kept[i]),
      Float64Array.from(order, (i) => ts[i]),
      Float64Array.from(order, (i) => vs[i]),
    ];
  }
  const zone = t.column.type?.HasUnit?.zone;
  for (let i = 1; i < n; i++)
    if (ts[i] === ts[i - 1]) {
      const at =
        zone === undefined ? String(ts[i]) : new Date(ts[i]).toISOString();
      throw new Error(
        `[gofish] ${mark}({ ${parameter.name} }): two rows${where} are at ` +
          `${parameter.name} = ${at}, and a ${mark} has one value at each ` +
          `${parameter.name}. Split the rows into one series each with ` +
          `group({ by }), or combine the rows at one ${parameter.name} ` +
          `first with derive.`
      );
    }
  return {
    ...edgesOf(through(ts, vs, curve), value.kind, t.quantity, v.quantity),
    rows: {
      rows:
        ascending && n === rows.length
          ? rows
          : Array.from(kept, (i) => rows[i]),
      t: ts,
    },
  };
}
