import { shapeColor, resolvePaint, type PaintValue } from "../paint";
import { path, transformPath } from "../../path";
import { GoFishNode, outlineOverhang } from "../_node";
import { GoFishAST } from "../_ast";
import { linear } from "../coordinateTransforms/linear";
import { getValue, isValue, MaybeValue, Value } from "../data";
import {
  Dimensions,
  displayDims as displayDimsOf,
  elaborateOwnDims,
  FancyDims,
  FancySize,
  Size,
  centerOf,
  positionOf,
  Transform,
} from "../dims";
import { aesthetic, continuous, posFn } from "../domain";
import {
  UnderlyingSpace,
  glyphAxis,
  pointOrMagnitude,
} from "../underlyingSpace";
import { createMark } from "../withGoFish";
import { MARK_CHANNELS } from "../markChannels.generated";
import { boxOfDims, ellipseOutline, outlinePaint } from "../geometry";
import { around } from "../../families/placement";
import { literalBoxExtents } from "../extent";
import { type LengthValue } from "../length";
import type { DisplayList } from "gofish-ir";
import {
  lowerStyle,
  pathToPixelSVG,
  roleFor,
} from "../displayList/lowerHelpers";
import { DEFAULT_TONE } from "../roles";
import { imageCentroid } from "../coordinateTransforms/coordUtils";
/** PROTOTYPE (proposals/point-nodes): per space drawn in one lowering, the
 *  one ink σ of its data-radius circles and the items it sizes. */
const inkFits = new WeakMap<
  object,
  { sigma: number; items: { item: DisplayList.EllipseItem; n: number }[] }
