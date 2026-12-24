// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Underlying Space — /internals/core/underlying-space
// </gofish-wiki>

import { type Size } from "../dims";
import { getValue, isValue } from "../data";
import type { Point } from "../geometry/outline";
import { inItsBox, type Ring } from "../geometry/ring";
import { isPositionInterval, type PositionRegion } from "./position";
import { compilePlacementCoordinate } from "./placementLowering";
import { numbers } from "../solver/arith";
import type { UnderlyingSpace } from "../underlyingSpace";
import { mapsDomain, type Extent } from "../extent";
import { DEFAULT_CANVAS_SIZE } from "../length";
import type { AxisMap } from "../domain";
import type { GoFishNode } from "../_node";
import {
  frameOf,
  scopeFrame,
  seatInScope,
  type FixedSolve,
  type ScopeRegistry,
  type ScopeSolution,
} from "../solver/scopes";
import type { ConstraintSpec } from ".";
import type { GridConstraint } from "./grid";
import {
  type ConstraintPosScales,
  type ConstraintRef,
  type KeyOf,
  type ResolvedOperands,
} from "./shared";
import { buildNestPlan, type NestPlan, type NestPlanChild } from "./nestPlan";
import { isNestConstraint } from "./nest";
import { isZOrderConstraint } from "./zorder";

/**
 * The set of operand keys whose position or extent is owned by geometric constraints
 * (`align` / `distribute` / `position` / `nest` / `grid`). Used by
 * `layer.tsx` to decide which children skip phase-1 baseline placement. z-order
 * constraints don't position, so they are excluded.
 *
 * `nest` is special: only the inner child (`children[1]`) skips baseline
 * placement. The outer child (`children[0]`) is baseline-placed first; the
 * placement solver reads that position to center the inner child inside it. */
export function getPositioningConstraintRefs(
  constraints: readonly ConstraintSpec[],
  keyOf: KeyOf
): Set<string> {
  const keys = new Set<string>();
  for (const c of constraints) {
    if (isZOrderConstraint(c)) continue;
    if (isNestConstraint(c)) {
      keys.add(keyOf(c.children[1]));
      continue;
    }
    // grid: every cell is placed by the placement solver, so all skip phase-1
    // baseline.
    for (const ref of c.children) if (ref) keys.add(keyOf(ref));
  }
  return keys;
}

export type LayerConstraintLayoutPlan = {
  /** Children skipped by phase-1 baseline placement because a positioning
   *  constraint owns their placement/extent. */
  constrainedKeys: Set<string>;
  /** Nest dependency/order plan, if any nest derives size. */
  nestPlan: NestPlan | undefined;
  /** Child layout order, source-before-derived for nest dependencies. */
  layoutOrder: number[];
  /** Per-child datum-position target axes; those axes consume a posScale. */
  positionTargetDims: Map<string, Set<0 | 1>>;
};

/** Build the declaration-order-independent child layout plan for a constrained
 *  layer. This packages the pure planning artifacts that the layer executes:
 *  phase-1 placement skipping, nest source-before-derived order, and
 *  datum-position scale consumption. */
export function buildLayerConstraintLayoutPlan(
  childNodes: readonly NestPlanChild[],
  constraints: readonly ConstraintSpec[],
  resolved: ResolvedOperands
): LayerConstraintLayoutPlan {
  const nestPlan = buildNestPlan(childNodes, constraints, resolved);
  return {
    constrainedKeys:
      constraints.length > 0
        ? getPositioningConstraintRefs(constraints, resolved.keyOf)
        : new Set<string>(),
    nestPlan,
    layoutOrder:
      nestPlan?.order ?? Array.from({ length: childNodes.length }, (_, i) => i),
    positionTargetDims: buildPositionTargetDims(constraints, resolved.keyOf),
  };
}

/** The room a layer's `position` constraints give one child: its span per
 *  axis, and the shape of its cell when the cell has an outline. */
