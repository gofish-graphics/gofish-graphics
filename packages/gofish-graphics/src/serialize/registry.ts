// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Frontend IR — /internals/frontend/serialization
// </gofish-wiki>

/**
 * The factory table and the {@link DeriveBridge} contract used by the
 * frontend-IR deserializer.
 *
 * The deserializer turns a {@link Frontend.FrontendIRDocument} into a live
 * GoFish `ChartBuilder` / `Mark` graph. Each construct the descriptor table
 * declares is rebuilt by one factory, looked up by its wire `type`
 * ({@link rebuild}); the `derive` operator and any `{__gofish_lambda}`
 * sentinels invoke a caller-supplied bridge (a Python host: the notebook
 * widget or the parity harness).
 */

// Source-module imports (not `../lib`) — `lib.ts` re-exports this module,
// so importing back through `lib.ts` would create a cycle that resolves at
// module-load. Importing directly from each source module keeps the
// dependency graph acyclic.
import {
  ribbon,
  enclose,
  atop,
  blank,
  circle,
  derive,
  filter,
  resolve as resolveOp,
  join as joinOp,
  selectAll,
  intersect,
  layer,
  line,
  log,
  subtract,
  union,
  rect,
  exclude,
  type ChartBuilder,
  type Mark,
  type Operator,
} from "../ast/marks/chart";
import { ellipse } from "../ast/shapes/ellipse";
import { petal } from "../ast/shapes/petal";
import { polygon } from "../ast/shapes/polygon";
import { text } from "../ast/shapes/text";
import { image } from "../ast/shapes/image";
import { region } from "../ast/shapes/region";
import { spread, stack } from "../ast/graphicalOperators/spread";
import { scatter } from "../ast/graphicalOperators/scatter";
import { group } from "../ast/graphicalOperators/group";
import { table } from "../ast/graphicalOperators/table";
import { arrow } from "../ast/graphicalOperators/arrow";
import { position } from "../ast/graphicalOperators/position";
import { tile } from "../ast/graphicalOperators/tile";
import { pack } from "../ast/graphicalOperators/pack";
import { partition } from "../ast/graphicalOperators/partition";
import { anchor, attach } from "../ast/marks/attach";
import { anchors } from "../ast/marks/anchors";
// `cut` (the pure slice primitive, returns an array of slice node promises)
// and `cutMark` (the expand-mark form) — the deserializer dispatches
// between them by context: a `cut` IR node used as a chart `.mark(...)` →
// `cutMark`, used as a combinator child → expanded into slices via `cut`.
// `offset` is the public node operator a `{type:"offset"}` IR node maps to.
// These need recursive `mapMark` of their `source`/`children`, and they are
// not in the descriptor table, so they're applied directly in fromJSON.ts
// rather than through `FACTORIES`.
import { cut as cutSlices, cutMark } from "../ast/graphicalOperators/cut";
import { offset as offsetOp } from "../ast/graphicalOperators/offset";
import { fieldPredicate } from "../ast/fieldExpr";
import { polar } from "../ast/coordinateTransforms/polar";
import { clock } from "../ast/coordinateTransforms/clock";
import { wavy } from "../ast/coordinateTransforms/wavy";
import { geo } from "../ast/coordinateTransforms/geo";
import { ternary } from "../ast/coordinateTransforms/ternary";
import { along } from "../ast/coordinateTransforms/along";
import { envelope } from "../ast/coordinateTransforms/envelope";
import { spiral } from "../ast/coordinateTransforms/spiral";
import { GoFishRef } from "../ast/_ref";
import {
  Constraint,
  type ConstraintRef,
  type ConstraintSpec,
} from "../ast/constraints";
import {
  copyColumnTypes,
  getColumnTypes,
  typed,
  type ColumnEntry,
} from "../ast/schema";
import { Frontend } from "gofish-ir";

export type { ChartBuilder, Mark, Operator };
export { cutSlices, cutMark, offsetOp };

