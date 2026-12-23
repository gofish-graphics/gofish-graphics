// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Frontend IR — /internals/frontend/serialization
// </gofish-wiki>

/**
 * Runtime validator for the GoFish frontend IR.
 *
 * Hand-rolled, dependency-free. There is one mode: an unknown field is an
 * error everywhere, on the envelope, on operators, and on marks alike.
 */

import {
  COMBINATOR_MARK_TYPES,
  DIST_FAMILIES,
  LEAF_MARK_TYPES,
  OPERATOR_TYPES,
  type ChannelValue,
  type AxisInterval,
  type CombinatorMarkIR,
  type ConstraintIR,
  type RelateClauseIR,
  isConstraintIR,
  type CutMarkIR,
  type DataIR,
  type FrontendIRDocument,
  type LabelIR,
  type LeafMarkIR,
  type MarkIR,
  type Meta,
  type OffsetMarkIR,
  type Origin,
  type RefMarkIR,
} from "./schema.js";
import {
  decodeNonFinite,
  isNonFiniteNumberIR,
  isPlainObject,
  isTaggedInfinity,
} from "./nonFinite.js";
import {
  firstFitOf,
  isChoiceBranch,
  AUTHORED_REFS,
  BINNING_KINDS,
  CONSTRAINTS,
  DESCRIPTOR_TABLES,
  optionsRequired,
  taggedBranches,
  LABEL_OPTIONS,
  OPTION_TYPES,
  acceptedFields,
  isFlowStepMark,
  type ConstructDescriptor,
  MARK_BASE_FIELDS,
  t,
  type FieldGroup,
  type FieldSpec,
  type FieldType,
  type StrategyFamilyName,
} from "./descriptors.js";

/**
 * Is `value` a number as the IR carries it: a JSON number, or the tagged
 * form of `Infinity` / `-Infinity` (see `nonFinite.ts`)? The tagged `NaN` is
 * not: a NaN where a number is expected is always a bug, so it fails loudly.
 */
function isIRNumber(value: unknown): boolean {
  return typeof value === "number" || isTaggedInfinity(value);
}

/** The error for a value that is not an IR number. */
function notANumber(value: unknown, expected = "number"): string {
  return isNonFiniteNumberIR(value)
    ? `expected ${expected}, got NaN`
    : `expected ${expected}, got ${typeNameOf(value)}`;
}

export interface ValidationError {
  /** Dotted path into the document. */
  path: string;
  message: string;
}

export type ValidationResult =
  | { valid: true }
  | { valid: false; errors: ValidationError[] };

/** Validate a document against the frontend-IR schema. */
export function validate(doc: unknown): ValidationResult {
  const ctx: Context = { errors: [] };
  walkDocument(doc, "$", ctx);
  return ctx.errors.length === 0
    ? { valid: true }
    : { valid: false, errors: ctx.errors };
}

// ---------------------------------------------------------------------------
// Walkers
// ---------------------------------------------------------------------------

interface Context {
  errors: ValidationError[];
  /** Checking an authored JS value, not IR: a ref whose authored value holds
   *  nodes (`holdsNodes` in `AUTHORED_REFS`) is passed through, since the
   *  nodes are only IR once serialized. */
  authored?: boolean;
  /** The ids of the document's tables, when the walk is of a document: a
   *  chart's `{type: "table", id}` must name one of them. */
  tables?: ReadonlySet<string>;
}

function walkDocument(node: unknown, path: string, ctx: Context): void {
  if (!isObject(node)) {
    ctx.errors.push({ path, message: "expected object" });
    return;
  }
  expectField(node, "irVersion", path, ctx, (v, p) => {
    if (v !== 0)
      ctx.errors.push({
        path: p,
        message: `irVersion must be 0, got ${JSON.stringify(v)}`,
      });
  });
  expectField(node, "ir", path, ctx, (v, p) => {
    if (v !== "gofish-frontend")
      ctx.errors.push({
        path: p,
        message: `ir must be "gofish-frontend", got ${JSON.stringify(v)}`,
      });
  });
  optionalField(node, "$schema", path, ctx, expectString);
  // Every table a chart names, at any depth, is one of the document's.
  ctx.tables = new Set(isObject(node.tables) ? Object.keys(node.tables) : []);
  // A root holds anything a mark position holds (`FrontendIR`).
  expectField(node, "root", path, ctx, walkMark);
  optionalField(node, "tables", path, ctx, walkTables);
  rejectUnknown(
    node,
    ["irVersion", "ir", "$schema", "root", "tables"],
    path,
    ctx
  );
}

/** A document's `tables`: rows (an array of objects) by table id. */
function walkTables(node: unknown, path: string, ctx: Context): void {
  if (!isObject(node)) {
    ctx.errors.push({ path, message: "tables must be an object" });
    return;
  }
  for (const [id, rows] of Object.entries(node)) {
    if (!Array.isArray(rows) || !rows.every(isObject))
      ctx.errors.push({
        path: `${path}.${id}`,
        message: "a table must be an array of row objects",
      });
  }
}

function walkChart(
  node: Record<string, unknown>,
  path: string,
  ctx: Context
): void {
  walkBaseFields(node, path, ctx);
  expectField(node, "data", path, ctx, walkData);
  optionalField(node, "operators", path, ctx, (v, p) =>
    walkArray(v, p, ctx, walkOperator)
  );
  expectField(node, "mark", path, ctx, walkMark);
  // Chart-level options (`CHART_OPTIONS`), checked like every declared
  // object: typed values, no unknown keys.
  optionalField(node, "options", path, ctx, (v, p) =>
    walkFieldType(t.choosable(t.ref("ChartOptions")), v, p, ctx)
  );
  optionalField(node, "zOrder", path, ctx, expectNumber);
  optionalField(node, "hidden", path, ctx, (v, p) =>
    walkFieldType(t.boolean, v, p, ctx)
  );
  optionalField(node, "name", path, ctx, expectNameOrToken);
  rejectUnknown(
    node,
    [
      "type",
      "data",
      "operators",
      "mark",
      "options",
      "zOrder",
      "hidden",
      "name",
      "origin",
      "meta",
    ],
    path,
    ctx
  );
}

/** A `chart(...).layer(...)` chain: at least two tiers, the first a chart,
 *  each in a mark position. */
function walkLayerChain(
  node: Record<string, unknown>,
  path: string,
  ctx: Context
): void {
  walkBaseFields(node, path, ctx);
  expectField(node, "tiers", path, ctx, (v, p) => {
    if (!Array.isArray(v) || v.length < 2) {
      ctx.errors.push({
        path: p,
        message: "a layer chain's tiers must be an array of at least two",
      });
      return;
    }
    if (!isObject(v[0]) || v[0].type !== "chart")
      ctx.errors.push({
        path: `${p}[0]`,
        message: 'a layer chain\'s first tier must be a chart (type "chart")',
      });
    walkArray(v, p, ctx, walkMark);
  });
  rejectUnknown(node, ["type", "tiers", "origin", "meta"], path, ctx);
}

/** The traits of a value's column type whose shape the IR declares
 *  ({@link TableRef}): `HasMerge`, its `merge` (one Merge for every key, or a
 *  record of them by key name), and `HasPer`, the column its `per` names. */
const VALUE_TRAIT_TYPES = {
  HasMerge: t.object({
    merge: {
      type: t.union(t.ref("Merge"), t.record(t.ref("Merge"))),
      required: true,
    },
  }),
  HasPer: t.object({ per: { type: t.string, required: true } }),
};

