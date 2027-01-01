// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Frontend IR — /internals/frontend/serialization
// </gofish-wiki>

/**
 * GoFish Frontend IR — construct descriptors (Stage 1 of the Python-wrapper
 * codegen design, see apps/docs/docs/internals/design/python-wrapper-codegen.md).
 *
 * This is the single-source table of "what fields does construct X have" for
 * operators, leaf marks, combinator marks, and coordinate transforms. It is
 * grounded directly in the JS factories (`gofish-graphics/src/ast/**`) — see
 * each entry's `doc` / field list for the source it was transcribed from.
 *
 * Consumers (this stage and later ones):
 *  - `validate.ts` interprets these descriptors generically instead of a
 *    hand-written per-type field-check switch (operators: errors; leaf marks:
 *    warnings only, per the gradual-rollout decision in the design doc).
 *  - `jsonSchema.ts` builds per-construct `$defs` from these descriptors.
 *  - A later stage generates the Python factory functions from this table.
 *
 * Nested option objects a field points at by name (`AxesOptions`) live in
 * `OPTION_TYPES` below, and chart-level options in `CHART_OPTIONS`.
 *
 * Out of scope for this table (stay hand-authored in `schema.ts` /
 * `jsonSchema.ts` / `validate.ts`, per the design doc's staging): `cut`,
 * `offset`, `ref`, constraints, and the envelope types (ChartIR, LayerChainIR,
 * DataIR, ChannelValue, LabelIR, TranslateIR). Those are
 * structural/recursive shapes rather than flat field bags, and are cheap to
 * keep authored.
 */

import { BLEND_MODES } from "./schema.js";

// ---------------------------------------------------------------------------
// Field-type DSL
// ---------------------------------------------------------------------------

/** The primitive kind a `ChannelValue` slot may carry, purely descriptive —
 *  every channel accepts the full `ChannelValue` union on the wire (literal,
 *  field name, datum()/sentinel forms); `inner` only documents the literal's
 *  expected JS type for docgen (e.g. Python's generated signature/docstring). */
export type ChannelInner = "number" | "string" | "boolean" | "color";

/** How a mark or operator infers a channel's value from its rows: a `size`
 *  sums them, a `pos` averages them, a `color` reads the first row through
 *  the color scale, and a `raw` reads the first row as is. An `area` sums
 *  them as a `size` does (areas add up) and encodes the sum as an area: the
 *  length it hands the mark is the square root of the sum, so the mark's
 *  area, not its width, is proportional to the value. The JS mark
 *  factories' channel maps are generated from it
 *  (gofish-graphics' `markChannels.generated.ts`); the wire, the validator,
 *  the JSON Schema, and Python treat every kind alike. */
export type ChannelInfer = "size" | "area" | "pos" | "color" | "font" | "raw";

/** The value a `literal` type admits: exactly one string, number, or boolean
 *  (`false` in `title: string | false`). */
export type LiteralValue = string | number | boolean;

export type FieldType =
  | { kind: "string" }
  | {
      kind: "number";
      /** The least value allowed (inclusive). NaN is never at least it. */
      min?: number;
      /** A bound the value must be above (exclusive): `0` for a length that
       *  must be positive. NaN is never above it. */
      exclusiveMin?: number;
      /** The greatest value allowed (inclusive). NaN is never at most it. */
      max?: number;
      /** A bound the value must be below (exclusive): `1` for a probability
       *  that must be inside (0, 1). NaN is never below it. */
      exclusiveMax?: number;
      /** Reject Infinity and -Infinity (NaN is never finite). */
      finite?: boolean;
      /** Only whole numbers. */
      integer?: boolean;
    }
  | { kind: "boolean" }
  | { kind: "any" }
  | { kind: "enum"; values: readonly string[] }
  | { kind: "literal"; value: LiteralValue }
  | { kind: "channel"; inner: ChannelInner; infer: ChannelInfer }
  | { kind: "ref"; name: string }
  | { kind: "union"; options: readonly FieldType[] }
  | {
      kind: "array";
      items: FieldType;
      /** The fewest items allowed: `1` for a list that must not be empty. */
      minItems?: number;
      /** No item may appear twice (JSON Schema's `uniqueItems`). */
      uniqueItems?: true;
    }
  | { kind: "tuple"; items: readonly FieldType[] }
  | { kind: "object"; fields: Readonly<FieldGroup> }
  | { kind: "record"; valueType: FieldType };

export interface FieldSpec {
  type: FieldType;
  /** Required on the wire. Default: optional (false). */
  required?: boolean;
  /** Informational only — documents the JS factory's default for docgen; the
   *  wire format omits absent fields (no default-filling on read). */
  default?: unknown;
  doc?: string;
  /** Wire key, when it differs from the descriptor's field name. */
  wire?: string;
  /** On a strategy family's `OPTION_TYPES` entry: the Python namespace whose
   *  calls make a value (`Tiling`, as in `Tiling.squarify()`). The docs name the
   *  option by it; a signature annotates the value's own type instead
   *  (`dict`), since a namespace is not a type ({@link pyType}). */
  pyFamily?: string;
  /** On a named type (`OPTION_TYPES`, `AUTHORED_REFS`): the Python class
   *  that builds a value of it. Its instances already carry the wire keys,
   *  so Python passes them through, and {@link pyType} names the class. */
  pyClass?: string;
  /** On the wire only: a field the producer writes for the consumer (a
   *  Python bridge handle), never an option a user passes. The docs options
   *  tables (`::: gofish-ref`) leave it out; the wire schema and validator
   *  keep it. Default: false. */
  wireOnly?: boolean;
}

export type FieldGroup = Record<string, FieldSpec>;

/** Python's reserved words (`keyword.kwlist`). */
const PY_KEYWORDS: ReadonlySet<string> = new Set([
  "False",
  "None",
  "True",
  "and",
  "as",
  "assert",
  "async",
  "await",
  "break",
  "class",
  "continue",
  "def",
  "del",
  "elif",
  "else",
  "except",
  "finally",
  "for",
  "from",
  "global",
  "if",
  "import",
  "in",
  "is",
  "lambda",
  "nonlocal",
  "not",
  "or",
  "pass",
  "raise",
  "return",
  "try",
  "while",
  "with",
  "yield",
]);

/** The Python kwarg name for a descriptor field: the field name in snake_case
 *  (`strokeWidth` → `stroke_width`, `emX` → `em_x`), with a trailing
 *  underscore when that is a Python keyword (`from` → `from_`, as PEP 8
 *  advises). The wire key is unaffected (`spec.wire ?? fieldName`): the
 *  Python generator and the docs options tables both call this, so a Python
 *  user types the snake_case name and the serialized IR keeps the camelCase
 *  key. */
export function pyKwarg(fieldName: string): string {
  const snake = fieldName.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
  return PY_KEYWORDS.has(snake) ? `${snake}_` : snake;
}

/** The tags of a choice on the wire. */
export const CHOICE_TYPES = ["firstFit", "bestFit"] as const;

/** Whether `tag` is the `type` of a choice on the wire. */
export const isChoiceType = (
  tag: unknown
): tag is (typeof CHOICE_TYPES)[number] =>
  (CHOICE_TYPES as readonly unknown[]).includes(tag);

/** The wire form of a `firstFit` or `bestFit` choice among values of
 *  `type`. */
export const choiceOf = (type: FieldType): FieldType => ({
  kind: "object",
  fields: {
    type: { type: { kind: "enum", values: CHOICE_TYPES }, required: true },
    alternatives: {
      type: { kind: "array", items: type, minItems: 1 },
      required: true,
      doc: "The alternatives, in order of preference.",
    },
    by: {
      type: {
        kind: "union",
        options: [{ kind: "string" }, { kind: "ref", name: "FieldAccessor" }],
      },
      doc: "Make one decision for each group of rows with the same value of this field.",
    },
  },
});

/** Whether `type` is the wire form of a choice (`t.choosable`'s second
 *  branch), which a value whose `type` is a choice's tag selects. */
export function isChoiceBranch(type: FieldType): boolean {
  if (type.kind !== "object") return false;
  const tag = type.fields.type?.type;
  return tag?.kind === "enum" && tag.values === CHOICE_TYPES;
}

/** The small type DSL referenced by the design doc as `t.*`. */
export const t = {
  string: { kind: "string" } as FieldType,
  number: { kind: "number" } as FieldType,
  /** A number with bounds: at least `min`, above `exclusiveMin`, at most
   *  `max`, below `exclusiveMax`, finite when `finite`, and whole when
   *  `integer`
   *  (`t.num({ min: 0, finite: true })` for a pixel padding,
   *  `t.num({ exclusiveMin: 0, finite: true })` for a hex radius,
   *  `t.num({ min: 0, max: 1 })` for a share, `t.num({ min: 1, integer: true })`
   *  for a calendar step). */
  num: (bounds: {
    min?: number;
    exclusiveMin?: number;
    max?: number;
    exclusiveMax?: number;
    finite?: boolean;
    integer?: boolean;
  }): FieldType => ({
    kind: "number",
    ...bounds,
  }),
  boolean: { kind: "boolean" } as FieldType,
  /** Escape hatch for JS-only shapes not worth modeling precisely yet
   *  (an `AnchorSpec`, a JS function accessor). */
  any: { kind: "any" } as FieldType,
  enum: (...values: string[]): FieldType => ({ kind: "enum", values }),
  /** Exactly one value, e.g. `t.literal(false)` for the `false` in JS's
   *  `string | false`. */
  literal: (value: LiteralValue): FieldType => ({ kind: "literal", value }),
  channel: (inner: ChannelInner, infer: ChannelInfer): FieldType => ({
    kind: "channel",
    inner,
    infer,
  }),
  /** A reference by name: to a named option type in `OPTION_TYPES`
   *  (AxesOptions, ...), or to an authored envelope `$def` (LabelIR,
   *  ConstraintIR, TranslateIR, ...) that stays hand-written in schema.ts /
   *  jsonSchema.ts. */
  ref: (name: string): FieldType => ({ kind: "ref", name }),
  union: (...options: FieldType[]): FieldType => ({ kind: "union", options }),
  /** A list of `items`, with at least `minItems` of them when given
   *  (`t.array(t.number, { minItems: 1 })` for a list that must not be
   *  empty), and no item twice with `uniqueItems`. */
  array: (
    items: FieldType,
    bounds: { minItems?: number; uniqueItems?: true } = {}
  ): FieldType => ({
    kind: "array",
    items,
    ...bounds,
  }),
  tuple: (...items: FieldType[]): FieldType => ({ kind: "tuple", items }),
  object: (fields: FieldGroup): FieldType => ({ kind: "object", fields }),
  /** A value of `type`, or a choice among such values: on the wire
   *  `{ type: "firstFit" | "bestFit", alternatives: [...], by? }`, each
   *  alternative a value of `type` (gofish-graphics `choice/choice.ts`). */
  choosable: (type: FieldType): FieldType => ({
    kind: "union",
    options: [type, choiceOf(type)],
  }),
  /** `Record<string, valueType>` — a string-keyed bag with no fixed key set
   *  (e.g. a Voronoi seed row: column name → value). */
  record: (valueType: FieldType = { kind: "string" }): FieldType => ({
    kind: "record",
    valueType,
  }),
};

/** Shorthand for a bare `ChannelValue` slot, one per inference kind
 *  ({@link ChannelInfer}): `ch.size(doc?)`, `ch.area(doc?)` and `ch.pos(doc?)` take a number,
 *  `ch.color(doc?)` a color, and `ch.raw(inner, doc?)` a literal of `inner`. */
export const ch = {
  size: (doc?: string): FieldSpec => ({
    type: t.channel("number", "size"),
    doc,
  }),
  area: (doc?: string): FieldSpec => ({
    type: t.channel("number", "area"),
    doc,
  }),
  pos: (doc?: string): FieldSpec => ({ type: t.channel("number", "pos"), doc }),
  color: (doc?: string): FieldSpec => ({
    type: t.channel("color", "color"),
    doc,
  }),
  raw: (inner: ChannelInner, doc?: string): FieldSpec => ({
    type: t.channel(inner, "raw"),
    doc,
  }),
  /** A paint: a color channel, or a `Pattern` (`fill`, `stroke`). */
  paint: (doc?: string): FieldSpec => ({
    type: t.union(t.channel("color", "color"), t.ref("Pattern")),
    doc,
  }),
};

/** A size that also takes a length (#1176 step 6): a channel value (pixels
 *  or data), `percent(n)` of the room the node is laid out in, or `fr(k)`, a
 *  weight of k shares of its nearest scope. */
const lengthSize = (doc: string): FieldSpec => ({
  type: t.union(t.channel("number", "size"), t.ref("Length")),
  doc,
});

const PERCENT_FR =
  " Also `percent(n)`, n percent of the room it is laid out in (its parent's, or the canvas), or `fr(k)`, k shares of the room its nearest scope divides.";

/** The aspect ratio of a box whose `w` and `h` take lengths. */
const ASPECT_RATIO_FIELD: FieldSpec = {
  type: t.number,
  doc: "Width over height. A size given on one axis gives the other: `w: fr(1)` or `w: datum(1)` with `aspectRatio: 1` is a square whose side is one length on both axes. With a size on both axes, or on neither, it is the largest box of this ratio in them.",
};

const MINIMIZE_FIELD: FieldSpec = {
  type: t.array(t.ref("Cost"), { minItems: 1 }),
  doc: "What is best, for the `bestFit` choices and the wraps inside: a list of terms made by calls in the Cost family, compared in order, so a later term only breaks the ties of the ones before it, and then the earlier alternative wins. They are all settled together by it, and what is outside cannot change them, but is charged for what is drawn there. Omitted, they are part of the solve around it, and the whole render is one with `[Cost.overflow(), Cost.overlap(), Cost.shrink(), Cost.rows()]`. In JS a term can also be an object with a `row` or a `box` function.",
};

/** The `wrap` of a spread or a text. */
const wrapField = (parts: string): FieldSpec => ({
  type: t.union(
    t.literal(true),
    t.object({
      w: {
        type: t.num({ exclusiveMin: 0, finite: true }),
        required: true,
        doc: "The most a row may take, in pixels.",
      },
    }),
    t.object({
      cols: {
        type: t.num({ min: 1, integer: true }),
        required: true,
        doc: "How many go in each row but the last.",
      },
    })
  ),
  doc: `Start a new row between the ${parts} where that is best, by the \`minimize\` of the chart or layer around it. \`{ w }\` also limits how wide a row may be, and \`{ cols }\` puts that many in each row instead.`,
});

/** Declare a shared field group (included by reference from multiple
 *  construct entries). Identity function — it exists so callsites read as
 *  the design doc's `group({...})`. */
export function group(fields: FieldGroup): FieldGroup {
  return fields;
}

// ---------------------------------------------------------------------------
// Construct descriptors
// ---------------------------------------------------------------------------

export type ConstructKind =
  | "operator"
  | "leaf-mark"
  | "combinator-mark"
  | "coord"
  | "constraint";

export interface ConstructDescriptor {
  /** The wire discriminator (the node's `type` tag). */
  type: string;
  kind: ConstructKind;
  doc?: string;
  /** The field the factory takes as its first argument, before an options
   *  object of the rest: `Coord.geo("mercator", { lon })`. In Python it is
   *  a positional-only parameter. The wire form is the same either way
   *  (`{ type: "geo", projection: "mercator", lon }`). Same notion as
   *  {@link StrategyKind.positional}. */
  positional?: string;
  /** Shared field groups folded in (e.g. `boxDims`, `paint`). */
  include?: FieldGroup[];
  /** This construct's own fields (in addition to any `include`d groups). */
  fields: FieldGroup;
  /** A leaf mark that may also stand in a chart's `operators`, as a
   *  `.flow(...)` step (`enclose`): there its IR is the mark's own, and the
   *  step applies the mark to each group's subtree. */
  flowStep?: boolean;
  /** Fields of which a value must give at least one (`["x", "y"]` for
   *  `Constraint.align`). Only a constraint sets it (descriptors.test
   *  checks): the validator reads it in its walk of a nested `options`
   *  object, and the JSON Schema and the generated Python cores read it
   *  for constraints only. */
  requireOneOf?: readonly string[];
}

/** Merge a descriptor's included groups and own fields into one flat map.
 *  Own fields win on a name collision (there shouldn't be any in practice). */
export function resolveFields(d: ConstructDescriptor): FieldGroup {
  const merged: FieldGroup = {};
  for (const g of d.include ?? []) Object.assign(merged, g);
  Object.assign(merged, d.fields);
  return merged;
}

function makeDef(kind: ConstructKind) {
  return (
    type: string,
    spec: Omit<ConstructDescriptor, "type" | "kind">
  ): ConstructDescriptor => ({ type, kind, ...spec });
}

const operator = makeDef("operator");
const leafMark = makeDef("leaf-mark");
const combinatorMark = makeDef("combinator-mark");
const coordTransform = makeDef("coord");
const constraint = makeDef("constraint");

// ---------------------------------------------------------------------------
// Structural base fields — every node of a given family carries these.
// Declared once here rather than merged into each entry; `acceptedFields`
// (at the end of this file) folds them into a construct's own fields.
// ---------------------------------------------------------------------------

/** Every leaf/combinator/ref/offset/cut mark carries these (LeafMarkIR /
 *  CombinatorMarkIR common fields in schema.ts). Combinator marks also carry
 *  `children` (required) and wrap their own fields in `options` on the wire. */
export const MARK_BASE_FIELDS: FieldGroup = group({
  name: { type: t.string, doc: 'Layer name, from `.name("...")`.' },
  label: { type: t.ref("LabelIR") },
  relate: { type: t.ref("RelateIR") },
  zOrder: {
    type: t.union(t.number, t.ref("BridgeLambdaSentinel")),
    doc: "Paint-order hint, from `.zOrder(value)`: a number, or a Python function (a bridge handle) the mark calls once per instance with the input it is bound to.",
  },
  hidden: {
    type: t.union(t.boolean, t.ref("BridgeLambdaSentinel")),
    doc: "From `.hidden(value)`: the mark is laid out and feeds scales, axes, legends and refs, and paints nothing. A boolean, or a Python function (a bridge handle) the mark calls once per instance with the input it is bound to. An ancestor's `hidden` wins over a descendant's `false`.",
  },
  // TODO(#1395): the tooltip reference pages (docs/{js,python}/api/core/
  // tooltip.md) hand-write their parameter table, because `gofish-ref`
  // cannot render a base field of a mark. The right fix is a `gofish-ref`
  // form for one base field, so the table comes from this `doc`.
  tooltip: {
    type: t.union(t.literal(true), t.array(t.string)),
    doc: "From `.tooltip(fields?)`: a box that describes the mark under the pointer, beside it. `true` shows every field with one value on the mark, a size or position channel's field with the value it draws (a stacked segment's summed count), except a `line`'s or `ribbon`'s, which draw each row's value; a list shows exactly those fields, in order. On a `line` drawn through rows, the box shows the fields of the row nearest the pointer, beside its point, and a list names the rows' fields: the box shows them for that row, and the line's `<title>` only those with one value on the whole line. Numbers show digit grouping from five digits on (2018, 11,902) and at most two fraction digits, and a number below 1 shows three significant digits. A static drawing writes the same rows as the mark's SVG `<title>`.",
  },
  translate: { type: t.ref("TranslateIR") },
  debug: {
    type: t.boolean,
    doc: "Dev-only flag: on the shape marks (rect, circle, ellipse, petal, text, image, polygon, blank) it logs the mark's key and datum to the console as the mark is built. It changes nothing about what is drawn; the connector marks accept it and ignore it.",
  },
  // Python bridge fields (the serialization essay's "Bridge extensions"):
  // the renderer reads them, so they are declared like any other field.
  __scope: {
    type: t.literal(true),
    doc: "The mark is a component: the Python @mark decorator's output. The renderer seals it like a JS createMark component.",
  },
  __datum: {
    type: t.any,
    doc: "Python `mark(d, key)`, the JS `mark(d, key)`: the input the mark is applied to. The mark position holds the node the mark builds from it.",
  },
  __key: {
    type: t.union(t.string, t.number),
    doc: "Python `mark(d, key)`: the key the mark is applied with.",
  },
});

/** The base fields the Python generator exposes as leaf-mark kwargs (the
 *  rest of MARK_BASE_FIELDS ride Mark methods: `.name()`, `.z_order()`, `.hidden()`,
 *  `.translate()`, `.relate()`, `.label()`). Labeling a leaf mark is done
 *  exclusively via the `.label(accessor, options?)` chain — there is no
 *  leaf-mark `label` kwarg. */
export const PY_LEAF_BASE_KWARGS: FieldGroup = group({
  debug: MARK_BASE_FIELDS.debug,
});

/** Every operator carries these (BaseIRNode + TranslatableIR in schema.ts).
 *
 *  `label` is the `.label(accessor, options?)` chain (createOperator.ts's
 *  `attachLabelOption`) available on every dual-mode operator (spread/stack/
 *  group/scatter/table/tile). `log` doesn't carry this field at all — it
 *  isn't built via `createOperator` and never gets `.label()`; its own
 *  console-prefix option is the unrelated `prefix` field on `LogOperator`.
 *  The `accessor` a `LabelIR` object carries may be a bare string (must be
 *  constant across the group's rows — true by construction for a `by`-field —
 *  or it throws) or a `field(...)` aggregate (`.sum()`/`.mean()`/etc.) folding
 *  the group's rows to one value, e.g. `.label(field("count").sum())`. */
export const OPERATOR_BASE_FIELDS: FieldGroup = group({
  name: {
    type: t.string,
    doc: 'Layer name, from `.name("...")` on the operator: each group the operator makes is filed under it, so `selectAll(name)` yields one ref per group, whose `datum` is the group\'s rows.',
  },
  label: { type: t.ref("LabelIR") },
  translate: { type: t.ref("TranslateIR") },
  debug: {
    type: t.boolean,
    doc: "Dev-only flag every operator accepts and currently ignores — it is dropped before layout. Use the `log` operator to print the rows at a point in the flow.",
  },
});

/** The base fields the Python generator exposes as kwargs on every operator
 *  core and dual-form combinator core (the rest of OPERATOR_BASE_FIELDS ride
 *  Operator methods: `.name()`, `.label()`, `.translate()`). */
export const PY_OPERATOR_BASE_KWARGS: FieldGroup = group({
  debug: OPERATOR_BASE_FIELDS.debug,
});

/** The base fields that ride inside a combinator mark's `options` on the
 *  wire. The rest of MARK_BASE_FIELDS (`name`, `label`, `relate`, `zOrder`, `hidden`,
 *  `translate`) sit beside `options` on the node, set by Mark methods; only
 *  `debug` is a factory option (the Python combinator cores send it there). */
export const COMBINATOR_OPTIONS_BASE_FIELDS: FieldGroup = group({
  debug: MARK_BASE_FIELDS.debug,
});

/** The options of one `.label(accessor, options?)` call: every field of a
 *  `LabelSpecIR` (schema.ts) but the `accessor`. Marks and operators share
 *  them; the JSON Schema's `LabelIR`, the validator, and the Python
 *  generator (`_label_opts`) all read this group. */
