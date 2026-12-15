// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Underlying Space — /internals/core/underlying-space
// </gofish-wiki>

/**
 * Merges (#984): how a value column's entries from two cells of a key
 * combine. A value of `typed` data says it with `merge`, one Merge for every
 * key or a record of them by key name, or with `per`, the column that is its
 * bottom. Its column type holds them as written, under `HasMerge` and
 * `HasPer` (schema.ts), and they ride the wire there.
 *
 * This module holds what reads them:
 *
 *  - {@link checkMergeOption}: the shape of one value's `merge`, where its
 *    entry is read (`columnTypeOf` in schema.ts).
 *  - {@link checkTableMerges}: the rules that need the whole table, where
 *    `typed` writes the types: names, `per` chains, orders, sums.
 *  - {@link checkConstantMerges}: `Merge.constant` against the rows, where
 *    `applySchema` checks the keys are unique.
 *  - {@link mergeAlong}, {@link mergesAlongKeys}: the Merge a value combines
 *    by along a key, after the default and `per` are resolved.
 *  - {@link combine}: a fold of entries by a resolved Merge.
 *
 * Every key has size 1 in this first pass, so a bare `Merge.mean` is the
 * plain mean.
 */
import { Frontend } from "gofish-ir";
import type { Merge } from "../families/merge";
import { isCycleStep } from "./cells";
import { withKindValues } from "./strategyKind";
import {
  getColumnTypes,
  getTableKeys,
  type ColumnType,
  type ColumnTypes,
} from "./schema";

/** What a value's `merge` option holds: one Merge for every key, or a record
 *  of them by key name. */
export type MergeOption = Merge | Readonly<Record<string, Merge>>;

/** Whether `option` is one Merge, not a record of them by key name. A Merge
 *  has a `kind` that is text; a record whose key is named "kind" holds a
 *  Merge there. */
export const isOneMerge = (option: MergeOption): option is Merge =>
  typeof (option as { kind?: unknown }).kind === "string";

/** How a Merge is written, for a message: `Merge.none("overlapping")`,
 *  `Merge.mean({ weight: "sold" })`. */
export function spellMerge(m: Merge): string {
  if (m.kind === "none" && m.reason !== undefined)
    return `Merge.none(${JSON.stringify(m.reason)})`;
  if (m.kind === "mean" && m.weight !== undefined)
    return `Merge.mean({ weight: ${JSON.stringify(m.weight)} })`;
  return `Merge.${m.kind}`;
}

/**
 * The `merge` of the value `column` as it is written, its bare kinds
 * replaced by their values (`Merge.max` is `Merge.max()`), checked to be one
 * Merge or a record of them by key name. Each Merge is checked against the
 * family's table (`Frontend.checkStrategy`).
 */
export function checkMergeOption(column: string, given: unknown): MergeOption {
  const who = `typed: column "${column}"`;
  const option = withKindValues(given);
  if (!Frontend.isPlainObject(option))
    throw new Error(
      `${who} has the merge ${String(option)}. A value's merge is one Merge ` +
        `for every key, merge: Merge.max, or a record of them by key name, ` +
        `merge: { month: Merge.none("overlapping") }.`
    );
  if (isOneMerge(option as MergeOption)) {
    Frontend.checkStrategy("Merge", option, `${who}: merge`);
    return option as Merge;
  }
  for (const [key, m] of Object.entries(option))
    Frontend.checkStrategy("Merge", m, `${who}: merge.${key}`);
  return option as Record<string, Merge>;
}

/** The Merge `type` declares along `key`, `per` aside: its one Merge, the
 *  record's entry for the key, or the default, `Merge.sum`. */
function declared(type: ColumnType | undefined, key: string): Merge {
  const option = type?.HasMerge?.merge;
  if (option === undefined) return { kind: "sum" };
  if (isOneMerge(option)) return option;
  return option[key] ?? { kind: "sum" };
}

