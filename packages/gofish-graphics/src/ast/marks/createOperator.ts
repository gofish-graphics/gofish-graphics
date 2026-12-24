// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki The Operator Factory — /internals/frontend/operator-factory
// </gofish-wiki>

import { Frontend } from "gofish-ir";
import { checkLengths } from "../length";

/**
 * createOperator: a factory for the fluent API's layout operators.
 *
 * Every layout operator (spread, stack, scatter, table, group) has the same
 * underlying shape: split the data into pieces, apply a mark to each piece,
 * hand the resulting children to a low-level layout function. This factory
 * captures that shape once so each operator is a short config:
 *
 *   split    : (opts, data) -> [ (key, subdata), ... ] + optional meta
 *   layout   : the low-level node builder (e.g. Spread, Scatter, layer, Table)
 *   channels?: { w: "size" } — auto-apply inferSize/inferPos/inferColor
 *
 * High-level opts are passed to `layout` directly (after channels apply and
 * meta merges). This requires high-level `OperatorOptions` to match the
 * low-level layout function's opts shape — naming and types should align
 * between the two. Fluent-only keys (`by`, `debug`) are stripped before layout.
 *
 * The returned function has two call shapes, disambiguated by whether a
 * marks-shape is passed as the second argument:
 *
 *   operator form (inside .flow()):   createOp(opts)                -> Operator
 *   combinator form (inside a mark):  createOp(opts, marksShape)    -> Mark
 *
 * See the "Operator Factory" internals essay
 * (apps/docs/docs/internals/frontend/operator-factory.md) for a full
 * walk-through.
 */

import { GoFishAST } from "../_ast";
import { GoFishNode } from "../_node";
import { Mark, MarkChild, Operator } from "../types";
import {
  callMark,
  datumOfInput,
  layerKey,
  LayerContext,
  markContext,
  resolveEach,
  resolveMarkResult,
  stashLayerName,
} from "./markResult";
import { withRegistrar } from "../../interaction/resolveContext";
import { step } from "../../interaction/steps";
import { collectNotes, keepNotes, type Diagnostic } from "../diagnostics";
import {
  CHANNEL_INFER,
  inferOver,
  channelSite,
  isBatchAccessor,
  resolveChannelAccessors,
  resolveValue,
  axisSlotKind,
  resolveColumn,
  type DimsChannelSpec,
} from "../channels";
import { mapAxisDims, type AxisDimsSlot } from "../dims";

import type {
  ChannelAnnotations as MarkChannelAnnotations,
  ChannelSpec as MarkChannelSpec,
  ChannelType as MarkChannelType,
} from "../channels";
import { discretePosition } from "../data";
import { readerOf, rowObjectsOf, Split } from "../rowTable";
import { PerGroup, withLists } from "../columns";
import { copyColumnTypes } from "../schema";
import {
  isNeedsNodes,
  modifiedLeaf,
  oneMark,
  rowLeafOf,
  withRowLeaf,
  type NeedsNodes,
  type RowGroups,
  type RowLeaf,
  type RowPlaces,
} from "./rowMarks";
import { KeyCell } from "../cells";
import { fieldNameOf, isChunk } from "../data";
import {
  splitByOf,
  type SplitBy,
  type SplitGroups,
  type SplitKey,
} from "../datumProjection";
import type { MaybeValue, Value } from "../data";
import {
  hasWindowMaps,
  splitWindowMaps,
  applyWindowMaps,
  FieldExpr,
} from "../fieldExpr";
import type { LabelAccessor, LabelOptions } from "../labels/labelPlacement";
import type { NameableMark } from "../withGoFish";
import {
  positionNode,
  type PositionNodeOptions,
} from "../graphicalOperators/positionNode";
import { attachBuilderTerminals } from "./terminals";
import { installBuildIn } from "../../animation/install";
import {
  recordMarkTransition,
  recordOperatorTransition,
  type MarkTransition,
  type OperatorTransition,
} from "../../animation/transition";
import { withWire, wireOf } from "../wire";
import { recordTooltip, type TooltipCall } from "../tooltip/request";
import { describedNode, describedWire } from "./describedMark";
import { isFlowStep, withFlowStep } from "./compose";
import { isThenable } from "../../util";
import { withKindValues } from "../strategyKind";
import { resolveRefData } from "./resolveRefData";
import { GoFishRef } from "../_ref";
import type { Token } from "../createName";
import { checkLabelOptions } from "../labels/labelPlacement";
import { anchorsMark } from "./attach";
import type { AnchorSink } from "./chartBuilder";
import {
  functionInChannelError,
  isFunValue,
  type ValueExpr,
} from "../groupExpr";

export type { LayerContext } from "./markResult";
export { resolveMarkResult } from "./markResult";

// NameableMark is the same type used by createMark — see withGoFish.ts.
export type { NameableMark } from "../withGoFish";

/**
 * Mark dispatch kind. Tagged on marks via the `__kind` symbol so layout
 * operators can route correctly:
 *
 *   per-item (default): T → Element. The mark is invoked once per data item;
 *     each invocation produces one node. The default for every mark.
 *   expand: T[] → Element[]. The mark is invoked once with the whole group;
 *     it returns N nodes 1:1 with data. Used by `cut` so a single source
 *     shape can produce a sliced array of children that an upstream layout
 *     operator (`spread`, `stack`, …) arranges.
 */
export type MarkKind = "per-item" | "expand";

/**
 * Read the dispatch kind off a mark. Defaults to per-item, so an untagged mark
 * is invoked once per data item.
 */
export function getMarkKind(mark: unknown): MarkKind {
  return ((mark as any)?.__kind as MarkKind | undefined) ?? "per-item";
}

/**
 * Stamp a kind on a mark function (mutating). Returns the mark for chaining.
 */
export function withMarkKind<M>(mark: M, kind: MarkKind): M {
  Object.defineProperty(mark as any, "__kind", {
    value: kind,
    writable: true,
    configurable: true,
  });
  return mark;
}

/**
 * Dispatch a mark over a group's data. Layout operators call this instead of
 * invoking the mark directly so per-item and expand kinds can share a single
 * call path.
 *
 *   per-item: one call per leaf with leaf-as-data. Returns `[oneNode]`.
 *             Preserves the aggregation contract of `inferSize`/`inferPos`
 *             on grouped data.
 *   expand:   call mark once with the whole array; expect an array of nodes.
 *             The returned array is flattened by the caller across leaves.
 *
 * Both branches return `GoFishNode[]`. Per-item returns a singleton; expand
 * returns N nodes 1:1 with the input data.
 */
export async function applyMark<T>(
  mark: Mark<T> | Mark<T[]>,
  group: T[],
  groupKey: string | number | undefined,
  layerContext: LayerContext
): Promise<GoFishNode[]> {
  const kind = getMarkKind(mark);
  if (kind === "expand") {
    const result = await callMark(
      mark as Mark<T[]>,
      group,
      groupKey,
      layerContext
    );
    return Promise.all(
      (result as unknown as GoFishNode[]).map((r) =>
        resolveMarkResult(r as any, layerContext)
      )
    );
  }
  // per-item: one call per leaf; the mark may aggregate. The mark is any
  // mark position's child (a chart or chain binds the leaf as an empty scope).
  const node = await resolveMarkResult(mark, layerContext, group, groupKey);
  return [node];
}

/* ------------------------------------------------------------------------ *
 * Modifier factory
 *
 * Every chainable mark method (`.name`, `.label`, `.relate`) shares one
 * shape: calling it returns a NEW mark that, when invoked, applies a mutation
 * to each node the base mark produced — one node for a per-item mark, every
 * slice for an expand mark (`cut`) — then returns the node(s). The returned
 * mark is re-decorated with the full modifier set so chains stay extensible,
 * and the mark-kind tag + IR-serialize metadata ride along.
 *
 * `createModifier` captures that shape as a config; `attachModifiers` wires a
 * set of them (plus the export terminals from `terminals.ts`) onto a base mark.
 * This is the one system behind `nameableMark` (here), `createMark`
 * (withGoFish.ts), and `makeRelatableMark` (chart.ts) — replacing three
 * hand-rolled copies.
 * ------------------------------------------------------------------------ */

/**
 * A chainable mark modifier. `apply` mutates one produced node in place; the
 * factory iterates it over every node (expand marks yield N). `tag` runs once
 * on the wrapped mark function (not per node) to propagate metadata such as
 * the IR-serialize tag or the stashed layer name.
 */
