// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki The Mark Factory — /internals/frontend/mark-factory
// </gofish-wiki>

import { applyFilter, displayFilter, type WithEffect } from "./drawEffect";
import { Frontend } from "gofish-ir";
import { checkLengths } from "./length";

import { subset } from "./rowTable";
import { copyColumnTypes } from "./schema";
import type { JSX } from "solid-js";
import { GoFishAST } from "./_ast";
import { breadthFirst, GoFishNode } from "./_node";
import type { AxesOptions, View } from "./gofish";
import _, { ListOfRecursiveArraysOrValues } from "lodash";
import { ChartBuilder, LayerBuilder } from "./marks/chart";
// From markResult, which imports neither chartBuilder nor createOperator, so
// the dependency between those modules keeps running one way.
import {
  LayerContext,
  datumOfInput,
  markContext,
  resolveEach,
  resolveMarkResult,
} from "./marks/markResult";
import { withRegistrar } from "../interaction/resolveContext";
import { step } from "../interaction/steps";
import { withStraightline } from "./choice/firstFit";
import { collectNotes, keepNotes } from "./diagnostics";
import {
  CHANNEL_INFER,
  channelSite,
  hasNoValue,
  inferOver,
  needsResolving,
  resolveChannelAccessors,
  resolveColumn,
  type ColumnInfo,
  ChannelAnnotations,
  ChannelType,
  DeriveMarkProps,
  inferEntrySize,
} from "./channels";
import {
  withMarkKind,
  getMarkKind,
  nameableMark,
  forwardInputsResolver,
  type TranslateModifierOptions,
  type MarkKind,
  type ZOrderValue,
  type HiddenValue,
} from "./marks/createOperator";
import { isValue } from "./data";
import { CodeColumn, DISAGREE, PerGroup, channelOver } from "./columns";
import { inks } from "./geometry/outline";
import {
  HeldRows,
  isNeedsNodes,
  needsNodes,
  withRowLeaf,
  type RowGroups,
  type RowLeaf,
} from "./marks/rowMarks";
import { liveChannelsOf, splitLiveChannels } from "../interaction/live";
import { Mark, MarkChild } from "./types";
import type { RelateFn } from "./constraints";
import type { LabelAccessor, LabelOptions } from "./labels/labelPlacement";
import type { Token } from "./createName";
import type { AnchorSink } from "./marks/chartBuilder";
import type { MarkTransition } from "../animation/transition";
import { attachTerminals } from "./marks/terminals";
import { withWire, wireOf } from "./wire";
import { isThenable } from "../util";
import { withKindValues } from "./strategyKind";
import { functionInChannelError, groupFun } from "./groupExpr";

export interface RenderOptions {
  w?: number;
  h?: number;
  x?: number;
  y?: number;
  transform?: { x?: number; y?: number };
  debug?: boolean;
  defs?: JSX.Element[];
  axes?: AxesOptions;
}

/**
 * A single child element: a GoFishAST node, a promise of one, a mark (function),
 * or a chart builder (`chart(...).mark(...)`, with or without `.layer(...)` tiers).
 * Marks are resolved by calling them with `undefined` (no data) to produce a
 * node; builders are resolved through their own `resolve()`.
 */
type GoFishChild =
  | GoFishAST
  | Promise<GoFishAST>
  | Mark<any>
  | ChartBuilder<any, any>
  | LayerBuilder;

/**
 * Children input type that can be a recursive structure, a promise of it, or null.
 * Accepts marks (functions) alongside GoFishAST nodes.
 */
export type GoFishChildrenInput =
  | ListOfRecursiveArraysOrValues<GoFishChild>
  | Promise<ListOfRecursiveArraysOrValues<GoFishChild>>
  | null;

/**
 * Children input type with thunks that can be a recursive structure, a promise of it, or null
 */
type GoFishChildrenInputWithThunks =
  | ListOfRecursiveArraysOrValues<
      GoFishChild | (() => GoFishAST | Promise<GoFishAST>)
    >
  | Promise<
      ListOfRecursiveArraysOrValues<
        GoFishChild | (() => GoFishAST | Promise<GoFishAST>)
      >
    >
  | null;

