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
 * - along the edge, a room as long as the edge, on the scale the mark was
 *   laid out with, so a data size there is on the mark's scale and an `fr`
 *   share divides the edge's length;
 * - across the edge, no room: the content sits on the edge.
 *
 * The edge is a stretch of the mark's outline (`geometry/stretch.ts`): the
 * part its outline names for `at`, read in this node's axis order, so the
 * mark must be one with straight named edges (a box).
 *
 * In the room, `alignment` places the content: `"start"` (the default) puts
 * its start at the edge's start, which on a data axis is the mark's 0,
 * `"middle"` centers it, and `"end"` puts its end at the edge's end. A
 * content longer than its room overhangs it the same way.
 */
import { GoFishNode, placeUnplacedChild } from "../_node";
import type { Anchor, Size } from "../dims";
import { placedOutlines } from "../geometry/outline";
import { partNamed, pointAt, stretchOf } from "../geometry/stretch";
import { createNodeOperator } from "../withGoFish";

export const ATTACH_EDGES = ["x-start", "x-end", "y-start", "y-end"] as const;
export type AttachEdge = (typeof ATTACH_EDGES)[number];

export type AttachOptions = {
  /** The edge of the mark the contents are laid out along. */
  at: AttachEdge;
  /** Where each content sits in the edge's length. Default `"start"`. */
  alignment?: "start" | "middle" | "end";
};

/** The outline part each edge names: `start` and `end` are the low and
 *  high ends of the axis, in the mark's axis order. */
const EDGE_PART: Record<AttachEdge, string> = {
  "x-start": "x-min",
  "x-end": "x-max",
  "y-start": "y-min",
  "y-end": "y-max",
};

/** How far a mark's sampled outline may stray from it, in pixels. */
const OUTLINE_TOLERANCE = 0.25;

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
    const partName = EDGE_PART[opts.at];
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
          // The edge, a stretch of the mark's outline in this node's
          // axis order: where it starts along its axis, how long it is, and
          // where it sits across.
          const named = partNamed(
            placedOutlines(mark, OUTLINE_TOLERANCE),
            partName
          );
          if (named === undefined)
            throw new Error(
              `[gofish] attach({ at: "${opts.at}" }): the mark needs ` +
                `straight named edges (a box, such as a rect) for now; ` +
                `${markAst.type} has no edge "${partName}".`
            );
          const stretch = stretchOf(named.outline, named.part);
          const a = pointAt(stretch.path, stretch.from);
          const b = pointAt(stretch.path, stretch.to);
          const length = stretch.to - stretch.from;
          const start = Math.min(a[along], b[along]);
          const edge = a[across];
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
