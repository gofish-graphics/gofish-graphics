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

/** A continuous scale: a scheme name or a list of color stops. A field
 *  whose unit diverges from a value (`Trait.diverging(midpoint)`) puts the
 *  middle stop there (`createGradientScale`). */
export type GradientScale = {
  _tag: "gradient";
  stops: string | string[];
};

/** A color range: what a `scales` entry's `color` takes. */
export type Color = PaletteScale | GradientScale;

/** A discrete color scale. */
export const palette = (
  values: string | PalettePaint[] | Record<string, PalettePaint>
): PaletteScale => ({ _tag: "palette", values });

/** A continuous color scale over its stops. Where a field diverges from a
 *  value is a fact about the field, so it is stated on its type, not here:
 *  `Unit({ traits: [Trait.diverging(0)] })` in the column's `typed` entry. */
export const gradient = (
  stops: string | string[],
  ...removed: never[]
): GradientScale => {
  if (removed.length > 0)
    throw new Error(
      `Color.gradient takes only its stops; it was given ` +
        `${JSON.stringify(removed[0])}. A field's midpoint is stated on its ` +
        `type: chart(typed(data, { values: { anomaly: Unit({ traits: ` +
        `[Trait.diverging(0)] }) } }), { scales: { anomaly: { color: ` +
        `Color.gradient([...]) } } }).`
    );
  return { _tag: "gradient", stops };
};
