// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Underlying Space — /internals/core/underlying-space
// </gofish-wiki>

// Datum-path projection: field access that lifts over a node's row collection.
//
// A selected node's `datum` is the *bag of rows* that flowed into it (the
// operator pipeline binds it as an array; a fully-split leaf is a 1-row bag).
// Reading a field off that bag is a relational projection π_field — the
// multiset of that field's values across the rows.
//
// `projectPath` collapses on homogeneity: it resolves to the common value iff
// every row agrees on it (this covers both the 1-row case and a many-row bag
// that happens to be constant in the field, e.g. all of one lake's species
// rows share `lake`), and to `undefined` when the rows disagree — the honest
// "this field is multi-valued here, grouping by it is ill-posed" signal. This
// is exactly SQL's functional-dependency rule (`ONLY_FULL_GROUP_BY`): a column
// is selectable bare iff it is single-valued within the group.
//
// `pluck` is the un-collapsed sibling — the full set of distinct values — for
// when you genuinely want "every possible value" rather than a scalar key.
import toPath from "lodash/toPath";
import { Frontend } from "gofish-ir";
import once from "lodash/once";
import sumBy from "lodash/sumBy";
import { GoFishRef } from "./_ref";
import {
  chunk,
  fieldNameOf,
  isChunk,
  isField,
  type ChunkKey,
  type FieldAccessor,
} from "./data";
import { getFieldOps, binStepsOf, heldDist, type FieldOp } from "./fieldExpr";
import { chainCells, Cell, CycleCell, KeyCell, type Cells } from "./cells";
import {
  columnType,
  copyColumnTypes,
  getColumnTypes,
  orderByLevels,
  type HasCells,
  type HasDomain,
} from "./schema";
import { describe } from "./calendar";
import { planeCells, type PolygonCells } from "./polygonCells";
import { isStruct, structBin, type StructExprWire } from "./structExpr";
import {
  distCells,
  distKeyCells,
  distVariable,
  isDistKey,
  type DistExpr,
  type DistExprWire,
} from "./distExpr";
import { distOf } from "./dist";
import {
  copyOf,
  distinctOf,
  groupCodes,
  numbersOf,
  readerOf,
  rowIdsOf,
  rowObjectsOf,
  Split,
  subset,
  valuesOf,
  viewOf,
  type NumberColumn,
} from "./rowTable";
import { groupCellOf, setGroupCell, type CellVariable } from "./groupCell";
import type { Cycle } from "../timeWindow";

/** Canonical key for value-equality of (possibly object-valued) field values. */
function eqKey(v: unknown): string {
  return typeof v === "object" && v !== null ? JSON.stringify(v) : String(v);
}

/** Distinct values produced by walking `segments` from `obj`, projecting over
 *  any array encountered (mapping the remaining walk across its elements), and
 *  reading each value the walk reaches with `read` when one is given.
 *  Returns the de-duplicated values in first-seen order. */
function projectValues(
  obj: unknown,
  segments: string[],
  read?: (row: any) => unknown
): unknown[] {
  const out: unknown[] = [];
  const seen = new Set<string>();
  walkRows(obj, segments, (current) => {
    const v = read === undefined ? current : read(current);
    const k = eqKey(v);
    if (!seen.has(k)) {
      seen.add(k);
      out.push(v);
    }
  });
  return out;
}

/** The rows a key function reads when it is projected over `obj` (see
 *  {@link projectBy}): every row the walk reaches through refs and bags,
 *  nested ones included, carrying the column types of the bags it reached
 *  them through. */
export function rowsReached(obj: unknown): unknown[] {
  const rows: unknown[] = [];
  walkRows(
    obj,
    [],
    (row) => rows.push(row),
    (bag) => copyColumnTypes(rows, bag)
  );
  return rows;
}

/** The lists of rows `obj` reaches through refs and bags, for a reader that
 *  wants every row it stands for: each bag of rows as it is, and the rows on
 *  no such bag as one more list. */
export function listsReached(obj: unknown): unknown[][] {
  const lists: unknown[][] = [];
  const loose: unknown[] = [];
  const walk = (current: unknown): void => {
    if (current == null) return;
    if (current instanceof GoFishRef) walk(current.datum);
    else if (!Array.isArray(current)) loose.push(current);
    else if (viewOf(current) !== undefined) lists.push(current);
    else current.forEach(walk);
  };
  walk(obj);
  return loose.length > 0 ? [...lists, loose] : lists;
}

/** Walk `segments` from `obj`, projecting over any array encountered and
 *  through any ref's `.datum`, and `visit` each value the walk reaches
 *  (and `bag` each array it projects over). A value that repeats in one
 *  column of a bag may be visited once: every reader asks which values
 *  there are.
 *
 *  A declared domain case, not a row-vs-list sniff: projection is DEFINED
 *  over nested bags (a bag of refs whose datums are bags of rows, a field
 *  whose value is itself a list), so the walk maps over a list wherever one
 *  sits on the path, at any depth. Every datum it starts from is a list. */
