// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Legends — /internals/frontend/legends
// </gofish-wiki>

import { breadthFirst, GoFishNode } from "../_node";
import { Rect } from "../shapes/rect";
import { Text } from "../shapes/text";
import { Spread } from "../graphicalOperators/spread";
import { layer } from "../graphicalOperators/layer";
import { Constraint } from "../constraints";
import { slotOf } from "../constraints/shared";
import { fmtNum, type ChromeRing } from "../elaborationUtils";
import { ticks as d3Ticks, tickStep } from "d3-array";
import { datum } from "../data";
import type { ColorUnit } from "../_node";
import { orientSide, wrapperDirection } from "../axisDirection";
import { keysDownTheScreen } from "../constraints/distribute";
import {
  isPattern,
  resolvedPattern,
  type ResolvedPattern,
  type PalettePaint,
  type ScalePatterns,
} from "../paint";
import { DEFAULT_STYLE, DEFAULT_TONE } from "../roles";

/**
 * Legend elaboration: the legend block of a chart, the outermost ring of
 * its owner's chrome (`legendRing`, placed by `elaborateChrome`), so it
 * takes part in normal layout and its extent is measured, not reserved as
 * a constant. Each legend in it is the node its field's `Legend` member
 * draws (`legends/members.ts`): the bodies of a gradient's colorbar
 * (`legendColorbar`) and a length's bracket (`lengthEntryNode`) are here,
 * as are the order and the sample size `Legend.swatches()` reads.
 */

// Visual constants — chosen to match the previous bespoke legend styling.
const SWATCH_SIZE = 10;
const LABEL_COLOR = DEFAULT_TONE.muted;
const LEGEND_CONTENT_GAP = 20; // gap between content and the legend column

const SWATCH_TILES = 2; // a pattern swatch shows at least this many tiles each way

type Size = { w: number; h: number };

/** The pattern the scale built for a palette entry whose paint is a
 *  pattern, or undefined for a color. The scale builds every pattern its
 *  palette holds (`layoutPatterns`), so one it did not build fails here. */
function builtPattern(
  paint: PalettePaint,
  patterns: ScalePatterns | undefined
): ResolvedPattern | undefined {
  if (!isPattern(paint)) return undefined;
  const built = patterns?.get(paint);
  if (built?.tile === undefined)
    throw new Error(
      "[gofish] a legend swatch's pattern was not built by the color scale"
    );
  return built;
}

/** `unit` as a legend draws it: the same scale, its patterns anchored to
 *  the box of each shape they fill rather than to the page, so each
 *  sample starts with a whole tile at its corner wherever it sits, while
 *  the marks keep the palette's own anchor. */
export function asLegendDraws(unit: ColorUnit): ColorUnit {
  if (unit.patterns === undefined || unit.patterns.size === 0) return unit;
  return {
    ...unit,
    patterns: new Map(
      [...unit.patterns].map(([paint, built]) => [
        paint,
        resolvedPattern({
          ...built,
          pattern: { ...built.pattern, anchor: "box" },
        }),
      ])
    ) as ScalePatterns,
  };
}

/** The size a swatch needs: a color's (`built` undefined) is `SWATCH_SIZE`
 *  square; a pattern's grows to show at least `SWATCH_TILES` of its tiles
 *  each way, so a coarse pattern reads as a pattern and not as a glyph. */
function swatchSize(built: ResolvedPattern | undefined): Size {
  const tile = built?.tile;
  return {
    w: Math.max(SWATCH_SIZE, SWATCH_TILES * (tile?.w ?? 0)),
    h: Math.max(SWATCH_SIZE, SWATCH_TILES * (tile?.h ?? 0)),
  };
}

/** The size of every sample of a palette's swatches: the largest any
 *  value needs each way (`swatchSize`), so the samples line up and their
 *  text starts at one x. */
export function swatchSizeOf(unit: ColorUnit): Size {
  const sizes = [...(unit.color?.values() ?? [])].map((paint) =>
    swatchSize(builtPattern(paint, unit.patterns))
  );
  // With SWATCH_SIZE in the max, an empty column is not -Infinity wide.
  return {
    w: Math.max(SWATCH_SIZE, ...sizes.map((s) => s.w)),
    h: Math.max(SWATCH_SIZE, ...sizes.map((s) => s.h)),
  };
}

