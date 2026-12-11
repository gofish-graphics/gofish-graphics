/**
 * The `Color` family: the color ranges a `scales` entry's `color` takes.
 *
 * `lib.ts` binds this module as `Color` (`Color.palette("tableau10")`), and
 * `gofish-graphics/color` exports the same module. A scale is a plain object
 * tagged by `_tag`, so it crosses the Python bridge as IR. The colors are
 * assigned in `ast/colorSchemes.ts`. (The lowercase `color` export is a
 * different thing: an object of named colors, `color.red`, ...)
 */
import type { Pattern } from "./pattern";

/** A paint a palette holds: a color, or a pattern (`Pattern.lines()`). */
export type PalettePaint = string | Pattern;

/** A discrete scale: a scheme name, a list of paints cycled by index, or a
 *  map from each value to its paint. A paint is a color or a pattern. */
export type PaletteScale = {
  _tag: "palette";
  values: string | PalettePaint[] | Record<string, PalettePaint>;
};

/** A continuous scale: a scheme name or a list of color stops. */
export type GradientScale = { _tag: "gradient"; stops: string | string[] };

/** A color range: what a `scales` entry's `color` takes. */
export type Color = PaletteScale | GradientScale;

/** A discrete color scale. */
export const palette = (
  values: string | PalettePaint[] | Record<string, PalettePaint>
): PaletteScale => ({ _tag: "palette", values });

/** A continuous color scale. */
export const gradient = (stops: string | string[]): GradientScale => ({
  _tag: "gradient",
  stops,
});
