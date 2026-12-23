// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Axes — /internals/frontend/axes
// </gofish-wiki>

/**
 * `label.angle: "auto"`: the category label row nearest the plot is a choice
 * among upright, turned and hidden, in that order of preference: the choice
 * `firstFit([0, -45, -90, "hidden"])` made where the row is elaborated, so it
 * is one of the render's choices (`choice/firstFit.ts`). The rows outside it
 * name runs at least as wide, and are upright. A numeric row is upright too:
 * its axis draws fewer ticks instead (`axes/thinTicks.ts`).
 *
 * Axis labels resolve to an UNDEFINED underlying space, so a label's angle
 * never changes σ (bar widths). It changes how deep the row is, which takes
 * room from the plot, so each setting is laid out and checked whole. The check
 * is of overlap only: with no `firstFit` in the spec, a graphic that draws past
 * its size for another reason does not turn its labels (`scoreLayout`).
 */
import type { RenderSession } from "../_node";
import type { LabelRow, LabelRowSetting } from "./elaborate";

/**
 * The alternatives of a category (ordinal) row, most readable first:
 * upright, then turned, then hidden. A turned row reads up: angles are
 * screen-clockwise, so the defaults are negative, and a label at a
 * negative angle ends at its tick (`labelPlacement` in `elaborate.tsx`). A row
 * that collides at every angle is hidden rather than drawn overlapping: hidden
 * always fits, and a legend can carry the categories.
 */
export const ORDINAL_CANDIDATES: readonly LabelRowSetting[] = [
  0,
  -45,
  -90,
  "hidden",
];

/**
 * The setting of `row` on an axis whose angle is `"auto"`: for the category
 * row nearest the plot, the alternative of {@link ORDINAL_CANDIDATES} the
 * render's straightline spec gives it, however many nodes draw a piece of it.
 * Every other row is upright. A hidden row is recorded on the session with the
 * field it labels, for {@link warnUnlabeledRows}.
 */
export function autoRowSetting(
  row: LabelRow,
  session: RenderSession,
  category?: { field: string | undefined; nearest: boolean }
): LabelRowSetting {
  if (!category?.nearest) return undefined;
  const line = session.straightline;
  if (line === undefined)
    throw new Error(
      'label.angle: "auto" is chosen by the render: lay the chart out with ' +
        "runLayout(), gofish(), or a chart builder's .render(...)."
    );
  const setting = line.pick(`label.angle auto ${row.dim}`, ORDINAL_CANDIDATES);
  if (setting === "hidden") {
    const hidden = (session.hiddenLabelRows ??= new Map());
    if (!hidden.has(row.dim)) hidden.set(row.dim, category.field);
  }
  return setting;
}

/**
 * Warn about each hidden category row whose categories nothing else names: a
 * row is covered when a rendered legend shows the field it labels (the color
 * scale records the fields it maps). A suppressed legend, a legend for another
 * field, or a color from a function accessor (no field) leaves it uncovered.
 * Called once per render, on the chosen layout only.
 */
export function warnUnlabeledRows(
  hidden: ReadonlyMap<0 | 1, string | undefined>,
  legendFields: ReadonlySet<string>
): void {
  for (const [dim, field] of hidden) {
    if (field !== undefined && legendFields.has(field)) continue;
    const axis = dim === 0 ? "x" : "y";
    console.warn(
      field !== undefined
        ? `label.angle: "auto": hid the ${axis}-axis "${field}" labels because ` +
            `they overlap at every angle, and no legend shows "${field}"; ` +
            `the categories are not labeled.`
        : `label.angle: "auto": hid a row of ${axis}-axis labels because they ` +
            `overlap at every angle; the categories are not labeled.`
    );
  }
}