function walkRows(
  obj: unknown,
  segments: string[],
  visit: (value: unknown) => void,
  bag?: (list: unknown[]) => void
): void {
  const walk = (current: unknown, i: number): void => {
    if (current == null) return; // a missing hop contributes no value
    if (current instanceof GoFishRef) {
      // A ref stands in for the bag of rows it points at: descend into its
      // `.datum` at the SAME segment, so `by: "lake"` projects through a
      // `selectAll(...)` ref exactly as a bare row would — no `datum.` prefix.
      walk(current.datum, i);
      return;
    }
    if (Array.isArray(current)) {
      // Project the rest of the walk over every element of the bag.
      bag?.(current);
      const values =
        i === segments.length - 1
          ? distinctOf(current, segments[i])
          : undefined;
      if (values !== undefined) {
        values.forEach(visit);
        return;
      }
      for (const el of rowObjectsOf(current)) walk(el, i);
      return;
    }
    if (i === segments.length) {
      visit(current);
      return;
    }
    walk((current as Record<string, unknown>)[segments[i]], i + 1);
  };

  walk(obj, 0);
}

/** Resolve `path` against `obj` with projection + homogeneity collapse.
 *  Scalar iff the projection is single-valued, else `undefined`. Used by the
 *  `by` option of group/spread/scatter so `by: "lake"` works whenever the rows
 *  agree on `lake`, and falls through to `undefined` when they don't. A
 *  `selectAll(...)` ref descends into its `.datum` bag automatically, so the
 *  same bare field path works on refs (no `datum.` prefix). */
export function projectPath(obj: unknown, path: string): unknown {
  const segments = toPath(path);
  const values = projectValues(obj, segments);
  return values.length === 1 ? values[0] : undefined;
}

/** The key a `by`-style selector gives `obj` (a row, a bag of rows, or a ref
 *  standing in for one), with projection and homogeneity collapse as
 *  `projectPath` does for a field path. A key function is applied to each ROW
 *  the walk reaches, never to the ref or the bag, so it reads the same data
 *  it grouped the rows by. */
export function projectBy(obj: unknown, by: SplitBy): unknown {
  const values = projectByValues(obj, by);
  return values.length === 1 ? values[0] : undefined;
}

/** The distinct values `by` reads off `obj`, before {@link projectBy}'s
 *  collapse: none when no row has the field (or there are no rows), one when
 *  they agree, several when they don't. */
export function projectByValues(obj: unknown, by: SplitBy): unknown[] {
  if (isChunk(by)) {
    throw new Error(
      "chunk(size) keys a group by row position, which a single node's rows " +
        "do not carry; it cannot be read back off a node. Group by a field."
    );
  }
  // A key function reads one row here: a node's rows carry no position.
  return typeof by === "function"
    ? projectValues(obj, [], by as (r: unknown) => unknown)
    : projectValues(obj, toPath(fieldNameOf(by)!));
}

/** The `by` selector accepted by the split operators (group/spread/scatter):
 *  a field-path string, a key function over the row (and its position), a
 *  `field(...)` accessor (possibly carrying a pipeline of domain ops — see
 *  {@link splitEntries}), a `struct({ x, y })` key, or a `chunk(size)` bin
 *  over row position. */
export type SplitBy =
  | string
  | ((r: any, i: number) => unknown)
  | FieldAccessor
  | StructExprWire
  | ChunkKey
  | DistExpr
  | DistExprWire;

/** The key of one group of a split: a value of the `by` field (text or a
 *  number), or a cell ({@link KeyCell}): a {@link Cell} or a
 *  {@link CycleCell} for a binned key (`field(x).bin(p)`), a `PolygonCell`
 *  for a binned struct (`struct({ x, y }).bin(b)`). A cell stands for its id
 *  (`String(cell)`). */
export type SplitKey = string | number | KeyCell;

/** The groups of a split, in order, by their keys ({@link Split}), and whether
 *  the keys have an order (`HasOrder`): the column the key names is declared
 *  ordered (`Trait.ordered()`), or the key is binned (cells are ordered by
 *  nature). An operator
 *  that folds the groups into an ordinal space reads the order here. */
export type SplitGroups<T> = Split<SplitKey, T>;

/**
 * The mutable cell `ChartBuilder` writes the computed default split/travel
 * direction into (issue #752's default-grouping rule — see
 * `notes/design/relational-mark-default-split.md`). `resolved` marks that a
 * default computation already ran for this connector, so the `.mark()`
 * fusion rewrite's internal `.layer(...)` call (which re-enters
 * `ChartBuilder.layer()`) doesn't recompute and overwrite it.
 *
 * Canonical home for both `chart.ts` (which tags every relational mark with
 * an `inferred` cell of this shape) and `chartBuilder.ts` (which computes
 * into it) — a type-only import creates no runtime cycle even though
 * `chart.ts` also imports `ChartBuilder` from `chartBuilder.ts` at runtime.
 */
