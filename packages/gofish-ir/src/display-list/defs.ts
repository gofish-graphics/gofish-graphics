// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Rendering — /internals/core/rendering
// </gofish-wiki>

/**
 * The defs a document writes, for both SVG backends (`render.ts` here, and
 * gofish-graphics' `paintSVG.tsx`): each distinct `svg` filter, then each
 * distinct pattern paint, under the id the backend mints for it.
 */
import type { DisplayItem, PatternPaint } from "./schema.js";
import { collectFilters, type SvgFilter } from "./filter.js";
import { collectPatterns } from "./pattern.js";

export type DocumentDefs = {
  /** Each filter's def id and the filter, in the order they are written. */
  filters: [id: string, filter: SvgFilter][];
  /** Each pattern's def id and the pattern; one used inside another's unit
   *  comes first. */
  patterns: [id: string, pattern: PatternPaint][];
  /** Def ids by `filterKey`, for `filterAttribute`. */
  filterIds: Map<string, string>;
  /** Def ids by `patternKey`. */
  patternIds: Map<string, string>;
};

/** The defs `items` need, each under `nextId(kind)`, filters first. */
export function documentDefs(
  items: readonly DisplayItem[],
  nextId: (kind: "filter" | "pattern") => string
): DocumentDefs {
  const withIds = <T>(found: Map<string, T>, kind: "filter" | "pattern") => {
    const ids = new Map([...found.keys()].map((k) => [k, nextId(kind)]));
    const defs = [...found].map(([k, v]) => [ids.get(k)!, v] as [string, T]);
    return { ids, defs };
  };
  const f = withIds(collectFilters(items), "filter");
  const p = withIds(collectPatterns(items), "pattern");
  return {
    filters: f.defs,
    patterns: p.defs,
    filterIds: f.ids,
    patternIds: p.ids,
  };
}
