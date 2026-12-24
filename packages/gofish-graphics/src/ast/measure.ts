// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Underlying Space — /internals/core/underlying-space
// </gofish-wiki>

import type {
  ColumnType,
  ColumnTypes,
  HasEnds,
  HasUnit,
  UnitTraits,
} from "./schema";
import { cycleOf, type Cycle } from "../cycle";
import { domainText, endsText, inEnds } from "./ends";
import { Diagnostics } from "./diagnostics";

/**
 * Measures: what the values along an axis are amounts of, and in what unit.
 *
 * Units are checked by gradual typing with inference, in the style of F#'s
 * units of measure (and Siek and Vachharajani's gradual typing with
 * unification-based inference, 2008): a column whose
 * unit nobody declared has an UNKNOWN unit, a unit variable, which unifies
 * with anything. A declared unit (`Unit("USD")` or `"USD"` in a `typed` entry, `Unit.time()`'s
 * "instant", the "count" of `.count()`) is concrete, and two different
 * concrete units on one shared axis are a type error ({@link MeasureClash};
 * the join itself is `joinUnits` in underlyingSpace.ts).
 *
 * A quantity whose unit is declared is that unit, a concrete term: two
 * charts that each declare their own "value" column, one USD and one EUR,
 * share nothing. Only an UNKNOWN unit is a variable, named by its QUANTITY:
 * the column's declared quantity (`HasQuantity`, the `name` of its record),
 * else the column's name. The cells of `field(x).bin(p)` are amounts of
 * `x`'s quantity, in `x`'s unit. The same name is the same
 * variable across the whole figure, and a binding holds for the whole
 * render: a column bound to USD on one axis is USD everywhere, so meeting
 * "count" on another axis is a clash. A declared unit and an unknown meet
 * only where `joinUnits` joins them. The substitution lives in one
 * {@link Units} per type walk, owned by the walk's root (the render
 * session's when there is one); the layout pass reads the same one.
 *
 * The unit decides which axes may share a scale. The quantity names title
 * the axis, followed by the unit's symbol when it has one: "Pay (USD)"
 * (`spaceTitle` in underlyingSpace.ts).
 *
 * A unit also says what its amounts can do, its traits: whether they add
 * up (`CanSum`, #1197). The traits belong to the unit, not to a column
 * (`HasUnit.traits`): `Unit(name, { traits: [Trait.summable()] })` defines
 * them, and a unit's name alone (`"USD"`) leaves them unknown. A unit is
 * its name, so every occurrence of one name is one unit, and where two
 * occurrences meet their
 * traits meet by one rule ({@link meetUnitTraits}): unknown and known is
 * known, and two known definitions that disagree are a loud error. They
 * meet in two places: among the columns of one chart, when its data is
 * typed (`applySchema` in schema.ts), and across the whole figure, in the
 * type walk's {@link Units}. Every place that sums values checks the unit
 * of the values it sums ({@link checkSummable}).
 *
 * A unit whose differences are in a unit of their own (`HasUnit.difference`:
 * a temperature's, a time's) has values that are points, with no zero
 * (`Trait.point()`). A size is drawn from 0, so every size channel checks
 * that the values it reads have one ({@link checkHasZero}). A unit has a zero
 * when it names no difference unit, and nothing else is asked.
 *
 * A quantity also carries the ends its values live between, when its column
 * declares them (`Domain.continuous`, {@link Quantity.ends}). They are facts
 * about single values. A mean of the values is between them too, but a sum of
 * several is a total, a quantity with no ends ({@link sumQuantity}), and so is
 * a difference. A space over the values reads them off its quantities
 * (`spaceEnds` in underlyingSpace.ts).
 */

/** What one channel's values are amounts of, as its column says (pure data,
 *  carried by a datum value). */
export type Quantity = {
  /** Titles the axis and names the unit variable. Absent: the values are
   *  amounts of no named quantity, though they may be in a declared unit (a
   *  distribution family's variable is in its location column's unit, but
   *  is not that column): they title no axis, and their unknown unit is a
   *  fresh variable, which claims nothing. */
  name?: string;
  /** The declared unit, if any, with its traits when they are known.
   *  Absent: unknown, the variable `name`. */
  unit?: HasUnit;
  /** The ends every value lies between, as its column declares them
   *  (`HasEnds`). Absent: the values have none, or none that are known. */
  ends?: HasEnds;
  /** The loop every value is on (`HasCycle`), whose turn is from one of its
   *  `ends` to the other. Absent: the values are on a line. */
  cycle?: Cycle;
  /** The column the values were read from, when they were read from one (a
   *  count or a share was not): what `typed` declares a unit for. */
  column?: string;
  /** Set on the square root of an amount of a quantity, which an area
   *  channel hands its mark ({@link sqrtQuantity}): that quantity. */
  rootOf?: Quantity;
  /** Set on values computed by a user's `map` or `reduce` with no declared
   *  unit: what computed them (`field("v").reduce(...)`). Their unit is
   *  unknown, and has no CanSum. */
  undeclared?: string;
  /** The table the values' column was read from, when it declares its keys
   *  (`typed`'s `keys`): their names and every column's type. The checks
   *  that read merges (`ast/merge.ts`) find there how the column combines
   *  along each key. Absent: the data declares no keys. */
  table?: Table;
};

/** A table that declares its keys: the key columns' names, the names of
 *  the values it declares (`typed`'s `values`, `TABLE_VALUES` in
 *  schema.ts), and the column types it carries. */
