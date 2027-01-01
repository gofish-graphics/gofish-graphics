// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Frontend IR — /internals/frontend/serialization
// </gofish-wiki>

/**
 * GoFish Frontend IR — schema types.
 *
 * The frontend IR captures a GoFish chart specification at the source level,
 * before macro expansion and elaboration. v0 mirrors the existing widget
 * wire format exactly (lowercase type tags, __combinator flag, channel
 * slots accept strings/numbers/sentinels). See the architecture essay for
 * the multi-stage design and the planned v0.1+ improvements.
 */

/** Top-level wrapper for a serialized GoFish chart. */
export interface FrontendIRDocument {
  irVersion: 0;
  ir: "gofish-frontend";
  /** Optional URL of the JSON Schema this document claims to conform to. */
  $schema?: string;
  root: FrontendIR;
  /** The rows of every chart in the document that has rows of its own, by
   *  the id its `{type: "table", id}` data names (see {@link DataIR}). A
   *  document JS writes carries them as JSON rows; a Python host ships each
   *  table as base64 Arrow instead, an encoding it decodes before
   *  rebuilding. */
  tables?: Tables;
}

/** Rows by table id: what a `{type: "table", id}` data field names. */
export type Tables = Record<string, Array<Record<string, unknown>>>;

/**
 * A frontend-IR root holds anything a mark position holds ({@link MarkIR}):
 * a chart, a `.layer(...)` chain, a `layer([...])` of charts or marks, or a
 * bare mark. It is one rule, so a chart crosses the same way wherever it
 * sits, and so does a chain.
 */
export type FrontendIR = MarkIR;

/**
 * Metadata that any node may carry. v0 emitters leave `meta` unset; later
 * passes (underlying-space inference, scale resolution, etc.) populate the
 * relevant fields. The slot is reserved so additive evolution doesn't
 * require a schema bump.
 */
export interface Meta {
  /** Source-position attribution — populated by future build-time hooks. */
  loc?: SourceLocation;
  /** Underlying-space classification — populated post-elaboration. */
  space?: UnderlyingSpaceAnnotation;
  /** Open extension for unknown pass-specific annotations. */
  [key: string]: unknown;
}

export interface SourceLocation {
  file: string;
  line: number;
  column: number;
}

export interface UnderlyingSpaceAnnotation {
  type: "SIZE" | "POSITION" | "ORDINAL" | "DIFFERENCE" | "UNDEFINED";
}

/** Mixin properties available on every IR node. */
export interface BaseIRNode {
  /** User-supplied origin metadata. Currently carries the `.name(...)` value if set. */
  origin?: Origin;
  /** Reserved for inline annotations attached by future passes. */
  meta?: Meta;
}

export interface TranslateIR {
  x?: number;
  y?: number;
}

interface TranslatableIR {
  /** Structural pixel translation reapplied by the runtime deserializer. */
  translate?: TranslateIR;
}

/** Mixin for every operator: fields real producers put on the wire that the
 *  JS factory strips (`FACTORY_ONLY_KEYS` in createOperator.ts) before
 *  layout. Mirrors `OPERATOR_BASE_FIELDS` in descriptors.ts. */
interface OperatorFlagsIR {
  /** Dev escape hatch (`debug: true`); a no-op for layout. */
  debug?: boolean;
}

export interface Origin {
  /** User-supplied name via `.name("bars")` on the fluent builder. */
  name?: string;
  /** Optional captured call-site stack — unset in v0. */
  stack?: string;
}

// ---------------------------------------------------------------------------
// Roots
// ---------------------------------------------------------------------------

/** A standard chart: data → operators → mark. */
export interface ChartIR extends BaseIRNode {
  type: "chart";
  data: DataIR;
  operators?: OperatorIR[];
  mark: MarkIR;
  /** The chart's options, or a `firstFit` choice among them. */
  options?: Record<string, unknown> | ChoiceIR<Record<string, unknown>>;
  zOrder?: number;
  /** `chart(...).hidden(b)`: the chart is laid out and paints nothing. */
  hidden?: boolean;
  /**
   * Chart-level name (from `chart(...).name("scatter")` in Python /
   * `node.name(...)` on a resolved chart in JS) so a sibling
   * `Layer([...]).relate(...)` callback can reference this chart. A
   * `createName(...)` token sentinel is also accepted on the wire.
   */
  name?: string;
}

/**
 * A `chart(...).layer(...)` chain: tiers stacked in order, each offered the
 * previous tier's marks as its scope. The first tier is a chart; a later
 * tier is anything a mark position holds (a chart, often an empty `chart()`
 * scope with `{type: "previous-tier"}` data, or a bare mark such as a
 * relational `line()` or an annotation `text(...)`). The deserializer
 * rebuilds it through the real `LayerBuilder`, so JS owns the chain's tier
 * wiring and its render logic (inferred axis titles, the root tier's `axes`).
 * It sits wherever a chart can: at the root, and in any mark position, where
 * a first tier with `previous-tier` data binds the rows of the partition the
 * chain sits in. Its own wire type, so `"layer"` means one thing, the
 * combinator mark.
 */
export interface LayerChainIR extends BaseIRNode {
  type: "layer-chain";
  tiers: MarkIR[];
}

// ---------------------------------------------------------------------------
// Data
// ---------------------------------------------------------------------------

/**
 * The data field on a chart. Every chart says where its rows come from, in
 * one of four ways, wherever the chart sits (the root, a mark position, a
 * tier of a `.layer(...)` chain):
 *
 * - **Table**: `{type: "table", id}` names rows of the chart's own. The rows
 *   travel beside the IR, keyed by id, in the document's `tables` (JSON rows
 *   in a document JS writes; base64 Arrow when a Python host ships it, which
 *   the host decodes before rebuilding). The ids are the writer's own, unique
 *   within one document.
 * - **Select reference**: `{type: "select", layer: "name", mode?}` resolves a
 *   sibling chart's named-mark output at deserialize time. The optional `mode`
 *   discriminates the plural `selectAll()` (`"all"`, an array of refs) from the
 *   singular `ref(name)` used as chart data (`"one"` or absent, a single ref).
 * - **List of selections**: a list of plural select references, one after
 *   another (`chart([selectAll("days").down, selectAll("moods").up])`).
 * - **Previous tier**: `{type: "previous-tier"}` marks an empty `chart()` /
 *   `Chart()` scope: its rows are those of the enclosing scope. Inside a
 *   `.layer(...)` chain that is the previous tier's marks; the deserializer
 *   maps it to the JS `PREVIOUS_LAYER_MARKS` sentinel so `LayerBuilder`'s own
 *   `wireTiers()` (auto-naming the producer's mark + binding this tier to
 *   `selectAll(name)`) runs JS-side. In a mark position
 *   (`.mark(chart().flow(...))`) it is the rows of the partition the chart
 *   sits in.
 * - **Domain**: `{type: "domain", field, ticks?, sample?}` is
 *   `domain(field)`: the values of the scale around the chart, with
 *   `.ticks(n)` or `.sample(n)` of a continuous one.
 */
export type DataIR =
  | TableRef
  | SelectRefIR
  | (SelectRefIR & { mode: "all" })[]
  | { type: "previous-tier" }
  | { type: "domain"; field: string; ticks?: number; sample?: number };

/** A reference to one of a document's `tables`, by id: a chart's rows of
 *  its own. A bridge call's reply names the rows a callback returned the
 *  same way. `keys` and `values` are the column types the rows were typed
 *  with (`typed(rows, { keys, values })`), keyed by column name, each in its
 *  wire form, a record keyed by trait name (e.g. `{ HasLevels: { levels } }`,
 *  `{}` for a key with no type). `keys` names the columns that together pick
 *  out one row; absent, the keys are not declared, and `{}` declares that no
 *  column does. A value's record may hold its merges, `HasMerge: { merge }`
 *  (one {@link MergeIR} for every key, or a record of them by key name), and
 *  the column its `per` names, `HasPer: { per }`. The types are on the
 *  reference, not on the table, so one table can be typed differently by two
 *  charts. */