/**
 * The bridge the deserializer calls Python callbacks through. The IR names a
 * callback by lambda id in three places, and each calls the bridge's one
 * method, `call`, with its rows:
 *
 *  - a `derive` operator's `lambdaId`, with the rows the operator gets;
 *  - a `{ __gofish_lambda: id }` channel value (an accessor), once with all
 *    the rows of the channel (`RESOLVE_ROWS`), or a mark's `zOrder`, once
 *    with all the inputs the mark is applied to;
 *  - a `{type: "mark-fn", lambdaId}` mark, with one partition's input.
 *
 * Each goes through {@link callBridge}, which encodes the refs the input
 * holds and decodes the ones its reply holds. The transport (Arrow over
 * anywidget traitlets, Arrow over HTTP) is the bridge's own: it sends the
 * rows and the refs, and reads the reply before it answers (its JSON as
 * `readIR` reads it, its tables decoded).
 */
export interface DeriveBridge {
  /** Call the Python callback registered under `lambdaId` with `rows`, a
   *  list that may carry column types (`getColumnTypes`), which the
   *  transport reads to type its columns. A ref in the rows is a
   *  {@link BridgeRef}, and `refs[i]` is the datum of ref `i`. */
  call(
    lambdaId: string,
    rows: readonly unknown[],
    refs: readonly unknown[]
  ): Promise<BridgeReply>;
}

/**
 * What a bridge call answers: a document of its own, shaped like the one it
 * came from (its tables decoded, by ids of the reply's own). Its root is what
 * the callback produced. A derive or an accessor produces a list (a derive
 * its rows, or groups; an accessor one value per row it was called with), so
 * its root names the table that holds the list, `{type: "table", id}`, as a
 * chart's data names its rows. A mark function produces what it drew, so its
 * root is that mark-position IR, rebuilt like any other.
 */
export interface BridgeReply {
  root: Frontend.FrontendIR | Frontend.TableRef;
  /** The reply's tables, decoded. A callback's list need not be records,
   *  so a table here is any list. */
  tables?: Record<string, unknown[]>;
}

/**
 * A ref as data crossing the bridge: its index in the call's refs. A live
 * `GoFishRef` is a class instance over the render's nodes, so it cannot
 * cross as data; this stands in for it, in a call's rows and in a reply's
 * tables alike. A transport carries it as a value of its own type (the Arrow
 * codec: the extension type `gofish.ref`), never as a row that looks like
 * one, so no data can be read as a ref, and no ref adds keys to data.
 */
export class BridgeRef {
  constructor(readonly index: number) {}
}

/**
 * A bridge call's input as it crosses: each live `GoFishRef` in `items`, at
 * any depth of its lists and plain-object rows, becomes a {@link BridgeRef},
 * one per node however many times the input holds it, and `inputRefs[i]` is
 * that ref. A ref's datum crosses once, as `refs[i]`, encoded by the same
 * rule. The refs are wherever the input holds them: the items of a mark
 * function's input (`.flow(group(...)).mark((refs) => ...)`), a field of a
 * row (`resolve` fills a row's field with the node it names), the bag of
 * refs a paint-order callback reads. Python decodes every one into a ref
 * (`_InputRef`), and hands each back by its index, in a reply's tables or in
 * the marks a mark function draws, which {@link callBridge} and `mapMark`
 * resolve back to `inputRefs[i]`.
 *
 * A list or a row is copied only when it holds a ref, and a copied list
 * keeps its column types, so an input with no refs crosses as it is.
 */
export function encodeInputRefs(items: readonly unknown[]): {
  rows: unknown[];
  refs: unknown[];
  inputRefs: GoFishRef[];
} {
  const inputRefs: GoFishRef[] = [];
  const indexOf = new Map<GoFishRef, BridgeRef>();
  const encode = (v: unknown): unknown =>
    Frontend.walk(v, swapRef, (copy, original) => {
      copyColumnTypes(copy, original);
    });
  const swapRef = (v: unknown): unknown => {
    if (!(v instanceof GoFishRef)) return undefined;
    let ref = indexOf.get(v);
    if (ref === undefined) {
      ref = new BridgeRef(inputRefs.push(v) - 1);
      indexOf.set(v, ref);
    }
    return ref;
  };
  const rows = encode(items) as unknown[];
  // A ref's datum may hold refs of its own, which join the list as they are
  // met.
  const refs: unknown[] = [];
  for (let i = 0; i < inputRefs.length; i++)
    refs.push(encode(inputRefs[i].datum));
  return { rows, refs, inputRefs };
}