/** A Promise-like object that also carries GoFishNode's chainable methods, so
 *  `.render()` / `.name()` / … work on the promises withGoFish returns. */
export interface PromiseWithRender<T> extends Promise<T> {
  render(container: HTMLElement, options: RenderOptions): Promise<View>;
  toSVG(options?: Parameters<GoFishNode["toSVG"]>[0]): Promise<string>;
  toSVGElement(
    options?: Parameters<GoFishNode["toSVGElement"]>[0]
  ): Promise<SVGSVGElement>;
  save(
    filename: string,
    options?: Parameters<GoFishNode["save"]>[1]
  ): Promise<void>;
  toDisplayList(
    options?: Parameters<GoFishNode["toDisplayList"]>[0]
  ): ReturnType<GoFishNode["toDisplayList"]>;
  name(name: string | Token): PromiseWithRender<T>;
  label(accessor: LabelAccessor, options?: LabelOptions): PromiseWithRender<T>;
  setKey(key: string): PromiseWithRender<T>;
  relate(fn: RelateFn): PromiseWithRender<T>;
  zOrder(value: number): PromiseWithRender<T>;
  hidden(value?: boolean): PromiseWithRender<T>;
  scope(): PromiseWithRender<T>;
}

/**
 * Type guard to check if a value has a render method like GoFishNode
 */
function hasRenderMethod(value: any): value is GoFishNode {
  return value instanceof GoFishNode && typeof value.render === "function";
}

/**
 * Reify one operator child into a node. A child is a thunk/mark, a chart BUILDER
 * (a single-tier `chart(...).mark(...)` or a layered `....layer(...)`), a
 * thenable, or an already-built node; `resolveMarkResult` is the one place that
 * knows all four, so both child loops below go through here. It calls a thunk
 * with `NO_ROWS` (a root has no rows) and reifies whatever it returns.
 *
 * `null`/`undefined` (a thunk that opted out) comes back as `undefined` and is
 * dropped by the caller.
 */
async function reifyChild(
  child: unknown,
  layerContext: LayerContext,
  rows?: unknown,
  key?: string | number
): Promise<GoFishAST | undefined> {
  if (child == null) return undefined;
  return (
    (await resolveMarkResult(child as any, layerContext, rows, key)) ??
    undefined
  );
}

/** The GoFishNode methods `addRenderMethod` republishes on a promise: each one
 *  applies to the resolved node and rewraps the result. */
const CHAINABLE_NODE_METHODS = [
  "name",
  "scope",
  "label",
  "setKey",
  "relate",
  "zOrder",
  "hidden",
] as const;

/** Wrap a Promise so GoFishNode's chainable methods and the export terminals
 *  can be called on it directly. */
export function addRenderMethod<T>(promise: Promise<T>): PromiseWithRender<T> {
  // Export terminals (render / toSVG / toSVGElement / save / toDisplayList) come
  // from the shared registry, so adding one touches a single list. The promise
  // resolves to a node directly; a non-GoFishNode result is unexportable.
  // See terminals.ts.
  attachTerminals(promise, async () => {
    const result = await promise;
    if (result instanceof GoFishNode) return result;
    throw new Error(
      "Cannot call an export terminal on this result. Only GoFishNode instances support export."
    );
  });

  for (const method of CHAINABLE_NODE_METHODS) {
    (promise as any)[method] = (...args: any[]) =>
      addRenderMethod(
        promise.then((result) =>
          result instanceof GoFishNode
            ? ((result as any)[method](...args) as T)
            : result
        )
      );
  }

  return promise as PromiseWithRender<T>;
}

/**
 * Recursively flattens nested structures and awaits all promises, returning a flat array.
 * If the type includes functions (thunks), they are preserved (not called).
 * Always returns a flat array.
 * ChartBuilder instances are automatically resolved.
 */
