/**
 * The σ-scope registry — the ONE place σ / posScale is derived.
 *
 * Every continuous axis is one affine map per σ-scope, `px(d) = σ·d +
 * originPx` (an {@link AxisMap}), and σ is solved once per scope from its size
 * claim at the frame equation `claim.width(σ) = allocated`
 * (`Pwl.solve`). The scope's type fixes whether it has an `originPx`.
 * One mechanism covers every site:
 *
 *   - **sized nodes solve** (#1114) — the render root, a coord boundary, and
 *     a node whose size is given to it (a literal or data-valued `w`/`h`, a
 *     facet panel's slot), each mapping its measure-keyed domain into that
 *     size — each calls {@link ScopeRegistry.fit}. A literal
 *     size solves once, in the claim walk ({@link ScopeRegistry.solveFixed}),
 *     and its layout reuses the solution;
 *   - **everyone else INHERITS** — "not a root → inherit": a non-root site
 *     simply does not call the solve, so the inherited σ propagates unchanged.
 *     This is the structural rule that stops an intermediate from re-rooting.
 *
 * Behind `GOFISH_DUMP_SCOPES` the registry also prints every scope's frame
 * equation.
 */
import * as Pwl from "./pwl";
import {
  hasOrigin,
  isCONTINUOUS,
  isOneValue,
  originIs,
  spaceUnit,
  unitKeyOf,
  type UnderlyingSpace,
} from "../underlyingSpace";
import type { Size } from "../dims";
import { Extent, mapsDomain } from "../extent";
import type { AxisMap } from "../domain";
import { envFlag, room } from "../../util";
import type { GoFishNode, RenderSession } from "../_node";
import type { GlyphScale } from "../keyedDomains";
import { fixedOverflow, roundingIn, warnLayout } from "../layoutWarnings";
import type { HasUnit } from "../schema";
import { reachPast, type PlotForms } from "./plotForms";
import { fromFrameStart, type AxisDirection } from "../axisDirection";

export type ScopeKind = "root" | "sized" | "coord" | "recenter";

/** A solved σ-scope on one axis: its slope `sigma` (px per data unit) and,
 *  when the scope's type has an origin, `originPx`, the pixel of data 0 (the
 *  baseline) in the scope's box. The map of the scope is
 *  `px(d) = sigma·d + originPx`. A scope with no data 0 (an origin-less
 *  `none` scope has only differences; an ordinal one has no data
 *  coordinates) has a slope and no `originPx`: it places its content's box
 *  instead, which starts `startPx` from the scope's start edge, 0 but on a
 *  one-value axis under equal measure, whose content is centered in its box
 *  ({@link ScopeRegistry.equalizeMeasure}). */
export type ScopeSolution =
  | { sigma: number; originPx: number }
  | { sigma: number; originPx: undefined; startPx: number };

/** What {@link ScopeRegistry.fit} lays a claim out in: the scope it
 *  solved, if any, and the box it laid it in, in pixels. */
export type Fitted = { scope: ScopeSolution | undefined; box: number };

/** The slot a scope root's claim is fit to on one axis ({@link
 *  ScopeRegistry.fit}): its length, whether that is a limit (a render size,
 *  a node's own size, a coord's budget not in pixels) or room that grows to hold the
 *  claim (the default canvas), and the unit the slot and the claim are in:
 *  pixels, or inside a coordinate space the unit of its axis
 *  (`GoFishNode.measuredIn`). */
export type Slot = { px: number; limit: boolean; unit: HasUnit };

/** The frame a solved scope places its content in, `px(d) = sigma·d +
 *  originPx`, or undefined for an unsolved scope or one with no origin (only
 *  differences). */
export const scopeFrame = (
  scope: ScopeSolution | undefined
): AxisMap | undefined =>
  scope?.originPx === undefined
    ? undefined
    : { sigma: scope.sigma, originPx: scope.originPx };

/** The frame a node with type `space` places its children in, given the
 *  scale it was handed (its parent's frame's map, and its σ). A pinned node
 *  shares its parent's frame. A free node, or a pinned one its parent nests
 *  at a datum (handed σ but no map), has a frame of its own whose 0 is its
 *  origin, `{σ, 0}`: its parent places that origin. A node with no data 0
 *  has no frame. */
export const frameOf = (
  space: UnderlyingSpace | undefined,
  handed: { sigma?: number; map?: AxisMap }
): AxisMap | undefined => {
  if (originIs(space, "pinned") && handed.map !== undefined) return handed.map;
  if (!originIs(space, "free") && !originIs(space, "pinned")) return undefined;
  const sigma = handed.map?.sigma ?? handed.sigma;
  return sigma === undefined ? undefined : { sigma, originPx: 0 };
};