export type Table = {
  readonly keys: readonly string[];
  readonly values: readonly string[];
  readonly types: ColumnTypes;
};

// A declared unit is a `HasUnit` (schema.ts): its `unit` says which units
// are the same, and its `symbol` is what an axis title shows it by, "Pay
// (USD)". A unit the user declares (`Unit(u)`, or `u`) has the symbol `u`.
// The engine's own units (INSTANT, DURATION, COUNT, a normalize share) have
// none: a count or a share is a plain number, and a time axis's ticks
// already read as dates. The engine's units are definitions: their traits
// are known.

/** The unit of a difference of two instants, `Unit.duration`: a duration,
 *  which adds up. */
export const DURATION = {
  unit: "duration",
  traits: { CanSum: {} },
} satisfies HasUnit;

/** The unit of a time column, an instant, without its zone: `Unit.time({
 *  zone })` adds the zone, the calendar its values read on. Instants do not
 *  add up, and their difference is a duration (`difference`, which
 *  `differenceUnits` in underlyingSpace.ts reads). */
export const INSTANT = {
  unit: "instant",
  traits: {},
  difference: DURATION,
} satisfies HasUnit;

/** The unit of an angle in degrees, which a geo space's longitude and
 *  latitude are in (`Coordinate.unit`, coord.tsx). Its ticks go by the
 *  steps a reader counts degrees in, 15 and 30 and 45 rather than 20 and
 *  50, as a time axis goes by days and months. Below one degree they are
 *  decimal (`ticksIn` in steps.ts). Angles add up. */
export const DEGREE = {
  unit: "degree",
  symbol: "°",
  traits: { CanSum: {} },
  steps: [1, 2, 5, 10, 15, 30, 45, 90],
} satisfies HasUnit;

/** The unit of a length on the screen. Every axis outside a coordinate
 *  space is measured in it, and so is each coordinate of a space whose
 *  coordinates are lengths on the screen (`Coordinate.unit`, coord.tsx):
 *  polar's radius, a path's lanes. A pixel size is a length only on an axis
 *  in pixels (`measuredInPixels`). Pixels add up. */
export const PIXEL = {
  unit: "pixel",
  traits: { CanSum: {} },
} satisfies HasUnit;

/** The unit of an angle in radians, which polar's angle and a spiral's
 *  turn are measured in (`Coordinate.unit`, coord.tsx). Angles add up. */
export const RADIAN = {
  unit: "radian",
  traits: { CanSum: {} },
} satisfies HasUnit;

/** The unit of a share of a whole in percent, which a ternary space's
 *  coordinates are measured in (`Coordinate.unit`, coord.tsx). Shares of
 *  one whole add up. */
export const PERCENT = {
  unit: "percent",
  traits: { CanSum: {} },
} satisfies HasUnit;

/** The unit of `Coord.envelope`'s coordinate along the cut: a share of
 *  each level's span, its budget the shape's box. A pixel of it is a pixel
 *  only where the shape is widest. */
export const SPAN_SHARE = {
  unit: "share of a span",
  traits: {},
} satisfies HasUnit;

/** The unit of `Coord.envelope`'s coordinate across the cut when it
 *  measures area: a share of the shape's area, its budget the shape's box. */
export const AREA_SHARE = {
  unit: "share of the area",
  traits: {},
} satisfies HasUnit;

/** Whether `a` and `b` are one unit, so amounts in them compare: a length
 *  in one is a length in the other. */
export const sameUnit = (a: HasUnit, b: HasUnit): boolean => a.unit === b.unit;

/** Whether an axis measured in `unit` is measured in pixels, so a pixel
 *  size is a length there. On any other axis a pixel size is ink: a mark
 *  sized in pixels has no edges there (`GoFishNode.pointSize`). */
export const measuredInPixels = (unit: HasUnit): boolean =>
  sameUnit(unit, PIXEL);

/** `unit` as a message names amounts of it: "radians", "shares of a span",
 *  "percent". */
export const unitPlural = ({ unit }: HasUnit): string =>
  unit === "percent" ? unit : unit.replace(/^\w+/, "$&s");

/** The unit `.count()` and `.distinct()` declare. Counts add up. */
export const COUNT = {
  unit: "count",
  traits: { CanSum: {} },
} satisfies HasUnit;

/** The unit of a share of a whole, a cdf's (ast/dist.ts): a plain number
 *  from 0 to 1, which does not add up. */
export const RATIO = {
  unit: "ratio",
  traits: {},
} satisfies HasUnit;

/** The unit of a distribution family's mass, a probability. The
 *  probabilities of parts that do not overlap add up. */
export const PROBABILITY = {
  unit: "probability",
  traits: { CanSum: {} },
} satisfies HasUnit;

/** The quantities {@link columnQuantity} has made, by column type and
 *  column, and by the table they were read from: one object per column, so
 *  the marks that read a column share its quantity, and a list of
 *  quantities (`summands` in underlyingSpace.ts, the sums waiting in
 *  {@link Units}) holds it once. */
const columnQuantities = new WeakMap<ColumnType, Map<string, Quantity>>();
/** The quantity of an untyped column read from no declared table, by
 *  column: it holds only the column's name, so one object per name. */
const untypedQuantities = new Map<string, Quantity>();
const tableQuantities = new WeakMap<
  ColumnTypes,
  WeakMap<readonly string[], Map<string, Quantity>>
>();

/** `m`'s entry for `k`, made by `make` the first time. */
function getOrMake<K extends object, V>(
  m: WeakMap<K, V>,
  k: K,
  make: () => V
): V {
  let v = m.get(k);
  if (v === undefined) {
    v = make();
    m.set(k, v);
  }
  return v;
}

