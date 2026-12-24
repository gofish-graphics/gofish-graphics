// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki The Mark Factory — /internals/frontend/mark-factory
// </gofish-wiki>

/**
 * What a mark returns, and the per-chart registry named marks join.
 *
 * `chartBuilder.ts` and `createOperator.ts` (with every module that builds a
 * node from a mark) both import from here, and this module imports neither,
 * so the dependency between the two runs one way: chartBuilder imports
 * createOperator (for `nameableMark`), never the reverse.
 */

import { GoFishNode } from "../_node";
import { GoFishRef } from "../_ref";
import { RelateOperand } from "../constraints/relate";
import { isToken } from "../createName";
import { released } from "../rowTable";
import type { Mark, MarkChild } from "../types";
import {
  scopedRegistrar,
  withRegistrar,
  type Registrar,
} from "../../interaction/resolveContext";
import {
  FirstFit,
  scopedStraightline,
  straightline,
  withStraightline,
  type Straightline,
} from "../choice/firstFit";

/**
 * The marks one name stands for, each once, in tree order: the order a walk
 * of the finished tree meets them, a parent before its children and children
 * in the order their parent holds them, which is the order they are written
 * in. When a mark is filed says nothing about it: charts written side by side
 * are built at the same time, and file their marks as each one finishes.
 *
 * The order is read off the tree when the marks are asked for. The tree may
 * not be joined up yet: a `layer` builds its children one after another, and
 * a later child selects from the earlier ones before the layer's own node
 * exists. Such parts have no place in one tree, and they come in the order
 * their first marks were filed, the order the layer built them.
 */
class NamedMarks {
  private readonly filed = new Set<GoFishNode>();
  /** The marks in order, and the roots of the parts they were in then. */
  private memo?: { nodes: GoFishNode[]; roots: GoFishNode[] };

  add(node: GoFishNode): void {
    this.filed.add(node);
    this.memo = undefined;
  }

  addAll(marks: NamedMarks): void {
    for (const node of marks.filed) this.add(node);
  }

  /** The marks in tree order. It is worked out again after a mark is filed,
   *  and after two parts the marks are in may have been joined, which gives
   *  a root of one a parent. */
  get nodes(): readonly GoFishNode[] {
    const { memo } = this;
    if (
      memo !== undefined &&
      (memo.roots.length <= 1 || memo.roots.every((r) => !r.parent))
    )
      return memo.nodes;
    const roots = new Map<GoFishNode, number>();
    const placed = [...this.filed].map((node) => {
      const path: number[] = [];
      let root = node;
      for (; root.parent; root = root.parent)
        path.push(root.parent.indexOfChild(root)!);
      if (!roots.has(root)) roots.set(root, roots.size);
      path.push(roots.get(root)!);
      return { node, path: path.reverse() };
    });
    placed.sort((a, b) => comparePaths(a.path, b.path));
    const nodes = placed.map((p) => p.node);
    this.memo = { nodes, roots: [...roots.keys()] };
    return nodes;
  }
}

/** Two paths of child slots from the root, in the order a walk of the tree
 *  meets their ends: an ancestor's path begins its descendants', and is
 *  first. */