/** Where a child sits in its parent on one axis: its `anchor`, its
 *  baseline or its box's start edge (`min`), at the pixel `px`. */
export type Seat = { px: number; anchor: "baseline" | "min" };

/** The one seating rule: where a child with type `child` sits in its
 *  parent's `scope` on one axis (`seat`), and the map it is handed
 *  (`childMap`, its own frame, {@link frameOf}). The scope is one the parent
 *  solved, or the frame it inherited (an {@link AxisMap} is a scope with a
 *  data 0), or undefined when it has neither.
 *
 *  Where the scope has a data 0 (its `originPx`), its map is the frame its
 *  children sit in. A pinned child shares the frame: its baseline sits at 0
 *  and it places its data through the frame's map. A free child's position
 *  is set by its parent: its baseline sits at the frame's `originPx`, the
 *  pixel of data 0, and its own frame has that baseline at 0. A child with
 *  no data 0 sits at 0 and has no frame. A parent with no scope seats a
 *  child's baseline at 0, its own origin, which its parent places.
 *
 *  A solved scope with no data 0 (a spread of magnitudes) has no frame to
 *  seat its content in: the content's box sits at the scope's `startPx`, its
 *  start edge where the content fills the box, as the render root places its
 *  box (`placeRoot` in gofish.tsx). So a sized node starts at its start edge
 *  on every axis.
 *
 *  TODO(#1051): data 0 is the additive identity of the measure's algebraic
 *  structure (an ordered additive group's 0). Sums are checked now: a unit
 *  without `CanSum` (dates, temperatures) cannot be summed or stacked
 *  (#1197, `checkSummable` in measure.ts). What is left is the zero itself
 *  (`HasZero`): every measure is still seated as if it had one, so a bar of
 *  a single date or temperature (`.mean()`, which sums nothing) still hangs
 *  from 0 instead of being rejected. */
export const seatInScope = (
  scope: ScopeSolution | undefined,
  child: UnderlyingSpace | undefined
): { seat: Seat; childMap: AxisMap | undefined } => {
  if (scope !== undefined && scope.originPx === undefined)
    return { seat: { px: scope.startPx, anchor: "min" }, childMap: undefined };
  const frame = scope as AxisMap | undefined;
  return {
    seat: {
      px: originIs(child, "free") ? (frame?.originPx ?? 0) : 0,
      anchor: "baseline",
    },
    childMap: frameOf(child, { map: frame }),
  };
};

/** The pixel of data 0 for content seated in `scope` (`seatInScope`): where
 *  it seats the content's baseline, the seat plus where the map it hands the
 *  content puts data 0 (a pinned content shares the frame, whose data 0 is
 *  its `originPx`; a free content's own frame has it at its baseline); where
 *  it seats the content's box start, `descentPx` past the seat. */
export const seatOrigin = (
  scope: ScopeSolution | undefined,
  child: UnderlyingSpace | undefined,
  descentPx: number
): number => {
  const { seat, childMap } = seatInScope(scope, child);
  return seat.anchor === "baseline"
    ? seat.px + (childMap?.originPx ?? 0)
    : seat.px + descentPx;
};

/** A seat in pixels from the start edge of the band that holds the child,
 *  for a seat read in `direction` relative to that band: `1` where the seat
 *  is in the band's own axis order, `-1` where it is in the other (a root
 *  whose y grows upward on the canvas, or a child whose y grows upward that
 *  no scope seats inside a layer that reads top-down, whose axis starts at
 *  its band's bottom). One rule for the render root (`placeRoot` in
 *  gofish.tsx) and a layer's children (`seatOf` in layer.tsx). */
export const seatInBand = (
  seat: Seat,
  band: number,
  direction: AxisDirection
): Seat => ({
  px: fromFrameStart(seat.px, band, direction),
  anchor: seat.anchor,
});

/** The pixel of data 0 in a box whose claim starts `offset` px above its low
 *  edge: a claim is measured from data 0, so data 0 sits `claim.descent(σ)`
 *  above that. */
const originPxAt = (claim: Extent, sigma: number, offset = 0): number =>
  offset + Pwl.at(claim.descent, sigma);

/** One axis of a scope root that {@link ScopeRegistry.equalizeMeasure}
 *  equalizes (#582): the scope's type and size claim, its box, the σ it
 *  solved there (the quantity the two axes must agree on when they share a
 *  measure). */
