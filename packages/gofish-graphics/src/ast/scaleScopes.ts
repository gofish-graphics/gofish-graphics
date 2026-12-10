// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Underlying Space — /internals/core/underlying-space
// </gofish-wiki>

// ── Scale scopes (#1056, #581, #1129) ────────────────────────────────────────
//
// A chart (or, in the combinator form, a `layer`) may own the scales of some
// units apart from the chart around it: `scales: { rain: "independent" }`,
// or `scales: "independent"` for every unit. Everything it does not name is
// shared with the chart around it, and the render root owns every scale.
//
// A chart that owns a unit's scale is a scale scope for it: the domain of
// the unit is the union of what the marks under that chart need
// (`keyedDomains.ts`), the chart fits that domain to the room it is given
// (`GoFishNode.isScope`), and it draws that scale's guide. A chart's own
// type reports nothing upward on an axis whose content it owns, as a
// coordinate transform reports nothing on either axis: to its parent it is
// a box (`layer.tsx`).
//
// The keys of `scales` are units: a key matches a unit by one of its column
// names, one of its quantity names, or its declared unit's name. A key that
// matches no unit under the chart is an error.

import {
  isCONTINUOUS,
  unitKeyOf,
  type UnderlyingSpace,
} from "./underlyingSpace";
import { unitVarNames, type Quantity, type UnitVar } from "./measure";
import { getQuantity, getValueField, isValue } from "./data";

/** Whether a chart shares a scale with the chart around it or owns it. */
export type ScaleSharing = "shared" | "independent";

/** A chart's `scales` option: one sharing for every unit, or one per unit,
 *  keyed by a column, quantity or declared unit name. A unit left out of
 *  the record is shared. */
export type Scales = ScaleSharing | Record<string, ScaleSharing>;

/** The part of a node the scope rules read (duck-typed, as in
 *  `keyedDomains.ts`). */
export type ScopedNode = {
  readonly type: string;
  children: readonly unknown[];
  _underlyingSpace?: readonly [
    UnderlyingSpace | undefined,
    UnderlyingSpace | undefined,
  ];
  _ownScale?: readonly [
    UnderlyingSpace | undefined,
    UnderlyingSpace | undefined,
  ];
  _scales?: Scales;
  /** Whether it is a chart's box (else a `layer`), for an error's word. */
  _chartBox?: boolean;
  /** A node's data-valued paints, the ones its patterns read included,
   *  whose columns a key can name (`GoFishNode.dataPaints`, which the color
   *  pass binds). */
  dataPaints?(): readonly unknown[];
};

/** The part of a node whose scope type {@link scopeSpaceOf} reads. */
export type ScopeSpaced = {
  _underlyingSpace?: readonly [
    UnderlyingSpace | undefined,
    UnderlyingSpace | undefined,
  ];
  _ownScale?: readonly [
    UnderlyingSpace | undefined,
    UnderlyingSpace | undefined,
  ];
};

/** The type a node draws on `axis` in its own scope, which its axis is
 *  drawn over: the type it reports upward, or, where it owns its content's
 *  scale (`_ownScale`), its content's, which it does not report. */
export const scopeSpaceOf = (
  node: ScopeSpaced,
  axis: 0 | 1
): UnderlyingSpace | undefined =>
  node._ownScale?.[axis] ?? node._underlyingSpace?.[axis];

/** Whether `scales` starts a scope at all: anything but `"shared"` and a
 *  record that names no unit as independent. */
export const startsScope = (scales: Scales | undefined): boolean =>
  scales !== undefined &&
  (scales === "independent" ||
    (typeof scales === "object" &&
      Object.values(scales).some((s) => s === "independent")));

/** The keys of `scales` that name a unit as independent. */
const independentKeys = (scales: Scales): string[] =>
  typeof scales === "object"
    ? Object.entries(scales)
        .filter(([, s]) => s === "independent")
        .map(([k]) => k)
    : [];

/** Whether `scales` owns a unit that answers to `names`. */
const ownsNames = (scales: Scales, names: readonly string[]): boolean =>
  scales === "independent" ||
  independentKeys(scales).some((k) => names.includes(k));

/** The unit variable of a space, when it is continuous and has one. */
const unitVarOf = (space: UnderlyingSpace | undefined): UnitVar | undefined =>
  space !== undefined && isCONTINUOUS(space) ? space.measure?.unit : undefined;

/** Whether a chart with `scales` owns the scale of the values of `space`:
 *  they are continuous, in a unit, and the chart names that unit (or every
 *  unit). Values with no unit (literals) are never owned. */
export const ownsSpace = (
  scales: Scales | undefined,
  space: UnderlyingSpace | undefined
): boolean => {
  if (scales === undefined) return false;
  const v = unitVarOf(space);
  return v !== undefined && ownsNames(scales, unitVarNames(v));
};

/** The names a quantity answers to as a key of `scales`. */
const quantityNames = (q: Quantity): string[] =>
  [q.name, q.column, q.unit?.unit].filter((n): n is string => n !== undefined);

