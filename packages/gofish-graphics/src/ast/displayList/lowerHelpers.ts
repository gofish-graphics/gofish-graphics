// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Rendering — /internals/core/rendering
// </gofish-wiki>

/**
 * Shared helpers for per-primitive `lower` bodies — the IR counterparts of the
 * small JSX-emitting snippets each shape's `render` uses. Keeping them here
 * means rect/ellipse/petal/connect/coord lower their warped paths identically.
 */

import { DisplayList } from "gofish-ir";
import type { GoFishNode, ToPixel } from "../_node";
import type { GoFishAST } from "../_ast";
import type { CoordinateTransform } from "../coordinateTransforms/coord";
import { displayTranslate, type Transform } from "../dims";
import { CodeColumn, distinctValues, type OverRows } from "../columns";
import {
  path,
  transformPath,
  type Path,
  type PathTrace,
  type Point,
  drawnPath,
  pathToSVGPath,
} from "../../path";
import { bakeChildren, bakeSubtree } from "../coordinateTransforms/bake";
import { maxOf, minOf, pushAll } from "../../util/arrays";
import type { DisplayObject } from "../_displayObject";
import { plainItems } from "./plainItems";

/**
 * The display-list `role` of a lowered item, derived from whether it is
 * data-bound. `role` is a *projection of datum-presence*: an item that carries a
 * `datum` is a data mark (`"node"` — a hit target); an item with no datum is
 * generated chrome / decoration (`"overlay"` — axes, legends, annotations,
 * value labels). Defining role this way keeps the two fields from ever
 * disagreeing, so a host can trust `role` alone to split data from chrome
 * without also inspecting `datum`. Shape `lower` bodies call this instead of
 * hard-coding `role: "node"`, which previously mis-tagged datum-less chrome.
 * An empty datum (a group a filter emptied) is still data.
 */
export const roleFor = (
  datum: readonly unknown[] | undefined
): DisplayList.DisplayItem["role"] =>
  datum !== undefined ? "node" : "overlay";

/** Map every point of a path through `toPixel`, then serialize to an SVG `d`.
 *  `toPixel` is a translate, so no resampling is needed. */
export const pathToPixelSVG = (
  path: Path | PathTrace,
  toPixel: ToPixel
): string => pathToSVGPath(path, toPixel);

/** `path` drawn through `toPixel` as an item: its points, when it is one
 *  straight run, else its path data. `rest` is what the item holds besides. */
export const pathItem = (
  path: Path | PathTrace,
  toPixel: ToPixel,
  rest: DisplayList.BaseDisplayItem
): DisplayList.PathItem | DisplayList.PolylineItem => {
  const drawn = drawnPath(path, toPixel);
  return typeof drawn === "string"
    ? { kind: "path", d: drawn, ...rest }
    : { kind: "polyline", points: drawn, ...rest };
};

/** How far from a whole cycle a ring's extent may be, in cycles, and still
 *  close it: a turn a layout reached by adding shares is off by rounding. */
const CYCLE_TOLERANCE = 1e-6;

/**
 * The outline `ring` has once `space` bends it, as closed rings. A ring that
 * reaches a whole cycle of a coordinate (`HasCycle`: a root's wedge all the
 * way around a clock) has an edge at each end of the cycle, and the space
 * draws the two on one line. The region is on both sides of that line, so it
 * is no part of the outline: what is left is the ring at each end of the
 * other coordinate, and one drawn at a single place (a disc's, at the pole)
 * is a point, not an outline. Undefined when nothing closes.
 */