/** What a column type says its values are amounts of: their unit, the ends
 *  they lie between, and the loop they are on. The one reading of a type into
 *  a {@link Quantity}, for a column ({@link columnQuantity}), a value written
 *  by hand (`unitValue`) and a user's `map` that names a unit. */
export const typeQuantity = (type: ColumnType | undefined): Quantity => {
  const cycle = cycleOf(type);
  return {
    ...(type?.HasUnit !== undefined ? { unit: type.HasUnit } : {}),
    ...(type?.HasEnds !== undefined ? { ends: type.HasEnds } : {}),
    ...(cycle !== undefined ? { cycle } : {}),
  };
};

/** The {@link Quantity} of column `column`, whose type is `type`: its
 *  declared unit, with the unit's zone when its values are instants, and
 *  the table it was read from when that declares its keys. */
export const columnQuantity = (
  column: string,
  type: ColumnType | undefined,
  table?: Table
): Quantity => {
  let byColumn: Map<string, Quantity> | undefined;
  if (table !== undefined) {
    const byKeys = getOrMake(tableQuantities, table.types, () => new WeakMap());
    byColumn = getOrMake(byKeys, table.keys, () => new Map());
  } else if (type === undefined) byColumn = untypedQuantities;
  else byColumn = getOrMake(columnQuantities, type, () => new Map());
  let q = byColumn.get(column);
  if (q === undefined) {
    q = {
      name: type?.HasQuantity?.name ?? column,
      column,
      ...typeQuantity(type),
      ...(table !== undefined ? { table } : {}),
    };
    byColumn.set(column, q);
  }
  return q;
};

/** The totals made by {@link totalQuantity}: one object per quantity, as
 *  {@link columnQuantity} makes one per column. */
const totals = new WeakMap<Quantity, Quantity>();

/** The quantity of a total of several values of quantity `q`: `q` with no
 *  ends, which are of single values. Three shares of 0.4 add to 1.2, though
 *  no share is above 1. */
export const totalQuantity = (q: Quantity): Quantity => {
  if (q.ends === undefined) return q;
  return getOrMake(totals, q, () => {
    const { ends: _, ...total } = q;
    return total;
  });
};

/** The quantity of the sum of `values`, each of quantity `q`, missing ones
 *  skipped: a total ({@link totalQuantity}) when it adds two or more, and a
 *  value of `q` itself when it adds one. */
export const sumQuantity = (
  q: Quantity,
  values: readonly unknown[]
): Quantity => {
  if (q.ends === undefined) return q;
  let present = 0;
  for (const v of values)
    if (v != null && ++present > 1) return totalQuantity(q);
  return q;
};

/** The square roots made by {@link sqrtQuantity}: one object per quantity,
 *  as {@link columnQuantity} makes one per column. */
const sqrtQuantities = new WeakMap<Quantity, Quantity>();

/** The traits of every root unit (`√unit`, {@link sqrtQuantity}): none. One
 *  object, so the occurrences of one root unit meet as the same traits. */
const ROOT_TRAITS: UnitTraits = Object.freeze({});

/** The ends of the square roots of values with ends `ends`. An area is never
 *  negative, so a `min` below 0 is no end of its root but 0. */
const rootEnds = ({ min, max }: HasEnds): HasEnds => ({
  ...(min !== undefined ? { min: Math.sqrt(Math.max(0, min)) } : {}),
  ...(max !== undefined ? { max: Math.sqrt(Math.max(0, max)) } : {}),
});

/** The quantity of the square root of an amount of `q` (#972), the unit
 *  `√q` an area channel's length is in (`CHANNEL_INFER.area`). It keeps
 *  `q`'s declaredness and no trait (no `CanSum`: √(a + b) ≠ √a + √b). See
 *  "Unit implications" under
 *  [cells of the plane](/internals/core/underlying-space#cells-of-the-plane-a-binned-struct). */
export const sqrtQuantity = (q: Quantity): Quantity => {
  let root = sqrtQuantities.get(q);
  if (root === undefined) {
    root = {
      ...(q.name !== undefined ? { name: `√${q.name}` } : {}),
      rootOf: q,
      ...(q.ends !== undefined ? { ends: rootEnds(q.ends) } : {}),
      ...(q.unit !== undefined
        ? {
            unit: {
              unit: `√${q.unit.unit}`,
              traits: ROOT_TRAITS,
              ...(q.unit.symbol !== undefined
                ? { symbol: `√${q.unit.symbol}` }
                : {}),
            },
          }
        : {}),
    };
    sqrtQuantities.set(q, root);
  }
  return root;
};

/** `xs` quoted and joined, for a message: `"a", "b"`. */
export const quoteList = (xs: readonly string[]): string =>
  xs.map((x) => `"${x}"`).join(", ");

/** Whether values of quantity `q` may be summed (#1197): its unit has
 *  `CanSum`, or it has no declared unit, or its unit's traits are unknown
 *  (a unit's name alone): gradual typing (#1125), what its unit can do is
 *  unknown, so it passes. */
export const addsUp = (q: Quantity): boolean =>
  q.unit?.traits === undefined || q.unit.traits.CanSum !== undefined;