export type EqualMeasureAxis = {
  space: UnderlyingSpace | undefined;
  /** The tied unit the axis maps alone (`KeyedDomains.tiedUnitOf`). */
  tiedUnit?: () => string | undefined;
  claim: Extent;
  box: number;
  sigma: number;
};

/** An axis {@link ScopeRegistry.equalizeMeasure} equalized: its solution
 *  at the shared σ, its claim, and its box at that σ. */
export type EqualizedAxis = {
  solution: ScopeSolution;
  claim: Extent;
  box: number;
};

/** Identity of the scope being solved — its root node label and the axis. */
export interface ScopeMeta {
  kind: ScopeKind;
  /** A stable label for the scope root (node key/type) for the dump. */
  rootKey: string;
  axis: 0 | 1;
  /**
   * Where the scope seats data 0: "claim" (the default) at the pixel its
   * claim puts it, `claim.descent(σ)` above the box's low edge, as the root
   * does; "start" at the box's low edge, whatever the claim, so data 0 is
   * the start of the budget (the angular axis of the polar family, whose
   * data 0 is its baseline angle; see `AxisTraits.HasCycle`).
   */
  dataZero?: "claim" | "start";
}

interface ScopeEntry extends ScopeMeta {
  allocated: number;
  /** The frame equation LHS, printed (`Pwl.print`), or a POSITION map's
   *  `[min,max]→[0,alloc]` shape. */
  frame: string;
  sigma: number | undefined;
  hasMap: boolean;
}

/** A scope a node with a literal size solved in the claim walk: the keyed
 *  domain it maps, the solution, the type and widened, niced claim it
 *  solved, and its box (the size it solved against). */
export type FixedSolve = {
  key: string | undefined;
  solution: ScopeSolution;
  claim: Extent;
  space: UnderlyingSpace | undefined;
  box: number;
};

/**
 * Whether x and y carry the same DECLARED unit of measure (#582), so one
 * data unit must be the same pixel length on both. Two unknown units that
 * unify through overlays are one domain, not a claim that a data unit is
 * the same length on x and y, so they do not count.
 */
export function sharesDeclaredMeasure(
  x: UnderlyingSpace | undefined,
  y: UnderlyingSpace | undefined
): boolean {
  return (
    spaceUnit(x)?.unit?.kind === "declared" && unitKeyOf(x) === unitKeyOf(y)
  );
}

/** Whether two axes are in one measure, so one σ sizes both: they carry one
 *  declared unit, or map one tied unit alone (#1087,
 *  `EqualMeasureAxis.tiedUnit`). */
export const inOneMeasure = (
  x: Pick<EqualMeasureAxis, "space" | "tiedUnit">,
  y: Pick<EqualMeasureAxis, "space" | "tiedUnit">
): boolean => {
  if (sharesDeclaredMeasure(x.space, y.space)) return true;
  const unit = x.tiedUnit?.();
  return unit !== undefined && unit === y.tiedUnit?.();
};

/** Whether the scope dump is on. Off (and near-zero-cost) in prod. */
const DUMP_SCOPES = envFlag("GOFISH_DUMP_SCOPES");

/**
 * The room a glyph placed at a point is fit to when its scope states no
 * `size` for its unit: its unit's largest glyph spans this many pixels.
 * It is the fallback for a glyph with nothing to fill, which no slot
 * sizes; a `scales` entry's `size` replaces it (#1324).
 */
const GLYPH_ROOM_PX = 30;

/** One glyph's room on one axis ({@link ScopeRegistry.fitGlyphs}): the
 *  point it is placed at, or the cell it is placed in, which is `span` data
 *  wide on `axis`, with `width` the width of the glyph's own domain. */
export type GlyphRoom =
  | { kind: "point" }
  | { kind: "cell"; axis: 0 | 1; span: number; width: number };

/** The bounds a glyph unit's rooms set on its σ ({@link
 *  ScopeRegistry.fitGlyphs}): the bound its points set (`Infinity`: none
 *  does), and, per axis, the smallest ratio of a cell to the glyph in it
 *  (`span / width`), so the cells there bound σ by the frame's σ times it
 *  (`Infinity`: no cell there bounds it, none or only glyphs 0 wide). */
type GlyphUnit = { pointSigma: number; cellFit: [number, number] };

/**
 * Per-render record of every σ-scope solved. Lives on the {@link RenderSession}
 * (one per render, so no cross-render leakage); a render lays its tree out
 * once.
 */
