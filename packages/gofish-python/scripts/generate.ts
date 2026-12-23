// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Frontend IR — /internals/frontend/serialization
// </gofish-wiki>

/**
 * Generates `packages/gofish-python/gofish/_generated.py` from the
 * gofish-ir frontend descriptor table
 * (`packages/gofish-ir/src/frontend/descriptors.ts`).
 *
 * Stage 2 of the Python-wrapper codegen design
 * (apps/docs/docs/internals/design/python-wrapper-codegen.md). Run via
 * `pnpm --filter gofish-python gen` (builds gofish-ir first). Do not hand-edit
 * the generated output — add/fix descriptor entries instead.
 *
 * What gets generated, and what stays hand-written in `gofish/ast.py`:
 *  - Closed-signature **leaf mark** factories (rect, circle, ellipse, petal,
 *    text, image, polygon, blank) — pure kwargs-collection + wire rename.
 *  - The five compositing operators + enclose/arrow **combinator-only**
 *    marks — pure kwargs-collection, named by their wire `type`.
 *  - `_opts(...) -> dict` **cores** for the dual-form constructs (spread,
 *    stack, scatter, group, table, tile, line, ribbon, layer) — the
 *    mechanical kwargs→dict half. The polymorphic
 *    operator-vs-combinator (or bag-vs-pairwise-vs-combinator) DISPATCH stays
 *    hand-written in `ast.py`, calling these cores (every generated
 *    function checks its bounded number fields at the call: `fieldChecks`).
 *    `_chart_opts` is the
 *    same kind of core for `chart(data, **options)` (CHART_OPTIONS), and
 *    `_label_opts` for `.label(accessor, **options)` (LABEL_OPTIONS).
 *  - `_OPTION_TYPES` + `_to_wire`: the key structure of each named option
 *    type (OPTION_TYPES) and the one interpreter that renames the keys of a
 *    nested option dict (`axes={"x": {"label": {"angle": 45}}}`) to wire keys by
 *    the field's declared type, raising TypeError on an undeclared key.
 *  - The strategy family modules, `gofish/<family>.py` (`tiling.py`,
 *    `overlap.py`, `curve.py`, `binning.py`, `calendar.py`), one factory per kind
 *    and per preset of the STRATEGIES table. Each builds
 *    `{"kind": ..., **params}` with snake_case keys, which `_to_wire` renames
 *    at the option the strategy is passed to (each family is an OPTION_TYPES
 *    entry). Each factory first checks its params at the call, from their
 *    types (`pyParamChecks`). A factory with no required param is made a
 *    bare kind (`_strategy.bare_kind`, #1133): `Curve.monotone` is the dict
 *    `Curve.monotone()` returns, and can be called to set options.
 *  - The Coord family module, `gofish/coord.py`: one factory per COORDS
 *    entry, written by the same family-module writer. Each builds the
 *    transform's `{"type": ..., **options}` wire config with camelCase keys
 *    (the `coord` option is not routed by `_to_wire`) and checks its params
 *    at the call. A coord is a function only, as in JS.
 * `derive`/`resolve`/`join` (real logic: RPC bridge, ref-shape narrowing,
 * DataFrame conversion), `field`/`datum`/`normalize`/`repeat`/`ref`/
 * `selectAll`, and the Color family module (`color.py`; see the note on
 * STRATEGIES) stay hand-written.
 */
import { readdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  LEAF_MARKS,
  COMBINATOR_MARKS,
  OPERATORS,
  COORDS,
  OPTION_TYPES,
  CHART_OPTIONS,
  PY_LEAF_BASE_KWARGS,
  PY_OPERATOR_BASE_KWARGS,
  LABEL_OPTIONS,
  STRATEGIES,
  pyKwarg,
  resolveFields,
  type ConstructDescriptor,
  type StrategyFamily,
  type FieldGroup,
  type FieldSpec,
  type FieldType,
  carriesChannel,
  pyType,
  refPyClass,
  AUTHORED_REFS,
  DESCRIPTOR_TABLES,
  taggedBranches,
  isChoiceBranch,
} from "gofish-ir/frontend";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT_FILE = join(HERE, "..", "gofish", "_generated.py");

/** The Python classes of the named types (`OPTION_TYPES`, `AUTHORED_REFS`):
 *  `percent(n)` builds a `LengthValue`, `field(x)` a `FieldAccessor`. */
const PY_CLASSES = [
  ...new Set(
    [
      ...Object.values(OPTION_TYPES).map((s) => s.pyClass),
      ...Object.values(AUTHORED_REFS).map((r) => r.pyClass),
    ].filter((c): c is string => c !== undefined)
  ),
].sort();

// ---------------------------------------------------------------------------
// small helpers
// ---------------------------------------------------------------------------

function pySig(name: string, f: FieldSpec): string {
  // Descriptor-required wire fields are required keyword arguments: missing
  // them raised a TypeError at construction in the old hand-written wrappers,
  // and the IR validator only warns for leaf marks — the signature is the
  // only early failure point.
  if (f.required) return `${name}: ${pyType(f.type)}`;
  return `${name}: Optional[${pyType(f.type)}] = None`;
}

function docLine(name: string, f: FieldSpec): string | null {
  if (!f.doc && f.default === undefined) return null;
  let text = f.doc ?? "";
  if (f.default !== undefined) {
    // JSON has no Infinity; the docs spell it as JS and Python read it.
    const shown =
      typeof f.default === "number" && !Number.isFinite(f.default)
        ? String(f.default)
        : JSON.stringify(f.default);
    text = text ? `${text} Default ${shown}.` : `Default ${shown}.`;
  }
  return `        ${name}: ${text}`;
}

/** field entries in a group, as [pyName, wireKey, spec][] preserving order.
 *  This pairing IS the snake→camel table: every generated function lists its
 *  `(wireKey, pyName)` pairs and builds the IR dict under the wire key, so a
 *  Python user types `stroke_width=` and the IR still says `strokeWidth`. */
function entries(fields: FieldGroup): Array<[string, string, FieldSpec]> {
  return Object.entries(fields).map(([fieldName, spec]) => [
    pyKwarg(fieldName),
    spec.wire ?? fieldName,
    spec,
  ]);
}

function pyStr(s: string): string {
  return JSON.stringify(s);
}

// ---------------------------------------------------------------------------
// nested option dicts
// ---------------------------------------------------------------------------

/** Whether a value of this type may be a Python dict that `_to_wire` has to
 *  route. A channel value may be a dict too (field(...), datum(...)), but
 *  `_to_wire` passes those through by their class, so a channel branch never
 *  competes with a union's dict-shaped branch. */
function acceptsDict(type: FieldType): boolean {
  switch (type.kind) {
    case "object":
    case "record":
    case "any":
      return true;
    case "ref":
      return type.name in OPTION_TYPES
        ? acceptsDict(OPTION_TYPES[type.name].type)
        : true;
    case "union":
      return type.options.some(acceptsDict);
    default:
      return false;
  }
}

/** The tagged shape of a union's dict-shaped branches,
 *  `("tagged", tag_key, {tag_value: branch_shape})`, or null when the
 *  branches are not a tagged union as gofish-ir reads one
 *  (`taggedBranches`: each an object tagged by the same field, `kind` or
 *  `_tag`, no two alike), the rule validation uses too. */
