// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Underlying Space — /internals/core/underlying-space
// </gofish-wiki>

/**
 * Arrow data as the lists GoFish reads: `chart(table)` for an Apache Arrow
 * table, and the Python widget's decode of the tables Python sends
 * (`packages/gofish-python/widget-src/arrowDecode.ts`), so a column means the
 * same whichever way it arrives.
 *
 * The library does not depend on Arrow. A table is known by its shape
 * ({@link ArrowTable}), and an Arrow type by the numbers of Arrow's own
 * format (`Type` below).
 *
 * Records stay columns: the list is made over the table's columns
 * (`listOfTable` in rowTable.ts), each converted when it is first read, by one
 * recursive conversion chosen by the column's Arrow type (or the extension
 * type its metadata names):
 *
 *  - null stays null (a float NaN stays NaN: GoFish never reads NaN as
 *    missing);
 *  - a struct becomes a plain object, each field converting by its own type;
 *    a list of structs is a list of rows, whose fields are its columns, so
 *    the list carries their column types (attached the way `typed` attaches
 *    types):
 *    a timestamp or a date field is a time, in `Unit.time({ zone })` in the
 *    timestamp's `timezone` or in UTC, and an integer field is `HasInteger`;
 *  - a list becomes a plain JS array (nested lists nested arrays);
 *  - a dictionary-encoded value is the value it stands for;
 *  - a timestamp is epoch milliseconds, a number (a naive timestamp counts
 *    its wall clock as UTC), and a date the epoch milliseconds of its UTC
 *    midnight;
 *  - a 64-bit integer (a `bigint`) becomes a JS number, and so do a decimal
 *    and a time of day or a duration, which counts its own unit;
 *  - a value of the extension type `gofish.ref` (a field whose metadata
 *    names it) becomes a {@link BridgeRef}, the ref a callback's reply hands
 *    back by its index in the call's refs.
 *
 * One exception, for the fields of the table's own records, which `typed`
 * column types can name: a naive timestamp (no time zone) or a date there is a
 * wall-clock value, not an instant, so it becomes an ISO 8601 string without
 * an offset ("2024-02-28T13:00:00", or "2024-02-28" for a date), typed
 * in `Unit.time()` (UTC). `applySchema` reads such a string in the zone of the
 * column's type, so a chart that declares `Unit.time({ zone })` for the
 * column reads it in that zone, exactly as it reads the same string from JS
 * data, and a reader that declares nothing reads it in UTC.
 */
import { BridgeRef } from "../serialize/bridgeRef";
import {
  ColumnTable,
  columnOf,
  isKey,
  listOfTable,
  type AnyColumn,
} from "./rowTable";
import { setColumnTypes, Unit, type ColumnTypes } from "./schema";

/** The type ids of the Arrow format that a conversion reads. */
const Type = {
  Int: 2,
  Float: 3,
  Utf8: 5,
  Decimal: 7,
  Date: 8,
  Time: 9,
  Timestamp: 10,
  List: 12,
  Struct: 13,
  FixedSizeList: 16,
  Duration: 18,
  LargeUtf8: 20,
  Dictionary: -1,
} as const;

/** An Arrow data type, by the parts of it that are read. */
interface ArrowType {
  readonly typeId: number;
}

/** A field of an Arrow schema or struct. */
export interface ArrowField {
  readonly name: string;
  readonly type: ArrowType;
  readonly metadata?: ReadonlyMap<string, string>;
}

/** An Arrow column. */
export interface ArrowVector {
  readonly type: ArrowType;
  readonly length: number;
  readonly nullCount: number;
  get(index: number): any;
  isValid(index: number): boolean;
  /** An array of the values; Arrow types it `unknown` for a vector whose
   *  type is not known. */
  toArray(): any;
  getChildAt(index: number): ArrowVector | null;
}

/** An Apache Arrow table whose rows are `Row`s, by the parts of it that are
 *  read. */
export interface ArrowTable<Row = any> {
  readonly schema: { readonly fields: readonly ArrowField[] };
  readonly numRows: number;
  getChildAt(index: number): any;
  get(index: number): Row | null;
}

/** An Arrow value as a chart's row holds it: a 64-bit integer, a decimal
 *  (Arrow's `Uint32Array`) and a date are numbers, a list is an array, and a
 *  struct a plain record. */
