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
 * 2. The walk that resolves the color scale gathers every pattern the tree
 *    paints with and every palette its nodes apply ({@link PaintsFound}).
 *    Right after it, `layout()` calls `layoutPatterns`: each of those
 *    patterns, and each pattern a palette holds, is laid out by `layout()`
 *    itself, in a render session that shares the scale, and lowered to
 *    display items. Its ink, strokes included, plus its spacing is one tile
 *    ({@link tileOf}).
 * 3. A shape lowers its `fill` and `stroke` through {@link resolvePaint}: a
 *    color through the scale as before, a pattern into its `PatternPaint`.
 *
 * Steps 1 and 2 build marks, so they live in `patternUnits.ts`. This module
 * is what a shape imports.
 */
import { Frontend, type DisplayList } from "gofish-ir";
import { resolveColorChannel } from "../color";
import type { Pattern, RepeatPattern } from "../families/pattern";
import { isValue, type MaybeValue } from "./data";
import { isUnitValue } from "./schema";
import type { ColorUnit, DataPaint, GoFishNode } from "./_node";
import { outlinePaint } from "./geometry/outline";
import {
  bbox,
  empty,
  isEmptyInfinity,
  union,
  type BoundingBox,
} from "../util/bbox";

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
 *  out by `layoutPatterns` (`patternUnits.ts`), which sets `tile`. Every
 *  mark lays out its own; marks that draw the same tile share one def in
 *  the display list. */
export type ResolvedPattern = {
  [RESOLVED]: true;
  /** The pattern as the mark was given it. */
  given: Pattern;
  /** The pattern as the repeat it is a case of. */
  pattern: RepeatPattern;
  /** The unit, an ordinary node. */
  unit: GoFishNode;
  /** The color under each tile, read over the rows like any color. */
  background?: MaybeValue<string>;
  /** The unit's display items, in tile pixels, and the tile's size. */
  tile?: { unit: DisplayList.DisplayItem[]; w: number; h: number };
};

export const isResolvedPattern = (v: unknown): v is ResolvedPattern =>
  typeof v === "object" && v !== null && RESOLVED in v;

/** A shape's `fill` or `stroke` once its mark has read it over its rows: a
 *  color value, or a pattern built over them. */
export type PaintValue = MaybeValue<string> | ResolvedPattern;

/** `paint` as a color: a pattern has none, so it is undefined. A mark's
 *  representative color (`GoFishNode.color`) is a color, never a pattern. */
export const colorOf = (
  paint: PaintValue | undefined
): MaybeValue<string> | undefined =>
  isResolvedPattern(paint) ? undefined : paint;

/** The color that stands for a shape (`GoFishNode.color`): its fill when the
 *  fill is data, else its stroke, as a color (`colorOf`). A role
 *  (`Tone("accent")`, the default fill) is written by hand, not data. */
export const shapeColor = (
  fill: PaintValue | undefined,
  stroke: PaintValue | undefined
): MaybeValue<string> | undefined =>
  colorOf(isValue(fill) && !isUnitValue(fill) ? fill : stroke);

/** What a categorical color scale maps a value to: a color, or a pattern
 *  from a palette of patterns. The scale keeps the patterns built from them
 *  apart, in {@link ScalePatterns}. */
export type { PalettePaint } from "../families/color";

/** A categorical color scale's palette patterns, each built with no rows and
 *  laid out by `layoutPatterns` before anything lowers through the scale,
 *  by the pattern value the palette holds. */
export type ScalePatterns = Map<Pattern, ResolvedPattern>;

/** What the walk that resolves the color scales
 *  (`GoFishNode.resolveColorScale`) gathers for `layoutPatterns`: every
 *  pattern the tree paints with, its units' own included, and every color
 *  scale it made, whose palette may map values to patterns. */
export type PaintsFound = {
  patterns: ResolvedPattern[];
  scales: ColorUnit[];
};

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

/** The half of an item's stroke that lies outside its geometry: half its
 *  width when it inks a stroke, by the rule a mark's outline follows
 *  (`outlinePaint`). */
const halfStroke = (item: DisplayList.DisplayItem): number =>
  (outlinePaint(item.style ?? {}).width ?? 0) / 2;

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

/** The ink of display items, strokes included, in their pixels: empty
 *  (`isEmptyInfinity`) when they draw nothing. */