export async function flattenAndAwaitPromises<T>(
  value:
    | T
    | Promise<T>
    | ListOfRecursiveArraysOrValues<T | Promise<T>>
    | Promise<ListOfRecursiveArraysOrValues<T | Promise<T>>>
    | null
    | undefined
): Promise<T[]> {
  if (value === null || value === undefined) {
    return [];
  }

  if (value instanceof Promise) {
    const resolved = await value;
    return flattenAndAwaitPromises(resolved);
  }

  // A chart/layer builder falls through to the single-value case below, which
  // preserves it unresolved — resolution is the child loops' business.

  if (Array.isArray(value)) {
    const awaited = await Promise.all(
      value.map((item) => flattenAndAwaitPromises(item))
    );
    return _.flattenDeep(awaited) as T[];
  }

  return [value as T];
}

/**
 * Process children sequentially, calling thunks and awaiting promises one at a time
 * ChartBuilder instances are automatically resolved sequentially
 */
export async function reifyChildrenSequentially(
  children: (
    | GoFishAST
    | (() => GoFishAST | Promise<GoFishAST>)
    | ChartBuilder<any, any>
    | LayerBuilder
    | Mark<any>
  )[],
  layerContext: LayerContext
): Promise<GoFishAST[]> {
  // A thunked promise must resolve before the next child is resolved.
  const resolved: GoFishAST[] = [];

  for (const child of children) {
    const node = await reifyChild(child, layerContext);
    if (node != null) resolved.push(node);
  }

  return resolved;
}

/**
 * Parse a node operator's `(opts?, children?)` / `(children)` overload. Both
 * factories below share it, so the two call shapes are defined once.
 */
function parseOperatorArgs<T extends Record<string, any>, C>(
  args: any[],
  fnName: string
): { opts: T; children: C | undefined } {
  if (args.length > 2) {
    throw new Error(
      `${fnName}: Expected 0, 1, or 2 arguments, got ${args.length}`
    );
  }
  if (args.length === 2)
    return { opts: args[0] ?? ({} as T), children: args[1] };
  return { opts: {} as T, children: args.length === 1 ? args[0] : undefined };
}

/**
 * Turn a low-level `(opts, children) => node` function into an operator that
 * flattens deeply nested children, awaits promises anywhere in them, and lets
 * `opts` be omitted. It builds its node when it is called, so it is for
 * operators called while a build runs; what a user writes in a spec is a mark,
 * which each build builds (`combinator` in marks/chart.ts).
 */
export function createNodeOperator<T extends Record<string, any>, R>(
  func: (opts: T, children: GoFishAST[]) => R
): {
  (opts?: T, children?: GoFishChildrenInput): PromiseWithRender<Awaited<R>>;
  (children: GoFishChildrenInput): PromiseWithRender<Awaited<R>>;
} {
  return function (...args: any[]): PromiseWithRender<Awaited<R>> {
    const promise = (async () => {
      const { opts, children } = parseOperatorArgs<T, GoFishChildrenInput>(
        args,
        "createNodeOperator"
      );
      return func(opts, await reifyChildren(children ?? null));
    })();
    return addRenderMethod(promise) as PromiseWithRender<Awaited<R>>;
  };
}

/**
 * The nodes a combinator's child list stands for: nested arrays and promises
 * flattened, each mark (a function) called with undefined data to produce its
 * node, and each ChartBuilder resolved. Shared by every combinator form, so
 * a child list means the same thing to all of them.
 */
export async function reifyChildren(
  children: GoFishChildrenInput,
  // Built before the first `await`, so a node operator called in a user call
  // (a `createMark` body) takes that call's registrar (`LayerContext.registrar`).
  layerContext: LayerContext = new LayerContext(),
  rows?: unknown,
  key?: string | number
): Promise<GoFishAST[]> {
  const flattened = await flattenAndAwaitPromises<
    | GoFishAST
    | Promise<GoFishAST>
    | ChartBuilder<any, any>
    | LayerBuilder
    | Mark<any>
  >(children);
  const resolvedAll = await resolveEach(flattened, layerContext, (child) =>
    reifyChild(child, layerContext, rows, key)
  );
  return resolvedAll.filter(
    (child): child is GoFishAST => child != null && !(child instanceof Promise)
  ) as GoFishAST[];
}