type ArrowValue<V> = 0 extends 1 & V
  ? any
  : V extends bigint | Date | Uint32Array
    ? number
    : V extends { toArray(): unknown; get(index: number): infer Item }
      ? ArrowValue<NonNullable<Item>>[]
      : V extends { toJSON(): unknown }
        ? ArrowRow<V>
        : V;

/** A row of a chart whose data is an Arrow table of `Row`s: the table's
 *  columns, without the methods Arrow's own rows have. */
export type ArrowRow<Row> = {
  [K in keyof Row as K extends "toArray" | "toJSON" | "toString" | symbol
    ? never
    : K]: ArrowValue<Row[K]>;
};

/** Whether `data` is an Arrow table. */
export const isArrowTable = (data: unknown): data is ArrowTable => {
  const t = data as Partial<ArrowTable> | null | undefined;
  return (
    typeof t === "object" &&
    t !== null &&
    typeof t.numRows === "number" &&
    typeof t.getChildAt === "function" &&
    Array.isArray(t.schema?.fields)
  );
};

/** Chart data as the list a chart reads: an Arrow table as the list of its
 *  records, and any other data as it is. */
export const readArrow = <T>(data: T): T | unknown[] =>
  isArrowTable(data)
    ? recordsOf(data.numRows, data, data.schema.fields, fromRecordField)
    : data;

/** The list an Arrow column of the field `item` holds, a table's own
 *  records when they are structs (see the module comment). */
export const listOfVector = (
  vector: ArrowVector,
  item: ArrowField
): unknown[] => listOf(vector, item, fromRecordField);

type Convert = (value: any) => any;

/** The type of a field's values: a dictionary's is the type of its entries. */
const valueType = (f: ArrowField): any =>
  f.type.typeId === Type.Dictionary ? (f.type as any).dictionary : f.type;

/** Whether `field` holds refs: the extension type `gofish.ref`, which names
 *  itself in the field's metadata. */
const isRef = (field: ArrowField): boolean =>
  field.metadata?.get("ARROW:extension:name") === "gofish.ref";

/** A `gofish.ref` value, `{index}`, as the ref it stands for. */
const toRef: Convert = (v) => new BridgeRef(Number(v.index));

/** The items of `vector`, the values of the field `item`, as a list. */
function listOf(
  vector: ArrowVector,
  item: ArrowField,
  field: (f: ArrowField) => Convert | undefined
): unknown[] {
  const { type, length } = vector;
  if (isRef(item) || type.typeId !== Type.Struct) {
    const convert = orNull(fromArrow(item));
    return Array.from({ length }, (_, i) => convert(vector.get(i)));
  }
  const fields = (type as any).children as ArrowField[];
  const records = recordsOf(length, vector, fields, field);
  if (vector.nullCount === 0) return records;
  // A null among the records is no row, so the list is of items.
  const items = records.map((r, i) => (vector.isValid(i) ? r : null));
  return withTypes(items, fields);
}

/** The records whose `fields` are the child columns of `source`, as a list
 *  over those columns, each converted by `field` when it is first read. */
function recordsOf(
  length: number,
  source: { getChildAt(index: number): ArrowVector | null },
  fields: readonly ArrowField[],
  field: (f: ArrowField) => Convert | undefined
): unknown[] {
  const columns = new Map(
    fields.map((f, j) => [
      f.name,
      (): AnyColumn => readVector(source.getChildAt(j)!, f, field(f)),
    ])
  );
  return withTypes(listOfTable(new ColumnTable(length, columns)), fields);
}

/** The column of the field `f`, its values converted by `convert`. */
function readVector(
  vector: ArrowVector,
  f: ArrowField,
  convert: Convert | undefined
): AnyColumn {
  // `toArray()` of a numeric column is its raw value buffer. It ignores the
  // validity bitmap (a null slot holds whatever bytes are there), so it is
  // read only when the column has no nulls.
  if (vector.nullCount === 0 && isPlainNumeric(f.type))
    return { kind: "number", values: Float64Array.from(vector.toArray()) };
  const read = orNull(convert);
  const coded = readDictionary(vector, read);
  if (coded !== undefined) return coded;
  const at = textAt(vector) ?? ((i: number) => vector.get(i));
  return columnOf(vector.length, (i) => read(at(i)));
}