export class ScopeRegistry {
  private entries: ScopeEntry[] = [];
  /** What each node with a literal size solves on each axis in the claim
   *  walk ({@link solveFixed}): the box it lays out at, and the scope it
   *  solved, with the keyed domain it maps, where its content maps one. */
  private fixed = new Map<
    object,
    [
      { box: number; solve: FixedSolve | undefined }?,
      { box: number; solve: FixedSolve | undefined }?,
    ]
  >();
  /** The room each layer was laid out in, and the scopes it was laid out at
   *  (`solveLayerScales`). */
  private inLayout = new Map<
    object,
    {
      room: Size;
      solves: readonly [FixedSolve | undefined, FixedSolve | undefined];
    }
  >();
  /** Each glyph unit's bounds (`fitGlyphs`), by the unit's key in its
   *  scale scope. */
  private glyphs?: ReadonlyMap<string, GlyphUnit>;

  /** Build each glyph unit's bounds (#972) from every glyph's room, by
   *  the key of its unit in its scale scope (`GoFishNode.glyphRooms`),
   *  once, before the claim walk. `scaleOf` is what sizes the unit in that
   *  scope (`KeyedDomains.glyphScale`). A unit with a glyph at a point, or
   *  whose scope states a `size`, is bounded so that a glyph of the top
   *  of its domain is that size, else {@link GLYPH_ROOM_PX}, long. The top
   *  is its widest glyph, or, where the scope states the domain, a glyph
   *  of the stated top (`KeyedDomains.drawnTop`). See
   *  [glyph sizes](/internals/core/underlying-space#glyph-sizes-and-lengths-of-the-space). */
  fitGlyphs(
    rooms: Iterable<readonly [string, GlyphRoom]>,
    scaleOf: (unit: string) => GlyphScale
  ): void {
    const atPoint = new Set<string>();
    const glyphs = new Map<string, GlyphUnit>();
    for (const [unit, room] of rooms) {
      let g = glyphs.get(unit);
      if (g === undefined)
        glyphs.set(
          unit,
          (g = { pointSigma: Infinity, cellFit: [Infinity, Infinity] })
        );
      if (room.kind === "point") atPoint.add(unit);
      else if (!(room.span >= 0 && room.width >= 0))
        throw new Error(
          `[gofish:layout] a glyph of the unit "${unit}" is placed in a ` +
            `cell ${room.span} wide with a size ${room.width} wide: both ` +
            `must be finite and at least 0.`
        );
      else if (room.width > 0)
        g.cellFit[room.axis] = Math.min(
          g.cellFit[room.axis],
          room.span / room.width
        );
    }
    for (const [unit, g] of glyphs) {
      const { width, statedTop, size } = scaleOf(unit);
      if (!atPoint.has(unit) && size === undefined) continue;
      const top = statedTop ?? width;
      if (!(top >= 0))
        throw new Error(
          `[gofish:layout] the glyph unit "${unit}" has a domain ${top} ` +
            `wide: it must be finite and at least 0.`
        );
      if (top > 0) g.pointSigma = (size ?? GLYPH_ROOM_PX) / top;
    }
    this.glyphs = glyphs;
  }

  /** The σ of a glyph unit (#972): the smallest bound its rooms set, its
   *  cells' at `frame` (the σ of the frame placing it) and its points'. With
   *  no `frame` (the claim walk) only the points' bound. See
   *  [glyph sizes](/internals/core/underlying-space#glyph-sizes-and-lengths-of-the-space). TODO(#1324): one σ per frame axis. */
  glyphSigma(
    unit: string,
    frame?: readonly [number | undefined, number | undefined]
  ): number {
    const g = this.glyphs?.get(unit);
    if (g === undefined)
      throw new Error(
        `[gofish:layout] the glyph unit "${unit}" is sized before its ` +
          `glyphs' rooms were fit (fitGlyphs).`
      );
    let sigma = g.pointSigma;
    if (frame !== undefined)
      for (const axis of [0, 1] as const) {
        const fit = g.cellFit[axis];
        if (fit === Infinity) continue;
        const frameSigma = frame[axis];
        if (frameSigma === undefined)
          throw new Error(
            `[gofish:layout] the glyphs of the unit "${unit}" are placed in ` +
              `cells on ${axis === 0 ? "x" : "y"}, but the frame that places ` +
              `them has no scale there to turn a cell into pixels.`
          );
        sigma = Math.min(sigma, frameSigma * fit);
      }
    return sigma === Infinity ? 0 : sigma;
  }

