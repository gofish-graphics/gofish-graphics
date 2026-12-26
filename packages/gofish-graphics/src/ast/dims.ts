import { Frontend } from "gofish-ir";
import type { Coordinate } from "./coordinateTransforms/coord";
import type { HasUnit } from "./schema";
import { PIXEL, sameUnit } from "./measure";
import { isValue, scaleValue, type MaybeValue } from "./data";
import {
  pointOf,
  type CoordinateMap,
} from "./coordinateTransforms/coordinateMap";
import { computeAesthetic } from "../util";
import {
  fr,
  frWeight,
  heldLength,
  isLength,
  rejectLength,
  type Length,
  type LengthValue,
} from "./length";

/** One axis of a box: its anchors, and its size, of type `S` (by default
 *  that of its anchors). */
export type Interval<T = number, S = T> = {
  min?: T;
  center?: T;
  max?: T;
  size?: S;
  embedded?: boolean;
};

export type Dimensions<T = number, S = T> = Interval<T, S>[];

/**
 * A construct's own size on an axis, as its `w`/`h` option gives it: pixels,
 * a data value, or a length (`percent(30)`, `fr(2)`, #1176 step 6), which is
 * laid out in the room the construct is given, known only once it is in its
 * tree (`GoFishNode.ownLength`). Each reader of the size says what a length
 * is to it.
 */
export type OwnSize<T> = T | Length | LengthValue;

/** A construct's own box, from its options ({@link elaborateOwnDims}). */
export type OwnDims<T> = Dimensions<T, OwnSize<T>>;

/** An own size as the type pass reads it: a length is never data, and its
 *  pixels are known only once the construct is in its tree, after its type,
 *  so it adds no type, as pixels do. */
export const sizeForType = <T>(size: OwnSize<T> | undefined): T | undefined =>
  isLength(size) ? undefined : size;

export type XYWHDims<T = number> = {
  x?: T;
  cx?: T;
  x2?: T;
  w?: T;
  emX?: boolean;
  y?: T;
  cy?: T;
  y2?: T;
  h?: T;
  emY?: boolean;
  /** Axis-name-keyed options, resolved against the enclosing coordinate
   *  space's declared axis names. See {@link AxisDims}. */
  dims?: AxisDims<T>;
};

/**
 * A mark's `dims` option: axis name → value or interval. The legal names are
 * `x`/`y` (always) plus the names the enclosing coordinate space declares in
 * as its coordinates (polar: `theta`/`r`; geo: `lon`/`lat`). A bare value is a
 * position with the same anchor as `x` (`min`); an interval object names its
 * anchors. The channel kind follows from the structure: `size` is a size
 * channel, and a bare value or `min`/`center`/`max` is a position channel. A
 * mark is built before its enclosing coord exists, so the bag is deferred at
 * construction ({@link deferAxisDims}) and written onto the mark's per-axis
 * dims by `GoFishNode.resolveAliases` ({@link applyAxisDims}).
 */
export type AxisDims<T = number> = Record<string, T | Interval<T>>;

// The anchors an axis interval may name, and whether a `dims` entry is an
// interval or a bare value (a position): one definition, shared with the IR
// validator.
const { AXIS_INTERVAL_KEYS, isAxisInterval } = Frontend;
export { isAxisInterval };
export type IntervalKey = (typeof AXIS_INTERVAL_KEYS)[number];

/**
 * How a family of options reads its `dims` bag: `where` prefixes messages,
 * `bare` is the anchor a bare value fills, `topLevel` names the top-level
 * option that writes each allowed anchor per axis (for messages), and
 * `badKey` explains an anchor outside `topLevel`.
 */
export type AxisDimsForm = {
  where: string;
  /** Each value is a list with one entry per child (a scatter's), not one
   *  value. */
  perChild?: boolean;
  bare: AxisDimsSlot;
  topLevel: Partial<Record<IntervalKey, [string, string]>>;
  badKey: string;
};

/** A box-dims mark's form: every anchor, a bare value at `min` like `x`. */
export const MARK_DIMS: AxisDimsForm = {
  where: "dims",
  bare: "min",
  topLevel: {
    min: ["x", "y"],
    center: ["cx", "cy"],
    max: ["x2", "y2"],
    size: ["w", "h"],
    embedded: ["emX", "emY"],
  },
  badKey: `An axis interval takes ${AXIS_INTERVAL_KEYS.join(", ")}.`,
};

/** Read a `dims` entry as an interval (a bare value fills `form.bare`),
 *  rejecting an interval with a key the form does not allow. */
