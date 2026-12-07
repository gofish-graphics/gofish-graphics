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
  Paint,
  Style,
} from "./schema.js";
import {
  compositePlan,
  filterAttribute,
  LUMINANCE_TO_ALPHA_FILTER,
  usesLuminanceToAlpha,
} from "./composite.js";
import {
  collectPatterns,
  patternAttributes,
  patternContent,
  patternKey,
} from "./pattern.js";

const esc = (s: string): string =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/** The ids of this document's pattern defs, by `patternKey`. Set by
 *  `displayListToSVG`. */
let patternIds = new Map<string, string>();
const paintAttr = (p: Paint): string =>
  typeof p === "string" ? p : `url(#${patternIds.get(patternKey(p))})`;

const styleAttrs = (style: Style | undefined): string => {
  if (!style) return "";
  const parts: string[] = [];
  if (style.fill !== undefined)
    parts.push(`fill="${esc(paintAttr(style.fill))}"`);
  if (style.stroke !== undefined)
    parts.push(`stroke="${esc(paintAttr(style.stroke))}"`);
  if (style.strokeWidth !== undefined)
    parts.push(`stroke-width="${style.strokeWidth}"`);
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

/** `item` as SVG. `filterId` is the id of the document's `luminanceToAlpha`
 *  filter def. */
const itemToSVG = (item: DisplayItem, filterId: string): string => {
  const s = styleAttrs(item.style);
  // An item's `title` is its first child, an SVG `<title>` (a composite's
  // is its group's, `compositeToSVG`).
  const title =
    item.title !== undefined ? `<title>${esc(item.title)}</title>` : "";
  // A primitive with no children closes itself.
  const close = (tag: string) => (title ? `>${title}</${tag}>` : "/>");
  switch (item.kind) {
    case "rect": {
      const r =
        (item.rx !== undefined ? ` rx="${item.rx}"` : "") +
        (item.ry !== undefined ? ` ry="${item.ry}"` : "");
      return `<rect x="${item.x}" y="${item.y}" width="${item.w}" height="${item.h}"${r}${s}${close("rect")}`;
    }
    case "ellipse":
      return `<ellipse cx="${item.cx}" cy="${item.cy}" rx="${item.rx}" ry="${item.ry}"${s}${close("ellipse")}`;
    case "path":
      return `<path d="${esc(item.d)}"${s}${close("path")}`;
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
      const f = filterAttribute(item.filter, filterId);
      const fa = f !== undefined ? ` filter="${esc(f)}"` : "";
      return `<g${tr}${fa}${s}>${title}${item.children.map((c) => itemToSVG(c, filterId)).join("")}</g>`;
    }
    case "composite":
      return compositeToSVG(item, filterId);
  }
};

/** Deterministic id counter for composite defs and the filter def (Math.random is both
 *  unavailable headlessly and non-reproducible). Reset per document by
 *  `displayListToSVG`; the JSX backend uses the same scheme so the two backends
 *  agree on id shape. */
let compositeIdCounter = 0;

/** The `<filter>` def of `LUMINANCE_TO_ALPHA_FILTER`, written once per
 *  document that uses it, under `id`. */
const luminanceToAlphaFilterSVG = (id: string): string => {
  const f = LUMINANCE_TO_ALPHA_FILTER;
  return `<filter id="${id}" color-interpolation-filters="${f.colorInterpolationFilters}"><feColorMatrix type="${f.matrixType}"/></filter>`;
};

/** Draw a composite item as SVG masks and `mix-blend-mode` (no
 *  `<feImage>`: see `paintSVG.tsx` in gofish-graphics for why, issue #795):
 *  its `compositePlan` (composite.ts), which that backend writes too. */
const compositeToSVG = (item: CompositeItem, filterId: string): string => {
  const { x, y, w, h } = item.bbox;
  const plan = compositePlan(item, `gf-comp-${compositeIdCounter++}`);
  const defs =
    plan.defs
      .map(
        (d) =>
          `<g id="${d.id}">${d.items.map((c) => itemToSVG(c, filterId)).join("")}</g>`
      )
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
  compositeIdCounter = 0;
  const { w, h } = doc.viewport;
  const filterId = `gf-luminance-to-alpha-${compositeIdCounter++}`;
  const patterns = collectPatterns(doc.items);
  patternIds = new Map(
    [...patterns.keys()].map((k) => [k, `gf-pattern-${compositeIdCounter++}`])
  );
  const patternDefs = [...patterns].map(([k, p]) => {
    const a = patternAttributes(p);
    const t = a.patternTransform
      ? ` patternTransform="${a.patternTransform}"`
      : "";
    return `<pattern id="${patternIds.get(k)}" patternUnits="userSpaceOnUse" x="${a.x}" y="${a.y}" width="${a.width}" height="${a.height}"${t}>${patternContent(
      p
    )
      .map((i) => itemToSVG(i, filterId))
      .join("")}</pattern>`;
  });
  const defsInner =
    (usesLuminanceToAlpha(doc.items)
      ? luminanceToAlphaFilterSVG(filterId)
      : "") + patternDefs.join("");
  const defs = defsInner ? `<defs>${defsInner}</defs>` : "";
  const body = defs + doc.items.map((i) => itemToSVG(i, filterId)).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`;
}