export const LABEL_OPTIONS: FieldGroup = group({
  placement: {
    type: t.choosable(t.union(t.string, t.ref("Placement"))),
    doc: 'Where the label goes: a position string, one spot by the mark\'s box ("center", "outset", "outset-top", "inset-bottom-start", ...), or a Placement strategy, which reads the mark\'s outline and tries spots in order (Placement.around(), Placement.along({at}), Placement.start(), Placement.end(), Placement.interior()). The labels of one .label() call that a Placement strategy places take, in data order, their first spot that covers no labeled mark, no label already placed and no node in `avoiding`; a label with no free spot is hidden. Omitted, by the mark: Placement.around() for a dot, Placement.end() for an arrow; for a line, a band or a polygon, by the outline it draws, Placement.end() for an open path, Placement.interior() for a filled region and Placement.around() for one with no fill; and "outset" for anything else. In a polar or other curved coordinate space a Placement strategy is an error, and the default is "outset". A firstFit or bestFit value is one choice for all the labels of the call, or one for each group with `by`.',
  },
  avoiding: {
    type: t.ref("NodeSelectionIR"),
    doc: "Nodes a Placement label keeps off, beside the labeled marks and the other labels: a list of nodes or refs, or a `selectAll(name)` selection. A position string ignores it.",
  },
  halo: {
    type: t.object({
      color: { type: t.string, default: "white", doc: "The outline's color." },
      width: {
        type: t.num({ min: 0, finite: true }),
        default: 3,
        doc: "The outline's width in pixels.",
      },
    }),
    doc: "An outline drawn behind the glyphs, so a line under the label does not run through the text. An empty object draws the default halo.",
  },
  background: {
    type: t.object({
      fill: { type: t.string, default: "white", doc: "The box's fill." },
      padding: {
        type: t.union(
          t.num({ min: 0, finite: true }),
          t.tuple(
            t.num({ min: 0, finite: true }),
            t.num({ min: 0, finite: true })
          )
        ),
        default: [2, 1],
        doc: "Pixels between the text and the box's edge: one number for both axes, or [x, y].",
      },
    }),
    doc: "A filled box drawn behind the text. An empty object draws the default box. A Placement label counts the box as part of the label when it looks for a free spot.",
  },
  font: {
    type: t.union(t.ref("UnitValue"), t.ref("FontSpec")),
    doc: 'The label\'s font: a text style (TextStyle("title")), or a literal font ({ size: 14, weight: 600 }) filled in field by field from the label\'s own text style. Omitted, TextStyle("dataLabel").',
  },
  color: {
    type: t.union(t.string, t.ref("UnitValue")),
    doc: 'Label color: a color, or a role (Tone("ink")), drawn with the color its scopes give it. Omitted, it is chosen to contrast with the mark.',
  },
  offset: {
    type: t.number,
    doc: "Pixels between the mark and the label. At a position string it is the distance from the shape's edge, 6 when omitted. A Placement strategy's own `offset` overrides it; omitted in both, a Placement label is 3 pixels from the outline (4 for Placement.start and Placement.end).",
  },
  rotate: { type: t.number, doc: "Rotation in degrees, clockwise on screen." },
});

// ---------------------------------------------------------------------------
// Option types — named nested option objects
// ---------------------------------------------------------------------------

/** How one axis's labels are drawn (`axes.x.label`). */
const axisLabelOptions: FieldSpec = {
  doc: "How one axis's labels are drawn: their angle and their alignment, each per level by the same depths as `levels`, and whether they wrap.",
  type: t.object({
    wrap: {
      ...wrapField("words"),
      doc: "Break the category labels nearest the plot onto more rows, between words, where that is best by the `minimize` of the chart around them. A label takes no more room along the axis than its band has, so it stays `spacing` from its neighbors. One with a long word takes more where its neighbors can spare it. `{ w }` also limits how wide a label may be, and `{ cols }` puts that many words in each row instead.",
    },
    spacing: {
      type: t.union(t.num({ min: 0, finite: true }), t.ref("Length")),
      doc: "The least distance between two category labels next to each other, in pixels or as `atLeast(n)`, which wraps and choices keep. Omitted, three quarters of the size of their type for labels that wrap, and 2 px for others.",
    },
    angle: {
      type: t.union(
        t.number,
        t.array(t.number),
        t.enum("auto"),
        // Not `t.choosable(...)` of the whole union: "auto" is itself a
        // choice, so it is not an alternative of a firstFit or a bestFit.
        choiceOf(t.union(t.number, t.array(t.number)))
      ),
      doc: 'Rotate tick and category labels by this many degrees, clockwise on screen (like Vega-Lite\'s labelAngle). A number applies to every level of the axis where it can (a time axis does not rotate its labels yet, so it skips their rows); an array is per level, by the same depths as `levels`, nearest the plot first, and an entry that cannot apply at its depth, or one past the last level, is an error; "auto" makes the category level nearest the plot a choice of 0, -45 or -90 degrees (reading up, ending at the tick) or hidden, so its labels do not collide, and leaves every other level upright (a number axis draws fewer ticks instead); a firstFit or bestFit value is a choice among angles.',
    },
    hidden: {
      type: t.boolean,
      doc: "Hide the axis's labels: no level's labels are drawn, and they take no space. A category axis's labels can be hidden; a continuous axis's cannot (nothing else carries its tick values), and hiding them is an error.",
    },
    align: {
      type: t.union(
        t.enum("start", "center"),
        t.array(t.union(t.enum("start", "center"), t.literal(true)))
      ),
      doc: 'Where each level\'s labels sit along the axis: "center" centers a label under what it names, "start" puts it at the start of its run, just past the divider before it (the first run starts at the axis start). Omitted, an ordinal axis\'s outer level over ordered groups (cells of time, numeric bins, or a column typed as ordered) starts its runs, and every other level centers: an outer level over unordered categories, the innermost level (one label per slot), and a continuous axis, whose labels name points. A plain value applies to every level where it can, so a plain "start" skips a continuous axis\'s levels; an array is per level, by the same depths as `levels`, nearest the plot first, with true keeping a level\'s inferred alignment, and "start" at a continuous level\'s depth, or an entry past the last level, is an error.',
    },
  }),
};

/** One axis's options: a boolean (show or hide it, title inferred) or an
 *  object of named options. Mirrors the JS `AxisOptions` in
 *  `gofish-graphics/src/ast/gofish.tsx`. */
const axisOptions: FieldSpec = {
  doc: "One axis's options: a boolean shows or hides it (title inferred); an object sets title, side, label (angle and align), its levels, and their dividers, or, under a coordinate transform, title and at.",
  type: t.union(
    t.boolean,
    t.object({
      title: {
        type: t.union(t.string, t.literal(false)),
        doc: "Axis title. A string sets it; false suppresses the inferred title.",
      },
      at: {
        type: t.union(t.enum("start", "end"), t.number, t.string),
        doc: 'Under a coordinate transform, where the axis sits along the other coordinate: "start" or "end" for an edge of the coordinate space, or a value of the other coordinate (a number, or a category). Omitted, the axis sits at the start, or at the end where the other coordinate grows out of a fixed zero, as a radius does from the center: a polar angle axis sits on the outer ring. Under a coordinate transform the options are title and at only.',
      },
      side: {
        type: t.enum("start", "end"),
        doc: 'Which frame edge the axis sits on: "start" is the near (origin) edge, "end" the far edge. Omitted, a continuous x-axis sits at the visual bottom.',
      },
      label: {
        type: t.choosable(t.ref("AxisLabelOptions")),
        doc: "How the axis's labels are drawn: their angle and their alignment, per level, or whether they are hidden. A firstFit or bestFit value is a choice among such options.",
      },
      levels: {
        type: t.array(t.union(t.boolean, t.ref("Calendar"))),
        doc: "The axis's levels, its bands of labels, by depth, nearest the plot first. Every axis on the dim has levels: a numeric axis one (its ticks), a time axis two (the level and step its domain picks for about 10 ticks, then that level's parent), and an ordinal axis one per split, plus one per bin before the last of a chained key (field(x).bin(Calendar.year).bin(Calendar.month) gives a month level and a year level). Each entry sets the level at its depth: true keeps it as inferred, false hides it, and a Calendar value names its cells: a time row's partition, or, on an ordinal axis over cells of time, the cells that group its slots: each slot falls in the cell that holds its start, so Calendar.month over week slots puts each week in the month it starts in (a level finer than the slots is an error). Depths the list does not reach stay as inferred; on the outermost axis, Calendar values past the inferred levels add levels. An entry that cannot apply is an error that lists the axis's levels. The other per-level options (label.angle, label.align, divider) use the same depths and the same rule: a plain value applies to every level where it can, and an array entry that cannot apply at its depth, or one past the last level, is this error. In JS a level's labels can be custom: Calendar.quarter.format(fn), with fn a function of the cell; an entry with a format is JS-only (it has no wire form).",
      },
      divider: {
        type: t.union(t.boolean, t.array(t.boolean)),
        doc: "Whether each level of an ordinal axis draws dividers: a line in each gap where its runs break, through every level whose runs also break there. Omitted, a level draws them when it partitions the value of the level inside it, that is, both bin the same column: a year level over a month level of one date (a chained key field(x).bin(Calendar.year).bin(Calendar.month), nested splits that bin the same column, or a coarser Calendar entry of levels), or numeric bins inside bins. Categories nested in other categories (a lake over its species) draw none, nor does the innermost level. true turns a level's dividers on and false turns them off. A continuous axis's level has ticks, not regions, so a plain value applies to every ordinal level and skips the continuous ones; an array is per level, by the same depths as levels, nearest the plot first, with a depth past its end left as inferred, and true at a continuous level's depth, or an entry past the last level, is an error.",
      },
    })
  ),
};

// ---------------------------------------------------------------------------
// Strategy families — one table of the strategy objects that cross the wire
// ---------------------------------------------------------------------------

/** One kind of strategy: its params, which sit beside `kind` in the strategy
 *  object (`{ kind: "squarify", ratio: 1 }`). */
export interface StrategyKind {
  doc: string;
  params: FieldGroup;
  /** The params the factory takes as its arguments, in order, not in an
   *  options object: `Binning.step(0.5)`, not `Binning.step({ size: 0.5 })`, and
   *  `Baseline.at("Neutral", 0.5)`. In Python they are positional-only
   *  parameters. The wire form is the same either way
   *  (`{ kind: "step", size: 0.5 }`). */
  positional?: readonly string[];
}

/** A factory that makes a kind with some of its params already set
 *  (`Overlap.sina()` is `noise` with `smoothing: "silverman"`). An option the
 *  caller passes overrides the preset value. */
export interface StrategyPreset {
  kind: string;
  /** Param values, by field name, set before the caller's options. */
  values: Record<string, unknown>;
  doc: string;
}

/** A strategy family: an option's value is one choice from its kinds, made
 *  by a member of the family's namespace. A kind with no required params is
 *  a value as it is, and calling it sets options: `Tiling.squarify` is
 *  `Tiling.squarify()`, and `Tiling.squarify({ ratio: 1 })` sets its ratio. A
 *  kind with a required param is a call only (`Binning.step(0.5)`). */
export interface StrategyFamily {
  doc: string;
  /** The kinds, by their wire `kind`. Each also has a factory of the same
   *  name (`pyKwarg` spelling in Python: `catmullRom` → `catmull_rom`). */
  kinds: Record<string, StrategyKind>;
  /** Further factories, each a kind with some params preset. */
  presets?: Record<string, StrategyPreset>;
}

/** Pixels between neighboring dots, for both overlap kinds. */
const overlapPadding: FieldSpec = {
  type: t.num({ min: 0, finite: true }),
  default: 0,
  doc: "Pixels kept between neighboring dots.",
};

/** How many units one cell of a Calendar kind spans. */
const calendarEvery: FieldSpec = {
  type: t.num({ min: 1, integer: true }),
  default: 1,
  doc: "How many units one cell spans, a whole number: 3 on a month is cells of 3 months. Steps count from the level above.",
};

/** The first day of a week, for a week or a day of the week. */
const weekStart: FieldSpec = {
  type: t.enum("monday", "sunday"),
  default: "monday",
  doc: "The first day of a week. Monday is the ISO 8601 default.",
};

/** A Calendar kind whose only param is its step, `every`. */
const calendarKind = (doc: string): StrategyKind => ({
  doc,
  params: { every: calendarEvery },
});

/** The screen directions of `Placement.around`, in its default order (Imhof's
 *  order for point labels). */
const PLACE_DIRECTIONS = [
  "top-right",
  "top-left",
  "bottom-right",
  "bottom-left",
  "right",
  "left",
  "top",
  "bottom",
] as const;

/** The sides of `Placement.along`. */
const PLACE_SIDES = [
  "on",
  "above",
  "below",
  "left",
  "right",
  "inset",
  "outset",
] as const;

/** Pixels between a mark's outline and a `Placement` label beside it. */
const placeOffset = (fallback: number): FieldSpec => ({
  type: t.num({ finite: true }),
  doc: `Pixels between the outline and the label. Default: the label's \`offset\`, or ${fallback}.`,
});

/** The points of a box an anchor names: `Spacing.pitch`'s `at`, and
 *  `Constraint.align`'s and `Constraint.position`'s anchors. */
const ALIGN_ANCHORS = ["start", "middle", "end", "baseline"] as const;

/** The params the `Pattern` kinds share. */
const patternGap: FieldSpec = {
  type: t.num({ exclusiveMin: 0, finite: true }),
  default: 6,
  doc: "Pixels from one line or dot to the next, center to center.",
};
const patternWidth: FieldSpec = {
  type: t.num({ exclusiveMin: 0, finite: true }),
  default: 1,
  doc: "The width of each line, in pixels.",
};
const patternColor: FieldSpec = {
  type: t.channel("color", "color"),
  default: "black",
  doc: "The color of what the pattern draws, or a field name, read from the rows of the mark it paints and mapped through the color scale.",
};
const patternBackground: FieldSpec = {
  type: t.channel("color", "color"),
  doc: "The color under the unit, over each whole tile, or a field name. Default none: the shape shows what is under it between the copies. A label on the shape picks its color against it.",
};
const patternAnchor: FieldSpec = {
  type: t.enum("page", "box"),
  default: "page",
  doc: '"page" starts the tiles at the page\'s origin, so the pattern runs unbroken across neighboring shapes that share it; "box" starts them at the corner of the box the shape draws (inside its `inset`); under a coordinate transform, at the corner of that box\'s bounds on the page, which for a wedge or a band bounds the whole shape.',
};
/** The params of `lines` and `cross`, the patterns of lines. */
const lineParams = {
  angle: {
    type: t.num({ finite: true }),
    default: 45,
    doc: "The direction of the lines, in degrees counterclockwise from horizontal: 45 draws `/`, 0 horizontal lines, 90 vertical ones.",
  },
  gap: patternGap,
  width: patternWidth,
  color: patternColor,
  background: patternBackground,
  anchor: patternAnchor,
} satisfies Record<string, FieldSpec>;

/** The `title` every `Legend` member takes. */
const legendTitle: FieldSpec = {
  type: t.union(t.string, t.literal(false)),
  doc: "A line of text above the legend, or false for none. Omitted, none.",
};

/**
 * The strategy families whose values cross the Python↔JS wire, by family
 * name. A strategy is a plain object `{ kind, ...params }`, the same in JS
 * and on the wire; in Python its param keys are snake_case, renamed to the
 * wire keys at the option it is passed to, like any nested option dict.
 *
 * Read by: the `OPTION_TYPES` entry each family derives (so a field takes a
 * strategy with `t.ref("Tiling")`, and the validator, the JSON Schema and the
 * Python generator all see one shape), `checkStrategy` in validate.ts (the
 * one check the JS layout runs on a strategy it is handed), and the Python
 * generator, which writes `gofish/<family>.py` from it.
 *
 * `Coord` and `Color` are not strategy families in this sense: a coordinate
 * transform is a JS object of functions, rebuilt on the JS side from a
 * `type`-tagged config (`COORDS` above), and a color scale is tagged by
 * `_tag` and takes its one argument by position.
 */
