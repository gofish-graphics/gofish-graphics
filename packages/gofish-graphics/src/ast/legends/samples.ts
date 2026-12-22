// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Legends — /internals/frontend/legends
// </gofish-wiki>

/**
 * The sample `Legend.swatches()` draws for each value when it is given no
 * `mark` (#1322): what the plot draws the field with, when that is one kind
 * of mark. The rule:
 *
 * - The marks painted by the field's scale are read off the built plot. If
 *   they all have one kind of swatch (`GoFishNode.swatch`), the sample is
 *   that kind, painted on the channel the field paints, with every part of
 *   the style that all of them share. A part they differ in, such as an
 *   opacity read from data, is left out.
 * - Otherwise the sample is a square filled by the field.
 */
import {
  breadthFirst,
  type ColorUnit,
  type DataPaint,
  type GoFishNode,
} from "../_node";
import isEqual from "lodash/isEqual";
import { getValueField, isValue } from "../data";
import { isUnitValue } from "../schema";
import { isPattern, isResolvedPattern, type PaintValue } from "../paint";
import { squareSwatch } from "../shapes/rect";
import type { DrawSwatch, Swatch, SwatchStyle } from "../swatch";
import type { Mark } from "../types";
import { swatchSizeOf } from "./elaborate";

const SQUARE: Swatch = { draw: squareSwatch, style: {} };

/** Stands in a style for the paint of the row's own value. */
const OWN = Symbol("the field's paint");

/** The marks each color scale paints, read off the built plot. A mark that
 *  never shows (a `blank()`, one that is hidden) is none of them. */
export type PaintedMarks = ReadonlyMap<ColorUnit, readonly GoFishNode[]>;

export function paintedMarks(root: GoFishNode): PaintedMarks {
  const marks = new Map<ColorUnit, GoFishNode[]>();
  for (const n of breadthFirst(root)) {
    const units = n.paintScales();
    if (units.size === 0 || n.visibility() === "none") continue;
    for (const unit of units) {
      const painted = marks.get(unit);
      if (painted === undefined) marks.set(unit, [n]);
      else painted.push(n);
    }
  }
  return marks;
}

/** `paint` of a mark, as the sample for `unit` is written with it: a paint
 *  the unit's scale draws is the row's own, one read from other data is
 *  none, and a fixed color or pattern is itself. A pattern that reads its
 *  colors from `column` reads them again from the legend's row. */
function samplePaint(
  node: GoFishNode,
  paint: PaintValue | undefined,
  unit: ColorUnit,
  column: string
): unknown {
  if (isResolvedPattern(paint)) {
    const read = [
      paint.background,
      ...[...breadthFirst(paint.unit)].flatMap((n) => n.dataPaints()),
    ].filter((p) => isValue(p) && !isUnitValue(p));
    return read.every((p) => getValueField(p) === column) ? paint.given : OWN;
  }
  if (!isValue(paint) || isUnitValue(paint)) return paint;
  return node.colorScaleOf(paint as DataPaint) === unit ? OWN : "none";
}

/** The sample of a color scale the plot draws `marks` with, as a mark over
 *  one row of the legend: `own` reads the row's paint. `column` is the
 *  column the rows hold the values under. */
export function sampleOf(
  marks: readonly GoFishNode[],
  unit: ColorUnit,
  column: string,
  own: (row: Record<string, unknown>) => PaintValue
): Mark<any> {
  const swatches = marks.map((n) => n.swatch ?? SQUARE);
  const oneKind = new Set(swatches.map((s) => s.draw)).size === 1;
  const { draw } = oneKind ? swatches[0] : SQUARE;
  // Each part of the style on its own: what every mark has, if they agree.
  const shared: Record<string, unknown> = {};
  const keys = new Set(swatches.flatMap((s) => Object.keys(s.style)));
  for (const key of oneKind ? keys : []) {
    const [first, ...rest] = swatches.map((s, i) => {
      const part = s.style[key as keyof SwatchStyle];
      return key === "fill" || key === "stroke"
        ? samplePaint(marks[i], part as PaintValue, unit, column)
        : part;
    });
    if (rest.every((v) => isEqual(v, first))) shared[key] = first;
  }
  // A pattern starts at each sample's corner, so all of them look alike.
  const drawnWith = (p: unknown) =>
    p === OWN ? own : isPattern(p) ? { ...p, anchor: "box" } : p;
  const { fill, stroke, ...pen } = shared;
  const paints = [fill, stroke].some((p) => p === OWN || isPattern(p))
    ? { fill: drawnWith(fill) ?? "none", stroke: drawnWith(stroke) ?? "none" }
    : { fill: own, stroke: "none" };
  const patterns = marks.flatMap((n) => (isPattern(fill) ? n.patterns : []));
  return draw({ ...swatchSizeOf(unit, patterns), ...pen, ...paints });
}
