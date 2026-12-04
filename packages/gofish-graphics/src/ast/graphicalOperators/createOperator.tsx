/**
 * PROTOTYPE (user-space layouts): `createOperator({ channels, measure, place })`.
 *
 * A layout operator written by a user, on the same hooks the built-in `tile`
 * and `pack` use. `place(bounds, children, options)` returns one box per
 * child, in pixels: each child is laid out in its box (`w`, `h`), or at its
 * own size when the box gives none, and placed with its min corner at
 * `x, y`. `measure(children, options)` is the size the node claims, in
 * pixels; without it the node claims nothing and fills the room it is
 * given, as `tile` does. Either way `place` gets the room the parent hands
 * it. One definition makes both surfaces (`createFlowOperator`): `op({ by })`
 * in a flow, and `op({ ... }, [a, b])` over a child list. Each child is a
 * scope of its own (`nestEach`), as a tile is.
 */
import { GoFishNode, nestEach } from "../_node";
import type { GoFishAST } from "../_ast";
import { UNDEFINED, type UnderlyingSpace } from "../underlyingSpace";
import type { Size } from "../dims";
import { literalBoxExtent } from "../extent";
import { createFlowOperator } from "../marks/createFlowOperator";
import { splitEntries } from "../datumProjection";
import { getValue, isValue } from "../data";
import * as Pwl from "../solver/pwl";
import { enclosingCircle } from "../geometry/enclosingCircle";

export type Bounds = { w: number; h: number };
/** Where a child goes: its min corner, and the size it is laid out at. */
export type Box = { x: number; y: number; w?: number; h?: number };
/** What `measure` and `place` read about a child: each declared channel's
 *  value as a number (a channel named `r` stands in for its circle's
 *  radius), and these. */
export type Child<C extends string = never> = { [K in C]: number } & {
  /** Its own pixel size, `undefined` where it fills the room it is given. */
  w: number | undefined;
  h: number | undefined;
  /** The radius of its enclosing circle, when it has a size of its own. */
  r: number | undefined;
  datum: unknown;
  key: string | undefined;
};
export type LayoutDefinition<O, C extends string> = {
  /** Per-child values: a field name in a flow, a list over a child list. */
  channels?: Record<C, "size" | "pos">;
  measure?: (children: Child<C>[], options: O) => Bounds | undefined;
  place: (bounds: Bounds, children: Child<C>[], options: O) => Box[];
};

const num = (v: any): number => Number(isValue(v) ? getValue(v) : v);

/** A child's own pixel size on an axis: its claim, when it claims one with
 *  no scale in it. (Not `fillsRoom`: under `nestEach` every child is a
 *  scope, and a scope reads as filling whatever it claims.) */
const ownSize = (node: GoFishAST, axis: 0 | 1): number | undefined => {
  if (!(node instanceof GoFishNode)) return undefined;
  const width = node.resolveExtent()[axis]?.width;
  return width !== undefined && Pwl.isConstant(width)
    ? Pwl.at(width, 0)
    : undefined;
};

/** The children as the user functions see them. `r` is read by a trial
 *  layout at the child's own size, only when the function asks for it. */
const childrenOf = (
  nodes: readonly GoFishAST[],
  opts: Record<string, any>,
  channels: string[]
): Child<string>[] =>
  nodes.map((node, i) => {
    const [w, h] = [ownSize(node, 0), ownSize(node, 1)];
    const child: Record<string, unknown> = {
      w,
      h,
      get r() {
        if (w === undefined || h === undefined) return undefined;
        node.layout([w, h], [undefined, undefined]);
        return enclosingCircle(node.geometry()).r;
      },
      datum: (node as GoFishNode).datum,
      key: (node as GoFishNode).key,
    };
    // A channel the caller gives replaces what the child reports.
    for (const c of channels)
      if (opts[c] !== undefined)
        Object.defineProperty(child, c, { value: num(opts[c][i]) });
    return child as Child<string>;
  });

export function createOperator<
  O extends Record<string, any> = Record<string, never>,
  C extends string = never,
>(def: LayoutDefinition<O, C>) {
  const channelNames = Object.keys(def.channels ?? {});
  const layoutNode = (opts: any, children: GoFishAST[]): GoFishNode => {
    const kids = () => childrenOf(children, opts, channelNames) as Child<C>[];
    return new GoFishNode(
      {
        type: "createOperator",
        args: {},
        resolveSharing: nestEach,
        resolveUnderlyingSpace: (): Size<UnderlyingSpace> => [
          UNDEFINED,
          UNDEFINED,
        ],
        // Its measured size in pixels, or nothing: it fills.
        resolveExtent: (_ce, _cs, spaces) => {
          const own = def.measure?.(kids(), opts);
          return [
            literalBoxExtent(spaces[0], { size: own?.w }),
            literalBoxExtent(spaces[1], { size: own?.h }),
          ];
        },
        layout: (size, scales, childAsts) => {
          const bounds = { w: size[0], h: size[1] };
          const boxes = def.place(bounds, kids(), opts);
          if (boxes.length !== childAsts.length)
            throw new Error(
              `[gofish] createOperator: place returned ${boxes.length} boxes ` +
                `for ${childAsts.length} children; it returns one per child.`
            );
          childAsts.forEach((child, i) => {
            const { x, y, w, h } = boxes[i];
            if (w !== undefined && h !== undefined) {
              const p = child.layout([w, h], scales);
              p.place(0, x + w / 2, "center");
              p.place(1, y + h / 2, "center");
            } else {
              const own = [ownSize(child, 0) ?? 0, ownSize(child, 1) ?? 0];
              const p = child.layout(own as Size, scales);
              p.place(0, x, "min");
              p.place(1, y, "min");
            }
          });
          return {
            intrinsicDims: {
              0: { min: 0, size: bounds.w },
              1: { min: 0, size: bounds.h },
            },
            transform: { translate: { 0: undefined, 1: undefined } },
          };
        },
      },
      children
    );
  };
  type Options = Partial<O> & { by?: any } & { [K in C]?: any };
  return createFlowOperator<any, Options>(layoutNode as any, {
    split: ({ by }, d) => splitEntries(by, d),
    channels: Object.fromEntries(
      Object.entries(def.channels ?? {}).map(([k, type]) => [
        k,
        { type, entry: true },
      ])
    ) as any,
  });
}
