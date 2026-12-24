// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Underlying Space — /internals/core/underlying-space
// @wiki The Mark Factory — /internals/frontend/mark-factory
// </gofish-wiki>

import { isLength } from "./length";
import { isFontSpec } from "./font";
import type { FontSpec } from "../families/font";
import { isPatternChannel, isResolvedPattern, type PaintValue } from "./paint";
import type { Pattern } from "../families/pattern";
import {
  MaybeValue,
  Value,
  value,
  DatumValueImpl,
  isField,
  fieldNameOf,
  isLiteral,
  isValue,
  getQuantity,
  getValue,
  type FieldAccessor,
  type LiteralValue,
} from "./data";
import {
  checkSummable,
  columnQuantity,
  sqrtQuantity,
  type Quantity,
} from "./measure";
import { Frontend } from "gofish-ir";
import {
  evalFieldValues,
  getFieldOps,
  holdsBatchStep,
  isMissing,
  MEAN,
  meanOf,
  resolveGroupSteps,
  SUM,
  sumIn,
  type FieldExpr,
  type SumFold,
  type Values,
} from "./fieldExpr";
import type { ValueExpr } from "./groupExpr";
import {
  firstOf,
  firstRow,
  hasFirstRow,
  hasRowOf,
  isColumn,
  namedOf,
  readerOf,
  rowObjectsOf,
  rowOf,
  type Split,
} from "./rowTable";
import { PerGroup } from "./columns";
import { columnType, type ColumnType } from "./schema";
import {
  assumedSum,
  combineRows,
  differingKeys,
  isDeclaredValue,
  tableOfData,
} from "./merge";
import { report } from "./diagnostics";
import {
  isAxisInterval,
  mapAxisDims,
  type AxisDims,
  type AxisDimsForm,
  type AxisDimsSlot,
} from "./dims";
import type { LiveValue } from "../interaction/live";

/**
 * How a channel encodes data. `dims` is the axis-name-keyed bag of box
 * dimensions (a `dims` option): each of its slots is a channel of its own. As
 * a plain `"dims"` spec, a slot is a `size` or a `pos` channel according to its
 * structure ({@link axisSlotKind}); a {@link DimsChannelSpec} makes each slot
 * the channel of its top-level counterpart instead.
 */
export type ChannelType =
  | "size"
  | "area"
  | "pos"
  | "color"
  | "font"
  | "raw"
  | "dims";

/**
 * Channel spec. The plain string form is the default (aggregate over all data
 * via `inferSize`/`inferPos`/`inferColor` — produces a single value). The
 * object form adds flags — `entry: true` produces a per-row array instead of
 * an aggregate, used by expand-kind marks (e.g. `cut`) where each datum maps
 * to one output node and the channel value differs per node.
 *
 * `C` narrows which channel types are admissible: the operator factory
 * (marks/createOperator.ts) narrows it to exclude "raw".
 */
export type ChannelSpec<C extends ChannelType = ChannelType> =
  | C
  | { type: C; entry?: boolean; discrete?: boolean }
  | ("dims" extends C ? DimsChannelSpec : never);

/**
 * A `dims` option whose slots infer exactly as the top-level options they
 * stand for: the slot for anchor `k` is the channel `form.topLevel[k]` names
 * (scatter's bare value and `center` infer as `x`, its `min` as `xMin`). The
 * counterparts on the two axes must share one spec, since a slot's axis is
 * known only once the enclosing coordinate space is. A counterpart with no
 * channel leaves the slot as given.
 */
export type DimsChannelSpec = { type: "dims"; form: AxisDimsForm };

/** The channel kind of a `dims` slot by its structure: `size` is a size, a
 *  bare value or `min`/`center`/`max` a position. */
export const axisSlotKind = (slot: AxisDimsSlot): "pos" | "size" =>
  slot === "size" ? "size" : "pos";

export type ChannelAnnotations<T, C extends ChannelType = ChannelType> = {
  [K in keyof T]?: ChannelSpec<C>;
};

/**
 * Derive mark prop types from shape prop types + channel annotations.
 *
 * - "size" channels: mark accepts `number | keyof T | Value<number> | FieldExpr`
 *   instead of `MaybeValue<number>` — a `field(...)` pipeline (e.g.
 *   `field("age").count()`) is evaluated the same way a bare field-name
 *   accessor is (see `evalFieldValues` in fieldExpr.ts).
 * - "color" channels: mark accepts `string | keyof T | Value<string> | FieldExpr`
 *   instead of `MaybeValue<string>`; "raw" channels likewise take a `FieldExpr`.
 *   One with an aggregate folds the group's rows first, as a size channel does.
 * - unannotated props: passed through with the same type
 */
