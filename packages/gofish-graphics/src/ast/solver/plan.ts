// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Overview — /internals/layout/passes
// </gofish-wiki>

// A layer's plan (#1176): one solve in values in σ over every child, by its
// box, with the solver's own fallbacks for whatever no constraint pins. The
// envelopes of the children where the solve places them are the layer's
// claim, its box and its plot. A node deep inside a layer lands where the
// plans of the layers between compose (`planPlacement`).

import { GoFishNode } from "../_node";
import { hasOrigin } from "../underlyingSpace";
import type { GoFishAST } from "../_ast";
import { Extent, padExtent, scaleExtent, shiftExtent } from "../extent";
import type { Size } from "../dims";
import * as Pwl from "./pwl";
import { values } from "./arith";
import {
  placeByClaims,
  type InFrame,
  type ClaimChild,
  type ClaimPlacement,
  type Placement,
} from "../constraints/claimPlacement";
import { type ConstraintSpec } from "../constraints";
import { closesTurn, distributeOn } from "../layoutWarnings";
import { type ResolvedOperands } from "../constraints/shared";

/** The room `node` takes on `axis` past its last band, where it spaces its
 *  children around a full turn ({@link closesTurn}), else 0: one gap, or
 *  what is left of `n` steps of a pitch past its `box`. The placement chain
 *  still has n - 1 gaps. */
const closingGap = (
  node: GoFishNode,
  axis: 0 | 1,
  box: Pwl.Value
): Pwl.Value => {
  const chain = distributeOn(node, axis);
  if (chain === undefined || !closesTurn(node, chain, axis)) return Pwl.ZERO;
  const gap = node.gapOf(chain, axis);
  if (chain.spacing.kind === "box") return gap;
  // A fixed pitch states the distance and leaves the rest of the turn to the
  // last band. A pitch that is a share of the turn has the seam's in it.
  if (Pwl.isConstant(gap)) return Pwl.ZERO;
  const turn = Pwl.scale(chain.children.length, gap);
  return Pwl.envelope([Pwl.add(turn, Pwl.negate(box)), Pwl.ZERO]);
};

/** What a child is to its parent's plan on one axis, about its data 0, in
 *  the parent's axis order. */
export type ChildForms = {
  /** Its box: what anchors read, and what layout lays out (no outline). */
  box: Extent;
  /** Its plot: what a chain lays it by (its box less dressing and chrome). */
  plot: Extent | undefined;
  /** Its box without its dressing, where that is not its box (undefined:
   *  it is its box): what chrome is laid beside. Inner chrome is part of
   *  it, and a chart's box is all of it. */
  bare?: Extent;
  /** All it draws: its box widened by the outlines and dressing at its
   *  ends. This is what takes room. */
  whole: Extent;
  /** Where its own data 0 sits from the origin these forms are about (a
   *  layer with a literal start puts its box start there, so its data 0
   *  is past its box's descent from it); 0 for most. */
  zero: Pwl.Value;
};

/** `forms` with each of its extents mapped by `f` (a reflection, a
 *  widening, a scale), its data 0 kept. */
export const mapForms = (
  forms: ChildForms,
  f: (e: Extent) => Extent
): ChildForms => ({
  whole: f(forms.whole),
  box: f(forms.box),
  plot: forms.plot && f(forms.plot),
  bare: forms.bare && f(forms.bare),
  zero: forms.zero,
});

/** A layer's plan on one axis. */
export type LayerPlan = {
  placement: ClaimPlacement;
  /** Each child's forms (undefined for a child with no claim). */
  forms: (ChildForms | undefined)[];
  /** The envelopes of the placed children: the layer's own forms, about
   *  its data 0. `whole` is its claim. Undefined when no child takes room
   *  (they all fill the room the layer is given). */
  summary: ChildForms | undefined;
  /** All its plot's children draw (each one's `whole`, not its plot): the
   *  room this layer gives them is its own room less how far what is not
   *  its plot reaches past this (#1257). Undefined with no plot child. */
  plotWhole: Extent | undefined;
};

/** `c`'s plan on `axis`, when it is a layer whose plan is in its parent's
 *  σ there: no scope and no glyph (`GoFishNode.inOwnSigma`, #972), whose
 *  claim is what it claims in its parent's. */
