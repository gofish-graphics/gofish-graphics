// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Underlying Space — /internals/core/underlying-space
// </gofish-wiki>

// ── Measure-keyed domains (#1114 step 5) ─────────────────────────────────────
//
// After the type walk, one pass per render builds the keyed domain table:
// for each space root, each axis and each unit (after unification), the
// domain is the union of the intervals at the top of every sharing set with
// that unit in the space. The space root of a unit is a function of the
// unit: the nearest scale scope around a set that owns it (`Scope`). A sized node maps its keyed domain into its own size
// (`layer.tsx`, the render root in `gofish.tsx`), so values of one unit land on
// one domain wherever they sit, and values of different units never merge.
// The owning entry's `domain` in the space root's `scales` is each domain's
// rule: a stated pair replaces the collected interval, and the rule says
// whether the domain is rounded (`scope`). Where no entry says how the domain
// is made, the two ends its columns declare do (`Domain.continuous`,
// `domainRule`). A gradient reads the same table
// for its unit (`unitDomain`), so a field has one domain in a scope.
// See apps/docs/docs/internals/design/measure-keyed-domains.md, section 5.
//
// This module reads only the resolved types and the sharing plans
// (`GoFishNode.sharing()`), never a claim or a pixel.

import * as Interval from "../util/interval";
import type { ColumnType, HasEnds } from "./schema";
import { getValueScale } from "./data";
import { childRole, type SharingPlan } from "./constraints/compose";
import { unionChildSpaces } from "./graphicalOperators/alignment";
import { isTiedUnit, rootDepth, unitVarNames, type UnitVar } from "./measure";
import {
  DEFAULT_AXIS_TICKS,
  domainOver,
  hullEnds,
  isCONTINUOUS,
  placeBaseline,
  spaceEnds,
  spaceUnit,
  unitKeyOf,
  type AxisTicks,
  type UnderlyingSpace,
} from "./underlyingSpace";
import {
  domainRule,
  ownedUnitKeys,
  scopeSpaceOf,
  startsScope,
  statedEntry,
  statedSize,
  type DomainRule,
  type Scales,
  type ScopeSpaced,
} from "./scaleScopes";
import {
  mapsDomain,
  niceScope,
  setScope,
  widenScope,
  type Extent,
} from "./extent";

/** The part of a node the table reads (duck-typed: `_node.ts` imports this
 *  module). */
export type KeyedNode = ScopeSpaced & {
  readonly uid: string;
  type: string;
  parent?: KeyedNode;
  children: readonly unknown[];
  /** Set on a coordinate transform: the space it opens for its subtree. */
  _space?: unknown;
  /** Set on a chart or layer that owns scales apart from what is around it
   *  (`scaleScopes.ts`). */
  _scales?: Scales;
  axisDemand: [AxisTicks | undefined, AxisTicks | undefined];
  /** Set on a node with a size of its own: per axis, what its size is
   *  (`dims.ts`), whose factor (`getValueScale`) says how long it draws a
   *  value of its unit. */
  ownDims?: readonly ({ size?: unknown } | undefined)[];
  sharing(): SharingPlan;
  /** Whether its own size on an axis is a glyph size (#972,
   *  `GoFishNode.isGlyph`): drawn by its unit's scale, from an origin of its
   *  own. */
  isGlyph?(axis: 0 | 1): boolean;
};

const isKeyedNode = (n: unknown): n is KeyedNode =>
  typeof n === "object" &&
  n !== null &&
  typeof (n as KeyedNode).sharing === "function" &&
  Array.isArray((n as KeyedNode).children);

/**
 * A scale scope on one axis: a node whose own domains are keyed under it,
 * the units it owns there, and the scope around it, which owns every other
 * unit. A unit's domain in a scope is keyed under the nearest scope that
 * owns the unit ({@link rootFor}), its space root for that unit.
 *
 * The render root owns every unit.
 */
type Scope = {
  root: KeyedNode;
  owns: "all" | ReadonlySet<string>;
  outer?: Scope;
};

/** The space root of unit `unit` (a `unitKeyOf` key, or undefined for
 *  values with no unit) seen from `scope`: the nearest scope that owns it.
 *  Values with no unit are in the nearest scope that owns every unit. */
const rootFor = (scope: Scope, unit: string | undefined): KeyedNode => {
  for (let s: Scope | undefined = scope; s !== undefined; s = s.outer)
    if (s.owns === "all" || (unit !== undefined && s.owns.has(unit)))
      return s.root;
  // The outermost scope is the render root's, which owns every unit.
  throw new Error("keyed domains: a scope chain with no root");
};

/** Where a node sits on one axis: the scope its domains are keyed in, the
 *  top of the sharing set it belongs to (itself, when its parent detaches or
 *  nests it), and whether its positions are measured from an origin of its
 *  own (`local`: it, or a node around it, is nested in its parent's set). */
type Seat = {
  scope: Scope;
  top: KeyedNode;
  topType?: UnderlyingSpace;
  local?: boolean;
};