/**
 * Like {@link createNodeOperator}, but children may also be thunks, and they
 * are processed one at a time rather than in parallel — a child that reads a
 * name registered by an earlier sibling needs that order.
 */
export function createNodeOperatorSequential<T extends Record<string, any>, R>(
  func: (opts: T, children: GoFishAST[]) => R
): {
  (
    opts?: T,
    children?: GoFishChildrenInputWithThunks
  ): PromiseWithRender<Awaited<R>>;
  (children: GoFishChildrenInputWithThunks): PromiseWithRender<Awaited<R>>;
} {
  return function (...args: any[]): PromiseWithRender<Awaited<R>> {
    const promise = (async () => {
      const { opts, children } = parseOperatorArgs<
        T,
        GoFishChildrenInputWithThunks
      >(args, "createNodeOperatorSequential");
      // Built before the first `await`, as in `reifyChildren`.
      const layerContext = new LayerContext();
      // First phase: flatten and await, preserving thunks, marks, and
      // ChartBuilder instances for the sequential second phase.
      const flattenedWithThunks = await flattenAndAwaitPromises<
        | GoFishAST
        | (() => GoFishAST | Promise<GoFishAST>)
        | ChartBuilder<any, any>
        | LayerBuilder
        | Mark<any>
      >(children);
      const resolvedChildren = await reifyChildrenSequentially(
        flattenedWithThunks,
        layerContext
      );
      return func(opts, resolvedChildren);
    })();
    return addRenderMethod(promise) as PromiseWithRender<Awaited<R>>;
  };
}

/**
 * A mark with chainable .name and .label, plus a top-level .render() for
 * combinator-form callsites whose children carry their own data — typically
 * `map(...)` closures over pre-computed values, refs to other layers, or
 * already-resolved nodes. Calling `.render()` invokes the mark with
 * `undefined` data, so marks that read field accessors (e.g. `rect({h: "v"})`)
 * won't get any data — for those, wrap in a Chart instead:
 *   `chart(data).mark(spread({dir: "x"}, [...])).render(container, opts)`.
 */
export type NameableMark<T> = Mark<T> & {
  name(layerName: string | Token): NameableMark<T>;
  label(accessor: LabelAccessor, options?: LabelOptions): NameableMark<T>;
  zOrder(value: ZOrderValue<T>): NameableMark<T>;
  /** Lay the mark out and paint nothing (`GoFishNode.hidden`). */
  hidden(value?: HiddenValue<T>): NameableMark<T>;
  /** How the mark looks in each phase of an animation: `Animation.grow()`,
   *  `Animation.fadeIn()`, … (see `src/animation/`). */
  transition(spec: MarkTransition): NameableMark<T>;
  /** A box that describes the mark under the pointer: every field with one
   *  value on the mark, or `fields`, in order. */
  tooltip(fields?: readonly string[]): NameableMark<T>;
  translate(opts: TranslateModifierOptions): NameableMark<T>;
  /** Hang named sets of anchors off the mark: each key is a set's name, and
   *  its value an `anchor({ at, size })` or a `flow(...).anchor(...)` over the mark's own rows.
   *  Short for an `attach` of the mark and each set's chart, made a
   *  component (`anchorsMark` in marks/attach.ts). */
  anchors(sets: Record<string, AnchorSink>): NameableMark<T>;
  render(
    container: Parameters<GoFishNode["render"]>[0],
    options: Parameters<GoFishNode["render"]>[1]
  ): Promise<ReturnType<GoFishNode["render"]>>;
  toSVG(options?: Parameters<GoFishNode["toSVG"]>[0]): Promise<string>;
  toSVGElement(
    options?: Parameters<GoFishNode["toSVGElement"]>[0]
  ): Promise<SVGSVGElement>;
  save(
    filename: string,
    options?: Parameters<GoFishNode["save"]>[1]
  ): Promise<void>;
  toDisplayList(
    options?: Parameters<GoFishNode["toDisplayList"]>[0]
  ): ReturnType<GoFishNode["toDisplayList"]>;
};

