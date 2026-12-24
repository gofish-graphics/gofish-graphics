// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Underlying Space — /internals/core/underlying-space
// </gofish-wiki>

import type { StackBaseline } from "./constraints/distribute";
import type { Baseline } from "../families/baseline";
import { CalendarPartition, loadTemporal, temporal } from "./calendar";
import {
  binCells,
  binStepToJSON,
  checkBinStep,
  spell,
  type BinStep,
  type Cell as LineCell,
} from "./cells";
import { DatumValueImpl, tagArray } from "./data";
import {
  defaultDifference,
  DURATION,
  INSTANT,
  meetInto,
  quoteList,
  type UnitOccurrence,
} from "./measure";
import { continuous, discrete } from "../families/domain";
import { isDistData } from "./dist";
import { Frontend } from "gofish-ir";
import {
  checkConstantMerges,
  checkMergeOption,
  checkTableMerges,
  type MergeOption,
} from "./merge";
import { cycleOf, foldInto, type Cycle } from "../cycle";

/**
 * Column types (#984): `typed(rows, { values })` declares, per column, the
 * traits its values have (`HasLevels`, `HasUnit`, ...). The
 * engine reasons over the traits, never over the builder words that declare
 * them:
 *
 *  - {@link HasLevels}: the column's values are the levels of a finite
 *    domain, declared with a unit's `domain`: `Domain.discrete(levels)`.
 *    Every `by` split over the column lays its groups out in the order of
 *    the list, a categorical color scale over it lists its domain in that
 *    order, and a value outside the list is an error where the levels are
 *    used.
 *  - {@link HasEnds}: the ends of the space the column's numbers live in,
 *    declared with a domain, `Domain.continuous({ min, max })`: the unit's,
 *    or, beside `unit` in a column record, the column's own. A value outside
 *    them is an error where a channel or a split reads the column. The ends
 *    are the default of the scale domain a chart's `scales` states
 *    (`domainRule` in scaleScopes.ts).
 *  - {@link HasOrder}: the levels are ordered, first to last. Declared with
 *    `Trait.ordered()` in the unit's `traits`, or implied by
 *    `Trait.diverging()`. Levels without it are
 *    nominal: they keep the list's order for display, but an ordinal axis
 *    over them treats its groups as unordered (it centers its outer
 *    labels), and they cannot have a midpoint.
 *  - {@link HasMidpoint}: the values diverge from a midpoint. Declared
 *    with `Trait.diverging(midpoint?)` in the unit's `traits`. Over levels
 *    it is a point along their order, it implies `Trait.ordered()`, and a
 *    stack over the column puts its origin (its 0) at it. Over numbers it
 *    is a value, `Trait.diverging(0)`, and a gradient over the column puts
 *    its middle stop there.
 *  - {@link HasCycle}: the two ends of the column's domain are joined.
 *    Declared with `Trait.cyclic()` in the unit's `traits`. Over levels the
 *    last is next to the first, and they are laid out in the list's order.
 *    Over numbers the ends are one value (360° is 0°), every value is read
 *    in one turn, `min` up to but not including `max`, and the unit has no
 *    zero, as with `Trait.point()`. What else reads it: a mean is the mean
 *    direction (`circularMean` in cycle.ts), a line along it closes on an
 *    axis that is a full turn (`closedTurn` in dims.ts), and a
 *    `time.sequence` by it repeats.
 *  - {@link HasUnit}: the column's values are amounts. Declared with a
 *    unit in the column's entry: a {@link Unit} definition (`Unit("USD")`),
 *    which says what unit the values are in and what the unit can do (its
 *    {@link UnitTraits}), or a unit's name alone (`"USD"`), which says
 *    nothing about what the unit can do. Without it a column's unit is
 *    unknown and unifies with any other (`measure.ts`). The unit's traits
 *    belong to the unit, not to the column: every occurrence of one unit's
 *    name is one unit, and their traits meet by one rule
 *    (`meetUnitTraits` in measure.ts), here among one chart's columns and
 *    in the type walk across the figure. A time is a column in a unit read
 *    on a calendar: `Unit.time({ zone })`, the instant, whose `zone` is a
 *    parameter of the unit. A column of JS `Date` values is in it without a
 *    `values` entry. Its values become epoch milliseconds (UTC) when the
 *    chart types its data, and an axis over them is a time axis whose ticks are
 *    calendar cells (calendar.ts). An instant has no zero.
 *  - {@link HasQuantity}: what the column's values are amounts of, its
 *    quantity, when that is not the column's name. Declared with the
 *    `name` of a column record, `{ name: "Pay", unit: USD }`. The quantity
 *    titles the axis and names the unit variable.
 *  - {@link HasDomain}: the interval `[lo, hi]` the column's values span in
 *    the data it was typed with. Never declared: {@link applySchema} computes
 *    it for every column of finite numbers (a time's are epoch
 *    milliseconds), once, before any split, so every group of a split reads
 *    the same domain off its column type. The cells of `field(x).bin(p)` are
 *    over it (cells.ts).
 *  - {@link HasInteger}: the column's values are integers. JS has one number
 *    type, so a JS column never has it; a host's decode attaches it to a
 *    column that arrived as integers (a Python int64 column, decoded from
 *    Arrow), and the host's encode reads it to send the column back as
 *    integers. Nothing in the engine reads it.
 *  - {@link HasCells}: the column's values are cells of a cutting, `bin`,
 *    declared with `Cell(bin)`. A value names the cell that holds it, as
 *    `field(x).bin(bin)` puts a value in its cell, so a split by the column
 *    is a split by `field(x).bin(bin)` (datumProjection.ts): its groups are
 *    the cells over the column's domain, in order. A column of calendar
 *    cells is also a time (`Unit.time()`), whose values name instants.
 *  - {@link HasMerge}: how a value's entries from two cells of a key
 *    combine, declared with its `merge`: one Merge for every key, or a
 *    record of them by key name (the `Merge` family). A key the record does
 *    not name sums. Stored as written; `ast/merge.ts` resolves it.
 *  - {@link HasPer}: the value is a ratio whose bottom is another value
 *    column, declared with its `per`. Along each key it combines as its
 *    bottom gives (`ast/merge.ts`). Stored as written, not expanded, so it
 *    follows the keys the table has.
 *
 * `typed`'s `keys` say which columns together pick out one row. The data
 * array carries their names under {@link TABLE_KEYS}, and the names of the
 * values `typed` declares under {@link TABLE_VALUES}: the columns its
 * `values` names, and a key that new `keys` left out. A column typed any
 * other way (a time inferred from `Date`s, a host's decode) is not
 * declared. {@link applySchema} checks that the rows are unique on the
 * keys.
 *
 * A unit definition ({@link Unit}) stands for every trait but HasQuantity,
 * HasDomain and HasInteger: its name is the column's HasUnit (with CanSum
 * when its traits say `Trait.summable()`), its `domain` is HasLevels or
 * HasEnds,
 * `Trait.ordered()` is HasOrder, `Trait.diverging()` is HasMidpoint
 * and HasOrder, and `Trait.cyclic()` is HasCycle.
 *
 * A column made from another keeps that column's type: the cells of
 * `field(x).bin(p)` are amounts of `x`'s quantity, in `x`'s unit, and a
 * `.count()` is a count.
 *
 * A column type is a record keyed by trait name, so a later trait
 * is one more optional key. The record is also the wire form:
 * {@link columnTypeOf} turns every `values` entry into it, `toJSON` writes
 * the records a data array carries, and `typed` accepts them as they are
 * (that is what arrives from Python, which turns its entries into them the
 * same way).
 *
 * The types ride the data ARRAY under {@link COLUMN_TYPES}: {@link typed}
 * writes them there, `chart` and `derive` read them off the data they are
 * handed, and an operator reads a column's type off the data it splits.
 */

/** One level of a column with a declared domain. */
export type Level = string | number;

/** The trait of a column whose values are the levels of a finite domain,
 *  declared with a unit's `domain` (`Domain.discrete(levels)`). The list's
 *  order is the order its groups are laid out and listed in. */
export type HasLevels = { levels: readonly Level[] };

/** The ends of the space a column's numbers live in, declared with a domain,
 *  `Domain.continuous({ min, max })`. One end alone leaves the other side
 *  open. They are a fact about single values: a total of several is another
 *  quantity, with none (`sumQuantity` in measure.ts). A coordinate of a
 *  space declares the ends of its axis in the same record (`AxisTraits` in
 *  coord.tsx). */
export type HasEnds = { min?: number; max?: number };

/** The trait of a line whose two ends are joined, one turn of it `period`
 *  long. A column declares it with `Trait.cyclic()`, and its `period` is the
 *  length of its domain: `max - min` for numbers ({@link HasEnds}, which also
 *  say where the turn starts), and the number of levels for
 *  {@link HasLevels}. A coordinate of a space declares it too (`AxisTraits`
 *  in coord.tsx), where an axis may show less than one period. */
export type HasCycle = { period: number };

/** The trait of a column whose levels ({@link HasLevels}) are ordered, first
 *  to last (`Trait.ordered()`). It has no options: the order is the levels'
 *  list. It requires {@link HasLevels}. */
export type HasOrder = Record<string, never>;

/** How the keys of a column follow each other: `"ordered"`, first to last
 *  ({@link HasOrder}, or cells), or `"cyclic"`, the last next to the first
 *  ({@link HasCycle}). A split over the column hands it to the ordinal space
 *  it lays out. */
export type KeyOrder = "ordered" | "cyclic";

/** The {@link KeyOrder} the levels of `type` declare, if any. */
export const keyOrderOf = (
  type: ColumnType | undefined
): KeyOrder | undefined =>
  type?.HasOrder !== undefined
    ? "ordered"
    : type?.HasCycle !== undefined && type.HasLevels !== undefined
      ? "cyclic"
      : undefined;

/** The trait of a column whose values diverge from a midpoint, `at`. Over
 *  an order of levels, `at` is a point along the order, in edge
 *  coordinates. 0 is the first level's leading edge, `n` is the last
 *  level's trailing edge (`n` levels), and level `i` spans `[i, i + 1]`, so
 *  2.25 has two levels and a quarter of the third before it.
 *  `Trait.diverging()` defaults it to `n / 2`: the middle of the middle
 *  level when `n` is odd, the boundary between the two middle levels when
 *  it is even. It then requires {@link HasOrder}, and `0 <= at <= n`. Over
 *  numbers (no {@link HasLevels}), `at` is a value, which a gradient over
 *  the column puts its middle stop at. The two are told apart by whether
 *  the column has levels, as an order of levels and an order of numbers
 *  are two kinds of order. */
export type HasMidpoint = { at: number };

/** The trait of a column whose values are integers. It has no options. */
export type HasInteger = Record<string, never>;

/** The trait of a column whose values are amounts in a declared unit:
 *
 *  - `unit`: the unit's name (`Unit("USD")`, or `"USD"`). Two units are the
 *    same when their names are equal, and two different units never share
 *    an axis. A column without this trait has an unknown unit, a unit
 *    variable that unifies with any unit (`measure.ts`).
 *  - `symbol`: what an axis title appends to show the unit, "Pay (USD)". A
 *    unit the user declares has its name as its symbol. The engine's own
 *    units (the "count" of `.count()`) have none, so their axes add nothing.
 *  - `traits`: what the unit can do ({@link UnitTraits}), when it is
 *    known: a {@link Unit} definition's traits, or the engine's own for its
 *    units (an instant has none; a count, a share and a duration add up).
 *    Absent when the unit was declared by its name alone (`"USD"`): what it
 *    can do is unknown, so a sum of it passes, as a sum of a column with no
 *    declared unit does, until an occurrence of the same name that knows it
 *    is met (`meetUnitTraits` in measure.ts).
 *  - `zone`: set when the values are instants read on a calendar
 *    (`Unit.time({ zone })`): epoch milliseconds, UTC, read on the calendar
 *    of the IANA time zone `zone`. The zone decides where calendar cells
 *    start (a day starts at local midnight) and how labels read. It is a
 *    parameter of the unit, not part of its name: two time columns in
 *    different zones are both in the instant, and one axis over both is an
 *    error, since an axis reads one calendar (`unify` in measure.ts, where
 *    the two meet).
 *  - `difference`: the unit of a difference of two values in this one, when
 *    it is not this unit itself: the unit's values are points
 *    (`Trait.point()`), with no zero of their own. A difference of two
 *    instants is a duration (`Unit.duration`), and one of two temperatures
 *    is in "Δ°C", which add up although the points do not. Absent, the unit
 *    has a real zero, and a difference is in the same unit: two amounts in
 *    USD differ by USD (`differenceUnits` in underlyingSpace.ts). So whether
 *    a unit has a zero is this key alone, and a size channel, which draws
 *    from 0, refuses a unit that has it (`checkHasZero` in measure.ts).
 *  - `steps`: the round steps an amount in the unit takes, ascending, which
 *    an axis in the unit ticks and nices to (`ticksIn` and `niceIn` in
 *    steps.ts): a degree goes by 1, 2, 5, 10, 15, 30, 45 and 90. Absent,
 *    the decimal steps, 1, 2 and 5 times a power of ten. Only the engine's
 *    own units set it today (the degree a geo space's coordinates are in).
 */
