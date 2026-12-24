// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Rendering — /internals/core/rendering
// </gofish-wiki>

/**
 * How an item looks on a canvas: its outlines or its glyphs, and the pens
 * that fill and stroke them ({@link canvasDrawing}). The canvas painter
 * (`paintCanvas.ts`) draws from this, and the pointer is matched against it
 * (`interaction/canvasHits.ts`), so an item is hit where it is drawn.
 *
 * The picture is the one the SVG writer's markup makes. What a canvas
 * cannot draw the same way has no drawing here, and stays SVG.
 */
import type { DisplayList } from "gofish-ir";
import { cssFont } from "../font";

/** Rects or ellipses, as a mark's rows hold them. */
type Boxes = Pick<
  DisplayList.RowsItem,
  "shape" | "x" | "y" | "w" | "h" | "rx" | "ry" | "styleOf"
>;

/** What a style fills and strokes with. */
export type Pen = {
  /** The color of the fill, undefined for none, and its opacity. */
  fill?: string;
  fillAlpha: number;
  /** How far inside the outline the fill stops. SVG's `opacity` fades a fill
   *  and a stroke as one picture, and a canvas fades each by itself, so where
   *  a faded stroke covers the fill, the fill is not drawn under it. */
  inset: number;
  stroke?: string;
  strokeAlpha: number;
  /** Whether the stroke is drawn under the fill, as a label's halo is. */
  strokeFirst: boolean;
  width: number;
  dash: number[];
  join: CanvasLineJoin;
  /** Whether a pointer can be on it. */
  target: boolean;
};

/** An item with what draws it. */
export type CanvasDrawing = { item: DisplayList.PaintItem } & (
  | { kind: "boxes"; boxes: Boxes; pens: readonly Pen[] }
  | {
      kind: "labels";
      labels: DisplayList.LabelsItem;
      /** Each label's text, as SVG shows it. */
      texts: readonly string[];
      pens: readonly Pen[];
    }
  | { kind: "polyline"; points: Float64Array; pen: Pen }
  | { kind: "path"; path: Path2D; pen: Pen }
);

/**
 * `item` as a canvas draws it, or undefined when it has to be SVG: an item of
 * another kind (one text, an image, a group, a composite), one painted with a
 * pattern or a blend mode, one in a color or a font only its element can read
 * (`currentColor`, `var(...)`), or a faded one whose fill and stroke show
 * through each other.
 */
export function canvasDrawing(
  item: DisplayList.PaintItem
): CanvasDrawing | undefined {
  switch (item.kind) {
    case "rows": {
      const pens = pensOf(item.styles, true);
      return pens && { item, kind: "boxes", boxes: item, pens };
    }
    case "labels": {
      const pens = pensOf(item.styles, false);
      if (pens === undefined || !canRead("font", cssFont(item.font)))
        return undefined;
      const texts = item.text.map(collapseSpaces);
      return { item, kind: "labels", labels: item, texts, pens };
    }
    case "rect":
    case "ellipse": {
      const pen = penOf(item.style, true);
      return pen && { item, kind: "boxes", boxes: oneBox(item), pens: [pen] };
    }
    case "polyline": {
      const pen = penOf(item.style, false);
      return pen && { item, kind: "polyline", points: item.points, pen };
    }
    case "path": {
      const pen = penOf(item.style, false);
      return pen && { item, kind: "path", path: new Path2D(item.d), pen };
    }
    default:
      return undefined;
  }
}

const oneBox = (
  item: DisplayList.RectItem | DisplayList.EllipseItem
): Boxes => {
  const [x, y, w, h] = (
    item.kind === "rect"
      ? [item.x, item.y, item.w, item.h]
      : [item.cx, item.cy, item.rx, item.ry]
  ).map((v) => Float64Array.of(v));
  return {
    shape: item.kind,
    x,
    y,
    w,
    h,
    rx: item.rx,
    ry: item.ry,
    styleOf: new Uint32Array(1),
  };
};

/* --------------------------------- pens ---------------------------------- */

