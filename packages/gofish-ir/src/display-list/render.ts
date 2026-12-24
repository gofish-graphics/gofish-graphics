// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Rendering — /internals/core/rendering
// </gofish-wiki>

/**
 * The SVG writer: display items as SVG markup, with no DOM and no GoFish
 * runtime. It is the only code that decides how an item paints. A live chart
 * inserts the markup `paintItems` returns into its `<svg>` (gofish-graphics'
 * `paintSVG.ts`), and `displayListToSVG` wraps it as a standalone document.
 *
 * A display list carries resolved primitives, not markup, so another backend
 * walks the same `items` issuing `fill` / `stroke` calls where this writes
 * tags: gofish-graphics' `paintCanvas.ts` draws the large ones.
 *
 * What an item holds can come from a user's data or a parsed document, and
 * the markup goes through a parser, so every value is written by `attr` or
 * `esc` (markup.ts).
 */

import type {
  CompositeItem,
  DisplayItem,
  DisplayListDocument,
  GroupItem,
  PathItem,
} from "./schema.js";
import {
  polylineData,
  rowItem,
  type PaintItem,
  type InstancesItem,
  type PolylineItem,
} from "./paintItem.js";
import {
  GEOMETRY_ATTRIBUTES,
  blendStyle,
  channelAttribute,
  channelValue,
  type PrimitiveKind,
} from "./attributes.js";
import { compositePlan } from "./composite.js";
import { filterAttribute, filterDef } from "./filter.js";
import { patternAttributes, patternContent } from "./pattern.js";
import { documentDefs, type DocumentDefs } from "./defs.js";
import { attr, attrMarkup, esc } from "./markup.js";

export interface PaintOptions {
  /** A new id for a def of `kind` ("filter", "pattern" or "comp"), unique in
   *  the page the markup goes into. */
  nextId: (kind: string) => string;
  /** Whether a live chart draws the markup. Each item then carries its id,
   *  as `data-gf-id`, which a pointer is matched against, and no `<title>`:
   *  a live chart draws its tooltips as marks, and the browser would show a
   *  `<title>` beside them. */
  interactive?: boolean;
  /** A tag to write on a primitive's or a group's element, as `data-gf-slot`, or
   *  undefined for none, so that the caller can find the element. `d` is a
   *  path's data. A mark's rows and
   *  its labels are asked for none. */
  slot?: (
    item: DisplayItem | PolylineItem,
    d: string | undefined
  ) => number | undefined;
  /** Whether to leave the path data `d` out of the markup, for a caller that
   *  sets a long one on the element itself. */
  apart?: (d: string) => boolean;
}

/** The markup being written: its options and its defs. */
type Writer = PaintOptions & { defs: DocumentDefs };

/** `item`'s `<title>` (a mark's `.tooltip()` text), the tooltip of a static
 *  drawing. */
const titleOf = (item: { title?: string }, w: Writer): string =>
  item.title !== undefined && !w.interactive
    ? `<title>${esc(String(item.title))}</title>`
    : "";

const idOf = (item: { id?: string }, w: Writer): string =>
  w.interactive ? attr("data-gf-id", item.id) : "";

const slotOf = (
  item: DisplayItem | PolylineItem,
  w: Writer,
  d?: string
): string => attr("data-gf-slot", w.slot?.(item, d));

/** `item`'s style, as the attributes its kind draws. */
const styleOf = (
  { kind, style }: Pick<DisplayItem, "kind" | "style">,
  w: Writer
): string => {
  let attrs = "";
  for (const key in style) {
    const name = channelAttribute(kind, key);
    if (name !== undefined)
      attrs += attr(
        name,
        channelValue(key, style[key as keyof typeof style], w.defs.patternIds)
      );
  }
  return attrs;
};

/** `item` as a `<path>` of the data `d`. */
const pathToSVG = (
  item: PathItem | PolylineItem,
  d: string,
  w: Writer
): string => {
  const attrs =
    attr("d", w.apart?.(d) ? "" : d) +
    styleOf({ kind: "path", style: item.style }, w) +
    idOf(item, w) +
    slotOf(item, w, d);
  const title = titleOf(item, w);
  return title ? `<path${attrs}>${title}</path>` : `<path${attrs}/>`;
};

