// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Underlying Space — /internals/core/underlying-space
// </gofish-wiki>

/**
 * Columns behind a list of rows.
 *
 * Every operator and mark is handed its data as a list of rows, and most of
 * them read one or two columns of it: a split reads its key, a channel the
 * column it draws. A {@link Table} keeps the columns that are read, each as
 * one array, read once per render however many groups there are. A group is
 * then the numbers of its rows in the table, in the order of the data, and
 * folding a channel over it reads the column at those numbers.
 *
 * It changes how a list is read, never what is in it:
 *
 *  - A group is still a list of the same row objects. The table rides beside
 *    it ({@link viewOf}), and a list that has none is read row by row. Each
 *    reader here ({@link valuesOf}, {@link readerOf}, {@link groupCodes},
 *    ...) takes any list and gives the same answer either way, so its caller
 *    has one path.
 *  - Data that arrives as columns (an Arrow table, ./arrow.ts) has no row
 *    objects. Its lists make them the first time an item is read, so a
 *    function that is handed one sees ordinary rows, and a chart with no
 *    function never makes any. A function that is handed one row at a time
 *    is given it by {@link rowObjectsOf}, and the list stays columns: such a
 *    function must not change the row, since its columns are not read again.
 *
 * `applySchema` (schema.ts) makes a table where data enters a chart or comes
 * out of a `derive`. It lasts one render, or, in a live chart, as long as its
 * re-runs have the same data (`interaction/steps.ts`): rows are not to be
 * changed in place while a chart shows them.
 */
import once from "lodash/once";

/** A column of numbers. A missing value has its place marked in `missing`
 *  (1 for null, 2 for undefined, 0 for none), so it is never confused with
 *  NaN. */
export type NumberColumn = {
  readonly kind: "number";
  readonly values: Float64Array;
  readonly missing?: Uint8Array;
};

/** A column of text or booleans: `codes[i]` is the place of row `i`'s value
 *  in `keys`, the distinct values in order of first appearance (null and
 *  undefined among them, when the column has them). */
type KeyColumn = {
  kind: "keys";
  codes: Uint32Array;
  keys: readonly unknown[];
};

/** A column whose values are one of a kind, so it can be read without its
 *  rows. */
export type Column = NumberColumn | KeyColumn;

/** A column of anything else (records, lists, values of several kinds), given
 *  with its table. A split or a fold reads such values off the rows. */
type ValueColumn = { kind: "values"; values: readonly unknown[] };

/** Any column a table is given ({@link ColumnTable}). */
export type AnyColumn = Column | ValueColumn;

const absent = (mark: number): null | undefined =>
  mark === 1 ? null : undefined;

/** Whether a {@link KeyColumn} can hold `v`: text, a boolean, or a missing
 *  value. */
export const isKey = (v: unknown): boolean =>
  typeof v === "string" || typeof v === "boolean" || v == null;

/** `values` (an item per row, read with `at`) as a column, or undefined when
 *  they are not all numbers, or all text and booleans, missing ones aside. */
function readColumn(
  length: number,
  at: (i: number) => unknown
): Column | undefined {
  let i = 0;
  while (i < length && at(i) == null) i++;
  // All missing: a column of numbers with none in it.
  if (i === length || typeof at(i) === "number") {
    const values = new Float64Array(length);
    let missing: Uint8Array | undefined;
    for (let j = 0; j < length; j++) {
      const v = at(j);
      if (typeof v === "number") values[j] = v;
      else if (v == null)
        (missing ??= new Uint8Array(length))[j] = v === null ? 1 : 2;
      else return undefined;
    }
    return { kind: "number", values, missing };
  }
  const codes = new Uint32Array(length);
  const keys: unknown[] = [];
  const codeOf = new Map<unknown, number>();
  for (let j = 0; j < length; j++) {
    const v = at(j);
    if (!isKey(v)) return undefined;
    let code = codeOf.get(v);
    if (code === undefined) {
      codeOf.set(v, (code = keys.length));
      keys.push(v);
    }
    codes[j] = code;
  }
  return { kind: "keys", codes, keys };
}

/** Any values (an item per row, read with `at`) as a column: what
 *  {@link readColumn} makes of them, else the values as they are. */
export const columnOf = (
  length: number,
  at: (i: number) => unknown
): AnyColumn =>
  readColumn(length, at) ?? {
    kind: "values",
    values: Array.from({ length }, (_, i) => at(i)),
  };

const valueIn = (c: AnyColumn, i: number): unknown =>
  c.kind === "values"
    ? c.values[i]
    : c.kind === "keys"
      ? c.keys[c.codes[i]]
      : c.missing !== undefined && c.missing[i] !== 0
        ? absent(c.missing[i])
        : c.values[i];