/**
 * Creates a high-level mark from a low-level shape function plus optional
 * channel annotations. Channel annotations describe how each prop encodes data:
 * - "size":  accepts `number | keyof T`, uses inferSize
 * - "pos":   accepts `number | keyof T`, uses inferPos
 * - "color": accepts `string | keyof T`, uses inferColor
 * - "raw":   accepts `V | keyof T`, uses inferRaw
 * - unannotated props pass through unchanged
 *
 * Omitting `channels` is just the empty-annotations special case: all props
 * pass through as-is, which is the right default for `(props) => Node`-style
 * components composed from existing marks. A component's body may return a
 * built node or a mark (e.g. `layer([...])`, `spread(opts, [...])`): the
 * result is reified like any combinator child, in a fresh name context.
 *
 * The output node is always made a scope root, so any `.name(token)`
 * registrations inside the shape function are hygienic — external paths like
 * `ref([token, "x", ...])` resolve into this mark's scope rather than leaking
 * to an outer ancestor.
 *
 * The returned mark supports `.name("layerName" | token)` so that when used
 * in a chart, each produced node is registered for `ref("layerName")` /
 * `selectAll("layerName")`.
 *
 * `serialize` is the mark's IR discriminator (lowercase, as on the wire), e.g.
 * "rect". The factory tags each produced mark with `__serialize: { type, opts }`,
 * the options exactly as the caller passed them, so the frontend-IR emitter
 * (gofish-graphics/serialize/toJSON) can reconstruct the mark on the wire. The
 * emitter keeps only the keys the mark's descriptor declares.
 */
export function createMark<P extends Record<string, any>>(
  shapeFn: (props: P) => MarkChild
): (props: P & WithEffect) => NameableMark<P>;
export function createMark<P extends Record<string, any>>(
  shapeFn: (props: P) => MarkChild,
  channels: undefined,
  serialize: string
): (props: P & WithEffect) => NameableMark<P>;
export function createMark<
  ShapeProps extends Record<string, any>,
  C extends ChannelAnnotations<ShapeProps>,
>(
  shapeFn: (
    opts: ShapeProps,
    data?: any[]
  ) =>
    | GoFishNode
    | GoFishNode[]
    | PromiseLike<GoFishNode>
    | PromiseLike<GoFishNode[]>,
  channels: C,
  serialize?: string,
  cfg?: MarkConfig
): <T extends Record<string, any>>(
  opts: DeriveMarkProps<ShapeProps, C, T> & WithEffect
) => NameableMark<readonly T[]>;
export function createMark(
  shapeFn: any,
  channels: Record<string, any> = {},
  serialize?: string,
  cfg?: MarkConfig
): any {
  const kind: MarkKind = cfg?.kind ?? "per-item";
  // A strategy kind used bare is read as its value from here on. A mark
  // whose options are all optional may be called with none (`region()`).
  return (markOpts: Record<string, any> = {}) =>
    buildCreatedMark(
      shapeFn,
      channels,
      serialize,
      kind,
      withKindValues(markOpts),
      cfg?.overRows === true
    );
}

/** What a mark factory says of its shape function: its dispatch kind, and
 *  whether it is written over rows (`overRows`): it takes a column
 *  (`columns.ts`) for any channel, and builds the one node that holds them
 *  (`marks/rowMarks.ts`). */
type MarkConfig = { kind?: MarkKind; overRows?: boolean };

/**
 * Close a component's built node: stamp the datum it was built from (layout
 * reads `node.datum` in some bbox / inferRaw passes), make it a scope root so
 * the names inside it stay hygienic, and mark it a component, where string-name
 * lookup and z-order flattening stop. `_isComponent` is separate from
 * `_isScope` so an operator that scopes for token reasons does not also stop
 * `ref("name")` lookups. Shared by `createMark` and
 * {@link componentMark} (the Python `@mark` decorator, `.anchors`), so all
 * build the same node.
 */
export function sealComponent(node: GoFishNode, datum: unknown[]): GoFishNode {
  node.datum = datumOfInput(datum);
  node.scope();
  node._isComponent = true;
  return node;
}