export type TableRef = {
  type: "table";
  id: string;
  keys?: Record<string, Record<string, unknown>>;
  values?: Record<string, Record<string, unknown>>;
};

// ---------------------------------------------------------------------------
// Operators
// ---------------------------------------------------------------------------

export type OperatorIR =
  | DeriveOperator
  | ResolveOperator
  | JoinOperator
  | FilterOperator
  | SpreadOperator
  | StackOperator
  | GroupOperator
  | ScatterOperator
  | TableOperator
  | LogOperator
  | TileOperator
  | PackOperator
  | PartitionOperator
  | FlowStepMarkIR;

/**
 * `derive(fn)` — opaque user transformation. Function bodies are not
 * serializable; the IR carries a bridge handle (`lambdaId`) when the
 * Python widget is the producer, and is otherwise empty.
 */
export interface DeriveOperator
  extends BaseIRNode,
    TranslatableIR,
    OperatorFlagsIR {
  type: "derive";
  lambdaId?: string;
}

/**
 * `resolve(cols, { from, key? })` — dereference reference columns into the
 * drawn nodes they name. Each listed column's value is matched against the
 * keyed nodes of `from` (a layer selected by name) and replaced in place with
 * the matching node ref (many-to-one, grain preserved). Backs node-link edges
 * and label anchoring. The match key defaults to the field `from`'s nodes were
 * grouped by; `key` overrides it.
 */
export interface ResolveOperator
  extends BaseIRNode,
    TranslatableIR,
    OperatorFlagsIR {
  type: "resolve";
  /** Local columns holding references to resolve in place. */
  cols: string[];
  /** The nodes the columns are resolved against (a `selectAll`). */
  from: SelectRefIR;
  /** Explicit match field; defaults to the producing operator's `by`. */
  key?: string;
}

/**
 * `join(right, { on })` — one-to-many equi-join of the incoming rows against
 * an inlined `right` table on an `on` key (a shared field, or one
 * `{ left: right }` pair of fields). Each incoming row fans out to
 * one output row per matching `right` row, merging their columns
 * (`{ ...left, ...right }`); unmatched incoming rows drop out. Relates two plain
 * data tables (contrast `resolve`, which dereferences columns into drawn
 * nodes), so `right` rides in the IR as inline JSON and round-trips.
 */
export interface JoinOperator
  extends BaseIRNode,
    TranslatableIR,
    OperatorFlagsIR {
  type: "join";
  /** The key: a field both sides have, or one `{ left: right }` pair. */
  on: string | Record<string, string>;
  /** The right-hand table, inlined as JSON rows. */
  right: Record<string, unknown>[];
}

/**
 * `filter(field(name).between(lo, hi, { closed }))` — keep the rows whose
 * `field` value lies in `[lo, hi]`, compared by value; `closed` picks the
 * inclusive ends (default `"both"`, as in polars' `is_between`). Only a field
 * predicate has this form: a hand-written JS predicate is a live callback, so
 * that filter serializes as an opaque `derive`. The predicate is its own
 * value, not a field-expression op (`FieldExprWire.ops`).
 */
export interface FilterOperator
  extends BaseIRNode,
    TranslatableIR,
    OperatorFlagsIR {
  type: "filter";
  predicate: FieldPredicateIR;
}

/** A `by` key that groups consecutive rows, as `chunk(size)` builds it: row
 *  `i` goes to group `floor(i / size)`, a bin over row position. */
export interface ChunkKeyIR {
  type: "chunk";
  size: number;
}

/** A field predicate: the field it reads and the interval it tests. */
export interface FieldPredicateIR {
  field: string;
  between: [number, number];
  closed?: "both" | "left" | "right" | "none";
}

/** The box `spread`, `stack` and `group` take (`operatorBoxFields` in
 *  descriptors.ts). */
interface OperatorBoxIR {
  /** Position of this operator's box in the parent's space (pixels): the JS
   *  `Spread` spreads its `FancyDims` into the box, as `tile`'s does. */
  x?: ChannelValue;
  y?: ChannelValue;
  /** Data-driven operator extent (#4/#20): a field name or pixel number sizing
   *  this operator's box, reported as a SIZE claim to the enclosing scale,
   *  or a length (`percent(n)`, `fr(k)`). */
  w?: ChannelValue | LengthIR;
  h?: ChannelValue | LengthIR;
}

export interface SpreadOperator
  extends BaseIRNode,
    TranslatableIR,
    OperatorFlagsIR,
    OperatorBoxIR {
  type: "spread";
  /** Set via `.label(accessor, options?)` chained on the operator: each
   *  split leaf's produced node(s) get a deferred label over the leaf's own
   *  subdata. String accessors round-trip; function accessors don't (see
   *  `LabelIR`/`labelIRField` in createOperator.ts). */
  label?: LabelIR;
  /** From `.name("...")` on the operator: each group node it makes is
   *  filed under this layer name, so `selectAll(name)` yields one ref per
   *  group, whose `datum` is the group's rows. */
  name?: string;
  by?: string | FieldAccessor | ChunkKeyIR;
  /** `x`/`y`, or an axis name the enclosing coordinate space declares. */
  dir?: string;
  /** A `Spacing` strategy, or a bare amount, which is `Spacing.box(amount)`:
   *  pixels, or a length (`percent(n)`, `fr(k)`). */
  spacing?: SpacingOptionIR;
  /** Where the room a row does not need goes. */
  slack?: SlackIR;
  wrap?: WrapIR;
  alignment?: string;
  reverse?: boolean;
  /** Stack semantics: glue children together (sizes sum into a position at
   *  this level) instead of slicing a budget. Forces `spacing` to 0. */
  glue?: boolean;
  /** Where the result puts its own 0 (`Baseline`). Not taken yet without
   *  `glue`. */
  baseline?: BaselineIR;
  /** Per-entry stack-axis extent (#700 Phase 2): a field name/accessor or
   *  pixel number sizing each split entry. A `field(name).normalize()`
   *  accessor (a `FieldAccessor` with a `normalize` pipeline op) replaces
   *  each entry's size with its share of the window, turning the stack axis
   *  into a space-filling spine — the mosaic/marimekko conditional axis. */
  size?: ChannelValue;
  axes?: AxesOptions;
}

export interface StackOperator
  extends BaseIRNode,
    TranslatableIR,
    OperatorFlagsIR,
    OperatorBoxIR {
  type: "stack";
  /** See `SpreadOperator.label`. */
  label?: LabelIR;
  /** See `SpreadOperator.name`. */
  name?: string;
  by?: string | FieldAccessor | ChunkKeyIR;
  /** See `SpreadOperator.dir`. */
  dir?: string;
  alignment?: string;
  reverse?: boolean;
  /** Where the stack puts its own 0 (`Baseline`). */
  baseline?: BaselineIR;
  /** Per-entry size — see `SpreadOperator`. */
  size?: ChannelValue;
  axes?: AxesOptions;
}

export interface GroupOperator
  extends BaseIRNode,
    TranslatableIR,
    OperatorFlagsIR,
    OperatorBoxIR {
  type: "group";
  /** See `SpreadOperator.label`. */
  label?: LabelIR;
  /** See `SpreadOperator.name`. */
  name?: string;
  /** Omitted, each row is its own group. */
  by?: string | FieldAccessor | ChunkKeyIR;
  /** The groups' anchor on each axis, as `Constraint.align` takes one. */
  alignment?: { x?: AlignAnchorIR; y?: AlignAnchorIR };
}