export type ChildSpan = {
  span: Size<number | undefined>;
  shape?: Ring;
};

/**
 * The room each child is laid out in, from a layer's `position`
 * constraints, in one walk of them: per axis, the pixel length of each
 * interval that pins it there, and of the cell a `region` gives it there (a
 * {@link PositionRegion}: a `partition`'s cell); and the cell's outline as
 * its shape (#1222, `geometry/ring.ts`), when the cell has one (a hexagon
 * of `Binning.hex`, a cell of `Binning.voronoi`). `posScales` are the scales the
 * layer resolves its position constraints against; a datum edge with no
 * scale gives nothing.
 *
 * An interval coordinate `[min, max]` pins both edges of its target, so it
 * DETERMINES the target's extent on that axis (`lowerPositionPlacement`).
 * This is the top-down side of that pin: the target is laid out in the span
 * it will be pinned across, so its content fills the span (a scatter's
 * range), rather than being laid out in the whole layer and then stretched
 * or shrunk by the pins. A cell is not a pin: the target is laid out in its
 * length and then centered in it (`lowerPositionPlacement`), so a mark with
 * no size of its own there fills it and one with a size of its own sits in
 * its middle.
 *
 * The outline maps through `posScales` as the cell's span does, and is
 * given in the frame of its own box, with its corner at `[0, 0]`.
 */
export function buildChildSpans(
  constraints: readonly ConstraintSpec[],
  keyOf: KeyOf,
  posScales: ConstraintPosScales
): Map<string, ChildSpan> | undefined {
  const byKey = new Map<string, ChildSpan>();
  const entry = (key: string): ChildSpan => {
    let cur = byKey.get(key);
    if (cur === undefined) {
      cur = { span: [undefined, undefined] };
      byKey.set(key, cur);
    }
    return cur;
  };
  for (const c of constraints) {
    // A span read in another node's frame (`in`) is not this layer's to
    // size: its pins set the child's extent once that frame is laid out.
    if (c.type !== "position" || c.in !== undefined) continue;
    for (const axis of [0, 1] as const) {
      const coord = axis === 0 ? c.x : c.y;
      const edges = isPositionInterval(coord) ? coord : c.region?.spans[axis];
      if (edges === undefined) continue;
      const a = compilePlacementCoordinate(numbers, edges[0], posScales[axis]);
      const b = compilePlacementCoordinate(numbers, edges[1], posScales[axis]);
      if (a === undefined || b === undefined) continue;
      for (const ref of c.children)
        if (ref) entry(keyOf(ref)).span[axis] = Math.abs(b - a);
    }
    // With no frame on an axis, the cell has no place: its span gives no
    // room there either.
    const outline = c.region?.outline;
    if (
      outline === undefined ||
      posScales[0] === undefined ||
      posScales[1] === undefined
    )
      continue;
    const ring: Point[] = outline.map(([vx, vy]) => {
      const x = compilePlacementCoordinate(numbers, vx, posScales[0]);
      const y = compilePlacementCoordinate(numbers, vy, posScales[1]);
      // A corner that is not a number throws as it maps; one that maps off
      // the plane (an infinite value) would put it in what the child draws,
      // so it is an error, not a guess.
      const bad = [x, y].findIndex(
        (p) => p === undefined || !Number.isFinite(p)
      );
      if (bad >= 0)
        throw new Error(
          `a cell's outline on ${bad === 0 ? "x" : "y"} does not map to ` +
            `pixels: its corner [${getValue(vx)}, ${getValue(vy)}] maps to ` +
            `[${x}, ${y}].`
        );
      return [x!, y!] as const;
    });
    const shape = inItsBox(ring).ring;
    for (const ref of c.children) if (ref) entry(keyOf(ref)).shape = shape;
  }
  return byKey.size === 0 ? undefined : byKey;
}

