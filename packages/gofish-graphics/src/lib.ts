// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Three Surfaces — /internals/design-evolution/three-surfaces
// </gofish-wiki>

// Main library exports
import groupBy from "lodash/groupBy";
import meanBy from "lodash/meanBy";
import orderBy from "lodash/orderBy";
import sumBy from "lodash/sumBy";

export * from "./color";
export * from "./path";
export * from "./util";

// Data utilities
export { value } from "./ast/data";
export { value as v } from "./ast/data";
// `field` / `datum` / `literal` — explicit channel-value constructors
// matching the Vega-Lite encoding trichotomy. `datum` is an alias for
// `value`/`v` (data-driven, scaled); `field(name)` is an explicit field
// accessor; `literal(x)` is an explicit constant.
export { datum, field, literal } from "./ast/data";
export type { FieldAccessor, LiteralValue } from "./ast/data";
// `percent(n)` / `fr(n)` — lengths: a percent of the room a size or gap is
// laid out in (`percent(30).offset(10)` adds pixels), or an `fr` weight, a
// share of the nearest scope's room (#1176 step 6). `em(k)` is a font size,
// k times the base size of the `Font.styles` table it is written in (#1324).
export { percent, fr, em, atLeast } from "./ast/length";
export type { LengthValue, Length } from "./ast/length";
// `chunk(size)` — a `by` key that groups consecutive rows `size` at a time
// (a bin over row position).
export { chunk } from "./ast/data";
export type { ChunkKey } from "./ast/data";
// `field(name)` returns a `FieldExpr` — a chainable pipeline expression
// (`.sort()`, `.bin()`, `.normalize()`, aggregates); `FieldOp` is one step of
// its serialized `ops` pipeline. Exported so consumers can type against the
// value the operator docs describe.
export { FieldExpr, between } from "./ast/fieldExpr";
export type {
  FieldOp,
  BetweenOptions,
  FieldPredicate,
  FieldPredicateWire,
} from "./ast/fieldExpr";
export { map } from "./ast/iterators/map";
// `fun(at, { domain })`: a function value, the same function in every
// group, which the shape form of ribbon and line reads at one parameter t.
export { fun } from "./ast/groupExpr";
export type {
  FoldExpr,
  FunValue,
  FunctionExpr,
  Lift,
  LiftMember,
  Units,
  ValueExpr,
} from "./ast/groupExpr";
// Distributions: `Dist.normal({ mean, sd })`, read through their members
// (`d.density()`, `d.median()`) as field expressions are.
export * as Dist from "./families/dist";

// Strategy families (#1013): an option whose value is one choice from a set
// of named strategies gets one namespace, with a capitalized name. Each is a
// module (`src/families/<name>.ts`, also published as the subpath
// `gofish-graphics/<name>`), so `Curve.monotone` here and
// `import { monotone } from "gofish-graphics/curve"` are the same function.
// The family's type is inside its namespace under the family's name
// (`Curve.Curve`). Strategies are not also exported at the top level. Each
// family is exported where its members used to be, which keeps the order the
// modules run in (lib.ts's imports reach some modules that import lib.ts
// back, so moving them changes which class is defined first).
export * as Coord from "./families/coord";

// Main API
export { gofish } from "./ast/gofish";
export { GoFishSolid } from "./ast/GoFishSolid";

// SVG export
export {
  serializeSVG,
  gofishToSVG,
  gofishToSVGElement,
  saveSVGString,
  gofishSave,
} from "./ast/gofish";
export type {
  GoFishRenderOptions,
  LegendOptions,
  GoFishExportOptions,
  View,
} from "./ast/gofish";
export type { LayoutWarning } from "./ast/layoutWarnings";
export type { Diagnostic, DiagnosticCode } from "./ast/diagnostics";

// Display-list (render-IR) export
export { toDisplayList } from "./ast/displayList/toDisplayList";