export type ModifierConfig<Args extends any[] = any[]> = {
  /** Method name exposed on the mark, e.g. "name" | "label" | "relate". */
  name: string;
  /** `datum` is the per-instance data the mark was called with (the same value
   *  the shape factory saw). Modifiers that don't need it ignore it; `.zOrder`
   *  uses it to resolve a per-datum paint-order callback. */
  apply: (
    node: GoFishNode,
    layerContext: LayerContext,
    datum: unknown,
    ...args: Args
  ) => void | Promise<void>;
  /** The modifier on the one node that holds every row a mark is drawn for
   *  (`GoFishNode.rowCount`): `groups` gives what each row's own node would be
   *  called with. It may answer why it needs those nodes. A modifier with no
   *  such form is applied to the node of each row (`marks/rowMarks.ts`). */
  applyRows?: (
    node: GoFishNode,
    layerContext: LayerContext,
    groups: RowGroups,
    ...args: Args
  ) => NeedsNodes | void;
  tag?: (wrapped: Mark<any>, base: Mark<any>, ...args: Args) => void;
  /** It acts on each mark inside what it is chained on (`.transition()`), so
   *  those marks are a node each (`LayerContext.oneByOne`). */
  oneByOne?: boolean;
  /** Called once per chained call, with the arguments it was given; what
   *  it returns is what `apply` and `resolveArgs` receive, for every node
   *  the call reaches (`.label()` adds the one call identity they share). */
  bind?: (...args: Args) => Args;
  /**
   * For a modifier whose argument may be a batch accessor (a Python
   * callback, `RESOLVE_ROWS` in channels.ts): given the args, the function
   * that resolves them over the inputs the mark is applied to, or undefined
   * when there is nothing to resolve. The mark resolves them once per input
   * it is called with, and once for all of its inputs when the operator
   * factory hands it every group first ({@link inputsResolver}).
   */
  resolveArgs?: (
    ...args: Args
  ) => ((inputs: readonly unknown[]) => Promise<Args>) | undefined;
};

/** One modifier call chained on an operator: the mark modifier it is, and
 *  the arguments its `bind` gave it. The operator applies it to each of its
 *  group nodes, as the mark modifier applies to a mark's node. */
type GroupModifierCall = {
  modifier: Pick<ModifierConfig, "apply" | "applyRows" | "oneByOne">;
  args: any[];
};

/** The record `leaf` of a mark that holds rows, with one modifier call on the
 *  mark. A mark that holds none, or a modifier with no form over them
 *  (`applyRows`), gives none. */
function modifiedRows(
  leaf: RowLeaf | undefined,
  { modifier: { applyRows }, args }: GroupModifierCall
): RowLeaf | undefined {
  if (leaf === undefined || applyRows === undefined) return undefined;
  return modifiedLeaf(leaf, (node, context, groups) =>
    applyRows(node, context, groups, ...args)
  );
}

/** The key of a group as a node has it: a cell's id, or the key itself. */
const idOfKey = (key: unknown): string | number =>
  key instanceof KeyCell ? key.id : (key as string | number);

/** Record on a node a split by `by` made what it was split by, and the
 *  field that names, so a later `resolve(..., { from })` can match against it
 *  without the user restating the key. The innermost grouping wins; a
 *  function `by` has no field name to record, so resolve errors there unless
 *  given an explicit `key`. */
function splitBy(node: GoFishNode, by: SplitBy | undefined): void {
  node.keyBy = by;
  (node as { __splitBy?: string }).__splitBy ??= fieldNameOf(by);
}

/** `leaf` with each row keyed as the node of its group is: by the key that
 *  the split by `by` gave the group. */
const keyedLeaf = (
  leaf: RowLeaf | undefined,
  by: SplitBy | undefined
): RowLeaf | undefined => {
  if (leaf === undefined || by === undefined) return leaf;
  return modifiedLeaf(leaf, (node, _context, groups) => {
    node.rowKey = (row) => String(idOfKey(groups.keyAt(row)));
    splitBy(node, by);
  });
};

/** A paint-order hint: a constant, or a callback resolved per-instance against
 *  the datum the mark is bound to. */
export type ZOrderValue<T = any> = number | ((datum: T) => number);

/** The symbol under which a mark carries the form of itself whose modifier
 *  arguments are resolved over a list of inputs ({@link inputsResolver}). */
const RESOLVE_INPUTS: unique symbol = Symbol.for("gofish.resolveInputs");

/**
 * For a mark whose modifiers carry batch accessors (a Python `zOrder`
 * callback): the function that resolves them over `inputs`, every input the
 * mark is about to be applied to, in one call each, and answers the mark
 * with them resolved. Undefined for a mark with none, which is applied as it
 * is, with no async step, like a modifier with no `resolveArgs`. The
 * operator factory calls it with its split's groups, the way it resolves its
 * own channel accessors over all of its rows (`resolveChannelAccessors`).
 */
export function inputsResolver<M>(
  mark: M
): ((inputs: readonly unknown[]) => Promise<M>) | undefined {
  return (mark as any)?.[RESOLVE_INPUTS];
}

/**
 * Give `mark`, a mark built over `inner` (marks, or anything else a mark
 * position holds) that applies each of them when it is applied, the batch
 * form of the inner marks that have one ({@link inputsResolver}). Over
 * `inputs`, each such inner mark is resolved over the inputs it will be
 * applied to, `inputsOf(inputs)` (the same inputs, unless the mark applies
 * its inner marks to inputs of its own), and `rebuild` makes the same mark
 * over them. A mark whose inner marks have none is left as it is, so it is
 * applied with no async step. Every mark that wraps marks (a combinator over
 * its children, a translate, a mark applied to a fixed input) forwards by
 * this one rule, so a batch accessor anywhere inside a mark makes one call
 * for all of its inputs.
 */
export function forwardInputsResolver<M>(
  mark: M,
  inner: readonly unknown[],
  rebuild: (inner: unknown[]) => Mark<any>,
  inputsOf: (inputs: readonly unknown[]) => readonly unknown[] = (inputs) =>
    inputs
): M {
  const resolvers = inner.map((m) => inputsResolver(m));
  if (!resolvers.some((r) => r !== undefined)) return mark;
  (mark as any)[RESOLVE_INPUTS] = async (inputs: readonly unknown[]) => {
    const own = inputsOf(inputs);
    const resolved = await Promise.all(
      inner.map((m, i) => resolvers[i]?.(own) ?? m)
    );
    return withMarkKind(rebuild(resolved), getMarkKind(mark as Mark<any>));
  };
  return mark;
}

export type TranslateModifierOptions = PositionNodeOptions;

/**
 * Copy `from`'s `__serialize` tag onto `to`, letting the modifier merge its own
 * fields into the cloned tag. The merge callback (and any side effect it
 * carries, e.g. the warn on a function label accessor) runs only when a base tag
 * exists — matching the pre-factory behavior where an untagged mark produced no
 * warning and no tag.
 */
function propagateSerialize(
  from: object,
  to: object,
  merge: (tag: Record<string, any>) => void
): void {
  const tag = wireOf(from);
  if (tag) {
    const nextTag: any = { ...tag };
    merge(nextTag);
    withWire(to, nextTag);
  }
}

/** Build a single chainable method from a modifier config. */
function modifierMethod(
  base: Mark<any>,
  cfg: ModifierConfig,
  redecorate: (m: Mark<any>) => Mark<any>
): (...args: any[]) => Mark<any> {
  return (...given: any[]) => {
    const args = cfg.bind ? cfg.bind(...given) : given;
    const resolveArgs = cfg.resolveArgs?.(...args);
    const wrapped: Mark<any> = async (
      d: any,
      key?: string | number,
      given?: LayerContext
    ) => {
      const layerContext = cfg.oneByOne
        ? markContext(given).matchedOneByOne()
        : markContext(given);
      const raw = await callMark(base, d, key, layerContext);
      // Resolved once per input, however many nodes it produces.
      const applied = resolveArgs ? await resolveArgs([d]) : args;
      // Expand-kind marks return an array of nodes; per-item return one.
      // Apply the modifier to each produced node either way.
      if (getMarkKind(base) === "expand") {
        const nodes = await Promise.all(
          (raw as unknown as GoFishNode[]).map((r) =>
            resolveMarkResult(r, layerContext)
          )
        );
        for (const node of nodes)
          await cfg.apply(node, layerContext, d, ...applied);
        return nodes as unknown as GoFishNode;
      }
      const node = await resolveMarkResult(raw, layerContext);
      await cfg.apply(node, layerContext, d, ...applied);
      return node;
    };
    // The same chain with every link's arguments resolved over `inputs`
    // (`inputsResolver`), so a batch accessor anywhere in it makes one
    // call for all of them.
    const resolveBase = inputsResolver(base);
    if (resolveArgs || resolveBase) {
      (wrapped as any)[RESOLVE_INPUTS] = async (inputs: readonly unknown[]) =>
        modifierMethod(
          resolveBase ? await resolveBase(inputs) : base,
          cfg,
          redecorate
        )(...(resolveArgs ? await resolveArgs(inputs) : args));
    }
    // Preserve the kind tag so applyMark dispatches correctly through the
    // wrapped mark, and the flow-step tag so a chained `enclose(opts)`
    // still stands in `.flow(...)`; then let the modifier stamp its own
    // metadata.
    withMarkKind(wrapped, getMarkKind(base));
    withFlowStep(wrapped, isFlowStep(base));
    // Preserve the blank-fusion descriptor (see chart.ts's
    // `tagRelationalFusable`) through `.name()`/`.label()`/`.zOrder()`
    // chaining, so `.mark(ribbon(opts).name("area"))` still fuses — the
    // descriptor names the ORIGINAL opts, which this chaining never changes,
    // and the connector tier ends up being `wrapped` itself (which still
    // applies the name/label/zOrder when invoked).
    if ((base as any).__relationalFusable) {
      (wrapped as any).__relationalFusable = (base as any).__relationalFusable;
    }
    // Carry the stashed `.name(...)` forward the same way, so a mark named and
    // then chained (`.name("dots").transition(...)`, `.name("bars").label(...)`)
    // still reads as named. A `.name` further down the chain restashes it.
    if ((base as any).__layerName !== undefined) {
      stashLayerName(wrapped, (base as any).__layerName);
    }
    // The rows of a call's batch accessor are resolved before the operator
    // asks for the node over them (`inputsResolver`, above).
    const leaf = resolveArgs
      ? undefined
      : modifiedRows(rowLeafOf(base), { modifier: cfg, args });
    if (leaf !== undefined) withRowLeaf(wrapped, leaf);
    cfg.tag?.(wrapped, base, ...args);
    return redecorate(wrapped);
  };
}

