// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Rendering — /internals/core/rendering
// </gofish-wiki>

/**
 * Paints a render's display list into the page. Most charts are one `<svg>`
 * (`paintSVG.ts`). A mark of many rows, or a line through many, is drawn on a
 * canvas (`paintCanvas.ts`), which takes the browser far less time and memory
 * than an element each. The chart is then a stack of layers: the items are
 * split, in paint order, into runs that go on a canvas and runs that are SVG,
 * and each run is a layer over the ones before it.
 */
import type { DisplayList } from "gofish-ir";
import { createRoot } from "solid-js";
import { getLiveSlots } from "../../interaction/liveSlots";
import { canvasDrawing, type CanvasDrawing } from "./canvasInk";
import { paintCanvas } from "./paintCanvas";
import { paintSVG } from "./paintSVG";

/** What draws the marks. By default, GoFish decides mark by mark. */
export type Renderer = "svg" | "canvas";

/** How many rows a mark draws before it goes on a canvas by itself. */
const MANY = 5000;

/** A painted chart. */
export type Painted = {
  /** What goes in the page: the `<svg>`, or the element that holds the
   *  layers. */
  root: SVGSVGElement | HTMLElement;
  /** The chart's `<svg>`, or its lowest layer, which is always one. */
  svg: SVGSVGElement;
  /** What each canvas draws. */
  canvases: ReadonlyMap<Element, readonly CanvasDrawing[]>;
  /** The whole chart as one `<svg>`, for a file: `svg` when nothing is on a
   *  canvas. */
  wholeSVG: () => SVGSVGElement;
};

/** Paint `items` over a chart of `width` by `height`. A chart with nothing on
 *  a canvas is one `<svg>`. `interactive` is `PaintOptions.interactive`. */
export function paintLayers(
  items: readonly DisplayList.PaintItem[],
  {
    width,
    height,
    interactive,
    renderer,
    defs,
  }: {
    width: number;
    height: number;
    interactive: boolean;
    renderer: Renderer | undefined;
    /** A `<defs>` of the caller's, for the lowest layer. */
    defs?: Element;
  }
): Painted {
  // The runs, SVG and canvas in turn, the first SVG.
  const runs: Run[] = [{ svg: [] }];
  for (const item of items) {
    const drawing = wantsCanvas(item, interactive, renderer)
      ? canvasDrawing(item)
      : undefined;
    const last = runs[runs.length - 1];
    if (drawing === undefined) {
      if ("svg" in last) last.svg.push(item);
      else runs.push({ svg: [item] });
    } else if ("canvas" in last) last.canvas.push(drawing);
    else runs.push({ canvas: [drawing] });
  }
  const svgOf = (drawn: readonly DisplayList.PaintItem[]) => {
    const svg = paintSVG(drawn, interactive);
    svg.setAttribute("width", String(width));
    svg.setAttribute("height", String(height));
    return svg;
  };
  const canvases = new Map<Element, readonly CanvasDrawing[]>();
  const layers = runs.map((run) => {
    if ("svg" in run) return svgOf(run.svg);
    const canvas = paintCanvas(run.canvas, width, height);
    canvases.set(canvas, run.canvas);
    return canvas;
  });
  const svg = layers[0] as SVGSVGElement;
  if (defs) svg.prepend(defs);
  if (layers.length === 1)
    return { root: svg, svg, canvases, wholeSVG: () => svg };
  // In a line of text, as an `<svg>` is.
  const root = document.createElement("div");
  root.style.cssText = `display: inline-block; position: relative; width: ${width}px; height: ${height}px;`;
  for (const layer of layers) {
    layer.style.cssText += "position: absolute; left: 0; top: 0;";
    root.append(layer);
  }
  const wholeSVG = () =>
    // A copy, so what follows the inputs in it stops here.
    createRoot((dispose) => {
      const whole = svgOf(items).cloneNode(true) as SVGSVGElement;
      dispose();
      if (defs) whole.prepend(defs.cloneNode(true));
      return whole;
    });
  return { root, svg, canvases, wholeSVG };
}

type Run = { svg: DisplayList.PaintItem[] } | { canvas: CanvasDrawing[] };

/** Whether `item` goes on a canvas when one can draw it. An item with a live
 *  channel is an element whose attributes change, and a chart that is not
 *  `interactive` shows an item's title as its element's `<title>`. */
function wantsCanvas(
  item: DisplayList.PaintItem,
  interactive: boolean,
  renderer: Renderer | undefined
): boolean {
  if (renderer === "svg") return false;
  if (item.title !== undefined && !interactive) return false;
  if (item.kind !== "rows" && item.kind !== "polyline" && getLiveSlots(item))
    return false;
  // An axis, a legend or an annotation is no mark.
  return renderer === "canvas" ? item.role !== "overlay" : isMany(item);
}

/** Whether `item` draws many rows. A path's datum is the rows it is drawn
 *  through, but a cell of a density holds its rows and has a few corners, so
 *  a path has to have the points too. */
function isMany(item: DisplayList.PaintItem): boolean {
  switch (item.kind) {
    case "rows":
      return item.rows.length >= MANY;
    case "polyline":
      return holdsMany(item) && item.points.length / 2 >= MANY;
    case "path":
      // A command draws to one point.
      return (
        holdsMany(item) && (item.d.match(/[mlhvcsqta]/gi)?.length ?? 0) >= MANY
      );
    default:
      return false;
  }
}

const holdsMany = ({ datum }: DisplayList.BaseDisplayItem): boolean =>
  Array.isArray(datum) && datum.length >= MANY;