const planOf = (c: GoFishAST, axis: 0 | 1): LayerPlan | undefined =>
  c instanceof GoFishNode && c.claimWalk !== undefined && !c.inOwnSigma(axis)
    ? c.claimWalk.plan(axis)
    : undefined;

const { sub } = values;

/** `e` read in a frame whose y runs the other way: reflected about data 0. */
const reflectedExtent = (e: Extent): Extent => Extent(e.descent, e.ascent);

/** The placement of a box `[lo, hi]` whose data 0 is at `zero`. */
const placementOf = (
  lo: Pwl.Value,
  hi: Pwl.Value,
  zero: Pwl.Value
): Placement => ({ lo, hi, extent: Extent(sub(hi, zero), sub(zero, lo)) });

/** Where a layer's data 0 sits from the origin its claim is about: past
 *  its box's descent from its literal start, which places its box start
 *  (`translate` in its layout); 0 when its parent places it. */
const zeroOf = (c: GoFishNode, rec: ChildForms, axis: 0 | 1): Pwl.Value => {
  const start = c.claimWalk?.literalStart(axis);
  return start === undefined
    ? Pwl.ZERO
    : Pwl.addConstant(rec.box.descent, start);
};

const boxes = new WeakMap<
  GoFishAST,
  { claim: Size<Extent | undefined>; box: Size<Extent | undefined> }
>();

/**
 * `c`'s box claim: the claim it would make if nothing in it drew an
 * outline. A layer's is its plan's box; a node with a size of its own, or
 * a leaf, has its claim less its own outline; and any other node composes
 * its children's boxes by its own claim rule (`composeExtent`), as it
 * composes their claims (a `position` moves its child's, a mask keeps its
 * first child's).
 */
const boxOf = (c: GoFishAST): Size<Extent | undefined> => {
  const claim = c.resolveExtent();
  if (!(c instanceof GoFishNode)) return claim;
  const memo = boxes.get(c);
  if (memo?.claim === claim) return memo.box;
  const o = c.claimedOverhang;
  const bare = (e: Extent | undefined) =>
    e === undefined || o === 0 ? e : padExtent(e, -o);
  let box: Size<Extent | undefined>;
  if (c.claimWalk !== undefined)
    box = ([0, 1] as const).map((axis) => {
      const rec = planOf(c, axis)?.summary;
      return rec === undefined
        ? bare(claim[axis])
        : shiftExtent(rec.box, zeroOf(c, rec, axis));
    }) as Size<Extent | undefined>;
  else if (c.children.length === 0) box = [bare(claim[0]), bare(claim[1])];
  else box = c.composeExtent(c.children.map(boxOf));
  boxes.set(c, { claim, box });
  return box;
};

/** The box claim of one row of a mark that holds several ({@link boxOf}): the
 *  row's claim less the mark's outline. */
const rowBoxOf = (c: GoFishNode, row: number): Size<Extent | undefined> => {
  const o = c.claimedOverhang;
  return c
    .resolveExtent(row)
    .map((e) => (e === undefined || o === 0 ? e : padExtent(e, -o))) as Size<
    Extent | undefined
  >;
};

/** `e` grown by what `to` reaches past `from` at each end. */
const reaching = (e: Extent, from: Extent, to: Extent): Extent =>
  Extent(
    Pwl.add(e.ascent, sub(to.ascent, from.ascent)),
    Pwl.add(e.descent, sub(to.descent, from.descent))
  );

/**
 * Whether `c` places itself on `axis` as it is laid out, at a position of
 * its own: a layer's literal start, a shape's start or center, a pixel or
 * a datum (`positionOf` in its layout), or a node its own layout places
 * from the refs it reads (`GoFishNode.placedByLayout`). Layout pins it
 * where it put itself, so the plan takes it there (`at:`). A child its own
 * data places (a `region` in its cell) is the other kind of child the plan
 * leaves where it is (`placedByOwnData`, `ClaimChild.dataPositioned`).
 */
const placesItself = (c: GoFishAST, axis: 0 | 1): boolean => {
  if (!(c instanceof GoFishNode)) return false;
  if (c.placedByLayout?.[axis] === true) return true;
  if (c.claimWalk !== undefined)
    return c.claimWalk.literalStart(axis) !== undefined;
  const d = (c.args?.dims as { min?: unknown; center?: unknown }[])?.[axis];
  return d?.min !== undefined || d?.center !== undefined;
};