export type InferredRelational = {
  /** The default split of the connector's bag: the `by` of every flow tier
   *  but the path tier's, outermost first, one connector per group
   *  ({@link splitByTiers}). */
  split?: SplitBy[];
  dir?: "x" | "y";
  /** The path tier's own `by`: the connection variable the connector
   *  threads its operands along, whether `along` named the tier or it was
   *  inferred. A smooth `line` or `ribbon` uses each operand's value of it as
   *  the knots of its curve (see `runKnots` in `connect.tsx`). */
  along?: SplitBy;
  /** The axis the path tier places its groups on by its own `by` field, when
   *  it does: the x of `scatter({ by: "year", x: "year" })`. That axis draws
   *  the connection variable itself, so a `step` curve lets it advance while
   *  every other coordinate holds (`stepPath` in `spline.ts`). */
  parameterAxis?: "x" | "y";
  resolved?: boolean;
  /** The flow's temporal tier, for a TEMPORAL relational mark
   *  (`time.transition()`). A spatial connector threads a tier of the flow
   *  that lays marks out in space; a temporal one threads the tier that lays
   *  them out in time, so the same cell carries the clock the mark reads and
   *  the field its keyframes are keyed by. Undefined for every spatial
   *  connector. */
  time?: TimeTier;
};

/** The temporal tier a `time.sequence(...)` contributes to a flow: the field
 *  whose values are the keyframes, plus the clock the sequence owns. The clock
 *  is read at PAINT time by everything that reads it — the sequence's own hold
 *  and a `time.transition()`'s playhead alike — so a value it emits patches
 *  attributes rather than re-resolving the chart. Whoever reads it during
 *  resolve does so through `readLive`, to build and register it without making
 *  it a pipeline dependency. */
export type TimeTier = {
  by: string;
  clock: () => number;
  /** The sequence's keyframes, in time order: every value of `by` the flow
   *  split on. A transition reads it to tell a gap in one mark's run (two of
   *  its knots that are NOT neighbors here) from a step between neighbors. */
  knots: () => number[];
  /** The cycle of the time axis when the sequence is cyclic: every reader of
   *  time reads it around the seam (see `src/timeWindow.ts`). */
  cycle: () => Cycle | undefined;
  /** Wall-clock milliseconds per unit of `by` on the clock (ms per year, say),
   *  so a timing written in ms (a stagger's `lag`) can be read against a
   *  stretch between two keyframes. */
  msPerUnit: () => number;
};

/** Whether the path `name` is the name of a row's own column, with no steps
 *  into a value. */
const isColumnName = (name: string): boolean => {
  const segments = toPath(name);
  return segments.length === 1 && segments[0] === name;
};

/** Build the grouping key-function for a single split. Exists so that path
 *  parsing happens once per split (closing over the parsed `segments`) rather
 *  than once per row, and so the `typeof by === "function"` dispatch is resolved
 *  once rather than re-checked for every row.
 *
 *  A `field(...)` accessor grouping-keys off its `.name`, identical to
 *  passing the bare field-name string — its reordering ops (if any) are
 *  applied separately, over the grouped Map, by {@link splitEntries}. A
 *  binned key (`field(x).bin(p)`, `struct({ x, y }).bin(b)`) keys each row by
 *  its CELL among the cells over `data`'s domain ({@link binKey}), the same
 *  cell objects every split over that domain is keyed by.
 *
 *  Projected keys are runtime strings/numbers/cells (or `undefined` for
 *  ill-posed groups, where the bag disagrees on the key, and for a row with
 *  no value); the assertion bridges the honest `unknown` produced by
 *  projection + homogeneity collapse. A key function
 *  also reads the row's position `i`. A `chunk(size)` reads only that, so it
 *  has no key of a row ({@link keyCodes}). */
export function splitKeyFn(
  by: Exclude<SplitBy, ChunkKey>,
  data: unknown
): (r: any, i: number) => SplitKey | undefined {
  if (typeof by === "function") return by as (r: any, i: number) => SplitKey;
  const binned = binKey(by, data);
  if (binned !== undefined) return binned.key;
  const segments = toPath(fieldNameOf(by)!);
  return (r: any) => {
    const values = projectValues(r, segments);
    return (values.length === 1 ? values[0] : undefined) as string | number;
  };
}

/**
 * Group a connector's bag of refs, in flow order, the way the flow's tiers
 * grouped them: one group per combination of the keys `tiers` (the flow's
 * `by`s but the path tier's, outermost first) gave the ref's mark. A ref's
 * key under a tier is the key that tier's split gave the group the ref's
 * mark is in: the `key` of the mark's ancestor that the split made, which
 * `createOperator` stamps with the split's `by` (`GoFishNode.keyBy`), or the
 * key of the ref's row where one node holds the groups (`rowKey`). So it
 * is the split's own key in every form: a field's value, a key function's, a
 * `chunk(n)`'s position within its parent group, or a binned key's cell over
 * the split's domain. Nothing is recomputed from the mark's rows, which do
 * not carry that position or domain.
 */