/**
 * The Merge the value `column` combines by along `key` in a table of
 * `types` and keys `keys`. A value with `per` follows its bottom, key by
 * key: where the bottom combines by `Merge.sum` or a bare `Merge.mean`, the
 * value combines by `Merge.mean({ weight: bottom })`; where the bottom is
 * `Merge.constant`, by `Merge.sum`; otherwise by `Merge.none`. Any other
 * value combines by its declared Merge ({@link declared}).
 */
function resolve(
  types: ColumnTypes,
  column: string,
  key: string,
  seen: readonly string[] = []
): Merge {
  const bottom = types[column]?.HasPer?.per;
  if (bottom === undefined) return declared(types[column], key);
  if (seen.includes(bottom)) throw perLoop([...seen, column, bottom]);
  const b = resolve(types, bottom, key, [...seen, column]);
  if (b.kind === "sum" || (b.kind === "mean" && b.weight === undefined))
    return { kind: "mean", weight: bottom };
  if (b.kind === "constant") return { kind: "sum" };
  return { kind: "none" };
}

/** The loud error for a `per` chain that loops: `chain` runs from the first
 *  column to the one it comes back to. */
const perLoop = (chain: readonly string[]): Error =>
  new Error(
    `typed: the per of ${chain
      .slice(0, -1)
      .map((c, i) => `"${c}" names "${chain[i + 1]}"`)
      .join(", and the per of ")}, which loops. A ratio's bottom is ` +
      `another column, and its bottom's bottom never comes back to it.`
  );

/** The types and key names a typed data array carries, for the resolver. */
function tableOf(
  data: unknown,
  column: string
): { types: ColumnTypes; keys: readonly string[] } {
  const keys = getTableKeys(data);
  if (keys === undefined)
    throw new Error(
      `The data declares no keys, so "${column}" combines along none: type ` +
        `it with typed(rows, { keys, values }).`
    );
  if (keys.includes(column))
    throw new Error(
      `"${column}" is a key of the data, and a key's entries do not ` +
        `combine: a merge is a value's.`
    );
  return { types: getColumnTypes(data) ?? {}, keys };
}

/**
 * The Merge the value `column` of typed `data` combines by along the key
 * `key`: the one it declares (`merge`), or the default `Merge.sum`, or what
 * its `per` gives ({@link resolve}). The data must declare its keys, `key`
 * must be one of them, and `column` must not be one.
 */
export function mergeAlong(data: unknown, column: string, key: string): Merge {
  const { types, keys } = tableOf(data, column);
  if (!keys.includes(key))
    throw new Error(
      `"${key}" is not a key of the data (its keys are ` +
        `${keys.map((k) => `"${k}"`).join(", ") || "none"}), so "${column}" ` +
        `does not combine along it.`
    );
  return resolve(types, column, key);
}

/** The Merge the value `column` of typed `data` combines by along each of
 *  the data's keys ({@link mergeAlong}), keyed by key name. */
export function mergesAlongKeys(
  data: unknown,
  column: string
): Record<string, Merge> {
  const { types, keys } = tableOf(data, column);
  return Object.fromEntries(keys.map((k) => [k, resolve(types, column, k)]));
}

/** Whether the key `type` is ordered, which `Merge.first` and `Merge.last`
 *  need: cells of a cutting of a line (not the parts of a cycle), a time,
 *  amounts in a unit (numbers), or levels with an order. */
function isOrderedKey(type: ColumnType | undefined): boolean {
  if (type === undefined) return false;
  if (type.HasCells !== undefined) return !isCycleStep(type.HasCells.bin);
  if (type.HasLevels !== undefined) return type.HasOrder !== undefined;
  return type.HasUnit !== undefined;
}

/**
 * Whether the entries of the value `type` add up, which `Merge.sum` needs.
 * The rule is the one every sum reads (`addsUp` in measure.ts): its unit has
 * `CanSum` (`Trait.summable()`), or it has no unit, or what its unit can do
 * is unknown (a unit's name alone). `known` are the unit traits the table's
 * own definitions give each unit name, so a name alone beside a definition
 * of the same name reads the definition's.
 */