function walkData(node: unknown, path: string, ctx: Context): void {
  if (Array.isArray(node)) {
    // A list of `selectAll(...)`s.
    if (node.length === 0)
      ctx.errors.push({
        path,
        message: "a list of selections has at least one",
      });
    node.forEach((item, i) => walkSelectAll(item, `${path}[${i}]`, ctx));
    return;
  }
  if (!isObject(node)) {
    ctx.errors.push({ path, message: "expected object" });
    return;
  }
  switch (node.type) {
    case "table":
      expectField(node, "id", path, ctx, (v, p) => {
        expectString(v, p, ctx);
        if (typeof v === "string" && ctx.tables && !ctx.tables.has(v))
          ctx.errors.push({
            path: p,
            message: `names table ${JSON.stringify(v)}, which the document's tables do not hold`,
          });
      });
      for (const group of ["keys", "values"])
        optionalField(node, group, path, ctx, (v, p) => {
          expectObject(v, p, ctx);
          if (isObject(v))
            for (const [column, type] of Object.entries(v)) {
              expectObject(type, `${p}.${column}`, ctx);
              // A value's merges and its `per` have a shape the IR knows;
              // the rest of a column type is the JS side's to check.
              if (isObject(type))
                for (const [trait, record] of Object.entries(VALUE_TRAIT_TYPES))
                  if (type[trait] !== undefined)
                    walkFieldType(
                      record,
                      type[trait],
                      `${p}.${column}.${trait}`,
                      ctx
                    );
            }
        });
      rejectUnknown(node, ["type", "id", "keys", "values"], path, ctx);
      return;
    case "select":
      walkSelectRef(node, path, ctx);
      return;
    case "previous-tier":
      rejectUnknown(node, ["type"], path, ctx);
      return;
    case "domain":
      expectField(node, "field", path, ctx, (v, p) => expectString(v, p, ctx));
      for (const reading of ["ticks", "sample"])
        optionalField(node, reading, path, ctx, (v, p) =>
          expectNumber(v, p, ctx)
        );
      rejectUnknown(node, ["type", "field", "ticks", "sample"], path, ctx);
      return;
    default:
      ctx.errors.push({
        path: `${path}.type`,
        message: `data type must be "table" | "select" | "previous-tier" | "domain", got ${JSON.stringify(
          node.type
        )}`,
      });
  }
}

/**
 * Generic per-type field interpreter: walks the descriptor table
 * (`descriptors.ts`) for a construct's type instead of a hand-written
 * per-type switch. Shared by operators and leaf marks. A key the construct
 * does not declare is an error.
 *
 * `callerKeys` are the keys the caller checks itself (`type`, and any field it
 * walks with a structural check of its own): they are accepted here and not
 * checked a second time, even when `fields` declares them.
 */
function walkDescriptorFields(
  node: Record<string, unknown>,
  path: string,
  ctx: Context,
  fields: Record<string, FieldSpec>,
  callerKeys: readonly string[]
): void {
  for (const [name, spec] of Object.entries(fields)) {
    if (callerKeys.includes(name)) continue;
    if (spec.required) {
      if (!(name in node)) {
        ctx.errors.push({
          path: `${path}.${name}`,
          message: `required field "${name}" is missing`,
        });
      } else {
        walkFieldType(spec.type, node[name], `${path}.${name}`, ctx);
      }
    } else {
      if (!(name in node) || node[name] === undefined || node[name] === null)
        continue;
      walkFieldType(spec.type, node[name], `${path}.${name}`, ctx);
    }
  }
  rejectUnknown(node, [...callerKeys, ...Object.keys(fields)], path, ctx);
}

/** The field types whose values are never objects. */
const SCALAR_KINDS: ReadonlySet<FieldType["kind"]> = new Set([
  "number",
  "string",
  "enum",
  "boolean",
  "literal",
]);

/** Whether `value` is of the JSON kind a field type takes (a number, a
 *  string, an object, ...), whatever its finer constraints. A channel, a
 *  ref, or `any` takes values of several kinds, so it is never singled out. */
function sameKind(type: FieldType, value: unknown): boolean {
  switch (type.kind) {
    case "number":
      return isIRNumber(value);
    case "string":
    case "enum":
      return typeof value === "string";
    case "boolean":
      return typeof value === "boolean";
    case "literal":
      return typeof value === typeof type.value;
    case "object":
    case "record":
      return isObject(value) && !Array.isArray(value);
    case "array":
    case "tuple":
      return Array.isArray(value);
    default:
      return false;
  }
}

/** Check a single value against a descriptor `FieldType`, recording each
 *  finding in `ctx.errors`. */
function walkFieldType(
  type: FieldType,
  value: unknown,
  path: string,
  ctx: Context
): void {
  const fail = (message: string, at = path) =>
    ctx.errors.push({ path: at, message });
  switch (type.kind) {
    case "string":
      if (typeof value !== "string")
        fail(`expected string, got ${typeNameOf(value)}`);
      return;
    case "number": {
      if (!isIRNumber(value)) {
        fail(notANumber(value));
        return;
      }
      const n =
        typeof value === "number" ? value : (decodeNonFinite(value) as number);
      if (type.finite && !Number.isFinite(n))
        fail(`expected a finite number, got ${n}`);
      else if (type.min !== undefined && !(n >= type.min))
        fail(`expected a number of at least ${type.min}, got ${n}`);
      else if (type.exclusiveMin !== undefined && !(n > type.exclusiveMin))
        fail(`expected a number above ${type.exclusiveMin}, got ${n}`);
      else if (type.max !== undefined && !(n <= type.max))
        fail(`expected a number of at most ${type.max}, got ${n}`);
      else if (type.exclusiveMax !== undefined && !(n < type.exclusiveMax))
        fail(`expected a number below ${type.exclusiveMax}, got ${n}`);
      else if (type.integer && !Number.isInteger(n))
        fail(`expected a whole number, got ${n}`);
      return;
    }
    case "boolean":
      if (typeof value !== "boolean")
        fail(`expected boolean, got ${typeNameOf(value)}`);
      return;
    case "literal":
      if (value !== type.value)
        fail(`expected ${JSON.stringify(type.value)}, got ${shown(value)}`);
      return;
    case "any":
      return;
    case "enum":
      if (typeof value !== "string" || !type.values.includes(value)) {
        fail(
          `expected one of ${type.values.map((v) => JSON.stringify(v)).join(", ")}, got ${shown(value)}`
        );
      }
      return;
    case "channel":
      walkChannelValue(value, path, ctx);
      return;
    case "ref":
      walkRefType(type.name, value, path, ctx);
      return;
    case "union": {
      // A `firstFit` choice (`t.choosable`) is told by its tag: a value
      // tagged `type: "firstFit"` is checked as the choice, and any other
      // value against the other branches.
      const choice = type.options.find(isChoiceBranch);
      if (choice !== undefined) {
        if (isObject(value) && value.type === "firstFit") {
          walkFieldType(choice, value, path, ctx);
        } else {
          const rest = type.options.filter((b) => !isChoiceBranch(b));
          walkFieldType(
            rest.length === 1 ? rest[0] : { kind: "union", options: rest },
            value,
            path,
            ctx
          );
        }
        return;
      }
      // A tagged union (every branch an object whose `kind` is a literal, or
      // every branch a ref tagged by its `type`, as `field(...)` and
      // `struct(...)` are): the value's tag picks the one branch to check it
      // against, as the Python generator's `_to_wire` does, so an unknown
      // tag and a bad param each get their own message. An object is
      // matched against the union's branches that can hold one, so a union
      // of a name and tagged objects (`by`) still dispatches on the tag.
      const tagged = taggedBranches(
        isObject(value)
          ? type.options.filter((b) => !SCALAR_KINDS.has(b.kind))
          : type.options
      );
      if (tagged !== null) {
        const { key, byTag } = tagged;
        if (!isObject(value)) {
          fail(`expected object, got ${typeNameOf(value)}`);
          return;
        }
        const branch = byTag.get(value[key] as string);
        if (branch === undefined) {
          fail(
            `unknown ${key} ${JSON.stringify(value[key])}; expected one of ${[...byTag.keys()].map((k) => JSON.stringify(k)).join(", ")}`,
            `${path}.${key}`
          );
          return;
        }
        walkFieldType(branch, value, path, ctx);
        return;
      }
      // Otherwise valid if ANY branch matches cleanly: each branch is
      // checked into a probe context of its own.
      const probes: Context[] = [];
      for (const branch of type.options) {
        const probe: Context = { ...ctx, errors: [] };
        walkFieldType(branch, value, path, probe);
        if (probe.errors.length === 0) return;
        probes.push(probe);
      }
      // When only one branch is of the value's kind (a number for a number
      // branch, an object for an object branch), its own findings say what
      // is wrong (`expected a number above 0`).
      const ofKind = type.options.flatMap((b, i) =>
        sameKind(b, value) ? [probes[i]] : []
      );
      if (ofKind.length === 1) {
        for (const e of ofKind[0].errors) ctx.errors.push(e);
        return;
      }
      fail(`value did not match any of the expected shapes: ${shown(value)}`);
      return;
    }
    case "array":
      if (!Array.isArray(value)) {
        fail(`expected array, got ${typeNameOf(value)}`);
        return;
      }
      if (type.minItems !== undefined && value.length < type.minItems) {
        fail(
          `expected at least ${type.minItems} item${type.minItems === 1 ? "" : "s"}, got ${value.length}`
        );
        return;
      }
      if (type.uniqueItems) {
        const keys = value.map((item) => JSON.stringify(item));
        const twice = keys.find((k, i) => keys.indexOf(k) !== i);
        if (twice !== undefined) {
          fail(`expected no item twice, got ${twice} twice`);
          return;
        }
      }
      value.forEach((item, i) =>
        walkFieldType(type.items, item, `${path}[${i}]`, ctx)
      );
      return;
    case "tuple":
      if (!Array.isArray(value) || value.length !== type.items.length) {
        fail(`expected a ${type.items.length}-tuple, got ${typeNameOf(value)}`);
        return;
      }
      type.items.forEach((item, i) =>
        walkFieldType(item, value[i], `${path}[${i}]`, ctx)
      );
      return;
    case "record":
      if (!isObject(value)) {
        fail(`expected object, got ${typeNameOf(value)}`);
        return;
      }
      for (const [k, v] of Object.entries(value)) {
        walkFieldType(type.valueType, v, `${path}.${k}`, ctx);
      }
      return;
    case "object":
      if (!isObject(value)) {
        fail(`expected object, got ${typeNameOf(value)}`);
        return;
      }
      // Nested object fields validate like top-level descriptor fields: a
      // key the object does not declare is an error (an `axes` entry other
      // than x/y, a misspelled axis option).
      walkDescriptorFields(value, path, ctx, type.fields, []);
      return;
  }
}

