import { colorOf, resolvePaint, type PaintValue } from "../paint";
import { posFn } from "../domain";
import type { Size } from "../dims";
import { GoFishNode, outlineOverhang } from "../_node";
import { orientDims } from "../axisDirection";
import { getValue, isValue, MaybeValue, type DatumValueImpl } from "../data";
import {
  displayDims,
  displayTranslate,
  elaborateDims,
  type Interval,
  deferAxisDims,
  FancyDims,
  positionOf,
  Transform,
} from "../dims";
import { glyphAxis } from "../underlyingSpace";
import { boxExtent, literalStart } from "../extent";
import { boxOfDims } from "../geometry";
import { turnedBox, turnedCorners, turnPoint } from "../geometry/plane";
import type { BoundingBox } from "../../util/bbox";
import type { FontSpec } from "../../families/font";
import {
  isFontSpec,
  rejectRemovedFontOptions,
  type ResolvedFont,
} from "../font";
import { frWeight, isLength } from "../length";
import { checkWrap, type Wrap } from "../choice/wrap";
import { layer } from "../graphicalOperators/layer";
import { createMark } from "../withGoFish";
import { MARK_CHANNELS } from "../markChannels.generated";
import type { DisplayList } from "gofish-ir";
import {
  lowerStyle,
  placedShift,
  rectItemFromBox,
  roleFor,
} from "../displayList/lowerHelpers";
import { DEFAULT_STYLE, DEFAULT_TONE } from "../roles";
type TextDimensions = {
  width: number;
  height: number;
  ascent: number;
  descent: number;
};

let _measureCtx: CanvasRenderingContext2D | null | undefined;

const getMeasureContext = (): CanvasRenderingContext2D | null => {
  if (_measureCtx !== undefined) return _measureCtx;
  if (typeof document === "undefined") {
    _measureCtx = null;
    return _measureCtx;
  }
  const canvas = document.createElement("canvas");
  _measureCtx = canvas.getContext("2d");
  return _measureCtx ?? null;
};

export const estimateTextDimensions = (
  text: string,
  font: ResolvedFont
): TextDimensions => {
  const {
    size: fontSize,
    family: fontFamily,
    style: fontStyle,
    weight: fontWeight,
  } = font;
  const ctx = getMeasureContext();
  if (ctx) {
    // Measure using the same font-family/style/weight that the <text> element
    // will use (CSS shorthand order: style weight size family).
    ctx.font = `${fontStyle ? `${fontStyle} ` : ""}${
      fontWeight !== undefined ? `${fontWeight} ` : ""
    }${fontSize}px ${fontFamily}`;
    const metrics = ctx.measureText(text);
    const width = metrics.width;
    // Prefer font-level metrics for stable line height across strings.
    // actualBoundingBox* is glyph-dependent (e.g. descenders), which makes stacking look uneven.
    const ascent =
      (metrics as any).fontBoundingBoxAscent ??
      (metrics as any).actualBoundingBoxAscent ??
      fontSize * 0.8;
    const descent = -(
      (metrics as any).fontBoundingBoxDescent ??
      (metrics as any).actualBoundingBoxDescent ??
      fontSize * 0.2
    );
    const height = ascent - descent;
    return { width, height, ascent, descent };
  }

  // Non-DOM/SSR fallback: approximate based on font size.
  const avgCharWidth = fontSize * 0.6;
  const width = text.length * avgCharWidth;
  const ascent = fontSize * 0.8;
  const descent = -fontSize * 0.2;
  const height = ascent - descent;
  return { width, height, ascent, descent };
};

/** The size of `lines` set one under the other. */
export const estimateLines = (
  lines: readonly string[],
  font: ResolvedFont
): TextDimensions & { line: number; widths: number[] } => {
  const each = lines.map((line) => estimateTextDimensions(line, font));
  const { height: line, ascent, descent } = each[0];
  return {
    width: Math.max(...each.map((d) => d.width)),
    height: line * lines.length,
    ascent,
    descent: descent - line * (lines.length - 1),
    line,
    widths: each.map((d) => d.width),
  };
};