export function translateMark<T>(
  base: Mark<T>,
  opts: TranslateModifierOptions
): Mark<T> {
  const wrapped: Mark<T> = async (
    d: T,
    key?: string | number,
    given?: LayerContext
  ) => {
    const layerContext = markContext(given);
    const raw = await callMark(base, d, key, layerContext);
    const node = await resolveMarkResult(raw, layerContext);
    return positionNode(opts, [node]);
  };
  withMarkKind(wrapped, getMarkKind(base));
  withFlowStep(wrapped, isFlowStep(base));
  forwardInputsResolver(wrapped, [base], ([m]) =>
    translateMark(m as Mark<T>, opts)
  );
  // The base mark's wire, with the translate (the IR's mark `translate`),
  // as `translateOperator` does for an operator. Two translates add up.
  const baseTag = wireOf(base);
  if (baseTag) {
    const prior = baseTag.translate;
    withWire(wrapped, {
      ...baseTag,
      translate: prior
        ? {
            x: (prior.x ?? 0) + (opts.x ?? 0),
            y: (prior.y ?? 0) + (opts.y ?? 0),
          }
        : opts,
    });
  }
  return nameableMark(wrapped) as Mark<T>;
}

/**
 * Attach a set of chainable modifiers (plus a top-level `.render()`) to a base
 * mark. Each method returns a mark re-decorated with the same set, so chains
 * keep every modifier available.
 */
export function attachModifiers<T>(
  base: Mark<T>,
  configs: ModifierConfig[]
): Mark<T> {
  const redecorate = (m: Mark<any>) => attachModifiers(m, configs);
  for (const cfg of configs) {
    Object.defineProperty(base, cfg.name, {
      value: modifierMethod(base, cfg, redecorate),
      writable: true,
      configurable: true,
    });
  }
  Object.defineProperty(base, "translate", {
    value: (opts: TranslateModifierOptions) => translateMark(base, opts),
    writable: true,
    configurable: true,
  });
  // `.anchors({ ... })` maps the mark to a new one, as `.translate` does.
  Object.defineProperty(base, "anchors", {
    value: (sets: Record<string, AnchorSink>) => anchorsMark(base, sets),
    writable: true,
    configurable: true,
  });
  // Export terminals (render / toSVG / toSVGElement / save / toDisplayList) come
  // from the shared registry, so adding one touches a single list. A mark
  // resolves to a node as a root (`resolveMarkResult`), and plays its own
  // `.transition({ enter })` as a chart does (`installBuildIn`, which the
  // render options `playing` / `at` can hold). See terminals.ts.
  attachBuilderTerminals(base, async (options, pass, line) => {
    const node = await resolveMarkResult(
      base as Mark<any>,
      new LayerContext(undefined, pass?.registrar, line)
    );
    installBuildIn(node, options, pass);
    return { node, options };
  });
  return base;
}

/** Name a mark's node, and file it under the name: a mark has one name, so a
 *  later `.name` on the same mark replaces it. */
const nameNode = (
  node: GoFishNode,
  layerContext: LayerContext,
  _data: unknown,
  layerName: string | Token
): void => {
  node.name(layerName as any);
  const key = layerKey(layerName);
  if (layerContext && key !== undefined)
    (node as RegistrationTag).__layerRegistration = [key];
};

/**
 * `.name(layerName)` — names each produced node and tags it for the chart's
 * post-resolve layer-registration walk (collectLayerRegistrations), so
 * `ref(...)`/`selectAll(...)` can find it back. Registration is deferred (a
 * `__layerRegistration` tag) to that walk, so a later `.name` on the same mark
 * replaces this one before the node is filed under it.
 * Tokens are hygienic handles: they are filed under their own symbol
 * (`layerKey`), so no string name reaches them.
 */
export const nameModifier = {
  name: "name",
  apply: nameNode,
  // The one node is filed under the name, and a selection of it yields a ref
  // for each row (`selectMarks`).
  applyRows: nameNode,
  tag: (wrapped, base, layerName) => {
    // Propagate `__serialize` through the chain (so toJSON still emits this
    // mark) and surface the name as the IR's canonical top-level `name` field:
    // a string, or a `createName` token, which toJSON writes as a token
    // sentinel. Also stash the name for `LayerBuilder`'s producer lookup.
    propagateSerialize(base, wrapped, (tag) => {
      tag.name = layerName;
    });
    stashLayerName(wrapped, layerName);
  },
} satisfies ModifierConfig<[layerName: string | Token]>;

/** The names the chart's registration walk files a node under
 *  (`registerLayerNode` in chartBuilder.ts). */
export type RegistrationTag = { __layerRegistration?: (string | symbol)[] };

/**
 * `.name(layerName)` on an operator, applied to each of its group nodes
 * (`groupModifiers`): the group is filed under the name for the chart's
 * registration walk, as a named mark is, so `selectAll(layerName)` yields one
 * ref per group, whose `datum` is the group's rows. A group node can be a
 * mark's own node (a `spread` straight over a `rect`), so the name is added
 * to the names the node already has, and a mark's own name stays its name
 * in the tree (`_name`, which `ref(name)` in a layer and `.relate()` read):
 * the operator names the node in the tree only when nothing else did.
 */
const nameGroup = (
  node: GoFishNode,
  layerContext: LayerContext,
  _data: unknown,
  layerName: string | symbol
): void => {
  if (node._name === undefined) node.name(layerName as any);
  const key = layerKey(layerName);
  if (layerContext && key !== undefined) {
    const tagged = node as RegistrationTag;
    tagged.__layerRegistration = [...(tagged.__layerRegistration ?? []), key];
  }
};
const groupNameModifier = {
  apply: nameGroup,
  applyRows: nameGroup,
} satisfies Pick<
  ModifierConfig<[layerName: string | symbol]>,
  "apply" | "applyRows"
>;

/**
 * Compute the IR-serializable form of a `.label(accessor, options)` call, or
 * `undefined` when the accessor can't round-trip. Shared by the mark-side
 * `labelModifier` and the operator-form `.label()` (createOperator's `dual`)
 * so both surfaces warn identically on a function accessor.
 */
function labelIRField(
  accessor: LabelAccessor,
  options?: LabelOptions
): Record<string, unknown> | undefined {
  checkLabelOptions(options);
  if (typeof accessor === "string") {
    return {
      accessor,
      ...(options && typeof options === "object"
        ? withKindValues(options)
        : {}),
    };
  }
  if (
    accessor instanceof FieldExpr ||
    (accessor !== null &&
      typeof accessor === "object" &&
      (accessor as any).type === "field")
  ) {
    const wire = accessor instanceof FieldExpr ? accessor.toJSON() : accessor;
    return {
      accessor: wire,
      ...(options && typeof options === "object"
        ? withKindValues(options)
        : {}),
    };
  }
  if (
    typeof accessor === "function" &&
    typeof console !== "undefined" &&
    typeof console.warn === "function"
  ) {
    // Function accessors can't be JSON-serialized. The caller stays
    // serializable (the rest of the tag propagates) but the label is
    // dropped from the emitted IR. Matches `dataToIR`'s warn precedent.
    console.warn(
      "[gofish-ir] .label(fn): function accessors aren't serializable; " +
        "label will be omitted from the emitted IR. Use a string field " +
        "name if you need the label to round-trip."
    );
  }
  return undefined;
}

/** Append `field` onto `tag.label`'s array — every producer of `tag.label`
 *  (mark-side `labelModifier`, the operator traversal form, and
 *  `translateOperator`'s delegation) shares this so repeated `.label()`
 *  calls accumulate onto ONE wire array rather than each overwriting the
 *  last. `tag.label` starts undefined; the first call creates the array. */
function pushLabelField(
  tag: Record<string, any>,
  field: Record<string, unknown> | undefined
): void {
  if (!field) return;
  const existing = Array.isArray(tag.label) ? tag.label : [];
  tag.label = [...existing, field];
}

/**
 * A `.label()` call's options as its nodes take them: a `selectAll(name)` in
 * `avoiding` resolved to that layer's nodes, here, where the chart's named
 * layers are known.
 */
const labelOptionsIn = (
  options: LabelOptions | undefined,
  layerContext: LayerContext | undefined
): LabelOptions | undefined => {
  const avoiding = options?.avoiding;
  return avoiding instanceof GoFishRef &&
    avoiding.multiplicity === "all" &&
    layerContext !== undefined
    ? { ...options, avoiding: resolveRefData(avoiding, layerContext) }
    : options;
};