// Name / scope primitives
export { createName } from "./ast/createName";
export type { Token } from "./ast/createName";
export { createMark } from "./ast/withGoFish";

/* Low-level operators */
// Data
// export { groupBy } from "./ast/iterators/groupBy";
export { groupBy, sumBy, orderBy, meanBy };

// Shapes
export { ref, selectAll } from "./ast/shapes/ref";

// The ref runtime class itself (not just the `ref(...)` factory) — needed by
// consumers that must distinguish "a resolved node ref" from "a plain data
// row" at runtime, e.g. the Python bridge (issue #591), which sends each
// `GoFishRef` in a call as a `Serialize.BridgeRef`.
export { GoFishRef } from "./ast/_ref";

// Datum projection — `pluck(ref, "species")` returns the full set of distinct
// values for a field across a selected node's rows ("every possible value");
// `project(ref, "species")` is its collapsing sibling — the single value when
// the rows agree on the field (the same homogeneity collapse `by: "field"`
// performs), else `undefined`. Use `project` to read a field off the datum a
// mark is bound to (e.g. in a `.zOrder(d => …)` callback) without indexing the
// `pluck` multiset. (`splitKeyFn` stays module-internal — operators import it
// from ./ast/datumProjection directly.)
export { pluck, projectPath as project } from "./ast/datumProjection";

// Column types, written on the data with `typed(rows, { keys, values })`
// (#984, #1197), which `chart` and `derive` read off the data. `Cell(c)` is
// the type of a column of cells of the cutting `c` (`Cell` is also the type
// of one cell of a line, the value a label formatter receives). `Unit` is a unit
// definition, its domain and its traits (`Unit("USD", { traits:
// [Trait.summable()] })`), declared once and used by every column in it.
// `Domain` is the family of what a unit's values are (one choice), and
// `Trait` the family of their traits (a set). `Merge` is the family of how a
// value's entries from two cells of a key combine (a value's `merge`).
export { Unit, typed, Cell } from "./ast/schema";
// The built-in role units, whose values name a job (`Tone("muted")`), and
// the themes, plain `scales` records that state their ranges (#1324).
export { Tone, TextStyle } from "./ast/roles";
export * as Theme from "./ast/theme";
export * as Font from "./families/font";
export * as Domain from "./families/domain";
export * as Trait from "./families/trait";
export * as Merge from "./families/merge";
export type {
  ColumnRecord,
  UnitTraits,
  UnitOptions,
  LevelsDomain,
  UnitType,
  ColumnType,
  HasLevels,
  HasOrder,
  HasMidpoint,
  HasUnit,
  CanSum,
  HasQuantity,
  Level,
  ColumnEntry,
  TypedOptions,
  HasCells,
  CellDefinition,
} from "./ast/schema";
// Calendar partitions (#1057): the cells of `field(x).bin(...)`, and the
// cells a time axis's levels are made of
// (`axes: { x: { levels: [Calendar.month, Calendar.year] } }`). A strategy
// family like the others.
export * as Calendar from "./families/calendar";
export { CalendarPartition } from "./ast/calendar";
export type {
  CalendarCell,
  CalendarPart,
  CalendarUnit,
  CalendarJSON,
  CellFormat,
  WeekStart,
} from "./ast/calendar";
export type { LevelOption } from "./ast/axes/levels";
// Cells (#1058): what `field(x).bin(partition)` maps each value to. A
// partition is a Calendar value, `Binning.step(size)`,
// `Binning.thresholds(countOrEdges)`, or `Binning.quantiles(countOrProbabilities)`; a list of Calendar values is a product
// (`[Calendar.year, Calendar.month]`). A level that is a part of a larger
// one (`Calendar.month`, the month of the year) gives parts of a cycle.
export type {
  CycleCell,
  HasCycle,
  BinStep,
  Product,
  Partition,
  NumberPartition,
  NumberCellFormat,
  PartitionJSON,
} from "./ast/cells";
// A key that reads two fields at once (#1059), binned into the cells of the
// plane by a call in the Binning family: `struct({ x, y }).bin(Binning.hex({ radius }))`.
export { struct, StructExpr } from "./ast/structExpr";
export type { StructOp, StructExprWire } from "./ast/structExpr";
export type { PolygonCell, PlaneFields } from "./ast/polygonCells";
export * as Binning from "./families/binning";

