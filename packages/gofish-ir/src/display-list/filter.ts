// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Rendering — /internals/core/rendering
// </gofish-wiki>

/**
 * The one place both SVG backends (`render.ts` here, and gofish-graphics'
 * `paintSVG.tsx`) read an `svg` display filter's `<filter>` def from, as
 * `pattern.ts` is for pattern paints: its attributes, its primitives as
 * markup, which filters a document uses, and the `filter` attribute of a
 * group drawn under one.
 */
import type { DisplayFilter, DisplayItem, FilterPrimitive } from "./schema.js";
import { isPatternPaint } from "./schema.js";

/** An `svg` {@link DisplayFilter}. */
export type SvgFilter = Extract<DisplayFilter, { kind: "svg" }>;

/** The `<filter>` attributes of `f`, less its id: its region in the page's
 *  pixels, run in sRGB, as CSS filters are. */
export const filterAttributes = (
  f: SvgFilter
): Record<string, string | number> => ({
  filterUnits: "userSpaceOnUse",
  x: f.region.x,
  y: f.region.y,
  width: f.region.w,
  height: f.region.h,
  "color-interpolation-filters": "sRGB",
});

const esc = (s: string): string =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/** A filter's primitives as SVG markup, the inside of its `<filter>`. A
 *  backend that builds elements writes it as the def's inner markup, which
 *  also keeps primitives a JSX template does not know (`feDropShadow`)
 *  out of its template. */
export const filterMarkup = (primitives: readonly FilterPrimitive[]): string =>
  primitives
    .map((p) => {
      const attrs = Object.entries(p.attrs ?? {})
        .map(([k, v]) => ` ${k}="${esc(String(v))}"`)
        .join("");
      const inner = filterMarkup(p.children ?? []);
      return inner
        ? `<${p.tag}${attrs}>${inner}</${p.tag}>`
        : `<${p.tag}${attrs}/>`;
    })
    .join("");

/** A key equal for equal filters, so a document writes each once. */
export const filterKey = (f: SvgFilter): string => JSON.stringify(f);

/** Every `svg` filter in `items`, nested ones (in groups, composites and
 *  pattern units) included, each once by {@link filterKey}. */
export function collectFilters(
  items: readonly DisplayItem[],
  out: Map<string, SvgFilter> = new Map()
): Map<string, SvgFilter> {
  for (const item of items) {
    for (const p of [item.style?.fill, item.style?.stroke])
      if (isPatternPaint(p)) collectFilters(p.unit, out);
    if (item.kind === "group") {
      const f = item.filter;
      if (f?.kind === "svg" && !out.has(filterKey(f))) out.set(filterKey(f), f);
      collectFilters(item.children, out);
    }
    if (item.kind === "composite") {
      for (const o of item.operands) {
        collectFilters(o.paint, out);
        if (o.shape) collectFilters(o.shape, out);
      }
      if (item.fill) collectFilters(item.fill, out);
    }
  }
  return out;
}

/** The SVG `filter` attribute of a group drawn under `filter`: a `css`
 *  filter's value, or a reference to an `svg` filter's def, whose id `ids`
 *  holds by {@link filterKey}. */
export function filterAttribute(
  filter: DisplayFilter | undefined,
  ids: ReadonlyMap<string, string>
): string | undefined {
  if (filter === undefined) return undefined;
  if (filter.kind === "css") return filter.value;
  return `url(#${ids.get(filterKey(filter))})`;
}
