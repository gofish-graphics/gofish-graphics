// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Labels — /internals/frontend/labels
// </gofish-wiki>

import { evalFieldValues, FieldExpr, FieldExprWire } from "../fieldExpr";
import { resolveColumn } from "../channels";
import type { DatumValueImpl } from "../data";
import type { Placement } from "../../families/placement";
import type { FontSpec } from "../../families/font";
import { rejectChoices, type ByRows, type Decision } from "../choice/firstFit";
import { rejectRemovedFontOptions } from "../font";
import type { Nodes } from "../nodeSelection";
import type { LabelBackground, LabelHalo } from "./labelNode";

export type LabelAccessor<D = any> =
  | string
  | FieldExprWire
  | FieldExpr
  | ((d: D) => string);

export interface LabelOptions {
  /** Where the label goes: a position string, one spot by the mark's box
   *  (`"outset-top"`, `"center"`, ...), or a `Placement` strategy, which reads
   *  the mark's outline and tries spots in order (`Placement.around()`,
   *  `Placement.along({ at: 0.6 })`, `Placement.end()`, `Placement.interior()`).
   *  Default: by the mark, `Placement.around()` for a dot, `Placement.end()` for
   *  an arrow; for a line, a band or a polygon, by the outline it draws,
   *  `Placement.end()` for an open path, `Placement.interior()` for a filled region
   *  and `Placement.around()` for one with no fill; and `"outset"` for anything
   *  else. A choice among them (`bestFit([...])`) is made once for all the
   *  labels, or once for each group with `{ by }`. A function of the mark's rows
   *  gives each mark its own, and a choice it returns is made for that mark
   *  alone. */
  placement?: ByRows<LabelPlacement>;
  /** Nodes a `Placement` label keeps off, beside the labeled marks and the
   *  other labels: a list of nodes or refs, or one `selectAll(name)`. */
  avoiding?: Nodes;
  /** A text outline behind the glyphs. */
  halo?: LabelHalo;
  /** A filled box behind the text. */
  background?: LabelBackground;
  /** The label's font: a text style (`TextStyle("title")`), or a literal
   *  font filled in field by field from `TextStyle("dataLabel")`. */
  font?: FontSpec | DatumValueImpl;
  /** A color, or a role (`Tone("ink")`). */
  color?: string | DatumValueImpl;
  offset?: number;
  rotate?: number;
}

/** Check the options of a `.label()` call for what its type cannot stop in
 *  untyped code. */
export function checkLabelOptions(options: LabelOptions | undefined): void {
  rejectRemovedFontOptions(options as Record<string, unknown>, ".label()");
  const { placement: _placement, ...rest } = options ?? {};
  rejectChoices(rest, "the options of .label()");
}

export interface LabelSpec<D = any> extends Omit<LabelOptions, "placement"> {
  /** The placement for this mark, its choices taken. */
  placement?: LabelPlacement;
  /** The decisions that chose the placement, the outermost first. */
  chosenBy?: readonly Decision[];
  accessor: LabelAccessor<D>;
  /** Which `.label()` call the spec comes from: the labels of one call are
   *  placed together (see `GoFishNode.label`). */
  group: unknown;
}

/** The options of a `.label()` call for one node: its placement for the
 *  node's rows. */
export type NodeLabelOptions = Omit<LabelSpec, "accessor" | "group">;

/** Is this accessor a field-expression (either the `FieldExpr` class or its
 *  deserialized `FieldExprWire` wire form)? Mirrors the duck-typed check in
 *  `fieldExpr.ts`'s `getFieldOps`. */
const isFieldExprAccessor = (
  accessor: unknown
): accessor is FieldExprWire | FieldExpr =>
  accessor instanceof FieldExpr ||
  (accessor !== null &&
    typeof accessor === "object" &&
    (accessor as any).type === "field");

/**
 * Resolve a label's display text for one node's datum, which is a list of
 * rows (or `undefined` on a node built without data).
 *
 * - Function accessor: call it directly on the rows — the raw,
 *   non-serializable escape hatch.
 * - Field-expression accessor (`field(name).sum()`/`.mean()`/etc., or its
 *   wire form): evaluate the aggregate over the rows via `evalFieldValues`,
 *   with the column's quantity, so `.sum()` checks that it adds up.
 * - Bare string accessor: read the field off every row.
 *
 * Without an aggregate, the field must be constant across the rows (this is
 * always true for a `by`-field, by construction). If it isn't, this is a
 * user-spec error and throws loudly rather than silently reading just the
 * first row. No datum, or no rows: "".
 */
