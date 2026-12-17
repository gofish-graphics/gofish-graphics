// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Legends — /internals/frontend/legends
// </gofish-wiki>

/**
 * The example of `legend: { example }`, drawn zoomed (#1322): the chart's
 * own mark, laid out at the plot's scales as any node of the plot's scope
 * is, then magnified as a whole to fit the room the example states (`w`,
 * `h`), every part of it together, its literal sizes and its glyphs
 * included. With no room stated it is drawn at the plot's size.
 *
 * The guides seated on its parts are drawn at their normal size around the
 * zoomed mark, from the box each part is drawn in: a bracket along a
 * length or across an area is as long as the part looks, and its caption
 * reads the part's own value. A stand-in box over each part is what a
 * leader is drawn to, and what the guides beside the example are aligned
 * with.
 *
 * TODO(#1322): a declared shortcut. The zoom is a picture of the laid-out
 * mark, scaled when it is lowered (a display-list group transform), so its
 * strokes and any text inside the mark scale with it; a coordinate
 * transform would map only the mark's points, but a coord is a scope of
 * its own (its content is fit to its budget, not laid out at the plot's
 * scales) and does not map glyph sizes or a coord nested inside it (a
 * flower's polar head). And the zoom is known only once the mark is laid
 * out, so on an axis whose size the example does not state, its claim is
 * the mark's unzoomed claim: the room it takes there is off by the zoom.
 */
import type { DisplayList } from "gofish-ir";
import { GoFishNode } from "../_node";
import type { GoFishAST } from "../_ast";
import { displayDims as displayDimsOf, displayTranslate } from "../dims";
import { Extent } from "../extent";
import * as Pwl from "../solver/pwl";
import { UNDEFINED } from "../underlyingSpace";
import { nestedGap } from "../constraints/nestedOperand";
import { lowerSubtree, rectItemFromBox } from "../displayList/lowerHelpers";
import { DEFAULT_TONE } from "../roles";
import { createNodeOperator } from "../withGoFish";

const SEAT_GAP = 6; // between a part and the bracket seated on it
const BRACKET_TICK = 6; // the tick at each end of a bracket
const LABEL_GAP = 4; // between a bracket and its caption
const TITLE_GAP = 10; // between the title and the zoomed mark

/** A guide seated on a part of the mark: a bracket along the part's length
 *  on `axis` (across an area, along x), and its caption. A bracket along y
 *  sits beside the part, on its start side when `before`; one along x sits
 *  below it. */
export type ZoomSeat = {
  part: GoFishNode;
  axis: 0 | 1;
  before: boolean;
  caption: GoFishNode;
};

type Box = { min: [number, number]; max: [number, number] };

/** A leaf laid out at a box its zoom sets before laying it out. */
function boxLeaf(
  type: string,
  lower: (
    box: Box,
    toPixel: (p: [number, number]) => [number, number],
    node: GoFishNode
  ) => DisplayList.DisplayItem[]
): { node: GoFishNode; set: (box: Box) => void } {
  let box: Box = { min: [0, 0], max: [0, 0] };
  const node = new GoFishNode(
    {
      type,
      resolveUnderlyingSpace: () => [UNDEFINED, UNDEFINED],
      resolveExtent: () => [Extent(Pwl.ZERO), Extent(Pwl.ZERO)],
      layout: () => ({
        intrinsicDims: [
          { min: 0, size: box.max[0] - box.min[0] },
          { min: 0, size: box.max[1] - box.min[1] },
        ],
        transform: { translate: [undefined, undefined] },
      }),
      lower: ({ intrinsicDims, transform, toPixel }, _children, n) => {
        const placed = displayDimsOf(intrinsicDims, transform);
        return lower(
          {
            min: [placed[0].min!, placed[1].min!],
            max: [placed[0].max!, placed[1].max!],
          },
          toPixel,
          n
        );
      },
    },
    []
  );
  return { node, set: (b) => (box = b) };
}

/**
 * The zoomed example: `mark` laid out at the scales of the scope it sits
 * in, magnified by the largest zoom that fits it in `room` (1 where the
 * room states no size), with `title` centered above it and each of
 * `seats` drawn on its part. Returns the node, and for each part a stand-in box
 * over the part as drawn (`stand`).
 */