/**
 * Check that `where` may sum values of quantity `q` ({@link addsUp}). Else
 * the loud error names the column (or, for values read from none, the
 * quantity) and the unit, and says how to fix it. A unit whose difference
 * is in a unit of its own that adds up (an instant's, a duration) is summed
 * by its differences: the error says to subtract a reference first. A
 * square root's unit (`Quantity.rootOf`, {@link sqrtQuantity}) is no unit a
 * user can define, so its error says what to do with the marks instead.
 */
export function checkSummable(q: Quantity | undefined, where: string): void {
  if (q === undefined || addsUp(q)) return;
  const what = whoOf(q);
  const unit = q.unit!.unit; // declared, or it would add up
  if (q.rootOf !== undefined)
    throw new Error(
      `${where} sums ${what}, in the unit "${unit}", the square root of ` +
        `"${q.rootOf.unit?.unit}" that an area channel gives its mark. Square roots ` +
        `do not add up (√(a + b) is not √a + √b), so lengths read from areas ` +
        `cannot be summed. Place the marks side by side (spread) instead of ` +
        `stacking them, or size them by a length (r, w or h) if their sizes ` +
        `should add up.`
    );
  if (q.undeclared !== undefined)
    throw new Error(
      `${where} sums the values of ${q.undeclared}, whose unit is not ` +
        `declared, so they cannot be summed or stacked. If they add up, ` +
        `declare their unit in its options: { unit: Unit("USD", { traits: ` +
        `[Trait.summable()] }) }.`
    );
  const difference = q.unit!.difference;
  if (difference?.traits?.CanSum !== undefined)
    throw new Error(
      `${where} sums ${what}, in the unit "${unit}", which cannot be ` +
        `summed: its values are points, and two points do not add up, but ` +
        `their differences, in "${difference.unit}", do. Subtract a reference first, e.g. ` +
        `derive a column ${q.column ?? "value"} - start, or give the mark ` +
        `two positions (x: "start", x2: "end").`
    );
  throw new Error(
    `${where} sums ${what}, in the unit "${unit}", which cannot be ` +
      `summed: it has no CanSum. If its amounts add up (money, counts, ` +
      `lengths), declare it with ` +
      `Unit("${unit}", { traits: [Trait.summable()] }). If ` +
      `they do not (temperatures, prices, rates), average them instead, ` +
      `e.g. field("${q.column ?? q.name ?? "value"}").mean().`
  );
}

/**
 * Check that `where`, a size channel, may draw values of quantity `q` from
 * 0. A unit that names a `difference` unit has values that are points
 * (`Trait.point()`, an instant), with no zero, so a size read from one means
 * nothing, whether the channel read one row, a mean of rows, or a value
 * written by hand. Else the loud error names the column and the unit. A unit
 * known by its name alone passes, as for a sum ({@link addsUp}).
 */
export function checkHasZero(q: Quantity | undefined, where: string): void {
  if (q?.unit?.difference === undefined) return;
  throw new Error(
    `${where} draws a size from 0, but it reads ${whoOf(q)}, in the unit ` +
      `"${q.unit.unit}", whose values are points with no zero of their own, ` +
      `so the size means nothing. Place a mark at the value ` +
      `(y: ${q.column === undefined ? "..." : `"${q.column}"`}), draw a bar between two points ` +
      `(y: "low", y2: "high"), or subtract a reference first.`
  );
}

/** An axis with ends: the name of its coordinate, and the type of its
 *  space. */
export type EndedAxis = { ends: HasEnds; name: string; space: string };

/** The error for the value `v` of quantity `q` when it is past an axis's
 *  ends ({@link inEnds}, which reads `size`, the largest number drawn on it).
 *  `fix` says what to draw instead. */
export function checkAxisEnds(
  v: number,
  q: Quantity | undefined,
  { ends, name, space }: EndedAxis,
  size: number,
  fix: string
): void {
  if (inEnds(ends, v, size)) return;
  throw new Error(
    `${q === undefined ? "A mark" : capitalize(whoOf(q))} has the value ${v} ` +
      `on the ${name} axis of a ${space} space, which is outside the ends of ` +
      `the axis: its values are ${endsText(ends)}. ${fix}`
  );
}

/** What a unit's definition says about its values, as occurrences of the
 *  unit meet on it: its traits (undefined when they are unknown, a unit's
 *  name alone), the unit of its differences, when its values are points, and
 *  the loop its values are on, when they are on one. */
type Definition = Pick<HasUnit, "traits" | "difference"> & { cycle?: Cycle };

/** One occurrence of a unit's definition, as {@link meetUnitTraits} reads
 *  it: what it says there, and the values it is the unit of, which a message
 *  names ({@link whoOf}) only when it throws. */
export type UnitOccurrence = Definition & { who: Quantity };

/** Who the values of quantity `q` are, for a message: its column, or, for
 *  values read from none (a count, a share), its name. */
export const whoOf = (q: Quantity): string =>
  q.column !== undefined
    ? `the column "${q.column}"`
    : q.name !== undefined
      ? `the values of "${q.name}"`
      : `the values in "${q.unit?.unit}"`;

/** The unit of the differences of the points of unit `name`, when its
 *  definition names none (`Trait.point()`): "Δ°C" for "°C". Differences add
 *  up. */
export const defaultDifference = (name: string): HasUnit => ({
  unit: `Δ${name}`,
  symbol: `Δ${name}`,
  traits: { CanSum: {} },
});