/** The most sizes {@link largestSize} tries. */
const MOST_SIZES = 20;

/**
 * The largest size at which a text fits, to within a thousandth, and never one
 * at which it does not. `growth(size)` is how many times larger it could be if
 * its measurements grew with its size, so it fits where that is 1 or more.
 *
 * They do not quite grow like that: a system font sets large type tighter than
 * small, and a font's height is a whole number of pixels. So the size `growth`
 * points at is measured in turn, between the largest known to fit and the
 * smallest known not to. A size that fills its room may still be able to grow,
 * up to the next whole pixel, so the search ends only at a size that does not
 * fit.
 *
 * The `growth` given back is what is left at the size found, above 1 where a
 * step in the measurements stops it.
 */
export function largestSize(growth: (size: number) => number): {
  size: number;
  growth: number;
} {
  let fits = { size: 0, growth: 1 };
  let over = Infinity;
  let size = 16;
  /** How much larger to try where `growth` points no further. */
  let step = 0.001;
  for (let i = 0; i < MOST_SIZES; i++) {
    const left = growth(size);
    if (left === 0 || left === Infinity) return { size: left, growth: 1 };
    // Rounding is not an overflow.
    if (left >= 1 - 1e-9) fits = { size, growth: left };
    else over = size;
    if (over <= 1.0011 * fits.size) break;
    const next = size * left;
    if (over === Infinity) {
      size = Math.max(next, size * (1 + step));
      if (size > next) step *= 8;
    } else if (i < 5 && next > 1.001 * fits.size && next < over) size = next;
    // Halving always gets there.
    else size = (fits.size + over) / 2;
  }
  return fits;
}

/** How many times larger a thing of `needs` could be in `room`. An axis with no
 *  room given has no limit. */
const growthIn = (room: Size, needs: readonly number[]): number =>
  Math.min(
    ...needs.map((need, i) =>
      Number.isFinite(room[i]) ? room[i] / need : Infinity
    )
  );

type TextLayout = {
  font: ResolvedFont;
  dims: ReturnType<typeof estimateLines>;
  bbox: { minX: number; minY: number; maxX: number; maxY: number };
  anchor: { x: number; y: number };
};

const resolveTextLayout = (
  lines: readonly string[],
  font: ResolvedFont,
  textAnchor: "start" | "middle" | "end",
  dominantBaseline: "auto" | "central" | "hanging" | "mathematical"
): TextLayout => {
  const dims = estimateLines(lines, font);
  // Pixel (y-down) box about the baseline: the glyphs rise `ascent` above it
  // (negative y) and hang `-descent` below it.
  const bbox = {
    minX: 0,
    minY: -dims.ascent,
    maxX: dims.width,
    maxY: -dims.descent,
  };

  const anchorX =
    textAnchor === "middle"
      ? dims.width / 2
      : textAnchor === "end"
        ? dims.width
        : 0;

  let anchorY = 0;
  if (dominantBaseline === "central") {
    anchorY = (bbox.minY + bbox.maxY) / 2;
  } else if (dominantBaseline === "hanging") {
    anchorY = bbox.minY;
  } else if (dominantBaseline === "mathematical") {
    anchorY = -dims.ascent * 0.5;
  }

  return { font, dims, bbox, anchor: { x: anchorX, y: anchorY } };
};