function inkOf(items: DisplayList.DisplayItem[]): BoundingBox {
  let b = empty();
  const add = (x0: number, y0: number, x1: number, y1: number) => {
    b = union(b, bbox(x0, x1, y0, y1));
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
        // TODO(#1437): a text item has no measured box in the display list.
        throw new Error(
          "[gofish] Pattern.repeat: text in a pattern's unit is not supported " +
            "yet, since the display list does not measure text (#1437)"
        );
      case "group": {
        const inner = inkOf(item.children);
        if (isEmptyInfinity(inner)) break;
        const [tx, ty] = item.transform.translate ?? [0, 0];
        const [sx, sy] = item.transform.scale ?? [1, 1];
        add(
          tx + sx * inner.minX,
          ty + sy * inner.minY,
          tx + sx * inner.maxX,
          ty + sy * inner.maxY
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
  const [inkW, inkH] = [ink.maxX - ink.minX, ink.maxY - ink.minY];
  if (isEmptyInfinity(ink) || inkW <= 0 || inkH <= 0)
    throw new Error(
      "[gofish] a pattern's unit draws nothing: Pattern.repeat needs a mark with some ink"
    );
  if (!(Number.isFinite(inkW) && Number.isFinite(inkH)))
    throw new Error(
      `[gofish] Pattern.repeat: the unit's ink is ${inkW} by ${inkH} pixels, ` +
        "since a position or size in the unit is not a finite number"
    );
  const [sx, sy] = typeof spacing === "number" ? [spacing, spacing] : spacing;
  const dx = Math.round(sx / 2) - ink.minX;
  const dy = Math.round(sy / 2) - ink.minY;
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

/** A box on the page, in pixels. */
export type PageBox = { x: number; y: number; w: number; h: number };

/**
 * A shape's `fill` or `stroke` as the display list paints it. A color value
 * maps through the color scale (`resolveColorChannel`), and a pattern, given
 * or from the scale, becomes its `PatternPaint`: the unit as one tile,
 * anchored to the page or to the corner of the box the shape draws on the
 * page (`pageBox`: its `lower`'s, or the box an `inset` draws, through
 * `toPageBox`), and its background through the scale.
 */
export function resolvePaint(
  value: PaintValue | undefined,
  node: GoFishNode,
  pageBox: () => PageBox
): DisplayList.Paint | undefined {
  const scale = scaleOf(value, node);
  const given: unknown = isResolvedPattern(value)
    ? value
    : resolveColorChannel(value, scale);
  // A palette's pattern, as the scale maps a value to it, is drawn with the
  // pattern that scale built from it. (A legend swatch is handed that built
  // pattern itself, anchored to its box: `swatchFill` in `legends/`.)
  const paint = isPattern(given) ? scale?.patterns?.get(given) : given;
  if (isPattern(given) && paint === undefined)
    throw new Error(
      "[gofish] a pattern reached a paint that takes colors only: a pattern " +
        "is a mark's fill or stroke, or a palette's value"
    );
  if (!isResolvedPattern(paint)) return paint as string | undefined;
  if (paint.tile === undefined)
    throw new Error(
      "[gofish] a pattern was lowered before it was laid out (layoutPatterns)"
    );
  const { angle, anchor = "page" } = paint.pattern;
  const box = anchor === "box" ? pageBox() : undefined;
  const origin: [number, number] = box ? [box.x, box.y] : [0, 0];
  const background =
    paint.background === undefined
      ? undefined
      : resolveColorChannel(paint.background, scaleOf(paint.background, node));
  return {
    kind: "pattern",
    unit: paint.tile.unit,
    w: paint.tile.w,
    h: paint.tile.h,
    origin,
    ...(angle ? { angle } : {}),
    ...(background !== undefined ? { background } : {}),
  };
}

/** The color scale a data paint of `node` is drawn with, in the scope of
 *  `node` (`GoFishNode.colorScaleOf`). A value borrowed from another node
 *  (a connector's color, from the first mark it connects) is resolved with
 *  the node it is borrowed from, so it is drawn in the color it has
 *  there. */
const scaleOf = (
  value: PaintValue | undefined,
  node: GoFishNode
): ColorUnit | undefined =>
  isValue(value) ? node.colorScaleOf(value as DataPaint) : undefined;