/** A mark's rows or its labels, an element each. */
const instancesToSVG = (item: InstancesItem, w: Writer): string => {
  const inRow = { ...w, slot: undefined };
  let out = "";
  for (let i = 0; i < item.rows.length; i++)
    out += primitiveToSVG(rowItem(item, i), inRow);
  return out;
};

const primitiveToSVG = (
  item: Extract<DisplayItem, { kind: Exclude<PrimitiveKind, "path"> }>,
  w: Writer
): string => {
  const { kind } = item;
  let attrs = "";
  for (const [field, name] of GEOMETRY_ATTRIBUTES[kind])
    attrs += attr(name, item[field as keyof typeof item]);
  let text = "";
  if (item.kind === "text") {
    text = esc(String(item.text ?? ""));
    attrs +=
      attr(
        "font-size",
        item.fontSize === undefined ? undefined : `${item.fontSize}px`
      ) +
      attr("font-family", item.fontFamily) +
      attr("font-style", item.fontStyle) +
      attr("font-weight", item.fontWeight) +
      attr("text-anchor", item.textAnchor) +
      attr("dominant-baseline", item.dominantBaseline) +
      attr(
        "transform",
        item.rotate === undefined
          ? undefined
          : `rotate(${item.rotate} ${item.x} ${item.y})`
      );
  } else if (item.kind === "image") {
    attrs +=
      attr("href", item.href) +
      attr("preserveAspectRatio", item.preserveAspectRatio);
  }
  attrs += styleOf(item, w) + idOf(item, w) + slotOf(item, w);
  const inner = titleOf(item, w) + text;
  return inner ? `<${kind}${attrs}>${inner}</${kind}>` : `<${kind}${attrs}/>`;
};

const groupToSVG = (item: GroupItem, w: Writer): string => {
  const { translate, scale } = item.transform;
  const transform = [
    translate && `translate(${translate[0]} ${translate[1]})`,
    scale && `scale(${scale[0]} ${scale[1]})`,
  ]
    .filter(Boolean)
    .join(" ");
  const attrs =
    attr("transform", transform || undefined) +
    attr("filter", filterAttribute(item.filter, w.defs.filterIds)) +
    styleOf(item, w) +
    slotOf(item, w);
  return `<g${attrs}>${titleOf(item, w)}${itemsToSVG(item.children, w)}</g>`;
};

const itemToSVG = (item: PaintItem, w: Writer): string => {
  switch (item.kind) {
    case "path":
      return pathToSVG(item, item.d, w);
    case "polyline":
      return pathToSVG(item, polylineData(item.points), w);
    case "rows":
    case "labels":
      return instancesToSVG(item, w);
    case "rect":
    case "ellipse":
    case "text":
    case "image":
      return primitiveToSVG(item, w);
    case "group":
      return groupToSVG(item, w);
    case "composite":
      return compositeToSVG(item, w);
    default:
      return "";
  }
};

const itemsToSVG = (items: readonly PaintItem[], w: Writer): string =>
  items.map((item) => itemToSVG(item, w)).join("");

/**
 * A region composite (#1267), drawn with plain SVG masks and
 * `mix-blend-mode`, no `<feImage>`. `<feImage>` referencing live SVG
 * content has three independent browser pathologies: Chrome's GPU raster
 * path quantizes the reference at fractional page zoom and clips the
 * right/bottom of the composited image (issue #795); WebKit aligns the
 * referenced element's content bbox to the filter region's origin rather
 * than the element's own origin; and WebKit can rasterize the filter before
 * a data-URI `<image>` inside it has decoded, then never invalidate to
 * repaint once it has.
 *
 * It writes out the item's `compositePlan` (composite.ts): defs, masks, and
 * layers of `<use>`s. The composite is the hit target, so its group carries
 * its id, as every item does: a pointer over a `<use>` targets the `<use>`,
 * not the def it draws, so the defs are written with no ids. The items are
 * in absolute pixels, as everywhere else: drawing an image under a
 * fractional translate that its own fractional x cancels makes the browser
 * resample it. A shape is referenced by each mask that reads it, so it
 * rasterizes once per mask: the price of SVG's mask model. Its title is the
 * group's first child, as a primitive's is its element's.
 */
