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
import { GoFishRef } from "../_ref";
import { copyColumnTypes } from "../schema";
import { wireOf } from "../wire";
import type { Registrar } from "../../interaction/resolveContext";
import { focusOf, type TooltipFocus } from "../../interaction/tooltipFocus";
import {
  rowsOfDatum,
  rowTooltipRows,
  tooltipRows,
  tooltipText,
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

/** The node of the mark a tooltip on `node` describes: `node`, or, where it
 *  only shifts its first child (a `.translate(...)`, an `attach`), that
 *  child's. That node was drawn from the rows, and may be drawn through them
 *  (`GoFishNode.throughRows`). */
export function describedNode(node: GoFishNode): GoFishNode {
  let n = node;
  while (n.contentShift !== undefined && n.children[0] instanceof GoFishNode)
    n = n.children[0];
  return n;
}

/** The wire of the mark a tooltip on `mark` describes, whose channels name
 *  the fields it draws: `mark`'s, or an `attach`'s first child's. (A
 *  `.translate(...)` is part of its mark's wire.) */
export function describedWire(mark: unknown): TooltipCall["wire"] {
  let wire = wireOf(mark);
  while (wire?.type === "attach") wire = wireOf(wire.children[0]);
  return wire;
}

/** What one node's `.tooltip()` call recorded in a live chart: the rows
 *  the node was drawn from, whether it is drawn through them
 *  (`GoFishNode.throughRows`), the call's fields and wire, the rows its box
 *  shows when the call names its fields (otherwise they are made only for
 *  the focused node, {@link tooltipContent}), the node's key, and the focus
 *  of the chart that resolved it. */
export type TooltipRequest = {
  rows: unknown[];
  throughRows: boolean;
  fields: readonly string[] | undefined;
  wire: TooltipCall["wire"];
  content: TooltipRow[] | undefined;
  key: string;
  focus: TooltipFocus;
};

/** The rows the box of `request` shows: of its focused `row`, when its
 *  mark is drawn through rows and the focus is on one of them, else of the
 *  whole mark. The row is read as a list of one that carries the column
 *  types of the mark's rows, so a time column reads in its zone, and a
 *  listed field the row lacks is left out (`rowTooltipRows`). */
export const tooltipContent = (
  request: TooltipRequest,
  point?: { row: unknown }
): TooltipRow[] =>
  point !== undefined
    ? rowTooltipRows(
        {
          rows: copyColumnTypes([point.row], request.rows),
          wire: request.wire,
        },
        request.fields
      )
    : (request.content ??
      tooltipRows(
        { rows: request.rows, wire: request.wire },
        request.fields,
        request.throughRows
      ));

const requests = new WeakMap<GoFishNode, TooltipRequest>();

/** Every node under `root` (itself included) with a request, in tree
 *  order, each with its request, which is taken off it: a later lowering
 *  of the same tree draws no second box. */
export function takeTooltips(
  root: GoFishNode
): { node: GoFishNode; request: TooltipRequest }[] {
  const out: { node: GoFishNode; request: TooltipRequest }[] = [];
  const walk = (n: GoFishNode) => {
    const request = requests.get(n);
    if (request !== undefined) {
      out.push({ node: n, request });
      requests.delete(n);
    }
    for (const c of n.children) if (c instanceof GoFishNode) walk(c);
  };
  walk(root);
  return out;
}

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
 * Record a node the mark of a `.tooltip(fields)` call made from `datum`.
 * In a static drawing, the rows its box would show are its `title`. In a
 * live chart (`registrar`), which paints no titles, the node's request is
 * recorded for the tooltip layer, and the mark reads its chart's focus
 * there, as a spec reads an input, so a change of focus re-runs the chart.
 * A field list is checked here either way, so a field that is not there
 * fails the render, not a hover; without one the rows are made only for
 * the focused node. On a node drawn through its rows (a line), a field list
 * names the rows' fields: the box shows them for one row, and the title
 * only those with one value on the whole node, with no title when none has.
 */
export function recordTooltip(
  node: GoFishNode,
  datum: unknown,
  fields: readonly string[] | undefined,
  call: TooltipCall,
  registrar: Registrar | undefined
): void {
  const rows = rowsOfDatum(datum);
  const throughRows = node.throughRows === true;
  if (registrar === undefined) {
    const shown = tooltipRows({ rows, wire: call.wire }, fields, throughRows);
    // A line whose listed fields all vary along it has nothing to say as
    // a whole: no title.
    if (!(throughRows && shown.length === 0)) node.title = tooltipText(shown);
    return;
  }
  const content =
    fields && tooltipRows({ rows, wire: call.wire }, fields, throughRows);
  const focus = focusOf(registrar);
  focus.read(registrar);
  requests.set(node, {
    rows,
    throughRows,
    fields,
    wire: call.wire,
    content,
    key: `${callKey(call, fields)}${rowsKey(rows)}`,
    focus,
  });
}
