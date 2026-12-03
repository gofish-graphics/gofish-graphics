/**
 * PROTOTYPE (user-space layouts): measured lengths in a plain function.
 *
 * `measure(child)` is a child's width and height as lengths that may
 * depend on the scale σ: a value read off the child's claim when the claim
 * walk asks for it, not before. Lengths compose with `add`, `sub`, `times`
 * and `maxLength`, and a relation takes them as its numbers (a gap, a
 * pitch). A decision needs pixels, and a measured length has pixels only
 * when the scale does not change it (`.pixels` throws otherwise).
 */
import { GoFishNode } from "./_node";
import type { GoFishAST } from "./_ast";
import { SlotOperand, type ConstraintRef } from "./constraints/shared";
import { measured, type LengthValue } from "./length";
import { axisName } from "./constraints/shared";

/** What `measure` reads: a built node (a child a `withBounds` function is
 *  handed), or a constraint operand (a `.relate()` name). */
export type Measurable = GoFishNode | ConstraintRef;

const nodeOf = (child: Measurable): GoFishAST => {
  if (child instanceof GoFishNode) return child;
  // A slot operand (a `.relate()` child by position) reads its slot of the
  // layer that handed it out. A name bound by a `.relate()` call, or a node
  // a pass built, reads its nodes without a layer.
  const nodes = child.means(
    child instanceof SlotOperand
      ? child.layer
      : (undefined as unknown as GoFishNode)
  );
  if (nodes.length !== 1)
    throw new Error(
      `measure(${child.name}): it means ${nodes.length} nodes; measure one.`
    );
  return nodes[0];
};

/** A child's width and height as measured lengths. */
export function measure(child: Measurable): {
  w: LengthValue;
  h: LengthValue;
} {
  const on = (axis: 0 | 1) =>
    measured(() => {
      const node = nodeOf(child);
      const width = node.resolveExtent()[axis]?.width;
      if (width === undefined)
        throw new Error(
          `measure(...) on ${axisName(axis)}: the ${node.type} asks for no ` +
            `size there (it fills the room it is given), so it has no ` +
            `length to read.`
        );
      return width;
    });
  return { w: on(0), h: on(1) };
}