/**
 * The pixels each cell a layer's regions give its children spans, per axis
 * (a `partition`'s cells), for a cell with a child that takes room there
 * (`takesRoom`). A layer's box covers its cells whole, whatever its children
 * draw in them, as its claim does (`placeByClaims`): a band through the rows
 * over a cell's line ends at the last row, before the last cell does.
 */
export function cellSpans(
  constraints: readonly ConstraintSpec[],
  posScales: ConstraintPosScales,
  takesRoom: (ref: ConstraintRef, axis: 0 | 1) => boolean
): [[number, number][], [number, number][]] {
  const out: [[number, number][], [number, number][]] = [[], []];
  for (const c of constraints) {
    if (c.type !== "position" || c.in !== undefined) continue;
    for (const axis of [0, 1] as const) {
      const edges = c.region?.spans[axis];
      if (
        (axis === 0 ? c.x : c.y) !== undefined ||
        edges === undefined ||
        !c.children.some((r) => r && takesRoom(r, axis))
      )
        continue;
      const a = compilePlacementCoordinate(numbers, edges[0], posScales[axis]);
      const b = compilePlacementCoordinate(numbers, edges[1], posScales[axis]);
      if (a !== undefined && b !== undefined)
        out[axis].push([Math.min(a, b), Math.max(a, b)]);
    }
  }
  return out;
}

/** Choose the concrete size proposed to one child in a layer.
 *
 * Priority is explicit and single-owner:
 *   1. grid: each cell is proposed ITS (column, row) track's extent (its cells'
 *      boxes at the layer's σ, `gridCellSizesAt`), keyed by the child's key
 *      (its uid, `keyOf`), on each
 *      axis where its track has one, and the layer's box on any other;
 *   2. its room in a chain (`own`, where defined): a member of a chain with
 *      no size of its own is proposed its need (its claim at the layer's σ)
 *      plus its share of its chain's slack (`chainRooms` in `layer`, #1257);
 *   3. default layer box: any other child is proposed the layer's room, or
 *      what dressing leaves of it for a part of its plot (`plotRooms` in
 *      `layer`). A child with a size of its own keeps it, and one without
 *      fills the room.
 *
 * A span (`spanByKey`, {@link buildChildSpans}) then owns the axes it
 * spans: an interval's pins set the child's extent there, and a cell is the
 * room the child is laid out in, whatever else proposed one.
 *
 * The shape the child is laid out in (see `Layout` in `_node.ts`) travels
 * with its room: the layer's own shape with the layer's box, its cell's
 * outline with its cell's span, and none with any other room (a grid cell,
 * its own share, a span with no outline).
 *
 * Nest proposals apply after this, because they derive a child from an already
 * laid-out source and therefore override only the derived axes. */
export function childLayoutSizeProposal(
  childKey: string | undefined,
  layerSize: Size,
  gridCellByKey: Map<string, Size<number | undefined>> | undefined,
  spanByKey?: Map<string, ChildSpan>,
  own: Size<number | undefined> = [undefined, undefined],
  layerShape?: Ring,
  // A cell and a span state the child's box: the room to propose for it.
  roomForBox: (axis: 0 | 1, box: number) => number = (_, box) => box
): { size: Size; shape?: Ring } {
  const roomOr = (axis: 0 | 1, box: number | undefined, given: number) =>
    box === undefined ? given : roomForBox(axis, box);
  let size: Size = layerSize;
  let shape: Ring | undefined = layerShape;
  if (
    gridCellByKey !== undefined &&
    childKey !== undefined &&
    gridCellByKey.has(childKey)
  ) {
    const cell = gridCellByKey.get(childKey)!;
    size = [roomOr(0, cell[0], layerSize[0]), roomOr(1, cell[1], layerSize[1])];
    shape = undefined;
  } else if (own[0] !== undefined || own[1] !== undefined) {
    size = [own[0] ?? size[0], own[1] ?? size[1]];
    shape = undefined;
  }
  const room = childKey !== undefined ? spanByKey?.get(childKey) : undefined;
  if (room !== undefined) {
    size = [roomOr(0, room.span[0], size[0]), roomOr(1, room.span[1], size[1])];
    shape = room.shape;
  }
  return { size, shape };
}