export type DeriveMarkProps<
  ShapeProps,
  Channels extends ChannelAnnotations<ShapeProps>,
  T extends Record<string, any>,
> = {
  [K in keyof ShapeProps]: K extends keyof Channels
    ? // Entry-flagged size: mark accepts a field name or an explicit
      // per-row array (used by expand-kind marks like `cut`).
      Channels[K] extends { type: "size"; entry: true }
      ? (keyof T & string) | MaybeValue<number>[] | undefined
      : Channels[K] extends
            | "size"
            | { type: "size" }
            | "area"
            | { type: "area" }
        ?
            | number
            | (keyof T & string)
            | ((d: T) => number)
            | Value<number>
            | FieldExpr
            | ValueExpr
            | undefined
        : Channels[K] extends "pos" | { type: "pos" }
          ?
              | number
              | (keyof T & string)
              | ((d: T) => number)
              | Value<number>
              | FieldExpr
              | ValueExpr
              | undefined
          : Channels[K] extends "color" | { type: "color" }
            ?
                | string
                | (keyof T & string)
                | ((d: T) => string)
                | Value<string>
                | FieldExpr
                | ValueExpr
                // `live(...)` reactive color (paint patch; returns a literal
                // color — see src/interaction/live.ts).
                | LiveValue
                | undefined
            : Channels[K] extends "font" | { type: "font" }
              ?
                  | (keyof T & string)
                  | ((d: T) => string | number)
                  | Value<unknown>
                  | FontSpec
                  | FieldExpr
                  | undefined
              : Channels[K] extends "raw" | { type: "raw" }
                ?
                    | string
                    | number
                    | (keyof T & string)
                    | ((d: T) => string | number)
                    | Value<string | number>
                    | FieldExpr
                    | ValueExpr
                    // `live(...)` reactive content (paint patch; the pipeline
                    // measures the resolve-time value).
                    | LiveValue
                    | undefined
                : Channels[K] extends "dims" | { type: "dims" }
                  ?
                      | AxisDims<
                          | number
                          | (keyof T & string)
                          | ((d: T) => number)
                          | Value<number>
                          | FieldExpr
                          | ValueExpr
                        >
                      | undefined
                  : ShapeProps[K]
    : ShapeProps[K];
} & { debug?: boolean };

/** What a channel's column says about its values: its {@link Quantity}
 *  (`columnQuantity` in measure.ts) and its type on the chart's data
 *  (`typed`, schema.ts). */
export type ColumnInfo = { quantity?: Quantity; type?: ColumnType };

/** `v` as a datum read from the column `name`: it carries what the column
 *  says about its values ({@link ColumnInfo}: its quantity, and its column
 *  type, such as a time column's calendar), and, when the column has a type,
 *  the column's name. */
export const columnValue = (
  v: number,
  column: ColumnInfo,
  name: string | undefined
): DatumValueImpl =>
  new DatumValueImpl(
    v,
    column.quantity,
    undefined,
    undefined,
    column.type === undefined ? undefined : name,
    column.type
  );

/** The {@link ColumnInfo} of `accessor`'s column, read off `data`: the array
 *  carrying the column types (the operator's whole input, which retains them
 *  across `derive`). An accessor that names no column (a function, a
 *  literal, a value) has neither. */
export const resolveColumn = (data: unknown, accessor: unknown): ColumnInfo => {
  const field = fieldNameOf(accessor);
  if (field === undefined) return {};
  const type = columnType(data, field);
  return { quantity: columnQuantity(field, type, tableOfData(data)), type };
};

/** A channel as the checks that read merges name it (`diagnostics.ts`):
 *  `rect({ h: "stock" })`, `rect({ h: field("price") })`. */
export const channelSite = (
  mark: string,
  channel: string,
  accessor: unknown
): string => {
  const name = fieldNameOf(accessor);
  const value =
    typeof accessor === "string"
      ? JSON.stringify(accessor)
      : name !== undefined
        ? `field(${JSON.stringify(name)})`
        : "...";
  return `${mark}({ ${channel}: ${value} })`;
};

/** The column a channel names bare: a column name, or `field(name)` with no
 *  steps. Only such a channel draws the column's merges, since a step
 *  changes the values the merges are of. */
const bareColumn = (accessor: unknown): string | undefined =>
  typeof accessor === "string"
    ? accessor
    : isField(accessor) && getFieldOps(accessor).length === 0
      ? accessor.name
      : undefined;

