// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Legends — /internals/frontend/legends
// </gofish-wiki>

import { breadthFirst, GoFishNode } from "../_node";
import { layer } from "../graphicalOperators/layer";
import { ref } from "../shapes/ref";
import { Constraint } from "../constraints";
import { NodeOperand, slotOf, type ConstraintRef } from "../constraints/shared";
import type { ChromeRing } from "../elaborationUtils";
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

/**
 * Legend elaboration: the legend block of a chart, the outermost ring of
 * its owner's chrome (`legendRings`, placed by `elaborateChrome`), so it
 * takes part in normal layout and its extent is measured, not reserved as
 * a constant. The legends in it are made by `legends/guides.ts`. The order
 * a palette's values are listed in and the size and paint of its samples
 * are here too.
 */

const SWATCH_SIZE = 10;
const LEGEND_CONTENT_GAP = 20; // gap between content and the legend column
// An example is a mark like the plot's, so it is set farther apart.
const EXAMPLE_CONTENT_GAP = 56;
const EXAMPLE_LIST_GAP = 48; // between the example and the legends beside it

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

export const DEFAULT_BLOCK: LegendBlock = { side: "right", align: "start" };

/** Whether a block on `side` lays its legends out down the screen. */
export const blockDir = (side: LegendBlock["side"]): "x" | "y" =>
  side === "left" || side === "right" ? "y" : "x";

/** The parts of a legend block, each seated in the owner's ring: the `list`
 *  of its legends, and, when they are hung on an example of the mark, the
 *  `example` with the guides on it, the `mark` in it, and the block's
 *  `title`. A list with no example beside it has its title in it. */
export type LegendParts = {
  list?: GoFishNode;
  example?: GoFishNode;
  title?: GoFishNode;
};

/**
 * The legend rings of `owner`'s chrome (see `elaborateChrome` in
 * axes/elaborate.tsx): its legend block, seated past the box inside
 * the ring (the owner with its axes and titles), on the block's `side`, its
 * list aligned along it by `align`. An example stands between the box and
 * the list, the bottom of its `mark` on the bottom of the owner itself, so
 * a mark drawn at the plot's scales stands on the plot's baseline. The title
 * over them is a ring of its own, at the top of all that is inside it: each
 * part keeps a line of its own top free for it (`exampleParts`), so it is
 * level with the plot's top and runs into no part, however tall.
 *
 * `owner` is the node the legend describes, without its chrome; "top" is
 * read in the axis order of the rings around it.
 */
export function legendRings(
  { list, example, title }: LegendParts,
  mark: GoFishNode | undefined,
  owner: GoFishNode,
  block: LegendBlock
): ChromeRing[] {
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
  const past = (spacing: number, a: ConstraintRef, b: ConstraintRef): unknown =>
    Constraint.distribute(
      { dir: dir === "y" ? "x" : "y", spacing },
      boxFirst ? [a, b] : [b, a]
    );
  // The owner itself, inside its axes and titles.
  const plot = ref(owner) as unknown as GoFishNode;
  const parts = [example, list].filter((n) => n !== undefined);
  const rings: ChromeRing[] = [
    {
      nodes: example === undefined ? parts : [plot, ...parts],
      constraints: (at, inner) => [
        ...(example === undefined
          ? []
          : [
              past(EXAMPLE_CONTENT_GAP, inner, at(example)),
              // The solve moves a child only where a constraint names it, and
              // the mark is a part of the example: name the example too, so
              // it goes where its mark does.
              Constraint.align({ y: bottom }, [at(example)]),
              Constraint.align({ y: bottom }, [
                at(plot),
                new NodeOperand(mark!),
              ]),
            ]),
        ...(list === undefined
          ? []
          : [
              example === undefined
                ? past(LEGEND_CONTENT_GAP, inner, at(list))
                : past(EXAMPLE_LIST_GAP, at(example), at(list)),
              Constraint.align(along as any, [inner, at(list)]),
            ]),
      ],
    },
  ];
  if (title !== undefined) {
    // The part the block starts with, left to right.
    const first = boxFirst ? parts[0] : parts.at(-1)!;
    rings.push({
      nodes: [title],
      constraints: (at, inner) => [
        Constraint.align({ x: "start" }, [new NodeOperand(first), at(title)]),
        Constraint.align({ y: top }, [inner, at(title)]),
      ],
    });
  }
  return rings;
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
  const at = slotOf(root);
  // Down the screen is toward the start of a y that grows upward.
  const inOrder = dir === "y" && top === "end" ? nodes.toReversed() : nodes;
  await root.INTERNAL_relate([
    Constraint.distribute({ dir, spacing }, inOrder.map(at)),
    Constraint.align(
      { [dir === "y" ? "x" : "y"]: align } as any,
      nodes.map(at)
    ),
  ]);
  return root;
}

/** The legends of a block as one node: a column, each legend start-aligned
 *  (end-aligned on the left, so the column hugs the box), or a row aligned
 *  at its top. */
export async function blockNode(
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