/** What a domain is: the unit it is in (`unitKeyOf`), when its values have
 *  one, whether it holds data positions or only widths, and whether they
 *  are measured from local origins ({@link Seat}). */
type DomainId = {
  unit?: string;
  kind: "position" | "width";
  local: boolean;
};

/** A keyed domain: its interval, what it is ({@link DomainId}), the ends of
 *  the values in it (`spaceEnds`, the hull over every top that added to it:
 *  two columns of one unit on one axis are both within it), whether
 *  some mark ties its unit (`tieUnit`, #1087), and the type of the first
 *  top that added to it (what titles it: its measure). */
type KeyedDomain = DomainId & {
  interval: Interval.Interval;
  ends: HasEnds;
  tied: boolean;
  space: UnderlyingSpace;
  /** What the space root's `scales` states of the unit's domain
   *  ({@link KeyedDomains.applyStatements}): a stated interval replaces the
   *  collected one, and `nice` says whether it is rounded. */
  rule: DomainRule;
};

/** What sizes the glyphs of one unit in one scope
 *  ({@link KeyedDomains.glyphScale}). `statedTop` is how long the top of
 *  the domain the scope states is drawn, in the unit
 *  (`KeyedDomains.drawnTop`). */
export type GlyphScale = {
  width: number;
  statedTop?: number;
  size?: number;
};

/** The rule of a domain before its scope's `scales` is read
 *  ({@link KeyedDomains.applyStatements}). */
const UNREAD_RULE: DomainRule = domainRule(undefined);

/** A keyed domain's unit variable, when its values have one. */
const domainVar = (d: KeyedDomain): UnitVar | undefined =>
  isCONTINUOUS(d.space) ? d.space.measure?.unit : undefined;

/** The names a keyed domain's unit answers to as a key of `scales`. */
const domainNames = (d: KeyedDomain): string[] => {
  const v = domainVar(d);
  return v === undefined ? [] : unitVarNames(v);
};

/** The domain `scales` states for a keyed domain's unit, in the unit's own
 *  values: the `domain` of the first entry one of its names keys, read in
 *  the values of the unit that name answers to, so a unit that is the
 *  square root of it (an area channel's length) takes the square roots of
 *  its ends (`rootDepth`). A negative end of such a domain is a root of
 *  nothing, and is taken as 0. When no entry says how the domain is made, the
 *  default over the ends of its own values (`domainRule`). */
const statedRule = (scales: Scales | undefined, d: KeyedDomain): DomainRule => {
  const v = domainVar(d);
  const stated =
    v === undefined
      ? undefined
      : statedEntry(scales, unitVarNames(v), "domain");
  const rule = domainRule(stated?.entry.domain, d.ends);
  if (stated === undefined || rule.values === undefined) return rule;
  const depth = rootDepth(v!, new Set([stated.name])) ?? 0;
  if (depth === 0) return rule;
  const root = (x: number) => Math.pow(Math.max(0, x), 1 / 2 ** depth);
  return { ...rule, values: [root(rule.values[0]), root(rule.values[1])] };
};

/** The key of a domain from its parts: what names its values (its unit's
 *  representative, or, for values with no unit, the top of their set),
 *  and the parts of its {@link DomainId}. Keys are only ever built here,
 *  never read back apart. */
const domainKey = (
  name: string,
  { kind, local }: Pick<DomainId, "kind" | "local">
): string =>
  name + (local ? "/local" : "") + (kind === "width" ? "/width" : "");

/** The key of a unit in a scope: the unit (`unitKeyOf`) and its space root
 *  there ({@link rootFor}). Built only here. */
const scopedUnitKey = (spaceRoot: KeyedNode, unit: string): string =>
  `${spaceRoot.uid}/${unit}`;

/** What the domain of a space is ({@link DomainId}), and its key
 *  ({@link domainKey}). */
const domainId = (
  space: UnderlyingSpace | undefined,
  seat: Seat
): DomainId & { key: string } => {
  const unit = unitKeyOf(space);
  const local = seat.local === true;
  // Values measured from local origins (a glyph placed at a datum, the
  // content of a data-valued box) share one domain in their scope, kept
  // apart from the domain of positions on the axis: they are not
  // positions in the scope's frame.
  // An origin-less space (a middle alignment) has only widths, no data
  // positions, so its domain is the unit's domain of widths, kept apart
  // from the domain of positions (`domainOver`).
  const kind =
    domainOver(placeBaseline(space)) === "widths" ? "width" : "position";
  const key = domainKey(unit ?? `set:${seat.top.uid}`, { kind, local });
  return { unit, kind, local, key };
};

/** The seats of the root of a scope that owns every unit: the render root,
 *  or a shape a space reads. */
const rootSeats = (root: KeyedNode): [Seat, Seat] =>
  ([0, 1] as const).map((axis) => ({
    scope: { root, owns: "all" },
    top: root,
    topType: root._underlyingSpace?.[axis],
  })) as [Seat, Seat];