/**
 * A child's forms in `parent`'s plan on `axis`, from `whole`, the claim the
 * parent composes it by. A layer child reads its own plan's forms (as step
 * 3d makes its claim its plan's summary), moved by its literal start; a
 * child with a size of its own claims that size, all of it box, and its
 * plot is its own (its content's, inside its chrome). Any other node's box
 * is its claim less its outline, and its plot its plot claim. A child that
 * reads y the other way is read reflected about its data 0, as layout seats
 * it (its baseline at the bottom of its band).
 */
const formsOf = (
  parent: GoFishNode,
  c: GoFishAST,
  whole: Extent,
  axis: 0 | 1
): ChildForms => {
  let forms: ChildForms;
  const rec = planOf(c, axis)?.summary;
  if (c instanceof GoFishNode && rec !== undefined) {
    const zero = zeroOf(c, rec, axis);
    const recWhole = shiftExtent(padExtent(rec.whole, c.claimedOverhang), zero);
    // A nest that derives the child pads its claim: read its forms off
    // that claim instead.
    const w = whole !== c.resolveExtent()[axis] ? whole : recWhole;
    const box = reaching(w, recWhole, shiftExtent(rec.box, zero));
    const placedWhole = c.plotIsBox(axis);
    forms = {
      whole: w,
      box,
      plot: placedWhole
        ? box
        : rec.plot && reaching(w, recWhole, shiftExtent(rec.plot, zero)),
      bare:
        placedWhole || rec.bare === undefined
          ? undefined
          : reaching(w, recWhole, shiftExtent(rec.bare, zero)),
      zero,
    };
  } else {
    // What the claim reaches past the box, kept past a nest's padding.
    const claim = c.resolveExtent()[axis];
    const b = boxOf(c)[axis];
    const box =
      claim === undefined || b === undefined
        ? whole
        : reaching(whole, claim, b);
    const own =
      c instanceof GoFishNode && c.claimWalk?.ownSize(axis) !== undefined;
    const plot =
      c instanceof GoFishNode && !own ? c.resolvePlotExtent()[axis] : undefined;
    forms = {
      whole,
      box,
      plot: plot === undefined || plot === claim ? box : plot,
      // A node with a size of its own has its box less what its dressing
      // reaches past it (`GoFishNode.resolveBareExtent`); any other node
      // that is no layer is all box.
      bare: c instanceof GoFishNode ? c.resolveBareExtent(axis) : undefined,
      zero: Pwl.ZERO,
    };
  }
  if (flips(parent, c, axis))
    forms = {
      ...mapForms(forms, reflectedExtent),
      zero: Pwl.negate(forms.zero),
    };
  return forms;
};

/**
 * The forms of `c` where a stack lays it (`ClaimChild.stackPlace`): its box
 * is the box it draws there, all of it plot, and its claim reaches past it
 * by its outline, as a leaf's does. Read reflected where it reads y the
 * other way, as {@link formsOf} reads it.
 */
const placedForms = (
  parent: GoFishNode,
  c: GoFishAST,
  box: Extent,
  axis: 0 | 1
): ChildForms => {
  const o = c instanceof GoFishNode ? c.claimedOverhang : 0;
  const forms: ChildForms = {
    whole: o === 0 ? box : padExtent(box, o),
    box,
    plot: box,
    zero: Pwl.ZERO,
  };
  return flips(parent, c, axis)
    ? { ...mapForms(forms, reflectedExtent), zero: Pwl.ZERO }
    : forms;
};

/**
 * `c`'s plot claim in `parent`'s axis order, on both axes (`formsOf`): read
 * reflected where it reads y the other way. A `nest` pads it before the
 * plan is built.
 */
export const plotIn = (
  parent: GoFishNode,
  c: GoFishAST
): Size<Extent | undefined> =>
  ([0, 1] as const).map((axis) => {
    const whole = c.resolveExtent()[axis];
    return whole === undefined
      ? undefined
      : formsOf(parent, c, whole, axis).plot;
  }) as Size<Extent | undefined>;