/**
 * Walk `value` against `type` and throw the first problem, as
 * `[gofish] <path>: <message>. <hint>`, naming `where` the value was
 * written. The one way the JS side checks a value against a declared type
 * (a strategy, a partition, a bin, an option object), so every check speaks
 * the validator's vocabulary.
 */
function walkOrThrow(
  type: FieldType,
  value: unknown,
  where: string,
  hint: string
): void {
  const ctx: Context = { errors: [], authored: true };
  walkFieldType(type, value, where, ctx);
  if (ctx.errors.length > 0) {
    const [{ path, message }] = ctx.errors;
    throw new Error(`[gofish] ${path}: ${message}.${hint ? ` ${hint}` : ""}`);
  }
}

/**
 * Check a strategy against its family in `STRATEGIES`: a known `kind`, and
 * only that kind's params, each of its declared type. Throws the first
 * problem, naming `where` the strategy was written
 * (`"tile({ tiling })"`). This is the one check a strategy gets on the JS
 * side, wherever it came from (a family member, a hand-written object, or
 * Python IR; a kind used bare is read as its value where the option
 * entered); the validator runs the same walk over a whole document.
 */
export function checkStrategy(
  family: StrategyFamilyName,
  value: unknown,
  where: string
): void {
  walkOrThrow(
    OPTION_TYPES[family].type,
    value,
    where,
    `Make one with the ${family} family.`
  );
}

/**
 * Check a named option object (`OPTION_TYPES`, e.g. `"AxisOptions"`)
 * against its declared type, as the validator checks it in a document:
 * only its declared keys, each of its declared type. Throws the first
 * problem, naming `where` the option was written (`"axes.x"`).
 */
export function checkOption(
  name: keyof typeof OPTION_TYPES,
  value: unknown,
  where: string
): void {
  walkOrThrow(OPTION_TYPES[name].type, value, where, "");
}

/**
 * Check the `Binning` strategy of `struct({ x, y }).bin(b)`, which takes the
 * kinds that divide a plane (`Binning.hex`, `Binning.voronoi`). A kind that cuts one
 * field's line (`Binning.step`) throws, naming `field(x).bin`; anything else is
 * checked as {@link checkStrategy} checks it.
 */
export function checkStructBinning(v: unknown, where: string): void {
  const kind = isObject(v) ? v.kind : undefined;
  if ((BINNING_KINDS.field as readonly unknown[]).includes(kind))
    throw new Error(
      `[gofish] ${where}: Binning.${kind} bins one field. Bin each field with ` +
        `field(x).bin(Binning.${kind}(...)); struct({ x, y }).bin takes ` +
        `Binning.hex({ radius }) or Binning.voronoi({ seeds }).`
    );
  checkStrategy("Binning", v, where);
}

/**
 * Check the partition of `field(x).bin(p)`: a Calendar kind or a `Binning` kind
 * that cuts one field's line (`OPTION_TYPES.Partition`). A `Binning` kind that
 * divides a plane (`Binning.hex`) throws, naming `struct({ x, y }).bin`.
 */
export function checkPartition(v: unknown, where: string): void {
  const kind = isObject(v) ? v.kind : undefined;
  if ((BINNING_KINDS.struct as readonly unknown[]).includes(kind))
    throw new Error(
      `[gofish] ${where}: Binning.${kind} bins two fields together into cells ` +
        `of the plane. Bin them with struct({ x, y }).bin(Binning.${kind}(...)); ` +
        `field(x).bin takes Binning.step(size), Binning.thresholds(countOrEdges), ` +
        `Binning.quantiles(countOrProbabilities), ` +
        `or a Calendar value.`
    );
  walkOrThrow(
    OPTION_TYPES.Partition.type,
    v,
    where,
    `Make one with a Calendar value (Calendar.month, ` +
      `Calendar.hour({ every: 6 }), ...), Binning.step(size), ` +
      `Binning.thresholds(countOrEdges), or Binning.quantiles(countOrProbabilities).`
  );
}

/** The anchors an axis interval may name: the fields of `AxisInterval` in
 *  `OPTION_TYPES`. */
export const AXIS_INTERVAL_KEYS = Object.keys(
  (OPTION_TYPES.AxisInterval.type as Extract<FieldType, { kind: "object" }>)
    .fields
) as ReadonlyArray<keyof AxisInterval>;

/**
 * Is this value an untagged plain object? A channel value that is an object
 * always carries a tag: `type` (`field(...)`, `datum(...)`, `literal`) or the
 * `__gofish_lambda` bridge sentinel. So an untagged plain object is never a
 * channel value, which is how a `dims` entry (`AxisDimsValue`, declared in
 * `OPTION_TYPES`) tells an interval from a position, and why
 * `walkChannelValue` rejects one. Shared with gofish-graphics' dims.ts, where a
 * runtime value may be a class instance, hence the plain-prototype check.
 */
export const isAxisInterval = (v: unknown): v is Record<string, unknown> =>
  isObject(v) &&
  Object.getPrototypeOf(v) === Object.prototype &&
  !("type" in v) &&
  !("__gofish_lambda" in v);

