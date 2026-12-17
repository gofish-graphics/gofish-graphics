// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Rendering — /internals/core/rendering
// </gofish-wiki>

/**
 * The test of a choice of labels (`choice/labelChoice.ts`) on the labels of
 * one layout: an angle for a row, or a step for a numeric axis's ticks.
 *
 * Each is tested with the check every straightline spec passes
 * (`choice/score.ts`), on its own labels: no two in a row overlap, and, for
 * an angle, none whose tick is on the canvas reaches past it (a tick step
 * is tested for overlap only). Rows are tested apart: a
 * turn deepens a row and moves the rows outside it, so where they sit
 * against each other says nothing about either. The render lays the picks
 * out and checks the drawn result as a whole (`firstPassing`).
 *
 * A tick step is solved on the layout in hand: the labels each step would
 * draw are made again where the axis would place them, by the same rule
 * (`labelPlacement` in `axes/elaborate.tsx`), without laying anything out.
 * An angle is not (see `angleTest`).
 */
import type { LayoutData } from "../gofish";
import type { BoundingBox } from "../../util/bbox";
import { estimateTextDimensions } from "../shapes/text";
import { turnedBox } from "../geometry/plane";
import { fmtNum } from "../elaborationUtils";
import { ticksAtStep } from "../steps";
import { labelPlacement } from "../axes/elaborate";
import type { LabelTest, Straightline } from "./firstFit";
import type { AngleChoice, AxisLabelChoice, TickChoice } from "./labelChoice";
import { boxIn, collectLabelBoxes, scoreLabels, type LabelBox } from "./score";

type Tag = NonNullable<LabelBox["row"]>;
type Tagged = LabelBox & { row: Tag };

/** The point of a label turned to `angle` that the axis seats at its tick
 *  (or at the start of its run), along the axis. */
function alongOf(tag: Tag, angle: number) {
  return tag.align === "start"
    ? "low"
    : (labelPlacement(tag.dim, angle || undefined, tag.side)?.along ??
        "middle");
}

/** The coordinate of `box` along `tag`'s axis at the point `alongOf` names,
 *  where `origin` is the label's pivot. */
function atAlong(
  box: BoundingBox,
  tag: Tag,
  along: ReturnType<typeof alongOf>,
  origin: number
): number {
  const lo = tag.dim === 0 ? box.minX : box.minY;
  const hi = tag.dim === 0 ? box.maxX : box.maxY;
  return along === "middle"
    ? (lo + hi) / 2
    : along === "origin"
      ? origin
      : along === "low"
        ? lo
        : hi;
}

/** The edge of `box` nearest `tag`'s axis, across it. */
function nearEdge(box: BoundingBox, tag: Tag): number {
  const end = tag.side === "end";
  return tag.dim === 0
    ? end
      ? box.minY
      : box.maxY
    : end
      ? box.minX
      : box.maxX;
}

/** Where a drawn label meets its axis: the coordinate along the axis that
 *  sits at its tick, and its box's edge nearest the axis, across it. */
function seatOf(b: Tagged): { at: number; edge: number } {
  const box = boxIn(b, 0);
  return {
    at: atAlong(box, b.row, alongOf(b.row, b.rotate), b.pivot[b.row.dim]),
    edge: nearEdge(box, b.row),
  };
}

/** A label of `width` (and the vertical extent of `like`) turned to `angle`
 *  and seated as the axis seats it: at `at` along the axis, with its edge
 *  nearest the axis at `edge`. */
function seated(
  tag: Tag,
  like: BoundingBox,
  width: number,
  angle: number,
  at: number,
  edge: number
): Tagged {
  const { dim, side } = tag;
  const p = labelPlacement(dim, angle || undefined, side);
  const f = p?.textAnchor === "end" ? 1 : 0;
  const rel = {
    minX: -f * width,
    maxX: (1 - f) * width,
    minY: like.minY,
    maxY: like.maxY,
  };
  const box = turnedBox(rel, angle);
  const pivot: [number, number] = [0, 0];
  pivot[dim] = at - atAlong(box, tag, alongOf(tag, angle), 0);
  pivot[1 - dim] = edge - nearEdge(box, tag);
  return { pivot, rotate: angle, rel, row: tag };
}

/** Whether two labels in one row of `boxes` overlap. */
function overlaps(boxes: readonly Tagged[]): boolean {
  const rows = new Map<string, Tagged[]>();
  for (const b of boxes) {
    const k = `${b.row.dim}:${b.row.depth}:${b.row.ticks ?? ""}`;
    const row = rows.get(k);
    if (row) row.push(b);
    else rows.set(k, [b]);
  }
  return [...rows.values()].some((r) => scoreLabels(r)[1] > 0);
}