function taggedShape(branches: FieldType[], where: string): string | null {
  const tagged = taggedBranches(branches);
  if (tagged === null) return null;
  const entries = [...tagged.byTag].map(
    ([tag, branch]) => `${pyStr(tag)}: ${wireShape(branch, where) ?? "None"}`
  );
  return `("tagged", ${pyStr(tagged.key)}, {${entries.join(", ")}})`;
}

/** The keys a dict value of `type` must hold, and the keys it may hold, in
 *  Python spelling, or null when it must hold none. An object must hold its
 *  required fields, and a tagged union (`taggedBranches`) its tag. */
function dictKeys(
  type: FieldType
): { required: string[]; declared: Set<string> } | null {
  switch (type.kind) {
    case "object": {
      const keys = Object.entries(type.fields);
      const required = keys
        .filter(([, f]) => f.required === true)
        .map(([k]) => pyKwarg(k));
      return required.length === 0
        ? null
        : { required, declared: new Set(keys.map(([k]) => pyKwarg(k))) };
    }
    case "ref":
      return type.name in OPTION_TYPES
        ? dictKeys(OPTION_TYPES[type.name].type)
        : null;
    case "union": {
      const tagged = taggedBranches(type.options);
      if (tagged === null) return null;
      const declared = new Set<string>();
      for (const branch of type.options)
        for (const k of dictKeys(branch)?.declared ?? []) declared.add(k);
      return { required: [tagged.key], declared };
    }
    default:
      return null;
  }
}

/** The keyed shape of a union's dict-shaped branches,
 *  `("keyed", ((required_keys, branch_shape), ...))`, or null when they are
 *  not told apart by the keys they require: each branch must hold some key,
 *  and of any two branches, one requires a key the other does not take, so
 *  no dict is a value of both. A dict takes the branch whose required keys
 *  it holds (a `Pattern`, which requires its `kind`, beside a record of
 *  options that requires its `fill`). */
function keyedShape(branches: FieldType[], where: string): string | null {
  const keys = branches.map(dictKeys);
  if (keys.some((k) => k === null)) return null;
  const known = keys as { required: string[]; declared: Set<string> }[];
  const apart = (
    a: { required: string[] },
    b: { declared: Set<string> }
  ): boolean => a.required.some((k) => !b.declared.has(k));
  for (let i = 0; i < known.length; i++)
    for (let j = i + 1; j < known.length; j++)
      if (!apart(known[i], known[j]) && !apart(known[j], known[i])) return null;
  const entries = branches.map(
    (b, i) =>
      `((${known[i].required.map((k) => `${pyStr(k)},`).join(" ")}), ${wireShape(b, where) ?? "None"})`
  );
  return `("keyed", (${entries.join(", ")},))`;
}

/** The shape a dict value of a union takes: its one dict-shaped branch's,
 *  a ("class", ...) shape, a tagged one, or a keyed one (see
 *  {@link wireShape}). */
function dictShape(
  options: readonly FieldType[],
  where: string
): string | null {
  const dictBranches = options.filter(acceptsDict);
  const shapes = dictBranches.map((b) => wireShape(b, where));
  if (shapes.every((sh) => sh === null)) return null;
  if (dictBranches.length === 1) return shapes[0];
  // A branch whose named type has a Python class (`Length`: `percent(n)`
  // builds a `LengthValue`) takes an instance of that class; a plain
  // dict means one of the other branches.
  const classed = dictBranches.filter(
    (b) => b.kind === "ref" && refPyClass(b.name) !== undefined
  );
  const plain = dictBranches.filter((b) => !classed.includes(b));
  if (classed.length > 0 && plain.length > 0) {
    const byClass = classed.map(
      (b) =>
        `(${pyStr(refPyClass((b as { name: string }).name)!)}, ${wireShape(b, where) ?? "None"})`
    );
    const rest = wireShape({ kind: "union", options: plain }, where) ?? "None";
    return `("class", (${byClass.join(", ")},), ${rest})`;
  }
  const tagged = taggedShape(dictBranches, where);
  if (tagged !== null) return tagged;
  const keyed = keyedShape(dictBranches, where);
  if (keyed !== null) return keyed;
  throw new Error(
    `${where}: a union with more than one dict-shaped branch, one of ` +
      `them with option keys, and the branches are not told apart by ` +
      `distinct \`kind\` or \`_tag\` values or by the keys they require; ` +
      `a Python dict value could mean either.`
  );
}

/** Whether a value of `type` may be a list. */
function acceptsList(type: FieldType): boolean {
  switch (type.kind) {
    case "array":
    case "tuple":
      return true;
    case "ref":
      return (
        type.name in OPTION_TYPES && acceptsList(OPTION_TYPES[type.name].type)
      );
    case "union":
      return type.options.some(acceptsList);
    default:
      return false;
  }
}

/** The key structure of a field type, as the Python literal `_to_wire` reads,
 *  or null when a value of this type has no option keys to rename and passes
 *  through unchanged. Object fields use the same `pyKwarg` rule as top-level
 *  kwargs. A union contributes its one dict-shaped branch (a dict value can
 *  only mean that branch). When a union's dict branches mix named types
 *  with a Python class and types without one, the generator emits a
 *  `("class", ((py_class, shape), ...), rest)` shape: an instance of a class
 *  takes its branch, and any other value takes `rest`, the shape of the
 *  other dict branches (spread's `spacing` routes a `LengthValue` as a
 *  `Length` and a plain dict as a `Spacing`). Several
 *  dict-shaped branches are allowed only as a
 *  tagged union, as gofish-ir's `taggedBranches` reads one: each branch an
 *  object with a required string-literal `kind` (or each `_tag`) that no
 *  other branch takes, so `_to_wire` picks the branch by the dict's tag;
 *  or as a keyed union, its branches told apart by the keys each requires
 *  (`keyedShape`). Any other union with several dict-shaped branches would leave
 *  `_to_wire` guessing, so it fails generation. A list-shaped branch beside
 *  them makes an `("either", list, dict)` shape. A record's keys are data
 *  (column names, axis names), so only its values are walked. */