/**
 * Entry-flagged size resolver: produces a per-row array instead of a sum.
 * Used by expand-kind marks (e.g. `cut`) where each datum maps to one output
 * node and the channel value differs per node.
 *
 * - `number[]` / `MaybeValue<number>[]`: passed through.
 * - `string` (field name): mapped per-row to `Number(d[field]) || 0`.
 * - function: called per-row.
 * - `undefined`: returns `undefined` (caller decides default — typically equal slices).
 *
 * Each row's value is a slice of a whole the mark divides by their total,
 * so a named column must add up, as for any sum (`checkSummable`, #1197).
 */
export const inferEntrySize = <T>(
  accessor: string | MaybeValue<number>[] | ((d: T) => number) | undefined,
  data: T[]
): MaybeValue<number>[] | undefined => {
  if (accessor === undefined) return undefined;
  if (Array.isArray(accessor)) return accessor;
  if (typeof accessor === "function") {
    return rowObjectsOf(data).map((d) => value(accessor(d)));
  }
  if (typeof accessor === "string") {
    checkSummable(
      resolveColumn(data, accessor).quantity,
      "A per-row size channel"
    );
    return rowObjectsOf(data).map((d) =>
      value(Number((d as any)[accessor]) || 0)
    );
  }
  return undefined;
};

/**
 * Shared core of {@link inferSize} / {@link inferPos}: they differ only in the
 * aggregation ({@link sumIn} vs {@link meanOf}), which both skip missing
 * values. An aggregation with no value (the mean of no rows, the sum of only
 * missing values) is no value: the channel is undefined. Resolves a numeric
 * value from a field name, field expression, function accessor, or literal number:
 * - number / literal: passed through as a literal.
 * - `datum(...)`: already a data value, passed through as-is.
 * - string / function / field expression: evaluated per-row via
 *   `evalFieldValues` (fieldExpr.ts) — an aggregate op like `.mean()` folds
 *   the rows there — then aggregated across whatever that evaluation produced.
 *
 * Field/string accessors are tagged with what their column says
 * ({@link resolveColumn}): its {@link Quantity}, so the underlying-space
 * layer can unify units and title axes, and the column's type from
 * the chart's data (`typed`), when it has one, so a position over a time column
 * (in `Unit.time()`) builds a time space. A value with a column type also
 * records the field it was read from. The caller may pass the column
 * (createOperator resolves it once per channel from the array carrying the
 * column types); when omitted it is resolved locally from `d`.
 *
 * `agg` also takes the column's quantity, so a size channel's sum checks that
 * its amounts add (`sumIn`, #1197). The check reads the column's type, never
 * the rows, so a group of one row is checked as any other: the channel's
 * operation is a sum whatever the group holds.
 */
const inferNumeric =
  (agg: Aggregation) =>
  <T>(
    accessor:
      | string
      | number
      | ((d: T) => number)
      | FieldAccessor
      | LiteralValue
      | Value<number>
      | undefined,
    data: T[],
    column: ColumnInfo = resolveColumn(data, accessor),
    site: string = agg.where
  ): MaybeValue<number> | undefined => {
    if (accessor === undefined) return undefined;
    if (typeof accessor === "number") return accessor;
    // A length (`percent(30)`, `fr(2)`) is a size the node lays out in its
    // room, not data: it passes through (#1176 step 6).
    if (isLength(accessor)) return accessor as unknown as number;
    if (isLiteral(accessor)) return accessor.value as number;
    if (isValue(accessor)) return accessor as MaybeValue<number>;
    const quantity = column.quantity;
    // A value of a table that declares its keys, named bare, over rows that
    // differ along a key: the rows combine by the column's merges, with no
    // fold written (`combineRows` in merge.ts).
    const bare = bareColumn(accessor);
    if (bare !== undefined && isDeclaredValue(quantity?.table, bare)) {
      const drawn = combineRows(
        data,
        bare,
        quantity!.table!,
        site,
        quantity,
        agg.where
      );
      if (drawn !== undefined)
        return typeof drawn.value === "number"
          ? columnValue(drawn.value, column, bare)
          : undefined;
    }
    // The pipeline maps the rows to values, and an aggregate op (`.mean()`,
    // `.count()`, ...) folds them to a singleton. The rows are folded once:
    // by the op when `evalFieldValues` says it `folded` them, else by the
    // channel's own aggregation.
    const {
      values,
      folded,
      quantity: pipelineQuantity,
    } = evalFieldValues(accessor, data, quantity);
    // A sum of several rows of a column whose merge is not declared is
    // assumed, and noted. A step that computed new values (a map: the
    // pipeline then has its own quantity) leaves an undeclared number too,
    // whatever its column declares: its merge is not the column's.
    const computed = !folded && pipelineQuantity !== undefined;
    const declared =
      quantity?.column !== undefined &&
      isDeclaredValue(quantity.table, quantity.column);
    if (
      !folded &&
      agg.sums &&
      data.length > 1 &&
      quantity?.column !== undefined &&
      (!declared || computed)
    )
      report(
        assumedSum(
          quantity,
          site,
          quantity.table && differingKeys(data, quantity.table),
          declared ? stepsText(quantity.column, accessor) : undefined
        )
      );
    const result = folded
      ? (values[0] as number | undefined)
      : agg.fold(values, quantity);
    if (result === undefined) return undefined;
    return columnValue(
      result,
      { quantity: pipelineQuantity ?? quantity, type: column.type },
      fieldNameOf(accessor)
    );
  };