/**
 * The keyed domains of one render. Built once after the type walk, before
 * chrome and labels are elaborated, so chrome never decides a domain; it only
 * reads them. The demand half is refreshed once the axes are assigned
 * ({@link refreshDemand}). Read by every sized node's σ solve, by nicing, and
 * by axis elaboration. A node the later rewrites add (a chrome ring, a label
 * wrapper) has no seat of its own and reads the seat of the content it wraps.
 */
export class KeyedDomains {
  /** The render root the table was built from, which owns every unit. */
  private root?: KeyedNode;
  private readonly seats = new Map<KeyedNode, [Seat, Seat]>();
  private readonly domains = new Map<
    KeyedNode,
    [Map<string, KeyedDomain>, Map<string, KeyedDomain>]
  >();
  private readonly demand = new Map<
    KeyedNode,
    [Map<string, AxisTicks>, Map<string, AxisTicks>]
  >();

  /** The table of the tree under `root`, the render root, whose own
   *  `scales` option (which the render takes off it) is `rootScales`. */
  static build(root: KeyedNode, rootScales?: Scales): KeyedDomains {
    const table = new KeyedDomains();
    table.root = root;
    table.rootScales = rootScales;
    table.walk(root, rootSeats(root));
    table.applyStatements();
    table.joinLocal();
    return table;
  }

  /** The render root's own `scales` option. */
  private rootScales?: Scales;

  /** The `scales` of each scope's root as the table was built: chrome
   *  elaboration later moves a chart's `scales` onto the ring around it
   *  (`wrapPreservingIdentity`), so they are read from here after. */
  private readonly scopeScales = new Map<KeyedNode, Scales | undefined>();

  /** The `scales` of a space root: its own, as it was when the table was
   *  built, or, for the render root, the option the render took off it. */
  scalesOf(spaceRoot: KeyedNode): Scales | undefined {
    return spaceRoot === this.root
      ? this.rootScales
      : this.scopeScales.has(spaceRoot)
        ? this.scopeScales.get(spaceRoot)
        : spaceRoot._scales;
  }

  /**
   * What each space root's `scales` states of the domains keyed at it: a
   * unit's domain there is the one its entry states (`statedDomain`), on
   * every axis and of every kind, positions and widths, from the axis or
   * from a local origin, since a stated domain is the unit's whole domain
   * in the scope. A domain no entry states keeps what the marks occupy, and
   * runs between the two ends its values declare, if they do (`rule.ends`).
   * The ends are in the values a channel reads, and a domain of sizes holds
   * drawn values, so there they are drawn at the marks' factor, as
   * {@link drawnTop} draws a stated top. Run once the walk has seen every
   * value.
   */
  private applyStatements(): void {
    for (const [spaceRoot, axes] of this.domains) {
      const scales = this.scalesOf(spaceRoot);
      for (const domains of axes)
        for (const [key, d] of domains) {
          const rule = statedRule(scales, d);
          const { values, ends } = rule;
          const factor = d.local ? this.factorOf(spaceRoot, d) : 1;
          domains.set(key, {
            ...d,
            rule,
            interval:
              values !== undefined
                ? Interval.interval(values[0], values[1])
                : ends !== undefined
                  ? Interval.union(
                      d.interval,
                      Interval.interval(ends[0] * factor, ends[1] * factor)
                    )
                  : d.interval,
          });
        }
    }
  }

  /** The domain of the unit that answers to `names` in the scope whose
   *  space root is `spaceRoot`: the union of what its keyed domains there
   *  hold, on both axes, positions and widths. A color scale of the unit
   *  in that scope reads it, so the field has one domain on every channel
   *  (`GoFishNode.fitColorDomains`). Undefined when no keyed domain there
   *  is in the unit (a field drawn only as a color).
   *
   *  A keyed domain holds drawn values: a mark that draws a value at a
   *  factor (a circle of `r` is `2r` across: the largest factor of the
   *  unit in the scope, as {@link drawnTop} reads it) and a unit that is the square
   *  root of the named one (an area channel's length) are read back into
   *  the named field's values, the inverse of {@link drawnTop} and
   *  `statedRule`. */
  unitDomain(
    spaceRoot: KeyedNode,
    names: ReadonlySet<string>
  ): Interval.Interval | undefined {
    let out: Interval.Interval | undefined;
    for (const domains of this.domains.get(spaceRoot) ?? [])
      for (const d of domains.values()) {
        const v = domainVar(d);
        if (v === undefined) continue;
        const depth = rootDepth(v, names);
        if (depth === undefined) continue;
        const factor = this.factorOf(spaceRoot, d);
        const value = (x: number) =>
          depth === 0
            ? x / factor
            : Math.pow(Math.max(0, x / factor), 2 ** depth);
        const iv = Interval.interval(
          value(d.interval.min),
          value(d.interval.max)
        );
        out = out === undefined ? iv : Interval.union(out, iv);
      }
    return out;
  }