>();
/* TODO: what should default embedding behavior be when all values are aesthetic? */
export const Ellipse = ({
  fill = DEFAULT_TONE.accent,
  stroke = fill,
  strokeWidth = 0,
  opacity = 1,
  fillOpacity,
  aspectRatio,
  ink,
  ...fancyDims
}: {
  /** PROTOTYPE (proposals/point-nodes, not for merge): a circle's ink. The
   *  circle's box is its room; its ink is a round circle at the center of
   *  the room as drawn. `radius` is the ink radius when given (pixels, or
   *  data read on the picture's length scale); with none, the ink is the
   *  largest circle centered in the room as drawn on screen. */
  ink?: { radius?: MaybeValue<number> };
  fill?: PaintValue;
  stroke?: PaintValue;
  strokeWidth?: number;
  opacity?: number;
  /** Opacity of the fill alone, 0 to 1; the stroke keeps `opacity`. */
  fillOpacity?: number;
  /** w/h ratio to enforce. When both dims are data-driven, the constraining axis is used. */
  aspectRatio?: number;
} & FancyDims<MaybeValue<number> | LengthValue>) => {
  // A length for its own size (`w: percent(30)`, `w: fr(2)`) is laid out in
  // the room it is given, known only once it is in its tree (#1176 step 6).
  // `embedded` is authored by the resolveEmbedding pass — see rect.tsx.
  const own = elaborateOwnDims<MaybeValue<number>>(fancyDims, aspectRatio);
  const { dims, dataSize } = own;
  // How it paints its outline, read once.
  const paint = outlinePaint({ fill, stroke, strokeWidth });
  // PROTOTYPE: the σs the room was laid out at, for a data ink radius.
  let sigmas: [number | undefined, number | undefined] = [undefined, undefined];
  const node: GoFishNode = new GoFishNode(
    {
      type: "ellipse",
      // A dot is labeled around itself.
      labelPlacement: around(),
      // Expose `dims` so resolveAliases / resolveEmbedding can author it in place
      // (same array the closures below capture). See rect.tsx / _node passes.
      args: { dims },
      color: shapeColor(fill, stroke),
      paints: [fill, stroke],
      strokeOverhang: outlineOverhang(stroke, strokeWidth),
      resolveUnderlyingSpace: (
        _children: Size<UnderlyingSpace>[],
        _childNodes: readonly GoFishAST[]
      ) => {
        // A box placed by its center is a glyph, as a text or an image is.
        const axisSpace = (axis: 0 | 1) => {
          const center = centerOf(dims[axis]);
          return center !== undefined
            ? glyphAxis(center, dataSize(axis))
            : pointOrMagnitude(dims[axis].min, dataSize(axis));
        };
        return [axisSpace(0), axisSpace(1)];
      },
      // A literal pixel size is the ellipse's own (#493), as a rect's is.
      resolveExtent: (_ce, _cs, spaces) =>
        literalBoxExtents(
          spaces,
          [node.fixedBox(0), node.fixedBox(1)],
          aspectRatio
        ),
      layout: (size, scales, children) => {
        const [wSize, hSize] = [node.fixedSize(0), node.fixedSize(1)];
        let w = isValue(wSize)
          ? getValue(wSize)! * scales[0]?.sigma!
          : (wSize ?? size[0]);
        let h = isValue(hSize)
          ? getValue(hSize)! * scales[1]?.sigma!
          : (hSize ?? size[1]);

        // PROTOTYPE: a circle's room keeps each axis's own data size at its
        // own σ. Its round ink is drawn in `lower`, so the box is not
        // aspect-locked across axes whose units differ (θ and r in polar).
        const roomUnlocked =
          ink !== undefined && isValue(dims[0].size) && isValue(dims[1].size);
        sigmas = [scales[0]?.sigma, scales[1]?.sigma];
        if (!roomUnlocked && aspectRatio !== undefined && aspectRatio > 0) {
          const wIsData = isValue(dims[0].size);
          const hIsData = isValue(dims[1].size);

          if (wIsData && !hIsData) {
            h = w / aspectRatio;
          } else if (hIsData && !wIsData) {
            w = h * aspectRatio;
          } else {
            const containedW = Math.min(w, h * aspectRatio);
            w = containedW;
            h = containedW / aspectRatio;
          }
        }

        const x = positionOf(dims[0], posFn(scales[0]?.map), w / 2);
        const y = positionOf(dims[1], posFn(scales[1]?.map), h / 2);

        return {
          intrinsicDims: [
            { min: 0, size: w, embedded: dims[0].embedded },
            { min: 0, size: h, embedded: dims[1].embedded },
          ],
          transform: {
            translate: [x, y],
          },
        };
      },
      // IR lowering — the structural mirror of `render` above. Each branch
      // computes the SAME geometry, then emits display-list items (coordinates
      // pushed through `toPixel`) instead of JSX. Mirror the geometry the
      // legacy render computed.
      lower: (
        { pageBox, intrinsicDims, transform, coordinateTransform, toPixel },
        _children,
        node
      ): DisplayList.DisplayItem[] => {
        const space = coordinateTransform ?? linear();

        // Ellipse draws by its own `dims`' flag (`resolveEmbedding`), which
        // its laid-out box records too; connect's `embed()` sets only the box.
        const isXEmbedded = dims[0].embedded;
        const isYEmbedded = dims[1].embedded;

        const displayDims = displayDimsOf(intrinsicDims, transform);

        const resolvedFill = resolvePaint(fill, node, pageBox);
        const resolvedStroke =
          resolvePaint(stroke, node, pageBox) ?? resolvedFill ?? "black";

        const elementStyle = lowerStyle({
          fill: resolvedFill,
          stroke: resolvedStroke,
          strokeWidth: strokeWidth ?? 0,
          opacity,
          fillOpacity,
        });

        // Build an EllipseItem from a display-space center; radii are unchanged
        // by `toPixel` (it is a translate).
        const ellipseItem = (
          cx: number,
          cy: number,
          rx: number,
          ry: number
        ): DisplayList.EllipseItem => {
          const [px, py] = toPixel([cx, cy]);
          return {
            kind: "ellipse",
            cx: px,
            cy: py,
            rx,
            ry,
            style: elementStyle,
            datum: node.datum,
            role: roleFor(node.datum),
          };
        };

        // PROTOTYPE (proposals/point-nodes): a circle draws round ink at the
        // center of its room as drawn, in any space.
        if (ink !== undefined) {
          const x0 = displayDims[0].min ?? 0;
          const x1 = x0 + (displayDims[0].size ?? 0);
          const y0 = displayDims[1].min ?? 0;
          const y1 = y0 + (displayDims[1].size ?? 0);
          // The room as drawn: an extent of the space where an axis embeds,
          // else the point at its middle.
          const [ex0, ex1] = isXEmbedded
            ? [x0, x1]
            : [(x0 + x1) / 2, (x0 + x1) / 2];
          const [ey0, ey1] = isYEmbedded
            ? [y0, y1]
            : [(y0 + y1) / 2, (y0 + y1) / 2];
          // Its center is the centroid of the room as drawn.
          const [cx, cy] =
            space.type === "linear"
              ? [(ex0 + ex1) / 2, (ey0 + ey1) / 2]
              : imageCentroid(ex0, ex1, ey0, ey1, (p) => space.transform(p));
          // How long one coordinate unit is on screen at the room's center.
          const mid: [number, number] = [(x0 + x1) / 2, (y0 + y1) / 2];
          const localScale = (axis: 0 | 1): number => {
            if (space.type === "linear") return 1;
            const eps = axis === 0 ? 1e-4 : 1e-2;
            const a = space.transform(mid);
            const q: [number, number] = [mid[0], mid[1]];
            q[axis] += eps;
            const b = space.transform(q);
            return Math.hypot(b[0] - a[0], b[1] - a[1]) / eps;
          };
          // A side on screen: an embedded axis is its room's length there; an
          // axis that does not embed is pixels already.
          const side = (axis: 0 | 1, embedded: boolean) =>
            (displayDims[axis].size ?? 0) * (embedded ? localScale(axis) : 1);
          let radius: number;
          const given = ink.radius;
          if (given !== undefined && !isValue(given)) {
            radius = given as number;
          } else if (given !== undefined) {
            const n = getValue(given) as number;
            const rule = (globalThis as any).__pointInkRule ?? "fit";
            if (rule === "radial" || space.type === "linear") {
              // (b) A data radius on the picture's length scale: in polar
              // the radial σ (its one axis whose unit is a screen length);
              // in a linear space the smaller σ, as the aspect lock reads it.
              const sigma =
                space.type === "linear"
                  ? Math.min(sigmas[0] ?? Infinity, sigmas[1] ?? Infinity)
                  : (sigmas[1] ?? 0);
              radius = n * sigma;
            } else {
              // (c) A data radius is a glyph in its room (#972's glyph in a
              // cell): one σ for every circle drawn through this space, the
              // largest at which each circle fits its room as drawn. Each
              // circle bounds it; the items lowered so far are resized to
              // the running minimum, so all end at the smallest bound.
              const bound =
                Math.min(side(0, !!isXEmbedded), side(1, !!isYEmbedded)) /
                (2 * n);
              let fit = inkFits.get(space);
              if (fit === undefined)
                inkFits.set(space, (fit = { sigma: Infinity, items: [] }));
              fit.sigma = Math.min(fit.sigma, bound);
              const item = ellipseItem(cx, cy, 0, 0);
              fit.items.push({ item, n });
              for (const it of fit.items)
                it.item.rx = it.item.ry = it.n * fit.sigma;
              return [item];
            }
          } else {
            radius =
              Math.min(side(0, !!isXEmbedded), side(1, !!isYEmbedded)) / 2;
          }
          return [ellipseItem(cx, cy, radius, radius)];
        }

        // Both dimensions aesthetic — transformed point.
        if (!isXEmbedded && !isYEmbedded) {
          const center: [number, number] = [
            (displayDims[0].min ?? 0) + (displayDims[0].size ?? 0) / 2,
            (displayDims[1].min ?? 0) + (displayDims[1].size ?? 0) / 2,
          ];
          const [transformedX, transformedY] = space.transform(center);
          const width = displayDims[0].size ?? 0;
          const height = displayDims[1].size ?? 0;
          return [
            ellipseItem(transformedX, transformedY, width / 2, height / 2),
          ];
        }

        // One dimension data — line.
        if (isXEmbedded !== isYEmbedded) {
          const aestheticAxis = isXEmbedded ? 1 : 0;
          const thickness = displayDims[aestheticAxis].size ?? 0;
          const aestheticMid =
            (displayDims[aestheticAxis].min ?? 0) +
            (displayDims[aestheticAxis].size ?? 0) / 2;

          // For linear spaces, render as an ellipse spanning the data axis.
          if (space.type === "linear") {
            const cx = isXEmbedded
              ? ((displayDims[0].min ?? 0) + (displayDims[0].max ?? 0)) / 2
              : aestheticMid;
            const cy = isXEmbedded
              ? aestheticMid
              : ((displayDims[1].min ?? 0) + (displayDims[1].max ?? 0)) / 2;
            const rx = isXEmbedded
              ? ((displayDims[0].max ?? 0) - (displayDims[0].min ?? 0)) / 2
              : thickness / 2;
            const ry = isXEmbedded
              ? thickness / 2
              : ((displayDims[1].max ?? 0) - (displayDims[1].min ?? 0)) / 2;
            return [ellipseItem(cx, cy, rx, ry)];
          }

          // Nonlinear — warped line path along the midline.
          const linePath = path(
            [
              [
                isXEmbedded ? (displayDims[0].min ?? 0) : aestheticMid,
                isXEmbedded ? aestheticMid : (displayDims[1].min ?? 0),
              ],
              [
                isXEmbedded ? (displayDims[0].max ?? 0) : aestheticMid,
                isXEmbedded ? aestheticMid : (displayDims[1].max ?? 0),
              ],
            ],
            { subdivision: 1000 }
          );
          const transformed = transformPath(linePath, space);

          return [
            {
              kind: "path",
              d: pathToPixelSVG(transformed, toPixel),
              datum: node.datum,
              role: roleFor(node.datum),
              style: lowerStyle({
                fill: "none",
                stroke: resolvedStroke,
                strokeWidth: thickness + 0.5,
                opacity,
              }),
            },
          ];
        }

        // Both dimensions data — area.
        if (space.type === "linear") {
          const x = displayDims[0].min ?? 0;
          const y = displayDims[1].min ?? 0;
          const width = (displayDims[0].max ?? 0) - x;
          const height = (displayDims[1].max ?? 0) - y;
          const cx = x + width / 2;
          const cy = y + height / 2;
          return [ellipseItem(cx, cy, width / 2, height / 2)];
        }

        const corners = path(
          [
            [displayDims[0].min ?? 0, displayDims[1].min ?? 0],
            [displayDims[0].max ?? 0, displayDims[1].min ?? 0],
            [displayDims[0].max ?? 0, displayDims[1].max ?? 0],
            [displayDims[0].min ?? 0, displayDims[1].max ?? 0],
          ],
          { closed: true, subdivision: 1000 }
        );
        const transformed = transformPath(corners, space);

        return [
          {
            kind: "path",
            d: pathToPixelSVG(transformed, toPixel),
            datum: node.datum,
            role: roleFor(node.datum),
            style: lowerStyle({
              fill: resolvedFill,
              stroke: resolvedStroke,
              strokeWidth: strokeWidth ?? 0,
              opacity,
              fillOpacity,
            }),
          },
        ];
      },
      // The smallest circle enclosing an ellipse is the circle of its larger
      // radius, centered on it.
      // Its outline is the ellipse itself, sampled.
      geometry: ({ intrinsicDims }, _children, node) => {
        const box = boxOfDims(intrinsicDims, node.type);
        const cx = (box.min[0] + box.max[0]) / 2;
        const cy = (box.min[1] + box.max[1]) / 2;
        const rx = (box.max[0] - box.min[0]) / 2;
        const ry = (box.max[1] - box.min[1]) / 2;
        return {
          box,
          enclosingCircle: () => ({ cx, cy, r: Math.max(rx, ry) }),
          outline: (tolerance) => [
            ellipseOutline(cx, cy, rx, ry, tolerance, paint),
          ],
        };
      },
    },
    []
  );
  own.bind(node);
  // PROTOTYPE: a ref across a coordinate space reads this circle at its
  // ink center (`drawnBox` in _ref.tsx).
  if (ink !== undefined) (node as any).inkPoint = true;
  return node;
};

export const ellipse = createMark(Ellipse, MARK_CHANNELS.ellipse, "ellipse");