/** A field expression's value steps as written, for a message:
 *  `field("stock").map(...)`. */
const stepsText = (column: string, accessor: unknown): string =>
  `field(${JSON.stringify(column)})` +
  getFieldOps(accessor)
    .map((op) => (op.op === "map" ? ".map(...)" : `.${op.op}()`))
    .join("");

/** How a numeric channel folds its rows when no fold is written: `fold`,
 *  given the column's quantity; the same fold over `parts` of a column, whose
 *  quantity `check` has checked; whether that fold `sums`; and the channel
 *  as an error names it (`where`). */
type Aggregation = {
  fold: (values: Values, quantity?: Quantity) => number | undefined;
  parts: SumFold;
  check?: (quantity?: Quantity) => void;
  sums: boolean;
  where: string;
};

/** A channel that sums the field/function across the data array, missing
 *  values skipped, checking that the column's amounts add (`sumIn`). */
const sumFor = (channel: string): Aggregation => ({
  fold: (values, quantity) => sumIn(values, quantity, channel),
  parts: SUM,
  check: (quantity) => checkSummable(quantity, channel),
  sums: true,
  where: channel,
});

const SIZE = sumFor("A size channel");
/** Infer a size value (sums the field/function across the data array,
 *  missing values skipped). */
export const inferSize = inferNumeric(SIZE);

const POSITION: Aggregation = {
  fold: meanOf,
  parts: MEAN,
  sums: false,
  where: "A position channel",
};
/** Infer a position value (averages the field/function across the data
 *  array, missing values skipped). */
export const inferPos = inferNumeric(POSITION);

/** The sum an area channel encodes: a size channel's sum, since areas add
 *  up (the area of a group is the sum of its rows' areas). */
const AREA = sumFor("An area channel");
const inferAreaSum = inferNumeric(AREA);

/**
 * The square root of an area: the side of the square of that area, in the
 * same kind of value. A number is square pixels, so its root is pixels; a
 * data value of quantity `q` has a root in `√q` ({@link sqrtQuantity}), a
 * length its mark's σ scales like any data size. An area has no length form
 * (`percent`, `fr`) and is never negative.
 */
const sqrtArea = (
  area: MaybeValue<number> | undefined
): MaybeValue<number> | undefined => {
  if (area === undefined) return undefined;
  if (isLength(area))
    throw new Error(
      "An area channel takes a number (square pixels) or data, not a " +
        "length such as percent(...) or fr(...)."
    );
  const side = sideOf(getValue(area));
  return isValue(area) ? sideValue(side, getQuantity(area)) : side;
};

/** The side of the square of area `amount`. */
const sideOf = (amount: number): number => {
  if (!(amount >= 0))
    throw new Error(
      `An area channel's value must be a number of at least 0, but it is ` +
        `${amount}.`
    );
  return Math.sqrt(amount);
};

/** `side` as data, the side of an area of quantity `area`. */
const sideValue = (side: number, area: Quantity | undefined): DatumValueImpl =>
  new DatumValueImpl(side, area === undefined ? undefined : sqrtQuantity(area));

/**
 * Shared core of the non-aggregating channels ({@link inferColor} /
 * {@link inferRaw}): resolve an accessor against the FIRST row of `data`,
 * or, for a field expression with an aggregate (`field(x).count()`), against
 * the fold of all of `data`.
 * - "literal": pass the accessor's value through unchanged — a `literal(...)`
 *   wrapper, or a string that names no field on the row (e.g. a CSS color).
 * - "row": the value read off the row, with the `field` it was read from when
 *   the accessor named one (not for a function accessor). The caller wraps it
 *   in `value(...)`.
 * - "none": there is no usable row to read.
 */
