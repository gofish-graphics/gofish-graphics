/**
 * Anchors: hidden marks that connectors end on, hung off the mark they
 * belong to (#47).
 *
 * - `anchor({ size })` is the mark. It draws nothing. Its `size` is its
 *   length along the direction of the operator that lays it out (a `spread`
 *   or a `stack`), and it is 0 across. With no size it is a point.
 * - `flow(...ops)` is `chart().flow(...ops)`: a chart with no data of its
 *   own, which takes the rows of the place it sits in.
 * - `flow(...).anchor({ at, size, alignment })` ends a flow in anchors, for
 *   `.anchors` (`ChartBuilder.anchor`). Its chart draws no axes
 *   (`axes: false`): hidden marks have nothing to label.
 * - `mark.anchors({ in: ..., out: ... })` is short for a `within` per set:
 *   the set's chart, `flow(...).mark(anchor({ size }).name(createName(key)))`,
 *   laid out along the mark's edge `at`, on the mark's scale. Each set wraps
 *   the mark before it. The outermost node is a scope root, as a
 *   `createMark` component's is, so the sets' names are its own:
 *   `ref(token).out` reaches its one `out` anchor, and nothing outside it
 *   finds `in` or `out` by name.
 * - `anchors(name?)` is a flow step from marks to their anchors: for each
 *   item, a ref to a mark built with `.anchors`, the refs to the anchors in
 *   that mark's scope (all of them, or the set `name`). As the `from` of a
 *   `resolve` it reads the marks the `.layer(...)` tier was given.
 */
import { GoFishNode } from "../_node";
import { createName } from "../createName";
import { Rect } from "../shapes/rect";
import { createMark, type NameableMark } from "../withGoFish";
import { applySchema } from "../schema";
import { rowsReached } from "../datumProjection";
import { withWire } from "../wire";
import type { Mark, MarkChild, Operator } from "../types";
import { chart, type AnchorSink, type ChartBuilder } from "./chartBuilder";
import { Within, type WithinOptions } from "../graphicalOperators/within";
import { anchorsOf, type AnchorsStep } from "./anchorRefs";
import {
  nameableMark,
  setAnchorsTransform,
  withMarkKind,
} from "./createOperator";
import {
  LayerContext,
  datumOfInput,
  markContext,
  resolveMarkResult,
} from "./markResult";

/* ---- the mark ---- */

/**
 * An anchor's node: a hidden `rect` of type `anchor`. It is a point (0 by 0)
 * until the resolveAliases pass, where, given a `size`, it takes it on the
 * axis its parent lays its children out along (`axisDir`, which a `spread`
 * or `stack` sets in the same pass, before its children's hooks run).
 */
const Anchor = ({ size }: { size?: unknown }): GoFishNode => {
  const node = Rect({ w: 0, h: 0 });
  node.type = "anchor";
  node._neverPaints = true;
  if (size === undefined) return node;
  const own = node._elaborateInAxisScope;
  node._elaborateInAxisScope = async (outer, inner) => {
    await own?.(outer, inner);
    const axis = node.parent?.axisDir;
    if (axis === undefined)
      throw new Error(
        `anchor({ size }): the size runs along the direction of the ` +
          `operator that lays the anchor out, a spread or a stack, and its ` +
          `parent (a ${node.parent?.type ?? "root"}) lays out along none. ` +
          `Put it in a spread or a stack, or give it no size: a point.`
      );
    node.ownDims![axis].size = size;
  };
  return node;
};

/**
 * `anchor({ size })`: a hidden mark that connectors end on. `size` is a
 * field, a number of pixels, or a length (`fr(1)`), and runs along the
 * direction of the operator that lays the anchor out; across it the anchor
 * is 0. With no size it is a point.
 *
 * DECLARED SHORTCUT: its channels are written here, not generated from a
 * descriptor (gofish-ir has no `anchor` entry yet), and it does not cross
 * the wire.
 */
