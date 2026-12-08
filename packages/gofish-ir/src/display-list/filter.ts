// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Rendering — /internals/core/rendering
// </gofish-wiki>

/**
 * The one place both SVG backends (`render.ts` here, and gofish-graphics'
 * `paintSVG.tsx`) read a display filter's `<filter>` def from, as
 * `pattern.ts` is for pattern paints: its attributes, its primitives as
 * markup, its key, and the `filter` attribute of a group drawn under one.
 */
import type { DisplayFilter, FilterPrimitive } from "./schema.js";
import { FILTER_PRIMITIVE_TAGS } from "./schema.js";
import { attrMarkup, memoKey } from "./markup.js";

/** The `<filter>` attributes of `f`, less its id: its region in the page's
 *  pixels, run in sRGB, as CSS filters are. */
export const filterAttributes = (
  f: DisplayFilter
): Record<string, string | number> => ({
  filterUnits: "userSpaceOnUse",
  x: f.region.x,
  y: f.region.y,
  width: f.region.w,
  height: f.region.h,
  "color-interpolation-filters": "sRGB",
});

const FILTER_TAGS: ReadonlySet<string> = new Set(FILTER_PRIMITIVE_TAGS);

/** A filter's primitives as SVG markup, the inside of its `<filter>`. A
 *  backend that builds elements writes it as the def's inner markup, which
 *  also keeps the primitives out of its templates. An element that is not a
 *  filter primitive (`FILTER_PRIMITIVE_TAGS`) is refused. */
export const filterMarkup = (primitives: readonly FilterPrimitive[]): string =>
  primitives
    .map((p) => {
      if (!FILTER_TAGS.has(p.tag))
        throw new Error(
          `[gofish] not an SVG filter primitive: ${JSON.stringify(p.tag)}`
        );
      const attrs = attrMarkup(p.attrs ?? {});
      const inner = filterMarkup(p.children ?? []);
      return inner
        ? `<${p.tag}${attrs}>${inner}</${p.tag}>`
        : `<${p.tag}${attrs}/>`;
    })
    .join("");

/** `f`'s whole `<filter>` def, under `id`. */
export const filterDef = (id: string, f: DisplayFilter): string =>
  `<filter id="${id}"${attrMarkup(filterAttributes(f))}>${filterMarkup(f.primitives)}</filter>`;

/** A key equal for equal filters, so a document writes each once. */
export const filterKey = memoKey((f: DisplayFilter) => JSON.stringify(f));

/** The SVG `filter` attribute of a group drawn under `filter`: a
 *  reference to its def, whose id `ids` holds by {@link filterKey}. */
export function filterAttribute(
  filter: DisplayFilter | undefined,
  ids: ReadonlyMap<string, string>
): string | undefined {
  if (filter === undefined) return undefined;
  return `url(#${ids.get(filterKey(filter))})`;
}