function wireShape(type: FieldType, where: string): string | null {
  switch (type.kind) {
    case "object": {
      const fields = Object.entries(type.fields).map(([name, spec]) => {
        const sub = wireShape(spec.type, `${where}.${name}`);
        return `${pyStr(pyKwarg(name))}: (${pyStr(spec.wire ?? name)}, ${sub ?? "None"})`;
      });
      return `("object", {${fields.join(", ")}})`;
    }
    case "ref": {
      const named = OPTION_TYPES[type.name];
      if (named !== undefined) {
        return wireShape(named.type, type.name) === null
          ? null
          : `("ref", ${pyStr(type.name)})`;
      }
      // A value of a type with a Python class (`field(...)` builds a
      // FieldAccessor) already carries the wire keys, so it passes through,
      // as does a value that holds marks (`Mark.to_dict` writes them).
      if (refPyClass(type.name) !== undefined) return null;
      if (AUTHORED_REFS[type.name]?.holdsNodes) return null;
      throw new Error(
        `${where}: t.ref("${type.name}") is neither a named option type ` +
          `(OPTION_TYPES in descriptors.ts) nor a known pass-through ref ` +
          `(a pyClass in AUTHORED_REFS). Declare it before Python takes it.`
      );
    }
    case "union": {
      // A `firstFit` choice (`t.choosable`) is a `FirstFit` value in Python,
      // never a dict or a list, so its branch is a shape around the rest's:
      // `_to_wire` writes a choice only where it meets one.
      const options = type.options.filter((o) => !isChoiceBranch(o));
      if (options.length < type.options.length)
        return `("choice", ${wireShape({ kind: "union", options }, where) ?? "None"})`;
      // A list value can only mean a list-shaped branch, and a dict value
      // only a dict-shaped one, so each is shaped apart. Unlike dicts, which
      // a tag or a class can tell apart, nothing tells two list branches
      // apart, so a union may have only one: with two, one branch's shape
      // would be applied to the other's values.
      const lists = options.filter(acceptsList);
      if (lists.length > 1)
        throw new Error(
          `${where}: a union with more than one list-shaped branch; a ` +
            `Python list value could mean either.`
        );
      const list = lists.length === 1 ? wireShape(lists[0], where) : null;
      const dict = dictShape(options, where);
      if (list === null) return dict;
      if (dict === null) return list;
      return `("either", ${list}, ${dict})`;
    }
    case "array": {
      const sub = wireShape(type.items, `${where}[]`);
      return sub === null ? null : `("array", ${sub})`;
    }
    case "tuple": {
      const subs = type.items.map((item, i) =>
        wireShape(item, `${where}[${i}]`)
      );
      return subs.every((sh) => sh === null)
        ? null
        : `("tuple", (${subs.map((sh) => sh ?? "None").join(", ")},))`;
    }
    case "record": {
      const sub = wireShape(type.valueType, `${where}[*]`);
      return sub === null ? null : `("record", ${sub})`;
    }
    default:
      return null;
  }
}

/** The Python expression a generated function stores under a field's wire
 *  key: the kwarg itself, or, for a nested option type, the kwarg with its
 *  keys renamed by `_to_wire`. */
function wireValue(py: string, spec: FieldSpec): string {
  const shape = wireShape(spec.type, py);
  const wired = shape === null ? py : `_to_wire(${shape}, ${py}, ${pyStr(py)})`;
  return carriesChannel(spec.type) ? `_channel(${wired})` : wired;
}

/** The `(wireKey, value)` pair lines a generated function loops over to
 *  build its IR dict. */
function renderPairs(ents: Array<[string, string, FieldSpec]>): string {
  return ents
    .map(
      ([py, wire, spec]) => `        (${pyStr(wire)}, ${wireValue(py, spec)}),`
    )
    .join("\n");
}

/** Whether a construct field's type is a number with bounds
 *  (`t.num({ min: 0, finite: true })`, a pixel clearance): a constraint the
 *  Python annotation does not state, so the generated function checks it at
 *  the call. */
const isBoundedNumber = (type: FieldType): boolean =>
  type.kind === "number" &&
  (type.min !== undefined ||
    type.exclusiveMin !== undefined ||
    type.max !== undefined ||
    type.exclusiveMax !== undefined ||
    type.finite === true ||
    type.integer === true);

/** The checks a construct's generated function runs on its bounded number
 *  fields when they are given (`pyParamChecks`, as a strategy factory runs on
 *  its params), so `enclose(clearance=-1)` fails at the Python call, as JS's
 *  `enclose({ clearance: -1 })` does at render. */
function fieldChecks(
  ents: Array<[string, string, FieldSpec]>,
  construct: string
): string[] {
  return ents
    .filter(([, , spec]) => isBoundedNumber(spec.type))
    .flatMap(([py, , spec]) => [
      `    if ${py} is not None:`,
      ...pyParamChecks(spec.type, py, `${construct}(${py}=...)`).map(
        (l) => `        ${l}`
      ),
    ]);
}

/** The fields of a construct's `_xxx_opts` core: its resolved fields (its
 *  own and the groups it includes) with the base kwargs of its kind
 *  (`debug`) on top. */
function optsCoreFields(d: ConstructDescriptor): FieldGroup {
  const base =
    d.kind === "leaf-mark" ? PY_LEAF_BASE_KWARGS : PY_OPERATOR_BASE_KWARGS;
  return { ...resolveFields(d), ...base };
}

/** Render an `_xxx_opts(...) -> dict` core: same kwargs-collection body as a
 *  leaf factory, but returns the dict instead of wrapping it in a Mark/Operator
 *  — used by hand-written dual-form dispatch in ast.py. Its errors name the
 *  call as `construct` (by default the function's name without `_` and
 *  `_opts`, so `_pack_combinator_opts` checks its fields as `pack(...)`).
 *  `requireOneOf`: fields of which at least one must be given. */
function renderOptsCore(
  fnName: string,
  fields: FieldGroup,
  doc?: string,
  {
    construct = fnName.replace(/^_/, "").replace(/(_combinator)?_opts$/, ""),
    requireOneOf,
  }: { construct?: string; requireOneOf?: readonly string[] } = {}
): string {
  const ents = entries(fields);
  const sig = ents.map(([py, , spec]) => pySig(py, spec)).join(", ");
  const docLines = ents
    .map(([py, , spec]) => docLine(py, spec))
    .filter(Boolean);
  const docstring = [
    `    """${doc ?? fnName}`,
    ...(docLines.length ? ["", "    Args:", ...docLines] : []),
    `    """`,
  ].join("\n");
  const pairs = renderPairs(ents);
  const oneOf = (requireOneOf ?? []).map(pyKwarg);
  const body = [
    ...(oneOf.length > 0
      ? [
          `    if ${oneOf.map((py) => `${py} is None`).join(" and ")}:`,
          `        raise ValueError(${pyStr(`${construct} requires at least one of ${oneOf.join(", ")}`)})`,
        ]
      : []),
    ...fieldChecks(ents, construct),
    `    opts: Dict[str, Any] = {}`,
    `    for _k, _v in [`,
    pairs,
    `    ]:`,
    `        if _v is not None:`,
    `            opts[_k] = _v`,
    `    return opts`,
  ].join("\n");
  return [`def ${fnName}(*, ${sig}) -> Dict[str, Any]:`, docstring, body].join(
    "\n"
  );
}

/** Combinator-only mark that always takes children + a small options set
 *  (the five compositing operators, enclose, arrow). */
function renderCombinatorFactory(opts: {
  pyName: string;
  wireType: string;
  doc?: string;
  fields: FieldGroup;
}): string {
  const { pyName, wireType, doc, fields } = opts;
  const ents = entries(fields);
  const sigParts = ents.map(([py, , spec]) => pySig(py, spec));
  const sig = sigParts.length
    ? `children: List["Mark"], *, ${sigParts.join(", ")}`
    : `children: List["Mark"]`;
  const docLines = ents
    .map(([py, , spec]) => docLine(py, spec))
    .filter(Boolean);
  const docstring = [
    `    """${doc ?? pyName}`,
    ...(docLines.length ? ["", "    Args:", ...docLines] : []),
    `    """`,
  ].join("\n");
  let body: string;
  if (ents.length === 0) {
    body = `    return Mark(${pyStr(wireType)}, _children=list(children))`;
  } else {
    const pairs = renderPairs(ents);
    body = [
      ...fieldChecks(ents, pyName),
      `    kwargs: Dict[str, Any] = {}`,
      `    for _k, _v in [`,
      pairs,
      `    ]:`,
      `        if _v is not None:`,
      `            kwargs[_k] = _v`,
      `    return Mark(${pyStr(wireType)}, _children=list(children), **kwargs)`,
    ].join("\n");
  }
  return [`def ${pyName}(${sig}) -> Mark:`, docstring, body].join("\n");
}