/**
 * `inner` as a component: the mark a JS `createMark` component is, its node
 * sealed ({@link sealComponent}), with the modifiers (`.name`, `.label`,
 * `.zOrder`, `.translate`, …) and terminals of every mark on the outside.
 * Its wire is `inner`'s, marked `__scope: true`, the form the Python `@mark`
 * decorator writes and the deserializer reads back with this function.
 * `createMark` names nothing here (since #923), so neither does this.
 */
export function componentMark(inner: Mark<any>): NameableMark<any> {
  const sealed = (m: Mark<any>): Mark<any> =>
    withMarkKind(
      (async (data: any, key: any, layerContext: any) =>
        sealComponent(
          await (m as any)(data, key, layerContext),
          data
        )) as Mark<any>,
      getMarkKind(inner)
    );
  const mark = nameableMark(
    forwardInputsResolver(sealed(inner), [inner], ([m]) =>
      sealed(m as Mark<any>)
    )
  );
  const wire = wireOf(inner);
  if (wire !== undefined) withWire(mark, { ...wire, scope: true });
  return mark as NameableMark<any>;
}

/** The kinds of channel whose data values are numbers ({@link channelOver}). */
const NUMERIC_CHANNELS: ReadonlySet<unknown> = new Set(["size", "area", "pos"]);

const channelTypeOf = (
  spec: ChannelType | { type: ChannelType } | undefined
): ChannelType | undefined => (typeof spec === "string" ? spec : spec?.type);