function firstRowValue<T extends Record<string, any>>(
  accessor: string | ((d: T) => any) | FieldAccessor | LiteralValue,
  data: T[]
):
  | { kind: "literal"; value: unknown }
  | { kind: "row"; value: unknown; field?: string }
  | { kind: "none" } {
  if (isLiteral(accessor)) return { kind: "literal", value: accessor.value };
  if (isField(accessor)) {
    // An expression pipeline with an aggregate folds the group's rows
    // itself, as for a size channel (`evalFieldValues`): `.count()` is the
    // number of rows, even when there are none, and `.sum()` checks that
    // its column adds up. The value is the fold's, not a value of the
    // field, so it records no field. A fold that has no value (the mean of
    // nothing) is no value here either. A field with no ops reads the
    // first row alone.
    if (getFieldOps(accessor).length > 0) {
      const { values, folded } = evalFieldValues(
        accessor,
        data,
        resolveColumn(data, accessor).quantity
      );
      // A fold's value, or, after maps with no fold, the first row's
      // mapped value: either is computed, so it records no field.
      if (folded || values.length > 0)
        return isMissing(values[0])
          ? { kind: "none" }
          : { kind: "row", value: values[0] };
    }
    return hasFirstRow(data)
      ? {
          kind: "row",
          value: firstOf(data, accessor.name)?.value,
          field: accessor.name,
        }
      : { kind: "none" };
  }
  if (typeof accessor === "function") {
    return hasFirstRow(data)
      ? { kind: "row", value: accessor(firstRow(data) as T) }
      : { kind: "none" };
  }
  const first = firstOf(data, accessor);
  if (first !== undefined)
    return { kind: "row", value: first.value, field: accessor };
  return { kind: "literal", value: accessor };
}

/**
 * Infer a color value from a field name, function accessor, or literal string.
 * A string that names a field on the data becomes that field's value; one that
 * doesn't passes through as a literal color. A value read from a named field
 * (a field-name string or `field(...)`) records that field as its provenance
 * (`DatumValueImpl.field`), so the color scale knows which field it maps.
 */
export const inferColor = <T extends Record<string, any>>(
  accessor:
    | string
    | ((d: T) => string)
    | FieldAccessor
    | LiteralValue
    | undefined,
  data: T[]
): PaintValue | undefined => {
  if (accessor === undefined) return undefined;
  if (isValue(accessor)) return accessor as MaybeValue<string>;
  // A pattern built over the rows (`resolveChannelAccessors`) is a paint as
  // it is.
  if (isResolvedPattern(accessor)) return accessor;
  const resolved = firstRowValue(accessor, data);
  if (resolved.kind === "none") return undefined;
  return resolved.kind === "literal"
    ? (resolved.value as string)
    : colorValue(resolved.value, resolved.field, data);
};

/** A value read off a row for a color channel, with the `field` it was read
 *  from (for a field name) as its provenance and that column's schema type
 *  from `data`. Shared by {@link inferColor} and the connector paint, which
 *  reads its value through `projectBy`. A `literal(...)` a function returned
 *  is the paint it holds, which no scale maps. */
export const colorValue = (
  read: unknown,
  field?: string,
  data?: unknown
): PaintValue =>
  isLiteral(read)
    ? (read.value as PaintValue)
    : new DatumValueImpl(
        read as string,
        undefined,
        undefined,
        undefined,
        field,
        columnType(data, field)
      );

/**
 * Infer a font from a value of a unit (`TextStyle("title")`, which passes
 * through), a literal font (`{ size: 14 }`, which passes through), or a
 * field name, function accessor or `field(...)`, which reads the first row
 * into a value of its column, as a color channel does, so the field's
 * `font` range maps it. A string that names no field is an error: a font
 * has no literal string.
 */
export const inferFont = <T extends Record<string, any>>(
  accessor: unknown,
  data: T[]
): unknown => {
  if (accessor === undefined) return undefined;
  if (isValue(accessor as any) || isFontSpec(accessor)) return accessor;
  const resolved = firstRowValue(accessor as any, data);
  if (resolved.kind === "none") return undefined;
  if (resolved.kind === "literal")
    throw new Error(
      `font: ${JSON.stringify(accessor)} names no field of the rows. A font ` +
        `is a text style (TextStyle("title")), a field whose values a ` +
        `scales entry's font maps, or a literal font ({ size: 14 }).`
    );
  return colorValue(resolved.value, resolved.field, data);
};

/**
 * Infer a raw scalar value from a field name, function accessor, or literal.
 * Same resolution as {@link inferColor} (plus numbers), with no aggregation —
 * suitable for text content, labels, unscaled identifiers. A Python accessor
 * has already been resolved by {@link resolveChannelAccessors}.
 */