export type LayerScales = {
  /** Per axis: the layer's frame, the map its children sit in
   *  (`seatInScope`) and its datum positions resolve against. */
  frames: ConstraintPosScales;
  /** Per axis: the σ the layer hands its children. */
  sigmas: Size<number | undefined>;
  /** Per axis: the scope the layer seats its children in (`seatInScope`):
   *  the scope it solved there, or the frame it inherits. */
  scopes: Size<ScopeSolution | undefined>;
};

/**
 * The scales a layer hands its children, under the one rule of #1114: a
 * SIZED node solves σ, and every other node inherits it. A layer is sized on
 * an axis when its size there is given to it rather than computed from σ:
 *
 *   - it has a size of its own (`ownSize`): a literal `w`/`h`, or a
 *     data-valued one, whose box its parent's σ sizes and whose content it
 *     maps into that box;
 *   - or it owns its content's scale there (`ownsScale`, from `scales`):
 *     its parent maps none of its values, so it maps its own domain into
 *     its box whatever map its parent hands it. Given no room there, it
 *     maps it into the default canvas, as the render root does with no
 *     render size, and grows to hold its claim;
 *   - or its room is given to it from outside its content (`isScope`: a
 *     region's cell, a `tile` cell, pinned data in a slot, a facet panel).
 *     Its box is that room;
 *   - or nothing above it solved a σ to hand it (`handedSigmas` is
 *     undefined): it is the top of its space, and its box is the size it is
 *     given.
 *
 * A child its parent places at a datum is not sized: its position is a
 * value in its parent's frame, so it inherits its parent's σ, as a scatter's
 * glyphs do. So is a spread of magnitudes along its direction: its parts are
 * parts of one chain claim, solved by the sized node above it.
 *
 * A sized node maps its keyed domain (the domain of its content's unit in its
 * space, see `keyedDomains.ts`) into its size: `scope` widens its claim to
 * the domain and nices it when an axis is drawn over it
 * (`KeyedDomains.scope`), and the result is fitted once to its size through
 * the registry (`ScopeRegistry.fit`, which warns when its fixed parts need
 * more than the size). Its frame is the solved scope's. A node that solves
 * both axes here keeps equal measure (#582) through the registry's one
 * operation (`ScopeRegistry.equalizeMeasure`), as the render root does.
 * Every other axis inherits σ, and its frame follows from its type
 * ({@link frameOf}).
 */
