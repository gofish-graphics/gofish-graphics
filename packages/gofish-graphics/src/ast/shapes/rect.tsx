// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Overview — /internals/layout/passes
// </gofish-wiki>

import {
  shapeColor,
  resolvePaint,
  type PageBox,
  type PaintValue,
} from "../paint";
import { path, transformPath } from "../../path";
import { GoFishNode, outlineOverhang, type RowShape } from "../_node";
import { GoFishAST } from "../_ast";
import { linear } from "../coordinateTransforms/linear";
import {
  getValue,
  isAesthetic,
  isValue,
  MaybeValue,
  value,
  Value,
} from "../data";
import {
  Dimensions,
  displayDims as displayDimsOf,
  elaborateOwnDims,
  FancyDims,
  FancySize,
  Size,
  Transform,
  centerOf,
  lockAspect,
  positionOf,
} from "../dims";
import { glyphAxis } from "../underlyingSpace";
import { literalBoxExtents } from "../extent";
import {
  at,
  inRow,
  joinColumns,
  orElse,
  valuesInOrder,
  type OverRows,
} from "../columns";
import {
  boxOfDims,
  insetBox,
  outlinePaint,
  roundedBoxOutline,
  type Box,
} from "../geometry";
import { aesthetic, continuous, Domain, posFn, pxOf } from "../domain";
import { computeAesthetic, computeSize } from "../../util";
import {
  UNDEFINED,
  UnderlyingSpace,
  CONTINUOUS,
  magnitude,
  pinnedSpan,
  valueUnits,
} from "../underlyingSpace";
import { interval } from "../../util/interval";
import { createMark } from "../withGoFish";
import * as Pwl from "../solver/pwl";
import {
  isFr,
  isLength,
  lengthIn,
  printLength,
  type Length,
  type LengthValue,
} from "../length";
import { MARK_CHANNELS } from "../markChannels.generated";
import { attachCut } from "../graphicalOperators/cut";
import type { DisplayList } from "gofish-ir";
import type { DrawSwatch } from "../swatch";
import {
  cornerRadii,
  lowerStyle,
  pathToPixelSVG,
  pixelBox,
  ringItem,
  roleFor,
} from "../displayList/lowerHelpers";
import { DEFAULT_TONE } from "../roles";

const DEFAULT_RECT_SIZE = 16;