/** Whether the drawn labels of one choice fail the check on a canvas of
 *  `size`: two in one row overlap, or one whose tick is on the canvas
 *  reaches past it (#1115). A label whose tick is off the canvas is the
 *  graphic's overflow, which no setting of its row can fix. */
function fails(boxes: readonly Tagged[], size: [number, number]): boolean {
  if (overlaps(boxes)) return true;
  const on = (v: number, n: number) => v >= -0.5 && v <= n + 0.5;
  return boxes.some((b) => {
    const { at, edge } = seatOf(b);
    const tick: [number, number] = [0, 0];
    tick[b.row.dim] = at;
    tick[1 - b.row.dim] = edge;
    if (!on(tick[0], size[0]) || !on(tick[1], size[1])) return false;
    const x = boxIn(b, 0);
    const past = (d: 0 | 1) =>
      (d === 0 ? x.minX : x.minY) < -0.5 ||
      (d === 0 ? x.maxX : x.maxY) > size[d] + 0.5;
    return past(0) || past(1);
  });
}

/** The labels of each layout, collected once for all its choices. */
const drawnLabels = new WeakMap<LayoutData, LabelBox[]>();

/** The drawn labels of a choice in a layout. */
function labelsOf(laid: LayoutData, c: AxisLabelChoice): Tagged[] {
  let all = drawnLabels.get(laid);
  if (all === undefined) {
    all = collectLabelBoxes(laid.child);
    drawnLabels.set(laid, all);
  }
  const mine = (t: Tag) =>
    c.kind === "ticks"
      ? t.ticks === c.key
      : t.dim === c.dim &&
        t.kind === "ordinal" &&
        (c.depth === undefined || t.depth === c.depth);
  return all.filter((b): b is Tagged => b.row !== undefined && mine(b.row));
}

/** An angle choice's test. A row is not solved on the layout in hand: a
 *  turn changes how far the row's end labels hang past the ends of its
 *  axis, so the room the next layout gives the axis, and so the space
 *  between its ticks. The row starts at its first angle and moves to the
 *  next while its drawn labels fail. */
function angleTest(c: AngleChoice): LabelTest<LayoutData> {
  return {
    pick: 0,
    failsIn: (laid) => fails(labelsOf(laid, c), [laid.width, laid.height]),
  };
}

/** A tick-step choice's test: its pick is solved on `r`, and its drawn
 *  labels are checked for overlap only. A step is how dense the ticks are,
 *  so only overlap moves it. A label that hangs past the canvas is the
 *  layout's room to give: dropping an end label to clear it would thin one
 *  axis and not its twin. */
function tickTest(
  r: LayoutData,
  c: TickChoice,
  alternatives: readonly unknown[]
): LabelTest<LayoutData> {
  return {
    pick: tickPick(r, c, alternatives),
    failsIn: (laid) => overlaps(labelsOf(laid, c)),
  };
}

/** The densest step whose labels, placed along the axis by the line from
 *  tick value to place that `r`'s drawn labels give, do not overlap. */
function tickPick(
  r: LayoutData,
  c: TickChoice,
  alternatives: readonly unknown[]
): number {
  const drawn = labelsOf(r, c).filter(
    (b) => b.row.value !== undefined && b.font !== undefined
  );
  if (drawn.length < 2) return 0;
  const pts = drawn.map((b) => ({ v: b.row.value!, ...seatOf(b) }));
  const n = pts.length;
  const mv = pts.reduce((s, p) => s + p.v, 0) / n;
  const ma = pts.reduce((s, p) => s + p.at, 0) / n;
  const sv = pts.reduce((s, p) => s + (p.v - mv) ** 2, 0);
  const slope = pts.reduce((s, p) => s + (p.v - mv) * (p.at - ma), 0) / sv;
  const { row, rel, font, rotate } = drawn[0];
  const edge = pts[0].edge;
  const i = alternatives.findIndex((step) => {
    if (step === undefined) return !overlaps(drawn);
    const boxes = ticksAtStep(c.lo, c.hi, step as number).map((v) => {
      const text = fmtNum(c.mirrored ? Math.abs(v) : v);
      const { width } = estimateTextDimensions(text, font!);
      return seated(row, rel, width, rotate, ma + slope * (v - mv), edge);
    });
    return !overlaps(boxes);
  });
  return i < 0 ? alternatives.length - 1 : i;
}

/** The tests of the choices of labels `line` met, read off `result`, the
 *  layout where each took its first alternative. */
export function labelTests(
  result: LayoutData,
  line: Straightline
): Map<unknown, LabelTest<LayoutData>> {
  const out = new Map<unknown, LabelTest<LayoutData>>();
  for (const m of line.met) {
    const c = m.labels as AxisLabelChoice | undefined;
    if (c === undefined) continue;
    out.set(
      m.key,
      c.kind === "angle" ? angleTest(c) : tickTest(result, c, m.alternatives)
    );
  }
  return out;
}