export type HasUnit = {
  unit: string;
  symbol?: string;
  traits?: UnitTraits;
  zone?: string;
  difference?: HasUnit;
  steps?: readonly number[];
};

/** The trait of a unit whose amounts can be added
 *  (`Unit(name, { traits: [Trait.summable()] })`):
 *  a sum of them is an amount in the same unit, and it starts from 0. It has
 *  no options. The instant, a time's unit, never has it, because two
 *  instants do not add. */
export type CanSum = Record<string, never>;

/** The trait of a column whose values are amounts of the quantity `name`
 *  (`{ name: "Pay", unit: USD }`), when that is not the column's own name.
 *  Columns of one quantity share one unit variable, and the quantity titles
 *  the axis: the five summary columns of a box plot can all be "Pay". */
export type HasQuantity = { name: string };

/** The trait of a column of finite numbers (or instants, as epoch
 *  milliseconds): its DOMAIN, the interval `[lo, hi]` from its least value
 *  to its greatest in the data it was typed with (the chart's data, or a
 *  `derive`'s result), missing values aside. {@link applySchema} computes
 *  it; a split leaf and a `filter`'s result keep it with the rest of the
 *  column's type ({@link copyColumnTypes}), and a `derive` computes its
 *  result's own. A binned key's cells cover it (cells.ts), so every group
 *  of a split over the column has the same cells, whatever rows it holds.
 *  `sorted` gives the same values in order, for the cells of
 *  `Binning.quantiles`, which are quantiles of them: it reads them off the rows
 *  on its first call only, so a column no quantile reads is never copied
 *  or sorted. */
export type HasDomain = {
  lo: number;
  hi: number;
  /** The column's values in the data it was typed with, ascending,
   *  missing values aside. */
  sorted: () => readonly number[];
};

/** The trait of a column whose values are cells of the cutting `bin`
 *  (`Cell(bin)`): what `field(x).bin(bin)` gives. `bin` is what `.bin` takes,
 *  a Calendar value, a product of them, or a `Binning` partition of the
 *  number line. Its wire form holds `bin`'s wire form. */
export type HasCells = { bin: BinStep };

/** The trait of a value column whose entries from two cells of a key combine
 *  as `merge` says: one Merge for every key, or a record of them by key
 *  name, as written in the value's `merge` (`ast/merge.ts`). */
export type HasMerge = { merge: MergeOption };

/** The trait of a value column that is a ratio whose bottom is the value
 *  column `per`, as written in the value's `per` (`ast/merge.ts`). */
export type HasPer = { per: string };

/** A column's type: the traits it has, keyed by trait name. */
export type ColumnType = {
  HasLevels?: HasLevels;
  HasEnds?: HasEnds;
  HasOrder?: HasOrder;
  HasMidpoint?: HasMidpoint;
  HasCycle?: HasCycle;
  HasUnit?: HasUnit;
  HasQuantity?: HasQuantity;
  HasDomain?: HasDomain;
  HasInteger?: HasInteger;
  HasCells?: HasCells;
  HasMerge?: HasMerge;
  HasPer?: HasPer;
};

/** Whether `v` is a time column's value as the engine reads it: epoch
 *  milliseconds, a finite number, or missing (null, undefined). */
const isEpochMs = (v: unknown): boolean =>
  v == null || (typeof v === "number" && Number.isFinite(v));

/** Which values each trait accepts as they stand, without reinterpreting
 *  them, given the trait's own record. A missing value (null, undefined)
 *  fits every trait.
 *
 *  - `HasLevels`: text or numbers, the kinds its levels are. A value outside
 *    the levels still fits, so the levels stay and their stray-level error
 *    fires where they are used.
 *  - `HasEnds`: numbers, and instants and distributions, as `HasUnit`. A
 *    number outside the ends still fits, so the ends stay and their error
 *    fires where the column is read ({@link checkInEnds}).
 *  - `HasOrder`, `HasMidpoint`, `HasCycle`: anything; their values are the
 *    levels' or the ends'.
 *  - `HasUnit`: numbers, the amounts the unit measures. In a unit read on a
 *    calendar (one with a `zone`), an instant: epoch milliseconds (a finite
 *    number) or a valid `Date`. A `Date` is an instant, so turning it into
 *    epoch milliseconds reinterprets nothing; a string is not one, since
 *    reading it needs a zone (only a `typed` entry converts strings).
 *    And a distribution over such amounts (dist.ts's `DistData`, what
 *    `derive(kde(x))` puts in the column), so the column keeps its unit.
 *  - `HasQuantity`: anything; a name says nothing about the values.
 *  - `HasDomain`: numbers from `lo` to `hi`.
 *  - `HasInteger`: integers.
 *  - `HasCells`: numbers, or valid `Date`s: the values a cutting puts in
 *    its cells. A calendar cell's column is also a time, whose `HasUnit`
 *    says which numbers.
 *  - `HasMerge`, `HasPer`: anything; they say how values combine, not what
 *    they are. */
const ACCEPTS: {
  [K in keyof ColumnType]-?: (
    v: unknown,
    c: NonNullable<ColumnType[K]>
  ) => boolean;
} = {
  HasLevels: (v) => v == null || typeof v === "string" || typeof v === "number",
  HasEnds: (v) =>
    v == null || typeof v === "number" || isDistData(v) || isDate(v),
  HasOrder: () => true,
  HasMidpoint: () => true,
  HasCycle: () => true,
  HasUnit: (v, { zone }) =>
    v == null ||
    isDistData(v) ||
    (zone !== undefined ? isEpochMs(v) || isDate(v) : typeof v === "number"),
  HasQuantity: () => true,
  HasDomain: (v, { lo, hi }) =>
    v == null || (typeof v === "number" && lo <= v && v <= hi),
  HasInteger: (v) => v == null || Number.isInteger(v),
  HasCells: (v) => v == null || typeof v === "number" || isDate(v),
  HasMerge: () => true,
  HasPer: () => true,
};

/** Whether `v` is a valid `Date`. */
const isDate = (v: unknown): boolean =>
  v instanceof Date && Number.isFinite(v.getTime());

const TRAITS = Object.keys(ACCEPTS) as (keyof ColumnType)[];

/** The first trait of `type` that does not accept `v` ({@link ACCEPTS}).
 *  In a named unit of levels (`Unit("tone", { domain:
 *  Domain.discrete([...]) })`) the levels are the unit's values, so its
 *  `HasUnit` names them and accepts what the levels do. */
const rejectingTrait = (
  type: ColumnType,
  v: unknown
): keyof ColumnType | undefined =>
  TRAITS.find(
    (k) =>
      type[k] !== undefined &&
      !(k === "HasUnit" && type.HasLevels !== undefined) &&
      !(ACCEPTS[k] as (v: unknown, c: unknown) => boolean)(v, type[k])
  );

/** Whether one value fits a column type as it stands: every trait the type
 *  has accepts it ({@link ACCEPTS}). */
const fitsType =
  (type: ColumnType) =>
  (v: unknown): boolean =>
    rejectingTrait(type, v) === undefined;

/** The column types of a dataset, keyed by column name. */
export type ColumnTypes = Record<string, ColumnType>;

/** The traits of a unit, what its amounts can do, keyed by trait name: a
 *  {@link Unit} definition's, which every column in the unit shares. Whether
 *  the unit has a zero is not here: it has one when it names no
 *  `difference` ({@link HasUnit}). */
export type UnitTraits = { CanSum?: CanSum };

/** A trait that a unit's levels are ordered, first to last
 *  (`Trait.ordered()`): its columns have {@link HasOrder}. It needs a
 *  domain of levels (`Domain.discrete(levels)`). */
export type OrderedTrait = { readonly kind: "ordered" };

/** A trait that a unit's values diverge from a midpoint
 *  (`Trait.diverging(midpoint?)`): its columns have {@link HasMidpoint}.
 *  Over levels it implies {@link OrderedTrait}, so they have
 *  {@link HasOrder} too, and without `midpoint` the midpoint is the middle
 *  of the order. Over numbers `midpoint` is a value, and is required. */
export type DivergingTrait = {
  readonly kind: "diverging";
  readonly midpoint?: number;
};

/** A trait that a unit's amounts add up (`Trait.summable()`): the unit has
 *  {@link CanSum}. */
export type SummableTrait = { readonly kind: "summable" };

/** A trait that a unit's values are points, with no zero of their own
 *  (`Trait.point()`): the unit names the unit of their differences
 *  (`HasUnit.difference`). `difference` is that unit; without it the unit is
 *  made, "Δ" and the unit's name, and adds up. */
export type PointTrait = {
  readonly kind: "point";
  readonly difference?: Unit;
};

/** A trait that the two ends of a unit's domain are joined
 *  (`Trait.cyclic()`): its columns have {@link HasCycle}, whose period is
 *  the length of the domain. It needs a domain of levels, or of numbers with
 *  both ends. Over numbers it implies {@link PointTrait}: a turn that starts
 *  again has no zero. */
export type CyclicTrait = { readonly kind: "cyclic" };

/** A trait of a unit's values, one entry of a unit definition's
 *  `traits` (the `Trait` family, `families/trait.ts`). */
export type Trait =
  | OrderedTrait
  | DivergingTrait
  | SummableTrait
  | PointTrait
  | CyclicTrait;

/** The kinds of {@link Trait}. */
const TRAIT_KINDS: readonly Trait["kind"][] = [
  "ordered",
  "diverging",
  "summable",
  "point",
  "cyclic",
];

/** A finite domain of levels, in the order to lay them out in
 *  (`Domain.discrete(levels)`). The levels are ordered only when the unit
 *  lists `Trait.ordered()`. */
export type LevelsDomain = {
  readonly kind: "discrete";
  readonly levels: readonly Level[];
};

/** The numbers from `min` to `max` (`Domain.continuous({ min, max })`). A side
 *  left out is open. */
export type IntervalDomain = {
  readonly kind: "continuous";
  readonly min?: number;
  readonly max?: number;
};

/** What a unit's values are, a unit definition's `domain` (the `Domain`
 *  family, `families/domain.ts`). */
export type Domain = LevelsDomain | IntervalDomain;

/** What a unit definition takes besides its name: its `domain`, what its
 *  values are, and its `traits`, the traits they have. */
export type UnitOptions = {
  /** The unit's values: `Domain.discrete(levels)`, or
   *  `Domain.continuous({ min, max })`. Without it, a named unit's values are
   *  amounts (numbers) with no ends. */
  domain?: Domain;
  /** The traits of the unit's values: `Trait.ordered()`,
   *  `Trait.diverging(midpoint?)`, `Trait.summable()`,
   *  `Trait.point({ difference? })`, `Trait.cyclic()`. */
  traits?: readonly Trait[];
};

/** The traits a unit definition gives every column in it: its name's
 *  {@link HasUnit}, its domain's {@link HasLevels} or {@link HasEnds}, and
 *  the traits its `traits` declare. */
export type UnitType = Pick<
  ColumnType,
  "HasUnit" | "HasLevels" | "HasEnds" | "HasOrder" | "HasMidpoint" | "HasCycle"