const toAxisInterval = <T>(
  name: string,
  entry: T | Interval<T>,
  form: AxisDimsForm
): Interval<T> => {
  if (!isAxisInterval(entry)) return { [form.bare]: entry } as Interval<T>;
  for (const key of Object.keys(entry)) {
    if (!(key in form.topLevel)) {
      throw new Error(
        `${form.where}.${name}: unknown key "${key}". ${form.badKey}`
      );
    }
  }
  return entry as Interval<T>;
};

/** A value slot of a `dims` entry: a `bare` value, or one anchor of an
 *  interval. (`embedded` is a flag, not a value.) */
export type AxisDimsSlot = Exclude<IntervalKey, "embedded">;

/**
 * Map every value in a `dims` bag, telling `f` which anchor each value fills:
 * `form.bare` for a bare value, which stays bare, and the key itself inside an
 * interval. `embedded` passes through. An interval key the form does not allow
 * is an error. This is the one walk over a bag's values, shared by mark
 * channel inference (channels.ts) and operator channel inference
 * (createOperator.ts), which decide what each anchor's channel is.
 */
export const mapAxisDims = <A, B>(
  dims: AxisDims<A>,
  f: (value: A, slot: AxisDimsSlot) => B,
  form: AxisDimsForm = MARK_DIMS
): AxisDims<B> => {
  const out: AxisDims<B> = {};
  for (const [name, entry] of Object.entries(dims)) {
    if (entry === undefined) continue;
    if (!isAxisInterval(entry)) {
      out[name] = f(entry as A, form.bare);
      continue;
    }
    const src = toAxisInterval<A>(name, entry, form);
    const iv: Interval<B> = {};
    for (const key of ["min", "center", "max", "size"] as const) {
      if (src[key] !== undefined) iv[key] = f(src[key] as A, key);
    }
    if (src.embedded !== undefined) iv.embedded = src.embedded;
    out[name] = iv;
  }
  return out;
};

/**
 * The axis names visible at a point in the tree, each mapped to its axis.
 * `x`/`y` are always present and always mean axis 0/1; a coordinate space adds
 * the names it declares (polar `theta`/`r`, geo `lon`/`lat`).
 */
export type AxisScope = {
  readonly names: Readonly<Record<string, Direction>>;
  /** The type of the nearest enclosing coordinate space that is not linear
   *  (`"polar"`, `"geo"`, ...), if any: there the layout frame is not the
   *  screen. */
  readonly warpedBy?: string;
  /** The coordinates of a space whose coordinates are not each an axis of
   *  its box (a ternary space's three): a point there is written in all of
   *  them. */
  readonly point?: PointCoordinates;
};

/** A space's coordinates when they are not each an axis of its box: their
 *  names, in order, the map that places a point written in all of them
 *  ({@link pointOf}), and where the space hears what each coordinate was
 *  written with (`wrote`): the values give the coordinates past the box's
 *  axes their quantity, so their axes are titled as the box's are. */
export type PointCoordinates = {
  readonly names: readonly string[];
  readonly map: CoordinateMap;
  readonly wrote: (k: number, value: MaybeValue<number>) => void;
};

/** Whether `space` spans exactly one full period on `axis`, so its two ends
 *  there meet (a clock's θ). */
export const isFullTurn = (space: SpaceDeclaration, axis: 0 | 1): boolean => {
  const period = space.coordinates[axis].traits?.HasCycle?.period;
  const sweep = space.sweep[axis];
  return (
    period !== undefined &&
    sweep !== undefined &&
    Math.abs(sweep - period) <= 1e-9 * period
  );
};

/** The scope outside every coordinate space. */
export const BASE_AXIS_SCOPE: AxisScope = { names: { x: 0, y: 1 } };

/** What a `coord` node declares about the space it opens: its
 *  coordinates, in order (`x` and `y` for a space that names none of its
 *  own), each with what it is measured in (a node reads that through
 *  `GoFishNode.measuredIn`), and the transform's type. */
export type SpaceDeclaration = {
  coordinates: readonly Coordinate[];
  /** Per axis that cycles, the part of its period the space spans, in its
   *  own units (a clock: 2π radians on θ). It is known before layout, so it
   *  is the room a `percent` on that axis is a share of. */
  sweep: Size<number | undefined>;
  /** Set when the coordinates are not each an axis (three of a plane):
   *  then a point is written in all of them. */
  point?: PointCoordinates;
  type: string;
  /** The shape the space reads, when it is a child of the space (an
   *  inline operand): read, not drawn, so it is no content of the space,
   *  and its data are its own. */
  operand?: unknown;
};

