// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Underlying Space — /internals/core/underlying-space
// </gofish-wiki>

// ── Scale scopes (#1056, #581, #1129) ────────────────────────────────────────
//
// A chart (or, in the combinator form, a `layer`) says everything about its
// scales in one option, `scales`: a record with one entry per unit, each a
// record of the parts it states (`{ domain?, color? }`), or the string
// `"independent"` for every unit. It may own the scales of some units apart
// from the chart around it: `scales: { rain: { domain: "independent" } }`.
// Any entry with a `domain` owns the unit's scale; a pair (`[0, 100]`) or
// `Domain.extent()` also states how the domain is made (`domainRule`), on
// every channel that reads the unit. Everything it does not name is shared with the chart around it, and the
// render root owns every scale. An entry's `color` gives the range of the
// unit's color scale (`GoFishNode.resolveColorScale`), and the two kind keys
// `discrete` and `continuous` give the color range of every unit with no
// color of its own, by its kind of values (#1324).
//
// A chart that owns a unit's scale is a scale scope for it: the domain of
// the unit is the union of what the marks under that chart need
// (`keyedDomains.ts`), the chart fits that domain to the room it is given
// (`GoFishNode.isScope`), and it draws that scale's guide. A chart's own
// type reports nothing upward on an axis whose content it owns, as a
// coordinate transform reports nothing on either axis: to its parent it is
// a box (`layer.tsx`).
//
// The keys of `scales` are units, and a key is always a unit's name
// (`unitKeyNames` in measure.ts): values in a declared unit answer to the
// unit's name only, and a plain column, in no declared unit, is its own unit
// named after the column. A key that matches no unit under the chart is an
// error, and so is a key that names a column in a declared unit, and a
// plain column named as a unit it is not in.

import { Frontend } from "gofish-ir";
import type { MarkChild } from "./types";
import {
  isCONTINUOUS,
  unitKeyOf,
  type UnderlyingSpace,
} from "./underlyingSpace";
import {
  unitKeyNames,
  unitVarClasses,
  unitVarNames,
  type UnitClass,
  type UnitVar,
} from "./measure";
import { getQuantity, getValueField, getValueFieldType, isValue } from "./data";
import { ROLE_UNIT_NAMES } from "./roles";
import type { Size } from "./dims";
import type { Font as FontRange } from "../families/font";
import type { LegendSlot } from "./legends/guides";
import type { HasEnds } from "./schema";
import type {
  Color as ColorRange,
  GradientScale,
  PaletteScale,
} from "../families/color";

/** Whether a chart shares every scale with the chart around it or owns
 *  them all. */
export type ScaleSharing = "shared" | "independent";

/** What a `scales` entry's `domain` states. The chart owns the unit's
 *  domain, and the domain is
 *  - `"independent"`: made as the default is, over the unit's marks under
 *    the chart: the interval between the two ends its columns declare
 *    (`Domain.continuous({ min, max })`), or else what the marks occupy,
 *    rounded (a position outward to the ticks of an axis drawn over it, a
 *    color not at all);
 *  - a pair of numbers: exactly that interval, on every channel;
 *  - `Domain.extent()`: what the unit's marks under the chart occupy, not
 *    rounded; `Domain.extent().nice()` rounds it outward. */
export type DomainStatement =
  | "independent"
  | readonly [number, number]
  | ExtentDomain
  | Extent;

/** An extent domain as it crosses the wire: the values a unit's marks
 *  occupy under the chart that states it, rounded outward (`rounded`, which
 *  `.nice()` sets) or not. The key is not `nice`, which on the value
 *  `Domain.extent()` makes is the method. */
export type ExtentDomain = {
  readonly kind: "extent";
  readonly rounded?: boolean;
};

/** `Domain.extent()`: the extent, not rounded, with `.nice()`, which
 *  rounds it. */
export type Extent = {
  readonly kind: "extent";
  /** The same extent, rounded outward (D3's `scale.nice()`): to the ticks
   *  of an axis drawn over it, or to about 10 ticks. */
  nice(): ExtentDomain;
};

/** One unit's entry in `scales`: the parts of its scale the chart states.
 *  A part left out is the one around it: an entry with no `domain` uses
 *  the values around it. */
