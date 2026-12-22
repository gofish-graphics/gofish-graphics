/**
 * From marks to their anchors (#47): what `anchors(set?)` and `resolve`'s
 * `anchors` option (chart.ts) both read.
 */
import { GoFishNode } from "../_node";
import { GoFishRef, tagsInScope } from "../_ref";
import { selectNode } from "./resolveRefData";

/** The component `node` is, or is a `.translate(...)` of (a `position` node
 *  around it). */
function componentOf(node: GoFishNode): GoFishNode {
  let n = node;
  while (n.type === "position" && n.children[0] instanceof GoFishNode)
    n = n.children[0];
  return n;
}

/**
 * The anchors of each mark in `items` (refs to marks built with `.anchors`
 * or `attach`, or their nodes), as refs, mark by mark, each mark's in tree
 * order: the token-named nodes of type `anchor` in the mark (`tagsInScope`),
 * of the set `name` if given. A mark with no anchors of the set gives none
 * (a node no link touches). Marks that were never given anchors are an
 * error, and so is a name none of them has.
 */
export function anchorsOf(
  items: readonly unknown[],
  name: string | undefined,
  where: string
): GoFishRef[] {
  const out: GoFishRef[] = [];
  const names = new Set<string>();
  let attached = items.length === 0;
  for (const item of items) {
    const node = item instanceof GoFishRef ? item.handle : item;
    if (!(node instanceof GoFishNode))
      throw new Error(
        `${where}: each item is a mark (a ref to one, as a .layer(...) tier ` +
          `or a selectAll gives it); got ${typeof item}.`
      );
    const component = componentOf(node);
    attached ||= component.type === "attach";
    for (const { tag, node: n } of tagsInScope(component)) {
      if (n.type !== "anchor") continue;
      names.add(tag);
      if (name === undefined || tag === name) out.push(selectNode(n));
    }
  }
  if (!attached && names.size === 0)
    throw new Error(
      `${where}: none of the marks has anchors. A mark has anchors when it ` +
        `is built with .anchors({ ... }).`
    );
  if (name !== undefined && out.length === 0 && names.size > 0)
    throw new Error(
      `${where}: no set of anchors is named "${name}". The marks have ` +
        `${[...names].map((s) => `"${s}"`).join(", ")}.`
    );
  return out;
}