/** The leaf marks that may stand in `operators` (`isFlowStepMark`). */
const FLOW_STEP_MARK_TYPES = LEAF_MARK_TYPES.filter(isFlowStepMark);

/** Resolve a `t.ref(name)`: a named option type (`OPTION_TYPES`) walks with
 *  the generic field-type interpreter; any other name is one of the authored
 *  envelope shapes validated elsewhere in this file. */
function walkRefType(
  name: string,
  value: unknown,
  path: string,
  ctx: Context
): void {
  const optionType = OPTION_TYPES[name];
  if (optionType !== undefined) {
    walkFieldType(optionType.type, value, path, ctx);
    return;
  }
  if (ctx.authored && AUTHORED_REFS[name]?.holdsNodes) return;
  switch (name) {
    case "LabelIR":
      walkLabel(value, path, ctx);
      return;
    case "TranslateIR":
      walkTranslate(value, path, ctx);
      return;
    case "ConstraintIR":
      walkConstraint(value, path, ctx);
      return;
    case "RelateIR":
      walkRelate(value, path, ctx);
      return;
    case "NodeSelectionIR":
      walkNodeSelection(value, path, ctx);
      return;
    case "SelectRefIR":
      if (isObject(value) && value.type === "select")
        walkSelectRef(value, path, ctx);
      else
        ctx.errors.push({
          path,
          message: 'expected a selection ({ type: "select", layer })',
        });
      return;
    case "MarkIR":
      walkMark(value, path, ctx);
      return;
    case "BridgeLambdaSentinel":
      if (!isObject(value) || typeof value.__gofish_lambda !== "string") {
        ctx.errors.push({
          path,
          message: `expected a { __gofish_lambda } bridge handle, got ${typeNameOf(value)}`,
        });
      }
      return;
    case "FieldAccessor":
      if (!isObject(value)) {
        ctx.errors.push({
          path,
          message: `expected a field(...) accessor object, got ${typeNameOf(value)}`,
        });
        return;
      }
      if (value.type !== "field") {
        ctx.errors.push({
          path: `${path}.type`,
          message: `expected type "field", got ${JSON.stringify(value.type)}`,
        });
        return;
      }
      walkFieldAccessor(value, path, ctx);
      return;
    case "StructAccessor":
      walkStructAccessor(value, path, ctx);
      return;
    case "UnitValue":
      // On the wire a unit value is tagged "unitValue"; as JS authors it
      // (`Tone("accent")`) it is a datum value that records its unit, as
      // a channel takes it (`walkChannelValue`).
      if (isObject(value) && value.type === "datum" && "fieldType" in value)
        return;
      if (!isObject(value) || value.type !== "unitValue") {
        ctx.errors.push({
          path,
          message: `expected a value of a unit (Tone("accent")), got ${JSON.stringify(value)}`,
        });
        return;
      }
      walkChannelValue(value, path, ctx);
      return;
    case "DistAccessor":
      if (!isObject(value) || value.type !== "dist") {
        ctx.errors.push({
          path,
          message: `expected a distribution (Dist.normal(...).bin(p)), got ${JSON.stringify(value)}`,
        });
        return;
      }
      walkDistAccessor(value, path, ctx);
      return;
    case "DatumValue":
      if (!isObject(value) || value.type !== "datum") {
        ctx.errors.push({
          path,
          message: `expected a datum(v) value, got ${JSON.stringify(value)}`,
        });
        return;
      }
      walkDatumValue(value, path, ctx);
      return;
    case "ChunkKey":
      if (!isObject(value) || value.type !== "chunk") {
        ctx.errors.push({
          path,
          message: `expected a chunk(size) key, got ${JSON.stringify(value)}`,
        });
        return;
      }
      if (
        typeof value.size !== "number" ||
        !Number.isInteger(value.size) ||
        value.size < 1
      ) {
        ctx.errors.push({
          path: `${path}.size`,
          message: `chunk size must be a positive integer, got ${JSON.stringify(value.size)}`,
        });
      }
      return;
    default:
      // Every ref a descriptor names is in OPTION_TYPES or AUTHORED_REFS, so
      // this is a descriptor that names a shape no walker knows.
      throw new Error(`validate: no walker for the ref type "${name}"`);
  }
}

function walkOperator(node: unknown, path: string, ctx: Context): void {
  if (!isObject(node)) {
    ctx.errors.push({ path, message: "expected object" });
    return;
  }
  // A flow step that is a mark (`enclose`) is the mark's own IR.
  if (isFlowStepMark(node.type)) {
    walkLeafMark(node, path, ctx);
    return;
  }
  if (
    typeof node.type !== "string" ||
    !(OPERATOR_TYPES as readonly string[]).includes(node.type)
  ) {
    ctx.errors.push({
      path: `${path}.type`,
      message: `operator type must be one of ${[...OPERATOR_TYPES, ...FLOW_STEP_MARK_TYPES].join(", ")}, got ${JSON.stringify(
        node.type
      )}`,
    });
    return;
  }
  walkBaseFields(node, path, ctx);
  // The operator's own fields and OPERATOR_BASE_FIELDS (`label`, `translate`,
  // `debug`) all sit on the node.
  walkDescriptorFields(
    node,
    path,
    ctx,
    acceptedFields("operator", node.type) ?? {},
    ["type", "origin", "meta"]
  );
}

/** `SelectRefIR`: `{ type: "select", layer, path?, mode? }`, the nodes of a
 *  named layer, as chart data and inside an option. */
function walkSelectRef(
  node: Record<string, unknown>,
  path: string,
  ctx: Context
): void {
  expectField(node, "layer", path, ctx, expectNameOrToken);
  optionalField(node, "path", path, ctx, (v, p) => {
    if (
      !Array.isArray(v) ||
      !v.every((s) => typeof s === "string" || Number.isInteger(s))
    )
      ctx.errors.push({
        path: p,
        message: "a path is a list of names and positions (whole numbers)",
      });
    else if (node.mode !== "all")
      ctx.errors.push({
        path: p,
        message: 'only a selectAll (mode "all") has a path',
      });
  });
  optionalField(node, "mode", path, ctx, (v, p) => {
    if (v !== "one" && v !== "all")
      ctx.errors.push({
        path: p,
        message: `mode must be "one" | "all", got ${JSON.stringify(v)}`,
      });
  });
  rejectUnknown(node, ["type", "layer", "path", "mode"], path, ctx);
}

/** A `SelectRefIR` of every node (`selectAll(name)`). */
function walkSelectAll(node: unknown, path: string, ctx: Context): void {
  if (!isObject(node) || node.type !== "select") {
    ctx.errors.push({
      path,
      message:
        'expected a selectAll selection ({ type: "select", layer, mode: "all" })',
    });
    return;
  }
  walkSelectRef(node, path, ctx);
  if (node.mode !== "all")
    ctx.errors.push({
      path: `${path}.mode`,
      message: `a selection of nodes takes every node of its layer: mode must be "all", got ${JSON.stringify(node.mode)}`,
    });
}

/** `NodeSelectionIR`: a list of `ref` marks, or a `select` of every node of
 *  a named layer (`selectAll(name)`). */
function walkNodeSelection(value: unknown, path: string, ctx: Context): void {
  if (Array.isArray(value)) {
    value.forEach((item, i) => {
      const at = `${path}[${i}]`;
      if (!isObject(item) || item.type !== "ref") {
        ctx.errors.push({ path: at, message: "expected a ref" });
        return;
      }
      walkRefMark(item, at, ctx);
    });
    return;
  }
  if (isObject(value) && value.type === "select") {
    walkSelectAll(value, path, ctx);
    return;
  }
  ctx.errors.push({
    path,
    message:
      'expected a list of refs or a selectAll selection ({ type: "select", layer, mode: "all" })',
  });
}