/**
 * Call the Python callback registered under `lambdaId` with `items`, its
 * refs encoded ({@link encodeInputRefs}). Every bridge call goes through
 * here. Returns the reply, each {@link BridgeRef} in its tables the live ref
 * it names, and the refs, which a mark function's reply may place.
 */
export async function callBridge(
  bridge: DeriveBridge,
  lambdaId: string,
  items: readonly unknown[]
): Promise<{ reply: BridgeReply; inputRefs: GoFishRef[] }> {
  const { rows, refs, inputRefs } = encodeInputRefs(items);
  const reply = await bridge.call(lambdaId, rows, refs);
  const swapRef = (v: unknown): unknown => {
    if (!(v instanceof BridgeRef)) return undefined;
    const ref = inputRefs[v.index];
    if (ref === undefined) {
      throw new Error(
        `callback ${lambdaId} answered with ref ${v.index}, but its call ` +
          `held ${inputRefs.length} ref(s)`
      );
    }
    return ref;
  };
  const tables =
    reply.tables &&
    Object.fromEntries(
      Object.entries(reply.tables).map(([id, list]) => [
        id,
        Frontend.walk(list, swapRef, (copy, original) => {
          copyColumnTypes(copy, original);
        }) as unknown[],
      ])
    );
  return { reply: { ...reply, tables }, inputRefs };
}

/** The rows a table reference names, typed with its `keys` and `values`,
 *  when it has them (each a record of traits, which `typed` reads as it is). A bridge
 *  call's reply names the rows a callback returned the same way.
 *
 *  The only types `rows` carry here are the ones a host's decode attached
 *  (a time, `HasInteger`; `setColumnTypes`): the host's own `typed` calls
 *  arrive as the reference's entries, one record per column. So an entry
 *  with no traits, `{}`, keeps the decode's type, and any other entry
 *  replaces it. */
export const typedRows = (
  rows: unknown[],
  ref: Frontend.TableRef
): unknown[] => {
  if (ref.keys === undefined && ref.values === undefined) return rows;
  const decoded = getColumnTypes(rows) ?? {};
  const over = (
    entries: Record<string, Record<string, unknown>> | undefined
  ): Record<string, ColumnEntry> | undefined =>
    entries &&
    Object.fromEntries(
      Object.entries(entries).map(([column, entry]) => [
        column,
        Object.keys(entry).length === 0 && decoded[column] !== undefined
          ? decoded[column]
          : (entry as ColumnEntry),
      ])
    );
  return typed(rows, { keys: over(ref.keys), values: over(ref.values) });
};

/**
 * Call a derive or an accessor through `bridge` and return the list its
 * reply names, as the bridge decoded it (rows may carry column types,
 * `setColumnTypes`, which `applySchema` reads). A call with no rows answers
 * no rows without crossing the bridge.
 */
export async function callForRows(
  bridge: DeriveBridge,
  lambdaId: string,
  rows: readonly unknown[]
): Promise<any[]> {
  if (rows.length === 0) return [];
  const { reply } = await callBridge(bridge, lambdaId, rows);
  // A derive's or an accessor's reply names a table by contract, with the
  // column types the callback typed its rows with (`typed`), if any.
  const ref = reply.root as Frontend.TableRef;
  const result = reply.tables?.[ref.id];
  if (result === undefined) {
    throw new Error(
      `callback ${lambdaId} answered without the table of rows its root ` +
        `names (${JSON.stringify(reply.root)})`
    );
  }
  return typedRows(result, ref);
}

/**
 * The public factory that rebuilds each wire type, keyed by the descriptor
 * table's `type` (gofish-ir's `OPERATORS`, `LEAF_MARKS`, `COMBINATOR_MARKS`,
 * `COORDS`). The descriptor's kind decides the call (see {@link rebuild}):
 * an operator, a leaf mark or a coord is `factory(opts)`, a combinator mark
 * is `factory(opts, children)`. So a dual-form construct (`spread`, `line`,
 * …) has one entry for both of its forms. The types are one namespace
 * across the kinds, apart from those dual forms.
 *
 * The serialize test fails when a descriptor has no entry here (or in
 * {@link OPERATOR_BUILDERS}, or for a constraint in
 * {@link CONSTRAINT_FACTORIES}), or when an entry has no descriptor.
 */