export const STRATEGIES = {
  Effect: {
    doc: "How a mark's or a layer's drawing is filtered as one picture, after layout, so no box moves: the value of its `effect` option, alone or in a list applied in order. Each is drawn as an SVG `<filter>`. `luminanceToAlpha` turns a drawing into a mask shape.",
    kinds: {
      shadow: {
        doc: "A drop shadow that follows the drawing's shape: the drawing's coverage, blurred, moved and filled with `color`, under the drawing.",
        params: {
          x: {
            type: t.num({ finite: true }),
            default: 0,
            doc: "How far right the shadow falls, in pixels.",
          },
          y: {
            type: t.num({ finite: true }),
            default: 2,
            doc: "How far down the shadow falls, in pixels.",
          },
          blur: {
            type: t.num({ min: 0, finite: true }),
            default: 4,
            doc: "How soft the shadow is: the standard deviation of its Gaussian blur, in pixels.",
          },
          color: {
            type: t.string,
            default: "rgba(0, 0, 0, 0.35)",
            doc: "The shadow's color, any CSS color, with its opacity.",
          },
        },
      },
      blur: {
        doc: "A Gaussian blur of the whole drawing.",
        positional: ["radius"],
        params: {
          radius: {
            type: t.num({ min: 0, finite: true }),
            required: true,
            doc: "The standard deviation of the blur, in pixels.",
          },
        },
      },
      roughen: {
        doc: "Wobble the drawing's edges, as a hand or a photocopier would: each pixel moves by a smooth noise.",
        params: {
          amount: {
            type: t.num({ min: 0, finite: true }),
            default: 2,
            doc: "How far an edge moves at most, in pixels.",
          },
          scale: {
            type: t.num({ exclusiveMin: 0, finite: true }),
            default: 12,
            doc: "How long a wobble is, in pixels. A wobble much shorter than a letter tears small text.",
          },
          seed: {
            type: t.num({ finite: true }),
            default: 1,
            doc: "Seed of the noise, so a render is the same every time. Another seed wobbles differently.",
          },
        },
      },
      grain: {
        doc: "Paper grain inside the drawing: dark specks of noise over its ink, none outside it.",
        params: {
          amount: {
            type: t.num({ min: 0, max: 1 }),
            default: 0.5,
            doc: "How dark the grain is, from 0 (none) to 1.",
          },
          scale: {
            type: t.num({ exclusiveMin: 0, finite: true }),
            default: 1.5,
            doc: "How large a speck is, in pixels.",
          },
          seed: {
            type: t.num({ finite: true }),
            default: 1,
            doc: "Seed of the noise, so a render is the same every time.",
          },
        },
      },
      threshold: {
        doc: "Spread the ink, then cut it to ink or paper with nothing between: black where the drawing's ink coverage (how dark times how opaque) passes `level`, white elsewhere. It reads coverage, not alpha, so a white bar is paper. It throws color away, so it belongs on a whole figure. Gray is half ink, so thin gray lines and text sit near the cut, and dots or lines closer than about 5 pixels run together.",
        params: {
          spread: {
            type: t.num({ min: 0, finite: true }),
            default: 0.5,
            doc: "How far the ink spreads before the cut: the standard deviation of a blur, in pixels.",
          },
          level: {
            type: t.num({ min: 0, max: 1 }),
            default: 0.4,
            doc: "The coverage above which a pixel is ink, from 0 to 1. A lower level makes thicker strokes.",
          },
          jitter: {
            type: t.num({ min: 0, max: 1 }),
            default: 0.08,
            doc: "How much the level varies over the figure by a slow noise, so some strokes come out heavier than their neighbors.",
          },
        },
      },
      grayscale: {
        doc: "Draw in grays, as CSS `grayscale(amount)` does.",
        params: {
          amount: {
            type: t.num({ min: 0, max: 1 }),
            default: 1,
            doc: "How far to gray, from 0 (unchanged) to 1 (all gray).",
          },
        },
      },
      luminanceToAlpha: {
        doc: 'Make each pixel black, with an alpha of its luminance: white is opaque and black is clear. A compositing operator that reads the drawing as a shape then reads its luminance, as a luminance mask does (SVG `feColorMatrix type="luminanceToAlpha"`, in sRGB).',
        params: {},
      },
    },
  },
  Tiling: {
    doc: "How `tile` tiles its region: the value of its `tiling` option. The rectangular kinds (squarify, slice, dice, binary) are d3-hierarchy's tiling methods and need a rectangular region; voronoi tiles any convex region.",
    kinds: {
      squarify: {
        doc: "Squarified tiling (d3's `treemapSquarify`): make tiles as close as possible to the aspect `ratio`. The default.",
        params: {
          ratio: {
            type: t.num({ min: 1 }),
            doc: "Target tile aspect ratio: the longer side over the shorter side, at least 1 (orientation is not chosen). Omitted, d3's default, the golden ratio. 1 aims for square tiles, which suits one circle per leaf.",
          },
        },
      },
      slice: {
        doc: "Lay the tiles out in one column, stacked along y (d3's `treemapSlice`).",
        params: {},
      },
      dice: {
        doc: "Lay the tiles out in one row, side by side along x (d3's `treemapDice`).",
        params: {},
      },
      binary: {
        doc: "Split the tiles into two halves of near-equal weight, recursively (d3's `treemapBinary`).",
        params: {},
      },
      voronoi: {
        doc: "Voronoi tiling: cut the region into convex cells with rounded, irregular shapes, each with an area proportional to its weight, by a weighted Voronoi diagram whose sites and weights are adjusted until the areas match (Nocaj and Brandes 2012). It tiles any convex region, such as a Voronoi cell of the `tile` around it or the oval of an `enclose` around it, so its cells can hold another Voronoi level.",
        params: {
          seed: {
            type: t.num({ finite: true }),
            default: 0,
            doc: "Seed for the random starting positions of the sites, so a render is the same every time. Another seed draws other cells with the same areas.",
          },
        },
      },
    },
  },
  Overlap: {
    doc: "How `scatter` keeps its children clear of each other on the axis no field places: the value of its `overlap` option. Both kinds grow from the `alignment` line and move only that free axis.",
    kinds: {
      separate: {
        doc: "Keep dots apart: each dot keeps its position on the data axis and moves along the free axis to the free spot nearest the alignment line, in data order, so no two dots overlap. The result is a beeswarm (Observable Plot's `dodge`).",
        params: { padding: overlapPadding },
      },
      noise: {
        doc: "Spread the dots inside an outline that follows how many dots share each part of the data axis: each dot adds a small bell-shaped bump, and the outline is the sum of the bumps. Dots may still touch.",
        params: {
          randomness: {
            type: t.enum("blue", "quasi", "uniform"),
            default: "blue",
            doc: 'How offsets are drawn inside the outline: "blue" keeps each dot as far from its placed neighbors as it can, "quasi" spreads the dots by rank (fastest), "uniform" draws seeded uniform offsets.',
          },
          smoothing: {
            type: t.union(t.num({ min: 0 }), t.enum("silverman")),
            default: 0,
            doc: "The bandwidth of each dot's bell, in data units of the data axis: 0 is no smoothing beyond the dots' own size, Infinity is a flat band, and \"silverman\" computes it from the data.",
          },
          padding: {
            ...overlapPadding,
            doc: 'Pixels added to each dot\'s width when the outline is sized and, for "blue" randomness, when distances are compared.',
          },
          seed: {
            type: t.num({ finite: true }),
            default: 0,
            doc: 'Seed for "blue" and "uniform" randomness, so a render is the same every time.',
          },
        },
      },
    },
    presets: {
      sina: {
        kind: "noise",
        values: { smoothing: "silverman" },
        doc: 'A sina plot: noise with smoothing "silverman", a bandwidth computed per scatter from the data (ggforce\'s `geom_sina`). The outline is the curve a violin plot draws. Any option overrides the preset.',
      },
      jitter: {
        kind: "noise",
        values: { randomness: "uniform", smoothing: Infinity },
        doc: 'Classic jitter: noise with randomness "uniform" and smoothing Infinity, so the dots get uniform random offsets in a flat band. Any option overrides the preset.',
      },
    },
  },
  Curve: {
    doc: "How a path runs through its points: the value of the `curve` option of `line` and `ribbon`. `linear`, `step`, `monotone` and `smooth` are read over the parameter of the run, from the least to the most smooth; `catmullRom` is a shape on screen; `bezier`, `orthogonal`, `arc` and `perfectArrows` route each pair of neighboring points.",
    kinds: {
      linear: {
        doc: "Straight segments from each point to the next.",
        params: {},
      },
      step: {
        doc: "Hold every value that depends on the ordering field until the next point, then jump: a staircase when the ordering field is an axis.",
        params: {},
      },
      monotone: {
        doc: "Piecewise monotone cubic: between two neighboring points each coordinate only rises or only falls (d3 `curveMonotoneX`).",
        params: {},
      },
      smooth: {
        doc: "A rounder cubic over the same parameter as `monotone`; it can go a little past a point, but keeps a run of equal values flat.",
        params: {},
      },
      catmullRom: {
        doc: "A centripetal Catmull-Rom through the points on screen.",
        params: {},
      },
      bezier: {
        doc: "Cubic bezier between each pair of points (the d3 `linkVertical`/`linkHorizontal` convention).",
        params: {
          bend: {
            type: t.enum("auto", "x", "y"),
            doc: 'The screen axis the curve runs along at its two ends: "y" is d3\'s `linkVertical`, "x" its `linkHorizontal`. "auto" picks, for each pair, the axis that separates the two points more (y on a tie). Omitted, it is the line\'s `dir`, or else the axis the line\'s flow runs along (a line over years spread on x), or else the axis its points spread over more. A `ribbon`\'s edges run along its `dir`.',
          },
        },
      },
      orthogonal: {
        doc: "Right-angle elbow between each pair of points (GoTree orthogonal).",
        params: {
          bend: {
            type: t.enum("auto", "x", "y"),
            doc: "The screen axis the elbow runs along at its two ends. It leaves the start along it, turns, crosses on the other axis, and turns again into the end along it. \"auto\" picks the axis that separates the two points more (y on a tie). Omitted, it is the line's `dir`, or else the axis the line's flow runs along (a line over years spread on x), or else the axis its points spread over more.",
          },
          turn: {
            type: t.enum("start", "center", "end"),
            default: "center",
            doc: 'Where on the `bend` axis the elbow crosses: midway between the two points, or at the start\'s or the end\'s own coordinate, which leaves out the leg along `bend` at that end. "start" crosses first and then runs along to the end (d3 `curveStepBefore`), so the links out of one parent share their first leg; "end" runs along first and crosses last (d3 `curveStepAfter`).',
          },
        },
      },
      arc: {
        doc: "Semicircular arc through both endpoints (GoTree arccurve).",
        params: {
          direction: {
            type: t.enum("up", "down"),
            default: "up",
            doc: "Which side the arc bulges toward.",
          },
        },
      },
      perfectArrows: {
        doc: "Box-to-box arc from the perfect-arrows library.",
        params: {
          bow: {
            type: t.number,
            default: 0,
            doc: "Baseline curvature. 0 is a straight line.",
          },
          stretch: {
            type: t.number,
            default: 0.25,
            doc: "How much the bow grows as the endpoints get closer, and shrinks as they get farther apart.",
          },
          stretchMin: {
            type: t.number,
            default: 50,
            doc: "Distance in pixels below which stretch has its full effect.",
          },
          stretchMax: {
            type: t.number,
            default: 420,
            doc: "Distance in pixels above which stretch has no effect.",
          },
          padStart: {
            type: t.number,
            default: 0,
            doc: "Gap in pixels between the source box and the start of the arc.",
          },
          padEnd: {
            type: t.number,
            default: 20,
            doc: "Gap in pixels between the end of the arc and the target box.",
          },
          flip: {
            type: t.boolean,
            default: false,
            doc: "Flip which side the arc bows toward.",
          },
          straights: {
            type: t.boolean,
            default: true,
            doc: "Allow a straight line when the endpoints are axis-aligned, instead of forcing a slight bow.",
          },
        },
      },
    },
  },
  Binning: {
    doc: "The cells a key is binned into. `step`, `thresholds` and `quantiles` cut the line of one field into intervals: the value of `field(x).bin(...)`. `hex` and `voronoi` divide the plane of two fields into polygons: the value of `struct({ x, y }).bin(...)`. Each kind makes cells that do not overlap, and puts each row in the cell its value falls in.",
    kinds: {
      step: {
        doc: "Cells of one width, aligned to multiples of it: a value is in the cell that starts at the largest multiple of the width at or below it. Every value has a cell, whatever the domain.",
        positional: ["size"],
        params: {
          size: {
            type: t.num({ exclusiveMin: 0, finite: true }),
            required: true,
            doc: "The width of each cell, in data units.",
          },
        },
      },
      thresholds: {
        doc: "Cells fitted to the domain of the field in the chart's data, which they cover with both ends included: a value on the last edge falls in the last cell, as in numpy's `histogram` and d3's `bin`.",
        positional: ["thresholds"],
        params: {
          thresholds: {
            type: t.union(
              t.num({ min: 1, integer: true }),
              t.array(t.num({ finite: true }), { minItems: 1 })
            ),
            required: true,
            doc: "A count: about that many cells, with the width a numeric axis with that many ticks would use, so the edges are round numbers. Or a list of edges: the cells end and start at them, with the domain's ends as the outer edges, and an edge outside the domain cuts nothing.",
          },
        },
      },
      quantiles: {
        doc: "Cells whose inner edges are quantiles of the field's values in the chart's data (type 7, the default of numpy and d3), with the domain's ends as the outer edges, as in polars' and pandas' `qcut`. Two edges at one value, as many equal values can give, are an error: ask for fewer cells.",
        positional: ["quantiles"],
        params: {
          quantiles: {
            type: t.union(
              t.num({ min: 1, integer: true }),
              t.array(t.num({ exclusiveMin: 0, exclusiveMax: 1 }), {
                minItems: 1,
                uniqueItems: true,
              })
            ),
            required: true,
            doc: "A count: that many cells, each holding about the same number of values. Or a list of distinct probabilities, each above 0 and below 1: the inner edges are the quantiles at them.",
          },
        },
      },
      hex: {
        doc: "A grid of hexagons with a corner at the top (pointy-top, as in d3-hexbin, ggplot2's `geom_hex` and Observable Plot), with one hexagon centered on the origin (0, 0). The grid covers the domain of the two fields in the chart's data, and every hexagon in it is a cell, empty ones included.",
        params: {
          radius: {
            type: t.union(
              t.num({ exclusiveMin: 0, finite: true }),
              t.object({
                x: {
                  type: t.num({ exclusiveMin: 0, finite: true }),
                  required: true,
                  doc: "The radius in units of the x field.",
                },
                y: {
                  type: t.num({ exclusiveMin: 0, finite: true }),
                  required: true,
                  doc: "The radius in units of the y field.",
                },
              })
            ),
            required: true,
            doc: "The distance from a hexagon's center to its corners, in data units. A number when both fields share a unit (longitude and latitude), or `{ x, y }`, one per field, when they do not (as in ggplot2's `binwidth = c(x, y)`).",
          },
        },
      },
      voronoi: {
        doc: "One cell per seed: the points nearer to that seed than to any other (a Voronoi diagram). Each row goes to its nearest seed. The cells are clipped to the box that holds the data and the seeds.",
        params: {
          seeds: {
            type: t.array(t.record(t.any)),
            required: true,
            doc: "The seed rows, with the same two fields as the key, such as weather stations for rain gauge readings. Pass the chart's own data to give each row its own cell.",
          },
        },
      },
    },
  },
  Calendar: {
    doc: "Partitions of the time line into calendar cells, one kind per level: the value of `field(x).bin(...)` over a time column, and an entry of an axis's `levels`.",
    kinds: {
      second: calendarKind("Cells of a second."),
      minute: calendarKind("Cells of a minute."),
      hour: calendarKind("Cells of an hour."),
      day: calendarKind("Cells of a day, from local midnight."),
      weekday: {
        doc: "Cells of a day, labeled by the day of the week. Binned alone, a part of a week: the seven days of the week, from its first day, so all Mondays are one cell. It has no steps.",
        params: { start: weekStart },
      },
      week: {
        doc: "Cells of a week, from its first day.",
        params: { every: calendarEvery, start: weekStart },
      },
      month: calendarKind("Cells of a month, from its first day."),
      quarter: calendarKind(
        "Cells of 3 months, from January, April, July and October, labeled Q1 to Q4."
      ),
      year: calendarKind("Cells of a year, from January 1."),
    },
  },
  Shape: {
    doc: "The outline `enclose` draws around its members: the value of its `shape` option. `padding` and the paint stay on `enclose`.",
    kinds: {
      box: {
        doc: "The members' bounding box, grown by `padding`, with rounded corners.",
        params: {
          rx: {
            type: t.num({ min: 0 }),
            doc: "Corner radius in pixels, x. Default: `ry`, or 2 when neither is given.",
          },
          ry: {
            type: t.num({ min: 0 }),
            doc: "Corner radius in pixels, y. Default: `rx`, or 2 when neither is given.",
          },
        },
      },
      oval: {
        doc: "The smallest-area ellipse that holds every member grown by `padding`. It may be rotated: it follows the members, not the axes.",
        params: {},
      },
      fillet: {
        doc: "The members grown by `padding`, closed by a disc of `radius`: every gap the disc cannot pass through is filled, and every concave corner is a circular arc of `radius`. Around circles it is made of circular arcs only, the contour of a bubble treemap (Görtler et al. 2018). Two pieces of the padded members nearer than 2 · `radius` are joined by a link `neck` times as wide as the members it joins; farther pieces stay apart, and each piece is closed on its own. It is not smoothed.",
        params: {
          radius: {
            type: t.num({ min: 0, finite: true }),
            doc: "The radius of the closing disc, in pixels: the radius of every concave arc. 0 is the padded union; a large radius nears the padded convex hull. Default: `padding`, so an inside corner is as round as an outside one.",
          },
          neck: {
            type: t.num({ min: 0, max: 1 }),
            default: 0.5,
            doc: "The width of each link between two pieces, as a share of the padded members it joins, from 0 (no links: pieces nearer than 2 · `radius` stay apart) to 1 (a link as wide as the members).",
          },
          holes: {
            type: t.boolean,
            default: false,
            doc: "Whether a gap the outline closes around stays a hole. Off, every hole is filled.",
          },
        },
      },
      blob: {
        doc: "A smooth region around the members: the members are split into pieces by `connection`, each piece's members grown by `padding` and joined by the links of a spanning tree between them (routed around avoided nodes), and the gaps between them filled up to `convexity`. The outline is smoothed, then moved out just enough to hold every padded member again.",
        params: {
          convexity: {
            type: t.num({ min: 0, max: 2 }),
            default: 0.5,
            doc: "How much of each gap between members is filled, from 0 (the spanning tree of tubes alone) to 1 (the padded convex hull) to 2 (the oval, as `Shape.oval()`). Between 0 and 1, every pocket between the tree and the hull fills that share of its own area; between 1 and 2, the hull rounds toward the oval.",
          },
          connection: {
            type: t.num({ min: 0, max: 1 }),
            default: 1,
            doc: "The share of the links between members that are kept, the strongest first, from 0 (only members whose padding touches are one piece) to 1 (one piece). The links come from a minimum spanning tree in HDBSCAN's mutual reachability, so a dense group stays one piece longest. Each piece is filled on its own; the outline changes only where `connection` keeps or cuts a link.",
          },
          neck: {
            type: t.num({ exclusiveMin: 0, max: 1 }),
            default: 1,
            doc: "The width of each link between members, as a share of the padded members it joins, above 0 and at most 1. 1 is a link as wide as the members (no neck). 0 is not allowed: a link would have no width.",
          },
          holes: {
            type: t.boolean,
            default: false,
            doc: "Whether a gap left open inside the silhouette stays a hole. Off, every hole is filled, as `allow_holes` in PostGIS and Shapely.",
          },
          separate: {
            type: t.boolean,
            default: false,
            doc: "With `connection` below 1, whether the pieces keep apart. Off, each piece is filled on its own and two may overlap (a piece wholly inside another is dropped). On, each piece avoids the set's other pieces as it avoids `avoiding`: its outline stays `clearance` away from their padded members and links (not from their fill, so at `convexity` above 0 two outlines may still meet in a bay between them).",
          },
        },
      },
    },
    presets: {
      hull: {
        kind: "blob",
        values: { convexity: 1, neck: 1 },
        doc: "The padded convex hull, rounded: blob with convexity 1 and neck 1. Any option overrides the preset.",
      },
      spine: {
        kind: "blob",
        values: { convexity: 0 },
        doc: "The routed spanning tree of tubes and nothing else: blob with convexity 0. Any option overrides the preset.",
      },
    },
  },
  Placement: {
    doc: "Where a label goes on the mark it labels: the value of `.label()`'s `placement` option, beside the position strings. Each kind reads one kind of geometry from the mark's outline and proposes spots in order. The labels of one `.label()` call take, in data order, their first spot that covers no labeled mark, no label already placed and no node in `avoiding`; a label with no free spot is hidden.",
    kinds: {
      around: {
        doc: "Around a mark, by screen direction: each spot is at the point of the mark's outline farthest in one direction (on a circle, the circle itself, not its box), just outside it. The default for a dot.",
        params: {
          directions: {
            type: t.array(t.enum(...PLACE_DIRECTIONS)),
            default: [...PLACE_DIRECTIONS],
            doc: "The directions to try, in order.",
          },
          side: {
            type: t.union(
              t.enum("outset", "inset"),
              t.array(t.enum("outset", "inset"))
            ),
            default: "outset",
            doc: 'Outside the outline ("outset") or inside it ("inset"), or a list tried in order at each direction: ["outset", "inset"] with directions ["top"] puts a bar\'s value above it, or inside its top when there is no room above.',
          },
          offset: placeOffset(3),
        },
      },
      along: {
        doc: "Along an outline: an open path (a line, an arrow) or a region's boundary. Spots start at `at` and slide along the outline, nearest first; at each spot every side in `side` is tried before sliding on.",
        params: {
          at: {
            type: t.union(
              t.num({ min: 0, max: 1 }),
              t.enum(
                "start",
                "middle",
                "end",
                "x-min",
                "x-max",
                "y-min",
                "y-max"
              )
            ),
            default: "middle",
            doc: 'Where along the outline: a fraction of its length, 0 to 1 (the label is centered there); "start" or "end" (the label\'s start or end is flush with the path\'s); "middle"; or an edge of a box, "x-min", "x-max", "y-min" or "y-max", named by axis in the mark\'s own frame (the label stays within that edge, or is hidden).',
          },
          side: {
            type: t.union(
              t.enum(...PLACE_SIDES),
              t.array(t.enum(...PLACE_SIDES))
            ),
            default: "on",
            doc: 'Which side of the outline: "on" straddles it. On an open path, "above" and "below" are the screen\'s (a stretch steeper than about 75 degrees has neither, so it gives no spot), and "left" and "right" are the path\'s own, of its direction of travel. On a closed outline, "inset" and "outset" are inside and outside. A list is tried in order at each spot.',
          },
          orient: {
            type: t.enum("horizontal", "sloped"),
            default: "horizontal",
            doc: '"horizontal" keeps the label level. "sloped" turns it to the chord of the outline across the label\'s width, kept upright, and skips a spot where the outline bends away from the chord by more than about a third of the text\'s height, so it suits smooth lines.',
          },
          offset: placeOffset(3),
        },
      },
      start: {
        doc: "Just before the first point of an open path, level: on a line chart, left of where each series starts. Labels of one `.label()` call that would cover each other slide apart vertically; one that still covers a mark or a label is hidden.",
        params: { offset: placeOffset(4) },
      },
      end: {
        doc: "Just past the last point of an open path, level: on a line chart, right of where each series ends. Labels of one `.label()` call that would cover each other slide apart vertically; one that still covers a mark or a label is hidden. The default for a line and an arrow.",
        params: { offset: placeOffset(4) },
      },
      interior: {
        doc: "Inside a region, where the label's own box can grow largest: the middle of a streamgraph band where it is thickest, or the middle of the widest arm of an L. The label is hidden when its box does not fit at its font size. The default for a band (`ribbon`, `area`) and a `polygon`.",
        params: {},
      },
    },
  },
  Legend: {
    doc: "What a field's legend is: the value of the `legend` part of the field's `scales` entry. Each member is an ordinary chart over the field's scale, made once the render has fixed the scale, so it reads the scale and adds nothing to it. Omitted, the member the field's scale draws by default: `ramp` for a gradient, `swatches` for any other color scale, and `bracket` for a length with no origin.",
    kinds: {
      swatches: {
        doc: "One item per value of the field, in the order the plot lays them down the screen, else the scale's: a sample painted through the field's scale, with the value's text beside it. A chart of `domain(field)`.",
        params: {
          dir: {
            type: t.enum("x", "y"),
            doc: 'The direction the items are laid out in: "y", a column, or "x", a row. Omitted, along the legend block: a column beside the plot, a row above or below it.',
          },
          title: legendTitle,
          mark: {
            type: t.ref("MarkIR"),
            doc: "The sample each item is drawn with: a mark over one row of `domain(field)`, which paints itself by the field. Omitted, the plot's own mark, 10 pixels tall: if every mark the field's scale paints is a circle, a circle, and if every one is a line, a short line, painted where the plot's marks are (a `fill` or a `stroke`) and in the fixed style they share (a stroke's width and dash, an opacity, a pattern). For any other mark, or marks of two kinds, a square.",
          },
        },
      },
      ramp: {
        doc: "A strip of the field's gradient from the low end of its domain to the high end, with the scale's round ticks beside it. A chart of `domain(field).sample(40)` beside a chart of `domain(field).ticks()`.",
        params: {
          dir: {
            type: t.enum("x", "y"),
            default: "y",
            doc: 'The direction the strip runs: "y", up the screen with its ticks on its right, or "x", along it with its ticks below.',
          },
          title: legendTitle,
        },
      },
      bracket: {
        doc: "One round amount of a length with no origin, such as a streamgraph's thickness, drawn as a bracket of that length through the field's scale, with the amount's text.",
        params: {
          title: {
            type: t.union(t.string, t.literal(false)),
            doc: 'A line of text above the amount, or false for the amount alone. Omitted, the measure\'s name follows the amount, as in "2000 count".',
          },
        },
      },
    },
  },
  Baseline: {
    doc: "Where a stack or a spread puts its own 0, the point its parent lines up with other baselines: the value of the `baseline` option of `stack` and `spread`. On a spread the start is its first child's start, the end its last child's end, and the gaps between children are part of the way; a spread's baseline only places it. For a stack, the parts are laid end to end from the start of the stack (the first part's tail) to its end (the last part's head), and the baseline is a place on that chain. With `start`, `end` and `at`, the stack's 0 is data 0, and a position on its axis is an amount from 0. With `middle` and `wiggle` it is not: a position on the stack's axis is no amount, and its axis shows only differences. The 0 is still the stack's baseline, which its parent lines up.",
    kinds: {
      start: {
        doc: "The start of the stack, where its first part's tail is. The default.",
        params: {},
      },
      end: {
        doc: "The end of the stack, where its last part's head is, so the parts lie before 0: bars that grow the other way.",
        params: {},
      },
      middle: {
        doc: "Halfway from the start of the stack to its end, so the stack is centered on its baseline (d3's `stackOffsetSilhouette`).",
        params: {},
      },
      wiggle: {
        doc: "A baseline that moves along the cross axis to keep the bands as flat as it can: at each place, the slope of the baseline cancels the average slope of the middles of the parts, weighted by their thickness (d3's `stackOffsetWiggle`, Byron and Wattenberg 2008). A streamgraph. Over parts that are boxes it is `start`. Not on `spread`.",
        params: {},
      },
      at: {
        doc: "A point on one part. A part the data lacks is placed by the order of the `by` column (its declared levels) and moves nothing: the baseline falls on the boundary where the part would be. `Trait.diverging()` on the `by` column's unit is this baseline at the midpoint of the order.",
        positional: ["part", "point"],
        params: {
          part: {
            type: t.union(t.string, t.number),
            required: true,
            doc: "The part: a value of the `by` column in a flow, or a child index in the combinator form.",
          },
          point: {
            type: t.union(
              t.num({ min: 0, max: 1 }),
              t.enum("start", "middle", "end", "baseline")
            ),
            required: true,
            doc: 'Where on the part: a fraction of the way from its tail to its head (0 is its tail, 1 its head), or one of its anchors, "start", "middle", "end" or "baseline" (its own 0: a bar\'s tail, or the baseline of a nested spread or stack).',
          },
        },
      },
    },
  },
  Font: {
    doc: "The fonts a unit's values are drawn in: the value of a `scales` entry's `font`. `styles` is a table of named fonts for a unit of levels (TextStyle's caption, label, dataLabel, body, subtitle, title); `modular` is a rule for a numeric or ordered field of unknown depth.",
    kinds: {
      styles: {
        doc: "A table of named fonts, one per value of the unit, beside `base`, the font every entry is filled in from. An entry's size may be em(k), k times the base size, so one base size rescales every style. A table that leaves out an entry, or a field of one, takes it from the Font.styles around it.",
        positional: ["styles"],
        params: {
          styles: {
            type: t.record(t.ref("FontSpec")),
            required: true,
            doc: "The fonts by value, and `base`.",
          },
        },
      },
      modular: {
        doc: "A modular scale: the value 0 (or the first level) is drawn at `size` pixels, and each step after it at `ratio` times the step before, never below `min`. For a field nested to a depth not known in advance.",
        params: {
          size: {
            type: t.num({ exclusiveMin: 0, finite: true }),
            required: true,
            doc: "The size of the value 0, or of the first level, in pixels.",
          },
          ratio: {
            type: t.num({ exclusiveMin: 0, finite: true }),
            required: true,
            doc: "How much each step is times the step before: below 1 shrinks, above 1 grows.",
          },
          min: {
            type: t.num({ min: 0, finite: true }),
            doc: "The smallest size, in pixels. Omitted, no floor.",
          },
        },
      },
    },
  },
  Slack: {
    doc: "Where the room a row does not need goes: the value of `spread`'s `slack` option.",
    kinds: {
      start: {
        doc: "After the last child, so the children are at the start.",
        params: {},
      },
      center: {
        doc: "Half before the first child and half after the last.",
        params: {},
      },
      end: {
        doc: "Before the first child, so the children are at the end.",
        params: {},
      },
      even: {
        doc: "Into the row's loose gaps (`atLeast(n)`), the same amount in each. The last row of a wrap keeps its gaps at their least.",
        params: {},
      },
    },
  },
  Cost: {
    doc: "One term of `minimize`: what a `bestFit` or a `wrap` in a chart or a layer is charged for. The terms are compared in order.",
    kinds: {
      overflow: {
        doc: "How far the layout runs past its room, in pixels: each row past the width it is given, and each box past its height.",
        params: {},
      },
      overlap: {
        doc: "The area the labels cover each other by, in square pixels, each with the least spacing it asks for.",
        params: {},
      },
      shrink: {
        doc: "How much the layout had to shrink: less for a larger scale, i.e., longer bars, a larger `fr`, a larger cell. Scales are compared by ratio, so twice as large counts the same for any of them.",
        params: {},
      },
      rows: { doc: "1 for each new row.", params: {} },
      badness: {
        doc: "Knuth and Plass's charge for tight and loose rows, which TeX sets its paragraphs by.",
        params: {
          ideal: {
            type: t.num({ exclusiveMin: 0, finite: true }),
            required: true,
            doc: "The size a loose gap would like to be, in pixels.",
          },
        },
      },
      depth: {
        doc: "16 for a row inside one block, 256 for one inside two, and so on, so a layout breaks near the outside first.",
        params: {},
      },
      height: { doc: "The height of the layout, in pixels.", params: {} },
    },
  },
  Spacing: {
    doc: "How far apart `spread` sets its neighbors along `dir`: the value of its `spacing` option, beside a bare amount, which is `Spacing.box(amount)`. Also the `spacing` of `Constraint.distribute`.",
    kinds: {
      box: {
        doc: "A gap between the facing edges of each child's box: the end of one child to the start of the next. The distance between the children depends on their sizes.",
        positional: ["gap"],
        params: {
          gap: {
            type: t.union(t.num({ finite: true }), t.ref("Length")),
            required: true,
            doc:
              "The gap between facing edges, in pixels. A negative gap overlaps the children." +
              PERCENT_FR,
          },
        },
      },
      pitch: {
        doc: "A fixed distance between the same point on each child: from that point on one child to that point on the next. The distance does not depend on the children's sizes.",
        positional: ["distance"],
        params: {
          distance: {
            type: t.union(t.num({ finite: true }), t.ref("Length")),
            required: true,
            doc: "The distance between the points, in pixels." + PERCENT_FR,
          },
          at: {
            type: t.enum(...ALIGN_ANCHORS),
            default: "baseline",
            doc: 'The point on each child: the start of its box, its middle, the end of its box, or its baseline (its local 0). "middle" is center to center.',
          },
        },
      },
    },
  },
  Pattern: {
    doc: "A paint that repeats a picture, the unit, across the shape it fills or strokes: the value `fill` and `stroke` take beside a color, and a value a `Color.palette` may hold. `repeat` repeats any mark but text; `lines`, `cross`, `dots` and `solid` are named cases of it. A pattern is anchored to the page by default, so it runs unbroken across neighboring shapes that share it, and it is not bent by a coordinate transform.",
    kinds: {
      lines: {
        doc: "Parallel lines.",
        params: lineParams,
      },
      cross: {
        doc: "Two sets of lines at right angles.",
        params: lineParams,
      },
      dots: {
        doc: "A grid of dots.",
        params: {
          gap: patternGap,
          r: {
            type: t.num({ exclusiveMin: 0, finite: true }),
            default: 1,
            doc: "The radius of each dot, in pixels.",
          },
          color: patternColor,
          background: patternBackground,
          anchor: patternAnchor,
        },
      },
      solid: {
        doc: "A flat fill of `color`: a plain color as a pattern, so it can sit in a palette of patterns and take its color from a field.",
        params: {
          color: patternColor,
          background: patternBackground,
          anchor: patternAnchor,
        },
      },
      repeat: {
        doc: "Any mark but text, repeated (text in a unit is an error until the display list measures text, #1437). The unit is laid out once, in pixels; its ink, strokes included, is one tile, and `spacing` pixels are kept between neighboring copies.",
        positional: ["unit"],
        params: {
          unit: {
            type: t.ref("MarkIR"),
            required: true,
            doc: "The mark to repeat. A field it reads is read from the rows of the mark the pattern paints.",
          },
          spacing: {
            type: t.union(
              t.num({ min: 0, finite: true }),
              t.tuple(
                t.num({ min: 0, finite: true }),
                t.num({ min: 0, finite: true })
              )
            ),
            default: 0,
            doc: "Pixels between neighboring copies: one number for both axes, or `[x, y]`.",
          },
          angle: {
            type: t.num({ finite: true }),
            default: 0,
            doc: "Degrees the whole repeat is turned, counterclockwise.",
          },
          background: patternBackground,
          anchor: patternAnchor,
        },
      },
    },
  },
  Merge: {
    doc: "How the entries of a value column from two cells of a key combine: the value of a `typed` value's `merge` option, one Merge for every key or a record of them by key name. A key the record does not name sums.",
    kinds: {
      sum: {
        doc: "The sum of the entries. The default. The column's unit must add (`Trait.summable()`, or a unit whose traits are unknown).",
        params: {},
      },
      max: {
        doc: "The largest entry. The column's values must be ordered: numbers, or ordered levels.",
        params: {},
      },
      min: {
        doc: "The smallest entry. The column's values must be ordered: numbers, or ordered levels.",
        params: {},
      },
      first: {
        doc: "The entry of the earliest cell along the key. The key must be ordered: a `Cell` of a cutting of a line, a time, numbers, or a unit with `Trait.ordered()`.",
        params: {},
      },
      last: {
        doc: "The entry of the latest cell along the key. The key must be ordered, as for `first`.",
        params: {},
      },
      constant: {
        doc: "The value every cell holds. The rows that agree on every other key must agree on the value, which is checked against the data.",
        params: {},
      },
      mean: {
        doc: "The mean of the entries. Bare, each cell counts once.",
        params: {
          weight: {
            type: t.string,
            doc: "A value column of the same table to weight each entry by.",
          },
        },
      },
      none: {
        doc: "No combination: combining the entries is an error.",
        positional: ["reason"],
        params: {
          reason: {
            type: t.enum("overlapping", "holistic"),
            doc: 'Why, for the error: "overlapping", the same things are in more than one cell; "holistic", the combination needs the raw rows, as a median or a count of distinct values does.',
          },
        },
      },
    },
  },
} satisfies Record<string, StrategyFamily>;