  /** The type of the column `name` names in the scope whose space root is
   *  `spaceRoot`, as far as rows of its values (`domain(name)`) need it to
   *  read as the column does: its declared unit, read off the quantities
   *  its keyed domains hold. Undefined for a unit that is unknown (the
   *  variable of the column's name, which the rows meet by name). */
  columnType(spaceRoot: KeyedNode, name: string): ColumnType | undefined {
    for (const domains of this.domains.get(spaceRoot) ?? [])
      for (const d of domains.values())
        if (isCONTINUOUS(d.space) && domainNames(d).includes(name))
          for (const q of d.space.measure?.summands ?? [])
            if (q.unit !== undefined) return { HasUnit: q.unit };
    return undefined;
  }

  /**
   * The local domain of a unit holds the unit's domain of positions on the
   * axis, where the axis maps the unit (a mosaic column's bars of rain over
   * the column widths' rain, a scatter's glyphs of rain over a rain axis):
   * so every node that maps the local domain into its own range (a glyph,
   * a column) maps the same domain, and that domain covers the axis's. The
   * positions keep their own domain: a value measured from a local origin
   * never moves where a position lands (a Gantt bar's width does not pull
   * 0 into the axis of its start days). Run once every domain is final
   * ({@link applyStatements}). A domain the scope states is one interval on
   * every channel already.
   */
  private joinLocal(): void {
    for (const axes of this.domains.values())
      for (const domains of axes)
        for (const [key, local] of domains) {
          if (
            !local.local ||
            local.unit === undefined ||
            local.rule.values !== undefined
          )
            continue;
          const onAxis = domains.get(
            domainKey(local.unit, { kind: local.kind, local: false })
          );
          if (onAxis === undefined) continue;
          domains.set(key, {
            ...local,
            interval: Interval.union(local.interval, onAxis.interval),
          });
        }
  }

  /** The per-axis maps of `spaceRoot` in `table`, made on first write. */
  private static entry<V>(
    table: Map<KeyedNode, [Map<string, V>, Map<string, V>]>,
    spaceRoot: KeyedNode
  ): [Map<string, V>, Map<string, V>] {
    let e = table.get(spaceRoot);
    if (e === undefined) table.set(spaceRoot, (e = [new Map(), new Map()]));
    return e;
  }

  /** Add a top's interval on `axis` to its key's domain. */
  private addTop(seat: Seat, axis: 0 | 1, space: UnderlyingSpace | undefined) {
    // An empty column or a NaN end adds nothing.
    if (space === undefined || !isCONTINUOUS(space)) return;
    const iv = space.dataInterval;
    if (!Interval.isFinite(iv)) return;
    const { key, ...id } = domainId(space, seat);
    const domains = KeyedDomains.entry(
      this.domains,
      rootFor(seat.scope, id.unit)
    );
    const prior = domains[axis].get(key);
    const tied =
      space.measure?.unit !== undefined && isTiedUnit(space.measure.unit);
    this.anyTied ||= tied;
    // A domain with no unit keeps no unit tied (`tiedUnitOf`).
    if (id.unit !== undefined) {
      let added = this.added.get(seat.top);
      if (added === undefined) this.added.set(seat.top, (added = [[], []]));
      added[axis].push({ domains: domains[axis], key });
    }
    domains[axis].set(key, {
      ...id,
      tied,
      space: prior?.space ?? space,
      rule: UNREAD_RULE,
      ends:
        prior === undefined
          ? spaceEnds(space)
          : hullEnds(prior.ends, spaceEnds(space)),
      interval: prior === undefined ? iv : Interval.union(prior.interval, iv),
    });
  }

  /** The largest factor a mark of each unit in each scope draws a value
   *  at ({@link drawnTop}), by the unit's key in its scope
   *  (`scopedUnitKey`). */
  private readonly factors = new Map<string, number>();

  /** Record the factor `node`'s own size on `axis` draws a value of its
   *  unit at (`getValueScale`: a circle of `r` is `2r` across), in the
   *  scope that owns the unit there. */
  private addFactor(node: KeyedNode, seat: Seat, axis: 0 | 1): void {
    const size = node.ownDims?.[axis]?.size;
    const unit = unitKeyOf(node._underlyingSpace?.[axis]);
    if (size === undefined || unit === undefined) return;
    const key = scopedUnitKey(rootFor(seat.scope, unit), unit);
    this.factors.set(
      key,
      Math.max(this.factors.get(key) ?? 1, getValueScale(size))
    );
  }

  /** How long the top of the domain `d` of `spaceRoot` states is drawn,
   *  in its unit: the stated top, its end farthest from 0, which is in
   *  the values a channel reads, times the largest factor a mark of the
   *  unit in the scope draws a value at ({@link addFactor}). A glyph and
   *  a length of the space read it alike. Undefined when the scope states
   *  no domain for the unit. */
  private drawnTop(spaceRoot: KeyedNode, d: KeyedDomain): number | undefined {
    const stated = d.rule.values;
    if (stated === undefined) return undefined;
    return (
      Math.max(Math.abs(stated[0]), Math.abs(stated[1])) *
      this.factorOf(spaceRoot, d)
    );
  }