const labelNode = (
  node: GoFishNode,
  layerContext: LayerContext,
  _data: unknown,
  accessor: LabelAccessor,
  options?: LabelOptions,
  call?: object
): void => {
  node.label(accessor, labelOptionsIn(options, layerContext), call);
};

/** `.label(accessor, options?)` — defers label placement on each node. One
 *  call labels every node the mark makes, as one call (`call`, made once
 *  per `.label()` by `bind`). */
export const labelModifier = {
  name: "label",
  bind: (accessor, options, call = {}) => [accessor, options, call],
  apply: labelNode,
  applyRows: labelNode,
  tag: (wrapped, base, accessor, options) => {
    propagateSerialize(base, wrapped, (tag) => {
      pushLabelField(tag, labelIRField(accessor, options));
    });
  },
} satisfies ModifierConfig<
  [accessor: LabelAccessor, options?: LabelOptions, call?: object]
>;

/**
 * A modifier whose one argument is a value for every node the mark makes: a
 * constant, or a callback resolved per instance against the datum the mark
 * is bound to (`.zOrder`, `.hidden`). `set` stores it on the node. A Python
 * callback is called through the bridge once with every input
 * (`resolveValue`) and read back by input. On a node that holds many rows a
 * callback gives each row a value. A constant round-trips through the
 * IR as the tag field `name`; a callback can't be JSON-serialized, so it is
 * dropped from the emitted IR (the rest of the tag still propagates),
 * mirroring `.label(fn)`. A call with no argument takes `fallback`.
 */
function datumValueModifier<V extends number | boolean>(
  name: "zOrder" | "hidden",
  set: (node: GoFishNode, value: V, row?: number) => void,
  isConstant: (value: unknown) => value is V,
  fallback?: V
) {
  type Arg = V | ((datum: any) => V);
  const valueOf = (value: Arg | undefined) => (value ?? fallback) as Arg;
  return {
    name,
    apply: (node, layerContext, datum, value) => {
      const v = valueOf(value);
      // The one call of the callback, after the mark's own `await`.
      set(
        node,
        typeof v === "function"
          ? withRegistrar(layerContext.registrar, () => v(datum))
          : v
      );
    },
    applyRows: (node, layerContext, groups, value) => {
      const v = valueOf(value);
      if (typeof v !== "function") set(node, v);
      else
        withRegistrar(layerContext.registrar, () => {
          for (let row = 0; row < groups.size; row++)
            set(node, v(groups.at(row)), row);
        });
    },
    resolveArgs: (value) =>
      isBatchAccessor(value)
        ? async (inputs) => [
            (await resolveValue(value, inputs)) as (datum: unknown) => V,
          ]
        : undefined,
    tag: (wrapped, base, value) => {
      const v = valueOf(value);
      propagateSerialize(base, wrapped, (tag) => {
        if (isConstant(v)) tag[name] = v;
      });
    },
  } satisfies ModifierConfig<[value?: Arg]>;
}

/**
 * `.zOrder(value)` — sets the node's paint-order hint. `value` is either a
 * constant or a callback resolved per-instance against the datum the mark is
 * bound to, so paint order can be data-driven (e.g. raise one category over
 * the rest) without splitting the mark into separately-named layers. The hint
 * is consumed by the bake pass's per-layer `(zOrder, index)` sort.
 */
export const zOrderModifier = datumValueModifier<number>(
  "zOrder",
  (node, value, row) => node.zOrder(value, row),
  (value): value is number => typeof value === "number"
);

/** Whether a mark is hidden: a constant, or a callback resolved per instance
 *  against the datum the mark is bound to. */
export type HiddenValue<T = any> = boolean | ((datum: T) => boolean);

/**
 * `.hidden(value = true)` — sets the node's hidden flag (`GoFishNode.hidden`):
 * the mark is laid out and feeds scales, axes, legends and refs, and paints
 * nothing. `value` is a constant or a callback resolved per instance against
 * the datum the mark is bound to, as `.zOrder` is. It only sets a field, so
 * it has no function form.
 */
export const hiddenModifier = datumValueModifier<boolean>(
  "hidden",
  (node, value, row) => node.hidden(value, row),
  (value): value is boolean => typeof value === "boolean",
  true
);

/**
 * `.transition({ enter, update, exit })` — how the mark looks in each phase
 * of an animation (`Animation.grow()`, `Animation.fadeIn()`, …). It records
 * the effects on each produced node. The build-in reads them there
 * (`src/animation/install.ts`), and so does the chart builder when the flow
 * has a `time.sequence` (then the phases are `time.transition()`'s,
 * `chainedUpdates`). Animation is JS-only, so nothing reaches the IR.
 */
export const transitionModifier = {
  name: "transition",
  oneByOne: true,
  apply: (node, _layerContext, _datum, spec) => {
    recordMarkTransition(node, spec);
  },
  tag: (wrapped, base) => {
    propagateSerialize(base, wrapped, () => {});
  },
} satisfies ModifierConfig<[spec: MarkTransition]>;

/**
 * `.tooltip(fields?)` — a box that describes the mark under the pointer:
 * every field with one value on the mark, or `fields`, in order. It records
 * the request on each produced node (`recordTooltip`), or, where that node
 * only places the mark or attaches others to it, on the mark in it
 * (`describedNode`), as it reads that mark's wire (`describedWire`), so its
 * place in a chain changes nothing; the render draws the
 * box as a layer over its selection, after chrome (`tooltip/tooltip.ts`). One call
 * covers every node the mark makes (`call`, made once per `.tooltip()` by
 * `bind`). The IR field is `tooltip`: `true`, or the list of fields.
 */
export const tooltipModifier = {
  name: "tooltip",
  bind: (fields, call: TooltipCall = {}) => {
    // A string reads as the list of its letters. The fields are a list, as
    // Python's `.tooltip()` says too, so one field is a list of one.
    if (typeof fields === "string")
      throw new TypeError(
        `.tooltip() takes a list of field names, not a string: ` +
          `write .tooltip(["${fields}"]) for one field.`
      );
    return [fields, call];
  },
  apply: (node, layerContext, datum, fields, call) => {
    recordTooltip(
      describedNode(node),
      { size: 1, at: () => datum },
      fields,
      call!,
      layerContext?.registrar
    );
  },
  applyRows: (node, layerContext, groups, fields, call) => {
    recordTooltip(node, groups, fields, call!, layerContext.registrar);
  },
  tag: (wrapped, base, fields, call) => {
    // `tag` runs when the method is called, before the mark makes a node.
    call!.wire = describedWire(base);
    propagateSerialize(base, wrapped, (tag) => {
      tag.tooltip = fields === undefined ? true : [...fields];
    });
  },
} satisfies ModifierConfig<[fields?: readonly string[], call?: TooltipCall]>;

/**
 * Attach chainable .name(), .label(), .zOrder() and .hidden() to a mark, registering it
 * into the layer context when named so that ref(...)/selectAll(...) can find
 * it back.
 */
/** The modifiers every mark carries (`nameableMark`). */
const NAMEABLE_MODIFIERS = [
  nameModifier,
  labelModifier,
  zOrderModifier,
  hiddenModifier,
  transitionModifier,
  tooltipModifier,
];

/** Their method names: a wrapper around a mark forwards these. */
export const NAMEABLE_METHODS: readonly string[] = NAMEABLE_MODIFIERS.map(
  (m) => m.name
);

export function nameableMark<T>(base: Mark<T>): NameableMark<T> {
  return attachModifiers(base, NAMEABLE_MODIFIERS) as NameableMark<T>;
}

/**
 * A "transform" modifier maps a mark to a new mark (e.g. `.cut`), rather than
 * mutating produced nodes. The transform result already carries its own
 * modifiers, so it isn't re-decorated; instead, the existing `.name()`/
 * `.label()` methods are wrapped to re-apply this decoration, keeping the
 * transform available after a naming/labeling chain.
 */
export type TransformModifier<Args extends any[] = any[]> = {
  name: string;
  transform: (mark: Mark<any>, ...args: Args) => Mark<any>;
};

/** Add transform modifiers to a mark (used by `attachCut`). */
export function attachTransformModifiers<M extends object>(
  mark: M,
  transforms: TransformModifier[]
): M {
  if (typeof mark !== "function") return mark;
  const m: any = mark;
  for (const t of transforms) {
    Object.defineProperty(m, t.name, {
      value: (...args: any[]) => t.transform(m, ...args),
      writable: true,
      configurable: true,
    });
  }
  for (const methodName of ["name", "label", "translate"] as const) {
    const original = m[methodName];
    if (typeof original === "function") {
      Object.defineProperty(m, methodName, {
        value: (...args: any[]) =>
          attachTransformModifiers(original.call(m, ...args), transforms),
        writable: true,
        configurable: true,
      });
    }
  }
  return mark;
}

/**
 * What a split returns: its groups in the order they are laid out in
 * ({@link SplitGroups}).
 *
 * Each group is a list of the items the split was given. A split
 * never looks inside an item, so an item that is itself an array is just an
 * item. With no `by` the split is by row identity, and each group is `[item]`.
 *
 * If the split also computes opts for the layout function (the axis labels
 * `{colKeys, rowKeys}` for table, a stack's `origin`), return the wrapped
 * `{entries, layoutOpts}` form instead of the bare groups.
 */