export const Text = (
  props: {
    key?: string;
    text: MaybeValue<string | number>;
    fill?: PaintValue;
    stroke?: PaintValue;
    strokeWidth?: number;
    /** The font: a value of a unit (`TextStyle("title")`), a value read from
     *  a column, whose unit's `font` range maps it, or a literal font
     *  (`{ size: 14 }`), filled in field by field from `TextStyle("body")`.
     *  Resolved in the scopes around the text when it is measured
     *  (`GoFishNode.font`). */
    font?: FontSpec | MaybeValue<unknown>;
    debugBoundingBox?: boolean;
    /** Rotation in degrees, clockwise on screen, about the text anchor (SVG's
     *  `rotate`). `rotate: -90` yields a conventional y-axis title — it reads
     *  bottom-to-top with glyph tops facing left. */
    rotate?: number;
    /** Which end of the (pre-rotation) text is its x origin — the x of the
     *  point `rotate` pivots about, and the x an `align`/`position`
     *  constraint's `"baseline"` anchor pins (see `_node.ts`'s `_pinAnchor`).
     *  (In y the origin is the box's start edge, as for a rect.) Defaults to
     *  `"start"` (the first character), matching ordinary left-to-right text
     *  flow; `"end"` pivots at the last character instead — used for an
     *  obliquely-rotated label that should hang from its end rather than its
     *  start (see `axes/elaborate.tsx`'s hanging-point rule for rotated axis
     *  labels). */
    textAnchor?: "start" | "middle" | "end";
    /** Break the text onto more rows, between words (`choice/wrap.ts`). */
    wrap?: Wrap;
  } & FancyDims<MaybeValue<number>>,
  /** Whether it is set in a box of its width ({@link textMark}). It is then as
   *  wide as the box, with its rows at the start, the middle or the end of it,
   *  by `textAnchor`. */
  inBox = false
) => {
  rejectRemovedFontOptions(props, "text");
  const {
    key,
    text: textContent,
    fill = DEFAULT_TONE.ink,
    stroke,
    strokeWidth = 0,
    font,
    debugBoundingBox = false,
    rotate = 0,
    textAnchor = "start",
    wrap: wrapOption,
    ...fancyDims
  } = props;
  const wrap = checkWrap(wrapOption, "text");
  // A text is placed, never bent, so its laid-out box embeds neither axis.
  const dims = elaborateDims(fancyDims);

  const dominantBaseline = "auto";

  const finalText = (): string => {
    const t = isValue(textContent) ? getValue(textContent) : textContent;
    return t == null ? "" : String(t);
  };
  // The glyphs' box about the text's origin, in pixels, measured once (the
  // claim walk and layout read the same box): in x about the `textAnchor`
  // point, in y from the box's start edge. When rotated, its footprint is
  // the rotated box.
  type Measured = { layout: TextLayout; rel: BoundingBox };
  let measured: Measured | undefined;
  /** What it draws, a string for each row: one, unless it wraps. */
  let lines: readonly string[] = [finalText()];
  // A size of `fr(k)` is the largest at which the text fits its box, k times
  // it for a k that is not 1. It is known once the text is given its box.
  const share = fontShare(font);
  const unsizedFont = () =>
    node.font(withoutSize(font as FontSpec), DEFAULT_STYLE.body, "text: font");
  const fontAt = (size: number): ResolvedFont => ({ ...unsizedFont(), size });
  const measure = (): Measured =>
    (measured ??= measureIn(
      share === undefined
        ? node.font(font, DEFAULT_STYLE.body, "text: font")
        : fontAt(share * node.textScale!)
    ));
  const measureIn = (font: ResolvedFont): Measured => {
    const layout = resolveTextLayout(lines, font, textAnchor, dominantBaseline);
    const relRaw: BoundingBox = {
      minX: layout.bbox.minX - layout.anchor.x,
      maxX: layout.bbox.maxX - layout.anchor.x,
      minY: layout.bbox.minY - layout.anchor.y,
      maxY: layout.bbox.maxY - layout.anchor.y,
    };
    return { layout, rel: rotate ? turnedBox(relRaw, rotate) : relRaw };
  };

  /** How much of a box of `room` pixels is left on each side of rows this
   *  wide. */
  const besideIn = (room: number, width: number) => {
    const rest = inBox && Number.isFinite(room) ? Math.max(0, room - width) : 0;
    const left = { start: 0, middle: rest / 2, end: rest }[textAnchor];
    return { left, right: rest - left };
  };

  const node = new GoFishNode(
    {
      key,
      type: "text",
      args: {
        key,
        text: textContent,
        fill,
        stroke,
        strokeWidth,
        font,
        textAnchor,
        debugBoundingBox,
        rotate,
        dims,
      },
      // The color that stands for it: its fill, the glyphs' color.
      color: colorOf(fill),
      paints: [fill, stroke],
      strokeOverhang: outlineOverhang(stroke ?? "none", strokeWidth),
      resolveUnderlyingSpace: () => {
        const xPos = dims[0].center ?? dims[0].min;
        const yPos = dims[1].center ?? dims[1].min;

        return [glyphAxis(xPos, dims[0].size), glyphAxis(yPos, dims[1].size)];
      },
      // A text has a size of its own, measured here, when the claims are
      // resolved, so whatever composes it leaves it room (#493). It reaches
      // from its origin (in x its anchor point, in y its box's start edge),
      // or about its box's middle when placed by its center, as in `layout`.
      resolveExtent: (_ce, _cs, spaces) => {
        // It takes the room it is given.
        if (share !== undefined) return [undefined, undefined];
        const { minX, maxX, minY, maxY } = measure().rel;
        const height = maxY - minY;
        // Where the origin sits, by the rule `layout` places it by
        // (`positionOf`): a center is the box's middle, `(min + max) / 2`
        // past the origin.
        const xAt = literalStart(
          dims[0].center,
          dims[0].min,
          (minX + maxX) / 2
        );
        const yStart = literalStart(dims[1].center, dims[1].min, height / 2);
        return [
          boxExtent(spaces[0], -(xAt + minX), xAt + maxX),
          boxExtent(spaces[1], -yStart, yStart + height),
        ];
      },
      layout: (size, scales, children, node) => {
        // Anchor-relative pixel bbox. When the text is rotated, its layout
        // footprint is the rotated box (e.g. rotate:-90 turns a wide label
        // into a tall strip left of the anchor — a y-title gutter), so we
        // measure the axis-aligned extent of the rotated corners. rotate:0 is
        // the identity here, but we skip the matrix so unrotated text is
        // bit-for-bit unchanged.
        if (share !== undefined) {
          const { size: found } = largestSize((at) => {
            const { rel } = measureIn(fontAt(at));
            return growthIn(size, [rel.maxX - rel.minX, rel.maxY - rel.minY]);
          });
          // With no room on either axis nothing says how large it is.
          node.textScale = Number.isFinite(found) ? found : unsizedFont().size;
          measured = undefined;
        }
        const { layout, rel } = measure();
        const { minY, maxY } = rel;
        const { left, right } = besideIn(size[0], rel.maxX - rel.minX);
        const [minX, maxX] = [rel.minX - left, rel.maxX + right];
        // A text is a box, placed exactly like a rect of the same size: its
        // origin (local 0, the point parents seat it by and the `baseline`
        // anchor) is the box's START edge in its own axis order — the top in
        // a frame that reads top-down, the bottom in one whose y grows upward
        // — and `y`/`cy` place that box as they place a rect's. The glyphs'
        // anchor (the baseline point `textAnchor` and `rotate` refer to) sits
        // inside the box, `glyphDy` screen pixels down from the origin (up,
        // when negative). In x the origin
        // is the `textAnchor` point, which for the default `"start"` is again
        // the box's start edge.
        const height = maxY - minY;

        // A center places the middle of the box, as for a rect. The box
        // spans `[min, max]` about the origin, so its middle is
        // `(min + max) / 2` past it: in x half the width for the default
        // `"start"` anchor, 0 for `"middle"`; in y half the height.
        const positionX = positionOf(
          dims[0],
          posFn(scales?.[0]?.map),
          (minX + maxX) / 2
        );
        const positionY = positionOf(
          dims[1],
          posFn(scales?.[1]?.map),
          height / 2
        );

        const box: [Interval, Interval] = [
          {
            min: minX,
            size: maxX - minX,
            embedded: false,
          },
          {
            min: 0,
            size: height,
            embedded: false,
          },
        ];
        // The glyph anchor in screen pixels below the origin: the box's top
        // in pixels, less the glyphs' top.
        const glyphDy = orientDims(box, node.yFrame.direction)[1].min! - minY;
        return {
          intrinsicDims: box,
          transform: {
            translate: [positionX, positionY],
          },
          renderData: { layout, glyphDy, left },
        };
      },
      // IR lowering. The glyph anchor is the origin mapped through `toPixel`
      // and moved `glyphDy` down the screen; the rotation is SVG's,
      // clockwise on screen. Inside a coordinate space a text is placed,
      // as a rect of its size with no embedded axis is: its box's center
      // goes through the transform, and the box moves with it, upright and
      // unscaled (`placedShift`). A point of the space is drawn about its
      // center, not its anchor (`GoFishNode.drawnDims`), so the anchor moves
      // with the corner of its box.
      lower: (
        {
          pageBox,
          intrinsicDims,
          transform,
          renderData,
          coordinateTransform,
          toPixel,
        },
        _children,
        node
      ): DisplayList.DisplayItem[] => {
        const [x, y] = displayDims(intrinsicDims, transform);
        const [shiftX, shiftY] = placedShift(coordinateTransform, [
          x.center,
          y.center,
        ]);
        const [originX, originY] = displayTranslate(transform);
        // `glyphDy` is in screen pixels (a text is drawn upright at its
        // point even inside a coordinate space), so it applies after the
        // origin maps through `toPixel`.
        const glyphDy = (renderData as { glyphDy?: number })?.glyphDy ?? 0;
        const { minX, minY } = measure().rel;
        const left = (renderData as { left?: number })?.left ?? 0;
        const [anchorX, anchorY] = [
          originX + shiftX + intrinsicDims![0].min! + left - minX,
          originY + shiftY + intrinsicDims![1].min! - (glyphDy + minY),
        ];
        const [px, originPy] = toPixel([anchorX, anchorY]);
        const py = originPy + glyphDy;

        const resolvedFill = resolvePaint(fill, node, pageBox);
        const resolvedStroke = resolvePaint(stroke, node, pageBox);

        const items: DisplayList.DisplayItem[] = [];

        const layout =
          (renderData as { layout?: TextLayout })?.layout ?? measure().layout;
        const {
          size: fontSize,
          family: fontFamily,
          style: fontStyle,
          weight: fontWeight,
        } = layout.font;
        // Debug bbox (rare): the true rotated footprint, dashed.
        if (debugBoundingBox) {
          const relRaw = {
            minX: layout.bbox.minX - layout.anchor.x,
            minY: layout.bbox.minY - layout.anchor.y,
            maxX: layout.bbox.maxX - layout.anchor.x,
            maxY: layout.bbox.maxY - layout.anchor.y,
          };
          const relRot = rotate ? turnedBox(relRaw, rotate) : relRaw;
          if (Number.isFinite(relRot.minX) && Number.isFinite(relRot.minY)) {
            items.push(
              rectItemFromBox(
                anchorX + relRot.minX,
                anchorX + relRot.maxX,
                anchorY + glyphDy + relRot.minY,
                anchorY + glyphDy + relRot.maxY,
                toPixel,
                {
                  role: "overlay",
                  style: lowerStyle({
                    fill: "none",
                    stroke: "#ff00aa",
                    strokeWidth: 1,
                    strokeDasharray: "4 3",
                  }),
                }
              )
            );
          }
        }

        for (const [i, text] of lines.entries()) {
          // Each row is under the one before it, in the text's own frame.
          const [x, y] = turnPoint([0, i * layout.dims.line], rotate, [px, py]);
          const textItem: DisplayList.TextItem = {
            kind: "text",
            x,
            y,
            text,
            fontSize,
            fontFamily,
            fontStyle,
            fontWeight,
            textAnchor: textAnchor as DisplayList.TextItem["textAnchor"],
            dominantBaseline:
              dominantBaseline as DisplayList.TextItem["dominantBaseline"],
            role: roleFor(node.datum),
            datum: node.datum,
            style: lowerStyle({
              fill: resolvedFill,
              stroke: resolvedStroke,
              strokeWidth: strokeWidth ?? 0,
            }),
          };
          if (rotate) textItem.rotate = rotate;
          items.push(textItem);
        }
        return items;
      },
      // A rotated text's outline is its turned glyph box: the box about the
      // glyph anchor, turned by `rotate` about it. The anchor sits at the
      // local x origin, `glyphDy` pixels down from the local y origin.
      // Unrotated, the glyph box is the box itself.
      geometry: ({ intrinsicDims, renderData }, _children, node) => {
        const box = boxOfDims(intrinsicDims, node.type);
        const layout = (renderData as { layout?: TextLayout })?.layout;
        // Unrotated, it is read as its box (`GoFishNode.geometry`), which
        // only bounds its glyphs, as the turned box below does.
        if (!rotate || layout === undefined) return { box };
        const glyphDy = (renderData as { glyphDy?: number }).glyphDy ?? 0;
        const { bbox, anchor } = layout;
        const corners = turnedCorners(
          {
            minX: bbox.minX - anchor.x,
            maxX: bbox.maxX - anchor.x,
            minY: bbox.minY - anchor.y,
            maxY: bbox.maxY - anchor.y,
          },
          rotate,
          [0, glyphDy]
        );
        // Its glyphs are read as filling the turned box.
        return {
          box,
          outline: () => [
            { points: corners, closed: true, filled: true, bounds: true },
          ],
        };
      },
    },
    []
  );
  if (wrap !== undefined) {
    // An empty text is one empty word.
    const words = finalText().trim().split(/\s+/);
    node.wrapRequest = {
      parts: words.length,
      wrap,
      blocks: {
        words: (size) => {
          const font =
            size === undefined ? measure().layout.font : fontAt(size);
          const { widths, line } = estimateLines(words, font);
          const space = estimateLines([" "], font).width;
          return { widths, line, space };
        },
        lines: () => lines,
      },
      lay: (rows) => {
        lines = rows.map(([start, end]) => words.slice(start, end).join(" "));
        measured = undefined;
      },
    };
  }
  // Defer the axis-name-keyed `dims` option to the resolveAliases pass.
  node._elaborateInAxisScope = deferAxisDims(fancyDims, dims);
  return node;
};

