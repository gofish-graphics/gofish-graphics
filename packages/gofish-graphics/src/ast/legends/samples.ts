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
 *   the style that all of them share. A fill they differ in is the field's
 *   color, and any other part they differ in, such as an opacity read from
 *   data, is left out.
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
import { distinctValues, type OverRows } from "../columns";
import { isUnitValue } from "../schema";
import {
  isPattern,
  isResolvedPattern,
  type PaintValue,
  type ResolvedPattern,
} from "../paint";
import { squareSwatch } from "../shapes/rect";
import type { DrawSwatch, Swatch, SwatchStyle } from "../swatch";
import type { Mark } from "../types";
import { swatchSizeOf } from "./elaborate";
import { pushAll } from "../../util/arrays";

const square = (): Swatch => ({ draw: squareSwatch, style: {} });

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

/** `paint` of a mark, as the sample for `unit` is written with it, and
 *  whether it shows the row's value: a paint the unit's scale draws is the
 *  row's own, one read from other data is none, and a fixed color or
 *  pattern is itself. A pattern that reads its colors from `column` reads
 *  them again from the legend's row. */
function samplePaint(
  node: GoFishNode,
  paint: PaintValue | undefined,
  unit: ColorUnit,
  column: string
): { paint: unknown; shows: boolean } {
  if (isResolvedPattern(paint)) {
    const read = [
      paint.background,
      ...[...breadthFirst(paint.unit)].flatMap((n) => n.dataPaints()),
    ].filter((p) => isValue(p) && !isUnitValue(p));
    return read.every((p) => getValueField(p) === column)
      ? { paint: paint.given, shows: read.length > 0 }
      : { paint: OWN, shows: true };
  }
  if (!isValue(paint) || isUnitValue(paint)) return { paint, shows: false };
  return node.colorScaleOf(paint as DataPaint) === unit
    ? { paint: OWN, shows: true }
    : { paint: "none", shows: false };
}

/** The sample of a color scale the plot draws `marks` with, as a mark over
 *  one row of the legend: `own` reads the row's paint. `column` is the
 *  column the rows hold the values under. */
export function sampleOf(
  marks: readonly GoFishNode[],
  unit: ColorUnit,
  column: string,
  own: (row: Record<string, unknown>) => unknown
): Mark<any> {
  const swatches = marks.map((n) => n.swatch ?? square());
  const oneKind = new Set(swatches.map((s) => s.draw)).size === 1;
  const { draw } = oneKind ? swatches[0] : square();
  const agreed = <V>(values: V[]) =>
    values.every((v) => isEqual(v, values[0])) ? values[0] : undefined;
  // Each part of the style on its own: what every mark has, if they agree.
  // One a mark reads with `live()` is not fixed, so they do not.
  const style: Record<string, unknown> = {};
  const patterns: ResolvedPattern[] = [];
  let shows = false;
  for (const key of oneKind
    ? new Set(swatches.flatMap((s) => Object.keys(s.style)))
    : []) {
    const parts = swatches.map((s) => s.style[key as keyof SwatchStyle]);
    const live = marks.some((n) => n.__gfLive?.[key] !== undefined);
    if (key !== "fill" && key !== "stroke") {
      if (!live) style[key] = agreed(parts.flatMap((p) => distinctValues(p)));
      continue;
    }
    const sample = (live
      ? undefined
      : agreed(
          parts.flatMap((p, i) =>
            distinctValues(p as OverRows<PaintValue | undefined>).map((paint) =>
              samplePaint(marks[i], paint, unit, column)
            )
          )
        )) ?? {
      paint: key === "fill" ? OWN : "none",
      shows: key === "fill",
    };
    shows ||= sample.shows;
    if (isPattern(sample.paint)) {
      // It starts at each sample's corner, so all of them look alike.
      style[key] = { ...sample.paint, anchor: "box" };
      pushAll(
        patterns,
        marks.flatMap((n) => n.patterns)
      );
    } else style[key] = sample.paint === OWN ? own : sample.paint;
  }
  // Every sample shows its value: as its fill, when no paint the marks
  // share does (a connector that borrows its color).
  if (!shows) style.fill = own;
  return draw({ ...swatchSizeOf(unit, patterns), ...style });
}
