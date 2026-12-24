// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki The Mark Factory — /internals/frontend/mark-factory
// </gofish-wiki>

/**
 * What a mark's `.tooltip()` records on the nodes it makes (#1395), for the
 * render to draw the boxes from (`tooltip.ts`). INTERNAL. A leaf module, so
 * the modifier table (`createOperator.ts`) can call it without importing
 * the chart builder.
 */
import { GoFishNode } from "../_node";
import { GoFishRef, marksOf, type MarkAt } from "../_ref";
import { copyColumnTypes } from "../schema";
import type { Registrar } from "../../interaction/resolveContext";
import { step } from "../../interaction/steps";
import { focusOf, type FocusMark } from "../../interaction/tooltipFocus";
import {
  rowsOfDatum,
  rowTooltipRows,
  tooltipRows,
  tooltipText,
  tooltipValues,
  type TooltipMark,
  type TooltipRow,
} from "./content";

/** One `.tooltip()` call, shared by every node its mark makes: the wire of
 *  the mark it is chained on, whose channel options name the fields the mark
 *  draws (`tooltipRows`). The modifier's `tag` sets it, before any node is
 *  made. */
export type TooltipCall = {
  wire?: TooltipMark["wire"];
  /** The call's part of its marks' keys ({@link callKey}), made once. */
  key?: string;
};

/** What one node's `.tooltip()` call recorded in a live chart, by the row
 *  of each mark the node holds (`GoFishNode.rowCount`): the data rows the
 *  mark was drawn from, its key, and the rows its box shows, of its focused
 *  row `point` when it is drawn through rows (`GoFishNode.throughRows`) and
 *  the focus is on one of them. The keys and the rows of a box are made when
 *  they are asked for, which only a pointer or a held focus does. */
type TooltipRequest = {
  rows(row: number): unknown[];
  key(row: number): string;
  content(row: number, point?: { row: unknown }): TooltipRow[];
};

const requests = new WeakMap<GoFishNode, TooltipRequest>();

/** Every mark under `root` (itself included) with a tooltip, in tree order.
 *  Its key and its rows are read when they are asked for. */
export function tooltipMarks(root: GoFishNode): FocusMark[] {
  const out: FocusMark[] = [];
  const walk = (n: GoFishNode) => {
    const request = requests.get(n);
    if (request !== undefined)
      marksOf(n).forEach((mark, i) =>
        out.push({
          ...mark,
          get key() {
            return request.key(i);
          },
          get rows() {
            return request.rows(i);
          },
        })
      );
    for (const c of n.children) if (c instanceof GoFishNode) walk(c);
  };
  walk(root);
  return out;
}

/** The rows the box of `mark`, one of {@link tooltipMarks}, shows: of its
 *  focused row `point`, when the focus is on one. */
export const tooltipContent = (
  { node, row = 0 }: MarkAt,
  point: { row: unknown } | undefined
): TooltipRow[] => requests.get(node)!.content(row, point);

/**
 * The key of a mark, from its rows: equal rows, equal keys, across the
 * re-runs that make every node anew (#673). A ref or node in the rows (a
 * mark over marks) stands for its rows; a date for its instant.
 *
 * TODO(#1395): a shortcut. Marks with equal rows are one candidate: their
 * outlines are merged, and the box is seated beside the first of them, so
 * hovering the second opens a box beside the first. The right fix is a node
 * identity that is stable across re-runs (#673), to key a mark by.
 */
export const rowsKey = (rows: readonly unknown[]): string => valueKey(rows);

/**
 * The part of a mark's key that comes from its `.tooltip()` call: the mark
 * it is chained on (its wire) and the fields it lists. Two calls on marks
 * that differ are told apart, though the chart has one focus for all of
 * them, and a call made anew on each resolve (in a mark function) keys its
 * marks as the last one did.
 */
const callKey = (call: TooltipCall, fields: readonly string[] | undefined) =>
  (call.key ??= valueKey([call.wire ?? null, fields ?? null]));

/** A JSON key of `value`: a ref or node stands for its rows, a date for
 *  its instant, a function for nothing. */
function valueKey(value: unknown): string {
  const seen = new WeakSet<object>();
  return JSON.stringify(value, function (this: unknown, k, v) {
    if (v instanceof GoFishRef || v instanceof GoFishNode)
      return { rows: (v as { datum?: unknown }).datum };
    // A date is serialized before the replacer sees it; read it raw.
    const raw = (this as Record<string, unknown>)[k];
    if (raw instanceof Date) return { date: raw.getTime() };
    if (typeof v === "bigint") return String(v);
    if (v !== null && typeof v === "object") {
      if (seen.has(v)) return "[cycle]";
      seen.add(v);
    }
    return v;
  });
}

/**
 * Record a node the mark of a `.tooltip(fields)` call made: one mark for
 * each of `datums`. In a static drawing, the rows a mark's box would show are
 * the `title` of its items. In a
 * live chart (`registrar`), which paints no titles, the node's request is
 * recorded for the box (`tooltip.ts`), and the chart gets its focus, the
 * input a pointer moves. The spec does not read it: a change of focus draws
 * the box again, not the chart.
 * A field list is checked here either way, so a field that is not there
 * fails the render, not a hover. On a node drawn through its rows (a line),
 * a field list names the rows' fields: the box shows them for one row, and
 * the title only those with one value on the whole node, with no title when
 * none has.
 */
export function recordTooltip(
  node: GoFishNode,
  datums: readonly unknown[],
  fields: readonly string[] | undefined,
  call: TooltipCall,
  registrar: Registrar | undefined
): void {
  const { wire } = call;
  const rowsAt = (row: number) => rowsOfDatum(datums[row]);
  const throughRows = node.throughRows === true;
  if (fields !== undefined)
    datums.forEach((_, row) =>
      tooltipValues({ rows: rowsAt(row), wire }, fields, throughRows)
    );
  const shown = (row: number) =>
    tooltipRows({ rows: rowsAt(row), wire }, fields, throughRows);
  if (registrar === undefined) {
    node.title = (row) => {
      const lines = shown(row);
      // A line whose listed fields all vary along it has nothing to say as
      // a whole: no title.
      return throughRows && lines.length === 0 ? undefined : tooltipText(lines);
    };
    return;
  }
  registrar.registerInput(focusOf(registrar));
  // A key takes reading the whole row, so those made last time are kept.
  const keys = step<string[]>(
    registrar.steps,
    datums,
    "keys",
    [call, fields],
    () => []
  );
  requests.set(node, {
    rows: rowsAt,
    key: (row) =>
      (keys[row] ??= `${callKey(call, fields)}${rowsKey(rowsAt(row))}`),
    // The row of a point is read as a list of one that carries the column
    // types of the mark's rows, so a time column reads in its zone, and a
    // listed field the row lacks is left out (`rowTooltipRows`).
    content: (row, point) =>
      point === undefined
        ? shown(row)
        : rowTooltipRows(
            { rows: copyColumnTypes([point.row], rowsAt(row)), wire },
            fields
          ),
  });
}
