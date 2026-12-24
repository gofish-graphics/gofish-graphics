// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Underlying Space — /internals/core/underlying-space
// </gofish-wiki>

import {
  GoFishNode,
  placedByOwnData,
  type Background,
  type ChainMembers,
  type Page,
  type ToPixel,
} from "../_node";
import type { DisplayList } from "gofish-ir";
import {
  getScopeRegistry,
  seatInBand,
  seatInScope,
  type ScopeSolution,
  type FixedSolve,
} from "../solver/scopes";
import { isToken } from "../createName";
import {
  Size,
  elaborateOwnDims,
  FancyDims,
  displayTranslate,
  placeOf,
} from "../dims";
import {
  UNDEFINED,
  UnderlyingSpace,
  isUNDEFINED,
  isVisualized,
  magnitude,
  placedAxis,
  unitKeyOf,
} from "../underlyingSpace";
import {
  Extent,
  impliedExtent,
  padExtent,
  shiftExtent,
  shiftTo,
} from "../extent";
import * as Pwl from "../solver/pwl";
import type { KeyedDomains } from "../keyedDomains";
import { isValue } from "../data";
import { Frontend } from "gofish-ir";
import {
  checkScales,
  ownsSpace,
  startsScope,
  type Scales,
} from "../scaleScopes";
import { computeAesthetic, computeSize, foldFinite, room } from "../../util";
import { axisScale, posFn, type AxisMap } from "../domain";
import { CoordinateTransform } from "../coordinateTransforms/coord";
import { coord } from "../coordinateTransforms/coord";
import { bakeChildren } from "../coordinateTransforms/bake";
import { placedShift } from "../displayList/lowerHelpers";
import { applyFilter, displayFilter, type WithEffect } from "../drawEffect";
import {
  createNodeOperatorSequential,
  reifyChildren,
  type GoFishChildrenInput,
} from "../withGoFish";
import { GoFishAST } from "../_ast";
import type { CoordAxesOptions, LegendOptions } from "../gofish";
import type { GridOptions } from "../axes/coordGuides";
import { isPattern, type PaintValue } from "../paint";
import { NestedOperand, nestedGap } from "../constraints/nestedOperand";
import { fromFrameStart, orientView, rawPlaceable } from "../axisDirection";
import {
  applyConstraints,
  collectPositionDomains,
  gridSpaces,
  gridCellSizesAt,
  cellBoxesOf,
  cellsOf,
  Constraint,
  childSlots,
  type ConstraintSpec,
  type ZOrderConstraint,
} from "../constraints";
import {
  GoFishRef,
  resolution,
  type ResolvedConstraints,
  type ResolvedOperand,
} from "../_ref";
import {
  applyRelationalZBelowDefaults,
  targetOf,
} from "../constraints/relationalPaint";
import {
  axisIndex,
  axisName,
  isPointAlign,
  directSlot,
  type AlignAnchor,
  type ConstraintPosScales,
  type ResolvedOperands,
} from "../constraints/shared";
import type { LocalSpan } from "../constraints/placementProgramLowerer";
import {
  applyNestExtentPlan,
  applyNestLayoutProposal,
  applyNestSpacePlan,
  buildNestPlan,
} from "../constraints/nestPlan";
import {
  composePlanSpaces,
  planConstraintComposition,
  planSharing,
  resolveLayerBaseSpaces,
} from "../constraints/compose";
import {
  buildLayerConstraintLayoutPlan,
  buildChildSpans,
  cellSpans,
  childLayoutSizeProposal,
  childPosScalesFor,
  selectGridConstraint,
  solveLayerScales,
} from "../constraints/proposalPlan";
import {
  actsOn,
  literalSeats,
  type ClaimChild,
  type Placement,
} from "../constraints/claimPlacement";
import {
  buildPlan,
  inTarget,
  planPlacement,
  planPlacementInChild,
  mapForms,
  plotIn,
  type LayerPlan,
} from "../solver/plan";
import { evaluate } from "../solver/formula";
import { stackPlaces, type StackPlace } from "../constraints/distribute";
import { isConstant } from "../fun";
import { plotForms, reachPast } from "../solver/plotForms";

// ── Z-order resolution ────────────────────────────────────────────────────
//
// A layer's `Constraint.zAbove` / `zBelow` constraints order its direct
// children (`orderChildrenForPaint` in paintOrder.ts): each operand lifts to
// the child that contains it, and a constraint whose operands share a child is
// pushed down into that child's own order, whatever kind of node the child is
// (every node that paints its children orders them through the same function).

const sum = ([a, b]: [number, number]) => a + b;

/** Whether `c` is placed from refs (`GoFishNode.placedFromRefs`). */
const placedFromRefs = (c: GoFishAST) =>
  c instanceof GoFishNode && c.placedFromRefs !== undefined;

/** `p` grown by an outline drawn `o` pixels past its box on each side
 *  (`GoFishNode.strokeOverhang`). */
const outlined = (
  p: Placement | undefined,
  o: number
): Placement | undefined =>
  p === undefined || o === 0
    ? p
    : {
        lo: Pwl.addConstant(p.lo, -o),
        hi: Pwl.addConstant(p.hi, o),
        extent: padExtent(p.extent, o),
      };

/**
 * A plan whose summary covers the node's whole niced domain on `axis` when
 * a chart's axes are seated beside it (`GoFishNode.coveredDomain`): a plot
 * covers its domain, rounded as the axis over it is (`KeyedDomains.scope`),
 * not only the hull of its marks, as it does in layout
 * (`GoFishNode.domainSpan`).
 * Every reader of the claim (the node's claim, its plot, a parent's forms
 * of it) reads the summary, so all of them see the domain.
 */
const domainPlan = (
  node: GoFishNode,
  axis: 0 | 1,
  space: UnderlyingSpace | undefined,
  plan: LayerPlan | undefined
): LayerPlan | undefined => {
  const summary = plan?.summary;
  const placed = node.coveredDomain(axis, space);
  if (plan === undefined || summary === undefined || placed === undefined)
    return plan;
  const widen = (e: Extent): Extent => node.widenToDomain(axis, placed, e);
  return {
    ...plan,
    summary: mapForms(summary, widen),
    plotWhole: plan.plotWhole && widen(plan.plotWhole),
  };
};

/**
 * The chains of `node` along `axis` (each `distribute` there) that have a
 * member with no size of its own (`GoFishNode.sizedOn`): per chain, those
 * members, each with its weight in the chain's slack, in the order the
 * chain names them. The weight is `GoFishNode.flexWeight` for a member
 * whose room reaches something that fills it (`GoFishNode.readsRoom`), and
 * 0 for any other, which takes only its need. They depend on the node's claim alone, so they are read
 * once per claim (`ClaimMemo.chains`).
 */
const chainsOf = (
  node: GoFishNode,
  axis: 0 | 1,
  refs: Pick<ResolvedConstraints, "operands" | "keyOf">
): ChainMembers[] => {
  const memo = node._claimMemo.chains[axis];
  if (memo !== undefined) return memo;
  const chains: ChainMembers[] = [];
  for (const c of node.constraints) {
    if (c.type !== "distribute" || axisIndex(c.dir) !== axis) continue;
    const flex: ChainMembers = [];
    for (const ref of c.children) {
      const k = directSlot(refs, ref);
      const child = k === undefined ? undefined : node.children[k];
      // A member whose room reaches nothing that fills it (a legend of
      // fixed swatches and text) takes only its need: its weight in the
      // slack is 0 (`GoFishNode.readsRoom`).
      if (
        child instanceof GoFishNode &&
        !child.sizedOn(axis) &&
        !flex.some((m) => m.child === k)
      )
        flex.push({
          child: k!,
          weight: child.readsRoom(axis) ? child.flexWeight(axis) : 0,
        });
    }
    if (flex.length > 0) chains.push(flex);
  }
  node._claimMemo.chains[axis] = chains;
  return chains;
};

/** The literal seats of a ring's children (`seating`), with its content,
 *  its first child, seated where its frame puts a child of the type it is
 *  seated by (`seatSpace`, `seatInScope`), on each axis where that frame
 *  has a data 0. */
const seatedAtDataZero = (
  seats: Map<string, [number | undefined, number | undefined]>,
  content: GoFishAST | undefined,
  scopes: Size<ScopeSolution | undefined>
): Map<string, [number | undefined, number | undefined]> => {
  const at = content && seats.get(content.uid);
  if (at === undefined) return seats;
  const seat = ([0, 1] as const).map((axis) => {
    const s = seatInScope(
      scopes[axis],
      (content as GoFishNode).seatSpace(axis)
    ).seat;
    return s.anchor === "baseline" ? s.px : at[axis];
  });
  if (seat[0] === at[0] && seat[1] === at[1]) return seats;
  return new Map(seats).set(content!.uid, [seat[0], seat[1]]);
};

export type LayerOptions = {
  key?: string;
  /** Lays the children out in this coordinate space: the layer is then the
   *  space's box (`coord`), and takes its `axes`, `grid` and `padding`. */
  coord?: CoordinateTransform;
  /** The scales this layer owns apart from what is around it
   *  (`scaleScopes.ts`); a chart's `scales` reaches its frame here. */
  scales?: Scales;
  axes?: CoordAxesOptions;
  grid?: GridOptions;
  /** The legend of the color scales the layer owns (`scales`), as a
   *  chart's `legend`. */
  legend?: LegendOptions;
  padding?: number;
  /** A page under the layer's whole box, its chrome included: a rect
   *  painted with this paint, nested around the layer and drawn below it
   *  (`elaborateChrome`), or a record `{ fill, padding }` whose padding (px,
   *  default 0) grows the page past the box on each side. Its role, such as
   *  `Tone("background")`, is read in the layer's own scales. */
  background?: Background;
  transform?: { scale?: { x?: number; y?: number } };
  box?: boolean;
  /** Its width over its height. A size given on one axis then gives the other
   *  ({@link AspectLock}), so an `fr` or a data size is one length on both. */
  aspectRatio?: number;
  /** Aligns the children on `x`, `y` or both, as the anchor each axis
   *  names. Shorthand for `.relate((all) => [Constraint.align(alignment,
   *  all)])` over the children: it is installed as that relate, so a later
   *  `.relate()` replaces it. An omitted axis leaves each child at its own
   *  origin. */
  alignment?: { x?: AlignAnchor; y?: AlignAnchor };
} & WithEffect &
  FancyDims;

/** A `background` as a node holds it ({@link Page}): checked against its
 *  declared type (`OPTION_TYPES.Background`), its paint, a pattern built
 *  (its unit made, as a mark's pattern is) and any other paint as given,
 *  and its padding, 0 unless the record form `{ fill, padding }` gives
 *  one. A plain object that is no paint (a pattern, or a value such as
 *  `Tone("background")`) is the record form. */
