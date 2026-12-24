// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Reactivity — /internals/frontend/reactivity
// </gofish-wiki>

/**
 * What a pointer on a canvas is over. The browser finds the element under a
 * pointer, and a canvas is one element, so this looks up the item drawn
 * there by its position: a grid (`grid.ts`) of the boxes around what each
 * drawing is made of. It answers as the browser does for the SVG
 * of the same items: the topmost whose fill or stroke is there, painted
 * see-through or not.
 */
import {
  scratch,
  takePen,
  traceBox,
  tracePolyline,
  type CanvasDrawing,
  type Pen,
} from "../ast/displayList/canvasInk";
import { BoxGrid, type Box } from "./grid";

/** An item under a point, and which of its rows, for one that holds them. */
export type CanvasHit = { item: CanvasDrawing["item"]; index: number };

/** A part of a drawing a cell lists: a box, a segment of a line, or a whole
 *  path. The box around it is written to `out`, and `isOn` tells exactly. */
type Parts = {
  item: CanvasDrawing["item"];
  count: number;
  bounds: (i: number, out: Box) => void;
  isOn: (i: number, x: number, y: number) => boolean;
};

/** How many times its half width a miter join reaches from its point, the most
 *  under SVG's miter limit. */
const MITER = 4;

/** The smallest cell, in pixels. */
const CELL = 4;

/** A lookup of the topmost of `drawings` at a point of the chart, `width` by
 *  `height`, they are drawn over. */
export function canvasHits(
  drawings: readonly CanvasDrawing[],
  width: number,
  height: number
): (x: number, y: number) => CanvasHit | undefined {
  const ctx = scratch()!;
  const all = drawings.flatMap((d) => partsOf(d, ctx, width, height));
  // The parts are numbered in paint order: those of `all[k]` from `starts[k]`.
  const starts: number[] = [];
  let total = 0;
  for (const { count } of all) {
    starts.push(total);
    total += count;
  }
  /** The drawing the part read last is of: parts are read in order. */
  let k = 0;
  const seek = (part: number) => {
    while (starts[k] > part) k--;
    while (k + 1 < all.length && starts[k + 1] <= part) k++;
    return all[k];
  };
  const grid = new BoxGrid(
    total,
    (part, out) => {
      const { bounds } = seek(part);
      bounds(part - starts[k], out);
    },
    width,
    height,
    CELL
  );
  const box: Box = { x0: 0, y0: 0, x1: 0, y1: 0 };
  return (x, y) => {
    if (!(x >= 0 && y >= 0 && x <= width && y <= height)) return undefined;
    const parts = grid.at(x, y);
    for (let at = parts.length - 1; at >= 0; at--) {
      const { item, bounds, isOn } = seek(parts[at]);
      const i = parts[at] - starts[k];
      bounds(i, box);
      if (x < box.x0 || x > box.x1 || y < box.y0 || y > box.y1) continue;
      if (isOn(i, x, y)) return { item, index: i };
    }
    return undefined;
  };
}

/** The parts of `drawing` a pointer can be on. */
function partsOf(
  drawing: CanvasDrawing,
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number
): Parts[] {
  const { item } = drawing;
  if (drawing.kind === "boxes") {
    const { boxes, pens } = drawing;
    const { x, y, w, h, styleOf } = boxes;
    const round = boxes.shape === "ellipse";
    if (!pens.some(({ target }) => target)) return [];
    return [
      {
        item,
        count: styleOf.length,
        bounds: (i, out) => {
          // The joins of a box are square, so they reach no further than its
          // stroke does along each axis.
          const by = strokeReach(pens[styleOf[i]]);
          out.x0 = (round ? x[i] - w[i] : x[i]) - by;
          out.y0 = (round ? y[i] - h[i] : y[i]) - by;
          out.x1 = x[i] + w[i] + by;
          out.y1 = y[i] + h[i] + by;
        },
        isOn: (i, px, py) => {
          const pen = pens[styleOf[i]];
          if (!pen.target) return false;
          // A canvas strokes a circle through a few curves, a little off it.
          // The browser measures an SVG circle, so this does too.
          if (round && w[i] === h[i] && pen.dash.length === 0) {
            const from = Math.hypot(px - x[i], py - y[i]);
            const by = strokeReach(pen);
            return (
              w[i] > 0 &&
              from <= w[i] + by &&
              (pen.fill !== undefined || from >= w[i] - by)
            );
          }
          traceBox(ctx, boxes, i, 0);
          return isInked(ctx, pen, undefined, px, py);
        },
      },
    ];
  }
  const { pen } = drawing;
  if (!pen.target) return [];
  if (drawing.kind === "path")
    return [whole(item, drawing.path, pen, ctx, width, height)];
  const { points } = drawing;
  const n = points.length / 2;
  const out: Parts[] = [];
  // A fill is of the whole path, and a dash is measured along it.
  const dashed = pen.dash.length > 0;
  if (pen.fill !== undefined || dashed) {
    const path = new Path2D();
    for (let i = 0; i < n; i++) path.lineTo(points[2 * i], points[2 * i + 1]);
    out.push(
      whole(
        item,
        path,
        dashed ? pen : { ...pen, stroke: undefined },
        ctx,
        width,
        height
      )
    );
  }
  if (pen.stroke !== undefined && !dashed) {
    const line = { ...pen, fill: undefined };
    const by = strokeReach(pen) * (pen.join === "miter" ? MITER : 1);
    out.push({
      item,
      count: Math.max(0, n - 1),
      bounds: (i, out) => {
        const [ax, ay] = [points[2 * i], points[2 * i + 1]];
        const [bx, by_] = [points[2 * i + 2], points[2 * i + 3]];
        out.x0 = Math.min(ax, bx) - by;
        out.y0 = Math.min(ay, by_) - by;
        out.x1 = Math.max(ax, bx) + by;
        out.y1 = Math.max(ay, by_) + by;
      },
      isOn: (i, px, py) => {
        // With the segments beside it, whose joins with it are its own.
        tracePolyline(ctx, points, Math.max(0, i - 1), Math.min(n, i + 3));
        return isInked(ctx, line, undefined, px, py);
      },
    });
  }
  return out;
}

/** `path` as one part, which may reach anywhere in the chart. */
const whole = (
  item: CanvasDrawing["item"],
  path: Path2D,
  pen: Pen,
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number
): Parts => ({
  item,
  count: 1,
  bounds: (_, out) => {
    out.x0 = out.y0 = 0;
    out.x1 = width;
    out.y1 = height;
  },
  isOn: (_, x, y) => isInked(ctx, pen, path, x, y),
});

const strokeReach = (pen: Pen): number =>
  pen.stroke === undefined ? 0 : pen.width / 2;

/** Whether `pen` fills or strokes `path`, or the path of `ctx`, at a point. */
function isInked(
  ctx: CanvasRenderingContext2D,
  pen: Pen,
  path: Path2D | undefined,
  x: number,
  y: number
): boolean {
  if (
    pen.fill !== undefined &&
    (path ? ctx.isPointInPath(path, x, y) : ctx.isPointInPath(x, y))
  )
    return true;
  if (pen.stroke === undefined) return false;
  takePen(ctx, pen);
  return path ? ctx.isPointInStroke(path, x, y) : ctx.isPointInStroke(x, y);
}