/** The name of a strategy family: `"Effect"`, `"Tiling"`, `"Overlap"`,
 *  `"Curve"`, `"Binning"`, `"Calendar"`, `"Shape"`, `"Placement"`,
 *  `"Baseline"`, `"Spacing"`, `"Pattern"` or `"Merge"`. */
export type StrategyFamilyName = keyof typeof STRATEGIES;

/** The `Binning` kinds by the key they bin: one field, `field(x).bin(b)`, whose
 *  cells are intervals of a line, or two fields together,
 *  `struct({ x, y }).bin(b)`, whose cells are polygons of the plane. A kind
 *  is valid only on its key. */
export const BINNING_KINDS = {
  field: ["step", "thresholds", "quantiles"],
  struct: ["hex", "voronoi"],
} as const satisfies Record<
  "field" | "struct",
  readonly (keyof typeof STRATEGIES.Binning.kinds)[]
>;

/** One object type per kind of a strategy family (or per kind in `only`),
 *  each tagged by its `kind`. */
function kindBranches(
  family: StrategyFamily,
  only?: readonly string[]
): FieldType[] {
  return Object.entries(family.kinds)
    .filter(([kind]) => only === undefined || only.includes(kind))
    .map(([kind, { params }]) =>
      t.object({ kind: { type: t.literal(kind), required: true }, ...params })
    );
}

/** The value type of a strategy family: a union of one object per kind (or
 *  per kind in `only`), told apart by its `kind`. */
function strategyType(
  family: StrategyFamily,
  only?: readonly string[]
): FieldType {
  return t.union(...kindBranches(family, only));
}

/** A paint a `Color.palette` holds, and a `background`: a color, a
 *  pattern, or a value of a unit (`Tone("accent")`), drawn with the color
 *  its scope gives it. */
const PALETTE_PAINT_OPTIONS = [
  t.string,
  t.ref("Pattern"),
  t.ref("UnitValue"),
] as const;
const PALETTE_PAINT = t.union(...PALETTE_PAINT_OPTIONS);

/** A chart's or a layer's `background`: a paint, or the page as a record
 *  of its paint and its padding. One flat union, so a dict value picks its
 *  branch among all of them. */
const BACKGROUND = t.union(
  ...PALETTE_PAINT_OPTIONS,
  t.object({
    fill: {
      type: PALETTE_PAINT,
      required: true,
      doc: 'The page\'s paint: a color, a role such as Tone("background"), or a pattern.',
    },
    padding: {
      type: t.num({ min: 0, finite: true }),
      default: 0,
      doc: "Pixels the page reaches past the box on each side. The padding is part of the box.",
    },
  })
);

/** What an `effect` option takes: an `Effect` strategy or a list of them
 *  applied in order. */
const EFFECT_TYPE = t.union(
  t.ref("Effect"),
  t.array(t.ref("Effect"), { minItems: 1 })
);

/** Chart-level options: `chart(data, {...})` in JS, `chart(data, **options)`
 *  in Python, `ChartIR.options` on the wire. Mirrors the JS `ChartOptions` in
 *  `gofish-graphics/src/ast/marks/chartBuilder.ts`. The Python generator
 *  (`_chart_opts`) reads it; the IR validator, the JSON Schema, and the docs
 *  options table (`::: gofish-ref ChartOptions`) read it as the named option
 *  type `ChartOptions` (`OPTION_TYPES`). */
export const CHART_OPTIONS: FieldGroup = group({
  w: {
    type: t.union(t.number, t.ref("Length")),
    doc:
      "Width of the chart's plot in pixels. Its axes, titles and legend, and labels placed beside its marks, add around it." +
      PERCENT_FR,
  },
  h: {
    type: t.union(t.number, t.ref("Length")),
    doc:
      "Height of the chart's plot in pixels. Its axes, titles and legend, and labels placed beside its marks, add around it." +
      PERCENT_FR,
  },
  coord: {
    type: t.any,
    doc: "Coordinate transform for the whole chart, made by a call in the Coord family: Coord.polar(), Coord.clock(), Coord.wavy(), ...",
  },
  axes: {
    type: t.ref("CoordAxesOptions"),
    default: true,
    doc: "Draw this chart's axes: a boolean for both axes, or per-axis options keyed by axis name. It applies at this chart: a nested chart reads its own, and draws only the axes of the domains it owns. A chart that turns an axis off hides it; no chart inside it draws that axis instead. Under a coord, the keys are its coordinates' names (theta and r under Coord.polar() and Coord.clock(), lon and lat under Coord.geo(), a, b and c under Coord.ternary()) or x and y, and an object turns on each axis it leaves out. A coord's axes are drawn only when axes is given (#1110). A chart nested in a coord takes the same keys, the nearest enclosing coord's names or x and y, and the coord draws its axes along the chart's own box, ticked from the chart's data 0.",
  },
  grid: {
    type: t.ref("GridOptions"),
    default: false,
    doc: "Under a coord, draw grid lines: lines of constant coordinate at the ticks of each continuous axis, drawn through the coord so they bend with it. A boolean for both coordinates, or one per coordinate keyed by its name. A chart in linear coordinates has no grid lines yet.",
  },
  legend: {
    type: t.ref("LegendOptions"),
    doc: "This chart's legend block: false draws none, and { side, align, title } places it; { example } hangs its guides on one example of the chart's mark. The block holds the legend of each scale the chart owns that has no place in the plot: a color scale, and a length scale (the widths of a space with no origin, such as a streamgraph's thickness). What each field's legend is, or false for none, is stated in its `scales` entry (`legend`). Omitted, every legend is drawn right of the plot, top-aligned, and a length's legend only along a dimension whose axes the chart draws: it stands in for that dimension's axis. Turned off, the marks keep their colors and sizes and only the legends are dropped.",
  },
  padding: {
    type: t.number,
    default: 0,
    doc: "A margin in pixels between a non-linear coordinate space's drawing (a polar disc, a map) and the edge of the chart's box. Under a coordinate space `w` and `h` are the size of its plot, and its axes and labels take their own room around it, so the default is none. It has no effect on a chart in linear coordinates.",
  },
  background: {
    type: t.ref("Background"),
    doc: "The page under the chart's whole box, its axes, titles, legend and labels included: a color, a role such as Tone(\"background\"), read in the chart's own `scales`, or a pattern; or a record { fill, padding } whose padding, in pixels, grows the page and the chart's box past the chart on each side. It is a rect nested around the chart with that padding (default 0) and painted below it. Omitted, the chart has no page and what is under it shows through.",
  },
  minimize: MINIMIZE_FIELD,
  scales: {
    type: t.ref("Scales"),
    default: "shared",
    doc: 'This chart\'s scales: "shared" (every scale is the one around it), "independent" (it owns the scale of every unit its marks use), or a record with one entry per unit, keyed by the unit\'s name (a declared unit\'s name, which covers every column in it, or the name of a column in no declared unit, which is its own unit), that states the parts of the unit\'s scale it sets: { rain: { domain: "independent" } } owns the domain, { pct: { domain: [0, 100] } } owns it and states it, { species: { color: Color.palette("tableau10") } } gives the color range. { Population: { size: 60 } } draws the top of its domain 60 pixels long, in the chart that owns the domain. A part an entry leaves out is the one around it: a nested chart that states only a `color` draws its own marks in it over the domain around it, and the chart that owns the domain draws one legend entry per range its values are drawn in. A mark takes the nearest statement around it. The keys `discrete` and `continuous` give the color range of every unit that states none: `discrete` a palette for values that are not numbers, `continuous` a gradient for numbers. `discrete` never colors numbers; a column of numbers that wants a palette names itself ({ cyl: { color: Color.palette(...) } }). A unit has one domain in a scope, everything its marks occupy on any channel (a bar occupies 0 to its value, so a gradient over a field drawn as bars starts at 0). A chart that owns a unit\'s domain takes it over its own marks only, unless it states it, maps it onto the room it is given, and draws its own axis and legend for it. The render root owns every scale; nothing else does, so a glyph at a datum, a mosaic column or a chart with a `coord` shares the domain around it.',
  },
  effect: {
    type: EFFECT_TYPE,
    doc: "A filter over the whole figure, its axes, titles and legend included, drawn after layout so no box moves: an `Effect` strategy, or a list of them applied in order (`[Effect.roughen(), Effect.threshold()]`).",
  },
});

/** Named option types: the nested option objects a field points at with
 *  `t.ref(name)`, declared in the same type DSL as the construct fields. Each
 *  consumer resolves a ref through this table: `jsonSchema.ts` emits one
 *  `$def` per entry, `validate.ts` walks the value with the generic field-type
 *  interpreter, and the Python generator renames the keys of a nested dict
 *  with `pyKwarg`, the same rule as the top-level kwargs (a camelCase key
 *  such as `strokeWidth` is `stroke_width` in a Python dict).
 *
 *  A ref that is not in this table names a hand-authored envelope `$def`
 *  (LabelIR, TranslateIR, FieldAccessor, ...). */
export const OPTION_TYPES: Readonly<Record<string, FieldSpec>> = {
  AxisOptions: axisOptions,
  AxisLabelOptions: axisLabelOptions,
  CoordAxesOptions: {
    doc: "A chart's or coord layer's axes: a boolean shows or hides every axis; an object sets each axis on its own, keyed by its name (x and y, or under a coord its coordinates' names).",
    type: t.union(t.boolean, t.record(t.ref("AxisOptions"))),
  },
  GridOptions: {
    doc: "A coord's grid lines: a boolean for every coordinate, or one per coordinate keyed by its name.",
    type: t.union(t.boolean, t.record(t.boolean)),
  },
  AxesOptions: {
    doc: "Per-node axis override: a boolean shows or hides both axes; an object sets each axis on its own.",
    type: t.union(
      t.boolean,
      t.object({
        x: { type: t.ref("AxisOptions"), doc: "Options for the x axis." },
        y: { type: t.ref("AxisOptions"), doc: "Options for the y axis." },
      })
    ),
  },
  Background: {
    doc: "A chart's or a layer's `background`: a paint (a color, a role such as Tone(\"background\"), or a pattern), or the page as a record { fill, padding }.",
    type: BACKGROUND,
  },
  LegendOptions: {
    doc: "A chart's legend block: a boolean draws it or not; an object places it. Each field's legend in it is stated in the field's `scales` entry (`legend`).",
    type: t.union(
      t.boolean,
      t.object({
        side: {
          type: t.enum("right", "left", "top", "bottom"),
          doc: "The side of the chart the block is seated past. A block on the top or the bottom lays its legends and their items out in a row.",
        },
        align: {
          type: t.enum("start", "center", "end"),
          doc: "Where the block, title and example included, sits along its side: start is the top of a side column and the left of a row. Default start.",
        },
        title: {
          type: t.string,
          doc: "A line of text that heads the block, above its legends and its example.",
        },
        example: {
          type: t.union(t.literal(true), t.ref("LegendExample")),
          doc: "Hang the guides on one example of the chart's own mark instead of listing them: one of the chart's marks drawn again, at the plot's scales, with each field's guide seated on the part of the mark the field drives. A length gets a bracket along its part with the guide's title and the value read; an area gets the value read beside it and its title above the example; a paint gets its swatches or ramp. Beside the plot the example is under the listed legends. `true` draws the chart's first mark again.",
        },
      })
    ),
  },
  LegendExample: {
    doc: "The example a legend block hangs its guides on (`legend: { example }`): the mark it is.",
    type: t.object({
      where: {
        type: t.record(t.any),
        doc: "Values that pick the mark to draw again: the first mark whose rows all hold them. Omitted, the chart's first mark. None is an error.",
      },
    }),
  },

  AxisInterval: {
    doc: "One axis of a `dims` option as an interval: `size` is a size channel, `min`/`center`/`max` are position channels.",
    type: t.object({
      min: ch.pos("Start edge position."),
      center: ch.pos("Center position."),
      max: ch.pos("End edge position."),
      size: ch.size("Size along the axis."),
      embedded: {
        type: t.boolean,
        doc: "Embed this axis in the parent's space.",
      },
    }),
  },
  FieldPredicate: {
    pyClass: "FieldPredicate",
    doc: "A field predicate, as `field(name).between(lo, hi, { closed })` builds it: the field it reads and the interval it tests.",
    type: t.object({
      field: {
        type: t.string,
        required: true,
        doc: "The field whose value is tested.",
      },
      between: {
        type: t.tuple(t.number, t.number),
        required: true,
        doc: "The interval's ends, `[lo, hi]`, compared by value.",
      },
      closed: {
        type: t.enum("both", "left", "right", "none"),
        default: "both",
        doc: "Which ends of the interval are inclusive, as in polars' `is_between`.",
      },
    }),
  },
  Length: {
    pyClass: "LengthValue",
    doc: "A length, as `percent(n)` or `fr(k)` builds it: a percent of the room it is laid out in plus pixels (`percent(n).offset(px)`), or a weight of `fr` shares of its nearest scope. As a gap, `atLeast(n)` builds a loose one.",
    type: t.object({
      type: {
        type: t.literal("length"),
        required: true,
        doc: "The tag that marks a length.",
      },
      percent: {
        type: t.num({ finite: true }),
        doc: "Percent of the room the length is laid out in.",
      },
      px: {
        type: t.num({ finite: true }),
        doc: "Pixels added to the percent.",
      },
      fr: {
        type: t.num({ min: 0, finite: true }),
        doc: "Shares of the room the nearest scope divides.",
      },
      least: {
        type: t.num({ min: 0, finite: true }),
        doc: "Of a gap: the least it may be, in pixels.",
      },
      em: {
        type: t.num({ exclusiveMin: 0, finite: true }),
        doc: "A font size: this many times the base size of the Font.styles table it is written in.",
      },
    }),
  },
  FontSpec: {
    doc: "A font, field by field. A field left out is filled in from the font around it: a mark's text style, or a Font.styles table's `base`.",
    type: t.object({
      size: {
        type: t.union(
          t.num({ exclusiveMin: 0, finite: true }),
          t.ref("Length")
        ),
        doc: "The size in pixels, or em(k) in a Font.styles table: k times the table's base size. On a `text` with a `w` or an `h`, fr(k): the largest at which the text fits in them.",
      },
      family: {
        type: t.string,
        doc: 'A CSS font family, e.g. "Georgia, serif".',
      },
      weight: {
        type: t.union(t.number, t.string),
        doc: 'A CSS font weight, e.g. 600 or "bold".',
      },
      style: { type: t.string, doc: 'A CSS font style, e.g. "italic".' },
    }),
  },
  Scales: {
    doc: "A chart's or layer's scales: \"shared\" or \"independent\" for every unit, or one entry per unit, keyed by the unit's name (a declared unit's, or a plain column's), beside the kind keys `discrete` and `continuous`.",
    type: t.union(
      t.enum("shared", "independent"),
      t.record(t.ref("ScaleEntry"))
    ),
  },
  ScaleEntry: {
    doc: "The parts of one unit's scale a chart states. A part left out is the one around it.",
    type: t.object({
      domain: {
        type: t.union(
          t.literal("independent"),
          t.tuple(t.num({ finite: true }), t.num({ finite: true })),
          t.ref("ExtentDomain")
        ),
        doc: "The unit's domain, which the chart then owns, on every channel that reads the unit: \"independent\", what the chart's own marks occupy, rounded as by default (a position outward to its axis's ticks, a color not at all); a pair [low, high], exactly that interval, not rounded (a value past it is drawn past the axis end, and colored as the end); or Domain.extent(), what the chart's own marks occupy, not rounded, and Domain.extent().nice(), rounded outward. Left out, the domain around it.",
      },
      color: {
        type: t.ref("Color"),
        doc: "The unit's color range, made by a call in the Color family: Color.palette(...) or Color.gradient(...). Under `discrete` a palette, under `continuous` a gradient.",
      },
      font: {
        type: t.ref("Font"),
        doc: "The unit's font range, made by a call in the Font family: Font.styles(...), a table of named fonts for a unit of levels such as TextStyle, or Font.modular(...), a ratio for a numeric or ordered field. A Font.styles that leaves out a style, or a field of one, takes it from the Font.styles around it. A kind key takes none.",
      },
      legend: {
        // TODO(#1322): a node in the slot has no wire form yet: beside a
        // Legend member, a MarkIR branch is a second node-holding branch of
        // the same shape (descriptors.test.ts), so it is JS-only for now.
        type: t.union(t.literal(false), t.ref("Legend")),
        doc: "The unit's legend: false for none, or a member of the Legend family (Legend.swatches(), Legend.ramp(), Legend.bracket()). In JS, a node to draw in its place. Omitted, the member its scale's kind draws by default. The chart that owns the unit's scale draws it in its legend block.",
      },
      size: {
        type: t.num({ exclusiveMin: 0, finite: true }),
        doc: "How many pixels long the top of the unit's domain is drawn. It fixes the unit's pixels per unit of data in the chart that owns the unit's domain, so every mark of the unit there is drawn at that scale: a bubble whose area is the top value is that wide, and a bar of the top value is that tall. Other values keep the channel's meaning (an area stays proportional to its value). Without it, the glyphs at points are fit so the largest is 30 pixels wide, and lengths in the plot fill the room the chart is given. Only the chart that owns the domain states it, and a kind key takes none.",
      },
    }),
  },
  ExtentDomain: {
    doc: "Domain.extent(): the values a unit's marks occupy under the chart whose `scales` entry states it, on every channel. A bar occupies 0 to its value.",
    type: t.object({
      kind: {
        type: t.literal("extent"),
        required: true,
        doc: "The tag that marks an extent.",
      },
      rounded: {
        type: t.boolean,
        doc: "Set by `.nice()`: round the extent outward, to the ticks of an axis drawn over it, or to about 10 ticks. Omitted, not rounded.",
      },
    }),
  },
  Color: {
    doc: "A color scale, as the Color family makes it: a palette, which gives each value a paint, or a gradient over a numeric value.",
    type: t.union(
      t.object({
        _tag: {
          type: t.literal("palette"),
          required: true,
          doc: "The tag that marks a palette.",
        },
        values: {
          type: t.union(
            t.string,
            t.array(PALETTE_PAINT),
            t.record(PALETTE_PAINT)
          ),
          required: true,
          doc: 'A scheme name (`"tableau10"`), a list of paints cycled by index, or a map from each value to its paint. A paint is a color or a pattern.',
        },
      }),
      t.object({
        _tag: {
          type: t.literal("gradient"),
          required: true,
          doc: "The tag that marks a gradient.",
        },
        stops: {
          type: t.union(t.string, t.array(t.string)),
          required: true,
          doc: "A scheme name, or a list of color stops.",
        },
      })
    ),
  },
  ChartOptions: {
    doc: "Chart-level options: chart(data, {...}) in JS, chart(data, **options) in Python.",
    type: t.object(CHART_OPTIONS),
  },
  AxisDimsValue: {
    doc: "A `dims` entry: a bare channel value (a position) or an interval. A channel value that is an object is tagged (`field(...)`, `datum(...)`), so an untagged object is an interval.",
    type: t.union(t.channel("number", "pos"), t.ref("AxisInterval")),
  },
  // The cells a key is binned into, by the key (BINNING_KINDS). A
  // `field(x).bin(...)` partition is a Calendar kind or a Binning kind that cuts
  // one field's line: one tagged union of both families' kinds.
  Partition: {
    doc: "The cells `field(x).bin(...)` cuts a field's line into: a Calendar value (Calendar.month, Calendar.hour({ every: 6 })), Binning.step(size), Binning.thresholds(countOrEdges) or Binning.quantiles(countOrProbabilities).",
    type: t.union(
      ...kindBranches(STRATEGIES.Calendar),
      ...kindBranches(STRATEGIES.Binning, BINNING_KINDS.field)
    ),
  },
  StructBinning: {
    doc: "The cells `struct({ x, y }).bin(...)` divides the plane of its two fields into: Binning.hex({ radius }) or Binning.voronoi({ seeds }).",
    type: strategyType(STRATEGIES.Binning, BINNING_KINDS.struct),
  },
  // Each strategy family (`STRATEGIES`) is one entry, under its family name.
  ...Object.fromEntries(
    Object.entries(STRATEGIES).map(([name, family]) => [
      name,
      { doc: family.doc, type: strategyType(family), pyFamily: name },
    ])
  ),
};

