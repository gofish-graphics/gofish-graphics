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
  lockAspect,
  positionOf,
  Transform,
} from "../dims";
import { aesthetic, continuous, posFn } from "../domain";
import {
  UnderlyingSpace,
  glyphAxis,
  pointOrMagnitude,
} from "../underlyingSpace";
import { at, inRow, valuesInOrder, type OverRows } from "../columns";
import { createMark } from "../withGoFish";
import { MARK_CHANNELS } from "../markChannels.generated";
import { boxOfDims, ellipseOutline, outlinePaint } from "../geometry";
import { around } from "../../families/placement";
import { literalBoxExtents } from "../extent";
import { type LengthValue } from "../length";
import type { DisplayList } from "gofish-ir";
import type { DrawSwatch } from "../swatch";
import {
  lowerStyle,
  pathToPixelSVG,
  roleFor,
} from "../displayList/lowerHelpers";
import { DEFAULT_TONE } from "../roles";
/** How many points an ellipse bent by its space is sampled at. */
const OUTLINE_SAMPLES = 360;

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
  fill?: OverRows<PaintValue>;
  stroke?: OverRows<PaintValue>;
  strokeWidth?: number;
  opacity?: OverRows<number>;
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
  const node: GoFishNode = new GoFishNode(
    {
      type: "ellipse",
      // A dot is labeled around itself.
      labelPlacement: around(),
      // Expose `dims` so resolveAliases / resolveEmbedding can author it in place
      // (same array the closures below capture). See rect.tsx / _node passes.
      args: { dims },
      color: (row) => shapeColor(at(fill, row), at(stroke, row)),
      paints: valuesInOrder(fill, stroke),
      strokeOverhang: outlineOverhang(stroke, strokeWidth),
      resolveUnderlyingSpace: (
        _children: Size<UnderlyingSpace>[],
        _childNodes: readonly GoFishAST[],
        _constraints,
        row
      ) => {
        // A box placed by its center is a glyph, as a text or an image is.
        const axisSpace = (axis: 0 | 1) => {
          const center = at(centerOf(dims[axis]), row);
          const size = at(dataSize(axis), row);
          return center !== undefined
            ? glyphAxis(center, size)
            : pointOrMagnitude(dims[axis].min, size);
        };
        return [axisSpace(0), axisSpace(1)];
      },
      // A literal pixel size is the ellipse's own (#493), as a rect's is.
      resolveExtent: (_ce, _cs, spaces, _children, _constraints, row) =>
        literalBoxExtents(
          spaces,
          [inRow(node.fixedBox(0), row), inRow(node.fixedBox(1), row)],
          aspectRatio
        ),
      layout: (size, scales, _children, _node, _shape, row) => {
        const [wSize, hSize] = [
          at(node.fixedSize(0), row),
          at(node.fixedSize(1), row),
        ];
        const [w, h] = lockAspect(
          [
            isValue(wSize)
              ? getValue(wSize)! * scales[0]?.sigma!
              : (wSize ?? size[0]),
            isValue(hSize)
              ? getValue(hSize)! * scales[1]?.sigma!
              : (hSize ?? size[1]),
          ],
          aspectRatio,
          [dims[0], dims[1]],
          (axis) => node.measuredIn(axis)
        );

        const x = positionOf(inRow(dims[0], row), posFn(scales[0]?.map), w / 2);
        const y = positionOf(inRow(dims[1], row), posFn(scales[1]?.map), h / 2);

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
        {
          pageBox,
          intrinsicDims,
          transform,
          coordinateTransform,
          toPixel,
          row,
        },
        _children,
        node
      ): DisplayList.DisplayItem[] => {
        const space = coordinateTransform ?? linear();

        // Ellipse draws by its own `dims`' flag (`resolveEmbedding`), which
        // its laid-out box records too; connect's `embed()` sets only the box.
        const isXEmbedded = dims[0].embedded;
        const isYEmbedded = dims[1].embedded;

        const displayDims = displayDimsOf(intrinsicDims, transform);

        const datum = node.rowDatum(row);
        const rowOpacity = at(opacity, row);
        const resolvedFill = resolvePaint(at(fill, row), node, pageBox);
        const resolvedStroke =
          resolvePaint(at(stroke, row), node, pageBox) ??
          resolvedFill ??
          "black";

        const elementStyle = lowerStyle({
          fill: resolvedFill,
          stroke: resolvedStroke,
          strokeWidth: strokeWidth ?? 0,
          opacity: rowOpacity,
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
            datum,
            role: roleFor(datum),
          };
        };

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
              datum,
              role: roleFor(datum),
              style: lowerStyle({
                fill: "none",
                stroke: resolvedStroke,
                strokeWidth: thickness + 0.5,
                opacity: rowOpacity,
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

        // An ellipse in the space's coordinates, its outline bent through
        // the map (its box's corners would map to a wedge).
        const [cx, cy] = [0, 1].map(
          (k) => ((displayDims[k].min ?? 0) + (displayDims[k].max ?? 0)) / 2
        );
        const [rx, ry] = [0, 1].map(
          (k) => ((displayDims[k].max ?? 0) - (displayDims[k].min ?? 0)) / 2
        );
        const outline: [number, number][] = [];
        for (let i = 0; i < OUTLINE_SAMPLES; i++) {
          const t = (i / OUTLINE_SAMPLES) * 2 * Math.PI;
          outline.push([cx + rx * Math.cos(t), cy + ry * Math.sin(t)]);
        }
        const transformed = transformPath(
          path(outline, { closed: true, subdivision: 4 }),
          space
        );

        return [
          {
            kind: "path",
            d: pathToPixelSVG(transformed, toPixel),
            datum,
            role: roleFor(datum),
            style: lowerStyle({
              fill: resolvedFill,
              stroke: resolvedStroke,
              strokeWidth: strokeWidth ?? 0,
              opacity: rowOpacity,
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
  node.swatch = {
    draw: circleSwatch,
    style: { fill, stroke, strokeWidth, opacity, fillOpacity },
  };
  return node;
};

export const ellipse = createMark(Ellipse, MARK_CHANNELS.ellipse, "ellipse", {
  overRows: true,
});

/** A dot's swatch: a circle. */
const circleSwatch: DrawSwatch = (options) => ellipse(options as any);