function addsUp(
  type: ColumnType | undefined,
  known: ReadonlyMap<string, ColumnType["HasUnit"]>
): boolean {
  const unit = type?.HasUnit;
  if (unit === undefined) return true;
  const traits = unit.traits ?? known.get(unit.unit)?.traits;
  return traits === undefined || traits.CanSum !== undefined;
}

/**
 * The rules on a table's merges that need the whole table, run where
 * `typed` writes its types: `types` are every column's, `keys` the key
 * columns (undefined when the keys are not declared), and `holds` says
 * whether the rows hold a column. Loud errors name the column and the rule:
 *
 *  - A key takes no `merge` and no `per`: they say how a value combines.
 *  - A value with `per` takes no `merge`; `per` names a value column, and
 *    a chain of `per` never loops.
 *  - A record of merges names keys, so it needs `keys`; a `weight` names a
 *    value column.
 *  - `Merge.first` and `Merge.last` need an ordered key
 *    ({@link isOrderedKey}); with one Merge and no keys declared there is
 *    no key yet to check.
 *  - `Merge.max` and `Merge.min` need ordered values: levels with no order
 *    are refused.
 *  - `Merge.sum`, written or the default along a declared key, needs a unit
 *    whose amounts add ({@link addsUp}). A value with `per` is not checked
 *    here: its merges are its bottom's, resolved.
 *
 * TODO(Unit.per): the unit rule, that the column `per` names is in the
 * bottom of a ratio unit, waits for `Unit.per`, which does not exist yet.
 */
