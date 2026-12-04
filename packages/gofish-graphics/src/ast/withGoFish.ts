// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki The Mark Factory — /internals/frontend/mark-factory
// </gofish-wiki>

import { applyFilter, displayFilter, type WithEffect } from "./drawEffect";
import { Frontend } from "gofish-ir";
import { checkLengths } from "./length";

import { getColumnTypes, setColumnTypes } from "./schema";
import type { JSX } from "solid-js";
import { GoFishAST } from "./_ast";
import { breadthFirst, GoFishNode } from "./_node";
import type { AxesOptions, View } from "./gofish";
import type { ColorConfig } from "./colorSchemes";
import _, { ListOfRecursiveArraysOrValues } from "lodash";
import { ChartBuilder, LayerBuilder } from "./marks/chart";
// From markResult, which imports neither chartBuilder nor createFlowOperator, so
// the dependency between those modules keeps running one way.
import {
  LayerContext,
  datumOfInput,
  markContext,
  resolveMarkResult,
} from "./marks/markResult";
import { withRegistrar } from "../interaction/resolveContext";
import {
  CHANNEL_INFER,
  hasNoValue,
  resolveChannelAccessors,
  ChannelAnnotations,
  ChannelType,
  DeriveMarkProps,
  inferEntrySize,
} from "./channels";
import {
  withMarkKind,
  nameableMark,
  type TranslateModifierOptions,
  type MarkKind,
  type ZOrderValue,
  type HiddenValue,
} from "./marks/createFlowOperator";
import { isValue } from "./data";
import { splitLiveChannels } from "../interaction/live";
import { Mark, MarkChild } from "./types";
import type { RelateFn } from "./constraints";
import type { LabelAccessor, LabelOptions } from "./labels/labelPlacement";
import type { Token } from "./createName";
import type { MarkTransition } from "../animation/transition";
import { attachTerminals } from "./marks/terminals";
import { withWire } from "./wire";
import {
  allOf,
  andThen,
  isThenable,
  mapInOrder,
  type MaybePromise,
} from "../util";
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
  colorConfig?: ColorConfig;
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
type GoFishChildrenInput =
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
function reifyChild(
  child: unknown,
  layerContext: LayerContext
): MaybePromise<GoFishAST | undefined> {
  if (child == null) return undefined;
  return andThen(
    resolveMarkResult(child as any, layerContext),
    (node) => node ?? undefined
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

/** A built node as it is, or a promise of one with the node's chainable
 *  methods (`addRenderMethod`): what a node operator returns. */
function settle<T>(built: MaybePromise<T>): T | PromiseWithRender<T> {
  return isThenable(built) ? addRenderMethod(Promise.resolve(built)) : built;
}

/**
 * Flatten nested child lists into one flat list, waiting only for the
 * promises in them (a child list from `map(...)`, a child still being
 * built): a list of values is flattened now. Thunks, marks and chart
 * builders are kept as they are; resolving them is the child loops' work.
 */
export function flattenChildren<T>(
  value:
    | T
    | Promise<T>
    | ListOfRecursiveArraysOrValues<T | Promise<T>>
    | Promise<ListOfRecursiveArraysOrValues<T | Promise<T>>>
    | null
    | undefined
): MaybePromise<T[]> {
  if (value === null || value === undefined) return [];
  if (value instanceof Promise)
    return andThen(value as Promise<any>, (v) => flattenChildren<T>(v));
  if (Array.isArray(value))
    return andThen(
      allOf(value.map((item) => flattenChildren<T>(item))),
      (parts) => _.flattenDeep(parts) as T[]
    );
  return [value as T];
}

/**
 * Reify children one at a time: a child that reads a name an earlier
 * sibling registers needs it registered first.
 */
export function reifyChildrenSequentially(
  children: (
    | GoFishAST
    | (() => GoFishAST | Promise<GoFishAST>)
    | ChartBuilder<any, any>
    | LayerBuilder
    | Mark<any>
  )[],
  layerContext: LayerContext
): MaybePromise<GoFishAST[]> {
  return andThen(
    mapInOrder(children, (child) => reifyChild(child, layerContext)),
    (nodes) => nodes.filter((n): n is GoFishAST => n != null)
  );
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

/** Children that are already nodes (nested lists of them): a node operator
 *  over these builds its node in the call. */
export type NodeChildren = ListOfRecursiveArraysOrValues<GoFishAST> | null;

/** A node operator: `(opts?, children?)` or `(children)`. Over nodes it
 *  returns the node it builds. Over children that must still be resolved (a
 *  mark, a chart builder, a promise) it returns the node too, unless one of
 *  them is truly asynchronous; then it returns a promise of it. */
export type NodeOperator<T, R, C> = {
  (opts: T, children: NodeChildren): R;
  (children: NodeChildren): R;
  (opts?: T, children?: C): R | PromiseWithRender<R>;
  (children: C): R | PromiseWithRender<R>;
};

/**
 * Turn a low-level `(opts, children) => node` function into an operator that
 * flattens deeply nested children, resolves marks and builders among them,
 * and lets `opts` be omitted. The node is built in the call: only a child
 * that is truly asynchronous (a promise) defers it.
 */
export function createNodeOperator<T extends Record<string, any>, R>(
  func: (opts: T, children: GoFishAST[]) => R
): NodeOperator<T, R, GoFishChildrenInput> {
  return function (...args: any[]) {
    const { opts, children } = parseOperatorArgs<T, GoFishChildrenInput>(
      args,
      "createNodeOperator"
    );
    return settle(
      andThen(reifyChildren(children ?? null), (kids) => func(opts, kids))
    );
  } as NodeOperator<T, R, GoFishChildrenInput>;
}

/**
 * The nodes a combinator's child list stands for: nested arrays and promises
 * flattened, each mark (a function) called with undefined data to produce its
 * node, and each ChartBuilder resolved. Shared by every combinator form, so
 * a child list means the same thing to all of them.
 */
export function reifyChildren(
  children: GoFishChildrenInput
): MaybePromise<GoFishAST[]> {
  // Built in the call, so a combinator called in a user call (a component
  // thunk) takes that call's registrar (`LayerContext.registrar`).
  const layerContext = new LayerContext();
  return andThen(
    flattenChildren<
      GoFishAST | ChartBuilder<any, any> | LayerBuilder | Mark<any>
    >(children as any),
    (flattened) =>
      andThen(
        allOf(flattened.map((child) => reifyChild(child, layerContext))),
        (all) => all.filter((child): child is GoFishAST => child != null)
      )
  );
}

/**
 * Like {@link createNodeOperator}, but children may also be thunks, and they
 * are processed one at a time rather than in parallel — a child that reads a
 * name registered by an earlier sibling needs that order.
 */
export function createNodeOperatorSequential<T extends Record<string, any>, R>(
  func: (opts: T, children: GoFishAST[]) => R
): NodeOperator<T, R, GoFishChildrenInputWithThunks> {
  return function (...args: any[]) {
    const { opts, children } = parseOperatorArgs<
      T,
      GoFishChildrenInputWithThunks
    >(args, "createNodeOperatorSequential");
    // Built in the call, as in `reifyChildren`.
    const layerContext = new LayerContext();
    // Flatten first, keeping thunks, marks and builders for the sequential
    // second phase.
    return settle(
      andThen(
        flattenChildren<
          | GoFishAST
          | (() => GoFishAST | Promise<GoFishAST>)
          | ChartBuilder<any, any>
          | LayerBuilder
          | Mark<any>
        >(children as any),
        (flat) =>
          andThen(reifyChildrenSequentially(flat, layerContext), (kids) =>
            func(opts, kids)
          )
      )
    );
  } as NodeOperator<T, R, GoFishChildrenInputWithThunks>;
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
  cfg?: { kind?: MarkKind }
): <T extends Record<string, any>>(
  opts: DeriveMarkProps<ShapeProps, C, T> & WithEffect
) => NameableMark<T[]>;
export function createMark(
  shapeFn: any,
  channels: Record<string, any> = {},
  serialize?: string,
  cfg?: { kind?: MarkKind }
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
      withKindValues(markOpts)
    );
}

/**
 * Close a component's built node: stamp the datum it was built from (layout
 * reads `node.datum` in some bbox / inferRaw passes), make it a scope root so
 * the names inside it stay hygienic, and mark it a component, where string-name
 * lookup and z-order flattening stop. `_isComponent` is separate from
 * `_isScope` so an operator that scopes for token reasons does not also stop
 * `ref("name")` lookups. Shared by `createMark` and the deserializer's
 * `wrapWithScope` (the Python `@mark` decorator), so both build the same node.
 */
export function sealComponent(node: GoFishNode, datum: unknown[]): GoFishNode {
  node.datum = datumOfInput(datum);
  node.scope();
  node._isComponent = true;
  return node;
}

function buildCreatedMark(
  shapeFn: any,
  channels: Record<string, any>,
  serialize: string | undefined,
  kind: MarkKind,
  markOpts: Record<string, any>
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
  const baseMark: Mark<any> = (
    d: unknown[],
    key?: string | number,
    given?: LayerContext
  ): any => {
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
    // in the call, in the scope `callMark` sets.
    const { static: staticOpts, live: liveChannels } = splitLiveChannels(
      channelOpts,
      d
    );
    return andThen(
      resolveChannelAccessors(staticOpts, channels, () => d),
      (resolvedOpts) =>
        buildFromOpts(resolvedOpts as Record<string, any>, liveChannels)
    );
    function buildFromOpts(
      resolvedOpts: Record<string, any>,
      liveChannels: ReturnType<typeof splitLiveChannels>["live"]
    ): any {
      // A data channel the mark is given that has no value over its rows (the
      // mean of no rows, a field of no first row) leaves the mark nothing to
      // draw it with, whichever channel it is (a size, a position, a color, a
      // text, a slot of a `dims` bag: `hasNoValue`), so the mark is not drawn
      // (Vega-Lite's default `invalid: "filter"`). It keeps its place in the
      // layout. A sum or a count of no rows is 0, a value, and draws.
      let noValue = false;
      // The one call of a mark's channel functions and of a `createMark` body,
      // in the scope of the mark's context.
      const raw = withRegistrar(_layerContext.registrar, () => {
        for (const propName of Object.keys(resolvedOpts)) {
          if (propName === "debug") continue;
          const channelSpec = channels[propName];
          const markValue = resolvedOpts[propName];

          const channelType: ChannelType | undefined =
            typeof channelSpec === "string" ? channelSpec : channelSpec?.type;
          const isEntry =
            typeof channelSpec === "object" && channelSpec?.entry === true;

          if (isEntry && channelType === "size") {
            // An already-wrapped value (`v(...)`) is the size as it is.
            shapeProps[propName] = isValue(markValue)
              ? markValue
              : inferEntrySize(markValue, d);
          } else if (channelType !== undefined) {
            // A function value is read only by a mark that draws along a path
            // (the shape form of ribbon and line, which is no createMark).
            if (groupFun(markValue, d) !== undefined)
              throw functionInChannelError(serialize ?? "mark", propName);
            // Each kind reads an already-wrapped value (`datum(...)`) itself
            // (`CHANNEL_INFER`): an area roots it, the others keep it.
            shapeProps[propName] = CHANNEL_INFER[channelType](markValue, d);
            if (
              markValue !== undefined &&
              hasNoValue(channelType, shapeProps[propName])
            )
              noValue = true;
          } else {
            shapeProps[propName] = markValue;
          }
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
      });
      // A fresh ROOT registry, a name boundary, for the same chart.
      const boundary = new LayerContext(undefined, _layerContext.registrar);
      if (kind === "expand") {
        return andThen(
          andThen(raw as MaybePromise<MarkChild[]>, (slices) =>
            allOf(slices.map((slice) => resolveMarkResult(slice, boundary)))
          ),
          (result) => sealSlices(result)
        );
      }
      return andThen(
        andThen(raw as MaybePromise<MarkChild>, (r) =>
          resolveMarkResult(r, boundary)
        ),
        (node) => sealNode(node)
      );
      function sealSlices(result: GoFishNode[]): GoFishNode {
        const types = getColumnTypes(d);
        // Expand path: stamp each slice with its own datum, a one-row group
        // `[row]` tagged with the column types like any split leaf. A slice
        // past the last row (a `size` array longer than the data) has no row of
        // its own and keeps the whole group.
        for (let i = 0; i < result.length; i++) {
          const node = result[i];
          node.datum =
            i >= d.length
              ? datumOfInput(d)
              : types
                ? setColumnTypes([d[i]], types)
                : [d[i]];
          if (liveChannels) node.__gfLive = liveChannels;
          applyFilter(node, filter);
        }
        return result as unknown as GoFishNode;
      }
      function sealNode(node: GoFishNode): GoFishNode {
        if (liveChannels) node.__gfLive = liveChannels;
        applyFilter(node, filter);
        // Its whole drawing, not only its own lowering: a component's children
        // lower on their own. TODO(#1267): a mark with no value draws no shape
        // either, even under a compositor; should it be `.hidden()`, giving its
        // shape as a blank does?
        if (noValue)
          for (const n of breadthFirst(node)) n.INTERNAL_emitNothing();
        return sealComponent(node, d);
      }
    }
  };
  withMarkKind(baseMark, kind);

  // Tag with IR-serialization metadata for the frontend-IR emitter.
  if (serialize) {
    withWire(baseMark, { type: serialize, opts: markOpts });
  }

  return nameableMark(baseMark);
}