/** The scope inside a coordinate space: `x`/`y` plus the names of the
 *  coordinates its transform declares, coordinate k on axis k, or, for
 *  coordinates that are not each an axis, the {@link PointCoordinates} a
 *  point is written in. Every space
 *  establishes its own names, so the innermost one wins and an outer space's
 *  names are not visible inside it. `warpedBy` is the space's own type
 *  unless it is linear, in which case the outer scope's carries through. */
export const axisScopeFor = (
  space: SpaceDeclaration,
  outer: AxisScope
): AxisScope => {
  const { point } = space;
  const coordinates = space.coordinates.map((c) => c.name);
  const warpedBy = space.type === "linear" ? outer.warpedBy : space.type;
  if (point !== undefined)
    return { names: BASE_AXIS_SCOPE.names, warpedBy, point };
  let names = BASE_AXIS_SCOPE.names;
  // A space whose coordinates are `x` and `y` names nothing of its own.
  if (coordinates.some((name, k) => BASE_AXIS_SCOPE.names[name] !== k)) {
    const own: Record<string, Direction> = { ...BASE_AXIS_SCOPE.names };
    coordinates.forEach((name, k) => (own[name] = k as Direction));
    names = own;
  }
  return names === BASE_AXIS_SCOPE.names && warpedBy === undefined
    ? BASE_AXIS_SCOPE
    : { names, warpedBy };
};

/** Resolve a coordinate's name against `scope` to its place among the
 *  space's coordinates: an axis name (`x`, `y`, or a name the space
 *  declares, `theta`) to its axis, and, in a space whose coordinates are
 *  not each an axis (`point`), a coordinate's own name to its place among
 *  them (a ternary space's `c` is 2). A name the scope does not declare is
 *  the error {@link resolveAxisName} raises. An `axes` or `grid` option
 *  names its keys this way: a guide may follow a coordinate that is not an
 *  axis of the box, a mark's `dims` may not. */
export const resolveCoordinateName = (
  scope: AxisScope,
  name: string,
  where: string
): number => {
  const k = scope.point?.names.indexOf(name) ?? -1;
  return k >= 0 ? k : resolveAxisName(scope, name, where);
};

/** An option keyed by names (an `axes` or `grid` record) filed by the slot
 *  each key names (`resolve`, one of `count`), or undefined in a slot no
 *  key names. Two keys that name one slot are an error. `where` prefixes
 *  the messages. */
export const keyBySlot = <T>(
  opt: Record<string, T>,
  count: number,
  resolve: (name: string, where: string) => number,
  where: string
): (T | undefined)[] => {
  const out: (T | undefined)[] = Array.from({ length: count }, () => undefined);
  const by: (string | undefined)[] = out.map(() => undefined);
  for (const [key, value] of Object.entries(opt)) {
    const k = resolve(key, where);
    if (by[k] !== undefined)
      throw new Error(
        `${where}: "${by[k]}" and "${key}" name the same coordinate; give one.`
      );
    by[k] = key;
    out[k] = value;
  }
  return out;
};

/** Resolve an axis name against `scope`, or throw an error that lists the
 *  names the scope declares. `where` prefixes the message. */
export const resolveAxisName = (
  scope: AxisScope,
  name: AxisName,
  where: string
): Direction => {
  const axis = scope.names[name];
  if (axis !== undefined) return axis;
  if (scope.point?.names.includes(name))
    throw new Error(
      `${where}: "${name}" is a coordinate of this space, but not an axis of ` +
        `its box: its coordinates are not independent, so a point is ` +
        `written in all of ${scope.point.names.join(", ")} at once, and an ` +
        `axis is x or y.`
    );
  const names = Object.keys(scope.names).join(", ");
  throw new Error(
    scope.names === BASE_AXIS_SCOPE.names
      ? `${where}: the innermost enclosing coordinate space (if any) does ` +
        `not declare the axis name "${name}", so only ${names} are ` +
        `available here. Put the mark directly inside a coordinate space ` +
        `that declares "${name}", or use x/y.`
      : `${where}: the enclosing coordinate space does not declare the axis ` +
        `name "${name}". Names available here: ${names}.`
  );
};

/**
 * Work a node defers until the axis names around it are known, run once by
 * `GoFishNode.resolveAliases`. `outer` is the scope the node's own box lives
 * in (its parent's), `inner` the scope of its children (different only on a
 * coord that declares names).
 */
export type AxisScopeHook = (
  outer: AxisScope,
  inner: AxisScope
) => void | Promise<void>;

/** The hook a box-dims factory leaves on its node: write the `dims` option
 *  (if any) onto the node's own per-axis dims array, against `outer`. */
