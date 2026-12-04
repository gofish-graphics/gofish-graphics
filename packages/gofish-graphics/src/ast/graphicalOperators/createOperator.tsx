/**
 * PROTOTYPE (user-space layouts): `createOperator({ channels, measure,
 * place, geometry })`.
 *
 * A layout operator written by a user, on the same hooks the built-in `tile`
 * and `pack` use. Each function takes one object.
 * `place({ bounds, children, options, scales, measured })` returns one box
 * per child, in pixels: each child is laid out in its box (`w`, `h`), or at
 * its own size when the box gives none, and placed with its min corner at
 * `x, y`. `measure({ children, options })` is the size the node claims, in
 * pixels; without it the node claims nothing and fills the room it is
 * given, as `tile` does. Either way `place` gets the room the parent hands
 * it (`bounds`). One definition makes both surfaces (`createFlowOperator`):
 * `op({ by })` in a flow, and `op({ ... }, [a, b])` over a child list. Each
 * child is a scope of its own (`nestEach`), as a tile is.
 *
 * A child is read through the engine's geometry interface (`geometry/`):
 * its `box`, its enclosing `circle` and its `outline`, the same queries the
 * built-in operators read (`pack` reads the circle, `enclose` the outline).
 * The circle and the outline need the child laid out: they are read
 * lazily, by a trial layout at the child's own size, only when the function
 * reads them. `child.at({ w, h })` is the same three as the child would be
 * if handed a box of that size, by a trial layout there (one per size).
 * Its channels are fields of their own (`child.weight`).
 * `child.circleIn({ w, h })` is the radius of that circle with no trial
 * layout when the child can say how its circle grows with its box (the
 * engine's sizing-time query, `GoFishNode.circleIn`): a node reports it
 * from its options and its children's answers, and a user operator through
 * its own `circleIn({ bounds, ... })`. A child that cannot say is laid out
 * there, as by `at`.
 *
 * The node reports its own geometry the same way: `geometry({ bounds,
 * children, options, measured })`, called after `place` (lazily, when a
 * parent reads it), returns its `circle` and its `outline`; each child
 * there carries its placed box, circle and outline in the node's frame. A
 * query it leaves out is the engine's default (`defaultGeometry`): the box,
 * and the smallest circle around the children's circles.
 *
 * A channel declared `{ position: "x" }` is a position on the parent's x
 * axis: the node's type there is the interval of its values, pinned, as a
 * mark with a data `x` reports, so the parent's scale spans it and draws its
 * axis, and `place` gets that scale's map (`scales.x`). `place` and
 * `geometry` also get what `measure` returned, which may carry more than
 * the size.
 */
import {
  GoFishNode,
  defaultGeometry,
  nestEach,
  placedTranslate,
  trialLayouts,
  type GeometryFn,
} from "../_node";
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
import {
  enclosingCircle,
  translateCircle,
  translateOutline,
  type Circle,
  type Geometry,
  type Outline,
} from "../geometry";

export type Bounds = { w: number; h: number };
/** Where a child goes: its min corner, and the size it is laid out at. */
export type Box = { x: number; y: number; w?: number; h?: number };
export type { Circle, Outline };

/** The engine's shape queries, as a user function reads them. */
type Shape = {
  /** The smallest circle around it the engine knows (`enclosingCircle`):
   *  its own shape's, or the one around its box. */
  readonly circle: Circle;
  /** Its outlines (`HasOutline`), sampled within `tolerance` pixels: its own
   *  shape's, or its box. */
  readonly outline: (tolerance: number) => Outline[];
};
type Fields<C extends string> = { [K in C]: number } & {
  datum: unknown;
  key: string | undefined;
};
/** A child as it would be laid out in a box of a given size: the box it
 *  takes there, and its circle and outline in that box's frame (min corner
 *  at 0, 0). */
export type ShapeAt = Shape & { readonly box: Bounds };
/** What `measure` and `place` read about a child: each declared channel's
 *  value as a number, its own size, and its circle and outline in its own
 *  box's frame (min corner at 0, 0), which a trial layout at its own size
 *  computes on first read. A child that fills the room it is given has no
 *  size of its own (`undefined`), and reading its circle or outline throws.
 *  `at({ w, h })` is the child as it would be if handed a box of that
 *  size: a trial layout there, one per size. */
export type Child<C extends string = never> = Fields<C> &
  Shape & {
    readonly box: { w: number | undefined; h: number | undefined };
    at: (size: Bounds) => ShapeAt;
    /** The radius of its circle if handed a box of `w × h`, before layout:
     *  what the child reports of how its circle grows with its box (a
     *  constant for a pixel size, half the box plus its stroke for a mark
     *  that takes its box, ...), or a trial layout there when it cannot
     *  say. The circle's center is the middle of the box it takes. */
    circleIn: (size: Bounds) => number;
  };
/** What `geometry` reads about a child: where it was placed, and its circle
 *  and outline, all in the node's frame. */