>;

/**
 * A unit definition (`Unit("USD", { traits: [Trait.summable()] })`,
 * `Unit.time()`): the traits every column in the unit has (`type`). It is
 * immutable, and is meant to be declared once and used by every column in
 * the unit.
 *
 * A unit is also a function: called with a value, it gives a value of the
 * unit that no column supplied (`Tone("muted")`, `USD(1200)`), which a
 * channel takes where it takes a field ({@link unitValue}).
 */
export class UnitDefinition {
  declare readonly type: UnitType;
  constructor(type: UnitType) {
    for (const c of Object.values(type)) freezeDeep(c);
    Object.freeze(type);
    // The instance is the function that makes the unit's values, with this
    // class's prototype, so it is still a `UnitDefinition`.
    const unit = ((value: Level) =>
      unitValue(unit as unknown as UnitDefinition, value)) as unknown as {
      type: UnitType;
    };
    Object.setPrototypeOf(unit, new.target.prototype);
    // A function's own `name` and `length` would hide the unit's.
    delete (unit as { name?: unknown }).name;
    delete (unit as { length?: unknown }).length;
    Object.defineProperty(unit, "type", { value: type, enumerable: true });
    Object.freeze(unit);
    return unit as unknown as UnitDefinition;
  }

  /** The definition whose traits are `type`, typed as the function it is
   *  ({@link Unit}). */
  static of(type: UnitType): Unit {
    return new UnitDefinition(type) as Unit;
  }

  /** The unit's name, if it has one: two units are the same when their
   *  names are equal. */
  get name(): string | undefined {
    return this.type.HasUnit?.unit;
  }
}

/** Freeze a trait record and every record and list in it, so every column in
 *  a unit shares the one record. */
function freezeDeep(value: unknown): void {
  if (value === null || typeof value !== "object") return;
  for (const v of Object.values(value)) freezeDeep(v);
  Object.freeze(value);
}

/** A unit definition ({@link UnitDefinition}), which is also the function
 *  that makes its values ({@link unitValue}). */
export type Unit = UnitDefinition & ((value: Level) => DatumValueImpl);

/** How a value of a unit is written in a message. */
const levelText = (v: unknown): string => JSON.stringify(v) ?? String(v);

/**
 * `unit(value)`: a value of `unit` that no column supplied, written by hand
 * (`Tone("muted")`, `USD(1200)`). A channel takes it where it takes a
 * field's value: it is looked up in the scale of its unit, found by the same
 * walk as any mark's scale, and is drawn as a value of a column in the unit
 * would be. It never joins the domain the scale collects from the data: the
 * unit declares its values. In a cyclic unit it is read in one turn, as a
 * column's values are (`Degrees(370)` is 10). It records the unit's type and no column
 * (`getValueFieldType`, {@link isUnitValue}), and, for a unit with a name,
 * the unit as its quantity, so a size channel joins it to the unit's
 * columns. The value must be one the unit has: one of its levels, or a
 * number within its ends.
 */
export function unitValue(
  unit: UnitDefinition,
  written: Level
): DatumValueImpl {
  const type = unit.type;
  const who = unitWho(unit.name);
  const cycle = cycleOf(type);
  const value =
    cycle !== undefined && typeof written === "number"
      ? foldInto(cycle, written)
      : written;
  const levels = type.HasLevels?.levels;
  if (levels !== undefined && !levels.includes(value))
    throw new Error(
      `${who}(${levelText(value)}): the unit's values are ` +
        `${levels.map(levelText).join(", ")}.`
    );
  if (levels === undefined && rejectingTrait(type, value) !== undefined)
    throw new Error(
      `${who}(${levelText(value)}): a value of the unit is a number.`
    );
  if (type.HasEnds !== undefined && !inEnds(type.HasEnds, value))
    throw new Error(
      `${who}(${levelText(value)}): the unit's values are ` +
        `${endsText(type.HasEnds)}.`
    );
  return new DatumValueImpl(
    value,
    type.HasUnit === undefined
      ? undefined
      : {
          unit: type.HasUnit,
          ...(type.HasEnds !== undefined ? { ends: type.HasEnds } : {}),
          ...(cycle !== undefined ? { cycle } : {}),
        },
    undefined,
    undefined,
    undefined,
    type
  );
}

/** Whether `v` is a value of a unit written by hand ({@link unitValue}):
 *  it has a unit's type and was read from no column. */
export const isUnitValue = (v: unknown): v is DatumValueImpl =>
  v instanceof DatumValueImpl &&
  v.field === undefined &&
  v.fieldType !== undefined;

/** How the unit `name` is written in a message. */
const unitWho = (name: string | undefined): string =>
  name === undefined ? "Unit" : `Unit(${JSON.stringify(name)})`;

/**
 * A unit: `Unit(name, { domain, traits })`, or `Unit({ domain, traits })`
 * with no name. Its name (`"USD"`, `"mm"`) is its identity: two units are
 * the same when their names are equal, and a unit the user names has its
 * name as its symbol, which an axis title appends ("Pay (USD)"). Its
 * `domain` is which values it has, a list of levels or the ends its numbers
 * live between, and its `traits` the
 * traits its values have (the `Trait` family). A unit with a domain
 * but no name is a type of levels for the columns that use it, with no
 * unit for an axis to show.
 */
export function Unit(name: string, options?: UnitOptions): Unit;
export function Unit(options: UnitOptions): Unit;
export function Unit(
  nameOrOptions: string | UnitOptions,
  options?: UnitOptions
): Unit {
  if (typeof nameOrOptions === "string")
    return UnitDefinition.of(unitTypeOf(nameOrOptions, options ?? {}));
  // Python's `Unit` raises the same message, with code spelled in Python.
  if (
    options !== undefined ||
    nameOrOptions === null ||
    typeof nameOrOptions !== "object" ||
    Array.isArray(nameOrOptions)
  )
    throw new Error(
      `Unit: the name must be a string, got ${String(nameOrOptions)}`
    );
  return UnitDefinition.of(unitTypeOf(undefined, nameOrOptions));
}

/** The traits of the unit `name` with `options` ({@link UnitType}),
 *  checked. Python's `Unit` raises the same messages, with code spelled in
 *  Python. */
function unitTypeOf(name: string | undefined, options: UnitOptions): UnitType {
  const who = unitWho(name);
  if (options === null || typeof options !== "object" || Array.isArray(options))
    throw new Error(
      `${who}: the options must be { domain, traits }, got ${String(options)}.`
    );
  const unknown = Object.keys(options).filter(
    (k) => k !== "domain" && k !== "traits"
  );
  if (unknown.length > 0)
    throw new Error(
      `${who} has the unknown ${unknown.length === 1 ? "option" : "options"} ` +
        `${unknown.map((k) => JSON.stringify(k)).join(", ")}. A unit takes ` +
        `domain and traits.`
    );
  const { domain, traits = [] } = options;
  const { HasLevels: levels, HasEnds: ends } = domainType(who, domain);
  if (!Array.isArray(traits))
    throw new Error(`${who}: traits must be a list of Trait values.`);
  const kinds = new Set<Trait["kind"]>();
  let midpoint: number | undefined;
  let pointDifference: Unit | undefined;
  for (const trait of traits) {
    const kind = (trait as { kind?: unknown } | null)?.kind;
    if (!TRAIT_KINDS.includes(kind as Trait["kind"]))
      throw new Error(
        `${who} has the trait ${JSON.stringify(trait) ?? String(trait)}. A ` +
          `unit's traits are Trait.ordered(), Trait.diverging(), ` +
          `Trait.summable(), Trait.point() and Trait.cyclic().`
      );
    if (kinds.has(kind as Trait["kind"]))
      throw new Error(`${who} lists Trait.${String(kind)}() twice.`);
    kinds.add(kind as Trait["kind"]);
    if (kind === "diverging") midpoint = (trait as DivergingTrait).midpoint;
    if (kind === "point") pointDifference = (trait as PointTrait).difference;
  }
  // A unit of numbers that diverge from a value needs neither a name nor
  // levels: the midpoint is what it says.
  if (name === undefined && domain === undefined && !kinds.has("diverging"))
    throw new Error(
      `Unit needs a name, a domain, or both: Unit("USD"), ` +
        `Unit({ domain: Domain.discrete(["low", "high"]) }).`
    );
  // Over levels, Trait.diverging() implies Trait.ordered(): a midpoint is a
  // point along an order. Listing both is allowed. Over numbers, which are
  // already ordered, the midpoint is a value.
  const ordered =
    kinds.has("ordered") || (kinds.has("diverging") && levels !== undefined);
  if (kinds.has("ordered") && levels === undefined)
    throw new Error(
      `${who}: Trait.ordered() needs a domain of levels to order: ` +
        `Unit(${name === undefined ? "" : `"${name}", `}{ domain: Domain.discrete(levels), traits: [Trait.ordered()] }). ` +
        `A unit of numbers is already ordered, so it takes no ` +
        `Trait.ordered().`
    );
  if (kinds.has("diverging") && levels === undefined && midpoint === undefined)
    throw new Error(
      `${who}: Trait.diverging() on a unit of numbers needs the value they ` +
        `diverge from: Trait.diverging(0). Only an order of levels has a ` +
        `middle of its own.`
    );
  if (kinds.has("summable") && name === undefined)
    throw new Error(
      `Unit: Trait.summable() needs a name. Whether amounts add up belongs ` +
        `to their unit, which is known by its name: ` +
        `Unit("USD", { traits: [Trait.summable()] }).`
    );
  if (kinds.has("point"))
    checkPoint(who, name, levels, kinds.has("summable"), pointDifference);
  // Over numbers, Trait.cyclic() implies Trait.point(): a line whose ends are
  // joined has no zero, and a difference of two of its values is a turn, an
  // amount of its own. Listing both is allowed.
  const points =
    kinds.has("point") || (kinds.has("cyclic") && levels === undefined);
  const type: UnitType = {
    ...(name !== undefined
      ? {
          HasUnit: {
            unit: name,
            symbol: name,
            traits: kinds.has("summable") ? { CanSum: {} } : {},
            ...(points
              ? {
                  difference:
                    pointDifference?.type.HasUnit ?? defaultDifference(name),
                }
              : {}),
          },
        }
      : {}),
    ...(levels !== undefined ? { HasLevels: levels } : {}),
    ...(ends !== undefined ? { HasEnds: ends } : {}),
    ...(ordered ? { HasOrder: {} } : {}),
  };
  if (kinds.has("diverging")) {
    const at = midpoint ?? levels!.levels.length / 2;
    if (levels !== undefined) checkMidpointOnOrder(levels.levels, at);
    else checkMidpointValue(at, ends);
    type.HasMidpoint = { at };
  }
  if (kinds.has("cyclic")) {
    type.HasCycle = { period: periodOf(type) };
    checkCycle(who, type);
  }
  checkLevelsFit(who, type);
  return type;
}

/** The length of the domain of `type`, one turn of a loop over it: how many
 *  levels it has, or its last number less its first (NaN when an end is
 *  open). */
const periodOf = ({ HasLevels: levels, HasEnds: ends }: ColumnType): number =>
  levels !== undefined
    ? levels.levels.length
    : (ends?.max ?? NaN) - (ends?.min ?? NaN);

/** The rules on a type with {@link HasCycle}, of a unit or of a column from
 *  the wire: it has a domain of levels or of numbers with both ends, one
 *  turn long; it has no first or last, no midpoint and no sum; and over
 *  numbers it is in a named unit with no zero. Python's `Unit` raises the
 *  same messages, with code spelled in Python. */
