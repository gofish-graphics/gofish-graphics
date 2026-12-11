// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Color Scale Resolution — /internals/layout/color-scales
// </gofish-wiki>

/**
 * The `Font` family: the font ranges a `scales` entry's `font` takes
 * (#1324, #1396). A font range maps the values of a unit to fonts, as a
 * color range maps them to paints:
 *
 *  - `styles(table)`: a table of named fonts, for a unit of levels such as
 *    `TextStyle` (`caption` .. `title`). Its sizes may be written in `em`,
 *    relative to the table's `base`, so one base size rescales every style.
 *  - `modular({ size, ratio, min })`: a rule for a numeric or ordered field
 *    of unknown depth: the value 0 (or the first level) is `size`, each
 *    step after it `ratio` times the last, never below `min`.
 *
 * `lib.ts` binds this module as `Font` (`Font.styles({ base: { size: 15 } })`),
 * and `gofish-graphics/font` exports the same module. A strategy is a plain
 * object, `{ kind, ...params }`, and that object is also its wire form; the
 * kinds and their params are declared once, in gofish-ir's `STRATEGIES`
 * table. The fonts are read in `ast/font.ts`.
 */
import type { Frontend } from "gofish-ir";
import type { LengthValue } from "../ast/length";

/** A font, field by field. Each field left out is filled in from the font
 *  around it (the mark's text style, or a table's `base`). */
export type FontSpec = {
  /** Pixels, or `em(k)`: `k` times the `base` size of the `Font.styles`
   *  table it is written in. */
  size?: number | LengthValue | Frontend.LengthIR;
  /** A CSS font family, `"Georgia, serif"`. */
  family?: string;
  /** A CSS font weight, `600` or `"bold"`. */
  weight?: number | string;
  /** A CSS font style, `"italic"`. */
  style?: string;
};

/** `styles()`: a table of named fonts. See {@link styles}. */
export type StylesFont = { kind: "styles"; styles: Record<string, FontSpec> };

/** `modular()`: a ratio from a starting size, with a floor. See
 *  {@link modular}. */
export type ModularFont = {
  kind: "modular";
  size: number;
  ratio: number;
  min?: number;
};

/** A font range: what a `scales` entry's `font` takes. */
export type Font = StylesFont | ModularFont;

/**
 * A table of named fonts: one entry per value of the unit it is the range
 * of (`TextStyle`'s `caption`, `label`, `body`, `subtitle`, `title`), and
 * `base`, the font every entry is measured from. An entry's `size` may be
 * `em(k)`, `k` times the base size; a field an entry leaves out is the
 * base's. A table that leaves out an entry, or a field of one, takes it
 * from the table around it, so `Font.styles({ base: { size: 15 } })`
 * rescales every style a theme states in `em`.
 */
export function styles(
  table: { base?: FontSpec } & Record<string, FontSpec>
): StylesFont {
  return { kind: "styles", styles: table };
}

/**
 * A modular scale, for a numeric or ordered field whose depth is not known
 * in advance: the value 0 (or the first level) is drawn at `size` pixels,
 * and each step after it at `ratio` times the step before, never below
 * `min` pixels. `Font.modular({ size: 20, ratio: 0.8, min: 10 })` draws
 * depth 0 at 20, 1 at 16, 2 at 12.8, 3 at 10.24 and every depth after at 10.
 */
export function modular(opts: {
  size: number;
  ratio: number;
  min?: number;
}): ModularFont {
  const { size, ratio, min } = opts;
  if (!(Number.isFinite(size) && size > 0))
    throw new Error(
      `Font.modular: size must be a number of pixels above 0, got ${size}.`
    );
  if (!(Number.isFinite(ratio) && ratio > 0))
    throw new Error(
      `Font.modular: ratio must be a number above 0, got ${ratio}.`
    );
  if (min !== undefined && !(Number.isFinite(min) && min >= 0))
    throw new Error(
      `Font.modular: min must be a number of pixels, 0 or more, got ${min}.`
    );
  return {
    kind: "modular",
    size,
    ratio,
    ...(min === undefined ? {} : { min }),
  };
}
