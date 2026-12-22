/**
 * The mark a `.label()` or `.tooltip()` describes. A node that only moves its
 * content (`GoFishNode.contentShift`: a `.translate(...)`, an `attach`, so
 * `.anchors(...)`) is that content to both, wherever they are chained. So
 * `.anchors(s).label(f)` is `.label(f).anchors(s)`: the label reads the
 * mark's fill, outline and default placement, and the tooltip its rows and
 * channels.
 */
import { GoFishNode } from "../_node";
import { wireOf } from "../wire";

/** The node in `node` that a label or a tooltip on it goes to: `node`, or
 *  its content where it only moves that. Content with no rows of its own (a
 *  chart) is not a mark drawn from `node`'s rows, so it stops there. */
export function describedNode(node: GoFishNode): GoFishNode {
  let n = node;
  while (n.contentShift !== undefined) {
    const content = n.children[0];
    if (!(content instanceof GoFishNode) || content.datum === undefined) break;
    n = content;
  }
  return n;
}

/** The wire of the mark a tooltip on `mark` describes, whose channels name
 *  the fields it draws: `mark`'s, or an `attach`'s first child's. (A
 *  `.translate(...)` is part of its mark's wire.) */
export function describedWire(
  mark: unknown
): { type?: string; opts?: Record<string, unknown> } | undefined {
  let wire = wireOf(mark);
  while (wire?.type === "attach") wire = wireOf(wire.children[0]);
  return wire;
}
