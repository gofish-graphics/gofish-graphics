// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki The Mark Factory — /internals/frontend/mark-factory
// </gofish-wiki>

/**
 * Columns: the values a channel has over the rows a mark holds
 * (`GoFishNode.rowCount`).
 *
 * A mark drawn once per row of a table is one node that holds the rows, and
 * each of its channels is one value (the same for every row) or a column (one
 * per row). There are two kinds of column:
 *
 * - {@link DataColumn}: data numbers of one quantity, in a `Float64Array`.
 *   It is a data value as far as a type is concerned (`isValue`, its
 *   quantity, its field), whose datum is an interval ({@link rangeOf})
 *   rather than one number. A row with no value (a null in the data) is NaN
 *   in it, and reads as undefined.
 * - {@link CodeColumn}: any other values (a fill's), as the distinct ones in
 *   the order the rows first have them, and each row's index into that list
 *   in a `Uint32Array`. So a pass that reads the values (the color pass)
 *   reads each distinct value once, in the order it would meet them in the
 *   rows.
 *
 * A shape is written over one row: it reads a channel with {@link at}, which
 * is the value itself where there is no column. So a mark with one row is the
 * same code as a mark with many.
 */
import {
  DatumValueImpl,
  getValue,
  getValueColorOps,
  getValueField,
  getValueFieldType,
  getValueOffset,
  getValueScale,
  getQuantity,
  isValue,
  scaleValue,
  type MaybeValue,
} from "./data";
import { Frontend } from "gofish-ir";
import type { Interval } from "../util/interval";

/** Data numbers of one quantity, one per row. */
export class DataColumn extends DatumValueImpl {
  /** The least and the greatest of the values. */
  readonly range: Interval;
  /** Whether some row has no value. */
  readonly hasGaps: boolean;

  /** `like` is any value of the column: the quantity, field, type and scale
   *  they share. */
  constructor(
    readonly values: Float64Array,
    private readonly like: MaybeValue<number>
  ) {
    super(
      undefined,
      getQuantity(like),
      undefined,
      undefined,
      getValueField(like),
      getValueFieldType(like),
      getValueScale(like)
    );
    // A column has no one datum, so a reader that asks for it is a reader
    // that has not been written over rows.
    Object.defineProperty(this, "datum", {
      get: () => {
        throw new Error(
          "[gofish] a column was read as one value. Read a row of it with " +
            "at(column, row), or all of it with rangeOf(column)."
        );
      },
    });
    let [min, max] = [Infinity, -Infinity];
    let hasGaps = false;
    for (const v of values) {
      if (v < min) min = v;
      if (v > max) max = v;
      if (v !== v) hasGaps = true;
    }
    this.range = { min, max };
    this.hasGaps = hasGaps;
  }

  /** The value of one row, as a mark with that row alone would hold it. */
  at(row: number): DatumValueImpl | undefined {
    if (Number.isNaN(this.values[row])) return undefined;
    return new DatumValueImpl(
      this.values[row],
      this.quantity,
      undefined,
      undefined,
      this.field,
      this.fieldType,
      this._scale
    );
  }

  override scaledBy(k: number): DataColumn {
    return new DataColumn(
      this.values.map((v) => k * v),
      scaleValue(k, this.like)
    );
  }
}

/** Values of any kind, one per row: the distinct ones, in the order the rows
 *  first have them, and each row's index into them. */
export class CodeColumn<T> {
  constructor(
    readonly codes: Uint32Array,
    readonly distinct: readonly T[]
  ) {}

  at(row: number): T {
    return this.distinct[this.codes[row]];
  }

  map<U>(f: (value: T) => U): CodeColumn<U> {
    return new CodeColumn(this.codes, this.distinct.map(f));
  }
}

/** A channel over a mark's rows: one value for all of them, or a column. */
export type OverRows<T> = T | CodeColumn<T>;

/** A channel's value in one row, or, with no `row`, the whole channel (a
 *  type and a claim are read over one row or over all of them). */
export const at = <T>(channel: OverRows<T>, row: number | undefined): T =>
  row !== undefined &&
  (channel instanceof CodeColumn || channel instanceof DataColumn)
    ? (channel.at(row) as T)
    : (channel as T);

/** Whether a size has no value in some row, or in `row`. */
export const hasGap = (size: unknown, row?: number): boolean =>
  size instanceof DataColumn &&
  size.hasGaps &&
  (row === undefined || Number.isNaN(size.values[row]));

/** An axis of a mark's box in one row: its center and its size there. A mark
 *  over many rows has no other end of its own (`marks/rowMarks.ts`). */
export const inRow = <I extends { center?: any; size?: any }>(
  interval: I,
  row: number | undefined
): I =>
  row === undefined
    ? interval
    : {
        ...interval,
        center: at(interval.center, row),
        size: at(interval.size, row),
      };

/** The least and the greatest number a channel has over the rows. */
export const rangeOf = (channel: MaybeValue<number>): Interval => {
  if (channel instanceof DataColumn) return channel.range;
  const v = getValue(channel)!;
  return { min: v, max: v };
};

