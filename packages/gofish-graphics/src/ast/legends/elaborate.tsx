// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Legends — /internals/frontend/legends
// </gofish-wiki>

import { breadthFirst, GoFishNode } from "../_node";
import { layer } from "../graphicalOperators/layer";
import { Constraint } from "../constraints";
import { slotOf } from "../constraints/shared";
import type { ChromeRing } from "../elaborationUtils";
import type { SharingPlan } from "../constraints/compose";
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
import { literal } from "../data";
import { maxOf } from "../../util/arrays";

/**
 * Legend elaboration: the legend block of a chart, the outermost ring of
 * its owner's chrome (`legendRing`, placed by `elaborateChrome`), so it
 * takes part in normal layout and its extent is measured, not reserved as
 * a constant. The legends in it are made by `legends/guides.ts`. The order
 * a palette's values are listed in and the size and paint of its samples
 * are here too.
 */

const SWATCH_SIZE = 10;
const LEGEND_CONTENT_GAP = 20; // gap between content and the legend column

const SWATCH_TILES = 2; // a pattern swatch shows at least this many tiles each way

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

/** What a swatch of `value` is filled with: the paint the scale maps the
 *  value to, a `literal`, so it is drawn as itself. A pattern is the one the
 *  scale built, but anchored to the box of the swatch rather than to the
 *  page, so each sample starts with a whole tile at its corner wherever it
 *  sits, while the marks keep the palette's own anchor. */
export function swatchPaint(unit: ColorUnit, value: unknown): unknown {
  const paint = unit.color?.get(value);
  const built =
    paint === undefined ? undefined : builtPattern(paint, unit.patterns);
  if (built === undefined) return literal(paint);
  return resolvedPattern({
    ...built,
    pattern: { ...built.pattern, anchor: "box" },
  });
}

/** The size of every sample of a palette's swatches, so the samples line up
 *  and their text starts at one x: `SWATCH_SIZE` square, or large enough to
 *  show `SWATCH_TILES` tiles of each pattern each way, so a coarse pattern
 *  reads as a pattern and not as a glyph. */
export function swatchSizeOf(
  unit: ColorUnit,
  patterns: readonly ResolvedPattern[]
): { w: number; h: number } {
  const tiles = [
    ...[...(unit.color?.values() ?? [])].map((paint) =>
      builtPattern(paint, unit.patterns)
    ),
    ...patterns,
  ].flatMap((built) => built?.tile ?? []);
  return {
    w: maxOf(
      tiles.map((t) => SWATCH_TILES * t.w),
      SWATCH_SIZE
    ),
    h: maxOf(
      tiles.map((t) => SWATCH_TILES * t.h),
      SWATCH_SIZE
    ),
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

const LEGEND_GAP = 14; // gap between the legends of a column
const ENTRY_ROW_GAP = 24; // gap between the legends of a row
const TITLE_GAP = 14; // gap between the title of a block and what is under it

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

/** `legend: { example }`: the rows the example is drawn over. `true` is
 *  `{}`. */
export type LegendExample = {
  /** Picks the mark to draw: the first whose rows hold each of the
   *  record's values. Omitted, the first mark's. TODO(#1322): a predicate,
   *  which needs Python's function bridge. */
  where?: Record<string, unknown>;
};

export const DEFAULT_BLOCK: LegendBlock = { side: "right", align: "start" };

/** Whether a block on `side` lays its legends out down the screen. */
export const blockDir = (side: LegendBlock["side"]): "x" | "y" =>
  side === "left" || side === "right" ? "y" : "x";

/**
 * The legend ring of `owner`'s chrome (see `elaborateChrome` in
 * axes/elaborate.tsx): `node`, its legend block, seated past the box inside
 * the ring (the owner with its axes and titles), on the block's `side`,
 * aligned along it by `align`. The block is laid out by itself, its pieces
 * against each other and never against the plot, and placed whole.
 *
 * `owner` is the node the legend describes, without its chrome; "top" is
 * read in the axis order of the rings around it.
 */
export function legendRing(
  node: GoFishNode,
  owner: GoFishNode,
  block: LegendBlock
): ChromeRing {
  const dir = blockDir(block.side);
  // The top of the box, in the axis order of the ring.
  const top = orientSide<"start" | "end">("start", wrapperDirection(owner));
  const bottom = top === "start" ? "end" : "start";
  const [start, end] = dir === "y" ? [top, bottom] : ["start", "end"];
  const along = { [dir]: { start, center: "middle", end }[block.align] };
  // The block's side that faces the box is seated GAP past it.
  const boxFirst =
    dir === "y"
      ? block.side === "right"
      : (block.side === "top") === (top === "end");
  return {
    nodes: [node],
    constraints: (at, inner) => [
      Constraint.distribute(
        { dir: dir === "y" ? "x" : "y", spacing: LEGEND_CONTENT_GAP },
        boxFirst ? [inner, at(node)] : [at(node), inner]
      ),
      Constraint.align(along as any, [inner, at(node)]),
    ],
  };
}

/** `nodes` as one node: a column down the screen or a row, `spacing`
 *  apart, aligned across it by `align`. It is a `layer` whose nodes are
 *  seated by `distribute` and `align`, so it lays out in the frame of the
 *  box it is beside: `top` is that frame's top (a spread down the screen
 *  would read top-down, and a bracket along x, which hangs its ticks toward
 *  the start of y, would flip in it). */
export async function seat(
  nodes: GoFishNode[],
  {
    dir,
    spacing,
    align,
    top,
  }: {
    dir: "x" | "y";
    spacing: number;
    align: "start" | "middle" | "end";
    top: "start" | "end";
  }
): Promise<GoFishNode> {
  const root = (await (layer as any)(nodes)) as GoFishNode;
  // The pieces give the group no type, or a list's categories would turn its
  // y top-down: each is a set of its own, as a ring's shapes are
  // (`wrapRing`), and the first is seated by a position, as a ring's content
  // is, so the group is no spread of them.
  root.INTERNAL_setSharing((children): SharingPlan => {
    const sets = children.map((_, k) => k + 1);
    return { sets: [sets, [...sets]], nested: [new Set(), new Set()] };
  });
  const at = slotOf(root);
  // Down the screen is toward the start of a y that grows upward.
  const inOrder = dir === "y" && top === "end" ? nodes.toReversed() : nodes;
  await root.INTERNAL_relate([
    Constraint.position({ [dir]: 0, anchor: "start" }, [at(inOrder[0])]),
    Constraint.distribute({ dir, spacing }, inOrder.map(at)),
    Constraint.align(
      { [dir === "y" ? "x" : "y"]: align } as any,
      nodes.map(at)
    ),
  ] as any);
  return root;
}

/** The pieces of a block, its legends and an example under them, as one
 *  node: a start-aligned column, or a row aligned at its top. */
export async function listNode(
  entries: GoFishNode[],
  side: LegendBlock["side"],
  top: "start" | "end"
): Promise<GoFishNode> {
  if (entries.length === 1) return entries[0];
  const dir = blockDir(side);
  return seat(entries, {
    dir,
    spacing: dir === "y" ? LEGEND_GAP : ENTRY_ROW_GAP,
    align: dir === "x" ? top : "start",
    top,
  });
}

/** `body` under a `title`, start-aligned, by default the block's. */
export const underTitle = (
  title: GoFishNode,
  body: GoFishNode,
  top: "start" | "end",
  spacing = TITLE_GAP
): Promise<GoFishNode> =>
  seat([title, body], { dir: "y", spacing, align: "start", top });
