/**
 * The `Cost` family: the terms of a `cost`, which says what is best for the
 * `bestFit` choices and the wraps in a chart or a layer. A cost is a list of
 * terms, compared in order.
 *
 * `lib.ts` binds this module as `Cost` (`Cost.rows()`), and
 * `gofish-graphics/cost` exports the same module. A term is a plain object: its
 * `row` function says what a row of the layout is charged for when it ends, and
 * its `box` function what a box is charged for when it is done, so a term
 * written outside is `{ row: ({ last }) => (last ? 0 : 1) }`. A term of this
 * family also carries its `kind` and its params, which are its wire form. They
 * are declared once, in gofish-ir's `STRATEGIES` table, and what they charge is
 * in `ast/choice/cost.ts`.
 */
import * as terms from "../ast/choice/cost";
import { bareKind } from "../ast/strategyKind";

export type { Cost, CostBox, CostRow, CostTerm } from "../ast/choice/cost";

/** How far the layout runs past its room, in pixels: each row past the width
 *  it is given, each box past its height, and labels over each other. */
export const overflow = bareKind("Cost.overflow", terms.overflow);

/** Less for a larger scale: longer bars, a larger `fr`, a larger cell. */
export const largest = bareKind("Cost.largest", terms.largest);

/** 1 for each new row. */
export const rows = bareKind("Cost.rows", terms.rows);

/**
 * Knuth and Plass's charge for tight and loose rows, which TeX sets its
 * paragraphs by. It charges for how far the loose gaps (`atLeast(n)`) of a row
 * are from `ideal`. A tight row is measured against how far its gaps can
 * shrink, and a loose one against half of `ideal`.
 *
 * @param ideal The size a gap would like to be, in pixels.
 */
export const badness = terms.badness;

/** 16 for a row inside one block, 256 for one inside two, and so on, so a
 *  layout breaks near the outside first. */
export const depth = bareKind("Cost.depth", terms.depth);

/** The height of the layout, in pixels. */
export const height = bareKind("Cost.height", terms.height);