export const deferAxisDims = (
  fancyDims: FancyDims<any>,
  into: Dimensions<any>
): AxisScopeHook | undefined => {
  const entries = (fancyDims as XYWHDims<any>).dims;
  return entries === undefined
    ? undefined
    : (outer) => {
        applyAxisDims(into, entries, outer);
      };
};

/**
 * A box's aspect lock (#1087): `ratio` is its width over its height. It
 * draws one unit of its size, a value of its data or an `fr`, as a length on
 * both axes, so the unit is tied: one length on x and on y
 * (`GoFishNode.tiedUnit`). On an axis given no size while the other is given
 * one, the size follows the other's ({@link followedSize}).
 */
export type AspectLock = { ratio: number };

/** The size a box with the aspect lock `ratio` has on `axis` where only the
 *  other axis is given one, `other`: that size times the ratio, in pixels, in
 *  data or in `fr` as that is. Undefined for a percent, which is of the other
 *  axis's room. */
export const followedSize = <T>(
  ratio: number,
  axis: 0 | 1,
  other: OwnSize<T> | undefined
): OwnSize<T> | undefined => {
  const k = axis === 0 ? ratio : 1 / ratio;
  if (typeof other === "number") return (k * other) as T;
  if (!isLength(other))
    return other && (scaleValue(k, other as MaybeValue<number>) as T);
  const weight = frWeight(other);
  return weight === undefined ? undefined : fr(k * weight);
};

/**
 * A construct's own box, from its options: its own `w`/`h` may be a length
 * (`percent(30)`, `fr(2)`, #1176 step 6), a size beside pixels and data
 * ({@link OwnSize}); a length anywhere else is an error. `bind` gives the
 * node its box (`GoFishNode.ownDims`), where it reads its length, and
 * defers the axis-name-keyed `dims` option to the resolveAliases pass
 * ({@link deferAxisDims}).
 */
export const elaborateOwnDims = <T>(
  options: object,
  aspectRatio?: number
): {
  dims: OwnDims<T>;
  /** Its size on an axis as its type reads it ({@link sizeForType}): a
   *  length is never data. With an aspect lock, one axis can follow the
   *  other ({@link followedSize}). Read live, after the `dims` option is
   *  merged. */
  dataSize: (axis: 0 | 1) => T | undefined;
  bind: (node: {
    ownDims?: OwnDims<unknown>;
    aspectLock?: AspectLock;
    _elaborateInAxisScope?: AxisScopeHook;
  }) => void;
} => {
  const fancy = options as FancyDims<OwnSize<T>>;
  for (const [k, v] of Object.entries(fancy))
    if (k !== "w" && k !== "h") rejectLength(`${k} here`, v);
  const dims = intervalsOf(fancy) as OwnDims<T>;
  const lock: AspectLock | undefined =
    aspectRatio !== undefined && aspectRatio > 0
      ? { ratio: aspectRatio }
      : undefined;
  return {
    dims,
    dataSize: (axis) => {
      const size = dims[axis].size;
      return sizeForType(
        size === undefined && lock !== undefined
          ? followedSize(lock.ratio, axis, dims[1 - axis].size)
          : size
      );
    },
    bind: (node) => {
      node.ownDims = dims as OwnDims<unknown>;
      node.aspectLock = lock;
      node._elaborateInAxisScope = deferAxisDims(fancy, dims);
    },
  };
};

/**
 * Merge a `dims` bag into the per-axis intervals `into`, which already hold
 * the top-level options, resolving each name against `scope`. Each (axis,
 * anchor) slot may be set once: a slot that a top-level option (a length
 * included) or an earlier `dims` entry already set is an error. A `dims`
 * entry takes pixels and data values, not a length: a construct's own
 * length is its `w` or `h`. `into`'s intervals are written in place, so
 * closures that captured them observe the result. Returns the option that
 * set each slot, for messages.
 */
export const mergeAxisDims = (
  into: Interval<any, any>[],
  entries: AxisDims<any>,
  scope: AxisScope,
  form: AxisDimsForm
): ((key: IntervalKey, axis: Direction) => string) => {
  const setBy: Record<string, string> = {};
  const origin = (key: IntervalKey, axis: Direction) =>
    setBy[`${key}:${axis}`] ?? form.topLevel[key]![axis];
  entries = pointOnAxes(entries, scope, form);
  for (const [name, entry] of Object.entries(entries)) {
    if (entry === undefined) continue;
    const where = `${form.where}.${name}`;
    const axis = resolveAxisName(scope, name, where);
    const iv = toAxisInterval(name, entry, form);
    const slots = into[axis];
    for (const key of AXIS_INTERVAL_KEYS) {
      if (iv[key] === undefined) continue;
      rejectLength(
        isAxisInterval(entry) ? `${where}.${key}` : where,
        heldLength(iv[key])
      );
      if (slots[key] !== undefined) {
        throw new Error(
          `${where}: the ${key} of axis ${axis} is set twice, here and ` +
            `by ${origin(key, axis)}. Set each axis anchor once.`
        );
      }
      slots[key] = iv[key];
      setBy[`${key}:${axis}`] = where;
    }
  }
  return origin;
};

