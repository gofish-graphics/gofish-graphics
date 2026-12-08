// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Rendering — /internals/core/rendering
// </gofish-wiki>

/**
 * The marks of patterns (`families/pattern.ts`, `ast/paint.ts`): the named
 * members as the general member they are cases of, a pattern's unit built
 * over the rows of the mark it paints, and every pattern of a render laid
 * out. `layout()` runs its passes; `resolveChannelAccessors` loads it lazily,
 * because the marks it builds import the channels module.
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
import { isValue } from "./data";
import { withDefaults } from "./strategyKind";
import {
  isPattern,
  resolvedPattern,
  strip,
  tileOf,
  type ResolvedPattern,
  type PalettePaint,
  type ScalePatterns,
} from "./paint";

/** A color option of a pattern, as a mark's `fill` takes it. */
type Color = string;

/** `lines`: one horizontal line of `width` per tile, as long as the tile,
 *  so the copies join into lines `gap` apart. */
const lines = (p: LinesPattern): RepeatPattern => {
  const { angle, gap, width, color } = withDefaults("Pattern", p);
  return repeat(rect({ w: gap, h: width, fill: color as Color }), {
    spacing: [0, gap - width],
    angle,
    background: p.background as Color | undefined,
    anchor: p.anchor,
  });
};

/** `cross`: a horizontal and a vertical line from one corner of each
 *  `gap`-square tile. */
const cross = (p: CrossPattern): RepeatPattern => {
  const { angle, gap, width, color } = withDefaults("Pattern", p);
  return repeat(
    layer([
      rect({ x: 0, y: 0, w: gap, h: width, fill: color as Color }),
      rect({ x: 0, y: 0, w: width, h: gap, fill: color as Color }),
    ]),
    { angle, background: p.background as Color | undefined, anchor: p.anchor }
  );
};

/** `dots`: one dot per `gap`-square tile. */
const dots = (p: DotsPattern): RepeatPattern => {
  const { gap, r, color } = withDefaults("Pattern", p);
  return repeat(circle({ r, fill: color as Color }), {
    spacing: gap - 2 * r,
    background: p.background as Color | undefined,
    anchor: p.anchor,
  });
};

/** `solid`: one square of `color` per tile, edge to edge. */
const solid = (p: SolidPattern): RepeatPattern =>
  repeat(
    rect({ w: 8, h: 8, fill: withDefaults("Pattern", p).color as Color }),
    {
      background: p.background as Color | undefined,
      anchor: p.anchor,
    }
  );

/** A pattern as the general member it is a case of. */
function asRepeat(p: Pattern): RepeatPattern {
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
 *  any mark is built over them. A named member whose `color` and
 *  `background` read no field draws the same tile over any rows, so it is
 *  `shared` by its value and a render lays its unit out once. */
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
  const read = (c: unknown) =>
    c === undefined
      ? undefined
      : inferColor(c as Color, rows as Record<string, unknown>[]);
  const background = read(pattern.background);
  const readsRows =
    p.kind === "repeat" || isValue(read(p.color)) || isValue(background);
  return resolvedPattern({
    pattern,
    unit,
    background,
    ...(readsRows ? {} : { shared: p }),
  });
}

/** The patterns a subtree paints with: each node's `paints`. */
function patternsIn(node: GoFishNode, out: ResolvedPattern[]): void {
  out.push(...node.paints);
  for (const c of node.children)
    if ("children" in c) patternsIn(c as GoFishNode, out);
}

/** Lay out a unit in a render session that shares the color scale, and
 *  lower it: `layout()` itself, which the caller passes. */
export type LayOutUnit = (
  unit: GoFishNode,
  session: RenderSession
) => Promise<DisplayList.DisplayItem[]>;

/** Lay out one pattern's unit, and cut its items into one tile. */
async function layOutPattern(
  p: ResolvedPattern,
  session: RenderSession,
  layOut: LayOutUnit
): Promise<void> {
  const items = await layOut(p.unit, {
    tokenContext: new Map(),
    scaleContext: session.scaleContext,
  });
  p.tile = tileOf(items.map(strip), p.pattern.spacing);
}

/**
 * Lay out every pattern the tree paints with (each node's `paints`), once
 * the color scale is resolved and before anything is lowered. Patterns
 * `shared` by one value are laid out once and draw one tile. A unit's own
 * layout runs this pass over the unit, so a pattern that paints a unit is
 * laid out there.
 */
export async function layoutPatterns(
  root: GoFishNode,
  session: RenderSession,
  layOut: LayOutUnit
): Promise<void> {
  const found: ResolvedPattern[] = [];
  patternsIn(root, found);
  const byValue = new Map<Pattern, ResolvedPattern>();
  for (const p of found) {
    if (p.tile !== undefined) continue;
    const same = p.shared && byValue.get(p.shared);
    if (same) {
      p.tile = same.tile;
      continue;
    }
    await layOutPattern(p, session, layOut);
    if (p.shared) byValue.set(p.shared, p);
  }
}

/**
 * Build the patterns of the palettes in the color scale, each with no rows,
 * into the scale's own `patterns` map, which `resolvePaint` reads for a
 * value the scale maps to a pattern, and lay them out. Whatever lowers
 * through the scale runs it first: the render that owns the scale after its
 * layout, when the scale is complete, and each pattern's unit after its own
 * layout, which may add the values it reads. A pattern already built is
 * skipped, so running it again builds only what is new.
 */
export async function layoutPalettePatterns(
  session: RenderSession,
  layOut: LayOutUnit
): Promise<void> {
  const scale = session.scaleContext.unit as {
    color?: Map<unknown, PalettePaint>;
    patterns?: ScalePatterns;
  };
  if (!(scale?.color instanceof Map)) return;
  for (const value of scale.color.values()) {
    if (!isPattern(value) || scale.patterns?.has(value)) continue;
    const built = await resolvePattern(value);
    (scale.patterns ??= new Map()).set(value, built);
    await layOutPattern(built, session, layOut);
  }
}