  /**
   * Solve the scope of a node with a literal size on one axis (#1114): its
   * content's type and its claim's forms (`PlotForms`: what it draws and
   * its plot, widened to the keyed domain it maps and niced), with its size
   * as its plot (#1032). σ fits the plot to the size ({@link fit}), and the
   * node's box is the whole at that σ: the size and what the content's
   * dressing reaches past it (`reachPast`), with data 0 that far further
   * from the box's start. Where no σ solves (content that maps no domain),
   * the box is the whole where the plot fills the size ({@link fixedBox}). A literal size does not depend on σ, so
   * the claim walk solves it once, here, to compute the pixels the node
   * claims upward, and its layout reuses the solution ({@link fixedSolve}).
   * `key` names the keyed domain the node maps (`KeyedDomains.axisKey`), so
   * a render root with no size of its own can map that domain at the same σ
   * ({@link keyedSigma}). `stated` is a σ its scope's `scales` fixes
   * ({@link fit}).
   */
  solveFixed(
    node: GoFishNode,
    key: string | undefined,
    meta: ScopeMeta,
    space: UnderlyingSpace | undefined,
    forms: PlotForms | undefined,
    plot: number,
    stated?: number
  ): ScopeSolution | undefined {
    const slot = { px: plot, limit: true, unit: node.measuredIn(meta.axis) };
    const fitted =
      forms && this.fit(meta, node, space, forms.plot, slot, stated);
    const scope = fitted?.scope;
    // The σ the box is read at: the scope's, else the σ at which the plot
    // fills the size (`Pwl.fill`), 0 where none does, and where a slot of
    // no finite size gives none.
    const sigma =
      scope?.sigma ??
      (forms
        ? room(
            Pwl.fill(
              forms.plot.width,
              plot,
              roundingIn(slot),
              node.drawsInScale(meta.axis)
            ) ?? 0
          )
        : 0);
    const [start, end] = forms ? reachPast(forms, sigma) : [0, 0];
    // Its own size, whatever its content claims (`fit`), and what its
    // content's dressing reaches past it.
    const box = plot + start + end;
    const solution: ScopeSolution | undefined =
      scope === undefined
        ? undefined
        : scope.originPx === undefined
          ? scope
          : { sigma: scope.sigma, originPx: scope.originPx + start };
    let solves = this.fixed.get(node);
    if (solves === undefined) this.fixed.set(node, (solves = []));
    solves[meta.axis] = {
      box,
      solve: solution && {
        key,
        solution,
        claim: forms!.whole,
        space,
        box,
      },
    };
    return solution;
  }

  /**
   * Shared-measure scale equality (#582) at a node with a literal size on
   * both axes, by {@link equalizeMeasure}: the two scopes it solved in the
   * claim walk are equalized, and on the axis that did not bind, its box is
   * its content's at the shared σ, so its size is one it fits inside. Call
   * it after both axes'
   * {@link solveFixed}; a no-op unless both are in one declared unit, or map
   * one tied unit alone (`tiedUnit`, `KeyedDomains.tiedUnitOf`).
   */
  equalizeFixed(
    node: object,
    rootKey: string,
    tiedUnit?: (axis: 0 | 1) => string | undefined
  ): void {
    const solves = this.fixed.get(node);
    const equalized = this.equalizeSolves(
      rootKey,
      [solves?.[0]?.solve, solves?.[1]?.solve],
      tiedUnit
    );
    if (equalized === undefined) return;
    for (const axis of [0, 1] as const)
      solves![axis] = { box: equalized[axis].box, solve: equalized[axis] };
  }

  /**
   * {@link equalizeMeasure} over the two scopes a node solved, one per axis:
   * each solve with its solution, claim and box equalized, or undefined when
   * equal measure leaves them as they are.
   */
  equalizeSolves(
    rootKey: string,
    solves: [FixedSolve | undefined, FixedSolve | undefined],
    tiedUnit?: (axis: 0 | 1) => string | undefined
  ): [FixedSolve, FixedSolve] | undefined {
    const axisOf = (axis: 0 | 1): EqualMeasureAxis | undefined => {
      const s = solves[axis];
      return (
        s && {
          space: s.space,
          tiedUnit: tiedUnit && (() => tiedUnit(axis)),
          claim: s.claim,
          box: s.box,
          sigma: s.solution.sigma,
        }
      );
    };
    const equalized = this.equalizeMeasure(rootKey, [axisOf(0), axisOf(1)]);
    return (
      equalized && [
        { ...solves[0]!, ...equalized[0] },
        { ...solves[1]!, ...equalized[1] },
      ]
    );
  }

  /** The scope a node with a literal size solved on `axis` in the claim walk
   *  ({@link solveFixed}), or undefined when it solved none. */
  fixedSolve(node: object, axis: 0 | 1): FixedSolve | undefined {
    return this.fixed.get(node)?.[axis]?.solve;
  }