// Constraints
export { Constraint } from "./ast/constraints";
export type {
  ConstraintRef,
  RelateEnv,
  RelateClause,
  RelateFn,
  ConstraintSpec,
  AlignConstraint,
  DistributeConstraint,
  DistributeOptions,
  PositionConstraint,
  PositionOptions,
  Axis,
  Alignment,
} from "./ast/constraints";

// Graphical Operators
// Each operator has one lowercase name that works at both levels: inside
// `chart(...).flow(...)` and as a combinator over marks (`stack(opts, [a, b])`,
// `layer([...]).render(...)`). The node-level building blocks they are made
// from (`Spread`, `Layer`, the region-compositing node operators, ...) are
// internal and not exported (#146).
export { stackX } from "./ast/graphicalOperators/stackX";
export { stackY } from "./ast/graphicalOperators/stackY";
export { spread, stack } from "./ast/graphicalOperators/spread";
export * as Cost from "./families/cost";
export * as Slack from "./families/slack";
export * as Spacing from "./families/spacing";
export { scatter } from "./ast/graphicalOperators/scatter";
export { spreadX } from "./ast/graphicalOperators/spreadX";
export { spreadY } from "./ast/graphicalOperators/spreadY";
export * as Curve from "./families/curve";
export * as Baseline from "./families/baseline";
export { tile } from "./ast/graphicalOperators/tile";
export * as Tiling from "./families/tiling";
export type { TileOptions } from "./ast/graphicalOperators/tile";
export { pack } from "./ast/graphicalOperators/pack";
export type { PackOptions } from "./ast/graphicalOperators/pack";
export { partition } from "./ast/graphicalOperators/partition";
export type {
  PartitionOptions,
  PartitionAxisOptions,
  PartitionProductOptions,
  PartitionPlaneOptions,
} from "./ast/graphicalOperators/partition";
export * as Overlap from "./families/overlap";
export * as Effect from "./families/effect";
export * as Pattern from "./families/pattern";
export type { BlendMode } from "./ast/blendMode";
export type { EncloseOptions } from "./ast/graphicalOperators/enclose";
export type { Nodes } from "./ast/nodeSelection";
export * as Shape from "./families/shape";
export * as Placement from "./families/placement";
// Legends (#1322): `domain(name)` is a chart's data read off a scale, the
// `Legend` family is what a field's legend is (`scales: { f: { legend } }`),
// and `legend(field)` is that legend as a node to place by hand.
export * as Legend from "./families/legend";
export { domain } from "./ast/legends/domainSource";
export { legend } from "./ast/legends/guides";
export { group } from "./ast/graphicalOperators/group";
export { position } from "./ast/marks/chart";
export { arrow } from "./ast/marks/chart";
export { table } from "./ast/graphicalOperators/table";
export { cut, cutMark } from "./ast/graphicalOperators/cut";
export { offset } from "./ast/marks/chart";
export {
  bestFit,
  firstFit,
  type Choice,
  type ChoiceOptions,
} from "./ast/choice/firstFit";

// Marks (lowercase, from createMark)
export { ellipse } from "./ast/shapes/ellipse";
export { petal } from "./ast/shapes/petal";
export { polygon } from "./ast/shapes/polygon";
export { text } from "./ast/shapes/text";
export { image } from "./ast/shapes/image";
export { region } from "./ast/shapes/region";