/** The weight `k` of a font whose size is `fr(k)`. */
const fontShare = (font: unknown): number | undefined => {
  const size = isFontSpec(font) ? font.size : undefined;
  return isLength(size) ? frWeight(size) : undefined;
};

const withoutSize = ({ size: _size, ...rest }: FontSpec): FontSpec => rest;

/** The options of a text that say where it is on an axis and how large. */
const BOX_OPTIONS = [
  ["x", "cx", "x2", "w"],
  ["y", "cy", "y2", "h"],
];

/** The option of a box that places the point of it `textAnchor` names, which is
 *  what the `x` of a text places. */
const X_OF = { start: "x", middle: "cx", end: "x2" };

/** The `text` mark. A text that wraps, or whose font is as large as fits, is
 *  set inside a box of its `w` and `h`, where it is given them. On an axis
 *  where the box has no size, the text places itself. */
async function textMark(
  props: Parameters<typeof Text>[0]
): Promise<GoFishNode> {
  const { w, h } = props as { w?: unknown; h?: unknown };
  const fits = fontShare(props.font) !== undefined;
  if (w === undefined && h === undefined) {
    if (fits)
      throw new Error(
        "text: a font size of fr(k) is the largest at which the text fits " +
          "its box, so the text needs a w or an h."
      );
    return Text(props);
  }
  if (
    !fits &&
    checkWrap(props.wrap, "text") === undefined &&
    !isLength(w) &&
    !isLength(h)
  )
    return Text(props);
  const ofBox = [
    "dims",
    ...BOX_OPTIONS.flatMap((keys, axis) =>
      [w, h][axis] === undefined ? [] : keys
    ),
  ];
  const given = Object.entries(props);
  const isBox = ([key]: [string, unknown]) => ofBox.includes(key);
  const { x, ...box } = Object.fromEntries(given.filter(isBox)) as any;
  if (x !== undefined) box[X_OF[props.textAnchor ?? "start"]] = x;
  const node = (await layer(box, [
    Text(
      Object.fromEntries(given.filter((e) => !isBox(e))) as any,
      w !== undefined
    ),
  ])) as GoFishNode;
  node.costBox = {};
  return node;
}

export const text = createMark(textMark, MARK_CHANNELS.text, "text");