export interface ScatterOperator
  extends BaseIRNode,
    TranslatableIR,
    OperatorFlagsIR {
  type: "scatter";
  /** See `SpreadOperator.label`. */
  label?: LabelIR;
  /** See `SpreadOperator.name`. */
  name?: string;
  by?: string | FieldAccessor | ChunkKeyIR;
  x?: ChannelValue;
  y?: ChannelValue;
  xMin?: ChannelValue;
  xMax?: ChannelValue;
  yMin?: ChannelValue;
  yMax?: ChannelValue;
  /** Per-child placement by axis name (see `AxisDims`): a bare value is the
   *  point, `{ min, max }` the span, `{ center }` the point. */
  dims?: AxisDims;
  alignment?: string;
  /** How children keep clear of each other on the free axis. Default: none
   *  (every child sits on the alignment line). */
  overlap?: OverlapIR;
  axes?: AxesOptions;
  w?: ChannelValue;
  h?: ChannelValue;
}

/**
 * Per-node axis-rendering override. Mirrors the JS-side `AxesOptions` /
 * `AxisOptions` from `gofish-graphics/src/ast/gofish.tsx`; the field docs live
 * on `OPTION_TYPES` in descriptors.ts, which the validator, the JSON Schema,
 * and the Python generator all read.
 *
 * - `true` / `false` — show or hide both x and y axes.
 * - Object form — independently control each dimension.
 *
 * `AxisOptions` per-dim is either a boolean (show/hide, infer title) or an
 * object: `title` (string for a custom title, `false` to suppress), `side`
 * (the frame edge), `label` (how its labels are drawn: `angle`, their
 * rotation in degrees, and `align`, each level's labels centered or at the
 * start of each run), `levels`
 * (the axis's bands of labels by depth, nearest the plot first: `true`
 * keeps one, `false` hides it, a Calendar value names its cells), and
 * `divider` (whether each level draws dividers: one value, or one per
 * depth).
 */
/** Where a spread, a text or an axis's labels start a new row: where that is
 *  best, in rows at most `w` pixels wide with a `w`, or `cols` to a row. */
export type WrapIR = true | { w: number } | { cols: number };

export type AxesOptions = boolean | { x?: AxisOptions; y?: AxisOptions };
/** A chart's or coord layer's axes: per axis, keyed by its name (`x`, `y`,
 *  or under a coord its coordinates' names, `theta`, `r`, `lon`, `lat`). */
export type CoordAxesOptions = boolean | Record<string, AxisOptions>;
/** A coord's grid lines: for every coordinate, or per coordinate name. */
export type GridOptions = boolean | Record<string, boolean>;
export type AxisOptions =
  | boolean
  | {
      title?: string | false;
      /** Under a coord: where the axis sits along the other coordinate. */
      at?: "start" | "end" | number | string;
      side?: "start" | "end";
      label?: AxisLabelOptions | ChoiceIR<AxisLabelOptions>;
      levels?: (boolean | CalendarPartitionIR)[];
      divider?: boolean | boolean[];
    };

/** How one axis's labels are drawn (`axes.x.label`): `angle` and `align`,
 *  each one value for every level or an array per level, nearest the plot
 *  first, and `hidden`, which hides every level's labels. */
export type AxisLabelOptions = {
  wrap?: WrapIR;
  spacing?: number | LengthIR;
  angle?: number | number[] | "auto" | ChoiceIR<number | number[]>;
  hidden?: boolean;
  align?: "start" | "center" | ("start" | "center" | true)[];
};

/** A Calendar value's wire form (`Calendar.month({ every: 3 })` is
 *  `{ kind: "month", every: 3 }`): a calendar level, its `kind`, at a step,
 *  `every`. Only a week and a weekday have a `start`, the first day of the
 *  week, and a weekday has no `every`. The kinds of the `Calendar` family in
 *  `STRATEGIES` (descriptors.ts). */
export type CalendarPartitionIR =
  | {
      kind: "second" | "minute" | "hour" | "day" | "month" | "quarter" | "year";
      every?: number;
    }
  | { kind: "weekday"; start?: "monday" | "sunday" }
  | { kind: "week"; every?: number; start?: "monday" | "sunday" };

export interface TableOperator
  extends BaseIRNode,
    TranslatableIR,
    OperatorFlagsIR {
  type: "table";
  /** See `SpreadOperator.label`. */
  label?: LabelIR;
  /** See `SpreadOperator.name`. */
  name?: string;
  /** The column and row keys, each what `SpreadOperator.by` takes. */
  by: {
    x: string | FieldAccessor | ChunkKeyIR;
    y: string | FieldAccessor | ChunkKeyIR;
  };
  /** Pixels or `percent(n)`, one for both axes or `[x, y]`. */
  spacing?: number | LengthIR | [number | LengthIR, number | LengthIR];
  numCols?: number;
}

export interface LogOperator
  extends BaseIRNode,
    TranslatableIR,
    OperatorFlagsIR {
  type: "log";
  /** Console prefix string for `log(prefix)`; unrelated to the operator-level
   *  `.label(accessor, options)` chain, which `log` doesn't support since it
   *  isn't built via `createOperator`'s `dual()`. */
  prefix?: string;
}

/**
 * `tile({...})` — d3-hierarchy treemap layout over the flow's rows,
 * fare/weight-proportional. Dual-form like `spread`/`stack`/`scatter`/
 * `group`/`table`: also usable as a low-level combinator mark
 * (`CombinatorMarkType`'s `"tile"`, disambiguated by `__combinator`).
 * Mirrors JS's `TileProps`/`TileOptions` (`graphicalOperators/tile.tsx`)
 * minus `key`.
 */
export interface TileOperator
  extends BaseIRNode,
    TranslatableIR,
    OperatorFlagsIR {
  type: "tile";
  /** See `SpreadOperator.label`. */
  label?: LabelIR;
  /** See `SpreadOperator.name`. */
  name?: string;
  /** Field to partition rows by; also accepts a field(...) accessor carrying
   *  domain ops (sort/reverse/bin/dropNulls). Without `by`, one leaf is
   *  emitted per row. */
  by?: string | FieldAccessor | ChunkKeyIR;
  /** Gap between sibling tiles, in pixels. Default 0. */
  spacing?: number;
  /** Inset around the outer edge of the tiled box, in pixels. Default 0. */
  padding?: number;
  round?: boolean;
  /** The tiling strategy. Default `{ kind: "squarify" }`. */
  tiling?: TilingIR;
  sort?: "asc" | "desc" | "none";
  /** Per-leaf weight driving tile area (entry-flagged per split entry). */
  size?: ChannelValue;
  /** Position of the box the operator tiles into, in the parent's space. Both
   *  forms spread `FancyDims` into `elaborateDims`, so the box's position is as
   *  real an option as its size — unlike `w`/`h` these carry no channel
   *  annotation, so they are pixel literals. */
  x?: ChannelValue;
  y?: ChannelValue;
  /** Its box's size, or a length (`percent(n)`, `fr(k)`). */
  w?: ChannelValue | LengthIR;
  h?: ChannelValue | LengthIR;
  /** The same box by axis name (see `AxisDims`). */
  dims?: AxisDims;
}

/**
 * `pack({...})` — circle packing: children are placed so their enclosing
 * circles touch without overlapping. Dual-form like `tile`: also a
 * low-level combinator mark (`CombinatorMarkType`'s `"pack"`). Mirrors JS's
 * `PackOptions` (`graphicalOperators/pack.tsx`).
 */
export interface PackOperator
  extends BaseIRNode,
    TranslatableIR,
    OperatorFlagsIR {
  type: "pack";
  /** See `SpreadOperator.label`. */
  label?: LabelIR;
  /** See `SpreadOperator.name`. */
  name?: string;
  /** Field to partition rows by. Without `by`, one child per row. */
  by?: string | FieldAccessor | ChunkKeyIR;
  /** Gap between sibling circles, in pixels. Default 0. */
  spacing?: number;
}

