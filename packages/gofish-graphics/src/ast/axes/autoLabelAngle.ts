// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Axes — /internals/frontend/axes
// </gofish-wiki>

/**
 * `label.angle: "auto"`: each label ROW (one row per axis level) is a choice
 * of its own among 0°, 45° and 90°, in that order of preference, and, for a
 * category row, hidden. It is the choice `firstFit([0, 45, 90, "hidden"])`
 * made where the row is elaborated, so it is one of the render's choices
 * (`choice/firstFit.ts`): the render lays its straightline specs out in
 * order and draws the first whose labels do not overlap and that draws
 * nothing past its size (`choice/score.ts`).
 *
 * Axis labels resolve to an UNDEFINED underlying space, so a label's angle
 * never changes σ (bar widths). It changes only how far the labels hang into
 * the margin.
 */
import type { RenderSession } from "../_node";
import type { LabelRow, LabelRowSetting } from "./elaborate";

/**
 * Candidates per row, most readable first. A category (ordinal) row that
 * collides at every angle is hidden rather than drawn overlapping: hidden
 * always fits. A continuous row cannot be hidden, because nothing else (no
 * legend) can carry its tick values; that is inherent to the domain, not a
 * gap. It keeps the least-overlap fallback. The right future answer for a
 * crowded continuous row is tick thinning (drawing fewer ticks), which this
 * does not do.
 */
export const ORDINAL_CANDIDATES: readonly LabelRowSetting[] = [
  0,
  45,
  90,
  "hidden",
];
export const CONTINUOUS_CANDIDATES: readonly LabelRowSetting[] = [0, 45, 90];

/** The candidates a row chooses from (see `ORDINAL_CANDIDATES`). */
export const candidatesFor = (row: LabelRow): readonly LabelRowSetting[] =>
  row.kind === "ordinal" ? ORDINAL_CANDIDATES : CONTINUOUS_CANDIDATES;

/** A label row's identity: its dimension, kind and depth. */
const rowKey = (row: LabelRow): string => `${row.dim}:${row.kind}:${row.depth}`;

/**
 * The setting of `row` on an axis whose angle is `"auto"`: the alternative
 * the render's straightline spec gives the row's choice. A row is one
 * choice, keyed by its axis, kind and depth, however many nodes draw a
 * piece of it. A hidden category row is recorded on the session with the
 * field it labels, for {@link warnUnlabeledRows}.
 */
export function autoRowSetting(
  row: LabelRow,
  session: RenderSession,
  field?: string
): LabelRowSetting {
  const line = session.straightline;
  if (line === undefined)
    throw new Error(
      'label.angle: "auto" is chosen by the render: lay the chart out with ' +
        "runLayout(), gofish(), or a chart builder's .render(...)."
    );
  // [prototype] A numeric axis never turns its labels: it draws fewer
  // ticks instead (`tickStepChoice` in elaborate.tsx).
  if (row.kind === "continuous") return undefined;
  const key = rowKey(row);
  const setting = line.pick(`label.angle auto ${key}`, candidatesFor(row));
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