const closedByCycle = (
  ring: readonly Point[],
  space: CoordinateTransform
): Point[][] | undefined => {
  const n = ring.length;
  const same = ([ax, ay]: Point, [bx, by]: Point) =>
    Math.hypot(ax - bx, ay - by) < 1e-6;
  for (const axis of [0, 1] as const) {
    const period = space.coordinates?.[axis]?.traits?.HasCycle?.period;
    if (period === undefined) continue;
    const at = ring.map((p) => p[axis]);
    const [lo, hi] = [minOf(at), maxOf(at)];
    const slack = CYCLE_TOLERANCE * period;
    if (Math.abs(hi - lo - period) > slack) continue;
    // The one edge along each end of the cycle, by the index it starts at.
    const along = (end: number) => {
      const on = ring.flatMap((_, i) =>
        [i, (i + 1) % n].every((k) => Math.abs(at[k] - end) <= slack) ? [i] : []
      );
      return on.length === 1 ? on[0] : undefined;
    };
    const [i, j] = [along(lo), along(hi)];
    if (i === undefined || j === undefined) continue;
    // The ring between the two edges, from the end of one to the start of
    // the other.
    const between = (from: number, to: number) =>
      Array.from(
        { length: ((to - from - 1 + n) % n) + 1 },
        (_, k) => ring[(from + 1 + k) % n]
      );
    const rings = [between(i, j), between(j, i)];
    // The edges are one line when each ring's ends meet.
    const drawn = rings.map((r) => r.map((p) => space.transform(p)));
    if (!drawn.every((r) => same(r[0], r[r.length - 1]))) continue;
    return rings.filter((r) => {
      const [a, b] = [r[0], r[r.length - 1]];
      const middle: Point = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      return r.length > 2 || !same(space.transform(a), space.transform(middle));
    });
  }
  return undefined;
};

/** A closed ring of layout points as a path item, drawn straight under a
 *  linear coordinate space and adaptively resampled under any other, so a
 *  straight edge in data space draws as the curve the space makes of it.
 *  Shared by the shapes that draw a closed outline through the space. */
export const ringItem = (
  points: Point[],
  coordinateTransform: CoordinateTransform | undefined,
  toPixel: ToPixel,
  datum: Record<string, unknown>[] | undefined,
  style: DisplayList.Style
): DisplayList.PathItem => {
  const space =
    coordinateTransform?.type === "linear" ? undefined : coordinateTransform;
  const draw = (ring: Path) =>
    pathToPixelSVG(
      space === undefined
        ? ring
        : transformPath(ring, space, { resample: true }),
      toPixel
    );
  const rings = space && closedByCycle(points, space);
  return {
    kind: "path",
    d:
      rings === undefined
        ? draw(path(points, { closed: true }))
        : rings.map((ring) => `${draw(path(ring, {}))} Z`).join(" "),
    datum,
    role: roleFor(datum),
    style,
  };
};

/** Map the two diagonal corners of an axis-aligned box through `toPixel` and
 *  return the SVG rect: top-left = component-wise min, w/h = abs of the mapped
 *  span. Shared by the rect / image / compositor lower bodies. */
export const pixelBox = (
  c0: Point,
  c1: Point,
  toPixel: ToPixel
): { x: number; y: number; w: number; h: number } => {
  const [ax, ay] = toPixel(c0);
  const [bx, by] = toPixel(c1);
  return {
    x: Math.min(ax, bx),
    y: Math.min(ay, by),
    w: Math.abs(bx - ax),
    h: Math.abs(by - ay),
  };
};

/**
 * How far a coordinate transform moves the point `p` (in the frame `toPixel`
 * reads): `space.transform(p) - p`, or nothing with no transform. A mark that
 * is PLACED rather than bent (a text, an image, a label) moves every point it
 * draws by this shift of its center, so its center goes through the
 * transform and the mark keeps its own size, upright, as a rect with no
 * embedded axis does.
 */
export const placedShift = (
  space: CoordinateTransform | undefined,
  p: Point
): Point => {
  if (space === undefined) return [0, 0];
  const [x, y] = space.transform(p);
  return [x - p[0], y - p[1]];
};

/** The step {@link pageDirection} measures a direction over, in the frame's
 *  pixels. */
const DIRECTION_STEP = 1e-3;

/**
 * The page direction that `dir`, a unit vector of the coordinate space,
 * takes at `p` under `space`: the image of a short step along `dir` that ends
 * at `p`, as a unit vector. The step is taken back from `p`, so for a point
 * on a mark's edge and `dir` pointing out of the mark it stays on the mark.
 * Where the transform folds the step to a point (the center of a polar
 * space, for a step along θ), there is no direction, and `dir` is kept.
 */
