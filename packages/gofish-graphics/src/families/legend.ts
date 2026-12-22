/**
 * The `Legend` family: what a field's legend is, the value of the `legend`
 * part of its `scales` entry (#1322):
 *
 * ```js
 * chart(seafood, { scales: { species: { legend: Legend.swatches({ dir: "x" }) } } });
 * ```
 *
 * Each member stands for an ordinary node over the field's scale, made once
 * the render has fixed the scale (`ast/legends/members.ts`):
 *
 *  - `swatches()`: a chart of `domain(field)`, one row per value, each
 *    drawn as a sample filled through the scale beside its value's text.
 *    The default for a field that drives a color.
 *  - `ramp()`: a chart of `domain(field).sample(40)`, a strip of the
 *    gradient over the field's domain, beside a chart of its ticks. The
 *    default for a continuous color.
 *  - `bracket()`: a chart of one round amount of a length with no origin,
 *    drawn as a bracket of that length through the field's scale. The
 *    default for a length scale.
 *
 * `lib.ts` binds this module as `Legend`, and `gofish-graphics/legend`
 * exports the same module. No member has a required option, so each is a
 * value as it is, and calling one sets options: `Legend.swatches` is
 * `Legend.swatches()` (#1133, `ast/strategyKind.ts`). A member is a plain
 * object, `{ kind, ...options }`.
 */
import { bareKind } from "../ast/strategyKind";
import type { Mark } from "../ast/types";

/** A legend's title: text, or `false` for none. Omitted, none. */
export type Title = string | false;

/** Options every member takes. */
type Shared = {
  /** A line of text above the legend. */
  title?: Title;
};

export type Swatches = Shared & {
  kind: "swatches";
  /** The direction the items are laid out in: `"y"`, a column, or `"x"`,
   *  a row. Omitted, along the legend block: a column beside the plot, a
   *  row above or below it. */
  dir?: "x" | "y";
  /** The sample each item is drawn with: a mark over one row of
   *  `domain(field)`, which fills itself by the field
   *  (`rect({ w: 10, h: 10, fill: "species" })`). Omitted, a small one of
   *  the plot's own mark when every mark the color paints is one kind, else
   *  a square filled by the field (`ast/legends/samples.ts`). */
  mark?: Mark<any>;
};

export type Ramp = Shared & {
  kind: "ramp";
  /** The direction the strip runs: `"y"`, up the screen with its ticks on
   *  its right, or `"x"`, along it with its ticks below. Omitted, `"y"`. */
  dir?: "x" | "y";
};

export type Bracket = Shared & { kind: "bracket" };

/** A field's legend: one member of the family. */
export type Legend = Swatches | Ramp | Bracket;

/** One item per value of the field: a sample filled through the field's
 *  scale, and the value's text beside it. */
export const swatches = bareKind(
  "Legend.swatches",
  ({ dir, title, mark }: Omit<Swatches, "kind"> = {}): Swatches => ({
    kind: "swatches",
    ...(dir !== undefined && { dir }),
    ...(title !== undefined && { title }),
    ...(mark !== undefined && { mark }),
  })
);

/** A strip of the field's gradient over its domain, with its ticks. */
export const ramp = bareKind(
  "Legend.ramp",
  ({ dir, title }: Omit<Ramp, "kind"> = {}): Ramp => ({
    kind: "ramp",
    ...(dir !== undefined && { dir }),
    ...(title !== undefined && { title }),
  })
);

/** One round amount of a length with no origin, as a bracket of that
 *  length, and the amount's text. */
export const bracket = bareKind(
  "Legend.bracket",
  ({ title }: Omit<Bracket, "kind"> = {}): Bracket => ({
    kind: "bracket",
    ...(title !== undefined && { title }),
  })
);
