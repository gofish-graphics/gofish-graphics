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
  checkHasZero,
  checkSummable,
  columnQuantity,
  sqrtQuantity,
  sumQuantity,
  type Quantity,
} from "./measure";
import { Frontend } from "gofish-ir";
import {
  evalFieldValues,
  getFieldOps,
  holdsBatchStep,
  isMissing,
  meanOf,
  resolveGroupSteps,
  sumIn,
  sumOf,
  type FieldExpr,
} from "./fieldExpr";
import type { ValueExpr } from "./groupExpr";
import { readColumnType, type ColumnType } from "./schema";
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
 *  literal, a value) has neither. A value outside the ends the column
 *  declares is an error here (`readColumnType` in schema.ts), so every size,
 *  area and position channel checks the column it reads. */
export const resolveColumn = (data: unknown, accessor: unknown): ColumnInfo => {
  const field = fieldNameOf(accessor);
  if (field === undefined) return {};
  const type = readColumnType(data, field);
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
 * `site` names the mark in a message.
 */
export const inferEntrySize = <T>(
  accessor: string | MaybeValue<number>[] | ((d: T) => number) | undefined,
  data: T[],
  site: string
): MaybeValue<number>[] | undefined => {
  if (accessor === undefined) return undefined;
  if (Array.isArray(accessor)) return givenSizes(accessor, site);
  if (typeof accessor === "function") {
    return data.map((d) => value(accessor(d)));
  }
  if (typeof accessor === "string") {
    const { quantity } = resolveColumn(data, accessor);
    checkHasZero(quantity, site);
    checkSummable(quantity, "A per-row size channel");
    return data.map((d) => value(Number((d as any)[accessor]) || 0));
  }
  return undefined;
};

/** Sizes given as a list, one per entry, as they are: each is drawn from 0,
 *  as a size a channel reads is ({@link checkHasZero}). */
export const givenSizes = <V>(sizes: V[], site: string): V[] => {
  for (const size of sizes) checkHasZero(getQuantity(size), site);
  return sizes;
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
 *
 * This is also where every size is checked to have a zero to be drawn from
 * (`agg.check`, {@link checkHasZero}): every size and area channel of a mark,
 * an operator, a layer and a `dims` bag comes through here, and the quantity
 * of what it draws is known whichever way it was read. The check comes before
 * the sum, whose own error would only say that points do not add up.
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
    if (isValue(accessor)) {
      agg.check?.(getQuantity(accessor), site);
      return accessor as MaybeValue<number>;
    }
    const quantity = column.quantity;
    // A value of a table that declares its keys, named bare, over rows that
    // differ along a key: the rows combine by the column's merges, with no
    // fold written (`combineRows` in merge.ts).
    const bare = bareColumn(accessor);
    if (bare !== undefined && isDeclaredValue(quantity?.table, bare)) {
      agg.check?.(quantity, site);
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
          ? columnValue(
              drawn.value,
              { quantity: drawn.quantity, type: column.type },
              bare
            )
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
    agg.check?.(pipelineQuantity ?? quantity, site);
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
    const of = pipelineQuantity ?? quantity;
    const drawn = folded
      ? { value: values[0] as number | undefined, quantity: of }
      : agg.fold(values, of, quantity);
    if (drawn.value === undefined) return undefined;
    return columnValue(
      drawn.value,
      { quantity: drawn.quantity, type: column.type },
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
 *  given the values' quantity and the quantity of the column they were read or
 *  computed from (`source`), gives the value and the quantity it is an amount
 *  of; whether that fold `sums`; the check on the
 *  quantity the channel draws, if any; and the channel as an error names it
 *  (`where`). */
type Aggregation = {
  fold: (
    values: any[],
    quantity: Quantity | undefined,
    source: Quantity | undefined
  ) => { value: number | undefined; quantity: Quantity | undefined };
  sums: boolean;
  check?: (quantity: Quantity | undefined, site: string) => void;
  where: string;
};

/** A channel that sums the field/function across the data array, missing
 *  values skipped, checking that the column's amounts add (`sumIn`) and that
 *  what it draws has a zero ({@link checkHasZero}). */
const inferSum = (channel: string) =>
  inferNumeric({
    fold: (values, quantity, source) => ({
      // A sum is assumed, which the channel notes (`assumedSum`), only while
      // nothing is declared: neither the unit of what a map computed nor that
      // of the column it read. Any other sum is checked as a written one is.
      value:
        quantity?.undeclared !== undefined && source?.unit === undefined
          ? sumOf(values)
          : sumIn(values, quantity, channel),
      quantity: quantity && sumQuantity(quantity, values),
    }),
    sums: true,
    check: checkHasZero,
    where: channel,
  });

/** Infer a size value (sums the field/function across the data array,
 *  missing values skipped). */
export const inferSize = inferSum("A size channel");

/** Infer a position value (averages the field/function across the data
 *  array, missing values skipped). */
export const inferPos = inferNumeric({
  fold: (values, quantity) => ({
    value: meanOf(values, quantity),
    quantity,
  }),
  sums: false,
  where: "A position channel",
});

/** The sum an area channel encodes: a size channel's sum, since areas add
 *  up (the area of a group is the sum of its rows' areas). */
const inferAreaSum = inferSum("An area channel");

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
  const amount = getValue(area);
  if (!(amount >= 0))
    throw new Error(
      `An area channel's value must be a number of at least 0, but it is ` +
        `${amount}.`
    );
  if (!isValue(area)) return Math.sqrt(amount);
  const quantity = getQuantity(area);
  return new DatumValueImpl(
    Math.sqrt(amount),
    quantity === undefined ? undefined : sqrtQuantity(quantity)
  );
};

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
  const row = data.length > 0 && data[0] != null ? data[0] : undefined;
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
    return row === undefined
      ? { kind: "none" }
      : { kind: "row", value: row[accessor.name], field: accessor.name };
  }
  if (typeof accessor === "function") {
    return row === undefined
      ? { kind: "none" }
      : { kind: "row", value: accessor(row) };
  }
  if (row !== undefined && accessor in row) {
    return { kind: "row", value: row[accessor], field: accessor };
  }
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
        readColumnType(data, field)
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
    const { quantity } = resolveColumn(rows, value);
    await resolveGroupSteps(value, groups, quantity);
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
  const keys = Object.keys(channels ?? {}).filter(
    (k) =>
      holdsBatchAccessor(opts[k]) || isPatternChannel(channels![k], opts[k])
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