/** The refs a field may name that are not `OPTION_TYPES` entries: shapes
 *  authored by hand in schema.ts / jsonSchema.ts and walked by their own
 *  validator walkers. `pyClass` names the Python class that builds a value;
 *  `tag` is the value's `type` field, which tells it apart from the other
 *  branches of a union (validate.ts); `takesList` says a value may be a
 *  list, which tells it apart from a list branch of an untagged union
 *  (`hasShapeOf`). */
export const AUTHORED_REFS: Readonly<
  Record<
    string,
    { pyClass?: string; tag?: string; holdsNodes?: true; takesList?: true }
  >
> = {
  FieldAccessor: { pyClass: "FieldAccessor", tag: "field" },
  StructAccessor: { pyClass: "StructAccessor", tag: "struct" },
  DistAccessor: { pyClass: "DistAccessor", tag: "dist" },
  ChunkKey: { pyClass: "ChunkKey", tag: "chunk" },
  DatumValue: { pyClass: "DatumValue", tag: "datum" },
  UnitValue: { pyClass: "UnitValue", tag: "unitValue" },
  LabelIR: {},
  TranslateIR: {},
  BridgeLambdaSentinel: {},
  RelateIR: {},
  // `holdsNodes`: an authored value of this type holds nodes (in JS a list
  // of nodes or refs, or a `selectAll(name)`; in Python marks such as
  // `ref(...)` or `select_all(...)`), and the IR holds their references. So
  // a check of an authored value (`checkStrategy`) and the Python generator
  // pass it through; the code that reads the nodes checks them, and the
  // serializers write each node as its IR (`Mark.to_dict` in Python).
  NodeSelectionIR: { holdsNodes: true, takesList: true },
  // One `ref(name)` or `selectAll(name)` (`resolve`'s `from`).
  SelectRefIR: { holdsNodes: true, tag: "select" },
  // A mark held as an option's value (`Pattern.repeat`'s unit): in JS and
  // Python a mark, and on the wire its IR, the form of any mark position.
  MarkIR: { pyClass: "Mark", holdsNodes: true },
};

/** The Python class for a named type, if it has one. */
export function refPyClass(name: string): string | undefined {
  return OPTION_TYPES[name]?.pyClass ?? AUTHORED_REFS[name]?.pyClass;
}

/**
 * The Python type of a field type, as the generated factory signatures
 * annotate it (`"annotation"`) and the Python docs tables print it
 * (`"doc"`). A channel takes a literal or a field name; a named type is its
 * Python class when it has one, else the type it stands for. The one
 * difference between the two uses: a strategy family is a namespace, not a
 * type, so the docs name it (`Tiling`) and an annotation spells the value it
 * makes (`dict`).
 */
export function pyType(
  f: FieldType,
  use: "annotation" | "doc" = "annotation"
): string {
  switch (f.kind) {
    case "string":
    case "enum":
      return "str";
    case "number":
      return f.integer ? "int" : "float";
    case "boolean":
      return "bool";
    case "literal":
      return `Literal[${typeof f.value === "boolean" ? (f.value ? "True" : "False") : JSON.stringify(f.value)}]`;
    case "channel":
      return f.inner === "number"
        ? "int | float | str"
        : f.inner === "boolean"
          ? "bool"
          : "str";
    case "union":
      return [...new Set(f.options.map((o) => pyType(o, use)))].join(" | ");
    case "array":
      // An array of records is a table: Python reads a dataframe too.
      if (f.items.kind === "record")
        return use === "doc" ? "list | DataFrame" : "Any";
      return "list";
    case "tuple":
      return "tuple";
    case "object":
    case "record":
      return "dict";
    case "ref": {
      const cls = refPyClass(f.name);
      if (cls !== undefined) return cls;
      const named = OPTION_TYPES[f.name];
      if (named === undefined) return "Any";
      if (use === "doc" && named.pyFamily !== undefined) return named.pyFamily;
      return pyType(named.type, use);
    }
    case "any":
      return "Any";
  }
}

// ---------------------------------------------------------------------------
// Shared field groups
// ---------------------------------------------------------------------------

/** A split operator's `by`: a field name, a `field(...)` accessor, or a
 *  `chunk(size)` key. */
const splitBy = (doc: string, required = false): FieldSpec => ({
  type: t.union(t.string, t.ref("FieldAccessor"), t.ref("ChunkKey")),
  ...(required ? { required: true } : {}),
  doc,
});

/** A `dims` option: axis name → value or interval (`AxisDims` in schema.ts).
 *  The names are `x`/`y` plus whatever the enclosing coordinate space
 *  declares, known only at render time, so the key set is open — the one named
 *  escape hatch for axis names, next to the closed x/y/w/h keys. */
const axisDims = (doc: string): FieldSpec => ({
  type: t.record(t.ref("AxisDimsValue")),
  doc,
});

/** The `FancyDims` channels (`dims.ts` XYWHDims): the closed x/y/w/h keys,
 *  which mean axis 0/1 in every coordinate space, plus the open `dims` bag
 *  keyed by axis name. Included wholesale by marks whose factory spreads a
 *  bare `...fancyDims: FancyDims<MaybeValue<number>>` (rect, ellipse, petal,
 *  text, image, tile, layer's `Layer(dims, children)` form), and by
 *  circle, which hands them to its ellipse. Marks that destructure a fixed
 *  subset (blank) declare their own fields instead of including this group. */
export const boxDims: FieldGroup = group({
  x: ch.pos("Left edge position."),
  cx: ch.pos("Center x."),
  x2: ch.pos("Right edge position."),
  w: ch.size("Width."),
  emX: { type: t.boolean, doc: "Embed x in the parent's x space." },
  y: ch.pos(
    "Start edge on y: the top edge where y reads top-down, the bottom edge where it grows upward."
  ),
  cy: ch.pos("Center y."),
  y2: ch.pos("Other y edge position."),
  h: ch.size("Height."),
  emY: { type: t.boolean, doc: "Embed y in the parent's y space." },
  dims: axisDims(
    "Box dimensions by axis name: x/y, or a name the enclosing coordinate space declares (polar theta/r, geo lon/lat). Each value is a position (like x) or an interval {min, center, max, size, embedded}."
  ),
});

/** {@link boxDims} with a `w` and `h` that take lengths too (#1176 step 6):
 *  the box of a mark or a layer that a percent or `fr` can size. */
export const lengthBoxDims: FieldGroup = group({
  ...boxDims,
  w: lengthSize("Width." + PERCENT_FR),
  h: lengthSize("Height." + PERCENT_FR),
});

/** The docs of a mark's `fill` and `stroke`, as every mark states them. */
const FILL_DOC =
  "Fill paint: a color, a field name or accessor for a color scale, or a pattern (`Pattern.lines()`). A CSS color name read from data is a category like any other, so give a literal color as a constant.";
const STROKE_DOC =
  "Stroke paint: a color, a field name or accessor for a color scale, or a pattern, as for `fill`. Defaults to `fill`.";

/** `rect`'s and `region`'s paint group. ellipse/petal/circle support a
 *  different set (ellipse and circle add fillOpacity) and declare their
 *  paint fields directly rather than including this group. */
export const paint: FieldGroup = group({
  fill: ch.paint(FILL_DOC),
  stroke: ch.paint(STROKE_DOC),
  strokeWidth: { type: t.number, default: 0, doc: "Stroke width in pixels." },
  opacity: { type: t.number, default: 1, doc: "Opacity, 0 to 1." },
});

/** The `effect` option every mark and `layer` take: the node's whole drawing
 *  is filtered as one picture (#1267). */
export const withEffect: FieldGroup = group({
  effect: {
    type: EFFECT_TYPE,
    doc: "A filter over this whole drawing, drawn after layout so no box moves: an `Effect` strategy (`Effect.shadow()`), or a list of them applied in order (`[Effect.roughen(), Effect.shadow()]`).",
  },
});

/** How a paint mixes with what is under it: the CSS `mix-blend-mode` values
 *  GoFish takes (`BLEND_MODES`). One type for every `blendMode` option. */
export const BLEND_MODE = t.enum(...BLEND_MODES);

/** The shared groups above, with the heading a docs consumer shows them under.
 *  Membership is tested by FieldSpec identity (`resolveFields` copies the same
 *  spec objects), so a docs table can split a construct's own fields from the
 *  groups it includes — see `markdown-it-gofish-ref.ts` in apps/docs. */
export const SHARED_FIELD_GROUPS: ReadonlyArray<{
  label: string;
  fields: FieldGroup;
}> = [
  { label: "Box dimensions", fields: boxDims },
  { label: "Paint", fields: paint },
];

/** `alignment` of the operators that place neither axis (`group`,
 *  `layer`): one anchor per axis, the values `Constraint.align` takes on
 *  one axis. */
const overlayAlignmentField: FieldGroup = {
  alignment: {
    type: t.object({
      x: { type: t.enum(...ALIGN_ANCHORS) },
      y: { type: t.enum(...ALIGN_ANCHORS) },
    }),
    doc: 'Aligns the children on both axes, one anchor per axis ("start" | "middle" | "end" | "baseline"), as `Constraint.align({ x, y }, children)` does in a `.relate()`. An omitted axis leaves each child at its own origin there.',
  },
};

/** The box fields `spread`, `stack` (a re-tagged `spread({glue: true})`) and
 *  `group` share. `x`/`y` place the operator's box in the parent's space:
 *  `Spread` spreads its `FancyDims` into the box, like `tile`'s. `w`/`h` are
 *  the data-driven operator extent (#4/#20, field/datum-driven cross-axis
 *  sizing). */
const operatorBoxFields: FieldGroup = group({
  x: ch.pos(
    "Left edge of this operator's box, in the parent's space (pixels). Omitted, the parent places it."
  ),
  y: ch.pos(
    "Start edge on y (top where y reads top-down, bottom where it grows upward) of this operator's box, in the parent's space (pixels). Omitted, the parent places it."
  ),
  w: lengthSize(
    "Width of this operator's box: pixels, or a field name sizing it from data." +
      PERCENT_FR
  ),
  h: lengthSize(
    "Height of this operator's box: pixels, or a field name sizing it from data." +
      PERCENT_FR
  ),
});

/** `spread`'s and `stack`'s per-entry stack-axis extent (#700 Phase 2):
 *  `size: field(<name>).normalize()` (a field accessor with a `normalize`
 *  pipeline op) is the space-filling spine (mosaic/marimekko) that replaced
 *  the old `normalize: true` layout flag. */
const spreadSizeField: FieldGroup = group({
  size: ch.size(
    "Per-entry stack-axis extent (field/datum-sized children); a field(...).normalize() accessor makes it a space-filling spine."
  ),
});

/** How far apart a chain's neighbors are: `spread`'s `spacing` and
 *  `Constraint.distribute`'s, one type. A bare amount (pixels, or a length)
 *  is `Spacing.box(amount)`. */
const SPACING_TYPE: FieldType = t.union(
  t.num({ finite: true }),
  t.ref("Length"),
  t.ref("Spacing")
);

/** The options of `enclose`, shared by its bag form and flow step
 *  (LEAF_MARKS.enclose) and its combinator form (COMBINATOR_MARKS.enclose). */
const ENCLOSE_FIELDS: FieldGroup = group({
  padding: {
    ...ch.raw(
      "number",
      "Pixels between the members and the outline: a number, or a field name or accessor read once per enclosed group (constant within the group). For a blob or fillet, the distance from each member's own outline (around a line's whole length). Around a member with no size of its own, how far inside the outline the member's shape is."
    ),
    default: 2,
  },
  shape: {
    type: t.ref("Shape"),
    doc: "The outline, made by a call in the Shape family: Shape.box({rx, ry}) draws the padded bounding box with rounded corners (the default). Shape.oval() draws the smallest-area ellipse around the padded members, rotated to follow them. Shape.fillet({radius, neck, holes}) draws the padded members with every concave corner a circular arc of `radius`, the contour of a bubble treemap. Shape.blob({convexity, connection, neck, holes, separate}) draws a smooth region: the members split into pieces by `connection`, each joined by a spanning tree of tubes and filled up to `convexity` (0 the tree, 1 the padded hull, 2 the oval). Shape.hull() is a blob with convexity 1 and neck 1 (the padded convex hull, rounded), and Shape.spine() is a blob with convexity 0 (the spanning tree of tubes alone); any option overrides the preset. Around a fresh member with no size of its own (a `tile`, a region), the outline is the space it is given: Shape.box() is that space (a `tile`'s Voronoi cell, when it is in one) and Shape.oval() the oval inscribed in it, and the member fills the outline; Shape.fillet() and Shape.blob() are an error there.",
  },
  avoiding: {
    type: t.ref("NodeSelectionIR"),
    doc: "Nodes the outline stays out of, whatever its shape: a list of nodes or refs, or a `selectAll(name)` selection. A listed node that is also a member is ignored. The outline is cut around each avoided node grown by `clearance`, never into the padded members, and a blob's or fillet's links route around them.",
  },
  clearance: {
    type: t.num({ min: 0, finite: true }),
    doc: "Pixels kept between the outline and each avoided node, and between a piece of a blob with `separate` and the other pieces' padded members and links. Default: `padding`.",
  },
  fill: ch.paint(
    "Fill paint of the outline: a color, a pattern, or a field name or accessor for a color scale (constant within the enclosed group)."
  ),
  stroke: ch.paint(
    "Stroke paint of the outline: a color, a pattern, or a field name or accessor for a color scale (constant within the enclosed group). Default a light gray."
  ),
  strokeWidth: {
    type: t.number,
    default: 1,
    doc: "Stroke width in pixels.",
  },
  strokeDasharray: {
    type: t.string,
    doc: 'Raw SVG stroke-dasharray (e.g. "4 2") for a dashed outline.',
  },
  opacity: {
    type: t.number,
    default: 1,
    doc: "Opacity of the whole outline, fill and stroke, 0 to 1.",
  },
  fillOpacity: {
    type: t.number,
    doc: "Opacity of the fill alone, 0 to 1. The stroke keeps `opacity`, so a tinted region can keep a full-strength outline.",
  },
});

// ---------------------------------------------------------------------------
// Operators (all 9) — grounded in schema.ts interfaces + validate.ts's
// per-type checks + the fluent factories in graphicalOperators/ and marks/chart.ts.
// ---------------------------------------------------------------------------