const compositeToSVG = (item: CompositeItem, w: Writer): string => {
  const { bbox } = item;
  const plan = compositePlan(item, w.nextId("comp"));
  const inDef = { ...w, interactive: false };
  const units = `maskUnits="userSpaceOnUse" maskContentUnits="userSpaceOnUse"`;
  let defs = "";
  for (const d of plan.defs)
    defs += `<g id="${d.id}">${itemsToSVG(d.items, inDef)}</g>`;
  for (const m of plan.masks) {
    const uses = m.uses
      .map(
        (u) => `<use href="#${u}"${m.invert ? ` filter="brightness(0)"` : ""}/>`
      )
      .join("");
    const box =
      attr("x", bbox.x) +
      attr("y", bbox.y) +
      attr("width", bbox.w) +
      attr("height", bbox.h);
    defs += m.invert
      ? `<mask id="${m.id}" ${units}><rect${box} fill="#fff"/>${uses}</mask>`
      : `<mask id="${m.id}" ${units} style="mask-type:alpha">${uses}</mask>`;
  }
  const layers = plan.layers.map((l) => {
    let out = `<use href="#${l.use}"/>`;
    for (const m of [...l.masks].reverse())
      out = `<g mask="url(#${m})">${out}</g>`;
    return l.blendMode !== undefined
      ? `<g${attr("style", blendStyle(l.blendMode))}>${out}</g>`
      : out;
  });
  return (
    `<g style="isolation:isolate"${attr("opacity", item.style?.opacity)}${idOf(item, w)}>` +
    `${titleOf(item, w)}<defs>${defs}</defs>${layers.join("")}</g>`
  );
};

/** `items` as the inside of an `<svg>`: a `<filter>` for each distinct
 *  filter and a `<pattern>` for each distinct pattern paint, each written
 *  once in one `<defs>`, then the items. Also the defs, whose ids a paint
 *  set later refers to (`channelAttribute`). */
export function paintItems(
  items: readonly PaintItem[],
  options: PaintOptions
): { markup: string; defs: DocumentDefs } {
  const defs = documentDefs(items, options.nextId);
  const w: Writer = { ...options, defs };
  const inDef = { ...w, interactive: false };
  let written = "";
  for (const [id, f] of defs.filters) written += filterDef(id, f);
  for (const [id, p] of defs.patterns)
    written += `<pattern id="${id}"${attrMarkup(patternAttributes(p))}>${itemsToSVG(patternContent(p), inDef)}</pattern>`;
  return {
    markup: (written ? `<defs>${written}</defs>` : "") + itemsToSVG(items, w),
    defs,
  };
}

/** A short hash of `s` (32-bit FNV-1a, base 36). */
function hash(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

/** Deterministic ids for `doc`'s composite, filter and pattern defs
 *  (Math.random is both unavailable headlessly and non-reproducible):
 *  `<prefix>-<kind>-<n>`, numbering all of them in one count. The prefix
 *  hashes the document, so two documents inlined in one page never share
 *  an id while the same document is always written the same; it is
 *  computed when the first id is, so a document with no defs never
 *  hashes. */
function idMinter(doc: DisplayListDocument): (kind: string) => string {
  let prefix: string | undefined;
  let defIdCounter = 0;
  return (kind) => {
    prefix ??= `gf-${hash(JSON.stringify(doc))}`;
    return `${prefix}-${kind}-${defIdCounter++}`;
  };
}

/** Render a display list to a standalone SVG document string. */
export function displayListToSVG(doc: DisplayListDocument): string {
  const { w, h } = doc.viewport;
  const { markup } = paintItems(doc.items, { nextId: idMinter(doc) });
  const size =
    attr("width", w) + attr("height", h) + attr("viewBox", `0 0 ${w} ${h}`);
  return `<svg xmlns="http://www.w3.org/2000/svg"${size}>${markup}</svg>`;
}
