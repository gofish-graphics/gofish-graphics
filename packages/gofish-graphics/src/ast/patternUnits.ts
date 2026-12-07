// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Rendering — /internals/core/rendering
// </gofish-wiki>

/**
 * The marks of patterns (`families/pattern.ts`, `ast/paint.ts`): the named
 * members as the general member they are cases of, a pattern's unit built
 * over the rows of the mark it paints, and every pattern of a render laid
 * out. This module builds marks, so the engine imports it only when a render
 * has a pattern (`resolveChannelAccessors`, `layout()`).
 *
 * `lines`, `cross`, `dots` and `solid` are each a plain function that returns
 * `Pattern.repeat(...)` of ordinary marks, with the defaults of gofish-ir's
 * `STRATEGIES.Pattern`; the engine knows only the repeat.
 */
import {
  repeat,
  type CrossPattern,
  type DotsPattern,
  type LinesPattern,
  type Pattern,
  type RepeatPattern,
  type SolidPattern,
} from "../families/pattern";
import { circle, layer, rect } from "./marks/chart";
import { markContext, NO_ROWS, resolveMarkResult } from "./marks/markResult";
import { inferColor } from "./channels";
import type { GoFishNode, RenderSession } from "./_node";
import type { DisplayList } from "gofish-ir";
import {
  isPattern,
  isResolvedPattern,
  resolvedPattern,
  strip,
  tileOf,
  type ResolvedPattern,
  type ScalePaint,
} from "./paint";

/** A color option of a pattern, as a mark's `fill` takes it. */
type Color = string;

/** `lines`: one horizontal line of `width` per tile, as long as the tile,
 *  so the copies join into lines `gap` apart. */
const lines = ({
  angle = 45,
  gap = 6,
  width = 1,
  color = "black",
  background,
  anchor,
}: LinesPattern): RepeatPattern =>
  repeat(rect({ w: gap, h: width, fill: color as Color }), {
    spacing: [0, gap - width],
    angle,
    background: background as Color | undefined,
    anchor,
  });

/** `cross`: a horizontal and a vertical line from one corner of each
 *  `gap`-square tile. */
const cross = ({
  angle = 45,
  gap = 6,
  width = 1,
  color = "black",
  background,
  anchor,
}: CrossPattern): RepeatPattern =>
  repeat(
    layer([
      rect({ x: 0, y: 0, w: gap, h: width, fill: color as Color }),
      rect({ x: 0, y: 0, w: width, h: gap, fill: color as Color }),
    ]),
    { angle, background: background as Color | undefined, anchor }
  );

/** `dots`: one dot per `gap`-square tile. */
const dots = ({
  gap = 6,
  r = 1,
  color = "black",
  background,
  anchor,
}: DotsPattern): RepeatPattern =>
  repeat(circle({ r, fill: color as Color }), {
    spacing: gap - 2 * r,
    background: background as Color | undefined,
    anchor,
  });

/** `solid`: one square of `color` per tile, edge to edge. */
const solid = ({
  color = "black",
  background,
  anchor,
}: SolidPattern): RepeatPattern =>
  repeat(rect({ w: 8, h: 8, fill: color as Color }), {
    background: background as Color | undefined,
    anchor,
  });

/** A pattern as the general member it is a case of. */
export function asRepeat(p: Pattern): RepeatPattern {
  switch (p.kind) {
    case "repeat":
      return p;
    case "lines":
      return lines(p);
    case "cross":
      return cross(p);
    case "dots":
      return dots(p);
    case "solid":
      return solid(p);
  }
}

/** Build a pattern's unit over `rows`, the rows of the mark it paints, as
 *  any mark is built over them. */
export async function resolvePattern(
  p: Pattern,
  rows: readonly unknown[] = NO_ROWS
): Promise<ResolvedPattern> {
  const pattern = asRepeat(p);
  const unit = await resolveMarkResult(
    pattern.unit,
    markContext(undefined),
    rows
  );
  const background =
    pattern.background === undefined
      ? undefined
      : inferColor(pattern.background, rows as Record<string, unknown>[]);
  return resolvedPattern({ pattern, unit, background });
}

/** The patterns a subtree paints with, from each node's color seed. */
function patternsIn(node: GoFishNode, out: Set<ResolvedPattern>): void {
  if (isResolvedPattern(node.color)) out.add(node.color);
  for (const c of node.children)
    if ("children" in c) patternsIn(c as GoFishNode, out);
}

/**
 * Lay out every pattern a render paints with: those of the tree, and those
 * of a palette of patterns in the color scale, which are built here with no
 * rows. Each unit is laid out by `layOut` (the render's own `layout()`, in a
 * render session that shares the color scale) and lowered, and its items
 * are cut into one tile (`tileOf`). Runs once the color scale is resolved,
 * before anything is lowered.
 */
export async function layoutPatterns(
  root: GoFishNode,
  session: RenderSession,
  layOut: (
    unit: GoFishNode,
    session: RenderSession
  ) => Promise<DisplayList.DisplayItem[]>
): Promise<void> {
  const found = new Set<ResolvedPattern>();
  patternsIn(root, found);
  const scale = session.scaleContext.unit as {
    color?: Map<unknown, ScalePaint>;
  };
  if (scale?.color instanceof Map) {
    for (const [key, value] of scale.color) {
      if (isResolvedPattern(value)) found.add(value);
      else if (isPattern(value)) {
        const built = await resolvePattern(value);
        scale.color.set(key, built);
        found.add(built);
      }
    }
  }
  for (const p of found) {
    // A unit's own layout reaches this pass again, and sees the scale's
    // patterns, this one among them, still being laid out: they are left
    // to the call that started them.
    if (p.tile !== undefined || layingOut.has(p)) continue;
    layingOut.add(p);
    try {
      const items = await layOut(p.unit, {
        tokenContext: new Map(),
        scaleContext: session.scaleContext,
      });
      p.tile = tileOf(items.map(strip), p.pattern.spacing);
    } finally {
      layingOut.delete(p);
    }
  }
}

/** The patterns whose units are being laid out. */
const layingOut = new WeakSet<ResolvedPattern>();
