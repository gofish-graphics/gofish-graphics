// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Rendering — /internals/core/rendering
// </gofish-wiki>

/**
 * Paints a render's display list as a live `<svg>`: gofish-ir's writer
 * (`DisplayList.paintItems`) turns the items into markup, which the browser
 * parses in one go, and each live channel then keeps its one attribute up to
 * date. How an item paints is decided by the writer alone.
 */

import { createRenderEffect, createRoot, getOwner, onCleanup } from "solid-js";
import { DisplayList } from "gofish-ir";
import { getLiveSlots, type LiveSlots } from "../../interaction/liveSlots";

/** Deterministic id counter for every def (composite, filter, pattern). A
 *  module-level counter (Math.random is non-reproducible), never reset, so
 *  ids are unique across every visualization on a page, and removing one
 *  chart never breaks another's defs. */
let defIdCounter = 0;

/** Whether path data is too long to be written in the markup. The browser
 *  reads an attribute's text in markup many times slower than it takes the
 *  same text from `setAttribute`, which only a long one gains from. */
const isLong = (d: string): boolean => d.length > 1 << 16;

type Items = readonly DisplayList.PaintItem[];

/** Items painted together, as the inside of an `<svg>` of their own. The
 *  elements can move to another `<svg>`. */
export type Sheet = {
  /** The `<svg>`, not yet in the page: a `<defs>` if the items need one, then
   *  the elements of each item in turn ({@link elementsOf}). */
  svg: SVGSVGElement;
  /** Take out `elements`, with their live channels. */
  remove: (elements: readonly ChildNode[]) => void;
  /** Take out the defs that `left`, the items of the sheet still there, do
   *  not need. */
  dropDefs: (left: () => Items) => void;
  /** Stop every live channel. */
  dispose: () => void;
};

/** How many elements an item is. */
export const elementsOf = (item: DisplayList.PaintItem): number =>
  DisplayList.hasInstances(item) ? item.rows.length : 1;

/** `items` as a new `<svg>`, whose live channels stop with the owner this is
 *  called under. `interactive` is `PaintOptions.interactive`. */
export function paintSVG(items: Items, interactive: boolean): SVGSVGElement {
  const { svg, dispose } = paintSheet(items, interactive);
  onCleanup(dispose);
  return svg;
}

/** `items` painted together. Each element with live channels has a root of
 *  its own for them, so that they can stop when it goes. */
export function paintSheet(
  items: readonly DisplayList.PaintItem[],
  interactive: boolean
): Sheet {
  // The items with live channels or with path data set apart from the
  // markup, in the order they are written. Each one's element is tagged with
  // its index, only until it is found below.
  const tagged: {
    kind: DisplayList.DisplayItemKind;
    slots?: LiveSlots;
    d?: string;
  }[] = [];
  const { markup, defs } = DisplayList.paintItems(items, {
    nextId: (kind) => `gf-${kind}-${defIdCounter++}`,
    interactive,
    slot: (item, data) => {
      // A polyline holds no live channel (`plainItems`).
      const { kind, slots } =
        item.kind === "polyline"
          ? { kind: "path" as const, slots: undefined }
          : { kind: item.kind, slots: getLiveSlots(item) };
      const d = data !== undefined && isLong(data) ? data : undefined;
      if (slots === undefined && d === undefined) return undefined;
      return tagged.push({ kind, slots, d }) - 1;
    },
    apart: isLong,
  });
  // The markup is parsed with its `<svg>` around it, so that every DOM puts
  // the elements in the SVG namespace (happy-dom, which the tests use, reads
  // markup inserted into an `<svg>` as HTML).
  const holder = document.createElement("div");
  holder.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg">${markup}</svg>`;
  const svg = holder.firstChild as SVGSVGElement;
  /** What stops the live channels of each element that has some. */
  const live = new Map<Element, () => void>();
  const owner = getOwner();
  if (tagged.length > 0)
    for (const el of svg.querySelectorAll("[data-gf-slot]")) {
      const { kind, slots, d } =
        tagged[Number(el.getAttribute("data-gf-slot"))];
      el.removeAttribute("data-gf-slot");
      if (d !== undefined) el.setAttribute("d", d);
      if (slots)
        createRoot((dispose) => {
          live.set(el, dispose);
          patchLive(el, kind, slots, defs.patternIds);
        }, owner);
    }
  const defsElement =
    defs.filters.length + defs.patterns.length > 0
      ? (svg.firstChild as Element)
      : undefined;
  const stop = (el: Element) => {
    live.get(el)?.();
    live.delete(el);
  };
  const remove = (elements: readonly ChildNode[]) => {
    for (const el of elements as readonly Element[]) {
      el.remove();
      if (live.size === 0) continue;
      stop(el);
      el.querySelectorAll("*").forEach(stop);
    }
  };
  return {
    svg,
    remove,
    dropDefs(left) {
      if (defsElement === undefined) return;
      const needed = DisplayList.documentDefs(left(), () => "");
      const used = (was: Map<string, string>, now: Map<string, string>) =>
        [...was].flatMap(([key, id]) => (now.has(key) ? [id] : []));
      const ids = new Set([
        ...used(defs.filterIds, needed.filterIds),
        ...used(defs.patternIds, needed.patternIds),
      ]);
      remove([...defsElement.children].filter(({ id }) => !ids.has(id)));
      if (defsElement.children.length === 0) defsElement.remove();
    },
    dispose() {
      for (const stopOne of live.values()) stopOne();
      live.clear();
    },
  };
}

/**
 * Keep `el`, a `kind` item's element, at the values of its live channels: a
 * render effect per channel, so Solid tracks the signals a thunk reads and a
 * change of one sets that one attribute (or the text) and nothing else. Each
 * effect runs once here, before the `<svg>` is in the page, so the first picture
 * holds the values as they are now. A channel `kind` does not draw is not
 * read.
 */
function patchLive(
  el: Element,
  kind: DisplayList.DisplayItemKind,
  slots: LiveSlots,
  patternIds: ReadonlyMap<string, string>
): void {
  for (const channel in slots) {
    const read = slots[channel];
    if (channel === "text") {
      if (kind !== "text") continue;
      // The text follows the element's `<title>`, when it has one.
      const last = el.lastChild;
      const text =
        last?.nodeType === 3
          ? last
          : el.appendChild(el.ownerDocument.createTextNode(""));
      createRenderEffect<string | undefined>((was) => {
        const now = String(read());
        if (now !== was) text.nodeValue = now;
        return now;
      });
      continue;
    }
    const name = DisplayList.channelAttribute(kind, channel);
    if (name === undefined) continue;
    createRenderEffect<unknown>((was) => {
      const now = DisplayList.channelValue(channel, read(), patternIds);
      if (now === undefined || now === null) el.removeAttribute(name);
      else if (now !== was) el.setAttribute(name, String(now));
      return now;
    });
  }
}