/**
 * The order the plot lays its color series down the screen, when it lays
 * them out along y: the chain of the outermost operator that splits by a
 * field the color scale encodes (its parts record that field as
 * `__splitBy`), top to bottom, as that chain reports them
 * ({@link keysDownTheScreen}). Undefined when no such operator lays its parts
 * out down the screen; the legend then keeps the color scale's order.
 */
function seriesDownTheScreen(
  content: GoFishNode,
  fields: ReadonlySet<string>
): string[] | undefined {
  for (const n of breadthFirst(content)) {
    const splitsByColor = n.children.some((c) =>
      fields.has((c as { __splitBy?: string }).__splitBy as string)
    );
    if (!splitsByColor) continue;
    const keys = keysDownTheScreen(n);
    if (keys !== undefined) return keys;
  }
  return undefined;
}

/** A palette's values in the order its swatches list them, top to
 *  bottom: the order the plot lays them down the screen (see
 *  {@link seriesDownTheScreen}), else the scale's order. */
export function legendOrder(unit: ColorUnit, content: GoFishNode): unknown[] {
  const values = [...unit.color!.keys()];
  const order = seriesDownTheScreen(content, unit.fields ?? new Set());
  if (order === undefined) return values;
  const byKey = new Map(values.map((k) => [String(k), k]));
  return [
    ...order.filter((k) => byKey.has(k)).map((k) => byKey.get(k)),
    ...values.filter((k) => !order.includes(String(k))),
  ];
}

// Colorbar constants.
const BAR_WIDTH = 14;
const BAR_HEIGHT = 120;
const BAND_COUNT = 40; // gradient sampling resolution (≈3px bands → reads smooth)
const BAND_OVERLAP = 1; // px each band overhangs the next, so no sub-pixel seam shows
const COLORBAR_TICK_COUNT = 5;
const TICK_MARK_LEN = 4;
const BAR_LABEL_GAP = 4; // gap between a tick mark and its label

/**
 * The colorbar: a vertical gradient bar sampled from `scaleFn` over `domain`,
 * with tick labels pinned at the domain endpoints plus d3 "nice" ticks between
 * them. The bar is a continuous value axis: a `layer` `BAR_HEIGHT` px tall
 * whose shapes are pinned at DATA values (`datum(v)`), so its y is continuous
 * and grows upward (see `axisDirection.ts`), and the domain max is at the top.
 * It holds `BAND_COUNT` thin band `Rect`s, each pinned by its bottom edge (the
 * `start` of the upward y) at its slice's low value and showing the value at
 * its center, plus a tick mark + label per tick. Each band overhangs the next
 * by `BAND_OVERLAP` px (the next band, drawn on top, hides the seam) so the
 * bar reads as a smooth gradient rather than discrete bands. The layer's bbox
 * is the union of these, so the colorbar is measured by normal layout exactly
 * like the swatch column.
 */