function checkCycle(who: string, type: ColumnType): void {
  const { HasLevels: levels, HasCycle: cycle, HasUnit: unit } = type;
  if (Number.isNaN(periodOf(type)))
    throw new Error(
      `${who}: Trait.cyclic() joins the two ends of a domain, so it needs ` +
        `Domain.discrete(levels), or Domain.continuous({ min, max }) with ` +
        `both ends.`
    );
  if (type.HasMidpoint !== undefined)
    throw new Error(
      `${who} has both Trait.cyclic() and Trait.diverging(). A loop has no ` +
        `two sides, so it has no midpoint to diverge from.`
    );
  if (type.HasOrder !== undefined)
    throw new Error(
      `${who} has both Trait.cyclic() and Trait.ordered(). A loop has ` +
        `neighbors but no first or last. Its levels are laid out in the ` +
        `order of the domain without Trait.ordered().`
    );
  if (unit?.traits?.CanSum !== undefined)
    throw new Error(
      `${who} has both Trait.cyclic() and Trait.summable(). Two places on a ` +
        `loop do not add up (two directions, two hours of the day); only ` +
        `their differences do.`
    );
  if (levels === undefined && unit?.difference === undefined)
    throw new Error(
      `${who}: Trait.cyclic() over numbers needs a unit with a name. The ` +
        `unit of a turn, a difference of two of its values, is named after ` +
        `it: Unit("°", { domain: Domain.continuous({ min: 0, max: 360 }), ` +
        `traits: [Trait.cyclic()] }).`
    );
  if (cycle?.period !== periodOf(type))
    throw new Error(
      `${who} has HasCycle ${JSON.stringify(cycle)}, but one turn is as ` +
        `long as the domain, ${periodOf(type)}.`
    );
}

/** The trait the domain `domain` of `who` declares: {@link HasLevels} for a
 *  list of levels, {@link HasEnds} for an interval, neither for no domain. A
 *  domain written as a record, not with `Domain`, gets the same checks. */
function domainType(
  who: string,
  domain: Domain | undefined
): Pick<ColumnType, "HasLevels" | "HasEnds"> {
  if (domain === undefined) return {};
  if (domain !== null && typeof domain === "object") {
    if (domain.kind === "discrete" && Array.isArray(domain.levels))
      return { HasLevels: { levels: [...discrete(domain.levels).levels] } };
    if (domain.kind === "continuous") {
      const { kind: _, ...ends } = domain;
      const { kind: __, ...checked } = continuous(ends);
      return { HasEnds: checked };
    }
  }
  throw new Error(
    `${who}: domain must be a Domain: Domain.discrete(levels) or ` +
      `Domain.continuous({ min, max }), got ` +
      `${JSON.stringify(domain) ?? String(domain)}.`
  );
}

/** The ends of a column in a unit, `unit` the unit's and `own` the ones its
 *  record states. Both are facts about the column's values, so both hold: on
 *  each side the end that leaves less room. Ends that leave none contradict
 *  each other, an error. */
function meetEnds(
  who: string,
  unit: HasEnds | undefined,
  own: HasEnds | undefined
): HasEnds | undefined {
  if (unit === undefined) return own;
  if (own === undefined) return unit;
  const min = Math.max(unit.min ?? -Infinity, own.min ?? -Infinity);
  const max = Math.min(unit.max ?? Infinity, own.max ?? Infinity);
  if (!(min < max))
    throw new Error(
      `${who} has a domain of numbers ${endsText(own)}, but its unit's ` +
        `numbers are ${endsText(unit)}, so no two values are in both.`
    );
  return {
    ...(min > -Infinity ? { min } : {}),
    ...(max < Infinity ? { max } : {}),
  };
}

/** Whether `v` is within `ends`, its ends included. */
export const inEnds = ({ min, max }: HasEnds, v: unknown): boolean =>
  typeof v !== "number" ||
  !((min !== undefined && v < min) || (max !== undefined && v > max));

/** `ends` in a message: "from 0 to 1", "at least 0", "at most 100". */
export const endsText = ({ min, max }: HasEnds): string =>
  min === undefined
    ? `at most ${max}`
    : max === undefined
      ? `at least ${min}`
      : `from ${min} to ${max}`;

/** How `Domain.continuous` writes `ends`, in a message. */
const domainText = (ends: HasEnds): string =>
  `Domain.continuous({ ${(["min", "max"] as const)
    .filter((k) => ends[k] !== undefined)
    .map((k) => `${k}: ${ends[k]}`)
    .join(", ")} })`;

/**
 * Check that the values of `column` in `rows` are within the ends its type
 * declares ({@link HasEnds}), where a channel or a split reads it: the rule a
 * stray level gets ({@link strayLevelsError}), so a `filter` in the flow can
 * drop a value first. The interval the column's values span
 * ({@link HasDomain}) settles it with no scan when it is within the ends,
 * since a filter only narrows it.
 */
function checkInEnds(column: string, type: ColumnType, rows: unknown): void {
  const { HasEnds: ends, HasDomain: spans } = type;
  if (ends === undefined || !Array.isArray(rows)) return;
  if (spans !== undefined && inEnds(ends, spans.lo) && inEnds(ends, spans.hi))
    return;
  const strays = new Set<unknown>();
  for (const row of rows)
    if (row != null && typeof row === "object" && !inEnds(ends, row[column]))
      strays.add(row[column]);
  if (strays.size === 0) return;
  const shown = [...strays].slice(0, 5).map(String).join(", ");
  const one = strays.size === 1;
  throw new Error(
    `typed: column "${column}" has ${one ? "a value" : "values"} outside its ` +
      `ends: ${shown}${strays.size > 5 ? ", ..." : ""}. HasEnds (declared ` +
      `with ${domainText(ends)}) says every value of the column is ` +
      `${endsText(ends)}, so fix the ${one ? "value" : "values"} or the ` +
      `ends, filter those rows out, or, if a derive changed the values, type ` +
      `the derive's result: \`derive((rows) => typed(..., { values }))\`.`
  );
}

/** The type of `column` in `rows`, as a channel or a split that reads it
 *  takes it: {@link columnType}, with the values it reads checked against the
 *  column's ends ({@link checkInEnds}). */
export const readColumnType = (
  rows: unknown,
  column: string | undefined
): ColumnType | undefined => {
  const type = columnType(rows, column);
  if (type?.HasEnds !== undefined) checkInEnds(column!, type, rows);
  return type;
};

/** The rules on a unit with `Trait.point()`: it has a name, its values are
 *  numbers, they do not add up, and the unit of their differences, when it
 *  is given, is one whose amounts do. Python's `Unit` raises the same
 *  messages, with code spelled in Python. */
function checkPoint(
  who: string,
  name: string | undefined,
  levels: HasLevels | undefined,
  summable: boolean,
  difference: unknown
): void {
  if (name === undefined)
    throw new Error(
      `Unit: Trait.point() needs a name. The unit of the differences of its ` +
        `points is named after it: Unit("°C", { traits: [Trait.point()] }).`
    );
  if (levels !== undefined)
    throw new Error(
      `${who}: Trait.point() is for a unit of numbers, but its domain is a ` +
        `list of levels, and two levels have no difference.`
    );
  if (summable)
    throw new Error(
      `${who} has both Trait.point() and Trait.summable(). Two points do ` +
        `not add up (two dates, two temperatures); only their differences ` +
        `do. Keep Trait.summable() for amounts, which have a real zero.`
    );
  if (
    difference !== undefined &&
    !(
      difference instanceof UnitDefinition &&
      difference.type.HasUnit?.traits?.CanSum !== undefined
    )
  )
    throw new Error(
      `${who}: Trait.point()'s difference must be a Unit whose amounts add ` +
        `up, since the differences of points do: ` +
        `Unit("Δ${name}", { traits: [Trait.summable()] }).`
    );
}

/** The unit of instants read on the calendar of `zone`, an IANA time zone
 *  (`"UTC"` by default). A column in it is a time: a value may be an ISO 8601
 *  string ("2024-03-05" is the start of that day in `zone`; a string without
 *  an offset is a wall-clock time in `zone`), a `Date`, or epoch
 *  milliseconds, and an axis over it is a time axis. Instants do not add up;
 *  a difference of two is in {@link Unit.duration}. A column of JS `Date`
 *  values is in `Unit.time()` without a `typed` entry. */
Unit.time = ({ zone = "UTC" }: { zone?: string } = {}): Unit =>
  UnitDefinition.of({ HasUnit: { ...INSTANT, zone } });

/** The unit of a span of time, a difference of two instants
 *  ({@link Unit.time}). Durations add up. */
Unit.duration = UnitDefinition.of({ HasUnit: DURATION });

/** A column record in `typed`'s `values`: the quantity the column's values
 *  are amounts of (`name`, `HasQuantity`), the unit they are in (`unit`): a
 *  {@link Unit} definition, which gives the column every trait of the
 *  unit's type ({@link UnitType}), or a unit's name alone; the ends its own
 *  numbers live between (`domain`, {@link HasEnds}), when they are not its
 *  unit's (revenue and profit are both in USD, and only revenue stops at 0);
 *  and how its
 *  entries from two cells of a key combine: `merge` ({@link HasMerge}), one
 *  Merge for every key or a record of them by key name, or `per`
 *  ({@link HasPer}), the value column that is its bottom. */
export type ColumnRecord = {
  name?: string;
  unit?: Unit | string;
  domain?: IntervalDomain;
  merge?: MergeOption;
  per?: string;
};

/** The keys a {@link ColumnRecord} takes. */
const RECORD_KEYS: readonly string[] = [
  "name",
  "unit",
  "domain",
  "merge",
  "per",
];

/**
 * The type of a column whose values are cells of a cutting
 * (`Cell(Calendar.month)`): what {@link Cell} returns, and an entry of
 * `typed`'s `keys` or `values`. `type` is the column's traits: its
 * {@link HasCells}, and for calendar cells the time's {@link HasUnit}.
 */
export class CellDefinition {
  constructor(readonly type: ColumnType) {
    Object.freeze(type);
    Object.freeze(this);
  }

  toString(): string {
    return `Cell(${spell(this.type.HasCells!.bin)})`;
  }
}

/** Whether `bin` cuts the time line: a Calendar value, or a product of
 *  them. */
const isCalendarStep = (bin: BinStep): boolean =>
  Array.isArray(bin) || bin instanceof CalendarPartition;

/** The traits of a column of cells of `bin`: {@link HasCells}, and for a
 *  cutting of time, the time's unit (`Unit.time()`, UTC), since its values
 *  name instants. */
const cellType = (bin: BinStep): ColumnType => ({
  HasCells: { bin },
  ...(isCalendarStep(bin) ? Unit.time().type : {}),
});

/** One cell of a line, the value a label formatter receives (cells.ts). */
export type Cell = LineCell;

/**
 * The type of a column whose values are already cells of the cutting `bin`,
 * for `typed`'s `keys` or `values`: `Cell(Calendar.year)`,
 * `Cell([Calendar.year, Calendar.month])`, `Cell(Binning.step(10))`. `bin`
 * is anything `field(x).bin(...)` takes, and the column behaves as the
 * column `field(x).bin(bin)` gives: a split by it is a split by its cells.
 * A value names the cell that holds it: a number, or for a calendar cutting
 * an instant (an ISO 8601 string, such as "2026-01" for January 2026, a
 * `Date`, or epoch milliseconds).
 */
export function Cell(bin: BinStep): CellDefinition {
  return new CellDefinition(cellType(checkBinStep(bin, "Cell")));
}

/** What `typed`'s `keys` and `values` take per column: a column record, or
 *  one of its two shorthands: a {@link Unit} for `{ unit }`, and a unit's name for
 *  `{ unit: name }`; or the type of a column of cells, `Cell(bin)`. `{}` says
 *  nothing about the column. The engine also reads the record of traits every entry
 *  stands for (the wire form, which Python sends), which is not a user form.
 *  The interval a column's values span ({@link HasDomain}) is computed from
 *  them, never declared; the ends of the space they live in
 *  ({@link HasEnds}) are. */
export type ColumnEntry =
  | Unit
  | string
  | CellDefinition
  | ColumnRecord
  | Omit<ColumnType, "HasDomain">;

/** The traits of a column in `unit`: a definition's ({@link UnitType}), or
 *  a name alone, whose traits are unknown. */
const unitType = (unit: Unit | string): ColumnType =>
  typeof unit === "string" ? { HasUnit: { unit, symbol: unit } } : unit.type;

/** The record of traits an entry stands for, before any check: a
 *  unit's ({@link unitType}), a `Cell`'s, a column record's, or the record
 *  itself (the wire form). An object with any other key throws. */
