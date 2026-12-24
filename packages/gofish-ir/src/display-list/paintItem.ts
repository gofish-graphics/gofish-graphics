// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Rendering — /internals/core/rendering
// </gofish-wiki>

/**
 * What a painter is handed. A {@link PaintItem} is a display item, or one of
 * two items that hold in typed arrays what a document writes out in full:
 * the rows of a mark ({@link RowsItem}), and the points of a straight path
 * ({@link PolylineItem}). They live in memory only. A painter reads their
 * numbers, and a document, which is JSON, holds the plain items they stand
 * for ({@link toDisplayItems}).
 *
 * They are items of a list a painter is handed, never of a group, a
 * composite or a pattern's unit, whose own lists are `DisplayItem[]`.
 */
import type {
  BaseDisplayItem,
  Datum,
  DisplayItem,
  EllipseItem,
  PathItem,
  RectItem,
  Style,
} from "./schema.js";

/**
 * The rects or the ellipses a mark draws, one per row of its data, in paint
 * order. Instance `i` is the box `x[i]`, `y[i]`, `w[i]`, `h[i]` in the style
 * `styles[styleOf[i]]`, drawn for row `rows[i]`.
 */
export interface RowsItem {
  kind: "rows";
  shape: "rect" | "ellipse";
  /** A rect's top left corner, an ellipse's center. */
  x: Float64Array;
  y: Float64Array;
  /** A rect's width and height, an ellipse's two radii. */
  w: Float64Array;
  h: Float64Array;
  /** The corner radii of every rect. */
  rx?: number;
  ry?: number;
  /** The distinct styles, whose paints are colors, never patterns. */
  styles: readonly RowStyle[];
  styleOf: Uint32Array;
  rows: Uint32Array;
  /** The id of the mark. A row's own is `rowId`. */
  id: string;
  role?: BaseDisplayItem["role"];
  /** The datum and the title of a row, made when something asks. */
  datum: (row: number) => Datum | undefined;
  title?: (row: number) => string | undefined;
}

/** A style whose paints are colors. */
export type RowStyle = Style & { fill?: string; stroke?: string };

/** A path that is one unbroken run of straight segments: its points in
 *  order, as x, y pairs. */
export interface PolylineItem extends BaseDisplayItem {
  kind: "polyline";
  points: Float64Array;
}

export type PaintItem = DisplayItem | RowsItem | PolylineItem;

/** The id of row `row` of the mark `id`. */
export const rowId = (id: string, row: number): string => `${id}/${row}`;

/** Instance `i` of `item` as the plain item it stands for. */
export function rowItem(item: RowsItem, i: number): RectItem | EllipseItem {
  const row = item.rows[i];
  const title = item.title?.(row);
  const rest = {
    style: item.styles[item.styleOf[i]],
    datum: item.datum(row),
    role: item.role,
    id: rowId(item.id, row),
    ...(title !== undefined && { title }),
  };
  const [x, y, w, h] = [item.x[i], item.y[i], item.w[i], item.h[i]];
  return item.shape === "ellipse"
    ? { kind: "ellipse", cx: x, cy: y, rx: w, ry: h, ...rest }
    : { kind: "rect", x, y, w, h, rx: item.rx, ry: item.ry, ...rest };
}

/** How many parts of path data are joined at a time. The browser writes the
 *  numbers of an array it joins about twice as fast as it adds them to a
 *  string one by one, and a short array costs little to hold. */
const JOINED = 4096;

/** The path data of the straight run through `points`, x, y pairs. A run
 *  through no points draws nothing, which is empty path data. */
export function polylineData(points: Float64Array): string {
  let d = "";
  for (let from = 0; from < points.length; from += JOINED) {
    const parts: (string | number)[] = [];
    const to = Math.min(points.length, from + JOINED);
    for (let i = from; i < to; i += 2)
      parts.push(i === 0 ? "M" : " L", points[i], ",", points[i + 1]);
    d += parts.join("");
  }
  return d;
}

/** `item` as the path it stands for. */
export function polylinePath(item: PolylineItem): PathItem {
  const { kind: _, points, ...rest } = item;
  return { kind: "path", d: polylineData(points), ...rest };
}

/** The plain items `item` stands for, itself when it is one. */
export function toDisplayItems(item: PaintItem): DisplayItem[] {
  switch (item.kind) {
    case "rows":
      return Array.from(item.rows, (_, i) => rowItem(item, i));
    case "polyline":
      return [polylinePath(item)];
    default:
      return [item];
  }
}