/**
 * A `dims` bag with a point written in coordinates that are not each an axis
 * ({@link PointCoordinates}) rewritten onto the box's axes, `x` and `y`
 * ({@link pointOf}). Such a point names all of its coordinates,
 * each as a point (a bare value, or `{ center }`): one alone has no place,
 * since where it lands depends on the others. Any other bag is returned as
 * it is.
 */
const pointOnAxes = (
  entries: AxisDims<any>,
  scope: AxisScope,
  form: AxisDimsForm
): AxisDims<any> => {
  const point = scope.point;
  if (point === undefined) return entries;
  const given = point.names.filter((n) => entries[n] !== undefined);
  if (given.length === 0) return entries;
  const all = point.names.join(", ");
  if (given.length < point.names.length)
    throw new Error(
      `${form.where}: ${given.join(", ")} without ` +
        `${point.names.filter((n) => !given.includes(n)).join(", ")}. ` +
        `This space's coordinates are not independent, so a point is ` +
        `written in all of ${all}.`
    );
  for (const name of ["x", "y"])
    if (entries[name] !== undefined)
      throw new Error(
        `${form.where}: ${name} and ${all} both place the point; give one.`
      );
  const values = point.names.map((name) => {
    const entry = entries[name];
    if (!isAxisInterval(entry)) return entry;
    const keys = Object.keys(entry);
    if (keys.length !== 1 || keys[0] !== "center")
      throw new Error(
        `${form.where}.${name}: a coordinate that is not an axis is a ` +
          `point, a bare value or { center }.`
      );
    return entry.center;
  });
  // A scatter's values are lists, one entry per child (its form says so,
  // `perChild`: a value there is a column, and the rewrite is per row, so
  // the form, not this space, decides the shape); any other's are one point,
  // a list of one.
  const lists = (
    form.perChild ? values : values.map((v) => [v])
  ) as MaybeValue<number>[][];
  const at = lists[0].map((_, i) => {
    if (lists.some((v) => v[i] === undefined)) return undefined;
    const row = lists.map((v) => v[i]);
    row.forEach((v, k) => point.wrote(k, v));
    return pointOf(point.map, row, form.where);
  });
  const onAxes = form.perChild
    ? [at.map((p) => p?.[0]), at.map((p) => p?.[1])]
    : at[0]!;
  const rest = Object.fromEntries(
    Object.entries(entries).filter(([name]) => !point.names.includes(name))
  );
  const slot = (v: unknown) => (form.bare === "center" ? v : { center: v });
  return { ...rest, x: slot(onAxes[0]), y: slot(onAxes[1]) };
};

/**
 * Write a mark's `dims` bag onto its per-axis `into` array
 * ({@link mergeAxisDims}). A `min` still missing afterwards is derived from
 * `center` and `size`, exactly as `elaborateDims` does for `cx` and `w`.
 */
export const applyAxisDims = (
  into: Dimensions<any, any>,
  entries: AxisDims<any>,
  scope: AxisScope
): void => {
  mergeAxisDims(into, entries, scope, MARK_DIMS);
  for (const axis of [0, 1] as const) {
    const d = into[axis];
    if (d.min === undefined && d.center !== undefined && d.size !== undefined)
      d.min = deriveMin(d.center, d.size);
  }
};

/**
 * `min` from `center` and `size` when both are pixels: the one derivation
 * `elaborateDims` (for `cx` with `w`) and {@link applyAxisDims} share. A data
 * center stays a center: the shape places the box by it ({@link centerOf},
 * {@link startAtCenter}), so the center goes through the scale and half the
 * size comes off in pixels. So does a center with a length for its size,
 * which is laid out only once its room is known.
 */
const deriveMin = <T>(center: T, size: unknown): T | undefined =>
  typeof center === "number" && typeof size === "number"
    ? ((center - size / 2) as T)
    : undefined;

/** The center a box axis is placed by: its `center` when it has no `min`
 *  (`cx`/`cy` with a data value, or with no size to derive a `min` from). */
export const centerOf = <T>(d: Interval<T, unknown>): T | undefined =>
  d.min === undefined ? d.center : undefined;

/** Where a box says it is on an axis: the pixel or data value `at` there, and
 *  the part of the box that is `before` it. */