/**
 * A layer's plan on `axis`: one solve in values in σ over every child, by
 * its box, with a chain laying its parts by their plots; and its forms, the
 * envelopes of its children's where the solve places them. The summary
 * (`whole`) is the envelope of what the children draw, so an outline takes
 * room only where it reaches the ends of the hull (Q3); the box is the
 * envelope of their boxes, which is what layout lays out.
 *
 * `children` is what the claim walk knows of each child, with its claim as
 * its extent (`claimChildren` in `layer`). `nested` is where an operand
 * nested in a child lands in that child's own frame
 * (`planPlacementInChild`). `ring` says the layer is a ring of chrome, whose
 * children past the first are chrome.
 */
export function buildPlan(
  node: GoFishNode,
  axis: 0 | 1,
  children: ClaimChild[],
  constraints: readonly ConstraintSpec[],
  { operands, keyOf }: ResolvedOperands,
  nested: (key: string) => Placement | undefined,
  ring: boolean,
  scale: number
): LayerPlan {
  // A child placed where its refs land is placed by what it draws: its
  // forms are where it is placed, all of them box.
  const forms = children.map((c, i): ChildForms | undefined =>
    c.stackPlace !== undefined
      ? placedForms(node, node.children[i], c.stackPlace, axis)
      : c.extent !== undefined
        ? formsOf(node, node.children[i], c.extent, axis)
        : c.fromRefs && c.placed !== undefined
          ? {
              whole: c.placed.extent,
              box: c.placed.extent,
              plot: c.placed.extent,
              zero: Pwl.ZERO,
            }
          : undefined
  );
  // Each `in` target's frame in this layer's plan on `axis`, by its uid.
  const frames = new Map<string, InFrame | undefined>();
  const placement = placeByClaims(
    axis,
    children.map((c, i) => {
      const f = forms[i];
      return {
        ...c,
        extent: f?.box,
        plot: f === undefined || f.plot === f.box ? undefined : f.plot,
        bare: f?.bare,
        placesItself: placesItself(node.children[i], axis),
        chrome: ring && i > 0,
      };
    }),
    constraints,
    operands,
    keyOf,
    // Into this layer's reading of the container: moved by its data 0 there
    // and reflected where its y runs the other way, as `formsOf` reads it.
    (key) => {
      const op = operands.get(key);
      const f = op && forms[op.child];
      const p = f && nested(key);
      if (op === undefined || f === undefined || p === undefined)
        return undefined;
      const sign = flips(node, node.children[op.child], axis) ? -1 : 1;
      const [lo, hi, zero] = moved(
        { at: f.zero, sign },
        p.lo,
        p.hi,
        sub(p.hi, p.extent.ascent)
      );
      return placementOf(lo, hi, zero);
    },
    (c, a) => node.gapOf(c, a),
    hasOrigin(node._underlyingSpace?.[axis]),
    // Read once per target: every tick of a ring reads its plot's frame.
    (c) => {
      const target = inTarget(c, node);
      if (target === undefined) return undefined;
      if (!frames.has(target.uid))
        frames.set(target.uid, frameIn(target, node, axis));
      return frames.get(target.uid);
    }
  );
  const box: [Pwl.Value[], Pwl.Value[]] = [[], []];
  const whole: [Pwl.Value[], Pwl.Value[]] = [[], []];
  const plot: [Pwl.Value[], Pwl.Value[]] = [[], []];
  // The box without the dressing, enveloped only where it is not the box:
  // a child is dressing or ink, or has a box without its dressing of its
  // own.
  const bare: [Pwl.Value[], Pwl.Value[]] | undefined = [
    ...placement.boxes().keys(),
  ].some(
    (i) =>
      placement.dressing.has(i) ||
      placement.ink.has(i) ||
      forms[i]?.bare !== undefined
  )
    ? [[], []]
    : undefined;
  const plotWhole: [Pwl.Value[], Pwl.Value[]] = [[], []];
  // Whether a child is left out of the plot: else the plot's whole is the
  // whole, which is not enveloped twice.
  let skipped = false;
  for (const [i, b] of placement.boxes()) {
    const f = forms[i];
    box[0].push(b.hi);
    box[1].push(Pwl.negate(b.lo));
    // A child in a region's cell takes its cell as room.
    const room = placement.rooms.get(i);
    const roomOn = (to: [Pwl.Value[], Pwl.Value[]]) => {
      if (room === undefined) return;
      to[0].push(room.hi);
      to[1].push(Pwl.negate(room.lo));
    };
    roomOn(box);
    // A child placed where its refs land (a stand-in, an enclose) is placed
    // by what it draws: all of it is its box.
    const preset = children[i].standIn || children[i].fromRefs;
    const reach = (to: Extent | undefined): [Pwl.Value, Pwl.Value] =>
      preset || f === undefined || to === undefined
        ? [b.hi, Pwl.negate(b.lo)]
        : [
            Pwl.add(b.hi, sub(to.ascent, f.box.ascent)),
            sub(sub(to.descent, f.box.descent), b.lo),
          ];
    // A child with no claim of its own fills the box the plan gives it (a
    // cell's child fills its cell): its claim is that box, reaching past it
    // by its outline, as a leaf's does (#1372).
    const c = node.children[i];
    const o =
      !preset && f === undefined && c instanceof GoFishNode
        ? c.claimedOverhang
        : 0;
    const [wHi, wLo] =
      o === 0
        ? reach(f?.whole)
        : [Pwl.addConstant(b.hi, o), Pwl.addConstant(Pwl.negate(b.lo), o)];
    whole[0].push(wHi);
    whole[1].push(wLo);
    roomOn(whole);
    // The box without the dressing is every child but the dressing and
    // the ink, a ring's chrome included; the plot also leaves out a ring's
    // chrome, and a child with no plot.
    const dressed = placement.dressing.has(i) || placement.ink.has(i);
    if (bare !== undefined && !dressed) {
      const [bHi, bLo] = reach(f?.bare ?? f?.box);
      bare[0].push(bHi);
      bare[1].push(bLo);
      roomOn(bare);
    }
    if (
      dressed ||
      (ring && i > 0) ||
      (f !== undefined && f.plot === undefined)
    ) {
      skipped = true;
      continue;
    }
    plotWhole[0].push(wHi);
    plotWhole[1].push(wLo);
    roomOn(plotWhole);
    const [pHi, pLo] = reach(f?.plot);
    plot[0].push(pHi);
    plot[1].push(pLo);
    roomOn(plot);
  }
  const env = (
    [up, down]: [Pwl.Value[], Pwl.Value[]],
    past: Pwl.Value = Pwl.ZERO
  ) =>
    up.length === 0
      ? undefined
      : Extent(Pwl.add(Pwl.envelope(up), past), Pwl.envelope(down));
  // A closing gap is room the layer takes, not part of its box.
  const sBox = env(box);
  const gap = closingGap(node, axis, sBox?.width ?? Pwl.ZERO);
  const sWhole = env(whole, gap);
  // A `transform.scale` draws the content scaled about the layer's data 0.
  const summary =
    sBox === undefined || sWhole === undefined
      ? undefined
      : mapForms(
          {
            box: sBox,
            whole: sWhole,
            plot: env(plot),
            bare: bare && env(bare),
            zero: Pwl.ZERO,
          },
          (e) => scaleExtent(scale, e)
        );
  return {
    placement,
    forms,
    summary,
    plotWhole: !skipped
      ? summary?.whole
      : plotWhole[0].length === 0
        ? undefined
        : scaleExtent(scale, env(plotWhole, gap)!),
  };
}