  /** Record the room `node` is laid out in and the scopes it is laid out at
   *  (`solveLayerScales`). */
  laidOut(
    node: object,
    room: Size,
    solves: readonly [FixedSolve | undefined, FixedSolve | undefined]
  ): void {
    this.inLayout.set(node, { room, solves });
  }

  /** The room a layer was laid out in on `axis`. What it holds may run past
   *  it. */
  roomOf(node: object, axis: 0 | 1): number | undefined {
    return this.inLayout.get(node)?.room[axis];
  }

  /** The scope a laid-out node solved for its content on `axis`, in the claim
   *  walk or in layout, or undefined when it solved none. */
  solveOf(node: object, axis: 0 | 1): FixedSolve | undefined {
    return this.fixedSolve(node, axis) ?? this.inLayout.get(node)?.solves[axis];
  }

  /** The box a node with a literal size lays out at on `axis`: its size and
   *  what its content's dressing reaches past it ({@link solveFixed}), the
   *  pixels it claims. Undefined where it was not solved there. */
  fixedBox(node: object, axis: 0 | 1): number | undefined {
    return this.fixed.get(node)?.[axis]?.box;
  }

  /** The σ the nodes with a literal size solve the keyed domain `key` at on
   *  `axis`: undefined when none solves it, or when they solve it at
   *  different σs (an over-constrained layout). */
  keyedSigma(key: string, axis: 0 | 1): number | undefined {
    let sigma: number | undefined;
    for (const solves of this.fixed.values()) {
      const s = solves[axis]?.solve;
      if (s === undefined || s.key !== key) continue;
      const next = s.solution.sigma;
      if (sigma === undefined) sigma = next;
      else if (Math.abs(next - sigma) > 1e-9 * Math.abs(sigma))
        return undefined;
    }
    return sigma;
  }

  /**
   * Fit a scope root's claim to its slot on one axis: the one solve of every
   * sized site (the render root, a node with a size of its own, a coord
   * boundary). A claim with no σ in it maps no domain (`mapsDomain`), so it
   * is not solved. Any other claim solves `claim.width(σ) = allocated`
   * ({@link solveScope}). When no σ ≥ 0 does, the rest of the one rule for
   * a claim in its slot (`Pwl.fill`) picks σ: where the claim's fixed parts
   * fill the slot up to rounding, the largest that keeps the claim as long as
   * they are, else, where they need more than
   * the slot, the σ at which the part of the claim that grows with σ,
   * alone, fills the slot (`Pwl.rising`), as if the fixed parts took no
   * room, or 0 where nothing drawn grows with it
   * (`GoFishNode.drawsInScale`), and the layout warns once, at `node` (`fixedOverflow`). A claim
   * with no σ in it that is larger than its slot warns the same way, and
   * gets no scope.
   *
   * `node` is the node whose slot `slot` is (for a node with a size of its
   * own, `claim` is its content's). Only a slot that is a limit warns: the
   * render's size, a node's own size, a coord's budget in
   * another unit. The default canvas of a render with no size on the axis
   * grows to hold its claim (#1179). Either way the box the claim is laid out in holds
   * it: the slot, or the claim at its σ where that is longer, and a claim
   * with no scope (only pixels) is its own box. So a render root whose
   * claim overflows the render's size is its claim, which sits at the
   * canvas's top-left and draws past its far edges. A node with a size of
   * its own is that size whatever its content claims, so it reads its slot,
   * not this box.
   *
   * A σ the scope's `scales` fixes (`stated`, an entry's `size`:
   * `KeyedDomains.statedSigma`) is not solved: the claim's data lengths are
   * pixels at it, so the claim is a claim of only pixels, laid out and
   * warned about as one.
   */
  fit(
    meta: ScopeMeta,
    node: GoFishNode,
    space: UnderlyingSpace | undefined,
    claim: Extent | undefined,
    slot: Slot,
    stated?: number
  ): Fitted | undefined {
    if (claim === undefined) return undefined;
    const { px, limit } = slot;
    const rounding = roundingIn(slot);
    const maps = mapsDomain(space, claim);
    if (maps && stated !== undefined) {
      const scope = this.scopeAt(meta, space, claim, stated);
      const at = Pwl.at(claim.width, stated);
      if (limit)
        warnLayout(
          node,
          fixedOverflow(node, meta.axis, Extent(Pwl.constant(at)), slot)
        );
      return { scope, box: Pwl.overflows(at, px, rounding) ? at : px };
    }
    let scope = maps ? this.solveScope(meta, space, claim, px) : undefined;
    if (scope === undefined) {
      if (limit) warnLayout(node, fixedOverflow(node, meta.axis, claim, slot));
      // No σ solves the claim in the slot: the rest of the one rule
      // (`Pwl.fill`, whose first step `solveScope` just took). Its solve
      // runs again only here, where it failed.
      const sigma = maps
        ? Pwl.fill(claim.width, px, rounding, node.drawsInScale(meta.axis))
        : undefined;
      if (sigma !== undefined) scope = this.scopeAt(meta, space, claim, sigma);
    }
    // The box holds the claim: the slot, or the claim at its σ where that
    // is longer; a claim with no scope is only pixels, its own box.
    const grown =
      scope === undefined ? undefined : Pwl.at(claim.width, scope.sigma);
    const box =
      grown !== undefined
        ? Pwl.overflows(grown, px, rounding)
          ? grown
          : px
        : Pwl.isConstant(claim.width)
          ? Pwl.at(claim.width, 0)
          : px;
    return { scope, box };
  }

