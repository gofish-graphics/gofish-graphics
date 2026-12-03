/**
 * PROTOTYPE (user-space layouts): `withBounds(children, fn, options?)`.
 *
 * A node whose arrangement is a user function of the bounds it is given.
 * The children are its children from construction, so every pass before
 * layout (color, aliases, refs, types, keyed domains, axes, chrome,
 * selection layers, glyph fit, embedding) has already walked them. In the
 * place pass (`layout`), `fn({ w, h }, children)` returns an ordinary
 * arrangement of them, built with the lowercase combinators; the
 * arrangement becomes this node's one child, the engine runs the
 * structural passes the new operator nodes need (the `reresolve` recipe of
 * `gofish.tsx`, plus embedding), and the arrangement is laid out in the
 * bounds, as a scope of its own (`nestEach`: its room is given from
 * outside, so a layer in it fits its σ to the bounds).
 *
 * From outside the node is one box that fills the room it is given, or
 * has the size `options` gives it, and claims nothing else.
 */
import { GoFishNode, nestEach, type ResolveSharing } from "../_node";
import type { GoFishAST } from "../_ast";
import { resolveReferences } from "../_ref";
import { UNDEFINED, type UnderlyingSpace } from "../underlyingSpace";
import { elaborateOwnDims, type Size } from "../dims";
import { literalBoxExtent } from "../extent";
import { LayerContext, resolveMarkResult } from "../marks/markResult";
import type { MarkChild } from "../types";
import { now } from "../../util";
import { fixedFits } from "../layoutWarnings";

export type Bounds = { w: number; h: number };

/** Each child is a scope of its own, in a room of its own (`nestEach`), and
 *  a space of its own for the keyed domains: its scale, domain included,
 *  is its own. */
const ownScales: ResolveSharing = (childNodes, constraints) => {
  const plan = nestEach(childNodes, constraints);
  const all = () => new Set(childNodes.map((_, i) => i));
  return { ...plan, spaces: [all(), all()] };
};

/** The third argument of a `withBounds` function. */
export type BoundsTools = {
  /**
   * Whether `layout` fits the bounds: its parts that do not scale with the
   * data (pixel sizes, gaps, text) fit, so a scale exists that puts the
   * whole layout inside the bounds. The test the engine already runs when
   * it warns that fixed parts overflow (`fixed-overflow`).
   */
  fits: (layout: MarkChild) => boolean;
};

export type WithBoundsFn = (
  bounds: Bounds,
  children: GoFishNode[],
  tools: BoundsTools
) => MarkChild;

export type WithBoundsOptions = { w?: number; h?: number };

/** The nodes of the arrangement down to the given children, and the leaves
 *  it reached that are not given children. */
function checkLeaves(root: GoFishNode, given: ReadonlySet<GoFishNode>): void {
  const visit = (n: GoFishAST) => {
    if (!(n instanceof GoFishNode)) return;
    if (given.has(n)) return;
    if (n.children.length === 0)
      throw new Error(
        `[gofish] withBounds: the layout its function returned has a ` +
          `${n.type} that is not one of the children it was given. The ` +
          `function arranges the children it is handed with operators ` +
          `(stack, spread, layer, ...); it must not create marks or charts.`
      );
    n.children.forEach(visit);
  };
  visit(root);
}

/** Whether a node sits inside a coordinate space. */
const insideCoord = (n: GoFishNode | undefined): boolean => {
  for (let p = n; p !== undefined; p = p.parent)
    if (p.type === "coord") return true;
  return false;
};

export function WithBounds(
  options: WithBoundsOptions,
  children: GoFishNode[],
  fn: WithBoundsFn,
  names: LayerContext
): GoFishNode {
  const own = elaborateOwnDims<number>(options);

  // The children as the function sees them, fixed at the first layout. An
  // early pass may have wrapped a child in place (a chrome ring, a label
  // layer), and then the wrapper is the child the function arranges.
  let given: GoFishNode[] | undefined;

  /** Build what `fn` returned over the given children, in the call. */
  const build = (node: GoFishNode, result: MarkChild): GoFishNode => {
    const arranged = now(
      resolveMarkResult(result, names.child()),
      "withBounds' layout function"
    );
    checkLeaves(arranged, new Set(given));
    return arranged;
  };

  /** Make `arranged` this node's one child and run the structural passes
   *  its new operator nodes need: the session, the axis-scope hooks
   *  (a spread installs its constraints there), references, the type walk
   *  and the embedding. The given children were resolved before and keep
   *  what they consumed; their memoized types and claims are cleared,
   *  because the sharing and the scope around them changed. */
  const install = (node: GoFishNode, arranged: GoFishNode) => {
    node.children = [arranged];
    arranged.parent = node;
    node.INTERNAL_setSharing(ownScales);
    arranged.setRenderSession(node.getRenderSession());
    arranged.resolveAliases();
    resolveReferences(arranged);
    arranged.clearUnderlyingSpace();
    arranged.resolveUnderlyingSpace();
    arranged.resolveEmbedding(insideCoord(node));
  };

  const node: GoFishNode = new GoFishNode(
    {
      type: "withBounds",
      args: { dims: own.dims },
      // Nothing inside shares a scale with anything outside: each child is
      // a scope of its own before the function has run, and the one
      // arrangement is after.
      resolveSharing: ownScales,
      // It orders nothing by data on either axis: it fills its room.
      resolveUnderlyingSpace: (): Size<UnderlyingSpace> => [
        UNDEFINED,
        UNDEFINED,
      ],
      // It claims its own size where it has one, in pixels, and nothing
      // where it fills: its children are scopes of their own.
      resolveExtent: (_childExtents, _childSpaces, spaces) => [
        literalBoxExtent(spaces[0], own.dims[0] as any),
        literalBoxExtent(spaces[1], own.dims[1] as any),
      ],
      layout: (size, scales, _children, self, shape) => {
        given ??= self.children as GoFishNode[];
        const bounds = ([0, 1] as const).map((dir) => {
          const declared = self.fixedSize(dir);
          if (declared === undefined) return size[dir];
          if (typeof declared !== "number")
            throw new Error(
              "[gofish] withBounds: its w and h are pixels; a data size has " +
                "no scale to read it in outside the node."
            );
          return declared;
        }) as unknown as Size;
        if (!Number.isFinite(bounds[0]) || !Number.isFinite(bounds[1]))
          throw new Error(
            `[gofish] withBounds: it was given no bounds (${bounds[0]} × ` +
              `${bounds[1]} px). Give the render or the node a size ` +
              `(withBounds(children, fn, { w, h })).`
          );

        const tools: BoundsTools = {
          fits: (candidate) => {
            const arranged = build(self, candidate);
            install(self, arranged);
            return fixedFits(arranged, bounds);
          },
        };
        const arranged = build(
          self,
          fn({ w: bounds[0], h: bounds[1] }, [...given], tools)
        );
        install(self, arranged);
        // Its own scale: the arrangement is handed no σ from outside, and
        // solves its own against the bounds.
        const placed = arranged.layout(bounds, [undefined, undefined], shape);
        placed.place(0, bounds[0] / 2, "center");
        placed.place(1, bounds[1] / 2, "center");
        return {
          intrinsicDims: {
            0: { min: 0, size: bounds[0] },
            1: { min: 0, size: bounds[1] },
          },
          transform: { translate: { 0: undefined, 1: undefined } },
        };
      },
    },
    children
  );
  own.bind(node);
  return node;
}