// ---------------------------------------------------------------------------
// build the module
// ---------------------------------------------------------------------------

const parts: string[] = [];

parts.push(`# GENERATED by packages/gofish-python/scripts/generate.ts from gofish-ir
# descriptors — do not edit; run \`pnpm --filter gofish-python gen\`.
"""Mechanical factory layer generated from the gofish-ir frontend descriptor
table (packages/gofish-ir/src/frontend/descriptors.ts). See
apps/docs/docs/internals/design/python-wrapper-codegen.md.

\`gofish/ast.py\` imports from here for the constructs whose Python body is
pure kwargs-collection + wire-key rename; dispatch logic (dual-form
operator-vs-combinator, ref-shape narrowing, DataFrame conversion, the
lambda/RPC bridge) stays hand-written there.
"""

from __future__ import annotations

import math
from typing import TYPE_CHECKING, Any, Dict, List, Literal, Optional

from . import ast as _ast
from .ast import Mark, _channel

if TYPE_CHECKING:
    from .ast import ${PY_CLASSES.join(", ")}
`);

// --- Nested option dicts ------------------------------------------------------
// One table entry per named option type (OPTION_TYPES), and one fixed
// interpreter. Each generated function passes a kwarg whose declared type has
// option keys through `_to_wire` with that type's shape.
parts.push(
  "\n# --- Nested option dicts -----------------------------------------------------\n"
);
{
  const optionTypes = Object.entries(OPTION_TYPES)
    .map(([name, spec]) => [name, wireShape(spec.type, name)] as const)
    .filter(([, shape]) => shape !== null)
    .map(([name, shape]) => `    ${pyStr(name)}: ${shape},`);
  parts.push(
    [
      `# The key structure of each named option type (descriptors.ts OPTION_TYPES):`,
      `# ("object", {py_key: (wire_key, shape)}), ("ref", name), ("array", shape),`,
      `# ("tuple", (shape, ...)), ("record", value_shape),`,
      `# ("tagged", tag_key, {tag_value: shape}),`,
      `# ("keyed", ((required_keys, shape), ...)),`,
      `# ("class", ((py_class, shape), ...), rest_shape),`,
      `# ("either", list_shape, dict_shape); None passes a value through.`,
      `_OPTION_TYPES: Dict[str, Any] = {`,
      ...optionTypes,
      `}`,
      ``,
      ``,
      `def _to_wire(shape: Any, value: Any, path: str) -> Any:`,
      `    """Rename the keys of a nested option value from Python to wire spelling.`,
      ``,
      `    \`shape\` is the value's declared type, compiled from the descriptor table,`,
      `    so only declared option keys are renamed (a snake_case key to its`,
      `    camelCase wire key, by the same rule as top-level kwargs). A key the`,
      `    type does not declare raises TypeError, as an unknown kwarg does.`,
      `    Record keys (column names,`,
      `    axis names) and values of any other type pass through unchanged. A`,
      `    tagged union picks its branch by the dict's tag key (\`kind\`); a missing`,
      `    or unknown tag raises TypeError. A keyed union picks the branch whose`,
      `    required keys the dict holds; a dict holding none of them raises`,
      `    TypeError. A channel value built by field(...) or`,
      `    datum(...), or a unit called with a value, is a dict already in wire`,
      `    form, so it passes through too:`,
      `    that is how a \`dims\` entry tells a channel value from an interval.`,
      `    A ("class", ...) shape routes an instance of a named type's class (a`,
      `    LengthValue from percent(n)) to that type's shape, and any other value`,
      `    to the rest. An ("either", ...) shape routes a list to its list shape`,
      `    and any other value to its dict shape. A ("choice", ...) shape also takes`,
      `    a first_fit(...) choice, written as its wire form with each alternative`,
      `    shaped by the rest; anywhere else a choice raises TypeError.`,
      `    """`,
      `    if isinstance(value, _ast.FirstFit):`,
      `        while shape is not None and shape[0] == "ref":`,
      `            shape = _OPTION_TYPES[shape[1]]`,
      `        if shape is None or shape[0] != "choice":`,
      `            raise _ast._no_choice(path)`,
      `        return value.to_wire(lambda alt: _to_wire(shape, alt, path))`,
      `    if shape is None or value is None:`,
      `        return value`,
      `    if isinstance(value, (_ast.FieldAccessor, _ast.DatumValue, _ast.UnitValue)):`,
      `        return value`,
      `    kind = shape[0]`,
      `    if kind == "ref":`,
      `        return _to_wire(_OPTION_TYPES[shape[1]], value, path)`,
      `    if kind == "choice":`,
      `        return _to_wire(shape[1], value, path)`,
      `    if kind == "class":`,
      `        for cls, sub in shape[1]:`,
      `            if isinstance(value, getattr(_ast, cls)):`,
      `                return _to_wire(sub, value, path)`,
      `        return _to_wire(shape[2], value, path)`,
      `    if kind == "either":`,
      `        return _to_wire(shape[1] if isinstance(value, (list, tuple)) else shape[2], value, path)`,
      `    if kind == "object":`,
      `        if not isinstance(value, dict):`,
      `            return value`,
      `        fields = shape[1]`,
      `        out: Dict[str, Any] = {}`,
      `        for key, item in value.items():`,
      `            if key not in fields:`,
      `                hint = next(`,
      `                    (py for py, (wire, _) in fields.items() if wire == key),`,
      `                    None,`,
      `                )`,
      `                raise TypeError(`,
      `                    f"{path} got an unexpected key {key!r}"`,
      `                    + (f" (did you mean {hint!r}?)" if hint else "")`,
      `                    + f"; expected one of {', '.join(map(repr, fields))}"`,
      `                )`,
      `            wire, sub = fields[key]`,
      `            out[wire] = _to_wire(sub, item, f"{path}[{key!r}]")`,
      `        return out`,
      `    if kind == "tagged":`,
      `        if not isinstance(value, dict):`,
      `            return value`,
      `        tag, branches = shape[1], shape[2]`,
      `        expected = ", ".join(map(repr, branches))`,
      `        if tag not in value:`,
      `            raise TypeError(f"{path} is missing the key {tag!r}; expected {tag!r} to be one of {expected}")`,
      `        branch = value[tag]`,
      `        if not isinstance(branch, str) or branch not in branches:`,
      `            raise TypeError(f"{path}[{tag!r}] got an unexpected value {branch!r}; expected one of {expected}")`,
      `        return _to_wire(branches[branch], value, path)`,
      `    if kind == "keyed":`,
      `        if not isinstance(value, dict):`,
      `            return value`,
      `        for required, sub in shape[1]:`,
      `            if all(k in value for k in required):`,
      `                return _to_wire(sub, value, path)`,
      `        expected = " or ".join("/".join(map(repr, required)) for required, _ in shape[1])`,
      `        raise TypeError(f"{path} holds none of the keys its forms require; expected {expected}")`,
      `    if kind == "record":`,
      `        if not isinstance(value, dict):`,
      `            return value`,
      `        return {`,
      `            key: _to_wire(shape[1], item, f"{path}[{key!r}]")`,
      `            for key, item in value.items()`,
      `        }`,
      `    if kind == "array":`,
      `        if not isinstance(value, (list, tuple)):`,
      `            return value`,
      `        return [_to_wire(shape[1], item, f"{path}[{i}]") for i, item in enumerate(value)]`,
      `    if kind == "tuple":`,
      `        if not isinstance(value, (list, tuple)):`,
      `            return value`,
      `        if len(value) != len(shape[1]):`,
      `            raise TypeError(f"{path} got {len(value)} items; expected {len(shape[1])}")`,
      `        return [`,
      `            _to_wire(sub, item, f"{path}[{i}]")`,
      `            for i, (sub, item) in enumerate(zip(shape[1], value))`,
      `        ]`,
      `    raise AssertionError(f"unknown shape kind {kind!r}")`,
    ].join("\n") + "\n"
  );
}