function walkTranslate(node: unknown, path: string, ctx: Context): void {
  if (!isObject(node)) {
    ctx.errors.push({
      path,
      message: `translate must be an object with optional x/y numbers, got ${typeNameOf(
        node
      )}`,
    });
    return;
  }
  optionalField(node, "x", path, ctx, expectNumber);
  optionalField(node, "y", path, ctx, expectNumber);
  rejectUnknown(node, ["x", "y"], path, ctx);
}

/** A `datum(v)` value's `offset` and `colorOps`: a channel value's datum
 *  branch, and a `t.ref("DatumValue")`. */
function walkDatumValue(
  obj: Record<string, unknown>,
  path: string,
  ctx: Context
): void {
  if (obj.offset !== undefined && !isIRNumber(obj.offset)) {
    ctx.errors.push({
      path: `${path}.offset`,
      message: 'datum "offset" must be a number (post-scale pixel offset)',
    });
  }
  if (obj.colorOps !== undefined) {
    if (!Array.isArray(obj.colorOps)) {
      ctx.errors.push({
        path: `${path}.colorOps`,
        message: 'datum "colorOps" must be an array of color transforms',
      });
    } else {
      obj.colorOps.forEach((c, i) => {
        const cop = c as Record<string, unknown>;
        if (cop?.op !== "lighten" && cop?.op !== "darken") {
          ctx.errors.push({
            path: `${path}.colorOps[${i}].op`,
            message: 'colorOp "op" must be "lighten" or "darken"',
          });
        }
        if (!isIRNumber(cop?.amount)) {
          ctx.errors.push({
            path: `${path}.colorOps[${i}].amount`,
            message: 'colorOp "amount" must be a number',
          });
        }
      });
    }
  }
}

/**
 * A channel value: bare primitive, the existing `{type:"datum"}` wrapper,
 * the new `{type:"field"|"literal"}` constructors, or a Python-bridge
 * sentinel. Permissive — only catches obviously-wrong shapes.
 */
function walkChannelValue(value: unknown, path: string, ctx: Context): void {
  if (value === null) return;
  if (typeof value === "string" || typeof value === "number") return;
  if (isNonFiniteNumberIR(value)) {
    // The tagged infinities are numbers; the tagged NaN never is.
    if (!isTaggedInfinity(value))
      ctx.errors.push({ path, message: notANumber(value, "channel value") });
    return;
  }
  if (typeof value === "boolean") return;
  if (typeof value !== "object") {
    ctx.errors.push({
      path,
      message: `channel value must be primitive or tagged object, got ${typeNameOf(value)}`,
    });
    return;
  }
  // Object form: one of the recognized tagged shapes.
  if (isAxisInterval(value)) {
    ctx.errors.push({
      path,
      message:
        'a channel value object must be tagged: field(...), datum(...), or {type: "literal", value}',
    });
    return;
  }
  const obj = value as Record<string, unknown>;
  if ("__gofish_lambda" in obj) return; // Python-bridge sentinel
  if (obj.type === "datum") {
    walkDatumValue(obj, path, ctx);
    return;
  }
  if (obj.type === "unitValue") {
    if (!isObject(obj.unit))
      ctx.errors.push({
        path: `${path}.unit`,
        message: "a unit value's unit must be the unit's type record",
      });
    if (typeof obj.value !== "string" && typeof obj.value !== "number")
      ctx.errors.push({
        path: `${path}.value`,
        message: "a unit value's value must be a string or a number",
      });
    return;
  }
  if (obj.type === "field") {
    walkFieldAccessor(obj, path, ctx);
    return;
  }
  if (obj.type === "dist") {
    walkDistAccessor(obj, path, ctx);
    return;
  }
  if (obj.type === "literal") {
    if (!("value" in obj)) {
      ctx.errors.push({
        path: `${path}.value`,
        message: 'literal channel must have a "value" field',
      });
    }
    return;
  }
  // Permissive fallback: allow an unknown `type` tag (and arrays) for
  // forward-compat.
}

/**
 * Explicit field-accessor form (`field(name)`), optionally with a
 * chained `ops` pipeline (`field("site").sort("yield")` /
 * `field("count").normalize()` — #700). Shared by `walkChannelValue`'s
 * `type: "field"` branch and `walkRefType`'s `FieldAccessor` case (the `by`
 * slot on spread/stack/group/scatter — see descriptors.ts).
 */
function walkFieldAccessor(
  obj: Record<string, unknown>,
  path: string,
  ctx: Context
): void {
  if (typeof obj.name !== "string") {
    ctx.errors.push({
      path: `${path}.name`,
      message: 'field accessor must have a string "name"',
    });
  }
  if (obj.ops !== undefined) {
    if (!Array.isArray(obj.ops)) {
      ctx.errors.push({
        path: `${path}.ops`,
        message: 'field "ops" must be an array of pipeline ops when present',
      });
    } else {
      obj.ops.forEach((op, i) => walkFieldOp(op, `${path}.ops[${i}]`, ctx));
    }
  }
}

/**
 * A distribution (`Dist.normal({ mean, sd })`): `{ type: "dist", family,
 * params, ops? }`, one parameter per name the family takes
 * (`DIST_FAMILIES`), each a number, a column name or a field expression,
 * and `ops` its members (and, as a `by` key, its `bin`).
 */
function walkDistAccessor(
  obj: Record<string, unknown>,
  path: string,
  ctx: Context
): void {
  rejectUnknown(obj, ["type", "family", "params", "ops"], path, ctx);
  const family = obj.family;
  if (typeof family !== "string" || !Object.hasOwn(DIST_FAMILIES, family)) {
    ctx.errors.push({
      path: `${path}.family`,
      message: `dist "family" must be one of ${Object.keys(DIST_FAMILIES).join(", ")}, got ${JSON.stringify(family)}`,
    });
    return;
  }
  const names = DIST_FAMILIES[family as keyof typeof DIST_FAMILIES];
  const params = obj.params;
  if (!isObject(params)) {
    ctx.errors.push({
      path: `${path}.params`,
      message: `dist "params" must be an object of ${names.join(", ")}`,
    });
  } else {
    rejectUnknown(params, [...names], `${path}.params`, ctx);
    for (const k of names) {
      const v = params[k];
      const at = `${path}.params.${k}`;
      if (v === undefined)
        ctx.errors.push({ path: at, message: `Dist.${family} needs "${k}"` });
      else if (isObject(v) && v.type === "field") walkFieldAccessor(v, at, ctx);
      else if (typeof v !== "string" && !isIRNumber(v))
        ctx.errors.push({
          path: at,
          message: `a dist parameter is a number, a column name or a field expression, got ${typeNameOf(v)}`,
        });
    }
  }
  if (obj.ops !== undefined) {
    if (!Array.isArray(obj.ops))
      ctx.errors.push({
        path: `${path}.ops`,
        message: 'dist "ops" must be an array when present',
      });
    else obj.ops.forEach((op, i) => walkFieldOp(op, `${path}.ops[${i}]`, ctx));
  }
}

/**
 * A key built from two fields (`struct({ x, y })`), with the cells it is
 * binned into: `{ type: "struct", fields: { x, y }, ops?: [{ op: "bin",
 * partition }] }`, the partition a `Binning` kind that bins two fields
 * (`OPTION_TYPES.StructBinning`).
 */