/** The rows of one render's data, a column at a time. */
export interface Table {
  readonly length: number;
  /** The column `name`, read on the first call and kept, or undefined when
   *  its values are of no one kind. */
  column(name: string): Column | undefined;
}

/** A table over row objects. */
class RowTable implements Table {
  private readonly columns = new Map<string, Column | undefined>();
  constructor(private readonly rows: readonly Record<string, unknown>[]) {}
  get length(): number {
    return this.rows.length;
  }
  column(name: string): Column | undefined {
    if (!this.columns.has(name))
      this.columns.set(
        name,
        readColumn(this.rows.length, (i) => this.rows[i][name])
      );
    return this.columns.get(name);
  }
}

/** A table given as columns, each read when it is first needed. Its row
 *  objects are made when they are first read, one per row, so every list
 *  that holds a row holds the same object. */
export class ColumnTable implements Table {
  private readonly columns = new Map<string, AnyColumn>();
  private readonly made: Record<string, unknown>[] = [];
  /** Every column, once a row is made. */
  private all?: (readonly [string, AnyColumn])[];
  constructor(
    readonly length: number,
    private readonly given: ReadonlyMap<string, () => AnyColumn>
  ) {}
  get names(): readonly string[] {
    return [...this.given.keys()];
  }
  has(name: string): boolean {
    return this.given.has(name);
  }
  private read(name: string): AnyColumn {
    let c = this.columns.get(name);
    if (c === undefined) {
      const given = this.given.get(name);
      // A name that is no column reads as undefined on every row.
      c = given?.() ?? readColumn(this.length, () => undefined)!;
      this.columns.set(name, c);
    }
    return c;
  }
  column(name: string): Column | undefined {
    const c = this.read(name);
    return c.kind === "values" ? undefined : c;
  }
  value(i: number, name: string): unknown {
    return valueIn(this.read(name), i);
  }
  row(i: number): Record<string, unknown> {
    let row = this.made[i];
    if (row === undefined) {
      this.all ??= this.names.map((name) => [name, this.read(name)]);
      row = {};
      for (const [name, column] of this.all) row[name] = valueIn(column, i);
      this.made[i] = row;
    }
    return row;
  }
  /** This table with the values of the columns in `maps` mapped. */
  mapped(maps: ReadonlyMap<string, (v: unknown) => unknown>): ColumnTable {
    const given = new Map(
      this.names.map((name) => [name, () => this.read(name)] as const)
    );
    for (const [name, map] of maps)
      if (this.has(name))
        given.set(name, () =>
          columnOf(this.length, (i) => map(this.value(i, name)))
        );
    return new ColumnTable(this.length, given);
  }
}

/** Where a list's rows are in its table: item `j` is row `at[j]`, or row `j`
 *  when `at` is absent (the whole table). Reading `at` may compute it
 *  ({@link partitionBy}), so a reader takes it once, before its loop. */
type View<T extends Table = Table> = {
  readonly table: T;
  readonly at?: Uint32Array;
};

const views = new WeakMap<object, View>();

/** The table behind `list`, if it has one. */
export const viewOf = (list: unknown): View | undefined =>
  typeof list === "object" && list !== null ? views.get(list) : undefined;

/** The table of `list` when it has columns and no row objects yet. A list
 *  loses its table when its rows are made ({@link listOfTable}), so one that
 *  has it holds what its columns hold. */
export function unreadTable(list: unknown): View<ColumnTable> | undefined {
  const view = viewOf(list);
  return view?.table instanceof ColumnTable
    ? (view as View<ColumnTable>)
    : undefined;
}

const isIndex = (key: string | symbol): boolean =>
  typeof key === "string" && (key.charCodeAt(0) - 48) >>> 0 < 10;

/** `length` rows of `table` as a list: the rows `numbers` gives, or the first
 *  ones when it is absent or gives none. The row objects are made the first
 *  time an item is read (or written). Its length and the types it carries
 *  are read without making them, or asking which rows they are. After that it
 *  is the plain array it wraps, read row by row: whoever read an item may
 *  have changed it. */
