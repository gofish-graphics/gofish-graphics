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
  getTableValues,
  keyId,
  keyText,
  levelRanks,
  showLevel,
  showRowKey,
  type ColumnType,
  type ColumnTypes,
} from "./schema";
import {
  addsUp as quantityAddsUp,
  checkSummable,
  quoteList,
  type Quantity,
  type Table,
} from "./measure";
import { circularMean, cycleOf, type Cycle } from "../cycle";
import { diagnostic, fail, type Diagnostic } from "./diagnostics";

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
function tableOf(data: unknown, column: string): Table {
  const table = tableOfData(data);
  if (table === undefined)
    throw new Error(
      `The data declares no keys, so "${column}" combines along none: type ` +
        `it with typed(rows, { keys, values }).`
    );
  if (table.keys.includes(column))
    throw new Error(
      `"${column}" is a key of the data, and a key's entries do not ` +
        `combine: a merge is a value's.`
    );
  return table;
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
        `${quoteList(keys) || "none"}), so "${column}" ` +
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
 *  amounts in a unit (numbers), or levels with an order. A loop
 *  (`Trait.cyclic()`) has no first or last, so it is not. */
function isOrderedKey(type: ColumnType | undefined): boolean {
  if (type === undefined || type.HasCycle !== undefined) return false;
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
  return quantityAddsUp({
    unit: { ...unit, traits: unit.traits ?? known.get(unit.unit)?.traits },
  });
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
 *    are refused, and so are numbers on a loop.
 *  - A written `Merge.sum` needs a unit whose amounts add ({@link addsUp}).
 *    The default is not checked: a value whose unit does not add is never
 *    summable, and a sum of it is refused where it is taken. A value with
 *    `per` is not checked here: its merges are its bottom's, resolved.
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
              `names keys: ${quoteList(keys) || "none"}.`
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
            `${who} is ${how}${at}, and "${key}" ` +
              (types[key]?.HasCycle !== undefined
                ? `is a loop (Trait.cyclic()), which has no first or last. `
                : `has no order. `) +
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
      if ((m.kind === "max" || m.kind === "min") && cycleOf(type) !== undefined)
        throw new Error(
          `${who} is ${how}${at}, but its values are on a loop ` +
            `(Trait.cyclic()), which has no largest or smallest. Use ` +
            `Merge.mean, the mean direction.`
        );
      // Only a written Merge.sum: a value that sums by default along a key
      // and whose unit does not add is simply never summable, which every
      // sum of it says where it is taken (`checkSummable` in measure.ts).
      if (m.kind === "sum" && written && !addsUp(type, known)) {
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
  for (const [column, type] of Object.entries(types)) {
    if (keys.includes(column) || type.HasMerge === undefined) continue;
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
          keyText((rows[at] as Record<string, unknown>)[column]) === keyText(v)
        )
          return;
        const w = (k: number) => written[k] as Record<string, unknown>;
        const rowKey = (k: number) => showRowKey(written[k], keys);
        const agree =
          others.length === 0
            ? "the rows"
            : `rows that agree on ${others.map((o) => keys[o]).join(", ")}`;
        throw new Error(
          `error[merge-not-constant] at typed(rows, { values })\n` +
            `  "${column}" is Merge.constant along ${key}, but ${agree} ` +
            `differ in it: ${rowKey(at)} has ${showLevel(w(at)[column])} and ` +
            `${rowKey(i)} has ${showLevel(w(i)[column])}.\n` +
            `  declared at ${declaredAt({ keys, types }, column, key)}\n` +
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
 * over entries that differ. A mean of entries on a loop, `cycle`, is their
 * mean direction, and `what` names them in its error.
 */
export function combine(
  merge: Merge,
  entries: readonly unknown[],
  weights?: readonly unknown[],
  cycle?: Cycle,
  what = "Merge.mean"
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
    // Math.max and Math.min, one value at a time so a long list is not
    // spread into arguments: each value as a number, and NaN if any is.
    case "max": {
      if (values.length === 0) return undefined;
      let max = -Infinity;
      for (const v of values as number[]) max = Math.max(max, v);
      return max;
    }
    case "min": {
      if (values.length === 0) return undefined;
      let min = Infinity;
      for (const v of values as number[]) min = Math.min(min, v);
      return min;
    }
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
      // Weights that add to 0 weigh nothing, so the mean has no value.
      if (total === 0) return undefined;
      if (cycle !== undefined)
        return circularMean(cycle, values as number[], what, w);
      return (values as number[]).reduce((a, v, k) => a + v * w[k], 0) / total;
    }
  }
}

// ---------------------------------------------------------------------------
// The checks that read the merges, and a mark that draws them.
//
// Every visualization that combines rows reads the same fact, a value's
// Merge along a key: a stack and a tiling need `Merge.sum` along the key
// they divide by ({@link checkDivides}), a sum written by hand needs it
// along each key its rows differ in ({@link checkWrittenSum}), and a mark
// that covers several rows combines them by the column's merges
// ({@link combineRows}). A number whose merge is not declared sums as it
// always has, and the sum records a note ({@link assumedSum}).

/** The table `data` is, when it declares its keys: their names, the names
 *  of the values it declares, and its column types. */
export const tableOfData = (data: unknown): Table | undefined => {
  const keys = getTableKeys(data);
  return keys === undefined
    ? undefined
    : {
        keys,
        values: getTableValues(data) ?? [],
        types: getColumnTypes(data) ?? {},
      };
};

/** Whether `column` is a value `table` declares: one `typed`'s `values`
 *  names (`TABLE_VALUES` in schema.ts), `{}` included. A column typed any
 *  other way, by inference from its values or a host's decode, is
 *  undeclared, in JS and from a host alike. */
export const isDeclaredValue = (
  table: Table | undefined,
  column: string
): boolean =>
  table !== undefined &&
  !table.keys.includes(column) &&
  table.values.includes(column);

/** The keys `table` declares along which `rows` differ: a key whose values
 *  are not all one, compared as every key check compares them
 *  ({@link keyId}: a key of cells by cell). */
export function differingKeys(
  rows: readonly unknown[],
  table: Table
): string[] {
  return table.keys.filter((k) => {
    const id = keyId(table.types, k);
    let first: string | undefined;
    for (const r of rows) {
      if (r == null || typeof r !== "object") continue;
      const t = id((r as Record<string, unknown>)[k]);
      if (first === undefined) first = t;
      else if (t !== first) return true;
    }
    return false;
  });
}

/** A number for a message: at most two decimals, with thousands
 *  separators. */
const num = (v: unknown): string =>
  typeof v === "number"
    ? Number(v.toFixed(2)).toLocaleString("en-US")
    : String(v);

/** The unit of `column`'s values, for a message, with its bottom when it is
 *  a ratio: `items`, `USD per sold`. */
function unitText(table: Table, column: string): string | undefined {
  const type = table.types[column];
  const unit = type?.HasUnit?.unit;
  const per = type?.HasPer?.per;
  if (per === undefined) return unit;
  return unit === undefined ? `per ${per}` : `${unit} per ${per}`;
}

/** `stock: items; along warehouse: Merge.sum; along month:
 *  Merge.none("overlapping")`, or `temp: K; merge: Merge.mean`: a value's
 *  unit and its merges as they resolve. */
function describe(table: Table, column: string): string {
  const unit = unitText(table, column);
  const head = unit === undefined ? column : `${column}: ${unit}`;
  const option = table.types[column]?.HasMerge?.merge;
  if (option !== undefined && isOneMerge(option))
    return `${head}; merge: ${spellMerge(option)}`;
  return [
    head,
    ...table.keys.map(
      (k) => `along ${k}: ${spellMerge(resolve(table.types, column, k))}`
    ),
  ].join("; ");
}

/** Where `column`'s merge along `key` is declared, for a message:
 *  `values.stock.merge.month`, `values.temp.merge`, `values.price.per`,
 *  `values.stock` (the default). */
function declaredAt(
  table: Pick<Table, "keys" | "types">,
  column: string,
  key: string
): string {
  const type = table.types[column];
  if (type?.HasPer !== undefined) return `values.${column}.per`;
  const option = type?.HasMerge?.merge;
  if (option === undefined) return `values.${column}`;
  return isOneMerge(option)
    ? `values.${column}.merge`
    : `values.${column}.merge.${key}`;
}

/** Why `column` does not combine along `key` by a sum, as a clause:
 *  "`stock` does not combine along month: the same items are in more than
 *  one month", "`price` is per sold, so along warehouse it combines by the
 *  mean weighted by sold". */
function whyNotSum(
  table: Table,
  column: string,
  key: string,
  m: Merge
): string {
  const type = table.types[column];
  const per = type?.HasPer?.per;
  if (m.kind === "none") {
    if (per !== undefined)
      return (
        `\`${column}\` is per ${per}, and ${per} does not combine along ` +
        `${key} by a sum or a mean, so \`${column}\` does not combine along it`
      );
    const unit = type?.HasUnit?.unit;
    const reason =
      m.reason === "overlapping"
        ? `: the same ${unit ?? "things"} are in more than one ${key}`
        : m.reason === "holistic"
          ? `: combining its entries needs the raw rows`
          : "";
    return `\`${column}\` does not combine along ${key}${reason}`;
  }
  if (per !== undefined && m.kind === "mean" && m.weight === per)
    return (
      `\`${column}\` is per ${per}, so along ${key} it combines by the ` +
      `mean weighted by ${per}`
    );
  return `\`${column}\` combines along ${key} by ${spellMerge(m)}, not by a sum`;
}

/** The fix that names a fold: keep one cell of `key`, or write one. */
const foldFix = (column: string, key: string): string =>
  `fix: keep one ${key}, or write the fold you mean, such as ` +
  `field("${column}").mean()`;

/** A stack or a tiling, as its messages name it. */
export type Divider = {
  /** What it is, as written: `stack({ by: "month" })`. */
  site: string;
  /** Its verb, `stack`, the verb as a noun, `stacking`, and what it
   *  adds, `lengths`. */
  verb: string;
  doing: string;
  adds: string;
  /** Its `by` column, if it names one. */
  by?: string;
};

/** How each divider's messages name what it does. */
const DIVIDERS = {
  stack: { doing: "stacking", adds: "lengths" },
  tile: { doing: "tiling", adds: "areas" },
} as const;

/** The stack or tiling split by `by`, as its messages name it. */
export const divider = (verb: keyof typeof DIVIDERS, by?: string): Divider => ({
  site: by === undefined ? verb : `${verb}({ by: ${JSON.stringify(by)} })`,
  verb,
  ...DIVIDERS[verb],
  by,
});

/**
 * The rule that a stack or a tiling, which lays its parts end to end and so
 * shows their sum, divides a whole that sums: the values of quantity `q`
 * must combine by `Merge.sum` along its `by` when that is a key of their
 * table, and along every key when it is not, since its parts then combine
 * rows along every key. A refusal is a `cannot-sum` error. A number whose
 * merge is not declared sums as before, and the sum is noted
 * ({@link assumedSum}). Each finding goes to `record`, which throws an
 * error. Values read from no column (a count, a literal) and a key column
 * are not checked.
 */
export function checkDivides(
  q: Quantity,
  divider: Divider,
  record: (d: Diagnostic) => void
): void {
  const column = q.column;
  if (column === undefined || q.undeclared !== undefined) return;
  const table = q.table;
  if (table?.keys.includes(column) === true) return;
  const { site, verb, doing, adds, by } = divider;
  const byKey = by !== undefined && table?.keys.includes(by) === true;
  if (!isDeclaredValue(table, column)) {
    record(assumedSum(q, site, byKey ? [by] : table?.keys));
    return;
  }
  for (const key of byKey ? [by!] : table!.keys) {
    const m = resolve(table!.types, column, key);
    if (m.kind === "sum") continue;
    const of = by === undefined ? "" : ` by ${by}`;
    const why = byKey
      ? `${doing} adds ${adds}, and`
      : `${by === undefined ? "its parts are split by no key" : `${by} is not a key`}, ` +
        `so its parts combine rows along every key, and`;
    record(
      diagnostic("cannot-sum", "error", site, [
        `can't ${verb} \`${column}\`${of}: ${why} ` +
          `${whyNotSum(table!, column, key, m)}.`,
        describe(table!, column),
        `declared at ${declaredAt(table!, column, key)}`,
        foldFix(column, key),
      ])
    );
    return;
  }
}

/** The note that the values of quantity `q`, whose merge is not declared,
 *  were assumed to sum (`assumed-sum`) at `site`, along the keys `along`
 *  when the data declares keys. `computed` is the expression whose step
 *  computed the values from a declared value (`field("stock").map(...)`),
 *  when that, and not the column, is why they are undeclared. */
export function assumedSum(
  q: Quantity,
  site: string,
  along: readonly string[] | undefined,
  computed?: string
): Diagnostic {
  const column = q.column ?? q.name ?? "value";
  const unit = q.unit?.unit;
  const u = unit === undefined ? "..." : JSON.stringify(unit);
  const sums = `${column}: { unit: ${u} }`;
  const key = along?.[0];
  const not =
    key === undefined
      ? ""
      : `, or ${column}: { unit: ${u}, ` +
        `merge: { ${key}: Merge.none("overlapping") } } if not`;
  const keys =
    along !== undefined && along.length > 0 ? along.join(" and ") : "every key";
  if (computed !== undefined)
    return diagnostic("assumed-sum", "note", site, [
      `\`${computed}\` computes new values, so they were assumed to sum ` +
        `along ${keys}.`,
      `fix: write the fold you mean, such as ${computed}.sum()`,
    ]);
  const where =
    q.table === undefined
      ? `the data declares no keys, so \`${column}\` was assumed to sum.`
      : `\`${column}\` is not in values, so it was assumed to sum along ` +
        `${keys}.`;
  return diagnostic("assumed-sum", "note", site, [
    where,
    `fix: declare it${q.table === undefined ? " with typed(rows, { keys, values })" : ""}, ` +
      `as ${sums} if it sums${not}`,
  ]);
}

/**
 * The rule that a sum written by hand (`field(x).sum()`) adds `rows` only
 * along keys their column sums along: along each declared key the rows
 * differ in, the values of quantity `q` must resolve to `Merge.sum`, or the
 * sum is a `cannot-sum` error, which shows what the merge draws instead. A
 * column whose merge is not declared is not checked: the sum is written,
 * so nothing is assumed.
 */
export function checkWrittenSum(
  q: Quantity | undefined,
  rows: readonly unknown[],
  site: string
): void {
  const column = q?.column;
  const table = q?.table;
  if (
    column === undefined ||
    table === undefined ||
    !isDeclaredValue(table, column)
  )
    return;
  for (const key of differingKeys(rows, table)) {
    const m = resolve(table.types, column, key);
    if (m.kind === "sum") continue;
    const present = rows
      .map((r) => (r as Record<string, unknown> | null)?.[column])
      .filter((v) => v != null);
    const total = present.reduce<number>((a, v) => a + (v as number), 0);
    const shown =
      present.length > 1 && present.length <= 4
        ? `: ${present.map(num).join(" + ")} = ${num(total)} is no ${column}`
        : "";
    let fix = foldFix(column, key);
    if (m.kind !== "none")
      try {
        const drawn = combineRows(rows, column, table, site, q)?.value;
        const unit = table.types[column]?.HasUnit?.unit;
        if (typeof drawn === "number")
          fix =
            `fix: name the column alone, "${column}", which draws its ` +
            `merge: ${num(drawn)}${unit === undefined ? "" : ` ${unit}`}`;
      } catch {
        // The merge has no one value over these rows either.
      }
    throw fail("cannot-sum", site, [
      `each mark sums \`${column}\` along ${key}, but ` +
        `${whyNotSum(table, column, key, m)}${shown}.`,
      describe(table, column),
      `declared at ${declaredAt(table, column, key)}`,
      fix,
    ]);
  }
}

/** The order of a key's cells, for `Merge.first` and `Merge.last`: by the
 *  rank of its levels when it has them, else numbers and times ascending,
 *  else text. */
function keyOrder(
  type: ColumnType | undefined
): (a: unknown, b: unknown) => number {
  if (type?.HasLevels !== undefined) {
    const rank = levelRanks(type.HasLevels);
    return (a, b) => (rank.get(a) ?? Infinity) - (rank.get(b) ?? Infinity);
  }
  return (a, b) => {
    const x = a instanceof Date ? a.getTime() : a;
    const y = b instanceof Date ? b.getTime() : b;
    return typeof x === "number" && typeof y === "number"
      ? x - y
      : String(x).localeCompare(String(y));
  };
}

/**
 * The one value a mark that covers `rows` draws for the value `column` of
 * `table`: the rows combined by the column's merges. The declared keys the
 * rows differ in ({@link differingKeys}) say what is combined:
 *
 *  - none (one row, or rows that agree on every key): undefined, and the
 *    channel folds the rows as it always has. Otherwise `{ value }`, the
 *    value undefined when the merge has none (no entries but missing), and
 *    how many entries a sum added in it (`summed`, 1 when no merge sums);
 *  - one key: the column's Merge along it ({@link combine});
 *  - two or more: only when along each of them the column sums, or is a
 *    `per` ratio that combines by the mean weighted by its bottom. Those
 *    give one answer in any order, so the rows are combined one key at a
 *    time, the bottom along with them. Any other mix is a `merge-order`
 *    error.
 *
 * `Merge.none` along a key the rows differ in is a `cannot-combine` error.
 * A sum checks that the values of quantity `q` add (`checkSummable`, which
 * names the channel, `where`). `site` names the mark in the messages.
 */
export function combineRows(
  rows: readonly unknown[],
  column: string,
  table: Table,
  site: string,
  q?: Quantity,
  where = site
): { value: unknown; summed: number } | undefined {
  const along = differingKeys(rows, table);
  if (along.length === 0) return undefined;
  const merges = along.map((k) => resolve(table.types, column, k));
  const per = table.types[column]?.HasPer?.per;
  along.forEach((key, i) => {
    const m = merges[i];
    if (m.kind === "none")
      throw fail("cannot-combine", site, [
        `each mark combines \`${column}\` along ${key}, but ` +
          `${whyNotSum(table, column, key, m)}.`,
        describe(table, column),
        `declared at ${declaredAt(table, column, key)}`,
        foldFix(column, key),
      ]);
    if (m.kind === "sum") checkSummable(q, where);
  });
  const inAnyOrder = (m: Merge) =>
    m.kind === "sum" ||
    (per !== undefined && m.kind === "mean" && m.weight === per);
  if (along.length > 1 && !merges.every(inAnyOrder))
    throw fail("merge-order", site, [
      `each mark combines \`${column}\` along ${along.join(" and along ")}, ` +
        `and the answer depends on which comes first.`,
      describe(table, column),
      `fix: split by ${along.join(" or by ")} in the flow, so each mark ` +
        `combines along one key, or write one fold over all the rows, such ` +
        `as field("${column}").mean()`,
    ]);
  // The weight each step reads: a mean's weight, which for a ratio is its
  // bottom. Several keys combine only sums and that one weighted mean.
  const weight = merges.find(
    (m): m is Extract<Merge, { kind: "mean" }> => m.kind === "mean"
  )?.weight;
  type Cell = { row: Record<string, unknown>; v: unknown; w: unknown };
  let cells: Cell[] = rows.flatMap((r) => {
    if (r == null || typeof r !== "object") return [];
    const row = r as Record<string, unknown>;
    return [{ row, v: row[column], w: weight && row[weight] }];
  });
  const present = cells.filter((c) => c.v != null).length;
  along.forEach((key, i) => {
    const rest = along.slice(i + 1);
    const restIds = rest.map((k) => keyId(table.types, k));
    const order = keyOrder(table.types[key]);
    // The bottom combines along the key by its own merge.
    const weightMerge =
      weight === undefined || rest.length === 0
        ? undefined
        : resolve(table.types, weight, key);
    const groups = Map.groupBy(cells, (c) =>
      rest.map((k, j) => restIds[j](c.row[k])).join("\u001f")
    );
    cells = [...groups.values()].map((g) => {
      const sorted = g.sort((a, b) => order(a.row[key], b.row[key]));
      const ws = sorted.map((c) => c.w);
      return {
        row: sorted[0].row,
        v: combine(
          merges[i],
          sorted.map((c) => c.v),
          ws,
          cycleOf(table.types[column]),
          `the column "${column}"`
        ),
        w: weightMerge === undefined ? undefined : combine(weightMerge, ws),
      };
    });
  });
  return {
    value: cells[0]?.v,
    summed: merges.some((m) => m.kind === "sum") ? present : 1,
  };
}
