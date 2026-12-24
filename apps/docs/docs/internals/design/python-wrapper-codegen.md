---
title: "Design Space: Generating the Python Wrapper"
section: Speculative Notes
order: 62
status: stable
---

# Design space: generating the Python wrapper from a single source of truth

Today the Python wrapper is written by hand (in practice: by AI, feature by
feature), following the six-step round-trip checklist in `CLAUDE.md`. That
checklist exists because one construct is currently described in **at least
six hand-maintained places**: the JS factory, the deserializer registry, the
parity harness switch, three IR-schema encodings (`schema.ts`, `validate.ts`,
`jsonSchema.ts`), and the Python factory. This doc surveys how much of that
could be generated mechanically, from what source, and what the options are.

## What the audit found

**The Python wrapper** (`packages/gofish-python/gofish/`, ~3,460 LOC):

- Of 45 public names, **~29 (~64%) are purely mechanical**: kwargs collected
  into a `{"type": tag, **opts}` dict, sometimes with a wire-key rename
  (`from_` → `"from"`, `intersect` → `"inside"`). These total well under 500
  LOC and are exactly what a generator would emit.
- The **majority of LOC is infrastructure** a generator would keep hand-written:
  `Mark`/`ChartBuilder`/`LayerBuilder` copy-on-write plumbing, `_RefProxy`
  attribute magic, `DatumValue` arithmetic (`datum(v) + 6`), the derive/lambda
  RPC bridge, the widget/traitlets layer, DataFrame⇄Arrow conversion, and the
  179-line d3 `bin` port (needed only because `derive()` runs in Python and
  must byte-match JS bin edges).
- Confirmed **avoidable elaboration** (the wrapper does more than a shallow
  port needs):
  - `_wire_layer_tier` re-derives the `.layer()` auto-naming + `selectAll`
    rewiring in Python, even though JS's `LayerBuilder` can own that logic
    (since done: a chain crosses as its own `layer-chain` IR and JS rebuilds
    it through the real `LayerBuilder`).
  - `RelatableMark.relate` re-implemented the JS
    `collectConstraintRefs` tree-walk so callbacks got refs synchronously.
    (Since removed: the callback now gets one ref per declared parameter
    without a default, and JS resolves the names at layout.)
  - The empty-placeholder Arrow table construction is copy-pasted ~4×.
  - Four wire-name tables (Porter-Duff-style compositing renames, constraint
    type strings, mark type strings, operator type strings) are hand-copied
    from `schema.ts`.

**The IR schema** (`packages/gofish-ir/src/frontend/`):

- The three encodings are genuinely hand-duplicated, not derived, and are
  **already drifting**: `OPERATOR_TYPES` includes `"treemap"` but the
  `OperatorIR` union and the JSON Schema enum omit it. (Resolved during
  implementation — see § What shipped below. The fix went the opposite
  direction from what this drift suggests: `treemap` isn't a stray
  `OPERATOR_TYPES` entry to delete, it's confirmed as a genuine dual-form
  operator (`.flow(treemap(...))`, grounded in a real Python story that
  sizes tiles with `h: "fare"`), so the fix added a `TreemapOperator`
  member to the `OperatorIR` union and the JSON Schema enum instead of
  removing it from `OPERATOR_TYPES`.)
