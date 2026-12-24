// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Underlying Space — /internals/core/underlying-space
// </gofish-wiki>

/**
 * A tag that data arrays carry: `tag.get(data)` is the value `data` has, set
 * with `tag.set(data, value)`. It is kept beside the array, not on it, so a
 * frozen list (rowTable.ts) can have one and no copy of an array takes its
 * tags along. The column types (schema.ts) and a group's cell (groupCell.ts)
 * are tags. Two copies of GoFish in one page share the tags of a `name`.
 */
export const arrayTag = <V>(name: string): WeakMap<object, V> =>
  ((globalThis as any)[Symbol.for(name)] ??= new WeakMap());
