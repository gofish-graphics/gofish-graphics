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
/* TODO: what should default embedding behavior be when all values are aesthetic? */
export const Ellipse = ({
  fill = DEFAULT_TONE.accent,
  stroke = fill,
  strokeWidth = 0,
  opacity = 1,
  fillOpacity,
  aspectRatio,
  ...fancyDims
}: {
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
  // PROTOTYPE (proposals/point-nodes): see `point` in resolveEmbedding.
  const isPoint = (axis: 0 | 1) =>
    (dims[axis] as { point?: boolean }).point === true;
  const pointBox = (axis: 0 | 1) =>
    isPoint(axis) ? { ...node.fixedBox(axis), size: 0 } : node.fixedBox(axis);
  let ink: [number, number] = [0, 0];
  // How it paints its outline, read once.
  const paint = outlinePaint({ fill, stroke, strokeWidth });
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
      // PROTOTYPE: a point in a coordinate space (`point`, set by
      // resolveEmbedding) claims nothing there.
      resolveExtent: (_ce, _cs, spaces) =>
        isPoint(0) || isPoint(1)
          ? literalBoxExtents(spaces, [pointBox(0), pointBox(1)], undefined)
          : literalBoxExtents(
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

        if (aspectRatio !== undefined && aspectRatio > 0) {
          const wIsData = isValue(dims[0].size);
          const hIsData = isValue(dims[1].size);

          if (wIsData && !hIsData) {
            h = w / aspectRatio;
          } else if (hIsData && !wIsData) {
            w = h * aspectRatio;
          } else if (wIsData && hIsData) {
            // PROTOTYPE: both sizes are data, so the ratio holds in data
            // units already (`r` sets both). Each axis maps its own size;
            // a shared unit shares σ, so the shape is round where the axes
            // are alike and bent where the space bends it. Comparing w and
            // h here would compare two units (radians and pixels in polar).
          } else {
            const containedW = Math.min(w, h * aspectRatio);
            w = containedW;
            h = containedW / aspectRatio;
          }
        }

        // PROTOTYPE: a point keeps its pixel size as ink and is size 0 in
        // the space.
        ink = [w, h];
        if (isPoint(0)) w = 0;
        if (isPoint(1)) h = 0;
        const px0 = positionOf(dims[0], posFn(scales[0]?.map), w / 2);
        const py0 = positionOf(dims[1], posFn(scales[1]?.map), h / 2);
        return {
          intrinsicDims: [
            { min: 0, size: w, embedded: dims[0].embedded },
            { min: 0, size: h, embedded: dims[1].embedded },
          ],
          transform: {
            translate: [px0, py0],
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

        // Both dimensions aesthetic — transformed point.
        if (!isXEmbedded && !isYEmbedded) {
          const center: [number, number] = [
            (displayDims[0].min ?? 0) + (displayDims[0].size ?? 0) / 2,
            (displayDims[1].min ?? 0) + (displayDims[1].size ?? 0) / 2,
          ];
          const [transformedX, transformedY] = space.transform(center);
          const width = isPoint(0) ? ink[0] : (displayDims[0].size ?? 0);
          const height = isPoint(1) ? ink[1] : (displayDims[1].size ?? 0);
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

        // PROTOTYPE: an embedded ellipse is the ellipse in the space's
        // coordinates, bent through the map (a rect's corners map to a
        // wedge; an ellipse's outline maps to a bent oval).
        const e0 = displayDims[0].min ?? 0;
        const e1 = displayDims[1].min ?? 0;
        const erx = ((displayDims[0].max ?? 0) - e0) / 2;
        const ery = ((displayDims[1].max ?? 0) - e1) / 2;
        const outline: [number, number][] = [];
        for (let i = 0; i < 360; i++) {
          const t = (i / 360) * 2 * Math.PI;
          outline.push([
            e0 + erx + erx * Math.cos(t),
            e1 + ery + ery * Math.sin(t),
          ]);
        }
        const transformed = transformPath(
          path(outline, { closed: true, subdivision: 4 }),
          space
        );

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
  return node;
};

export const ellipse = createMark(Ellipse, MARK_CHANNELS.ellipse, "ellipse");