function comparePaths(a: readonly number[], b: readonly number[]): number {
  const shared = Math.min(a.length, b.length);
  for (let i = 0; i < shared; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return a.length - b.length;
}

/** The registry key a `.name(...)` value is filed under, or `undefined` when it
 *  names nothing (an empty string, or no name). */
export function layerKey(name: unknown): string | symbol | undefined {
  if (typeof name === "string") return name.length > 0 ? name : undefined;
  if (isToken(name)) return name.__id;
  return undefined;
}

/**
 * A registry of named marks for `ref()`/`selectAll()` lookup, and the scope
 * it belongs to. A string name is its own key. A `createName` token is keyed
 * by its symbol, which no string can equal, so its nodes are there for the
 * chart's own use (a later tier's scope, a sequence's transitions) and stay
 * out of reach of a string `selectAll`/`ref`.
 *
 * The registries form a scope tree: a `layer([...])` combinator's registry
 * is a child of the registry of the place it is built in (a chart, an
 * operator's cell, another layer). A registry with no parent is a root: a
 * top-level render, or the body of a `createMark` component, which is the
 * boundary of every name lookup. A registry links only to its parent. Each
 * mark is indexed upward when it is registered: every ancestor records the
 * nearest depth below it that has the name, and the marks filed under it at
 * that depth, so a lookup reads one index entry per ancestor.
 */
export class LayerContext {
  readonly depth: number;
  /** Per name, how far below this registry the nearest ones that have it are
   *  (0: this one has it), and the marks they file under it. */
  private readonly nearest = new Map<
    string | symbol,
    { depth: number; marks: NamedMarks }
  >();

  /** The registries nested in this one. */
  private readonly kids: LayerContext[] = [];

  /**
   * The interaction runtime of the chart this registry is resolved for, which
   * the inputs read in its scope register with (see `resolveContext.ts`). A
   * nested registry has its parent's. A root has the one it was given: a
   * render's root gets its chart's (`RenderPass.registrar`), and a name
   * boundary (a `createMark` body) gets the registrar of the scope it bounds
   * (`new LayerContext(undefined, ctx.registrar, ctx.straightline)`). A root
   * built with none takes the registrar of the synchronous user call it is built in, if any
   * (a mark user code calls directly, {@link markContext}, or a node
   * operator called in the body of a component), and carries it on from then on. This is the one fallback to the scope.
   */
  readonly registrar: Registrar | undefined;

  /**
   * The straightline spec this registry is built as (`choice/firstFit.ts`):
   * which alternative each `firstFit` met in its scope takes. It is carried
   * as the registrar is: a nested registry has its parent's, and a root has
   * the one it was given (a render's build), or the one of the mark call it is
   * built in.
   */
  readonly straightline: Straightline | undefined;

  /**
   * Whether the marks built in this scope are matched one by one by
   * something around them, so each is a node of its own (`oneMark` in
   * rowMarks.ts): a `time.sequence` moves a mark from one keyframe to the
   * next, and a `.transition()`, a `.label()` or a `.name()` reaches each mark
   * of what it is chained on. It is carried as the registrar is.
   */
  readonly oneByOne: boolean;

  constructor(
    readonly parent?: LayerContext,
    registrar?: Registrar,
    straightline?: Straightline
  ) {
    this.depth = parent ? parent.depth + 1 : 0;
    this.registrar = parent
      ? parent.registrar
      : (registrar ?? scopedRegistrar());
    this.straightline = parent
      ? parent.straightline
      : (straightline ?? scopedStraightline());
    this.oneByOne = parent?.oneByOne ?? false;
    parent?.kids.push(this);
  }

  /** This same registry, for marks that are matched {@link oneByOne}. */
  matchedOneByOne(): LayerContext {
    return this.oneByOne
      ? this
      : Object.create(this, { oneByOne: { value: true } });
  }

  /** A fresh registry nested in this one. */
  child(): LayerContext {
    return new LayerContext(this);
  }

  /** The marks filed under `key` in this registry itself, not widened, in
   *  tree order ({@link NamedMarks}). */
  get(key: string | symbol): readonly GoFishNode[] {
    const at = this.nearest.get(key);
    return at?.depth === 0 ? at.marks.nodes : [];
  }

  /** File `node` under `key` in this registry, and in the index of every
   *  ancestor that knows no nearer registry with the name. One that does has
   *  passed it on upward, so the walk stops there. Filing a node again
   *  changes nothing. */
  register(key: string | symbol, node: GoFishNode): void {
    for (let s: LayerContext | undefined = this; s; s = s.parent) {
      const depth = this.depth - s.depth;
      let at = s.nearest.get(key);
      if (at && at.depth < depth) return;
      if (!at || depth < at.depth)
        s.nearest.set(key, (at = { depth, marks: new NamedMarks() }));
      at.marks.add(node);
    }
  }

  /** Remove this registry, and every registry nested in it, from its
   *  parent: no lookup from an ancestor finds their names afterwards. Each
   *  ancestor's index for those names is rebuilt from its own names and its
   *  remaining nested registries' indices, nearest first. */
  discard(): void {
    const p = this.parent;
    if (p === undefined) return;
    const i = p.kids.indexOf(this);
    if (i < 0) return;
    p.kids.splice(i, 1);
    for (const key of this.nearest.keys())
      for (let s: LayerContext | undefined = p; s; s = s.parent) s.reindex(key);
  }

  /** Rebuild this registry's index for `key` after a nested registry left:
   *  its own marks when it has the name, else those of the nearest of its
   *  remaining nested registries that do. */
  private reindex(key: string | symbol): void {
    if (this.nearest.get(key)?.depth === 0) return;
    let best: { depth: number; marks: NamedMarks } | undefined;
    for (const kid of this.kids) {
      const at = kid.nearest.get(key);
      if (at === undefined) continue;
      const depth = at.depth + 1;
      if (best === undefined || depth < best.depth)
        best = { depth, marks: new NamedMarks() };
      if (depth === best.depth) best.marks.addAll(at.marks);
    }
    if (best === undefined) this.nearest.delete(key);
    else this.nearest.set(key, best);
  }

  /**
   * The marks `key` stands for, seen from this registry, by the same
   * widening lookup `ref("x")` uses over the tree: search this scope and the
   * scopes nested in it, then its parent's, one level at a time, and stop at
   * the first level that has the name. Inside that level the nearest depth
   * wins, and every registry at that depth that has the name contributes its
   * marks, all in tree order ({@link NamedMarks}): a name a split repeats
   * (one `layer` per cell) is plural, so `selectAll` gathers all its marks
   * and the singular `ref` reports how many it found. Never crosses a root. `undefined` when no
   * level has the name.
   */
  lookup(key: string | symbol): readonly GoFishNode[] | undefined {
    for (let s: LayerContext | undefined = this; s; s = s.parent) {
      const at = s.nearest.get(key);
      if (at) return at.marks.nodes;
    }
    return undefined;
  }
}

/**
 * Stash the chained `.name(...)` value directly on a mark function, so a
 * user-chained name can be detected without relying on the `__serialize` tag
 * (absent on untagged custom marks, and it omits Tokens). Every `.name()`
 * implementation calls this, and every modifier chained after it carries the
 * value forward.
 */
export function stashLayerName(mark: object, layerName: unknown): void {
  (mark as any).__layerName = layerName;
}

/** A chart pipeline (`ChartBuilder` or `LayerBuilder`, a `RenderableBuilder`):
 *  it binds the rows of the partition it sits in when it is an empty scope
 *  (`inScope`), and resolves to a node against the layer registry it is
 *  given. It sits in any mark position, and a mark may return one. */
type ChartPipeline = {
  inScope(rows: unknown): ChartPipeline;
  withLayerContext(layerContext: LayerContext): {
    resolve(): Promise<GoFishNode>;
  };
};

function isChartPipeline(raw: unknown): raw is ChartPipeline {
  return (
    typeof raw === "object" &&
    raw !== null &&
    typeof (raw as ChartPipeline).withLayerContext === "function"
  );
}

/**
 * The input a mark gets where there are no rows: at a root, or a mark tier
 * with no previous bag. It is the empty list, since a mark's input is always
 * a list, but it is not data, so a node built from it has no datum
 * ({@link datumOfInput}). An empty group (a filter that kept nothing) is a
 * different list, and is data.
 */
export const NO_ROWS: never[] = Object.freeze([]) as unknown as never[];

/** The datum of a node a mark built from input `d`: `d`, or none when `d` is
 *  {@link NO_ROWS}. */
export const datumOfInput = <T>(d: T[]): T[] | undefined =>
  d === NO_ROWS ? undefined : d;

/**
 * The context a mark resolves in. GoFish calls every mark with one. A mark
 * that user code calls directly (`rect({...})([box])`, which gives a
 * component mark a datum) has none: it is a root build, as a node operator
 * called at the top level is, and gets a root registry, built in the call
 * (see `LayerContext.registrar` for the registrar a root takes).
 */
export const markContext = (
  layerContext: LayerContext | undefined
): LayerContext => layerContext ?? new LayerContext();

const libraryMarks = new WeakSet<object>();

/** Record that the library made `mark` (a factory's mark, or what an operator
 *  makes of one), so it is no function the spec wrote ({@link callMark}).
 *  Returns `mark`. */
export function libraryMark<M extends object>(mark: M): M {
  libraryMarks.add(mark);
  return mark;
}

/**
 * Call a mark: the one place GoFish calls one, user code included (a
 * component thunk, a `createMark` body, the channel functions and `live()`
 * channels a mark reads, a `derive` function), so the synchronous part of the
 * call is made in the registrar scope of the context it is made in (see
 * `resolveContext.ts`). A function the spec wrote may change its rows in
 * place before it builds a mark over them, so it gets them {@link released}.
 */
export function callMark(
  mark: Mark<any>,
  rows: unknown,
  key: string | number | undefined,
  layerContext: LayerContext
): ReturnType<Mark<any>> {
  return withStraightline(layerContext.straightline, () =>
    withRegistrar(layerContext.registrar, () =>
      mark(
        (libraryMarks.has(mark) ? rows : released(rows)) as any,
        key,
        layerContext
      )
    )
  );
}

/**
 * Resolve what a mark position holds into a GoFishNode, against the rows of
 * the partition it sits in (`rows`, keyed `key`). This is the one rule for
 * every mark position: a chart's `.mark(...)`, each child of a combinator
 * (`spread`, `stack`, `layer`, ...), a tier of a `.layer(...)` chain. A mark
 * function is called with the rows; a chart or chain (`ChartPipeline`) binds
 * them when it is an empty scope (`RenderableBuilder.inScope`); a node is
 * itself. What a mark function returns is resolved as a root: with
 * {@link NO_ROWS}, the rows of no partition.
 */
export async function resolveMarkResult(
  raw: MarkChild,
  layerContext: LayerContext,
  rows: unknown = NO_ROWS,
  key?: string | number
): Promise<GoFishNode> {
  // Mark functions are typed as sync-returning, but async marks are a
  // valid pattern (e.g. the Python wrapper's mark-as-function bridges via
  // RPC and returns `Promise<ChartBuilder>`). Await any thenable upfront
  // so the checks below see the resolved value.
  if (raw && typeof (raw as any).then === "function") {
    raw = await (raw as unknown as Promise<ReturnType<Mark<any>>>);
  }
  // A choice in a mark position is the alternative this build's straightline
  // spec gives it, which resolves as any mark position does.
  if (raw instanceof FirstFit) {
    if (raw.values.some((a) => (a as any)?.__kind === "expand"))
      throw new Error(
        "[gofish] firstFit: a cut(...) mark draws several nodes, so it cannot " +
          "be an alternative. Put it in a combinator, or choose between whole " +
          "charts: firstFit([chart(...), chart(...)])."
      );
    return resolveMarkResult(
      straightline<MarkChild>(raw, layerContext.straightline),
      layerContext,
      rows,
      key
    );
  }
  // A `.relate()` operand in term position (a child of a drawing clause) is
  // a string ref to the node it names, resolved from the layer that bound it.
  if (raw instanceof RelateOperand) return raw.toRef() as unknown as GoFishNode;
  // A chart pipeline resolves to its own node. A `.mark(<relational mark>)`
  // chart elaborates to `.mark(anchor).layer(R)`, i.e. a LayerBuilder — so a
  // chart pipeline handed anywhere a mark is taken (a `.layer(...)` tier, a
  // `layer([...])` child) can be one. Its tiers share the ENCLOSING scope's
  // layer context, so a `.name(...)` inside it is findable from outside.
  if (isChartPipeline(raw))
    return raw.inScope(rows).withLayerContext(layerContext).resolve();
  if (typeof raw === "function")
    return resolveMarkResult(
      // Pass layerContext through so mark wrappers (e.g. .name(...)) that
      // need to register into the layer context still see it when invoked
      // here.
      callMark(raw as Mark<any>, rows, key, layerContext),
      layerContext
    );
  // A ref in a spec is a value. A tree laid out before may be the one that is
  // drawn, so a later build places a copy and leaves that tree its own.
  if (raw instanceof GoFishRef)
    return (raw.laidOut ? raw.copy() : raw) as unknown as GoFishNode;
  // A node was built once, outside the build that meets it. Layout writes a
  // node once, so a build after the first cannot take one that was laid out.
  // It stops here, before it writes anything on the node.
  const node = raw as unknown as GoFishNode;
  if (layerContext.straightline?.again && node.laidOut) throw new BuiltOnce();
  return node;
}

/** A build cannot lay out a part of its spec, which was built once, before the
 *  render, and laid out in an earlier build (`runLayout`). */
export class BuiltOnce extends Error {
  constructor() {
    super("[gofish] a part of this chart was built once, before the render");
  }
}

/** `items` resolved by `f`, in their order. At the same time in the first
 *  build of a spec, so a slow part (a Python `derive`) does not hold up the
 *  others. One at a time in a later one, whose choices must be met in the
 *  order they are written (`Straightline.again`). */
export async function resolveEach<T, R>(
  items: readonly T[],
  layerContext: LayerContext,
  f: (item: T, i: number) => R | Promise<R>
): Promise<R[]> {
  if (!layerContext.straightline?.again) return Promise.all(items.map(f));
  const out: R[] = [];
  for (const [i, item] of items.entries()) out.push(await f(item, i));
  return out;
}