export type ScaleEntry = {
  /** The unit's domain, which the chart then owns ({@link DomainStatement}). */
  domain?: DomainStatement;
  /** The range of the unit's color scale: a palette or a gradient. */
  color?: ColorRange;
  /** The range of the unit's font scale: `Font.styles` or `Font.modular`. */
  font?: FontRange;
  /** How long, in pixels, the top of the unit's domain is drawn: it fixes
   *  the unit's pixels per unit of data in the scope that owns the unit. */
  size?: number;
  /** The unit's legend (#1322): `false` for none, a `Legend` member
   *  (`Legend.swatches({ dir: "x" })`), or any node or chart to draw in its
   *  place. Omitted, the member its scale's kind draws by default. Drawn by
   *  the chart that owns the unit's scale, in its legend block. */
  legend?: LegendSlot;
};

/** The color range of every unit of a kind of values that states no color
 *  of its own: `discrete` takes a palette and colors values that are not
 *  numbers, `continuous` takes a gradient and colors numbers. */
export type KindEntries = {
  discrete?: { color?: PaletteScale };
  continuous?: { color?: GradientScale };
};

/** A chart's `scales` option: one sharing for every unit, or a record with
 *  one entry per unit, keyed by the unit's name (a declared unit's, or a
 *  plain column's),
 *  beside the kind keys `discrete` and `continuous`. A unit left out of the
 *  record is shared. */
export type Scales =
  | ScaleSharing
  | (KindEntries & Record<string, ScaleEntry | undefined>);

/** The keys of `scales` that name a kind of values, not a unit. */
const KIND_KEYS: ReadonlySet<string> = new Set(["discrete", "continuous"]);
/** Whether a key of `scales` names a kind of values, not a unit. */
export const isKindKey = (key: string): boolean => KIND_KEYS.has(key);

const ENTRY_KEYS = ["domain", "color", "font", "size", "legend"];

/**
 * Check the shape of a `scales` option before anything reads it, with an
 * error a user can act on (the IR validator, which runs after, checks the
 * rest). `where` names the construct (`chart`, `layer`). An entry is a
 * record; main's string entries (`{ rain: "independent" }`) are an error
 * that shows the new spelling.
 */
export const checkScalesShape = (scales: unknown, where: string): void => {
  if (typeof scales !== "object" || scales === null || Array.isArray(scales))
    return;
  for (const [key, entry] of Object.entries(scales)) {
    const at = `${where}: scales.${key}`;
    if (entry === "independent")
      throw new Error(
        `${at} is the string "independent". An entry is a record of the ` +
          `parts it states: write { ${key}: { domain: "independent" } }.`
      );
    if (entry === "shared")
      throw new Error(
        `${at} is the string "shared". An entry that states no domain ` +
          `already uses the values around it: delete the entry.`
      );
    if (typeof entry !== "object" || entry === null || Array.isArray(entry))
      throw new Error(
        `${at} is ${JSON.stringify(entry)}. An entry is a record of the ` +
          `parts it states: { domain?, color?, font?, size? }.`
      );
    for (const part of Object.keys(entry))
      if (!ENTRY_KEYS.includes(part))
        throw new Error(
          `${at} has the key "${part}". An entry takes ` +
            `${ENTRY_KEYS.map((k) => `"${k}"`).join(", ")}.`
        );
    const { domain, color, font, size, legend } = entry as ScaleEntry;
    if (
      size !== undefined &&
      !(typeof size === "number" && Number.isFinite(size) && size > 0)
    )
      throw new Error(
        `${at}.size is ${JSON.stringify(size)}. A size is a number of ` +
          `pixels above 0: how long the top of the domain is drawn.`
      );
    if (isKindKey(key)) {
      if (legend !== undefined)
        throw new Error(
          `${at} states a legend. "${key}" names a kind of values, not a ` +
            `unit, so it takes only a color. A legend is one field's: ` +
            `state it on the field's own entry, { <field>: { legend } }.`
        );
      if (size !== undefined)
        throw new Error(
          `${at} states a size. "${key}" names a kind of values, not a ` +
            `unit, so it takes only a color. A size is the length of one ` +
            `field's values: state it on the field's own entry, ` +
            `{ <field>: { size: ${size} } }.`
        );
      if (font !== undefined)
        throw new Error(
          `${at} states a font. "${key}" names a kind of values, not a ` +
            `unit, so it takes only a color. State the font on the unit ` +
            `it is for: { <field>: { font: ... } }, or { textStyle: ` +
            `{ font: Font.styles(...) } } for the text styles.`
        );
      if (domain !== undefined)
        throw new Error(
          `${at} states a domain. "${key}" names a kind of values, not a ` +
            `unit, so it takes only a color: the range of every ${key} ` +
            `unit that states no color of its own.`
        );
      const tag = key === "discrete" ? "palette" : "gradient";
      if (color !== undefined && color._tag !== tag)
        throw new Error(
          `${at}.color is a ${color._tag}. "${key}" takes a ${tag} ` +
            `(Color.${tag}(...)).`
        );
    } else if (domain !== undefined) checkDomain(domain, `${at}.domain`);
  }
};