  /** The largest factor a mark draws a value of `d`'s unit at in the scope
   *  of `spaceRoot` ({@link addFactor}); 1 for values with no unit. */
  private factorOf(spaceRoot: KeyedNode, d: KeyedDomain): number {
    return d.unit === undefined
      ? 1
      : (this.factors.get(scopedUnitKey(spaceRoot, d.unit)) ?? 1);
  }

  /** Record the axes drawn over each keyed domain, from the `axisDemand`
   *  stamps `resolveAxes` left on the seated nodes ({@link recordDemand}).
   *  The types are the ones the table was built from, so this reads only the
   *  stored seats. Nothing reads the demand before the axes are assigned,
   *  so `layout()` calls this once they are. */
  refreshDemand(): void {
    this.demand.clear();
    for (const node of this.seats.keys())
      for (const axis of [0, 1] as const) this.recordDemand(node, axis);
  }

  /** Record the axis `node` draws on `axis` (its `axisDemand` stamp) as
   *  demand for the domain of its set's key: a continuous axis's domain is
   *  niced to its ticks (#659). A category axis ticks at its keys and nices
   *  nothing. Called for every seated node once the axes are assigned
   *  ({@link refreshDemand}), and again by a time axis when its elaboration
   *  stamps its rows, which depend on the levels below it (#1059): that is
   *  before any solve reads the demand. */
  recordDemand(node: KeyedNode, axis: 0 | 1): void {
    const ticks = node.axisDemand[axis];
    const space = scopeSpaceOf(node, axis);
    if (ticks === undefined || space === undefined || !isCONTINUOUS(space))
      return;
    const key = this.keyOf(node, axis, space, true);
    if (key === undefined) return;
    KeyedDomains.entry(this.demand, key.spaceRoot)[axis].set(key.key, ticks);
  }

  private walk(node: KeyedNode, parentSeats: [Seat, Seat]): void {
    const seats = this.scaleScope(node, parentSeats);
    this.seats.set(node, seats);
    for (const axis of [0, 1] as const) {
      const seat = seats[axis];
      if (seat.top === node) this.addTop(seat, axis, seat.topType);
      this.addFactor(node, seat, axis);
    }

    if (node._space !== undefined) {
      // A coordinate transform gives its content an origin and a range (for
      // an angle, the full turn) over the domains of the scope around it, as
      // a child placed at a datum has: its content is measured from the
      // transform's own origin (`local`). Its children share both axes (the
      // coord overlays them), so the coord is the top of their set, over the
      // union of their types.
      const { operand } = node._space as { operand?: unknown };
      const children = node.children.filter(
        (c): c is KeyedNode => isKeyedNode(c) && c !== operand
      );
      const childTypes = children.map(
        (c) => c._underlyingSpace ?? ([undefined, undefined] as any)
      );
      const inner = ([0, 1] as const).map((axis) => {
        const type = unionChildSpaces(childTypes, axis);
        const seat: Seat = {
          scope: seats[axis].scope,
          top: node,
          topType: type,
          local: true,
        };
        this.addTop(seat, axis, type);
        return seat;
      }) as [Seat, Seat];
      for (const c of children) this.walk(c, inner);
      // The shape the space reads is read, not drawn: its data are keyed
      // in a scope of their own, as a render root's are, and never widen
      // the content's.
      if (isKeyedNode(operand)) this.walk(operand, rootSeats(operand));
      return;
    }

    const plan = node.sharing();
    node.children.forEach((child, i) => {
      if (!isKeyedNode(child)) return;
      // A child its parent detaches or nests is the top of a set of its
      // own. Any other child is in its parent's set, and takes its seats.
      // A glyph (#972) is the top of a set of its own on an axis where it is
      // one: its size is drawn by its unit's scale, from its own origin, as
      // a child placed at a datum is, whatever holds it.
      const role = (axis: 0 | 1) =>
        child.isGlyph?.(axis) === true && childRole(plan, i, axis) === "shared"
          ? "nested"
          : childRole(plan, i, axis);
      if (role(0) === "shared" && role(1) === "shared")
        return this.walk(child, seats);
      // A child nested while it stays in its parent's set (placed at a
      // datum, or the content of a data-valued box) measures its positions
      // from an origin of its own, the datum or the box, so its interval
      // never joins its parent's domain of positions, even in one unit. It
      // starts no scope: its values share one domain with every other
      // value of the unit measured from a local origin in the scope
      // (`local`), and it draws that domain at a range of its own. A child
      // in a set of its own (a detached child, a spread slot) is measured
      // in the space's frame, so its domains join the space's.
      const childSeats = ([0, 1] as const).map(
        (axis): Seat =>
          role(axis) === "shared"
            ? seats[axis]
            : {
                scope: seats[axis].scope,
                top: child,
                topType: child._underlyingSpace?.[axis],
                local: role(axis) === "nested" || seats[axis].local === true,
              }
      ) as [Seat, Seat];
      this.walk(child, childSeats);
    });
  }