export const inferRaw = <T extends Record<string, any>>(
  accessor:
    | string
    | number
    | ((d: T) => string | number)
    | FieldAccessor
    | LiteralValue
    | undefined,
  data: T[]
): MaybeValue<string | number> | undefined => {
  if (accessor === undefined) return undefined;
  if (typeof accessor === "number") return accessor;
  if (isValue(accessor)) return accessor as MaybeValue<string | number>;
  const resolved = firstRowValue(accessor, data);
  if (resolved.kind === "none") return undefined;
  return resolved.kind === "literal"
    ? (resolved.value as string | number)
    : value(resolved.value);
};

/** The symbol under which an accessor carries its batch form: given the rows,
 *  the value for each row, in one call. A Python accessor arrives this way
 *  (`makeLambdaAccessor` in serialize/fromJSON.ts). */
export const RESOLVE_ROWS: unique symbol = Symbol.for("gofish.resolveRows");

/** An accessor that has a batch form. */
export type BatchAccessor = ((row: any) => unknown) & {
  [RESOLVE_ROWS]: (rows: readonly unknown[]) => Promise<unknown[]>;
};

export const isBatchAccessor = (v: unknown): v is BatchAccessor =>
  typeof v === "function" && RESOLVE_ROWS in v;

/** Whether a channel value holds a batch accessor, at any depth of its plain
 *  objects (a `dims` bag). */
const holdsBatchAccessor = (v: unknown): boolean =>
  isBatchAccessor(v) ||
  holdsBatchStep(v) ||
  (Frontend.isPlainObject(v) && Object.values(v).some(holdsBatchAccessor));

/** A synchronous accessor that reads a resolved value back by row. */
const readByRow =
  (byRow: Map<unknown, unknown>) =>
  (row: unknown): unknown => {
    if (!byRow.has(row)) {
      throw new Error(
        "a Python accessor was read on a row it was not resolved over. " +
          "resolveValue must be given every row the accessor is read on."
      );
    }
    return byRow.get(row);
  };

/** Resolve the batch accessors in one value over `rows`: each is called
 *  once, with all the rows, and replaced by {@link readByRow}. A plain
 *  object is rebuilt only when a child changed. A channel value is resolved
 *  over a mark's rows; a mark's `zOrder` over the inputs the mark is applied
 *  to (`zOrderModifier`). */
export async function resolveValue(
  value: unknown,
  rows: readonly unknown[],
  groups: readonly (readonly unknown[])[] = [rows]
): Promise<unknown> {
  if (isBatchAccessor(value)) {
    const values = await value[RESOLVE_ROWS](rows);
    return readByRow(new Map(rows.map((row, i) => [row, values[i]])));
  }
  // A field expression with a Python map or reduce: each callback is called
  // once, over every group inference reads, and inference reads the
  // results back by group (`resolveGroupSteps` in fieldExpr.ts).
  if (holdsBatchStep(value)) {
    await resolveGroupSteps(value, groups);
    return value;
  }
  if (!Frontend.isPlainObject(value) || !holdsBatchAccessor(value)) {
    return value;
  }
  const entries = Object.entries(value);
  const resolved = await Promise.all(
    entries.map(([, v]) => resolveValue(v, rows, groups))
  );
  return Object.fromEntries(entries.map(([k], i) => [k, resolved[i]]));
}

/** Whether a channel value is one {@link resolveChannelAccessors} resolves
 *  over the rows before inference: a batch accessor or a pattern. */
const toResolve = (spec: unknown, value: unknown): boolean =>
  holdsBatchAccessor(value) || isPatternChannel(spec, value);

/** Whether {@link resolveChannelAccessors} has anything to do for `opts`. */
export const needsResolving = (
  opts: Record<string, unknown>,
  channels: Record<string, unknown>
): boolean =>
  Object.keys(channels).some((k) => toResolve(channels[k], opts[k]));

/**
 * Resolve the batch accessors in the channels of `opts`, so channel inference
 * stays synchronous (#1080). A Python lambda reaches JS as an accessor with a
 * batch form ({@link RESOLVE_ROWS}): it is called once with every row, and
 * inference gets a synchronous accessor that reads each row's value back. An
 * accessor nested in a `dims` bag is resolved too. Options that are not
 * channels are left as they are.
 *
 * `rowsOf` gives every row inference will read; the operator factory gives
 * its whole input plus each split entry's rows. When no channel holds a batch
 * accessor (the common case), `opts` comes back as it is, synchronously, and
 * `rowsOf` is never called. The mark factory and the operator factory call
 * this right before inference; it is the one place a Python accessor runs.
 */