/** Whether a `legend` slot holds what a child slot of a combinator takes, a
 *  chart, a mark or a node, to draw in the member's place: a function or an
 *  instance of a class, where a `Legend` member is a plain `{ kind }`. */
export const holdsNode = (slot: unknown): slot is MarkChild =>
  typeof slot === "function" ||
  (typeof slot === "object" && slot !== null && !Frontend.isPlainObject(slot));

/**
 * Check a `scales` option: its shape ({@link checkScalesShape}), then its
 * declared type (`Frontend.checkOption`), naming `at` where it was written.
 * A legend that is a node is JS only: the declared type, which is the wire
 * form, has none yet (TODO(#1322)), so it is left out of the type check
 * and checked where it is drawn.
 */
export const checkScales = (scales: unknown, where: string, at: string) => {
  checkScalesShape(scales, where);
  const wire = Frontend.isPlainObject(scales)
    ? Object.fromEntries(
        Object.entries(scales).map(([key, entry]) => {
          if (!holdsNode((entry as ScaleEntry | undefined)?.legend))
            return [key, entry];
          const { legend: _node, ...rest } = entry as ScaleEntry;
          return [key, rest];
        })
      )
    : scales;
  Frontend.checkOption("Scales", wire, at);
};

/** Check a `scales` entry's `domain` ({@link DomainStatement}). */
const checkDomain = (domain: unknown, at: string): void => {
  if (domain === "independent") return;
  const takes =
    `A domain takes "independent", a pair of numbers [low, high] with ` +
    `low below high, or Domain.extent() (.nice() to round it).`;
  if (Array.isArray(domain)) {
    const [lo, hi] = domain;
    if (
      domain.length !== 2 ||
      typeof lo !== "number" ||
      typeof hi !== "number" ||
      !Number.isFinite(lo) ||
      !Number.isFinite(hi) ||
      !(lo < hi)
    )
      throw new Error(`${at} is ${JSON.stringify(domain)}. ${takes}`);
    return;
  }
  // `Domain.extent()`'s `nice` method is not one of its keys.
  if (
    typeof domain === "object" &&
    domain !== null &&
    (domain as ExtentDomain).kind === "extent" &&
    Object.entries(domain).every(
      ([k, v]) => k === "kind" || (k === "rounded" && typeof v === "boolean")
    )
  )
    return;
  throw new Error(`${at} is ${JSON.stringify(domain)}. ${takes}`);
};

/** A domain statement read ({@link DomainStatement}): the interval it
 *  states, if any, and whether the domain is rounded outward. `"default"`
 *  rounds a position to the ticks of an axis drawn over it, and a color
 *  not at all. `ends` are the two ends the unit's columns declare, which the
 *  domain runs between where no statement says how it is made. */
export type DomainRule = {
  values?: readonly [number, number];
  ends?: readonly [number, number];
  nice: "default" | boolean;
};