/** How the definition `d` of unit `name` is written. */
const definitionOf = (name: string, d: Definition): string => {
  const { cycle, difference } = d;
  const traits: string[] = [];
  if (d.traits?.CanSum !== undefined) traits.push("Trait.summable()");
  if (cycle !== undefined) traits.push("Trait.cyclic()");
  // A difference unit the definition did not name was made from its own name,
  // which a loop of numbers does with nothing written.
  const made = difference?.unit === defaultDifference(name).unit;
  if (difference !== undefined && !made)
    traits.push(
      `Trait.point({ difference: ${definitionOf(difference.unit, difference)} })`
    );
  else if (made && cycle === undefined) traits.push("Trait.point()");
  if (traits.length === 0) return `Unit(${JSON.stringify(name)})`;
  const domain =
    cycle === undefined
      ? ""
      : `domain: ${domainText({
          min: cycle.origin,
          max: cycle.origin + cycle.period,
        })}, `;
  return `Unit(${JSON.stringify(name)}, { ${domain}traits: [${traits.join(", ")}] })`;
};

/** Whether two known definitions of one unit are the same: the same traits,
 *  both amounts or both points whose differences are in one unit, and the
 *  same loop, if either is one. */
const sameDefinition = (a: Definition, b: Definition): boolean => {
  const ka = Object.keys(a.traits!).sort();
  const kb = Object.keys(b.traits!).sort();
  return (
    ka.length === kb.length &&
    ka.every((k, i) => k === kb[i]) &&
    a.difference?.unit === b.difference?.unit &&
    a.cycle?.origin === b.cycle?.origin &&
    a.cycle?.period === b.cycle?.period
  );
};

/**
 * THE rule for two occurrences of the unit `name` that meet: a unit is its
 * name, so they are one unit, and its traits are what either knows.
 * Unknown traits (a unit's name alone) and known ones are the known ones;
 * two known definitions that disagree are a loud error naming both, since
 * one unit cannot both add up and not, be both points and amounts, or be cut
 * at two places on a loop. Its `difference` is part of the definition, and
 * meets with it. It runs wherever occurrences meet: among one chart's columns
 * (`applySchema` in schema.ts) and across the figure ({@link Units}).
 */
export function meetUnitTraits(
  name: string,
  a: UnitOccurrence,
  b: UnitOccurrence
): UnitOccurrence {
  if (b.traits === undefined) return a;
  if (a.traits === undefined) return b;
  if (sameDefinition(a, b)) return a;
  // The definition that says more is the one the message shows as the fix.
  const says = (d: Definition) =>
    d.traits?.CanSum !== undefined || d.difference !== undefined;
  const [yes, no] = says(a) ? [a, b] : [b, a];
  throw new Error(
    `${capitalize(whoOf(yes.who))} and ${whoOf(no.who)} are both in the unit ` +
      `${JSON.stringify(name)}, but they define it differently: ` +
      `${definitionOf(name, yes)} and ${definitionOf(name, no)}. A unit has ` +
      `one definition: write it once and use it for both, e.g. const ` +
      `${identifierFor(name)} = ${definitionOf(name, yes)}.`
  );
}

/** `s` with its first letter a capital, to start a message with. */
export const capitalize = (s: string): string =>
  s[0].toUpperCase() + s.slice(1);

/** Meet `occurrence` with the occurrences of unit `name` in `met`
 *  ({@link meetUnitTraits}), and store what they meet to: the one
 *  store-or-meet over a map of a unit's occurrences by name. Returns the
 *  met occurrence. */
export function meetInto(
  met: Map<string, UnitOccurrence>,
  name: string,
  occurrence: UnitOccurrence
): UnitOccurrence {
  const before = met.get(name);
  const after =
    before === undefined
      ? occurrence
      : meetUnitTraits(name, before, occurrence);
  if (after !== before) met.set(name, after);
  return after;
}

/** A JS identifier a unit's definition could be bound to in an example, in
 *  a message: the unit's name when it is one, else `unit`. */
const identifierFor = (name: string): string =>
  /^[A-Za-z_$][\w$]*$/.test(name) ? name : "unit";

/** The serial the next unit variable made takes ({@link UnitVar}). */
let nextSerial = 0;

/**
 * A unit variable, as a node of the render's union-find. A root holds the
 * unit its class is bound to, if any, and the quantity names and columns in
 * its class (for messages). Read it with {@link resolveUnit}.
 */
export class UnitVar {
  /** @internal union-find parent; undefined at a root. */
  parent?: UnitVar;
  /** @internal at a root: the declared unit the class is bound to. */
  unit?: HasUnit;
  /** @internal at a root: the quantity names in the class. */
  names: string[];
  /** @internal at a root: the columns in the class, the keys `typed`
   *  declares their unit by. */
  columns: string[];
  /** @internal at a root: whether some mark draws one value of the class as
   *  a length on both axes ({@link tieUnit}). */
  tied?: boolean;
  /** @internal at a root: the units the class is the square root of (an
   *  area channel's length, {@link sqrtQuantity}), whose names it answers
   *  to as a key of `scales` ({@link unitVarNames}). */
  rootOf: UnitVar[] = [];
  /** @internal the order the variable was made in: a class's root is its
   *  oldest variable ({@link unify}). */
  readonly serial = nextSerial++;
  constructor(
    readonly name: string,
    column?: string
  ) {
    this.names = [name];
    this.columns = column === undefined ? [] : [column];
  }
  /** The resolved unit, so a printed or hashed space shows what it means. */
  toJSON(): string {
    const root = findRoot(this);
    return root.unit?.unit ?? `'${root.name}`;
  }
}

const findRoot = (v: UnitVar): UnitVar => {
  let root = v;
  while (root.parent !== undefined) root = root.parent;
  // Path compression.
  while (v.parent !== undefined) {
    const next: UnitVar = v.parent;
    v.parent = root;
    v = next;
  }
  return root;
};