function walkStructAccessor(value: unknown, path: string, ctx: Context): void {
  const fail = (message: string, at = path) =>
    ctx.errors.push({ path: at, message });
  if (!isObject(value)) {
    fail(`expected a struct(...) accessor object, got ${typeNameOf(value)}`);
    return;
  }
  if (value.type !== "struct") {
    fail(
      `expected type "struct", got ${JSON.stringify(value.type)}`,
      `${path}.type`
    );
    return;
  }
  const fields = value.fields;
  if (
    !isObject(fields) ||
    typeof fields.x !== "string" ||
    typeof fields.y !== "string"
  ) {
    fail(
      'struct "fields" must be { x: string, y: string }, naming the column ' +
        "read on each axis",
      `${path}.fields`
    );
  } else rejectUnknown(fields, ["x", "y"], `${path}.fields`, ctx);
  if (value.ops !== undefined) {
    if (!Array.isArray(value.ops)) {
      fail('struct "ops" must be an array when present', `${path}.ops`);
    } else {
      value.ops.forEach((op, i) => {
        const at = `${path}.ops[${i}]`;
        if (!isObject(op) || op.op !== "bin") {
          fail('a struct op must be { op: "bin", partition }', at);
          return;
        }
        rejectUnknown(op, ["op", "partition"], at, ctx);
        walkFieldType(
          OPTION_TYPES.StructBinning.type,
          op.partition,
          `${at}.partition`,
          ctx
        );
      });
    }
  }
  rejectUnknown(value, ["type", "fields", "ops"], path, ctx);
}

/** Known `field(...)` pipeline op names — mirrors gofish-graphics'
 *  `FieldOp` (`ast/fieldExpr.ts`) exactly. */
const FIELD_OP_NAMES = [
  "sort",
  "reverse",
  "bin",
  "dropNulls",
  "normalize",
  "sum",
  "mean",
  "median",
  "count",
  "distinct",
  "map",
  "reduce",
  "member",
] as const;

/** The `unit` option of `map` or `reduce`: a unit's name, a unit's wire
 *  traits (`{ HasUnit }`), or a record that mirrors the result's shape. */
function walkUnitSpec(value: unknown, path: string, ctx: Context): void {
  if (typeof value === "string") return;
  if (!isObject(value)) {
    ctx.errors.push({
      path,
      message: `unit must be a unit's name, a unit, or a record of units, got ${typeNameOf(value)}`,
    });
    return;
  }
  if ("HasUnit" in value) return;
  for (const [k, v] of Object.entries(value))
    walkUnitSpec(v, `${path}.${k}`, ctx);
}

/** One op in a `field(...)` pipeline. Rejects an unrecognized op name
 *  consistently with this validator's other enum-style checks. */
function walkFieldOp(value: unknown, path: string, ctx: Context): void {
  if (!isObject(value)) {
    ctx.errors.push({
      path,
      message: `field op must be an object, got ${typeNameOf(value)}`,
    });
    return;
  }
  if (
    typeof value.op !== "string" ||
    !(FIELD_OP_NAMES as readonly string[]).includes(value.op)
  ) {
    ctx.errors.push({
      path: `${path}.op`,
      message: `field op "op" must be one of ${FIELD_OP_NAMES.join(", ")}, got ${JSON.stringify(
        value.op
      )}`,
    });
    return;
  }
  switch (value.op) {
    case "sort":
      optionalField(value, "by", path, ctx, expectString);
      if (
        value.order !== undefined &&
        value.order !== "asc" &&
        value.order !== "desc"
      ) {
        ctx.errors.push({
          path: `${path}.order`,
          message: `sort "order" must be "asc" | "desc", got ${JSON.stringify(value.order)}`,
        });
      }
      if (value.values !== undefined) {
        if (
          !Array.isArray(value.values) ||
          !value.values.every((v) => typeof v === "string" || isIRNumber(v))
        ) {
          ctx.errors.push({
            path: `${path}.values`,
            message:
              'sort "values" must be an array of strings/numbers when present',
          });
        }
      }
      return;
    case "bin":
      rejectUnknown(value, ["op", "partition"], path, ctx);
      if (value.partition !== undefined)
        walkPartition(value.partition, `${path}.partition`, ctx);
      return;
    case "map":
    case "reduce":
      rejectUnknown(value, ["op", "fn", "unit"], path, ctx);
      if (!isObject(value.fn) || typeof value.fn.__gofish_lambda !== "string")
        ctx.errors.push({
          path: `${path}.fn`,
          message: `${value.op} "fn" must be a Python function's bridge handle ({ __gofish_lambda })`,
        });
      if (value.unit !== undefined)
        walkUnitSpec(value.unit, `${path}.unit`, ctx);
      return;
    case "member":
      rejectUnknown(value, ["op", "name", "args"], path, ctx);
      if (typeof value.name !== "string")
        ctx.errors.push({
          path: `${path}.name`,
          message: `member "name" must be a string`,
        });
      if (value.args !== undefined && !Array.isArray(value.args))
        ctx.errors.push({
          path: `${path}.args`,
          message: `member "args" must be an array when present`,
        });
      return;
    default:
      // reverse/dropNulls/normalize/sum/mean/median/count/distinct carry no extra fields.
      return;
  }
}

/** A `bin` op's partition: a Calendar value or a `Binning` kind that bins one
 *  field (`OPTION_TYPES.Partition`, one tagged union), or a product of
 *  Calendar values (a list of two or more). Which levels a product may
 *  combine is the renderer's check (`checkBinStep` in gofish-graphics'
 *  cells.ts). */
function walkPartition(value: unknown, path: string, ctx: Context): void {
  if (Array.isArray(value)) {
    if (value.length < 2)
      ctx.errors.push({
        path,
        message: "a product of bins takes two or more Calendar values",
      });
    value.forEach((v, i) =>
      walkFieldType(OPTION_TYPES.Calendar.type, v, `${path}[${i}]`, ctx)
    );
    return;
  }
  walkFieldType(OPTION_TYPES.Partition.type, value, path, ctx);
}

function walkMark(node: unknown, path: string, ctx: Context): void {
  if (!isObject(node)) {
    ctx.errors.push({ path, message: "expected object" });
    return;
  }
  const t = node.type;
  if (typeof t !== "string") {
    ctx.errors.push({
      path: `${path}.type`,
      message: "mark type must be a string",
    });
    return;
  }
  if (t === "ref") {
    walkRefMark(node, path, ctx);
    return;
  }
  if (t === "firstFit") {
    walkFieldType(FIRST_FIT_MARK, node, path, ctx);
    return;
  }
  if (t === "offset") {
    walkOffsetMark(node, path, ctx);
    return;
  }
  if (t === "cut") {
    walkCutMark(node, path, ctx);
    return;
  }
  if (node.__combinator === true) {
    walkCombinatorMark(node, path, ctx);
    return;
  }
  // A mark position may hold a whole chart or a `.layer(...)` chain (see
  // `MarkIR`).
  if (t === "chart") {
    walkChart(node, path, ctx);
    return;
  }
  if (t === "layer-chain") {
    walkLayerChain(node, path, ctx);
    return;
  }
  if ((LEAF_MARK_TYPES as readonly string[]).includes(t)) {
    walkLeafMark(node, path, ctx);
    return;
  }
  ctx.errors.push({
    path: `${path}.type`,
    message: `unrecognized mark type ${JSON.stringify(t)}`,
  });
}

/** A `firstFit` choice among marks. */
const FIRST_FIT_MARK = firstFitOf(t.ref("MarkIR"));

/** The `MARK_BASE_FIELDS` a mark node of each kind carries beside its own
 *  keys. `name` is not among them: a mark's name may be a hygienic-name token,
 *  so every mark walker checks it with `expectNameOrToken`. */
const markBaseFields = (...keys: string[]): FieldGroup =>
  Object.fromEntries(keys.map((k) => [k, MARK_BASE_FIELDS[k]]));
const {
  name: _name,
  debug: _debug,
  ...COMBINATOR_NODE_FIELDS
} = MARK_BASE_FIELDS;
const REF_MARK_FIELDS = markBaseFields("label", "translate");
const CUT_MARK_FIELDS = markBaseFields("zOrder", "hidden", "translate");
const OFFSET_MARK_FIELDS = markBaseFields("hidden", "translate");

/** The keys every mark walker checks itself, outside the descriptor walk. */
const MARK_NODE_KEYS = ["type", "name", "origin", "meta"] as const;