export type SplitResult<Datum> =
  | SplitGroups<Datum>
  | {
      entries: SplitGroups<Datum>;
      layoutOpts?: Record<string, unknown>;
    };

/**
 * Data-encoded opts: the mark channels (channels.ts) minus "raw" — an
 * operator's opts are layout values, always scaled, never unscaled content.
 */
export type ChannelType = Exclude<MarkChannelType, "raw">;
export type ChannelSpec = MarkChannelSpec<ChannelType>;

/**
 * Same annotations as createMark's, narrowed to the operator channel types.
 * `entry: true` runs the inference once per split entry (using each entry's
 * items) and collects the results into an array. Entry-flagged channels are
 * only meaningful in the operator (traversal) form; in the combinator form they
 * act as the aggregate form for whatever data the combinator was called with.
 */
export type ChannelAnnotations<Options> = MarkChannelAnnotations<
  Options,
  ChannelType
>;

/**
 * The user-facing input type for a single channel-annotated opt, given its
 * ChannelSpec and the datum type. Mirrors DeriveMarkProps from channels.ts
 * but also handles the `entry` flag:
 *
 *   "size" / "pos"        → number | (keyof Datum & string) | MaybeValue<T>
 *   "color"               → string | (keyof Datum & string) | MaybeValue<string>
 *   entry-flagged "size"  → (keyof Datum & string) | MaybeValue<T>[]
 *   entry-flagged "pos"   → (keyof Datum & string) | MaybeValue<T>[]
 *   entry-flagged "color" → (keyof Datum & string) | MaybeValue<string>[]
 *
 * The entry forms don't accept a scalar because the layout function expects
 * an array (one value per child) when the channel is entry-based.
 */
type ChannelInput<Spec, Datum> = Spec extends { type: infer Type; entry: true }
  ? Type extends "size"
    ?
        | (keyof Datum & string)
        | FieldExpr
        | ValueExpr
        | MaybeValue<number>[]
        | undefined
    : Type extends "pos"
      ? (keyof Datum & string) | MaybeValue<number>[] | undefined
      : Type extends "color"
        ? (keyof Datum & string) | MaybeValue<string>[] | undefined
        : never
  : Spec extends "size" | { type: "size" } | "area" | { type: "area" }
    ? number | (keyof Datum & string) | Value<number> | undefined
    : Spec extends "pos" | { type: "pos" }
      ? number | (keyof Datum & string) | Value<number> | undefined
      : Spec extends "color" | { type: "color" }
        ? string | (keyof Datum & string) | Value<string> | undefined
        : never;

/**
 * Derive the user-facing options type from a low-level layout's props type
 * and a set of channel annotations. Channel-annotated keys get the
 * channel-input widening; other keys pass through unchanged.
 */
export type DeriveOperatorOptions<LayoutProps, Channels, Datum> = {
  [K in keyof LayoutProps]: K extends keyof Channels
    ? Channels[K] extends undefined
      ? LayoutProps[K]
      : ChannelInput<NonNullable<Channels[K]>, Datum>
    : LayoutProps[K];
};

/** The low-level layout function passed as createOperator's first arg. */
export type LayoutFn<Options> = (
  opts: Options,
  children: GoFishAST[]
) => GoFishAST | PromiseLike<GoFishAST | PromiseLike<GoFishAST>>;

/**
 * Config for createOperator (second positional arg).
 *
 * - `split` (required): split the data into its groups, in order, each with
 *   a key. Can also return `keys` — axis labels (colKeys/rowKeys for table)
 *   that merge into opts before `layout` is called.
 * - `channels` (optional): per-opt data-aware encodings, applied to the opts
 *   before they reach `layout`. Mirrors createMark's channel annotations.
 *
 * Combinator form is mechanical: the factory enumerates the marks array with
 * integer keys and applies each mark to the shared data. No user hook.
 *
 * Note: the high-level `Options` type should match the low-level `layout`
 * function's opts shape. If you find yourself wanting a translation layer,
 * change one side's naming to match the other rather than threading an
 * adapter through the factory.
 */
export type OperatorConfig<Datum, Options> = {
  split: (opts: Options, d: Datum[]) => SplitResult<Datum>;
  channels?: ChannelAnnotations<Options>;
  /**
   * Optional hook returning the per-axis grouping field this operator encodes.
   * Injected into the node operator as `axisMeasures` so it can stamp the
   * ORDINAL space's `measure` — e.g. `spread({by: "lake", dir: "x"})` reports
   * `{x: "lake"}`, the x-axis names itself "lake" off its own resolved space.
   * Keyed by axis name, the way the operator names its axes (`x`/`y`, or a
   * coord-declared name such as spread's `dir: "theta"`).
   */
  axisFields?: (
    opts: Options
  ) => Record<string, string | undefined> | undefined;
  /**
   * Optional declaration of how this operator arranges its groups in space,
   * read by the relational-mark travel-axis rule (`classifyOperator` in
   * chartBuilder.ts, whose doc comment states the rule). An operator that
   * declares nothing positions nothing ("none") and takes no part in the rule.
   *   - "arrangement" — lays its groups out along one axis (spread/stack).
   *   - "value" — writes literal per-item coordinates (scatter).
   *   - "none" — positions nothing, but may still carry a splittable `by`
   *     (group).
   * The factory tags the built operator with the resolved classification, so a
   * user-built operator can opt in the same way a standard-library one does.
   */
  arrangement?: {
    kind: "arrangement" | "value" | "none";
    /** Which axes this operator positions on, from its opts. Omitted means
     *  neither. */
    positions?: (opts: Options) => { x: boolean; y: boolean };
  };
  /**
   * The operator's IR discriminator (lowercase, as on the wire), e.g.
   * "spread". When set, the factory tags the produced operator with an
   * `__serialize: { type, opts }` marker the frontend-IR emitter
   * (gofish-graphics/serialize/toJSON) reads. Each standard-library operator
   * declares it; user-built operators may omit it (the emitter falls back to
   * opaque `{ type: "derive" }` for any operator that lacks a tag). The tag
   * holds the options as the caller passed them; the emitter keeps only the
   * keys the operator's descriptor declares.
   */
  serialize?: string;
  /** It follows each mark inside its children from one child to the next
   *  (`time.sequence`), so those marks are a node each
   *  (`LayerContext.oneByOne`). */
  oneByOne?: boolean;
  /**
   * How this operator places the marks of its split when data alone places
   * them, so one mark can hold all the rows (`marks/rowMarks.ts`), given its
   * options as `layout` takes them. An operator that declares
   * nothing always gets a node per entry.
   */
  placesRows?: (layoutOpts: Options, count: number) => RowPlaces | NeedsNodes;
};

/** Stamp a combinator-form mark with its IR-serialization tag. `__combinator`
 *  tells the emitter to write the spec into the mark tree (with `children`)
 *  rather than into the operators[] list; the children ride on the tag because
 *  they are otherwise trapped inside the mark's closure. Shared by every
 *  combinator: this factory's combinator form, `layer`, and the Porter-Duff
 *  operators (both in marks/chart.ts). */
export function tagCombinator<M extends object>(
  mark: M,
  type: string,
  opts: Record<string, unknown>,
  children: unknown
): M {
  withWire(mark, { type, opts, __combinator: true, children });
  return mark;
}

export type DualModeOperator<Datum, Options> = {
  /** An operator whose options are all optional takes none (`group()`). */
  (
    ...opts: Partial<Options> extends Options
      ? [opts?: Options]
      : [opts: Options]
  ): TranslatableOperator<Datum[], Datum[]>;
  (
    opts: Options,
    marks: MarkChild[] | Promise<MarkChild[]>
  ): NameableMark<Datum[]>;
};

export type TranslatableOperator<T, U> = Operator<T, U> & {
  translate(opts: TranslateModifierOptions): TranslatableOperator<T, U>;
  /** Name each group this operator makes, so `selectAll(name)` yields one
   *  ref per group, whose `datum` is the group's rows. */
  name(layerName: string | Token): TranslatableOperator<T, U>;
  label(
    accessor: LabelAccessor,
    options?: LabelOptions
  ): TranslatableOperator<T, U>;
  /** How this operator's CHILDREN are arranged in time in each phase of an
   *  animation: `time.stagger({ ... })` or `time.parallel()`. */
  transition(spec: OperatorTransition): TranslatableOperator<T, U>;
};

function attachTranslateOption<T extends object>(
  target: T,
  translate: (opts: TranslateModifierOptions) => T
): T {
  Object.defineProperty(target, "translate", {
    value: translate,
    writable: true,
    configurable: true,
  });
  return target;
}

/**
 * Attach a chained method (`.name`, `.label`, `.transition`) to an operator
 * (traversal form). `set` is the mutation the executing operator's closure
 * consults: see `dual`'s operator branch, where `groupModifiers` and
 * `transitionState` are read at execution time, once per `.flow()` run. The
 * method returns `target`, so the calls chain in any order.
 */
function attachChainedMethod<T extends object, A extends unknown[]>(
  target: T,
  method: "name" | "label" | "transition",
  set: (...args: A) => void
): T {
  Object.defineProperty(target, method, {
    value: (...args: A) => {
      set(...args);
      return target;
    },
    writable: true,
    configurable: true,
  });
  return target;
}