/**
 * A leaf mark standing in `operators` as a `.flow()` step: `enclose({...})`,
 * an outline around each group's subtree, laid out with it. Its IR is the
 * mark's own (`LeafMarkIR` with type `"enclose"`); its place in the chart
 * (`operators` or `mark`) tells the forms apart. The descriptor's
 * `flowStep` (`isFlowStepMark`) says which leaf marks may stand here.
 */
export type FlowStepMarkIR = LeafMarkIR & { type: "enclose" };

/**
 * `partition({ by, dir })` — divide the space along `dir` into the cells of
 * a binned key (`field(x).bin(p)`), and give each group its cell on one
 * continuous scale. `partition({ by: { x, y } })` divides both axes: it is
 * the partition on x, then the partition on y. `partition({ by:
 * struct({ x, y }).bin(cells) })` divides the plane into the polygon cells
 * of a `Binning` strategy (hexagons, Voronoi cells). Operator-only: its children
 * are the groups of its key. Mirrors JS's `PartitionOptions`
 * (`graphicalOperators/partition.tsx`).
 */
export interface PartitionOperator
  extends BaseIRNode,
    TranslatableIR,
    OperatorFlagsIR {
  type: "partition";
  /** See `SpreadOperator.label`. */
  label?: LabelIR;
  /** See `SpreadOperator.name`. */
  name?: string;
  /** A key that has a region: a binned field accessor, one per axis, or a
   *  binned struct of two fields. */
  by:
    | FieldAccessor
    | { x: FieldAccessor; y: FieldAccessor }
    | StructAccessor
    | DistAccessor;
  /** The axis to divide. Required with a single key; not allowed with a
   *  key per axis. */
  dir?: string;
  /** Alignment on the other axis. Default `"baseline"`. */
  alignment?: string;
  axes?: AxesOptions;
}

// ---------------------------------------------------------------------------
// Strategies
// ---------------------------------------------------------------------------

// The value types of the strategy families (`STRATEGIES` in descriptors.ts):
// a plain object `{ kind, ...params }`, the same in JS (the family's own
// type, e.g. `Curve.Curve`) and on the wire. descriptors.test.ts checks that
// these kinds and params agree with the table.

/** How `tile` tiles its region, made by a call in the `Tiling` family
 *  (`Tiling.squarify()`, `Tiling.slice()`, `Tiling.dice()`, `Tiling.binary()`,
 *  `Tiling.voronoi()`). */
export type TilingIR =
  | { kind: "squarify"; ratio?: number }
  | { kind: "slice" }
  | { kind: "dice" }
  | { kind: "binary" }
  | { kind: "voronoi"; seed?: number };

/** How a mark's or a layer's drawing is filtered, made by a call in the
 *  `Effect` family (`Effect.shadow()`, `Effect.blur(2)`). The `effect`
 *  option takes one or a list of them applied in order. */
export type EffectIR =
  | { kind: "shadow"; x?: number; y?: number; blur?: number; color?: string }
  | { kind: "blur"; radius: number }
  | { kind: "roughen"; amount?: number; scale?: number; seed?: number }
  | { kind: "grain"; amount?: number; scale?: number; seed?: number }
  | { kind: "threshold"; spread?: number; level?: number; jitter?: number }
  | { kind: "grayscale"; amount?: number }
  | { kind: "luminanceToAlpha" };

/** Where a pattern's tiles start: at the page's origin, or at the corner
 *  of the box the shape draws (inside its `inset`). */
export type PatternAnchorIR = "page" | "box";

/** A paint that repeats a picture across a shape, made by a call in the
 *  `Pattern` family (`Pattern.lines()`, `Pattern.cross()`,
 *  `Pattern.dots()`, `Pattern.solid()`, `Pattern.repeat(unit)`). `fill`
 *  and `stroke` take one beside a color. A `color` or `background` may be a
 *  field, read from the rows of the mark the pattern paints. `repeat`
 *  holds a mark, its unit, as its IR. */
export type PatternIR =
  | {
      kind: "lines";
      angle?: number;
      gap?: number;
      width?: number;
      color?: ChannelValue;
      background?: ChannelValue;
      anchor?: PatternAnchorIR;
    }
  | {
      kind: "cross";
      angle?: number;
      gap?: number;
      width?: number;
      color?: ChannelValue;
      background?: ChannelValue;
      anchor?: PatternAnchorIR;
    }
  | {
      kind: "dots";
      gap?: number;
      r?: number;
      color?: ChannelValue;
      background?: ChannelValue;
      anchor?: PatternAnchorIR;
    }
  | {
      kind: "solid";
      color?: ChannelValue;
      background?: ChannelValue;
      anchor?: PatternAnchorIR;
    }
  | {
      kind: "repeat";
      unit: MarkIR;
      spacing?: number | [number, number];
      angle?: number;
      background?: ChannelValue;
      anchor?: PatternAnchorIR;
    };

/** How a paint mixes with what is under it where they overlap: the CSS
 *  `mix-blend-mode` values a `blendMode` option takes. `"normal"` draws the
 *  later paint over the earlier one. The one list: `BLEND_MODE` in
 *  descriptors.ts and gofish-graphics' `BlendMode` are made from it. */
export const BLEND_MODES = [
  "normal",
  "multiply",
  "screen",
  "overlay",
  "color",
  "luminosity",
] as const;
export type BlendModeIR = (typeof BLEND_MODES)[number];

/** How `scatter` keeps its children clear of each other, made by a call in
 *  the `Overlap` family (`Overlap.separate()`, `Overlap.noise()`;
 *  `Overlap.sina()` and `Overlap.jitter()` make kind `"noise"` with other
 *  params preset). */
export type OverlapIR =
  | { kind: "separate"; padding?: number }
  | {
      kind: "noise";
      randomness?: "blue" | "quasi" | "uniform";
      smoothing?: number | "silverman";
      padding?: number;
      seed?: number;
    };

/** A point on one part of a stack: a fraction of the way from the part's
 *  tail to its head, or one of its anchors (`"baseline"` is its tail). */
export type BaselinePointIR = number | "start" | "middle" | "end" | "baseline";

/** Where a stack puts its own 0, made by a call in the `Baseline` family
 *  (`Baseline.start()`, `Baseline.end()`, `Baseline.middle()`,
 *  `Baseline.wiggle()`, `Baseline.at(part, point)`). The `part` of `at` is a
 *  value of the `by` column in a flow, and a child index in the combinator
 *  form. */
export type BaselineIR =
  | { kind: "start" }
  | { kind: "end" }
  | { kind: "middle" }
  | { kind: "wiggle" }
  | { kind: "at"; part: string | number; point: BaselinePointIR };

/** How far apart a chain's neighbors are, spread's and distribute's
 *  `spacing`: a bare amount, which is `Spacing.box(amount)`, or a strategy. */
export type SpacingOptionIR = number | LengthIR | SpacingIR;

/** Where the room a row does not need goes, made by a call in the `Slack`
 *  family (`Slack.even()`): spread's `slack`. */
export type SlackIR =
  | { kind: "start" }
  | { kind: "center" }
  | { kind: "end" }
  | { kind: "even" };

/** One term of a chart's or a layer's `minimize`, made by a call in the `Cost`
 *  family (`Cost.rows()`). */
export type CostIR =
  | { kind: "overflow" }
  | { kind: "overlap" }
  | { kind: "shrink" }
  | { kind: "rows" }
  | { kind: "badness"; ideal: number }
  | { kind: "depth" }
  | { kind: "height" };

/** How far apart `spread` sets its neighbors, made by a call in the
 *  `Spacing` family (`Spacing.box(4)`, `Spacing.pitch(70, { at: "baseline" })`).
 *  `spread`'s `spacing` also takes a bare amount, which is `Spacing.box`'s. */