/** The number a channel has in each of `rows` rows, NaN where it has none. A
 *  list of them is that already. */
export const valuesOver = (
  channel: MaybeValue<number> | Float64Array,
  rows: number
): Float64Array =>
  channel instanceof Float64Array
    ? channel
    : channel instanceof DataColumn
      ? channel.values
      : new Float64Array(rows).fill(getValue(channel)!);

/** `f` of a channel's value in every row. */
export const mapRows = <T, U>(
  channel: OverRows<T>,
  f: (value: T) => U
): OverRows<U> =>
  channel instanceof CodeColumn ? channel.map(f) : f(channel as T);

/** `f` of the values several channels have in a row (a fill, a stroke and an
 *  opacity, as one style), for each different set of them once. */
export const joinColumns = <A extends readonly unknown[], U>(
  f: (...values: A) => U,
  ...channels: { [K in keyof A]: OverRows<A[K]> }
): OverRows<U> => {
  // A row's values are told by its codes, and channels that share their
  // codes (a stroke that is the fill) by one of them.
  const codes = [
    ...new Set(
      channels.flatMap((c) => (c instanceof CodeColumn ? [c.codes] : []))
    ),
  ];
  const inRow = (row: number) => f(...(channels.map((c) => at(c, row)) as any));
  if (codes.length === 0) return inRow(0);
  let joined = codes[0];
  // The first row of each distinct set of values.
  let first = firstRows(joined);
  for (const next of codes.slice(1)) {
    const codeOf = new Map<number, number>();
    const n = firstRows(next).length;
    joined = joined.map((code, row) => {
      const key = code * n + next[row];
      let to = codeOf.get(key);
      if (to === undefined) codeOf.set(key, (to = codeOf.size));
      return to;
    });
    first = firstRows(joined);
  }
  return new CodeColumn(joined, first.map(inRow));
};

/** A channel a shape may be given, with `other` where it has no value. */
export const orElse = <T>(
  channel: OverRows<T | undefined> | undefined,
  other: OverRows<T>
): OverRows<T> => {
  if (channel === undefined) return other;
  return distinctValues(channel).includes(undefined)
    ? joinColumns((value: T | undefined, or: T) => value ?? or, channel, other)
    : (channel as OverRows<T>);
};

/** The first row that holds each code, which are given out in the order the
 *  rows meet them. */
const firstRows = (codes: Uint32Array): number[] => {
  const rows: number[] = [];
  codes.forEach((code, row) => {
    if (code === rows.length) rows.push(row);
  });
  return rows;
};

/** The distinct values of a channel over the rows. */
export const distinctValues = <T>(channel: OverRows<T>): readonly T[] =>
  channel instanceof CodeColumn ? channel.distinct : [channel as T];

/** The distinct values of several channels (a fill and a stroke), in the
 *  order the rows meet them: all of a row's, then the next row's. */
export const valuesInOrder = <T>(
  ...channels: readonly OverRows<T>[]
): readonly T[] => {
  if (!channels.some((c) => c instanceof CodeColumn)) return channels as T[];
  const met: { row: number; value: T }[] = [];
  for (const c of new Set(channels)) {
    if (!(c instanceof CodeColumn)) {
      met.push({ row: 0, value: c });
      continue;
    }
    // Codes are given out in the order the rows meet them.
    let next = 0;
    c.codes.forEach((code, row) => {
      if (code === next) met.push({ row, value: c.distinct[next++] });
    });
  }
  return met.sort((a, b) => a.row - b.row).map((m) => m.value);
};

/** Whether two data values differ in their datum alone. */
const alike = (a: MaybeValue<unknown>, b: MaybeValue<unknown>): boolean =>
  getQuantity(a) === getQuantity(b) &&
  getValueField(a) === getValueField(b) &&
  getValueFieldType(a) === getValueFieldType(b) &&
  getValueScale(a) === getValueScale(b);

/** Whether a data value is its datum and nothing more. */
const isPlain = (v: MaybeValue<unknown>): boolean =>
  getValueOffset(v) === 0 && getValueColorOps(v).length === 0;

/**
 * What a channel has in each group of a split (`inferOver` in channels.ts):
 * one value per group, or none where its rows give none.
 *
 * It holds the values as they are given (`of` left out: a list a user wrote,
 * or one read a group at a time), or what was read off the rows of each
 * group and how one is made a value (`of`), which is asked for a value only
 * when something reads one. An operator that places a node per group reads
 * them as a {@link list}, and a mark over all the groups as a column
 * ({@link channelOver}).
 */
export class PerGroup<T = unknown> {
  private listed?: (T | undefined)[];

  constructor(
    readonly read: ArrayLike<unknown>,
    readonly of?: (read: any) => T,
    /** 1 for a group with no value, when values are made of what was read and
     *  some group has none. */
    private readonly none?: Uint8Array
  ) {}

  get length(): number {
    return this.read.length;
  }

  /** Whether group `g` has a value. */
  has(g: number): boolean {
    return this.of === undefined
      ? this.read[g] !== undefined
      : this.none === undefined || this.none[g] === 0;
  }

