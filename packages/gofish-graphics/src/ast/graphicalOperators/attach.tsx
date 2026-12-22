/**
 * `Attach({ at, alignment }, [mark, ...contents])`: the node of the
 * `attach` combinator (#47; marks/attach.ts).
 *
 * It is one-sided. The first child, the mark, is laid out alone, as if it
 * were not attached to anything: the node's box, its space and its claim
 * are the mark's, so the contents change nothing about it, neither its size
 * nor the scale its parent solves. Each content is then laid out in the
 * space of the mark's edge named by `at`:
 *
 * - along the edge, a room as long as the edge. A data size there is on the
 *   scale the mark was laid out with: the mark's own when it has a data size
 *   along the edge, and its siblings' when only they have. Where nothing
 *   there has a data size there is no scale to share, so a content of data
 *   sizes takes the edge's length in proportion. An `fr` share divides the
 *   edge's length;
 * - across the edge, no room: the content sits on the edge.
 *
 * The edge is a side of the mark's box, read in this node's axis order. So a
 * rounded rect's edge is its whole height, and a circle's is its box's.
 *
 * In the room, `alignment` places the content: `"start"` (the default) puts
 * its start at the edge's start, which on a data axis is the mark's 0,
 * `"middle"` centers it, and `"end"` puts its end at the edge's end. A
 * content longer than its room overhangs it the same way.
 */
import { GoFishNode, placeUnplacedChild } from "../_node";
import type { Anchor, Size } from "../dims";
import { createNodeOperator } from "../withGoFish";

export const ATTACH_EDGES = ["x-start", "x-end", "y-start", "y-end"] as const;
export type AttachEdge = (typeof ATTACH_EDGES)[number];

export type AttachOptions = {
  /** The edge of the mark the contents are laid out along. */
  at: AttachEdge;
  /** Where each content sits in the edge's length. Default `"start"`. */
  alignment?: "start" | "middle" | "end";
};

const ALIGN_ANCHOR: Record<
  NonNullable<AttachOptions["alignment"]>,
  { anchor: Anchor; at: number }
> = {
  start: { anchor: "min", at: 0 },
  middle: { anchor: "center", at: 0.5 },
  end: { anchor: "max", at: 1 },
};

export const Attach = createNodeOperator<AttachOptions, GoFishNode>(
  (opts, children) => {
    if (!ATTACH_EDGES.includes(opts.at))
      throw new Error(
        `attach({ at }): at is one of ${ATTACH_EDGES.map((e) => `"${e}"`).join(
          ", "
        )}, got ${JSON.stringify(opts.at)}.`
      );
    if (children.length === 0)
      throw new Error(
        "attach: the first child is the mark the others attach to."
      );
    const alignment = opts.alignment ?? "start";
    const place = ALIGN_ANCHOR[alignment];
    if (place === undefined)
      throw new Error(
        `attach({ alignment }): "start", "middle" or "end", got ${JSON.stringify(
          alignment
        )}.`
      );
    const dir = opts.at.split("-")[0] as "x" | "y";
    const atEnd = opts.at.endsWith("-end");
    // The axis the edge runs along, and the one it sits on.
    const across: 0 | 1 = dir === "x" ? 0 : 1;
    const along: 0 | 1 = across === 0 ? 1 : 0;
    return new GoFishNode(
      {
        type: "attach",
        resolveUnderlyingSpace: (childSpaces) => childSpaces[0] ?? [],
        resolveExtent: (childExtents) =>
          childExtents[0] ?? [undefined, undefined],
        layout: (size, scales, layoutChildren) => {
          const [markAst, ...contents] = layoutChildren;
          const mark = markAst.layout(size, scales);
          placeUnplacedChild(mark);
          const box = mark.dims;
          // The edge: where it starts along its axis, how long it is, and
          // where it sits across.
          const start = box[along].min ?? 0;
          const length = box[along].size ?? 0;
          const edge =
            (box[across].min ?? 0) + (atEnd ? (box[across].size ?? 0) : 0);
          const room: Size = along === 0 ? [length, 0] : ([0, length] as Size);
          for (const content of contents) {
            // `attach` places its contents: a content that placed itself
            // (a data-sized stack at its 0, a literal box at 0) is moved, as
            // an authoritative pin moves it (`pinAnchor`).
            const placed = content.layout(room, scales);
            const pin = (axis: "x" | "y", value: number, anchor: Anchor) =>
              placed.pinAnchor
                ? placed.pinAnchor(axis, value, anchor)
                : placed.place(axis, value, anchor);
            pin(dir, edge, "min");
            pin(
              along === 0 ? "x" : "y",
              start + place.at * length,
              place.anchor
            );
          }
          return {
            intrinsicDims: [
              { min: box[0].min ?? 0, size: box[0].size ?? 0 },
              { min: box[1].min ?? 0, size: box[1].size ?? 0 },
            ],
            transform: { translate: [undefined, undefined] },
          };
        },
      },
      children
    );
  }
);
