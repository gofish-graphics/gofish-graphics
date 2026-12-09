/**
 * The `Pattern` family: paints that repeat a picture, the unit, across the
 * shape they fill or stroke. A pattern is a paint, like a color: `fill` and
 * `stroke` take one (`rect({ h: "count", fill: Pattern.lines() })`), and so
 * does a palette (`Color.palette(["white", Pattern.lines(), Pattern.dots()])`).
 *
 * `lib.ts` binds this module as `Pattern`, and `gofish-graphics/pattern`
 * exports the same module. No member has a required option except
 * `repeat`, so the others are values as they are, and calling one sets
 * options: `Pattern.lines` is `Pattern.lines()` (#1133,
 * `ast/strategyKind.ts`).
 *
 * `Pattern.repeat(unit, opts)` is the general member: any mark, repeated.
 * `lines`, `cross`, `dots` and `solid` are named cases of it, each a plain
 * `{ kind, ...params }` object (its wire form, as in every family), which
 * reads as the `Pattern.repeat(...)` of ordinary marks that its plain
 * function in `ast/patternUnits.ts` returns. The engine knows only the
 * repeat (`ast/paint.ts`): the unit is laid out and lowered once, by the normal
 * engine, into a display-list `PatternPaint`. The kinds and their params are
 * declared once, in gofish-ir's `STRATEGIES` table.
 */
import type { Frontend } from "gofish-ir";
import { bareKind, given } from "../ast/strategyKind";
import type { MarkChild } from "../ast/types";

/** Where a pattern's tiles start: at the page's origin, so the pattern runs
 *  unbroken across neighboring shapes that share it, or at the corner of
 *  the box the shape draws (inside its `inset`), rounded to whole pixels. */
export type PatternAnchor = "page" | "box";

/** `repeat(unit, opts)`: `unit`, repeated. See {@link repeat}. */
export type RepeatPattern = {
  kind: "repeat";
  unit: MarkChild;
  spacing?: number | [number, number];
  angle?: number;
  background?: string;
  anchor?: PatternAnchor;
};

/** `lines()`: parallel lines. See {@link lines}. */
export type LinesPattern = Extract<Frontend.PatternIR, { kind: "lines" }>;
/** `cross()`: two sets of lines at right angles. See {@link cross}. */
export type CrossPattern = Extract<Frontend.PatternIR, { kind: "cross" }>;
/** `dots()`: a grid of dots. See {@link dots}. */
export type DotsPattern = Extract<Frontend.PatternIR, { kind: "dots" }>;
/** `solid()`: a flat fill. See {@link solid}. */
export type SolidPattern = Extract<Frontend.PatternIR, { kind: "solid" }>;

/** Every pattern: the value `fill` and `stroke` take beside a color. */
export type Pattern =
  | LinesPattern
  | CrossPattern
  | DotsPattern
  | SolidPattern
  | RepeatPattern;

/**
 * Any mark, repeated: the general member. The unit is laid out once, in
 * pixels, and its ink (its strokes included) is one tile, with `spacing`
 * pixels between neighboring copies.
 *
 * @param unit The mark to repeat. A field it reads is read from the rows of
 *   the mark the pattern paints.
 * @param spacing Pixels between copies: one number for both axes, or
 *   `[x, y]`. Default 0.
 * @param angle Degrees the whole repeat is turned, counterclockwise. Default 0.
 * @param background The color under the unit. Default none.
 * @param anchor `"page"` (default) or `"box"`. See {@link PatternAnchor}.
 */
export const repeat = (
  unit: MarkChild,
  opts: Omit<RepeatPattern, "kind" | "unit"> = {}
): RepeatPattern => ({ kind: "repeat", unit, ...given(opts) });

/**
 * Parallel lines, `gap` pixels apart, `width` pixels wide, at `angle`
 * degrees counterclockwise from horizontal: the default 45 draws `/`.
 *
 * @param color The lines' color, or a field. Default black.
 * @param background The color between the lines. Default none.
 */
export const lines = bareKind(
  "Pattern.lines",
  (opts: Omit<LinesPattern, "kind"> = {}): LinesPattern => ({
    kind: "lines",
    ...given(opts),
  })
);

/**
 * Two sets of lines at right angles, `gap` pixels apart, `width` pixels
 * wide, turned `angle` degrees counterclockwise: the default 45 draws an
 * `x` grid.
 *
 * @param color The lines' color, or a field. Default black.
 * @param background The color between the lines. Default none.
 */
export const cross = bareKind(
  "Pattern.cross",
  (opts: Omit<CrossPattern, "kind"> = {}): CrossPattern => ({
    kind: "cross",
    ...given(opts),
  })
);

/**
 * A grid of dots of radius `r`, centers `gap` pixels apart.
 *
 * @param color The dots' color, or a field. Default black.
 * @param background The color between the dots. Default none.
 */
export const dots = bareKind(
  "Pattern.dots",
  (opts: Omit<DotsPattern, "kind"> = {}): DotsPattern => ({
    kind: "dots",
    ...given(opts),
  })
);

/**
 * A flat fill of `color`: a plain color as a pattern, so it can sit in a
 * palette of patterns and take its color from a field.
 *
 * @param color The fill's color, or a field. Default black.
 */
export const solid = bareKind(
  "Pattern.solid",
  (opts: Omit<SolidPattern, "kind"> = {}): SolidPattern => ({
    kind: "solid",
    ...given(opts),
  })
);
