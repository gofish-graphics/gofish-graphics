import { GoFishAST } from "../_ast";
import { GoFishNode } from "../_node";
import { createNodeOperator } from "../withGoFish";
import { lowerChildrenOffset } from "../displayList/lowerHelpers";

/**
 * offset: shift a single child by `(x, y)` pixels **at render time only**.
 *
 * The child's reported layout bounds are passed through unchanged — `offset`
 * does NOT move the bbox it advertises to its parent, it only nudges the
 * pixels in the rendered SVG. This makes it the right tool when something
 * else (e.g. a `mask` region rect) defines the visible bounds and you just
 * need to slide the underlying content beneath it.
 *
 * Layout `transform.translate` stays `[undefined, undefined]` — the "parent
 * can place me" signal — and the `(x, y)` shift is added on top of whatever
 * translate the parent assigns, inside `render`. Never collapse the
 * `undefined`s to `0`; doing so would steal placement from the parent.
 *
 * The shift is in pixels on the screen, inside a coordinate space too: a
 * positive `y` moves the content down the screen, wherever the space draws
 * it.
 *
 * Exactly one child is required.
 */
export const offset = createNodeOperator<{ x?: number; y?: number }, GoFishAST>(
  (opts, children) => {
    if (children.length !== 1) {
      throw new Error("offset expects exactly one child");
    }
    const dx = opts.x ?? 0;
    const dy = opts.y ?? 0;
    return new GoFishNode(
      {
        type: "offset",
        resolveUnderlyingSpace: (childSpaces) => childSpaces[0] ?? [],
        resolveExtent: (childExtents) =>
          childExtents[0] ?? [undefined, undefined],
        layout: (size, scales, layoutChildren) => {
          const child = layoutChildren[0].layout(size, scales);
          child.place("x", 0, "baseline");
          child.place("y", 0, "baseline");
          return {
            intrinsicDims: [
              {
                min: child.dims[0].min ?? 0,
                size: child.dims[0].size ?? 0,
              },
              {
                min: child.dims[1].min ?? 0,
                size: child.dims[1].size ?? 0,
              },
            ],
            transform: { translate: [undefined, undefined] },
          };
        },
        // The shift comes after the space's map: with no space, that is the
        // child's own translate.
        lower: ({ transform, coordinateTransform: space }, _children, node) =>
          space === undefined
            ? lowerChildrenOffset(node, transform, undefined, dx, dy)
            : lowerChildrenOffset(node, transform, {
                ...space,
                transform: (p) => {
                  const [x, y] = space.transform(p);
                  return [x + dx, y + dy];
                },
              }),
      },
      children
    );
  }
);