  /** Whether every group has a value. */
  get complete(): boolean {
    for (let g = 0; g < this.length; g++) if (!this.has(g)) return false;
    return true;
  }

  /** The value of group `g`. */
  at(g: number): T | undefined {
    if (this.of === undefined) return this.read[g] as T;
    return this.has(g) ? this.of(this.read[g]) : undefined;
  }

  /** The value of every group, as a list. */
  list(): (T | undefined)[] {
    return (this.listed ??=
      this.of === undefined && Array.isArray(this.read)
        ? this.read
        : Array.from({ length: this.length }, (_, g) => this.at(g)));
  }

  /** The values of the groups at the places `order` gives. */
  picked(order: Uint32Array): PerGroup<T> {
    return new PerGroup(
      Array.from(order, (g) => this.read[g]),
      this.of,
      this.none && Uint8Array.from(order, (g) => this.none![g])
    );
  }
}

/** `options`, with each {@link PerGroup} in it, also in a `dims` bag, as a
 *  list: what a layout function takes. */
export const withLists = <O extends Record<string, any>>(options: O): O => {
  const listed = (v: unknown, depth: number): unknown =>
    v instanceof PerGroup
      ? v.list()
      : depth > 0 && Frontend.isPlainObject(v)
        ? Object.fromEntries(
            Object.entries(v).map(([k, w]) => [k, listed(w, depth - 1)])
          )
        : v;
  return Object.fromEntries(
    Object.entries(options).map(([k, v]) => [
      k,
      listed(v, k === "dims" ? 2 : 0),
    ])
  ) as O;
};

/** What {@link channelOver} gives for rows that no one column holds. */
export const DISAGREE = Symbol("the rows disagree");

/**
 * A channel's values, one per row, as a channel over the rows: the value
 * itself when every row has the same one, a {@link DataColumn} for data
 * numbers of one quantity when `numeric`, and otherwise a
 * {@link CodeColumn}, of data values or of literal strings (the colors a
 * `literal(...)` per row gives). A row may have no value beside rows of data
 * values. {@link DISAGREE} when the rows' values are of different kinds (data
 * and literals, two quantities, a value with a pixel offset, a number that is
 * not finite), which no one column holds, and undefined when no row has a
 * value.
 */
export const channelOver = <T>(
  values: PerGroup<T>,
  numeric: boolean
): OverRows<T> | undefined | typeof DISAGREE => {
  const { read, of } = values;
  let present = 0;
  while (present < read.length && !values.has(present)) present++;
  if (present === read.length) return undefined;
  const first = values.at(present) as T;
  if (!isValue(first as MaybeValue<unknown>)) {
    let same = present === 0;
    for (let i = 1; same && i < read.length; i++)
      same = Object.is(values.at(i), first);
    if (same) return first;
    return numeric ? DISAGREE : codesOf(values, (v) => typeof v === "string");
  }
  const one = first as MaybeValue<any>;
  if (!isPlain(one)) return DISAGREE;
  const plain = (v: MaybeValue<any>) =>
    v === one || (isValue(v) && isPlain(v) && alike(v, one));
  if (numeric) {
    const numbers = new Float64Array(read.length);
    for (let i = 0; i < read.length; i++) {
      // The values made of numbers that were read (`of`) differ in their
      // datum alone, which is that number.
      if (!values.has(i)) {
        numbers[i] = NaN;
        continue;
      }
      const v = read[i] as MaybeValue<any>;
      const n = of !== undefined ? v : plain(v) ? getValue(v) : undefined;
      if (!Number.isFinite(n)) return DISAGREE;
      numbers[i] = n;
    }
    const column = new DataColumn(numbers, one);
    const { min, max } = column.range;
    return min === max && !column.hasGaps ? first : (column as T);
  }
  return codesOf(values, (v) => v === undefined || plain(v as MaybeValue<any>));
};

/** What a row with no value is told by. */
const GAP = Symbol("no value");

/** `values`, one per row, as a column of codes, or {@link DISAGREE} when `holds`
 *  says that the column cannot hold one of them. */
const codesOf = <T>(
  values: PerGroup<T>,
  holds: (value: T) => boolean
): OverRows<T> | typeof DISAGREE => {
  const { read, of } = values;
  const codes = new Uint32Array(read.length);
  const distinct: T[] = [];
  const codeOf = new Map<unknown, number>();
  // The code of each thing that was read, so a value is made and checked once
  // for each different one.
  const codeOfRead = new Map<unknown, number>();
  for (let i = 0; i < read.length; i++) {
    const has = values.has(i);
    let code = codeOfRead.get(has ? read[i] : GAP);
    if (code === undefined) {
      const value = values.at(i) as T;
      if (!holds(value)) return DISAGREE;
      const key = has ? getValue(value as MaybeValue<any>) : GAP;
      code = codeOf.get(key);
      if (code === undefined) {
        codeOf.set(key, (code = distinct.length));
        distinct.push(value);
      }
      if (of !== undefined) codeOfRead.set(has ? read[i] : GAP, code);
    }
    codes[i] = code;
  }
  return distinct.length === 1 ? distinct[0] : new CodeColumn(codes, distinct);
};
