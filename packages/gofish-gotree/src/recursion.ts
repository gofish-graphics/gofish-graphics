import type { HierarchyNode } from "d3-hierarchy";
import type { Combiner, CombinerSpec, GoTreeSpec } from "./spec";
import { distribute, type DistributeOptions } from "./helpers";
import { nodePath, toDatum } from "./data";
import { fr } from "gofish-graphics";

// Resolve a CombinerSpec to a concrete Combiner for this depth. A plain combiner
// is a function; a depth-indexed one is a branded { atDepth } object.
const resolve = (c: CombinerSpec, depth: number): Combiner =>
  typeof c === "function" ? c : c.atDepth(depth);

// Default combiners use `distribute` constraints (one axis each) rather
// than the coupled `spread` operator, mirroring the in-example convention.
// y reads top-down (issue #143/#16), so `order: "forward"` puts the parent
// at the top of a flat tree.
const parentAbove = (spacing: DistributeOptions["spacing"]): Combiner =>
  distribute({ dir: "y", spacing, alignment: "middle" });
const sideBySide = (spacing: DistributeOptions["spacing"]): Combiner =>
  distribute({ dir: "x", spacing, alignment: "start" });

// A flat tree's default gaps are pixels. Under a coord, whose axes may not be
// in pixels, each is one share of the room.
const parentChildOf = (spec: GoTreeSpec): CombinerSpec =>
  spec.parentChild ?? parentAbove(spec.coord === undefined ? 32 : fr(1));
const siblingOf = (spec: GoTreeSpec): CombinerSpec =>
  spec.sibling ?? sideBySide(spec.coord === undefined ? 16 : fr(1));

// The growth axis of the parent↔child relationship at a given depth — i.e. the
// direction along which a parent and its children separate. Links read it to
// bend/curve along the tree's actual growth direction (a vertical tree's
// orthogonal elbow bends on y, a horizontal one on x). Undefined when the
// combiner doesn't declare a single axis (a diagonal cascade, or a user-
// supplied plain function), in which case links fall back to geometry.
export const growthDirAtDepth = (
  spec: GoTreeSpec,
  depth: number
): "x" | "y" | undefined => resolve(parentChildOf(spec), depth).growthDir;

const nameMark = (mark: any, pathName: string) => {
  if (mark && typeof mark.name === "function") return mark.name(pathName);
  return mark;
};

export function renderSubtree(node: HierarchyNode<any>, spec: GoTreeSpec): any {
  const datum = toDatum(node);
  const pathName = nodePath(node);
  const nodeMark = nameMark(spec.node!(datum), pathName);

  if (!node.children?.length) return nodeMark;

  const kids = node.children.map((c) => renderSubtree(c, spec));
  // Resolve both combiners at this node's depth, so a level's parentChild and
  // its children's sibling grouping alternate in sync (see `alternate`/`perDepth`).
  const sibling = resolve(siblingOf(spec), node.depth);
  const childGroup = sibling(kids);

  const parentChild = resolve(parentChildOf(spec), node.depth);
  return parentChild([nodeMark, childGroup]);
}
