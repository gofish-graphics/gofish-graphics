/**
 * Attaching marks to a mark's edge (#47).
 *
 * - `attach({ at, alignment }, [mark, ...contents])` is the combinator. It
 *   is one-sided: the first child, the mark, is laid out alone and makes
 *   the space; the others are laid out along its edge `at` and change
 *   nothing about it (`Attach`, graphicalOperators/attach.tsx).
 * - `anchor({ w, h })` is a hidden mark that connectors end on. A size it
 *   is not given is 0, so with neither it is a point.
 * - `mark.anchors({ in: ..., out: ... })` is short for an `attach` per set,
 *   each wrapping the one before, of the set's chart,
 *   `flow(...).mark(anchor({ h: size }).name(createName(key)))` (`w` on a
 *   y edge), and the mark made a component (`componentMark`), so the sets'
 *   names are its own:
 *   `ref(token).out` reaches its one `out` anchor, and nothing outside it
 *   finds `in` or `out` by name. Its wire is that written-out form.
 *
 * `createOperator.ts` gives every mark its `.anchors` from here.
 */
import { GoFishNode } from "../_node";
import { createName } from "../createName";
import { Blank } from "../shapes/rect";
import { MARK_CHANNELS } from "../markChannels.generated";
import { componentMark, createMark, type NameableMark } from "../withGoFish";
import type { MaybeValue } from "../data";
import type { LengthValue } from "../length";
import type { Mark, MarkChild } from "../types";
import type { AnchorSink } from "./chartBuilder";
import { Attach, type AttachOptions } from "../graphicalOperators/attach";
import {
  forwardInputsResolver,
  getMarkKind,
  nameableMark,
  tagCombinator,
  tooltipOnBase,
} from "./createOperator";
import { datumOfInput, markContext, resolveMarkResult } from "./markResult";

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
      const nodes = await Promise.all(
        children.map((m) => resolveMarkResult(m, layerContext, d, key))
      );
      const node = await Attach(opts, nodes);
      node.datum = datumOfInput(d as unknown[]);
      return node;
    };
  // Each child is applied to the combinator's own input.
  const base = forwardInputsResolver(withChildren(marks), marks, (children) =>
    withChildren(children as MarkChild[])
  );
  return tooltipOnBase(
    tagCombinator(nameableMark(base), "attach", opts, marks),
    marks[0],
    (m) => attach(opts, [m, ...marks.slice(1)])
  );
}

/* ---- anchor ---- */

/** An anchor's node: a `blank` of type `anchor`, 0 where it is given
 *  no size. */
const Anchor = ({
  w = 0,
  h = 0,
}: {
  w?: MaybeValue<number> | LengthValue;
  h?: MaybeValue<number> | LengthValue;
}): GoFishNode => {
  const node = Blank({ w, h });
  node.type = "anchor";
  return node;
};

/**
 * `anchor({ w, h })`: a hidden mark that connectors end on. Each size is a
 * field, a number of pixels, or a length (`fr(1)`), and 0 when left out.
 */
export const anchor = createMark(Anchor, MARK_CHANNELS.anchor, "anchor") as <
  T extends Record<string, any>,
>(opts?: {
  w?: number | (keyof T & string) | object;
  h?: number | (keyof T & string) | object;
}) => NameableMark<T[]>;

/* ---- .anchors({ ... }) ---- */

/**
 * What `mark.anchors(sets)` means: for each set, in order, an `attach` of
 * the mark so far and the set's chart, `flow.mark(anchor({ h: size })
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
        `.anchors({ ${name} }): each value is a flow(...).anchor({ at, size }).`
      );
    // The sink's `size` runs along the edge: an x edge runs along y.
    const along = sink.at?.startsWith("x") ? "h" : "w";
    const anchors = sink.flow.mark(
      anchor(sink.size === undefined ? {} : { [along]: sink.size as any }).name(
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