/** A run of a dictionary-encoded column's values: value `i` is the entry
 *  `values[i]` of `dictionary`, unless it is null. */
type DictionaryRun = {
  readonly length: number;
  readonly nullCount: number;
  readonly values: ArrayLike<number | bigint>;
  readonly dictionary: ArrowVector;
  getValid(index: number): boolean;
};

/**
 * A dictionary-encoded column whose values, each read by `read`, are text or
 * booleans: its indices are codes already, so only the entries the rows use
 * are read. Two entries of one value, in one run's dictionary or in two, are
 * one key. Undefined for any other column, one with no value among them.
 */
function readDictionary(
  vector: ArrowVector,
  read: Convert
): AnyColumn | undefined {
  if (vector.type.typeId !== Type.Dictionary) return undefined;
  const runs = (vector as { data?: readonly DictionaryRun[] }).data;
  if (!runs?.every((r) => r.values?.length >= r.length && r.dictionary))
    return undefined;
  const codes = new Uint32Array(vector.length);
  const keys: unknown[] = [];
  const codeOf = new Map<unknown, number>();
  const codeOfKey = (key: unknown): number => {
    let code = codeOf.get(key);
    if (code === undefined) codeOf.set(key, (code = keys.push(key) - 1));
    return code;
  };
  let next = 0;
  // The code of each entry of the run's dictionary, -1 until a row uses it.
  let entries = new Int32Array(0);
  let dictionary: ArrowVector | undefined;
  for (const run of runs) {
    if (run.dictionary !== dictionary) {
      ({ dictionary } = run);
      entries = new Int32Array(dictionary.length).fill(-1);
    }
    const { values, length } = run;
    const nulls = run.nullCount > 0;
    for (let i = 0; i < length; i++) {
      if (nulls && !run.getValid(i)) {
        codes[next++] = codeOfKey(null);
        continue;
      }
      const entry = Number(values[i]);
      let code = entries[entry];
      if (!(code >= 0)) {
        const key = read(dictionary.get(entry));
        if (!isKey(key)) return undefined;
        entries[entry] = code = codeOfKey(key);
      }
      codes[next++] = code;
    }
  }
  return keys.some((k) => k != null)
    ? { kind: "keys", codes, keys }
    : undefined;
}

/** A run of an Arrow text column's values: value `i` is the bytes from
 *  `valueOffsets[i]` to `valueOffsets[i + 1]`. */
type TextRun = {
  readonly length: number;
  readonly values: Uint8Array;
  readonly valueOffsets: Int32Array | BigInt64Array;
};

/**
 * Item `i` of a text column, or undefined for any other column. A column of
 * text mostly repeats a few values, and turning bytes into a string is what
 * reading one costs, so each value is looked up by its bytes and decoded
 * (`vector.get`) only the first time it is met.
 */
function textAt(
  vector: ArrowVector
): ((i: number) => string | null) | undefined {
  const { typeId } = vector.type;
  if (typeId !== Type.Utf8 && typeId !== Type.LargeUtf8) return undefined;
  const runs = (vector as { data?: readonly TextRun[] }).data;
  if (!runs?.every((r) => r.values instanceof Uint8Array && r.valueOffsets))
    return undefined;
  /** The values met so far, by a hash of their bytes. */
  type Met = { bytes: Uint8Array; text: string; next?: Met };
  const met = new Map<number, Met>();
  // The run the last item was in, and the place of its first item.
  let run = 0;
  let first = 0;
  return (i) => {
    if (vector.nullCount > 0 && !vector.isValid(i)) return null;
    if (i < first) run = first = 0;
    while (i - first >= runs[run].length) first += runs[run++].length;
    const { values, valueOffsets } = runs[run];
    const start = Number(valueOffsets[i - first]);
    const end = Number(valueOffsets[i - first + 1]);
    let hash = end - start;
    for (let b = start; b < end; b++)
      hash = (Math.imul(hash, 31) + values[b]) | 0;
    const chain = met.get(hash);
    for (let m = chain; m !== undefined; m = m.next) {
      const { bytes } = m;
      let b = 0;
      if (bytes.length === end - start)
        while (b < bytes.length && bytes[b] === values[start + b]) b++;
      else continue;
      if (b === bytes.length) return m.text;
    }
    const text: string = vector.get(i);
    met.set(hash, { bytes: values.subarray(start, end), text, next: chain });
    return text;
  };
}