/** Where `parent` seats `child`'s data 0 on `axis` without solving its own
 *  plan (it may be the plan being built): 0 for a child no constraint acts
 *  on there, the pixel a literal position pins it at, else undefined. A
 *  child with a literal start of its own is not seated at its data 0, and
 *  is left to the solve. */
function seatOf(
  parent: GoFishNode,
  child: GoFishAST,
  axis: 0 | 1
): number | undefined {
  const seating = parent.claimWalk?.seating();
  if (seating === undefined) return undefined;
  if (
    child instanceof GoFishNode &&
    child.claimWalk?.literalStart(axis) !== undefined
  )
    return undefined;
  const i = parent.indexOfChild(child) ?? -1;
  const acting = seating.acting[axis].get(i) ?? [];
  if (acting.length === 0) return 0;
  return seating.seats.get(child.uid)?.[axis];
}

/** `x ↦ at + sign·x`: where a point of a node's frame lands in an
 *  ancestor's. */
type Frame = { at: Pwl.Value; sign: 1 | -1 };

/** Whether `child` reads `axis` the other way from `parent`. */
const flips = (parent: GoFishNode, child: GoFishAST, axis: 0 | 1): boolean =>
  axis === 1 && child.yFrame.direction !== parent.yFrame.direction;

/**
 * How a value in `n`'s plan on `axis` reads in the frame its parent places
 * it by, where `n` is a layer: as it is when `n` is no scope of its own
 * there. A layer with a literal size solved its σ in the claim walk
 * (`ScopeRegistry.fixedSolve`), so a value in its plan is that number at
 * that σ, whatever σ its parent is solved at; and its plan's data 0 sits
 * its claim's descent at that σ past the 0 of the claim it reports (its
 * start edge where it seats its content by its box, else that data 0).
 * Undefined where no plan reaches: a node that is not a layer, or a scope
 * the claim walk did not solve (a size read off data, a room its parent
 * gives it, or content that maps no domain).
 */