export function listOfTable(
  table: ColumnTable,
  length = table.length,
  numbers?: () => Uint32Array | undefined
): unknown[] {
  const target: unknown[] = new Array(length);
  const make = (): void => {
    for (const trap of Object.keys(traps) as (keyof typeof traps)[])
      delete traps[trap];
    views.delete(list);
    const at = numbers?.();
    for (let j = 0; j < length; j++)
      target[j] = table.row(at === undefined ? j : at[j]);
  };
  const traps: ProxyHandler<unknown[]> = {
    get(t, key, self) {
      if (isIndex(key)) make();
      return Reflect.get(t, key, self);
    },
    has(t, key) {
      if (isIndex(key)) make();
      return Reflect.has(t, key);
    },
    getOwnPropertyDescriptor(t, key) {
      if (isIndex(key)) make();
      return Reflect.getOwnPropertyDescriptor(t, key);
    },
    ownKeys(t) {
      make();
      return Reflect.ownKeys(t);
    },
    defineProperty(t, key, d) {
      if (isIndex(key) || key === "length") make();
      return Reflect.defineProperty(t, key, d);
    },
    deleteProperty(t, key) {
      if (isIndex(key)) make();
      return Reflect.deleteProperty(t, key);
    },
  };
  const list = new Proxy(target, traps);
  views.set(list, {
    table,
    get at() {
      return numbers?.();
    },
  });
  return list;
}

/** Put a table behind `rows`, a list of plain records nothing else holds. */
export function readAsTable<T>(rows: T[]): T[] {
  views.set(rows, {
    table: new RowTable(rows as unknown as Record<string, unknown>[]),
  });
  return rows;
}

/** `list` read row by row from here on, for a function that may change it in
 *  place (`ownList` in schema.ts). A list of columns is, once the function
 *  has read an item. */
export function released<T>(list: T[]): T[] {
  if (!unreadTable(list)) views.delete(list);
  return list;
}

/** The items `at` of `list`, as a list. */
export function subset<T>(list: readonly T[], at: Uint32Array): T[] {
  const view = viewOf(list);
  const from = view?.at;
  const rows = from === undefined ? at : at.map((j) => from[j]);
  const lazy = unreadTable(list);
  if (lazy !== undefined)
    return listOfTable(lazy.table, rows.length, () => rows) as T[];
  const out: T[] = new Array(at.length);
  for (let j = 0; j < at.length; j++) out[j] = list[at[j]];
  if (view !== undefined) views.set(out, { table: view.table, at: rows });
  return out;
}

/** A copy of `list`, over the same rows. */
export function copyOf<T>(list: readonly T[]): T[] {
  const lazy = unreadTable(list);
  if (lazy !== undefined)
    return listOfTable(lazy.table, list.length, () => lazy.at) as T[];
  const out = [...list];
  const view = viewOf(list);
  if (view !== undefined) views.set(out, view);
  return out;
}

/** The lists one after another, as a list. */
export function joined(lists: readonly (readonly unknown[])[]): unknown[] {
  if (lists.length === 1) return copyOf(lists[0]);
  const found = lists.map(viewOf);
  const table = found[0]?.table;
  // The groups of one split are parts of one table, and so is their join.
  if (table === undefined || !found.every((v) => v?.table === table))
    return lists.flat();
  const at = new Uint32Array(lists.reduce((n, l) => n + l.length, 0));
  let next = 0;
  found.forEach((v, i) => {
    const n = lists[i].length;
    const from = v!.at;
    for (let j = 0; j < n; j++) at[next++] = from === undefined ? j : from[j];
  });
  if (table instanceof ColumnTable)
    return listOfTable(table, at.length, () => at);
  const out = lists.flat();
  views.set(out, { table, at });
  return out;
}

/** What tells a row from the others in `lists`, for each item of each list:
 *  its number in their one table, or the row itself when they have none in
 *  common. The same row has the same id in every list. */
export function rowIdsOf(
  lists: readonly (readonly unknown[])[]
): ArrayLike<unknown>[] {
  const found = lists.map(viewOf);
  const table = found[0]?.table;
  if (table === undefined || !found.every((v) => v?.table === table))
    return [...lists];
  return found.map((v, i) => v!.at ?? Uint32Array.from(lists[i], (_, j) => j));
}

/** `list` divided by `codes`: item `j` goes to group `codes[j]` of `count`,
 *  or to none when it is -1. A group keeps the order of the list.
 *
 *  When `list` is still only columns, the numbers of the groups' rows are
 *  computed the first time one of them is read, for all the groups at once: a
 *  count needs only how many rows each has. `codes` is kept until then, so
 *  the caller must not change it. */
