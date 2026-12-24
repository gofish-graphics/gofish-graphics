import {
  GoFishRef,
  markCount,
  marksOf,
  pathText,
  stepInto,
  type MarkAt,
} from "../_ref";
import { isToken, type Token } from "../createName";
import { isSelectAll, type SelectAllRef } from "../nodeSelection";
import { columnTableOf } from "../rowTable";
import { layerKey, type LayerContext } from "./markResult";
import type { GoFishNode } from "../_node";

/** A mark, read through a ref the way a selection reads it: the ref a
 *  `selectAll` over a layer holding it yields for it. */
export const selectMark = (mark: MarkAt): GoFishRef => new GoFishRef(mark);

/** The refs a selection of `nodes` yields: one for each mark they are, so one
 *  for each row a node holds (`GoFishNode.rowCount`). */
export const selectMarks = (nodes: readonly GoFishNode[]): GoFishRef[] =>
  nodes.flatMap(marksOf).map(selectMark);

/** A `selectAll`'s name and its path, or a string `ref`'s name with none.
 *  `undefined` for a selection no name starts (a node's or a token's ref). */
export function selectedName(
  r: GoFishRef
): { name: string | Token; path: (string | number)[] } | undefined {
  if (typeof r.selection === "string") return { name: r.selection, path: [] };
  if (!isSelectAll(r)) return undefined;
  const [name, ...path] = r.selection as [string | Token, ...string[]];
  if (typeof name !== "string" && !isToken(name))
    throw new Error(
      "selectAll requires a layer name: a string or a createName token"
    );
  return { name, path };
}

/** A selection as its errors show it: `selectAll("boxes").out`. */
export function selectionText(r: GoFishRef): string {
  const named = selectedName(r);
  if (named === undefined) return "a ref";
  const name =
    typeof named.name === "string"
      ? `"${named.name}"`
      : `createName("${named.name.__tag}")`;
  const path = named.path.map((s) =>
    typeof s === "number" ? `[${s}]` : `.${s}`
  );
  return `${isSelectAll(r) ? "selectAll" : "ref"}(${name})${path.join("")}`;
}

/** Whether chart data is a selection: a `ref`, a `selectAll`, or a list with
 *  a `selectAll` in it. A list of columns holds rows, so it is not one. */
export const isSelection = (
  data: unknown
): data is GoFishRef | SelectAllRef[] =>
  data instanceof GoFishRef ||
  (Array.isArray(data) &&
    columnTableOf(data) === undefined &&
    data.some(isSelectAll));

/** The selections of such data: the one, or the list's, each a
 *  `selectAll`. */
export function selectionsOf(data: GoFishRef | SelectAllRef[]): GoFishRef[] {
  if (data instanceof GoFishRef) return [data];
  const other = data.findIndex((item) => !isSelectAll(item));
  if (other >= 0)
    throw new Error(
      `chart data that lists a selectAll(...) lists only those, and item ${other} is not one.`
    );
  return data;
}

/**
 * Resolve a `GoFishRef` used as chart data against the layer registry, the
 * node-unit way: NO flattening of array data, NO datum spreading, NO `__ref`
 * on plain objects.
 *
 * Either way the result is a list of refs, as all data is a list:
 *
 * - `selectAll` over a string or a `createName` token looks up the named
 *   layer, nearest scope first (`LayerContext.lookup`), and yields a ref per
 *   mark of each matching node ({@link selectMarks}). A path steps into each of those nodes, and every node it
 *   finds is kept (`stepInto`, which a `ref` path takes too).
 * - The singular `ref` over a string looks the layer up the same way and
 *   yields the list of the one matching ref, throwing if the layer matched
 *   zero or more than one mark. Being singular is a check on how many marks
 *   match, not a different data shape.
 * - Any other singular selection (a token, a path, a node) is a direct
 *   reference, resolved in the tree like every inline ref: the list of that
 *   one ref. A token there that names several nodes errors when it is
 *   resolved ("matched N nodes").
 */
export function resolveRefData(
  r: GoFishRef,
  layerContext: LayerContext
): GoFishRef[] {
  const named = selectedName(r);
  if (named === undefined) return [r];
  const { name, path } = named;
  const layer = layerContext.lookup(layerKey(name)!);
  if (!layer) {
    const shown =
      typeof name === "string" ? `"${name}"` : `createName("${name.__tag}")`;
    throw new Error(
      `Layer ${shown} not found. Make sure to call .name(...) with it on the mark first.`
    );
  }

  let marks: MarkAt[] = layer.map((node) => ({ node }));
  path.forEach((seg, i) => {
    const under = pathText([name, ...path.slice(0, i)]);
    marks = stepInto(marks, seg, under, "selectAll path");
  });

  // Singular: exactly one mark expected.
  const count = markCount(marks);
  if (!isSelectAll(r) && count !== 1) {
    throw new Error(
      count === 0
        ? `ref("${name}") matched no nodes.`
        : `ref("${name}") matched ${count} nodes; use selectAll("${name}").`
    );
  }
  return marks
    .flatMap((m) => (m.row === undefined ? marksOf(m.node) : [m]))
    .map(selectMark);
}
