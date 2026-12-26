/**
 * Descriptor ↔ schema.ts agreement test.
 *
 * `schema.ts`'s per-operator TS interfaces (SpreadOperator, TableOperator,
 * ...) stay hand-authored rather than derived from `descriptors.ts` (see the
 * decision note in this stage's report: deriving them via mapped/conditional
 * types over the field-type DSL — resolving `t.channel`/`t.ref`/`t.union`/
 * `t.record` into real TS types while keeping the exported interface NAMES
 * stable — produced deep conditional-type gymnastics for marginal benefit at
 * only 9 operator shapes). This test is the fallback the design doc calls
 * for instead: assert, per operator, that the descriptor's field-name set
 * agrees with the authored interface's own keys (excluding the shared base
 * fields every operator carries — `type`, `translate`, `origin`, `meta`,
 * which the descriptor deliberately omits per-entry; see
 * `OPERATOR_BASE_FIELDS` in descriptors.ts). A drift in either direction
 * (a field added to one but not the other) fails this test.
 *
 * Runnable as a script: `pnpm --filter gofish-ir test`.
 */

import {
  AUTHORED_REFS,
  COMBINATOR_MARKS,
  CONSTRAINTS,
  DESCRIPTOR_TABLES,
  acceptedFields,
  LABEL_OPTIONS,
  LEAF_MARKS,
  MARK_BASE_FIELDS,
  OPERATOR_BASE_FIELDS,
  COMBINATOR_OPTIONS_BASE_FIELDS,
  OPERATORS,
  OPTION_TYPES,
  STRATEGIES,
  resolveFields,
  mapHeldNodes,
  carriesNodes,
  hasShapeOf,
  taggedBranches,
  t,
  type FieldGroup,
  type FieldType,
  isChoiceBranch,
} from "../frontend/descriptors.js";
import type {
  AxesOptions,
  AxisInterval,
  FieldPredicateIR,
  AxisOptions,
  AxisLabelOptions,
  BinningIR,
  CalendarPartitionIR,
  CurveIR,
  ShapeIR,
  PlacementIR,
  LegendIR,
  SpacingIR,
  SlackIR,
  CostIR,
  FontIR,
  PatternIR,
  ConstraintIR,
  LabelSpecIR,
  OverlapIR,
  TilingIR,
  BaselineIR,
  EffectIR,
  MergeIR,
} from "../frontend/schema.js";

declare const process: { exit(code: number): never };

let passed = 0;
let failed = 0;

