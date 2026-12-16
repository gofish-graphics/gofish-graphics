/**
 * From marks to their anchors (#47): the part of `anchors(name?)` (see
 * anchors.ts) that `resolve` reads too, kept apart so chart.ts can import it
 * without the `spread` and `chart` that anchors.ts builds on.
 */
import { GoFishNode } from "../_node";
import { GoFishRef, tagsInScope } from "../_ref";
import { ref } from "../shapes/ref";
import type { Operator } from "../types";
import type { LayerContext } from "./markResult";

/** A flow step from marks to their anchors, which a `resolve` also takes as
 *  its `from`. */
export type AnchorsStep = Operator<any[], any[]> & {
  readonly anchorsName: string | undefined;
};

/** True when `x` is an `anchors(...)` step. */
export const isAnchorsStep = (x: unknown): x is AnchorsStep =>
  typeof x === "function" && "anchorsName" in x;

/**
 * The anchors of each mark in `items` (refs to marks built with `.anchors`,
 * or their nodes), as refs, mark by mark, each mark's in tree order: the
 * nodes of type `anchor` in the mark's scope (`tagsInScope`), of the set
 * `name` if given. A mark with no anchors of the set gives none; a name no
 * mark has is an error, and so is an item that is no scope root, which has
 * no anchors at all.
 */
export function anchorsOf(
  items: readonly unknown[],
  name: string | undefined,
  where: string
): GoFishRef[] {
  const out: GoFishRef[] = [];
  const names = new Set<string>();
  for (const item of items) {
    const node = item instanceof GoFishRef ? item.handle : item;
    if (!(node instanceof GoFishNode))
      throw new Error(
        `${where}: each item is a mark (a ref to one, as a .layer(...) tier ` +
          `or a selectAll gives it); got ${typeof item}.`
      );
    if (!node._isScope)
      throw new Error(
        `${where}: a ${node.type} has no anchors. A mark has anchors when it ` +
          `is built with .anchors({ ... }).`
      );
    for (const { tag, node: n } of tagsInScope(node)) {
      if (n.type !== "anchor") continue;
      names.add(tag);
      if (name === undefined || tag === name)
        out.push(ref({ __ref: n }) as unknown as GoFishRef);
    }
  }
  if (name !== undefined && out.length === 0 && names.size > 0)
    throw new Error(
      `${where}: no set of anchors is named "${name}". The marks have ` +
        `${[...names].map((s) => `"${s}"`).join(", ")}.`
    );
  return out;
}

/** The marks a `.layer(...)` tier was given (`LayerContext.givenMarks`),
 *  which `anchors(name)` reads as the `from` of a `resolve`. */
export function givenMarksOf(
  layerContext: LayerContext,
  where: string
): readonly GoFishRef[] {
  const given = layerContext.givenMarks();
  if (given === undefined)
    throw new Error(
      `${where}: anchors(...) as the source of a resolve reads the marks a ` +
        `.layer(...) tier is given, the marks of the tier before it; this ` +
        `resolve is not in a .layer(...) tier.`
    );
  return given;
}