/**
 * Read a domain statement, or the default where none says how the domain is
 * made (`"independent"` says only whose it is). The default is what the
 * unit's marks occupy, rounded. When the values drawn all have two ends
 * (`ends`, `Domain.continuous({ min, max })` on their unit or column), it is
 * the interval between them, and is not rounded. A chart's own statement
 * replaces it: it says where to draw from and to, and the ends say which
 * values there are.
 *
 * What a mark draws past the ends (a bar's 0 when `min` is above it, the last
 * cell of a bin that straddles `max`) joins the domain, as the values a mark
 * occupies always do, so nothing is drawn past an axis that no chart asked
 * to cut.
 */
export const domainRule = (
  statement: DomainStatement | undefined,
  ends: HasEnds = {}
): DomainRule => {
  if (statement === undefined || statement === "independent")
    return ends.min !== undefined && ends.max !== undefined
      ? { ends: [ends.min, ends.max], nice: false }
      : { nice: "default" };
  if (Array.isArray(statement))
    return { values: statement as readonly [number, number], nice: false };
  return { nice: (statement as ExtentDomain).rounded === true };
};

/** The first entry of `scales` that one of `names` keys and that states
 *  `part`, with that name, in the order of `names`. Undefined when none
 *  does (`scales` is not a record, or keys no such unit with that part). */
export const statedEntry = (
  scales: Scales | undefined,
  names: Iterable<string>,
  part: "domain" | "size" | "legend"
): { entry: ScaleEntry; name: string } | undefined => {
  if (typeof scales !== "object" || scales === null) return undefined;
  for (const name of names) {
    if (isKindKey(name)) continue;
    const entry = scales[name];
    if (entry?.[part] !== undefined) return { entry, name };
  }
  return undefined;
};

/** The domain `scales` states for the unit that answers to `names`: the
 *  `domain` of the first entry a name keys ({@link statedEntry}). */
export const statedDomain = (
  scales: Scales | undefined,
  names: Iterable<string>
): DomainStatement | undefined =>
  statedEntry(scales, names, "domain")?.entry.domain;

/** The size `scales` states for the unit that answers to `names`, as
 *  {@link statedDomain} reads a domain. */
export const statedSize = (
  scales: Scales | undefined,
  names: Iterable<string>
): number | undefined => statedEntry(scales, names, "size")?.entry.size;

/** The part of a node whose scope type {@link scopeSpaceOf} reads: the
 *  types it reports upward, and, per axis where it owns its content's scale
 *  (`scales`), its content's type, which it does not report. */
export type ScopeSpaced = {
  _underlyingSpace?: Readonly<Size<UnderlyingSpace>>;
  _ownScale?: Readonly<Size<UnderlyingSpace | undefined>>;
};

/** The part of a node the scope rules read (duck-typed, as in
 *  `keyedDomains.ts`). */
export type ScopedNode = ScopeSpaced & {
  readonly type: string;
  children: readonly unknown[];
  _scales?: Scales;
  /** Whether it is a chart's box (else a `layer`), for an error's word. */
  _chartBox?: boolean;
  /** A node's data values that a range maps, whose columns a key can
   *  name: its data-valued paints, the ones its patterns read included,
   *  which the color pass binds, and a data-valued font
   *  (`GoFishNode.scaledValues`). */
  scaledValues?(): readonly ScaledValue[];
};

/** A data value a range maps, with the part of a `scales` entry that
 *  gives the range: `color` for a paint, `font` for a font. */
export type ScaledValue = { value: unknown; part: "color" | "font" };

/** The type a node draws on `axis` in its own scope, which its axis is
 *  drawn over: the type it reports upward, or, where it owns its content's
 *  scale (`_ownScale`), its content's, which it does not report. */
export const scopeSpaceOf = (
  node: ScopeSpaced,
  axis: 0 | 1
): UnderlyingSpace | undefined =>
  node._ownScale?.[axis] ?? node._underlyingSpace?.[axis];

/** The keys of each `scales` record that state a unit's domain, made once
 *  per record. */
const ownedSets = new WeakMap<object, ReadonlySet<string>>();

/** The keys of `scales` that state a unit's domain: the chart owns each of
 *  those units, whatever domain it states. */
const ownedKeys = (scales: Scales | undefined): ReadonlySet<string> => {
  if (typeof scales !== "object") return NONE;
  let keys = ownedSets.get(scales);
  if (keys === undefined)
    ownedSets.set(
      scales,
      (keys = new Set(
        Object.keys(scales).filter(
          (k) => !isKindKey(k) && scales[k]?.domain !== undefined
        )
      ))
    );
  return keys;
};
const NONE: ReadonlySet<string> = new Set();

