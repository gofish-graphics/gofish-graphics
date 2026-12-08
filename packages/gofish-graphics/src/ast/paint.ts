// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Rendering — /internals/core/rendering
// </gofish-wiki>

/**
 * Paints: what a shape's `fill` and `stroke` are drawn with. A paint is a
 * color or a pattern (`families/pattern.ts`). A color reaches the display
 * list as a string; a pattern as a `PatternPaint`, whose unit is an ordinary
 * GoFish node laid out and lowered once by the normal engine.
 *
 * A pattern takes three steps, each where the engine already does that kind
 * of work:
 *
 * 1. Where a mark reads its channels over its rows
 *    (`resolveChannelAccessors`), a pattern in a color channel becomes a
 *    {@link ResolvedPattern}: its unit mark is called with those rows, so a
 *    field the unit reads (`Pattern.lines({ color: "species" })`) is read
 *    there, as any channel is. The unit node is part of the drawing of the
 *    node it paints, so its colors join the color scale with the node's own
 *    (`GoFishNode.collectColorValues`).
 * 2. After the color scale is resolved, `layout()` calls `layoutPatterns`:
 *    each pattern in the tree and in the color scale (a palette of patterns)
 *    is laid out by `layout()` itself, in a render session that shares the
 *    scale, and lowered to display items. Its ink, strokes included, plus
 *    its spacing is one tile ({@link tileOf}).
 * 3. A shape lowers its `fill` and `stroke` through {@link resolvePaint}: a
 *    color through the scale as before, a pattern into its `PatternPaint`.
 *
 * Steps 1 and 2 build marks, so they live in `patternUnits.ts`. This module
 * is what a shape imports.
 */
import { Frontend, type DisplayList } from "gofish-ir";
import type { Pattern, RepeatPattern } from "../families/pattern";
import { resolveColorChannel } from "../color";
import { isValue, type MaybeValue } from "./data";
import { displayDims } from "./dims";
import { computeTransformedBoundingBox } from "./coordinateTransforms/coordUtils";
import type { GoFishNode, Lower } from "./_node";
import type { Scale } from "./gofish";

const RESOLVED = Symbol("gofish.resolvedPattern");

/** Whether `p` is a pattern: an object of a kind of the `Pattern` family
 *  (a `repeat` with its unit). */
export const isPattern = (p: unknown): p is Pattern => {
  const kind = (p as { kind?: unknown } | null)?.kind;
  return (
    typeof p === "object" &&
    p !== null &&
    typeof kind === "string" &&
    Object.hasOwn(Frontend.STRATEGIES.Pattern.kinds, kind) &&
    (kind !== "repeat" || "unit" in p)
  );
};

/** A pattern a mark paints with, its unit built over the mark's rows. Laid
 *  out by `layoutPatterns` (`patternUnits.ts`), which sets `tile`. */
export type ResolvedPattern = {
  [RESOLVED]: true;
  /** The pattern as the repeat it is a case of. */
  pattern: RepeatPattern;
  /** The unit, an ordinary node. */
  unit: GoFishNode;
  /** The color under each tile, read over the rows like any color. */
  background?: MaybeValue<string>;
  /** The unit's display items, in tile pixels, and the tile's size. */
  tile?: { unit: DisplayList.DisplayItem[]; w: number; h: number };
  /** The pattern value it was built from, when its unit reads no rows: every
   *  mark painted with that value draws the same tile, so one render lays
   *  the unit out once (`layoutPatterns`). */
  shared?: Pattern;
};

export const isResolvedPattern = (v: unknown): v is ResolvedPattern =>
  typeof v === "object" && v !== null && RESOLVED in v;

/** A shape's `fill` or `stroke` once its mark has read it over its rows: a
 *  color value, or a pattern built over them. */
export type PaintValue = MaybeValue<string> | ResolvedPattern;

/** What a categorical color scale maps a value to: a color, or a pattern
 *  from a palette of patterns. The scale keeps the patterns built from them
 *  apart, in {@link ScalePatterns}. */
export type { PalettePaint } from "../families/color";

/** A categorical color scale's palette patterns, each built with no rows and
 *  laid out once before anything lowers through the scale
 *  (`layoutPalettePatterns`), by the pattern value the scale maps to. */
export type ScalePatterns = Map<Pattern, ResolvedPattern>;

/** Whether a channel spec is a color channel, the channels a pattern may
 *  sit in (`fill`, `stroke`). */
const isColorChannel = (spec: unknown): boolean =>
  spec === "color" ||
  (typeof spec === "object" &&
    spec !== null &&
    (spec as { type?: unknown }).type === "color");