export function partitionBy<T>(
  list: readonly T[],
  codes: Int32Array,
  count: number
): T[][] {
  const start = new Uint32Array(count + 1);
  for (let j = 0; j < codes.length; j++)
    if (codes[j] >= 0) start[codes[j] + 1]++;
  for (let g = 0; g < count; g++) start[g + 1] += start[g];
  const lazy = unreadTable(list);
  // Each group's items, group after group: their numbers in the table when
  // the list is still only columns, else their places in the list.
  const numbers = once(() => {
    const at = new Uint32Array(start[count]);
    const next = start.slice();
    const from = lazy?.at;
    for (let j = 0; j < codes.length; j++)
      if (codes[j] >= 0)
        at[next[codes[j]]++] = from === undefined ? j : from[j];
    return at;
  });
  return Array.from({ length: count }, (_, g) => {
    const items = () => numbers().subarray(start[g], start[g + 1]);
    return lazy === undefined
      ? subset(list, items())
      : (listOfTable(lazy.table, start[g + 1] - start[g], items) as T[]);
  });
}

/** The column `name` of `list`'s table, if it has one. */
const columnBehind = (
  list: unknown,
  name: string
): { column: Column; at?: Uint32Array } | undefined => {
  const view = viewOf(list);
  const column = view?.table.column(name);
  return column === undefined ? undefined : { column, at: view!.at };
};

/** Whether the column `name` of `list` is of one kind ({@link Column}), so it
 *  holds no record, list or ref. False when `list` has no table. */
export const isColumn = (list: unknown, name: string): boolean =>
  viewOf(list)?.table.column(name) !== undefined;

/** The rows of `list` for the engine to walk, to hand a function one at a
 *  time or to read a path off each. A list that is still only columns stays
 *  so: these are its row objects in an array of their own, which is not to be
 *  handed on in the list's place. Any other list is its own rows. */
export function rowObjectsOf<T>(list: readonly T[]): readonly T[] {
  const lazy = unreadTable(list);
  if (lazy === undefined) return list;
  const { table, at } = lazy;
  const rows: unknown[] = new Array(list.length);
  for (let j = 0; j < rows.length; j++)
    rows[j] = table.row(at === undefined ? j : at[j]);
  return rows as T[];
}

/** Item `j`'s value of the column `name`, for each `j`. */
export function readerOf(
  list: readonly unknown[],
  name: string
): (j: number) => unknown {
  const found = columnBehind(list, name);
  if (found === undefined) {
    const lazy = unreadTable(list);
    if (lazy === undefined) return (j) => (list[j] as any)?.[name];
    const { table, at } = lazy;
    return (j) => table.value(at === undefined ? j : at[j], name);
  }
  const { column, at } = found;
  return at === undefined
    ? (j) => valueIn(column, j)
    : (j) => valueIn(column, at[j]);
}

/** The column `name` over the items of `list`, in order, when it is one of
 *  numbers. Undefined when it is not, or `list` has no table. Not to be
 *  written to: it may be the table's own. */
export function numbersOf(
  list: readonly unknown[],
  name: string
): NumberColumn | undefined {
  const found = columnBehind(list, name);
  if (found?.column.kind !== "number") return undefined;
  const { column, at } = found;
  if (at === undefined) return column;
  const values = new Float64Array(at.length);
  for (let j = 0; j < at.length; j++) values[j] = column.values[at[j]];
  if (column.missing === undefined) return { kind: "number", values };
  const missing = new Uint8Array(at.length);
  for (let j = 0; j < at.length; j++) missing[j] = column.missing[at[j]];
  return { kind: "number", values, missing };
}

/** The values of the column `name` over `list`, in order. Numbers with none
 *  missing come as a typed array. */
export function valuesOf(
  list: readonly unknown[],
  name: string
): readonly unknown[] | Float64Array {
  const numbers = numbersOf(list, name);
  if (numbers !== undefined && numbers.missing === undefined)
    return numbers.values;
  const read =
    numbers === undefined
      ? readerOf(list, name)
      : (j: number) => valueIn(numbers, j);
  const out: unknown[] = new Array(list.length);
  for (let j = 0; j < out.length; j++) out[j] = read(j);
  return out;
}

/** Whether item `j` of `list` is a record, for each `j`. Every item of a list
 *  with a table is. */
export const recordsOf = (
  list: readonly unknown[]
): ((j: number) => boolean) =>
  viewOf(list) !== undefined
    ? () => true
    : (j) => list[j] != null && typeof list[j] === "object";

/** Whether `list` has a first row that can be read. */
export const hasFirstRow = (list: readonly unknown[]): boolean =>
  list.length > 0 && (unreadTable(list) !== undefined || list[0] != null);

/** The first row of `list`, if it has one. */
export const firstRow = (list: readonly unknown[]): unknown => {
  const lazy = unreadTable(list);
  if (lazy === undefined || list.length === 0) return list[0];
  return lazy.table.row(lazy.at === undefined ? 0 : lazy.at[0]);
};