export type Place = { at: MaybeValue<number>; before: 0 | 0.5 | 1 };

/** The {@link Place} of a box axis: its start (`x`), else its center (`cx`),
 *  else its end (`x2`). Undefined where its parent places it. */
export const placeOf = (
  d: Interval<MaybeValue<number>, unknown>
): Place | undefined =>
  d.min !== undefined
    ? { at: d.min, before: 0 }
    : d.center !== undefined
      ? { at: d.center, before: 0.5 }
      : d.max !== undefined
        ? { at: d.max, before: 1 }
        : undefined;

/** The pixel start of a box axis placed by its center: the center through
 *  the axis's scale, less `middlePx`, the box's middle measured from its
 *  origin. */
export const startAtCenter = (
  center: MaybeValue<number>,
  scale: ((x: number) => number) | undefined,
  middlePx: number
): number => computeAesthetic(center, scale, undefined)! - middlePx;

/** The pixel position of a box axis's origin: by its center when it has one
 *  ({@link startAtCenter}), else at its `min` through the axis's scale.
 *  Undefined when the box has no position of its own on the axis, so the
 *  parent places it. `middlePx` is the box's middle measured from its
 *  origin: half its size for a box whose origin is its start (a rect, an
 *  image), and `(minX + maxX) / 2` in x for a text, whose x origin is its
 *  anchor point, inside its box. A pixel center with a pixel size also has
 *  the `min` they derive, but the box is placed by the center, since the
 *  box's own size (a text's, an image's) need not be the `w` or `h` it was
 *  given. */
export const positionOf = (
  dim: Interval<MaybeValue<number>, unknown>,
  scale: ((x: number) => number) | undefined,
  middlePx: number
): number | undefined =>
  dim.center !== undefined
    ? startAtCenter(dim.center, scale, middlePx)
    : computeAesthetic(dim.min, scale, undefined);

type LockedDims = readonly [
  { size?: unknown; embedded?: boolean },
  { size?: unknown; embedded?: boolean },
];

/**
 * Whether the two sizes of a box are in units that compare. A size that is a
 * length of its space (`embedded`) is in the unit its axis is measured in
 * (`unitOn`, `GoFishNode.measuredIn`), and a size that is ink is in pixels.
 * Both are in one unit on every axis outside a coordinate space (pixels) and
 * in a geo space (degrees). A ratio between radians and pixels, in polar,
 * says nothing, so each axis maps its own size and the shape bends with the
 * map.
 */
export const sizesCompare = (
  dims: LockedDims,
  unitOn: (axis: 0 | 1) => HasUnit
): boolean => {
  const [w, h] = ([0, 1] as const).map((k) =>
    dims[k].embedded === false ? PIXEL : unitOn(k)
  );
  return sameUnit(w, h);
};

/**
 * A box's sizes `[w, h]` held at `w / h = aspectRatio`, where they compare
 * ({@link sizesCompare}). A data size on one axis sets the other, and data
 * sizes on both, or on neither, are contained in the ratio by the smaller.
 */
export const lockAspect = (
  [w, h]: [number, number],
  aspectRatio: number,
  dims: LockedDims,
  unitOn: (axis: 0 | 1) => HasUnit
): [number, number] => {
  if (!sizesCompare(dims, unitOn)) return [w, h];
  const wIsData = isValue(dims[0].size);
  const hIsData = isValue(dims[1].size);
  if (wIsData && !hIsData) return [w, w / aspectRatio];
  if (hIsData && !wIsData) return [h * aspectRatio, h];
  const containedW = Math.min(w, h * aspectRatio);
  return [containedW, containedW / aspectRatio];
};

export type IndexedDims<T = number> = {
  0?: Interval<T>;
  1?: Interval<T>;
};

export type FancyDims<T = number> = XYWHDims<T> | IndexedDims<T>;

const isIndexedDims = <T>(d: FancyDims<T>): d is IndexedDims<T> =>
  "0" in d || "1" in d;

export const elaborateDims = <T>(dims: FancyDims<T>): Dimensions<T> => {
  // A construct that takes a length for its own size reads it with
  // `elaborateOwnDims`; anywhere else a length is an error, never dropped.
  for (const [k, v] of Object.entries(dims)) rejectLength(`${k} here`, v);
  return intervalsOf(dims);
};

/** The per-axis intervals of box options: the one body of
 *  {@link elaborateDims} and {@link elaborateOwnDims}. */
