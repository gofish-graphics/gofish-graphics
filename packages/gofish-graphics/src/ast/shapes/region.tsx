// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Underlying Space — /internals/core/underlying-space
// </gofish-wiki>

import { squareSwatch } from "./rect";
import type { DisplayList } from "gofish-ir";
import { shapeColor, resolvePaint, type PaintValue } from "../paint";
import { displayTranslate, type Dimensions } from "../dims";
import {
  boxOfDims,
  boxOutline,
  insetBox,
  insetConvex,
  outlinePaint,
  ringOutline,
  type StrokeAlign,
} from "../geometry";
import type { Ring } from "../geometry/ring";
import {
  lowerStyle,
  rectItemFromBox,
  ringItem,
  roleFor,
} from "../displayList/lowerHelpers";
import { GoFishNode } from "../_node";
import {
  pinnedSpan,
  UNDEFINED,
  type UnderlyingSpace,
} from "../underlyingSpace";
import {
  enclosingCell,
  type PositionInterval,
  type PositionRegion,
} from "../constraints/position";
import { compilePlacementCoordinate } from "../constraints/placementLowering";
import { numbers } from "../solver/arith";
import { axisName } from "../constraints/shared";
import { createMark } from "../withGoFish";
import { MARK_CHANNELS } from "../markChannels.generated";
import { DEFAULT_TONE } from "../roles";

const DEFAULT_SIZE = 16;

/** What a region takes: paint, and how far it is drawn in from its cell's
 *  sides. Its shape is the cell it is in. */
export type RegionProps = {
  key?: string;
  /** Pixels drawn in from each side of the cell: each side of the cell's
   *  outline (a hexagon, a `tile`'s cell), or, for a cell with no outline,
   *  each side on an axis where it is in a cell (the two ends of a 1D
   *  partition's cell). Paint only: its box, which layout reads, stays the
   *  cell. A cell thinner than twice the inset draws nothing. */
  inset?: number;
  fill?: PaintValue;
  stroke?: PaintValue;
  strokeWidth?: number;
  /** Where the pen draws: inside the shape's edge (the default), so the shape
   *  is drawn at its own size, or centered on it. */
  strokeAlign?: StrokeAlign;
  opacity?: number;
};

/**
 * `region()`'s node (#1059, #1222): it draws the cell it is in, such as a
 * `partition`'s cell or a `tile`'s, and has no size or position of its
 * own.
 *
 * A partition's cell is in data (`enclosingCell`). On each axis where the
 * region is in such a cell, it is placed by its data, as a rect with a data
 * `x` and `x2` is: its space is the cell's interval, pinned, and it maps the
 * cell's edges through the map its parent hands it, the frame of the
 * partition, which a child placed by its data shares. A datum of the cell it
 * cannot map there is an error, since its parent leaves it where its data
 * puts it. On an axis where it is in no such cell, it is as long as the size
 * it is proposed, and its parent places it there, as it places a rect with
 * no size.
 *
 * It draws the shape it is laid out in (see `Layout` in `_node.ts`) when its
 * parent hands it one: the outline of a partition's cell of the plane (a
 * hexagon, a Voronoi cell, from a `partition` over `struct({ x, y }).bin(b)`),
 * a `tile`'s cell, or the shape of an `enclose` around it. Otherwise it
 * draws its box. Either is drawn in by `inset`. Under a nonlinear coordinate
 * space either one is resampled, so a cell of a polar partition draws as the
 * wedge it is. Its outline is what it draws.
 */