export function splitByTiers(
  tiers: readonly SplitBy[],
  refs: GoFishRef[]
): Map<string, GoFishRef[]> {
  const keyUnder = (r: GoFishRef, by: SplitBy): string | undefined => {
    for (let n = r.targetNode; n !== undefined; n = n.parent)
      if (n.keyBy === by)
        return n === r.targetNode && r._row !== undefined
          ? n.rowKey!(r._row)
          : n.key;
    return undefined;
  };
  // Unit-separator join: a bare `join("")` would collide composite keys like
  // ("ab","c") and ("a","bc").
  return Map.groupBy(refs, (r) =>
    tiers.map((by) => String(keyUnder(r, by))).join("\u001f")
  );
}

/** Numeric-aware, lodash-`orderBy`-compatible-enough key comparator: compares
 *  as numbers when both keys coerce to finite numbers, else falls back to
 *  string comparison. Used by `field(...).sort()`'s no-arg (sort-by-key) form.
 *  A cell of the line compares by its start (its id is its start, as text),
 *  and a part of a cycle by its place in the cycle. */
function compareKeys(a: unknown, b: unknown): number {
  if (a instanceof CycleCell && b instanceof CycleCell)
    return a.index - b.index;
  const na = typeof a === "number" ? a : Number(a);
  const nb = typeof b === "number" ? b : Number(b);
  if (Number.isFinite(na) && Number.isFinite(nb)) return na - nb;
  return String(a).localeCompare(String(b));
}

/**
 * A memo of what is built once per domain (each a `HasDomain`, the record a
 * column's type carries: the same object in every split leaf and `filter`
 * result of the typed data), per op object (the value a `bin` op holds, the
 * same object each time the op runs), and per column key: so every group of
 * a split over one domain gets the same cell objects, in the same order.
 */
function memoByDomains<V>(): (
  domains: readonly object[],
  op: object,
  key: string,
  build: () => V
) => V {
  type Level = WeakMap<object, Level | Map<string, V>>;
  const root: Level = new WeakMap();
  return (domains, op, key, build) => {
    let level = root;
    for (const o of domains) {
      let next = level.get(o) as Level | undefined;
      if (next === undefined) level.set(o, (next = new WeakMap()));
      level = next;
    }
    let byKey = level.get(op) as Map<string, V> | undefined;
    if (byKey === undefined) level.set(op, (byKey = new Map()));
    let v = byKey.get(key);
    if (v === undefined) byKey.set(key, (v = build()));
    return v;
  };
}

const cellsMemo = memoByDomains<Cells>();

/** The domain of the column `name` in `d`: the one its column type carries
 *  (`HasDomain`, schema.ts), computed once when the data was typed, never
 *  from the rows of `d`. Undefined when the column has no values. A column
 *  whose values are not all finite numbers has no domain: binning it is an
 *  error that names the column, and the value when `d` holds one. */
function domainOf(
  d: unknown,
  name: string,
  where: string
): HasDomain | undefined {
  const domain = columnType(d, name)?.HasDomain;
  if (domain !== undefined) return domain;
  let stray: unknown;
  let any = false;
  walkRows(d, [name], (v) => {
    if (v == null) return;
    any = true;
    if (stray === undefined && (typeof v !== "number" || !Number.isFinite(v)))
      stray = v;
  });
  if (!any) return undefined;
  if (stray !== undefined)
    throw new Error(
      `${where}: the column "${name}" must hold finite numbers, but it has ` +
        `the value ${describe(stray)}.`
    );
  throw new Error(
    getColumnTypes(d) === undefined
      ? `${where}: the rows carry no column types, so the column "${name}" ` +
        `has no domain to bin over. The data a chart or a derive types ` +
        `carries them; an operator that makes new arrays of its rows must ` +
        `copy them (copyColumnTypes).`
      : `${where}: the column "${name}" must hold finite numbers, but in ` +
        `the data it was typed with it holds other values, so it has no ` +
        `domain.`
  );
}

/** The cells `field(name).bin(a).bin(b)...` maps values to: the cells of the
 *  chain of bins (one per `bin` op, in order) over the column's domain, the
 *  one its type carries ({@link domainOf}), so every group of a split over
 *  the column has the same cells, whatever rows it holds. A column of cells
 *  (`HasCells`, `Cell(c)`) is already binned by its cutting, so its chain
 *  starts with it: `field(name)` alone is `field(x).bin(c)`, and a `.bin`
 *  on it splits its cells. Memoized on the domain and the last bin (the
 *  last `bin` op, else the column's `HasCells`): an op is made by appending
 *  it to an expression, so the bins before it are always the same. */
function domainCells(
  name: string,
  d: Record<string, any>[],
  binOps: readonly Extract<FieldOp, { op: "bin" }>[],
  own: HasCells | undefined
): Cells {
  const where = `field("${name}").bin(...)`;
  const domain = domainOf(d, name, where);
  const build = () =>
    chainCells(
      [...(own !== undefined ? [own.bin] : []), ...binStepsOf(binOps, where)],
      domain,
      columnType(d, name)?.HasUnit?.zone,
      where
    );
  return domain === undefined
    ? build()
    : cellsMemo([domain], binOps[binOps.length - 1] ?? own!, name, build);
}