// --- Leaf marks -------------------------------------------------------------
const GENERATED_LEAF_MARKS = [
  "rect",
  "circle",
  "ellipse",
  "petal",
  "text",
  "image",
  "polygon",
  "blank",
  "region",
];

parts.push(
  "\n# --- Leaf marks -------------------------------------------------------------\n"
);
for (const name of GENERATED_LEAF_MARKS) {
  const d = LEAF_MARKS[name];
  // Every leaf mark also exposes the base kwargs (`debug`); a mark's own
  // declared field of the same name wins. Labeling is done exclusively via
  // the `.label(accessor, options?)` chain — no leaf-mark `label` kwarg.
  const fields = { ...PY_LEAF_BASE_KWARGS, ...resolveFields(d) };
  // The signature is closed: an undeclared kwarg is a TypeError (#1007).
  const ents = entries(fields);
  const sig = ents.map(([py, , spec]) => pySig(py, spec)).join(", ");
  const docLines = ents
    .map(([py, , spec]) => docLine(py, spec))
    .filter(Boolean);
  const docstring = [
    `    """${d.doc ?? name}`,
    ...(docLines.length ? ["", "    Args:", ...docLines] : []),
    `    """`,
  ].join("\n");
  const pairs = renderPairs(ents);
  const bodyLines = [
    ...fieldChecks(ents, name),
    `    _kw: Dict[str, Any] = {}`,
    `    for _k, _v in [`,
    pairs,
    `    ]:`,
    `        if _v is not None:`,
    `            _kw[_k] = _v`,
  ];
  bodyLines.push(`    return Mark(${pyStr(d.type)}, **_kw)`);
  parts.push(
    [`def ${name}(*, ${sig}) -> Mark:`, docstring, bodyLines.join("\n")].join(
      "\n"
    ) + "\n"
  );
}

// --- Combinator-only marks --------------------------------------------------
parts.push(
  "\n# --- Combinator-only marks ---------------------------------------------------\n"
);
const COMBINATOR_ONLY = [
  "union",
  "intersect",
  "subtract",
  "exclude",
  "atop",
  "position",
  "arrow",
  "attach",
];
for (const wireType of COMBINATOR_ONLY) {
  const d = COMBINATOR_MARKS[wireType];
  parts.push(
    renderCombinatorFactory({
      pyName: pyKwarg(wireType),
      wireType: d.type,
      doc: d.doc,
      fields: resolveFields(d),
    }) + "\n"
  );
}

// --- Dual-form operator/combinator cores ------------------------------------
parts.push(
  "\n# --- Dual-form cores (dispatch stays hand-written in ast.py) -----------------\n"
);
const DUAL_FORM_OPERATOR_CORES: Array<[string, string]> = [
  ["spread", "_spread_opts"],
  ["stack", "_stack_opts"],
  ["scatter", "_scatter_opts"],
  ["group", "_group_opts"],
  ["table", "_table_opts"],
  ["tile", "_tile_opts"],
  ["pack", "_pack_opts"],
  // Operator-only, like group: the wrapper in ast.py takes `by` and `dir`.
  ["partition", "_partition_opts"],
];
for (const [opType, fnName] of DUAL_FORM_OPERATOR_CORES) {
  const d = OPERATORS[opType];
  parts.push(renderOptsCore(fnName, optsCoreFields(d), d.doc) + "\n");
}

// The combinator form of a dual-form wrapper gets its own core from its
// COMBINATOR_MARKS entry, which adds combinator-only fields (`key`) to the
// operator's. Both kinds of core take the operator base kwargs (`debug`).
for (const name of ["tile", "spread", "stack"]) {
  const d = COMBINATOR_MARKS[name];
  parts.push(
    renderOptsCore(`_${name}_combinator_opts`, optsCoreFields(d), d.doc) + "\n"
  );
}

// `.label(accessor, **options)` on Mark and Operator: the label options.
parts.push(
  renderOptsCore(
    "_label_opts",
    LABEL_OPTIONS,
    "Options of one .label(accessor, **options) call."
  ) + "\n"
);

// line/ribbon/enclose: same field list for bag/pairwise/combinator forms.
for (const name of ["line", "ribbon", "enclose"]) {
  const d = LEAF_MARKS[name];
  parts.push(renderOptsCore(`_${name}_opts`, optsCoreFields(d), d.doc) + "\n");
}

// layer (marks form): key, transform, box + boxDims.
{
  const d = COMBINATOR_MARKS["layer"];
  parts.push(renderOptsCore("_layer_opts", resolveFields(d), d.doc) + "\n");
}

// Constraint.align(refs, **options), ...: each constraint's options (the
// `constraint` descriptor table). The hand-written Constraint methods in
// ast.py take the refs first and pass their options through these cores,
// named `_<type>_constraint_opts` so a constraint never shares a name with
// a combinator core (`position` is both).
for (const d of Object.values(DESCRIPTOR_TABLES.constraint)) {
  const fields = resolveFields(d);
  if (Object.keys(fields).length === 0) continue;
  parts.push(
    renderOptsCore(`_${d.type}_constraint_opts`, fields, d.doc, {
      construct: `Constraint.${pyKwarg(d.type)}`,
      requireOneOf: d.requireOneOf,
    }) + "\n"
  );
}

// chart(data, **options): the chart-level options (CHART_OPTIONS).
parts.push(
  renderOptsCore(
    "_chart_opts",
    CHART_OPTIONS,
    "Chart-level options for chart(data, **options)."
  ) + "\n"
);

writeFileSync(OUT_FILE, parts.join("\n").replace(/\n{3,}/g, "\n\n\n") + "\n");
console.log(`wrote ${OUT_FILE}`);

// ---------------------------------------------------------------------------
// Strategy families: one module per family, gofish/<family>.py
// ---------------------------------------------------------------------------

/** A preset param value as a Python literal. */
function pyLiteral(v: unknown): string {
  if (v === Infinity) return "math.inf";
  if (v === -Infinity) return "-math.inf";
  if (typeof v === "boolean") return v ? "True" : "False";
  if (typeof v === "string" || typeof v === "number") return JSON.stringify(v);
  throw new Error(`no Python literal for preset value ${JSON.stringify(v)}`);
}