export async function zoomNode(args: {
  room: { w?: number; h?: number };
  mark: GoFishNode;
  title?: GoFishNode;
  seats: readonly ZoomSeat[];
  parts: readonly GoFishNode[];
}): Promise<{ node: GoFishNode; stand: (part: GoFishNode) => GoFishNode }> {
  const { room, mark, title, seats } = args;
  const muted = (n: GoFishNode) =>
    n.roleColor(DEFAULT_TONE.muted as any) ?? "gray";
  const brackets = seats.map((seat) =>
    boxLeaf("bracket", (box, toPixel, n) => {
      const fill = muted(n);
      const style = { style: { fill } };
      const along = seat.axis;
      const across = along === 0 ? 1 : 0;
      // The line, on the bracket's side nearest the part, and a tick at
      // each end of it, pointing away from the part.
      const near =
        along === 1 ? (seat.before ? box.max[0] - 1 : box.min[0]) : undefined;
      const lineAcross: [number, number] =
        along === 1
          ? [near!, near! + 1]
          : // Its top on the screen, read through the frame's pixels.
            toPixel([0, box.max[1]])[1] < toPixel([0, box.min[1]])[1]
            ? [box.max[1] - 1, box.max[1]]
            : [box.min[1], box.min[1] + 1];
      const rect = (a: [number, number], c: [number, number]) =>
        along === 1
          ? rectItemFromBox(c[0], c[1], a[0], a[1], toPixel, style)
          : rectItemFromBox(a[0], a[1], c[0], c[1], toPixel, style);
      const lo = box.min[along];
      const hi = box.max[along];
      return [
        rect([lo, hi], lineAcross),
        rect([lo, lo + 1], [box.min[across], box.max[across]]),
        rect([hi - 1, hi], [box.min[across], box.max[across]]),
      ];
    })
  );
  const stands = args.parts.map(() => boxLeaf("zoom-stand", () => []));
  const children: GoFishAST[] = [
    mark,
    ...(title ? [title] : []),
    ...seats.map((s) => s.caption),
    ...brackets.map((b) => b.node),
    ...stands.map((s) => s.node),
  ];
  let zoom = 1;
  const node = (await (
    createNodeOperator<object, GoFishAST>((_opts, kids) => {
      const zoomed = new GoFishNode(
        {
          type: "zoom",
          resolveUnderlyingSpace: () => [UNDEFINED, UNDEFINED],
          // The room on an axis it states; elsewhere the mark's own claim
          // (see the module's TODO). The guides around it add their sizes.
          resolveExtent: (childExtents) => {
            const size = (e: Extent | undefined) =>
              e === undefined ? 0 : Pwl.at(e.width, 0);
            const captions = seats.map(
              (_, i) => childExtents[1 + (title ? 1 : 0) + i]
            );
            const beside = Math.max(
              0,
              ...seats.map((s, i) =>
                s.axis === 1
                  ? SEAT_GAP + BRACKET_TICK + LABEL_GAP + size(captions[i]?.[0])
                  : 0
              )
            );
            const below = Math.max(
              0,
              ...seats.map((s, i) =>
                s.axis === 0
                  ? SEAT_GAP + BRACKET_TICK + LABEL_GAP + size(captions[i]?.[1])
                  : 0
              )
            );
            const above = title ? TITLE_GAP + size(childExtents[1]?.[1]) : 0;
            const stated = [room.w, room.h] as const;
            return ([0, 1] as const).map((axis) => {
              const extra = axis === 0 ? beside : below + above;
              // The mark's own claim keeps it in the solve of the scales it
              // shares with the plot; a room it states is the least it
              // takes.
              const own = stated[axis];
              const e = childExtents[0]?.[axis];
              const mark =
                e === undefined
                  ? undefined
                  : own === undefined
                    ? e.width
                    : Pwl.max(e.width, Pwl.constant(own));
              return mark === undefined
                ? own === undefined
                  ? undefined
                  : Extent(Pwl.constant(own + extra))
                : Extent(Pwl.addConstant(mark, extra));
            }) as [Extent | undefined, Extent | undefined];
          },
          layout: (size, scales, layoutChildren) => {
            const m = layoutChildren[0].layout(size, scales);
            m.place(0, 0, "min");
            m.place(1, 0, "min");
            const w0 = m.dims[0].size ?? 0;
            const h0 = m.dims[1].size ?? 0;
            const fits = [
              room.w !== undefined && w0 > 0 ? room.w / w0 : Infinity,
              room.h !== undefined && h0 > 0 ? room.h / h0 : Infinity,
            ];
            zoom = Math.min(...fits);
            if (!Number.isFinite(zoom)) zoom = 1;
            const k = zoom;
            let i = 1;
            // This node lays out in its own axis order, which on y runs up
            // the screen when its frame does (`axisDirection.ts`); a part's
            // box in the mark is read in the canvas's pixels, which run
            // down.
            const dir = zoomed.yFrame.direction;
            // The box a part is drawn in: its box in the mark, zoomed.
            const drawn = (part: GoFishNode): Box => {
              const [gx, gy] = nestedGap(part, mark);
              const [w, h] = [part.dims[0].size ?? 0, part.dims[1].size ?? 0];
              const [y0, y1] =
                dir === 1 ? [gy, gy + h] : [h0 - gy - h, h0 - gy];
              return { min: [k * gx, k * y0], max: [k * (gx + w), k * y1] };
            };
            // Toward the bottom of the screen on y.
            const down = dir;
            if (title) {
              const t = layoutChildren[i++].layout(size, scales);
              const [tw, th] = [t.dims[0].size ?? 0, t.dims[1].size ?? 0];
              t.place(0, (k * w0 - tw) / 2, "min");
              t.place(
                1,
                down < 0 ? k * h0 + TITLE_GAP : -TITLE_GAP - th,
                "min"
              );
            }
            const captions = seats.map(() =>
              layoutChildren[i++].layout(size, scales)
            );
            const bracketBoxes: Box[] = [];
            seats.forEach((seat, s) => {
              const p = drawn(seat.part);
              const c = captions[s];
              const [cw, ch] = [c.dims[0].size ?? 0, c.dims[1].size ?? 0];
              let b: Box;
              if (seat.axis === 1) {
                // Beside the part, the ticks pointing away from it, and
                // the caption past them, centered on the line.
                const x0 = seat.before
                  ? p.min[0] - SEAT_GAP - BRACKET_TICK
                  : p.max[0] + SEAT_GAP;
                b = {
                  min: [x0, p.min[1]],
                  max: [x0 + BRACKET_TICK, p.max[1]],
                };
                c.place(
                  0,
                  seat.before
                    ? x0 - LABEL_GAP - cw
                    : x0 + BRACKET_TICK + LABEL_GAP,
                  "min"
                );
                c.place(1, (p.min[1] + p.max[1] - ch) / 2, "min");
              } else {
                // Below the part, the ticks pointing down, and the caption
                // under it, centered.
                const y0 =
                  down < 0
                    ? p.min[1] - SEAT_GAP - BRACKET_TICK
                    : p.max[1] + SEAT_GAP;
                b = {
                  min: [p.min[0], y0],
                  max: [p.max[0], y0 + BRACKET_TICK],
                };
                c.place(0, (p.min[0] + p.max[0] - cw) / 2, "min");
                c.place(
                  1,
                  down < 0
                    ? y0 - LABEL_GAP - ch
                    : y0 + BRACKET_TICK + LABEL_GAP,
                  "min"
                );
              }
              bracketBoxes.push(b);
            });
            // Each leaf reads the box it is set to when it is laid out.
            const place = (leaf: { set: (b: Box) => void }, b: Box) => {
              leaf.set(b);
              const l = layoutChildren[i++].layout(size, scales);
              l.place(0, b.min[0], "min");
              l.place(1, b.min[1], "min");
            };
            seats.forEach((_, s) => place(brackets[s], bracketBoxes[s]));
            args.parts.forEach((part, s) => place(stands[s], drawn(part)));
            const lo = [Infinity, Infinity];
            const hi = [-Infinity, -Infinity];
            // The mark is drawn zoomed, so its own box is left out here.
            for (const c of zoomed.children.slice(1))
              for (const axis of [0, 1] as const) {
                const d = c.dims[axis];
                if (d.min === undefined || d.size === undefined) continue;
                lo[axis] = Math.min(lo[axis], d.min);
                hi[axis] = Math.max(hi[axis], d.min + d.size);
              }
            // The mark is drawn zoomed: its box is k times its own.
            for (const axis of [0, 1] as const) {
              lo[axis] = Math.min(lo[axis], 0);
              hi[axis] = Math.max(hi[axis], k * (axis === 0 ? w0 : h0));
            }
            return {
              intrinsicDims: [
                { min: lo[0], size: hi[0] - lo[0] },
                { min: lo[1], size: hi[1] - lo[1] },
              ],
              transform: { translate: [undefined, undefined] },
            };
          },
          lower: ({ transform, coordinateTransform, toPixel }, _c, n) => {
            const [tx, ty] = displayTranslate(transform);
            const [first, ...rest] = n.children;
            const [px, py] = toPixel([tx, ty]);
            const markItems = lowerSubtree(
              first,
              [tx, ty],
              coordinateTransform
            );
            const k = zoom;
            const group: DisplayList.DisplayItem = {
              kind: "group",
              transform: {
                translate: [(1 - k) * px, (1 - k) * py],
                scale: [k, k],
              },
              children: markItems,
            };
            return [
              group,
              ...rest.flatMap((c) =>
                lowerSubtree(c, [tx, ty], coordinateTransform)
              ),
            ];
          },
        },
        kids
      );
      return zoomed;
    }) as any
  )({}, children)) as GoFishNode;
  const standOf = new Map(args.parts.map((p, s) => [p, stands[s].node]));
  return { node, stand: (part) => standOf.get(part)! };
}