export const Region = ({
  key,
  fill = DEFAULT_TONE.accent,
  stroke = fill,
  strokeWidth = 0,
  strokeAlign = "inside",
  opacity = 1,
  inset = 0,
}: RegionProps): GoFishNode => {
  if (!(Number.isFinite(inset) && inset >= 0))
    throw new Error(
      `region: inset must be a number of pixels, 0 or more, got ${inset}.`
    );
  // The cell it is in, read when its space is resolved: the partitions
  // around it have given their children their cells by then.
  let cell: PositionRegion | undefined;
  // The outline in the node's local frame and axis order: the shape it is
  // laid out in, drawn in by `inset`, or none for a box. Empty when the
  // inset leaves nothing.
  let outline: Ring | undefined;
  // Per axis, how far its box is drawn in at each end: `inset` where the
  // cell gives a span, else 0.
  let boxInset: [number, number] = [0, 0];
  // Without an outline, the box it draws: its box drawn in by `boxInset`.
  const drawnBox = (intrinsicDims: Dimensions, type: string) =>
    insetBox(boxOfDims(intrinsicDims, type), boxInset);

  // How it paints its outline, read once.
  const paint = outlinePaint({ fill, stroke, strokeWidth, strokeAlign });
  const node: GoFishNode = new GoFishNode(
    {
      key,
      type: "region",
      drawnThrough: true,
      args: { key, fill, stroke, strokeWidth, strokeAlign, opacity, inset },
      color: shapeColor(fill, stroke),
      paints: [fill, stroke],
      strokeOverhang: paint.reach,
      resolveUnderlyingSpace: () => {
        cell = enclosingCell(node);
        const axisSpace = (axis: 0 | 1): UnderlyingSpace => {
          const span = cell?.spans[axis];
          if (span === undefined) return UNDEFINED;
          return pinnedSpan(
            span[0],
            span[1],
            axis,
            "between a region's two edges"
          );
        };
        return [axisSpace(0), axisSpace(1)];
      },
      // Its outline is drawn through the space, so its box embeds both axes.
      layout: (size, scales, _children, _node, shape) => {
        // A datum of the cell through the map its parent hands it. Its space
        // claimed the cell on this axis, pinned, so its parent treats it as
        // placed by its data there: a datum it cannot map would leave it
        // nowhere, so that is an error, not a guess.
        const px = (axis: 0 | 1, v: PositionInterval[number], what: string) => {
          const p = compilePlacementCoordinate(numbers, v, scales[axis]?.map);
          if (p === undefined || !Number.isFinite(p))
            throw new Error(
              `region: its cell's ${what} on ${axisName(axis)} does not map ` +
                `to pixels: ${
                  scales[axis]?.map === undefined
                    ? `the region's parent gives it no map for its cell's data on ${axisName(axis)}`
                    : `it maps to ${p}`
                }. A region is placed by its cell's data, so it must share ` +
                `the frame of the partition that gives it the cell (an ` +
                `operator between them that places its children on ` +
                `${axisName(axis)}, such as a spread, takes that frame away).`
            );
          return p;
        };
        const extent = (axis: 0 | 1) => {
          const span = cell?.spans[axis];
          if (span !== undefined) {
            const a = px(axis, span[0], "first edge");
            const b = px(axis, span[1], "second edge");
            const min = Math.min(a, b);
            return { min: 0, size: Math.max(a, b) - min, translate: min };
          }
          const s = size[axis];
          return {
            min: 0,
            size: Number.isFinite(s) ? s : DEFAULT_SIZE,
            translate: undefined,
          };
        };
        const [x, y] = [extent(0), extent(1)];
        boxInset = [
          x.translate === undefined ? 0 : inset,
          y.translate === undefined ? 0 : inset,
        ];
        // The shape it is laid out in (#1222), in its local frame, whose box
        // is its own: the outline of a partition's cell of the plane, or a
        // `tile`'s or an enclosure's cell. None is its box.
        outline =
          shape === undefined || inset === 0
            ? shape
            : insetConvex(shape, inset);
        if (outline === undefined && shape !== undefined)
          // TODO(#1201): drawing in a ring that is not convex needs a
          // general polygon offset. Every partition cell is convex.
          throw new Error(
            "region: inset needs a convex cell; this cell's outline is not " +
              "convex (#1201)."
          );
        return {
          intrinsicDims: [
            { min: x.min, size: x.size, embedded: true },
            { min: y.min, size: y.size, embedded: true },
          ],
          transform: { translate: [x.translate, y.translate] },
        };
      },
      lower: (
        {
          toPageBox,
          intrinsicDims,
          transform,
          coordinateTransform,
          toPixel,
          local,
        },
        _children,
        node
      ): DisplayList.DisplayItem[] => {
        // The drawn box where its parent placed it.
        const drawn = drawnBox(intrinsicDims!, node.type);
        const [tx, ty] = displayTranslate(transform);
        const [x0, x1] = [drawn.box.min[0] + tx, drawn.box.max[0] + tx];
        const [y0, y1] = [drawn.box.min[1] + ty, drawn.box.max[1] + ty];
        // The outline in layout pixels, through the node's `local` map.
        const ring = outline?.map(([px, py]) => local([px, py]));
        const drawnPageBox = toPageBox(
          () =>
            ring ?? [
              [x0, y0],
              [x1, y1],
            ]
        );
        const resolvedFill = resolvePaint(fill, node, drawnPageBox);
        const resolvedStroke =
          resolvePaint(stroke, node, drawnPageBox) ?? resolvedFill ?? "black";
        const style = lowerStyle({
          fill: resolvedFill,
          stroke: resolvedStroke,
          strokeWidth: strokeWidth ?? 0,
          strokeAlign,
          opacity,
        });
        // A cell thinner than twice the inset draws nothing.
        if (ring !== undefined ? ring.length < 3 : drawn.empty) return [];
        const linear =
          coordinateTransform === undefined ||
          coordinateTransform.type === "linear";
        if (ring === undefined && linear)
          return [
            rectItemFromBox(x0, x1, y0, y1, toPixel, {
              rx: 0,
              ry: 0,
              style,
              datum: node.datum,
              role: roleFor(node.datum),
            }),
          ];
        // The box's corners when there is no outline.
        const points: [number, number][] = ring ?? [
          [x0, y0],
          [x1, y0],
          [x1, y1],
          [x0, y1],
        ];
        return [
          ringItem(points, coordinateTransform, toPixel, node.datum, style),
        ];
      },
      // Its outline is what it draws: the cell's outline when it has one,
      // and its box otherwise, drawn in by its inset. It traces the cell
      // exactly, so `intersect` can cut it.
      geometry: ({ intrinsicDims }, _children, node) => {
        const box = boxOfDims(intrinsicDims, node.type);
        const ring = outline;
        const direction = node.yFrame.direction;
        if (ring !== undefined)
          return {
            box,
            outline: () =>
              ring.length < 3 ? [] : [ringOutline(ring, direction, paint)],
          };
        const drawn = drawnBox(intrinsicDims, node.type);
        return {
          box,
          outline: () =>
            drawn.empty ? [] : [boxOutline(drawn.box, direction, paint)],
        };
      },
    },
    []
  );
  node.swatch = {
    draw: squareSwatch,
    style: { fill, stroke, strokeWidth, strokeAlign, opacity },
  };
  return node;
};

/** The `region` mark: draws the cell it is in (a partition's cell). IR type
 *  `region`. */
export const region = createMark(Region, MARK_CHANNELS.region, "region");