export type SpacingIR =
  | { kind: "box"; gap: number | LengthIR }
  | {
      kind: "pitch";
      distance: number | LengthIR;
      at?: AlignAnchorIR;
    };

/** How the entries of a value column from two cells of a key combine, made
 *  by a member of the `Merge` family (`Merge.sum`, `Merge.mean({ weight })`,
 *  `Merge.none("overlapping")`, ...): a `typed` value's `merge`, one for every
 *  key or one per key. On the wire it rides the value's column type, under
 *  `HasMerge` ({@link TableRef}). */
export type MergeIR =
  | { kind: "sum" }
  | { kind: "max" }
  | { kind: "min" }
  | { kind: "first" }
  | { kind: "last" }
  | { kind: "constant" }
  | { kind: "mean"; weight?: string }
  | { kind: "none"; reason?: "overlapping" | "holistic" };

/** A font, field by field: what a `text`'s or a label's `font` takes as a
 *  literal, and an entry of `Font.styles`. A size is pixels, or `em(k)` in
 *  a `Font.styles` table. */
export interface FontSpecIR {
  size?: number | LengthIR;
  family?: string;
  weight?: number | string;
  style?: string;
}

/** A font range, made by a call in the `Font` family (`Font.styles({...})`,
 *  `Font.modular({ size, ratio, min })`): what a `scales` entry's `font`
 *  takes. */
export type FontIR =
  | { kind: "styles"; styles: Record<string, FontSpecIR> }
  | { kind: "modular"; size: number; ratio: number; min?: number };

/** How a path runs through its points, made by a call in the `Curve` family
 *  (`Curve.monotone()`, `Curve.arc({ direction: "down" })`, ...). */
export type CurveIR =
  | { kind: "linear" }
  | { kind: "step" }
  | { kind: "monotone" }
  | { kind: "smooth" }
  | { kind: "catmullRom" }
  | { kind: "bezier"; bend?: "auto" | "x" | "y" }
  | {
      kind: "orthogonal";
      bend?: "auto" | "x" | "y";
      turn?: "start" | "center" | "end";
    }
  | { kind: "arc"; direction?: "up" | "down" }
  | {
      kind: "perfectArrows";
      bow?: number;
      stretch?: number;
      stretchMin?: number;
      stretchMax?: number;
      padStart?: number;
      padEnd?: number;
      flip?: boolean;
      straights?: boolean;
    };

/** The cells a key is binned into, made by a call in the `Binning` family.
 *  `Binning.step(size)`, `Binning.thresholds(countOrEdges)` and
 *  `Binning.quantiles(countOrProbabilities)` bin one field
 *  (`field(x).bin(...)`, {@link FieldBinningIR}); `Binning.hex({ radius })` and
 *  `Binning.voronoi({ seeds })` bin two together (`struct({ x, y }).bin(...)`,
 *  {@link StructBinningIR}). */
export type BinningIR = FieldBinningIR | StructBinningIR;

/** The `Binning` kinds that cut the line of one field into intervals. */
export type FieldBinningIR =
  | { kind: "step"; size: number }
  | { kind: "thresholds"; thresholds: number | number[] }
  | { kind: "quantiles"; quantiles: number | number[] };

/** The `Binning` kinds that divide the plane of two fields into polygons. */
export type StructBinningIR =
  | { kind: "hex"; radius: number | { x: number; y: number } }
  | { kind: "voronoi"; seeds: Record<string, unknown>[] };

/** A reference to the nodes of a named layer: `ref(name)` (`mode` "one" or
 *  absent, exactly one node) or `selectAll(name)` (`mode` "all", every node).
 *  A `selectAll` may have a `path`: `selectAll("boxes").out` steps into each
 *  of its nodes, by a name inside it (a string) or a position (a number).
 *  Chart data takes it, and so does an option that names nodes. */
export type SelectRefIR = {
  type: "select";
  /** The name, or a `createName(...)` token's sentinel. */
  layer: string | { __gofish_token: string; __tag: string };
  path?: (string | number)[];
  mode?: "one" | "all";
};

/** Nodes named on the wire inside an option (`enclose`'s `avoiding`): a list of
 *  by-name references (`ref(...)` / a `.relate()` operand), or every node of
 *  a named layer (`selectAll(name)`, the plural form a chart's data takes). */
export type NodeSelectionIR = RefMarkIR[] | (SelectRefIR & { mode: "all" });

/** The outline `enclose` draws, made by a call in the `Shape` family
 *  (`Shape.box()`, `Shape.oval()`, `Shape.fillet()`, `Shape.blob()`;
 *  `Shape.hull()` and `Shape.spine()` make kind `"blob"` with other params
 *  preset). */
export type ShapeIR =
  | { kind: "box"; rx?: number; ry?: number }
  | { kind: "oval" }
  | { kind: "fillet"; radius?: number; neck?: number; holes?: boolean }
  | {
      kind: "blob";
      convexity?: number;
      connection?: number;
      neck?: number;
      holes?: boolean;
      separate?: boolean;
    };

/** A screen direction from a mark, for `Placement.around`. */
export type PlacementDirectionIR =
  | "top-right"
  | "top-left"
  | "bottom-right"
  | "bottom-left"
  | "right"
  | "left"
  | "top"
  | "bottom";

/** What a field's legend is, made by a call in the `Legend` family
 *  (`Legend.swatches()`, `Legend.ramp()`, `Legend.bracket()`): the value of
 *  the `legend` part of a `scales` entry. */
export type LegendIR =
  | {
      kind: "swatches";
      dir?: "x" | "y";
      title?: string | false;
      mark?: MarkIR;
    }
  | { kind: "ramp"; dir?: "x" | "y"; title?: string | false }
  | { kind: "bracket"; title?: string | false };

/** A side of an outline, for `Placement.along`. */
export type PlacementSideIR =
  | "on"
  | "above"
  | "below"
  | "left"
  | "right"
  | "inset"
  | "outset";

/** Where a label goes on the mark it labels, made by a call in the `Placement`
 *  family: a value of a label's `placement` beside the position strings. */
export type PlacementIR =
  | {
      kind: "around";
      directions?: PlacementDirectionIR[];
      side?: "outset" | "inset" | ("outset" | "inset")[];
      offset?: number;
    }
  | {
      kind: "along";
      at?:
        | number
        | "start"
        | "middle"
        | "end"
        | "x-min"
        | "x-max"
        | "y-min"
        | "y-max";
      side?: PlacementSideIR | PlacementSideIR[];
      orient?: "horizontal" | "sloped";
      offset?: number;
    }
  | { kind: "start"; offset?: number }
  | { kind: "end"; offset?: number }
  | { kind: "interior" };

// ---------------------------------------------------------------------------
// Marks
// ---------------------------------------------------------------------------

/**
 * A choice: the alternatives, in order. A spec with choices
 * stands for the straightline specs that take one alternative for each; the
 * render draws the first whose layout fits its size with no two labels
 * overlapping (`firstFit`), or the one that costs the least (`bestFit`;
 * gofish-graphics `choice/firstFit.ts`). It sits in a mark
 * position, as a chart's options, and in the option fields whose type
 * declares it (`t.choosable`).
 */
export interface ChoiceIR<T> {
  type: "firstFit" | "bestFit";
  alternatives: T[];
  /** One decision for each group of rows with the same value of it. */
  by?: string | FieldAccessor;
}