export function resolveLabelText(
  accessor: LabelAccessor,
  rows: any[] | undefined
): string {
  if (typeof accessor === "function") return String(accessor(rows) ?? "");
  if (rows == null || rows.length === 0) return "";

  const isExpr = isFieldExprAccessor(accessor);
  const values = isExpr
    ? evalFieldValues(accessor, rows, resolveColumn(rows, accessor).quantity)
        .values
    : rows.map((row) => row?.[accessor]);
  const first = values[0];
  if (values.length > 1 && !values.every((v) => v === first)) {
    const field = isExpr ? accessor.name : accessor;
    const shown = isExpr ? `field("${field}")` : `"${field}"`;
    throw new Error(
      `[gofish] .label(${shown}): field is not constant within the ` +
        `group; use an aggregate like field("${field}").mean()`
    );
  }
  return first != null ? String(first) : "";
}

export type LabelSide = "inset" | "outset";
export type LabelEdge = "top" | "bottom" | "left" | "right";
export type LabelAlignment = "start" | "center" | "end";

/**
 * Label position — three optional dimensions separated by hyphens:
 *
 * `side-edge-align`
 *
 * - `side`: `inset | outset` — whether the label sits inside or outside the shape
 * - `edge`: `top | bottom | left | right` — which edge to anchor to
 * - `align`: `start | center | end` — alignment along the perpendicular axis
 *
 * Special tokens:
 * - `"center"` — dead center of the shape (no edge)
 * - `"outset"` — shorthand for `outset-top-center`
 * - `inset` always requires an edge: `"inset-top"`, `"inset-bottom"`, etc.
 *
 * Defaults: side → `outset`, edge → `top`, align → `center`
 *
 * Alignment semantics:
 * - `outset-top` / `outset-bottom` / `inset-top` / `inset-bottom`:
 *   align is along x — `start` = left edge, `end` = right edge
 * - `outset-left` / `outset-right` / `inset-left` / `inset-right`:
 *   align is along y — `start` = top edge, `end` = bottom edge
 */
export type LabelPosition =
  | "center"
  | "outset"
  | `${LabelSide}-${LabelEdge}`
  | `${LabelSide}-${LabelEdge}-${LabelAlignment}`;

/** Where a label goes: a position string, or a `Placement` strategy. */
export type LabelPlacement = LabelPosition | Placement;

const SIDES = new Set<string>(["inset", "outset"]);
const EDGES = new Set<string>(["top", "bottom", "left", "right"]);
const ALIGNMENTS = new Set<string>(["start", "center", "end"]);

interface ParsedPosition {
  side: LabelSide;
  edge: LabelEdge | null;
  align: LabelAlignment;
}

/** The axis an edge of a box is an end of. */
export const edgeAxis = (edge: LabelEdge): 0 | 1 =>
  edge === "left" || edge === "right" ? 0 : 1;

/** The axis a label beside its mark or in it takes room along, and whether it
 *  is in it. A placement found by a search, or at an outline, has none. */
export function labelAlong(
  placement: LabelPlacement | "outline"
): { axis: 0 | 1; inset: boolean } | undefined {
  if (typeof placement !== "string" || placement === "outline")
    return undefined;
  const { side, edge } = parseLabelPosition(placement);
  const inset = side === "inset";
  // The center has no edge. A bare "outset" is at the top.
  return { inset, axis: edge !== null ? edgeAxis(edge) : inset ? 0 : 1 };
}

/** Parse a position string into its three dimensions. */
export function parseLabelPosition(position: LabelPosition): ParsedPosition {
  if (position === "center")
    return { side: "inset", edge: null, align: "center" };

  const parts = (position as string).split("-");

  let side: LabelSide = "outset";
  let edge: LabelEdge | null = null;
  let align: LabelAlignment = "center";

  let i = 0;

  if (parts[i] && SIDES.has(parts[i])) {
    side = parts[i] as LabelSide;
    i++;
  }

  if (parts[i] && EDGES.has(parts[i])) {
    edge = parts[i] as LabelEdge;
    i++;
  }

  if (parts[i] && ALIGNMENTS.has(parts[i])) {
    align = parts[i] as LabelAlignment;
  }

  return { side, edge, align };
}
