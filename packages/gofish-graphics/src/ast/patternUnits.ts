// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Rendering — /internals/core/rendering
// </gofish-wiki>

/**
 * The marks of patterns (`families/pattern.ts`, `ast/paint.ts`): the named
 * members as the general member they are cases of, a pattern's unit built
 * over the rows of the mark it paints, and every pattern of a render (the
 * tree's and its palettes') laid out. `layout()` runs its passes; `resolveChannelAccessors` loads it lazily,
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
import { withDefaults } from "./strategyKind";
import {
  isPattern,
  resolvedPattern,
  strip,
  tileOf,
  type PaintsFound,
  type ResolvedPattern,
} from "./paint";
import type { MaybeValue } from "./data";

/** A color option of a pattern, as a mark's `fill` takes it. */
type Color = string;

/** What a named member repeats: its unit, its spacing and its angle. */
type Repeated = {
  unit: RepeatPattern["unit"];
  spacing?: RepeatPattern["spacing"];
  angle?: number;
};

/** `lines`: one horizontal line of `width` per tile, as long as the tile,
 *  so the copies join into lines `gap` apart. */
const lines = (p: LinesPattern): Repeated => {
  const { angle, gap, width, color } = withDefaults("Pattern", p);
  return {
    unit: rect({ w: gap, h: width, fill: color as Color }),
    spacing: [0, gap - width],
    angle,
  };
};

/** `cross`: a horizontal and a vertical line from one corner of each
 *  `gap`-square tile. */
const cross = (p: CrossPattern): Repeated => {
  const { angle, gap, width, color } = withDefaults("Pattern", p);
  return {
    unit: layer([
      rect({ x: 0, y: 0, w: gap, h: width, fill: color as Color }),
      rect({ x: 0, y: 0, w: width, h: gap, fill: color as Color }),
    ]),
    angle,
  };
};

/** `dots`: one dot per `gap`-square tile. */
const dots = (p: DotsPattern): Repeated => {
  const { gap, r, color } = withDefaults("Pattern", p);
  return { unit: circle({ r, fill: color as Color }), spacing: gap - 2 * r };
};

/** `solid`: one square of `color` per tile, edge to edge. */
const solid = (p: SolidPattern): Repeated => ({
  unit: rect({ w: 8, h: 8, fill: withDefaults("Pattern", p).color as Color }),
});

/** What a named member repeats. */
function repeated(p: Exclude<Pattern, RepeatPattern>): Repeated {
  switch (p.kind) {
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

/** A pattern as the general member it is a case of: a named member's unit,
 *  spacing and angle, with the background and anchor every member takes. */
function asRepeat(p: Pattern): RepeatPattern {
  if (p.kind === "repeat") return p;
  const { unit, ...options } = repeated(p);
  return repeat(unit, {
    ...options,
    background: p.background as Color | undefined,
    anchor: p.anchor,
  });
}

/** Build a pattern's unit over `rows`, the rows of the mark it paints, as
 *  any mark is built over them, and read its background over them. */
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
      : inferColor(
          pattern.background as Color,
          rows as Record<string, unknown>[]
        );
  return resolvedPattern({
    pattern,
    unit,
    background: background as MaybeValue<string> | undefined,
  });
}

/** Lay out a unit in a render session that shares the render's paint
 *  bindings, and lower it: `layout()` itself, which the caller passes. */
export type LayOutUnit = (
  unit: GoFishNode,
  session: RenderSession
) => Promise<DisplayList.DisplayItem[]>;

/** Lay out one pattern's unit, and cut its items into one tile. The unit's
 *  data paints were bound by the render's color pass, in the scope of the
 *  node it paints, so its session shares those bindings. */
async function layOutPattern(
  p: ResolvedPattern,
  session: RenderSession,
  layOut: LayOutUnit
): Promise<void> {
  const items = await layOut(p.unit, {
    tokenContext: new Map(),
    paintScales: session.paintScales,
  });
  p.tile = tileOf(items.map(strip), p.pattern.spacing);
}

/**
 * Lay out every pattern the render paints with, once the color scales are
 * resolved and before anything is lowered: each pattern the tree paints
 * with, as the color pass found them (`found.patterns`), and each pattern a
 * categorical scale maps a value to (a palette of patterns), built with no
 * rows into that scale's `patterns` map, which `resolvePaint` reads for a
 * value the scale maps to a pattern. A palette's pattern is built per scale,
 * as a palette's color is assigned per scale. A pattern reached twice (one
 * value shared by several marks) is laid out once: it has its tile. A
 * palette pattern's unit has no rows, so it reads no field: drawing a
 * palette's pattern in another column's colors needs ranges keyed by unit
 * (#1324).
 */
export async function layoutPatterns(
  found: PaintsFound,
  session: RenderSession,
  layOut: LayOutUnit
): Promise<void> {
  // A palette's patterns first: built with no rows, they read no data, and
  // a unit of the tree may draw in them (`Pattern.lines({ color: "sex" })`
  // under a palette of patterns).
  for (const scale of found.scales)
    for (const value of scale.color?.values() ?? []) {
      if (!isPattern(value) || scale.patterns?.has(value)) continue;
      const built = await resolvePattern(value);
      (scale.patterns ??= new Map()).set(value, built);
      await layOutPattern(built, session, layOut);
    }
  // The walk lists a pattern before the patterns its unit paints with, so
  // the tree's are laid out last first: a unit's own patterns are tiled
  // before the unit is.
  for (const p of [...found.patterns].reverse())
    if (p.tile === undefined) await layOutPattern(p, session, layOut);
}