  /**
   * The seats of a node that owns scales apart from what is around it
   * (`scales`, `scaleScopes.ts`): on each axis, a scope that owns the units
   * it names, inside the scope it sits in. Where it owns its content's
   * scale, it is the top of a set of its own there, over its content's
   * type, which it reports nothing of upward: so its content's interval is
   * keyed at it and never joins the domain around it. Elsewhere it stays in
   * the set it sits in. Any other node keeps the seats it is given.
   */
  private scaleScope(node: KeyedNode, seats: [Seat, Seat]): [Seat, Seat] {
    if (!startsScope(node._scales)) return seats;
    this.scopeScales.set(node, node._scales);
    const owns = ownedUnitKeys(node);
    return ([0, 1] as const).map((axis): Seat => {
      const scope: Scope = { root: node, owns, outer: seats[axis].scope };
      const own = node._ownScale?.[axis];
      return own === undefined
        ? { ...seats[axis], scope }
        : { scope, top: node, topType: own };
    }) as [Seat, Seat];
  }

  /**
   * The keyed domain a node maps on `axis` when its content has type `space`:
   * the domain of the content's unit in the node's space, or, when the
   * content has no unit (literals), the domain of the set the node is in
   * (`viaSet`), else the content's own interval. Undefined when the node was
   * not in the table or the content is not continuous.
   */
  domainOf(
    node: KeyedNode,
    axis: 0 | 1,
    space: UnderlyingSpace | undefined,
    viaSet: boolean
  ): Interval.Interval | undefined {
    return this.entryOf(node, axis, space, viaSet)?.interval;
  }

  /** The keyed domain {@link domainOf} reads, with its rule. */
  private entryOf(
    node: KeyedNode,
    axis: 0 | 1,
    space: UnderlyingSpace | undefined,
    viaSet: boolean
  ): KeyedDomain | undefined {
    const key = this.keyOf(node, axis, space, viaSet);
    if (key === undefined) return undefined;
    return this.domains.get(key.spaceRoot)?.[axis].get(key.key);
  }

  /**
   * A node's type and claim on `axis` over the keyed domain it maps
   * ({@link domainOf}), not yet rounded: widened to the domain the marks
   * occupy (`widenScope`), or, where the scope states the domain, set to
   * exactly it (`setScope`), so the axis runs over the stated interval
   * even where a value lies past it.
   */
  widen<S extends UnderlyingSpace | undefined>(
    node: KeyedNode,
    axis: 0 | 1,
    space: S,
    claim: Extent | undefined,
    viaSet: boolean = true
  ): [S, Extent | undefined] {
    const entry = this.entryOf(node, axis, space, viaSet);
    return entry?.rule.values !== undefined
      ? setScope(space, claim, entry.interval)
      : widenScope(space, claim, entry?.interval);
  }

  /** The length scales `spaceRoot` maps on `axis`: its keyed domains of
   *  widths, each with the type of the space that first added to it (what
   *  titles it) and the names its unit answers to as a key of `scales`. A length scale has a scale factor and no place in the
   *  plot, so its guide is an entry in the legend, not an axis
   *  (`domainOver`). */
  lengthScales(
    spaceRoot: KeyedNode,
    axis: 0 | 1
  ): {
    interval: Interval.Interval;
    space: UnderlyingSpace;
    names: string[];
  }[] {
    // A local domain is drawn at each part's own range, not at the space
    // root's, so a bracket in the legend cannot show it. TODO(#1322): a
    // coordinate transform's content (a polar stream's thickness along the
    // radius) is such a domain, and has no entry until one can be drawn in
    // the transform's units.
    const domains = this.domains.get(spaceRoot)?.[axis];
    return [...(domains?.values() ?? [])]
      .filter((d) => d.kind === "width" && !d.local)
      .map((d) => ({
        interval: d.interval,
        space: d.space,
        names: domainNames(d),
      }));
  }

  /** Whether some keyed domain's unit is tied (`tieUnit`). */
  private anyTied = false;

  /** Per top of a set, on each axis: where the domains in a unit it added
   *  to are, each by its table and key, read at their final state. */
  private readonly added = new Map<
    KeyedNode,
    [
      { domains: Map<string, KeyedDomain>; key: string }[],
      { domains: Map<string, KeyedDomain>; key: string }[],
    ]
  >();