const planeMemo = memoByDomains<PolygonCells>();

/** The cells of `struct({ x, y }).bin(bin)` over the two columns' domains
 *  ({@link domainOf}), as {@link domainCells} does in 1D. */
function domainPlane(
  fields: { x: string; y: string },
  d: unknown,
  bin: object,
  where: string
): PolygonCells {
  const x = domainOf(d, fields.x, where);
  const y = domainOf(d, fields.y, where);
  const build = () =>
    planeCells(bin as Parameters<typeof planeCells>[0], fields, x, y, where);
  return x === undefined || y === undefined
    ? build()
    : planeMemo([x, y], bin, JSON.stringify([fields.x, fields.y]), build);
}

/** The loud error for a value a binned key has no cell for. */
const outsideDomain = (where: string, what: string, v: string): Error =>
  new Error(
    `${where}: the ${what} ${v} is outside the ${what === "point" ? "columns' domains" : "column's domain"} ` +
      `(its values in the data it was typed with), so it has no cell. A ` +
      `derive that makes new values makes a new domain: bin after it.`
  );

/** The position in `cells` of the cell each number falls in, or -1 where it is
 *  missing. A number in no cell is an error, which `outside` throws.
 *  Undefined when there is no column of numbers to read. */
function codeNumbers(
  xs: NumberColumn | undefined,
  cells: Cells,
  outside: (x: number) => never
): Int32Array | undefined {
  if (xs === undefined) return undefined;
  const { values, missing } = xs;
  const codes = new Int32Array(values.length);
  for (let j = 0; j < codes.length; j++) {
    if (missing !== undefined && missing[j] !== 0) codes[j] = -1;
    else if ((codes[j] = cells.indexOf(values[j])) < 0) outside(values[j]);
  }
  return codes;
}

/** {@link codeNumbers} for the points `(xs[j], ys[j])`: -1 where either number
 *  is missing. */
function codePoints(
  xs: NumberColumn | undefined,
  ys: NumberColumn | undefined,
  cells: PolygonCells,
  outside: (x: number, y: number) => never
): Int32Array | undefined {
  if (xs === undefined || ys === undefined) return undefined;
  const codes = new Int32Array(xs.values.length);
  for (let j = 0; j < codes.length; j++) {
    const x = xs.values[j];
    const y = ys.values[j];
    if (xs.missing?.[j] || ys.missing?.[j]) codes[j] = -1;
    else if ((codes[j] = cells.indexOf(x, y)) < 0) outside(x, y);
  }
  return codes;
}

/**
 * A binned key's cells over `data`'s domain, in order, and the key it gives
 * a row, a bag of rows, or a ref: the cell its rows fall in, collapsed over
 * the rows as any key is (undefined when they fall in different cells, or
 * have no value). Undefined when `by` is not binned.
 *
 *  - `field(x).bin(p)`: the cells of `p` over the column's domain
 *    ({@link domainCells}), each a {@link Cell}.
 *  - `struct({ x, y }).bin(b)`: the cells of `b` over the two columns'
 *    domain ({@link domainPlane}), each a `PolygonCell`. A struct with
 *    no bin has no cells yet: it is an error.
 *
 * A value outside the domain has no cell, which is an error.
 */
function binKey(
  by: SplitBy,
  data: unknown
):
  | {
      cells: readonly KeyCell[];
      key: (r: unknown) => KeyCell | undefined;
      /** The position in `cells` of the cell each of `rows` falls in, or -1
       *  for a row with a missing value. */
      codes: (rows: readonly unknown[]) => Int32Array;
    }
  | undefined {
  // The position of the one cell `visit` gives `r`'s rows, or -1 when they
  // fall in different cells or in none.
  const collapse =
    (visit: (r: unknown, add: (code: number) => void) => void) =>
    (r: unknown): number => {
      let first = -1;
      let mixed = false;
      visit(r, (code) => {
        if (first < 0) first = code;
        else if (code !== first) mixed = true;
      });
      return mixed ? -1 : first;
    };
  if (isStruct(by)) {
    const { x, y } = by.fields;
    const where = `struct({ x: "${x}", y: "${y}" }).bin(...)`;
    const bin = structBin(by);
    if (bin === undefined)
      throw new Error(
        `struct({ x: "${x}", y: "${y}" }) as a key needs .bin(...): bin it ` +
          `with a call in the Binning family, e.g. .bin(Binning.hex({ radius: 1 })), ` +
          `so each group is a cell.`
      );
    // A struct from the wire (Python) did not pass `.bin`'s check.
    Frontend.checkStructBinning(bin, where);
    const plane = domainPlane(by.fields, data, bin, where);
    const outside = (vx: unknown, vy: unknown): never => {
      throw outsideDomain(
        where,
        "point",
        `(${JSON.stringify(vx)}, ${JSON.stringify(vy)})`
      );
    };
    const codeOf = collapse((r, add) =>
      walkRows(r, [], (row) => {
        const { [x]: vx, [y]: vy } = row as Record<string, unknown>;
        if (vx == null || vy == null) return;
        const code =
          typeof vx === "number" && typeof vy === "number"
            ? plane.indexOf(vx, vy)
            : -1;
        add(code < 0 ? outside(vx, vy) : code);
      })
    );
    return {
      cells: plane.cells,
      key: (r) => plane.cells[codeOf(r)],
      codes: (rows) =>
        codePoints(numbersOf(rows, x), numbersOf(rows, y), plane, outside) ??
        Int32Array.from(rowObjectsOf(rows), codeOf),
    };
  }
  const binOps = getFieldOps(by).filter(
    (o): o is Extract<FieldOp, { op: "bin" }> => o.op === "bin"
  );
  // A column of cells (`Cell(c)`) is binned by its type.
  const own = columnType(data, fieldNameOf(by))?.HasCells;
  if (binOps.length === 0 && own === undefined) return undefined;
  if (binOps.length > 0 && !isField(by))
    throw new Error(
      "field(...).bin() requires a field(name) accessor as `by`, not a function."
    );
  const name = fieldNameOf(by)!;
  const line = domainCells(name, data as Record<string, any>[], binOps, own);
  const outside = (v: unknown): never => {
    throw outsideDomain(
      `field("${name}").bin(...)`,
      "value",
      JSON.stringify(v)
    );
  };
  const codeOf = collapse((r, add) =>
    walkRows(r, [name], (v) => {
      const code = typeof v === "number" ? line.indexOf(v) : -1;
      add(code < 0 ? outside(v) : code);
    })
  );
  return {
    cells: line.cells,
    key: (r) => line.cells[codeOf(r)],
    codes: (rows) =>
      codeNumbers(numbersOf(rows, name), line, outside) ??
      Int32Array.from(rowObjectsOf(rows), codeOf),
  };
}