export function checkTableMerges(
  types: ColumnTypes,
  keys: readonly string[] | undefined,
  holds: (column: string) => boolean
): void {
  const isKey = new Set(keys);
  const known = new Map<string, ColumnType["HasUnit"]>();
  for (const t of Object.values(types))
    if (t.HasUnit?.traits !== undefined && !known.has(t.HasUnit.unit))
      known.set(t.HasUnit.unit, t.HasUnit);
  // A value column of the table: typed and not a key, or held by the rows.
  const valueCheck = (who: string, what: string, name: string): void => {
    if (isKey.has(name))
      throw new Error(
        `${who} has ${what} "${name}", which is a key. ${what} names a ` +
          `value column of the table.`
      );
    if (!(name in types) && !holds(name))
      throw new Error(
        `${who} has ${what} "${name}", which is not a column of the table.`
      );
  };
  for (const [column, type] of Object.entries(types)) {
    const who = `typed: column "${column}"`;
    if (isKey.has(column)) {
      if (type.HasMerge !== undefined || type.HasPer !== undefined)
        throw new Error(
          `${who} is a key, and has ${type.HasPer !== undefined ? "per" : "merge"}. ` +
            `A key picks out a row; merge and per say how a value combines ` +
            `along the keys.`
        );
      continue;
    }
    const per = type.HasPer?.per;
    if (per !== undefined) {
      if (type.HasMerge !== undefined)
        throw new Error(
          `${who} has both per and merge. A value with per combines as its ` +
            `bottom, "${per}", does, key by key, so it takes no merge.`
        );
      valueCheck(who, "per", per);
      // A chain of `per` that comes back to a column throws.
      const chain = [column];
      for (
        let c: string | undefined = per;
        c !== undefined;
        c = types[c]?.HasPer?.per
      ) {
        if (chain.includes(c)) throw perLoop([...chain, c]);
        chain.push(c);
      }
      continue;
    }
    const option = type.HasMerge?.merge;
    if (option !== undefined && !isOneMerge(option)) {
      if (keys === undefined)
        throw new Error(
          `${who} has merges by key (${Object.keys(option).join(", ")}), but ` +
            `the table declares no keys. Declare them: typed(rows, { keys: ` +
            `{ ${Object.keys(option)
              .map((k) => `${k}: {}`)
              .join(", ")} }, values }).`
        );
      for (const key of Object.keys(option))
        if (!isKey.has(key))
          throw new Error(
            `${who} has a merge along "${key}", which is not a key. merge ` +
              `names keys: ${keys.map((k) => `"${k}"`).join(", ") || "none"}.`
          );
    }
    // Each Merge with the key it holds along: every declared key, or, with
    // one Merge and no keys declared, no key yet.
    const along: [Merge, string | undefined, boolean][] =
      keys === undefined
        ? option !== undefined && isOneMerge(option)
          ? [[option, undefined, true]]
          : []
        : keys.map((k) => [
            declared(type, k),
            k,
            option !== undefined &&
              (isOneMerge(option) || option[k] !== undefined),
          ]);
    for (const [m, key, written] of along) {
      const at = key === undefined ? "" : ` along "${key}"`;
      const how = written ? spellMerge(m) : `${spellMerge(m)}, the default`;
      if (m.kind === "mean" && m.weight !== undefined) {
        if (m.weight === column)
          throw new Error(
            `${who} is ${how}${at}: a column is not its own weight.`
          );
        valueCheck(who, "the weight", m.weight);
      }
      if ((m.kind === "first" || m.kind === "last") && key !== undefined)
        if (!isOrderedKey(types[key]))
          throw new Error(
            `${who} is ${how}${at}, and "${key}" has no order. ` +
              `Merge.first and Merge.last need an ordered key: a Cell of a ` +
              `cutting of a line, such as Cell([Calendar.year, ` +
              `Calendar.month]), a time, amounts in a unit, or levels with ` +
              `Trait.ordered().`
          );
      if (
        (m.kind === "max" || m.kind === "min") &&
        type.HasLevels !== undefined &&
        type.HasOrder === undefined
      )
        throw new Error(
          `${who} is ${how}${at}, but its levels have no order. Merge.max ` +
            `and Merge.min need ordered values: numbers, or levels with ` +
            `Trait.ordered().`
        );
      if (m.kind === "sum" && !addsUp(type, known)) {
        const unit = type.HasUnit!.unit;
        throw new Error(
          `${who} is ${how}${at}, but its unit "${unit}" does not add up: ` +
            `it has no Trait.summable(). Declare how it combines` +
            `${key === undefined ? "" : ` along ${key}`}, e.g. merge: ` +
            `${key === undefined ? "Merge.mean" : `{ ${key}: Merge.mean }`}, ` +
            `or, if its amounts add up, define the unit with ` +
            `Unit("${unit}", { traits: [Trait.summable()] }).`
        );
      }
    }
  }
}

/**
 * The rule that a value merged by `Merge.constant` along a key is constant
 * along it in the rows: rows that agree on every other key agree on the
 * value. A missing value says nothing. Runs where `applySchema` checks the
 * keys are unique, with the same key ids (`idOf`, by key: a key of cells
 * compares cells), on the rows as converted (`rows`) and as written
 * (`written`, which the message quotes). A loud `merge-not-constant` error
 * names a pair of rows that disagree.
 */