export const pageDirection = (
  space: CoordinateTransform,
  p: Point,
  dir: Point
): Point => {
  const [x0, y0] = space.transform([
    p[0] - DIRECTION_STEP * dir[0],
    p[1] - DIRECTION_STEP * dir[1],
  ]);
  const [x1, y1] = space.transform(p);
  const len = Math.hypot(x1 - x0, y1 - y0);
  if (!(len > DIRECTION_STEP * 1e-6)) return dir;
  return [(x1 - x0) / len, (y1 - y0) / len];
};

/** A rect's corner radii as in SVG: one of `rx` / `ry` given is both, and
 *  neither is `fallback` (0 for `rect`, 2 for `Shape.box`). An explicit 0
 *  stays 0. */
export const cornerRadii = (
  rx: number | undefined,
  ry: number | undefined,
  fallback: number
): { rx: number; ry: number } => ({
  rx: rx ?? ry ?? fallback,
  ry: ry ?? rx ?? fallback,
});

/** Build a `RectItem` from a GoFish box (min/max per axis) — see {@link pixelBox}. */
export const rectItemFromBox = (
  gxMin: number,
  gxMax: number,
  gyMin: number,
  gyMax: number,
  toPixel: ToPixel,
  extra: Partial<DisplayList.RectItem> = {}
): DisplayList.RectItem => ({
  kind: "rect",
  ...pixelBox([gxMin, gyMin], [gxMax, gyMax], toPixel),
  ...extra,
});

/** Assemble a `Style` from resolved presentation values, dropping undefined
 *  keys. A `"normal"` blend is no blend, so it is dropped too: a style
 *  carries `mixBlendMode` only when it mixes. */
export const lowerStyle = (vals: {
  fill?: DisplayList.Paint;
  stroke?: DisplayList.Paint;
  strokeWidth?: number;
  opacity?: number;
  fillOpacity?: number;
  mixBlendMode?: string;
  strokeDasharray?: string;
}): DisplayList.Style => {
  const style: DisplayList.Style = {};
  if (vals.fill !== undefined) style.fill = vals.fill;
  if (vals.stroke !== undefined) style.stroke = vals.stroke;
  if (vals.strokeWidth !== undefined) style.strokeWidth = vals.strokeWidth;
  if (vals.opacity !== undefined) style.opacity = vals.opacity;
  if (vals.fillOpacity !== undefined) style.fillOpacity = vals.fillOpacity;
  if (vals.mixBlendMode !== undefined && vals.mixBlendMode !== "normal")
    style.mixBlendMode = vals.mixBlendMode;
  if (vals.strokeDasharray !== undefined)
    style.strokeDasharray = vals.strokeDasharray;
  return style;
};

/** The styles of `rows` as an item that holds many has them (`RowStyle`): the
 *  distinct ones, and which each row has. Undefined where one is painted with a
 *  pattern, which may be anchored to the box of the row it fills. */
export const rowStyles = (
  styles: OverRows<DisplayList.Style>,
  rows: readonly number[]
): { styles: DisplayList.RowStyle[]; styleOf: Uint32Array } | undefined => {
  const colors = distinctValues(styles).filter(
    (s): s is DisplayList.RowStyle =>
      !DisplayList.isPatternPaint(s.fill) &&
      !DisplayList.isPatternPaint(s.stroke)
  );
  if (colors.length < distinctValues(styles).length) return undefined;
  const styleOf = Uint32Array.from(rows, (row) =>
    styles instanceof CodeColumn ? styles.codes[row] : 0
  );
  return { styles: colors, styleOf };
};

/** A display item with its opacity (1 when unset) multiplied by `alpha`. How
 *  a paint-time animation fades an item it has already lowered
 *  (`time.transition()`, a build-in). */
export const fadeItem = (
  item: DisplayList.DisplayItem,
  alpha: number
): DisplayList.DisplayItem => ({
  ...item,
  style: { ...item.style, opacity: (item.style?.opacity ?? 1) * alpha },
});

