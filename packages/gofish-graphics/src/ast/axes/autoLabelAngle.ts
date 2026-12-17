// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Axes — /internals/frontend/axes
// </gofish-wiki>

/**
 * `label.angle: "auto"`: each category label ROW (one row per axis level)
 * is a choice of its own among upright, turned and hidden, in that order of
 * preference: the choice `firstFit([0, -45, -90, "hidden"])` made where the
 * row is elaborated, so it is one of the render's choices
 * (`choice/firstFit.ts`). It is a choice of labels: the render tests it on
 * the row's own labels in one layout (`choice/labelRows.ts`), then lays the
 * chart out again with the angle that passes. A numeric row is upright: its
 * axis draws fewer ticks instead.
 *
 * Axis labels resolve to an UNDEFINED underlying space, so a label's angle
 * never changes σ (bar widths). It changes how deep the row is, which takes
 * room from the plot, and so it can move the ticks of the other axis: the
 * render checks the drawn result again for that.
 */
import type { RenderSession } from "../_node";
import type { LabelRow, LabelRowSetting } from "./elaborate";
import type { AngleChoice } from "../choice/labelChoice";

/**
 * The alternatives of a category (ordinal) row, most readable first:
 * upright, then turned, then hidden. A turned row reads up: angles are
 * screen-clockwise, so the defaults are negative, and a label at a
 * negative angle ends at its tick (`labelPlacement` in `elaborate.tsx`). A row that collides at every angle is hidden rather than drawn
 * overlapping: hidden always fits, and a legend can carry the categories.
 */
export const ORDINAL_CANDIDATES: readonly LabelRowSetting[] = [
  0,
  -45,
  -90,
  "hidden",
];

/** A label row's identity: its dimension, kind and depth. */
const rowKey = (row: LabelRow): string => `${row.dim}:${row.kind}:${row.depth}`;

/**
 * The setting of `row` on an axis whose angle is `"auto"`. A numeric row is
 * upright: a numeric axis draws fewer ticks instead of turning its labels
 * (`tickStepChoice` in `elaborate.tsx`). A category row is a choice among
 * {@link ORDINAL_CANDIDATES}, the alternative the render's straightline spec
 * gives it, keyed by its axis, kind and depth, however many nodes draw a
 * piece of it. It is a choice of labels (`choice/labelChoice.ts`), which the
 * render tests on the row's own labels. A hidden category row is recorded on
 * the session with the field it labels, for {@link warnUnlabeledRows}.
 */
export function autoRowSetting(
  row: LabelRow,
  session: RenderSession,
  field?: string
): LabelRowSetting {
  if (row.kind === "continuous") return undefined;
  const line = session.straightline;
  if (line === undefined)
    throw new Error(
      'label.angle: "auto" is chosen by the render: lay the chart out with ' +
        "runLayout(), gofish(), or a chart builder's .render(...)."
    );
  const key = rowKey(row);
  const choice: AngleChoice = {
    kind: "angle",
    dim: row.dim,
    depth: row.depth,
    angles: ORDINAL_CANDIDATES.map((c) => c ?? 0),
  };
  const setting = line.pick(
    `label.angle auto ${key}`,
    ORDINAL_CANDIDATES,
    choice
  );
  if (setting === "hidden") {
    const hidden = (session.hiddenLabelRows ??= []);
    if (!hidden.some((h) => rowKey(h.row) === key)) hidden.push({ row, field });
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
  hidden: readonly { row: LabelRow; field?: string }[],
  legendFields: ReadonlySet<string>
): void {
  for (const { row, field } of hidden) {
    if (field !== undefined && legendFields.has(field)) continue;
    const axis = row.dim === 0 ? "x" : "y";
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
