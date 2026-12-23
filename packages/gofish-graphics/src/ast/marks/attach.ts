/**
 * Attaching marks to a mark's edge (#47).
 *
 * - `attach({ at, alignment }, [mark, ...contents])` is the combinator. It
 *   is one-sided: the first child, the mark, is laid out alone and makes
 *   the space; the others are laid out along its edge `at` and change
 *   nothing about it (`Attach`, graphicalOperators/attach.tsx).
 * - `mark.anchors({ in: ..., out: ... })` is short for an `attach` per set,
 *   each wrapping the one before, of the set's chart,
 *   `flow(...).mark(blank({ h: size }).name(createName(key)))` (`w` on a
 *   y edge), and the mark made a component (`componentMark`), so the sets'
 *   names are its own:
 *   `ref(token).out` reaches its one `out` anchor, and nothing outside it
 *   finds `in` or `out` by name. Its wire is that written-out form.
 *
 * `createOperator.ts` gives every mark its `.anchors` from here.
 */
import { rejectChoices } from "../choice/firstFit";
import { createName } from "../createName";
import { baseBlank } from "../shapes/rect";
import { componentMark, type NameableMark } from "../withGoFish";
import type { Mark, MarkChild } from "../types";
import type { AnchorSink } from "./chartBuilder";
import { Attach, type AttachOptions } from "../graphicalOperators/attach";
import {
  forwardInputsResolver,
  getMarkKind,
  nameableMark,
  tagCombinator,
} from "./createOperator";
import {
  datumOfInput,
  markContext,
  resolveEach,
  resolveMarkResult,
} from "./markResult";

/* ---- attach ---- */

/**
 * `attach({ at, alignment }, [mark, ...contents])`: `contents` laid out
 * along the edge `at` of `mark`. The mark is laid out alone and makes the
 * space: the result's box, space and claim are the mark's. Each content is
 * given a room as long as the edge and sits on it, placed in its length by
 * `alignment` (`"start"`, the default, `"middle"` or `"end"`). Every child is
 * resolved over the same rows.
 */
export function attach(
  opts: AttachOptions,
  marks: MarkChild[]
): NameableMark<any> {
  if (getMarkKind(marks[0] as Mark<any>) === "expand")
    throw new Error(
      `attach: the first child draws one mark per row (a .cut(...)), and ` +
        `attach takes one mark. Attach to each slice is not supported yet.`
    );
  const withChildren =
    (children: readonly MarkChild[]): Mark<any> =>
    async (d, key, given) => {
      const layerContext = markContext(given);
      const nodes = await resolveEach(children, layerContext, (m) =>
        resolveMarkResult(m, layerContext, d, key)
      );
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

/* ---- .anchors({ ... }) ---- */

/**
 * What `mark.anchors(sets)` means: for each set, in order, an `attach` of
 * the mark so far and the set's chart, `flow.mark(blank({ h: size })
 * .name(createName(name)))` (its flow already `axes: false`; `w` when the
 * edge runs along x, as the y edges do), at the set's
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
        `.anchors({ ${name} }): each value is an anchor({ at, size }) or a flow(...).anchor({ at, size }).`
      );
    rejectChoices(sink, `.anchors({ ${name} })`);
    // The sink's `size` runs along the edge: an x edge runs along y.
    const along = sink.at?.startsWith("x") ? "h" : "w";
    const anchors = sink.flow.mark(
      baseBlank({ w: 0, h: 0, [along]: sink.size ?? 0 }).name(createName(name))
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
