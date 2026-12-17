/**
 * Attaching marks to a mark's edge (#47).
 *
 * - `attach({ at, alignment }, [mark, ...contents])` is the combinator. It
 *   is one-sided: the first child, the mark, is laid out alone and makes
 *   the space; the others are laid out along its edge `at`, on its scale,
 *   and change nothing about it (`Attach`, graphicalOperators/attach.tsx).
 * - `anchor({ size })` is a hidden mark that connectors end on. Its `size`
 *   is its length along the direction of the operator that lays it out (a
 *   `spread` or a `stack`), and it is 0 across. With no size it is a point.
 * - `mark.anchors({ in: ..., out: ... })` is short for an `attach` per set,
 *   each wrapping the one before, of the set's chart,
 *   `flow(...).mark(anchor({ size }).name(createName(key)))`, and the mark
 *   made a component (`componentMark`), so the sets' names are its own:
 *   `ref(token).out` reaches its one `out` anchor, and nothing outside it
 *   finds `in` or `out` by name. Its wire is that written-out form.
 *
 * `createOperator.ts` gives every mark its `.anchors` from here.
 */
import { GoFishNode } from "../_node";
import { createName } from "../createName";
import { Rect } from "../shapes/rect";
import { MARK_CHANNELS } from "../markChannels.generated";
import { componentMark, createMark, type NameableMark } from "../withGoFish";
import type { Mark, MarkChild } from "../types";
import type { AnchorSink } from "./chartBuilder";
import { Attach, type AttachOptions } from "../graphicalOperators/attach";
import {
  forwardInputsResolver,
  nameableMark,
  tagCombinator,
} from "./createOperator";
import { datumOfInput, markContext, resolveMarkResult } from "./markResult";

/* ---- attach ---- */

/**
 * `attach({ at, alignment }, [mark, ...contents])`: `contents` laid out
 * along the edge `at` of `mark`. The mark is laid out alone and makes the
 * space: the result's box, space and claim are the mark's. Each content is
 * given a room as long as the edge, on the mark's scale, and sits on the
 * edge, placed in its length by `alignment` (`"start"`, the default,
 * `"middle"` or `"end"`). Every child is resolved over the same rows.
 */
export function attach(
  opts: AttachOptions,
  marks: MarkChild[]
): NameableMark<any> {
  const withChildren =
    (children: readonly MarkChild[]): Mark<any> =>
    async (d, key, given) => {
      const layerContext = markContext(given);
      const nodes: GoFishNode[] = [];
      for (const m of children)
        nodes.push(await resolveMarkResult(m, layerContext, d, key));
      const node = await Attach(opts, nodes);
      node.datum = datumOfInput(d as unknown[]);
      return node;
    };
  // Each child is applied to the combinator's own input.
  const base = forwardInputsResolver(withChildren(marks), marks, (children) =>
    withChildren(children as MarkChild[])
  );
  return tagCombinator(nameableMark(base), "attach", opts, marks);
}

/* ---- anchor ---- */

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
 */
export const anchor = createMark(Anchor, MARK_CHANNELS.anchor, "anchor") as <
  T extends Record<string, any>,
>(opts?: {
  size?: number | (keyof T & string) | object;
}) => NameableMark<T[]>;

/* ---- .anchors({ ... }) ---- */

/**
 * What `mark.anchors(sets)` means: for each set, in order, an `attach` of
 * the mark so far and the set's chart, `flow.mark(anchor({ size })
 * .name(createName(name)))` (its flow already `axes: false`), at the set's
 * edge with its `alignment`; then the whole made a component. The mark's
 * box is unchanged.
 *
 * Edge case: `.anchors` chained twice makes two components, and the outer
 * one's anchors are only the second call's. Pass every set in one call.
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
    mark = attach(
      {
        at: sink.at,
        ...(sink.alignment !== undefined && { alignment: sink.alignment }),
      },
      [mark, anchors]
    );
  }
  return componentMark(mark as Mark<any>);
}
