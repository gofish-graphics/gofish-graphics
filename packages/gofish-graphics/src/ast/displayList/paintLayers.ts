// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Rendering — /internals/core/rendering
// </gofish-wiki>

/**
 * Paints a render's display list into the page. Most charts are one `<svg>`
 * (`paintSVG.ts`). A mark of many rows, its many labels, or a line through many
 * rows is drawn on a canvas (`paintCanvas.ts`), which takes the browser far less
 * time and memory than an element each. The chart is then a stack of layers: the items are
 * split, in paint order, into runs that go on a canvas and runs that are SVG,
 * and each run is a layer over the ones before it. A painted chart can be
 * given other items to show, which draws only what differs.
 */
import { DisplayList } from "gofish-ir";
import { createRoot, getOwner, onCleanup } from "solid-js";
import { getLiveSlots } from "../../interaction/liveSlots";
import { canvasDrawing, type CanvasDrawing } from "./canvasInk";
import { paintCanvas } from "./paintCanvas";
import { patchableSVG } from "./patchSVG";
import { paintSVG } from "./paintSVG";

/** What draws the marks. By default, GoFish decides mark by mark. */
export type Renderer = "svg" | "canvas";

/** How many rows a mark draws before it goes on a canvas by itself. */
const MANY = 5000;

type Items = readonly DisplayList.PaintItem[];

/** A painted chart. */
export type Painted = {
  /** What goes in the page: the `<svg>`, or the element that holds the
   *  layers. */
  readonly root: SVGSVGElement | HTMLElement;
  /** The chart's `<svg>`, or its lowest layer, which is always one. */
  readonly svg: SVGSVGElement;
  /** Its size, in pixels. */
  readonly size: readonly [number, number];
  /** What each canvas draws. */
  readonly canvases: ReadonlyMap<Element, readonly CanvasDrawing[]>;
  /** The whole chart as it is now as one `<svg>`, for a file: `svg` when
   *  nothing is on a canvas. */
  wholeSVG: () => SVGSVGElement;
  /**
   * Draw `next` in place of the items there are, on a chart of `size` (by
   * default, the one it has). It looks as `next` painted from the start does,
   * and what stays is not touched: a layer of the same items is left alone, an
   * `<svg>` keeps the elements of the items it still has (`patchSVG.ts`), and
   * only a canvas with other items, or of another size, is drawn again. The
   * same object is the same item, which is never changed once it is painted.
   */
  show: (next: Items, size?: readonly [number, number]) => void;
};

/** A layer: what it draws, and its element. */
type Layer = {
  items: Items;
  el: SVGSVGElement | HTMLCanvasElement;
  dispose: () => void;
} & (
  | { drawings?: undefined; patch: (next: Items) => void }
  | {
      drawings: readonly CanvasDrawing[];
      /** The size it is drawn at, until it is out of date. */
      size: readonly [number, number] | undefined;
    }
);

/** Paint `items` over a chart of `size`. A chart with nothing on
 *  a canvas is one `<svg>`. `interactive` is `PaintOptions.interactive`. What
 *  the layers listen to stops with the owner this is called under. */
export function paintLayers(
  items: Items,
  {
    size: first,
    interactive,
    renderer,
    defs,
  }: {
    size: readonly [number, number];
    interactive: boolean;
    renderer: Renderer | undefined;
    /** A `<defs>` of the caller's, for the lowest layer. */
    defs?: Element;
  }
): Painted {
  const owner = getOwner();
  let shown: Items = [];
  let size = first;
  let layers: Layer[] = [];
  const canvases = new Map<Element, readonly CanvasDrawing[]>();
  onCleanup(() => {
    for (const { dispose } of layers) dispose();
  });

  const sized = (svg: SVGSVGElement): SVGSVGElement => {
    svg.setAttribute("width", String(size[0]));
    svg.setAttribute("height", String(size[1]));
    return svg;
  };
  const layerOf = ({ items, drawings }: Run): Layer =>
    createRoot((dispose): Layer => {
      if (drawings === undefined) {
        const { svg, patch } = patchableSVG(items, interactive);
        return { items, el: sized(svg), dispose, patch };
      }
      const el = paintCanvas(drawings, ...size);
      canvases.set(el, drawings);
      const layer: Layer = { items, el, dispose, drawings, size };
      // A font can load after a text in it is drawn. The browser draws an
      // element again then, and a canvas has to be.
      if (drawings.some(({ kind }) => kind === "labels"))
        onFontsLoaded(() => {
          layer.size = undefined;
          show(shown);
        });
      return layer;
    }, owner);

  // In a line of text, as an `<svg>` is.
  const stack = document.createElement("div");
  stack.style.cssText = "display: inline-block; position: relative;";
  /** Have the page hold `layers`: the one `<svg>`, or the stack of them. */
  const hold = () => {
    stack.style.width = `${size[0]}px`;
    stack.style.height = `${size[1]}px`;
    const [{ el: lowest }] = layers;
    if (layers.length === 1) {
      if (lowest.parentNode !== stack) return;
      lowest.removeAttribute("style");
      stack.replaceWith(lowest);
      return;
    }
    if (lowest.parentNode !== stack) lowest.replaceWith(stack);
    layers.forEach(({ el }, i) => {
      if (stack.children[i] === el) return;
      el.style.cssText += "position: absolute; left: 0; top: 0;";
      stack.insertBefore(el, stack.children[i] ?? null);
    });
  };

  const show: Painted["show"] = (next, to = size) => {
    if (!sameSize(to, size)) {
      size = to;
      for (const { drawings, el } of layers)
        if (drawings === undefined) sized(el as SVGSVGElement);
    }
    const drawn = new Map(
      layers.flatMap(({ drawings = [] }) => drawings.map((d) => [d.item, d]))
    );
    const drawingOf = (item: DisplayList.PaintItem) =>
      drawn.get(item) ??
      (wantsCanvas(item, interactive, renderer)
        ? canvasDrawing(item)
        : undefined);
    // In Firefox, as in the SVG 2 spec, a blend mode mixes only with what is
    // under it in its own `<svg>`. Chromium and WebKit reach the layers under.
    const mixed = next.findLastIndex(blends);
    const runs = runsOf(next, (item, i) =>
      i < mixed ? undefined : drawingOf(item)
    );
    // The lowest layer stays the lowest. Any other run keeps the layer that
    // draws just its items, and an SVG run without one takes over an `<svg>`
    // no run keeps.
    const [lowest, ...others] = layers;
    const free = new Set(others);
    const take = (is: (l: Layer) => boolean): Layer | undefined => {
      for (const l of free)
        if (is(l)) {
          free.delete(l);
          return l;
        }
      return undefined;
    };
    const kept = runs.map(({ items }, i) =>
      i === 0
        ? lowest
        : take(
            (l) =>
              sameItems(l.items, items) &&
              (l.drawings === undefined || sameSize(l.size, size))
          )
    );
    layers = runs.map((run, i) => {
      const layer =
        kept[i] ??
        (run.drawings ? undefined : take((l) => l.drawings === undefined)) ??
        layerOf(run);
      if (layer.drawings === undefined && !sameItems(layer.items, run.items)) {
        layer.patch(run.items);
        layer.items = run.items;
      }
      return layer;
    });
    for (const { el, dispose } of free) {
      dispose();
      el.remove();
      canvases.delete(el);
    }
    shown = next;
    hold();
  };

  show(items);
  const svg = layers[0].el as SVGSVGElement;
  if (defs) svg.prepend(defs);
  return {
    get root() {
      return layers.length === 1 ? svg : stack;
    },
    svg,
    get size() {
      return size;
    },
    canvases,
    wholeSVG: () =>
      layers.length === 1
        ? svg
        : // A copy, so what follows the inputs in it stops here.
          createRoot((dispose) => {
            const live = sized(paintSVG(shown, interactive));
            const whole = live.cloneNode(true) as SVGSVGElement;
            dispose();
            if (defs) whole.prepend(defs.cloneNode(true));
            return whole;
          }),
    show,
  };
}