function translateOperator<T, U>(
  operator: Operator<T, U>,
  opts: TranslateModifierOptions
): TranslatableOperator<T, U> {
  const translated: Operator<T, U> = async (mark) => {
    const arranged = await operator(mark);
    return translateMark(arranged, opts) as Mark<T>;
  };
  // `translated` is a NEW function object wrapping `operator`, so it starts
  // with no `__serialize` tag of its own. Without copying the base
  // operator's tag forward (and stamping `translate`), `operatorToIR`'s
  // `readTag` would find nothing here and silently fall back to the opaque
  // `{type: "derive"}` IR — losing both `.translate()` and any chained
  // `.label()` from the wire.
  const baseTag = wireOf(operator);
  if (baseTag) {
    withWire(translated, { ...baseTag, translate: opts });
  }
  // Same for the spatial classification: a translated operator arranges its
  // groups exactly as the base one does.
  const baseArrangement = (operator as any).__arrangement;
  if (baseArrangement) {
    (translated as any).__arrangement = baseArrangement;
  }
  const withTranslate = attachTranslateOption(translated, (next) =>
    translateOperator(translated, next)
  ) as TranslatableOperator<T, U>;
  // Delegate `.label()` to the base operator's own setter so the pending
  // calls (closed over inside the base operator's execution closure) stay
  // shared no matter which chain order produced this wrapper —
  // `.translate().label()` and `.label().translate()` both land here.
  if (typeof (operator as any).label === "function") {
    attachChainedMethod(
      withTranslate,
      "label",
      (accessor: LabelAccessor, options?: LabelOptions) => {
        (operator as any).label(accessor, options);
        const tag = wireOf(translated);
        if (tag) {
          pushLabelField(tag, labelIRField(accessor, options));
        }
      }
    );
  }
  // `.name()` and `.transition()` delegate the same way, so either chain
  // order works.
  if (typeof (operator as any).name === "function") {
    attachChainedMethod(withTranslate, "name", (layerName: string | Token) => {
      (operator as any).name(layerName);
      const tag = wireOf(translated);
      if (tag && typeof layerName === "string") tag.name = layerName;
    });
  }
  if (typeof (operator as any).transition === "function") {
    attachChainedMethod(
      withTranslate,
      "transition",
      (spec: OperatorTransition) => (operator as any).transition(spec)
    );
  }
  return withTranslate;
}

/** Whether `value` is a category and not a number: "a" is one. "5", NaN and a
 *  missing value are not. */
const isCategory = (value: unknown): boolean =>
  value != null && typeof value !== "number" && !Number.isFinite(Number(value));

function isNonNumericEntryField(
  accessor: unknown,
  data: Record<string, unknown>[]
): accessor is string {
  if (typeof accessor !== "string") return false;
  const read = readerOf(data, accessor);
  for (let j = 0; j < data.length; j++) {
    if (isCategory(read(j))) return true;
  }
  return false;
}

/** The error for a row placed at a category (`scatter({ x: "species" })` with
 *  no `by`), at the call `site`. */
function categoryPositionError(
  site: string,
  channel: string,
  field: string,
  data: Record<string, unknown>[]
): Error {
  const read = readerOf(data, field);
  let row = 0;
  while (!isCategory(read(row))) row++;
  const dir = channel === "x" || channel === "y" ? `"${channel}"` : "...";
  return new Error(
    `[gofish] ${site}: "${field}" holds categories (such as ` +
      `${JSON.stringify(read(row))}), but a scatter places marks at numbers. ` +
      `Place the categories with a spread before the scatter: ` +
      `spread({ by: "${field}", dir: ${dir}, spacing: Spacing.pitch(80) }).`
  );
}

/**
 * Apply channel annotations: runs inferSize/inferPos/inferColor on the
 * specified opts keys, returning a new opts object.
 *
 * - Plain channels ("size"/"pos"/"color") aggregate over all of `d` and
 *   produce a single value.
 * - Entry-flagged channels (`{type, entry: true}`) run once per split entry
 *   and collect the results, one value per entry ({@link PerGroup}).
 * - If the opts value is already an array, channels pass it through unchanged
 *   (user supplied the final form directly).
 */
function applyChannels<Options extends Record<string, any>>(
  opts: Options,
  channels: ChannelAnnotations<Options> | undefined,
  d: any,
  entries: SplitGroups<any> | undefined,
  operator: string
): Options {
  if (!channels) return opts;
  const out: any = { ...opts };
  for (const key of Object.keys(channels) as Array<keyof Options>) {
    const spec = channels[key];
    const val = out[key];
    if (val === undefined || spec === undefined) continue;
    const infer = (
      type: Exclude<ChannelType, "dims">,
      spec: ChannelSpec,
      val: any
    ) => {
      const flags =
        typeof spec === "object" && !isDimsFormSpec(spec) ? spec : undefined;
      return applyChannel(
        type,
        flags?.entry === true,
        flags?.discrete === true,
        val,
        d,
        entries,
        opts,
        String(key),
        channelSite(operator, String(key), val)
      );
    };
    // Only the shape form of ribbon and line reads a function value.
    if (isFunValue(val)) throw functionInChannelError(operator, String(key));
    const type: ChannelType = typeof spec === "string" ? spec : spec.type;
    if (type !== "dims") {
      out[key] = infer(type, spec, val);
      continue;
    }
    // A `dims` bag is one channel per slot: the channel of the slot's
    // top-level counterpart when the spec names a form, else a size or a
    // position by the slot's structure, with the bag's flags.
    const form = isDimsFormSpec(spec) ? spec.form : undefined;
    out[key] = mapAxisDims(
      val,
      (v, slot) => {
        if (form === undefined) return infer(axisSlotKind(slot), spec, v);
        const counterpart = counterpartSpec(channels, form, slot);
        if (counterpart === undefined) return v;
        const t =
          typeof counterpart === "string" ? counterpart : counterpart.type;
        if (t === "dims")
          throw new Error(
            `${form.where}: a slot cannot stand for a dims option.`
          );
        return infer(t, counterpart, v);
      },
      form
    );
  }
  return out as Options;
}

const isDimsFormSpec = (spec: ChannelSpec): spec is DimsChannelSpec =>
  typeof spec === "object" && "form" in spec;

/** The spec of the top-level option a `dims` slot stands for
 *  ({@link DimsChannelSpec}), or `undefined` when that option has no channel.
 *  The counterparts on the two axes must agree, since the slot's axis is not
 *  known until the enclosing coordinate space is. */
function counterpartSpec(
  channels: Record<string, ChannelSpec | undefined>,
  form: DimsChannelSpec["form"],
  slot: AxisDimsSlot
): ChannelSpec | undefined {
  const [x, y] = form.topLevel[slot]!;
  const spec = channels[x];
  if (JSON.stringify(spec) !== JSON.stringify(channels[y])) {
    throw new Error(
      `${form.where}: the ${slot} slot stands for ${x} and ${y}, whose ` +
        `channels differ, so it has no single channel.`
    );
  }
  return spec;
}

/** One channel of {@link applyChannels}: infer `val` as a `type` channel. */
function applyChannel(
  type: Exclude<ChannelType, "dims">,
  perEntry: boolean,
  discrete: boolean,
  val: any,
  wholeData: any[],
  entries: SplitGroups<any> | undefined,
  opts: Record<string, any>,
  channel: string,
  site: string
): any {
  // User already supplied the final-form array — leave it alone. This is
  // also the path for combinator-form callsites that pre-built per-child
  // arrays (e.g. `scatter({x: [0, 1, 2]}, [...marks])`), and for entry-
  // flagged channels where the user passed an explicit array.
  if (Array.isArray(val)) return val;
  // The column (its measure and its schema type) is loop-invariant across
  // split entries (it depends only on the accessor and what `wholeData`
  // carries, not on which items a given entry holds), so resolve it once per
  // channel. Only size/area/pos consume it; computing it for color/raw would
  // add a spurious conflict-throw site.
  const column =
    type === "size" || type === "area" || type === "pos"
      ? resolveColumn(wholeData, val)
      : undefined;
  if (perEntry && entries !== undefined) {
    /** `accessor` over each entry's rows. */
    const over = (accessor: any): PerGroup<any> =>
      inferOver(type, accessor, entries, column ?? {}, site) ??
      new PerGroup(
        Array.from(entries.values(), (items) =>
          CHANNEL_INFER[type](accessor, items, column, site)
        )
      );
    if (type === "pos" && discrete && isNonNumericEntryField(val, wholeData)) {
      // Entries split by row position are no categories, so a category gives
      // a row no place.
      if (isChunk(splitByOf(opts.by)))
        throw categoryPositionError(site, channel, val, wholeData);
      return [...entries.keys()].map((_, i) =>
        discretePosition(i, entries.size)
      );
    }
    // Window maps (`field(...).normalize()`, or any map with no fold after
    // it, on an operator's entry-flagged size channel): this is expression
    // evaluation, not channel logic, so the WINDOW is all this factory
    // supplies. Each entry evaluates the expression before its trailing
    // maps (its fold if it has one, else the channel's own default sum,
    // exactly as any size accessor would), and fieldExpr.ts's
    // applyWindowMaps runs the maps over the entries' values (normalize's
    // shares). `channels.ts` gains no ops knowledge from this.
    if (type === "size" && hasWindowMaps(val)) {
      const { pre, maps } = splitWindowMaps(val);
      return applyWindowMaps(
        over(pre).list(),
        maps,
        fieldNameOf(val) ?? "value",
        fieldNameOf(opts.by)
      );
    }
    // Value aggregation uses each entry's items; the column comes from
    // `wholeData` (the binned array still carries the symbol — each per-entry
    // slice does not).
    return over(val);
  }
  return CHANNEL_INFER[type](val, wholeData, column, site);
}