function buildCreatedMark(
  shapeFn: any,
  channels: Record<string, any>,
  serialize: string | undefined,
  kind: MarkKind,
  markOpts: Record<string, any>,
  overRows: boolean
): any {
  // A percent or fr length only where the mark's descriptor takes one.
  if (serialize !== undefined)
    checkLengths(
      Frontend.acceptedFields("leaf-mark", serialize),
      serialize,
      markOpts
    );
  // `effect` is no channel: it filters the built node's whole drawing
  // (`drawEffect.ts`), whatever the mark draws. It is checked once, here.
  const { effect, ...channelOpts } = markOpts;
  const filter = displayFilter(effect, `${serialize ?? "mark"}({ effect })`);
  // One option of the mark over the rows `d`: a channel inferred by its kind,
  // any other option as it is. `noValue` says whether it is a data channel
  // that has no value over them. `column` is what the channel's column
  // declares, when the caller has read it off all the rows already.
  const read = (
    propName: string,
    markValue: any,
    d: unknown[],
    column?: ColumnInfo
  ): { value: unknown; noValue: boolean } => {
    const channelSpec = channels[propName];
    const channelType = channelTypeOf(channelSpec);
    const isEntry =
      typeof channelSpec === "object" && channelSpec?.entry === true;
    // An already-wrapped value (`v(...)`) is the size as it is.
    if (isEntry && channelType === "size")
      return {
        value: isValue(markValue)
          ? markValue
          : inferEntrySize(markValue, d as any[]),
        noValue: false,
      };
    if (channelType === undefined) return { value: markValue, noValue: false };
    // A function value is read only by a mark that draws along a path
    // (the shape form of ribbon and line, which is no createMark).
    if (groupFun(markValue, d) !== undefined)
      throw functionInChannelError(serialize ?? "mark", propName);
    // Each kind reads an already-wrapped value (`datum(...)`) itself
    // (`CHANNEL_INFER`): an area roots it, the others keep it.
    const value = CHANNEL_INFER[channelType](
      markValue,
      d,
      column,
      channelSite(serialize ?? "mark", propName, markValue)
    );
    return {
      value,
      noValue: markValue !== undefined && hasNoValue(channelType, value),
    };
  };
  // {@link read} over each of `groups`, undefined for one a data channel has no
  // value over.
  const overGroups = (
    propName: string,
    markValue: any,
    groups: RowGroups,
    column: ColumnInfo
  ): PerGroup => {
    const type = channelTypeOf(channels[propName]);
    // An option that is no channel is the same for every group.
    if (type === undefined)
      return new PerGroup(new Array(groups.size).fill(markValue));
    const values = inferOver(
      type,
      markValue,
      groups,
      column,
      channelSite(serialize ?? "mark", propName, markValue)
    );
    return (
      values ??
      new PerGroup(
        Array.from(
          groups.values(),
          (group) => read(propName, markValue, group, column).value
        )
      )
    );
  };
  const baseMark: Mark<any> = async (
    d: unknown[],
    key?: string | number,
    given?: LayerContext
  ) => {
    const _layerContext = markContext(given);
    if (markOpts.debug) {
      console.log("mark", key, d);
    }

    // Build shape props by encoding each channel. The plain string spec
    // ("size"/"pos"/"color"/"raw") aggregates over the rows `d` and produces a
    // single value. The object form `{type, entry: true}` produces a
    // per-row array — used by expand-kind marks. Unannotated props (which
    // is everything when channels is omitted/empty) pass through.
    // A Python accessor is resolved over the rows first, in one batch call,
    // so inference below is synchronous (`resolveChannelAccessors`, #1080).
    const shapeProps: Record<string, any> = {};
    // `live(...)` channels: the pipeline renders (and measures) the accessor's
    // resolve-time value; the paint layer re-evaluates it reactively per frame
    // via the datum-bound thunk baked at lower time. One split, shared with
    // every other mark factory — see `splitLiveChannels`. It is evaluated
    // before the first `await`, in the scope `callMark` sets.
    const { static: staticOpts, live: liveChannels } = splitLiveChannels(
      channelOpts,
      d
    );
    const pending = resolveChannelAccessors(staticOpts, channels, () => d);
    const resolvedOpts = isThenable(pending) ? await pending : pending;
    // A data channel the mark is given that has no value over its rows (the
    // mean of no rows, a field of no first row) leaves the mark nothing to
    // draw it with, whichever channel it is (a size, a position, a color, a
    // text, a slot of a `dims` bag: `hasNoValue`), so the mark is not drawn
    // (Vega-Lite's default `invalid: "filter"`). It keeps its place in the
    // layout. A sum or a count of no rows is 0, a value, and draws.
    let noValue = false;
    // The one call of a mark's channel functions and of a `createMark` body,
    // after the `await` above, in the scope of the mark's context.
    // The notes the channels find (a sum of a column whose merge is not
    // declared) are kept on the node built (`GoFishNode.notes`).
    const [pendingRaw, notes] = collectNotes(() =>
      withStraightline(_layerContext.straightline, () =>
        withRegistrar(_layerContext.registrar, () => {
          for (const propName of Object.keys(resolvedOpts)) {
            if (propName === "debug") continue;
            const channel = read(propName, resolvedOpts[propName], d);
            shapeProps[propName] = channel.value;
            noValue ||= channel.noValue;
          }
          // For expand-kind marks, hand the data array to shapeFn so it can
          // build N output nodes 1:1 with input rows. shapeFn may be async.
          // A component body may return anything a combinator child may be (a
          // built node, or a mark such as `layer([...])`), so it is reified
          // through the same `resolveMarkResult` path. The name context is fresh:
          // the component is a naming boundary. An expand mark (its kind,
          // declared at `createMark`) returns an array of slices, each reified
          // the same way, in one boundary.
          return shapeFn(shapeProps, kind === "expand" ? d : undefined);
        })
      )
    );
    const raw = await pendingRaw;
    // A fresh ROOT registry, a name boundary, for the same chart.
    const boundary = new LayerContext(
      undefined,
      _layerContext.registrar,
      _layerContext.straightline
    );
    if (kind === "expand") {
      const result = await resolveEach(raw as MarkChild[], boundary, (slice) =>
        resolveMarkResult(slice, boundary)
      );
      // Expand path: stamp each slice with its own datum, a one-row group
      // `[row]` tagged with the column types like any split leaf. A slice
      // past the last row (a `size` array longer than the data) has no row of
      // its own and keeps the whole group.
      for (let i = 0; i < result.length; i++) {
        const node = result[i];
        node.datum =
          i >= d.length
            ? datumOfInput(d)
            : copyColumnTypes(subset(d, Uint32Array.of(i)), d);
        keepNotes(node, notes);
        if (liveChannels) node.__gfLive = liveChannels;
        applyFilter(node, filter);
      }
      return result as unknown as GoFishNode;
    }
    const node = await resolveMarkResult(raw, boundary);
    keepNotes(node, notes);
    if (liveChannels) node.__gfLive = liveChannels;
    applyFilter(node, filter);
    // Its whole drawing, not only its own lowering: a component's children
    // lower on their own. TODO(#1267): a mark with no value draws no shape
    // either, even under a compositor; should it be `.hidden()`, giving its
    // shape as a blank does?
    if (noValue) for (const n of breadthFirst(node)) n.INTERNAL_emitNothing();
    return sealComponent(node, d);
  };
  // The one node that holds the mark over many rows, one for each group
  // (`RowLeaf`): every channel read over each group exactly as `baseMark`
  // reads it over its rows, and kept as a column.
  const nodeOverRows: RowLeaf["node"] = async (groups, data, context) => {
    if (filter !== undefined) return needsNodes("the mark has an effect");
    if (markOpts.debug) return needsNodes("each mark is logged");
    const placed = ["x", "cx", "x2", "y", "cy", "y2", "dims"];
    if (placed.some((k) => channelOpts[k] !== undefined))
      return needsNodes("the mark has a position of its own");
    if (liveChannelsOf(channelOpts) !== undefined)
      return needsNodes("a channel is live");
    if (needsResolving(channelOpts, channels))
      return needsNodes("a channel is a pattern or a callback in Python");
    // The columns are a step of the chart's run (`steps.ts`).
    const rows = step(
      context.registrar?.steps,
      nodeOverRows,
      "columns",
      [groups, data],
      () => {
        const [columns, notes] = collectNotes(() =>
          withRegistrar(context.registrar, () => {
            const props: Record<string, any> = {};
            // The rows a data channel has no value in, which draw nothing.
            const silent = new Set<number>();
            for (const [propName, option] of Object.entries(channelOpts)) {
              if (propName === "debug") continue;
              const column = resolveColumn(data, option);
              const values = overGroups(propName, option, groups, column);
              if (option !== undefined && !values.complete)
                for (let row = 0; row < values.length; row++)
                  if (!values.has(row)) silent.add(row);
              const kind = channels[propName];
              const over = channelOver(values, NUMERIC_CHANNELS.has(kind));
              if (over === DISAGREE)
                return needsNodes("the rows disagree about a channel");
              if (over instanceof CodeColumn) {
                // A shape has an outline and a fill, or none, for all its rows.
                if (kind === "color" && !over.distinct.every(inks))
                  return needsNodes("a color is none in some rows");
                // An item of many texts has one font.
                if (kind === "font")
                  return needsNodes("the rows are in several fonts");
              }
              props[propName] = over;
            }
            return { props, silent: Uint32Array.from(silent) };
          })
        );
        return isNeedsNodes(columns)
          ? columns
          : new HeldRows(
              groups.size,
              (row) => groups.at(row),
              columns.props,
              notes,
              columns.silent
            );
      }
    );
    if (isNeedsNodes(rows)) return rows;
    const [node, notes] = collectNotes(() =>
      withStraightline(context.straightline, () =>
        withRegistrar(
          context.registrar,
          () => shapeFn({ ...rows.columns }) as GoFishNode
        )
      )
    );
    keepNotes(node, [...rows.notes, ...notes]);
    node.holdRows(rows);
    rows.silent.forEach((row) => node.INTERNAL_emitNothing(row));
    return sealComponent(node, data);
  };
  withMarkKind(baseMark, kind);

  // Tag with IR-serialization metadata for the frontend-IR emitter.
  if (serialize) {
    withWire(baseMark, { type: serialize, opts: markOpts });
  }

  const mark = nameableMark(baseMark);
  return overRows ? withRowLeaf(mark, { node: nodeOverRows }) : mark;
}