/** Whether `scales` starts a scope at all: anything but `"shared"` and a
 *  record that states no unit's domain. */
export const startsScope = (scales: Scales | undefined): boolean =>
  scales === "independent" || ownedKeys(scales).size > 0;

/** Whether `scales` owns a unit that answers to `names`. */
const ownsNames = (
  scales: Scales | undefined,
  names: readonly string[]
): boolean => {
  if (scales === "independent") return true;
  const keys = ownedKeys(scales);
  return names.some((n) => keys.has(n));
};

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
  const v = unitVarOf(space);
  return v !== undefined && ownsUnit(scales, v);
};

/** Whether a chart with `scales` owns the scale of unit `v`: it names that
 *  unit, or owns every unit. */
export const ownsUnit = (scales: Scales | undefined, v: UnitVar): boolean =>
  startsScope(scales) && ownsNames(scales, unitVarNames(v));

/** The class of a mark's color or font value as a key of `scales` reads
 *  it: the declared unit its column's schema (or its quantity) puts it in,
 *  if any, and its column. Undefined for a literal. */
const valueClass = (value: unknown): UnitClass | undefined => {
  if (!isValue(value)) return undefined;
  const field = getValueField(value);
  return {
    unit:
      getValueFieldType(value)?.HasUnit?.unit ?? getQuantity(value)?.unit?.unit,
    columns: field === undefined ? [] : [field],
  };
};

/** The names a mark's color or font value answers to as a key of `scales`
 *  (`unitKeyNames`): its declared unit's name, else its column. None for a
 *  literal, or a value read through a function in no declared unit. */
export const colorNames = (value: unknown): string[] => {
  const c = valueClass(value);
  return c === undefined ? [] : unitKeyNames(c.unit, c.columns);
};

/** The first of `scopes` whose `scales` owns the scale of a mark's color
 *  value: it comes from data, and the scope owns every unit or names this
 *  one. A value read through a function has no name, so only
 *  "independent" owns it. Undefined when none does. */
export const colorOwner = <T extends { _scales?: Scales }>(
  scopes: readonly T[],
  value: unknown
): T | undefined => {
  if (!isValue(value)) return undefined;
  const names = colorNames(value);
  return scopes.find((s) => ownsNames(s._scales, names));
};

const isScopedNode = (n: unknown): n is ScopedNode =>
  typeof n === "object" &&
  n !== null &&
  Array.isArray((n as ScopedNode).children);

/** Every node of the subtree under `node`, `node` included, parents before
 *  their children and children in order. */
const subtree = (node: ScopedNode): ScopedNode[] => {
  const out: ScopedNode[] = [];
  const stack = [node];
  while (stack.length > 0) {
    const n = stack.pop()!;
    out.push(n);
    for (let i = n.children.length - 1; i >= 0; i--) {
      const c = n.children[i];
      if (isScopedNode(c)) stack.push(c);
    }
  }
  return out;
};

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
    for (const s of spacesOf(n)) {
      // One key can stand for spaces whose units answer to different names
      // (two quantities declared in one unit), so a key that is not owned yet
      // is asked again of the next space in it.
      const key = unitKeyOf(s);
      if (key !== undefined && !keys.has(key) && ownsSpace(node._scales, s))
        keys.add(key);
    }
  return keys;
};

/** The parts of a `scales` entry that give the range of each kind of
 *  channel: a domain is read by every channel that reads the unit, a color,
 *  a font and a size by one kind each. */
const PARTS_OF: Record<
  "space" | ScaledValue["part"],
  readonly (keyof ScaleEntry)[]
> = {
  space: ["domain", "size"],
  color: ["domain", "color"],
  font: ["domain", "font"],
};

/** The names of the scales under one `scales` record: every name a key may
 *  give, and the first name of each scale, in first-seen order, for an
 *  error to list; and what `checkUnitNames` reads of them. */
