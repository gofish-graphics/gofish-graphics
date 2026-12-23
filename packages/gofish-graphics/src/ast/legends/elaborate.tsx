// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Legends — /internals/frontend/legends
// </gofish-wiki>

import { breadthFirst, GoFishNode } from "../_node";
import { layer } from "../graphicalOperators/layer";
import { spanOver } from "../axes/axisSpan";
import { Constraint } from "../constraints";
import { NodeOperand, slotOf, type ConstraintRef } from "../constraints/shared";
import type { ChromeRing } from "../elaborationUtils";
import type { SharingPlan } from "../constraints/compose";
import type { ColorUnit } from "../_node";
import { keysDownTheScreen } from "../constraints/distribute";
import {
  isPattern,
  resolvedPattern,
  type ResolvedPattern,
  type PalettePaint,
  type ScalePatterns,
} from "../paint";
import { literal } from "../data";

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
    w: Math.max(SWATCH_SIZE, ...tiles.map((t) => SWATCH_TILES * t.w)),
    h: Math.max(SWATCH_SIZE, ...tiles.map((t) => SWATCH_TILES * t.h)),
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
  /** By default "start", or "end" with an `example`, which then stands on
   *  the plot's baseline. */
  align?: "start" | "center" | "end";
  title?: string;
  /** Hang the guides on one example of the chart's own mark
   *  (`legends/example.ts`) instead of listing them. */
  example?: true | LegendExample;
};

/** `legend: { example }`: the rows the example is drawn over, and its
 *  room. `true` is `{}`. */
export type LegendExample = {
  /** Picks the mark to draw: the first whose rows hold each of the
   *  record's values. Omitted, the first mark's. TODO(#1322): a predicate,
   *  which needs Python's function bridge. */
  where?: Record<string, unknown>;
  /** The example's width in pixels. A room stated (`w`, `h`) gives the
   *  lengths the example reads scales of their own, so they fit it; the rest
   *  is at the plot's scales. Omitted with `h`, it is drawn at the plot's scales. */
  w?: number;
  /** The example's height in pixels, as `w`. */
  h?: number;
};

export const DEFAULT_BLOCK: LegendBlock = { side: "right" };

/** Whether a block on `side` lays its legends out down the screen. */
export const blockDir = (side: LegendBlock["side"]): "x" | "y" =>
  side === "left" || side === "right" ? "y" : "x";

/** A legend block, made: one node, laid out by itself, whose pieces are
 *  placed against each other and never against the plot. */
export type BlockNode = {
  node: GoFishNode;
  /** The mark of the example the block's row stands on, if it has one: the
   *  block's bottom is this mark's, not that of a bracket or a text that
   *  reaches below it. */
  foot?: GoFishNode;
};

/** The boxes `node` draws its marks in, without the chrome around any of
 *  them: `node` itself, or, where a node inside it has chrome (the inner
 *  labels of a nested axis, the axes of a panel), the boxes of its
 *  children. */
function plotBoxes(node: GoFishNode): GoFishNode[] {
  const box = node.dressedBox();
  if (box._space !== undefined) return [box];
  const inside = box.children.flatMap((c) =>
    c instanceof GoFishNode ? [{ c, boxes: plotBoxes(c) }] : []
  );
  return inside.every(({ c, boxes }) => boxes.length === 1 && boxes[0] === c)
    ? [box]
    : inside.flatMap(({ boxes }) => boxes);
}

/**
 * The legend ring of `owner`'s chrome (see `elaborateChrome` in
 * axes/elaborate.tsx): its legend block, seated past the box inside the
 * ring (the owner with its axes and titles), on the block's `side`, and
 * aligned along it by `align`. "end" is the end of the plot itself
 * ({@link plotBoxes}): a block beside the plot then stands on the plot's
 * bottom edge and not on its axis labels.
 *
 * `owner` is the node the legend describes, its insides dressed and itself
 * not yet, and `top` is the top of the box in the axis order of the ring.
 */
export function legendRing(
  { node, foot }: BlockNode,
  owner: GoFishNode,
  block: LegendBlock,
  top: "start" | "end"
): ChromeRing {
  const { align = block.example === undefined ? "start" : "end" } = block;
  const dir = blockDir(block.side);
  const bottom = top === "start" ? "end" : "start";
  const [start, end] = dir === "y" ? [top, bottom] : ["start", "end"];
  // The block's side that faces the box is seated GAP past it.
  const boxFirst =
    dir === "y"
      ? block.side === "right"
      : (block.side === "top") === (top === "end");
  const plot =
    align === "end"
      ? spanOver(dir === "x" ? 0 : 1, plotBoxes(owner))
      : undefined;
  const along = (value: string, operands: ConstraintRef[]): unknown =>
    Constraint.align({ [dir]: value } as any, operands);
  return {
    nodes: plot === undefined ? [node] : [plot, node],
    constraints: (at, inner) => [
      Constraint.distribute(
        { dir: dir === "y" ? "x" : "y", spacing: LEGEND_CONTENT_GAP },
        boxFirst ? [inner, at(node)] : [at(node), inner]
      ),
      ...(plot === undefined
        ? [along(align === "center" ? "middle" : start, [inner, at(node)])]
        : [
            // The solve moves a child only where a constraint names it, and
            // the foot is inside the block: name the block too.
            along(end, [at(node)]),
            along(end, [
              at(plot),
              dir === "y" && foot !== undefined
                ? new NodeOperand(foot)
                : at(node),
            ]),
          ]),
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
    foot,
  }: {
    dir: "x" | "y";
    spacing: number;
    align: "start" | "middle" | "end";
    top: "start" | "end";
    /** A node aligned by a part of it, `at`, and not by its own box. */
    foot?: { of: GoFishNode; at: GoFishNode };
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
  const across = (operands: ConstraintRef[]): unknown =>
    Constraint.align({ [dir === "y" ? "x" : "y"]: align } as any, operands);
  await root.INTERNAL_relate([
    Constraint.position({ [dir]: 0, anchor: "start" }, [at(inOrder[0])]),
    Constraint.distribute({ dir, spacing }, inOrder.map(at)),
    // `foot.of` is named too, since only that moves it (`legendRing`).
    ...(foot === undefined ? [] : [across([at(foot.of)])]),
    across(
      nodes.map((n) => (n === foot?.of ? new NodeOperand(foot.at) : at(n)))
    ),
  ] as any);
  return root;
}

/** The legends of a block as one node: a column, each legend start-aligned
 *  (end-aligned on the left, so the column hugs the box), or a row aligned
 *  at its top. */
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
    align: dir === "x" ? top : side === "left" ? "end" : "start",
    top,
  });
}

/** An example and the legends beside it as one node: a row, its pieces
 *  level at the bottom, the example's read at the bottom of its `mark`. */
export const exampleRow = (
  example: { node: GoFishNode; mark: GoFishNode },
  list: GoFishNode,
  side: LegendBlock["side"],
  top: "start" | "end"
): Promise<GoFishNode> =>
  // The example is the piece nearest the plot.
  seat(side === "left" ? [list, example.node] : [example.node, list], {
    dir: "x",
    spacing: ENTRY_ROW_GAP,
    align: top === "start" ? "end" : "start",
    top,
    foot: { of: example.node, at: example.mark },
  });

/** `body` under the block's `title`, start-aligned. */
export const underTitle = (
  title: GoFishNode,
  body: GoFishNode,
  top: "start" | "end"
): Promise<GoFishNode> =>
  seat([title, body], { dir: "y", spacing: TITLE_GAP, align: "start", top });
