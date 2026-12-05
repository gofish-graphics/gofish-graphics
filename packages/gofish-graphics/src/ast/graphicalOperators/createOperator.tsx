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
 * it (`bounds`).
 *
 * PROTOTYPE, not decided: `measure` is asked twice. In the size pass (the
 * claim walk, before any scale is solved) its `bounds` are undefined and it
 * has no position maps. In the layout pass it is asked again with the
 * bounds on offer and its position maps; on an axis where its first answer
 * gave no size (it fills) and that is no position, the size it gives now is
 * its own (height for width, as CSS sizes a block's height after its
 * width). The parent places it by that size, since a layer places its
 * children by their laid boxes; but the parent's own claim was made before,
 * without it. One definition makes both surfaces (`createFlowOperator`):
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
 * A channel is declared by the name of the mark channel it behaves like
 * (`ChannelKind`): `channels: { x: "x" }` is a position on the parent's x
 * axis, `{ r: "r" }` a radius, `{ weight: "area" }` an area. `place`,
 * `measure` and `circleIn` get each channel's scale under the channel's own
 * name (`channels: { size: "r" }` gives `scales.size`). A position channel's
 * node has as its type there the interval of its values, pinned, as a mark
 * with a data `x` reports, so the parent's scale spans it and draws its
 * axis, and its scale is that axis's map. `place` and `geometry` also get
 * what `measure` returned, which may carry more than the size.
 */
import {
  GoFishNode,
  circleIn as circleInAt,
  defaultGeometry,
  nestEach,
  placedTranslate,
  trialLayouts,
  withScaleSharing,
  type GeometryFn,
  type ScaleSharing,
} from "../_node";
import { dataSized, sampledClaim, sigmaFor, withSigma } from "./pack";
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
/**
 * The mark channel a channel behaves like, by its name:
 * - `"x"`, `"y"`: a position on that axis, as a mark's `x` is. The node's
 *   type on that axis is the interval of the channel's values, so the
 *   parent's scale spans them, draws its axis, and is shared with siblings;
 *   its scale is that axis's map from a value to a pixel.
 * - `"w"`, `"h"`, `"r"`: a data size, as a mark's `w`, `h`, or a circle's
 *   `r` is: a length on the scope's size scale (`σ·v` pixels). The node's
 *   size then grows with σ, so it claims it as a function of σ (`measure` at
 *   a trial scale), and the scope it is in solves σ.
 * - `"area"`: an area, as a circle's `area` is (#972): `σ²·v` square pixels,
 *   the area a `circle({ area: v })` has on the same scale. On a node with a
 *   `measure`, σ is its scope's, as for a length. PROTOTYPE (declared
 *   shortcut): a node with no `measure` fills its room, and its area scale
 *   is the one at which its children's values fill that room exactly
 *   (`v · w·h / Σv`), its own, not its scope's. The scope solve claims
 *   lengths on each axis, and a node that fills a room of any shape claims
 *   only an area, so it cannot share σ with siblings or a parent.
 */
export type ChannelKind = "x" | "y" | "w" | "h" | "r" | "area";
const KINDS: readonly ChannelKind[] = ["x", "y", "w", "h", "r", "area"];
/** Each channel's map from a data value to pixels (square pixels for an
 *  area), under the channel's name: a position channel's is the parent's
 *  map on its axis, in the node's own frame; a size's is at the scope's σ.
 *  A size map is there only where the node is on a scale: not in a child
 *  of an operator with `scales: "independent"` above it. */
export type Scales<C extends string = string> = {
  [K in C]?: (value: number) => number;
};
/** What `measure` is handed. (Exported so a definition can name its
 *  options' type on one function: `MeasureArgs<{ gap?: number }, "r">`.)
 *  On a scale, `measure` is called at trial scales, and its children's
 *  `circleIn` reads them at the same scale. */