/** The groups of a split before any row is moved: the group of each row (-1
 *  for none), and each group's key. */
type Codes = { codes: Int32Array; keys: readonly (SplitKey | undefined)[] };

/** `rows` coded by any other key: a group per key, in order of first
 *  appearance. A row with no key is in the group of undefined. */
function keyCodes(by: SplitBy, rows: readonly unknown[], d: unknown): Codes {
  if (isChunk(by)) {
    const { size } = by;
    const codes = new Int32Array(rows.length);
    for (let j = 0; j < codes.length; j++) codes[j] = Math.floor(j / size);
    const keys: number[] = [];
    for (let k = 0; k * size < codes.length; k++) keys.push(k);
    return { codes, keys };
  }
  const name = fieldNameOf(by);
  const found =
    name !== undefined && isColumnName(name)
      ? groupCodes(rows, name)
      : undefined;
  if (found !== undefined) return found as Codes;
  const keyOf = splitKeyFn(by, d);
  const objects = rowObjectsOf(rows);
  const codes = new Int32Array(rows.length);
  const place = new Map<SplitKey | undefined, number>();
  for (let j = 0; j < codes.length; j++) {
    const key = keyOf(objects[j], j);
    let code = place.get(key);
    if (code === undefined) place.set(key, (code = place.size));
    codes[j] = code;
  }
  return { codes, keys: [...place.keys()] };
}

/** The groups of a key over a distribution, `cells` its cells over `d`'s
 *  distribution of `variable`: one per cell, in order, each holding every
 *  row of `d` (the rows give the distribution; they are not in one cell or
 *  another) and the cell it is (groupCell.ts), so the distribution in it is
 *  the whole one restricted to it. */
function distEntries<T extends Record<string, any>>(
  cells: readonly Cell[],
  variable: CellVariable,
  d: T[]
): SplitGroups<T> {
  return Split.of(
    cells.map((cell) => [
      cell as SplitKey,
      setGroupCell(copyColumnTypes(copyOf(d), d), {
        variable,
        cell: { min: cell.start, max: cell.end },
        whole: d,
      }),
    ])
  );
}

/** The sum of `by` over a group's rows, which orders it. */
const groupSum = (group: readonly unknown[], by: string): number =>
  isColumnName(by)
    ? sumBy(valuesOf(group, by) as ArrayLike<number>, (v) => v)
    : sumBy(rowObjectsOf(group), by);

/** Reorder `entries`: with `values` (#735), by that explicit group-key
 *  order — groups not listed are appended after, in natural sort order; with
 *  `by`, by the SUM of that field over each entry's rows; with neither, by
 *  the entry's own group key (numeric-aware). */