/**
 * Lower the entries of a bake, in order, each at its baked absolute transform.
 *
 * Nodes attached to one mark that holds rows (the labels of its `.label()`
 * calls, each a node that holds a label per row) are drawn row by row of that
 * mark, as they would be with a node per row: what belongs to one row is drawn
 * together, over what belongs to the rows before it. `isDrawn` gives the rows
 * of an entry to leave out, when there are any (`GoFishNode.INTERNAL_lower`).
 */
export const lowerEntries = (
  entries: DisplayObject[],
  coordinateTransform: CoordinateTransform | undefined,
  isDrawn?: (d: DisplayObject) => ((row: number) => boolean) | undefined
): DisplayList.PaintItem[] => {
  const items: DisplayList.PaintItem[] = [];
  const markOf = ({ node }: DisplayObject) =>
    "hostOf" in node && node.hostOf(0)?.row !== undefined
      ? node.hostOf(0)!.node
      : undefined;
  for (let i = 0, end; i < entries.length; i = end) {
    const mark = markOf(entries[i]);
    end = i + 1;
    if (mark !== undefined)
      while (end < entries.length && markOf(entries[end]) === mark) end++;
    const run = entries.slice(i, end);
    const drawn = run.map((d) =>
      d.node.INTERNAL_lower(coordinateTransform, d.transform, isDrawn?.(d))
    );
    pushAll(items, drawn.length === 1 ? drawn[0] : rowByRow(run, drawn));
  }
  return items;
};

/** What the nodes of `run`, attached to the rows of one mark, drew, in the
 *  order of those rows. */
function rowByRow(
  run: DisplayObject[],
  drawn: DisplayList.PaintItem[][]
): DisplayList.PaintItem[] {
  const markRow = new Map<string | undefined, number>();
  for (const { node } of run as { node: GoFishNode }[])
    for (let row = 0; row < node.rowCount; row++)
      markRow.set(node.rowId(row), node.hostOf(row)!.row!);
  const at = (item: DisplayList.PaintItem) => markRow.get(item.id) ?? 0;
  return drawn.flatMap(plainItems).sort((a, b) => at(a) - at(b));
}

/** Lower a boundary's children under its own translate, plus an optional
 *  extra `(dx, dy)` shift — the shared body of the simple translate-only
 *  boundaries (offset, enclose, arrow). Their subtree is flattened as the
 *  root bake and `layer` flatten it (`bakeChildren`), so a fresh child that
 *  only positions its children (a `tile`, a `pack`, a `spread`) needs no
 *  lowering of its own, and each leaf lowers at its baked absolute
 *  transform. The leaves lower under the session's `toPixel`, so this also
 *  works inside a compositor (`union`/`intersect`/…) or a `box` that remapped it to a
 *  bbox-local frame. */
export const lowerChildrenOffset = (
  node: GoFishNode,
  transform: Transform | undefined,
  coordinateTransform: CoordinateTransform | undefined
): DisplayList.PaintItem[] =>
  lowerEntries(
    bakeChildren(node, displayTranslate(transform)),
    coordinateTransform
  );

/** What `lower` draws with `toPixel` as the pixel map of `node`'s render. */
export const withToPixel = <T>(
  node: GoFishNode,
  toPixel: ToPixel,
  lower: () => T
): T => {
  const session = node.getRenderSession();
  const saved = session.toPixel;
  session.toPixel = toPixel;
  try {
    return lower();
  } finally {
    session.toPixel = saved;
  }
};

/** Lower one subtree, `child` and what it holds, at `translate`: flattened
 *  by `bakeSubtree`, each entry lowered at its baked absolute transform
 *  under the session's `toPixel`. A compositor lowers each of its operands
 *  this way, so an operand that only places its children (a `pack`) needs
 *  no lowering of its own. */
export const lowerSubtree = (
  child: GoFishAST,
  translate: [number, number],
  coordinateTransform: CoordinateTransform | undefined
): DisplayList.PaintItem[] =>
  lowerEntries(bakeSubtree(child, translate), coordinateTransform);