function walkMarkNode(
  node: Record<string, unknown>,
  path: string,
  ctx: Context,
  fields: FieldGroup,
  ownKeys: readonly string[]
): void {
  walkBaseFields(node, path, ctx);
  optionalField(node, "name", path, ctx, expectNameOrToken);
  walkDescriptorFields(node, path, ctx, fields, [
    ...MARK_NODE_KEYS,
    ...ownKeys,
  ]);
}

function walkRefMark(
  node: Record<string, unknown>,
  path: string,
  ctx: Context
): void {
  expectField(node, "selection", path, ctx, (v, p) => {
    if (typeof v !== "string" && !Array.isArray(v)) {
      ctx.errors.push({
        path: p,
        message: "ref.selection must be a string or array",
      });
    }
  });
  optionalField(node, "scope", path, ctx, expectString);
  walkMarkNode(node, path, ctx, REF_MARK_FIELDS, ["selection", "scope"]);
}

function walkOffsetMark(
  node: Record<string, unknown>,
  path: string,
  ctx: Context
): void {
  optionalField(node, "x", path, ctx, expectNumber);
  optionalField(node, "y", path, ctx, expectNumber);
  expectField(node, "children", path, ctx, (v, p) => {
    if (!Array.isArray(v)) {
      ctx.errors.push({ path: p, message: "children must be an array" });
      return;
    }
    if (v.length !== 1) {
      ctx.errors.push({
        path: p,
        message: `offset expects exactly one child, got ${v.length}`,
      });
    }
    v.forEach((item, i) => walkMark(item, `${p}[${i}]`, ctx));
  });
  walkMarkNode(node, path, ctx, OFFSET_MARK_FIELDS, ["x", "y", "children"]);
}

/**
 * `cut.size` — either a field-name string (expand-mark form) or an array whose
 * entries are absolute-pixel numbers or `{type:"datum"}` flex-weight wrappers.
 */
function walkCutSize(value: unknown, path: string, ctx: Context): void {
  if (typeof value === "string") return;
  if (!Array.isArray(value)) {
    ctx.errors.push({
      path,
      message: `cut.size must be a field-name string or an array of numbers / datum() values, got ${typeNameOf(
        value
      )}`,
    });
    return;
  }
  value.forEach((item, i) => {
    const p = `${path}[${i}]`;
    if (isIRNumber(item)) return;
    if (isObject(item) && item.type === "datum") {
      if (item.offset !== undefined && !isIRNumber(item.offset)) {
        ctx.errors.push({
          path: `${p}.offset`,
          message: 'datum "offset" must be a number',
        });
      }
      return;
    }
    ctx.errors.push({
      path: p,
      message: `cut.size entries must be a number or a datum() value, got ${typeNameOf(
        item
      )}`,
    });
  });
}

function walkCutMark(
  node: Record<string, unknown>,
  path: string,
  ctx: Context
): void {
  expectField(node, "source", path, ctx, walkMark);
  expectField(node, "dir", path, ctx, (v, p) => {
    if (v !== "x" && v !== "y")
      ctx.errors.push({
        path: p,
        message: `cut.dir must be "x" | "y", got ${JSON.stringify(v)}`,
      });
  });
  optionalField(node, "size", path, ctx, walkCutSize);
  optionalField(node, "inset", path, ctx, expectNumber);
  walkMarkNode(node, path, ctx, CUT_MARK_FIELDS, [
    "source",
    "dir",
    "size",
    "inset",
  ]);
}

function walkCombinatorMark(
  node: Record<string, unknown>,
  path: string,
  ctx: Context
): void {
  if (
    !(COMBINATOR_MARK_TYPES as readonly string[]).includes(node.type as string)
  ) {
    ctx.errors.push({
      path: `${path}.type`,
      message: `combinator mark type must be one of ${COMBINATOR_MARK_TYPES.join(", ")}`,
    });
  }
  walkNestedOptions("combinator-mark", node, path, ctx);
  expectField(node, "children", path, ctx, (v, p) =>
    walkArray(v, p, ctx, walkMark)
  );
  // The mark's base fields sit on the node; its own options (and `debug`)
  // sit under `options`, checked above.
  walkMarkNode(node, path, ctx, COMBINATOR_NODE_FIELDS, [
    "__combinator",
    "options",
    "children",
  ]);
}

function walkLeafMark(
  node: Record<string, unknown>,
  path: string,
  ctx: Context
): void {
  // The mark's own fields and MARK_BASE_FIELDS all sit on the node: the
  // enumerated channel list in `descriptors.ts`'s `LEAF_MARKS` is each mark's
  // real channel set (its factory's options plus the shared box-dims/paint
  // groups it includes), so any other key is an error, as on every node.
  walkMarkNode(
    node,
    path,
    ctx,
    acceptedFields("leaf-mark", node.type as string) ?? {},
    []
  );
}

/** One entry of a `LabelIR` array — the shape a single `.label(accessor,
 *  options?)` call produces. */
function walkLabelSpec(node: unknown, path: string, ctx: Context): void {
  if (!isObject(node)) {
    ctx.errors.push({
      path,
      message: `expected object, got ${typeNameOf(node)}`,
    });
    return;
  }
  if (!("accessor" in node) || node.accessor === undefined) {
    ctx.errors.push({
      path: `${path}.accessor`,
      message: 'required field "accessor" is missing',
    });
  } else if (typeof node.accessor === "string") {
    // bare field name — fine
  } else if (isObject(node.accessor)) {
    if (node.accessor.type !== "field") {
      ctx.errors.push({
        path: `${path}.accessor.type`,
        message: `expected type "field", got ${JSON.stringify(node.accessor.type)}`,
      });
    } else {
      walkFieldAccessor(node.accessor, `${path}.accessor`, ctx);
    }
  } else {
    ctx.errors.push({
      path: `${path}.accessor`,
      message: `expected a string or field(...) accessor object, got ${typeNameOf(node.accessor)}`,
    });
  }
  walkDescriptorFields(node, path, ctx, LABEL_OPTIONS, ["accessor"]);
}

function walkLabel(node: unknown, path: string, ctx: Context): void {
  // Boolean shorthand (matching the JS operator-kwarg API, e.g.
  // `stack({...}, label: false)`): enable/suppress a label with default
  // settings. Distinct, live mechanism — not sugar for a one-element array.
  if (typeof node === "boolean") return;
  // Otherwise: an array of label specs, one per `.label(...)` call.
  walkArray(node, path, ctx, walkLabelSpec);
}

/** A `.relate()` call: its scope id and its clauses. */
function walkRelate(node: unknown, path: string, ctx: Context): void {
  if (!isObject(node)) {
    ctx.errors.push({
      path,
      message: `expected a { scope, clauses } relate call, got ${typeNameOf(node)}`,
    });
    return;
  }
  expectField(node, "scope", path, ctx, expectString);
  expectField(node, "clauses", path, ctx, (v, p) =>
    walkArray(v, p, ctx, walkRelateClause)
  );
}

/** A `.relate()` operand: a ref (`RefMarkIR`) whose `scope` is required
 *  and whose selection is a name. */
function walkRelateOperand(node: unknown, path: string, ctx: Context): void {
  if (!isObject(node) || node.type !== "ref") {
    ctx.errors.push({
      path,
      message: `expected a .relate() operand { type: "ref", selection, scope }, got ${typeNameOf(node)}`,
    });
    return;
  }
  // `walkRefMark` checks `scope` where it is given; an operand must give it.
  walkRefMark(node, path, ctx);
  expectField(node, "scope", path, ctx, () => {});
  if (Array.isArray(node.selection))
    ctx.errors.push({
      path: `${path}.selection`,
      message: "a .relate() operand's selection is a name",
    });
}

/** A relate clause is a constraint when it carries `refs`, else a mark. */
function walkRelateClause(node: unknown, path: string, ctx: Context): void {
  if (isObject(node) && isConstraintIR(node as RelateClauseIR))
    walkConstraint(node, path, ctx);
  else walkMark(node, path, ctx);
}