/** Whether a mark option is a pattern in a color channel. */
export const isPatternChannel = (spec: unknown, value: unknown): boolean =>
  isColorChannel(spec) && isPattern(value);

/** Mark a pattern's built unit as a resolved pattern (`resolvePattern` in
 *  `patternUnits.ts`). */
export const resolvedPattern = (
  p: Omit<ResolvedPattern, typeof RESOLVED>
): ResolvedPattern => ({ [RESOLVED]: true, ...p });

/** A unit item drawn as a tile of a pattern: no id, datum, role or title,
 *  which belong to the shapes on the page. */
export function strip(item: DisplayList.DisplayItem): DisplayList.DisplayItem {
  const { id: _id, datum: _datum, role: _role, title: _title, ...rest } = item;
  return rest.kind === "group"
    ? { ...rest, children: rest.children.map(strip) }
    : rest;
}

type Bounds = { x0: number; y0: number; x1: number; y1: number };

/** The half of an item's stroke that lies outside its geometry. */
const halfStroke = (item: DisplayList.DisplayItem): number => {
  const s = item.style;
  return s?.stroke !== undefined && s.stroke !== "none"
    ? (s.strokeWidth ?? 0) / 2
    : 0;
};

/** The numbers of an SVG path, as `[x, y]` points of its absolute commands.
 *  An arc counts its end point only, and a curve its control points, so for
 *  a curve or an arc this bounds the drawing approximately. */
function pathPoints(d: string): [number, number][] {
  const points: [number, number][] = [];
  for (const [, cmd, args] of d.matchAll(/([MLHVCSQTAZ])([^MLHVCSQTAZ]*)/gi)) {
    const n = (args.match(/-?\d*\.?\d+(?:e[-+]?\d+)?/gi) ?? []).map(Number);
    const last = points[points.length - 1] ?? [0, 0];
    switch (cmd.toUpperCase()) {
      case "H":
        n.forEach((x) => points.push([x, last[1]]));
        break;
      case "V":
        n.forEach((y) => points.push([last[0], y]));
        break;
      case "A":
        for (let i = 0; i + 6 < n.length; i += 7)
          points.push([n[i + 5], n[i + 6]]);
        break;
      default:
        for (let i = 0; i + 1 < n.length; i += 2) points.push([n[i], n[i + 1]]);
    }
  }
  return points;
}

/** The ink of display items, strokes included, in their pixels. */
function inkOf(items: DisplayList.DisplayItem[]): Bounds | undefined {
  let b: Bounds | undefined;
  const add = (x0: number, y0: number, x1: number, y1: number) => {
    b = b
      ? {
          x0: Math.min(b.x0, x0),
          y0: Math.min(b.y0, y0),
          x1: Math.max(b.x1, x1),
          y1: Math.max(b.y1, y1),
        }
      : { x0, y0, x1, y1 };
  };
  for (const item of items) {
    const s = halfStroke(item);
    switch (item.kind) {
      case "rect":
      case "image":
        add(item.x - s, item.y - s, item.x + item.w + s, item.y + item.h + s);
        break;
      case "ellipse":
        add(
          item.cx - item.rx - s,
          item.cy - item.ry - s,
          item.cx + item.rx + s,
          item.cy + item.ry + s
        );
        break;
      case "path":
        for (const [x, y] of pathPoints(item.d))
          add(x - s, y - s, x + s, y + s);
        break;
      case "text":
        add(item.x, item.y, item.x, item.y);
        break;
      case "group": {
        const inner = inkOf(item.children);
        if (!inner) break;
        const [tx, ty] = item.transform.translate ?? [0, 0];
        const [sx, sy] = item.transform.scale ?? [1, 1];
        add(
          tx + sx * inner.x0,
          ty + sy * inner.y0,
          tx + sx * inner.x1,
          ty + sy * inner.y1
        );
        break;
      }
      case "composite":
        add(
          item.bbox.x,
          item.bbox.y,
          item.bbox.x + item.bbox.w,
          item.bbox.y + item.bbox.h
        );
        break;
    }
  }
  return b;
}

/**
 * A lowered unit as one tile: the unit's ink, strokes included, with
 * `spacing` pixels between neighboring copies, so the tile is the ink's size
 * plus the spacing. The unit is moved so its ink starts a whole pixel in from
 * the tile's corner, half the spacing (rounded) in, so a 1 px line of a
 * whole-pixel unit covers whole pixels and draws crisp.
 */