const sameItems = (a: Items, b: Items): boolean =>
  a.length === b.length && a.every((item, i) => item === b[i]);

const sameSize = (
  a: readonly [number, number] | undefined,
  b: readonly [number, number]
): boolean => a !== undefined && a[0] === b[0] && a[1] === b[1];

/** Call `f` each time fonts of the page have loaded, until the owner this is
 *  called under is disposed. WebKit has no `loadingdone` event, and every
 *  browser says that a load starts. */
function onFontsLoaded(f: () => void): void {
  const { fonts } = document;
  if (fonts === undefined) return;
  let ended = false;
  // `ready` is a new promise from the start of a load to its end.
  const wait = () => void fonts.ready.then(() => ended || f());
  // Drawing a text starts the load of its font, and one may be on its way.
  if (fonts.status === "loading") wait();
  fonts.addEventListener("loading", wait);
  onCleanup(() => {
    ended = true;
    fonts.removeEventListener("loading", wait);
  });
}

/** Items one after another that go on one layer, a canvas when they have
 *  `drawings`. */
type Run = { items: DisplayList.PaintItem[]; drawings?: CanvasDrawing[] };

/** `items` as runs, SVG and canvas in turn, the first SVG. */
function runsOf(
  items: Items,
  drawingOf: (
    item: DisplayList.PaintItem,
    i: number
  ) => CanvasDrawing | undefined
): Run[] {
  const runs: Run[] = [{ items: [] }];
  for (const [i, item] of items.entries()) {
    const drawing = drawingOf(item, i);
    let last = runs[runs.length - 1];
    if ((last.drawings === undefined) !== (drawing === undefined))
      runs.push((last = { items: [], ...(drawing && { drawings: [] }) }));
    last.items.push(item);
    if (drawing) last.drawings!.push(drawing);
  }
  return runs;
}

/** Whether `item`, or one in it, has a blend mode, which mixes its colors with
 *  what is painted under it. A composite is a picture of its own. */
function blends(item: DisplayList.PaintItem): boolean {
  if (item.kind === "group") return item.children.some(blends);
  const styles = DisplayList.hasInstances(item) ? item.styles : [item.style];
  return styles.some((style) => style?.mixBlendMode !== undefined);
}

/** Whether `item` goes on a canvas when one can draw it. An item with a live
 *  channel is an element whose attributes change, and a chart that is not
 *  `interactive` shows an item's title as its element's `<title>`. */
function wantsCanvas(
  item: DisplayList.PaintItem,
  interactive: boolean,
  renderer: Renderer | undefined
): boolean {
  if (renderer === "svg") return false;
  // An axis, a legend or an annotation is no mark. A mark's labels are not
  // chrome, though they carry no data of their own.
  const chrome = item.role === "overlay" && item.kind !== "labels";
  if (renderer === "canvas" ? chrome : !isMany(item)) return false;
  if (item.title !== undefined && !interactive) return false;
  return (
    DisplayList.hasInstances(item) ||
    item.kind === "polyline" ||
    !getLiveSlots(item)
  );
}

/** Whether `item` draws many rows, or the labels of many. A path's datum is the
 *  rows it is drawn through, but a cell of a density holds its rows and has a
 *  few corners, so a path has to have the points too. */
function isMany(item: DisplayList.PaintItem): boolean {
  switch (item.kind) {
    case "rows":
    case "labels":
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