/** The pens of `styles`, or undefined when a canvas cannot draw one. */
function pensOf(
  styles: readonly DisplayList.Style[],
  box: boolean
): Pen[] | undefined {
  const pens: Pen[] = [];
  for (const style of styles) {
    const pen = penOf(style, box);
    if (pen === undefined) return undefined;
    pens.push(pen);
  }
  return pens;
}

const unit = (v: number): number => Math.min(1, Math.max(0, v));

/** The pen of `style` with SVG's defaults (a black fill, no stroke, a stroke
 *  1 wide), or undefined when a canvas cannot draw it. `box` is for a rect
 *  or an ellipse. */
function penOf(style: DisplayList.Style = {}, box: boolean): Pen | undefined {
  const { fill = "black", stroke = "none" } = style;
  const { strokeWidth: width = 1, opacity = 1, fillOpacity = 1 } = style;
  const { strokeLinejoin: join = "miter" } = style;
  if (style.mixBlendMode !== undefined) return undefined;
  const { paintOrder } = style;
  const strokeFirst = paintOrder === "stroke";
  if (paintOrder !== undefined && !strokeFirst) return undefined;
  if (typeof fill !== "string" || typeof stroke !== "string") return undefined;
  // An untyped caller's text is for the browser to read.
  if ([width, opacity, fillOpacity].some((v) => typeof v !== "number"))
    return undefined;
  if (!isJoin(join)) return undefined;
  const dash = dashOf(style.strokeDasharray);
  if (dash === undefined) return undefined;
  const fills = fill !== "none";
  const strokes = stroke !== "none" && width > 0;
  if (fills && colorOf(fill) === undefined) return undefined;
  const ink = strokes ? colorOf(stroke) : "opaque";
  if (ink === undefined) return undefined;
  const covered = fills && strokes && opacity < 1;
  if (
    covered &&
    !(box && !strokeFirst && ink === "opaque" && dash.length === 0)
  )
    return undefined;
  return {
    fill: fills ? fill : undefined,
    fillAlpha: unit(opacity) * unit(fillOpacity),
    inset: covered ? width / 2 : 0,
    stroke: strokes ? stroke : undefined,
    strokeAlpha: unit(opacity),
    strokeFirst,
    width,
    dash,
    join,
    target: style.pointerEvents !== "none",
  };
}

const isJoin = (join: string): join is CanvasLineJoin =>
  join === "miter" || join === "round" || join === "bevel";

/** An SVG `stroke-dasharray` as numbers, or undefined for one that is not
 *  plain numbers. One that adds up to nothing is a solid stroke. */
function dashOf(dasharray = "none"): number[] | undefined {
  if (dasharray === "none") return [];
  const dash = String(dasharray)
    .trim()
    .split(/[\s,]+/)
    .map(Number);
  if (!dash.every((v) => v >= 0)) return undefined;
  return dash.some((v) => v > 0) ? dash : [];
}