function traitsOf(who: string, entry: ColumnEntry): ColumnType {
  if (entry instanceof UnitDefinition || typeof entry === "string")
    return unitType(entry);
  if (entry instanceof CellDefinition) return entry.type;
  if (entry === null || typeof entry !== "object")
    throw new Error(
      `${who} has the entry ${String(entry)}. A column's entry is a Unit, a ` +
        `unit's name, a Cell, or a column record { name, unit }.`
    );
  const keys = Object.keys(entry);
  if (keys.every((k) => (TRAITS as string[]).includes(k))) {
    checkWireRecord(who, entry as Record<string, unknown>);
    return entry as ColumnType;
  }
  const unknown = keys.filter((k) => !RECORD_KEYS.includes(k));
  if (unknown.length > 0)
    throw new Error(
      `${who} has the unknown ${unknown.length === 1 ? "key" : "keys"} ` +
        `${unknown.map((k) => JSON.stringify(k)).join(", ")}. A column ` +
        `record takes name, unit, domain, merge and per: { name: "Pay", unit: ` +
        `Unit("USD") }.`
    );
  const { name, unit, domain, merge, per } = entry as ColumnRecord;
  if (name !== undefined && typeof name !== "string")
    throw new Error(`${who} has the name ${String(name)}, which is not text.`);
  if (
    unit !== undefined &&
    typeof unit !== "string" &&
    !(unit instanceof UnitDefinition)
  )
    throw new Error(
      `${who} has the unit ${String(unit)}, which is neither a Unit nor a ` +
        `unit's name.`
    );
  const own = domainType(who, domain);
  if (own.HasLevels !== undefined)
    throw new Error(
      `${who} has a domain of levels. Levels are its unit's: ` +
        `{ unit: Unit({ domain: Domain.discrete(levels) }) }. A column's own ` +
        `domain is the ends of its numbers, Domain.continuous({ min, max }).`
    );
  const ofUnit = unit !== undefined ? unitType(unit) : {};
  if (own.HasEnds !== undefined && ofUnit.HasCycle !== undefined)
    throw new Error(
      `${who} has a domain of its own, but its unit has Trait.cyclic(), and ` +
        `the unit's domain is the loop. For a loop cut at another place, ` +
        `define another unit.`
    );
  const ends = meetEnds(who, ofUnit.HasEnds, own.HasEnds);
  return {
    ...(name !== undefined ? { HasQuantity: { name } } : {}),
    ...ofUnit,
    ...(ends !== undefined ? { HasEnds: ends } : {}),
    ...(merge !== undefined ? { HasMerge: { merge } } : {}),
    ...(per !== undefined ? { HasPer: { per } } : {}),
  };
}

/** The keys a trait's record takes, `true` each: a table the compiler keeps
 *  in step with the trait's type, since a key the type has and the table
 *  lacks, or one the table has and the type lacks, is a type error. A trait
 *  with no options (`Record<string, never>`) takes none. */
type KeysOf<T> = string extends keyof T
  ? Record<string, never>
  : Record<keyof T, true>;

/** The keys of each column trait's record ({@link KeysOf}). */
const TRAIT_KEYS: {
  [K in keyof ColumnType]-?: KeysOf<NonNullable<ColumnType[K]>>;
} = {
  HasLevels: { levels: true },
  HasEnds: { min: true, max: true },
  HasOrder: {},
  HasMidpoint: { at: true },
  HasCycle: { period: true },
  HasUnit: {
    unit: true,
    symbol: true,
    traits: true,
    zone: true,
    difference: true,
    steps: true,
  },
  HasQuantity: { name: true },
  HasDomain: { lo: true, hi: true, sorted: true },
  HasInteger: {},
  HasCells: { bin: true },
  HasMerge: { merge: true },
  HasPer: { per: true },
};

/** The keys of each unit trait's record ({@link KeysOf}). */
const UNIT_TRAIT_KEYS: {
  [K in keyof UnitTraits]-?: KeysOf<NonNullable<UnitTraits[K]>>;
} = { CanSum: {} };

/** What is wrong with one record of a wire column type: at `at`, a value
 *  that is not a record, or keys the record does not take (`takes`). */
type Stray = { at: string; takes: object } & (
  | { value: unknown }
  | { unknown: string[] }
);

/** What is wrong with the record `record` at `at`, which takes the keys of
 *  `takes`: that it is not a record, or the keys it does not take, or else
 *  what is wrong inside it (`inner`, per key). */
function straysOf(
  at: string,
  record: unknown,
  takes: object,
  inner: (key: string, value: unknown) => Stray[] = () => []
): Stray[] {
  if (!Frontend.isPlainObject(record)) return [{ at, takes, value: record }];
  const unknown = Object.keys(record).filter((k) => !Object.hasOwn(takes, k));
  if (unknown.length > 0) return [{ at, takes, unknown }];
  return Object.entries(record).flatMap(([k, v]) =>
    v === undefined ? [] : inner(k, v)
  );
}

/** What is wrong with a wire `HasUnit` at `at`: its own keys, its `traits`,
 *  a record keyed by unit trait name, and its `difference`, a `HasUnit`. */
const unitStrays = (at: string, unit: unknown): Stray[] =>
  straysOf(at, unit, TRAIT_KEYS.HasUnit, (key, value) =>
    key === "traits"
      ? straysOf(`${at}.traits`, value, UNIT_TRAIT_KEYS, (trait, record) =>
          straysOf(
            `${at}.traits.${trait}`,
            record,
            UNIT_TRAIT_KEYS[trait as keyof UnitTraits]
          )
        )
      : key === "difference"
        ? unitStrays(`${at}.difference`, value)
        : []
  );

/** The rule that a wire column type (keyed by trait name, as Python sends
 *  it) has only the keys of the types: each trait's record has only its
 *  own keys ({@link TRAIT_KEYS}), and a `HasUnit`'s `traits` is a record
 *  keyed by unit trait name ({@link UNIT_TRAIT_KEYS}). Without it a
 *  misspelled key would be dropped without a word, and what it said with
 *  it: a unit whose traits are misspelled skips the sum check. */
function checkWireRecord(who: string, type: Record<string, unknown>): void {
  const [stray] = Object.entries(type).flatMap(([trait, record]) =>
    record === undefined
      ? []
      : trait === "HasUnit"
        ? unitStrays(trait, record)
        : straysOf(trait, record, TRAIT_KEYS[trait as keyof ColumnType])
  );
  if (stray === undefined) return;
  const names = Object.keys(stray.takes);
  const takes = names.length === 0 ? "{}" : `{ ${names.join(", ")} }`;
  const what =
    "unknown" in stray
      ? `the unknown ${stray.unknown.length === 1 ? "key" : "keys"} ` +
        stray.unknown.map((k) => JSON.stringify(`${stray.at}.${k}`)).join(", ")
      : `the ${stray.at} ${JSON.stringify(stray.value)}, which is not a record`;
  throw new Error(
    `${who} has ${what}. ${stray.at} is a record ${takes}. A Unit writes ` +
      `these records: Unit("USD", { traits: [Trait.summable()] }).`
  );
}

/** The record a `values` entry stands for ({@link traitsOf}), checked for the
 *  rules `Unit` enforces (a record from the wire, as Python sends it, is
 *  not a `Unit`): its ends must be ends of numbers, its levels must fit
 *  ({@link checkLevelsFit}), an order
 *  needs levels, a midpoint needs an order and must lie on it, with the
 *  same check `Trait.diverging()` runs, and a loop follows the rules
 *  `Trait.cyclic()` does ({@link checkCycle}). */
export function columnTypeOf(column: string, entry: ColumnEntry): ColumnType {
  const who = `typed: column "${column}"`;
  let type = traitsOf(who, entry);
  if (type.HasCells !== undefined && !(entry instanceof CellDefinition)) {
    // A wire record holds its cutting's wire form: read it as `Cell` does,
    // and check that calendar cells are a time, as `Cell` makes them.
    const bin = checkBinStep(type.HasCells.bin, `${who}: HasCells.bin`);
    if (isCalendarStep(bin) && type.HasUnit?.zone === undefined)
      throw new Error(
        `${who} has HasCells over ${spell(bin)}, a cutting of time, but no ` +
          `time unit: its values name instants. Cell(${spell(bin)}) writes ` +
          `both.`
      );
    type = { ...type, HasCells: { bin } };
  }
  if (type.HasMerge !== undefined)
    type = {
      ...type,
      HasMerge: { merge: checkMergeOption(column, type.HasMerge.merge) },
    };
  if (type.HasPer !== undefined && typeof type.HasPer.per !== "string")
    throw new Error(
      `${who} has the per ${JSON.stringify(type.HasPer.per) ?? String(type.HasPer.per)}. ` +
        `per names the value column that is its bottom: per: "sold".`
    );
  if (type.HasDomain !== undefined)
    throw new Error(
      `${who} declares HasDomain ${JSON.stringify(type.HasDomain)}, but ` +
        `the interval a column's values span is computed from them. Drop ` +
        `HasDomain from the column's entry. To declare the ends its values ` +
        `live between, give it a domain: Domain.continuous({ min, max }).`
    );
  if (type.HasEnds !== undefined) {
    continuous(type.HasEnds);
    if (type.HasLevels !== undefined)
      throw new Error(
        `${who} has both levels and ends. Its values are a list of levels, ` +
          `Domain.discrete(levels), or numbers between two ends, ` +
          `Domain.continuous({ min, max }).`
      );
  }
  checkLevelsFit(who, type);
  if (type.HasOrder !== undefined && type.HasLevels === undefined)
    throw new Error(
      `${who} has HasOrder but no HasLevels. An order is an order of ` +
        `levels; declare them with a unit's domain: ` +
        `Unit({ domain: Domain.discrete(levels), traits: [Trait.ordered()] }).`
    );
  if (type.HasCycle !== undefined) checkCycle(who, type);
  if (type.HasMidpoint === undefined) return type;
  // A column of numbers diverges from a value of its own.
  if (type.HasLevels === undefined) {
    checkMidpointValue(type.HasMidpoint.at, type.HasEnds);
    return type;
  }
  if (type.HasOrder === undefined)
    throw new Error(
      `${who} has HasMidpoint but no HasOrder. A midpoint is a point along ` +
        `an order; declare it with Unit({ domain: Domain.discrete(levels), ` +
        `traits: [Trait.diverging()] }).`
    );
  checkMidpointOnOrder(type.HasLevels!.levels, type.HasMidpoint.at);
  return type;
}

/** The rule that a column's levels fit its other traits: each level is one
 *  of the column's values, so every trait must accept it ({@link ACCEPTS}).
 *  Text levels are not amounts, so `Unit("pts", { domain: Domain.discrete(["low", "high"]) })`
 *  throws, while a rating's levels `[1, 2, 3, 4, 5]` take a unit. Python's
 *  `Unit` and `chart` raise the same message, with code spelled in Python. */
function checkLevelsFit(who: string, type: ColumnType): void {
  for (const level of type.HasLevels?.levels ?? []) {
    const rejects = rejectingTrait(type, level);
    if (rejects !== undefined) {
      throw new Error(
        `${who} has the level ${showLevel(level)}, which is not a value ${rejects} accepts.`
      );
    }
  }
}

/** The loud error for the midpoint of a unit of numbers that is not one of
 *  them: the value they diverge from must be finite, and within the unit's
 *  ends, if it has any. Python's `Unit` raises the same messages. */
function checkMidpointValue(at: unknown, ends: HasEnds | undefined): void {
  if (typeof at !== "number" || !Number.isFinite(at))
    throw new Error(
      `diverging: midpoint must be a finite number, the value the unit's ` +
        `numbers diverge from.`
    );
  if (ends !== undefined && !inEnds(ends, at))
    throw new Error(
      `diverging: midpoint ${at} is outside the domain it diverges in, whose ` +
        `numbers are ${endsText(ends)}.`
    );
}

/** The loud error for a midpoint off its order: `at` must be a finite number
 *  from 0 to `n`, for `n` levels. Python's `Unit` raises the same two
 *  messages, with code spelled in Python (they hold none). */