const leaving = (
  n: GoFishNode,
  axis: 0 | 1
): ((v: Pwl.Value) => Pwl.Value) | undefined => {
  if (n.claimWalk === undefined) return undefined;
  if (!n.isScope(axis)) return (v) => v;
  const solved = n.tryGetRenderSession()?.scopes?.fixedSolve(n, axis);
  const claim = n.resolveExtent()[axis];
  if (solved === undefined || claim === undefined) return undefined;
  const sigma = solved.solution.sigma;
  const zero =
    Pwl.at(solved.claim.descent, sigma) - Pwl.at(claim.descent, sigma);
  return (v) => Pwl.constant(Pwl.at(v, sigma) + zero);
};

/** `[lo, hi]` and a point `zero` moved by the frame map `m`, the box kept
 *  in order. */
const moved = (
  m: Frame,
  lo: Pwl.Value,
  hi: Pwl.Value,
  zero: Pwl.Value
): [Pwl.Value, Pwl.Value, Pwl.Value] => {
  const f = (x: Pwl.Value) => Pwl.add(m.at, m.sign === 1 ? x : Pwl.negate(x));
  return m.sign === 1 ? [f(lo), f(hi), f(zero)] : [f(hi), f(lo), f(zero)];
};

/** Where the mark of row `row` of `target` has its own origin
 *  (`GoFishNode.rowAlone`), about `target`'s data 0, when `claim` is the row's
 *  box there. A mark that holds no rows is
 *  placed by its data 0. */
const rowZero = (
  target: GoFishNode,
  claim: Extent,
  axis: 0 | 1,
  row: number
): Pwl.Value =>
  target.held === undefined
    ? Pwl.ZERO
    : Pwl.addConstant(
        Pwl.negate(claim.descent),
        target.beforeOrigin(axis, row)
      );

/**
 * `target`'s box and data 0 up the plans of its ancestors to `n`, the
 * child of `stop` that holds it, in `n`'s frame: the box in its parent's
 * plan, moved by each ancestor's data 0 in the next one's plan (reflected
 * where y runs the other way), and read out of each ancestor into the frame
 * its parent places it by (`leaving`). Undefined where a plan does not
 * place it. With `row`, it is the box of that row of `target` alone
 * (`GoFishNode.rowCount`).
 */
const throughPlans = (
  target: GoFishNode,
  stop: GoFishNode,
  axis: 0 | 1,
  row?: number
): { n: GoFishNode; at: [Pwl.Value, Pwl.Value, Pwl.Value] } | undefined => {
  let n = target;
  let at: [Pwl.Value, Pwl.Value, Pwl.Value] | undefined;
  while (n.parent !== stop) {
    const p = n.parent;
    const out = p && leaving(p, axis);
    if (p === undefined || out === undefined) return undefined;
    const plan = p.claimWalk!.plan(axis);
    const i = p.indexOfChild(n) ?? -1;
    const box = plan?.placement.boxes().get(i);
    const f = plan?.forms[i];
    if (box === undefined || f === undefined) return undefined;
    const base = Pwl.add(Pwl.add(box.lo, f.box.descent), f.zero);
    // One row of a mark that holds several reaches as far about the mark's
    // data 0 as its own claim does.
    const ofRow = n === target && row !== undefined;
    const own = ofRow ? rowBoxOf(target, row)[axis] : undefined;
    // A row with no size of its own has no claim.
    if (ofRow && own === undefined) return undefined;
    at =
      at === undefined
        ? own === undefined
          ? [box.lo, box.hi, base]
          : [
              sub(base, own.descent),
              Pwl.add(base, own.ascent),
              Pwl.add(base, rowZero(target, own, axis, row!)),
            ]
        : moved({ at: base, sign: flips(p, n, axis) ? -1 : 1 }, ...at);
    at = at.map(out) as [Pwl.Value, Pwl.Value, Pwl.Value];
    n = p;
  }
  return at === undefined ? undefined : { n, at };
};