const intervalsOf = <T>(dims: FancyDims<T>): Dimensions<T> => {
  if (isIndexedDims(dims)) {
    return [
      {
        min: dims[0]?.min,
        center: dims[0]?.center,
        max: dims[0]?.max,
        size: dims[0]?.size,
        embedded: dims[0]?.embedded,
      },
      {
        min: dims[1]?.min,
        center: dims[1]?.center,
        max: dims[1]?.max,
        size: dims[1]?.size,
        embedded: dims[1]?.embedded,
      },
    ];
  }

  if (!("x" in dims))
    dims.x =
      dims.cx !== undefined && dims.w !== undefined
        ? deriveMin(dims.cx, dims.w)
        : undefined;
  if (!("y" in dims))
    dims.y =
      dims.cy !== undefined && dims.h !== undefined
        ? deriveMin(dims.cy, dims.h)
        : undefined;

  return [
    {
      min: dims.x,
      center: dims.cx,
      max: dims.x2,
      size: dims.w,
      embedded: dims.emX,
    },
    {
      min: dims.y,
      center: dims.cy,
      max: dims.y2,
      size: dims.h,
      embedded: dims.emY,
    },
  ];
};

export type Direction = 0 | 1;
/** An axis by index or by its scope-free name. `x`/`y` mean axis 0/1 in every
 *  coordinate space. */
export type FancyDirection = "x" | "y" | Direction;

/** An axis named the way an operator's `dir` or a mark's `dims` key names it:
 *  `x`/`y`, or a name the enclosing coordinate space declares (polar
 *  `theta`/`r`, geo `lon`/`lat`). Resolved by {@link resolveAxisName} once the
 *  enclosing space is known. */
export type AxisName = "x" | "y" | (string & {});

export type Anchor = "min" | "max" | "center" | "baseline";

/**
 * The single derivation of an anchor's coordinate on a box anchored at `start`
 * with signed extent `size`: `min → start`, `center → start + |size|/2`,
 * `max → start + |size|`, `baseline → 0` (the origin). center/max are DERIVED
 * here, never read from a separately-stored anchor — so every site that needs them
 * agrees: the two placement paths (`place()` / `setExtent`'s rank-1 pin), the
 * `dims` getters (GoFishNode + GoFishRef), and `displayDims`. Deriving them here
 * is what keeps an asymmetric box from diverging between those paths.
 *
 * Pure arithmetic on `(start, size)` — works in any frame. `|size|` is the
 * MAGNITUDE: a negative bar stores a signed size with `start` (its `min`) carrying
 * the direction, so its box is `[start, start + |size|]`.
 */
export const localAnchorPoint = (
  anchor: Anchor,
  start: number,
  size: number
): number => {
  const extent = Math.abs(size);
  switch (anchor) {
    case "min":
      return start;
    case "center":
      return start + extent / 2;
    case "max":
      return start + extent;
    case "baseline":
      return 0;
  }
};

/**
 * `anchor`'s point in a box's LOCAL frame, or `undefined` while the box does not
 * determine it: `center`/`max` are derived from `(min, size)` so they need both,
 * `min`/`baseline` need only `min`. The `undefined`-preserving read shared by
 * `GoFishNode.localAnchor` and `GoFishRef.localAnchor`.
 */
export const localAnchorOf = (
  intrinsic: Interval | undefined,
  anchor: Anchor
): number | undefined => {
  if (!anchorDetermined(intrinsic, anchor)) return undefined;
  return localAnchorPoint(anchor, intrinsic!.min!, intrinsic!.size ?? 0);
};

/** Does the local box determine `anchor`'s point? See {@link localAnchorOf}. */
export const anchorDetermined = (
  intrinsic: Interval | undefined,
  anchor: Anchor
): boolean =>
  intrinsic?.min !== undefined &&
  (anchor === "center" || anchor === "max"
    ? intrinsic.size !== undefined
    : true);

/**
 * The parent-frame translate that lands the box's `anchor` at `value` — the one
 * placement arithmetic `GoFishNode._pinAnchor` and `GoFishRef.place`/`pinAnchor`
 * share. Unplaced/unsized components read 0.
 */
export const translateForAnchor = (
  intrinsic: Interval | undefined,
  anchor: Anchor,
  value: number
): number =>
  value - localAnchorPoint(anchor, intrinsic?.min ?? 0, intrinsic?.size ?? 0);

export const elaborateDirection = (direction: FancyDirection): Direction =>
  typeof direction === "number" ? direction : BASE_AXIS_SCOPE.names[direction];

export type Position = [number | undefined, number | undefined];

export type XYPosition = { x?: number; y?: number };
export type IndexedPosition = { 0?: number; 1?: number };

export type FancyPosition = XYPosition | IndexedPosition | Position;

