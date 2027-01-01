// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Rendering — /internals/core/rendering
// </gofish-wiki>

/**
 * Reference SVG backend for the display list.
 *
 * A display list is backend-agnostic: it carries resolved primitives, not
 * markup, so an SVG, Canvas, or WebGPU emitter can each consume it. This is the
 * SVG one — a pure `DisplayListDocument -> string` function with no DOM and no
 * GoFish runtime dependency, which makes it usable headlessly and a worked
 * example of how a foreign host (or a Canvas/WebGPU backend) would consume the
 * format. A Canvas backend would walk the same `items` issuing `fillRect` /
 * `arc` / `Path2D` calls instead of emitting tags.
 */

import type {
  CompositeItem,
  DisplayItem,
  DisplayListDocument,
  Style,
} from "./schema.js";
import { compositePlan } from "./composite.js";
import { filterAttribute, filterDef } from "./filter.js";
import {
  paintAttribute,
  patternAttributes,
  patternContent,
} from "./pattern.js";
import { documentDefs, type DocumentDefs } from "./defs.js";
import { attrMarkup, esc } from "./markup.js";
import { insidePen, strokeWidthAttribute, type ClosedItem } from "./stroke.js";

/** The document being written: its defs, and the id of its next def.
 *  Passed down the writing, so nothing is kept between documents. */
type Writer = { defs: DocumentDefs; nextId: (kind: string) => string };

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

const styleAttrs = (
  style: Style | undefined,
  w: Writer,
  inside?: ClosedItem
): string => {
  if (!style) return "";
  const parts: string[] = [];
  if (style.fill !== undefined)
    parts.push(`fill="${esc(paintAttribute(style.fill, w.defs.patternIds))}"`);
  if (style.stroke !== undefined)
    parts.push(
      `stroke="${esc(paintAttribute(style.stroke, w.defs.patternIds))}"`
    );
  const strokeWidth = strokeWidthAttribute(style, inside);
  if (strokeWidth !== undefined) parts.push(`stroke-width="${strokeWidth}"`);
  if (style.strokeDasharray !== undefined)
    parts.push(`stroke-dasharray="${esc(style.strokeDasharray)}"`);
  if (style.opacity !== undefined) parts.push(`opacity="${style.opacity}"`);
  if (style.fillOpacity !== undefined)
    parts.push(`fill-opacity="${style.fillOpacity}"`);
  if (style.mixBlendMode !== undefined)
    parts.push(`style="mix-blend-mode:${esc(style.mixBlendMode)}"`);
  if (style.paintOrder !== undefined)
    parts.push(`paint-order="${esc(style.paintOrder)}"`);
  if (style.strokeLinejoin !== undefined)
    parts.push(`stroke-linejoin="${esc(style.strokeLinejoin)}"`);
  if (style.pointerEvents !== undefined)
    parts.push(`pointer-events="${esc(style.pointerEvents)}"`);
  return parts.length ? " " + parts.join(" ") : "";
};

/** A closed item's element, open for its style: its tag and its geometry. */
const shapeTag = (item: ClosedItem): string => {
  switch (item.kind) {
    case "rect":
      return (
        `<rect x="${item.x}" y="${item.y}" width="${item.w}" height="${item.h}"` +
        (item.rx !== undefined ? ` rx="${item.rx}"` : "") +
        (item.ry !== undefined ? ` ry="${item.ry}"` : "")
      );
    case "ellipse":
      return `<ellipse cx="${item.cx}" cy="${item.cy}" rx="${item.rx}" ry="${item.ry}"`;
    case "path":
      return `<path d="${esc(item.d)}"`;
  }
};