function sortEntries<T>(
  entries: SplitGroups<T>,
  op: Extract<FieldOp, { op: "sort" }>
): SplitGroups<T> {
  const places = [...entries.keys()].map((_, g) => g);
  const key = (g: number) => entries.keyAt(g);
  if (op.values !== undefined) {
    const rank = new Map<unknown, number>(op.values.map((v, i) => [v, i]));
    // A cell is listed by its start (or its id).
    const rankOf = (k: SplitKey) =>
      k instanceof Cell
        ? (rank.get(k.start) ?? rank.get(k.id))
        : k instanceof KeyCell
          ? rank.get(k.id)
          : rank.get(k);
    places.sort((a, b) => {
      const ra = rankOf(key(a));
      const rb = rankOf(key(b));
      if (ra !== undefined && rb !== undefined) return ra - rb;
      if (ra !== undefined) return -1;
      if (rb !== undefined) return 1;
      return compareKeys(key(a), key(b));
    });
    return entries.picked(places);
  }
  const dir = op.order === "desc" ? -1 : 1;
  if (op.by !== undefined) {
    const by = op.by;
    const sums = places.map((g) => groupSum(entries.at(g), by));
    places.sort((a, b) => dir * (sums[a] - sums[b]));
  } else {
    places.sort((a, b) => dir * compareKeys(key(a), key(b)));
  }
  return entries.picked(places);
}

/** `entries` reordered by one `sort` or `reverse` op. */
function reorderEntries<T>(
  entries: SplitGroups<T>,
  op: Extract<FieldOp, { op: "sort" | "reverse" }>
): SplitGroups<T> {
  return op.op === "sort"
    ? sortEntries(entries, op)
    : entries.picked([...entries.keys()].map((_, g) => entries.size - 1 - g));
}

/** `entries` reordered by the `sort` and `reverse` ops a `field(...)`
 *  accessor carries, in order: the reordering {@link splitEntries} applies
 *  to its groups. A stack over a `HasMidpoint` column runs it over every level
 *  of the order (spread.tsx), so it knows the order the split lays the
 *  levels out in even when a row has only some of them. */
export function orderEntries<T>(
  by: SplitBy | undefined,
  entries: SplitGroups<T>
): SplitGroups<T> {
  for (const op of getFieldOps(by)) {
    if (op.op === "sort" || op.op === "reverse")
      entries = reorderEntries(entries, op);
  }
  return entries;
}

/** The key an operator splits by: its `by`, or with no `by` a split by row
 *  identity, `chunk(1)`: one group `[row]` per row, keyed by position. This
 *  is the one place that default lives. */
export const splitByOf = (by: SplitBy | undefined): SplitBy => by ?? chunk(1);

/**
 * Group `d` by `by` (via {@link splitKeyFn}): in the order of the column's
 * levels when the data declares them (`HasLevels`, see schema.ts), else in
 * order of first appearance. A binned key (`bin`, or a
 * binned struct) is grouped by its cells instead, over the column's domain,
 * keyed by cell, one entry per cell, in order, empty cells included (see
 * {@link binKey}). Then apply any pipeline ops carried by a `field(...)`
 * accessor (read via `getFieldOps`) IN ORDER:
 *   - `dropNulls` filters out rows whose value at `by`'s field is
 *     `null`/`undefined`, BEFORE grouping, so it is equivalent regardless of
 *     where `dropNulls` sits in the chain.
 *   - `sort` / `reverse` reorder the groups.
 *   - a value-slot op (`sum`/`mean`/`count`/`distinct`) in a `by` slot, or
 *     `normalize`, throws — those aren't domain ops.
 * No `by` is a split by row identity ({@link splitByOf}).
 * Central helper so spread/group/scatter share one split+ops pipeline —
 * a `by` string or function carries no ops, so its groups are as
 * `Map.groupBy` makes them. The groups say whether their keys have an order
 * ({@link SplitGroups}).
 */
