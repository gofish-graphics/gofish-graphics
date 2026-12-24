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
import { GoFishRef, type MarkAt } from "../_ref";
import { copyColumnTypes } from "../schema";
import type { Registrar } from "../../interaction/resolveContext";
import { step } from "../../interaction/steps";
import { focusOf } from "../../interaction/tooltipFocus";
import type { NodeMarks } from "../../interaction/candidates";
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
type TooltipRequest = Pick<NodeMarks, "rows" | "key" | "hash"> & {
  content(row: number, point?: { row: unknown }): TooltipRow[];
};

const requests = new WeakMap<GoFishNode, TooltipRequest>();

/** The marks of every node under `root` (itself included) with a tooltip, in
 *  tree order. */
export function tooltipMarks(root: GoFishNode): NodeMarks[] {
  const out: NodeMarks[] = [];
  const walk = (n: GoFishNode) => {
    const request = requests.get(n);
    if (request !== undefined)
      out.push({ node: n, count: n.rowCount, ...request });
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
 * A number that is the same for rows with equal keys ({@link rowsKey}). It is
 * made of the numbers and the strings a key would show, in order, of which it
 * reads the first few. What a key leaves out or shows as `null` has no part in
 * it, so a hash asks less of its rows than a key and never tells apart what a
 * key does not.
 */
export function rowsHash(rows: readonly unknown[]): number {
  let hash = 0;
  let left = HASHED;
  const mix = (n: number) => {
    hash = Math.imul(hash ^ n, 0x9e3779b1);
    hash ^= hash >>> 15;
  };
  const visit = (value: unknown, depth: number): void => {
    if (left <= 0 || value === null || value === undefined) return;
    switch (typeof value) {
      case "number":
        if (!Number.isFinite(value)) return;
        left--;
        DOUBLE[0] = value === 0 ? 0 : value;
        mix(WORDS[0]);
        mix(WORDS[1]);
        return;
      case "bigint":
        return visit(String(value), depth);
      case "boolean":
        left--;
        return mix(value ? 1 : 2);
      case "string":
        left--;
        for (let i = 0; i < value.length && i < HASHED; i++)
          mix(value.charCodeAt(i));
        return mix(value.length);
      case "object":
        break;
      default:
        return;
    }
    // A cycle, too, ends here.
    if (depth === HASHED_DEPTH) return;
    if (value instanceof GoFishRef || value instanceof GoFishNode)
      return visit((value as { datum?: unknown }).datum, depth + 1);
    if (value instanceof Date) return visit(value.getTime(), depth);
    if (typeof (value as any).toJSON === "function")
      return visit((value as any).toJSON(), depth + 1);
    if (
      value instanceof Number ||
      value instanceof String ||
      value instanceof Boolean
    )
      return visit(value.valueOf(), depth);
    if (Array.isArray(value)) {
      for (let i = 0; i < value.length && left > 0; i++)
        visit(value[i], depth + 1);
      return;
    }
    for (const k in value)
      if (Object.hasOwn(value, k)) visit((value as any)[k], depth + 1);
  };
  visit(rows, 0);
  return hash >>> 0;
}

/** How many values, how much of a string and how deep a hash reads. */
const [HASHED, HASHED_DEPTH] = [32, 8];
const DOUBLE = new Float64Array(1);
const WORDS = new Uint32Array(DOUBLE.buffer);

/** The datum of each mark a node draws, which is asked for when a mark's is
 *  read. */
export type Datums = { readonly size: number; at(row: number): unknown };

/** The keys and the hashes of a node's marks, as far as they were asked for. */
class RowKeys {
  readonly keys: string[] = [];
  hashes?: Uint32Array;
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
  datums: Datums,
  fields: readonly string[] | undefined,
  call: TooltipCall,
  registrar: Registrar | undefined
): void {
  const { wire } = call;
  const rowsAt = (row: number) => rowsOfDatum(datums.at(row));
  const throughRows = node.throughRows === true;
  if (fields !== undefined)
    for (let row = 0; row < datums.size; row++)
      tooltipValues({ rows: rowsAt(row), wire }, fields, throughRows);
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
  const kept = step(
    registrar.steps,
    datums,
    "keys",
    [call, fields],
    () => new RowKeys()
  );
  requests.set(node, {
    rows: rowsAt,
    key: (row) =>
      (kept.keys[row] ??= `${callKey(call, fields)}${rowsKey(rowsAt(row))}`),
    hash: (row) =>
      (kept.hashes ??= Uint32Array.from({ length: datums.size }, (_, i) =>
        rowsHash(rowsAt(i))
      ))[row],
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