/** How to turn one value of a table record's field `f` into JS (see the
 *  module comment's exception), or undefined when Arrow's value is already
 *  it. */
function fromRecordField(f: ArrowField): Convert | undefined {
  const type = valueType(f);
  // Arrow hands back epoch ms; a naive timestamp counts the wall clock as if
  // it were UTC, so its UTC fields are the wall-clock fields.
  if (type.typeId === Type.Timestamp && !type.timezone) return wallClock;
  if (type.typeId === Type.Date)
    return (v: Date | number) => wallClock(+v).split("T")[0];
  return fromArrow(f);
}

/** How to turn one value of the field `f` into JS (see the module comment),
 *  or undefined when Arrow's value is already it. */
function fromArrow(f: ArrowField): Convert | undefined {
  if (isRef(f)) return toRef;
  const type = valueType(f);
  switch (type.typeId) {
    case Type.Date:
      return (v: Date | number) => +v;
    case Type.Int:
      return type.bitWidth === 64 ? Number : undefined;
    case Type.Time:
    case Type.Duration:
      return Number;
    case Type.Decimal:
      return (v: Uint32Array) => decimalOf(v, type.scale);
    case Type.List:
    case Type.FixedSizeList: {
      const item = type.children[0] as ArrowField;
      return (v: ArrowVector) => listOf(v, item, fromArrow);
    }
    case Type.Struct: {
      const fields = (type.children as ArrowField[]).map(
        (c) => [c.name, orNull(fromArrow(c))] as const
      );
      return (v: any) => {
        const out: Record<string, any> = {};
        for (const [name, convert] of fields) out[name] = convert(v[name]);
        return out;
      };
    }
    // A timestamp is epoch ms already, a naive one's read in UTC.
    default:
      return undefined;
  }
}

/** An Arrow decimal as a number: `words` is an integer in two's complement,
 *  its lowest 32 bits first, which counts units of `10 ** -scale`. */
function decimalOf(words: Uint32Array, scale: number): number {
  let bits = 0n;
  for (let i = words.length - 1; i >= 0; i--)
    bits = (bits << 32n) | BigInt(words[i]);
  // Read from its digits, so it is the number a literal of them is.
  return Number(`${BigInt.asIntN(32 * words.length, bits)}e${-scale}`);
}

/** `rows`, with the column types of their `fields`: each timestamp or date
 *  field is a time, in `Unit.time({ zone })` in the timestamp's time
 *  zone, or UTC for a naive one or a date, and each integer field is
 *  `HasInteger`. */
function withTypes(rows: unknown[], fields: readonly ArrowField[]): unknown[] {
  const types: ColumnTypes = {};
  for (const f of fields) {
    const { typeId, timezone } = valueType(f);
    if (typeId === Type.Timestamp || typeId === Type.Date)
      types[f.name] = Unit.time({ zone: timezone || "UTC" }).type;
    else if (typeId === Type.Int) types[f.name] = { HasInteger: {} };
  }
  return Object.keys(types).length > 0 ? setColumnTypes(rows, types) : rows;
}

/** Epoch ms `ms`, read in UTC, as an ISO 8601 date-time without an offset
 *  ("2024-02-28T13:00:00", with ".250" when it has milliseconds). */
function wallClock(ms: number): string {
  const s = new Date(ms).toISOString().slice(0, -1); // drop the "Z"
  return s.endsWith(".000") ? s.slice(0, -4) : s;
}

/** `convert`, with null (and undefined) passed through; identity if none. */
const orNull =
  (convert: Convert | undefined): Convert =>
  (v) =>
    v == null || convert === undefined ? v : convert(v);

/** A flat numeric column whose `toArray()` is its values as JS numbers (a
 *  half-precision float's is its bits). */
const isPlainNumeric = (type: any): boolean =>
  (type.typeId === Type.Float && type.precision !== 0) ||
  (type.typeId === Type.Int && type.bitWidth <= 32);