async function builtPage(
  background: Background | undefined
): Promise<Page | undefined> {
  if (background === undefined) return undefined;
  Frontend.checkOption("Background", background, "background");
  const { fill, padding = 0 } =
    Frontend.isPlainObject(background) &&
    !isPattern(background) &&
    !isValue(background as PaintValue)
      ? (background as Partial<Page> & Pick<Page, "fill">)
      : { fill: background as PaintValue };
  if (!isPattern(fill)) return { fill, padding };
  // Its module builds marks, which import this one, so it is loaded here.
  const { resolvePattern } = await import("../patternUnits");
  return { fill: await resolvePattern(fill), padding };
}

export const layer = createNodeOperatorSequential(
  async (
    childrenOrOptions: LayerOptions | GoFishAST[],
    maybeChildren?: GoFishAST[]
  ) => {
    const options: LayerOptions = Array.isArray(childrenOrOptions)
      ? {}
      : childrenOrOptions;
    const children = Array.isArray(childrenOrOptions)
      ? childrenOrOptions
      : maybeChildren || [];
    // `effect` filters the layer's whole drawing (`drawEffect.ts`), with a
    // coord or without. It is checked once, here.
    const filter = displayFilter(options.effect, "layer({ effect })");
    // The scales it owns apart from what is around it (`scaleScopes.ts`).
    // `"shared"`, what an omitted option means, owns nothing. A record is
    // kept even when it owns nothing, so its keys are checked.
    if (options.scales !== undefined) {
      checkScales(options.scales, "layer", "scales");
    }

    // With a coord, the layer is the coordinate space's box: the space takes
    // the layer's dims (`w`, `h`, `dims`, ...), key, axes and padding (#535).
    // `transform` (a pixel scale) and `box` have no counterpart in a space.
    if (options.coord !== undefined) {
      // A coordinate space shares its scales like any other chart, and owns
      // the ones it names in `scales`.
      const {
        coord: coordTransform,
        transform: _transform,
        box: _box,
        effect: _effect,
        scales: _scales,
        legend,
        background,
        alignment,
        ...rest
      } = options;
      // A coordinate space lays out its children itself, and only a layer
      // takes `.relate()` constraints, which `alignment` is.
      if (alignment !== undefined)
        throw new Error(
          "layer({ coord, alignment }): a coordinate space does not align " +
            "its children. Put the alignment on a layer inside it: " +
            "layer({ coord }, [layer({ alignment }, children)])."
        );
      // A coordinate space lays out nodes. A `ref` stand-in's place is its
      // target's, which only a layer plans (`planPlacement`), so the space
      // gets the nodes alone.
      // The shape the space reads (`Coord.along(path)`), made a node as a
      // child of any combinator is: a mark, a chart, a node or a `ref`.
      const [operand] =
        coordTransform.operand === undefined
          ? []
          : await reifyChildren(coordTransform.operand as GoFishChildrenInput);
      const space = await coord(
        { ...rest, transform: coordTransform, operand },
        children.filter((c): c is GoFishNode => c instanceof GoFishNode)
      );
      space._scales = options.scales;
      space._chartLegend = legend;
      space.setBackground(await builtPage(background));
      return applyFilter(space, filter);
    }

    // A length for its own size (`w: percent(30)`, `w: fr(2)`, #1176 step
    // 6) is laid out in the room the layer is given, which is known only
    // once the layer is in its tree. The size it fixes for itself is its
    // pixels then, and none where it is a share of its scope, which sizes
    // it (`fixedSize`): it is then a scope for its content, but not a sized
    // node. A length is never data (`sizeForType`).
    const own = elaborateOwnDims<number>(options, options.aspectRatio);
    const { dims, dataSize } = own;
    // Where the layer's own position puts it on `axis`.
    const place = (axis: 0 | 1) => placeOf(dims[axis]);
    // Whether its content is nested in it on `axis`: where data says how large
    // the layer is or where it is, it is a box of that data to its parent, as
    // a rect is, and its content is in a frame inside that box.
    const nests = (axis: 0 | 1): boolean =>
      isValue(dataSize(axis)) || node.ownDatum(axis);

    // SIZED NODES (#1114). A layer with a size of its own on an axis (a
    // literal `w`/`h`, or a data-valued one) is a sized node there: at layout
    // it maps the keyed domain of its content into its box, as the root does
    // into the canvas ("a chart embeds the way it renders"). A literal size
    // carries no data, so the layer reports its content's type upward; which
    // domain that type shares with is decided by the sharing sets, not by
    // the size. Its claim is its own pixels, since it solves its own σ
    // (`fixedClaim` in the claim hook). A data-valued size is a magnitude in the
    // parent's unit, so the layer reports that, and its content is nested in
    // the box. `contentExtents` is the content's claim, written by
    // `resolveExtent` and solved against the box by `layout`.
    const contentExtents: [Extent | undefined, Extent | undefined] = [
      undefined,
      undefined,
    ];
    // Per axis, the children that are ink there (`placeByClaims`): they
    // draw, but take no room in the claim, nor in the box.
    const inkChildren: [Set<number>, Set<number>] = [new Set(), new Set()];
    // Per axis, the children that are dressing there (`placeByClaims`).
    const dressingChildren: [Set<number>, Set<number>] = [new Set(), new Set()];
    // Where each child that is a `ref` stand-in has its target land in this
    // layer's frame on `axis` (`planPlacement`), and where each child drawn
    // from refs lands (`GoFishNode.placedFromRefs`), by child index, its
    // outline included (`GoFishNode.claimedOverhang`), as a claim includes it.
    const standInPlacements = (axis: 0 | 1): (Placement | undefined)[] =>
      node.children.map((c) =>
        c instanceof GoFishRef
          ? c.targetNode !== undefined
            ? planPlacement(c.targetNode, node, axis)
            : undefined
          : outlined(c.placedFromRefs?.(node, axis), c.claimedOverhang)
      );
    // What the claim walk knows of each child on `axis`, for
    // `placeByClaims`: its claim (`extents`), its type, whether it is a `ref`
    // stand-in and where its target lands here (`placed`), whether it
    // reads its place from refs, and whether its own data places it in this
    // layer's frame.
    const claimChildren = (
      axis: 0 | 1,
      extents: Size<Extent | undefined>[],
      placed: (Placement | undefined)[]
    ): ClaimChild[] => {
      let held: boolean | undefined;
      return node.children.map((c, i) => ({
        key: c.uid,
        extent: extents[i]?.[axis],
        stackPlace: placeExtent(i, axis),
        space: c.resolveUnderlyingSpace()[axis],
        visualized: isVisualized(partAt(layerTypes!.parts[axis], i, axis)),
        standIn: c instanceof GoFishRef,
        fromRefs: placedFromRefs(c),
        placed: placed[i],
        inkOn:
          (c as GoFishNode).inkOn?.[axis] === true ||
          (placedFromRefs(c) && placed[i] === undefined) ||
          (alongOwnAxis(c, axis) && (held ??= heldInChain(axis))),
        dataPositioned: placedByOwnData(node, i, axis),
        startBaseline: c instanceof GoFishNode && c.baselineIsStart(axis),
      }));
    };
    // Where a stack lays child `i` on `axis` when it moves it by an offset
    // that changes along u (`stackPlaces`): the interval it covers about the
    // stack's 0 over every u, times σ. That is the box it draws, sheared;
    // its own claim is the box it would draw unmoved.
    // TODO(#1368): a shortcut. The claim is exact only while a
    // part's cross-section is all data (σ times an interval). A part with a
    // pixel term in the box of its cross-section would claim the envelope
    // over u of `a(u)·σ + b(u)`, an envelope of lines in σ over the knots,
    // which is no single interval times σ. No band has one: a ribbon's
    // `inset` draws its ink in and keeps its box, the data box, so a
    // sheared band with an inset still claims exactly this. A pixel term
    // that grows a box would be an error here until this claim reads that
    // envelope.
    const placeExtent = (i: number, axis: 0 | 1): Extent | undefined => {
      const place = layerTypes?.places[axis].get(i);
      return place === undefined
        ? undefined
        : Extent(
            Pwl.affine(place.reach.max, 0),
            Pwl.affine(-place.reach.min, 0)
          );
    };
    // A `ref` stand-in is in the part its target is in, in its target's
    // layer, on `axis`: it stands for that node. Where that layer is this
    // one, the index of that part in this layer's `parts`; where it is
    // another, that part; undefined where it is not known (the target's
    // parent is no layer).
    // TODO(#1318): a shortcut. Reading the parts of the target's layer
    // types it, and where that layer is being typed (`beingTyped`), that
    // is a cycle: a layer that encloses this one, which the bottom-up type
    // pass types after this one, or a sibling whose ref names a node of
    // this layer (two layers whose aligns each name a ref into the other).
    // Such a ref takes its own part in this layer instead until the claim
    // walk, when every layer is typed. The right fix types the collection
    // of parts in a pass of its own, after every layer's type, so no ref
    // waits on evaluation order.
    const refHome = (
      c: GoFishRef,
      axis: 0 | 1
    ): number | UnderlyingSpace | undefined => {
      const target = targetOf(c);
      const holder = target?.parent;
      if (target === undefined || !(holder instanceof GoFishNode)) return;
      const k = holder.indexOfChild(target);
      if (k === undefined) return;
      if (holder === node) return k;
      if (holder.beingTyped) return;
      return holder.claimWalk?.parts(axis)?.[k];
    };
    // The part of this layer's space child `i` is in on `axis`, given
    // `parts` (`ClaimWalk.parts`, or the type pass's so far): its own, or a
    // `ref`'s target's (`refHome`).
    const partAt = (
      parts: readonly UnderlyingSpace[],
      i: number,
      axis: 0 | 1
    ): UnderlyingSpace => {
      const c = node.children[i];
      const home = c instanceof GoFishRef ? refHome(c, axis) : undefined;
      return typeof home === "number" ? parts[home] : (home ?? parts[i]);
    };
    // A category label along its own axis takes room only past the ends
    // of its axis (#1115): between neighbors it overdraws them rather than
    // pushing them apart. So in a layer a chain along that axis holds (the
    // labels of one group of a grouped bar chart, inside the spread of
    // groups), it is ink: its overhang would widen the gap between groups.
    const alongOwnAxis = (c: GoFishAST, axis: 0 | 1): boolean =>
      c instanceof GoFishNode &&
      c.axisLabel?.kind === "ordinal" &&
      c.axisLabel.dim === axis;
    const heldInChain = (axis: 0 | 1): boolean => {
      for (let p = node.parent; p !== undefined; p = p.parent) {
        if (p.axisDir === axis) return true;
        if (p.claimWalk?.ownSize(axis) !== undefined) return false;
      }
      return false;
    };
    // Where an operand nested in a child lands in that child's own frame,
    // by its key.
    const nestedPlacement =
      (axis: 0 | 1, operands: ReadonlyMap<string, ResolvedOperand>) =>
      (key: string) => {
        const op = operands.get(key);
        const container = op && node.children[op.child];
        return op !== undefined &&
          op.node instanceof GoFishNode &&
          container instanceof GoFishNode
          ? planPlacementInChild(op.node, container, axis)
          : undefined;
      };
    // How this layer seats its children (`ClaimWalk.seating`), read once
    // for the operands it was read from.
    let seatingMemo:
      | {
          of: ResolvedConstraints;
          seating: ReturnType<NonNullable<GoFishNode["claimWalk"]>["seating"]>;
        }
      | undefined;
    const seating = () => {
      const resolved = resolution(node);
      if (seatingMemo?.of === resolved) return seatingMemo.seating;
      const { operands, keyOf } = resolved;
      const acting: [
        Map<number, ConstraintSpec[]>,
        Map<number, ConstraintSpec[]>,
      ] = [new Map(), new Map()];
      for (const c of node.constraints)
        for (const axis of [0, 1] as const) {
          if (!actsOn(c, axis)) continue;
          const kids = new Set<number>();
          for (const r of c.children) {
            const op = operands.get(keyOf(r));
            if (op !== undefined) kids.add(op.child);
          }
          for (const k of kids) {
            const list = acting[axis].get(k);
            if (list === undefined) acting[axis].set(k, [c]);
            else list.push(c);
          }
        }
      const fresh = {
        acting,
        seats: literalSeats(node.constraints, keyOf),
      };
      seatingMemo = { of: resolved, seating: fresh };
      return fresh;
    };
    // A point `align` puts each operand's anchor exactly at its partners'
    // anchors: it has no offset or gap (a chain's `spacing` is a
    // `distribute`, not an align). So where a partner is in a continuous or
    // ordinal part on the axis, the anchor is at a datum there, and an
    // operand in no such part is in its partner's: it is at that datum, as
    // a circle is, with a size of its own in pixels (a flower aligned to the
    // end of its stem). A `"span"` align ties both endpoints, so both are at
    // data and the operand is in its partner's part the same way. A
    // `"size"` align ties only a length and leaves the position free, so no
    // endpoint is at a datum and it joins nothing. Aligns chain, so this
    // runs until nothing changes. A `ref` operand is in the part its target
    // is in, in its target's layer (`refHome`), and an align never moves it.
    // TODO(#1053, #1054): a shortcut. A pixel offset on an aligned operand
    // (a `.translate()` wrapper) would put its anchor at datum + pixels,
    // which is in no data space; today the align's solve overrides that
    // translate, so the anchor is at the datum and the operand joins.
    // Once pixel offsets have their own semantics, an operand an align
    // places with a pixel offset should stay out of its partner's part.
    const alignedParts = (
      axis: 0 | 1,
      base: UnderlyingSpace[],
      aligns: readonly ConstraintSpec[],
      resolved: ResolvedOperands
    ): UnderlyingSpace[] => {
      // Per align, the operands it puts in a part (no `ref`), and where
      // each operand's part is read: an index into `parts`, or a part of
      // another layer's.
      const groups: {
        moved: number[];
        reads: (number | UnderlyingSpace)[];
      }[] = [];
      for (const c of aligns) {
        const spec = c.type === "align" ? c[axisName(axis)] : undefined;
        if (spec !== "span" && !isPointAlign(spec)) continue;
        const moved: number[] = [];
        const reads: (number | UnderlyingSpace)[] = [];
        for (const r of c.children) {
          const i = directSlot(resolved, r);
          if (i === undefined) continue;
          const child = node.children[i];
          if (child instanceof GoFishRef) reads.push(refHome(child, axis) ?? i);
          else {
            moved.push(i);
            reads.push(i);
          }
        }
        groups.push({ moved, reads });
      }
      if (groups.length === 0) return base;
      const parts = [...base];
      const read = (r: number | UnderlyingSpace) =>
        typeof r === "number" ? parts[r] : r;
      for (let changed = true; changed; ) {
        changed = false;
        for (const { moved, reads } of groups) {
          let at: UnderlyingSpace | undefined;
          for (const r of reads)
            if (isVisualized(read(r))) {
              at = read(r);
              break;
            }
          if (at === undefined) continue;
          for (const i of moved)
            if (!isVisualized(parts[i])) {
              parts[i] = at;
              changed = true;
            }
        }
      }
      return parts;
    };

    // The layer's composed per-axis types: the types of its content. A pure
    // function of the children's types: the type hook computes it, reports it
    // (a data-valued size reports its magnitude instead), and keeps it in
    // `layerTypes` for the claim hook, which follows the same steps.
    const composeLayerTypes = (
      children: Size<UnderlyingSpace>[],
      childNodes: readonly GoFishAST[],
      constraints: readonly ConstraintSpec[]
    ) => {
      // A grid constraint makes this layer a grid. Stage 6e: the grid no
      // longer bypasses the fold — it participates. Its categorical track
      // axes (ORDINAL over columns / rows, for axis rendering) are composed
      // in at the END of this function, overriding the covered axes, while
      // any sibling constraint (align / position) still contributes to the
      // fold below. Its size claim (Σ max-of-cell-claims + gaps) is the
      // layer's claim (`gridTracks`), not its type: a categorical axis
      // cannot also be a SIZE magnitude.
      const gridC = selectGridConstraint(constraints);

      // Nest type fold: only INSIDE_OUT edges (`dir: 'in'`) derive a type
      // — outer takes inner's type when inner is continuous (the padding is
      // pixels, so it goes on the claim: `outer = inner + 2·padding`) — so a
      // nested pair participates in the union below, hence in a parent's
      // auto-fit solve. Computed in dependency (source-first) order so
      // chained nests compose (A⊇B⊇C: C feeds B feeds A). OUTSIDE_IN
      // edges derive NOTHING here: the outer is a normal child whose own
      // type and claim flow through the union, and `inner = outer − 2p` is
      // purely a layout-time proposal. When inner isn't continuous,
      // `nestedSpace` leaves outer as-is and the proposal handles sizing.
      const nestPlan = buildNestPlan(childNodes, constraints, resolution(node));
      const effectiveChildren = applyNestSpacePlan(children, nestPlan);

      // `position` constraints contribute a POSITION-domain fragment per
      // axis: the union of their data values is this layer's domain on that
      // axis, merged with any POSITION domain bubbled up from children. This
      // is what lets the layer build a position scale at layout time so
      // `Constraint.position` can map data values to pixels.
      const sharing = node.sharing();
      // Only the datums that place children of the layer's own set: a
      // constraint that places a detached child (a chrome ring's tick, which
      // the ring's sharing puts in a set of its own) positions it in the
      // layer's frame but is no part of the type the layer reports, so a
      // chart's chrome never re-types it (#1170).
      const { operands, keyOf } = resolution(node);
      const posDomains = collectPositionDomains(constraints, (c, axis) =>
        c.children.every((r) => {
          const op = operands.get(keyOf(r));
          return op?.direct !== true || sharing.sets[axis][op.child] === 0;
        })
      );
      // The children the layer's own union leaves out on each axis: those
      // its sharing sets detach (a literal `position` places them
      // elsewhere), and those a datum position places (their own extent is
      // nested at the datum, which is what they add to the domain).
      const placed = ([0, 1] as const).map(
        (axis) =>
          new Set([
            ...(sharing.datumPlaced?.[axis].keys() ?? []),
            ...sharing.sets[axis].flatMap((s, i) => (s !== 0 ? [i] : [])),
          ])
      ) as [Set<number>, Set<number>];
      const resolved = resolveLayerBaseSpaces(
        effectiveChildren,
        posDomains,
        placed
      );

      // A simple spread expressed as align + distribute. When the
      // constraints match that operator image (see planConstraintComposition),
      // override the constrained axes with spread's own type folds (the
      // distribute fold on the distribute axis, the alignment fold on the
      // cross axis); the claim hook folds their claims the same way. A sized
      // layer maps the folded type into its box, exactly like spread.
      const plan = planConstraintComposition(
        constraints,
        childNodes,
        resolution(node)
      );
      const composed =
        plan !== undefined
          ? composePlanSpaces(plan, effectiveChildren, (i, axis) => {
              // A node of content with a size of its own in pixels (a
              // literal or a length, not a data value): it solves σ for its
              // content in that size. A leaf's pixel size is in its type.
              const child = childNodes[i];
              if (!(child instanceof GoFishNode)) return false;
              const size = child.ownSizeOn(axis);
              return (
                child.children.length > 0 &&
                size !== undefined &&
                !isValue(size)
              );
            })
          : undefined;
      if (composed !== undefined) {
        for (const axis of [0, 1] as const) {
          const s = composed[axis];
          if (s !== undefined) resolved[axis] = s;
        }
      }

      // Grid track axes compose LAST, overriding the covered axes with the
      // categorical ORDINAL space (columns on x, rows on y) that axis
      // rendering consumes — the grid's contribution to the fold. A pure
      // grid therefore reports exactly `gridSpaces` (as before); a grid mixed
      // with a sibling constraint keeps that sibling's fold on any axis the
      // grid leaves UNDEFINED (no keys).
      const gridAxes =
        gridC !== undefined ? gridSpaces(gridC, cellsOf(node)) : undefined;
      if (gridAxes !== undefined) {
        for (const axis of [0, 1] as const) {
          if (!isUNDEFINED(gridAxes[axis])) resolved[axis] = gridAxes[axis];
        }
      }
      // The layer's space is a collection of its children's spaces: per
      // axis, the space each child is in here. A child the layer nests in
      // its own space (at a datum, in a distribute's slot or a grid's
      // track) is in the space it reports there. A child a literal pixel
      // places elsewhere, and a box placed whole (a chart's box, or a node
      // with a size of its own: it solves its own σ, so to this layer it is
      // a box of pixels, `GoFishNode.plotIsBox`), is in no space of the
      // layer's, unless a datum of its own places it (`ownDatum`). Any other
      // child is in its own space, which a `nest` has unified with what it
      // pads (`effectiveChildren`), or, if that is no continuous or ordinal
      // space, in the part of a partner an `align` puts it at
      // (`alignedParts`: a flower at its stem's end). The
      // layer's axes attach to the parts that are continuous or ordinal,
      // and the rest is dressing (`placeByClaims`).
      // TODO(type system): a shortcut. A part is one space per child, read
      // off the sharing plan, and pixels are no space: a text at a literal
      // pixel and a chart placed whole are both "undefined" here, so a
      // caption beside a chart is plot, while a caption beside a scatter
      // whose marks are this layer's is dressing. Once data types and
      // space types are aligned, pixels should be a space of their own and
      // the collection keyed by space, not by child.
      const aligns = constraints.filter((c) => c.type === "align");
      const parts = ([0, 1] as const).map((axis) =>
        alignedParts(
          axis,
          effectiveChildren.map((c, i) => {
            if (sharing.nested[axis].has(i)) return resolved[axis];
            const child = childNodes[i];
            const whole =
              child instanceof GoFishNode &&
              child.plotIsBox(axis) &&
              !child.ownDatum(axis);
            return whole || sharing.sets[axis][i] !== 0 ? UNDEFINED : c[axis];
          }),
          aligns,
          { operands, keyOf }
        )
      ) as [UnderlyingSpace[], UnderlyingSpace[]];
      return {
        nestPlan,
        effectiveChildren,
        plan,
        resolved,
        parts,
        places: stackPlacesOf(plan, effectiveChildren, childNodes),
      };
    };

    // Per axis, where each stack on that axis lays a part whose offset
    // changes along u (`stackPlaces`), by child index: the part draws its
    // offset (`AxisScale.shear`), and the layer claims the part where it
    // lies. A part whose offset is one number is placed by the solve
    // instead (`lowerDistributePlacement`). A part that cannot draw a
    // changing offset (a rect, a circle) is an error that names it.
    const stackPlacesOf = (
      plan: ReturnType<typeof planConstraintComposition>,
      children: Size<UnderlyingSpace>[],
      childNodes: readonly GoFishAST[]
    ): [Map<number, StackPlace>, Map<number, StackPlace>] => {
      const out: [Map<number, StackPlace>, Map<number, StackPlace>] = [
        new Map(),
        new Map(),
      ];
      for (const seg of plan?.segments ?? []) {
        if (!seg.glue) continue;
        const axis = seg.dAxis;
        const nameOf = (k: number) =>
          seg.keys[k] !== undefined
            ? `the part "${seg.keys[k]}"`
            : `part ${k + 1}`;
        const places = stackPlaces(
          seg.idx.map((i) => children[i][axis]),
          seg.baseline
        );
        seg.idx.forEach((i, k) => {
          if (isConstant(places[k].offset)) return;
          const child = childNodes[i];
          if (!(child instanceof GoFishNode) || child.shearAxis !== axis) {
            const what = child instanceof GoFishNode ? child.type : "reference";
            const across = axisName(axis === 0 ? 1 : 0);
            throw new Error(
              `[gofish] stack: ${nameOf(k)} is a ${what}, which has one ` +
                `size along ${axisName(axis)}, but the stack moves it by an ` +
                `offset that changes along ${across}, since some parts are ` +
                `bands whose thickness changes there, so its boundary ` +
                `changes too. A ${what} can't be split along a ` +
                `changing boundary; only a band can. Stack parts that are ` +
                `all bands (ribbon({ x, h })).`
            );
          }
          out[axis].set(i, places[k]);
        });
      }
      return out;
    };

    // The type hook's last composition, read by the claim hook. A node's
    // claim walk resolves its types first (`GoFishNode.resolveExtent`), and
    // the type memo and the claim memo are cleared together, so whenever the
    // claim hook runs, this is the composition behind the current types.
    let layerTypes: ReturnType<typeof composeLayerTypes> | undefined;

    const node: GoFishNode = new GoFishNode(
      {
        type: options.box === true ? "box" : "layer",
        key: options.key,
        // The sharing sets come from the constraints (`planSharing`). A
        // data-valued size (`w: "count"`, the mosaic's `size` wrapper) or
        // position also nests the content on its axis (`nests`).
        resolveSharing: (childNodes, constraints) => {
          const plan = planSharing(constraints, childNodes, resolution(node));
          for (const axis of [0, 1] as const)
            if (nests(axis))
              childNodes.forEach((_, i) => plan.nested[axis].add(i));
          return plan;
        },
        resolveUnderlyingSpace: (
          children: Size<UnderlyingSpace>[],
          _childNodes: readonly GoFishAST[],
          constraints: readonly ConstraintSpec[]
        ) => {
          layerTypes = composeLayerTypes(
            children,
            _childNodes,
            constraints ?? []
          );
          // What the layer reports upward: its content's type, except on an
          // axis with a DATA-valued size (`w: "count"`, #4/#20, the nested
          // mosaic), where the layer is a free magnitude in its parent's unit,
          // a leaf in its parent's set exactly like a rect with `w: "count"`.
          // A layer a DATUM places (`x: datum(5)`) reports that place and
          // size, again as a rect does. Its content is nested in that box
          // (`nests`). A literal size carries no data, so it changes nothing
          // here.
          // On an axis whose content's scale the layer owns (`scales`), it
          // keeps its content's type for its own scope and reports nothing
          // upward, as a coordinate space does: its parent maps none of its
          // values, and to its parent it is a box (`scaleScopes.ts`).
          const ownScale = ([0, 1] as const).map((axis) =>
            !nests(axis) && ownsSpace(node._scales, layerTypes!.resolved[axis])
              ? layerTypes!.resolved[axis]
              : undefined
          ) as [UnderlyingSpace | undefined, UnderlyingSpace | undefined];
          node._ownScale = ownScale;
          const reported = ([0, 1] as const).map((axis) => {
            const dsize = dataSize(axis);
            const at = place(axis);
            if (at !== undefined && isValue(at.at))
              return placedAxis(at, dsize);
            if (ownScale[axis] !== undefined) return UNDEFINED;
            return isValue(dsize)
              ? magnitude(dsize)
              : layerTypes!.resolved[axis];
          }) as Size<UnderlyingSpace>;
          // A layer that reports no y type and orders nothing along y
          // overlays its children's y, so it reads its direction from the
          // y type of the owners it holds, which they do not report
          // (`yFrameIn`). Undefined where it holds none.
          node._heldY = undefined;
          if (isUNDEFINED(reported[1]) && node.axisDir !== 1)
            for (const c of _childNodes) {
              const held =
                c instanceof GoFishNode
                  ? (c._ownScale?.[1] ?? c._heldY)
                  : undefined;
              if (held !== undefined) {
                node._heldY = held;
                break;
              }
            }
          return reported;
        },
        // The claim half: the nest padding on the children's claims, then
        // the layer's plan on each axis.
        resolveExtent: (childExtents, _childSpaces, spaces) => {
          const t = layerTypes;
          if (t === undefined)
            throw new Error("[gofish] layer: claim resolved before its type");
          const fillsRoom = (i: number, axis: 0 | 1) => {
            const c = node.children[i];
            return c instanceof GoFishNode && c.fillsRoom(axis);
          };
          // Each child's own plot claim, before the nest padding.
          const ownPlots = node.children.map((c) =>
            c instanceof GoFishNode ? plotIn(node, c) : c.resolveExtent()
          );
          const overhang = (i: number) => {
            const c = node.children[i];
            return c instanceof GoFishNode ? c.claimedOverhang : 0;
          };
          // A node a nest sizes from its inner whose outline reaches past
          // its box: its claim is no longer its plot.
          const outlinedNest = [...(t.nestPlan?.byDerived ?? [])].some(
            ([i, edges]) => overhang(i) > 0 && edges.some((e) => e.dir === "in")
          );
          const effectiveExtents = applyNestExtentPlan(
            childExtents,
            t.effectiveChildren,
            t.nestPlan,
            fillsRoom,
            { plots: ownPlots, overhang }
          );
          const scale = [
            options.transform?.scale?.x ?? 1,
            options.transform?.scale?.y ?? 1,
          ];
          const refs = resolution(node);
          const ring = node._chromeRing === true;
          // The layer's plan on each axis (`buildPlan`): one solve over
          // every child, by its box, where its constraints place it. Its
          // claim is the envelope of what its children draw there, and its
          // plot the envelope of their plots, leaving out the dressing and
          // the ink. On a grid's track axis it places its cells in their
          // tracks, and its claim is the tracks and gaps (`gridTracks`).
          const plans = ([0, 1] as const)
            .map((axis) =>
              buildPlan(
                node,
                axis,
                claimChildren(axis, effectiveExtents, standInPlacements(axis)),
                node.constraints,
                refs,
                nestedPlacement(axis, refs.operands),
                ring,
                scale[axis]
              )
            )
            .map((plan, axis) =>
              domainPlan(node, axis as 0 | 1, t.resolved[axis], plan)
            ) as [LayerPlan | undefined, LayerPlan | undefined];
          node._claimMemo.plans = plans;
          const session = node.tryGetRenderSession();
          for (const axis of [0, 1] as const) {
            inkChildren[axis] = plans[axis]?.placement.ink ?? new Set();
            dressingChildren[axis] =
              plans[axis]?.placement.dressing ?? new Set();
            if (inkChildren[axis].size > 0 && session !== undefined)
              (session.inkLayers ??= new Set()).add(node);
          }
          const resolved = plans.map((p) => p?.summary?.whole) as [
            Extent | undefined,
            Extent | undefined,
          ];
          // A layer whose children are no stand-ins and have their claims
          // as their plots, with no dressing placed (no child it places is
          // dressing), has its claim as its plot.
          const plotIsClaim =
            !outlinedNest &&
            node.children.every(
              (c) =>
                !(c instanceof GoFishRef) &&
                !(
                  c instanceof GoFishNode &&
                  c.resolvePlotExtent() !== c.resolveExtent()
                )
            ) &&
            plans.every(
              (p) =>
                p === undefined ||
                ![...p.placement.boxes().keys()].some((i) =>
                  p.placement.dressing.has(i)
                )
            );
          const plot = plotIsClaim
            ? resolved
            : (plans.map((p) => p?.summary?.plot) as [
                Extent | undefined,
                Extent | undefined,
              ]);
          // The content's claim, which `layout` solves against the layer's box
          // when the layer is sized. A data-valued size reports the claim of
          // its magnitude instead; the content's claim stays inside the box.
          contentExtents[0] = resolved[0];
          contentExtents[1] = resolved[1];
          // What the layer claims upward. A data-valued size claims its
          // magnitude. A literal size claims its own pixels: the box is a
          // sized node, so its content's σ is its own, and the parent must
          // not solve against the content as if it were data-scaled room.
          // A node's own size is its plot (#1032): its content's chrome
          // and dressing add around it. So its chrome forms are its
          // content's claim and plot, widened to its keyed domain and
          // niced (`plotForms`), and the literal size is solved once
          // as the plot through the registry (`solveFixed`), whose
          // solution `layout` reuses; the node claims the whole at that σ.
          // The node claims its own size and the reach of what dresses it
          // (#493: fixed-size nodes report their size), whether its
          // content fits or overflows it: the one fit (`ScopeRegistry.fit`)
          // warns once where the content's fixed parts need more than the
          // size, and the content draws past it. Where the fit solved a
          // scope, the scope seats the content in the box, so the claim
          // keeps the content's split about its data 0 at that σ; content
          // that maps no domain is laid out in the box from its start edge
          // (`ScopeRegistry.fixedBox`).
          // A literal size on both axes over one declared unit keeps one
          // data unit the same length on x and y (#582): both scopes take
          // the binding σ (`equalizeFixed`), so both are solved before
          // either claim is read. On the axis that did not bind, the node
          // claims its content's size at that σ, which fits inside its own.
          const keyed: KeyedDomains | undefined = session?.keyedDomains;
          const scopes = getScopeRegistry(session);
          const fixedPx = ([0, 1] as const).map((axis) => {
            const size = node.fixedSize(axis);
            return typeof size === "number" ? size : undefined;
          });
          // A claim widened to the keyed domain the node maps, and niced, as
          // its axes are.
          const widen = (axis: 0 | 1, claim: Extent): Extent =>
            node.widenToDomain(axis, t.resolved[axis], claim, !nests(axis));
          for (const axis of [0, 1] as const) {
            const px = fixedPx[axis];
            if (px === undefined) continue;
            const space =
              keyed?.scope(
                node,
                axis,
                t.resolved[axis],
                resolved[axis]!,
                !nests(axis)
              )[0] ?? t.resolved[axis];
            scopes.solveFixed(
              node,
              keyed?.axisKey(node, axis, t.resolved[axis], !nests(axis)),
              { kind: "sized", rootKey: node.key ?? node.type, axis },
              space,
              plotForms(resolved[axis], plot[axis], (claim) =>
                widen(axis, claim)
              ),
              px,
              keyed?.statedSigma(node, axis, t.resolved[axis], !nests(axis))
            );
          }
          if (fixedPx[0] !== undefined && fixedPx[1] !== undefined)
            scopes.equalizeFixed(node, node.key ?? node.type, (axis) =>
              node.tiedUnit(axis)
            );
          // Where the scope seats its content (`seatInScope`, as `layout`
          // does): how far past the node's origin its content's data 0 is.
          // By its baseline, the content keeps its split about its data 0, as
          // the node reports its content's type upward and a parent reads
          // the claim of a type with a data 0 from there: 0. By its box, the
          // content starts at the start edge, so its claim runs from there:
          // its descent at σ.
          const seatShift = ({ solution, space, claim }: FixedSolve) =>
            seatInScope(solution, space).seat.anchor === "baseline"
              ? 0
              : Pwl.at(claim.descent, solution.sigma);
          const fixedClaim = (axis: 0 | 1, px: number): Extent => {
            const solved = scopes.fixedSolve(node, axis);
            if (solved === undefined)
              return Extent(Pwl.constant(scopes.fixedBox(node, axis) ?? px));
            // Its box, with what of it is below its origin: by its
            // baseline, its data 0, which its frame puts `originPx` past the
            // box's low edge (a one-value domain's is centered in the box,
            // `solveScope`); by its box, its box's start.
            const below =
              seatShift(solved) === 0 ? (solved.solution.originPx ?? 0) : 0;
            return Extent(
              Pwl.constant(solved.box - below),
              Pwl.constant(below)
            );
          };
          // Its box moves to the layer's own position (`translate` in
          // `layout`), and what is claimed about that box moves with it.
          const boxes = ([0, 1] as const).map((axis) => {
            const px = fixedPx[axis];
            return px !== undefined
              ? fixedClaim(axis, px)
              : plans[axis]?.summary?.box;
          });
          const at = (axis: 0 | 1, claim: Extent | undefined) => {
            const [to, box] = [place(axis), boxes[axis]];
            return claim === undefined || to === undefined || box === undefined
              ? claim
              : shiftExtent(claim, shiftTo(to, box));
          };
          const claims = ([0, 1] as const).map((axis) => {
            // A size given by data claims its type, and so does a layer at a
            // datum that fills the room it is given.
            if (
              isValue(dataSize(axis)) ||
              (node.ownDatum(axis) && boxes[axis] === undefined)
            )
              return impliedExtent(spaces[axis]);
            if (fixedPx[axis] !== undefined) return at(axis, boxes[axis]);
            // Content whose scale the layer owns is in a σ of its own, which
            // the layer solves in the room it is given (`isScope`): its
            // claim is its content's, which `GoFishNode.resolveExtent`
            // reads as a scope's (the room it takes around its plot).
            return at(axis, resolved[axis]);
          }) as [Extent | undefined, Extent | undefined];
          // A ring's plot is the plot of what it dresses, its first child,
          // which it seats at its origin. (Where its plot is its whole box,
          // `GoFishNode.resolvePlotExtent` reads its claim instead.)
          const dressedPlot = ring
            ? node.dressedBox().resolvePlotExtent()
            : undefined;
          node._plotExtent =
            plotIsClaim && dressedPlot === undefined
              ? undefined
              : (([0, 1] as const).map((axis) =>
                  at(axis, (dressedPlot ?? plot)[axis])
                ) as [Extent | undefined, Extent | undefined]);
          // A node with a size of its own claims that size and what its
          // dressing reaches past it, at the σ it solved. Its box without
          // its dressing is its content's at that σ, widened as its plot is,
          // where the scope seats it: what the chrome around it is laid
          // beside (`GoFishNode.resolveBareExtent`). Undefined where that is
          // its box.
          const bareOn = (axis: 0 | 1): Extent | undefined => {
            const solved = scopes.fixedSolve(node, axis);
            const bare = plans[axis]?.summary?.bare;
            if (
              fixedPx[axis] === undefined ||
              claims[axis] === undefined ||
              solved === undefined ||
              bare === undefined
            )
              return undefined;
            const sigma = solved.solution.sigma;
            const wide = widen(axis, bare);
            const shift = seatShift(solved);
            return at(
              axis,
              Extent(
                Pwl.constant(Pwl.at(wide.ascent, sigma) + shift),
                Pwl.constant(Pwl.at(wide.descent, sigma) - shift)
              )
            );
          };
          const bares: Size<Extent | undefined> =
            fixedPx[0] === undefined && fixedPx[1] === undefined
              ? [undefined, undefined]
              : [bareOn(0), bareOn(1)];
          node._bareExtent =
            bares[0] === undefined && bares[1] === undefined
              ? undefined
              : bares;
          return claims;
        },
        layout: (size, scales, children, node, shape) => {
          // This layer's y direction: its children and constraints are read
          // in this axis order (see `axisDirection.ts`).
          const direction = node.yFrame.direction;
          // Split the incoming single-carrier scale into its two half-channels
          // for the proposal planning below: σ (size slope) feeds sizing and the
          // child σ forwarding; the anchored map feeds `position` constraints and
          // per-child map forwarding. They recombine per child at `child.layout`.
          const inheritedScaleFactors: Size<number | undefined> = [
            scales?.[0]?.sigma,
            scales?.[1]?.sigma,
          ];
          const inheritedPosScales: ConstraintPosScales = [
            scales?.[0]?.map,
            scales?.[1]?.map,
          ];
          // Compute size using dims (w and h) before passing to children. A
          // node's own size is its plot's: what dresses its content adds
          // around it, and a literal size is laid out at the box its claim
          // solved (`ScopeRegistry.fixedBox`).
          const sized = getScopeRegistry(node.tryGetRenderSession());
          // A node that takes its range from its siblings (it owns a scale
          // across them, `GoFishNode.rangeOf`) is laid out at its claim, at
          // the σ it is handed, as they are, and its origin is their data 0.
          const ranged = ([0, 1] as const).map((axis) =>
            node.rangedBox(axis, inheritedScaleFactors[axis])
          );
          size = ([0, 1] as const).map((axis) => {
            const fixed = node.fixedSize(axis);
            const range = ranged[axis];
            if (fixed === undefined && range !== undefined) return range.size;
            return fixed === undefined
              ? size[axis]
              : ((typeof fixed === "number"
                  ? sized.fixedBox(node, axis)
                  : undefined) ??
                  computeSize(fixed, inheritedScaleFactors[axis]!, size[axis]));
          }) as Size;
          // The boxes of sizes in pixels are solved, and hold their ratio.
          if (
            typeof node.fixedSize(0) !== "number" ||
            typeof node.fixedSize(1) !== "number"
          )
            size = node.heldSize(size);

          // The scales this layer hands its children (`solveLayerScales`): on
          // an axis where it is a sized node (a size of its own, or a slot it
          // is given with no frame), it maps the keyed domain of its content
          // into its box, niced when some chart draws an axis over that
          // domain (#659); everywhere else it inherits σ. Every solve goes
          // through the render's one σ-scope registry.
          node.resolveExtent();
          const keyed = node.tryGetRenderSession()?.keyedDomains;
          // Nested content (`nests`) is a set of its own, so its domain is its
          // unit's. Any other content is in this layer's set, whose
          // domain it shares even when it carries no unit (literals).
          const viaSet = (axis: 0 | 1) => !nests(axis);
          const scopes = getScopeRegistry(node.tryGetRenderSession());
          const layerScales = solveLayerScales(
            [node.ownsScopeOn?.(0) === true, node.ownsScopeOn?.(1) === true],
            [node.ownsScaleOn(0), node.ownsScaleOn(1)],
            layerTypes?.resolved,
            contentExtents,
            node._underlyingSpace,
            (axis) => node.isScope(axis),
            size,
            inheritedScaleFactors,
            inheritedPosScales,
            (axis, space, claim) =>
              keyed?.scope(node, axis, space, claim, viaSet(axis)) ?? [
                space,
                claim,
              ],
            scopes,
            node,
            [scopes.fixedSolve(node, 0), scopes.fixedSolve(node, 1)],
            [ranged[0]?.origin, ranged[1]?.origin],
            (axis) => node.tiedUnit(axis),
            keyed &&
              ((axis, space) =>
                keyed.statedSigma(node, axis, space, viaSet(axis)))
          );
          const childScaleFactors = layerScales.sigmas;
          // Every reference as the last `resolveReferences` round resolved
          // it: each placement operand, by key, and the order of the
          // drawing clauses.
          const { operands, keyOf, schedule: relateOrder } = resolution(node);
          const gridC = selectGridConstraint(node.constraints);
          // A grid's cells at the σ they are laid out at
          // (`gridCellSizesAt`): each cell is proposed its track's extent,
          // by the cells' boxes in this layer's plan, as the claim walk
          // sized the tracks (`cellBoxesOf`), and the plan centers it in
          // its track from its laid-out size.
          const gridCellByKey = gridC
            ? gridCellSizesAt(
                gridC,
                keyOf,
                cellBoxesOf(node),
                childScaleFactors
              )
            : undefined;
          // `position` constraints with a datum coordinate resolve against
          // the layer's frame. A child such a constraint places at a datum
          // point gets no map on that axis (`childPosScalesFor`).
          const effectivePosScales = layerScales.frames;
          // A frame with no data 0 measures from the layer's own 0
          // (`GoFishNode.layoutFrames`).
          node.layoutFrames = [0, 1].map(
            (a) =>
              effectivePosScales[a] ??
              (childScaleFactors[a] === undefined
                ? undefined
                : { sigma: childScaleFactors[a]!, originPx: 0 })
          ) as [AxisMap | undefined, AxisMap | undefined];
          // The room each child's position constraints hand it, which it is
          // laid out in: an interval it is pinned across, or its cell
          // (#1059), with the cell's outline as its shape (#1222).
          const spanByKey = buildChildSpans(
            node.constraints,
            keyOf,
            effectivePosScales
          );

          // Where a child's baseline goes on each axis (#773), by the one
          // seating rule (`seatInScope`) in this layer's frame. A free child
          // (a baseline magnitude, e.g. a rect with a data `h`) has no
          // position of its own; its baseline sits at the frame's pixel of
          // data 0, so a signed extent (ascent above, descent below) grows
          // from the axis's 0 on both sides. The frame is the layer's map
          // (`effectivePosScales`): a pinned layer's is the map it shares, a
          // stash's is its own scope, a free layer's has its baseline at local
          // 0, since its parent seats it there, and a layer with no data 0
          // has none (`frameOf`). Unconstrained free children are placed
          // here; constrained ones get the same pixel from the plan, which
          // reads it as its `origin`. A pinned child shares the frame and
          // stays at 0.
          //
          // Place a child no constraint places (`unplacedOnly`: on the axes
          // the constraints left it unplaced) at its seat in this layer's
          // scope (`seatInScope`): its baseline, or, where this layer solved
          // a scope with no data 0, its box at this layer's start edge. So a
          // node with a size of its own starts at its start edge on every
          // axis: a frame with a data 0 seats its content there (`originPx`
          // counts what reaches below data 0), and one without places the
          // box. A label hanging before a chart's first bar then sits inside
          // the chart's box, as one below its bars does (#1032).
          //
          // A seat is a position along this layer's axis order. A child whose
          // y grows upward inside this layer that reads top-down has its
          // baseline seated from the bottom of the band this layer allocated
          // it (`childFrames`, else its own box): its axis starts there, as
          // the root's starts at the bottom of the canvas (`seatInBand`, as
          // `placeRoot` in gofish.tsx). A child that reads top-down hangs from its origin,
          // which is its top, in either kind of layer.
          const childFrames: number[] = new Array(children.length);
          const seatOf = (
            cp: (typeof childPlaceables)[number],
            i: number,
            axis: 0 | 1
          ): { px: number; anchor: "baseline" | "min" } => {
            // A stand-in or a child placed from refs has its origin at this
            // layer's, where the claim walk places it (its `ref` preset), and
            // its box is read off the refs there: it has no seat of its own.
            const child = children[i];
            if (child instanceof GoFishRef || placedFromRefs(child))
              return { px: 0, anchor: "baseline" };
            const { seat } = seatInScope(
              layerScales.scopes[axis],
              child instanceof GoFishNode
                ? child.seatSpace(axis)
                : cp.spaceOn?.(axis)
            );
            // A scope's seat is in this layer's axis order. With no scope a
            // child's baseline is at its own axis start, which, for a child
            // whose y grows upward in a layer that reads top-down, is its
            // band's bottom.
            const fromBand =
              axis === 1 &&
              layerScales.scopes[axis] === undefined &&
              direction === 1 &&
              child.yFrame.direction !== 1;
            if (!fromBand) return seat;
            const band = Number.isFinite(childFrames[i])
              ? childFrames[i]
              : (cp.dims[1].size ?? 0);
            return seatInBand(seat, band, -1);
          };
          const seatChild = (
            cp: (typeof childPlaceables)[number],
            i: number,
            unplacedOnly = false
          ) => {
            for (const axis of [0, 1] as const) {
              if (unplacedOnly && cp.dims[axis].min !== undefined) continue;
              const seat = seatOf(cp, i, axis);
              cp.place(axisName(axis), seat.px, seat.anchor);
            }
          };

          const childPlaceables: ReturnType<
            (typeof children)[number]["layout"]
          >[] = new Array(children.length);

          const layoutPlan = buildLayerConstraintLayoutPlan(
            node.children,
            node.constraints,
            { operands, keyOf }
          );
          // A child skips phase-1 baseline placement only when a positioning
          // operand names the child itself. A nested operand does not: it is
          // a fixed reference into its container, which stays where its own
          // placement puts it unless the container is named too (then the
          // two move together — see `NestedOperand`).
          const constrainedChildren = new Set<number>();
          for (const key of layoutPlan.constrainedKeys) {
            const op = operands.get(key);
            if (op?.direct) constrainedChildren.add(op.child);
          }
          // Where a literal position pins each child's origin, read once. A
          // ring seats its content as any layer seats a child: at its data 0
          // (#1257, #1239), where its frame puts it (`seatInScope`). That is
          // its own origin, the pixel its literal pin names, except in a
          // ring that solves a scope of its own (an owner, whose frame is
          // measured from its parent's data 0 where it takes its range from
          // its siblings, `GoFishNode.rangeOf`).
          const literalSeatsByKey =
            node._chromeRing === true
              ? seatedAtDataZero(
                  seating().seats,
                  node.children[0],
                  layerScales.scopes
                )
              : seating().seats;

          // The σ this layer hands its children on `axis`; 0 where it has
          // none (a scope no data sizes), so its children's claims are
          // constants.
          const sigmaOf = (axis: 0 | 1) => room(childScaleFactors[axis] ?? 0);

          // The room this layer gives the children that are part of its plot
          // (#1257): its own room less how far what dresses its plot (labels
          // beside their marks, an outline drawn from refs, a ring's chrome)
          // reaches past it, its whole claim past its plot claim at the σ it
          // hands its children (`reachPast`). Dressing adds around the plot
          // and never moves it, so the plot is laid out in what dressing
          // leaves. Its dressing and ink are proposed its whole room.
          const plotRooms = ([0, 1] as const).map((axis) => {
            const whole = contentExtents[axis];
            const plot = node._claimMemo.plans[axis]?.plotWhole;
            if (
              !Number.isFinite(size[axis]) ||
              whole === undefined ||
              plot === undefined
            )
              return size[axis];
            const [start, end] = reachPast({ whole, plot }, sigmaOf(axis));
            return room(size[axis] - (start + end));
          }) as Size;
          const ring = node._chromeRing === true;
          const inPlot = (i: number, axis: 0 | 1) =>
            !dressingChildren[axis].has(i) &&
            !inkChildren[axis].has(i) &&
            !(ring && i > 0);
          // A child that fills its room fills it with its box, so the room
          // is less the outline it draws past the box, where its claim
          // counted that outline (`GoFishNode.claimedOverhang`). A child
          // with no claim there, such as a rect over the whole canvas, keeps
          // its box in the room and its outline centered on the edge. An axis
          // with no room (an unsized render) stays without one.
          const boxRoom = (i: number, axis: 0 | 1, given: number) => {
            const c = node.children[i];
            const outline = c instanceof GoFishNode ? c.claimedOverhang : 0;
            return outline === 0 ||
              !Number.isFinite(given) ||
              (c as GoFishNode).resolveExtent()[axis] === undefined
              ? given
              : room(given - 2 * outline);
          };
          // The room to give child `i` for its box to be `box` long, where a
          // nest, a cell or a span states the box: its claim reaches past its
          // box by the outlines drawn in it, at any depth, and it takes them
          // off the room it is given.
          const roomForBox = (i: number, axis: 0 | 1, box: number) => {
            const f = node._claimMemo.plans[axis]?.forms[i];
            if (f === undefined) return boxRoom(i, axis, box);
            const [start, end] = reachPast(
              { whole: f.whole, plot: f.box },
              sigmaOf(axis)
            );
            return boxRoom(i, axis, box + start + end);
          };
          // The room this layer proposes child `i` on `axis`: what the
          // dressing leaves (`plotRooms`) for a part of its plot, and its
          // whole room for anything else.
          const roomOf = (i: number, axis: 0 | 1) =>
            boxRoom(i, axis, inPlot(i, axis) ? plotRooms[axis] : size[axis]);

          // The room of each member of a chain along `axis` that has no size
          // of its own (#1257): its need (its claim at the σ this layer hands
          // its children) plus its share of the slack, what this layer's
          // room leaves past the hull of its content's needs (chrome or
          // labels seated beside a chain included). Each chain splits the
          // slack among its own members that read their room, so two chains
          // side by side (two rows of one width) each fill the room. An
          // `fr(k)` member takes k shares. A member whose room reaches
          // nothing that fills it (`GoFishNode.readsRoom`: a legend, a ring's
          // chrome) takes only its need, and where no member reads its room
          // the slack is left over: each member's room is its need.
          // TODO(#1257): a chain narrower than the hull gets only the
          // hull's slack; its own would need the boxes beside it on its row. This is CSS's
          // `flex: 1 1 auto`. σ is solved from the needs alone, so where the
          // needs fill the room (a scope fitted to it) the slack is 0, and
          // on an axis with no room (an unsized render) the members keep
          // their needs. The chains are read once per claim (`chainsOf`).
          // A member of two chains on one axis takes the first one's room.
          //
          // A part of the plot that no constraint or datum places sits at this
          // layer's origin with the others it overlays: where it reads its
          // room and has a claim, its room runs from its own start, where
          // its claim puts it about that origin, to the end of the plot's
          // room. So it ends where the plot does whatever its own chrome
          // reaches before the origin (an overlaid chart whose tick labels
          // are narrower than its neighbor's), and content that claims none
          // of this σ (a region beside a ref) still fills the plot.
          const chainRoomsOn = (
            axis: 0 | 1
          ): Map<number, number> | undefined => {
            if (!Number.isFinite(size[axis])) return undefined;
            const chains = chainsOf(node, axis, { operands, keyOf });
            const inChain = new Set(
              chains.flatMap((flex) => flex.map((m) => m.child))
            );
            const overlaid: number[] = [];
            for (let i = 0; !ring && i < node.children.length; i++) {
              const c = node.children[i];
              if (
                !constrainedChildren.has(i) &&
                inPlot(i, axis) &&
                c instanceof GoFishNode &&
                !c.ownDatum(axis) &&
                c.readsRoom(axis) &&
                c.resolveExtent()[axis] !== undefined &&
                !inChain.has(i)
              )
                overlaid.push(i);
            }
            if (chains.length === 0 && overlaid.length === 0) return undefined;
            const sigma = sigmaOf(axis);
            const need = (i: number) => {
              if (inkChildren[axis].has(i)) return 0;
              const c = node.children[i];
              const claim =
                c instanceof GoFishNode ? c.resolveExtent()[axis] : undefined;
              return claim === undefined ? 0 : Pwl.at(claim.width, sigma);
            };
            const whole = contentExtents[axis];
            const slack = room(
              size[axis] -
                (whole === undefined ? 0 : Pwl.at(whole.width, sigma))
            );
            const rooms = new Map<number, number>();
            for (const flex of chains) {
              const total = flex.reduce((s, m) => s + m.weight, 0);
              for (const { child, weight } of flex)
                if (!rooms.has(child))
                  rooms.set(
                    child,
                    boxRoom(
                      child,
                      axis,
                      need(child) + (total > 0 ? (slack * weight) / total : 0)
                    )
                  );
            }
            const plot = node._claimMemo.plans[axis]?.plotWhole ?? whole;
            const descentOf = (e: Extent | undefined) =>
              e === undefined ? 0 : Pwl.at(e.descent, sigma);
            const plotDescent = descentOf(plot);
            for (const i of overlaid)
              rooms.set(
                i,
                boxRoom(
                  i,
                  axis,
                  room(
                    plotRooms[axis] +
                      descentOf(
                        (node.children[i] as GoFishNode).resolveExtent()[axis]
                      ) -
                      plotDescent
                  )
                )
              );
            return rooms;
          };
          const chainRooms = [chainRoomsOn(0), chainRoomsOn(1)];

          const layoutChild = (i: number) => {
            const child = children[i];
            const childKey = node.children[i].uid;
            const targetDims = layoutPlan.positionTargetDims.get(childKey);
            // Nest proposal: override the DERIVED node's size from its
            // SOURCE on each derived axis — `outer = inner + 2p` for 'in',
            // `inner = outer − 2p` for 'out'. The source is already laid out
            // (ahead of us in layoutOrder, since the plan orders source before
            // derived). Clamp ≥ 0; non-derived axes keep the normal child
            // proposal, so nest composes with — and wins on its derived axes
            // over — any other proposal.
            // A member of a chain with no size of its own is laid out at
            // its need plus its share of the chain's slack (`chainRooms`).
            // Any other child is proposed this layer's room (its cell, its
            // span, its grid track): a child with a size of its own keeps
            // it, and one without fills it.
            const own: Size<number | undefined> = [
              chainRooms[0]?.get(i),
              chainRooms[1]?.get(i),
            ];
            // A ring's content is part of its plot, so it is proposed what
            // the chrome leaves of the ring's room (`plotRooms`).
            const forBox = (axis: 0 | 1, box: number) =>
              roomForBox(i, axis, box);
            const proposal = childLayoutSizeProposal(
              childKey,
              [roomOf(i, 0), roomOf(i, 1)],
              gridCellByKey,
              spanByKey,
              own,
              shape,
              forBox
            );
            const nestEdges = layoutPlan.nestPlan?.byDerived.get(i);
            const layoutSize = applyNestLayoutProposal(
              proposal.size,
              nestEdges,
              childPlaceables,
              forBox
            );
            const dressed = i === 0 && ring;
            // The shape travels with the room it was proposed with: a room
            // a nest derives from its source, or that a ring's chrome cuts
            // down, is not that room, so it has no shape.
            const childShape =
              nestEdges === undefined && !dressed ? proposal.shape : undefined;
            // Recombine the two forwarding decisions into the single carrier: σ
            // forwards uniformly (childScaleFactors), the anchored map forwards
            // per child (childPosScalesFor — stripped where a constraint consumed
            // the scale). A stripped map keeps the child's σ.
            const seats = literalSeatsByKey.get(childKey) ?? [
              undefined,
              undefined,
            ];
            const childMaps = childPosScalesFor(
              (children[i] as GoFishNode)._underlyingSpace,
              targetDims,
              effectivePosScales,
              seats
            );
            childFrames[i] = layoutSize[1];
            const shearOf = (axis: 0 | 1) =>
              layerTypes?.places[axis].get(i)?.offset;
            const childPlaceable = child.layout(
              layoutSize,
              [
                axisScale(childScaleFactors[0], childMaps[0], shearOf(0)),
                axisScale(childScaleFactors[1], childMaps[1], shearOf(1)),
              ],
              childShape
            );
            if (!constrainedChildren.has(i)) {
              seatChild(childPlaceable, i);
            } else {
              // A literal pin of its origin depends on nothing else, so it
              // places the child now: the children laid out after it (a
              // `ref` into it) read it where it ends up.
              if (seats[0] !== undefined)
                childPlaceable.place("x", seats[0], "baseline");
              if (seats[1] !== undefined)
                childPlaceable.place("y", seats[1], "baseline");
            }
            childPlaceables[i] = childPlaceable;
          };

          // Drawing clauses of `.relate()` run in dependency order around the
          // solve (`relateOrder`): a clause that reads positions lays out
          // after the solve that writes them (#878). Plain children lay out
          // before it, as always.
          for (const i of layoutPlan.layoutOrder) {
            if (!relateOrder.clauses.has(i)) layoutChild(i);
          }
          for (const i of relateOrder.beforeSolve) layoutChild(i);

          if (node.constraints.length > 0) {
            // Constraint-based placement: the placeable of each operand, by
            // its key. A direct operand is its child's placeable (a drawing
            // clause laid out after the solve has none yet); a nested one is
            // a `NestedOperand` rigidly tied to the child that contains it,
            // its container, keyed by that child's uid whether or not the
            // child is an operand too.
            const keyToPlaceable = new Map<
              string,
              (typeof childPlaceables)[number]
            >();
            node.children.forEach((c, i) => {
              // A drawing clause laid out after the solve has no placeable
              // yet, and nothing in the solve can address it.
              if (childPlaceables[i])
                keyToPlaceable.set(c.uid, childPlaceables[i]);
            });
            // A nested operand is a `NestedOperand` held at a fixed offset
            // inside the child that contains it (`gaps`).
            const gaps = new Map<string, [number, number]>();
            for (const [key, op] of operands) {
              if (op.direct) continue;
              // The operand sits at a fixed pixel offset inside its container
              // (`nestedGap`), in this layer's axis order.
              const containerPx = rawPlaceable(childPlaceables[op.child]);
              const gapPx = nestedGap(op, node.children[op.child]);
              const operand = new NestedOperand(
                op.name,
                op.node,
                containerPx,
                gapPx
              );
              keyToPlaceable.set(
                key,
                orientView(
                  operand,
                  direction
                ) as unknown as (typeof childPlaceables)[number]
              );
              // The same offset in this layer's axis order: from the
              // container's start edge to the operand's, which is its top
              // when y reads top-down and its bottom when y grows upward.
              const gap: [number, number] = [
                gapPx[0],
                fromFrameStart(
                  gapPx[1],
                  containerPx.dims[1].size ?? 0,
                  direction
                ) - (direction === 1 ? 0 : (op.node.dims[1].size ?? 0)),
              ];
              gaps.set(key, gap);
            }

            // What the plan reads off layout on `axis` (`PlanInput`), for a
            // child by its index and for a nested operand by its key
            // (`@key`): a target's laid box about its origin (`lo`, `hi`)
            // and plot (`plo`, `phi`; its box where its plot is its box),
            // where a target placed before the solve has its origin (`at`),
            // where this layer's frame seats a child no constraint places
            // (`seat`, `seatInScope`), a nested operand's offset in its
            // container (`gap`), the pixel a literal position seats a
            // child's origin at (`lit`), the pixel of data 0 (`origin`), and
            // the layer's box (`size`).
            // Where the frame a `position` with `in` names sits, as laid
            // out (`InFrame`): its data 0 from the origin of the child of
            // this layer that holds it, and one data unit, in this layer's
            // axis order. A point of a node's frame is at `dir·(σ·v +
            // originPx)` in its local pixels (a node that reads y upward
            // stores it reflected), which each node between moves by its
            // translate.
            const inTargets = new Map<string, GoFishNode>();
            for (const c of node.constraints) {
              const t = inTarget(c, node);
              if (t !== undefined) inTargets.set(t.uid, t);
            }
            const frameAt = (
              uid: string,
              axis: 0 | 1
            ): [number, number] | undefined => {
              const t = inTargets.get(uid);
              const frame = t?.layoutFrames?.[axis];
              if (t === undefined || frame === undefined) return undefined;
              const dirOf = (n: GoFishNode) =>
                axis === 0 ? 1 : n.yFrame.direction;
              // Up to the child that holds `t`, whose own translate is its
              // origin, which the plan adds.
              let px = dirOf(t) * frame.originPx;
              for (let n = t; n.parent !== node; n = n.parent) {
                const tr = n.projectedTranslate(axis);
                if (n.parent === undefined || tr === undefined)
                  return undefined;
                px += tr;
              }
              const dir = axis === 0 ? 1 : direction;
              return [dir * px, dir * dirOf(t) * frame.sigma];
            };
            const inputOf =
              (axis: 0 | 1) =>
              (key: string): number | undefined => {
                if (key === "origin") return effectivePosScales[axis]?.originPx;
                if (key === "size")
                  return Number.isFinite(size[axis]) ? size[axis] : undefined;
                const colon = key.indexOf(":");
                const kind = key.slice(0, colon);
                const who = key.slice(colon + 1);
                if (kind === "in0" || kind === "in1")
                  return frameAt(who, axis)?.[kind === "in0" ? 0 : 1];
                const nestedKey = who.startsWith("@")
                  ? who.slice(1)
                  : undefined;
                if (kind === "gap") return gaps.get(nestedKey!)?.[axis];
                const i = nestedKey === undefined ? Number(who) : undefined;
                const p =
                  i !== undefined
                    ? childPlaceables[i]
                    : keyToPlaceable.get(nestedKey!);
                if (p === undefined) return undefined;
                const lo = p.localAnchor?.(axis, "min");
                const hi = p.localAnchor?.(axis, "max");
                switch (kind) {
                  case "lit":
                    return literalSeatsByKey.get(node.children[i!].uid)?.[axis];
                  case "lo":
                    return lo;
                  case "hi":
                    return hi;
                  // An end of a local span (`spanInput`), or of its box
                  // where that is the span.
                  case "plot0":
                  case "plot1":
                  case "bare0":
                  case "bare1": {
                    const end = kind.endsWith("0") ? 0 : 1;
                    const span = kind.slice(0, -1) as LocalSpan;
                    return p.localSpan?.(span, axis)?.[end] ?? (end ? hi : lo);
                  }
                  case "at": {
                    const min = p.dims[axis].min;
                    return min === undefined || lo === undefined
                      ? undefined
                      : min - lo;
                  }
                  case "seat": {
                    // Seating leaves a child that placed itself where it is.
                    const min = p.dims[axis].min;
                    if (min !== undefined)
                      return lo === undefined ? undefined : min - lo;
                    const seat = seatOf(p, i!, axis);
                    return seat.anchor === "baseline"
                      ? seat.px
                      : lo === undefined
                        ? undefined
                        : seat.px - lo;
                  }
                }
                return undefined;
              };
            // Write the plan's seats back: each placed cell's box start, and
            // its size where the plan sets one, at the σ this layer hands
            // its children, with the inputs measured above.
            const seatByPlan = () => {
              const evaluated = ([0, 1] as const).map((axis) => {
                const seats = node._claimMemo.plans[axis]?.placement.seats;
                if (seats === undefined) return undefined;
                const sigma =
                  effectivePosScales[axis]?.sigma ??
                  childScaleFactors[axis] ??
                  0;
                return {
                  seats,
                  v: evaluate(seats.tape, sigma, inputOf(axis)),
                };
              });
              // Two constraints that place one child at two places are an
              // error: each over-determination the solve kept must agree
              // where layout evaluates it.
              evaluated.forEach((e, axis) => {
                if (e === undefined) return;
                for (const c of e.seats.tape.checks) {
                  const [a, b] = [e.v[c.a], e.v[c.b]];
                  if (!(Math.abs(a - b) <= c.tolerance))
                    throw new Error(
                      `Constraint placement conflict on ${axisName(axis as 0 | 1)}: ` +
                        `${c.owner} asserts ${a}, but ${c.priorOwner} implies ${b}`
                    );
                }
              });
              evaluated.forEach((e, i) => {
                if (e === undefined) return;
                const axis = i as 0 | 1;
                const { seats, v } = e;
                const label = axisName(axis);
                for (const [key, cell] of seats.cells) {
                  const t = keyToPlaceable.get(key);
                  if (t === undefined) continue;
                  const min = v[cell.min];
                  if (cell.sizeStrong && cell.size !== undefined && t.setExtent)
                    t.setExtent(
                      label,
                      { min, max: min + v[cell.size] },
                      cell.sizeOwner
                    );
                  else if (t.pinAnchor) t.pinAnchor(axis, min, "min");
                  else t.place(axis, min, "min");
                }
                for (const [key, { size, owner }] of seats.sizeOnly)
                  keyToPlaceable.get(key)?.setSizeOnly?.(label, v[size], owner);
              });
            };

            applyConstraints(
              node.constraints,
              keyOf,
              keyToPlaceable,
              size,
              effectivePosScales,
              seatByPlan
            );

            // Place any child the constraints left unplaced at its seat
            // (`seatChild`), the same rule as the phase-1 placement in
            // `layoutChild`. A layer without constraints needs no step here:
            // phase 1 already placed every child. A drawing clause that reads the
            // constrained positions is laid out after this (see
            // `relateOrder`), not by a re-layout pass here.
            childPlaceables.forEach((cp, i) => {
              if (cp) seatChild(cp, i, true);
            });
          }

          for (const i of relateOrder.afterSolve) layoutChild(i);

          // Calculate the bounding box of all children (NaN-safe; see
          // foldFinite for why undefined extents are skipped). Each child's
          // box is read once.
          const mins: [(number | undefined)[], (number | undefined)[]] = [
            [],
            [],
          ];
          const maxs: [(number | undefined)[], (number | undefined)[]] = [
            [],
            [],
          ];
          childPlaceables.forEach((cp, i) => {
            const d = cp.dims;
            // A child that is ink on an axis draws there but takes no room
            // in this box, as it takes none in the claim (`placeByClaims`).
            for (const axis of [0, 1] as const) {
              if (inkChildren[axis].has(i)) continue;
              mins[axis].push(d[axis].min);
              maxs[axis].push(d[axis].max);
            }
          });
          // A layer's box covers the cells its regions give its children
          // (`cellSpans`), whatever the children draw in them.
          const cells = cellSpans(
            node.constraints,
            effectivePosScales,
            (r, axis) => {
              const op = operands.get(keyOf(r));
              return !(op?.direct && inkChildren[axis].has(op.child));
            }
          );
          for (const axis of [0, 1] as const)
            for (const [lo, hi] of cells[axis]) {
              mins[axis].push(lo);
              maxs[axis].push(hi);
            }
          // A chart's frame covers its niced domain (`domainSpan`).
          for (const axis of [0, 1] as const) {
            const domain = node.domainSpan(axis);
            if (domain === undefined) continue;
            mins[axis].push(domain[0]);
            maxs[axis].push(domain[1]);
          }
          // A size in a scale, a share of the scope around it (`w: fr(2)`) or
          // data, is what that scale draws it at, however little of it the
          // layer's children cover.
          const sizes = ([0, 1] as const).map((axis) => {
            const fixed = node.fixedSize(axis);
            if (typeof fixed === "number") return fixed;
            return node.sizedInScale(axis) && Number.isFinite(size[axis])
              ? size[axis]
              : undefined;
          });
          const hull = ([0, 1] as const).map((axis) => {
            const lo = foldFinite(mins[axis], Math.min);
            const hi = foldFinite(maxs[axis], Math.max);
            // A node with a literal size has that size as its plot (#1032:
            // `w`/`h` are the plot) whatever its marks cover, as its claim
            // has (`fixedClaim`). Where it solved a scope, its box is the
            // box that scope solved (`ScopeRegistry.solveFixed`), whose low
            // edge is its frame's 0 (`originPx` is measured from there): a
            // glyph whose marks fill only part of a shared domain keeps its
            // whole size, so it sits on its own baseline. Under equal
            // measure (#582) that box is its content's on the axis that did
            // not bind (`ScopeRegistry.equalizeMeasure`). Where its content
            // maps no domain it solves none, and its box covers its size
            // from the screen start of what it holds (below). The size is
            // the literal one: what reaches past it (a stroke) adds around
            // it, as it does for any box.
            const px = sizes[axis];
            if (typeof px !== "number") return [lo, hi];
            const solved = scopes.fixedSolve(node, axis);
            if (solved !== undefined)
              return [Math.min(lo, 0), Math.max(hi, solved.box)];
            // Content that maps no data on an axis has no axis order there,
            // so it reads in screen order: from the left, and from the top.
            // On a y that points up (`direction === -1`) the top is the high
            // end, so the box reaches down from the top of what it holds.
            if (axis === 1 && direction === -1)
              return [Math.min(lo, hi - px), hi];
            return [lo, Math.max(hi, lo + px)];
          });
          const [minX, maxX] = hull[0];
          const [minY, maxY] = hull[1];
          const scaleX = options.transform?.scale?.x ?? 1;
          const scaleY = options.transform?.scale?.y ?? 1;

          // Its box, at its own position: a box with a size has that size,
          // however far its content draws past it.
          const translate = (
            axis: 0 | 1,
            min: number,
            max: number
          ): number | undefined => {
            const to = place(axis);
            if (to === undefined) return undefined;
            const box = sizes[axis] === undefined ? max - min : size[axis];
            const px = computeAesthetic(
              to.at,
              posFn(inheritedPosScales[axis]),
              undefined
            )!;
            return px - to.before * box - min;
          };

          return {
            // Store only the local box `(min, size)`; the `dims` getter derives
            // center/max from it via `localAnchorPoint` (`size = max − min ≥ 0`,
            // both ends from the same child fold). Writing them here was dead —
            // every consumer reads `.dims`, and layer's own render ignores
            // `intrinsicDims` entirely (#39 stage 3).
            intrinsicDims: [
              { min: minX, size: maxX - minX },
              { min: minY, size: maxY - minY },
            ],
            transform: {
              translate: [translate(0, minX, maxX), translate(1, minY, maxY)],
              scale: [scaleX, scaleY],
            },
          };
        },
        // IR lowering — mirror of the box/layer render. #39 stage 6d: the box's
        // subtree is flattened to absolute-transform display objects (seeded at
        // the box's own baked absolute translate) and each is lowered at that
        // absolute transform — no per-container `toPixel` closure. z-order is
        // resolved by the shared bake walk exactly as the root bake does. A
        // non-identity scale can't fold into coordinates, so it stays a `group`
        // item wrapping the children.
        lower: (
          { intrinsicDims, transform, coordinateTransform },
          _children,
          node
        ) => {
          const scaleX = options.transform?.scale?.x ?? 1;
          const scaleY = options.transform?.scale?.y ?? 1;
          const [tx, ty] = displayTranslate(transform);
          // A `box` is a coordinate-transform barrier: its children render in
          // linear box-local space, and inside a coordinate space the box is
          // placed as a text is: one point of it goes through the transform,
          // and the box moves with it, upright and unscaled (`placedShift`).
          // That point is the one its position names: on an axis where it
          // is placed by its start (`x`, `y`), its start, and elsewhere its
          // center. Its box here is in the display frame, where a y that
          // points up runs from its end.
          const isBox = node.type === "box";
          const pinned = (axis: 0 | 1): number => {
            const { min = 0, size = 0 } = intrinsicDims?.[axis] ?? {};
            const along = dims[axis].min !== undefined ? 0 : 0.5;
            const flipped = axis === 1 && node.yFrame.direction === -1;
            const t = axis === 0 ? tx : ty;
            return t + min + size * (flipped ? 1 - along : along);
          };
          const [shiftX, shiftY] = isBox
            ? placedShift(coordinateTransform, [pinned(0), pinned(1)])
            : [0, 0];
          const [wrapTx, wrapTy] = [tx + shiftX, ty + shiftY];
          const childCoord = isBox ? undefined : coordinateTransform;

          // Seed the subtree bake at the box's absolute translate only — scale
          // is applied by the group below, not folded into coordinates.
          const childItems = bakeChildren(node, [wrapTx, wrapTy]).flatMap((d) =>
            d.node.INTERNAL_lower(childCoord, d.transform)
          );

          if (scaleX === 1 && scaleY === 1) return childItems;

          // Scale about the box's pixel origin: p ↦ origin + s·(p − origin).
          const outer = node.getRenderSession().toPixel!;
          const [ox, oy] = outer([wrapTx, wrapTy]);
          return [
            {
              kind: "group",
              transform: {
                translate: [ox * (1 - scaleX), oy * (1 - scaleY)],
                scale: [scaleX, scaleY],
              },
              children: childItems,
            },
          ];
        },
      },
      children
    );
    node.claimWalk = {
      ink: inkChildren,
      dressing: dressingChildren,
      seating,
      // Both read live: a `dims` option names its axes only once the scopes
      // around the layer are known (`deferAxisDims`), and then sets them.
      place,
      ownSize: (axis) => node.fixedSize(axis),
      parts: (axis) => {
        node.resolveUnderlyingSpace();
        return layerTypes?.parts[axis];
      },
      plan: (axis) => {
        node.resolveExtent();
        return node._claimMemo.plans[axis];
      },
    };
    // Give it its own box, and defer the axis-name-keyed `dims` option to
    // the resolveAliases pass.
    own.bind(node);
    // A size of its own makes it a scope of its own there, except a
    // data-valued size whose content is in the unit it is sized in: that
    // size is a magnitude its parent's σ maps, so the content is drawn at
    // that σ, and only content in another unit is fitted to the box.
    //
    // TODO(#528): declared shortcut. The unit comparison is here because a
    // scale is handed to a box as a bare number with no unit. When scales
    // are handed down keyed by unit, a node draws a unit with the scale it
    // is handed for it and fits a unit only when handed none, and this
    // branch goes away.
    node.ownsScopeOn = (axis) => {
      if (node.fixedSize(axis) === undefined) return false;
      if (!isValue(dataSize(axis))) return true;
      const unit = unitKeyOf(layerTypes?.resolved[axis]);
      return (
        unit === undefined || unit !== unitKeyOf(node._underlyingSpace?.[axis])
      );
    };
    // Like a chart, a layer that owns scales draws their axes and its color
    // legend, by its own `axes` and `legend` options.
    node._scales = options.scales;
    if (startsScope(options.scales)) {
      node._chartAxes = options.axes ?? true;
      node._chartLegend = options.legend;
    }
    node.setBackground(await builtPage(options.background));
    // Default zBelow(connector, operand) for relational marks (line/ribbon/…)
    // found anywhere in this layer's subtree, kept apart so a later
    // `.relate()` keeps them (see `applyRelationalZBelowDefaults`).
    node._paintDefaults = applyRelationalZBelowDefaults(node, children);
    // `alignment` is the relate it stands for: one align over every child.
    if (options.alignment !== undefined)
      await node.INTERNAL_relate([
        Constraint.align(options.alignment, childSlots(node)),
      ]);
    return applyFilter(node, filter);
  }
);
