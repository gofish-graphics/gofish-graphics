// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Rendering — /internals/core/rendering
// </gofish-wiki>

/**
 * Paints items on a `<canvas>`, which holds pixels where an `<svg>` holds an
 * element per item. It keeps the canvas sharp: it is drawn at the
 * resolution of the screen, and again when that changes (the browser's zoom,
 * a window moved to another screen).
 */
import { onCleanup } from "solid-js";
import {
  takeFont,
  takePen,
  traceBox,
  tracePolyline,
  type CanvasDrawing,
  type Pen,
} from "./canvasInk";

/** The most pixels a canvas may have on a side and in all, so that every
 *  browser draws it: past its own limit a browser draws nothing, and Safari
 *  on iOS has the lowest. */
const MOST_ON_SIDE = 16_000;
const MOST_PIXELS = 16_000_000;

/** Canvas pixels per CSS pixel for a chart of `width` by `height`: the
 *  screen's, or as many as fit in a canvas. */
export const canvasScale = (
  width: number,
  height: number,
  ratio: number
): number =>
  Math.min(
    ratio,
    MOST_ON_SIDE / Math.max(width, height),
    Math.sqrt(MOST_PIXELS / (width * height))
  );

/** `drawings` as a new `<canvas>` over a chart of `width` by `height`. It
 *  stops listening for a change of resolution when the owner this is
 *  called under is disposed. */
export function paintCanvas(
  drawings: readonly CanvasDrawing[],
  width: number,
  height: number
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;
  const paint = () => {
    const scale = canvasScale(width, height, globalThis.devicePixelRatio || 1);
    // Setting its size clears a canvas and its state. A size that is not a
    // whole number of pixels is rounded up, and the canvas reaches that much
    // past the chart, so that a canvas pixel stays a screen pixel.
    canvas.width = Math.max(1, Math.ceil(width * scale));
    canvas.height = Math.max(1, Math.ceil(height * scale));
    canvas.style.width = `${canvas.width / scale}px`;
    canvas.style.height = `${canvas.height / scale}px`;
    ctx.scale(scale, scale);
    for (const drawing of drawings) draw(ctx, drawing);
  };
  paint();
  // The browser may drop a canvas's pixels, and says when it can draw again.
  canvas.addEventListener("contextrestored", paint);
  onRatioChange(paint);
  return canvas;
}

/** Call `f` each time the screen's resolution changes, until the owner this is
 *  called under is disposed. */
function onRatioChange(f: () => void): void {
  if (typeof matchMedia !== "function") return;
  let query: MediaQueryList;
  // A query matches one resolution, so each change asks a new one.
  const listen = () => {
    query = matchMedia(`(resolution: ${globalThis.devicePixelRatio}dppx)`);
    query.addEventListener("change", changed, { once: true });
  };
  const changed = () => {
    listen();
    f();
  };
  listen();
  onCleanup(() => query.removeEventListener("change", changed));
}

function draw(ctx: CanvasRenderingContext2D, drawing: CanvasDrawing): void {
  if (drawing.kind === "boxes") {
    const { boxes, pens } = drawing;
    drawEach(ctx, pens, boxes.styleOf, (i, pen) =>
      ink(ctx, pen, (part) => {
        traceBox(ctx, boxes, i, part === "fill" ? pen.inset : 0);
        ctx[part]();
      })
    );
    return;
  }
  if (drawing.kind === "labels") {
    const { labels, pens } = drawing;
    takeFont(ctx, labels.font);
    drawEach(ctx, pens, labels.styleOf, (i, pen) =>
      drawLabel(ctx, drawing, i, pen)
    );
    return;
  }
  const { pen } = drawing;
  const path = drawing.kind === "path" ? drawing.path : undefined;
  if (drawing.kind === "polyline") tracePolyline(ctx, drawing.points);
  takePen(ctx, pen);
  ink(ctx, pen, (part) => (path ? ctx[part](path) : ctx[part]()));
}

/** Have `draw` draw each instance `i` with its pen, `pens[styleOf[i]]`. */
function drawEach(
  ctx: CanvasRenderingContext2D,
  pens: readonly Pen[],
  styleOf: Uint32Array,
  draw: (i: number, pen: Pen) => void
): void {
  let held: Pen | undefined;
  for (let i = 0; i < styleOf.length; i++) {
    const pen = pens[styleOf[i]];
    if (pen !== held) takePen(ctx, pen);
    held = pen;
    draw(i, pen);
  }
}

/** Draw label `i`, turned about the start of its baseline. */
function drawLabel(
  ctx: CanvasRenderingContext2D,
  { labels, texts }: Extract<CanvasDrawing, { kind: "labels" }>,
  i: number,
  pen: Pen
): void {
  const text = texts[i];
  const write = (x: number, y: number) =>
    ink(ctx, pen, (part) =>
      part === "fill" ? ctx.fillText(text, x, y) : ctx.strokeText(text, x, y)
    );
  const [x, y] = [labels.x[i], labels.y[i]];
  const angle = labels.rotate?.[i];
  if (!angle) return write(x, y);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((angle * Math.PI) / 180);
  write(0, 0);
  ctx.restore();
}

/** Have `draw` draw each part `pen` paints, in its order and at its opacity. */
function ink(
  ctx: CanvasRenderingContext2D,
  pen: Pen,
  draw: (part: "fill" | "stroke") => void
): void {
  for (const part of pen.strokeFirst ? STROKE_FIRST : FILL_FIRST) {
    if (pen[part] === undefined) continue;
    ctx.globalAlpha = part === "fill" ? pen.fillAlpha : pen.strokeAlpha;
    draw(part);
  }
}

const FILL_FIRST = ["fill", "stroke"] as const;
const STROKE_FIRST = ["stroke", "fill"] as const;