function walkConstraint(node: unknown, path: string, ctx: Context): void {
  if (!isObject(node)) {
    ctx.errors.push({ path, message: "expected object" });
    return;
  }
  const t = node.type;
  if (typeof t !== "string" || !Object.hasOwn(CONSTRAINTS, t)) {
    ctx.errors.push({
      path: `${path}.type`,
      message: `constraint type must be ${Object.keys(CONSTRAINTS)
        .map((k) => JSON.stringify(k))
        .join(" | ")}`,
    });
    return;
  }
  expectField(node, "refs", path, ctx, (v, p) => {
    walkArray(v, p, ctx, walkRelateOperand);
    // `nest` relates exactly two refs: [outer, inner].
    if (t === "nest" && Array.isArray(v) && v.length !== 2) {
      ctx.errors.push({
        path: p,
        message: `nest refs must be exactly [outer, inner], got ${v.length}`,
      });
    }
  });
  walkNestedOptions("constraint", node, path, ctx);
  rejectUnknown(node, ["type", "refs", "options"], path, ctx);
}

/** The `options` of a construct that nests its options there (a combinator
 *  mark, a constraint), checked against `acceptedFields(kind, type)`. They
 *  may be left out unless a field is required (`optionsRequired`). */
function walkNestedOptions(
  kind: "combinator-mark" | "constraint",
  node: Record<string, unknown>,
  path: string,
  ctx: Context
): void {
  const type = node.type as string;
  if (node.options === undefined || node.options === null) {
    if (optionsRequired(kind, type))
      ctx.errors.push({
        path: `${path}.options`,
        message: 'required field "options" is missing',
      });
    return;
  }
  const options = node.options;
  const p = `${path}.options`;
  if (!isObject(options)) {
    ctx.errors.push({
      path: p,
      message: `expected object, got ${typeNameOf(options)}`,
    });
    return;
  }
  walkDescriptorFields(options, p, ctx, acceptedFields(kind, type) ?? {}, []);
  if (Object.hasOwn(DESCRIPTOR_TABLES[kind], type))
    walkRequireOneOf(DESCRIPTOR_TABLES[kind][type], options, p, ctx);
}

/** A construct's `requireOneOf`: its options give at least one of those
 *  fields. A null field is not given, as the field walk treats it. */
function walkRequireOneOf(
  d: ConstructDescriptor,
  options: Record<string, unknown>,
  path: string,
  ctx: Context
): void {
  const oneOf = d.requireOneOf;
  const type = d.type;
  if (oneOf !== undefined && oneOf.every((k) => options[k] == null)) {
    ctx.errors.push({
      path,
      message: `${type} options must specify at least one of ${oneOf.join(", ")}`,
    });
  }
}

function walkBaseFields(
  node: Record<string, unknown>,
  path: string,
  ctx: Context
): void {
  optionalField(node, "origin", path, ctx, walkOrigin);
  optionalField(node, "meta", path, ctx, walkMeta);
}

function walkOrigin(node: unknown, path: string, ctx: Context): void {
  if (!isObject(node)) {
    ctx.errors.push({ path, message: "origin must be an object" });
    return;
  }
  optionalField(node, "name", path, ctx, expectNameOrToken);
  optionalField(node, "stack", path, ctx, expectString);
  rejectUnknown(node, ["name", "stack"], path, ctx);
}

function walkMeta(node: unknown, path: string, _ctx: Context): void {
  if (!isObject(node)) {
    _ctx.errors.push({ path, message: "meta must be an object" });
    return;
  }
  // Meta is intentionally open — additional keys are reserved for future
  // passes. v0 doesn't enforce per-key shapes; that lands with the passes
  // that populate them.
}

// ---------------------------------------------------------------------------
// Field helpers
// ---------------------------------------------------------------------------

function expectField<T extends Record<string, unknown>>(
  obj: T,
  key: string,
  parentPath: string,
  ctx: Context,
  check: (value: unknown, path: string, ctx: Context) => void
): void {
  const childPath = `${parentPath}.${key}`;
  if (!(key in obj)) {
    ctx.errors.push({
      path: childPath,
      message: `required field "${key}" is missing`,
    });
    return;
  }
  check(obj[key], childPath, ctx);
}

function optionalField<T extends Record<string, unknown>>(
  obj: T,
  key: string,
  parentPath: string,
  ctx: Context,
  check: (value: unknown, path: string, ctx: Context) => void
): void {
  // Treat both `undefined` and explicit `null` as "absent". Python's
  // `to_dict()` emits `null` for several optional fields (data, zOrder,
  // ...) rather than omitting them.
  if (!(key in obj) || obj[key] === undefined || obj[key] === null) return;
  check(obj[key], `${parentPath}.${key}`, ctx);
}

function walkArray(
  v: unknown,
  path: string,
  ctx: Context,
  walkItem: (item: unknown, path: string, ctx: Context) => void
): void {
  if (!Array.isArray(v)) {
    ctx.errors.push({ path, message: "expected array" });
    return;
  }
  v.forEach((item, i) => walkItem(item, `${path}[${i}]`, ctx));
}

function rejectUnknown(
  obj: Record<string, unknown>,
  knownKeys: readonly string[],
  path: string,
  ctx: Context
): void {
  for (const k of Object.keys(obj)) {
    if (!knownKeys.includes(k)) {
      ctx.errors.push({
        path: `${path}.${k}`,
        message: `unknown field "${k}"; expected one of ${knownKeys.map((key) => JSON.stringify(key)).join(", ")}`,
      });
    }
  }
}

function expectString(value: unknown, path: string, ctx: Context): void {
  if (typeof value !== "string") {
    ctx.errors.push({
      path,
      message: `expected string, got ${typeNameOf(value)}`,
    });
  }
}

function expectNumber(value: unknown, path: string, ctx: Context): void {
  if (!isIRNumber(value)) ctx.errors.push({ path, message: notANumber(value) });
}

/**
 * A name field may be a string or a Python-bridge token sentinel
 * (`{__gofish_token, __tag}`) used to encode hygienic names across the
 * widget bridge. The deserializer resolves the sentinel to a runtime
 * Token at chart-build time.
 */
function expectNameOrToken(value: unknown, path: string, ctx: Context): void {
  if (typeof value === "string") return;
  if (
    typeof value === "object" &&
    value !== null &&
    typeof (value as any).__gofish_token === "string" &&
    typeof (value as any).__tag === "string"
  ) {
    return;
  }
  ctx.errors.push({
    path,
    message: `expected string or token sentinel, got ${typeNameOf(value)}`,
  });
}

function expectObject(value: unknown, path: string, ctx: Context): void {
  if (!isObject(value)) {
    ctx.errors.push({
      path,
      message: `expected object, got ${typeNameOf(value)}`,
    });
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** `value` as an error message shows it: JSON, with an instance of a
 *  class (an authored node or chart) shown by its class's name. Its own
 *  `toJSON`, which may be async and reject, is never called. */
function shown(value: unknown): string {
  const plain = (v: unknown): unknown => {
    if (typeof v !== "object" || v === null) return v;
    if (Array.isArray(v)) return v.map(plain);
    if (!isPlainObject(v)) return `<${v.constructor?.name ?? "object"}>`;
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, plain(x)]));
  };
  return JSON.stringify(plain(value));
}

function typeNameOf(value: unknown): string {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  return typeof value;
}

// Re-export imported types so consumers can chase them from one entry point.
export type {
  ChannelValue,
  CombinatorMarkIR,
  ConstraintIR,
  RelateClauseIR,
  CutMarkIR,
  DataIR,
  FrontendIRDocument,
  LabelIR,
  LeafMarkIR,
  MarkIR,
  Meta,
  OffsetMarkIR,
  Origin,
  RefMarkIR,
};