function checkMidpointOnOrder(levels: readonly Level[], at: unknown): void {
  const n = levels.length;
  const order = `the edges of the order [${levels.map(showLevel).join(", ")}]`;
  if (typeof at !== "number" || !Number.isFinite(at)) {
    throw new Error(
      `diverging: midpoint must be a finite number from 0 to ${n}, ${order}.`
    );
  }
  if (at < 0 || at > n) {
    throw new Error(
      `diverging: midpoint ${String(at)} is outside 0..${n}, ${order}.`
    );
  }
}

/**
 * Well-known symbol under which a data ARRAY carries its column types. It
 * rides the array, not each row, and is non-enumerable, so it never leaks
 * into a `{...d}` spread.
 */
export const COLUMN_TYPES: unique symbol = Symbol.for("gofish.columnTypes");

/** The column types a data array carries, if any. */
export const getColumnTypes = (data: unknown): ColumnTypes | undefined =>
  data != null
    ? ((data as any)[COLUMN_TYPES] as ColumnTypes | undefined)
    : undefined;

/** The type of `column` in `data`, if the data declares one. */
export const columnType = (
  data: unknown,
  column: string | undefined
): ColumnType | undefined =>
  column === undefined ? undefined : getColumnTypes(data)?.[column];

/** Tag a data array with column types. */
export const setColumnTypes = <T>(data: T, types: ColumnTypes): T =>
  tagArray(data, COLUMN_TYPES, types);

/** Copy `source`'s column types onto `target` (both arrays), for every
 *  column `target` does not type itself, and `source`'s keys
 *  ({@link TABLE_KEYS}) and declared values ({@link TABLE_VALUES}), each
 *  when `target` declares none. A split leaf or a
 *  filter's result is a fresh array of some of the same rows, a part of the
 *  same table, so it has to be told. Without it, a mark channel over a
 *  split leaf would lose its column's order, time, unit, quantity and
 *  merges (see `resolveColumn`), and a binned key its domain
 *  ({@link HasDomain}). A `derive` makes a new table, so it does not copy:
 *  its result keeps only the types that still fit (`applySchema`). */
export const copyColumnTypes = <T>(target: T, source: unknown): T => {
  const types = getColumnTypes(source);
  if (types === undefined) return target;
  const own = getColumnTypes(target);
  setColumnTypes(target, own === undefined ? types : { ...types, ...own });
  if (getTableValues(target) === undefined)
    setTableValues(target, getTableValues(source));
  return getTableKeys(target) === undefined
    ? setTableKeys(target, getTableKeys(source))
    : target;
};

export const showLevel = (level: unknown): string =>
  typeof level === "string" ? JSON.stringify(level) : String(level);

/** A row's key, as a message quotes it: its one key's value, or the tuple
 *  of its keys' values (`("North", "2026-01")`). */
export const showRowKey = (row: unknown, keys: readonly string[]): string => {
  const r = (row ?? {}) as Record<string, unknown>;
  const parts = keys.map((k) => showLevel(r[k]));
  return parts.length === 1 ? parts[0] : `(${parts.join(", ")})`;
};

/** The loud error for values of a column with levels that its levels do
 *  not list. The user defines the levels, so GoFish never guesses where a
 *  stray value goes. */
export function strayLevelsError(column: string, strays: unknown[]): Error {
  return new Error(
    `typed: column "${column}" has ${strays.length === 1 ? "a value" : "values"} ` +
      `outside its levels: ${strays.map(showLevel).join(", ")}. HasLevels ` +
      `(declared with a unit's \`domain\`) lists every level of the ` +
      `column, so add ${strays.length === 1 ? "it" : "them"} to the levels, ` +
      `filter those rows out, or, if a derive changed the values, type ` +
      `the derive's result: \`derive((rows) => typed(..., { values }))\`.`
  );
}

/**
 * Well-known symbol under which a data array carries the names of its key
 * columns (`typed`'s `keys`), the columns that together pick out one row.
 * Absent, the keys are not declared; an empty list declares that no column
 * picks out a row. Every other column the array types is a value.
 */
export const TABLE_KEYS: unique symbol = Symbol.for("gofish.tableKeys");

/** The key columns a data array declares (`typed`'s `keys`), if it
 *  declares them. */
export const getTableKeys = (data: unknown): readonly string[] | undefined =>
  data != null
    ? ((data as any)[TABLE_KEYS] as readonly string[] | undefined)
    : undefined;

/** Tag a data array with the names of its key columns. */
const setTableKeys = <T>(data: T, keys: readonly string[] | undefined): T =>
  keys === undefined ? data : tagArray(data, TABLE_KEYS, keys);

/**
 * Well-known symbol under which a data array carries the names of the
 * values `typed` declares: the columns its `values` names (`{}` included),
 * and a key that later `keys` left out, whose declared type stays. Only
 * these sum by default where a mark combines rows (`isDeclaredValue` in
 * merge.ts); a column typed any other way, by inference or a host's decode,
 * is not declared.
 */
export const TABLE_VALUES: unique symbol = Symbol.for("gofish.tableValues");

/** The names of the values a data array declares ({@link TABLE_VALUES}),
 *  if it was typed. */
export const getTableValues = (data: unknown): readonly string[] | undefined =>
  data != null
    ? ((data as any)[TABLE_VALUES] as readonly string[] | undefined)
    : undefined;

/** Tag a data array with the names of the values it declares. */
const setTableValues = <T>(
  data: T,
  values: readonly string[] | undefined
): T => (values === undefined ? data : tagArray(data, TABLE_VALUES, values));

/** One column type in its wire form, a record keyed by trait name whose
 *  records are plain data: a `HasCells`'s cutting is written as its wire
 *  form (a loud error for one with a JS `.format`). */
const columnTypeToWire = (type: ColumnType): Record<string, unknown> =>
  type.HasCells === undefined
    ? type
    : { ...type, HasCells: { bin: binStepToJSON(type.HasCells.bin) } };

/** The column types a data array declares, split as `typed` declares them,
 *  in their wire form: `keys`, the key columns' (present when the array
 *  declares keys, `{}` for a key column with no type), and `values`, the
 *  declared values' ({@link TABLE_VALUES}; absent when there are none). A
 *  column typed only by inference or a host's decode is not written: the
 *  other side types it the same way. `typed(rows, { keys, values })` reads
 *  them back as they are. */
export function typesToWire(data: unknown): {
  keys?: Record<string, Record<string, unknown>>;
  values?: Record<string, Record<string, unknown>>;
} {
  const types = getColumnTypes(data) ?? {};
  const keyNames = getTableKeys(data);
  const values = getTableValues(data) ?? [];
  return {
    ...(keyNames !== undefined
      ? {
          keys: Object.fromEntries(
            keyNames.map((c) => [c, columnTypeToWire(types[c] ?? {})])
          ),
        }
      : {}),
    ...(values.length > 0
      ? {
          values: Object.fromEntries(
            values.map((c) => [c, columnTypeToWire(types[c] ?? {})])
          ),
        }
      : {}),
  };
}

/** What `typed` takes besides the rows: `keys`, the types of the columns
 *  that together pick out one row, and `values`, the types of the columns
 *  that hold the rows' values, each keyed by column name
 *  ({@link ColumnEntry}). */
export type TypedOptions = {
  keys?: Record<string, ColumnEntry>;
  values?: Record<string, ColumnEntry>;
};

/** The options {@link typed} takes. */
const TYPED_OPTIONS: readonly string[] = ["keys", "values"];

/** `typed`'s option `name`, checked to be a record of entries. */
function entriesOf(
  name: "keys" | "values",
  given: unknown
): Record<string, ColumnEntry> {
  if (given === undefined) return {};
  if (!Frontend.isPlainObject(given))
    throw new Error(
      `typed: ${name} must be a record of column types, keyed by column ` +
        `name, got ${String(given)}.`
    );
  return given as Record<string, ColumnEntry>;
}

/**
 * `rows`, typed: a copy of the array carrying the column types `keys` and
 * `values` declare, over the types `rows` already carries (a declared
 * column's type replaces the one it had, and `{}` declares a column with
 * no type). Each entry is checked here, as it is written
 * ({@link columnTypeOf}). The copy leaves the caller's array
 * untyped, so one array can feed charts typed differently, and shares its
 * rows.
 *
 * `keys` names the columns that together pick out one row; the copy
 * carries their names ({@link TABLE_KEYS}), in place of any `rows` carries.
 * Left out, the keys `rows` declares stay, and with none the keys are not
 * declared. `keys: {}` declares that no column picks out a row. A column
 * may not be both a key and a value.
 *
 * The copy carries the names of the values it declares
 * ({@link TABLE_VALUES}): those `rows` declares, those `values` names, and
 * a key of `rows` that `keys` leaves out, less the keys.
 *
 * A value's `merge` and `per` are checked against the whole table here
 * (`checkTableMerges` in merge.ts): the keys a `merge` names, the column a
 * `per` or a `weight` names, the orders and sums the merges need.
 *
 * It only writes the types down. `chart` and `derive` read them off the
 * data they are handed, where {@link applySchema} turns a time column's
 * values into epoch milliseconds, computes each column's domain, and
 * checks that the rows are unique on the keys and that a `Merge.constant`
 * value is constant.
 */
export function typed<T>(rows: readonly T[], options: TypedOptions = {}): T[] {
  if (!Array.isArray(rows))
    throw new Error(
      `typed: the data must be a list of rows, got ${
        rows === null ? "null" : typeof rows
      }.`
    );
  if (options === null || typeof options !== "object" || Array.isArray(options))
    throw new Error(
      `typed: the options must be { keys, values }, got ${String(options)}.`
    );
  const unknown = Object.keys(options).filter(
    (k) => !TYPED_OPTIONS.includes(k)
  );
  if (unknown.length > 0)
    throw new Error(
      `typed has the unknown ${unknown.length === 1 ? "option" : "options"} ` +
        `${unknown.map((k) => JSON.stringify(k)).join(", ")}. It takes ` +
        `keys and values: typed(rows, { keys: { region: {} }, values: ` +
        `{ sales: Unit("USD") } }).`
    );
  const keys = entriesOf("keys", options.keys);
  const values = entriesOf("values", options.values);
  const keyNames =
    options.keys !== undefined ? Object.keys(keys) : getTableKeys(rows);
  const both = Object.keys(values).filter((c) => keyNames?.includes(c));
  if (both.length > 0)
    throw new Error(
      `typed: ${quoteList(both)} ` +
        `${both.length === 1 ? "is" : "are"} in both keys and values. A key ` +
        `picks out a row and a value says something about it, so a column ` +
        `is one or the other.`
    );
  const types: ColumnTypes = { ...getColumnTypes(rows) };
  for (const [column, entry] of [
    ...Object.entries(keys),
    ...Object.entries(values),
  ])
    types[column] = columnTypeOf(column, entry);
  checkTableMerges(types, keyNames, (column) =>
    rows.some((r) => r != null && typeof r === "object" && column in r)
  );
  const isKey = new Set(keyNames);
  const valueNames = [
    ...new Set([
      ...(getTableValues(rows) ?? []),
      ...(options.keys !== undefined ? (getTableKeys(rows) ?? []) : []),
      ...Object.keys(values),
    ]),
  ].filter((c) => !isKey.has(c));
  return setTableValues(
    setTableKeys(setColumnTypes([...rows], types), keyNames),
    valueNames
  );
}

/** How a key value is compared: its type and its text, so 1 and "1" differ,
 *  and a missing value (null, undefined) is one value. */
export const keyText = (v: unknown): string =>
  v == null ? "null" : `${typeof v}:${String(v)}`;

/** The comparer of each key column's type, built once per type. */
const keyIdMemo = new WeakMap<ColumnType, (v: unknown) => string>();

/** How the values of the key column `key` are compared, given the rows'
 *  column types `types` (after their values were converted and their
 *  domains computed): a key of cells ({@link HasCells}) by the cell its
 *  value is in, so "2026-01-05" and "2026-01-20" are one month, and any
 *  other key by {@link keyText}. Every check that compares keys (the keys'
 *  uniqueness, `Merge.constant`, the keys a mark's rows differ in) reads
 *  this one rule. */