export function splitEntries<T extends Record<string, any>>(
  byOpt: SplitBy | undefined,
  d: T[]
): SplitGroups<T> {
  // A key over a distribution: `d.bin(p)`, or a field binned over a column
  // that holds one (`derive(kde(x))`), cut at its own quantiles.
  if (isDistKey(byOpt))
    return distEntries(distKeyCells(byOpt, d).cells, distVariable(byOpt), d);
  const held = isField(byOpt) ? heldDist(d, byOpt.name) : undefined;
  if (held !== undefined) {
    const name = (byOpt as FieldAccessor).name;
    const where = `field("${name}").bin(...)`;
    const ops = getFieldOps(byOpt);
    if (ops.length !== 1 || ops[0].op !== "bin")
      throw new Error(
        `${where}: the column "${name}" holds a distribution, which a key ` +
          `cuts into cells once, field("${name}").bin(p), with no other op.`
      );
    return distEntries(
      distCells(ops[0].partition, distOf(held), where),
      { kind: "column", name },
      d
    );
  }
  const by = splitByOf(byOpt);
  const ops = getFieldOps(by);
  let rows = d;
  if (ops.some((op) => op.op === "dropNulls")) {
    if (!isField(by)) {
      throw new Error(
        "field(...).dropNulls() requires a field(name) accessor as `by`, not a function."
      );
    }
    const name = by.name;
    const read = readerOf(d, name);
    rows = subset(
      d,
      Uint32Array.from(d.keys()).filter((j) => read(j) != null)
    );
  }
  // A binned key's groups are its cells over `d`'s domain, in order, so a
  // cell none of `rows` falls in is kept, with no rows, and a row with a
  // missing value is in none. Any other key's are its values, in order of first
  // appearance, or in the order of the column's levels when the data's
  // column types declare them (HasLevels). The groups have an order when the
  // levels are ordered (HasOrder). The ops below reorder from there.
  const binned = binKey(by, d);
  const column = fieldNameOf(by);
  const type = columnType(d, column);
  const ordered = binned !== undefined || type?.HasOrder !== undefined;
  const { codes, keys } =
    binned !== undefined
      ? { codes: binned.codes(rows), keys: binned.cells }
      : keyCodes(by, rows, d);
  let entries = Split.by(rows, codes, keys as readonly SplitKey[]);
  if (binned !== undefined) {
    // Each cell of a column's line is an interval of the column: its group
    // knows it (groupCell.ts), so a distribution of the column in it is the
    // whole group's restricted to it.
    if (column !== undefined)
      entries.tagged((group, g) => {
        const cell = keys[g];
        if (cell instanceof Cell)
          setGroupCell(group, {
            variable: { kind: "column", name: column },
            cell: { min: cell.start, max: cell.end },
            whole: d,
          });
      });
  } else if (type?.HasLevels) {
    const ordered = orderByLevels(column!, type.HasLevels, [...entries.keys()]);
    entries = entries.picked(ordered.map((k) => entries.placeOf(k)!));
  }
  for (const op of ops) {
    switch (op.op) {
      case "dropNulls":
        break; // filtered above, before grouping
      case "bin":
        break; // grouped by its cells above
      case "sort":
      case "reverse":
        entries = reorderEntries(entries, op);
        break;
      case "sum":
      case "mean":
      case "median":
      case "count":
      case "distinct":
        throw new Error(
          `field(...).${op.op}() is an aggregate op — valid on a value channel ` +
            `(e.g. rect({ h: field(...).${op.op}() })), not on \`by\`.`
        );
      case "normalize":
      case "map":
      case "reduce":
      case "member":
        throw new Error(
          `field(...).${op.op === "member" ? op.name : op.op}(...) computes ` +
            `values — valid on a value channel (e.g. rect({ h })), not on ` +
            `\`by\`. To group by computed values, derive a column first.`
        );
    }
  }
  keepCell(byOpt, d, entries);
  if (ordered) entries.hasOrder = true;
  return entries;
}

/**
 * A cell's rows split again (a spread by species in a cell of a binned
 * partition) are still in the cell: each group keeps the cell's interval,
 * and its whole is the group the same split gives for its rows in the
 * cell's whole. So a distribution in it is that group's restricted to the
 * cell. A group that is a cell of its own keeps its own.
 */
function keepCell<T>(
  byOpt: SplitBy | undefined,
  d: T[],
  entries: SplitGroups<T>
): void {
  const c = groupCellOf(d);
  if (c === undefined) return;
  // Only a distribution reads the whole, so it is split when one does: each
  // group's is the part that has its first row.
  const wholeOf = once(() => {
    const groups = [...entries.values()].filter((group) => group.length > 0);
    const wholes = [...splitEntries(byOpt, c.whole as any[]).values()];
    const ids = rowIdsOf([...groups, ...wholes]);
    const sought = new Set<unknown>(groups.map((_, i) => ids[i][0]));
    const partOf = new Map<unknown, readonly unknown[]>();
    wholes.forEach((whole, i) => {
      const rows = ids[groups.length + i];
      for (let j = 0; j < rows.length && sought.size > 0; j++)
        if (sought.delete(rows[j])) partOf.set(rows[j], whole);
    });
    return new Map(groups.map((g, i) => [g, partOf.get(ids[i][0]) ?? g]));
  });
  entries.tagged((group) => {
    if (group.length === 0 || groupCellOf(group) !== undefined) return;
    setGroupCell(group, {
      variable: c.variable,
      cell: c.cell,
      get whole() {
        return wholeOf().get(group)!;
      },
    });
  });
}

/** Which axes a scatter-family opts object positions: `x`/`y` true when a
 *  plain point value or a full range (`Min`+`Max`) is given for that axis.
 *  Shared by `Scatter`'s `isPlaced` (over the axes merged with `dims`) and
 *  the `arrangement` declaration the scatter operator hands `createOperator`
 *  (both in `graphicalOperators/scatter.tsx`) so the two don't drift. */
export function scatterPositions(opts: {
  x?: unknown;
  xMin?: unknown;
  xMax?: unknown;
  y?: unknown;
  yMin?: unknown;
  yMax?: unknown;
}): { x: boolean; y: boolean } {
  return {
    x:
      opts.x !== undefined ||
      (opts.xMin !== undefined && opts.xMax !== undefined),
    y:
      opts.y !== undefined ||
      (opts.yMin !== undefined && opts.yMax !== undefined),
  };
}

/** The full set of distinct values at `path` ("every possible value"), with no
 *  collapse. `source` may be a ref (anything exposing `.datum`), a row array,
 *  or a single row. Use when you want the multiset, not a scalar key. */
export function pluck(source: any, path: string): unknown[] {
  const root =
    source != null && typeof source === "object" && "datum" in source
      ? (source as { datum: unknown }).datum
      : source;
  return projectValues(root, toPath(path));
}