export function solveLayerScales(
  ownSize: Size<boolean>,
  ownsScale: Size<boolean>,
  // The layer's content: the types its children compose to and their claim.
  // For a data-valued size this is the content inside the box, not the
  // magnitude the layer reports.
  contentSpaces: Size<UnderlyingSpace> | undefined,
  contentExtents: Size<Extent | undefined>,
  // What the layer reports upward, whose frame it has when it inherits.
  reported: Size<UnderlyingSpace> | undefined,
  // Per axis: its room is given to it from outside its content
  // (`GoFishNode.isScope`). Read last, only when the other conditions leave
  // it to decide.
  isScope: (axis: 0 | 1) => boolean,
  layerSize: Size,
  handedSigmas: Size<number | undefined>,
  handedMaps: ConstraintPosScales,
  scope: (
    axis: 0 | 1,
    space: UnderlyingSpace | undefined,
    claim: Extent
  ) => [UnderlyingSpace | undefined, Extent | undefined],
  scopes: ScopeRegistry,
  // The layer, whose slot its content is fitted to (`ScopeRegistry.fit`).
  node: GoFishNode,
  // Per axis: the scope a literal size solved in the claim walk.
  fixed: Size<FixedSolve | undefined> = [undefined, undefined],
  // Per axis: how far the layer's origin is past the start of its box,
  // where that is not where its scope puts its data 0: a node that takes its
  // range from its siblings has its origin at their data 0
  // (`GoFishNode.rangeOf`), so the frame of the scope it solves is measured
  // from there.
  origin: Size<number | undefined> = [undefined, undefined],
  // Per axis: the tied unit the layer maps alone there
  // (`KeyedDomains.tiedUnitOf`), for equal measure.
  tiedUnit?: (axis: 0 | 1) => string | undefined,
  // Per axis: the σ its scope's `scales` fixes for the domain its content
  // maps (an entry's `size`, `KeyedDomains.statedSigma`), if any.
  stated?: (
    axis: 0 | 1,
    space: UnderlyingSpace | undefined
  ) => number | undefined
): LayerScales {
  const frames: [AxisMap | undefined, AxisMap | undefined] = [
    undefined,
    undefined,
  ];
  const sigmas: Size<number | undefined> = [handedSigmas[0], handedSigmas[1]];
  const seatScopes: [ScopeSolution | undefined, ScopeSolution | undefined] = [
    undefined,
    undefined,
  ];

  // Per axis: the scope the layer solves there, and whether it solves it
  // here (else a literal size solved it in the claim walk).
  const solves: [FixedSolve | undefined, FixedSolve | undefined] = [
    undefined,
    undefined,
  ];
  const solvedHere = [false, false];
  for (const axis of [0, 1] as const) {
    const content = contentSpaces?.[axis];
    const sized =
      ownSize[axis] ||
      ownsScale[axis] ||
      (handedMaps[axis] === undefined &&
        (handedSigmas[axis] === undefined || isScope(axis)));
    const claim = contentExtents[axis];
    // The room it maps its domain into: the size it is given, or, for a
    // node that owns its content's scale and is given none, the default
    // canvas, which is no limit (the render root's rule, `gofish.tsx`).
    const given = Number.isFinite(layerSize[axis]);
    const room = given
      ? layerSize[axis]
      : ownsScale[axis]
        ? DEFAULT_CANVAS_SIZE
        : undefined;
    // A claim that maps no domain (content that is only fixed boxes) has
    // nothing to solve: the layer inherits.
    if (!sized || room === undefined || !mapsDomain(content, claim)) continue;
    // A literal size was solved once in the claim walk (`solveFixed`); any
    // other sized node solves here, against the size it is given.
    if (fixed[axis] !== undefined) {
      solves[axis] = fixed[axis];
      continue;
    }
    const [space, nicedClaim] = scope(axis, content, claim);
    const fitted = scopes.fit(
      { kind: "sized", rootKey: node.key ?? node.type, axis },
      node,
      space,
      nicedClaim,
      { px: room, limit: given, unit: node.measuredIn(axis) },
      stated?.(axis, content)
    );
    const solution = fitted?.scope;
    solvedHere[axis] = true;
    solves[axis] = solution &&
      nicedClaim && {
        key: undefined,
        solution,
        claim: nicedClaim,
        space,
        // The size it is given, whatever its content claims (`fit`), or
        // the box the default canvas grew to.
        box: given ? layerSize[axis] : fitted!.box,
      };
  }
  // Equal measure (#582): a node that solves both axes here keeps one data
  // unit the same length on x and y where both are in one declared unit or
  // one tied unit, as the render root and a node with a literal size on
  // both do (`equalizeFixed`, whose solves arrive here equalized).
  const solved =
    solvedHere[0] && solvedHere[1]
      ? scopes.equalizeSolves(node.key ?? node.type, solves, tiedUnit)
      : undefined;
  if (solved !== undefined) [solves[0], solves[1]] = solved;
  scopes.laidOut(node, layerSize, solves);
  for (const axis of [0, 1] as const) {
    const s = solves[axis];
    const solved = s?.solution && fromOrigin(s.solution, origin[axis] ?? 0);
    if (solved !== undefined) {
      sigmas[axis] = solved.sigma;
      frames[axis] = scopeFrame(solved);
      seatScopes[axis] = solved;
      continue;
    }
    frames[axis] = frameOf(reported?.[axis], {
      sigma: sigmas[axis],
      map: handedMaps[axis],
    });
    seatScopes[axis] = frames[axis];
  }
  return { frames, sigmas, scopes: seatScopes };
}