/** `item` as SVG. */
const itemToSVG = (item: DisplayItem, w: Writer): string => {
  // A pen inside its edge is clipped to the item's own shape (stroke.ts).
  const inside = insidePen(item);
  const clip = inside && w.nextId("clip");
  const clipDef = inside
    ? `<clipPath id="${clip}">${shapeTag(inside)}/></clipPath>`
    : "";
  const s =
    styleAttrs(item.style, w, inside) +
    (clip ? ` clip-path="url(#${clip})"` : "");
  // An item's `title` is its first child, an SVG `<title>` (a composite's
  // is its group's, `compositeToSVG`).
  const title =
    item.title !== undefined ? `<title>${esc(item.title)}</title>` : "";
  // A primitive with no children closes itself.
  const close = (tag: string) => (title ? `>${title}</${tag}>` : "/>");
  switch (item.kind) {
    case "rect":
    case "ellipse":
    case "path":
      return `${shapeTag(item)}${s}${close(item.kind)}${clipDef}`;
    case "text": {
      const fs =
        item.fontSize !== undefined ? ` font-size="${item.fontSize}px"` : "";
      const ff =
        item.fontFamily !== undefined
          ? ` font-family="${esc(item.fontFamily)}"`
          : "";
      const fst =
        item.fontStyle !== undefined
          ? ` font-style="${esc(item.fontStyle)}"`
          : "";
      const fw =
        item.fontWeight !== undefined
          ? ` font-weight="${esc(String(item.fontWeight))}"`
          : "";
      const ta =
        item.textAnchor !== undefined
          ? ` text-anchor="${esc(item.textAnchor)}"`
          : "";
      const db =
        item.dominantBaseline !== undefined
          ? ` dominant-baseline="${esc(item.dominantBaseline)}"`
          : "";
      const rot =
        item.rotate !== undefined
          ? ` transform="rotate(${item.rotate} ${item.x} ${item.y})"`
          : "";
      return `<text x="${item.x}" y="${item.y}"${fs}${ff}${fst}${fw}${ta}${db}${rot}${s}>${title}${esc(item.text)}</text>`;
    }
    case "image": {
      const par =
        item.preserveAspectRatio !== undefined
          ? ` preserveAspectRatio="${esc(item.preserveAspectRatio)}"`
          : "";
      return `<image x="${item.x}" y="${item.y}" width="${item.w}" height="${item.h}" href="${esc(item.href)}"${par}${s}${close("image")}`;
    }
    case "group": {
      const t = item.transform;
      const parts: string[] = [];
      if (t.translate)
        parts.push(`translate(${t.translate[0]} ${t.translate[1]})`);
      if (t.scale) parts.push(`scale(${t.scale[0]} ${t.scale[1]})`);
      const tr = parts.length ? ` transform="${parts.join(" ")}"` : "";
      const f = filterAttribute(item.filter, w.defs.filterIds);
      const fa = f !== undefined ? ` filter="${esc(f)}"` : "";
      return `<g${tr}${fa}${s}>${title}${items(item.children, w)}</g>`;
    }
    case "composite":
      return compositeToSVG(item, w);
  }
};

/** `list` as SVG. */
const items = (list: readonly DisplayItem[], w: Writer): string =>
  list.map((item) => itemToSVG(item, w)).join("");

/** Draw a composite item as SVG masks and `mix-blend-mode` (no
 *  `<feImage>`: see `paintSVG.tsx` in gofish-graphics for why, issue #795):
 *  its `compositePlan` (composite.ts), which that backend writes too. */
const compositeToSVG = (item: CompositeItem, writer: Writer): string => {
  const { x, y, w, h } = item.bbox;
  const plan = compositePlan(item, writer.nextId("comp"));
  const defs =
    plan.defs
      .map((d) => `<g id="${d.id}">${items(d.items, writer)}</g>`)
      .join("") +
    plan.masks
      .map((m) => {
        const uses = m.uses
          .map(
            (u) =>
              `<use href="#${u}"${m.invert ? ` filter="brightness(0)"` : ""}/>`
          )
          .join("");
        return m.invert
          ? `<mask id="${m.id}" maskUnits="userSpaceOnUse" maskContentUnits="userSpaceOnUse">` +
              `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#fff"/>${uses}</mask>`
          : `<mask id="${m.id}" maskUnits="userSpaceOnUse" maskContentUnits="userSpaceOnUse" style="mask-type:alpha">${uses}</mask>`;
      })
      .join("");
  const drawn = plan.layers.map((l) => {
    let out = `<use href="#${l.use}"/>`;
    for (const m of [...l.masks].reverse())
      out = `<g mask="url(#${m})">${out}</g>`;
    return l.blendMode !== undefined
      ? `<g style="mix-blend-mode:${esc(l.blendMode)}">${out}</g>`
      : out;
  });
  // Its title is the group's first child, as a primitive's is its element's.
  const title =
    item.title !== undefined ? `<title>${esc(item.title)}</title>` : "";
  return (
    `<g style="isolation:isolate"${item.style?.opacity !== undefined ? ` opacity="${item.style.opacity}"` : ""}>` +
    `${title}<defs>${defs}</defs>${drawn.join("")}</g>`
  );
};

/** Render a display list to a standalone SVG document string. */
export function displayListToSVG(doc: DisplayListDocument): string {
  const { w, h } = doc.viewport;
  const nextId = idMinter(doc);
  const writer: Writer = { defs: documentDefs(doc.items, nextId), nextId };
  const filterDefs = writer.defs.filters.map(([id, f]) => filterDef(id, f));
  const patternDefs = writer.defs.patterns.map(
    ([id, p]) =>
      `<pattern id="${id}"${attrMarkup(patternAttributes(p))}>${items(
        patternContent(p),
        writer
      )}</pattern>`
  );
  const defsInner = filterDefs.join("") + patternDefs.join("");
  const defs = defsInner ? `<defs>${defsInner}</defs>` : "";
  const body = defs + items(doc.items, writer);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`;
}
