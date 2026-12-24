import { colorOf, resolvePaint, type PageBox, type PaintValue } from "../paint";
import { posFn } from "../domain";
import { GoFishNode, outlineOverhang, type RowsFrame } from "../_node";
import { orientDims } from "../axisDirection";
import { getValue, isValue, MaybeValue } from "../data";
import {
  at,
  CodeColumn,
  inRow,
  joinColumns,
  orElse,
  valuesInOrder,
  type OverRows,
} from "../columns";
import {
  displayDims,
  displayTranslate,
  elaborateDims,
  type Interval,
  deferAxisDims,
  FancyDims,
  positionOf,
  type Dimensions,
} from "../dims";
import { glyphAxis } from "../underlyingSpace";
import { boxExtent, literalStart } from "../extent";
import { boxOfDims } from "../geometry";
import { turnedBox, turnedCorners } from "../geometry/plane";
import type { BoundingBox } from "../../util/bbox";
import type { FontSpec } from "../../families/font";
import { cssFont, rejectRemovedFontOptions, type ResolvedFont } from "../font";
import { createMark } from "../withGoFish";
import { MARK_CHANNELS } from "../markChannels.generated";
import type { DisplayList } from "gofish-ir";
import {
  lowerStyle,
  placedShift,
  rectItemFromBox,
  roleFor,
  rowStyles,
} from "../displayList/lowerHelpers";
import { DEFAULT_STYLE, DEFAULT_TONE } from "../roles";
export type TextDimensions = {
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
  const fontSize = font.size;
  const ctx = getMeasureContext();
  if (ctx) {
    // The font the <text> element will use.
    ctx.font = cssFont(font);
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

/** The texts of a node, one for each row it holds, with their font and their
 *  measured size in pixels. */
export type MeasuredTexts = {
  readonly text: readonly string[];
  readonly font: ResolvedFont;
  /** Each text's width, its height (ascent - descent), and how far its line
   *  goes above and below the baseline, up being positive. */
  readonly w: Float64Array;
  readonly h: Float64Array;
  readonly ascent: Float64Array;
  readonly descent: Float64Array;
};

/** Which fonts the page has loaded, which a measured size depends on: `ready`
 *  is a new promise from the start of a load, and `status` says if it ended. A
 *  step that measures texts is given it. */
export const loadedFonts = (): object | undefined => {
  const fonts = typeof document === "undefined" ? undefined : document.fonts;
  return fonts && { ready: fonts.ready, status: fonts.status };
};

/** `text` measured in `font`, each distinct text once. */
export function measureTexts(
  text: readonly string[],
  font: ResolvedFont
): MeasuredTexts {
  const n = text.length;
  const [w, h, ascent, descent] = [0, 0, 0, 0].map(() => new Float64Array(n));
  const measured = new Map<string, TextDimensions>();
  text.forEach((t, row) => {
    let dims = measured.get(t);
    if (dims === undefined)
      measured.set(t, (dims = estimateTextDimensions(t, font)));
    w[row] = dims.width;
    h[row] = dims.height;
    ascent[row] = dims.ascent;
    descent[row] = dims.descent;
  });
  return { text, font, w, h, ascent, descent };
}

/** What a text's layout keeps of its glyphs (`renderData`), which the check of
 *  a laid-out result reads (`choice/score.ts`): their box about their anchor,
 *  before it is turned, and the anchor in pixels below the text's origin. */
export type GlyphLayout = { box: BoundingBox; dy: number };

type TextAnchor = "start" | "middle" | "end";

/** How much of a text's width is before its anchor. */
export const beforeAnchor = (anchor: TextAnchor | undefined): number =>
  anchor === "middle" ? 0.5 : anchor === "end" ? 1 : 0;

/** What a text channel's value reads as. */
const textOf = (content: unknown): string => {
  const t = isValue(content) ? getValue(content) : content;
  return t == null ? "" : String(t);
};

export const Text = (
  props: {
    key?: string;
    text: OverRows<MaybeValue<string | number>>;
    fill?: OverRows<PaintValue | undefined>;
    stroke?: OverRows<PaintValue | undefined>;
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
    textAnchor?: TextAnchor;
  } & FancyDims<MaybeValue<number>>
) => {
  rejectRemovedFontOptions(props, "text");
  const {
    key,
    text: textContent,
    fill: fillGiven,
    stroke,
    strokeWidth = 0,
    font,
    debugBoundingBox = false,
    rotate = 0,
    textAnchor = "start",
    ...fancyDims
  } = props;
  // A text is placed, never bent, so its laid-out box embeds neither axis.
  const dims = elaborateDims(fancyDims);

  const fill = orElse<PaintValue>(fillGiven, DEFAULT_TONE.ink);

  // The text of each row, measured once (the claim walk and layout read the
  // same boxes).
  let measured: MeasuredTexts | undefined;
  const texts = (): MeasuredTexts => {
    if (measured !== undefined) return measured;
    const own = node.font(font, DEFAULT_STYLE.body, "text: font");
    return (measured = node.rowStep(
      "texts",
      { own, loaded: loadedFonts() },
      () =>
        measureTexts(
          Array.from({ length: node.rowCount }, (_, row) =>
            textOf(at(textContent, row))
          ),
          own
        )
    ));
  };
  // The box of a row's glyphs about their anchor, the point of the baseline
  // that `textAnchor` names, in pixels (y runs down), and the box around it
  // once it is turned.
  const flatBox = (row: number): BoundingBox => {
    const { w, ascent, descent } = texts();
    const before = w[row] * beforeAnchor(textAnchor);
    return {
      minX: 0 - before,
      maxX: w[row] - before,
      minY: -ascent[row],
      maxY: -descent[row],
    };
  };
  const glyphBox = (row: number): BoundingBox =>
    rotate ? turnedBox(flatBox(row), rotate) : flatBox(row);
  // The glyphs' anchor in screen pixels below the text's origin: the top of
  // the box, whose start edge the origin is on, less the glyphs' top.
  const glyphDy = (row: number, node: GoFishNode): number => {
    const { minY, maxY } = glyphBox(row);
    const across = { min: 0, size: maxY - minY };
    return orientDims([{}, across], node.yFrame.direction)[1].min! - minY;
  };
  // Where the glyphs' anchor is drawn, when the row's box is `box` and the text
  // is drawn at `transform`. Inside a coordinate space a text is placed, as a
  // rect of its size with no embedded axis is: its box's center goes through
  // the transform, and the box moves with it, upright and unscaled
  // (`placedShift`). A point of the space is drawn about its center, not its
  // anchor (`GoFishNode.drawnDims`), so the anchor moves with the corner of its
  // box. `glyphDy` is in screen pixels, so it applies after `toPixel`.
  const anchorAt = (
    row: number,
    box: Dimensions,
    { transform, space, toPixel }: Omit<RowsFrame, "rows">,
    node: GoFishNode
  ): [number, number] => {
    const [x, y] = displayDims(box, transform);
    const [shiftX, shiftY] = placedShift(space, [x.center, y.center]);
    const [originX, originY] = displayTranslate(transform);
    const { minX, minY } = glyphBox(row);
    const down = glyphDy(row, node);
    const [px, py] = toPixel([
      originX + shiftX + box[0].min! - minX,
      originY + shiftY + box[1].min! - (down + minY),
    ]);
    return [px, py + down];
  };
  const styleWith = (
    fill: PaintValue | undefined,
    stroke: PaintValue | undefined,
    node: GoFishNode,
    pageBox: () => PageBox
  ): DisplayList.Style =>
    lowerStyle({
      fill: resolvePaint(fill, node, pageBox),
      stroke: resolvePaint(stroke, node, pageBox),
      strokeWidth: strokeWidth ?? 0,
    });

  const node: GoFishNode = new GoFishNode(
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
      color: (row) => colorOf(at(fill, row)),
      paints: valuesInOrder(fill, stroke),
      strokeOverhang: outlineOverhang(stroke ?? "none", strokeWidth),
      resolveUnderlyingSpace: (_children, _nodes, _constraints, row) => {
        const xPos = at(dims[0].center ?? dims[0].min, row);
        const yPos = at(dims[1].center ?? dims[1].min, row);

        return [glyphAxis(xPos, dims[0].size), glyphAxis(yPos, dims[1].size)];
      },
      // A text has a size of its own, measured here, when the claims are
      // resolved, so whatever composes it leaves it room (#493). It reaches
      // from its origin (in x its anchor point, in y its box's start edge),
      // or about its box's middle when placed by its center, as in `layout`.
      // Many rows are placed by their centers, and `measuredBox` says how far
      // each reaches.
      measuredBox: (axis, row) => {
        const { minX, maxX, minY, maxY } = glyphBox(row);
        return axis === 0
          ? { min: minX, size: maxX - minX }
          : { min: 0, size: maxY - minY };
      },
      resolveExtent: (_ce, _cs, spaces, _children, _constraints, row = 0) => {
        const { minX, maxX, minY, maxY } = glyphBox(row);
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
      layout: (_size, scales, _children, node, _shape, row) => {
        // Anchor-relative pixel bbox. When the text is rotated, its layout
        // footprint is the rotated box (e.g. rotate:-90 turns a wide label
        // into a tall strip left of the anchor — a y-title gutter), so we
        // measure the axis-aligned extent of the rotated corners.
        const { minX, maxX, minY, maxY } = glyphBox(row);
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
          inRow(dims[0], row),
          posFn(scales?.[0]?.map),
          (minX + maxX) / 2
        );
        const positionY = positionOf(
          inRow(dims[1], row),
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
        return {
          intrinsicDims: box,
          transform: {
            translate: [positionX, positionY],
          },
          renderData: {
            box: flatBox(row),
            dy: glyphDy(row, node),
          } satisfies GlyphLayout,
        };
      },
      // The boxes are read off the measured sizes too.
      rowGiven: texts,
      // The rows as one item, in one font. A debug box is an item of its own.
      lowerRows: (node, { rows, ...frame }, pageBox) => {
        if (debugBoundingBox) return undefined;
        const own = texts();
        const styles = joinColumns(
          (...paints: [PaintValue | undefined, PaintValue | undefined]) =>
            styleWith(...paints, node, pageBox),
          fill,
          stroke
        );
        return {
          rows,
          given: {
            texts: own,
            styles: styles instanceof CodeColumn ? { ...styles } : styles,
            textAnchor,
            rotate,
          },
          draw: () => {
            const colors = rowStyles(styles, rows);
            if (colors === undefined) return undefined;
            const n = rows.length;
            const [x, y] = [new Float64Array(n), new Float64Array(n)];
            rows.forEach((row, i) => {
              [x[i], y[i]] = anchorAt(row, node.drawnDims(row)!, frame, node);
            });
            return {
              kind: "labels",
              x,
              y,
              text: rows.map((row) => own.text[row]),
              ...(textAnchor !== "start" && { textAnchor }),
              ...(rotate && { rotate: new Float64Array(n).fill(rotate) }),
              font: own.font,
              ...colors,
            };
          },
        };
      },
      // The rotation is SVG's, clockwise on screen.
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
        const [px, py] = anchorAt(
          row,
          intrinsicDims!,
          { transform, space: coordinateTransform, toPixel },
          node
        );
        const items: DisplayList.DisplayItem[] = [];
        // Debug bbox (rare): the true rotated footprint, dashed.
        if (debugBoundingBox) {
          const { minX, maxX, minY, maxY } = glyphBox(row);
          if (Number.isFinite(minX) && Number.isFinite(minY))
            items.push(
              rectItemFromBox(
                px + minX,
                px + maxX,
                py + minY,
                py + maxY,
                (p) => p,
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

        const { text, font } = texts();
        const datum = node.rowDatum(row);
        const textItem: DisplayList.TextItem = {
          kind: "text",
          x: px,
          y: py,
          text: text[row],
          fontSize: font.size,
          fontFamily: font.family,
          fontStyle: font.style,
          fontWeight: font.weight,
          textAnchor,
          dominantBaseline: "auto",
          role: roleFor(datum),
          datum,
          style: styleWith(at(fill, row), at(stroke, row), node, pageBox),
        };
        if (rotate) textItem.rotate = rotate;
        items.push(textItem);
        return items;
      },
      // A rotated text's outline is its turned glyph box: the box about the
      // glyph anchor, turned by `rotate` about it, where the box is the box
      // around it. Unrotated, the glyph box is the box itself.
      geometry: ({ intrinsicDims, row }, _children, node) => {
        const box = boxOfDims(intrinsicDims, node.type);
        // Unrotated, it is read as its box (`GoFishNode.geometry`), which
        // only bounds its glyphs, as the turned box below does.
        if (!rotate) return { box };
        const { minX, minY } = glyphBox(row);
        const corners = turnedCorners(flatBox(row), rotate, [
          intrinsicDims[0].min! - minX,
          intrinsicDims[1].min! - minY,
        ]);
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
  // Defer the axis-name-keyed `dims` option to the resolveAliases pass.
  node._elaborateInAxisScope = deferAxisDims(fancyDims, dims);
  return node;
};

export const text = createMark(Text, MARK_CHANNELS.text, "text", {
  overRows: true,
});