/** `scope` measured from a point `offset` px past the start of its box. */
const fromOrigin = (scope: ScopeSolution, offset: number): ScopeSolution =>
  offset === 0
    ? scope
    : scope.originPx === undefined
      ? { ...scope, startPx: scope.startPx - offset }
      : { ...scope, originPx: scope.originPx - offset };

/** Select the layer's single grid constraint, if any.
 *
 * A grid sizes its tracks under the (max, +) rule (`gridTracks`) and
 * composes with sibling constraints: its per-track claim participates in
 * sizing, and its cell-center pins solve jointly with any align/position/z-order
 * on the same layer. At most one grid per layer: two track partitions on one
 * layer would be source-order-sensitive, so a second one is an error. */
export function selectGridConstraint(
  constraints: readonly ConstraintSpec[]
): GridConstraint | undefined {
  let selected: GridConstraint | undefined;
  for (const constraint of constraints) {
    if (constraint.type !== "grid") continue;
    if (selected !== undefined) {
      throw new Error(
        "Constraint.grid proposal conflict: a layer may have at most one grid constraint"
      );
    }
    selected = constraint;
  }
  return selected;
}

/** Per-child axes whose placement is owned by datum-valued *point* position
 * constraints. Those children must not also receive the same posScale from the
 * enclosing layer: the constraint consumes the scale to place them. Literal
 * pixel positions are deliberately excluded because they do not consume a data
 * scale, so the child may still need that scale for its own geometry. Interval
 * (`[min, max]`) coordinates are also excluded — `isValue` is false for the
 * array — matching the pre-unification span behavior, where the target still
 * received the layer scale for its own geometry. */
export function buildPositionTargetDims(
  constraints: readonly ConstraintSpec[],
  keyOf: KeyOf
): Map<string, Set<0 | 1>> {
  const collected = new Map<string, Set<0 | 1>>();
  for (const constraint of constraints) {
    if (constraint.type !== "position") continue;
    for (const ref of constraint.children) {
      const key = keyOf(ref);
      const dims = collected.get(key) ?? new Set<0 | 1>();
      if (constraint.x !== undefined && isValue(constraint.x)) dims.add(0);
      if (constraint.y !== undefined && isValue(constraint.y)) dims.add(1);
      if (dims.size > 0) collected.set(key, dims);
    }
  }
  return new Map(
    [...collected.entries()].sort(([a], [b]) => a.localeCompare(b))
  );
}

/** Decide which data→pixel scales a child receives from an enclosing layer:
 * the map the one seating rule hands it in the layer's frame
 * (`seatInScope`). A child whose placement a datum-valued position
 * constraint owns gets none, so a constrained tick never sees the scale that
 * placed it. */
export function childPosScalesFor(
  childSpace: Size<UnderlyingSpace> | undefined,
  targetDims: Set<0 | 1> | undefined,
  frames: ConstraintPosScales,
  seats: readonly [number | undefined, number | undefined] = [
    undefined,
    undefined,
  ]
): ConstraintPosScales {
  const pick = (dim: 0 | 1) => {
    if (targetDims?.has(dim)) return undefined;
    const map = seatInScope(frames[dim], childSpace?.[dim]).childMap;
    // A child whose origin the layer pins at a literal pixel shares the
    // frame from there: its own 0 is that pixel.
    const seat = seats[dim];
    return map === undefined || seat === undefined || seat === 0
      ? map
      : { ...map, originPx: map.originPx - seat };
  };
  return [pick(0), pick(1)];
}