export function tileOf(
  items: DisplayList.DisplayItem[],
  spacing: number | [number, number] = 0
): { unit: DisplayList.DisplayItem[]; w: number; h: number } {
  const ink = inkOf(items);
  if (ink === undefined || ink.x1 <= ink.x0 || ink.y1 <= ink.y0)
    throw new Error(
      "[gofish] a pattern's unit draws nothing: Pattern.repeat needs a mark with some ink"
    );
  const [sx, sy] = typeof spacing === "number" ? [spacing, spacing] : spacing;
  const [inkW, inkH] = [ink.x1 - ink.x0, ink.y1 - ink.y0];
  const dx = Math.round(sx / 2) - ink.x0;
  const dy = Math.round(sy / 2) - ink.y0;
  const unit =
    dx === 0 && dy === 0
      ? items
      : [
          {
            kind: "group" as const,
            transform: { translate: [dx, dy] as [number, number] },
            children: items,
          },
        ];
  return { unit, w: inkW + sx, h: inkH + sy };
}

/** What a shape's `lower` knows of where it is drawn: the args it is given. */
export type PaintPlace = Pick<
  Parameters<Lower>[0],
  "intrinsicDims" | "transform" | "coordinateTransform" | "toPixel"
>;

/** A node's box (`intrinsicDims` placed at `transform`) as it is drawn on
 *  the page: through its space's coordinate transform, when it is in one,
 *  then `toPixel`. A box a non-linear coord bends is bounded along its
 *  edges, so a polar wedge's box holds the whole wedge. */
export function pageBox(place: PaintPlace): {
  x: number;
  y: number;
  w: number;
  h: number;
} {
  const [x, y] = displayDims(place.intrinsicDims, place.transform);
  const [x0, x1] = [x.min, x.min + x.size].sort((a, b) => a - b);
  const [y0, y1] = [y.min, y.min + y.size].sort((a, b) => a - b);
  const ct = place.coordinateTransform;
  const b =
    ct === undefined
      ? { minX: x0, maxX: x1, minY: y0, maxY: y1 }
      : computeTransformedBoundingBox(x0, x1, y0, y1, ct);
  const [ax, ay] = place.toPixel([b.minX, b.minY]);
  const [bx, by] = place.toPixel([b.maxX, b.maxY]);
  return {
    x: Math.min(ax, bx),
    y: Math.min(ay, by),
    w: Math.abs(bx - ax),
    h: Math.abs(by - ay),
  };
}

/** The page pixel at the top-left of a node's box, as it is drawn. */
function boxCorner(place: PaintPlace): [number, number] {
  if (place.intrinsicDims === undefined) return [0, 0];
  const { x, y } = pageBox(place);
  return [x, y];
}

/**
 * A shape's `fill` or `stroke` as the display list paints it. A color value
 * maps through the color scale (`resolveColorChannel`), and a pattern, given
 * or from the scale, becomes its `PatternPaint`: the unit as one tile,
 * anchored to the page or to the corner of the shape's box (`place`), and
 * its background through the scale.
 */
export function resolvePaint(
  value: PaintValue | undefined,
  node: GoFishNode,
  place: PaintPlace
): DisplayList.Paint | undefined {
  const unitScale = node.getRenderSession().scaleContext?.unit as
    | (Scale & { patterns?: ScalePatterns })
    | undefined;
  const given: unknown = isResolvedPattern(value)
    ? value
    : resolveColorChannel(value, unitScale);
  // A palette's pattern, as the scale maps a value to it or a legend swatch
  // holds it, is drawn with the pattern the scale built from it.
  const paint = isPattern(given) ? unitScale?.patterns?.get(given) : given;
  if (isPattern(given) && paint === undefined)
    throw new Error(
      "[gofish] a pattern reached a paint that takes colors only: a pattern " +
        "is a mark's fill or stroke, or a palette's value " +
        "(time.transition's fill and stroke are colors)"
    );
  if (!isResolvedPattern(paint)) return paint as string | undefined;
  if (paint.tile === undefined)
    throw new Error(
      "[gofish] a pattern was lowered before it was laid out (layoutPatterns)"
    );
  const { angle, anchor = "page" } = paint.pattern;
  const background =
    paint.background === undefined
      ? undefined
      : resolveColorChannel(paint.background, unitScale);
  return {
    kind: "pattern",
    unit: paint.tile.unit,
    w: paint.tile.w,
    h: paint.tile.h,
    origin: anchor === "box" ? boxCorner(place) : [0, 0],
    ...(angle ? { angle } : {}),
    ...(background !== undefined ? { background } : {}),
  };
}

/** The value a shape seeds the color scale with: its fill when it is
 *  data, else its stroke. A pattern fill is not data: its unit's colors and
 *  its background join the scale through the node's `paints`
 *  (`colorChildren`, `colorSeeds`), so a data stroke beside it still does. */
export const paintSeed = <F, S>(fill: F, stroke: S): F | S =>
  isValue(fill) ? fill : stroke;