function check(name: string, ok: boolean, detail?: string): void {
  if (ok) {
    passed += 1;
    console.log(`  ok  ${name}`);
  } else {
    failed += 1;
    console.error(`  FAIL ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

// `debug` is OperatorFlagsIR — a shared mixin like TranslatableIR, merged at
// walk time in validate.ts rather than living in each descriptor entry.
const BASE_FIELDS = ["type", "translate", "origin", "meta", "debug"] as const;

/**
 * The authored `schema.ts` interface's own keys, per operator, transcribed
 * by hand (once) from the interface declarations — excluding the shared
 * `BaseIRNode`/`TranslatableIR`/`OperatorFlagsIR` keys every operator
 * interface extends. This is the "known keys list" half of the agreement
 * check; the other half comes from `resolveFields(OPERATORS[type])` at
 * runtime.
 */
const SCHEMA_OPERATOR_KEYS: Record<string, readonly string[]> = {
  derive: ["lambdaId"],
  resolve: ["cols", "from", "key"],
  join: ["on", "right"],
  filter: ["predicate"],
  spread: [
    "by",
    "dir",
    "spacing",
    "slack",
    "wrap",
    "alignment",
    "reverse",
    "glue",
    "baseline",
    "axes",
    "x",
    "y",
    "w",
    "h",
    "size",
  ],
  stack: [
    "by",
    "dir",
    "alignment",
    "reverse",
    "baseline",
    "axes",
    "x",
    "y",
    "w",
    "h",
    "size",
  ],
  group: ["by", "alignment", "x", "y", "w", "h"],
  scatter: [
    "by",
    "x",
    "y",
    "xMin",
    "xMax",
    "yMin",
    "yMax",
    "dims",
    "alignment",
    "overlap",
    "axes",
    "w",
    "h",
  ],
  table: ["by", "spacing", "numCols"],
  log: ["prefix"],
  tile: [
    "x",
    "y",
    "w",
    "h",
    "dims",
    "by",
    "spacing",
    "padding",
    "round",
    "tiling",
    "sort",
    "size",
  ],
  pack: ["by", "spacing"],
  partition: ["by", "dir", "alignment", "axes"],
};

console.log("\n# Descriptor fields agree with schema.ts operator interfaces");

for (const [type, schemaKeys] of Object.entries(SCHEMA_OPERATOR_KEYS)) {
  const descriptor = OPERATORS[type];
  check(`OPERATORS["${type}"] exists`, descriptor !== undefined);
  if (!descriptor) continue;

  const descriptorKeys = Object.keys(resolveFields(descriptor)).filter(
    (k) => !(BASE_FIELDS as readonly string[]).includes(k)
  );

  const schemaSet = new Set(schemaKeys);
  const descriptorSet = new Set(descriptorKeys);

  const missingFromDescriptor = schemaKeys.filter((k) => !descriptorSet.has(k));
  const extraInDescriptor = descriptorKeys.filter((k) => !schemaSet.has(k));

  check(
    `${type}: descriptor field set === schema.ts interface keys`,
    missingFromDescriptor.length === 0 && extraInDescriptor.length === 0,
    JSON.stringify({ missingFromDescriptor, extraInDescriptor })
  );
}

// Every entry in OPERATORS should have a corresponding hand-transcribed key
// list above (catches a descriptor entry added without updating this test).
console.log("\n# Every OPERATORS entry has a schema-key list to check against");
for (const type of Object.keys(OPERATORS)) {
  check(
    `SCHEMA_OPERATOR_KEYS has an entry for "${type}"`,
    type in SCHEMA_OPERATOR_KEYS
  );
}

/**
 * The object-form keys of schema.ts's hand-written `AxisOptions` /
 * `AxesOptions` types. Typed as `Record<keyof ..., true>`, so a type checker
 * flags a key added to or removed from the TS type; the runtime check below
 * compares them with the `OPTION_TYPES` declaration.
 */
const SCHEMA_OPTION_TYPE_KEYS: Record<string, Record<string, true>> = {
  AxisOptions: {
    title: true,
    at: true,
    side: true,
    label: true,
    levels: true,
    divider: true,
  } satisfies Record<keyof Exclude<AxisOptions, boolean>, true>,
  AxisLabelOptions: {
    wrap: true,
    spacing: true,
    angle: true,
    hidden: true,
    align: true,
  } satisfies Record<keyof AxisLabelOptions, true>,
  AxesOptions: {
    x: true,
    y: true,
  } satisfies Record<keyof Exclude<AxesOptions, boolean>, true>,
  AxisInterval: {
    min: true,
    center: true,
    max: true,
    size: true,
    embedded: true,
  } satisfies Record<keyof AxisInterval, true>,
  FieldPredicate: {
    field: true,
    between: true,
    closed: true,
  } satisfies Record<keyof FieldPredicateIR, true>,
};

/** The fields of the one object branch of a named option type. */
function optionTypeObjectKeys(type: FieldType): string[] {
  if (type.kind === "object") return Object.keys(type.fields);
  if (type.kind === "union") return type.options.flatMap(optionTypeObjectKeys);
  return [];
}

console.log("\n# OPTION_TYPES agree with schema.ts option types");
for (const [name, keys] of Object.entries(SCHEMA_OPTION_TYPE_KEYS)) {
  const spec = OPTION_TYPES[name];
  check(`OPTION_TYPES["${name}"] exists`, spec !== undefined);
  if (!spec) continue;
  const schemaKeys = Object.keys(keys).sort();
  const descriptorKeys = optionTypeObjectKeys(spec.type).sort();
  check(
    `${name}: OPTION_TYPES object keys === schema.ts type keys`,
    JSON.stringify(schemaKeys) === JSON.stringify(descriptorKeys),
    JSON.stringify({ schemaKeys, descriptorKeys })
  );
}

console.log("\n# LABEL_OPTIONS agree with schema.ts LabelSpecIR");
{
  const schemaKeys = Object.keys({
    placement: true,
    avoiding: true,
    halo: true,
    background: true,
    font: true,
    color: true,
    offset: true,
    rotate: true,
  } satisfies Record<Exclude<keyof LabelSpecIR, "accessor">, true>).sort();
  const descriptorKeys = Object.keys(LABEL_OPTIONS).sort();
  check(
    "LABEL_OPTIONS keys === LabelSpecIR keys but accessor",
    JSON.stringify(schemaKeys) === JSON.stringify(descriptorKeys),
    JSON.stringify({ schemaKeys, descriptorKeys })
  );
}

/** Per kind of a strategy IR union, its param keys (all but `kind`). Typed
 *  so that a type checker flags a kind or a param added to or removed from
 *  the schema.ts type; the runtime check below compares them with
 *  `STRATEGIES`. */
type StrategyKeys<U extends { kind: string }> = {
  [K in U["kind"]]: Record<
    Exclude<keyof Extract<U, { kind: K }>, "kind">,
    true
  >;
};

const SCHEMA_STRATEGY_KEYS: Record<
  keyof typeof STRATEGIES,
  Record<string, Record<string, true>>
> = {
  Effect: {
    shadow: { x: true, y: true, blur: true, color: true },
    blur: { radius: true },
    roughen: { amount: true, scale: true, seed: true },
    grain: { amount: true, scale: true, seed: true },
    threshold: { spread: true, level: true, jitter: true },
    grayscale: { amount: true },
    luminanceToAlpha: {},
  } satisfies StrategyKeys<EffectIR>,
  Tiling: {
    squarify: { ratio: true },
    slice: {},
    dice: {},
    binary: {},
    voronoi: { seed: true },
  } satisfies StrategyKeys<TilingIR>,
  Overlap: {
    separate: { padding: true },
    noise: { randomness: true, smoothing: true, padding: true, seed: true },
  } satisfies StrategyKeys<OverlapIR>,
  Curve: {
    linear: {},
    step: {},
    monotone: {},
    smooth: {},
    catmullRom: {},
    bezier: { bend: true },
    orthogonal: { bend: true, turn: true },
    arc: { direction: true },
    perfectArrows: {
      bow: true,
      stretch: true,
      stretchMin: true,
      stretchMax: true,
      padStart: true,
      padEnd: true,
      flip: true,
      straights: true,
    },
  } satisfies StrategyKeys<CurveIR>,
  Binning: {
    step: { size: true },
    thresholds: { thresholds: true },
    quantiles: { quantiles: true },
    hex: { radius: true },
    voronoi: { seeds: true },
  } satisfies StrategyKeys<BinningIR>,
  Calendar: {
    second: { every: true },
    minute: { every: true },
    hour: { every: true },
    day: { every: true },
    weekday: { start: true },
    week: { every: true, start: true },
    month: { every: true },
    quarter: { every: true },
    year: { every: true },
  } satisfies StrategyKeys<CalendarPartitionIR>,
  Shape: {
    box: { rx: true, ry: true },
    oval: {},
    fillet: { radius: true, neck: true, holes: true },
    blob: {
      convexity: true,
      connection: true,
      neck: true,
      holes: true,
      separate: true,
    },
  } satisfies StrategyKeys<ShapeIR>,
  Legend: {
    swatches: { dir: true, title: true, mark: true },
    ramp: { dir: true, title: true },
    bracket: { title: true },
  } satisfies StrategyKeys<LegendIR>,
  Placement: {
    around: { directions: true, side: true, offset: true },
    along: { at: true, side: true, orient: true, offset: true },
    start: { offset: true },
    end: { offset: true },
    interior: {},
  } satisfies StrategyKeys<PlacementIR>,
  Baseline: {
    start: {},
    end: {},
    middle: {},
    wiggle: {},
    at: { part: true, point: true },
  } satisfies StrategyKeys<BaselineIR>,
  Spacing: {
    box: { gap: true },
    pitch: { distance: true, at: true },
  } satisfies StrategyKeys<SpacingIR>,
  Slack: {
    start: {},
    center: {},
    end: {},
    even: {},
  } satisfies StrategyKeys<SlackIR>,
  Cost: {
    overflow: {},
    overlap: {},
    shrink: {},
    rows: {},
    badness: { ideal: true },
    depth: {},
    height: {},
  } satisfies StrategyKeys<CostIR>,
  Font: {
    styles: { styles: true },
    modular: { size: true, ratio: true, min: true },
  } satisfies StrategyKeys<FontIR>,
  Pattern: {
    lines: {
      angle: true,
      gap: true,
      width: true,
      color: true,
      background: true,
      anchor: true,
    },
    cross: {
      angle: true,
      gap: true,
      width: true,
      color: true,
      background: true,
      anchor: true,
    },
    dots: { gap: true, r: true, color: true, background: true, anchor: true },
    solid: { color: true, background: true, anchor: true },
    repeat: {
      unit: true,
      spacing: true,
      angle: true,
      background: true,
      anchor: true,
    },
  } satisfies StrategyKeys<PatternIR>,
  Merge: {
    sum: {},
    max: {},
    min: {},
    first: {},
    last: {},
    constant: {},
    mean: { weight: true },
    none: { reason: true },
  } satisfies StrategyKeys<MergeIR>,
};

console.log(
  "\n# STRATEGIES agree with schema.ts EffectIR / TilingIR / OverlapIR / CurveIR / BinningIR / CalendarPartitionIR / ShapeIR / PlacementIR / BaselineIR / SpacingIR"
);
for (const [family, kinds] of Object.entries(SCHEMA_STRATEGY_KEYS)) {
  const table = STRATEGIES[family as keyof typeof STRATEGIES].kinds as Record<
    string,
    { params: Record<string, unknown> }
  >;
  check(
    `${family}: kinds === schema.ts kinds`,
    JSON.stringify(Object.keys(kinds).sort()) ===
      JSON.stringify(Object.keys(table).sort()),
    JSON.stringify({ schema: Object.keys(kinds), table: Object.keys(table) })
  );
  for (const [kind, params] of Object.entries(kinds)) {
    const declared = Object.keys(table[kind]?.params ?? {}).sort();
    check(
      `${family}.${kind}: params === schema.ts keys`,
      JSON.stringify(Object.keys(params).sort()) === JSON.stringify(declared),
      JSON.stringify({ schema: Object.keys(params), table: declared })
    );
  }
}

console.log(
  "\n# Every strategy preset makes a kind of its family, with its params"
);
for (const [family, spec] of Object.entries(STRATEGIES)) {
  const presets = ("presets" in spec ? spec.presets : {}) as Record<
    string,
    { kind: string; values: Record<string, unknown> }
  >;
  const kinds = spec.kinds as Record<
    string,
    { params: Record<string, unknown> }
  >;
  for (const [name, preset] of Object.entries(presets)) {
    check(
      `${family}.${name}: preset kind and values are declared`,
      preset.kind in kinds &&
        !(name in kinds) &&
        Object.keys(preset.values).every((k) => k in kinds[preset.kind].params)
    );
  }
}

/**
 * The naming rule for strategy families, as `apps/docs/docs/internals/
 * design/api-design.md` states it ("Strategy families are uppercase
 * namespaces", #1355). The test walks every construct's fields, the field
 * groups no construct includes, and the objects of `OPTION_TYPES`, into
 * nested objects, and allows the role-named slots in `ROLE_NAMED_SLOTS`.
 */
console.log("\n# Strategy families follow the naming rule");
// A family is never an operator's own name. A mark may share one, as
// `legend(field)`, a member of `Legend` as a node, does.
const CONSTRUCT_TABLES = { OPERATORS, COMBINATOR_MARKS };
for (const family of Object.keys(STRATEGIES)) {
  const lower = family.toLowerCase();
  for (const [table, entries] of Object.entries(CONSTRUCT_TABLES)) {
    check(
      `${family}: "${lower}" is not a key of ${table}`,
      !Object.hasOwn(entries, lower)
    );
  }
}

/** Option slots that take a family's value but name the role it plays, not
 *  the family, by their full location: the construct or option type, then
 *  the field. Only that one slot is exempt. */
const ROLE_NAMED_SLOTS: Readonly<Record<string, string>> = {
  // A list of Calendar units, one per level of the axis: its entries are
  // levels, and a `true`/`false` entry keeps or hides one.
  "OPTION_TYPES.AxisOptions.levels": "Calendar",
  // A palette's values: the paints it gives the values it meets, each a
  // color or a pattern, as `fill` takes either.
  "OPTION_TYPES.Color.values": "Pattern",
  // The page under a chart or a layer: a paint, a color or a pattern, as
  // `fill` takes either.
  "OPTION_TYPES.ChartOptions.background": "Pattern",
  "combinator-mark layer.background": "Pattern",
  // The paint of a page given as a record ({ fill, padding }).
  "OPTION_TYPES.Background.fill": "Pattern",
  // What to make small, a list of costs, the first compared first.
  "OPTION_TYPES.ChartOptions.minimize": "Cost",
  "combinator-mark layer.minimize": "Cost",
};
const roleNamedSlotsSeen = new Set<string>();

/** The branches of each family's own type (`OPTION_TYPES[family]`), one per
 *  kind, as JSON, to tell which family a branch of another type comes
 *  from. */
const FAMILY_BRANCHES = new Map(
  Object.keys(STRATEGIES).map((family) => {
    const type = OPTION_TYPES[family].type;
    const branches = type.kind === "union" ? type.options : [type];
    return [family, new Set(branches.map((b) => JSON.stringify(b)))];
  })
);

/** The families a named option type is made of, when it is a union whose
 *  every branch is a member of a family (`Partition`, the Calendar kinds and
 *  the Binning kinds of one field; `StructBinning`, the Binning kinds of the
 *  plane). Undefined for any other type. A branch that is a member of two
 *  families names both. */
function familiesBuilding(type: FieldType): string[] | undefined {
  const branches = type.kind === "union" ? type.options : [type];
  const families = branches.map((b) =>
    [...FAMILY_BRANCHES].flatMap(([family, own]) =>
      own.has(JSON.stringify(b)) ? [family] : []
    )
  );
  return families.every((f) => f.length > 0)
    ? [...new Set(families.flat())]
    : undefined;
}

/** The strategy families a field's type takes: its refs to a family, and its
 *  refs to a named option type that takes a family or is made of family
 *  members, through unions, arrays, records and tuples. A field that takes
 *  such a type takes those families, so the rule applies to its key. */
function familiesOf(type: FieldType, seen = new Set<string>()): string[] {
  switch (type.kind) {
    case "ref": {
      if (Object.hasOwn(STRATEGIES, type.name)) return [type.name];
      const named = OPTION_TYPES[type.name];
      if (named === undefined || seen.has(type.name)) return [];
      seen.add(type.name);
      return familiesBuilding(named.type) ?? familiesOf(named.type, seen);
    }
    case "union":
      // A family beside a channel is a value of that channel, as a
      // `Pattern` is a paint beside a color in `fill` and `stroke`: the
      // slot keeps the channel's name (api-design.md).
      if (type.options.some((o) => o.kind === "channel")) return [];
      return type.options.flatMap((o) => familiesOf(o, seen));
    case "array":
      return familiesOf(type.items, seen);
    case "record":
      return familiesOf(type.valueType, seen);
    case "tuple":
      return type.items.flatMap((i) => familiesOf(i, seen));
    default:
      return [];
  }
}

// The two named types made of family members, and the families they take.
// No descriptor field refs them today, so the walk below never meets them
// at a key. They are read only where a key is binned: the `partition` of the
// `bin` op of a field or struct key (`field(x).bin(p)`, `struct({ x, y
// }).bin(b)`), which validate.ts checks against `OPTION_TYPES.Partition` and
// `OPTION_TYPES.StructBinning`. Those keys are hand-authored shapes
// (`AUTHORED_REFS`), not field groups, so they are out of this walk's reach,
// and the rule does not apply to them: the strategy is the only argument of
// the `.bin` method, which takes it bare (api-design.md), and the op's wire
// key `partition` is not a key a user writes. `partition`'s `by` takes the
// key, not the strategy: it is the one splitting key every operator shares
// (api-design.md, "One key across a family"), and the binning is the argument of the key's
// own `.bin`. A field that ever refs either type is checked like any other.
check(
  "OPTION_TYPES.Partition is made of Calendar and Binning",
  JSON.stringify(familiesBuilding(OPTION_TYPES.Partition.type)) ===
    JSON.stringify(["Calendar", "Binning"])
);
check(
  "OPTION_TYPES.StructBinning is made of Binning",
  JSON.stringify(familiesBuilding(OPTION_TYPES.StructBinning.type)) ===
    JSON.stringify(["Binning"])
);

/** The object types reachable from `type` through unions, arrays, records
 *  and tuples: the field groups nested in it. */
function objectsIn(type: FieldType): Readonly<FieldGroup>[] {
  switch (type.kind) {
    case "object":
      // A choice is among option values, not an option object itself.
      return isChoiceBranch(type)
        ? objectsIn(type.fields.alternatives.type)
        : [type.fields];
    case "union":
      return type.options.flatMap(objectsIn);
    case "array":
      return objectsIn(type.items);
    case "record":
      return objectsIn(type.valueType);
    case "tuple":
      return type.items.flatMap(objectsIn);
    default:
      return [];
  }
}

function checkFamilyKeys(where: string, fields: Readonly<FieldGroup>): void {
  for (const [key, spec] of Object.entries(fields)) {
    const slot = `${where}.${key}`;
    // The key a user writes and, where it differs, the one on the wire: both
    // are the option's name.
    const names = [...new Set([key, spec.wire ?? key])];
    for (const family of new Set(familiesOf(spec.type))) {
      const roleNamed = ROLE_NAMED_SLOTS[slot] === family;
      if (roleNamed) roleNamedSlotsSeen.add(slot);
      for (const name of names) {
        check(
          roleNamed
            ? `${slot} takes ${family}, and names its role`
            : `${where}.${name} takes ${family}, so is named ${family.toLowerCase()}`,
          roleNamed || name === family.toLowerCase()
        );
      }
    }
    for (const nested of objectsIn(spec.type)) {
      checkFamilyKeys(slot, nested);
    }
  }
}

for (const [kind, entries] of Object.entries(DESCRIPTOR_TABLES)) {
  for (const [name, descriptor] of Object.entries(entries)) {
    checkFamilyKeys(`${kind} ${name}`, resolveFields(descriptor));
  }
}
// The groups `resolveFields` does not merge: the base groups `acceptedFields`
// adds per node kind, and `LABEL_OPTIONS`, which only the opaque `LabelIR`
// ref reaches. Included groups (`withEffect`, ...) are covered above.
checkFamilyKeys("LABEL_OPTIONS", LABEL_OPTIONS);
checkFamilyKeys("MARK_BASE_FIELDS", MARK_BASE_FIELDS);
checkFamilyKeys("OPERATOR_BASE_FIELDS", OPERATOR_BASE_FIELDS);
checkFamilyKeys(
  "COMBINATOR_OPTIONS_BASE_FIELDS",
  COMBINATOR_OPTIONS_BASE_FIELDS
);
for (const [name, spec] of Object.entries(OPTION_TYPES)) {
  for (const fields of objectsIn(spec.type)) {
    checkFamilyKeys(`OPTION_TYPES.${name}`, fields);
  }
}
for (const slot of Object.keys(ROLE_NAMED_SLOTS)) {
  check(
    `ROLE_NAMED_SLOTS: ${slot} is a slot that takes its family`,
    roleNamedSlotsSeen.has(slot)
  );
}

/** The options keys of `ConstraintIR`, per constraint type. Typed so that a
 *  type checker flags a type or an option added to or removed from the
 *  schema.ts union; the runtime check below compares them with
 *  `CONSTRAINTS`. */
type ConstraintOptions<T extends ConstraintIR["type"]> = NonNullable<
  Extract<ConstraintIR, { type: T }>["options"]
>;
const SCHEMA_CONSTRAINT_KEYS = {
  align: { x: true, y: true } satisfies Record<
    keyof ConstraintOptions<"align">,
    true
  >,
  distribute: {
    dir: true,
    spacing: true,
    order: true,
    glue: true,
  } satisfies Record<keyof ConstraintOptions<"distribute">, true>,
  position: { x: true, y: true, anchor: true } satisfies Record<
    keyof ConstraintOptions<"position">,
    true
  >,
  nest: { x: true, y: true } satisfies Record<
    keyof ConstraintOptions<"nest">,
    true
  >,
  zAbove: {},
  zBelow: {},
} satisfies Record<ConstraintIR["type"], Record<string, true>>;

console.log("\n# CONSTRAINTS agree with schema.ts ConstraintIR");
check(
  "CONSTRAINTS types === ConstraintIR types",
  JSON.stringify(Object.keys(CONSTRAINTS).sort()) ===
    JSON.stringify(Object.keys(SCHEMA_CONSTRAINT_KEYS).sort())
);
for (const [type, keys] of Object.entries(SCHEMA_CONSTRAINT_KEYS)) {
  const schemaKeys = Object.keys(keys).sort();
  const descriptorKeys = Object.keys(
    acceptedFields("constraint", type) ?? {}
  ).sort();
  check(
    `${type}: CONSTRAINTS fields === ConstraintIR options keys`,
    JSON.stringify(schemaKeys) === JSON.stringify(descriptorKeys),
    JSON.stringify({ schemaKeys, descriptorKeys })
  );
}
check(
  "distribute's spacing is spread's spacing type",
  CONSTRAINTS.distribute.fields.spacing.type ===
    OPERATORS.spread.fields.spacing.type
);

console.log("\n# Every descriptor table, by kind");
for (const [kind, table] of Object.entries(DESCRIPTOR_TABLES)) {
  for (const [key, d] of Object.entries(table)) {
    check(
      `${kind} ${key}: its key is its type and its kind is its table's`,
      d.type === key && d.kind === kind,
      JSON.stringify({ type: d.type, kind: d.kind })
    );
    for (const k of d.requireOneOf ?? [])
      check(
        `${kind} ${key}: requireOneOf names its field ${k}`,
        Object.hasOwn(resolveFields(d), k)
      );
    // Only the validator's nested-options walk and the generated Python
    // constraint cores read requireOneOf, so only a constraint may set it.
    if (d.requireOneOf !== undefined)
      check(
        `${kind} ${key}: only a constraint sets requireOneOf`,
        kind === "constraint"
      );
  }
}

// No untagged union in the tables has two node-holding branches that a
// value's shape cannot tell apart: `mapHeldNodes` picks by shape, so two
// alike would leave it guessing.
{
  const shapes: unknown[] = [[], {}, "x"];
  // A value of each object a type may be: one holding exactly the fields
  // that object requires, which is the least a value of it holds.
  const samples = (type: FieldType, seen: Set<string>): unknown[] => {
    switch (type.kind) {
      case "ref": {
        const tag = AUTHORED_REFS[type.name]?.tag;
        if (tag !== undefined) return [{ type: tag }];
        return type.name in OPTION_TYPES && !seen.has(type.name)
          ? samples(OPTION_TYPES[type.name].type, new Set([...seen, type.name]))
          : [];
      }
      case "union":
        return type.options.flatMap((o) => samples(o, seen));
      case "object":
        return [
          Object.fromEntries(
            Object.entries(type.fields)
              .filter(([, f]) => f.required === true)
              .map(([k]) => [k, 1])
          ),
        ];
      default:
        return [];
    }
  };
  const ambiguous: string[] = [];
  const visit = (type: FieldType, where: string, seen: Set<string>): void => {
    switch (type.kind) {
      case "ref":
        if (type.name in OPTION_TYPES && !seen.has(type.name))
          visit(
            OPTION_TYPES[type.name].type,
            type.name,
            new Set([...seen, type.name])
          );
        return;
      case "union": {
        if (taggedBranches(type.options) === null) {
          const holding = type.options.filter(carriesNodes);
          if (
            holding.length > 1 &&
            [...shapes, ...holding.flatMap((b) => samples(b, seen))].some(
              (v) => holding.filter((b) => hasShapeOf(b, v)).length > 1
            )
          )
            ambiguous.push(where);
        }
        type.options.forEach((o) => visit(o, where, seen));
        return;
      }
      case "array":
        return visit(type.items, `${where}[]`, seen);
      case "tuple":
        return type.items.forEach((i, k) => visit(i, `${where}[${k}]`, seen));
      case "record":
        return visit(type.valueType, `${where}[*]`, seen);
      case "object":
        for (const [k, f] of Object.entries(type.fields))
          visit(f.type, `${where}.${k}`, seen);
        return;
      default:
        return;
    }
  };
  // Everything `mapHeldNodes` can walk: each construct's accepted fields
  // (its own and its kind's base group), the base groups themselves, the
  // label options, and the named option types.
  const groups: [string, FieldGroup][] = [
    ["LABEL_OPTIONS", LABEL_OPTIONS],
    ["MARK_BASE_FIELDS", MARK_BASE_FIELDS],
    ["OPERATOR_BASE_FIELDS", OPERATOR_BASE_FIELDS],
    ["COMBINATOR_OPTIONS_BASE_FIELDS", COMBINATOR_OPTIONS_BASE_FIELDS],
  ];
  for (const [kind, table] of Object.entries(DESCRIPTOR_TABLES))
    for (const name of Object.keys(table))
      groups.push([
        `${kind} ${name}`,
        acceptedFields(kind as keyof typeof DESCRIPTOR_TABLES, name) ?? {},
      ]);
  for (const [where, group] of groups)
    for (const [k, f] of Object.entries(group))
      visit(f.type, `${where}.${k}`, new Set());
  for (const [name, spec] of Object.entries(OPTION_TYPES))
    visit(spec.type, `OPTION_TYPES.${name}`, new Set([name]));
  check(
    "no untagged union has two node-holding branches of one shape",
    ambiguous.length === 0,
    ambiguous.join(", ")
  );
  // The rule the loop reads: a mark is never a list, so a mark and a list
  // of marks are told apart, and two lists of marks are not.
  const mark = t.ref("MarkIR");
  check(
    "hasShapeOf: a mark ref is not a list, a list of marks is",
    !hasShapeOf(mark, []) &&
      hasShapeOf(mark, {}) &&
      hasShapeOf(t.array(mark), [])
  );
  check(
    "hasShapeOf: a node selection may be a list",
    hasShapeOf(t.ref("NodeSelectionIR"), [{ type: "ref" }])
  );
  // A branch that is a named union (`Pattern`) is picked by the shape of
  // its options: one pattern is an object, a list of them a list.
  const unit = { type: "circle" };
  const repeat = { kind: "repeat", unit };
  const patterns = t.union(t.ref("Pattern"), t.array(t.ref("Pattern")));
  const mapped = (v: unknown) =>
    JSON.stringify(mapHeldNodes(patterns, v, (n) => (n === unit ? "UNIT" : n)));
  check(
    "mapHeldNodes: one Pattern.repeat in a union of a pattern and a list maps its unit",
    mapped(repeat) === '{"kind":"repeat","unit":"UNIT"}',
    mapped(repeat)
  );
  check(
    "and a list of them maps each",
    mapped([repeat, repeat]) ===
      '[{"kind":"repeat","unit":"UNIT"},{"kind":"repeat","unit":"UNIT"}]',
    mapped([repeat, repeat])
  );
  const palette = t.union(t.array(mark), t.record(mark));
  check(
    "mapHeldNodes: a list and a map are told apart by shape",
    JSON.stringify(mapHeldNodes(palette, { a: 1 }, () => "x")) ===
      '{"a":"x"}' &&
      JSON.stringify(mapHeldNodes(palette, [1], () => "x")) === '["x"]'
  );
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) {
  process.exit(1);
}