export type PlacedChild<C extends string = never> = Fields<C> &
  Shape & {
    readonly box: { x: number; y: number; w: number; h: number };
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
/** What `measure` is handed. (Exported so a definition can name its
 *  options' type on one function: `MeasureArgs<{ gap?: number }, "r">`.) */
export type MeasureArgs<O, C extends string = never> = {
  children: Child<C>[];
  options: O;
};
/** What `place` is handed. */
export type PlaceArgs<O, C extends string = never, M = unknown> = {
  bounds: Bounds;
  children: Child<C>[];
  options: O;
  scales: Scales;
  /** What `measure` last returned for this node, if it has one. */
  measured: M | undefined;
};
/** What `geometry` is handed. */
export type GeometryArgs<O, C extends string = never, M = unknown> = {
  bounds: Bounds;
  children: PlacedChild<C>[];
  options: O;
  measured: M | undefined;
};
/** What `circleIn` is handed: the box, as `place` would be. */
export type CircleInArgs<O, C extends string = never, M = unknown> = {
  bounds: Bounds;
  children: Child<C>[];
  options: O;
  measured: M | undefined;
};
/** What `geometry` reports: the engine's queries it answers. */
export type ReportedGeometry = {
  circle?: Circle;
  outline?: (tolerance: number) => Outline[];
};
export type LayoutDefinition<O, C extends string, M extends Partial<Bounds>> = {
  /** Per-child values: a field name in a flow, a list over a child list. */
  channels?: Record<C, ChannelType>;
  /** The size it claims, in pixels, on each axis it gives one; on an axis
   *  it gives none it fills what it is given. On a position axis it claims
   *  its children about their values, and `measure` is not read there. It
   *  may return more than `w` and `h`: `place` gets what it returned. */
  measure?: (args: MeasureArgs<O, C>) => M | undefined;
  place: (args: PlaceArgs<O, C, M>) => Box[];
  /** The shape it reports to its parent, in its own frame (that of
   *  `bounds`): its enclosing circle, its outlines, or both. A query it
   *  leaves out is the engine's default. */
  geometry?: (args: GeometryArgs<O, C, M>) => ReportedGeometry;
  /** The radius of the circle it reports (`geometry`'s) if handed
   *  `bounds`, before layout, centered in the box it takes: how its circle
   *  grows with its box, read by a parent that fits its children by their
   *  circles. Without it, a parent that asks lays it out there (a trial). */
  circleIn?: (args: CircleInArgs<O, C, M>) => number;
};

const AXES = { x: 0, y: 1 } as const;
/** The fields of a child that are not channels. */
const RESERVED = new Set(["box", "circle", "outline", "datum", "key"]);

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

/** A child's fields: its data, and each channel the caller gives, which
 *  replaces what the child reports. */
const fieldsOf = (
  node: GoFishAST,
  i: number,
  opts: Record<string, any>,
  channels: string[]
): Record<string, unknown> => {
  const out: Record<string, unknown> = {
    datum: (node as GoFishNode).datum,
    key: (node as GoFishNode).key,
  };
  for (const c of channels) if (opts[c] !== undefined) out[c] = num(opts[c][i]);
  return out;
};

/** Give `target` a `circle` and an `outline` read from `geometry`, moved by
 *  `by`, each read on first use. */
const addShape = (
  target: Record<string, unknown>,
  geometry: () => Geometry,
  by: () => [number, number]
): void => {
  let circle: Circle | undefined;
  Object.defineProperty(target, "circle", {
    enumerable: true,
    get: () => (circle ??= translateCircle(enclosingCircle(geometry()), by())),
  });
  target.outline = (tolerance: number) =>
    geometry()
      .outline(tolerance)
      .map((o) => translateOutline(o, by()));
};

/** PROTOTYPE: how many trial layouts `at` and `circleIn` have run, and how
 *  long they took in all, for a story to report. */
export { trialLayouts };

/** The size each node was last laid out at by a trial, so a trial's
 *  outline, read lazily, lays it out again if a later layout moved it. */
const lastTrial = new WeakMap<GoFishAST, string>();

/** `node` laid out in a box of `w × h` by a trial: its box, its circle,
 *  read now, and its outline, read when asked, in that box's frame. */
const trial = (node: GoFishAST, w: number, h: number): ShapeAt => {
  const key = `${w},${h}`;
  const run = (): Geometry => {
    const t0 = performance.now();
    const g = node.layout([w, h], [undefined, undefined]).geometry();
    trialLayouts.count++;
    trialLayouts.ms += performance.now() - t0;
    lastTrial.set(node, key);
    return g;
  };
  let g = run();
  const { min, max } = g.box;
  const by: [number, number] = [-min[0], -min[1]];
  const out: Record<string, unknown> = {
    box: { w: max[0] - min[0], h: max[1] - min[1] },
  };
  addShape(
    out,
    () => (lastTrial.get(node) === key ? g : (g = run())),
    () => by
  );
  // Read the circle now, before another layout of the node moves it.
  void out.circle;
  return out as ShapeAt;
};

/** Each node's trials, by size: a trial at a size is the same each time. */
const trialsOf = new WeakMap<GoFishAST, Map<string, ShapeAt>>();

/** The children as `measure` and `place` see them. The circle and outline
 *  are read by a trial layout at the child's own size, in its own box's
 *  frame, only when the function asks for them; `at` lays it out in a box
 *  of the size asked, once per size. */
const childrenOf = (
  nodes: readonly GoFishAST[],
  opts: Record<string, any>,
  channels: string[]
): Child<string>[] =>
  nodes.map((node, i) => {
    const [w, h] = [ownSize(node, 0), ownSize(node, 1)];
    const child = fieldsOf(node, i, opts, channels);
    child.box = { w, h };
    let trials = trialsOf.get(node);
    if (trials === undefined) trialsOf.set(node, (trials = new Map()));
    const at = ({ w, h }: Bounds): ShapeAt => {
      const key = `${w},${h}`;
      let shape = trials!.get(key);
      if (shape === undefined) trials!.set(key, (shape = trial(node, w, h)));
      return shape;
    };
    child.at = at;
    // Its closed form when it has one, else a trial there, as `at`.
    child.circleIn = (size: Bounds) =>
      (node instanceof GoFishNode
        ? node.circleIn([size.w, size.h])
        : undefined) ?? at(size).circle.r;
    const own = (): ShapeAt => {
      if (w === undefined || h === undefined)
        throw new Error(
          `[gofish] createOperator: child ${i} fills the room it is given, ` +
            `so it has no circle or outline before it is placed.`
        );
      return at({ w, h });
    };
    Object.defineProperty(child, "circle", {
      enumerable: true,
      get: () => own().circle,
    });
    child.outline = (tolerance: number) => own().outline(tolerance);
    return child as Child<string>;
  });

/** The children as `geometry` sees them, laid out and placed: their boxes,
 *  circles and outlines in `node`'s frame, as `defaultGeometry` and `pack`
 *  read them. */
const placedChildrenOf = (
  nodes: readonly GoFishAST[],
  node: GoFishNode,
  opts: Record<string, any>,
  channels: string[]
): PlacedChild<string>[] =>
  nodes.map((child, i) => {
    const out = fieldsOf(child, i, opts, channels);
    const at = placedTranslate(child, node);
    const { min, max } = child.geometry().box;
    out.box = {
      x: min[0] + at[0],
      y: min[1] + at[1],
      w: max[0] - min[0],
      h: max[1] - min[1],
    };
    addShape(
      out,
      () => child.geometry(),
      () => at
    );
    return out as PlacedChild<string>;
  });

export function createOperator<
  O extends Record<string, any> = Record<string, never>,
  C extends string = never,
  M extends Partial<Bounds> = Partial<Bounds>,
>(def: LayoutDefinition<O, C, M>) {
  const channelNames = Object.keys(def.channels ?? {});
  for (const name of channelNames)
    if (RESERVED.has(name))
      throw new Error(
        `[gofish] createOperator: a channel cannot be named "${name}", ` +
          `which a child already has (${[...RESERVED].join(", ")}).`
      );
  // The channel that is a position on each axis, if one is.
  const positionOn: Size<string | undefined> = [undefined, undefined];
  const channelTypes: Record<string, ChannelType> = def.channels ?? {};
  for (const [name, type] of Object.entries(channelTypes))
    if (typeof type === "object") positionOn[AXES[type.position]] = name;
  const layoutNode = (opts: any, children: GoFishAST[]): GoFishNode => {
    const kids = () => childrenOf(children, opts, channelNames) as Child<C>[];
    // What `measure` last returned, and the bounds `place` was last given,
    // for `place` and `geometry`: the node is rebuilt when its children or
    // options change, so they live as long as those do.
    let measured: M | undefined;
    let bounds: Bounds = { w: 0, h: 0 };
    const valuesOn = (axis: 0 | 1): number[] =>
      (opts[positionOn[axis]!] as unknown[]).map(num);
    // The engine's default, with what the user's `geometry` reports over it.
    const geometry: GeometryFn | undefined =
      def.geometry &&
      ((laidOut, childAsts, node) => {
        const base = defaultGeometry(laidOut, childAsts, node);
        const own = def.geometry!({
          bounds,
          children: placedChildrenOf(
            childAsts,
            node,
            opts,
            channelNames
          ) as PlacedChild<C>[],
          options: opts,
          measured,
        });
        return {
          ...base,
          ...(own.circle && { enclosingCircle: () => own.circle! }),
          ...(own.outline && { outline: own.outline }),
        };
      });
    const node = new GoFishNode(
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
        // claim (`boxExtent` on a pinned point). It gives each child a room
        // of its own (`nestEach`), so this claim is its own, and the engine
        // reads it as filling exactly where it gives no size (`fillsBy`).
        resolveExtent: (_ce, _cs, spaces) => {
          const own = (measured = def.measure?.({
            children: kids(),
            options: opts,
          }));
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
          bounds = { w: size[0], h: size[1] };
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
          const boxes = def.place({
            bounds,
            children: kids(),
            options: opts,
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
        geometry,
        circleIn:
          def.circleIn &&
          ((room) => {
            node.resolveExtent();
            return def.circleIn!({
              bounds: { w: room[0], h: room[1] },
              children: kids(),
              options: opts,
              measured,
            });
          }),
      },
      children
    );
    return node;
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