/**
 * What a mark position holds: a chart's `mark`, a combinator's child, a cut's
 * `source`, a drawing `.relate(...)` clause. Besides the mark kinds, a mark
 * position may hold a whole chart, as in JS, where `.mark(chart(...))` and
 * `layer([rect(...), chart(...)])` are ordinary marks. A nested chart crosses
 * as its own `ChartIR` (an empty `chart()` scope as `{type: "previous-tier"}`
 * data, which inherits the rows of the partition it sits in), and a
 * `.layer(...)` chain as its `LayerChainIR`. A layer of charts is the `layer`
 * combinator mark with chart children, like any combinator. A root holds
 * the same things.
 */
export type MarkIR =
  | ChoiceIR<MarkIR>
  | LeafMarkIR
  | CombinatorMarkIR
  | RefMarkIR
  | OffsetMarkIR
  | CutMarkIR
  | ChartIR
  | LayerChainIR;

export type LeafMarkType =
  | "rect"
  | "circle"
  | "line"
  | "ribbon"
  | "enclose"
  | "blank"
  | "legend"
  | "region"
  | "ellipse"
  | "petal"
  | "text"
  | "image"
  | "polygon"
  | "mark-fn"; // Python-bridge: a registered `(data) -> mark | chart` callback.
// Carries a `lambdaId` field; resolved via the bridge.

export type CombinatorMarkType =
  | "spread"
  | "stack"
  | "scatter"
  | "group"
  | "table"
  | "layer"
  | "enclose"
  | "position"
  | "arrow"
  | "attach"
  // `line`/`ribbon` are derived marks with a low-level combinator form
  // (children = the refs/marks to connect) — the drop-in for the removed
  // `connect`. They are ALSO leaf marks (bag/pairwise forms); the
  // `__combinator` flag disambiguates.
  | "line"
  | "ribbon"
  | "tile"
  | "pack"
  | "union"
  | "intersect"
  | "subtract"
  | "exclude"
  | "atop";

/**
 * A leaf shape mark. Channel-valued props (`h`, `w`, `fill`, `x`, `y`, …)
 * appear directly on the object alongside the well-known fields. TypeScript
 * cannot precisely express the union of channel values per shape, so the
 * index signature is permissive — mirrors the existing widget interface.
 */
/** Fields the Python wrapper writes on a mark and the renderer reads (the
 *  serialization essay's "Bridge extensions"). Declared in
 *  `MARK_BASE_FIELDS`, so the validator checks them like any other field. */
export interface MarkBridgeFieldsIR {
  /** The mark is a component (the `@mark` decorator's output). */
  __scope?: true;
  /** `mark(d, key)`: the input `d` the mark is applied to. */
  __datum?: unknown;
  /** `mark(d, key)`: the key the mark is applied with. */
  __key?: string | number;
}

export interface LeafMarkIR extends BaseIRNode, MarkBridgeFieldsIR {
  type: LeafMarkType;
  name?: string;
  label?: LabelIR;
  relate?: RelateIR;
  zOrder?: number | BridgeLambdaSentinel;
  hidden?: boolean | BridgeLambdaSentinel;
  /** `.tooltip()` (`true`) or `.tooltip(fields)`. */
  tooltip?: true | string[];
  translate?: TranslateIR;
  [key: string]: unknown;
}

/**
 * A combinator-form operator used as a mark (e.g. `spread([m1, m2])`).
 * Distinguished from the operator-form by the `__combinator: true` flag
 * and the presence of `children`.
 */
export interface CombinatorMarkIR extends BaseIRNode, MarkBridgeFieldsIR {
  type: CombinatorMarkType;
  __combinator: true;
  options?: Record<string, unknown>;
  children: MarkIR[];
  name?: string;
  label?: LabelIR;
  relate?: RelateIR;
  zOrder?: number | BridgeLambdaSentinel;
  hidden?: boolean | BridgeLambdaSentinel;
  /** `.tooltip()` (`true`) or `.tooltip(fields)`. */
  tooltip?: true | string[];
  translate?: TranslateIR;
}

/** A by-name reference to another named mark (`ref("bars")`). */
export interface RefMarkIR extends BaseIRNode {
  type: "ref";
  selection: string | Array<string | number>;
  /** Set when the ref is a `.relate()` operand: the id of the `.relate()`
   *  call that bound it (see `RelateOperandIR`). */
  scope?: string;
  name?: string;
  label?: LabelIR;
  translate?: TranslateIR;
}

/**
 * `offset` node — shifts its single child by `(x, y)` render-pixels without
 * moving the bounds the child advertises to its parent. Maps to the public
 * `offset` operator (`gofish-graphics/src/ast/graphicalOperators/offset.tsx`).
 * Exactly one child; `children` is a one-element tuple to mirror the operator's
 * "exactly one child" contract.
 */
export interface OffsetMarkIR extends BaseIRNode {
  type: "offset";
  x?: number;
  y?: number;
  children: [MarkIR];
  translate?: TranslateIR;
}

/**
 * `cut` mark — slices a single `source` mark into N clipped sub-shapes along
 * `dir`. Two deserialization surfaces over the same JS core (extent resolution
 * stays in JS in ONE place):
 *
 *  - as a chart `.mark(...)` spec → the expand-mark form (`cutMark` /
 *    `source.cut(opts)`); a field-name string `size` resolves per-row.
 *  - as a combinator CHILD (inside a Spread/Stack `children` array) → expanded
 *    in place into its N slice nodes via the pure `cut(source, opts)`.
 *
 * `size` is `string` (field name, expand form only), or an array whose entries
 * are raw `number`s (ABSOLUTE source pixels) or `datum`-wire values (relative
 * flex weights — the same `{type:"datum", datum}` wrapper used by channel
 * values). Omitted → equal slices (N from the data length).
 */
export interface CutMarkIR extends BaseIRNode {
  type: "cut";
  source: MarkIR;
  dir: "x" | "y";
  size?: string | Array<number | DatumValue>;
  inset?: number;
  name?: string;
  zOrder?: number | BridgeLambdaSentinel;
  translate?: TranslateIR;
}

// ---------------------------------------------------------------------------
// Channel values
// ---------------------------------------------------------------------------

/**
 * A channel value (the right-hand side of a mark or operator property like
 * `h: …` or `fill: …`).
 *
 * Strings without explicit tagging disambiguate to field-accessor or
 * literal at runtime by checking against `data[0]`. The explicit
 * constructors `field(name)` / `datum(x)` / `literal(x)` emit their
 * canonical tagged-object forms. `__gofish_lambda` is the one remaining
 * Python-bridge sentinel — it encodes a remote callable that the widget
 * resolves via the DeriveBridge.
 *
 * v0.1+ will move the fluent API to desugar string shorthand to explicit
 * constructors eagerly, so the IR carries only canonical forms.
 */
export type ChannelValue =
  | string
  | number
  | boolean
  | null
  | FieldAccessor
  | DistAccessor
  | DatumValue
  | UnitValue
  | BridgeLambdaSentinel;

/** The parameters of each distribution family, by name, as
 *  `Dist.normal({ mean, sd })` takes them. gofish-graphics' `ast/dist.ts`
 *  reads this table. */
export const DIST_FAMILIES = {
  normal: ["mean", "sd"],
  lognormal: ["meanlog", "sdlog"],
  uniform: ["min", "max"],
  exponential: ["rate"],
} as const;

/** A distribution family's name. */
export type DistFamilyIR = keyof typeof DIST_FAMILIES;

/** A distribution as a channel holds it, emitted by `Dist.normal({ mean,
 *  sd })` and the other families: each parameter is a number, a column
 *  name, or a value expression, read over each group's rows. `ops` are the
 *  members it is read through (`d.density()` is one `member` op), as for a
 *  reduce's result. gofish-graphics' `ast/distExpr.ts` mirrors it. */
export interface DistAccessor {
  type: "dist";
  family: DistFamilyIR;
  params: Record<string, number | string | FieldAccessor>;
  ops?: FieldOpIR[];
}