const isXYPosition = (p: XYPosition | IndexedPosition): p is XYPosition =>
  "x" in p || "y" in p;

export const elaboratePosition = (position: FancyPosition): Position => {
  if (Array.isArray(position)) {
    return position;
  }
  if (isXYPosition(position)) {
    return [position.x, position.y];
  }
  return [position[0], position[1]];
};

export type Size<T = number> = [T, T];

export type WHSize<T = number> = { w: T; h: T };
export type IndexedSize<T = number> = { [K in Direction]: T };

export type FancySize<T = number> = WHSize<T> | IndexedSize<T> | Size<T>;

const isIndexedSize = <T>(s: WHSize<T> | IndexedSize<T>): s is IndexedSize<T> =>
  "0" in s || "1" in s;

export const elaborateSize = <T>(size: FancySize<T>): Size<T> => {
  if (Array.isArray(size)) {
    return size;
  }
  if (isIndexedSize(size)) {
    return [size[0], size[1]];
  }
  return [size.w, size.h];
};

export type Transform = { translate: Position; scale?: Size };
export type FancyTransform = { translate?: FancyPosition; scale?: FancySize };

/**
 * Combine a node's local box (`intrinsicDims`) with its `transform.translate`
 * into absolute per-axis display dims, DERIVING center/max from `(min, size)`
 * (the same relation as {@link localAnchorPoint} / the `dims` getter). Mirrors
 * the getter but with `?? 0` fallbacks — an unplaced/unsized anchor reads 0,
 * which is what a shape's `lower` wants for drawing. Shapes share this instead
 * of each re-deriving center/max from a separately-stored anchor.
 */
export const displayDims = (
  intrinsicDims: Dimensions | undefined,
  transform: { translate?: (number | undefined)[] } | undefined
): { min: number; size: number; center: number; max: number }[] =>
  ([0, 1] as const).map((i) => {
    const min =
      (transform?.translate?.[i] ?? 0) + (intrinsicDims?.[i]?.min ?? 0);
    const size = intrinsicDims?.[i]?.size ?? 0;
    return {
      min,
      size, // raw (signed) — callers read it directly for width/height
      center: localAnchorPoint("center", min, size),
      max: localAnchorPoint("max", min, size),
    };
  });

/**
 * A node's render-side translate offset as a concrete `[tx, ty]` tuple, with the
 * `?? 0` fallback every shape/operator lower body wants for drawing (an unplaced
 * axis draws at the origin). The read of a BAKED absolute transform each
 * self-drawing boundary (coord, connect, enclose) applies to its own geometry.
 * The pure translate-only containers (box/layer, offset) instead flatten their
 * subtree to absolute coordinates via `bakeChildren`. Scale is left to the
 * callers that compose it.
 */
export const displayTranslate = (transform?: {
  translate?: (number | undefined)[];
}): [number, number] => [
  transform?.translate?.[0] ?? 0,
  transform?.translate?.[1] ?? 0,
];

/**
 * The `dims` getter body shared by {@link GoFishNode} and {@link GoFishRef}:
 * combine a node's local box (`intrinsicDims`) with its `transform.translate`
 * into absolute per-axis dims, returning `undefined` anchors for "not yet placed
 * / not yet sized" so callers can distinguish that from "at 0". center/max are
 * DERIVED from the placed `(min, size)` via {@link localAnchorPoint} — never read
 * from a separately-stored anchor, and only once the box is both placed AND sized.
 *
 * This is the `undefined`-preserving sibling of {@link displayDims}: same
 * derivation, but `displayDims` substitutes `?? 0` because a shape's `lower`
 * wants a concrete number to draw with.
 */
export const combineDims = (
  intrinsicDims: Dimensions | undefined,
  transform: { translate?: (number | undefined)[] } | undefined
): Dimensions =>
  ([0, 1] as const).map((i) => {
    const intrinsic = intrinsicDims?.[i];
    const translate = transform?.translate?.[i];
    const size = intrinsic?.size;
    const min =
      translate !== undefined && intrinsic?.min !== undefined
        ? intrinsic.min + translate
        : undefined;
    const placedAndSized = min !== undefined && size !== undefined;
    return {
      min,
      center: placedAndSized
        ? localAnchorPoint("center", min!, size!)
        : undefined,
      max: placedAndSized ? localAnchorPoint("max", min!, size!) : undefined,
      size,
      embedded: intrinsic?.embedded,
    };
  });

export const elaborateTransform = (transform: FancyTransform): Transform => {
  return {
    translate: elaboratePosition(transform?.translate ?? {}),
    scale:
      transform?.scale !== undefined
        ? elaborateSize(transform.scale)
        : undefined,
  };
};
