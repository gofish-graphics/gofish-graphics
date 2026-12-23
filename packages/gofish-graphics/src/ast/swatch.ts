// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Legends — /internals/frontend/legends
// </gofish-wiki>

/**
 * A mark's swatch: how a legend's sample of one value looks when the mark
 * is what the value's color paints (`Legend.swatches()`, `legends/samples.ts`).
 * Each mark says so where it is built, by setting `GoFishNode.swatch`. A mark
 * that sets none (a text, an image, a composite) has the square, with none
 * of its style.
 */
import type { PaintValue } from "./paint";
import type { OverRows } from "./columns";
import type { Mark } from "./types";

/** The style a mark hands to its swatch: its paints as its channels read
 *  them, over the rows it holds, and its fixed pen and opacity. Its size and
 *  place stay out. */
export type SwatchStyle = {
  fill?: OverRows<PaintValue>;
  stroke?: OverRows<PaintValue>;
  strokeWidth?: number;
  strokeDasharray?: string;
  opacity?: OverRows<number>;
  fillOpacity?: number;
};

/** The options a swatch's mark is written with: a style whose paints are
 *  written as an author writes them, and the box it fills. */
export type SwatchOptions = Partial<Record<keyof SwatchStyle, unknown>> & {
  w: number;
  h: number;
};

/** Writes the sample as an ordinary mark over one row of the legend. Marks
 *  with the same `draw` are one kind. */
export type DrawSwatch = (options: SwatchOptions) => Mark<any>;

export type Swatch = { draw: DrawSwatch; style: SwatchStyle };