export function checkConstantMerges(
  rows: readonly unknown[],
  written: readonly unknown[],
  keys: readonly string[],
  types: ColumnTypes,
  idOf: readonly ((v: unknown) => string)[]
): void {
  const valueText = (v: unknown): string => `${typeof v}:${String(v)}`;
  const show = (v: unknown): string =>
    typeof v === "string" ? JSON.stringify(v) : String(v);
  for (const [column, type] of Object.entries(types)) {
    if (keys.includes(column) || type.HasMerge === undefined) continue;
    const option = type.HasMerge.merge;
    keys.forEach((key, j) => {
      if (declared(type, key).kind !== "constant") return;
      const others = keys.flatMap((_, i) => (i === j ? [] : [i]));
      const seen = new Map<string, number>();
      rows.forEach((r, i) => {
        if (r == null || typeof r !== "object") return;
        const row = r as Record<string, unknown>;
        const v = row[column];
        if (v == null) return;
        const id = others.map((o) => idOf[o](row[keys[o]])).join("\u001f");
        const at = seen.get(id);
        if (at === undefined) return void seen.set(id, i);
        if (
          valueText((rows[at] as Record<string, unknown>)[column]) ===
          valueText(v)
        )
          return;
        const w = (k: number) => written[k] as Record<string, unknown>;
        const rowKey = (k: number) => {
          const parts = keys.map((c) => show(w(k)[c]));
          return parts.length === 1 ? parts[0] : `(${parts.join(", ")})`;
        };
        const agree =
          others.length === 0
            ? "the rows"
            : `rows that agree on ${others.map((o) => keys[o]).join(", ")}`;
        throw new Error(
          `error[merge-not-constant] at typed(rows, { values })\n` +
            `  "${column}" is Merge.constant along ${key}, but ${agree} ` +
            `differ in it: ${rowKey(at)} has ${show(w(at)[column])} and ` +
            `${rowKey(i)} has ${show(w(i)[column])}.\n` +
            `  declared at values.${column}.merge` +
            `${isOneMerge(option) ? "" : `.${key}`}\n` +
            `  fix: correct the rows, or declare how "${column}" combines ` +
            `along ${key} with another Merge`
        );
      });
    });
  }
}

/**
 * The fold of a value's entries from several cells of a key by the
 * resolved Merge `merge` ({@link mergeAlong}). `entries` are in the key's
 * order, for `Merge.first` and `Merge.last`, and `weights`, for a mean with
 * a `weight`, are the weight column's entries from the same cells. A
 * missing entry (null, undefined), or one whose weight is missing, is left
 * out. With no entries left, a sum is 0 and every other Merge gives
 * undefined. Entries are numbers, but for `first`, `last` and `constant`,
 * which take any value. `Merge.none` throws, and so does `Merge.constant`
 * over entries that differ.
 */
export function combine(
  merge: Merge,
  entries: readonly unknown[],
  weights?: readonly unknown[]
): unknown {
  const weighted = merge.kind === "mean" && merge.weight !== undefined;
  if (weighted && (weights === undefined || weights.length !== entries.length))
    throw new Error(
      `${spellMerge(merge)} needs the weight's entries from the same cells: ` +
        `${entries.length} entries, ${weights?.length ?? "no"} weights.`
    );
  const at = entries.flatMap((v, i) =>
    v == null || (weighted && weights![i] == null) ? [] : [i]
  );
  const values = at.map((i) => entries[i]);
  switch (merge.kind) {
    case "none":
      throw new Error(
        `Merge.none: these entries do not combine` +
          (merge.reason === "overlapping"
            ? `: the same things are in more than one cell.`
            : merge.reason === "holistic"
              ? `: combining them needs the raw rows.`
              : `.`)
      );
    case "sum":
      return (values as number[]).reduce((a, b) => a + b, 0);
    case "max":
      return values.length === 0
        ? undefined
        : Math.max(...(values as number[]));
    case "min":
      return values.length === 0
        ? undefined
        : Math.min(...(values as number[]));
    case "first":
      return values[0];
    case "last":
      return values[values.length - 1];
    case "constant": {
      const [v, ...rest] = values;
      if (rest.some((w) => w !== v))
        throw new Error(
          `Merge.constant: the entries differ (${values.map(String).join(", ")}), ` +
            `so they have no one value.`
        );
      return v;
    }
    case "mean": {
      if (values.length === 0) return undefined;
      const w = weighted
        ? at.map((i) => weights![i] as number)
        : values.map(() => 1);
      const total = w.reduce((a, b) => a + b, 0);
      return (values as number[]).reduce((a, v, k) => a + v * w[k], 0) / total;
    }
  }
}