/* TODO: what should default embedding behavior be when all values are aesthetic? */
export const Rect = ({
  key,
  fill: fillGiven,
  stroke: strokeGiven,
  strokeWidth = 0,
  rx: rxGiven,
  ry: ryGiven,
  opacity = 1,
  aspectRatio,
  inset = 0,
  ...fancyDims
}: {
  key?: string;
  fill?: OverRows<PaintValue | undefined>;
  stroke?: OverRows<PaintValue | undefined>;
  strokeWidth?: number;
  rx?: number;
  ry?: number;
  opacity?: number;
  /** w/h ratio to enforce. w = h * aspectRatio. When both dims are data-driven,
   *  the constraining axis (smaller of the two scaled sizes) is used. */
  aspectRatio?: number;
  /** Pixels drawn in from each side of the space the rect fills: on an axis
   *  where it has no size or span of its own (a bar's width in a `spread` or
   *  a `partition` cell), so neighbors are drawn apart. A side the rect sizes
   *  itself (a bar's data height) is never inset. Paint only: the rect's
   *  box, which layout and refs read, stays the space it was given. A
   *  percent is a percent of that box (#1176 step 6); it and any pixels
   *  added to it are each 0 or more. */
  inset?: number | LengthValue;
} & FancyDims<MaybeValue<number> | LengthValue>) => {
  const fill = orElse(fillGiven, DEFAULT_TONE.accent);
  const stroke = orElse(strokeGiven, fill);
  // A length for its own size (`w: percent(30)`, `w: fr(2)`) is laid out in
  // the room it is given, known only once it is in its tree (#1176 step 6).
  // `embedded` is authored by the resolveEmbedding pass (after underlying-space
  // resolves the axis measure), not inferred here — see _node.resolveEmbedding.
  const own = elaborateOwnDims<MaybeValue<number>>(fancyDims, aspectRatio);
  const { dims, dataSize } = own;
  const { rx, ry } = cornerRadii(rxGiven, ryGiven, 0);
  // An inset is never negative. A percent's box is known only at layout, so
  // it is checked here by its parts: a percent and pixels, each 0 or more.
  if (isLength(inset)) {
    if (isFr(inset))
      throw new Error(
        `rect: inset takes pixels or a percent of the rect's box, not ` +
          `${printLength(inset)}.`
      );
    const { percent: p = 0, px = 0 } = inset as {
      percent?: number;
      px?: number;
    };
    if (!(p >= 0 && px >= 0))
      throw new Error(
        `rect: inset must be a percent and pixels, each 0 or more, got ` +
          `${printLength(inset)}.`
      );
  } else if (!(Number.isFinite(inset) && inset >= 0))
    throw new Error(
      `rect: inset must be a number of pixels, 0 or more, got ${inset}.`
    );
  // Whether the rect fills the space its parent gives it on `axis`: it sets
  // no size and no span there (read after the resolveAliases pass, which
  // writes the axis-name-keyed `dims` onto `dims`).
  const fills = (axis: 0 | 1): boolean =>
    node.fixedSize(axis) === undefined &&
    !(dims[axis].min !== undefined && dims[axis].max !== undefined);
  // How far its `box` is drawn in at each end of each axis: `inset` on an
  // axis it fills, else 0. A percent inset is a percent of the box on that
  // axis (#1176 step 6): `inset: percent(10)` draws a bar at 80% of its band.
  const insets = (box: Box): [number, number] => {
    const on = (axis: 0 | 1) =>
      !fills(axis)
        ? 0
        : typeof inset === "number"
          ? inset
          : Pwl.at(
              lengthIn(inset, () =>
                Pwl.constant(Math.abs(box.max[axis] - box.min[axis]))
              ),
              0
            );
    return [on(0), on(1)];
  };
  // How it paints its outline, read once.
  const paint = outlinePaint({ fill, stroke, strokeWidth });
  const styleWith = (
    fill: PaintValue | undefined,
    stroke: PaintValue | undefined,
    node: GoFishNode,
    pageBox: () => PageBox
  ): DisplayList.Style => {
    const resolvedFill = resolvePaint(fill, node, pageBox);
    return lowerStyle({
      fill: resolvedFill,
      stroke: resolvePaint(stroke, node, pageBox) ?? resolvedFill ?? "black",
      strokeWidth: strokeWidth ?? 0,
      opacity,
    });
  };
  /** Its box where its parent placed it, drawn in by its insets. */
  const drawnBox = (box: Dimensions, transform: Transform | undefined) => {
    const placed = displayDimsOf(box, transform);
    const at: Box = {
      min: [placed[0].min, placed[1].min],
      max: [placed[0].max, placed[1].max],
    };
    const by = insets(at);
    const { box: drawn } = insetBox(at, by);
    return placed.map((d, axis) => {
      if (by[axis] === 0) return d;
      const [min, max] = [drawn.min[axis], drawn.max[axis]];
      return { min, max, center: (min + max) / 2, size: max - min };
    });
  };
  /** The rect it draws on the page, or undefined where the space bends it
   *  into another shape. */
  const drawnRect: RowShape["box"] = (
    box,
    transform,
    space = linear(),
    toPixel
  ) => {
    const [dx, dy] = drawnBox(box, transform);
    const [xEmbedded, yEmbedded] = [box[0].embedded, box[1].embedded];
    const rectOf = (x0: number, x1: number, y0: number, y1: number) => {
      const { x, y, w, h } = pixelBox([x0, y0], [x1, y1], toPixel);
      return [x, y, w, h] as const;
    };
    // Both dimensions aesthetic: a transformed point.
    if (!xEmbedded && !yEmbedded) {
      const [x, y] = space.transform([dx.center, dy.center]);
      const [w, h] = [dx.size, dy.size];
      return rectOf(x - w / 2, x + w / 2, y - h / 2, y + h / 2);
    }
    if (space.type !== "linear") return undefined;
    // Both dimensions data: an area.
    if (xEmbedded && yEmbedded) return rectOf(dx.min, dx.max, dy.min, dy.max);
    // One dimension data: a line as thick as the other.
    const [d, across] = xEmbedded ? [dx, dy] : [dy, dx];
    const along = [d.min, d.min + (d.max - d.min)] as const;
    const from = across.center - across.size / 2;
    const thick = [from, from + across.size] as const;
    return xEmbedded ? rectOf(...along, ...thick) : rectOf(...thick, ...along);
  };
  const node: GoFishNode = new GoFishNode(
    {
      key,
      type: "rect",
      rowShape: {
        shape: "rect",
        rx,
        ry,
        box: drawnRect,
        style: (node, pageBox) =>
          joinColumns(
            (...paints: [PaintValue | undefined, PaintValue | undefined]) =>
              styleWith(...paints, node, pageBox),
            fill,
            stroke
          ),
      },
      args: {
        key,
        fill,
        stroke,
        strokeWidth,
        rx,
        ry,
        opacity,
        dims,
      },
      // The color it lends (a connector's), and the paints the color pass
      // binds to their scales.
      color: (row) => shapeColor(at(fill, row), at(stroke, row)),
      paints: valuesInOrder(fill, stroke),
      strokeOverhang: outlineOverhang(stroke, strokeWidth),
      resolveUnderlyingSpace: (
        _children: Size<UnderlyingSpace>[],
        _childNodes: readonly GoFishAST[],
        _constraints,
        row
      ) => {
        const resolveAxis = (axis: 0 | 1): UnderlyingSpace => {
          const d = dims[axis];
          const dSize = at(dataSize(axis), row);
          // A box placed by its center is a glyph, as a text or an image is.
          const center = at(centerOf(d), row);
          if (center !== undefined) return glyphAxis(center, dSize);
          if (isValue(d.min) && isValue(d.max))
            return pinnedSpan(d.min, d.max, axis, "between a rect's two ends");
          if (!isValue(d.min) && !isValue(dSize)) {
            // Nothing data-driven on this axis. Literal pixel sizes are
            // handled at layout time by computeAesthetic, so contribute
            // nothing to the underlying-space tree.
            return UNDEFINED;
          }
          if (isAesthetic(d.min) && isValue(dSize)) {
            return magnitude(dSize, "none");
          }
          if (!isValue(d.min) && isValue(dSize)) {
            // No data position; data-driven size → a span from the baseline,
            // signed: a negative value extends below it (#773).
            return magnitude(dSize);
          }
          // has position (data-driven), maybe with literal/no size → POSITION.
          const min = isValue(d.min) ? getValue(d.min)! : 0;
          const size = isValue(dSize) ? getValue(dSize)! : 0;
          return CONTINUOUS(
            interval(min, min + size),
            "pinned",
            valueUnits(d.min)
          );
        };

        return [resolveAxis(0), resolveAxis(1)];
      },
      // A literal pixel size is the rect's own (#493): it claims it, so
      // whatever composes it leaves it room.
      resolveExtent: (_ce, _cs, spaces, _children, _constraints, row) =>
        literalBoxExtents(
          spaces,
          [inRow(node.fixedBox(0), row), inRow(node.fixedBox(1), row)],
          aspectRatio
        ),
      layout: (size, scales, _children, _node, _shape, row) => {
        const pos = [posFn(scales?.[0]?.map), posFn(scales?.[1]?.map)];
        // The box's pixel size on one axis.
        const sizeOn = (k: 0 | 1): number => {
          const d = inRow(node.fixedBox(k), row);
          const placed = (v: MaybeValue<number> | undefined) =>
            computeAesthetic(v, pos[k], undefined)!;
          const map = scales?.[k]?.map;
          let s: number | undefined;
          if (isValue(d.min) && isValue(d.max)) {
            // Both ends are values: the box spans [min, max] in data space.
            s = placed(d.max) - placed(d.min);
          } else if (isValue(d.min) && isValue(d.size)) {
            // A data start and size: map both ends, then subtract.
            s =
              placed(value(getValue(d.min)! + getValue(d.size)!)) -
              placed(d.min);
          } else if (isValue(d.size) && map && !node.isGlyph(k)) {
            // A data size with no start: measured from the baseline, data 0,
            // through the map. A glyph's size is in another unit than the
            // map's, so its own σ draws it, below.
            s = pxOf(map, getValue(d.size)!) - pxOf(map, 0);
          } else {
            s = computeSize(d.size, scales?.[k]?.sigma!, size[k]);
          }
          // When parent constraints are unresolved and the size is
          // unspecified, keep a visible default instead of propagating
          // undefined.
          return s === undefined || !Number.isFinite(s) ? DEFAULT_RECT_SIZE : s;
        };
        const [w, h] = lockAspect(
          [sizeOn(0), sizeOn(1)],
          aspectRatio,
          [own.boxIn(0, row), own.boxIn(1, row)],
          (axis) => node.measuredIn(axis)
        );

        const x = positionOf(inRow(dims[0], row), pos[0], w / 2);
        const y = positionOf(inRow(dims[1], row), pos[1], h / 2);

        return {
          intrinsicDims: {
            0: {
              // Store the box canonically: true min + unsigned extent. A
              // negative bar grows downward, so its min is the negative
              // endpoint and its size is the magnitude. Every derivation site
              // (`localAnchorPoint`, `displayDims`, the `dims` getters) then
              // reads a non-negative `size` and never needs `Math.abs`.
              min: Math.min(0, w),
              size: Math.abs(w),
              embedded: dims[0].embedded,
            },
            1: {
              min: Math.min(0, h),
              size: Math.abs(h),
              embedded: dims[1].embedded,
            },
          },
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
          toPageBox,
          intrinsicDims,
          transform,
          coordinateTransform,
          toPixel,
          row,
        },
        _children,
        node
      ): DisplayList.DisplayItem[] => {
        const displayDims = drawnBox(intrinsicDims!, transform);
        const drawnPageBox = toPageBox(() => [
          [displayDims[0].min, displayDims[1].min],
          [displayDims[0].max, displayDims[1].max],
        ]);
        const datum = node.rowDatum(row);
        const style = styleWith(
          at(fill, row),
          at(stroke, row),
          node,
          drawnPageBox
        );
        const flat = drawnRect(
          intrinsicDims!,
          transform,
          coordinateTransform,
          toPixel
        );
        if (flat !== undefined) {
          const [x, y, w, h] = flat;
          const role = roleFor(datum);
          return [{ kind: "rect", x, y, w, h, rx, ry, style, datum, role }];
        }
        const space = coordinateTransform!;
        const isXEmbedded = intrinsicDims![0].embedded;
        const isYEmbedded = intrinsicDims![1].embedded;

        // One dimension data — line.
        if (isXEmbedded !== isYEmbedded) {
          const aestheticAxis = isXEmbedded ? 1 : 0;
          const thickness = displayDims[aestheticAxis].size ?? 0;
          const aestheticMid = displayDims[aestheticAxis].center ?? 0;

          // A line path along the midline.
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
            {}
          );
          const transformed = transformPath(linePath, space, {
            resample: true,
          });
          return [
            {
              kind: "path",
              d: pathToPixelSVG(transformed, toPixel),
              datum,
              role: roleFor(datum),
              style: lowerStyle({
                fill: "none",
                stroke: style.stroke,
                strokeWidth: thickness + 0.5,
                opacity,
              }),
            },
          ];
        }

        // Both dimensions data — area.
        const [x0, x1] = [displayDims[0].min ?? 0, displayDims[0].max ?? 0];
        const [y0, y1] = [displayDims[1].min ?? 0, displayDims[1].max ?? 0];
        return [
          ringItem(
            [
              [x0, y0],
              [x1, y0],
              [x1, y1],
              [x0, y1],
            ],
            space,
            toPixel,
            datum,
            style
          ),
        ];
      },
      // Its outline is what it draws: its box drawn in by its insets, with
      // its corners rounded (see `roundedBoxOutline`), painted as it is
      // drawn: filled unless its fill is "none" or "transparent", and
      // stroked as wide as `strokeWidth`.
      geometry: ({ intrinsicDims }, _children, node) => {
        const box = boxOfDims(intrinsicDims, node.type);
        const { box: drawn } = insetBox(box, insets(box));
        return {
          box,
          outline: (tolerance) => [
            roundedBoxOutline(
              drawn,
              rx,
              ry,
              node.yFrame.direction,
              tolerance,
              paint
            ),
          ],
        };
      },
    },
    []
  );
  own.bind(node);
  node.swatch = {
    draw: squareSwatch,
    style: { fill, stroke, strokeWidth, opacity },
  };
  return node;
};