export type MeasureArgs<O, C extends string = never> = {
  /** PROTOTYPE, not decided: the space on offer. Undefined on both axes
   *  when the engine first asks (the size pass, before any scale is
   *  solved); set when it asks again in the layout pass. */
  bounds: { w: number | undefined; h: number | undefined };
  children: Child<C>[];
  options: O;
  scales: Scales<C>;
};
/** What `place` is handed. */
export type PlaceArgs<O, C extends string = never, M = unknown> = {
  bounds: Bounds;
  children: Child<C>[];
  options: O;
  scales: Scales<C>;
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
  scales: Scales<C>;
};
/** What `geometry` reports: the engine's queries it answers. */
export type ReportedGeometry = {
  circle?: Circle;
  outline?: (tolerance: number) => Outline[];
};
export type LayoutDefinition<O, C extends string, M extends Partial<Bounds>> = {
  /** Per-child values: a field name in a flow, a list over a child list.
   *  Each is declared by the mark channel it behaves like (`ChannelKind`). */
  channels?: Record<C, ChannelKind>;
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
  channels: string[],
  sigma?: number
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
    // Its closed form when it has one, else a trial there, as `at`; on a
    // scale, at the σ the caller reads it at.
    child.circleIn = (size: Bounds) =>
      sigma !== undefined
        ? circleInAt(node, [size.w, size.h], sigma)
        : ((node instanceof GoFishNode
            ? node.circleIn([size.w, size.h])
            : undefined) ?? at(size).circle.r);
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
  const channelKinds: Record<string, ChannelKind> = def.channels ?? {};
  // The channel that is a position on each axis, if one is; the channels
  // that are a length on the size scale; the channels that are an area.
  const positionOn: Size<string | undefined> = [undefined, undefined];
  const lengthChannels: string[] = [];
  const areaChannels: string[] = [];
  for (const [name, kind] of Object.entries(channelKinds)) {
    if (!KINDS.includes(kind))
      throw new Error(
        `[gofish] createOperator: the channel "${name}" is declared ` +
          `${JSON.stringify(kind)}; a channel is declared by the mark ` +
          `channel it behaves like: ${KINDS.map((k) => `"${k}"`).join(", ")}.`
      );
    if (kind === "x" || kind === "y") {
      const axis = AXES[kind];
      if (positionOn[axis] !== undefined)
        throw new Error(
          `[gofish] createOperator: the channels "${positionOn[axis]}" and ` +
            `"${name}" are both a position on ${kind}; a node has one.`
        );
      positionOn[axis] = name;
    } else if (kind === "area") areaChannels.push(name);
    else lengthChannels.push(name);
  }
  // A node with a `measure` claims its size, so its areas are on its
  // scope's σ as its lengths are; one with none fills its room, and its
  // areas are on its room's scale.
  const sizeChannels =
    def.measure === undefined
      ? lengthChannels
      : [...lengthChannels, ...areaChannels];
  const roomAreaChannels = def.measure === undefined ? areaChannels : [];
  const layoutNode = (opts: any, children: GoFishAST[]): GoFishNode => {
    const sharing: ScaleSharing | undefined = opts.scales;
    const independent = sharing === "independent";
    const valuesOf = (c: string): number[] =>
      ((opts[c] as unknown[] | undefined) ?? []).map(num);
    // Its values on its size channels: a node given none (a `by` level
    // above the one with the data) has no size of its own from data.
    const hasSize = sizeChannels.some((c) => valuesOf(c).length > 0);
    // On a scale: it has a size channel, or a child draws a size from
    // data, and it does not give each child a scale of its own. Its size
    // then grows with σ, and its scope solves σ.
    const onScale = () => !independent && (hasSize || children.some(dataSized));
    // The size maps at σ, each under its channel's name (none without σ):
    // a length is σ·v pixels, an area σ²·v square pixels.
    const sizeScales = (sigma: number | undefined): Scales =>
      sigma === undefined
        ? {}
        : Object.fromEntries([
            ...lengthChannels.map((c) => [c, (v: number) => sigma * v]),
            ...areaChannels.map((c) => [c, (v: number) => sigma * sigma * v]),
          ]);
    // The area maps of a node that fills its room: its children's values
    // fill the room exactly.
    const roomScales = ({ w, h }: Bounds): Scales =>
      Object.fromEntries(
        roomAreaChannels.flatMap((c) => {
          const total = valuesOf(c).reduce((a, b) => a + b, 0);
          return total > 0 ? [[c, (v: number) => (v * w * h) / total]] : [];
        })
      );
    const kids = (sigma?: number) =>
      childrenOf(children, opts, channelNames, sigma) as Child<C>[];
    // `measure` at σ. In the size pass nothing is on offer yet; in the
    // layout pass it is asked again with its bounds and its position maps.
    const measureAt = (
      sigma: number | undefined,
      offered: MeasureArgs<O, C>["bounds"] = { w: undefined, h: undefined },
      positionScales: Scales = {}
    ) =>
      def.measure?.({
        bounds: offered,
        children: kids(sigma),
        options: opts,
        scales: { ...positionScales, ...sizeScales(sigma) } as Scales<C>,
      });
    // The axes its first answer gave a size on (the size pass). On any
    // other axis it fills what it is given, and its answer in the layout
    // pass, with the space on offer, is its size there (height for width).
    let claimed: [boolean, boolean] = [false, false];
    // Its size at each σ on `axis`: the claim it reports, and the one it
    // solves as the root of its scope (a scope reports outward only the
    // share it takes, so it solves its content's claim, as a layer does).
    const contentClaim = (axis: 0 | 1) =>
      Extent(sampledClaim((s) => measureAt(s)?.[axis ? "h" : "w"] ?? 0));
    // What `measure` last returned, and the bounds `place` was last given,
    // for `place` and `geometry`: the node is rebuilt when its children or
    // options change, so they live as long as those do.
    let measured: M | undefined;
    let bounds: Bounds = { w: 0, h: 0 };
    const valuesOn = (axis: 0 | 1): number[] => valuesOf(positionOn[axis]!);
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
        // The σ in its claim is its size channel's data, or its children's.
        claimsDataSizes: true,
        args: {},
        // Each child in a room of its own (`nestEach`). A child whose type
        // says nothing of its data (an `enclose`, a `pack`) is no scope of
        // its own there, so it inherits the σ it is handed: a size below it
        // is on the scale of the scope above. `scales: "independent"` makes
        // each child a space of its own, which solves its own σ.
        // On a position axis each child is placed at a datum (its value),
        // as a scatter places its dots (`datumPlaced`): a data size of the
        // child in another unit there is a glyph, on the size scale the
        // engine keys by that unit (#972), not a length of the axis.
        resolveSharing: withScaleSharing((childNodes, constraints) => {
          const plan = nestEach(childNodes, constraints);
          const all = () => new Set(childNodes.map((_, i) => i));
          const none = () => new Set<number>();
          return {
            ...plan,
            datumPlaced: [
              positionOn[0] === undefined ? none() : all(),
              positionOn[1] === undefined ? none() : all(),
            ],
          };
        }, sharing),
        // On a position axis, the interval of the channel's values, pinned,
        // as a mark at a data `x` reports: the parent's scale spans it.
        // Elsewhere nothing, size channel or not, as `pack`: its size is
        // no interval of its data (a pack's diameter is not its largest
        // radius), so it is in its claim, which grows with σ.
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
        // On a scale, its size is a claim in σ on each axis that is no
        // position: `measure` at each σ, read through its samples
        // (`sampledClaim`), which the scope it is in solves.
        resolveExtent: (_ce, _cs, spaces) => {
          const scaled = onScale();
          const own = scaled ? undefined : (measured = measureAt(undefined));
          claimed = [
            scaled || own?.w !== undefined,
            scaled || own?.h !== undefined,
          ];
          return ([0, 1] as const).map((axis) => {
            if (positionOn[axis] === undefined && scaled) {
              if (def.measure === undefined)
                throw new Error(
                  `[gofish] createOperator: it is on a scale (a size ` +
                    `channel, or a child sized from data), so it claims its ` +
                    `size at each scale, which takes a measure function.`
                );
              return contentClaim(axis);
            }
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
          // The parent's map on each position axis, under its channel's
          // name. The node sits at its parent's origin there (translate 0),
          // so a pixel of the map is a pixel of the node's own frame.
          const positionScales: Scales = {};
          for (const axis of [0, 1] as const) {
            const name = positionOn[axis];
            if (name === undefined) continue;
            const map = scales[axis]?.map;
            if (map === undefined)
              throw new Error(
                `[gofish] createOperator: the channel "${name}" is a ` +
                  `position on ${axis === 0 ? "x" : "y"}, but the parent ` +
                  `hands down no scale on that axis.`
              );
            positionScales[name] = (v: number) => pxOf(map, v);
          }
          // On a scale, the σ its scope solved (or it solves its own, the
          // root of its scope), handed to its children; with scales of
          // their own, none.
          let sigma: number | undefined;
          let childScales = scales;
          if (onScale()) {
            const axis = positionOn[0] === undefined ? 0 : 1;
            sigma = sigmaFor(node, contentClaim(axis), size, scales).sigma;
            childScales = withSigma(scales, sigma);
          } else if (independent) childScales = withSigma(scales, undefined);
          // Asked again, with the space on offer and the position maps. On
          // an axis it claimed no size on (and that is no position), the
          // size it gives now is its own.
          const offered = {
            w: Number.isFinite(size[0]) ? size[0] : undefined,
            h: Number.isFinite(size[1]) ? size[1] : undefined,
          };
          if (def.measure !== undefined)
            measured = measureAt(sigma, offered, positionScales);
          for (const axis of [0, 1] as const) {
            const got = measured?.[axis ? "h" : "w"];
            if (
              !claimed[axis] &&
              positionOn[axis] === undefined &&
              got !== undefined
            )
              bounds = axis ? { ...bounds, h: got } : { ...bounds, w: got };
          }
          const boxes = def.place({
            bounds,
            children: kids(sigma),
            options: opts,
            scales: {
              ...positionScales,
              ...sizeScales(sigma),
              ...roomScales(bounds),
            } as Scales<C>,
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
              const p = child.layout([w, h], childScales);
              p.place(0, x + w / 2, "center");
              p.place(1, y + h / 2, "center");
            } else {
              const own = [ownSize(child, 0) ?? 0, ownSize(child, 1) ?? 0];
              const p = child.layout(own as Size, childScales);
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
        // On a scale and handed no σ, it is the root of its scope, which
        // fills its room: the circle of the room. Else what the user says,
        // at the σ it is asked at.
        circleIn:
          def.circleIn &&
          ((room, sigma) => {
            if (onScale() && sigma === undefined)
              return Math.min(room[0], room[1]) / 2;
            node.resolveExtent();
            const at = onScale() ? sigma : undefined;
            return def.circleIn!({
              bounds: { w: room[0], h: room[1] },
              children: kids(at),
              options: opts,
              measured: at === undefined ? measured : measureAt(at),
              scales: sizeScales(at),
            });
          }),
      },
      children
    );
    return node;
  };
  type Options = Partial<O> & { by?: any; scales?: ScaleSharing } & {
    [K in C]?: any;
  };
  return createFlowOperator<any, Options>(layoutNode as any, {
    split: ({ by }, d) => splitEntries(by, d),
    channels: Object.fromEntries(
      // A position averages its rows, as a mark's `x` does; a length or
      // an area sums them, as a mark's `w` and a circle's `area` do (the
      // operator reads the area itself, not the root a mark is handed).
      Object.entries(channelKinds).map(([k, kind]) => [
        k,
        { type: kind === "x" || kind === "y" ? "pos" : "size", entry: true },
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