export function keyId(types: ColumnTypes, key: string): (v: unknown) => string {
  const t = types[key];
  if (t?.HasCells === undefined) return keyText;
  let id = keyIdMemo.get(t);
  if (id === undefined) {
    const { cellOf } = binCells(
      t.HasCells.bin,
      t.HasDomain,
      t.HasUnit?.zone,
      `typed: key "${key}"`
    );
    id = (v) =>
      typeof v === "number" ? (cellOf(v)?.id ?? keyText(v)) : keyText(v);
    keyIdMemo.set(t, id);
  }
  return id;
}

/**
 * The rule that `rows` are unique on their key columns `keys`, a loud
 * `keys-not-unique` error when two rows have the same key, each key's
 * values compared by `idOf` ({@link keyId}). `written` are the rows as
 * written, which the message quotes. A key column that no row holds is an
 * error too.
 */
function checkKeysUnique(
  rows: readonly unknown[],
  written: readonly unknown[],
  keys: readonly string[],
  idOf: readonly ((v: unknown) => string)[]
): void {
  const records = rows as readonly (Record<string, unknown> | null)[];
  const isRecord = (r: unknown): r is Record<string, unknown> =>
    r != null && typeof r === "object";
  const missing = keys.filter(
    (k) => records.length > 0 && !records.some((r) => isRecord(r) && k in r)
  );
  if (missing.length > 0)
    throw new Error(
      `typed: keys names ${quoteList(missing)}, which ` + `no row holds.`
    );
  const byKey = new Map<string, number[]>();
  records.forEach((r, i) => {
    if (!isRecord(r)) return;
    const id = keys.map((k, j) => idOf[j](r[k])).join("\u001f");
    const at = byKey.get(id);
    if (at === undefined) byKey.set(id, [i]);
    else at.push(i);
  });
  const repeated = [...byKey.values()].filter((at) => at.length > 1);
  if (repeated.length === 0) return;
  const show = (i: number): string => showRowKey(written[i], keys);
  const listed = repeated
    .slice(0, 2)
    .map((at) => `${show(at[0])} is on ${at.length} rows`);
  const more =
    repeated.length > 2
      ? `; and ${repeated.length - 2} more ${repeated.length === 3 ? "key" : "keys"}`
      : "";
  // A column that tells the rows of every repeated key apart.
  const first = records.find(isRecord) ?? {};
  const apart = Object.keys(first).find(
    (c) =>
      !keys.includes(c) &&
      repeated.every(
        (at) =>
          new Set(at.map((i) => keyText(records[i]![c]))).size === at.length
      )
  );
  throw new Error(
    `error[keys-not-unique] at typed(rows, { keys })\n` +
      `  the rows are not unique on keys (${keys.join(", ")}):\n` +
      `  ${listed.join("; ")}${more}.\n` +
      `  declared at keys\n` +
      (apart !== undefined
        ? `  fix: add the column that tells them apart, such as ${apart}`
        : `  fix: no other column tells them apart, so the rows repeat: ` +
          `drop the repeats, or leave keys out`)
  );
}

/**
 * Type `rows` for an operator to read: a copy of the array carrying the
 * column types. The types are, each winning over the one before:
 *
 *  1. `inherited` (an operator's input's, for its result), but its domains
 *     ({@link HasDomain}), each kept only
 *     when every value of its column fits it as it stands
 *     ({@link ACCEPTS}). The inherited types never reinterpret or check the
 *     values: a column that no longer fits (a date rewritten to "Mar") just
 *     has no type. A column the rows do not hold fits (it has no values).
 *     A time column of `Date`s fits its inherited time, zone and all, and
 *     its Dates become epoch milliseconds below. Fitting reads values, not
 *     meanings: a time recoded to plain numbers (years) still fits, since
 *     any finite number is epoch milliseconds (#1089); `typed` fixes it.
 *  2. The types the array carries ({@link typed}'s, or a host decode's),
 *     but their domains.
 *
 * A column neither types is a time column (in `Unit.time()`, UTC) when
 * its first non-null value is a JS `Date` (a column is a key of the first
 * row): inference is local, from the value alone, and a missing value says
 * nothing about the column. Strings and numbers are never inferred as time;
 * they need `Unit.time()`. Every time column's values become epoch milliseconds (see
 * {@link toEpochMs}); the rows are copied only when some value is not one
 * already. The copy leaves the caller's array untagged.
 *
 * Then every column whose values are all finite numbers (missing values
 * aside, a time's values as epoch milliseconds) gets its domain
 * ({@link HasDomain}): the interval from its least value to its greatest, in
 * the rows typed here, or, for a list of refs (`chart(selectAll(...))`), in
 * `reached`, the rows they stand for. So the domain is decided once, here,
 * for every split after it; a `derive`'s result gets its own, and never its
 * input's. A wire type that declares one is an error
 * ({@link columnTypeOf}).
 *
 * It does not check the values against an order or the column's ends: a value
 * outside them is an error where the column is read (`orderByLevels`,
 * {@link checkInEnds}), so a `filter` in the flow can drop it first.
 *
 * The rows keep the keys and values they declare (`typed`'s,
 * {@link TABLE_KEYS}, {@link TABLE_VALUES}), never `inherited`'s: a type
 * inferred here declares nothing. The rows must be unique on them ({@link checkKeysUnique}), and a
 * value merged by `Merge.constant` along a key must be constant along it
 * (`checkConstantMerges` in merge.ts). The checks run here and not in
 * `typed`, because they compare converted values: a key of cells compares
 * the cells its values are in, which needs the values as instants and the
 * column's domain.
 */
export async function applySchema<T>(
  rows: T[],
  inherited?: ColumnTypes,
  reached?: readonly unknown[]
): Promise<T[]> {
  const own = getColumnTypes(rows);
  const records = rows as unknown as (Record<string, unknown> | null)[];
  const types: ColumnTypes = {};
  // A domain is of the rows it was computed over, never of these. A type
  // that was only a domain is no type.
  const withoutDomain = ({
    HasDomain: _,
    ...rest
  }: ColumnType): ColumnType | undefined =>
    Object.keys(rest).length > 0 ? rest : undefined;
  for (const [column, inheritedType] of Object.entries(inherited ?? {})) {
    const type = withoutDomain(inheritedType);
    if (type === undefined) continue;
    const fits = fitsType(type);
    if (
      records.every(
        (r) => r == null || typeof r !== "object" || fits(r[column])
      )
    )
      types[column] = type;
  }
  for (const [column, ownType] of Object.entries(own ?? {})) {
    const type = withoutDomain(ownType);
    if (type !== undefined) types[column] = type;
  }
  meetChartUnits(types);
  // Date inference, in one pass over the rows: each untyped column of the
  // first row is resolved by its first non-null value.
  const unresolved = new Set(
    Object.keys(records.find((r) => r != null) ?? {}).filter(
      (column) => types[column] === undefined
    )
  );
  for (const r of records) {
    if (unresolved.size === 0) break;
    if (r == null) continue;
    for (const column of unresolved) {
      const v = r[column];
      if (v == null) continue;
      if (v instanceof Date) types[column] = Unit.time().type;
      unresolved.delete(column);
    }
  }
  // The columns in a unit read on a calendar, with its zone.
  const timeColumns = Object.entries(types).flatMap(([column, t]) =>
    t.HasUnit?.zone !== undefined ? [[column, t.HasUnit.zone] as const] : []
  );
  // The columns of numbers on a loop, with its turn: a value is read in the
  // one turn, so each value has one number, and rows that hold 0 and 360 are
  // at one place.
  const cyclicColumns = Object.entries(types).flatMap(([column, t]) => {
    const cycle = cycleOf(t);
    return cycle === undefined ? [] : [[column, cycle] as const];
  });
  const folded = (v: unknown, cycle: Cycle): unknown =>
    typeof v === "number" ? foldInto(cycle, v) : v;
  const isConverted = (row: T): boolean => {
    if (row == null || typeof row !== "object") return true;
    const r = row as Record<string, unknown>;
    return (
      timeColumns.every(([column]) => isEpochMs(r[column])) &&
      cyclicColumns.every(([column, c]) => folded(r[column], c) === r[column])
    );
  };
  let out: T[] = [...rows];
  if (timeColumns.length > 0) {
    await loadTemporal();
    for (const [column, zone] of timeColumns) checkZone(column, zone);
  }
  if (!rows.every(isConverted)) {
    // Long-format data repeats its dates, so each string is parsed once per
    // zone (for this call only).
    const parsed = new Map<string, unknown>();
    const epochMs = (v: unknown, zone: string, column: string): unknown => {
      if (typeof v !== "string") return toEpochMs(v, zone, column);
      const key = `${zone}\n${v}`;
      if (!parsed.has(key)) parsed.set(key, toEpochMs(v, zone, column));
      return parsed.get(key);
    };
    out = rows.map((row) => {
      if (row == null || typeof row !== "object") return row;
      const copy = { ...(row as Record<string, unknown>) };
      for (const [column, zone] of timeColumns) {
        if (column in copy) {
          copy[column] = epochMs(copy[column], zone, column);
        }
      }
      for (const [column, cycle] of cyclicColumns)
        if (column in copy) copy[column] = folded(copy[column], cycle);
      return copy as T;
    });
  }
  for (const [column, domain] of columnDomains(reached ?? out))
    types[column] = { ...types[column], HasDomain: domain };
  // The keys the rows declare (`typed`'s), which an operator's result does
  // not inherit: its rows are new.
  const keys = getTableKeys(rows);
  if (keys !== undefined && keys.length > 0) {
    const idOf = keys.map((k) => keyId(types, k));
    checkKeysUnique(out, rows, keys, idOf);
    checkConstantMerges(out, rows, keys, types, idOf);
  }
  return setTableValues(
    setTableKeys(
      Object.keys(types).length === 0 ? out : setColumnTypes(out, types),
      keys
    ),
    getTableValues(rows)
  );
}

/**
 * The units of one chart's column types (the types its data
 * carries or inherits) meet, in place: every column in units of one name is
 * in one unit, so their traits meet by THE rule (`meetUnitTraits` in
 * measure.ts). Two definitions that disagree throw, and a column whose unit
 * is a name alone takes the traits a definition of that name gives, so
 * `"USD"` beside `Unit("USD", { traits: [Trait.summable()] })` adds up.
 *
 * This is the chart's share of the meeting. A chart's channels sum their
 * rows while the chart is built, before the type walk, so they read the
 * unit as the chart knows it. The rest of the figure's occurrences meet in
 * the type walk (`Units` in measure.ts), where a stack's sum waits for
 * them. TODO(#1197 follow-up): a sum taken while a chart is built (a size
 * channel, `.sum()`, `tile`, cut, normalize) cannot see a definition in
 * another chart, which is met only in the walk; checking it there needs
 * the chart to be built inside the figure's walk scope.
 */
function meetChartUnits(types: ColumnTypes): void {
  const known = new Map<string, UnitOccurrence>();
  for (const [column, t] of Object.entries(types)) {
    const unit = t.HasUnit;
    if (unit === undefined) continue;
    meetInto(known, unit.unit, {
      traits: unit.traits,
      difference: unit.difference,
      cycle: cycleOf(t),
      who: { name: column, column },
    });
  }
  for (const [column, t] of Object.entries(types)) {
    const unit = t.HasUnit;
    if (unit === undefined || unit.traits !== undefined) continue;
    const { traits, difference, cycle } = known.get(unit.unit)!;
    if (traits !== undefined)
      types[column] = {
        ...t,
        // The domain of a cyclic unit is its loop, part of what the unit is.
        ...(cycle !== undefined
          ? {
              HasEnds: { min: cycle.origin, max: cycle.origin + cycle.period },
              HasCycle: { period: cycle.period },
            }
          : {}),
        HasUnit: {
          ...unit,
          traits,
          ...(difference !== undefined ? { difference } : {}),
        },
      };
  }
}