/** The names a mark's color value answers to as a key of `scales`: its
 *  column, and its quantity's names. None for a literal color. */
const colorNames = (value: unknown): string[] => {
  if (!isValue(value)) return [];
  const q = getQuantity(value);
  const field = getValueField(value);
  return [
    ...new Set([
      ...(q === undefined ? [] : quantityNames(q)),
      ...(field === undefined ? [] : [field]),
    ]),
  ];
};

/** Whether a chart with `scales` owns the scale of a mark's color value: it
 *  comes from data, and the chart owns every unit or names this one. A
 *  value read through a function has no name, so only "independent" owns
 *  it. */
export const ownsColor = (
  scales: Scales | undefined,
  value: unknown
): boolean => {
  if (scales === undefined || !isValue(value)) return false;
  return ownsNames(scales, colorNames(value));
};

const isScopedNode = (n: unknown): n is ScopedNode =>
  typeof n === "object" &&
  n !== null &&
  Array.isArray((n as ScopedNode).children);

/** Every node of the subtree under `node`, `node` included. */
function* subtree(node: ScopedNode): Iterable<ScopedNode> {
  yield node;
  for (const c of node.children) if (isScopedNode(c)) yield* subtree(c);
}

/** The continuous spaces of a node, on both axes: the types it reports,
 *  and the ones it keeps for a scale it owns. */
const spacesOf = (n: ScopedNode): UnderlyingSpace[] =>
  [...(n._underlyingSpace ?? []), ...(n._ownScale ?? [])].filter(
    (s): s is UnderlyingSpace => s !== undefined && isCONTINUOUS(s)
  );

/**
 * The keys of the units the chart at `node` owns (`unitKeyOf`), read after
 * the type walk, when every unit is bound: the unit of every continuous
 * space in its subtree that its `scales` names. The keyed domain table
 * keys those units' domains at the chart.
 */
export const ownedUnitKeys = (node: ScopedNode): Set<string> => {
  const keys = new Set<string>();
  for (const n of subtree(node))
    for (const s of spacesOf(n))
      if (ownsSpace(node._scales, s)) keys.add(unitKeyOf(s)!);
  return keys;
};

/** The names of the scales under `node`: the unit of each continuous
 *  space in its subtree, and each data-valued paint the color pass binds
 *  (`colorNames`). */
const scaleNamesUnder = (node: ScopedNode, named: string[][]): void => {
  for (const n of subtree(node)) {
    for (const s of spacesOf(n)) {
      const v = unitVarOf(s);
      if (v !== undefined) named.push(unitVarNames(v));
    }
    for (const paint of n.dataPaints?.() ?? []) {
      const names = colorNames(paint);
      if (names.length > 0) named.push(names);
    }
  }
};

/**
 * Check that every key of every `scales` record in the render names a
 * scale (read after the type walk, when every unit is bound). `root` is
 * the render root and `rootScales` its own option, which the render takes
 * off it.
 *
 * A key is checked against the spec, not one instance of it: the instances
 * of a chart spec drawn once per group (a glyph per station, a panel per
 * facet) share its one `scales` record, and a key must name a scale under
 * at least one of them, the unit of a continuous space or the column a
 * data-valued paint reads (`colorNames`). So an instance with no rows,
 * which has no marks, is not an error, and a key no instance reads (a
 * typo, or a spec whose every instance is empty) is. A chart a mark
 * function makes per group has its own record per call, so each is
 * checked alone. A categorical position (a spread's keys) has no scale a
 * chart can own. Throws, naming the key and the scales there are, when
 * one names none.
 */
export const checkScaleKeys = (
  root: ScopedNode,
  rootScales: Scales | undefined
): void => {
  const specs = new Map<
    Record<string, ScaleSharing>,
    { where: string; named: string[][] }
  >();
  const add = (node: ScopedNode, scales: Scales | undefined) => {
    if (scales === undefined || typeof scales !== "object") return;
    let spec = specs.get(scales);
    if (spec === undefined)
      specs.set(
        scales,
        (spec = { where: node._chartBox ? "chart" : "layer", named: [] })
      );
    scaleNamesUnder(node, spec.named);
  };
  add(root, rootScales);
  for (const n of subtree(root)) if (n !== root) add(n, n._scales);
  for (const [scales, { where, named }] of specs)
    for (const key of Object.keys(scales)) {
      if (named.some((names) => names.includes(key))) continue;
      const units = [...new Set(named.map((names) => names[0]))].filter(
        (u) => u !== undefined
      );
      throw new Error(
        `${where}: scales names "${key}", which is no scale under it. A ` +
          `chart owns two kinds of scale: a continuous position or size ` +
          `(a key names its column, quantity or declared unit) and a color ` +
          `(a key names the column a color reads). A column used only to ` +
          `split or place marks into categories (a spread's or scatter's ` +
          `"by") has no scale to own. ` +
          (units.length === 0
            ? "No mark under it reads a scale."
            : `The scales there are ${units.map((u) => `"${u}"`).join(", ")}.`)
      );
    }
};