export async function legendColorbar(
  scaleFn: (v: number) => string,
  domain: [number, number]
): Promise<GoFishNode> {
  const [min, max] = domain;
  // A one-value domain still needs a span to lay the bar out over.
  const span = max === min ? 1 : max - min;
  const bandSpan = span / BAND_COUNT;

  const bandH = BAR_HEIGHT / BAND_COUNT;
  const bands = Array.from({ length: BAND_COUNT }, (_, i) =>
    Rect({
      w: BAR_WIDTH,
      h: bandH + BAND_OVERLAP,
      fill: scaleFn(min + (i + 0.5) * bandSpan),
    })
  );

  // Always show the domain endpoints; fill in d3 "nice" ticks strictly between.
  const tickValues =
    max === min
      ? [min]
      : [
          min,
          ...d3Ticks(min, max, COLORBAR_TICK_COUNT).filter(
            (t) => t > min && t < max
          ),
          max,
        ];
  const tickMarks = tickValues.map(() =>
    Rect({ w: TICK_MARK_LEN, h: 1, fill: LABEL_COLOR })
  );
  const tickLabels = tickValues.map((v) =>
    Text({
      text: fmtNum(v),
      font: DEFAULT_STYLE.caption,
      fill: LABEL_COLOR,
    })
  );

  const root = (await (layer as any)({ h: BAR_HEIGHT }, [
    ...bands,
    ...tickMarks,
    ...tickLabels,
  ])) as GoFishNode;

  const at = slotOf(root);
  const cs: any[] = [];
  // Bands: centered in the bar column (x), pinned by their bottom edge at
  // their slice's low value (y) and stacked bottom→top to fill the bar.
  // Each band overhangs upward by BAND_OVERLAP; the next band (drawn on
  // top) covers that overhang, so no sub-pixel seam shows between bands.
  // (x uses anchor "middle", y uses "start" — separate constraints since
  // one shared anchor can't do both.)
  bands.forEach((band, i) => {
    cs.push(
      Constraint.position({ x: BAR_WIDTH / 2, anchor: "middle" }, [at(band)])
    );
    cs.push(
      Constraint.position({ y: datum(min + i * bandSpan), anchor: "start" }, [
        at(band),
      ])
    );
  });
  // Ticks + labels pinned at their value. x and y are pinned by separate
  // position constraints so the label can sit start-aligned in x while
  // staying middle-aligned in y (one shared anchor can't do both).
  tickValues.forEach((v, i) => {
    cs.push(
      Constraint.position(
        { x: BAR_WIDTH + TICK_MARK_LEN / 2, y: datum(v), anchor: "middle" },
        [at(tickMarks[i])]
      )
    );
    cs.push(
      Constraint.position({ y: datum(v), anchor: "middle" }, [
        at(tickLabels[i]),
      ])
    );
    cs.push(
      Constraint.position(
        { x: BAR_WIDTH + TICK_MARK_LEN + BAR_LABEL_GAP, anchor: "start" },
        [at(tickLabels[i])]
      )
    );
  });
  await root.INTERNAL_relate(cs);

  return root;
}

/** A length scale's entry: the axis its lengths lie along, a round amount
 *  of it, and its label. */
export type LengthEntry = { dim: 0 | 1; amount: number; label: string };

/** The amount a length entry shows for a length scale of width `width`: a
 *  round number near a quarter of it, the step d3 ticks the width at in
 *  about four steps (`tickStep`, the nicing numeric ticks use). */
export const entryAmount = (width: number): number =>
  width > 0 ? tickStep(0, width, 4) : 0;

const ENTRY_TICK = 6; // length of the tick at each end of the bracket
const ENTRY_LABEL_GAP = 4; // gap between the bracket and its label
const ENTRY_SWATCH_GAP = 14; // gap between the legends of a column
const ENTRY_ROW_GAP = 24; // gap between the legends of a row

/**
 * A length entry: a bracket (a line with a short tick at each end) whose
 * length is the entry's amount as DATA, `datum(amount)`, and its label.
 * The bracket is an ordinary shape with a data length: it takes the σ of
 * the scope it sits in, as every data-sized shape does, and claims that
 * many pixels, so the legend column's claim is a claim in σ and the fit
 * solves the plot's room and the entry's length together.
 */
export async function lengthEntryNode(e: LengthEntry): Promise<GoFishNode> {
  const along = e.dim === 1 ? "y" : "x";
  const across = e.dim === 1 ? "x" : "y";
  const line = Rect(
    e.dim === 1
      ? { w: 1, h: datum(e.amount), fill: LABEL_COLOR }
      : { w: datum(e.amount), h: 1, fill: LABEL_COLOR }
  );
  const ticks = [0, 1].map(() =>
    Rect(
      e.dim === 1
        ? { w: ENTRY_TICK, h: 1, fill: LABEL_COLOR }
        : { w: 1, h: ENTRY_TICK, fill: LABEL_COLOR }
    )
  );
  const bracket = (await (layer as any)([line, ...ticks])) as GoFishNode;
  const at = slotOf(bracket);
  await bracket.INTERNAL_relate([
    // The ticks hang from the line, one at each end, on the side the label
    // is on.
    Constraint.align({ [across]: "start" } as any, [
      at(line),
      at(ticks[0]),
      at(ticks[1]),
    ]),
    Constraint.align({ [along]: "start" } as any, [at(line), at(ticks[0])]),
    Constraint.align({ [along]: "end" } as any, [at(line), at(ticks[1])]),
  ]);
  const text = Text({
    text: e.label,
    font: DEFAULT_STYLE.caption,
    fill: LABEL_COLOR,
  });
  // The label sits past the bracket's ticks, across from its middle.
  return (await (Spread as any)(
    { dir: "x", spacing: ENTRY_LABEL_GAP, alignment: "middle" },
    [bracket, text]
  )) as GoFishNode;
}