/* Chart Syntax */
export {
  chart,
  derive,
  filter,
  resolve,
  join,
  rect,
  circle,
  line,
  blank,
  ribbon,
  enclose,
  createRelationalMark,
  normalize,
  repeat,
  kde,
  log,
  layer,
  union,
  intersect,
  subtract,
  exclude,
  atop,
} from "./ast/marks/chart";
export type {
  CompositePaint,
  UnionOptions,
  IntersectOptions,
  SubtractOptions,
  ExcludeOptions,
  AtopOptions,
} from "./ast/graphicalOperators/porterDuff";
export type { RelatableMark, KdeOptions } from "./ast/marks/chart";
// Anchors (#47): marks laid out along a mark's edge with `attach`, and
// hidden marks hung off a mark with `.anchors({ ... })`, written as
// `anchor({ at, size })` or `flow(...).anchor({ at, size })` and reached by name (`selectAll("x").in`).
export { anchor, flow } from "./ast/marks/chartBuilder";
export { attach } from "./ast/marks/attach";
export type { AnchorSink, AnchorSinkOptions } from "./ast/marks/chartBuilder";
export type {
  AttachEdge,
  AttachOptions,
} from "./ast/graphicalOperators/attach";
export { compose } from "./ast/marks/compose";
// Animation (JS-only, like the rest of the reactive layer: a sequence owns a
// clock, which is a live signal and does not cross the Python bridge).
// Exported as ONE namespace object so the temporal vocabulary reads as its
// own surface — `time.sequence` / `time.transition` — rather than as two more
// bare names beside the spatial operators.
export { time } from "./ast/marks/time";
export type {
  SequenceOptions,
  HistoryOptions,
  TransitionOptions,
} from "./ast/marks/time";
// The effects of `.transition({ enter, exit, update })`: WHAT changes as a
// mark enters (grow, fadeIn, wipe, …), the partner of `time.*` (WHEN).
// JS-only like the rest of `time`. The types below belong to `.transition()`
// and `time.*`.
export * as Animation from "./families/animation";
export type { Ease } from "./animation/effects";
export type {
  MarkTransition,
  OperatorTransition,
} from "./animation/transition";
export type { StaggerOptions } from "./animation/timeArrangements";
export type { BuildClockOptions } from "./animation/install";
// The data-space reading of a transition: read a table of keyframes at one
// moment and hand the result to an ordinary chart. See `src/interpolate.ts`.
export { interpolate } from "./interpolate";
export type { InterpolateOptions } from "./interpolate";
export type {
  Mark,
  Operator,
  ChartOptions,
  ChartBuilder,
} from "./ast/marks/chart";
export type { MarkChild } from "./ast/types";
// Side-effect import: attaches .facet() / .stack() to ChartBuilder.
import "./ast/marks/builderMixins";

// Frontend-IR deserializer — re-exported as a namespace so the symbol set
// stays scoped (`Serialize.renderIR`, etc.).
export * as Serialize from "./serialize";
export * as Color from "./families/color";
export { assignGradientColor } from "./ast/colorSchemes";
export { barChart } from "./charts/bar";
export type { NameableMark } from "./ast/withGoFish";
export type {
  LabelSpec,
  LabelOptions,
  LabelAccessor,
  LabelPosition,
} from "./ast/labels/labelPlacement";
export type { LabelHalo, LabelBackground } from "./ast/labels/labelNode";

// Reactive interaction layer (JS-only; no Python/IR bridge). Signals live
// OUTSIDE the layout pipeline — see src/interaction/ and the reactivity docs.
export {
  live,
  pointer,
  drag,
  click,
  wheel,
  timer,
  signal,
  slider,
  button,
} from "./interaction";
export type {
  LiveValue,
  Pointer,
  Drag,
  DragOptions,
  Click,
  ClickOptions,
  SliderOptions,
  ButtonOptions,
  Control,
  FrameBoxReader,
  Wheel,
  WheelOptions,
  Timer,
  TimerOptions,
  TimerValues,
  Signal,
  SvgPoint,
  SvgBox,
} from "./interaction";