export const OPERATORS: Record<string, ConstructDescriptor> = {
  derive: operator("derive", {
    doc: "Transforms the data with a function, `derive(fn)`. A function does not serialize: the IR carries a Python bridge handle in its place.",
    fields: {
      lambdaId: {
        type: t.string,
        wireOnly: true,
        doc: "Python-bridge handle for the remote callable.",
      },
    },
  }),

  resolve: operator("resolve", {
    doc: "Dereference reference columns into the drawn nodes they name (`resolve(cols, { from, key? })`).",
    fields: {
      cols: {
        type: t.array(t.string),
        required: true,
        doc: "Local columns holding references to resolve in place.",
      },
      from: {
        type: t.ref("SelectRefIR"),
        required: true,
        doc: "The `selectAll(name)` of a prior layer whose nodes the columns are matched against, with or without a path (`selectAll(name).out`).",
      },
      key: {
        type: t.string,
        doc: "Explicit match field; defaults to the producing operator's `by`.",
      },
    },
  }),

  join: operator("join", {
    doc: "One-to-many equi-join of the incoming rows against an inlined `right` table on an `on` key.",
    fields: {
      on: {
        type: t.union(t.string, t.record(t.string)),
        required: true,
        doc: "The key the rows are matched on: a field both the incoming rows and `right` have, or one `{ left: right }` pair, the incoming rows' field and the `right` table's.",
      },
      right: {
        type: t.array(t.record(t.any)),
        required: true,
        doc: "The right-hand table, inlined as JSON rows.",
      },
    },
  }),

  filter: operator("filter", {
    doc: "Keep the rows a field predicate accepts (`filter(field(name).between(lo, hi, { closed }))`). A filter over a hand-written predicate has no wire form and serializes as an opaque `derive`.",
    fields: {
      predicate: {
        type: t.ref("FieldPredicate"),
        required: true,
        doc: "The field predicate `field(name).between(lo, hi, { closed })` builds: `{ field, between: [lo, hi], closed? }`.",
      },
    },
  }),

  spread: operator("spread", {
    doc: "Arrange children along `dir` with spacing, aligning them on the cross axis.",
    fields: {
      by: splitBy(
        "Field to partition rows by; also accepts a field(...) accessor carrying domain ops (sort/reverse/bin), or chunk(size) to group consecutive rows. Without `by`, each row is its own group."
      ),
      // IR truth: optional here even though Python's spread() requires dir —
      // matches validate.ts's optionalField("dir", ...) today.
      dir: {
        type: t.string,
        doc: "Axis to spread along: x, y, or an axis name the enclosing coordinate space declares (polar theta/r, geo lon/lat).",
      },
      spacing: {
        type: SPACING_TYPE,
        default: 8,
        doc: "How far apart neighbors are, made by a call in the Spacing family: `Spacing.box(gap)`, a gap between facing edges, or `Spacing.pitch(distance, { at })`, a fixed distance between the same point on each child. A bare amount is `Spacing.box(amount)`: pixels, `percent(n)`, n percent of the spread's room, `fr(k)`, k shares of its scope, so the gaps are flexible, or `atLeast(n)`, a loose gap of n pixels or more.",
      },
      slack: {
        type: t.ref("Slack"),
        default: "start",
        doc: "Where the room a row does not need goes, made by a call in the Slack family: Slack.start() leaves it after the last child, Slack.center() puts half on each side, Slack.end() puts it before the first child, and Slack.even() shares it among the loose gaps.",
      },
      wrap: wrapField("children"),
      alignment: {
        type: t.string,
        default: "baseline",
        doc: 'Cross-axis alignment ("start" | "middle" | "end" | "baseline").',
      },
      reverse: {
        type: t.boolean,
        default: false,
        doc: "Reverse the children's order along dir.",
      },
      glue: {
        type: t.boolean,
        default: false,
        doc: "Stack semantics: children glued, sizes sum; spacing forced to 0.",
      },
      baseline: {
        type: t.ref("Baseline"),
        doc: "Where the spread puts its own 0, the point its parent lines up, made by a call in the Baseline family: Baseline.start() (its first child's start), Baseline.end() (its last child's end), Baseline.middle() (halfway, gaps included) or Baseline.at(part, point) (a point on one child). Omitted, its 0 is its start. Baseline.wiggle() is for stack only, and an error here. It only places the spread, which draws no data axis along `dir`.",
      },
      axes: { type: t.ref("AxesOptions") },
      ...operatorBoxFields,
      ...spreadSizeField,
    },
  }),

  stack: operator("stack", {
    doc: "Add the children's data amounts along `dir`: each part starts where the one before it ends, in one data space. Every part needs a data size along `dir`; parts sized in pixels or by their content are laid out with `spread({ spacing: 0 })` instead.",
    fields: {
      by: splitBy(
        "Field to partition rows by; also accepts a field(...) accessor carrying domain ops (sort/reverse/bin), or chunk(size) to group consecutive rows. Without `by`, each row is its own group."
      ),
      dir: {
        type: t.string,
        doc: "Axis to stack along: x, y, or an axis name the enclosing coordinate space declares (polar theta/r, geo lon/lat).",
      },
      alignment: {
        type: t.string,
        default: "baseline",
        doc: 'Cross-axis alignment ("start" | "middle" | "end" | "baseline").',
      },
      reverse: {
        type: t.boolean,
        default: false,
        doc: "Reverse the children's order along dir.",
      },
      baseline: {
        type: t.ref("Baseline"),
        default: { kind: "start" },
        doc: "Where the stack puts its own 0, the point its parent lines up: Baseline.start() (the first part's tail), Baseline.end() (the last part's head), Baseline.middle() (halfway between), Baseline.wiggle() (a streamgraph's baseline) or Baseline.at(part, point) (a point on one part). With Trait.diverging() on the `by` column's unit the default is that column's midpoint, and an explicit baseline is an error.",
      },
      axes: { type: t.ref("AxesOptions") },
      ...operatorBoxFields,
      ...spreadSizeField,
    },
  }),

  group: operator("group", {
    doc: "Partition rows by `by` into one `layer` of the groups, overlaid, and aligned on both axes by `alignment`. Its box takes spread's `x`, `y`, `w` and `h`.",
    fields: {
      by: splitBy(
        "Field to group rows by; also accepts a field(...) accessor carrying domain ops (sort/reverse/bin), or chunk(size) to group consecutive rows. Without `by`, each row is its own group."
      ),
      ...overlayAlignmentField,
      ...operatorBoxFields,
    },
  }),

  scatter: operator("scatter", {
    doc: "Position each child at an explicit (x, y) point or [min, max] span in data space.",
    fields: {
      by: splitBy(
        "Field to partition rows by; also accepts a field(...) accessor carrying domain ops (sort/reverse/bin), or chunk(size) to group consecutive rows. Without `by`, each row is its own group."
      ),
      x: ch.pos("Point position, x."),
      y: ch.pos("Point position, y."),
      xMin: ch.pos("Range form: left/bottom edge, x."),
      xMax: ch.pos("Range form: right/top edge, x."),
      yMin: ch.pos("Range form: left/bottom edge, y."),
      yMax: ch.pos("Range form: right/top edge, y."),
      dims: axisDims(
        "Placement by axis name: x/y, or a name the enclosing coordinate space declares (polar theta/r, geo lon/lat). A bare value or {center} is the point, {min, max} the span. Under Coord.ternary(), a point is written in all of a, b and c, and divided by their sum."
      ),
      alignment: {
        type: t.string,
        default: "baseline",
        doc: "Cross-axis alignment for the axis without an explicit position.",
      },
      overlap: {
        type: t.ref("Overlap"),
        doc: 'How children keep clear of each other on the axis no field places, made by a call in the Overlap family. Overlap.separate({padding}) is a beeswarm: each dot moves to the free spot nearest the alignment line, so the counts set the width. Overlap.noise({randomness, smoothing, padding, seed}) spreads the dots inside an outline that follows how many dots share each part of the data axis: each dot adds a small bell-shaped bump, and the outline is the sum of the bumps. randomness is "blue" (default), "quasi" or "uniform". smoothing is the bandwidth of each bell in data units, 0 or more (default 0: no smoothing beyond the size of the dots), Infinity for a flat band, or "silverman" to compute it from the data. Overlap.sina() is noise with smoothing "silverman" (a violin outline), and Overlap.jitter() is noise with randomness "uniform" and smoothing Infinity (classic jitter); both make kind "noise". Both kinds grow from the `alignment` line: "middle" both ways, "start"/"baseline" to the positive side, "end" to the negative side. Omit it and every child sits on the line. Strategies move only the free axis. Linear coordinate spaces only.',
      },
      axes: { type: t.ref("AxesOptions") },
      w: ch.size(
        "Fixed cross-axis extent, or a field name sizing this operator's own box from data."
      ),
      h: ch.size(
        "Fixed cross-axis extent, or a field name sizing this operator's own box from data."
      ),
    },
  }),

  table: operator("table", {
    doc: "Arrange cells in a `numCols`-wide grid (or a `{x, y}` keyed grid via `by`).",
    fields: {
      by: {
        type: t.object({
          x: {
            type: t.union(t.string, t.ref("FieldAccessor"), t.ref("ChunkKey")),
            required: true,
          },
          y: {
            type: t.union(t.string, t.ref("FieldAccessor"), t.ref("ChunkKey")),
            required: true,
          },
        }),
        required: true,
        doc: "The column key (x) and the row key (y), both required. Each takes what spread's `by` takes: a field name, a field(...) key (sorted, binned, a chain or product of bins, a part of a cycle), or chunk(size). A binned key's columns or rows are its cells, empty ones included. Each cell of the table holds the rows in both its column and its row.",
      },
      spacing: {
        type: t.union(
          t.number,
          t.ref("Length"),
          t.tuple(
            t.union(t.number, t.ref("Length")),
            t.union(t.number, t.ref("Length"))
          )
        ),
        default: 0,
        doc: "Cell gap: a single number for both axes, or [x, y]. Each is pixels, `percent(n)`, n percent of the table's room on its axis, or `fr(k)`, k shares of its scope.",
      },
      numCols: {
        type: t.number,
        doc: "Explicit column count (falls back to the number of distinct column keys).",
      },
    },
  }),

  log: operator("log", {
    doc: "Debug pass-through: logs each row (optionally under `prefix`) and forwards it unchanged.",
    fields: {
      prefix: { type: t.string, doc: "Console prefix string." },
    },
  }),

  // Dual-form like spread/stack/scatter/group/table — also usable as a
  // low-level combinator mark (see COMBINATOR_MARKS.tile, which reuses
  // this field list). Confirmed as a genuine `.flow()` operator by a real
  // Python story (atom/titanic-unit-dots), which is why it's here despite
  // the design doc's audit assuming it was combinator-only — see the note
  // on `OPERATOR_TYPES` in schema.ts.
  tile: operator("tile", {
    doc: "d3-hierarchy treemap layout over the flow's rows, fare/weight-proportional.",
    fields: {
      // Both forms take the same `TileProps`, which spreads `FancyDims` —
      // `TileNode` runs the whole bag through `elaborateDims`, so the box's
      // position (`x`/`y`) and size (`w`/`h`) are both real options. Only
      // `w`/`h` carry channel annotations (`createOperator`'s `channels`), so
      // those two resolve data-driven values; `x`/`y` pass through as literals.
      // `dims` names the same box by axis name and is written onto it by the
      // resolveAliases pass (`deferAxisDims`); each slot infers as its
      // top-level counterpart.
      x: ch.pos(
        "Left edge of the box the operator tiles into, in the parent's space (pixels). Omitted, the parent places it."
      ),
      y: ch.pos(
        "Start edge on y (top where y reads top-down, bottom where it grows upward) of the box the operator tiles into, in the parent's space (pixels). Omitted, the parent places it."
      ),
      w: lengthSize(
        "Width of the box the operator tiles into; a number is pixels, a data-driven value scales through the layout. Omitted, the operator fills the slot its parent allots." +
          PERCENT_FR
      ),
      h: lengthSize(
        "Height of the box the operator tiles into; a number is pixels, a data-driven value scales through the layout. Omitted, the operator fills the slot its parent allots." +
          PERCENT_FR
      ),
      dims: axisDims(
        "The box the operator tiles into, by axis name: x/y, or a name the enclosing coordinate space declares (polar theta/r, geo lon/lat). Each value is a position (like x) or an interval {min, center, max, size, embedded}."
      ),
      by: splitBy(
        "Field to partition rows by (like spread/group); also accepts a field(...) accessor carrying domain ops (sort/reverse/bin/dropNulls), or chunk(size) to group consecutive rows. Without `by`, each row is its own group."
      ),
      spacing: {
        type: t.number,
        default: 0,
        doc: "Gap between sibling tiles, in pixels.",
      },
      padding: {
        type: t.number,
        default: 0,
        doc: "Inset around the outer edge of the tiled box, in pixels.",
      },
      round: {
        type: t.boolean,
        default: true,
        doc: "Round pixel positions and sizes. Applies to the rectangular tilings; Tiling.voronoi cells are not rounded.",
      },
      tiling: {
        type: t.ref("Tiling"),
        default: { kind: "squarify" },
        doc: "The tiling strategy, made by a call in the Tiling family: Tiling.squarify({ ratio? }), Tiling.slice(), Tiling.dice(), Tiling.binary(), or Tiling.voronoi({ seed? }). The first four are d3-hierarchy's tiling methods and need a rectangular region: inside a Voronoi cell or an oval they are an error. Tiling.voronoi tiles any convex region, so it can sit inside a Voronoi cell.",
      },
      sort: {
        type: t.enum("asc", "desc", "none"),
        default: "desc",
        doc: "Sort leaves by weight before layout.",
      },
      size: ch.size(
        "Per-leaf weight driving tile area (entry-flagged per split entry); a field name aggregates (sums by default) per group."
      ),
    },
  }),

  pack: operator("pack", {
    doc: "Circle packing: place the flow's groups (or rows) so their enclosing circles touch without overlapping, with d3's front-chain algorithm. Children keep their pixel size; the pack does not fit itself to the available space yet (#967).",
    fields: {
      by: splitBy(
        "Field to partition rows by (like spread/scatter); also accepts a field(...) accessor carrying domain ops (sort/reverse/bin/dropNulls), or chunk(size) to group consecutive rows. Without `by`, each row is its own group."
      ),
      spacing: {
        type: t.num({ min: 0, finite: true }),
        default: 0,
        doc: "Gap between sibling circles, in pixels: each child's enclosing circle is packed as if its radius were `spacing / 2` larger.",
      },
    },
  }),

  partition: operator("partition", {
    doc: "Divide the space into the cells of a binned key, and give each group its cell. Each cell sits at its true place on one continuous scale, so a cell's width follows its width in data, and an empty cell keeps its place. A mark with no size of its own fills its cell, and a mark with a size of its own is centered in it.",
    fields: {
      by: {
        type: t.union(
          t.string,
          t.ref("FieldAccessor"),
          t.ref("StructAccessor"),
          t.ref("DistAccessor")
        ),
        required: true,
        doc: "A key that has a region: a binned field whose cells lie on the line, whose cells divide the axis `dir`: field(x).bin(p) with p Binning.step(size), Binning.thresholds(countOrEdges), Binning.quantiles(countOrProbabilities), or a Calendar level that is a part of nothing (Calendar.year, Calendar.week); a product that starts with one, field(x).bin([Calendar.year, Calendar.month]); or a chain that starts with one, field(x).bin(Calendar.year).bin(Calendar.month); or the name of a column typed Cell(p) (typed), which is already binned by p. A part of a cycle (field(x).bin(Calendar.month), the month of the year) has no one region on the time line and is an error. Or one binned field per axis, { x: field(a).bin(p), y: field(b).bin(q) }, whose cells divide both axes into rectangles; this is the partition on x, then the partition on y, and it is written as those two partitions. Or two fields binned together, struct({ x: a, y: b }).bin(Binning.hex({ radius })) or .bin(Binning.voronoi({ seeds })), whose cells are polygons over both axes. Or a distribution binned into cells, with p Binning.step, Binning.thresholds or Binning.quantiles: d.bin(p) with d a Dist family, or field(x).bin(p) where the column holds a distribution (after derive(kde(x))). Its cells are those of p over the interval its density is drawn over, Binning.quantiles(n) at its own quantiles; each cell's group holds every row, and the distribution in it is the whole one restricted to the cell (field(x).density(), d.density()). In a cell of a field's line, a ribbon or line through the rows over the field is the whole group's restricted to the cell too, so the cells of one curve meet. A field that is neither binned nor typed Cell(p), or a struct with no bin, has no region and is an error.",
      },
      dir: {
        type: t.string,
        doc: "Axis to divide: x, y, or an axis name the enclosing coordinate space declares (polar theta/r). Required with a single key, and not allowed with a key per axis.",
      },
      alignment: {
        type: t.string,
        default: "baseline",
        doc: 'Alignment of the children on the other axis ("start" | "middle" | "end" | "baseline"). Applies only where nothing gives the children a cell on that axis: inside a cell of another partition, each child is placed in that cell. Not allowed with a key per axis.',
      },
      axes: { type: t.ref("AxesOptions") },
    },
  }),
};

// ---------------------------------------------------------------------------
// Leaf marks — enumerated channels, grounded in shapes/*.tsx + the mark-fn
// bridge + chart.ts's circle/blank/line/ribbon factories.
// ---------------------------------------------------------------------------

/** `blendMode` on `union`, `intersect` and `atop`: how kept paint mixes
 *  where two operands overlap. */
const COMPOSITE_BLEND: FieldSpec = {
  type: BLEND_MODE,
  default: "normal",
  doc: "How a later operand's paint mixes with an earlier one's where they overlap (CSS `mix-blend-mode`). Unused when the result has a `fill` or `stroke`.",
};

/** The paint of a compositing operator's result: given a `fill` or a
 *  `stroke`, the result is one new shape in it. */
const COMPOSITE_PAINT = {
  fill: ch.paint(
    "Fill paint of the result: a color, a pattern, or a field name or accessor for a color scale. Given, the result is one new shape in this paint, and the operands give shape only. Default none when `stroke` is given."
  ),
  stroke: ch.paint(
    "Stroke paint of the result's outline: a color, a pattern, or a field name or accessor for a color scale. Default none. It needs an exact outline, which only `intersect` has: both operands must trace their shape in opaque paint (a rect, ellipse, polygon, ribbon, area or region, or a ref to one; not an image, a text or a group), and at least one of them must be convex. Otherwise it is an error."
  ),
  strokeWidth: {
    type: t.number,
    default: 1,
    doc: "Stroke width in pixels. Without `stroke` it draws nothing.",
  },
  opacity: {
    type: t.number,
    default: 1,
    doc: "Opacity of the whole result, 0 to 1.",
  },
} satisfies FieldGroup;