/**
 * Factory-only opts that never flow through to the low-level `layout` function.
 * `by`: the universal split-spec key.
 * `debug`: diagnostic-only, handled inside `split` if at all.
 */
const FACTORY_ONLY_KEYS = new Set<string>(["by", "debug"]);

/** Strip factory-only keys from opts before passing to `layout`. */
function stripFactoryKeys<Options extends Record<string, any>>(
  opts: Options
): Options {
  const out: any = {};
  for (const [k, v] of Object.entries(opts)) {
    if (!FACTORY_ONLY_KEYS.has(k)) out[k] = v;
  }
  return out as Options;
}

/** Build the low-level opts passed to `layout`. A Python accessor in a
 *  channel is resolved first, over every row `applyChannels` reads (the
 *  whole input and each entry's rows), so `applyChannels` stays synchronous
 *  (`resolveChannelAccessors`, #1080). */
async function buildLayoutOpts<Datum, Options extends Record<string, any>>(
  channels: ChannelAnnotations<Options> | undefined,
  opts: Options,
  d: Datum[],
  entries: SplitGroups<Datum> | undefined,
  layoutOpts: Record<string, unknown> | undefined,
  layerContext: LayerContext,
  operator = "operator",
  /** The operator, whose steps are kept from run to run (`steps.ts`). */
  of: object = opts
): Promise<readonly [Options, Diagnostic[]]> {
  const pending = resolveChannelAccessors(
    opts,
    channels,
    () => {
      const rows = new Set<unknown>(rowObjectsOf(d));
      for (const items of entries?.values() ?? []) {
        for (const row of rowObjectsOf(items)) rows.add(row);
      }
      // The input's rows, with its column types (a Python accessor's call
      // sends them, typed, across the bridge).
      return copyColumnTypes([...rows], d);
    },
    // The groups a Python map or reduce is read over: the whole input and
    // each entry, the arrays `applyChannels` reads.
    () => [d, ...(entries?.values() ?? [])]
  );
  const resolved = isThenable(pending) ? await pending : pending;
  const { registrar } = layerContext;
  return step(
    registrar?.steps,
    of,
    "options",
    [resolved, d, entries, layoutOpts],
    () => {
      // The one call of an operator's channel functions, with the notes they
      // find (a sum of a column whose merge is not declared).
      const [withChannels, notes] = collectNotes(() =>
        withRegistrar(registrar, () =>
          applyChannels(resolved, channels, d, entries, operator)
        )
      );
      const stripped = stripFactoryKeys(withChannels);
      // Merge the opts the split computed (e.g. colKeys, rowKeys for table).
      return [{ ...stripped, ...layoutOpts } as Options, notes] as const;
    }
  );
}

/** The one call of an operator's layout function, in the scope of the
 *  context the operator is applied in (`time.sequence` reads its clock in
 *  it). The node built keeps the notes its channels found (`notes`) and the
 *  ones the layout function finds (a tiling's sum). */
async function layOut<Options>(
  layout: (opts: Options, nodes: GoFishNode[]) => unknown,
  opts: Options,
  nodes: GoFishNode[],
  layerContext: LayerContext,
  notes: readonly Diagnostic[]
): Promise<GoFishNode> {
  const [pending, more] = collectNotes(() =>
    withRegistrar(layerContext.registrar, () => layout(opts, nodes))
  );
  const node = (await pending) as GoFishNode;
  keepNotes(node, [...notes, ...more]);
  return node;
}

/**
 * Factory that turns a low-level `layout` function plus `{split, channels}`
 * config into a layout operator with both combinator and operator (traversal)
 * forms.
 *
 * Signature mirrors `createMark(shapeFn, channels)` — low-level builder
 * first, config second.
 */