/**
 * Where `target` lands in `frame`'s frame on `axis`, by composing plans
 * (a plan's port): the target's box in its parent's plan, moved by each
 * ancestor's data 0 in the next ancestor's plan (reflected where y runs the
 * other way), up to the nearest node it shares with `frame`, which seats
 * both sides without solving (`seatOf`); then down to `frame`. On the way
 * up, a layer with a literal size is crossed at the σ the claim walk solved
 * it at (`leaving`). On the way down, a layer with a size of its own (or
 * `frame` itself, sized) is not crossed: its σ is solved after the plan
 * that asks, as it holds `frame`. Undefined where no plan reaches: a node
 * that is not a layer, or a scope crossed where its σ is not known. With
 * `row`, it is where that row of `target` lands.
 */
export function planPlacement(
  target: GoFishNode,
  frame: GoFishNode,
  axis: 0 | 1,
  row?: number
): Placement | undefined {
  const up = new Set<GoFishNode>();
  for (let n: GoFishNode | undefined = frame; n; n = n.parent) up.add(n);
  let shared: GoFishNode | undefined = target.parent;
  while (shared !== undefined && !up.has(shared)) shared = shared.parent;
  if (shared?.claimWalk === undefined) return undefined;

  // The target's box and data 0 in the frame of `n`, the child of `shared`
  // that holds it.
  let n: GoFishNode = target;
  let lo: Pwl.Value;
  let hi: Pwl.Value;
  let zero: Pwl.Value;
  if (target.parent === shared) {
    const b = (row === undefined ? boxOf(target) : rowBoxOf(target, row))[axis];
    if (b === undefined) return undefined;
    lo = Pwl.negate(b.descent);
    hi = b.ascent;
    zero = row === undefined ? Pwl.ZERO : rowZero(target, b, axis, row);
  } else {
    const walked = throughPlans(target, shared, axis, row);
    if (walked === undefined) return undefined;
    [lo, hi, zero] = walked.at;
    n = walked.n;
  }
  const seat = seatOf(shared, n, axis);
  if (seat === undefined) return undefined;
  [lo, hi, zero] = moved(
    { at: Pwl.constant(seat), sign: flips(shared, n, axis) ? -1 : 1 },
    lo,
    hi,
    zero
  );

  // Then into `frame`'s frame: x_shared = at + sign·x_frame, inverted.
  let at: Pwl.Value = Pwl.ZERO;
  let sign: 1 | -1 = 1;
  const chain: GoFishNode[] = [];
  for (let m = frame; m !== shared; m = m.parent!) chain.push(m);
  for (const m of chain.reverse()) {
    if (m.isScope(axis)) return undefined;
    const p = m.parent!;
    const s = seatOf(p, m, axis);
    if (s === undefined) return undefined;
    at = Pwl.add(at, Pwl.constant(sign * s));
    if (flips(p, m, axis)) sign = -sign as 1 | -1;
  }
  [lo, hi, zero] = moved({ at: Pwl.scale(-sign, at), sign }, lo, hi, zero);
  return placementOf(lo, hi, zero);
}

/**
 * The box of each row of `target` ({@link GoFishNode.rowCount}) about
 * `target`'s data 0, as it reads in `frame`'s frame: what
 * {@link planPlacement} gives it, less where the mark is. For a mark that is
 * one row that is its own box. Undefined on an axis the mark is not placed on.
 */