/** The value of `name` on the first row of `list`: undefined when there is no
 *  row to read, or the row has no such column. */
export function firstOf(
  list: readonly unknown[],
  name: string
): { value: unknown } | undefined {
  if (list.length === 0) return undefined;
  const lazy = unreadTable(list);
  if (lazy !== undefined)
    return lazy.table.has(name)
      ? {
          value: lazy.table.value(lazy.at === undefined ? 0 : lazy.at[0], name),
        }
      : undefined;
  const row = list[0] as Record<string, unknown> | null | undefined;
  return row != null && name in row ? { value: row[name] } : undefined;
}

/** A column's distinct values as keys to group by: a code per row, and the
 *  key of each code. A missing value has no key (undefined). */
type Keys = {
  codes: Uint32Array;
  keys: readonly unknown[];
  /** Scratch for {@link groupCodes}: a group's number of each code, -1
   *  between calls. */
  slot: Int32Array;
};

const keysMemo = new WeakMap<Column, Keys>();

function keysOf(column: Column): Keys {
  let found = keysMemo.get(column);
  if (found === undefined) {
    let codes: Uint32Array;
    let keys: unknown[];
    if (column.kind === "keys") {
      ({ codes } = column);
      keys = column.keys.map((k) => k ?? undefined);
    } else {
      const { values, missing } = column;
      codes = new Uint32Array(values.length);
      keys = [];
      const codeOf = new Map<unknown, number>();
      for (let i = 0; i < values.length; i++) {
        // As `Map.groupBy` keys a number: -0 is 0.
        const v = missing?.[i] ? undefined : values[i] + 0;
        let code = codeOf.get(v);
        if (code === undefined) {
          codeOf.set(v, (code = keys.length));
          keys.push(v);
        }
        codes[i] = code;
      }
    }
    // null and undefined are one key.
    const none = keys.indexOf(undefined);
    const other = none < 0 ? -1 : keys.indexOf(undefined, none + 1);
    if (other >= 0) codes = codes.map((c) => (c === other ? none : c));
    found = { codes, keys, slot: new Int32Array(keys.length).fill(-1) };
    keysMemo.set(column, found);
  }
  return found;
}

/** The groups of `list` by its column `name`, in order of first appearance:
 *  each item's group, and the key of each group. Undefined when the column is
 *  of no one kind. */
export function groupCodes(
  list: readonly unknown[],
  name: string
): { codes: Int32Array; keys: unknown[] } | undefined {
  const found = columnBehind(list, name);
  if (found === undefined) return undefined;
  const all = keysOf(found.column);
  const { at } = found;
  const { slot } = all;
  const codes = new Int32Array(list.length);
  const used: number[] = [];
  for (let j = 0; j < codes.length; j++) {
    const code = all.codes[at === undefined ? j : at[j]];
    if (slot[code] < 0) slot[code] = used.push(code) - 1;
    codes[j] = slot[code];
  }
  for (const code of used) slot[code] = -1;
  return { codes, keys: used.map((code) => all.keys[code]) };
}

/** The distinct values of the column `name` over `list`, in order of first
 *  appearance, missing ones aside. Undefined when the column is of no one
 *  kind. */
export const distinctOf = (
  list: readonly unknown[],
  name: string
): unknown[] | undefined =>
  groupCodes(list, name)?.keys.filter((k) => k !== undefined);

/**
 * What the rows of a list are, in one pass: whether every one is a plain
 * record (so a table can be put behind them), and each column's first value
 * that is not missing, for the columns any row has, in order of first
 * appearance.
 */
export function scanRows(rows: readonly unknown[]): {
  records: boolean;
  first: Map<string, unknown>;
} {
  const first = new Map<string, unknown>();
  // The columns met so far in order, and whether each has a value: rows of
  // one shape are checked against it without a lookup.
  const names: string[] = [];
  const known: boolean[] = [];
  let records = true;
  for (const row of rows) {
    if (row == null || typeof row !== "object") {
      records = false;
      continue;
    }
    if (records) {
      const proto = Object.getPrototypeOf(row);
      records = proto === Object.prototype || proto === null;
    }
    let j = 0;
    for (const name in row) {
      if (names[j] === name && known[j]) {
        j++;
        continue;
      }
      let k = names.indexOf(name);
      if (k < 0) {
        k = names.push(name) - 1;
        known.push(false);
        first.set(name, undefined);
      }
      j = k + 1;
      if (known[k]) continue;
      const v = (row as Record<string, unknown>)[name];
      if (v != null) {
        known[k] = true;
        first.set(name, v);
      }
    }
  }
  return { records, first };
}