export function resolveChannelAccessors<O extends Record<string, any>>(
  opts: O,
  channels: Record<string, unknown> | undefined,
  rowsOf: () => readonly unknown[],
  groupsOf?: () => readonly (readonly unknown[])[]
): O | Promise<O> {
  const keys = Object.keys(channels ?? {}).filter((k) =>
    toResolve(channels![k], opts[k])
  );
  if (keys.length === 0) return opts;
  const rows = rowsOf();
  const groups = groupsOf?.() ?? [rows];
  return Promise.all(
    keys.map(async (k) => {
      const value = await resolveValue(opts[k], rows, groups);
      if (!isPatternChannel(channels![k], value)) return value;
      // A pattern's unit is a mark, built over the same rows
      // (`ast/paint.ts`). Its module builds marks, which import this one, so
      // it is loaded here rather than at the top.
      const { resolvePattern } = await import("./patternUnits");
      return resolvePattern(value as Pattern, rows);
    })
  ).then((values) => {
    const out: Record<string, any> = { ...opts };
    keys.forEach((k, i) => (out[k] = values[i]));
    return out as O;
  });
}

/**
 * The one channel-type → inference dispatch table, shared by the mark factory
 * (`buildCreatedMark` in withGoFish.ts) and the operator factory
 * (`applyChannels` in marks/createOperator.ts). Each kind says what an
 * already-wrapped value (`datum(...)`) means to it: every kind passes it
 * through as it is, except an area, which roots it ({@link sqrtArea}), and
 * a `dims` bag, which takes one only in a slot.
 *
 * `column` is the channel's resolved {@link ColumnInfo}, computed once per
 * channel from the whole input array (which carries the column types even
 * when `data` is a per-entry slice that does not) and passed down
 * so `inferSize`/`inferPos` don't recompute it per split entry. Only they
 * consume it.
 */
export const CHANNEL_INFER: Record<
  ChannelType,
  (val: any, data: any[], column?: ColumnInfo, site?: string) => any
> = {
  size: (val, data, column, site) => inferSize(val, data, column, site),
  // An area (#972) sums its rows as a size does and hands the mark the
  // square root of the sum, a length linear in the σ that scales it.
  area: (val, data, column, site) =>
    sqrtArea(inferAreaSum(val, data, column, site)),
  pos: (val, data, column, site) => inferPos(val, data, column, site),
  color: (val, data) => inferColor(val, data),
  font: (val, data) => inferFont(val, data),
  raw: (val, data) => inferRaw(val, data),
  // Each slot resolves its own column from `data`: the slots are separate
  // channels that happen to share one option.
  // A wrapped value (`datum(...)`) is one value, not a bag of axis names: it
  // goes in a slot (`dims: { x: datum(5) }`).
  dims: (val: AxisDims<any>, data, _column, site) => {
    if (isValue(val as any))
      throw new Error(
        "A dims option takes axis names, each with a value or an interval " +
          "({ x: datum(5) }, { r: { size: 'value' } }), not one value " +
          "(datum(...))."
      );
    return mapAxisDims(val, (v, slot) =>
      CHANNEL_INFER[axisSlotKind(slot)](v, data, undefined, site)
    );
  },
};

/** How each numeric channel folds its rows. */
const AGGREGATIONS: { readonly [K in ChannelType]?: Aggregation } = {
  size: SIZE,
  area: AREA,
  pos: POSITION,
};

/** Whether an accessor of a `type` channel is the channel's value, whatever
 *  the rows are. */
const isFixed = (type: ChannelType, accessor: unknown): boolean =>
  accessor === undefined ||
  isLiteral(accessor) ||
  isValue(accessor as MaybeValue<unknown>) ||
  (type in AGGREGATIONS
    ? typeof accessor === "number" || isLength(accessor)
    : isResolvedPattern(accessor));

/** What {@link inferOver} reads for a group that has no value. */
const NO_VALUE = Symbol("no value");

/** How {@link inferOver} reads a channel: what it reads for the group at a
 *  place, and the channel's value made of that. */
type GroupReader = {
  readonly read: (g: number) => unknown;
  readonly made: (read: any) => unknown;
};

/** A row's value, a column's (`name`) or a function's, summed over each
 *  group's rows and folded by `agg`, as {@link inferNumeric} does for one
 *  group. */
