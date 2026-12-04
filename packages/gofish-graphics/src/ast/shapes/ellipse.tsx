import { color6, resolveColorChannel } from "../../color";
import { path, transformPath } from "../../path";
import { bandRegion, boxRegion } from "../../bandRegion";
import { GoFishNode, outlineOverhang } from "../_node";
import { GoFishAST } from "../_ast";
import { linear } from "../coordinateTransforms/linear";
import { pinnedAt, placedExtents, rigidPlacement } from "../rigid";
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
  CONTINUOUS,
  UnderlyingSpace,
  glyphAxis,
  pointOrMagnitude,
  valueUnits,
} from "../underlyingSpace";
import { interval } from "../../util/interval";
import { createMark } from "../withGoFish";
import { MARK_CHANNELS } from "../markChannels.generated";
import { boxOfDims, ellipseOutline, outlinePaint } from "../geometry";
import { around } from "../../families/placement";
import { literalBoxExtents } from "../extent";
import { type LengthValue } from "../length";
import type { DisplayList } from "gofish-ir";
import {
  lowerStyle,
  regionToPixelSVG,
  roleFor,
} from "../displayList/lowerHelpers";
/* TODO: what should default embedding behavior be when all values are aesthetic? */
export const Ellipse = ({
  fill = color6[0],
  stroke = fill,
  strokeWidth = 0,
  opacity = 1,
  fillOpacity,
  aspectRatio,
  ...fancyDims
}: {
  fill?: MaybeValue<string>;
  stroke?: MaybeValue<string>;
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
  // The box it draws in, laid out in `size` with `sigma` pixels per data
  // unit on each axis: its pixel size, its data size at σ, or the room.
  const boxIn = (
    size: Size,
    sigma: Size<number | undefined>
  ): [number, number] => {
    const [wSize, hSize] = [node.fixedSize(0), node.fixedSize(1)];
    let w = isValue(wSize) ? getValue(wSize)! * sigma[0]! : (wSize ?? size[0]);
    let h = isValue(hSize) ? getValue(hSize)! * sigma[1]! : (hSize ?? size[1]);

    if (aspectRatio !== undefined && aspectRatio > 0) {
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

    return [w, h];
  };
  const node: GoFishNode = new GoFishNode(
    {
      type: "ellipse",
      // A dot is labeled around itself.
      labelPlacement: around(),
      // Expose `dims` so resolveAliases / resolveEmbedding can author it in place
      // (same array the closures below capture). See rect.tsx / _node passes.
      args: { dims },
      // Used to seed the unit color scale. Prefer whichever channel is data-driven.
      color: isValue(fill) ? fill : stroke,
      strokeOverhang: outlineOverhang(stroke, strokeWidth),
      resolveUnderlyingSpace: (
        _children: Size<UnderlyingSpace>[],
        _childNodes: readonly GoFishAST[]
      ) => {
        // A box placed by its center is a glyph, as a text or an image is.
        const axisSpace = (axis: 0 | 1) => {
          const center = centerOf(dims[axis]);
          if (center !== undefined) return glyphAxis(center, dataSize(axis));
          // A data position and a data size span an interval, as a rect's
          // do (#1417): the box it is drawn in, not the point at its corner.
          const min = dims[axis].min;
          const size = dataSize(axis);
          if (isValue(min) && isValue(size)) {
            const lo = getValue(min)!;
            return CONTINUOUS(
              interval(lo, lo + getValue(size)!),
              "pinned",
              valueUnits(min)
            );
          }
          return pointOrMagnitude(min, size);
        };
        return [axisSpace(0), axisSpace(1)];
      },
      // PROTOTYPE (#967): its circle in a box, before layout: the circle of
      // its larger radius (as `geometry` reports), its box a pixel size (a
      // constant), a data size at σ (σ times the value), or the room it
      // is handed. A glyph is sized at a σ of its own, which only its
      // layout knows, and a data size with no σ has none: a trial says.
      circleIn: (room, sigma) => {
        if (node.isGlyph(0) || node.isGlyph(1)) return undefined;
        const [w, h] = boxIn(room, [sigma, sigma]);
        return Number.isFinite(w) && Number.isFinite(h)
          ? Math.max(w, h) / 2 + node.strokeOverhang
          : undefined;
      },
      // A literal pixel size is the ellipse's own (#493), as a rect's is.
      resolveExtent: (_ce, _cs, spaces) =>
        literalBoxExtents(
          spaces,
          [node.fixedBox(0), node.fixedBox(1)],
          aspectRatio
        ),
      layout: (size, scales, children) => {
        const [w, h] = boxIn(size, [scales[0]?.sigma, scales[1]?.sigma]);
        const x = positionOf(dims[0], posFn(scales[0]?.map), w / 2);
        const y = positionOf(dims[1], posFn(scales[1]?.map), h / 2);

        return {
          intrinsicDims: [
            {
              min: 0,
              size: w,
            },
            {
              min: 0,
              size: h,
            },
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
        { intrinsicDims, transform, coordinateTransform, toPixel },
        _children,
        node
      ): DisplayList.DisplayItem[] => {
        const space = coordinateTransform ?? linear();

        // Ellipse reads embedding from the closure `dims` (elaborateDims), not
        // from intrinsicDims (whose entries carry no `embedded` flag here).
        const isXEmbedded = dims[0].embedded;
        const isYEmbedded = dims[1].embedded;

        const displayDims = displayDimsOf(intrinsicDims, transform);

        const unitScale = node.getRenderSession().scaleContext?.unit;
        const resolvedFill = resolveColorChannel(fill, unitScale);
        const resolvedStroke =
          resolveColorChannel(stroke, unitScale) ?? resolvedFill ?? "black";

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

        // Both dimensions aesthetic — drawn rigid, with its pinned point
        // on that point's image (`rigid.ts`).
        if (!isXEmbedded && !isYEmbedded) {
          const [dx, dy] = rigidPlacement(
            node,
            space,
            placedExtents(intrinsicDims, transform)
          ).shift;
          const transformedX = displayDims[0].center + dx;
          const transformedY = displayDims[1].center + dy;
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

          // Nonlinear: a filled band whose half thickness at each point of
          // its midline is the ellipse's (`bandRegion`, as rect.tsx draws).
          // Its midline runs at the point pinned across it (`rigid.ts`).
          const pinned = pinnedAt(
            node,
            aestheticAxis,
            space,
            placedExtents(intrinsicDims, transform)[aestheticAxis]
          );
          const ends = [displayDims[0], displayDims[1]].map((d, axis) =>
            axis === aestheticAxis ? [pinned, pinned] : [d.min ?? 0, d.max ?? 0]
          );
          const band = bandRegion(
            space,
            [ends[0][0], ends[1][0]],
            [ends[0][1], ends[1][1]],
            (u) =>
              (thickness / 2) * Math.sqrt(Math.max(0, 1 - (2 * u - 1) ** 2)),
            aestheticMid - pinned
          );
          return regionItems(regionToPixelSVG(band, toPixel));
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

        // Nonlinear: the box's loops (`boxRegion`), each edge a straight
        // line of the space, sampled evenly and drawn through it.
        const loops = boxRegion(
          space,
          [displayDims[0].min ?? 0, displayDims[1].min ?? 0],
          [displayDims[0].max ?? 0, displayDims[1].max ?? 0]
        ).map((corners) =>
          transformPath(path(corners, { subdivision: 1000 }), space)
        );
        return regionItems(regionToPixelSVG(loops, toPixel));

        /** The path item a region draws, or none for an empty region. */
        function regionItems(d: string): DisplayList.DisplayItem[] {
          if (d === "") return [];
          return [
            {
              kind: "path",
              d,
              datum: node.datum,
              role: roleFor(node.datum),
              style: elementStyle,
            },
          ];
        }
      },
      // The smallest circle enclosing an ellipse is the circle of its larger
      // radius, centered on it, past which its stroke reaches (PROTOTYPE,
      // #967: a circle is around the ink, as an `enclose`'s is).
      // Its outline is the ellipse itself, sampled.
      geometry: ({ intrinsicDims }, _children, node) => {
        const box = boxOfDims(intrinsicDims, node.type);
        const cx = (box.min[0] + box.max[0]) / 2;
        const cy = (box.min[1] + box.max[1]) / 2;
        const rx = (box.max[0] - box.min[0]) / 2;
        const ry = (box.max[1] - box.min[1]) / 2;
        return {
          box,
          enclosingCircle: () => ({
            cx,
            cy,
            r: Math.max(rx, ry) + node.strokeOverhang,
          }),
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