/**
 * A length (#1176 step 6), as `percent(n)` and `fr(k)` build it: `percent`
 * percent of the room it is laid out in plus `px` pixels, or a weight of
 * `fr` shares of the room its nearest scope divides. gofish-graphics'
 * `Length` (`ast/length.ts`) is this type; the `Length` option type in
 * descriptors.ts mirrors it.
 */
export type LengthIR =
  | { type: "length"; percent: number; px?: number }
  | { type: "length"; fr: number }
  | { type: "length"; least: number }
  | { type: "length"; em: number };

/** One axis of a `dims` option, as an interval: its anchors, each a channel
 *  value (`size` a size channel, the rest positions). */
export interface AxisInterval {
  min?: ChannelValue;
  center?: ChannelValue;
  max?: ChannelValue;
  size?: ChannelValue;
  embedded?: boolean;
}

/**
 * A `dims` option (box-dims marks, `scatter`): axis name → value or interval.
 * The names are `x`/`y` plus whatever the enclosing coordinate space declares
 * (polar `theta`/`r`, geo `lon`/`lat`); they resolve at render time, so the
 * wire keeps them open. A bare value is a position (the `min` anchor on a
 * mark, the point on a scatter).
 */
export type AxisDims = Record<string, ChannelValue | AxisInterval>;

/** Explicit field-accessor form, emitted by `field(name)`. `ops` is the
 *  optional chained pipeline (#700 Phase 1/2), e.g. `field("site").sort("yield")`
 *  or `field("count").normalize()` — see `FieldOpIR` and gofish-graphics'
 *  `fieldExpr.ts` (`FieldOp`), which this mirrors exactly. Two disjoint
 *  slots consume it: a `by` (grouping key) slot accepts the domain ops
 *  (`sort`/`reverse`/`bin`); a value (size/pos) channel slot accepts the
 *  aggregate ops (`sum`/`mean`/`median`/`count`/`distinct`) and, only on an
 *  operator's entry-flagged `size` channel, `normalize`. */
/** A partition's wire form (`field(x).bin(p)`): a Calendar value, or a
 *  `Binning` kind that bins one field (`Binning.step(size)`,
 *  `Binning.thresholds(countOrEdges)`, `Binning.quantiles(countOrProbabilities)`).
 *  One tagged union, told apart by `kind`
 *  (`OPTION_TYPES.Partition`). */
export type PartitionIR = CalendarPartitionIR | FieldBinningIR;

export interface FieldAccessor {
  type: "field";
  name: string;
  ops?: FieldOpIR[];
}

/** A key built from two fields at once, emitted by `struct({ x, y })`
 *  (after polars' `pl.struct`), with the cells it is binned into. `fields`
 *  names the column read on each axis. Its one op is `bin`, which takes a
 *  `Binning` strategy; a struct is a key only once it is binned (a
 *  `partition`'s `by`). Mirrors gofish-graphics' `StructExpr`
 *  (`ast/structExpr.ts`). */
export interface StructAccessor {
  type: "struct";
  fields: { x: string; y: string };
  ops?: StructOpIR[];
}

/** One op in a `struct(...)` pipeline: the cells it is binned into. */
export type StructOpIR = { op: "bin"; partition: StructBinningIR };

/** One op in a `field(...)` pipeline — mirrors gofish-graphics'
 *  `FieldOp` (`ast/fieldExpr.ts`) exactly. See {@link FieldAccessor}. */
export type FieldOpIR =
  | {
      op: "sort";
      by?: string;
      order?: "asc" | "desc";
      /** Explicit group order (#735); mutually exclusive with `by`/`order`.
       *  Groups whose key isn't in this list are appended after, in natural
       *  sort order. */
      values?: (string | number)[];
    }
  | { op: "reverse" }
  | {
      op: "bin";
      /** The partition each value is binned into: a Calendar value,
       *  `Binning.step(size)`, `Binning.thresholds(countOrEdges)` or
       *  `Binning.quantiles(countOrProbabilities)`, or a product of
       *  Calendar values (`[year, month]`: one cell where they meet).
       *  Absent: about 10 cells. A second `bin` op splits the cells of the
       *  one before it (`.bin(Calendar.year).bin(Calendar.month)`). */
      partition?: PartitionIR | CalendarPartitionIR[];
    }
  | { op: "dropNulls" }
  | { op: "normalize" }
  | { op: "sum" }
  | { op: "mean" }
  | { op: "median" }
  | { op: "count" }
  | { op: "distinct" }
  /** `map(fn, unit=...)`: each value to a new one, `fn(x, i, xs)`. Only a
   *  Python function has a wire form, a bridge handle. */
  | { op: "map"; fn: BridgeLambdaSentinel; unit?: UnitSpecIR }
  /** `reduce(fn, unit=...)`: all of a group's values to one result,
   *  `fn(xs)`, a number or a record of numbers. */
  | { op: "reduce"; fn: BridgeLambdaSentinel; unit?: UnitSpecIR }
  /** A member of a reduce's result, or of the distribution the column
   *  holds, read with `args` (`s.lo()`, `field("x").quantile(0.9)`). */
  | { op: "member"; name: string; args?: unknown[] };

/** The `unit` option of `map` or `reduce`: a unit's name, a unit's wire
 *  traits (`{ HasUnit }`), or a record that mirrors the result's shape. */
export type UnitSpecIR =
  | string
  | { HasUnit: unknown; [trait: string]: unknown }
  | { [member: string]: UnitSpecIR };

/** A post-scale color transform carried by a datum value, applied AFTER the
 *  datum maps through its color scale — the color analog of {@link
 *  DatumValue.offset}. Emitted by `datum(v).lighten(t)` / `.darken(t)`. */
export interface ColorOp {
  op: "lighten" | "darken";
  amount: number;
}

export interface DatumValue {
  type: "datum";
  /** The data value, mapped through the scale of the slot it is in. */
  datum: unknown;
  /** Pixel offset applied AFTER the datum maps through its scale — "this
   *  data position, plus pixels". Emitted by `datum(v) + px` in Python and
   *  `datum(v).offset(px)` in JS. */
  offset?: number;
  /** Post-scale color transforms applied in order AFTER the datum maps through
   *  its color scale — "this category's color, lightened". Emitted by
   *  `datum(v).lighten(t)` / `.darken(t)`. */
  colorOps?: ColorOp[];
  [key: string]: unknown;
}

/** A value of a unit written by hand, the unit called with a value
 *  (`Tone("muted")`, `USD(1200)`): it maps through the scale of its unit,
 *  as a value of a column in the unit would. `unit` is the unit's type, as
 *  a schema's wire record writes it (`{ HasUnit, HasLevels, ... }`). */
export interface UnitValue {
  type: "unitValue";
  unit: { [trait: string]: unknown };
  value: string | number;
}

/** Python-bridge sentinel for a remote callable. The JS side issues an RPC for each datum. */
export interface BridgeLambdaSentinel {
  __gofish_lambda: string;
}

// ---------------------------------------------------------------------------
// Labels and constraints
// ---------------------------------------------------------------------------

/**
 * A single label specification — what one `.label(accessor, options?)` call
 * produces. `accessor` may be a bare field name or a {@link FieldAccessor}
 * (e.g. `field("count").sum()`) labeling a group with an aggregate over its
 * rows, rather than a bare field that must be constant within the group.
 */
export interface LabelSpecIR {
  accessor: string | FieldAccessor;
  /** A position string (`"outset-top"`), or a `Placement` strategy. */
  placement?: string | PlacementIR | ChoiceIR<string | PlacementIR>;
  /** Nodes a `Placement` label keeps off. */
  avoiding?: NodeSelectionIR;
  /** An outline behind the glyphs. */
  halo?: { color?: string; width?: number };
  /** A filled box behind the text. */
  background?: { fill?: string; padding?: number | [number, number] };
  /** The label's font: a text style (`TextStyle("title")`) or a literal
   *  font, filled in from the label's text style field by field. */
  font?: UnitValue | FontSpecIR;
  /** A color, or a role (`Tone("ink")`). */
  color?: string | UnitValue;
  offset?: number;
  rotate?: number;
}