- Richness is asymmetric. **Operators** are fully typed, doc-commented
  discriminated interfaces in `schema.ts` — an excellent codegen source.
  **Leaf marks are deliberately open** (`[key: string]: unknown`): per-shape
  channel lists (rect's `w,h,fill,rx,…,theta,r`) exist only in the JS factory
  option types — which are inline `FancyDims<T>` unions, not clean exported
  interfaces — and are hand-mirrored in Python. **Coord transforms aren't in
  the IR at all** (they ride the untyped chart `options` bag), even though
  their TS option types (`PolarOptions`) are ironically the _cleanest_
  extraction targets in the codebase (exported alias, JSDoc per field,
  visible defaults).
- The emitted JSON Schema (`dist/frontend/v0.json`) is the _least_ rich
  encoding — a flat option bag per operator, no per-mark fields — so
  "generate from the JSON Schema" à la Altair does not work on today's
  artifact without enriching it first.

## Prior art

- **Altair** is the canonical precedent: its entire low-level API
  (`schema/core.py`, `channels.py`) is generated from the Vega-Lite JSON
  Schema by a ~custom script (`tools/generate_schema_wrapper.py` +
  `schemapi`), with docstrings taken from schema `description` fields; the
  ergonomic `alt.Chart` layer (`api.py`) is hand-written on top.
- **Plotly.py** does the same from plotly.js's `plot-schema.json`
  (`codegen/` emits `graph_objs/` + `validators/`; `basedatatypes.py` is the
  hand-written residue).
- **Both commit the generated Python** to the repo — pip-installability
  without a JS toolchain, IDE navigation, and reviewable diffs on schema
  bumps. Regeneration is a maintainer script + a "never hand-edit generated
  files" rule. This is the community norm; nobody generates at build time.
- **No off-the-shelf tool fits.** `datamodel-code-generator` / `quicktype`
  emit validation-model _classes_, not kwargs factory _functions_; TypeSpec
  targets RPC clients and would be a second source-of-truth DSL; nobody ships
  a TS-types→Python-kwargs generator. Every real precedent is a small custom
  generator (a few hundred lines) walking a schema-like artifact — which is
  the part AI-generated well once, and then never needs AI again.
- Negative result worth noting: **pyecharts and the anywidget ecosystem are
  fully hand-written**. Codegen pays off when the schema churns and is
  centrally owned — which `git log` says is exactly our situation (#617,
  #637, #642, #654 all reshaped the IR recently).

## The design space

### Option A — descriptor table as the single source (recommended)

Add one declarative table to `gofish-ir`, e.g. `descriptors.ts`: one entry
per construct (operator, mark, coord transform, constraint) listing
`{ type, kind, fields: [{ name, wireName?, pyName?, type, required?,
default?, doc }] }`, where `type` is a small type DSL (`"string"`,
`"number"`, `enum(...)`, `channel`, `axes`, …).

Generate from it:

1. **Python factories** (`gofish/_generated.py`, checked in) — kwargs
   signatures, wire-key renames (`from_`→`"from"` comes from
   `pyName`/`wireName`, killing the hand-copied rename tables), docstrings
   from `doc`.
2. **`jsonSchema.ts`** — per-construct `$defs` instead of today's flat bag.
3. **`validate.ts`'s per-type field checks** — either generated, or better,
   replaced by a ~100-line generic interpreter that walks the descriptor
   (types like `"x"|"y"` enums and `number | [number, number]` are exactly
   what the current imperative checks re-state).
4. **`schema.ts` types** — generated so TS consumers keep real types; or
   keep `schema.ts` authored and check it against the table in CI.
5. Optionally the **deserializer registry maps** and the **parity harness
   switch** — or make both generic (construct-by-type keyed off the table),
   deleting two more checklist steps.

The CLAUDE.md checklist steps 2a, 3, and 4 collapse to "add one descriptor
entry"; the AI/manual work per feature drops to the genuinely novel parts.
This is the Altair architecture with the source of truth moved from a JSON
Schema to a richer native table (we need defaults, dual naming, and doc
text — JSON Schema can carry those but a TS table is easier to author and
typecheck).

Cost: designing the small type DSL; a one-time enumeration decision for
marks (below); ~a few hundred lines of generator (plain script, run via
`pnpm --filter gofish-ir gen`, guarded by a CI `check-gen` exactly like the
existing `check-ir-schema` / `check-backlinks` pattern).

### Option B — extract from `schema.ts` via the TS compiler API

Skip the new table; point ts-morph at the existing interfaces and emit
Python. Works today for operators and constraints; marks fall back to
`**kwargs`; coord transforms could be extracted from their (clean) option
types in `gofish-graphics`.

Cheaper to start, but: TS types can't carry defaults or Python-specific
kwarg names without inventing JSDoc tag conventions (a worse table); it
leaves the `validate.ts`/`jsonSchema.ts` triplication untouched; and it
inherits `schema.ts`'s gaps. Fine as a proof of concept, but it converges
on Option A the moment you want docstrings and renames.

### Option C — Altair-literal: generate from the emitted JSON Schema

Only viable after enriching `jsonSchema.ts` to per-construct `$defs` — at
which point the enrichment work _is_ Option A's table, just written in a
clumsier language. Mentioned for completeness; not recommended as the
driver (though A naturally produces a rich JSON Schema as one of its
outputs, which external tooling gets for free).

### Option D — don't generate; make the wrapper too thin to need it

Push the shallow-port ideal to its limit: a generic
`def _op(type, **kwargs)` / `_mark(type, **kwargs)` plus a ~50-line
name→wire-tag table, and move the remaining Python-side elaboration
(layer wiring, constraint walk) to JS. Nearly zero drift surface, but
users lose signatures, autocomplete, and docstrings — the things that make
a Python API feel native — and the IR triplication remains. Not
recommended alone, but its _refactor half_ is the right first step for
every option.

## The mark-channel decision — resolved: enumerated (closed)

Leaf marks are open-world in the IR today, but they aren't _really_ open on
the JS side either: a mark's channels are exactly the destructured options of
its factory plus the `FancyDims` box channels (plus, at the time, the coord
aliases in a hand-kept `KNOWN_ALIAS_KEYS`). Everything else is silently
ignored. Case in point, found while grounding this doc: **the Python `rect()`
of the time exposed `rs=` and `ts=` kwargs that exist nowhere in JS** (the
real alias names were `rSize`/`thetaSize`) — they serialize, pass the
open-world validator, and are dropped on the floor at render. A closed list
turns that class of bug into an autocomplete error.

Decision: **enumerate channels per mark in the descriptor**, built up
incrementally. Two things keep the maintenance cost low:

- **Shared field groups.** Most channels aren't per-mark. `boxDims` (the
  `FancyDims` channels: `x, cx, x2, w, emX, y, cy, y2, h, emY, dims`) and
  `paint` (`fill, stroke, strokeWidth, opacity`) and `withEffect` (`effect`) are declared once
  and included by reference; a mark entry then lists only its genuinely own
  fields (rect: `rx, ry, aspectRatio`).
- **An explicit escape hatch instead of open kwargs.** If raw SVG
  passthrough is ever needed, it gets one named kwarg (e.g. `svg={...}` /
  a `style` dict), not `**kwargs` — autocomplete and closed-world checking
  survive.

**Axis names are the first such escape hatch (#838).** A coordinate space
declares names for its axes (polar `theta`/`r`, geo `lon`/`lat`), and any
coordinate space, including one a user writes, may declare new ones. A closed
signature cannot list names that only exist at render time, and the earlier
approach (the four polar names as top-level kwargs, from a hand-kept list)
drifted: geo's `lon`/`lat` were silently dropped. So the names moved into one
named kwarg, `dims={...}`, on the box-dims marks and on `scatter`. Its keys
are open (`t.record(t.ref("AxisDimsValue"))`, a dict in Python; the values
are still checked), and every
other kwarg stays closed. The top-level `x/y/w/h` keys keep working in every
coordinate space, where they mean axis 0 and axis 1.

Strictness rolled out gradually: the generated Python signatures were closed
immediately (that's where autocomplete lives); `validate.ts` warned rather
than rejecting unknown leaf-mark fields until the enumerated lists had been
proven against the story corpus. That flip has now happened: the validator
has one mode, and an unknown field is an error everywhere.

## What a descriptor entry looks like

Grounded in the real factories (`graphicalOperators/spread.tsx`,
`shapes/rect.tsx`, `dims.ts`). The table is plain TS data in
`packages/gofish-ir/src/frontend/descriptors.ts`, typechecked against a
small field-type DSL (`t.*`):

```ts
// Shared field groups — declared once, included by reference.
const boxDims = group({
  x: ch.pos("Left edge position."),        cx: ch.pos("Center x."),
  x2: ch.pos("Right edge position."),      w: ch.size("Width."),
  emX: { type: t.boolean, doc: "Embed x in the parent's x space." },
  y: ch.pos(), cy: ch.pos(), y2: ch.pos(), h: ch.size(),
  emY: { type: t.boolean },
  // Axis names a coordinate space declares — resolved by resolveAliases.
  dims: { type: t.record(t.ref("AxisDimsValue")) },
});

const paint = group({
  fill:        ch.color("Fill color, or a field name for a color scale."),
  stroke:      ch.color("Stroke color. Defaults to `fill`."),
  strokeWidth: { type: t.number, default: 0 },
  opacity:     { type: t.number, default: 1 },
  effect:      { type: t.union(t.ref("Effect"), t.array(t.ref("Effect"))),
                 doc: "A filter over this whole drawing." },
});

// --- an operator entry ---------------------------------------------------
operator("spread", {
  doc: "Arrange children along `dir` with spacing, aligning them on the cross axis.",
  fields: {
    by:          { type: t.string, doc: "Field to partition rows by." },
    dir:         { type: t.enum("x", "y"), required: true },
    spacing:     { type: t.number, default: 8, doc: "Gap between children, px." },
    alignment:   { type: t.alignment, default: "baseline" },
    sharedScale: { type: t.boolean, default: false },
    mode:        { type: t.enum("edge", "center"), default: "edge" },
    reverse:     { type: t.boolean, default: false },
    glue:        { type: t.boolean, default: false,
                   doc: "Stack semantics: children glued, sizes sum; spacing forced to 0." },
    axes:        { type: t.ref("AxesOptions") },
  },
});

// --- a mark entry ---------------------------------------------------------
mark("rect", {
  doc: "A rectangle. Box geometry via the shared dims channels.",
  include: [boxDims, paint],
  fields: {
    rx:          { type: t.number, default: 0, doc: "Corner radius, x." },
    ry:          { type: t.number, default: 0 },
    aspectRatio: { type: t.number,
                   doc: "w/h ratio to enforce; the constraining axis wins when both are data-driven." },
  },
  // base fields (key, name, label, zOrder, translate, constraints) are implicit
});

// --- a rename entry (kills the hand-copied tables) -------------------------
mark("inside", {
  pyName: "intersect",          // Python spells it intersect(); wire type stays "inside"
  kind: "combinator",
  doc: "Clip the lower layers to the top layer's silhouette.",
  fields: { ... },
});
```

`ch.size(doc?)` / `ch.pos(doc?)` / `ch.color(doc?)` / `ch.raw(inner, doc?)`
are shorthand for `{ type: t.channel(inner, infer) }`, a `ChannelValue` slot
accepting a literal, a field name, or a `datum()` wrapper. `infer` is how the
JS mark infers the value (sum, mean, color scale, or as is); the JS mark
factories' channel maps are generated from it. The Python kwarg for a field
is its name in snake case (`strokeWidth` becomes `stroke_width`), computed by
one function, `pyKwarg`, which adds a trailing underscore when the name is a
Python keyword (`line`'s `from` field becomes `from_`).

From the `rect` entry the generator emits, mechanically:

```python
def rect(*, debug: Optional[bool] = None,
         x: Optional[int | float | str] = None, cx: Optional[int | float | str] = None,
         x2: Optional[int | float | str] = None,
         w: Optional[int | float | str | LengthValue] = None, em_x: Optional[bool] = None,
         y: Optional[int | float | str] = None, cy: Optional[int | float | str] = None,
         y2: Optional[int | float | str] = None,
         h: Optional[int | float | str | LengthValue] = None, em_y: Optional[bool] = None,
         dims: Optional[dict] = None,
         fill: Optional[str] = None, stroke: Optional[str] = None,
         stroke_width: Optional[float] = None, opacity: Optional[float] = None,
         effect: Optional[dict | list] = None, key: Optional[str] = None,
         rx: Optional[float] = None, ry: Optional[float] = None,
         aspect_ratio: Optional[float] = None,
         inset: Optional[float | LengthValue] = None) -> Mark:
    """A rectangle. Box geometry via the shared dims channels.

    Args:
        ...
        rx: Corner radius, x. Default: `ry`, or 0 when neither is given.
        aspect_ratio: w/h ratio to enforce; the constraining axis wins when both are data-driven.
        ...
    """
    _kw: Dict[str, Any] = {}
    for _k, _v in [
        ("debug", debug),
        ("x", _channel(x)),
        ...
        ("w", _channel(_to_wire(("ref", "Length"), w, "w"))),
        ("emX", em_x),
        ...
        ("strokeWidth", stroke_width),
        ("effect", _to_wire(("ref", "Effect"), effect, "effect")),
        ...
    ]:
        if _v is not None:
            _kw[_k] = _v
    return Mark("rect", **_kw)
```

plus a `Rect` `$def` in the JSON Schema (closed property list), the
`knownFields` row + typed checks in the validator, and the `LeafMarkIR`
member type in `schema.ts` — one authored entry, four generated artifacts.
Note the first emitted signature was the hand-written `rect()` of the time
minus its two phantom kwargs (`rs`, `ts`) and plus the four coord aliases it
was missing — i.e., the generator's first diff already fixed real drift.
Those four aliases have since folded into `dims` (see above).

## Recommended staging

1. **Shallow-port refactor (no codegen yet).** Move `_wire_layer_tier`'s
   auto-naming/`selectAll` wiring JS-side (done: the chain is its own
   `layer-chain` IR); evaluate doing the same for the relate ref-walk;
   dedupe the placeholder-Arrow helper. Shrinks and regularizes the residue
   so the generated/hand-written boundary is clean.
2. **Descriptor table + Python generator** for operators, constraints,
   coord transforms, and permissive marks. Generated file checked in;
   `pnpm gen` + CI check. Delete the four hand-copied rename/type tables.
3. **Retarget `jsonSchema.ts` + `validate.ts`** (generate or interpret from
   the table); fix the `treemap` drift in passing. Update the
   `/internals/frontend/serialization` essay (it currently documents the
   hand-written-triplication state).
4. **Optional, incremental:** enumerate mark channels; generify the
   deserializer registry and parity-harness switch off the same table.

Steps 1–2 alone get the stated goal ("~80% generated, Python as a dumb
pass-through"); 3–4 are where the checklist itself starts shrinking.

## Hand-written residue (permanent, by design)

Callback/lambda bridge (`derive`, mark-fn, accessor sentinels), widget +
RPC + save/display, DataFrame⇄Arrow, `DatumValue`
arithmetic, `_RefProxy`, the builder chain itself (`.flow/.mark/.layer/…` —
thin methods over generated factories), and the d3 `bin` port (until/unless
binning becomes a declarative operator resolved JS-side, which would delete
it; #1058 did, with `field(x).bin(p)`).

## What shipped

Stages 1–3 of the recommended staging above landed (three commits:
`a1d83ddc`, `7f7ce088`, `f2b3f3b0`):

- **The descriptor table** (`packages/gofish-ir/src/frontend/descriptors.ts`)
  — one authored entry per operator, leaf mark, combinator mark, and coord
  transform, in the `t.*`/`ch.*` field-type DSL sketched above.
  `validate.ts` was retargeted to interpret it generically (operators keep
  their original exact accept/reject behavior; leaf marks only warn,
  never reject, for a gradual rollout — see the caveat in the
  [Frontend IR](/internals/frontend/serialization) essay) and
  `jsonSchema.ts` now builds its per-operator and per-leaf-mark `$defs`
  from the same table. The `treemap` drift this doc flagged was fixed the
  direction described in § What the audit found above: `TreemapOperator`
  joined the `OperatorIR` union rather than `"treemap"` being stripped out
  of `OPERATOR_TYPES`.
- **The generated Python factory layer**
  (`packages/gofish-python/gofish/_generated.py`, emitted by
  `packages/gofish-python/scripts/generate.ts`, `pnpm --filter
gofish-python gen`, CI-checked for freshness). Net about -450 lines in
  the Python package; the four hand-copied wire-name tables (compositing
  renames, constraint/mark/operator type strings) are gone, replaced by
  descriptor lookups. Two real drift bugs were fixed as a byproduct: the
  hand-written `rect()` had phantom `rs=`/`ts=` kwargs that don't exist in
  JS (the real names were then `rSize`/`thetaSize`) and silently dropped on the
  floor at render; `text()` had a phantom `fontWeight` and a phantom
  `label` kwarg and was missing its box-dims channels. IR for all 161
  Python stories was verified byte-identical across the change.
- **`.layer()` wiring moved JS-side** via a new `{type: "previous-tier"}`
  `DataIR` variant (an empty `chart()` scope inside a `.layer(...)` chain
  now serializes as that sentinel instead of Python pre-minting a tier
  name and rewriting to `selectAll`); JS's own `LayerBuilder.wireTiers()`
  — the same path a native JS chain runs — derives the auto-naming and
  wiring on both reconstruction sites (the `fromJSON` registry and the
  parity harness). 160/160 Python stories stayed DOM-identical to their
  JS counterparts. A latent pyarrow-22 crash on the empty-placeholder
  Arrow path was fixed in passing (deduped into one
  `empty_placeholder_arrow_bytes()` helper using `schema.empty_table()`).

- **Snake case Python names.** Every option a Python user types is in
  snake case, as PEP 8 expects (`stroke_width`, `font_size`,
  `padding_inner`), and the two camel case functions became `select_all`
  and `create_name`. The wire format did not change: it stays in camel
  case, so the Python IR is byte-identical to before. The mapping is one
  function, `pyKwarg(fieldName)` in `descriptors.ts`: a field's Python
  name is its name in snake case, with a trailing underscore when that is a
  Python keyword (`from` becomes `from_`). The
  generator emits each generated function's `(wireKey, pyName)` pairs, so
  each function builds its IR dict under the camel case wire key, and a
  camel case kwarg is a `TypeError`. The docs options tables call the same
  `pyKwarg`, so a Python page shows the names a user types. Hand-written
  wrappers (`.label()`, `line`, `ribbon`, the dual-form dispatchers) take
  `**options` and pass them to a generated core (`_label_opts` from
  `LABEL_OPTIONS`, `_line_opts`, ...), so they never rename by hand. To route the `spread` combinator and the `stack` operator and
  combinator through generated cores (before, they passed their kwargs to
  the wire unchecked), `OPERATORS.spread` and `OPERATORS.stack` now declare
  the box position `x`/`y` (as `tile` does), and their combinator
  entries declare `key`. The `Constraint.*` methods (`align`,
  `distribute`, `position`, `nest`) keep their refs-first signatures and
  build their options with `_<type>_constraint_opts` cores generated from
  the `constraint` descriptor table (`CONSTRAINTS`). A core raises when
  none of its entry's `requireOneOf` keys is given. Only a constraint sets
  `requireOneOf` (descriptors.test checks), since no other core reads it.

- **Snake case keys in nested option dicts.** The keys a user types inside
  a nested option dict are in snake case too:
  `curve={"kind": "perfectArrows", "pad_end": 12}`. The conversion follows the declared
  type, not the dict. `descriptors.ts` gained `OPTION_TYPES`, which
  declares `AxesOptions` and `AxisOptions` in the `t.*` type language, and
  `CHART_OPTIONS`, the chart-level options. The generator compiles each
  field's type into a Python literal of its key structure and emits one
  interpreter, `_to_wire`, that renames declared keys with `pyKwarg` and
  raises `TypeError` on any other key, as an unknown kwarg does. `chart()`
  now calls a generated `_chart_opts` core, so its keywords are checked as
  well, and so does the chart-tier `layer([chart1, chart2], **options)`.
  A `first_fit([...])` value in an option field that takes one
  (`t.choosable`) is a `FirstFit` object, not a dict, so the generator writes
  the field's shape as `("choice", shape)`, and `_to_wire` writes a `FirstFit`
  there as its wire form, each alternative shaped by `shape`. Anywhere else a
  `FirstFit` raises `TypeError`.
  Keys that are data are never touched: a `record` type's keys (`dims` axis names, a palette's map keyed by
  category) and a field typed `any` (a `coord` config) pass through
  unchanged. A union with several dict branches is allowed only when it is
  tagged (gofish-ir's `taggedBranches`): each branch is an object with a
  required `kind` string literal (or each a `_tag` one, as a `Color` scale
  is), not a ref to a named option type, the tag values do not overlap, and
  `_to_wire` picks the branch by the dict's tag (`tile`'s `tiling`
  strategies). A union whose dict branches are told apart by the keys each
  requires is keyed (`("keyed", ...)`): each branch must hold some key, and
  of any two branches one requires a key the other does not take, so
  `_to_wire` picks the branch whose required keys the dict holds (a
  `background` is a `Pattern`, which requires its `kind`, or a record that
  requires its `fill`). A union whose dict branches
  mix a type with a Python class (`Length`, built by `percent(n)`) and
  types without one is told apart by class: a `LengthValue` takes the
  `Length` branch and a plain dict the other (spread's `spacing` routes a
  dict as a `Spacing`). A union with one list branch beside its dict
  branch routes a list to the list branch (`("either", ...)`), so a
  palette's paints are checked as a list and as a map. Any other such union
  fails generation. The JSON Schema and the validator read the same `OPTION_TYPES`
  entries, which replaced their hand-written axes shapes; those had fallen
  behind the JS type and lacked `side` and `labelAngle`. See
  [§ Generating the Python factory layer](/internals/frontend/serialization#generating-the-python-factory-layer).

- **Closed signatures on every leaf mark (#1007).** `circle`, `ellipse`,
  `petal`, and `blank` used to end in an open `**kwargs` that sent any
  unknown key to the wire unchanged. That let a camel case name through
  (`circle(fillOpacity=0.6)`) and sent a snake case one unconverted, which
  JS then ignored. The four now have closed signatures like every other
  generated factory, so an unknown kwarg is a `TypeError`. The one key a
  story used that the descriptors lacked, `fillOpacity`, is now a real
  option: JS `Ellipse` paints it as `fill-opacity`, `circle` passes it
  through, and both descriptors declare it (`fill_opacity` in Python). The
  bar chart template stories pass `circle` as the custom mark, and the
  template calls it with `h` or `w`, which `circle` did not take. `circle`
  now takes `ellipse`'s box dimensions, and `w` or `h` sets its diameter
  (#851); the stories pass a small mark function that draws a dot at the
  value (`circle({ r: 5, cy: h })`). No escape hatch was needed.

- **The last unchecked option surfaces (#1010).** `dims` values are
  checked: `AxisInterval` and `AxisDimsValue` moved into `OPTION_TYPES`,
  replacing their hand-written JSON Schema `$defs` and validator walker.
  `_to_wire` passes a `field(...)` or `datum(...)` value through by its
  class, since it is already in wire form, so a channel branch no longer
  counts against the one-dict-branch rule and any other dict in a `dims`
  entry is an interval whose keys are checked. On the JS side, a channel
  value that is an untagged object is now an error, which is what lets the
  validator's generic union walk read such an object only as an interval.
  The validator walks `ChartIR.options` against `CHART_OPTIONS`, the JSON
  Schema emits a `ChartOptions` `$def` for it, and the `chart` reference
  pages build their options table from it with `::: gofish-ref ChartOptions`
  instead of a hand-written copy. The JSON Schema now writes every
  descriptor union as `anyOf`, matching the validator's "any branch"
  reading (a `datum(...)` object fits both branches of `AxisDimsValue`).
  The `axes` option of `.render(...)` was already converted in the widget
  constructor; a test now covers it on charts, marks, and layers.

- **One validator mode.** The validator's permissive mode is gone: an
  unknown field is an error on the envelope, on operators, on leaf marks
  (no longer a warning), and in a combinator mark's `options`. The Python
  bridge fields the renderer reads (`__scope`, `__datum`, `__key`) are
  declared in `MARK_BASE_FIELDS`. Every Python story validates.

**Deliberately deferred**, not follow-up bugs:

- **The relate ref-walk** (`RelatableMark.relate`'s Python-side
  mirror of `collectConstraintRefs`) — kept hand-written at the time, pending
  a loud unknown/duplicate-ref guard JS-side. That guard now exists
  (`validateOperands`, #819), and the walk is gone: Python passes one ref
  per callback parameter without a default and JS resolves and checks the names at layout.
- **Generifying the deserializer registry** off the descriptor table
  (option 5 in § Option A above). Since done (#691): the registry is one
  wire-type-to-factory table looked up through the descriptor's kind, with
  four hand-written operator builders, and the emitter filters each
  construct's options through its descriptor. A test fails when the table
  and the descriptors disagree. The parity harness no longer has its own
  switch: it renders through the same deserializer as the widget
  (`Serialize.renderIR`).
- **Closing the `spread`/`stack`/`scatter` operator-vs-combinator `w`/`h`
  schema drift** — the low-level combinator forms accept explicit `w`/`h`
  passthrough that the fluent operators' IR doesn't expose; `descriptors.ts`
  documents this as IR truth rather than resolving it (see the `NOTE`
  comments on `OPERATORS.spread`/`OPERATORS.stack`).