function foldReader<K, T>(
  agg: Aggregation,
  accessor: any,
  name: string | undefined,
  groups: Split<K, T>,
  column: ColumnInfo,
  site: string
): GroupReader | undefined {
  const { quantity } = column;
  if (quantity?.table !== undefined) return undefined;
  const { list, at, start } = groups.rows();
  if (name !== undefined && !isColumn(list, name)) return undefined;
  const row = rowOf(list);
  const valueAt =
    name === undefined ? (j: number) => accessor(row(j)) : readerOf(list, name);
  agg.check?.(quantity);
  // Every such group would make the same note, and a render keeps it once.
  let noted = !agg.sums || quantity?.column === undefined;
  return {
    read: (g) => {
      const rows = start[g + 1] - start[g];
      if (rows > 1 && !noted) {
        noted = true;
        report(assumedSum(quantity!, site, undefined));
      }
      let sum: any = 0;
      let present = 0;
      for (let j = start[g]; j < start[g + 1]; j++) {
        const v = valueAt(at[j]);
        if (isMissing(v)) continue;
        sum += v;
        present++;
      }
      const folded = agg.parts(sum, present, rows);
      if (folded === undefined) return NO_VALUE;
      return agg === AREA ? sideOf(folded) : folded;
    },
    made:
      agg === AREA
        ? (side) => sideValue(side, quantity)
        : (v) => columnValue(v, column, name),
  };
}

/** The first row's value of each group, a column's (`name`) or a function's,
 *  as {@link inferColor} reads one group's. */
function firstReader<K, T>(
  accessor: any,
  name: string | undefined,
  groups: Split<K, T>
): GroupReader {
  const { list, at, start } = groups.rows();
  const isThere = hasRowOf(list);
  const row = rowOf(list);
  // A string that names no column of the row is the color it says.
  const literal =
    typeof accessor === "string"
      ? { type: "literal", value: accessor }
      : undefined;
  const valueAt =
    name === undefined
      ? (j: number) => accessor(row(j))
      : namedOf(list, name, literal);
  // The groups of a split carry the same column types.
  const typed = groups.at(0);
  return {
    read: (g) =>
      start[g] < start[g + 1] && isThere(at[start[g]])
        ? valueAt(at[start[g]])
        : (literal ?? NO_VALUE),
    made: (v) => colorValue(v, name, typed),
  };
}

/**
 * What {@link CHANNEL_INFER} gives for each group of a split, read off the
 * rows of all the groups at once, so no group's list is made: a column named
 * bare or a function of a row, folded (a size, an area, a position) or read
 * at the first row of each group (a color), and a value that is the same for
 * every group. The rows are read group after group, so a function is called
 * with the same rows in the same order as when each group is inferred
 * alone. With `all`, every group must have a value, and the reading stops at
 * the first that has none.
 *
 * Undefined for any other channel, which is inferred a group at a time: an
 * expression with steps, which reads a group's rows as a list, a column of
 * no one kind, and a column of a table with keys, whose merges are found
 * from what the rows of each group differ in.
 */
export function inferOver<K, T>(
  type: ChannelType,
  accessor: any,
  groups: Split<K, T>,
  column: ColumnInfo,
  site: string,
  all: boolean
): PerGroup<any> | undefined {
  const count = groups.size;
  if (count === 0) return new PerGroup([]);
  if (isFixed(type, accessor))
    return new PerGroup(
      new Array(count).fill(CHANNEL_INFER[type](accessor, [], column, site))
    );
  const name = bareColumn(accessor);
  if (name === undefined && typeof accessor !== "function") return undefined;
  const agg = AGGREGATIONS[type];
  const reader =
    agg !== undefined
      ? foldReader(agg, accessor, name, groups, column, site)
      : type === "color"
        ? firstReader(accessor, name, groups)
        : undefined;
  if (reader === undefined) return undefined;
  const read: unknown[] = new Array(count);
  let none: Uint8Array | undefined;
  for (let g = 0; g < count; g++) {
    const v = reader.read(g);
    if (v !== NO_VALUE) read[g] = v;
    else {
      (none ??= new Uint8Array(count))[g] = 1;
      if (all) break;
    }
  }
  return new PerGroup(read, reader.made, none);
}

/**
 * Whether a channel that was given a value has no value once inferred (the
 * mean of no rows, a field of no first row), by its kind: the one rule the
 * mark factory's no-value-not-drawn rule reads (`buildCreatedMark` in
 * withGoFish.ts). A channel of one value has none when it is undefined. The
 * slots of a `dims` bag are channels of their own, so a bag has none when
 * any slot it was given has none (its inference keeps the slot, undefined).
 */
export function hasNoValue(type: ChannelType, inferred: unknown): boolean {
  if (inferred === undefined) return true;
  if (type !== "dims") return false;
  return Object.values(inferred as AxisDims<unknown>).some((entry) =>
    isAxisInterval(entry)
      ? Object.entries(entry).some(
          ([key, v]) => key !== "embedded" && v === undefined
        )
      : entry === undefined
  );
}