export const LEAF_MARKS: Record<string, ConstructDescriptor> = {
  rect: leafMark("rect", {
    doc: "A rectangle. Box geometry via the shared dims channels.",
    include: [lengthBoxDims, paint, withEffect],
    fields: {
      key: { type: t.string, doc: "Internal per-node key override." },
      rx: {
        type: t.number,
        doc: "Corner radius, x. Default: `ry`, or 0 when neither is given.",
      },
      ry: {
        type: t.number,
        doc: "Corner radius, y. Default: `rx`, or 0 when neither is given.",
      },
      aspectRatio: ASPECT_RATIO_FIELD,
      inset: {
        type: t.union(t.number, t.ref("Length")),
        default: 0,
        doc: "Pixels drawn in from each side of the space the rect fills, on an axis where it has no size or span of its own (a bar's width in a spread or a partition cell), so neighbors are drawn apart. A side the rect sizes itself, such as a bar's data height, is never inset. It changes only what is drawn: the rect's box stays the space it was given. Also `percent(n)`, n percent of that space on each axis: `percent(10)` draws a bar at 80% of its band. The percent and any pixels added to it are each 0 or more.",
      },
      // A fluent-factory-wide dev flag (`FACTORY_ONLY_KEYS` in
      // marks/createOperator.ts strips `by`/`debug` before layout, generically
      // — not a rect-only feature). Documented per-mark (matching `blank`'s
      // existing note) rather than as a base field since only the
      // console.log-on-construction marks (rect/circle/ellipse/petal/blank)
      // wire it through today. Found while grounding the Python generator:
      // the hand-written Python wrapper already exposes it on all four.
      debug: {
        type: t.boolean,
        doc: "Dev-only flag: logs this mark's key and datum to the console as it is built. It changes nothing about what is drawn.",
      },
    },
  }),

  circle: leafMark("circle", {
    doc: "A circle: an ellipse locked to a 1:1 aspect ratio, with the same box dimensions. Its size is set by at most one of r, area, w, or h and applies to both axes; with none, the circle fills the space it is given.",
    include: [boxDims, withEffect],
    fields: {
      r: ch.size(
        "Radius. The diameter is 2r for a number (pixels), a field name, or an accessor alike. Pass at most one of r, area, w, and h."
      ),
      area: ch.area(
        "Area. A number is square pixels. A field name or an accessor is data, summed over the mark's rows, and the circle's area is proportional to it, so its radius grows with the square root. Pass at most one of r, area, w, and h."
      ),
      fill: ch.paint(FILL_DOC),
      stroke: ch.paint(STROKE_DOC),
      strokeWidth: {
        type: t.number,
        default: 0,
        doc: "Stroke width in pixels.",
      },
      opacity: {
        ...ch.raw(
          "number",
          "Opacity, 0 to 1, applied to fill and stroke: a number, a field name, or a per-datum accessor (in JS also a `live(...)` value, which does not cross the wire)."
        ),
        default: 1,
      },
      fillOpacity: {
        type: t.number,
        doc: "Opacity of the fill alone, 0 to 1. The stroke keeps `opacity`.",
      },
      debug: {
        type: t.boolean,
        doc: "Dev-only flag: logs this mark's key and datum to the console as it is built. It changes nothing about what is drawn.",
      },
    },
  }),

  ellipse: leafMark("ellipse", {
    doc: "An ellipse. Box geometry via the shared dims channels; paint is `paint` plus fillOpacity.",
    include: [lengthBoxDims, withEffect],
    fields: {
      fill: ch.paint(FILL_DOC),
      stroke: ch.paint(STROKE_DOC),
      strokeWidth: {
        type: t.number,
        default: 0,
        doc: "Stroke width in pixels.",
      },
      opacity: { type: t.number, default: 1, doc: "Opacity, 0 to 1." },
      fillOpacity: {
        type: t.number,
        doc: "Opacity of the fill alone, 0 to 1. The stroke keeps `opacity`.",
      },
      aspectRatio: ASPECT_RATIO_FIELD,
      debug: {
        type: t.boolean,
        doc: "Dev-only flag: logs this mark's key and datum to the console as it is built. It changes nothing about what is drawn.",
      },
    },
  }),

  petal: leafMark("petal", {
    doc: "A polar-only wedge/petal shape (Petal.tsx). Box geometry via the shared dims channels.",
    include: [boxDims, withEffect],
    fields: {
      fill: ch.paint(FILL_DOC),
      stroke: ch.paint(STROKE_DOC),
      strokeWidth: {
        type: t.number,
        default: 0,
        doc: "Stroke width in pixels.",
      },
      debug: {
        type: t.boolean,
        doc: "Dev-only flag: logs this mark's key and datum to the console as it is built. It changes nothing about what is drawn.",
      },
    },
  }),

  text: leafMark("text", {
    doc: "A text label. Box geometry via the shared dims channels positions the text anchor.",
    include: [lengthBoxDims, withEffect],
    fields: {
      key: { type: t.string, doc: "Internal per-node key override." },
      wrap: wrapField("words"),
      text: {
        type: t.channel("string", "raw"),
        required: true,
        doc: "Text content (raw channel — a literal, field name, or accessor).",
      },
      fill: {
        ...ch.paint(FILL_DOC),
        default: "black",
      },
      stroke: ch.paint(
        "Stroke paint: a color, a field name or accessor for a color scale, or a pattern, as for `fill`."
      ),
      strokeWidth: {
        type: t.number,
        default: 0,
        doc: "Stroke width in pixels.",
      },
      font: {
        type: t.union(t.channel("string", "font"), t.ref("FontSpec")),
        doc: 'The text\'s font: a text style (TextStyle("title")), a field name or accessor whose value the field\'s `font` range maps (a `scales` entry\'s Font.modular or Font.styles), or a literal font ({ size: 14, family: "Georgia, serif", weight: 600, style: "italic" }). A field the font leaves out is filled in from TextStyle("body"). Omitted, TextStyle("body"): 12 pixels, system-ui, in the default theme.',
      },
      debugBoundingBox: {
        type: t.boolean,
        default: false,
        doc: "Draw the text's bounding box, for layout debugging.",
      },
      rotate: {
        type: t.number,
        default: 0,
        doc: "Rotation in degrees, clockwise on screen, about the text anchor.",
      },
      textAnchor: {
        type: t.enum("start", "middle", "end"),
        default: "start",
        doc: "Where the text anchor — the local origin `rotate` pivots about and `x` places — sits along the string: its first character, center, or last character. `cx` places the center of the text's box whatever the anchor.",
      },
    },
  }),

  image: leafMark("image", {
    doc: "An embedded raster/SVG image. Box geometry via the shared dims channels.",
    include: [lengthBoxDims, withEffect],
    fields: {
      key: { type: t.string, doc: "Internal per-node key override." },
      href: { type: t.string, required: true, doc: "Image URL or data URI." },
      opacity: { type: t.number, doc: "Opacity, 0 to 1." },
      preserveAspectRatio: {
        type: t.string,
        default: "xMidYMid meet",
        doc: "Raw SVG preserveAspectRatio value.",
      },
      aspectRatio: ASPECT_RATIO_FIELD,
      debug: {
        type: t.boolean,
        doc: "Dev-only flag: logs this mark's key and datum to the console as it is built. It changes nothing about what is drawn.",
      },
    },
  }),

  polygon: leafMark("polygon", {
    doc: "A closed polygon defined by local-coordinate points (in the frame the polygon sits in: top-down on a plain canvas, upward inside a continuous y), given literally or read from a field. No dims channels — the bbox is computed from `points`.",
    include: [withEffect],
    fields: {
      points: {
        type: t.union(t.array(t.tuple(t.number, t.number)), t.string),
        required: true,
        doc: "Vertex list, at least 3 points — either a literal ring, or the name of a field holding one ring per row (which is how one mark draws a whole basemap).",
      },
      fill: {
        ...ch.paint(FILL_DOC),
        default: "black",
      },
      stroke: ch.paint(STROKE_DOC),
      strokeWidth: {
        type: t.number,
        default: 0,
        doc: "Stroke width in pixels.",
      },
      opacity: {
        type: t.number,
        default: 1,
        doc: "Opacity, 0 to 1, applied to both fill and stroke.",
      },
      debug: {
        type: t.boolean,
        doc: "Dev-only flag: logs this mark's key and datum to the console as it is built. It changes nothing about what is drawn.",
      },
    },
  }),

  blank: leafMark("blank", {
    doc: "An invisible sizing/positioning guide — a rect that emits no display items at all, with a restricted channel set (no x/y/cx/cy/x2/y2/theta/r — position it via a layout operator).",
    fields: {
      emX: { type: t.boolean, doc: "Embed x in the parent's x space." },
      emY: { type: t.boolean, doc: "Embed y in the parent's y space." },
      w: { ...lengthSize("Width." + PERCENT_FR), default: 0 },
      h: { ...lengthSize("Height." + PERCENT_FR), default: 0 },
      fill: ch.color(
        "Fill color. A blank never paints; `fill` only seeds the shared color scale."
      ),
      debug: {
        type: t.boolean,
        doc: "Dev-only flag: logs this mark's key and datum to the console as it is built. It changes nothing about what is drawn.",
      },
    },
  }),

  legend: leafMark("legend", {
    doc: "`legend(field, legend?)`: the legend of a color field, as a node to place by hand: the one its `scales` entry states, else the one its scale draws. The chart's own legend block does not draw it again.",
    fields: {
      field: {
        type: t.string,
        required: true,
        doc: "A key of `scales`: a declared unit's name, or the name of a column in no declared unit.",
      },
      legend: {
        type: t.ref("Legend"),
        doc: "A member of the `Legend` family. Omitted, the one the field's `scales` entry states, else `Legend.ramp()` for a gradient and `Legend.swatches()` for a palette.",
      },
    },
  }),

  region: leafMark("region", {
    doc: "Draws the cell it is in, such as a partition's cell. It has no size or position of its own: on each axis where it is in a cell, it is that cell, placed by its data through the partition's scale, and on an axis where it is in no cell, it fills the space it is given. It draws the cell's outline when the cell has one (a hexagon of Binning.hex, a cell of Binning.voronoi), and a rectangle otherwise.",
    include: [paint, withEffect],
    fields: {
      inset: {
        type: t.number,
        default: 0,
        doc: "Pixels drawn in from each side of the cell it is in, on each axis where it is in a cell. Paint only: layout still reads the whole cell. A cell thinner than twice the inset draws nothing.",
      },
      debug: {
        type: t.boolean,
        doc: "Dev-only flag: logs this mark's key and datum to the console as it is built. It changes nothing about what is drawn.",
      },
    },
  }),

  line: leafMark("line", {
    doc: "A path. Given `x` and `y`, the shape form: the mark owns its rows and draws one path per group through them, sorted by `x`. Without them, the connector form: the path between the centers of consecutive marks another flow placed, in bag form over a ref array, or pairwise `{from, to}` form over rows with two ref columns.",
    include: [withEffect],
    fields: {
      // Center mode paints `fill: "none"` on the path (connect.tsx's
      // `mode === "center" ? "none" : ...`), but `fill` is still the channel the
      // color scale reads (`paintSeed(fill, stroke)` in band.tsx) and the
      // stroke's fallback (`stroke ?? fill ?? "black"`).
      fill: ch.paint(
        "A line's path is never filled. `fill` is the channel the shared color scale reads: a field name or an accessor colors each line by group (it must be constant within the line), and it is the line color when `stroke` is omitted."
      ),
      stroke: ch.paint(
        "Line paint: a color, a pattern, or a field name or accessor for a color scale (constant within the line). Defaults to `fill`."
      ),
      strokeWidth: {
        type: t.number,
        default: 1,
        doc: "Line thickness in pixels.",
      },
      strokeDasharray: {
        type: t.string,
        doc: 'Raw SVG stroke-dasharray (e.g. "12") for a dashed line.',
      },
      opacity: { type: t.number, doc: "Opacity, 0 to 1." },
      blendMode: {
        type: BLEND_MODE,
        default: "normal",
        doc: "How connectors mix where they overlap (CSS `mix-blend-mode`).",
      },
      curve: {
        type: t.ref("Curve"),
        doc: 'Screen-space path shape, made by a call in the Curve family: Curve.linear(), Curve.step(), Curve.monotone(), Curve.smooth(), Curve.catmullRom(), Curve.bezier({bend}), Curve.orthogonal({bend, turn}), Curve.arc({direction}) or Curve.perfectArrows({bow, ...}). Curve.step(), Curve.linear(), Curve.monotone() and Curve.smooth() are read over the parameter of the run, from the least to the most smooth. Curve.step() holds every value that depends on the ordering field until the next point, then jumps: a staircase when the ordering field is an axis (a line chart over years), and straight jumps between the points when it is not (a connected scatter plot). Curve.monotone() is piecewise monotone: between two neighboring points each coordinate only rises or only falls, so the curve never goes past either point. It does not make the whole line monotone: the line still turns where the data turns, and the turn sits exactly on the data point. For a path in x and y (a connected scatter plot) this holds for x and y separately, over the ordering field. It is the same curve as d3 curveMonotoneX and Vega-Lite interpolate "monotone". Curve.smooth() rounds a peak a little past its point, but keeps a run of equal values flat. Curve.catmullRom() is a centripetal Catmull-Rom through the points on screen. It can overshoot between points, and it is not used when reading values over time (a mark moving along the run follows a data-space curve). Omitted, it is Curve.monotone() on a homogeneous continuous connection axis, else Curve.linear(). The shape form reads its curve over x, so it takes Curve.linear(), Curve.step(), Curve.monotone() or Curve.smooth(), and Curve.monotone() when omitted.',
      },
      dir: {
        type: t.enum("x", "y"),
        doc: "Connection axis. Omitted, a Curve.bezier() and a Curve.orthogonal() run along the axis the line's flow orders it on (a line over years spread on x), or else the axis its points spread over more (y on a tie), or x in a space whose axes are in different units.",
      },
      source: {
        type: t.any,
        doc: "Anchor-mode start point: a normalized [fx, fy] on the mark's bbox, or a start/middle/end keyword.",
      },
      target: { type: t.any, doc: "Anchor-mode end point; see `source`." },
      from: {
        type: t.string,
        doc: "Pairwise form: column holding the source ref.",
      },
      to: {
        type: t.string,
        doc: "Pairwise form: column holding the target ref.",
      },
      along: {
        type: t.string,
        doc: "Names a flow tier by its `by` field: that tier becomes the path tier (threading its groups in order) and every OTHER grouping tier splits. Omitted: the path tier is inferred from the flow shape. Naming a field that matches no tier, or using `along` where the mark doesn't fuse over this chart's own flow (a refs bag, or the pairwise from/to form), is an error.",
      },
      emX: {
        type: t.boolean,
        doc: "Blank-fusion anchor key: placed directly in `.mark()` position, `line(opts)` elaborates to an invisible anchor tier (a `blank()` carrying just `{w, h, emX, emY}`) plus this connector — see the `mark` construct's doc. Ignored by `line` itself.",
      },
      emY: {
        type: t.boolean,
        doc: "Blank-fusion anchor key — see `emX`. Ignored by `line` itself.",
      },
      w: {
        ...ch.size(),
        doc: "Blank-fusion anchor key — see `emX`. Ignored by `line` itself.",
      },
      h: {
        ...ch.size(),
        doc: "Blank-fusion anchor key — see `emX`. Ignored by `line` itself.",
      },
      x: ch.pos(
        "Shape form: each row's x, a numeric or time column, a field expression, or an accessor. The path runs through the rows sorted by x, read between them as `curve` says; two rows of one group at one x are an error. Needs `y`."
      ),
      y: ch.pos(
        "Shape form: each row's y, a position on the y axis. Needs `x`."
      ),
    },
  }),

  ribbon: leafMark("ribbon", {
    doc: "A filled band. Given `x` (with `h`) or `y` (with `w`), the shape form: the mark owns its rows and draws one band per group, from its baseline to `h` at each row's `x` (or to `w` at each row's `y`), sorted by it. Without them, the connector form: a band between the facing edges of consecutive marks another flow placed (sankey ribbons, bands between bars).",
    include: [withEffect],
    fields: {
      fill: ch.paint(
        "Fill paint of the band: a color, a pattern, or a field name or accessor for a color scale (constant within the band). Omitted, the band takes the color of the marks it connects."
      ),
      stroke: ch.paint(
        "Stroke paint of the band's outline: a color, a pattern, or a field name or accessor for a color scale (constant within the band)."
      ),
      strokeWidth: {
        type: t.number,
        default: 0,
        doc: "Stroke width in pixels.",
      },
      opacity: { type: t.number, doc: "Opacity, 0 to 1." },
      blendMode: {
        type: BLEND_MODE,
        default: "normal",
        doc: "How bands mix where they overlap (CSS `mix-blend-mode`).",
      },
      dir: { type: t.enum("x", "y"), doc: "Connection axis." },
      curve: {
        type: t.ref("Curve"),
        doc: 'Screen-space band-edge shape, made by a call in the Curve family: Curve.linear(), Curve.bezier(), Curve.step(), Curve.monotone(), Curve.smooth() or Curve.catmullRom(). Curve.step() steps both edges, as a stepped area does. Curve.monotone() is piecewise monotone: between two neighboring points each edge only rises or only falls, so it never goes past either point, though the band still turns where the data turns (d3 curveMonotoneX, Vega-Lite interpolate "monotone"); Curve.smooth() is a rounder reading over the same parameter, and can go a little past a point; Curve.catmullRom() is a centripetal Catmull-Rom on screen and can overshoot. Omitted, it is Curve.monotone() on a homogeneous continuous connection axis, else a Curve.bezier() band. The shape form reads its curve over x (or y), so it takes Curve.linear(), Curve.step(), Curve.monotone() or Curve.smooth(), and Curve.monotone() when omitted.',
      },
      from: { type: t.string },
      to: { type: t.string },
      along: {
        type: t.string,
        doc: "Names a flow tier by its `by` field: that tier becomes the path tier (threading its groups in order) and every OTHER grouping tier splits. Omitted: the path tier is inferred from the flow shape. Naming a field that matches no tier, or using `along` where the mark doesn't fuse over this chart's own flow (a refs bag, or the pairwise from/to form), is an error.",
      },
      emX: {
        type: t.boolean,
        doc: "Blank-fusion anchor key: placed directly in `.mark()` position, `ribbon(opts)` elaborates to an invisible anchor tier (a `blank()` carrying just `{w, h, emX, emY}`) plus this connector — see the `mark` construct's doc. Ignored by `ribbon` itself.",
      },
      emY: {
        type: t.boolean,
        doc: "Blank-fusion anchor key — see `emX`. Ignored by `ribbon` itself.",
      },
      w: {
        ...ch.size(),
        doc: "Shape form with `y`: the band's width at each row, an amount from its baseline (negative values extend the other way). Connector form: a blank-fusion anchor key (see `emX`), ignored by `ribbon` itself.",
      },
      h: {
        ...ch.size(),
        doc: "Shape form with `x`: the band's height at each row, an amount from its baseline (negative values extend below it), so a stack can place it. Connector form: a blank-fusion anchor key (see `emX`), ignored by `ribbon` itself.",
      },
      x: ch.pos(
        "Shape form: each row's x, a numeric or time column, a field expression, or an accessor. The band runs through the rows sorted by x, read between them as `curve` says; two rows of one group at one x are an error. Needs `h`."
      ),
      y: ch.pos(
        "Shape form: each row's y, for a band that runs up the y axis. Needs `w`."
      ),
      inset: {
        type: t.number,
        doc: "Shape form: pixels the band is drawn in by from each end of its parameter, so the bands in the cells of a partition are drawn apart. Its values are not drawn in: the band stays on the baseline its data gives it, as a bar's data height is never inset. It changes only what is drawn: the band's box is the same. Not allowed on the connector form.",
      },
    },
  }),

  enclose: leafMark("enclose", {
    doc: "Draw an outline around a set of nodes, under them: their padded bounding box (`Shape.box()`, the default), the smallest ellipse around them (`Shape.oval()`), the padded members with arc corners (`Shape.fillet()`), or a smooth region (`Shape.blob()`, `Shape.hull()`, `Shape.spine()`), kept out of the nodes in `avoiding`. Combinator form `enclose(opts, children)`: fresh children are laid out in the box it is handed less `padding` on each side, with their baselines at its origin, which it passes up unchanged (the outline reaches one `padding` past each edge of the members' box), and `ref(...)` children are enclosed where they already are. Bag form over a ref array (`chart(selectAll(name)).mark(enclose(opts))`), one outline per group when the flow groups the refs. Flow-step form `.flow(..., enclose(opts), ...)`: an outline around each group's subtree, laid out with it, so the operator above packs or places the outlined group and an outer `enclose` hugs this outline; in a chart's `operators`, its IR is this mark's.",
    include: [withEffect],
    fields: ENCLOSE_FIELDS,
    flowStep: true,
  }),

  "mark-fn": leafMark("mark-fn", {
    doc: "Python-bridge: a registered `(data) -> ChartBuilder` lambda, resolved via the bridge.",
    fields: {
      lambdaId: { type: t.string, required: true },
    },
  }),
};

// ---------------------------------------------------------------------------
// Combinator marks — the low-level `type([children])` form of an operator or
// a dedicated combinator-only construct. `options` on the wire is what these
// field lists describe (nested, unlike operator fields which spread flat).
// ---------------------------------------------------------------------------

/** An operator's fields without its data split, for its combinator form. */
const withoutBy = ({ by: _by, ...fields }: FieldGroup): FieldGroup => fields;

export const COMBINATOR_MARKS: Record<string, ConstructDescriptor> = {
  spread: combinatorMark("spread", {
    doc: "Low-level combinator form of `spread`. Same fields as the operator form (OPERATORS.spread) plus `key` and the full box-dims group.",
    // JS `Spread` spreads its `FancyDims` into its box and the combinator
    // passes its options straight through, so every box-dims key is real
    // here (`cx`, `emX`, `dims`, ...). The operator form's own x/y/w/h win
    // the name collision (same type, operator-specific docs).
    include: [boxDims],
    fields: {
      ...resolveFields(OPERATORS.spread),
      key: { type: t.string, doc: "Internal per-node key override." },
    },
  }),
  stack: combinatorMark("stack", {
    doc: "Low-level combinator form of `stack`. Same fields as the operator form (OPERATORS.stack) plus `key` and the full box-dims group.",
    // Same box as spread's: JS `stack` is `spread({...opts, glue: true})`.
    include: [boxDims],
    fields: {
      ...resolveFields(OPERATORS.stack),
      key: { type: t.string, doc: "Internal per-node key override." },
    },
  }),
  scatter: combinatorMark("scatter", {
    fields: resolveFields(OPERATORS.scatter),
  }),
  // `by` splits the data in the operator form only: a combinator's children
  // are already given, and its layout never reads `by`.
  group: combinatorMark("group", {
    fields: withoutBy(resolveFields(OPERATORS.group)),
  }),
  table: combinatorMark("table", {
    fields: withoutBy(resolveFields(OPERATORS.table)),
  }),

  layer: combinatorMark("layer", {
    doc: "Compose children on the same canvas at (0, 0) unless placed by constraints. Also accepts explicit box dims when given a self-scaling size.",
    include: [lengthBoxDims, withEffect],
    fields: {
      key: { type: t.string, doc: "Internal per-node key override." },
      ...overlayAlignmentField,
      minimize: MINIMIZE_FIELD,
      w: lengthSize(
        "Width of the layer's box: pixels, or a field name sizing it from data, as on spread." +
          PERCENT_FR
      ),
      h: lengthSize(
        "Height of the layer's box: pixels, or a field name sizing it from data, as on spread." +
          PERCENT_FR
      ),
      aspectRatio: ASPECT_RATIO_FIELD,
      // A real `layer` option, not a chart-only one: `layer({ coord }, children)`
      // makes the layer the `coord` transform's box (layer.tsx's
      // `options.coord !== undefined` branch), and the deserializer resolves a
      // coord config out of the combinator options (`resolveCoordOption` in
      // serialize/fromJSON.ts). `axes` and `padding` go to that space, so they
      // are options of the coord-bearing form only (a plain layer ignores them).
      coord: {
        type: t.any,
        doc: "Coordinate transform (`Coord.polar()`, `Coord.clock()`, `Coord.wavy()`, ...) the children are drawn in. Given one, the layer becomes that coordinate boundary.",
      },
      scales: {
        type: t.ref("Scales"),
        default: "shared",
        doc: "This layer's scales, as a chart's `scales`: an entry's `domain` (\"independent\", a pair [low, high], or Domain.extent()) makes the layer own that unit's domain, take it over its own children only unless it states it, map it onto its room, and draw its axis; an entry's `color` gives the unit's color range.",
      },
      axes: {
        type: t.ref("CoordAxesOptions"),
        doc: "Draw the axes of this layer's `coord`, keyed by its coordinates' names (theta and r under Coord.polar()) or x and y, or of the scales it owns (`scales`). Ignored on a layer with neither.",
      },
      grid: {
        type: t.ref("GridOptions"),
        default: false,
        doc: "Draw grid lines of this layer's `coord`: lines of constant coordinate at each continuous axis's ticks. A boolean, or one per coordinate keyed by its name. Ignored on a layer with no `coord`.",
      },
      legend: {
        type: t.ref("LegendOptions"),
        doc: "The legend block of the color scales this layer owns (`scales`), as a chart's `legend`. Ignored on a layer that owns none.",
      },
      padding: {
        type: t.number,
        default: 0,
        doc: "A margin in pixels the content of this layer's `coord` keeps from the edge of its box (a polar space's outer radius is half the shorter side less this). Ignored on a layer with no `coord`.",
      },
      background: {
        type: t.ref("Background"),
        doc: "The page under the layer's whole box, the axes and legend it draws included, as a chart's `background`: a color, a role such as Tone(\"background\"), read in the layer's own `scales`, or a pattern; or a record { fill, padding } whose padding, in pixels, grows the page and the layer's box. Omitted, the layer has no page.",
      },
      transform: {
        type: t.object({
          scale: {
            type: t.object({
              x: { type: t.number },
              y: { type: t.number },
            }),
          },
        }),
        doc: "Non-affine-foldable scale applied to the composed children.",
      },
      box: {
        type: t.boolean,
        doc: "True draws the children in pixels, not bent by an enclosing coordinate space. Inside one, the box is placed as a text is: the point its position names (its start on an axis where it has `x` or `y`, its center on an axis where it has neither) goes through the transform, and the box keeps its size and stays upright.",
      },
    },
  }),

  enclose: combinatorMark("enclose", {
    doc: "Low-level combinator form of `enclose`: the outline around the given children. Same fields as the bag form (LEAF_MARKS.enclose).",
    fields: resolveFields(LEAF_MARKS.enclose),
  }),

  attach: combinatorMark("attach", {
    doc: "Lay marks out along an edge of a mark. The first child is the mark: it is laid out alone, and makes the space. The others are laid out along its edge `at`, and change nothing about it: the result's box, space and claim are the mark's.",
    fields: {
      at: {
        type: t.enum("x-start", "x-end", "y-start", "y-end"),
        required: true,
        doc: "The edge of the first child the others are laid out along. Start and end follow the mark's axis order: on a quantity y, which counts up, `\"y-start\"` is the bottom. Each content is given a room as long as the edge, and sits on it. A data size in a content is on the mark's scale when the mark has a data size along the edge. When neither the mark nor its siblings have one, the content shares the edge's length in proportion.",
      },
      alignment: {
        type: t.enum("start", "middle", "end"),
        default: "middle",
        doc: "Where each content sits in the length of the edge: its start at the edge's start (the lower end of the mark's box), its middle at the edge's middle, or its end at the edge's end.",
      },
    },
  }),

  position: combinatorMark("position", {
    doc: "Set a single child's min-corner (x, y) in parent coordinates — an absolute-offset placement primitive, NOT center-anchored. Unlike `enclose`'s convex-hull styling, `position` draws nothing of its own; it exists for cases (e.g. the Topology story's combinator trees) that need to place one child precisely without `enclose`'s fill/stroke/hull limits.",
    fields: {
      key: { type: t.string, doc: "Internal per-node key override." },
      x: ch.pos("Min-corner x offset."),
      y: ch.pos("Min-corner y offset."),
    },
  }),

  arrow: combinatorMark("arrow", {
    doc: "A perfect-arrows box-to-box arrow between exactly two children.",
    fields: {
      bow: {
        type: t.number,
        default: 0.2,
        doc: "Baseline curvature. 0 is a straight line; higher values bow the arc further from center.",
      },
      stretch: {
        type: t.number,
        default: 0.5,
        doc: "How much the bow grows as the endpoints get closer, and shrinks as they get farther apart.",
      },
      stretchMin: {
        type: t.number,
        default: 40,
        doc: "Distance in pixels below which stretch has its full effect.",
      },
      stretchMax: {
        type: t.number,
        default: 420,
        doc: "Distance in pixels above which stretch has no effect.",
      },
      padStart: {
        type: t.number,
        default: 5,
        doc: "Gap in pixels between the source box and the start of the line.",
      },
      padEnd: {
        type: t.number,
        default: 20,
        doc: "Gap in pixels between the end of the line and the target box, leaving room for the arrowhead.",
      },
      flip: {
        type: t.boolean,
        default: false,
        doc: "Flip which side the arrow bows toward.",
      },
      straights: {
        type: t.boolean,
        default: true,
        doc: "Allow a perfectly straight line when the endpoints are axis-aligned, instead of forcing a slight bow.",
      },
      stroke: {
        type: t.string,
        default: "black",
        doc: "Color of the arrow's line and head, and of the start dot when shown.",
      },
      strokeWidth: {
        type: t.number,
        default: 3,
        doc: "Line width; also scales the arrowhead and the start dot.",
      },
      start: {
        type: t.boolean,
        default: false,
        doc: "Draw a dot at the start endpoint.",
      },
    },
  }),

  line: combinatorMark("line", { fields: resolveFields(LEAF_MARKS.line) }),
  ribbon: combinatorMark("ribbon", {
    fields: resolveFields(LEAF_MARKS.ribbon),
  }),

  tile: combinatorMark("tile", {
    doc: "Low-level combinator form of `tile` (single level). Same fields as the operator form (OPERATORS.tile) plus `key`.",
    fields: {
      ...resolveFields(OPERATORS.tile),
      key: { type: t.string, doc: "Internal per-node key override." },
    },
  }),

  pack: combinatorMark("pack", {
    doc: "Low-level combinator form of `pack`: packs the given child marks by their enclosing circles.",
    fields: resolveFields(OPERATORS.pack),
  }),

  // Region compositing (#1267): the five set operations. The wire `type` is
  // the public name. Each reads its operands and draws its result: never an
  // operand as itself.
  union: combinatorMark("union", {
    doc: "Draw the union of the regions: A ∪ B ∪ .... With no `fill` or `stroke`, each operand draws its own paint, and where two overlap the later one is drawn over the earlier with `blendMode`. With either, the union is one new shape in that paint. A stroke is an error for now: the result has no exact outline yet (#1201).",
    fields: {
      blendMode: COMPOSITE_BLEND,
      ...COMPOSITE_PAINT,
    },
  }),
  intersect: combinatorMark("intersect", {
    doc: "Draw only where every region overlaps: A ∩ B ∩ .... With no `fill` or `stroke`, each operand draws its own paint inside the overlap, the later over the earlier with `blendMode`; a hidden operand gives its shape and no paint, so it clips the others. With either, the overlap is one new shape in that paint: an exact path when both operands trace their outlines in opaque paint and one of them is convex, else a fill of the overlapping ink, while a stroke is then an error.",
    fields: {
      blendMode: COMPOSITE_BLEND,
      ...COMPOSITE_PAINT,
    },
  }),
  exclude: combinatorMark("exclude", {
    doc: "Draw where exactly one of two regions is: A − B and B − A. Two operands. With no `fill` or `stroke`, each operand draws its own paint where the other is not. With either, the result is one new shape in that paint. A stroke is an error for now: the result has no exact outline yet (#1201).",
    fields: COMPOSITE_PAINT,
  }),
  subtract: combinatorMark("subtract", {
    doc: "Draw the first region with the others removed: A − B − .... With no `fill` or `stroke`, A draws its own paint where no other operand is. With either, the result is one new shape in that paint. A stroke is an error for now: the result has no exact outline yet (#1201). The result is sized to A.",
    fields: COMPOSITE_PAINT,
  }),
  atop: combinatorMark("atop", {
    doc: "Draw A, and each later operand over it, clipped to A: A, then B ∩ A, .... The later operands mix with A by `blendMode`. The result is sized to A. It takes no `fill`: it draws its operands' own paint.",
    fields: {
      blendMode: COMPOSITE_BLEND,
      opacity: COMPOSITE_PAINT.opacity,
    },
  }),
};

// ---------------------------------------------------------------------------
// Coordinate transforms — not operators/marks in the IR (they ride the chart
// `options.coord` bag), but tabled here so a later stage can emit Python
// factories for them. `kind: "coord"` keeps them out of the operator/mark
// dispatch; they don't need JSON Schema $defs yet (per the design doc).
// ---------------------------------------------------------------------------