export const FACTORIES: Record<string, (...args: any[]) => any> = {
  // Leaf marks.
  rect,
  circle,
  ellipse,
  petal,
  text,
  image,
  polygon,
  blank,
  anchor,
  region,
  // Relational marks: a leaf in a chart's `.mark(...)`, a combinator over
  // explicit children.
  line,
  ribbon,
  enclose,
  // Dual-form operators: an operator in `.flow(...)`, a combinator over
  // explicit children.
  spread,
  stack,
  scatter,
  group,
  table,
  tile,
  pack,
  // Operator-only: its children come from the cells of its key.
  partition,
  // Operator-only: from marks to their anchors (`anchors(name?)`).
  anchors,
  // Combinator-only marks.
  layer,
  position,
  arrow,
  attach,
  // The compositing operators (#1267).
  union,
  intersect,
  subtract,
  exclude,
  atop,
  // Coordinate transforms. A transform is a JS object of functions, so the
  // wire carries only its `type` tag and options, and the factory makes it
  // again from them.
  polar,
  clock,
  wavy,
  geo,
  ternary,
  along,
  envelope,
  spiral,
};

/** A constraint's wire options, by its type. */
type ConstraintOptionsIR<T extends Frontend.ConstraintIR["type"]> = Extract<
  Frontend.ConstraintIR,
  { type: T }
>["options"];

/**
 * The factory that rebuilds each constraint (gofish-ir's `CONSTRAINTS`), as
 * `(options, refs)`. Constraints are their own namespace of wire types
 * (`position` is also a combinator mark), so they are looked up here by
 * their kind, not in {@link FACTORIES}. Each entry is typed by the wire's
 * `ConstraintIR` and passes the options to its `Constraint` factory as they
 * are, so an option the factory renames or retypes is a compile error here.
 * `zAbove` and `zBelow` take their two refs as `(a, b)`.
 */
export const CONSTRAINT_FACTORIES: {
  [T in Frontend.ConstraintIR["type"]]: (
    options: ConstraintOptionsIR<T>,
    refs: ConstraintRef[]
  ) => ConstraintSpec;
} = {
  align: (options, refs) => Constraint.align(options, refs),
  distribute: (options, refs) => Constraint.distribute(options, refs),
  position: (options, refs) => Constraint.position(options, refs),
  // The validator holds a nest to exactly two refs, [outer, inner].
  nest: (options, refs) =>
    Constraint.nest(options, refs as [ConstraintRef, ConstraintRef]),
  zAbove: (_options, [a, b]) => Constraint.zAbove(a, b),
  zBelow: (_options, [a, b]) => Constraint.zBelow(a, b),
};

/** The constraints whose wire node has options (not `zAbove`/`zBelow`). */
type OptionedConstraint = Extract<
  Frontend.ConstraintIR,
  { options: object }
>["type"];
/** Each wire option key, as `"<type>.<key>"`, that its constraint's factory
 *  options lack: none, unless a JS option was renamed. (A call above checks
 *  the types, but an optional key the factory does not name passes it.) */
type UnknownWireOption = {
  [T in OptionedConstraint]: `${T}.${Exclude<
    keyof ConstraintOptionsIR<T>,
    keyof NonNullable<Parameters<(typeof Constraint)[T]>[0]>
  > &
    string}`;
}[OptionedConstraint];
// A renamed option fails to compile here, naming it: Property
// '"distribute.order"' is missing in type '{}'.
const noUnknownWireOption: Record<UnknownWireOption, never> = {};
void noUnknownWireOption;

/**
 * Operators whose IR is not their factory's options object, so rebuilding
 * one takes real work. These stay hand-written on purpose.
 */
export const OPERATOR_BUILDERS: Record<
  string,
  (opts: Record<string, any>, bridge?: DeriveBridge) => Operator<any, any>