export const anchor = createMark(Anchor, { size: "size" } as const) as <
  T extends Record<string, any>,
>(opts?: {
  size?: number | (keyof T & string) | object;
}) => NameableMark<T[]>;

/* ---- flow ---- */

/** `flow(...ops)` is `chart().flow(...ops)`: a chart with no data of its
 *  own, which takes the rows of the place it sits in. */
export function flow(...ops: Operator<any, any>[]): ChartBuilder<any, any> {
  return (chart() as any).flow(...ops);
}

/**
 * The mark form of `Within`: the container and each content resolved over
 * the same rows, then laid out by `Within`. Internal: `.anchors` is its one
 * use.
 */
export function within(opts: WithinOptions, marks: MarkChild[]): Mark<any> {
  return async (d, key, given) => {
    const layerContext = markContext(given);
    const nodes: GoFishNode[] = [];
    for (const m of marks)
      nodes.push(await resolveMarkResult(m, layerContext, d, key));
    const node = await Within(opts, nodes);
    node.datum = datumOfInput(d as unknown[]);
    return node;
  };
}

/* ---- .anchors({ ... }) ---- */

/**
 * What `mark.anchors(sets)` means: for each set, in order, a `within` of the
 * mark so far and the set's chart, `flow.mark(anchor({ size })
 * .name(createName(name)))` (its flow already `axes: false`), at the set's
 * edge with its `alignment`. The anchors are laid out in the space of the
 * mark's edge: as long as the edge, on the mark's scale, on the edge. The
 * mark's box is unchanged. The result's node is a scope root
 * (`GoFishNode.scope`), so the names of its anchors are its own.
 *
 * Edge case: `.anchors` chained twice makes two scopes, and the outer one's
 * anchors are only the second call's. Pass every set in one call.
 */
export function anchorsMark(
  base: Mark<any>,
  sets: Record<string, AnchorSink>
): NameableMark<any> {
  let mark: MarkChild = base;
  for (const [name, sink] of Object.entries(sets)) {
    if (
      sink === null ||
      typeof sink !== "object" ||
      typeof (sink as any).flow?.mark !== "function"
    )
      throw new Error(
        `.anchors({ ${name} }): each value is a flow(...).anchor({ at, size }).`
      );
    const anchors = sink.flow.mark(
      anchor(sink.size === undefined ? {} : { size: sink.size as any }).name(
        createName(name)
      )
    );
    mark = within(
      {
        at: sink.at,
        ...(sink.alignment !== undefined && { alignment: sink.alignment }),
      },
      [mark, anchors]
    );
  }
  const inner = mark;
  const scoped: Mark<any> = async (d, key, given) => {
    const node = await resolveMarkResult(inner, markContext(given), d, key);
    return node.scope();
  };
  return nameableMark(withMarkKind(scoped, "per-item"));
}
setAnchorsTransform(anchorsMark as any);

/* ---- anchors(name?) ---- */

/**
 * `anchors(name?)`: from each incoming mark, the refs to its anchors (all
 * of them, or the set `name`, `anchorsOf`), typed as a selection's refs are:
 * their columns are the rows of the anchors. As the `from` of a `resolve`,
 * the anchors of the marks the `.layer(...)` tier was given.
 */
export function anchors(name?: string): AnchorsStep {
  const where = name === undefined ? "anchors()" : `anchors("${name}")`;
  const op = (async (mark: Mark<any>) =>
    (async (d: unknown[], key?: string | number, given?: LayerContext) => {
      const refs = anchorsOf(d, name, where);
      const typed = await applySchema(
        refs as any,
        undefined,
        rowsReached(refs)
      );
      return resolveMarkResult(mark, markContext(given), typed, key);
    }) as Mark<any>) as AnchorsStep;
  Object.defineProperty(op, "anchorsName", { value: name });
  withWire(op, { type: "anchors", opts: name === undefined ? {} : { name } });
  return op;
}
