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
 *
 * A channel declared `{ position: "x" }` is a position on the parent's x
 * axis: the node's type there is the interval of its values, pinned, as a
 * mark with a data `x` reports, so the parent's scale spans it and draws its
 * axis, and `place` gets that scale's map (`scales.x`). `place` also gets
 * what `measure` returned, which may carry more than the size.
 */
import { GoFishNode, nestEach } from "../_node";
import type { GoFishAST } from "../_ast";
import {
  CONTINUOUS,
  UNDEFINED,
  type UnderlyingSpace,
} from "../underlyingSpace";
import type { Size } from "../dims";
import { Extent, literalBoxExtent } from "../extent";
import { pxOf } from "../domain";
import { interval } from "../../util/interval";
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
/** A channel that is a position on the parent's x or y axis: the node's
 *  type on that axis is the interval of the channel's values, as a mark's
 *  with a data `x` is, so the parent's scale spans them, draws its axis, and
 *  is shared with siblings. */
export type PositionChannel = { position: "x" | "y" };
type ChannelType = "size" | "pos" | PositionChannel;
/** The parent's map from a data value to a pixel, on each axis a position
 *  channel names, in the node's own frame. */
export type Scales = {
  x?: (value: number) => number;
  y?: (value: number) => number;
};
export type LayoutDefinition<O, C extends string, M extends Partial<Bounds>> = {
  /** Per-child values: a field name in a flow, a list over a child list. */
  channels?: Record<C, ChannelType>;
  /** The size it claims, in pixels, on each axis it gives one; on an axis
   *  it gives none it fills what it is given. On a position axis it claims
   *  its children about their values, and `measure` is not read there. It
   *  may return more than `w` and `h`: `place` gets what it returned. */
  measure?: (children: Child<C>[], options: O) => M | undefined;
  place: (
    bounds: Bounds,
    children: Child<C>[],
    options: O,
    context: {
      scales: Scales;
      /** What `measure` last returned for this node, if it has one. */
      measured: M | undefined;
    }
  ) => Box[];
};

const AXES = { x: 0, y: 1 } as const;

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
  M extends Partial<Bounds> = Partial<Bounds>,
>(def: LayoutDefinition<O, C, M>) {
  const channelNames = Object.keys(def.channels ?? {});
  // The channel that is a position on each axis, if one is.
  const positionOn: Size<string | undefined> = [undefined, undefined];
  const channelTypes: Record<string, ChannelType> = def.channels ?? {};
  for (const [name, type] of Object.entries(channelTypes))
    if (typeof type === "object") positionOn[AXES[type.position]] = name;
  const layoutNode = (opts: any, children: GoFishAST[]): GoFishNode => {
    const kids = () => childrenOf(children, opts, channelNames) as Child<C>[];
    // What `measure` last returned, for `place`: the node is rebuilt when
    // its children or options change, so it lives as long as they do.
    let measured: M | undefined;
    const valuesOn = (axis: 0 | 1): number[] =>
      (opts[positionOn[axis]!] as unknown[]).map(num);
    return new GoFishNode(
      {
        type: "createOperator",
        args: {},
        resolveSharing: nestEach,
        // On a position axis, the interval of the channel's values, pinned,
        // as a mark at a data `x` reports: the parent's scale spans it.
        resolveUnderlyingSpace: (): Size<UnderlyingSpace> =>
          ([0, 1] as const).map((axis) => {
            if (positionOn[axis] === undefined) return UNDEFINED;
            const vs = valuesOn(axis);
            return CONTINUOUS(
              interval(Math.min(...vs), Math.max(...vs)),
              "pinned"
            );
          }) as Size<UnderlyingSpace>,
        // Its measured size in pixels, or nothing: it fills. On a position
        // axis, each child's own box about its value, as a scatter's dots
        // claim (`boxExtent` on a pinned point).
        resolveExtent: (_ce, _cs, spaces) => {
          const own = (measured = def.measure?.(kids(), opts));
          return ([0, 1] as const).map((axis) => {
            if (positionOn[axis] === undefined)
              return literalBoxExtent(spaces[axis], {
                size: axis === 0 ? own?.w : own?.h,
              });
            const vs = valuesOn(axis);
            const half = children.map((c) => (ownSize(c, axis) ?? 0) / 2);
            return Extent(
              Pwl.envelope(vs.map((v, i) => Pwl.affine(v, half[i]))),
              Pwl.envelope(vs.map((v, i) => Pwl.affine(-v, half[i])))
            );
          }) as Size<Extent | undefined>;
        },
        layout: (size, scales, childAsts) => {
          const bounds = { w: size[0], h: size[1] };
          // The parent's map on each position axis. The node sits at its
          // parent's origin there (translate 0), so a pixel of the map is a
          // pixel of the node's own frame.
          const toPx = (axis: 0 | 1) => {
            if (positionOn[axis] === undefined) return undefined;
            const map = scales[axis]?.map;
            if (map === undefined)
              throw new Error(
                `[gofish] createOperator: the channel "${positionOn[axis]}" ` +
                  `is a position on ${axis === 0 ? "x" : "y"}, but the ` +
                  `parent hands down no scale on that axis.`
              );
            return (v: number) => pxOf(map, v);
          };
          const [sx, sy] = [toPx(0), toPx(1)];
          const boxes = def.place(bounds, kids(), opts, {
            scales: { ...(sx && { x: sx }), ...(sy && { y: sy }) },
            measured,
          });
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
          // On a position axis, the box is where the children landed, and
          // the node stays at its parent's origin.
          const span = (axis: 0 | 1) => {
            const lo = boxes.map((b) => (axis ? b.y : b.x));
            const hi = boxes.map(
              (b, i) =>
                lo[i] + ((axis ? b.h : b.w) ?? ownSize(childAsts[i], axis) ?? 0)
            );
            const min = Math.min(...lo);
            return { min, size: Math.max(...hi) - min };
          };
          const at = (axis: 0 | 1) => positionOn[axis] !== undefined;
          return {
            intrinsicDims: {
              0: at(0) ? span(0) : { min: 0, size: bounds.w },
              1: at(1) ? span(1) : { min: 0, size: bounds.h },
            },
            transform: {
              translate: { 0: at(0) ? 0 : undefined, 1: at(1) ? 0 : undefined },
            },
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
        { type: typeof type === "object" ? "pos" : type, entry: true },
      ])
    ) as any,
    // A position channel's field titles its axis, as `scatter`'s `x` does.
    axisFields: (opts: any) => {
      const field = (axis: 0 | 1) => {
        const f = positionOn[axis] && opts[positionOn[axis]];
        return typeof f === "string" ? f : undefined;
      };
      return { x: field(0), y: field(1) };
    },
  });
}