const baseRect = createMark(Rect, MARK_CHANNELS.rect, "rect", {
  overRows: true,
});

export const rect: typeof baseRect = ((opts: any) =>
  attachCut(baseRect(opts))) as typeof baseRect;

/** The swatch of a mark that fills an area (a bar, a region, a band): a
 *  square. */
export const squareSwatch: DrawSwatch = (options) => rect(options as any);

/**
 * `blank()`'s node: a hidden rect (`GoFishNode.isHidden`). It is a rect in
 * every respect that matters to the pipeline — same dims, same
 * underlying-space resolution, same layout, same datum — so it anchors refs
 * and fuses exactly as a rect does, and, being hidden, paints nothing: it is
 * `rect().hidden()` with blank's own defaults, and `.hidden()` on it has no
 * effect on its own paint: it never paints (`_neverPaints`). That is its own,
 * not its subtree's or its labels': a label on a blank shows unless the
 * blank is `.hidden()` (`GoFishNode.visibility`). Like any hidden mark it keeps
 * its shape, so under a compositor (`intersect`, `cut`, …) a blank operand
 * gives its box. `blank()` accepts no paint-only options (stroke, corner
 * radius); its `fill` only seeds the color scale.
 *
 * This is what keeps an anchor tier free: the blank-fusion rewrite
 * (`.mark(line(opts))` ⇒ `.mark(blank(anchor)).layer(line(opts))`, see
 * `marks/chart.ts`) synthesizes one anchor per row, and the bake stops at a
 * hidden node no compositor reads, so a 26k-row chart pays for no invisible
 * `<rect>`s in the DOM and no entries in the interaction hit-test map.
 */
export const Blank = (opts: Parameters<typeof Rect>[0]): GoFishNode => {
  const node = Rect(opts);
  node.type = "blank";
  // Never painting is what a blank is, not a setting on it, so it is built
  // in (`_neverPaints`) rather than set through `.hidden()`: a later
  // `.hidden(false)`, `.hidden(true)` or `.hidden(fn)` changes nothing.
  node._neverPaints = true;
  return node;
};

/** The `blank` mark factory — `marks/chart.ts`'s `blank()` is the typed,
 *  documented front for this. Its channels are the ones `blank()` takes: a
 *  data-driven `w`/`h`, and a `fill` that still seeds the unit color scale.
 *  IR type `blank`. */
export const baseBlank = createMark(Blank, MARK_CHANNELS.blank, "blank", {
  overRows: true,
});