/** A Python f-string whose text is `text` taken literally, followed by the
 *  f-string source `tail` (`{v!r}`). */
function pyFStr(text: string, tail: string): string {
  return `f${JSON.stringify(text)
    .replace(/[{}]/g, (c) => c + c)
    .slice(0, -1)}${tail}"`;
}

/** The Python class a strategy param of a named type is checked as (a
 *  `LengthValue`, which `percent(n)` and `fr(k)` build); the family module
 *  imports it (`refClasses`). Its fields are checked where JS reads it. */
function checkedClass(name: string): string {
  const cls = refPyClass(name);
  if (cls === undefined)
    throw new Error(`no Python check for a ref to ${name}`);
  return cls;
}

/** A param type in words, for the error messages: `a finite number >= 0`,
 *  `one of "blue", "quasi", "uniform"`, `a number >= 0 or "silverman"`. */
function describeType(type: FieldType): string {
  switch (type.kind) {
    case "number":
      return `a${type.finite ? " finite" : ""} ${type.integer ? "whole number" : "number"}${[
        type.min !== undefined ? ` >= ${type.min}` : "",
        type.exclusiveMin !== undefined ? ` > ${type.exclusiveMin}` : "",
        type.max !== undefined ? ` <= ${type.max}` : "",
        type.exclusiveMax !== undefined ? ` < ${type.exclusiveMax}` : "",
      ]
        .filter((b) => b !== "")
        .join(" and")}`;
    case "record":
      return "a dict";
    case "object":
      return `a dict with the keys ${Object.keys(type.fields).map(pyKwarg).join(", ")}`;
    case "tuple":
      return `a list or tuple of ${type.items.length} items: ${type.items.map(describeType).join(", ")}`;
    case "array":
      if (isTable(type)) return "a table (a list of dict rows, or a dataframe)";
      return `a list${type.minItems !== undefined ? ` of at least ${type.minItems} item${type.minItems === 1 ? "" : "s"}` : ""}, each item ${describeType(type.items)}${type.uniqueItems ? ", no item twice" : ""}`;
    case "string":
      return "a str";
    case "boolean":
      return "a bool";
    case "enum":
      return type.values.length === 1
        ? JSON.stringify(type.values[0])
        : `one of ${type.values.map((v) => JSON.stringify(v)).join(", ")}`;
    case "union":
      return type.options.map(describeType).join(" or ");
    case "ref":
      return `a ${checkedClass(type.name)}`;
    default:
      throw new Error(`no Python check for a ${type.kind} strategy param`);
  }
}

/** The Python type test for one branch of a param type, by the Python type
 *  its values have: number (an int or float, not a bool), str, or bool. */
function pyTypeTest(type: FieldType, v: string): string {
  switch (type.kind) {
    case "number":
      return type.integer
        ? `isinstance(${v}, int) and not isinstance(${v}, bool)`
        : `isinstance(${v}, (int, float)) and not isinstance(${v}, bool)`;
    case "string":
    case "enum":
      return `isinstance(${v}, str)`;
    case "boolean":
      return `isinstance(${v}, bool)`;
    case "object":
    case "record":
      return `isinstance(${v}, dict)`;
    case "array":
      return `isinstance(${v}, list)`;
    case "tuple":
      return `isinstance(${v}, (list, tuple))`;
    case "ref":
      return `isinstance(${v}, ${checkedClass(type.name)})`;
    default:
      throw new Error(`no Python check for a ${type.kind} strategy param`);
  }
}

/** Whether a param type is a table: an array of rows, each a record. A
 *  Python factory takes any table `to_records` reads (a list of dict rows,
 *  or a dataframe) and puts it on the wire as dict rows. */
function isTable(type: FieldType): boolean {
  return type.kind === "array" && type.items.kind === "record";
}

/** The ValueError checks for a value already known to be of `type`'s Python
 *  type: a number's bounds (NaN is never a number on the wire, as in JS),
 *  an enum's values. `whole` is the param's full type, for the message. */
function pyValueChecks(
  type: FieldType,
  whole: FieldType,
  v: string,
  label: string
): string[] {
  const fail = (cond: string, text: string) => [
    `if ${cond}:`,
    `    raise ValueError(${pyFStr(`${label} ${text}, got `, `{${v}!r}`)})`,
  ];
  switch (type.kind) {
    case "number":
      return [
        // A Python int is always finite.
        ...(type.integer
          ? []
          : type.finite
            ? fail(`not math.isfinite(${v})`, "must be finite")
            : fail(`math.isnan(${v})`, "must not be NaN")),
        ...(type.min !== undefined
          ? fail(`${v} < ${type.min}`, `must be >= ${type.min}`)
          : []),
        ...(type.exclusiveMin !== undefined
          ? fail(
              `${v} <= ${type.exclusiveMin}`,
              `must be > ${type.exclusiveMin}`
            )
          : []),
        ...(type.max !== undefined
          ? fail(`${v} > ${type.max}`, `must be <= ${type.max}`)
          : []),
        ...(type.exclusiveMax !== undefined
          ? fail(
              `${v} >= ${type.exclusiveMax}`,
              `must be < ${type.exclusiveMax}`
            )
          : []),
      ];
    case "array":
      // A table's rows are data; any other list is checked item by item.
      if (isTable(type)) return [];
      return [
        ...(type.minItems !== undefined
          ? fail(
              `len(${v}) < ${type.minItems}`,
              `must have at least ${type.minItems} item${type.minItems === 1 ? "" : "s"}`
            )
          : []),
        ...(type.uniqueItems
          ? fail(
              `any(${v}[i] in ${v}[:i] for i in range(len(${v})))`,
              "must not hold an item twice"
            )
          : []),
        `for ${v}_item in ${v}:`,
        ...pyParamChecks(type.items, `${v}_item`, `${label} item`).map(
          (l) => `    ${l}`
        ),
      ];
    case "tuple":
      // Its length, then each item by its own type.
      return [
        ...fail(
          `len(${v}) != ${type.items.length}`,
          `must have ${type.items.length} items`
        ),
        ...type.items.flatMap((item, i) => [
          `${v}_${i} = ${v}[${i}]`,
          ...pyParamChecks(item, `${v}_${i}`, `${label}[${i}]`),
        ]),
      ];
    case "object": {
      // Its keys, then each value by its own type. A key is snake_case, as
      // in any nested option dict.
      const fields = Object.entries(type.fields);
      const keys = fields.map(([f]) => pyKwarg(f));
      const known = `(${keys.map(pyStr).join(", ")}${keys.length === 1 ? "," : ""})`;
      return [
        `for _key in ${v}:`,
        `    if _key not in ${known}:`,
        `        raise TypeError(${pyFStr(`${label} got an unexpected key `, `{_key!r}; expected ${keys.join(", ")}"`.slice(0, -1))})`,
        ...fields.flatMap(([f, spec]) => {
          const key = pyKwarg(f);
          // The value is bound to a name first: an f-string cannot hold a
          // quoted subscript before Python 3.12.
          const at = `${v}_${key}`;
          const sub = `${label}['${key}']`;
          return [
            ...(spec.required
              ? [
                  `if ${pyStr(key)} not in ${v}:`,
                  `    raise TypeError(${pyStr(`${label} is missing the key '${key}'`)})`,
                ]
              : []),
            `if ${pyStr(key)} in ${v}:`,
            `    ${at} = ${v}[${pyStr(key)}]`,
            ...pyParamChecks(spec.type, at, sub).map((l) => `    ${l}`),
          ];
        }),
      ];
    }
    case "enum":
      return fail(
        `${v} not in (${type.values.map((s) => JSON.stringify(s)).join(", ")}${type.values.length === 1 ? "," : ""})`,
        `must be ${describeType(whole)}`
      );
    default:
      return [];
  }
}

