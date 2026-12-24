// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Rendering — /internals/core/rendering
// </gofish-wiki>

/**
 * What a painter is handed. A {@link PaintItem} is a display item, or one of
 * three items that hold in arrays what a document writes out in full: the
 * rows of a mark ({@link RowsItem}), its texts ({@link LabelsItem}), and the
 * points of a straight path ({@link PolylineItem}). They live in memory only. A painter reads their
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
  TextItem,
} from "./schema.js";

/**
 * What a node draws for many rows of its data, one instance per row, in paint
 * order. Instance `i` is at `x[i]`, `y[i]` in the style `styles[styleOf[i]]`,
 * drawn for row `rows[i]`. A row that draws nothing has no instance.
 */
interface Instances {
  x: Float64Array;
  y: Float64Array;
  /** The distinct styles, whose paints are colors, never patterns. */
  styles: readonly RowStyle[];
  styleOf: Uint32Array;
  rows: Uint32Array;
  /** The id of the node. A row's own is `rowId`. */
  id: string;
  role?: BaseDisplayItem["role"];
  /** The datum and the title of a row, made when something asks. */
  datum: (row: number) => Datum | undefined;
  title?: (row: number) => string | undefined;
}

/** The rects or the ellipses of a mark, each the box `x[i]`, `y[i]`, `w[i]`,
 *  `h[i]`: a rect's top left corner and its size, or an ellipse's center and
 *  its two radii. */
export interface RowsItem extends Instances {
  kind: "rows";
  shape: "rect" | "ellipse";
  w: Float64Array;
  h: Float64Array;
  /** The corner radii of every rect. */
  rx?: number;
  ry?: number;
}

/** The texts of a mark, or its labels, in one font. Text `i` is `text[i]`, whose
 *  baseline starts at `x[i]`, `y[i]`, or has its middle or its end there
 *  (`textAnchor`). */
export interface LabelsItem extends Instances {
  kind: "labels";
  text: readonly string[];
  /** The part of every baseline that is at its point. Omitted, its start. */
  textAnchor?: TextItem["textAnchor"];
  /** Degrees each is turned by about that point, as `TextItem.rotate`.
   *  Omitted, none is turned. */
  rotate?: Float64Array;
  font: {
    size: number;
    family: string;
    style?: string;
    weight?: number | string;
  };
}

/** An item that is many items, one per row. */
export type InstancesItem = RowsItem | LabelsItem;

/** A style whose paints are colors. */
export type RowStyle = Style & { fill?: string; stroke?: string };

/** A path that is one unbroken run of straight segments: its points in
 *  order, as x, y pairs. */
export interface PolylineItem extends BaseDisplayItem {
  kind: "polyline";
  points: Float64Array;
}

export type PaintItem = DisplayItem | InstancesItem | PolylineItem;

export const hasInstances = (item: PaintItem): item is InstancesItem =>
  item.kind === "rows" || item.kind === "labels";

/** The id of row `row` of the node `id`. */
export const rowId = (id: string, row: number): string => `${id}/${row}`;

/** Instance `i` of `item` as the plain item it stands for. */
export function rowItem(
  item: InstancesItem,
  i: number
): RectItem | EllipseItem | TextItem {
  const row = item.rows[i];
  const title = item.title?.(row);
  const rest = {
    style: item.styles[item.styleOf[i]],
    datum: item.datum(row),
    role: item.role,
    id: rowId(item.id, row),
    ...(title !== undefined && { title }),
  };
  const [x, y] = [item.x[i], item.y[i]];
  if (item.kind === "labels") {
    const { size, family, style, weight } = item.font;
    return {
      kind: "text",
      x,
      y,
      text: item.text[i],
      fontSize: size,
      fontFamily: family,
      fontStyle: style,
      fontWeight: weight,
      textAnchor: item.textAnchor ?? "start",
      dominantBaseline: "auto",
      // One that is not turned has no transform.
      rotate: item.rotate?.[i] || undefined,
      ...rest,
    };
  }
  const [w, h] = [item.w[i], item.h[i]];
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
    case "labels":
      return Array.from(item.rows, (_, i) => rowItem(item, i));
    case "polyline":
      return [polylinePath(item)];
    default:
      return [item];
  }
}