/** Where a chart's legend block sits: the `side` of the box it is seated
 *  past, and how it is aligned along that side (`start` is the top of a
 *  side column and the left of a row), with an optional title above its
 *  legends. */
export type LegendBlock = {
  side: "right" | "left" | "top" | "bottom";
  align: "start" | "center" | "end";
  title?: string;
};

export const DEFAULT_BLOCK: LegendBlock = { side: "right", align: "start" };

/** Whether a block on `side` lays its legends out down the screen. */
export const blockDir = (side: LegendBlock["side"]): "x" | "y" =>
  side === "left" || side === "right" ? "y" : "x";

/**
 * The legend ring of `owner`'s chrome (see `elaborateChrome` in
 * axes/elaborate.tsx): its legends, one node each, in a block seated past
 * the box inside the ring (the owner with its axes and titles), on the
 * block's `side`, aligned along it by `align`. A block beside the box is a
 * column of legends, start-aligned (end-aligned on the left, so it hugs
 * the box); one above or below it is a row, aligned at its top. The title,
 * if any, heads the block.
 *
 * `owner` is the node the legend describes, without its chrome; "top" is
 * read in the axis order of the rings around it.
 */
export async function legendRing(
  legends: GoFishNode[],
  owner: GoFishNode,
  block: LegendBlock = DEFAULT_BLOCK
): Promise<ChromeRing | undefined> {
  if (legends.length === 0) return undefined;
  const entries = [...legends];
  if (block.title !== undefined)
    entries.unshift(
      Text({
        text: block.title,
        font: DEFAULT_STYLE.label,
        fill: LABEL_COLOR,
      })
    );
  const dir = blockDir(block.side);
  // The top of the box, in the axis order of the ring.
  const top = orientSide<"start" | "end">("start", wrapperDirection(owner));
  const bottom = top === "start" ? "end" : "start";
  const node = await blockNode(entries, block.side, top);
  const along =
    dir === "y"
      ? { y: { start: top, center: "middle", end: bottom }[block.align] }
      : { x: { start: "start", center: "middle", end: "end" }[block.align] };
  // The block's side that faces the box is seated GAP past it.
  const [before, after] =
    block.side === "right"
      ? (["inner", "block"] as const)
      : block.side === "left"
        ? (["block", "inner"] as const)
        : (block.side === "top") === (top === "end")
          ? (["inner", "block"] as const)
          : (["block", "inner"] as const);
  return {
    nodes: [node],
    constraints: (at, inner) => {
      const pick = (k: "inner" | "block") => (k === "inner" ? inner : at(node));
      return [
        Constraint.distribute(
          { dir: dir === "y" ? "x" : "y", spacing: LEGEND_CONTENT_GAP },
          [pick(before), pick(after)]
        ),
        Constraint.align(along as any, [inner, at(node)]),
      ];
    },
  };
}

/** The legends of a block as one node: a column down the screen, each
 *  legend start-aligned (end-aligned on the left, so the column hugs the
 *  box), or a row aligned at its top. The block is a `layer` whose legends
 *  are seated by `distribute` and `align`, so it lays out in the frame of
 *  the box it is beside, as one legend alone is: `top` is that frame's top
 *  (a spread down the screen would read top-down, and a bracket along x,
 *  which hangs its ticks toward the start of y, would flip in it). */
async function blockNode(
  entries: GoFishNode[],
  side: LegendBlock["side"],
  top: "start" | "end"
): Promise<GoFishNode> {
  if (entries.length === 1) return entries[0];
  const dir = blockDir(side);
  const root = (await (layer as any)(entries)) as GoFishNode;
  const at = slotOf(root);
  // Down the screen is toward the start of a y that grows upward.
  const inOrder =
    dir === "y" && top === "end" ? [...entries].reverse() : entries;
  await root.INTERNAL_relate([
    Constraint.distribute(
      { dir, spacing: dir === "y" ? ENTRY_SWATCH_GAP : ENTRY_ROW_GAP },
      inOrder.map(at)
    ),
    dir === "y"
      ? Constraint.align(
          { x: side === "left" ? "end" : "start" },
          entries.map(at)
        )
      : Constraint.align({ y: top }, entries.map(at)),
  ]);
  return root;
}
