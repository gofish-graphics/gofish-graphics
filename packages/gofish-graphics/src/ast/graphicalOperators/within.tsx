/**
 * `Within({ at, alignment }, [container, ...contents])`: contents laid out
 * in the space of a mark's edge (#47). Internal: `.anchors` builds it.
 *
 * The first child is the container. It is laid out as if it were alone: the
 * node's box, its space and its claim are the container's, so the contents
 * change neither its size nor the scale its parent solves. Each content is
 * then laid out in the space of the container's edge named by `at`:
 *
 * - along the edge, a room as long as the edge, on the scale the container
 *   was laid out with, so a data size there is on the container's scale and
 *   an `fr` share divides the edge's length;
 * - across the edge, no room: the content sits on the edge.
 *
 * The edge is a stretch of the container's outline (`geometry/stretch.ts`):
 * the part its outline names for `at`, read in this node's axis order, so
 * the container must be a mark with straight named edges (a box).
 *
 * In the room, `alignment` places the content: `"start"` (the default) puts
 * its start at the edge's start, which on a data axis is the container's 0,
 * `"middle"` centers it, and `"end"` puts its end at the edge's end. A
 * content longer than its room overhangs it the same way.
 */
import { GoFishNode, placeUnplacedChild } from "../_node";
import type { Anchor, Size } from "../dims";
import { placedOutlines } from "../geometry/outline";
import { partNamed, pointAt, stretchOf } from "../geometry/stretch";
import { createNodeOperator } from "../withGoFish";

export const WITHIN_EDGES = ["x-start", "x-end", "y-start", "y-end"] as const;
export type WithinEdge = (typeof WITHIN_EDGES)[number];

export type WithinOptions = {
  /** The edge of the container the contents are laid out along. */
  at: WithinEdge;
  /** Where each content sits in the edge's length. Default `"start"`. */
  alignment?: "start" | "middle" | "end";
};

/** The outline part each edge names: `start` and `end` are the low and
 *  high ends of the axis, in the container's axis order. */
const EDGE_PART: Record<WithinEdge, string> = {
  "x-start": "x-min",
  "x-end": "x-max",
  "y-start": "y-min",
  "y-end": "y-max",
};

/** How far a container's sampled outline may stray from it, in pixels. */
const OUTLINE_TOLERANCE = 0.25;

const ALIGN_ANCHOR: Record<
  NonNullable<WithinOptions["alignment"]>,
  { anchor: Anchor; at: number }
> = {
  start: { anchor: "min", at: 0 },
  middle: { anchor: "center", at: 0.5 },
  end: { anchor: "max", at: 1 },
};

export const Within = createNodeOperator<WithinOptions, GoFishNode>(
  (opts, children) => {
    if (!WITHIN_EDGES.includes(opts.at))
      throw new Error(
        `within({ at }): at is one of ${WITHIN_EDGES.map((e) => `"${e}"`).join(
          ", "
        )}, got ${JSON.stringify(opts.at)}.`
      );
    if (children.length === 0)
      throw new Error("within: the first child is the container.");
    const alignment = opts.alignment ?? "start";
    const place = ALIGN_ANCHOR[alignment];
    if (place === undefined)
      throw new Error(
        `within({ alignment }): "start", "middle" or "end", got ${JSON.stringify(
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
        type: "within",
        resolveUnderlyingSpace: (childSpaces) => childSpaces[0] ?? [],
        resolveExtent: (childExtents) =>
          childExtents[0] ?? [undefined, undefined],
        layout: (size, scales, layoutChildren) => {
          const [containerAst, ...contents] = layoutChildren;
          const container = containerAst.layout(size, scales);
          placeUnplacedChild(container);
          const box = container.dims;
          // The edge, a stretch of the container's outline in this node's
          // axis order: where it starts along its axis, how long it is, and
          // where it sits across.
          const named = partNamed(
            placedOutlines(container, OUTLINE_TOLERANCE),
            partName
          );
          if (named === undefined)
            throw new Error(
              `[gofish] .anchors({ at: "${opts.at}" }): anchors need a mark ` +
                `with straight named edges (a box, such as a rect) for now; ` +
                `${containerAst.type} has no edge "${partName}".`
            );
          const stretch = stretchOf(named.outline, named.part);
          const a = pointAt(stretch.path, stretch.from);
          const b = pointAt(stretch.path, stretch.to);
          const length = stretch.to - stretch.from;
          const start = Math.min(a[along], b[along]);
          const edge = a[across];
          const room: Size = along === 0 ? [length, 0] : ([0, length] as Size);
          for (const content of contents) {
            // `within` places its contents: a content that placed itself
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