/** The eager checks a strategy factory runs on one param `v`, from the
 *  param's descriptor type, so a bad value fails at the Python call: a
 *  TypeError when its Python type is not one the param admits, a ValueError
 *  when it is but the value is out of range. The same constraints as the JS
 *  `checkStrategy`, which reads the same STRATEGIES table. The branches of a
 *  union are told apart by Python type. */
function pyParamChecks(type: FieldType, v: string, label: string): string[] {
  // A param that holds marks (enclose's `avoiding`) is checked where JS
  // reads it: its marks have no Python type test.
  if (type.kind === "ref" && AUTHORED_REFS[type.name]?.holdsNodes) return [];
  // A channel param (a pattern's `color`: a color, a field name, `field()`
  // or a lambda) is read over the rows where JS reads it, as a mark's
  // channel is.
  if (type.kind === "channel") return [];
  const branches = type.kind === "union" ? [...type.options] : [type];
  const tests = branches.map((b) => pyTypeTest(b, v));
  if (new Set(tests).size !== tests.length)
    throw new Error(
      `${label}: two branches of a strategy param share a Python type`
    );
  const typeError = `raise TypeError(${pyFStr(`${label} must be ${describeType(type)}, got `, `{type(${v}).__name__}`)})`;
  const indent = (lines: string[]) => lines.map((l) => `    ${l}`);
  if (branches.length === 1)
    return [
      `if not ${tests[0].includes(" and ") ? `(${tests[0]})` : tests[0]}:`,
      `    ${typeError}`,
      ...pyValueChecks(type, type, v, label),
    ];
  return [
    ...branches.flatMap((b, i) => {
      const checks = pyValueChecks(b, type, v, label);
      return [
        `${i === 0 ? "if" : "elif"} ${tests[i]}:`,
        ...indent(checks.length ? checks : ["pass"]),
      ];
    }),
    `else:`,
    `    ${typeError}`,
  ];
}

/** How the members of a family module spell the dict they build. */
interface FamilyWire {
  /** The key that names the choice: a strategy's `kind`, a coord's `type`. */
  tag: "kind" | "type";
  /** The param keys: `"snake"` for the snake_case kwarg names, which the
   *  option the dict is passed to renames to wire keys (`_to_wire`, by the
   *  family's OPTION_TYPES entry), as for any nested option dict; `"wire"`
   *  for the camelCase wire keys themselves, for a family whose option
   *  `_to_wire` does not route (`coord` is `t.any`). */
  keys: "snake" | "wire";
  /** A member with no required param is also a value as it is (a bare
   *  kind, #1133), as the JS family's members are. */
  bare: boolean;
}

/** The Python classes a param type names: each ref with a Python class, at
 *  any depth of a union. */
function refClasses(type: FieldType): string[] {
  if (type.kind === "union") return type.options.flatMap(refClasses);
  if (type.kind === "ref") {
    const cls = refPyClass(type.name);
    return cls === undefined ? [] : [cls];
  }
  return [];
}

/** One member of a family: a function that builds the family's dict. */
interface FamilyFactory {
  family: string;
  /** The Python function name. */
  name: string;
  /** The value of the dict's tag key. */
  tag: string;
  params: FieldGroup;
  /** Param values, by field name, this member sets before the caller's. */
  preset: Record<string, unknown>;
  doc: string;
  /** The params that are positional-only, in order; the rest are
   *  keyword-only (`StrategyKind.positional`, `ConstructDescriptor.positional`). */
  positional: readonly string[];
}

/** One member of a family module. It checks each param at the call, from
 *  its descriptor type (`pyParamChecks`), then builds `{tag: ..., **params}`
 *  with only the params set, so the defaults stay on the JS side. A table
 *  param is read into dict rows, and a tuple param goes on the wire as a
 *  list. */
function renderFamilyFactory(wire: FamilyWire, f: FamilyFactory): string {
  const { family, name, tag, params, preset, doc, positional } = f;
  for (const p of positional)
    if (!Object.hasOwn(params, p))
      throw new Error(`${family}.${name}: no param ${p}`);
  const keyOf = (field: string) =>
    wire.keys === "snake" ? pyKwarg(field) : (params[field].wire ?? field);
  // The positional params come first, in their order.
  const fields = [
    ...positional,
    ...Object.keys(params).filter((field) => !positional.includes(field)),
  ];
  const ents = fields.map(
    (field) => [field, pyKwarg(field), params[field]] as const
  );
  // A preset value is this factory's default for that param.
  const docLines = ents
    .map(([field, py, spec]) =>
      docLine(py, field in preset ? { ...spec, default: preset[field] } : spec)
    )
    .filter(Boolean);
  const docstring = docLines.length
    ? [`    """${doc}`, "", "    Args:", ...docLines, `    """`].join("\n")
    : `    """${doc}"""`;
  const head = [
    `${pyStr(wire.tag)}: ${pyStr(tag)}`,
    ...Object.entries(preset).map(
      ([field, value]) => `${pyStr(keyOf(field))}: ${pyLiteral(value)}`
    ),
  ].join(", ");
  const bare =
    wire.bare && Object.values(params).every((spec) => !spec.required)
      ? [`@bare_kind(${pyStr(family)})`]
      : [];
  if (ents.length === 0) {
    return [
      ...bare,
      `def ${name}() -> Dict[str, Any]:`,
      docstring,
      `    return {${head}}`,
    ].join("\n");
  }
  const checks = ents.flatMap(([field, py, spec]) => {
    // An optional param is checked when it is given; a required one always,
    // so None, which is no value of it, is a TypeError at the call.
    const lines = pyParamChecks(
      spec.type,
      py,
      positional.includes(field)
        ? `${family}.${name}(${py})`
        : `${family}.${name}(${py}=...)`
    );
    // A tuple, once checked, goes on the wire as a list.
    const all =
      spec.type.kind === "tuple" ? [...lines, `${py} = list(${py})`] : lines;
    return [
      // A table is read into dict rows first (a dataframe, or a list of
      // rows), when there is one.
      ...(isTable(spec.type)
        ? [
            `    if ${py} is not None:`,
            `        from .arrow_utils import to_records`,
            `        ${py} = to_records(${py})`,
          ]
        : []),
      // A param with no Python check (one that holds marks) adds no lines.
      ...(all.length === 0
        ? []
        : spec.required
          ? all.map((l) => `    ${l}`)
          : [`    if ${py} is not None:`, ...all.map((l) => `        ${l}`)]),
    ];
  });
  const body = [
    ...checks,
    `    out: Dict[str, Any] = {${head}}`,
    `    for _k, _v in [`,
    ...ents.map(([field, py]) => `        (${pyStr(keyOf(field))}, ${py}),`),
    `    ]:`,
    `        if _v is not None:`,
    `            out[_k] = _v`,
    `    return out`,
  ].join("\n");
  const sigs = ents.map(([, py, spec]) => pySig(py, spec));
  const n = positional.length;
  const paramList = (
    n === 0
      ? [`*`, ...sigs]
      : sigs.length === n
        ? [...sigs, `/`]
        : [...sigs.slice(0, n), `/`, `*`, ...sigs.slice(n)]
  ).join(", ");
  return [
    ...bare,
    `def ${name}(${paramList}) -> Dict[str, Any]:`,
    docstring,
    body,
  ].join("\n");
}

