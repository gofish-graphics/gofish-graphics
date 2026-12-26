/**
 * The `Cost` family: the terms of a `minimize` list, which says what is best for the
 * `bestFit` choices and the wraps in a chart or a layer. The
 * terms are compared in order.
 *
 * `lib.ts` binds this module as `Cost` (`Cost.rows()`), and
 * `gofish-graphics/cost` exports the same module. A term is a plain object,
 * `{ kind }` with its params, and that object is also its wire form. The kinds
 * are declared once, in gofish-ir's `STRATEGIES` table, and what each charges is
 * in `ast/choice/cost.ts`. A term written outside says so itself: its `row`
 * function what a row of the layout is charged for when it ends, and its `box`
 * function what a box is charged for when it is done, e.g.,
 * `{ row: ({ last }) => (last ? 0 : 1) }` for {@link rows}.
 */
import type { Frontend } from "gofish-ir";
import { bareKind } from "../ast/strategyKind";
import type { CostTerm } from "../ast/choice/cost";

export type { CostBox, CostRow, CostTerm } from "../ast/choice/cost";

/** A term of the family. */
type FamilyTerm = Frontend.CostIR;

/** What is best: terms, the first compared first. */
export type Cost = readonly (FamilyTerm | CostTerm)[];

/** How far the layout runs past its room, in pixels: each row past the width
 *  it is given, and each box past its height. */
export const overflow = bareKind(
  "Cost.overflow",
  (): FamilyTerm => ({ kind: "overflow" })
);

/** The area the labels cover each other by, in square pixels, each with the
 *  least spacing it asks for. */
export const overlap = bareKind(
  "Cost.overlap",
  (): FamilyTerm => ({ kind: "overlap" })
);

/** How much the layout had to shrink: less for a larger scale, i.e., longer
 *  bars, a larger `fr`, a larger cell. Scales are compared by ratio, so twice as
 *  large counts the same for any of them. */
export const shrink = bareKind(
  "Cost.shrink",
  (): FamilyTerm => ({ kind: "shrink" })
);

/** 1 for each new row. */
export const rows = bareKind("Cost.rows", (): FamilyTerm => ({ kind: "rows" }));

/**
 * Knuth and Plass's charge for tight and loose rows, which TeX sets its
 * paragraphs by. It charges for how far the loose gaps (`atLeast(n)`) of a row
 * are from `ideal`. A tight row is measured against how far its gaps can
 * shrink, and a loose one against half of `ideal`.
 *
 * @param ideal The size a gap would like to be, in pixels.
 */
export const badness = ({ ideal }: { ideal: number }): FamilyTerm => ({
  kind: "badness",
  ideal,
});

/** 16 for a row inside one block, 256 for one inside two, and so on, so a
 *  layout breaks near the outside first. */
export const depth = bareKind(
  "Cost.depth",
  (): FamilyTerm => ({ kind: "depth" })
);

/** The height of the layout, in pixels. */
export const height = bareKind(
  "Cost.height",
  (): FamilyTerm => ({ kind: "height" })
);