export function createOperator<Datum, Options extends Record<string, any>>(
  layout: LayoutFn<Options>,
  cfg: OperatorConfig<Datum, Options>
): DualModeOperator<Datum, Options> {
  function dual(opts: Options): TranslatableOperator<Datum[], Datum[]>;
  function dual(
    opts: Options,
    marks: MarkChild[] | Promise<MarkChild[]>
  ): NameableMark<Datum[]>;
  function dual(
    given?: Options,
    marks?: MarkChild[] | Promise<MarkChild[]>
  ): TranslatableOperator<Datum[], Datum[]> | NameableMark<Datum[]> {
    /** The scope this operator's marks are built in. */
    const scopeOf = (given: LayerContext | undefined): LayerContext =>
      cfg.oneByOne ? markContext(given).matchedOneByOne() : markContext(given);
    // A strategy kind used bare is read as its value from here on. Options
    // left out are none (`group()`).
    const opts = withKindValues(given ?? ({} as Options));
    if (marks !== undefined) {
      // Combinator form: apply each mark to the same data d, then layout.
      const withChildren =
        (children: MarkChild[] | Promise<MarkChild[]>): Mark<Datum[]> =>
        async (d: Datum[], key?: string | number, given?: LayerContext) => {
          const layerContext = scopeOf(given);
          // Marks may be a Promise<Mark[]> when produced by helpers like
          // `map(...)` — await before mapping. Entries may also be already
          // resolved nodes (e.g. `ref(...)`) rather than mark functions, so
          // pass non-functions through as-is.
          const resolvedMarks = await Promise.resolve(children);
          // Each child is a mark position over `d` (a chart or chain binds it
          // as an empty scope). Its key is local (not parent-prefixed) —
          // matches the operator form: a nested grouping's keys are scoped to
          // its own subtree, so ordinal axis labels read locally and per-layer
          // uniqueness suffices.
          const nodes = await resolveEach(
            resolvedMarks,
            layerContext,
            (mark, i) => resolveMarkResult(mark, layerContext, d, i)
          );
          const [read, notes] = await buildLayoutOpts(
            cfg.channels,
            opts,
            d,
            undefined,
            undefined,
            layerContext,
            cfg.serialize
          );
          const node = await layOut(
            layout as any,
            { ...read },
            nodes as GoFishNode[],
            layerContext,
            notes
          );
          node.datum = datumOfInput(d);
          return node;
        };
      const combinator = nameableMark(withChildren(marks));
      // Each child is applied to the combinator's own input. A child list
      // that is still a promise (`map(...)`) cannot be read until the
      // combinator is applied, so its children resolve per input.
      if (Array.isArray(marks)) {
        forwardInputsResolver(combinator, marks, (children) =>
          withChildren(children as MarkChild[])
        );
      }
      if (cfg.serialize) {
        // A percent or fr length only where its descriptor takes one.
        checkLengths(
          Frontend.acceptedFields("combinator-mark", cfg.serialize),
          cfg.serialize,
          opts as Record<string, unknown>
        );
        tagCombinator(combinator, cfg.serialize, opts, marks);
      }
      return combinator;
    }
    // Operator (traversal) form: split d, apply mark per leaf, layout.
    // A modifier chained on the operator (`.name(layerName)`,
    // `.label(accessor, options?)`) is applied to each GROUP node: the
    // node(s) one leaf produced, which carry the leaf's rows as their datum.
    // It is chained AFTER `dual(opts)` returns, so the pending calls live in
    // this closed-over list, which holds the `.name()` and `.label()` calls,
    // and are read fresh each time the operator executes (once per `.flow()`
    // run) — see the per-leaf stamp below and the `attachChainedMethod`
    // calls at the bottom. Repeated calls append, so every group gets one
    // application per call: an operator's `.name()` adds a name on each
    // call, while a mark's `.name()` replaces the one it has.
    let groupModifiers: GroupModifierCall[] = [];
    // `.transition(spec)` chained after `dual(opts)`: read at execution time
    // like `groupModifiers`, and recorded on the node `layout` builds.
    let transitionState: OperatorTransition | undefined;
    const operator: Operator<Datum[], Datum[]> = async (mark) => {
      const arranged: Mark<Datum[]> = async (
        d: Datum[],
        key?: string | number,
        given?: LayerContext
      ) => {
        // What is chained on this operator reads the marks inside each group,
        // as it does those inside a mark it is chained on.
        const layerContext =
          groupModifiers.some(({ modifier }) => modifier.oneByOne) ||
          transitionState !== undefined
            ? scopeOf(given).matchedOneByOne()
            : scopeOf(given);
        // Expand-kind marks (e.g. `cut`) consume the whole group at once and
        // emit N nodes 1:1 with the data — so the operator hands them a single
        // leaf containing all rows, regardless of the operator's own `split`
        // config. (The per-operator split, e.g. spread's identity split that
        // the waffle grid relies on, only applies to per-item marks.) The
        // resulting N expanded nodes are then arranged by `layout` below.
        const isExpand = getMarkKind(mark) === "expand";
        // An expand mark turns a group's rows into an ARRAY of slice nodes,
        // but a `by`-grouped operator needs exactly ONE child node per group.
        // So the cut can't hang directly under the `by`-operator — interpose a
        // layout operator between the grouping and the cut to collapse each
        // group's slices into a single node first.
        if (isExpand && (opts as any).by !== undefined) {
          throw new Error(
            `cut is an expand mark: it turns each group's rows into an array of ` +
              `slice nodes, but a \`by\`-grouped operator needs exactly one node ` +
              `per group. Interpose a layout operator between the by-grouping and ` +
              `the cut so each group's slices collapse into one node, e.g. ` +
              `.flow(spread({ by }), stack({ dir }))`
          );
        }
        /** A step of the chart's run (`steps.ts`): the split of these rows,
         *  and what is read off it. */
        const steps = layerContext.registrar?.steps;
        // Split leaves are fresh sub-arrays (groupBy/filter/slice) that don't
        // inherit `d`'s column types (schema.ts). Re-tag each leaf so a
        // MARK channel applied per leaf (createMark → inferSize/inferPos with no
        // precomputed measure) reads the column's unit off its own data — e.g.
        // a bin's `start`/`end`/`size` resolve to the source field's units, not
        // the literal field name, matching the operator-channel path (#534) —
        // and a nested split or a mark's color channel still sees an ordered
        // column.
        const [entries, splitLayoutOpts] = step(
          steps,
          operator,
          "split",
          [d, isExpand],
          () => {
            const result = isExpand
              ? Split.of<SplitKey, Datum>([[0, d]])
              : cfg.split(opts, d);
            const [entries, layoutOpts] =
              result instanceof Split
                ? [result, undefined]
                : [result.entries, result.layoutOpts];
            entries.tagged((leaf) => void copyColumnTypes(leaf, d));
            return [entries, layoutOpts] as const;
          }
        );
        // Resolve the mark's batch accessors (a Python `zOrder` callback)
        // over every group at once, rather than once per group. A mark with
        // none is applied as it is, with no async step.
        const resolveMark = inputsResolver(mark);
        const leafMark = resolveMark
          ? await resolveMark([...entries.values()])
          : mark;
        // The options `layout` takes, read once, and only after the marks
        // unless the mark holds the rows itself.
        let layoutOpts: ReturnType<typeof buildLayoutOpts<Datum, Options>>;
        const readLayoutOpts = () =>
          (layoutOpts ??= buildLayoutOpts(
            cfg.channels,
            opts,
            d,
            entries,
            splitLayoutOpts,
            layerContext,
            cfg.serialize,
            operator
          ));
        const by: SplitBy | undefined = (opts as any).by;
        if (cfg.placesRows !== undefined) {
          const placesRows = cfg.placesRows;
          const one = await oneMark({
            leaf: groupModifiers.reduce(
              modifiedRows,
              keyedLeaf(rowLeafOf(leafMark), by)
            ),
            groups: entries,
            data: d,
            places: async () => {
              const [options] = await readLayoutOpts();
              return step(steps, operator, "places", [options], () =>
                placesRows(options, entries.size)
              );
            },
            context: layerContext,
          });
          if (!isNeedsNodes(one)) {
            keepNotes(one, (await readLayoutOpts())[1]);
            return one;
          }
        }
        // Route each leaf through applyMark so expand-kind marks (e.g. `cut`)
        // can return arrays that we flatten across leaves. A per-item mark is
        // called once per leaf and applyMark wraps its node in a singleton.
        const nodesPerLeaf = await resolveEach(
          [...entries.entries()],
          layerContext,
          async ([i, leaf]) => {
            // Local group key — NOT parent-prefixed. A nested grouping's keys
            // (e.g. species under a lake) are scoped to their own subtree, so
            // the ordinal axis labels read `Bass` not `Lake A-Bass`, and each
            // grouping level's axis names itself by its own keys. Uniqueness is
            // per-layer (each operator's children), which ordinal domains
            // rely on — never global.
            // A binned key (`field(x).bin(p)`, `struct({ x, y }).bin(b)`) is
            // a cell: the node's key is its id, and the node keeps the cell
            // itself for the ordinal space it folds into
            // (`ORDINAL_TYPE.cells`).
            const cell = i instanceof KeyCell ? i : undefined;
            const currentKey = idOfKey(i);
            const leafNodes = await applyMark(
              leafMark,
              leaf,
              currentKey,
              layerContext
            );
            const keyStr = currentKey?.toString() ?? "";
            // Positional key when this operator splits by row position (no
            // `by`, which is `chunk(1)`, or any `chunk(n)`): any ordinal
            // folded from it is `anonymous` (renders no axis or labels). A
            // field `by` or a key function yields data-value keys (semantic):
            // a function's keys label their axis, which has no title.
            const synthetic = isChunk(splitByOf(by));
            for (const node of leafNodes) {
              node.setKey(keyStr);
              node._syntheticKey = synthetic;
              node.keyCell = cell;
              splitBy(node, by);
            }
            // The modifiers chained on this operator (`groupModifiers`, one
            // entry per call): stamp every node this leaf produced with the
            // leaf's own subdata, so the group node's datum is its rows (a
            // ref to it reads them, and `resolveLabelTargets`'s "a node
            // with datum keeps its own label" gate fires), then apply each
            // call to it as its mark modifier applies to a mark's node. For
            // `.label()`: a string accessor must be constant across the
            // group's rows (true by construction for a `by`-field —
            // `resolveLabelText` throws otherwise); a `field(...)` aggregate
            // accessor (e.g. `field("count").sum()`) folds the group's rows
            // to one value; a function accessor receives the whole leaf,
            // enabling arbitrary aggregate labels (e.g. `(rows) =>
            // rows.length`).
            if (groupModifiers.length > 0) {
              for (const node of leafNodes) {
                if (node.datum === undefined) node.datum = leaf;
                for (const { modifier, args } of groupModifiers) {
                  // Awaited only when it is async, so a sync modifier adds no
                  // step between this group and the next.
                  const applied = modifier.apply(
                    node,
                    layerContext,
                    leaf,
                    ...args
                  );
                  if (applied) await applied;
                }
              }
            }
            return leafNodes;
          }
        );
        const nodes = nodesPerLeaf.flat();
        const [read, notes] = await readLayoutOpts();
        const lowOpts = withLists(read);
        // Carry the grouping field (e.g. spread's `by`) into the node operator
        // so it can stamp the ORDINAL space it builds with a `measure` — the
        // discrete axis names itself off its own space, mirroring how a
        // continuous channel's field becomes its space's measure. `by` is a
        // stripped factory key, so route the resolved per-axis grouping field
        // (the `axisFields` config) to the node operator as `axisMeasures`.
        const groupMeasures = cfg.axisFields?.(opts);
        if (
          groupMeasures &&
          Object.values(groupMeasures).some((m) => m !== undefined)
        ) {
          (lowOpts as any).axisMeasures = groupMeasures;
        }
        // The one call of the layout function, as in the combinator form.
        const built = await layOut(
          layout as any,
          lowOpts,
          nodes as GoFishNode[],
          layerContext,
          notes
        );
        if (transitionState !== undefined) {
          recordOperatorTransition(built, transitionState);
        }
        return built;
      };
      return arranged;
    };
    // Tag the operator with its declared spatial classification, so the
    // relational-mark travel-axis rule reads a declaration rather than
    // guessing from the IR discriminator. See `OperatorConfig.arrangement`.
    if (cfg.arrangement) {
      (operator as any).__arrangement = {
        kind: cfg.arrangement.kind,
        positions: cfg.arrangement.positions?.(opts) ?? { x: false, y: false },
        by: (opts as any).by,
        fields: cfg.axisFields?.(opts),
      };
    }
    // Tag the operator with IR-serialization metadata so the frontend-IR
    // emitter can reconstruct it as `{ type, ...opts }` on the wire.
    if (cfg.serialize) {
      // A percent or fr length only where its descriptor takes one.
      checkLengths(
        Frontend.acceptedFields("operator", cfg.serialize),
        cfg.serialize,
        opts as Record<string, unknown>
      );
      withWire(operator, { type: cfg.serialize, opts });
    }
    const withTranslate = attachTranslateOption(operator, (translateOpts) =>
      translateOperator(operator, translateOpts)
    ) as TranslatableOperator<Datum[], Datum[]>;
    attachChainedMethod(withTranslate, "name", (layerName: string | Token) => {
      groupModifiers = [
        ...groupModifiers,
        { modifier: groupNameModifier, args: [layerName] },
      ];
      const tag = wireOf(operator);
      if (tag && typeof layerName === "string") tag.name = layerName;
    });
    attachChainedMethod(
      withTranslate,
      "label",
      (accessor: LabelAccessor, options?: LabelOptions) => {
        groupModifiers = [
          ...groupModifiers,
          {
            modifier: labelModifier,
            args: labelModifier.bind(accessor, options),
          },
        ];
        const tag = wireOf(operator);
        if (tag) {
          pushLabelField(tag, labelIRField(accessor, options));
        }
      }
    );
    attachChainedMethod(
      withTranslate,
      "transition",
      (spec: OperatorTransition) => {
        transitionState = spec;
      }
    );
    return withTranslate;
  }
  return dual as DualModeOperator<Datum, Options>;
}