/**
 * Label specification carried on a mark or operator's `label` wire field.
 *
 * - **Array of specs** — one entry per `.label(accessor, options?)` call;
 *   repeated calls on the same mark/operator append. This is the only
 *   producing shape: `.label()` always emits (or appends to) an array, even
 *   for a single call.
 * - **Boolean shorthand** (matching the JS operator-kwarg API — e.g.
 *   `stack({...}, label: false)`) — `label: false` explicitly suppresses a
 *   label; this is a distinct, live mechanism from the array form, not
 *   sugar for a one-element array. `label: true` is accepted symmetrically
 *   but has no producer today.
 *
 * NOTE: leaf marks (rect/ellipse/circle) used to interpret a bare `label:
 * true` themselves as an inline value-label; that mark-shape-level reading
 * was removed — `.label()` is the only way to label a leaf mark's drawn
 * value. A bare-string shorthand (`label: "field"`) existed in an earlier
 * revision of this type but was never emitted or consumed by either
 * frontend; it has been dropped.
 */
export type LabelIR = boolean | LabelSpecIR[];

/** A point on an operand that `align` and `position` line up. */
export type AlignAnchorIR = "start" | "middle" | "end" | "baseline";

/** One axis of an `align` constraint: an anchor or interval statistic for
 *  every operand, or one anchor per operand. */
export type AlignAxisIR = AlignAnchorIR | "span" | "size" | AlignAnchorIR[];

/** A constraint over the operands of a `.relate()` call: `{ type, options?,
 *  refs }`. The keys of each kind's `options` are declared once, in
 *  gofish-ir's `CONSTRAINTS` table (descriptors.ts), which the validator and
 *  the Python generator read; these types are checked against it
 *  (descriptors.test.ts). */
/** A coordinate of `Constraint.position`: a pixel or a `datum(v)`, or an
 *  interval `[lo, hi]` of two of them. */
export type PositionCoordinateIR =
  | number
  | DatumValue
  | [number | DatumValue, number | DatumValue];

export type ConstraintIR =
  | {
      type: "align";
      /** At least one of `x`, `y`. */
      options: { x?: AlignAxisIR; y?: AlignAxisIR };
      refs: RelateOperandIR[];
    }
  | {
      type: "distribute";
      options: {
        dir: "x" | "y";
        spacing?: SpacingOptionIR;
        order?: "forward" | "reverse";
        glue?: boolean;
      };
      refs: RelateOperandIR[];
    }
  | {
      type: "position";
      /** At least one of `x`, `y`. */
      options: {
        x?: PositionCoordinateIR;
        y?: PositionCoordinateIR;
        anchor?: AlignAnchorIR;
      };
      refs: RelateOperandIR[];
    }
  | {
      type: "nest";
      /** Per-axis padding over `refs: [outer, inner]`, on at least one of
       *  `x`, `y`. */
      options: { x?: number; y?: number };
      refs: RelateOperandIR[];
    }
  | {
      type: "zAbove" | "zBelow";
      options?: Record<string, never>;
      refs: RelateOperandIR[];
    };

/**
 * A `.relate()` operand on the wire: a ref by name (`RefMarkIR`) whose
 * `scope` is required: the id of the `.relate()` call that bound it
 * (`RelateIR.scope`). The receiver looks the name up from the layer that
 * call ran on, so an inner layer that declares the same name cannot capture
 * it.
 */
export type RelateOperandIR = RefMarkIR & { selection: string; scope: string };

/**
 * One clause of a `.relate()` callback: a constraint over operands
 * (`ConstraintIR`, which always carries `refs`), or a mark that draws, whose
 * children may include operands (`{ type: "ref", selection, scope }`) of
 * this call or of an enclosing one (`MarkIR`, which never carries `refs`).
 */
export type RelateClauseIR = ConstraintIR | MarkIR;

/**
 * A `.relate()` call: a binding form with a fresh scope id, which every
 * operand it hands out carries, and the clauses its callback returned.
 */
export interface RelateIR {
  scope: string;
  clauses: RelateClauseIR[];
}

/** A relate clause is a constraint exactly when it carries `refs`. */
export function isConstraintIR(clause: RelateClauseIR): clause is ConstraintIR {
  return Array.isArray((clause as { refs?: unknown }).refs);
}

// ---------------------------------------------------------------------------
// Discriminator helpers (predicates)
// ---------------------------------------------------------------------------

/** Discriminate a chart, at the root or in a mark position. */
export function isChartIR(node: MarkIR): node is ChartIR {
  return node.type === "chart";
}
/** Discriminate a `.layer(...)` chain, at the root or in a mark position. */
export function isLayerChainIR(node: MarkIR): node is LayerChainIR {
  return node.type === "layer-chain";
}

/** Discriminate a mark by family. */
export function isCombinatorMarkIR(mark: MarkIR): mark is CombinatorMarkIR {
  return (
    (mark as CombinatorMarkIR).__combinator === true &&
    Array.isArray((mark as CombinatorMarkIR).children)
  );
}
export function isRefMarkIR(mark: MarkIR): mark is RefMarkIR {
  return mark.type === "ref";
}
export function isOffsetMarkIR(mark: MarkIR): mark is OffsetMarkIR {
  return mark.type === "offset";
}
export function isCutMarkIR(mark: MarkIR): mark is CutMarkIR {
  return mark.type === "cut";
}
export function isLeafMarkIR(mark: MarkIR): mark is LeafMarkIR {
  return (
    !isCombinatorMarkIR(mark) &&
    !isRefMarkIR(mark) &&
    !isOffsetMarkIR(mark) &&
    !isCutMarkIR(mark) &&
    !isChartIR(mark) &&
    !isLayerChainIR(mark)
  );
}

/**
 * The set of operator type discriminators recognized in v0. `tile` is
 * dual-form (also a combinator mark, `COMBINATOR_MARK_TYPES`'s `"tile"`)
 * exactly like `spread`/`stack`/`scatter`/`group`/`table` — confirmed by a
 * real Python story (`atom/titanic-unit-dots`) that uses `tile(...)` as a
 * `.flow()` operator, producing `{ type: "tile", ... }` at the top level
 * of `operators`. Originally this list's inclusion of `tile` looked like
 * drift against `OperatorIR`/the JSON Schema enum (both omitted it) — but
 * the story corpus proved the OTHER two were the ones missing it, not this
 * list; `OperatorIR` and the generated JSON Schema now include
 * `TileOperator` too (see `descriptors.ts`'s `OPERATORS.tile`).
 */
export const OPERATOR_TYPES = [
  "derive",
  "resolve",
  "join",
  "filter",
  "spread",
  "stack",
  "group",
  "scatter",
  "table",
  "log",
  "tile",
  "pack",
  "partition",
] as const;

/** The set of leaf-mark type discriminators recognized in v0. */
export const LEAF_MARK_TYPES: readonly LeafMarkType[] = [
  "rect",
  "circle",
  "line",
  "ribbon",
  "enclose",
  "blank",
  "legend",
  "region",
  "ellipse",
  "petal",
  "text",
  "image",
  "polygon",
  "mark-fn",
];

/** The set of combinator-mark type discriminators recognized in v0. */
export const COMBINATOR_MARK_TYPES: readonly CombinatorMarkType[] = [
  "spread",
  "stack",
  "scatter",
  "group",
  "table",
  "layer",
  "enclose",
  "position",
  "arrow",
  "attach",
  "line",
  "ribbon",
  "tile",
  "pack",
  "union",
  "intersect",
  "subtract",
  "exclude",
  "atop",
];