/** The domain ({@link HasDomain}) of each column of `rows` whose values are
 *  all finite numbers, missing values aside. A column with any other value
 *  has none. It is the one pass of `applySchema` over every value: type
 *  inference reads a column's first non-null value only, and the time
 *  conversion runs only when some time value is not epoch milliseconds, so
 *  neither has a scan to fold it into (about 0.5 ms for 10,000 rows of six
 *  columns). */
function columnDomains(rows: readonly unknown[]): Map<string, HasDomain> {
  // A column whose values are not all finite numbers maps to null.
  const domains = new Map<string, { lo: number; hi: number } | null>();
  for (const row of rows) {
    if (row == null || typeof row !== "object") continue;
    for (const column in row) {
      const v = (row as Record<string, unknown>)[column];
      if (v == null) continue;
      const d = domains.get(column);
      if (d === null) continue;
      if (typeof v !== "number" || !Number.isFinite(v))
        domains.set(column, null);
      else if (d === undefined) domains.set(column, { lo: v, hi: v });
      else if (v < d.lo) d.lo = v;
      else if (v > d.hi) d.hi = v;
    }
  }
  return new Map(
    [...domains].flatMap(([column, d]): [string, HasDomain][] =>
      d === null ? [] : [[column, { ...d, sorted: sortedColumn(rows, column) }]]
    )
  );
}

/** A column's values in `rows`, ascending, missing values aside. They are
 *  read off the rows on the first call and kept, so a column no quantile
 *  reads is never copied or sorted. Every value it reads is a finite number,
 *  as the column has a domain. */
function sortedColumn(
  rows: readonly unknown[],
  column: string
): () => readonly number[] {
  let sorted: number[] | undefined;
  return () => {
    if (sorted !== undefined) return sorted;
    sorted = [];
    for (const row of rows) {
      if (row == null || typeof row !== "object") continue;
      const v = (row as Record<string, unknown>)[column];
      if (v != null) sorted.push(v as number);
    }
    return sorted.sort((a, b) => a - b);
  };
}

/** The zones {@link checkZone} has found valid. */
const knownZones = new Set<string>();

/** The loud error for a time zone Temporal does not know. */
function checkZone(column: string, zone: string): void {
  if (knownZones.has(zone)) return;
  try {
    temporal().Now.zonedDateTimeISO(zone);
    knownZones.add(zone);
  } catch {
    throw new Error(
      `typed: column "${column}" has the time zone ${JSON.stringify(zone)}, ` +
        `which is not an IANA time zone (e.g. "UTC", "America/New_York").`
    );
  }
}

const DATE_ONLY = /^[+-]?\d{4,6}-\d{2}-\d{2}$/;
const YEAR_MONTH = /^[+-]?\d{4,6}-\d{2}$/;
const YEAR = /^[+-]?\d{4,6}$/;
const HAS_OFFSET = /(?:[zZ]|[+-]\d{2}(?::?\d{2})?)(?:\[.*\])?$/;

/**
 * One value of a time column as epoch milliseconds (UTC). A number is already
 * one; a `Date` is its time; a string is ISO 8601: a date alone is the start
 * of that day in `zone`, a date-time with an offset (`Z`, `+05:00`) is that
 * instant, and a date-time without one is that wall-clock time in `zone`.
 * A year-month ("2026-01") or a year ("2026") alone, ISO 8601 with reduced
 * precision, is the start of its first day in `zone`.
 * Missing values (null, undefined) stay missing. Anything else is a loud
 * error naming the column.
 */
export function toEpochMs(v: unknown, zone: string, column: string): unknown {
  if (isEpochMs(v)) return v;
  if (v instanceof Date && Number.isFinite(v.getTime())) return v.getTime();
  if (typeof v === "string") {
    const T = temporal();
    const s = v.trim();
    try {
      if (YEAR.test(s) || YEAR_MONTH.test(s)) {
        const [year, month = "01"] = s.split(/(?<=\d)-/);
        return T.PlainDate.from(
          {
            year: Number(year),
            month: Number(month),
            day: 1,
          },
          { overflow: "reject" }
        ).toZonedDateTime({ timeZone: zone }).epochMilliseconds;
      }
      if (DATE_ONLY.test(s)) {
        return T.PlainDate.from(s).toZonedDateTime({ timeZone: zone })
          .epochMilliseconds;
      }
      if (HAS_OFFSET.test(s) && /\d[T ]\d/.test(s)) {
        return T.Instant.from(s.replace(" ", "T")).epochMilliseconds;
      }
      return T.PlainDateTime.from(s.replace(" ", "T")).toZonedDateTime(zone)
        .epochMilliseconds;
    } catch {
      // fall through to the error below
    }
  }
  throw new Error(
    `typed: column "${column}" is a time (Unit.time()), but has the value ` +
      `${typeof v === "string" ? JSON.stringify(v) : String(v)}, which is not ` +
      `an ISO 8601 date or date-time ("2024-03", "2024-03-05", ` +
      `"2024-03-05T14:30:00Z"), ` +
      `a Date, or epoch milliseconds.`
  );
}

/** Each level of `levels`, mapped to its rank (its index in the list). */
export const levelRanks = (levels: HasLevels): Map<unknown, number> =>
  new Map(levels.levels.map((level, i) => [level, i]));

/** `keys` in the order of `levels`. A key the levels do not list is a stray
 *  level (a loud error). */
export function orderByLevels<K>(
  column: string,
  levels: HasLevels,
  keys: K[]
): K[] {
  const rank = levelRanks(levels);
  const strays = keys.filter((k) => !rank.has(k));
  if (strays.length > 0) throw strayLevelsError(column, strays);
  return [...keys].sort((a, b) => rank.get(a)! - rank.get(b)!);
}

/**
 * The {@link StackBaseline} of a chain (a stack, or a spread, named by
 * `operator`) over `column` whose children are the groups `keys` (in child
 * order, laid out reversed when `reverse`), with the part of a `Baseline.at`
 * a child index. `given` is the chain's `baseline` option, whose `at` part
 * is a value of the column. `split` is every level of
 * the column's declared order, in the order the split puts groups in (the
 * level order after any `field(...).sort()` or `.reverse()`), when the
 * column declares one; `keys` are the levels the data has, in that order.
 *
 * - A column with {@link HasMidpoint} (`Trait.diverging()`) puts the 0 at
 *   its midpoint, a `Baseline.at` ({@link baselineAlongOrder}). A `given`
 *   baseline there is an error: the unit already fixes the 0.
 * - A `Baseline.at` on a part that is present is that point on its child.
 * - A `Baseline.at` on a part the data lacks is placed by the column's
 *   declared order and moves nothing: the 0 falls on the boundary where the
 *   part would be. A column with no declared order cannot place it (an
 *   error that names the fix).
 * - Any other baseline is the given one; none is undefined (the default,
 *   `Baseline.start()`).
 */
export function stackBaseline(
  column: string | undefined,
  type: ColumnType | undefined,
  split: unknown[] | undefined,
  keys: unknown[],
  reverse = false,
  given?: Baseline,
  operator: "stack" | "spread" = "stack"
): StackBaseline<number> | undefined {
  const by =
    column === undefined ? operator : `${operator}({ by: "${column}" })`;
  // A midpoint of numbers is no point along an order of parts.
  const midpoint = type?.HasLevels === undefined ? undefined : type.HasMidpoint;
  if (midpoint !== undefined && given !== undefined)
    throw new Error(
      `${by}: it is given \`baseline\`, but its \`by\` column has ` +
        `HasMidpoint (declared with \`Trait.diverging()\`), which already ` +
        `puts its 0 at the midpoint of the column's order. Drop the ` +
        `\`baseline\`, or the trait.`
    );
  if (midpoint !== undefined) {
    if (column === undefined || keys.length === 0) return undefined;
    return baselineAlongOrder(
      by,
      type!.HasLevels!,
      split!,
      keys,
      reverse,
      midpoint.at,
      "HasMidpoint (declared with `Trait.diverging()`)"
    );
  }
  if (given === undefined || given.kind !== "at") return given;
  const part = keys.indexOf(given.part);
  if (part >= 0) return { kind: "at", part, point: given.point };
  const levels = type?.HasLevels;
  const rank = levels === undefined ? undefined : levelRanks(levels);
  if (levels === undefined || split === undefined || !rank!.has(given.part))
    throw new Error(
      `${by}: its baseline is \`Baseline.at(${showLevel(given.part)}, ...)\`, ` +
        `but the ${operator} has no part ${showLevel(given.part)} ` +
        `(its parts are ${keys.map(showLevel).join(", ")}), and ` +
        (levels === undefined
          ? `its \`by\` column declares no order to place a missing part by. ` +
            `Declare the column's levels with \`Domain.discrete(levels)\` in ` +
            `its \`typed\` entry, or name a part the ${operator} has.`
          : `${showLevel(given.part)} is not one of the levels of its \`by\` ` +
            `column (${levels.levels.map(showLevel).join(", ")}).`)
    );
  if (keys.length === 0) return undefined;
  // A part the data lacks spans no width, so any point on it is the
  // boundary where its level starts.
  return baselineAlongOrder(
    by,
    levels,
    split,
    keys,
    reverse,
    rank!.get(given.part)!,
    `\`Baseline.at(${showLevel(given.part)}, ...)\` on a part the data lacks`
  );
}

/**
 * The `Baseline.at` at the point `coordinate` along a column's order, for a
 * stack over the column whose children are the groups `keys` (see
 * {@link stackBaseline}). Level `i` spans `[i, i + 1]` in these edge
 * coordinates, and `split` is every level, in the split's order.
 *
 * The point is defined by the ORDER, not by the parts present: a group the
 * data lacks moves nothing. When the point falls inside a level whose part
 * is present, the 0 is that far through the part. Otherwise it falls on a
 * boundary between present parts (a level edge, or a level the data lacks):
 * the tail of the first part laid out past it, or the head of the last part
 * when every part lies before it. A stack that lays the order out against
 * its levels measures the fraction from the other end, so the point `at`
 * lands at `n - at` along the layout. The side of the point a level lands
 * on comes from `split`, not from the parts present, so a row with one part
 * puts it where a row with every part does. `why` names what puts the 0 on
 * the order, for the error when the split reorders the levels.
 */
function baselineAlongOrder(
  by: string,
  levels: HasLevels,
  split: unknown[],
  keys: unknown[],
  reverse: boolean,
  coordinate: number,
  why: string
): StackBaseline<number> {
  const rank = levelRanks(levels);
  // The order's ranks as the stack lays the levels out: along the order (+1)
  // or against it (−1). It must be one or the other, or "before the
  // point" is not a prefix.
  const laidOut = (reverse ? [...split].reverse() : split).map(
    (level) => rank.get(level)!
  );
  const dir = laidOut.length > 1 ? Math.sign(laidOut[1] - laidOut[0]) : 1;
  for (let p = 1; p < laidOut.length; p++) {
    if (Math.sign(laidOut[p] - laidOut[p - 1]) !== dir) {
      throw new Error(
        `${by}: a centered stack lays its parts out in the order of its ` +
          `\`by\` column (or its reverse), but its \`by\` puts the levels ` +
          `in the order ${split.map(showLevel).join(", ")}. ${why} puts the ` +
          `stack's 0 at a point along that order, which needs the parts on ` +
          `each side of it together. Drop the reordering of the column.`
      );
    }
  }
  // The parts present, in layout order.
  const order = keys.map((_, i) => (reverse ? keys.length - 1 - i : i));
  const ranks = order.map((i) => rank.get(keys[i])!);
  const at = (p: number, fraction: number): StackBaseline<number> => ({
    kind: "at",
    part: order[p],
    point: fraction,
  });
  for (let p = 0; p < ranks.length; p++) {
    // The part's level spans [r, r + 1] along the order. Laid out against
    // the order, its tail is at r + 1.
    const r = ranks[p];
    if (r < coordinate && coordinate < r + 1)
      return at(p, dir > 0 ? coordinate - r : r + 1 - coordinate);
    // The first part laid out past the point: the point is its tail.
    if (dir > 0 ? r >= coordinate : r + 1 <= coordinate) return at(p, 0);
  }
  // Every part lies before the point: it is the last part's head.
  return at(ranks.length - 1, 1);
}