  /** The tied unit a node maps alone on `axis` (#1087): the keyed domains
   *  the sets under it add to there, positions and widths, measured as the
   *  node is (from a local origin or not), are all in one unit, and some
   *  mark ties it (`tieUnit`). Undefined otherwise. Only what the node
   *  itself maps counts: a glyph of another unit beside it in its scope
   *  does not untie it, while an axis of the node that also maps another
   *  unit (a marginal histogram's count beside the scatter's beak length)
   *  is not in one measure with the other axis. */
  tiedUnitOf(node: KeyedNode, axis: 0 | 1): string | undefined {
    if (!this.anyTied) return undefined;
    const seat = this.seatOf(node, axis);
    if (seat === undefined) return undefined;
    let one: KeyedDomain | undefined;
    // Whether the domains the set topped by `n` adds to keep one unit.
    const oneUnit = (n: KeyedNode): boolean => {
      for (const { domains, key } of this.added.get(n)?.[axis] ?? []) {
        const d = domains.get(key)!;
        if (d.unit === undefined || d.local !== (seat.local === true)) continue;
        if (one !== undefined && one.unit !== d.unit) return false;
        one = d;
      }
      return true;
    };
    // The set the node is in, whose top may be above it, and every set
    // under it.
    const under = (n: KeyedNode): boolean =>
      (n === seat.top || oneUnit(n)) &&
      n.children.every((c) => !isKeyedNode(c) || under(c));
    if (!oneUnit(seat.top) || !under(node)) return undefined;
    return one?.tied === true ? one.unit : undefined;
  }

  /** The key of the glyph unit of `node` on `axis` (#972): its unit
   *  (`unitKeyOf`) in the scope that owns it there, so the glyphs of a unit
   *  in each scale scope are sized over that scope's domain, as every other
   *  value of the unit there is. A node made after the table was built (a
   *  guide, made once the domains are fixed) is in the scope of the nearest
   *  node around it that the table seated; the table's root owns a node
   *  with none. */
  glyphUnitKey(node: KeyedNode, axis: 0 | 1, unit: string): string {
    let seat: Seat | undefined;
    for (let n: KeyedNode | undefined = node; n && !seat; n = n.parent)
      seat = this.seatOf(n, axis);
    return scopedUnitKey(
      seat === undefined ? this.root! : rootFor(seat.scope, unit),
      unit
    );
  }

  /** What sizes the glyphs of a unit in a scope (a key from
   *  {@link glyphUnitKey}, #972): the width of its widest keyed domain
   *  there, on either axis, which is its widest glyph; how long the top of
   *  the domain its scope states is drawn, if it states one
   *  ({@link drawnTop}); and the `size` its scope states, if any. */
  glyphScale(key: string): GlyphScale {
    return (
      (this.glyphScales ??= this.glyphScalesByUnit()).get(key) ?? {
        width: 0,
      }
    );
  }

  /** The memo of {@link glyphScale}: the table is built once and never
   *  changes after, so each unit's scale is found in one scan. */
  private glyphScales?: Map<string, GlyphScale>;

  private glyphScalesByUnit(): Map<string, GlyphScale> {
    const scales = new Map<string, GlyphScale>();
    for (const [spaceRoot, axes] of this.domains)
      for (const domains of axes)
        for (const d of domains.values()) {
          if (d.unit === undefined) continue;
          const key = scopedUnitKey(spaceRoot, d.unit);
          const prior = scales.get(key);
          const width = Math.max(prior?.width ?? 0, Interval.width(d.interval));
          if (prior !== undefined) {
            prior.width = width;
            continue;
          }
          scales.set(key, {
            width,
            statedTop: this.drawnTop(spaceRoot, d),
            size: statedSize(this.scalesOf(spaceRoot), domainNames(d)),
          });
        }
    return scales;
  }

  /** The σ the `size` a scope states fixes for the keyed domain a node
   *  maps on `axis` ({@link domainOf}): the size over how long the top of
   *  the domain is drawn, so a mark of the top value is that many pixels
   *  long. The top is the stated one, drawn at its marks' factor
   *  ({@link drawnTop}), or else the collected domain's end farthest from
   *  0, which the marks already drew at it. Undefined when the scope that
   *  owns the domain's unit states no size for it, or the domain is all 0. */
  statedSigma(
    node: KeyedNode,
    axis: 0 | 1,
    space: UnderlyingSpace | undefined,
    viaSet: boolean = true
  ): number | undefined {
    const key = this.keyOf(node, axis, space, viaSet);
    if (key === undefined) return undefined;
    const d = this.domains.get(key.spaceRoot)?.[axis].get(key.key);
    if (d === undefined) return undefined;
    const size = statedSize(this.scalesOf(key.spaceRoot), domainNames(d));
    const top =
      this.drawnTop(key.spaceRoot, d) ??
      Math.max(Math.abs(d.interval.min), Math.abs(d.interval.max));
    return size === undefined || !(top > 0) ? undefined : size / top;
  }

  /** The ticks of an axis some node draws over the same keyed domain, or
   *  undefined when no axis is drawn over it: a keyed domain is niced iff some
   *  chart draws an axis for its key. */
  ticksOf(
    node: KeyedNode,
    axis: 0 | 1,
    space: UnderlyingSpace | undefined,
    viaSet: boolean
  ): AxisTicks | undefined {
    const key = this.keyOf(node, axis, space, viaSet);
    if (key === undefined) return undefined;
    return this.demand.get(key.spaceRoot)?.[axis].get(key.key);
  }