type ScaleNames = {
  names: Set<string>;
  firsts: Set<string>;
  /** The unit variables already read, whose names are in. */
  units: Set<UnitVar>;
  /** The names of the declared units under the record. */
  declared: Set<string>;
  /** Each column in no declared unit read under the record, with the
   *  parts of an entry that give a range it is drawn through
   *  (`PARTS_OF`). */
  plain: Map<string, Set<keyof ScaleEntry>>;
};

const emptyScaleNames = (): ScaleNames => ({
  names: new Set(),
  firsts: new Set(),
  units: new Set(),
  declared: new Set(),
  plain: new Map(),
});

/** The classes of the scales under `node` (a class: the declared unit its
 *  values are in, if any, and their columns), each with the kind of
 *  channel that reads it: the unit of each continuous space in its
 *  subtree, the units it is a square root of included, and each data value
 *  a range maps (`scaledValues`). `units` holds the unit variables already
 *  read, which are skipped. */
const scaleClassesUnder = (
  node: ScopedNode,
  units: Set<UnitVar>
): { classes: readonly UnitClass[]; kind: keyof typeof PARTS_OF }[] => {
  const out: { classes: readonly UnitClass[]; kind: keyof typeof PARTS_OF }[] =
    [];
  for (const n of subtree(node)) {
    for (const s of spacesOf(n)) {
      const v = unitVarOf(s);
      if (v === undefined || units.has(v)) continue;
      units.add(v);
      out.push({ classes: unitVarClasses(v), kind: "space" });
    }
    for (const { value, part } of n.scaledValues?.() ?? []) {
      const c = valueClass(value);
      if (c !== undefined) out.push({ classes: [c], kind: part });
    }
  }
  return out;
};

/** Add the names of the scales under `node` to `named` (`unitKeyNames`),
 *  with the declared units under it and the parts its plain columns are
 *  drawn through. */
const scaleNamesUnder = (node: ScopedNode, named: ScaleNames): void => {
  for (const { classes, kind } of scaleClassesUnder(node, named.units)) {
    for (const { unit, columns } of classes)
      if (unit !== undefined) named.declared.add(unit);
      else
        for (const column of columns) {
          let parts = named.plain.get(column);
          if (parts === undefined) named.plain.set(column, (parts = new Set()));
          for (const part of PARTS_OF[kind]) parts.add(part);
        }
    const names = classes.flatMap((c) => unitKeyNames(c.unit, c.columns));
    if (names.length === 0) continue;
    named.firsts.add(names[0]);
    for (const name of names) named.names.add(name);
  }
};

/**
 * Check that no key stated around a mark names two units (`unitKeyNames`).
 * A record is around a mark when the mark is under the node that states
 * it, so `named` holds what the marks around which `scales` is stated
 * read: the theme's records (`outer`, outermost, which states `tone` and
 * `textStyle`) count as the root's. A key is an error when it is the name
 * of a declared unit under the chart that states it (the role units `tone`
 * and `textStyle` are under every chart, since the defaults of marks and
 * guides refer to them) and also of a plain column, in no declared unit,
 * that a mark under it draws through a channel the entry gives the range
 * of (`PARTS_OF`). A column only split by is drawn through no range.
 */
const checkUnitNames = (
  stated: readonly { scales: Scales; named: ScaleNames; where: string }[]
): void => {
  for (const { scales, named, where } of stated) {
    if (typeof scales !== "object") continue;
    for (const [column, parts] of named.plain) {
      if (isKindKey(column)) continue;
      const entry = scales[column];
      if (entry === undefined) continue;
      if (![...parts].some((part) => entry[part] !== undefined)) continue;
      if (!named.declared.has(column) && !ROLE_UNIT_NAMES.includes(column))
        continue;
      throw new Error(
        `The column "${column}" has the same name as the unit ` +
          `"${column}", and ${where} states scales.${column}, which would ` +
          `name both; give the column a unit of its own: ` +
          `typed(rows, { values: { ${column}: Unit("<name>") } }).`
      );
    }
  }
};

/** The declared unit of the first column named `column` under `root`, for
 *  the error of a key that names the column. */
