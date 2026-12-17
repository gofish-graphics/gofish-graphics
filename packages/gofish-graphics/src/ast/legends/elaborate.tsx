// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Legends — /internals/frontend/legends
// </gofish-wiki>

import { breadthFirst, GoFishNode } from "../_node";
import { Text } from "../shapes/text";
import { layer } from "../graphicalOperators/layer";
import { Constraint } from "../constraints";
import { slotOf } from "../constraints/shared";
import type { ChromeRing } from "../elaborationUtils";
import { tickStep } from "d3-array";
import type { ColorUnit } from "../_node";
import { orientSide, wrapperDirection } from "../axisDirection";
import { keysDownTheScreen } from "../constraints/distribute";
import {
  isPattern,
  resolvedPattern,
  type ResolvedPattern,
  type PaintValue,
  type PalettePaint,
  type ScalePatterns,
} from "../paint";
import { DEFAULT_STYLE, DEFAULT_TONE } from "../roles";
import { formatRgb, parse as parseColor } from "../../colorModes";

/**
 * Legend elaboration: the legend block of a chart, the outermost ring of
 * its owner's chrome (`legendRing`, placed by `elaborateChrome`), so it
 * takes part in normal layout and its extent is measured, not reserved as
 * a constant. Each legend in it is the node its field's `Legend` member
 * draws (`legends/members.ts`). The order and the sample size
 * `Legend.swatches()` reads are here, and the round amount a length's
 * `Legend.bracket()` shows (`entryAmount`).
 */

// Visual constants — chosen to match the previous bespoke legend styling.
const SWATCH_SIZE = 10;
const LABEL_COLOR = DEFAULT_TONE.muted;
const LEGEND_CONTENT_GAP = 20; // gap between content and the legend column
// An example is a mark like the plot's, so it is set farther apart.
const EXAMPLE_CONTENT_GAP = 56;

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

/** What a swatch of `value` is filled with when its scale's palette holds
 *  patterns: the paint the scale maps the value to, written so it is drawn
 *  as itself. A pattern is the one the scale built, but anchored to the
 *  box of the swatch rather than to the page, so each sample starts with a
 *  whole tile at its corner wherever it sits, while the marks keep the
 *  palette's own anchor. A color is written in `rgb()`, a literal color
 *  (a named one, `"steelblue"`, would read as a category). */
export function swatchPaint(unit: ColorUnit, value: unknown): PaintValue {
  const paint = unit.color?.get(value);
  const built =
    paint === undefined ? undefined : builtPattern(paint, unit.patterns);
  if (built === undefined) {
    const color = typeof paint === "string" ? parseColor(paint) : undefined;
    return (color === undefined ? paint : formatRgb(color)) as PaintValue;
  }
  return resolvedPattern({
    ...built,
    pattern: { ...built.pattern, anchor: "box" },
  });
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

/** The amount a length entry shows for a length scale of width `width`: a
 *  round number near a quarter of it, the step d3 ticks the width at in
 *  about four steps (`tickStep`, the nicing numeric ticks use). */
export const entryAmount = (width: number): number =>
  width > 0 ? tickStep(0, width, 4) : 0;

const ENTRY_SWATCH_GAP = 14; // gap between the legends of a column
const ENTRY_ROW_GAP = 24; // gap between the legends of a row

/** Where a chart's legend block sits: the `side` of the box it is seated
 *  past, and how it is aligned along that side (`start` is the top of a
 *  side column and the left of a row), with an optional title above its
 *  legends. */
export type LegendBlock = {
  side: "right" | "left" | "top" | "bottom";
  align: "start" | "center" | "end";
  title?: string;
  /** Hang the guides on one example of the chart's own mark
   *  (`legends/example.ts`) instead of listing them. */
  example?: true | LegendExample;
};

/** `legend: { example }`: the rows the example is drawn over, and its
 *  room. `true` is `{}`: GoFish picks the rows. */
export type LegendExample = {
  /** The rows of the chart the example draws: those that hold each of the
   *  record's values. Omitted, the rows of the mark whose bound values sit
   *  nearest the middle of each field. TODO(#1322): a predicate, which
   *  needs Python's function bridge. */
  where?: Record<string, unknown>;
  /** The example's width in pixels. A room stated (`w`, `h`) gives the
   *  example scales of its own, so its lengths fit it; its colors are the
   *  plot's. Omitted with `h`, it is drawn at the plot's scales. */
  w?: number;
  /** The example's height in pixels, as `w`. */
  h?: number;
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
  // An example's title heads the example itself (`exampleNode`).
  if (block.title !== undefined && block.example === undefined)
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
          {
            dir: dir === "y" ? "x" : "y",
            spacing:
              block.example === undefined
                ? LEGEND_CONTENT_GAP
                : EXAMPLE_CONTENT_GAP,
          },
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
export async function blockNode(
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