  /**
   * A sized node's scope on `axis`: its content's type `space` and claim
   * widened to the keyed domain it maps ({@link domainOf}, `widenScope`),
   * then niced to the ticks of the axis drawn over that domain, if any
   * ({@link ticksOf}, `niceScope`, #659). It is the one widen-then-nice: every
   * σ solve (a sized layer, the render root) and every axis drawn over the
   * domain reads it, so the ticks and the marks agree by construction.
   *
   * Only a claim that maps a domain (`mapsDomain`: it has σ in it, or its
   * type is one value) is widened. A claim that is only pixels over a wider
   * type (content that is all boxes of a literal size) maps nothing: each box
   * already mapped the domain into its own size, so the claim is left as it
   * is, and widening it would add data-scaled room nothing fills.
   */
  scope<S extends UnderlyingSpace | undefined>(
    node: KeyedNode,
    axis: 0 | 1,
    space: S,
    claim: Extent | undefined,
    viaSet: boolean = true
  ): [S, Extent | undefined] {
    const sigmaClaim = mapsDomain(space, claim) ? claim : undefined;
    const [wide, wideClaim] = this.widen(node, axis, space, sigmaClaim, viaSet);
    const [niced, nicedClaim] = niceScope(
      wide,
      wideClaim,
      this.niceTicks(node, axis, space, viaSet)
    );
    return [niced, sigmaClaim === undefined ? claim : nicedClaim];
  }

  /** The ticks the keyed domain a node maps is rounded to, by the rule its
   *  scope states (`DomainRule.nice`): by default, those of an axis drawn
   *  over it ({@link ticksOf}); with `Domain.extent().nice()`, those, or
   *  about 10 where no axis is drawn; with a stated interval,
   *  `Domain.extent()`, or the two ends its values declare, none. */
  private niceTicks(
    node: KeyedNode,
    axis: 0 | 1,
    space: UnderlyingSpace | undefined,
    viaSet: boolean
  ): AxisTicks | undefined {
    const nice = this.entryOf(node, axis, space, viaSet)?.rule.nice;
    if (nice === false) return undefined;
    const ticks = this.ticksOf(node, axis, space, viaSet);
    return nice === true ? (ticks ?? DEFAULT_AXIS_TICKS) : ticks;
  }

  /** A name for the keyed domain a node's axis is over (its space root and
   *  key), so two axes over one keyed domain can be told to be the same axis
   *  (`resolveAxes`), and a render root can find the σ a literal size solves
   *  it at (`ScopeRegistry.keyedSigma`). Undefined when the node is not in
   *  the table. */
  axisKey(
    node: KeyedNode,
    axis: 0 | 1,
    space: UnderlyingSpace | undefined
  ): string | undefined {
    const key = this.keyOf(node, axis, space, true);
    return key === undefined ? undefined : `${key.spaceRoot.uid}/${key.key}`;
  }

  /** A node's seat on `axis`. A node added after the build (a chrome ring,
   *  a label wrapper: `wrapRing`) is seated where the content it wraps was,
   *  since its own set is that content: it reads the content's seat. Any
   *  other node added later (a tick, a title) has none. */
  private seatOf(node: KeyedNode, axis: 0 | 1): Seat | undefined {
    const seat = this.seats.get(node)?.[axis];
    if (seat !== undefined) return seat;
    const sets = node.sharing().sets[axis];
    const content =
      sets.length > 0 && sets.indexOf(0) === sets.lastIndexOf(0)
        ? node.children[sets.indexOf(0)]
        : undefined;
    return isKeyedNode(content) ? this.seatOf(content, axis) : undefined;
  }

  private keyOf(
    node: KeyedNode,
    axis: 0 | 1,
    space: UnderlyingSpace | undefined,
    viaSet: boolean
  ): { spaceRoot: KeyedNode; key: string } | undefined {
    const at = this.seatOf(node, axis);
    if (at === undefined) return undefined;
    // The content of a data-valued box or of a coordinate transform
    // (`viaSet` off) is nested in it, so it is measured from the node's own
    // origin.
    const seat: Seat = viaSet ? at : { ...at, local: true };
    const keyIn = (type: UnderlyingSpace | undefined) => {
      const { key, unit } = domainId(type, seat);
      return { spaceRoot: rootFor(seat.scope, unit), key };
    };
    if (spaceUnit(space)?.unit !== undefined) return keyIn(space);
    if (!viaSet) return undefined;
    return keyIn(seat.topType);
  }

  /** Each keyed domain: its space root, axis, key and domain, and whether an
   *  axis is drawn over it. Read by the scope dump (`debug/dump.ts`). */
  forEachDomain(
    f: (
      spaceRoot: KeyedNode,
      axis: 0 | 1,
      key: string,
      domain: Interval.Interval,
      drawn: boolean
    ) => void
  ): void {
    for (const [root, axes] of this.domains)
      ([0, 1] as const).forEach((axis) => {
        for (const [key, { interval }] of axes[axis])
          f(
            root,
            axis,
            key,
            interval,
            this.demand.get(root)?.[axis].has(key) ?? false
          );
      });
  }
}