/** The names a unit answers to as a key of `scales` (#1324): a key names a
 *  unit. Values in a declared unit (`unit`, the name of its `HasUnit`)
 *  answer to that name only, never to their columns' names; values in no
 *  declared unit answer to their columns, since a plain column is its own
 *  unit, named after it. The one rule every key is matched by
 *  ({@link unitVarNames} for a continuous space, `colorNames` in
 *  scaleScopes.ts for a color or font value). */
export const unitKeyNames = (
  unit: string | undefined,
  columns: readonly string[]
): string[] => (unit !== undefined ? [unit] : [...columns]);

/** What a unit variable's class is, as a key of `scales` reads it: the
 *  declared unit it is bound to, if any, and its columns. */
export type UnitClass = { unit?: string; columns: readonly string[] };

/** The class of a unit variable, then the classes of each unit it is the
 *  square root of ({@link UnitVar.rootOf}), each with how many square roots
 *  the variable's values are from that class's values: 0 for its own. */
export const unitVarClasses = (
  v: UnitVar,
  depth = 0
): (UnitClass & { depth: number })[] => {
  const root = findRoot(v);
  return [
    { unit: root.unit?.unit, columns: root.columns, depth },
    ...root.rootOf.flatMap((of) => unitVarClasses(of, depth + 1)),
  ];
};

/** The names a unit variable answers to as a key of `scales`
 *  ({@link unitKeyNames}): its class's, then those of each unit it is the
 *  square root of, so an area channel's length answers to the unit of the
 *  area it reads (`scaleScopes.ts`). */
export const unitVarNames = (v: UnitVar): string[] =>
  unitVarClasses(v).reduce<string[]>(
    (names, c) => unionInOrder(names, unitKeyNames(c.unit, c.columns)),
    []
  );

/** How many square roots a value of the unit `v` is from a value of the
 *  nearest unit that answers to one of `names` ({@link unitVarNames}): 0
 *  when `v`'s class answers to one itself, 1 when a unit it is the square
 *  root of does (an area channel's length answers to the area's unit), and
 *  so on. Undefined when no name of `v` is in `names`. A `scales` entry
 *  states a domain in the values of the unit its key names, and a unit that
 *  is a square root of it takes that domain's square root. */
export const rootDepth = (
  v: UnitVar,
  names: ReadonlySet<string>
): number | undefined => {
  let depth: number | undefined;
  for (const c of unitVarClasses(v))
    if (
      (depth === undefined || c.depth < depth) &&
      unitKeyNames(c.unit, c.columns).some((n) => names.has(n))
    )
      depth = c.depth;
  return depth;
};

/** A unit variable's representative in the union-find: its declared unit
 *  when its class is bound to one, else the unknown its class stands for
 *  (named by one of its quantities). */
export type UnitTerm =
  | ({ kind: "declared" } & HasUnit)
  | { kind: "unknown"; name: string };

/** The declared unit a unit variable's class is bound to, if any: what
 *  {@link resolveUnit} reads, without building a term. */
export const rootUnit = (v: UnitVar): HasUnit | undefined => findRoot(v).unit;

/** What a unit variable stands for now. */
export const resolveUnit = (v: UnitVar): UnitTerm => {
  const root = findRoot(v);
  return root.unit !== undefined
    ? { kind: "declared", ...root.unit }
    : { kind: "unknown", name: root.name };
};

/** Whether two unit variables are the same unit: one class, or two classes
 *  bound to the same declared unit. */
export const sameUnitVar = (a: UnitVar, b: UnitVar): boolean => {
  const ra = findRoot(a);
  const rb = findRoot(b);
  return ra === rb || (ra.unit !== undefined && ra.unit.unit === rb.unit?.unit);
};

/** A fresh unit variable for quantity `name` (read from `column`, if any),
 *  bound to `unit`, outside the substitution's names: a declared unit is a
 *  concrete term, so it binds no other quantity of that name. */
export const declaredVar = (
  name: string,
  unit: HasUnit,
  column?: string
): UnitVar => {
  const v = new UnitVar(name, column);
  v.unit = unit;
  return v;
};

/** `a` followed by the items of `b` it lacks, in order; `a` itself when `b`
 *  adds nothing. */
export const unionInOrder = <T>(a: T[], b: readonly T[]): T[] => {
  const added = b.filter((x, i) => !a.includes(x) && b.indexOf(x) === i);
  return added.length === 0 ? a : [...a, ...added];
};

/** A string that names a unit: equal for two units iff they are one unit
 *  (as {@link sameUnitVar} decides for their variables). */
export const unitKey = (unit: UnitTerm): string =>
  unit.kind === "declared" ? `declared:${unit.unit}` : `unknown:${unit.name}`;

/**
 * The unit substitution of one type walk: the variable of each unknown
 * quantity's name, and the union-find over them. One per walk, so a binding
 * made anywhere in the figure holds everywhere in it.
 *
 * It is also where the figure's units meet: every declared unit the walk
 * reads ({@link unitOf}) meets the other occurrences of its name
 * ({@link meetUnitTraits}), wherever in the figure they are, and a sum the
 * walk takes ({@link Units.sum}) checks the unit's traits as the figure
 * knows them. A sum of a unit whose traits are still unknown waits, and is
 * checked when an occurrence that knows them is met, so the order in which
 * the walk meets them does not matter.
 */