const declaredUnitOf = (
  root: ScopedNode,
  column: string
): string | undefined => {
  for (const { classes } of scaleClassesUnder(root, new Set()))
    for (const { unit, columns } of classes)
      if (unit !== undefined && columns.includes(column)) return unit;
  return undefined;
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
 * one names none, and names the unit when the key is a column in one. It
 * first checks that no key stated around a mark names two units
 * (`checkUnitNames`); `outer` are the records every render is drawn
 * inside, the theme. One walk of each record's subtree gathers what both
 * checks read.
 */
export const checkScaleKeys = (
  root: ScopedNode,
  rootScales: Scales | undefined,
  outer: readonly Scales[]
): void => {
  const specs = new Map<
    object,
    { where: string; around: string; named: ScaleNames }
  >();
  const add = (node: ScopedNode, scales: Scales | undefined) => {
    if (scales === undefined || typeof scales !== "object") return;
    let spec = specs.get(scales);
    if (spec === undefined) {
      const word = node._chartBox ? "chart" : "layer";
      specs.set(
        scales,
        (spec = {
          where: word,
          around: node === root ? `the ${word}` : `a ${word}`,
          named: emptyScaleNames(),
        })
      );
    }
    scaleNamesUnder(node, spec.named);
  };
  add(root, rootScales);
  for (const n of subtree(root)) if (n !== root) add(n, n._scales);
  // The theme's records are around every mark, as the root's is.
  let rootNamed = specs.get(rootScales as object)?.named;
  if (rootNamed === undefined && outer.length > 0)
    scaleNamesUnder(root, (rootNamed = emptyScaleNames()));
  checkUnitNames([
    ...outer.map((scales) => ({
      scales,
      named: rootNamed!,
      where: "the theme",
    })),
    ...[...specs].map(([scales, { around, named }]) => ({
      scales: scales as Scales,
      named,
      where: around,
    })),
  ]);
  // A size fixes a unit's pixels per unit of data in the scope that owns
  // the unit, which is one σ for every mark of the unit there: a chart that
  // shares the domain around it cannot set a σ of its own for part of it.
  for (const [scales, { where }] of specs)
    if (scales !== rootScales)
      for (const [key, entry] of Object.entries(scales))
        if (entry?.size !== undefined && entry.domain === undefined)
          throw new Error(
            `${where}: scales.${key} states a size but no domain, so the ` +
              `values of "${key}" are owned by a chart around it, which ` +
              `sizes them all at one scale. State \`size\` on the chart ` +
              `that owns the field's values, or give this entry a domain ` +
              `({ domain: "independent", size: ${entry.size} }) so this ` +
              `chart owns them.`
          );
  for (const [scales, { where, named }] of specs)
    for (const key of Object.keys(scales)) {
      // A kind key names no unit, so a unit named the same would make it
      // mean two things.
      if (isKindKey(key)) {
        if (named.names.has(key))
          throw new Error(
            `${where}: scales names "${key}", which is both a kind of ` +
              `values (the color of every ${key} unit with none of its own) ` +
              `and a scale under it. Rename the column or unit "${key}".`
          );
        continue;
      }
      // A role unit (`tone`, `textStyle`) is read under every chart: the
      // defaults of its marks and of the guides elaborated after this check
      // refer to it (`ast/roles.ts`), so a theme spread into any chart is
      // read there.
      if (named.names.has(key) || ROLE_UNIT_NAMES.includes(key)) continue;
      const unit = declaredUnitOf(root, key);
      if (unit !== undefined)
        throw new Error(
          `${where}: scales names "${key}", which is in the unit ` +
            `"${unit}"; key the unit: scales: { ${unit}: ... }. A key ` +
            `names a unit, not a column in one.`
        );
      const units = [...named.firsts];
      throw new Error(
        `${where}: scales names "${key}", which is no scale under it. A ` +
          `key names a unit: a declared unit's name, or a column in no ` +
          `declared unit, which is its own unit. A chart owns the scales of ` +
          `a continuous position or size, a color and a font. A column used only to ` +
          `split or place marks into categories (a spread's or scatter's ` +
          `"by") has no scale to own. ` +
          (units.length === 0
            ? "No mark under it reads a scale."
            : `The scales there are ${units.map((u) => `"${u}"`).join(", ")}.`)
      );
    }
};