/** Colors nearly every chart is drawn in, which need no reading. */
const OPAQUE = /^(#([0-9a-f]{3}|[0-9a-f]{6})|rgb\([\d.]+(, ?[\d.]+){2}\))$/i;

/** Colors that depend on the element they are drawn on. */
const OF_ELEMENT = /currentcolor|light-dark|var\(|env\(/i;

/** Whether `color` hides what is under it, or undefined when a canvas cannot
 *  read it. */
function colorOf(color: string): "opaque" | "clear" | undefined {
  if (OPAQUE.test(color)) return "opaque";
  if (OF_ELEMENT.test(color) || !canRead("fillStyle", color)) return undefined;
  // A canvas gives the color it has back as `#rrggbb` when it is opaque.
  return String(scratch()!.fillStyle).startsWith("#") ? "opaque" : "clear";
}

/** Two values of each property a canvas reads from text. */
const READS = {
  fillStyle: ["#000000", "#ffffff"],
  font: ["1px serif", "2px serif"],
} as const;

/** Whether a canvas can read `value` as its `property`, which the scratch
 *  context then has. A canvas keeps what it had when it cannot read a new
 *  value. */
function canRead(property: keyof typeof READS, value: string): boolean {
  const ctx = scratch();
  if (ctx === undefined) return false;
  const [one, two] = READS[property].map((was) => {
    ctx[property] = was;
    ctx[property] = value;
    return ctx[property];
  });
  return one === two;
}

let scratchContext: CanvasRenderingContext2D | null | undefined;

/** A context to read colors and test points with, or undefined where there is
 *  no canvas to draw on (a headless DOM). It is never transformed. */
export function scratch(): CanvasRenderingContext2D | undefined {
  scratchContext ??= document.createElement("canvas").getContext?.("2d");
  return scratchContext ?? undefined;
}

/** Set what of `pen` is the same for all it draws. */
export function takePen(ctx: CanvasRenderingContext2D, pen: Pen): void {
  if (pen.fill !== undefined) ctx.fillStyle = pen.fill;
  if (pen.stroke === undefined) return;
  ctx.strokeStyle = pen.stroke;
  ctx.lineWidth = pen.width;
  ctx.lineJoin = pen.join;
  // SVG's default, where a canvas has 10.
  ctx.miterLimit = 4;
  ctx.setLineDash(pen.dash);
}

/** Set what every text of `labels` has in common, as SVG draws and measures
 *  one. */
export function takeFont(
  ctx: CanvasRenderingContext2D,
  { font, textAnchor }: Pick<DisplayList.LabelsItem, "font" | "textAnchor">
): void {
  ctx.font = cssFont(font);
  ctx.textAlign = textAnchor === "middle" ? "center" : (textAnchor ?? "start");
  // A canvas leaves the kerning to the browser, which leaves it out.
  ctx.fontKerning = "normal";
  // On a page that reads right to left too, where layout placed the start.
  ctx.direction = "ltr";
}

/** `text` with its white space as SVG shows it: each run as one space, and none
 *  at the ends. */
const collapseSpaces = (text: string): string =>
  text.replace(/[ \t\n\f\r]+/g, " ").replace(/^ | $/g, "");

/* -------------------------------- outlines ------------------------------- */

/** Make box `i` of `boxes`, drawn in by `inset`, the path of `ctx`. A box with
 *  no area draws nothing, its stroke included. */
export function traceBox(
  ctx: CanvasRenderingContext2D,
  boxes: Boxes,
  i: number,
  inset: number
): void {
  const [x, y, w, h] = [boxes.x[i], boxes.y[i], boxes.w[i], boxes.h[i]];
  ctx.beginPath();
  if (!(w > 0 && h > 0)) return;
  if (boxes.shape === "ellipse") {
    const [rx, ry] = [w - inset, h - inset];
    if (!(rx > 0 && ry > 0)) return;
    if (rx === ry) ctx.arc(x, y, rx, 0, 2 * Math.PI);
    else ctx.ellipse(x, y, rx, ry, 0, 0, 2 * Math.PI);
    ctx.closePath();
    return;
  }
  const [iw, ih] = [w - 2 * inset, h - 2 * inset];
  if (!(iw > 0 && ih > 0)) return;
  // One corner radius given is both, and each is at most half its side.
  const rx = Math.min(boxes.rx ?? boxes.ry ?? 0, w / 2) - inset;
  const ry = Math.min(boxes.ry ?? boxes.rx ?? 0, h / 2) - inset;
  if (rx > 0 && ry > 0)
    ctx.roundRect(x + inset, y + inset, iw, ih, { x: rx, y: ry });
  else ctx.rect(x + inset, y + inset, iw, ih);
}

/** Make the points `from` to `to` of a polyline the path of `ctx`. */
export function tracePolyline(
  ctx: CanvasRenderingContext2D,
  points: Float64Array,
  from = 0,
  to = points.length / 2
): void {
  ctx.beginPath();
  if (from >= to) return;
  ctx.moveTo(points[2 * from], points[2 * from + 1]);
  for (let i = from + 1; i < to; i++)
    ctx.lineTo(points[2 * i], points[2 * i + 1]);
}