export class Units {
  /** The render's findings (`RenderSession.diagnostics`): the checks the
   *  walk runs on a sum record their notes here. */
  constructor(readonly diagnostics: Diagnostics = new Diagnostics()) {}

  private readonly vars = new Map<string, UnitVar>();
  /** Each unit's traits as its occurrences have met so far, by name. */
  private readonly definitions = new Map<string, UnitOccurrence>();
  /** The sums of each unit, by name, that wait on its traits. */
  private readonly waiting = new Map<
    string,
    { q: Quantity; where: string }[]
  >();

  /** Meet the declared unit of quantity `q` with the figure's other
   *  occurrences of its name ({@link meetUnitTraits}), and check the sums
   *  that waited on its traits once they are known. */
  meet(q: Quantity): void {
    const unit = q.unit;
    if (unit === undefined) return;
    const name = unit.unit;
    const known = this.definitions.get(name);
    // Unknown traits, or the very traits already met, change nothing.
    if (
      known !== undefined &&
      (unit.traits === undefined || unit.traits === known.traits)
    )
      return;
    const met = meetInto(this.definitions, name, {
      traits: unit.traits,
      difference: unit.difference,
      cycle: q.cycle,
      who: q,
    });
    if (met.traits === undefined) return;
    const waiting = this.waiting.get(name);
    if (waiting === undefined) return;
    this.waiting.delete(name);
    if (met.traits.CanSum !== undefined) return;
    for (const s of waiting) checkSummable(withDefinition(s.q, met), s.where);
  }

  /** Check that `where` may sum values of quantity `q`
   *  ({@link checkSummable}), with its unit's traits as the figure knows
   *  them. While they are unknown the check waits for an occurrence that
   *  knows them ({@link Units.meet}). */
  sum(q: Quantity, where: string): void {
    if (q.unit === undefined) return;
    this.meet(q);
    const name = q.unit.unit;
    const met = this.definitions.get(name)!;
    if (met.traits !== undefined) {
      if (met.traits.CanSum === undefined)
        checkSummable(withDefinition(q, met), where);
      return;
    }
    const waiting = this.waiting.get(name);
    if (waiting === undefined) this.waiting.set(name, [{ q, where }]);
    else if (!waiting.some((s) => s.q === q && s.where === where))
      waiting.push({ q, where });
  }

  /** The variable of unknown quantity `q`'s name, shared by every unknown
   *  quantity of that name. A quantity with no name has a fresh one of its
   *  own, which unifies with anything and binds nothing else. */
  variable(q: Quantity): UnitVar {
    if (q.name === undefined) return new UnitVar("value");
    let v = this.vars.get(q.name);
    if (v === undefined) {
      v = new UnitVar(q.name);
      this.vars.set(q.name, v);
    }
    if (q.column !== undefined) {
      const root = findRoot(v);
      root.columns = unionInOrder(root.columns, [q.column]);
    }
    return withRootOf(v, q);
  }
}

/** `q` with its unit defined as `d` says. */
const withDefinition = (q: Quantity, d: Definition): Quantity => ({
  ...q,
  unit: { ...q.unit!, traits: d.traits, difference: d.difference },
});

/** The unit of quantity `q`: its declared unit, a fresh concrete term that
 *  needs no substitution, which meets the figure's other occurrences of its
 *  name ({@link Units.meet}); else the variable of its name in the installed
 *  substitution ({@link currentUnits}). */
export const unitOf = (q: Quantity): UnitVar => {
  if (q.unit === undefined) return currentUnits().variable(q);
  currentUnits().meet(q);
  return withRootOf(declaredVar(q.name ?? q.unit.unit, q.unit, q.column), q);
};

/** `v`, the unit of quantity `q`, with the unit `q` is the square root of
 *  among its class's {@link UnitVar.rootOf}, when it is one. */
const withRootOf = (v: UnitVar, q: Quantity): UnitVar => {
  if (q.rootOf === undefined) return v;
  const root = findRoot(v);
  const of = unitOf(q.rootOf);
  if (!root.rootOf.some((u) => sameUnitVar(u, of)))
    root.rootOf = [...root.rootOf, of];
  return v;
};

let current: Units | undefined;

/** Run `f` with `units` as the walk's substitution: every datum value that
 *  becomes a space inside `f` takes its unit variable from it. The root of
 *  the type walk (`GoFishNode.resolveUnderlyingSpace`), of the claim walk
 *  (`GoFishNode.resolveExtent`) and of the layout pass (`GoFishNode.layout`)
 *  install the one the root owns. */
export function withUnits<T>(units: Units, f: () => T): T {
  const prev = current;
  current = units;
  try {
    return f();
  } finally {
    current = prev;
  }
}

/** Whether a substitution is installed ({@link withUnits}). */
export const hasUnits = (): boolean => current !== undefined;

/** The installed substitution. Every read of a unit happens inside the type
 *  walk, the claim walk, the embedding pass or the layout pass, which install
 *  it, so a read outside them is an engine bug. */
export const currentUnits = (): Units => {
  if (current === undefined) {
    throw new Error(
      "Internal error: a unit was read outside the type walk, the claim " +
        "walk, the embedding pass and the layout pass, which install the " +
        "walk's unit substitution (withUnits in measure.ts)."
    );
  }
  return current;
};

/** Bind two unit variables to one class, for the whole render. Two classes
 *  bound to different declared units are a {@link MeasureClash}: two
 *  declared units on one shared axis, or one unknown bound to two declared
 *  units. Two bound to one unit meet ({@link meetUnits}), so two instants in
 *  different zones throw. */