  /**
   * Solve a scope root on one axis from its type and size claim. Every
   * continuous scope solves the same frame equation, `claim.width(σ) =
   * allocated`, so any pixel overhead the claim carries (spacing, padding)
   * takes its pixels and the data part gets the rest. A scope whose type has
   * an origin also fixes `originPx`, the pixel of data 0: a claim is
   * measured from data 0, so `originPx = claim.descent(σ)` above the box's
   * low edge, or the low edge itself for a scope that seats data 0 at its
   * start (`meta.dataZero`). For a pinned claim with no overhead that is `−σ·min`, the
   * domain's low edge at 0. A scope whose type has no data coordinates
   * (a spread of magnitudes is ordinal) still solves σ from its claim, with no
   * `originPx`.
   *
   * A one-value domain (`isOneValue`: a one-point chart, a constant `datum`)
   * has no width for σ to scale, so no σ fits its claim to the box. Its value
   * maps to the middle of the box, as d3 and Vega-Lite map a zero-width
   * linear domain to the middle of the range: σ is 0 and the claim (only
   * pixels) is centered in the box. Whether the claim's width depends on σ
   * is decided where it is summed: σ parts that cancel to within rounding are
   * 0 (`Pwl.cancel`), so float noise in a one-value domain's claim does not
   * solve a σ near 1e16. Returns undefined when there is no claim or no σ ≥ 0
   * fits it for any other reason (a claim that is only pixels over a wider
   * type, or pixels that alone are larger than the box).
   */
  solveScope(
    meta: ScopeMeta,
    space: UnderlyingSpace | undefined,
    claim: Extent | undefined,
    allocated: number
  ): ScopeSolution | undefined {
    if (space === undefined || claim === undefined) return undefined;
    const solved = Pwl.solve(claim.width, allocated);
    const oneValue = solved === undefined && isOneValue(space);
    const sigma = oneValue ? 0 : solved;
    if (DUMP_SCOPES)
      this.entries.push({
        ...meta,
        allocated,
        frame: `${isCONTINUOUS(space) ? `${space.origin}[${space.dataInterval.min},${space.dataInterval.max}]` : space.kind} ${Pwl.print(claim.width)}${meta.dataZero === "start" ? " (0 at start)" : ""}`,
        sigma,
        hasMap: hasOrigin(space),
      });
    if (sigma === undefined) return undefined;
    // Centering slack: 0 when σ fits the claim to the box.
    const offset = oneValue ? (allocated - Pwl.at(claim.width, 0)) / 2 : 0;
    if (!hasOrigin(space)) return { sigma, originPx: undefined, startPx: 0 };
    return {
      sigma,
      originPx:
        meta.dataZero === "start" ? 0 : originPxAt(claim, sigma, offset),
    };
  }

  /**
   * A scope root on one axis at a σ solved elsewhere: a render root with no
   * size of its own maps its keyed domain at the σ the nodes with a literal
   * size solve it at ({@link keyedSigma}), and a scope whose claim overflows
   * its slot takes the σ {@link fit} falls back to. Its `originPx` follows
   * from its claim at that σ, as in {@link solveScope}, and its box is that
   * claim.
   */
  scopeAt(
    meta: ScopeMeta,
    space: UnderlyingSpace | undefined,
    claim: Extent | undefined,
    sigma: number
  ): ScopeSolution | undefined {
    if (space === undefined || claim === undefined) return undefined;
    if (DUMP_SCOPES)
      this.entries.push({
        ...meta,
        allocated: Pwl.at(claim.width, sigma),
        frame: `at(σ=${sigma}) ${Pwl.print(claim.width)}`,
        sigma,
        hasMap: hasOrigin(space),
      });
    return hasOrigin(space)
      ? { sigma, originPx: originPxAt(claim, sigma) }
      : { sigma, originPx: undefined, startPx: 0 };
  }

