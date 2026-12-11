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
import type { CategoricalScale, ColorScale } from "../gofish";
import { orientSide, wrapperDirection } from "../axisDirection";
import { keysDownTheScreen } from "../constraints/distribute";
import {
  isPattern,
  resolvedPattern,
  type PaintValue,
  type ResolvedPattern,
  type PalettePaint,
  type ScalePatterns,
} from "../paint";
import { DEFAULT_STYLE, DEFAULT_TONE } from "../roles";

/**
 * Legend elaboration: turn the resolved color scale into ordinary GoFish shapes
 * + constraints, the same way axes/elaborate.tsx turns an axis into
 * Rect/Text/Spread/Layer nodes. The legend is the outermost ring of its
 * owner's chrome (`legendRing`, placed by `elaborateChrome`), so it takes
 * part in normal layout and its extent is measured, not reserved as a
 * constant. The color scale is resolved once for the whole render, from the
 * root, so the root owns the legend.
 *
 * A **categorical** scale yields a swatch column (`legendColumn`); a
 * **continuous** (gradient) scale yields a colorbar (`legendColorbar`) — a
 * sampled gradient bar with tick labels pinned at d3 tick values. Both are pure
 * builders (the customization seam): a future public API can override how a
 * legend renders.
 */

// Visual constants — chosen to match the previous bespoke legend styling.
const SWATCH_SIZE = 10;
const SWATCH_LABEL_GAP = 5; // gap between a swatch and its label
const ROW_GAP = 8; // vertical gap between legend rows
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

/** What a swatch is filled with: the paint its scale maps the entry to. A
 *  color is drawn as it is (the legend reads its own scale, so it needs no
 *  binding); a pattern is the one the scale built for the entry, anchored
 *  to the swatch's own box, as a mark's `anchor: "box"` pattern is, so
 *  every swatch starts with a whole tile at its corner. */
function swatchFill(
  paint: PalettePaint,
  built: ResolvedPattern | undefined
): PaintValue {
  if (built === undefined) return paint as string;
  return resolvedPattern({
    ...built,
    pattern: { ...built.pattern, anchor: "box" },
  });
}

/** One entry: a swatch of `size` filled with `fill`, and its label after
 *  it. */
function legendRow(key: any, fill: PaintValue, size: Size): GoFishNode {
  return (Spread as any)(
    { dir: "x", spacing: SWATCH_LABEL_GAP, alignment: "middle" },
    [
      Rect({ ...size, fill }),
      Text({
        text: String(key),
        font: DEFAULT_STYLE.caption,
        fill: LABEL_COLOR,
      }),
    ]
  ) as GoFishNode;
}

/**
 * The swatch column: one row per entry of `colorMap`, in that order, top to
 * bottom (a `Spread({dir:"y"})` reads top-down). Every swatch of the column
 * is one size, the largest any entry needs each way (`swatchSize`), so the
 * swatches line up and the labels start at one x.
 */
export async function legendColumn(
  colorMap: Map<any, PalettePaint>,
  patterns?: ScalePatterns
): Promise<GoFishNode> {
  const entries = [...colorMap].map(([key, paint]) => ({
    key,
    paint,
    built: builtPattern(paint, patterns),
  }));
  const sizes = entries.map((e) => swatchSize(e.built));
  // With SWATCH_SIZE in the max, an empty column is not -Infinity wide.
  const size = {
    w: Math.max(SWATCH_SIZE, ...sizes.map((s) => s.w)),
    h: Math.max(SWATCH_SIZE, ...sizes.map((s) => s.h)),
  };
  const rows = entries.map(({ key, paint, built }) =>
    legendRow(key, swatchFill(paint, built), size)
  );
  // `Spread` returns a PromiseWithRender — await the real node.
  const col = (await (Spread as any)(
    { dir: "y", spacing: ROW_GAP, alignment: "start" },
    rows
  )) as GoFishNode;
  return col;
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

/** The categorical legend's entries in the order the column lists them, top
 *  to bottom: the order the plot lays them down the screen (see
 *  {@link seriesDownTheScreen}), else the color scale's order. */
function legendEntries(
  scale: CategoricalScale,
  content: GoFishNode
): Map<any, PalettePaint> {
  const colorMap = scale.color;
  const order = seriesDownTheScreen(content, scale.fields ?? new Set());
  if (order === undefined) return colorMap;
  const byKey = new Map([...colorMap.keys()].map((k) => [String(k), k]));
  const keys = [
    ...order.filter((k) => byKey.has(k)).map((k) => byKey.get(k)),
    ...[...colorMap.keys()].filter((k) => !order.includes(String(k))),
  ];
  return new Map(keys.map((k) => [k, colorMap.get(k)!]));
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
const ENTRY_SWATCH_GAP = 14; // gap between the entry and the swatches below

/**
 * A length entry: a bracket (a line with a short tick at each end) whose
 * length is the entry's amount as DATA, `datum(amount)`, and its label.
 * The bracket is an ordinary shape with a data length: it takes the σ of
 * the scope it sits in, as every data-sized shape does, and claims that
 * many pixels, so the legend column's claim is a claim in σ and the fit
 * solves the plot's room and the entry's length together.
 */
async function lengthEntryNode(e: LengthEntry): Promise<GoFishNode> {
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

/**
 * The legend ring of `owner`'s chrome (see `elaborateChrome` in
 * axes/elaborate.tsx): one column of entries, one per scale that has no
 * place in the plot, seated just right of the box inside the ring (the
 * owner with its axes and titles) and top-aligned with it. Length entries
 * head the column (`lengthEntryNode`), and each color scale's swatch
 * column, or its colorbar for a continuous (gradient) scale, hangs below
 * them, in the order the scales were first seen.
 *
 * `owner` is the node the legend describes, without its chrome: a
 * categorical legend lists its entries in the order `owner` lays them down
 * the screen, when it does (see `seriesDownTheScreen`), and "top" is read in
 * the axis order of the rings around it.
 */
export async function legendRing(
  scales: {
    colors: ColorScale[];
    lengths: LengthEntry[];
  },
  owner: GoFishNode
): Promise<ChromeRing | undefined> {
  const { colors, lengths } = scales;
  const entries = await Promise.all(lengths.map(lengthEntryNode));
  // One entry per color scale: a scope keys a scale per unit.
  for (const color of colors)
    entries.push(
      "scaleFn" in color
        ? await legendColorbar(color.scaleFn, color.domain)
        : await legendColumn(legendEntries(color, owner), color.patterns)
    );
  if (entries.length === 0) return undefined;
  // The legend tops out with the content.
  const top = orientSide<"start" | "end">("start", wrapperDirection(owner));
  // Down the screen is toward the start of a y that grows upward.
  const down = top === "end" ? [...entries].reverse() : entries;
  return {
    nodes: entries,
    constraints: (at, inner) => [
      // Seat the column just right of the full box inside (incl. axis labels
      // and titles).
      Constraint.distribute({ dir: "x", spacing: LEGEND_CONTENT_GAP }, [
        inner,
        at(entries[0]),
      ]),
      // Top-align the column with the box's top.
      Constraint.align({ y: top }, [inner, at(entries[0])]),
      // The rest of the column, start-aligned under the first entry.
      ...(entries.length > 1
        ? [
            Constraint.align({ x: "start" }, entries.map(at)),
            Constraint.distribute(
              { dir: "y", spacing: ENTRY_SWATCH_GAP },
              down.map(at)
            ),
          ]
        : []),
    ],
  };
}