export function unify(a: UnitVar, b: UnitVar, site: MeasureSite): UnitVar {
  // The root of the joined class is the older of the two, so a class keeps
  // its representative, and the key of its unit (`unitKey`), whatever order
  // its variables meet in. A node typed late (a chart over `domain()`,
  // made once the keyed domains are fixed) that meets a class in a variable
  // of its own then leaves the class keyed as the domains were.
  let ra = findRoot(a);
  let rb = findRoot(b);
  if (ra === rb) return ra;
  if (rb.serial < ra.serial) [ra, rb] = [rb, ra];
  if (ra.unit !== undefined && rb.unit !== undefined && !sameUnitVar(ra, rb)) {
    throw new MeasureClash(
      { unit: ra.unit.unit, names: ra.names, columns: ra.columns },
      { unit: rb.unit.unit, names: rb.names, columns: rb.columns },
      site
    );
  }
  const unit = ra.unit && rb.unit ? meetUnits(ra.unit, rb.unit) : undefined;
  rb.parent = ra;
  ra.unit = unit ?? ra.unit ?? rb.unit;
  ra.names = unionInOrder(ra.names, rb.names);
  ra.columns = unionInOrder(ra.columns, rb.columns);
  ra.tied ||= rb.tied;
  ra.rootOf = unionInOrder(ra.rootOf, rb.rootOf);
  return ra;
}

/**
 * Record that a mark draws one value of `v`'s unit as a length on both axes
 * (#1087): an aspect lock that derives one axis's data size from the
 * other's. The unit is then one length on x and y, as a declared unit is
 * (#582). The tie is kept on the class, so it holds for every occurrence of
 * the unit the walk unifies with it.
 */
export const tieUnit = (v: UnitVar): void => {
  findRoot(v).tied = true;
};

/** Whether some mark ties `v`'s unit ({@link tieUnit}). */
export const isTiedUnit = (v: UnitVar): boolean => findRoot(v).tied === true;

/**
 * Two declared occurrences of one unit (one name) that meet in a class of
 * the union-find: the one `HasUnit` the class is bound to. It keeps a
 * symbol either side gives, so the title does not depend on which side met
 * first, and the zone either side reads its instants on. Two instants in
 * different zones are an error: the class lies on one axis, and an axis
 * reads one calendar.
 */
const meetUnits = (a: HasUnit, b: HasUnit): HasUnit => {
  const unit = a.symbol === undefined ? b : a;
  const zone = a.zone ?? b.zone;
  if (a.zone !== undefined && b.zone !== undefined && a.zone !== b.zone)
    throw new Error(
      `Two time columns on one axis are read in different time zones, ` +
        `"${a.zone}" and "${b.zone}". One axis reads one calendar: give both ` +
        `columns the same zone in Unit.time({ zone }).`
    );
  return unit.zone === zone ? unit : { ...unit, zone };
};

/** Where two measures meet: the axis (0 or 1) when the clash is on an axis,
 *  and a plain phrase for the composition, read as "(... )" in the message,
 *  e.g. "where marks are lined up". */
export type MeasureSite = { axis?: 0 | 1; where: string };

/** One side of a clash: its declared unit, and the quantities and columns
 *  bound to it (no columns when its values are a count or a share). */
export type ClashSide = { unit: string; names: string[]; columns: string[] };

/**
 * The error for two different declared units on one axis. It is raised where
 * the units meet, which knows the axis index but not the axis's name (`x`,
 * `y`, or a coordinate space's own name such as `r`). The node whose type
 * hook raised it names the axis from where it sits in the tree
 * ({@link MeasureClash.named}) before it reaches the user.
 */
export class MeasureClash extends Error {
  constructor(
    readonly a: ClashSide,
    readonly b: ClashSide,
    readonly site: MeasureSite,
    readonly axisName?: string
  ) {
    super(MeasureClash.message(a, b, site, axisName));
    this.name = "MeasureClash";
  }

  /** This clash with its axis named, or itself when it has no axis or is
   *  already named. */
  named(name: (axis: 0 | 1) => string): MeasureClash {
    return this.site.axis === undefined || this.axisName !== undefined
      ? this
      : new MeasureClash(this.a, this.b, this.site, name(this.site.axis));
  }

  static message(
    a: ClashSide,
    b: ClashSide,
    site: MeasureSite,
    axisName: string | undefined
  ): string {
    const subject =
      site.axis === undefined
        ? "This chart combines"
        : `The ${axisName ?? (site.axis === 0 ? "x" : "y")} axis combines`;
    const side = (s: ClashSide) => `"${s.unit}" (${quoteList(s.names)})`;
    // A unit is declared by column (`typed`), so the example names a column
    // of one side, given the other side's unit. A side with no column is a
    // count or a share, whose unit no column declares.
    const [named, other] = a.columns.length > 0 ? [a, b] : [b, a];
    const same =
      named.columns.length > 0
        ? `If they are the same kind of quantity, declare the same unit for ` +
          `their columns with typed, e.g. ` +
          `typed(rows, { values: { "${named.columns[0]}": "${other.unit}" } }).\n`
        : "";
    return (
      `${subject} two different units, ${side(a)} and ${side(b)} ` +
      `(${site.where}). One axis can show only one unit.\n` +
      same +
      `If they are different kinds of quantity, each needs its own axis: ` +
      `place one chart apart from the other (e.g. with Constraint.position) ` +
      `so they do not share the axis. Two units on one shared axis wait on ` +
      `dual axes (#528).`
    );
  }
}