  /**
   * Equal measure (#582), the one post-solve σ adjustment, for every scope
   * root that solves both axes: the render root, a node with a literal
   * size on both ({@link equalizeFixed}), and a node that solves both in
   * layout (`solveLayerScales`). When x and y carry the SAME
   * declared unit of measure, "1 unit on x" and "1 unit on y" are the same
   * quantity, so their data→pixel scales must be EQUAL — a circle stays
   * circular. Both axes take ONE shared σ, the binding (smaller) one.
   *
   * At the shared σ the content of the axis that did not bind no longer
   * fills its box, so its box is its content's at that σ: a stated size is
   * one the content fits inside, and keeps no room it does not use.
   *
   * Only an axis with a data width binds. A one-value axis (a one-point
   * chart, every mark at one `datum`) has no width for σ to scale: it takes
   * the other axis's σ, so data-sized marks on it keep that scale, and it
   * keeps its box, its value at the middle of it, as {@link solveScope}
   * maps it: its claim takes half the leftover pixels on each side.
   * When both axes are one value, nothing binds and neither changes.
   *
   * It lives on the registry, so every slope a render produces is
   * registry-sourced, and `GOFISH_DUMP_SCOPES` records the FINAL σ (a
   * `recenter` entry per axis). Returns the equalized axes; a no-op
   * (undefined) unless both axes are given and are in one declared unit, or
   * map one tied unit alone (`EqualMeasureAxis.tiedUnit`).
   */
  equalizeMeasure(
    rootKey: string,
    axes: [EqualMeasureAxis | undefined, EqualMeasureAxis | undefined]
  ): [EqualizedAxis, EqualizedAxis] | undefined {
    const [ax, ay] = axes;
    if (ax === undefined || ay === undefined || !inOneMeasure(ax, ay))
      return undefined;
    // Only an axis with a data width binds: a one-value axis (`isOneValue`)
    // has no width for σ to scale, so any σ fits it.
    const binding = [ax, ay].filter((a) => !isOneValue(a.space));
    if (binding.length === 0) return undefined;
    const shared = Math.min(...binding.map((a) => a.sigma)); // binding axis wins
    const equalize = (info: EqualMeasureAxis, axis: 0 | 1): EqualizedAxis => {
      const { claim, box, space } = info;
      const content = Pwl.at(claim.width, shared);
      if (DUMP_SCOPES)
        this.entries.push({
          kind: "recenter",
          rootKey,
          axis,
          allocated: box,
          frame: `equal(σ=${shared}) content=${content}px`,
          sigma: shared,
          hasMap: space !== undefined && hasOrigin(space),
        });
      // A one-value axis keeps its box, its value at the middle of it, so
      // its claim takes half the leftover on each side; any other axis's
      // box is its content's.
      const half = isOneValue(space) ? Math.max(0, box - content) / 2 : 0;
      const filled =
        half === 0
          ? claim
          : Extent(
              Pwl.addConstant(claim.ascent, half),
              Pwl.addConstant(claim.descent, half)
            );
      return {
        claim: filled,
        box: Math.min(box, content + 2 * half),
        // The content sits after `half` by its seat (`seatInScope`): its
        // data 0 at the claim's descent where the scope has one, else its
        // box.
        solution: hasOrigin(space)
          ? { sigma: shared, originPx: originPxAt(filled, shared) }
          : { sigma: shared, originPx: undefined, startPx: half },
      };
    };
    return [equalize(ax, 0), equalize(ay, 1)];
  }

  /** Print one line per scope: root kind/key, axis, allocated px, the frame
   *  equation, the solved σ, and whether an anchored map is present. */
  dump(): void {
    if (!DUMP_SCOPES || this.entries.length === 0) return;
    for (const e of this.entries) {
      console.log(
        `[scope] ${e.kind} key=${e.rootKey} axis=${e.axis === 0 ? "x" : "y"} ` +
          `alloc=${e.allocated}px  ${e.frame} = ${e.allocated}  ` +
          `σ=${e.sigma ?? "—"} map=${e.hasMap ? "yes" : "no"}`
      );
    }
  }
}

/**
 * The render's scope registry: the one on the session (created on first use so
 * the whole render shares it), or a throwaway when there is no session (a
 * standalone `layout()` call). Every σ-scope derivation goes through the
 * returned registry.
 */
export function getScopeRegistry(
  session: RenderSession | undefined
): ScopeRegistry {
  if (!session) return new ScopeRegistry();
  return (session.scopes ??= new ScopeRegistry());
}
