// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Rendering — /internals/core/rendering
// </gofish-wiki>

/**
 * The defs a document writes, for both SVG backends (`render.ts` here, and
 * gofish-graphics' `paintSVG.tsx`): each distinct `svg` filter, then each
 * distinct pattern paint, under the id the backend mints for it.
 */
import type { DisplayItem, PatternPaint } from "./schema.js";
import { walkItems } from "./schema.js";
import { filterKey, type SvgFilter } from "./filter.js";
import { patternKey } from "./pattern.js";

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

/** The defs `items` need, each under `nextId(kind)`, filters first. One
 *  walk finds both, in first-use order, a pattern's unit before the
 *  pattern; `nextId` is called only when there is a def to name. */
export function documentDefs(
  items: readonly DisplayItem[],
  nextId: (kind: "filter" | "pattern") => string
): DocumentDefs {
  const filters = new Map<string, SvgFilter>();
  const patterns = new Map<string, PatternPaint>();
  walkItems(items, {
    pattern(p, walkUnit) {
      const key = patternKey(p);
      if (patterns.has(key)) return;
      walkUnit();
      patterns.set(key, p);
    },
    item(item) {
      if (item.kind === "group" && item.filter?.kind === "svg")
        filters.set(filterKey(item.filter), item.filter);
    },
  });
  const withIds = <T>(found: Map<string, T>, kind: "filter" | "pattern") => {
    const ids = new Map<string, string>();
    const defs: [string, T][] = [];
    for (const [key, value] of found) {
      const id = nextId(kind);
      ids.set(key, id);
      defs.push([id, value]);
    }
    return { ids, defs };
  };
  const f = withIds(filters, "filter");
  const p = withIds(patterns, "pattern");
  return {
    filters: f.defs,
    patterns: p.defs,
    filterIds: f.ids,
    patternIds: p.ids,
  };
}