// The field names are the camelCase wire keys; Python's Coord.polar()/clock() spell
// them in snake_case (inner_radius, ...) like every other generated kwarg (see
// `pyKwarg`). `polar` and `clock` share these fields and differ only in the
// `baselineAngle` / `direction` defaults (the angular convention).
const polarFields = (defaults: {
  baselineAngle: number;
  direction: number;
}): FieldGroup =>
  group({
    innerRadius: {
      type: t.union(t.number, t.ref("Length")),
      default: 0,
      doc: "Radius of the hole in pixels or `percent(n)` of the outer radius. A hole that leaves no room for the plot gives a layout warning.",
    },
    centralAngle: {
      type: t.number,
      default: 2 * Math.PI,
      doc: "Total angular sweep in radians.",
    },
    baselineAngle: {
      type: t.number,
      default: defaults.baselineAngle,
      doc: "The angle where the angular axis's 0 sits: radians, measured counter-clockwise from 3 o'clock. Data 0 on θ maps here for every θ range and every sweep.",
    },
    direction: {
      type: t.number,
      default: defaults.direction,
      doc: "+1 counter-clockwise, -1 clockwise (numeric ±1).",
    },
    center: {
      type: t.tuple(t.number, t.number),
      default: [0, 0],
      doc: "Screen-space center offset.",
    },
  });

export const COORDS: Record<string, ConstructDescriptor> = {
  polar: coordTransform("polar", {
    doc: "Maps (θ, r) → screen in the math convention: θ=0 at 3 o'clock, increasing counter-clockwise. θ is axis 0 (x, or the declared name theta), r is axis 1 (y, or r); `dims` and `dir` inside it may use theta/r.",
    fields: polarFields({ baselineAngle: 0, direction: 1 }),
  }),
  clock: coordTransform("clock", {
    doc: "The polar transform in the clock convention: θ=0 at 12 o'clock, increasing clockwise. It differs from `Coord.polar()` only in the `baselineAngle` and `direction` defaults.",
    fields: polarFields({ baselineAngle: Math.PI / 2, direction: -1 }),
  }),
  wavy: coordTransform("wavy", {
    doc: "A sinusoidal warp of the plane. No options.",
    fields: {},
  }),
  geo: coordTransform("geo", {
    doc: "Geographic coordinates: children lay out in degrees, longitude on x (or the declared name lon) and latitude on y (or lat), and the projection fits that window into the box with one scale factor, so the map keeps its shape.",
    positional: "projection",
    fields: {
      projection: {
        type: t.enum("equalEarth", "mercator"),
        required: true,
        doc: 'The map projection, by name: "equalEarth" or "mercator" (latitude clamped to ±85°). In JS it may also be a function [lon, lat] => [x, y], such as a d3-geo projection, or an object { project, facing, outline } for a surface seen from one side; neither can cross the wire.',
      },
      lon: {
        type: t.tuple(t.number, t.number),
        doc: "Longitude window in degrees. Omitted, the extent of the data in scope, or, for a projection with an outline, the whole globe.",
      },
      lat: {
        type: t.tuple(t.number, t.number),
        doc: "Latitude window in degrees. Omitted, the extent of the data in scope, or, for a projection with an outline, the whole globe.",
      },
    },
  }),
  along: coordTransform("along", {
    doc: "Coordinates along a path: x is length along it, from its start, and y the distance to its left (in a frame where y runs up), so a straight path from left to right is the plain chart and a clockwise circle is the clock. When x holds lengths (a bar's `w`, a stack of them), each line beside the path is measured by its own length instead, so a unit of x is as long at every distance from the path. The path is a shape the coord reads and never draws: a mark laid out in the coord's room, or a `ref` to one drawn elsewhere. Its first outline is the path. The band of the path and its width is fit into the room.",
    positional: "path",
    fields: {
      path: {
        type: t.ref("MarkIR"),
        required: true,
        doc: "The path: a mark whose first outline is an open path (a `line`) or a closed one (a rect, an ellipse, a polygon, read from its first point), or a `ref` to one.",
      },
      width: {
        type: t.num({ exclusiveMin: 0, finite: true }),
        doc: "How far y reaches across the path, in pixels: the room y's data is fit to. Omitted, the pixels the content takes on y, when it has no data there; with data on y it is required.",
      },
    },
  }),
  envelope: coordTransform("envelope", {
    doc: "Coordinates inside a closed shape: each row of the shape is the whole of x, and y runs up it by length or by the area under it. The shape is read, never drawn: a mark laid out in the coord's room, or a `ref` to one drawn elsewhere.",
    positional: "shape",
    fields: {
      shape: {
        type: t.ref("MarkIR"),
        required: true,
        doc: "The shape: a mark that draws a closed outline (a polygon, an ellipse, a rect), or a `ref` to one.",
      },
      x: {
        type: t.enum("length", "area"),
        default: "length",
        doc: 'How x measures its data. "area": equal steps of x fill equal areas, and the shape is cut into columns. Not with y "area".',
      },
      y: {
        type: t.enum("length", "area"),
        default: "length",
        doc: 'How y measures its data. "area": equal steps of y fill equal areas, as a liquid fills a glass. Not with x "area".',
      },
    },
  }),
  spiral: coordTransform("spiral", {
    doc: "An Archimedean spiral: x runs clockwise from 12 o'clock and y out from the center, each turn farther out than the one before. The spiral is fit into the room.",
    fields: {
      pitch: {
        type: t.num({ exclusiveMin: 0, finite: true }),
        doc: "How far apart the turns are, in data units of y. Omitted, the whole room y's data is fit to, so a turn sits just outside the one before.",
      },
      period: {
        type: t.num({ exclusiveMin: 0, finite: true }),
        doc: "How much of x one turn is, in data units. Omitted, all of x is one turn.",
      },
    },
  }),
  ternary: coordTransform("ternary", {
    doc: "Ternary coordinates: three shares of a whole, a at the top corner, b at the bottom left and c at the bottom right. A point is written in all three (`dims` with a, b and c) and divided by its own sum, so its shares add to 100 percent. The triangle keeps its shape. No options.",
    fields: {},
  }),
};

// ---------------------------------------------------------------------------
// Constraints: the clauses of a `.relate()` callback (`Constraint.align`, ...)
// ---------------------------------------------------------------------------

/** An axis of `Constraint.align`: one anchor or interval statistic for every
 *  operand, or one anchor per operand. */
const alignAxis = (axis: string): FieldSpec => ({
  type: t.union(
    t.enum(...ALIGN_ANCHORS, "span", "size"),
    t.array(t.enum(...ALIGN_ANCHORS))
  ),
  doc: `How the refs line up on ${axis}: an anchor ("start", "middle", "end", "baseline") shared by every ref, "span" (the target takes the source's position and size) or "size" (its size only), or a list of anchors, one per ref. Omitted, ${axis} is left as it is.`,
});

/** A coordinate of `Constraint.position`: a pixel or a `datum(v)`. */
const POSITION_POINT: FieldType = t.union(t.number, t.ref("DatumValue"));

/** An axis of `Constraint.position`: a point, or an interval `[lo, hi]`
 *  of two points. */
const positionAxis = (axis: string): FieldSpec => ({
  type: t.union(POSITION_POINT, t.tuple(POSITION_POINT, POSITION_POINT)),
  doc: `A pixel or \`datum(v)\` coordinate on ${axis}, or an interval \`[lo, hi]\` of them. Only a datum feeds the scale the layer infers.`,
});

/** Every constraint that crosses the wire, by its `type` tag: the clauses
 *  of a `.relate()` callback. On the wire a constraint is
 *  `{ type, options?, refs }` (`ConstraintIR` in schema.ts), so, as a
 *  combinator mark's, its fields sit under `options`. JS-only options that
 *  no producer writes to the IR (distribute's `measure`, `hasOrder`,
 *  `baseline` and `hasMidpoint`, which spread sets; position's `region`, `override` and `in`,
 *  which partition, scatter and chrome set) are not declared, so a document
 *  that holds one is rejected. */
export const CONSTRAINTS: Record<string, ConstructDescriptor> = {
  align: constraint("align", {
    doc: "Align the refs on one or both axes.",
    fields: { x: alignAxis("x"), y: alignAxis("y") },
    requireOneOf: ["x", "y"],
  }),
  distribute: constraint("distribute", {
    doc: "Lay the refs out one after another along `dir`.",
    fields: {
      dir: {
        type: t.enum("x", "y"),
        required: true,
        doc: "The axis to lay the refs out along.",
      },
      spacing: {
        type: SPACING_TYPE,
        default: 8,
        doc: "How far apart neighbors are, made by a call in the Spacing family: `Spacing.box(gap)`, a gap between facing edges, or `Spacing.pitch(distance, { at })`, a fixed distance between the same point on each ref. A bare amount is `Spacing.box(amount)`: pixels, `percent(n)` of the layer's room, or `fr(k)` shares of its scope. With `glue`, it is 0.",
      },
      order: {
        type: t.enum("forward", "reverse"),
        default: "forward",
        doc: "The order the refs are laid out in.",
      },
      glue: {
        type: t.boolean,
        default: false,
        doc: "Stack semantics: the refs are data amounts, added along `dir` in one data space, each placed where the one before it ends. Every ref needs a data size along `dir`.",
      },
    },
  }),
  position: constraint("position", {
    doc: "Place the refs at an x and/or y coordinate.",
    fields: {
      x: positionAxis("x"),
      y: positionAxis("y"),
      anchor: {
        type: t.enum(...ALIGN_ANCHORS),
        default: "middle",
        doc: 'Which point of the ref lands on a point coordinate. "baseline" is the ref\'s origin, its local 0.',
      },
    },
    requireOneOf: ["x", "y"],
  }),
  nest: constraint("nest", {
    doc: "Nest the inner ref in the outer one (`refs: [outer, inner]`) with padding on each given axis.",
    fields: {
      x: {
        type: t.number,
        doc: "Padding on x, in pixels. Omitted, x is not constrained.",
      },
      y: {
        type: t.number,
        doc: "Padding on y, in pixels. Omitted, y is not constrained.",
      },
    },
    requireOneOf: ["x", "y"],
  }),
  zAbove: constraint("zAbove", {
    doc: "The first ref paints in front of the second.",
    fields: {},
  }),
  zBelow: constraint("zBelow", {
    doc: "The first ref paints behind the second.",
    fields: {},
  }),
};

// ---------------------------------------------------------------------------
// Lookups are by (kind, type): a wire type names a construct only within its
// kind. The dual-form constructs (spread/stack/scatter/group/table/line/
// ribbon) are both an operator and a combinator mark — the `__combinator`
// flag tells them apart on the wire, as schema.ts's `CombinatorMarkIR` doc
// explains — and `position` is both a combinator mark and a constraint.
// ---------------------------------------------------------------------------

export const ALL_OPERATOR_DESCRIPTORS: readonly ConstructDescriptor[] =
  Object.values(OPERATORS);
export const ALL_LEAF_MARK_DESCRIPTORS: readonly ConstructDescriptor[] =
  Object.values(LEAF_MARKS);
export const ALL_COMBINATOR_MARK_DESCRIPTORS: readonly ConstructDescriptor[] =
  Object.values(COMBINATOR_MARKS);
export const ALL_COORD_DESCRIPTORS: readonly ConstructDescriptor[] =
  Object.values(COORDS);

/** Every descriptor table, by the kind of construct it declares. */
export const DESCRIPTOR_TABLES: Readonly<
  Record<ConstructKind, Record<string, ConstructDescriptor>>
> = {
  operator: OPERATORS,
  "leaf-mark": LEAF_MARKS,
  "combinator-mark": COMBINATOR_MARKS,
  coord: COORDS,
  constraint: CONSTRAINTS,
};

/** The descriptor tables whose constructs the docs name as a user calls
 *  them, `<Namespace>.<type>` (`Constraint.align`): their types are a
 *  namespace of their own (`position` is also a combinator mark). */
export const DESCRIPTOR_NAMESPACES: Readonly<
  Record<string, Record<string, ConstructDescriptor>>
> = { Constraint: CONSTRAINTS };

/** A dotted name's namespace and member (`"Constraint.align"`,
 *  `"Shape.blob"`); undefined unless it has exactly one dot. */
export function splitDottedName(
  name: string
): { namespace: string; member: string } | undefined {
  const parts = name.split(".");
  return parts.length === 2
    ? { namespace: parts[0], member: parts[1] }
    : undefined;
}

/** The kinds of construct whose options sit on a wire node of their own (a
 *  coord transform is itself an option, of a chart or a combinator, so its
 *  config is only ever rebuilt, never validated as a node). */
export type NodeKind = Exclude<ConstructKind, "coord">;

/** The base fields that sit in the same object as a construct's own options
 *  on the wire. An operator's and a leaf mark's options are spread onto the
 *  node itself, so every base field of its family sits beside them. A
 *  combinator mark nests its options under `options`, where only
 *  COMBINATOR_OPTIONS_BASE_FIELDS ride. A constraint nests its options under
 *  `options` too, and none ride with them. */
const OPTIONS_BASE_FIELDS: Readonly<Record<NodeKind, FieldGroup>> = {
  operator: OPERATOR_BASE_FIELDS,
  "leaf-mark": MARK_BASE_FIELDS,
  "combinator-mark": COMBINATOR_OPTIONS_BASE_FIELDS,
  constraint: {},
};

const acceptedFieldsCache = new Map<string, FieldGroup>();
const optionsRequiredCache = new Map<string, boolean>();

/** Whether the options object of a construct that nests its options under
 *  `options` (a combinator mark, a constraint) must be on the wire: when
 *  one of its fields is required, or at least one of some fields is
 *  (`requireOneOf`). Computed once per (kind, type). */
export function optionsRequired(
  kind: "combinator-mark" | "constraint",
  type: string
): boolean {
  const cacheKey = `${kind}:${type}`;
  const cached = optionsRequiredCache.get(cacheKey);
  if (cached !== undefined) return cached;
  const fields = acceptedFields(kind, type);
  const required =
    fields !== undefined &&
    (DESCRIPTOR_TABLES[kind][type].requireOneOf !== undefined ||
      Object.values(fields).some((f) => f.required));
  optionsRequiredCache.set(cacheKey, required);
  return required;
}

/** Whether `type` is a leaf mark that may stand in a chart's `operators`
 *  as a `.flow(...)` step (its descriptor's `flowStep`). */
export function isFlowStepMark(type: unknown): boolean {
  return (
    typeof type === "string" &&
    Object.hasOwn(LEAF_MARKS, type) &&
    LEAF_MARKS[type].flowStep === true
  );
}

/**
 * The fields the options object of a `kind` construct with wire type `type`
 * accepts, keyed by wire key: its descriptor's fields plus the base fields
 * that sit in the same object (see OPTIONS_BASE_FIELDS). `undefined` when the
 * table declares no such construct (there is a combinator `layer` but no
 * operator `layer`). The emitter keeps exactly these keys of a factory's
 * options; the validator checks a node against them. Computed once per
 * (kind, type).
 */
export function acceptedFields(
  kind: NodeKind,
  type: string
): FieldGroup | undefined {
  const cacheKey = `${kind}:${type}`;
  const cached = acceptedFieldsCache.get(cacheKey);
  if (cached !== undefined) return cached;
  const table = DESCRIPTOR_TABLES[kind];
  if (!Object.hasOwn(table, type)) return undefined;
  const declared = {
    ...OPTIONS_BASE_FIELDS[kind],
    ...resolveFields(table[type]),
  };
  const fields: FieldGroup = {};
  for (const [name, spec] of Object.entries(declared)) {
    fields[spec.wire ?? name] = spec;
  }
  acceptedFieldsCache.set(cacheKey, fields);
  return fields;
}

/** A named option type's declared type (`t.ref("Shape")` is the `Shape`
 *  union); undefined for any other ref. */
const deref = (type: FieldType & { kind: "ref" }): FieldType | undefined =>
  type.name in OPTION_TYPES ? OPTION_TYPES[type.name].type : undefined;

/** Whether a value of this type may hold, at some depth, a part `isLeaf`
 *  picks: it is one, or a union, array, tuple, record, object or named
 *  option type containing one. */
function carries(type: FieldType, isLeaf: (t: FieldType) => boolean): boolean {
  if (isLeaf(type)) return true;
  const sub = (t: FieldType) => carries(t, isLeaf);
  switch (type.kind) {
    case "union":
      return type.options.some(sub);
    case "array":
      return sub(type.items);
    case "tuple":
      return type.items.some(sub);
    case "record":
      return sub(type.valueType);
    case "object":
      return Object.values(type.fields).some((f) => sub(f.type));
    case "ref": {
      const named = deref(type);
      return named !== undefined && sub(named);
    }
    default:
      return false;
  }
}

const holdsNodes = (type: FieldType): boolean =>
  type.kind === "ref" && AUTHORED_REFS[type.name]?.holdsNodes === true;
const carriesNodesCache = new WeakMap<FieldType, boolean>();

/** Whether a value of this type may hold nodes at some depth: a ref whose
 *  authored value holds nodes (`holdsNodes` in `AUTHORED_REFS`), or a union,
 *  array, tuple, record, object or named option type containing one. */
export function carriesNodes(type: FieldType): boolean {
  let held = carriesNodesCache.get(type);
  if (held === undefined) {
    held = carries(type, holdsNodes);
    carriesNodesCache.set(type, held);
  }
  return held;
}

/** A branch's tag: the field that names it, and its value. An object
 *  whose required `kind` field is a string literal (a strategy) is tagged
 *  by its `kind`; a hand-authored ref with a `tag` (`field(...)`,
 *  `struct(...)`, AUTHORED_REFS) by its `type`. */
export function branchTag(
  branch: FieldType
): { key: TagKey; value: string } | null {
  if (branch.kind === "ref") {
    const tag = AUTHORED_REFS[branch.name]?.tag;
    return tag === undefined ? null : { key: "type", value: tag };
  }
  if (branch.kind !== "object") return null;
  for (const key of OBJECT_TAG_KEYS) {
    const tag = branch.fields[key];
    if (
      tag !== undefined &&
      tag.required &&
      tag.type.kind === "literal" &&
      typeof tag.type.value === "string"
    )
      return { key, value: tag.type.value };
  }
  return null;
}

/** The fields an object branch of a tagged union is tagged by: `kind`, as
 *  the strategy families are, or `_tag`, as the Color family is. */
const OBJECT_TAG_KEYS = ["kind", "_tag"] as const;

/** The field that tells a tagged union's branches apart. */
export type TagKey = (typeof OBJECT_TAG_KEYS)[number] | "type";

/** The branches of a tagged union by their tag: every branch tagged by the
 *  same field ({@link branchTag}), no two alike. Null for any other union. */
export function taggedBranches(
  options: readonly FieldType[]
): { key: TagKey; byTag: Map<string, FieldType> } | null {
  const byTag = new Map<string, FieldType>();
  let key: TagKey | undefined;
  for (const branch of options) {
    const tag = branchTag(branch);
    if (tag === null || (key !== undefined && tag.key !== key)) return null;
    if (byTag.has(tag.value)) return null;
    key = tag.key;
    byTag.set(tag.value, branch);
  }
  return key === undefined ? null : { key, byTag };
}

/**
 * `value`, read as a value of `type`, with each part whose type holds nodes
 * (a `holdsNodes` ref, such as `enclose`'s `avoiding`, or `Pattern.repeat`'s
 * unit, a `MarkIR`) replaced by `fn(part, name)`, `name` being the ref's.
 * The walk follows the declared type, not the value: object fields, array
 * and tuple items, record values, named option types, and the branch of a
 * union that the value's tag names (`taggedBranches`, the rule validation
 * uses), or else the one branch that holds nodes. A part whose type holds no nodes is returned as it is, so the
 * serializers convert node references exactly where the table says they
 * are.
 */
export function mapHeldNodes(
  type: FieldType,
  value: unknown,
  fn: (nodes: unknown, ref: string) => unknown
): unknown {
  if (value === undefined || value === null || !carriesNodes(type))
    return value;
  switch (type.kind) {
    case "ref":
      if (holdsNodes(type)) return fn(value, type.name);
      return mapHeldNodes(deref(type)!, value, fn);
    case "union": {
      const tagged = taggedBranches(type.options);
      let branch: FieldType | undefined;
      if (tagged !== null)
        branch = tagged.byTag.get(
          (value as Record<string, unknown>)[tagged.key] as string
        );
      else {
        // The one branch that holds nodes, or of several, the one whose
        // shape the value has (a palette's list or map of paints). The
        // table never declares two a shape cannot tell apart
        // (descriptors.test.ts).
        const holding = type.options.filter(carriesNodes);
        branch =
          holding.length === 1
            ? holding[0]
            : holding.find((b) => hasShapeOf(b, value));
      }
      return branch === undefined ? value : mapHeldNodes(branch, value, fn);
    }
    case "array":
      return Array.isArray(value)
        ? value.map((v) => mapHeldNodes(type.items, v, fn))
        : value;
    case "tuple":
      return Array.isArray(value)
        ? value.map((v, i) =>
            i < type.items.length ? mapHeldNodes(type.items[i], v, fn) : v
          )
        : value;
    case "record":
    case "object": {
      if (typeof value !== "object" || Array.isArray(value)) return value;
      const out: Record<string, unknown> = { ...(value as object) };
      for (const [k, v] of Object.entries(out)) {
        const sub =
          type.kind === "record" ? type.valueType : type.fields[k]?.type;
        if (sub !== undefined) out[k] = mapHeldNodes(sub, v, fn);
      }
      return out;
    }
    default:
      return value;
  }
}

/** Whether `value` has the shape a value of `type` has: a list for a list
 *  or tuple, a plain object for a record, a plain object holding every
 *  field an object requires for an object (so a strategy, which requires
 *  its `kind`, is told apart from a record of options), the shape of some
 *  option of a union, for a hand-authored ref with a `tag` a plain object
 *  whose `type` is that tag, and for any other hand-authored ref anything
 *  but a list unless its entry takes one (`AUTHORED_REFS`' `takesList`: a
 *  mark is never a list, a node selection may be). Tells apart the branches
 *  of a union that are not tagged. */
export function hasShapeOf(type: FieldType, value: unknown): boolean {
  switch (type.kind) {
    case "ref": {
      const named = deref(type);
      if (named !== undefined) return hasShapeOf(named, value);
      const authored = AUTHORED_REFS[type.name];
      if (authored?.tag !== undefined)
        return (
          isObjectNotList(value) &&
          (value as { type?: unknown }).type === authored.tag
        );
      return !Array.isArray(value) || authored?.takesList === true;
    }
    case "union":
      return type.options.some((o) => hasShapeOf(o, value));
    case "array":
    case "tuple":
      return Array.isArray(value);
    case "object":
      return (
        isObjectNotList(value) &&
        Object.entries(type.fields).every(
          ([k, f]) => f.required !== true || Object.hasOwn(value, k)
        )
      );
    case "record":
      return isObjectNotList(value);
    default:
      return false;
  }
}

/** An object that is not a list, of any prototype: looser than
 *  `isPlainObject` (`nonFinite.ts`), which takes only a plain record. */
const isObjectNotList = (value: unknown): value is object =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Whether a value of this type may hold a channel at some depth: a channel,
 *  or a union, array, tuple, record, object or named option type containing
 *  one. A mark factory's channel map (`createMark` in gofish-graphics) names
 *  exactly the fields of this kind, and the Python generator wraps exactly
 *  these fields' callables as accessors. */
export function carriesChannel(type: FieldType): boolean {
  return carries(type, (t) => t.kind === "channel");
}