> = {
  // The IR names a Python lambda: the rebuilt operator calls it through the
  // bridge, and types the returned rows as a JS function's result, with the
  // types the reply carries.
  derive: (opts, bridge) => {
    const lambdaId = opts.lambdaId;
    if (!lambdaId) {
      // A derive operator with no `lambdaId` is what the JS-side `toJSON`
      // emits for pure-JS `derive(fn)` callsites — function bodies aren't
      // JSON-serializable. Such IRs are inspect-only; they can't be
      // round-tripped through fromJSON because there's no callable to
      // wire up. The Python widget emits the `lambdaId`-carrying form.
      throw new Error(
        "derive operator missing lambdaId — this IR was emitted from a pure-JS " +
          "derive(fn) callsite and isn't round-trippable (function bodies don't serialize). " +
          "Only IRs emitted by the Python wrapper or hand-built IRs with explicit " +
          "lambdaIds can be deserialized."
      );
    }
    if (!bridge) {
      throw new Error(
        "derive operator references a Python lambda but no DeriveBridge was supplied"
      );
    }
    // Data always flows as a list, so the lambda gets the list itself.
    return derive((d: any[]) => callForRows(bridge, lambdaId, d));
  },
  // The IR names what to resolve against: a layer by its name, or
  // `{ type: "anchors", name? }`; the factory takes a selection or an
  // `anchors(name?)` step.
  resolve: (opts) => {
    const from = opts.from;
    const step =
      typeof from === "string"
        ? selectAll(from)
        : from?.type === "anchors"
          ? anchors(from.name)
          : undefined;
    if (step === undefined) {
      throw new Error(
        "resolve operator IR is missing its `from`: a layer name, or " +
          '{ type: "anchors", name? } — the Python/JS emitters always include it.'
      );
    }
    return resolveOp(opts.cols as string[], {
      from: step,
      key: opts.key as string | undefined,
    });
  },
  // The IR carries the field predicate as data; the factory takes the
  // predicate function `field(name).between(...)` builds from it.
  filter: (opts) => filter(fieldPredicate(opts.predicate)),
  // The factory takes the right-hand table as its first argument.
  join: (opts) =>
    joinOp(opts.right as any[], {
      on: opts.on as string | Record<string, string>,
    }),
  // The factory takes the prefix as its only argument.
  log: (opts) => log(opts.prefix),
};

/**
 * Rebuild the construct of the given kind and wire `type` from its options,
 * or return `undefined` when the descriptor table declares no construct of
 * that kind and type (an operator `{type: "layer"}` has none, though the
 * combinator `layer` does).
 *
 * The kind decides the call. An operator, a leaf mark or a coord is
 * `factory(opts)`, and a combinator mark is `factory(opts, children)`: a
 * dual-form factory reads a second argument as the combinator form's
 * children, so an operator must not get one. A constraint is called as a
 * combinator mark is, with its refs as the children, from
 * {@link CONSTRAINT_FACTORIES}. A descriptor's `positional`
 * field goes first, before the rest of the options
 * (`geo(projection, { lon, lat })`); a required one that is missing
 * throws, naming it. Only an {@link OPERATOR_BUILDERS} entry
 * sees the bridge.
 */
export function rebuild(
  kind: Frontend.ConstructKind,
  type: string,
  opts: Record<string, any>,
  { children, bridge }: { children?: unknown[]; bridge?: DeriveBridge } = {}
): any {
  const table = Frontend.DESCRIPTOR_TABLES[kind];
  if (!Object.hasOwn(table, type)) return undefined;
  if (kind === "operator" && Object.hasOwn(OPERATOR_BUILDERS, type)) {
    return OPERATOR_BUILDERS[type](opts, bridge);
  }
  const factories: Record<string, (...args: any[]) => any> =
    kind === "constraint" ? CONSTRAINT_FACTORIES : FACTORIES;
  const factory = factories[type];
  if (factory === undefined) return undefined;
  const { positional } = table[type];
  let args: unknown[] = [opts];
  if (positional !== undefined) {
    const { [positional]: first, ...rest } = opts;
    if (
      first === undefined &&
      Frontend.resolveFields(table[type])[positional]?.required
    ) {
      throw new Error(
        `${kind} ${type}: missing required field ${JSON.stringify(positional)}`
      );
    }
    args = [first, rest];
  }
  return kind === "combinator-mark" || kind === "constraint"
    ? factory(...args, children)
    : factory(...args);
}

// Re-export Frontend namespace for convenience.
export type { Frontend };