export function rowExtents(
  target: GoFishNode,
  frame: GoFishNode
): (row: number) => Size<Extent | undefined> {
  const axes = ([0, 1] as const).map(
    (axis) => planPlacement(target, frame, axis)?.extent
  ) as Size<Extent | undefined>;
  if (target.rowCount === 1) return () => axes;
  const up = new Set<GoFishNode>();
  for (let n: GoFishNode | undefined = frame; n; n = n.parent) up.add(n);
  // Every row is moved with its mark, so its box about the mark's data 0 is
  // read the other way where the mark's y is, and at the σ of the first
  // layer above the mark that solved its own (`leaving`).
  const reads = ([0, 1] as const).map((axis) => {
    if (axes[axis] === undefined) return undefined;
    const turned = flips(frame, target, axis);
    let sigma: number | undefined;
    for (let n = target.parent; n && !up.has(n); n = n.parent)
      if (n.isScope(axis)) {
        sigma = n.tryGetRenderSession()?.scopes?.fixedSolve(n, axis)
          ?.solution.sigma;
        break;
      }
    const at = (v: Pwl.Value) =>
      sigma === undefined ? v : Pwl.constant(Pwl.at(v, sigma));
    return ({ ascent, descent }: Extent) =>
      turned
        ? Extent(at(descent), at(ascent))
        : Extent(at(ascent), at(descent));
  });
  return (row) => {
    const box = rowBoxOf(target, row);
    return ([0, 1] as const).map((axis) => {
      const e = box[axis];
      return e && reads[axis]?.(e);
    }) as Size<Extent | undefined>;
  };
}

/**
 * Where `target`, nested in `container`, lands in the container's own
 * frame on `axis`, by the plans from the target up to the container's
 * (`throughPlans`): its offset inside the container, which holds wherever
 * its parent's solve places the container. Undefined where no plan reaches.
 */
export function planPlacementInChild(
  target: GoFishNode,
  container: GoFishNode,
  axis: 0 | 1
): Placement | undefined {
  const walked =
    container.parent && throughPlans(target, container.parent, axis);
  if (walked === undefined || walked.n !== container) return undefined;
  return placementOf(...walked.at);
}

/** The node whose frame a `position` constraint of `layer` reads its
 *  datums in (`PositionOptions.in`), if it names one. */
export const inTarget = (
  c: ConstraintSpec,
  layer: GoFishNode
): GoFishNode | undefined => {
  if (c.type !== "position" || c.in === undefined) return undefined;
  const t = c.in.means(layer)[0];
  return t instanceof GoFishNode ? t : undefined;
};

/**
 * Where `target`'s frame sits in `layer`'s plan on `axis` (`InFrame`, the
 * frame a `position` with `in` reads its datums in): its data 0 and the
 * length of one of its data units, from the origin of the child of `layer`
 * that holds it, in `layer`'s axis order and σ. Its data 0 and data 1 are
 * two points of its own plan (0 and σ), read out of it into the frame its
 * parent places it by (`leaving`), and up the plans between, as
 * `throughPlans` moves a box. Undefined where `target` is not below
 * `layer`; the two values are undefined where a scope between does not let
 * the claim walk read out of it (a room its parent gives it), or `target`
 * is no layer.
 */
export function frameIn(
  target: GoFishNode,
  layer: GoFishNode,
  axis: 0 | 1
): InFrame | undefined {
  let child: GoFishNode = target;
  while (child.parent !== undefined && child.parent !== layer)
    child = child.parent;
  const i = child.parent === layer ? layer.indexOfChild(child) : undefined;
  if (i === undefined) return undefined;
  const unknown = {
    key: target.uid,
    child: i,
    zero: undefined,
    unit: undefined,
  };
  const out = leaving(target, axis);
  if (out === undefined) return unknown;
  let pts = [out(Pwl.ZERO), out(Pwl.SIGMA)];
  for (let n = target; n !== child; ) {
    const p = n.parent!;
    const plan = p.claimWalk?.plan(axis);
    const k = p.indexOfChild(n) ?? -1;
    const box = plan?.placement.boxes().get(k);
    const f = plan?.forms[k];
    const up = leaving(p, axis);
    if (box === undefined || f === undefined || up === undefined)
      return unknown;
    const base = Pwl.add(Pwl.add(box.lo, f.box.descent), f.zero);
    const sign = flips(p, n, axis) ? -1 : 1;
    pts = pts.map((x) => up(Pwl.add(base, sign === 1 ? x : Pwl.negate(x))));
    n = p;
  }
  const sign = flips(layer, child, axis) ? -1 : 1;
  const [zero, one] = pts.map((x) => (sign === 1 ? x : Pwl.negate(x)));
  return { key: target.uid, child: i, zero, unit: sub(one, zero) };
}