/** The first line of every family module this script writes, and of no other
 *  file. After writing, the script removes any `gofish/*.py` that starts with
 *  it and was not written in this run: the module of a family that was
 *  renamed or deleted. `_generated.py` and the hand-written modules never
 *  start with it, so they are never removed. */
const FAMILY_MODULE_MARKER =
  "# GENERATED family module: `pnpm --filter gofish-python gen` deletes it once its family is gone.";

/** The family modules written in this run, by file name. */
const writtenFamilyModules = new Set<string>();

/** Write `gofish/<module>.py`, the module the package binds as `family`:
 *  one function per factory. */
function writeFamilyModule(opts: {
  family: string;
  /** The family's doc, the module docstring's first paragraph. */
  doc: string;
  /** The descriptor table it is generated from, for the header. */
  table: string;
  wire: FamilyWire;
  factories: FamilyFactory[];
}): void {
  const { family, doc, table, wire, factories } = opts;
  // The module is the family's name in lowercase. A Python package's
  // submodule and its attribute share one name, so a family module named
  // like a construct would replace that construct on import. The naming rule
  // forbids the clash (`descriptors.test.ts` checks it); this is a backstop.
  const lower = family.toLowerCase();
  const clash = (
    [
      ["operator", OPERATORS],
      ["mark", LEAF_MARKS],
      ["mark", COMBINATOR_MARKS],
    ] as const
  ).find(([, table]) => Object.hasOwn(table, lower));
  if (clash !== undefined)
    throw new Error(
      `[gofish-python gen] the strategy family ${family} clashes with the ` +
        `${clash[0]} ${lower}: importing gofish.${lower} would replace it. ` +
        `Rename one of them (apps/docs/docs/internals/design/api-design.md).`
    );
  const example = factories[0].name;
  const bareExample = wire.bare
    ? factories.find((f) =>
        Object.values(f.params).every((spec) => !spec.required)
      )?.name
    : undefined;
  const functions = factories.map((f) => renderFamilyFactory(wire, f));
  const code = functions.join("\n\n\n");
  const typing = ["Any", "Dict", "Literal", "Optional"].filter(
    (n) => n === "Any" || n === "Dict" || code.includes(`${n}[`)
  );
  // The classes the checks test against (`isinstance(gap, LengthValue)`),
  // imported at run time: the package imports `.ast` before any family.
  const classes = [
    ...new Set(
      factories.flatMap((f) =>
        Object.values(f.params).flatMap((spec) => refClasses(spec.type))
      )
    ),
  ].sort();
  const keys =
    wire.keys === "snake"
      ? [
          `snake_case param keys; the option it is passed to renames them to the`,
          `camelCase wire keys.`,
        ]
      : [`camelCase wire keys; the JS side rebuilds the value from it.`];
  const source = [
    FAMILY_MODULE_MARKER,
    `# GENERATED by packages/gofish-python/scripts/generate.ts from the gofish-ir`,
    `# ${table} table — do not edit; run \`pnpm --filter gofish-python gen\`.`,
    `"""`,
    `The \`\`${family}\`\` family. ${doc}`,
    ``,
    `The package binds this module as \`\`${family}\`\`, so \`\`${family}.${example}\`\` and`,
    `\`\`from gofish.${lower} import ${example}\`\` reach the same member. Each member`,
    `returns a plain dict, \`\`{"${wire.tag}": ..., **params}\`\`, with`,
    ...keys,
    `Mirrors JS \`\`gofish-graphics/${lower}\`\`.`,
    ...(bareExample !== undefined
      ? [
          ``,
          `A kind with no required option is a value as it is, and calling it sets`,
          `options: \`\`${family}.${bareExample}\`\` is \`\`${family}.${bareExample}()\`\` (#1133).`,
        ]
      : []),
    `"""`,
    ``,
    ...(code.includes("math.") ? [`import math`] : []),
    `from typing import ${typing.join(", ")}`,
    ...(bareExample !== undefined || classes.length > 0 ? [``] : []),
    ...(bareExample !== undefined ? [`from ._strategy import bare_kind`] : []),
    ...(classes.length > 0 ? [`from .ast import ${classes.join(", ")}`] : []),
    ``,
    `__all__ = [${factories.map((f) => pyStr(f.name)).join(", ")}]`,
    ``,
    ``,
    code,
    ``,
  ].join("\n");
  const outFile = join(HERE, "..", "gofish", `${lower}.py`);
  writeFileSync(outFile, source);
  writtenFamilyModules.add(`${lower}.py`);
  console.log(`wrote ${outFile}`);
}

// The strategy families: gofish/<family>.py, one factory per kind and per
// preset of the STRATEGIES table.
for (const [family, spec] of Object.entries(STRATEGIES) as Array<
  [string, StrategyFamily]
>) {
  writeFamilyModule({
    family,
    doc: spec.doc,
    table: "STRATEGIES",
    wire: { tag: "kind", keys: "snake", bare: true },
    factories: [
      ...Object.entries(spec.kinds).map(([kind, k]) => ({
        family,
        name: pyKwarg(kind),
        tag: kind,
        params: k.params,
        preset: {},
        doc: k.doc,
        positional: k.positional ?? [],
      })),
      ...Object.entries(spec.presets ?? {}).map(([name, p]) => ({
        family,
        name: pyKwarg(name),
        tag: p.kind,
        params: spec.kinds[p.kind].params,
        preset: p.values,
        doc: p.doc,
        positional: [],
      })),
    ],
  });
}

// The Coord family: gofish/coord.py, one factory per COORDS entry. Its
// members are functions only, as in JS.
writeFamilyModule({
  family: "Coord",
  doc: "The coordinate transforms of a chart's or a layer's ``coord`` option.",
  table: "COORDS",
  wire: { tag: "type", keys: "wire", bare: false },
  factories: Object.entries(COORDS).map(([type, d]) => ({
    family: "Coord",
    name: pyKwarg(type),
    tag: type,
    params: resolveFields(d),
    preset: {},
    doc: d.doc ?? "",
    positional: d.positional === undefined ? [] : [d.positional],
  })),
});

// Remove the family modules no family wrote in this run (a family renamed or
// deleted), so the CI freshness check sees a tracked one's deletion. Only a
// file whose first line is FAMILY_MODULE_MARKER is a family module.
const GOFISH_DIR = join(HERE, "..", "gofish");
for (const name of readdirSync(GOFISH_DIR)) {
  if (!name.endsWith(".py") || writtenFamilyModules.has(name)) continue;
  const file = join(GOFISH_DIR, name);
  const firstLine = readFileSync(file, "utf8").split("\n", 1)[0];
  if (firstLine !== FAMILY_MODULE_MARKER) continue;
  unlinkSync(file);
  console.log(`removed stale family module ${file}`);
}
