// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Labels — /internals/frontend/labels
// </gofish-wiki>

/**
 * The label chooser: the post-solve step that places the labels whose
 * `placement` is a `Placement` strategy. Like `overlap` (`constraints/overlap.ts`)
 * it is not a difference constraint, so the placement solver never sees it:
 * the label layer runs it after the solve, when the labeled marks are placed
 * and can be read through their `ref()` stand-ins.
 *
 * For each `.label()` call, its labels are taken in data order, and each
 * takes its strategy's first candidate whose box covers no obstacle: the
 * marks the labels of this layer (one chart's) describe (the label's own
 * mark is read as its outline only), the labels already placed (by this
 * step, or by the solve for a position string; a hidden one takes no room),
 * and the nodes in the call's `avoiding`. A label with no
 * free candidate is hidden. `Placement.start()` and `Placement.end()` labels have
 * one spot each, past their paths' ends: the ones of a call that overlap
 * there slide apart vertically, and one that still covers an obstacle is
 * hidden.
 *
 * Everything is read and written in pixels, through each placeable's
 * unoriented node (`rawPlaceable`), in the layer's frame.
 */
import type { Placeable } from "../_node";
import type { GoFishAST } from "../_ast";
import { markIdOf, targetOf } from "../constraints/relationalPaint";
import { rawPlaceable } from "../axisDirection";
import { type ConstraintRef, type KeyOf } from "../constraints/shared";
import {
  placedOutlines as outlinesAt,
  translateOutline,
  type Geometry,
  type Outline,
} from "../geometry";
import type { GoFishRef } from "../_ref";
import { combineDims, type Dimensions } from "../dims";
import { maxOf, pushAll } from "../../util/arrays";
import {
  around,
  end,
  interior,
  type AlongPlacement,
  type AroundPlacement,
  type InteriorPlacement,
  type Placement,
} from "../../families/placement";
import { turnedCorners } from "../geometry/plane";
import {
  LabelArea,
  ObstacleGrid,
  corners,
  drawingPieces,
  type HalfSize,
  type Obstacle,
  type Pt,
  type Spot,
} from "./collide";
import {
  alongCandidates,
  aroundCandidates,
  boxAround,
  dodgeVertically,
  endSpot,
  interiorCandidates,
  type Candidate,
  type TargetShape,
} from "./strategies";
import type { LabelNode } from "./labelNode";

/** How far sampled outlines may stray from the shapes they stand for, in
 *  placement and in the inside test of the auto color. */
export const LABEL_TOLERANCE = 0.25;
/** Pixels a label's box is grown by when it is tested for collisions. */
const CLEARANCE = 1;
/** Pixels between labels that `start`/`end` slide apart. */
const DODGE_GAP = 1;

/** The labels of one call on one mark, a node that holds one row or several,
 *  which the chooser places. */
export type LabelPlaceItem = {
  /** Which `.label()` call they come from: the labels of one call are placed
   *  together, in order, and share its `avoiding`. */
  group: unknown;
  /** The labeled mark's `ref()` stand-in. */
  target: ConstraintRef;
  /** The row of the mark each label is for, when the mark holds several. */
  rows?: Uint32Array;
  label: ConstraintRef;
  node: LabelNode;
  /** Their strategy, or `"outline"`: read from each mark's outline
   *  ({@link placeByOutline}). */
  placement: Placement | "outline";
  /** The labels' `offset` option (see {@link placeOffset}). */
  offset?: number;
  /** `ref()` stand-ins of the nodes they avoid. */
  avoiding: ConstraintRef[];
  /** How the labels' call reads in a message (`.label("country")`). */
  call: string;
};

export interface LabelPlaceConstraint {
  type: "labelPlace";
  /** The y direction of the layer's axis order (see `axisDirection.ts`). */
  direction: 1 | -1;
  /** Every operand, so the layer resolves them like any constraint's. */
  children: ConstraintRef[];
  items: LabelPlaceItem[];
  /** The labels placed before this step: in this layer by the solve (a
   *  position string), and in the layers below by the solve or the chooser.
   *  A hidden one takes no room. */
  seated: SeatedLabel[];
}

/** A label placed before the chooser runs, read through its `ref()`. */
export type SeatedLabel = { ref: ConstraintRef; label: LabelNode };

export const isLabelPlaceConstraint = (
  c: { type: string } | undefined
): c is LabelPlaceConstraint => c?.type === "labelPlace";

export function createLabelPlaceConstraint(
  items: LabelPlaceItem[],
  seated: SeatedLabel[],
  direction: 1 | -1
): LabelPlaceConstraint {
  const children = [
    ...items.flatMap((i) => [i.target, i.label, ...i.avoiding]),
    ...seated.map((s) => s.ref),
  ];
  return { type: "labelPlace", direction, children, items, seated };
}

/** The rows of what `ref` stands for, each as a placeable of its own: its
 *  shape, and its box in the frame `ref` is in. */
export const rowPlaceables = (
  ref: GoFishRef
): ((row: number) => { geometry(): Geometry; dims: Dimensions }) => {
  const one = ref.rowCount === 1;
  const { transform } = ref;
  return (row) => ({
    geometry: () => (one ? ref.geometry() : ref.geometry(row)),
    dims: combineDims(ref.localRowDims(row), transform),
  });
};

/** A placed node's outlines in the layer's frame, in pixels. */
const placedOutlines = (p: Placeable): Outline[] =>
  outlinesAt(rawPlaceable(p), LABEL_TOLERANCE);

/** The mark a placeable stands for (`markIdOf`): a ref's target, or the
 *  node itself. */
const markOf = (p: Placeable): unknown =>
  markIdOf(rawPlaceable(p) as unknown as GoFishAST);

/** The hidden labels of one render, per call, for the one note a render
 *  prints (`reportHiddenLabels`). */
export type HiddenLabels = Map<string, HiddenCount>;
type HiddenCount = { hidden: number; total: number };

export function applyLabelPlacement(
  constraint: LabelPlaceConstraint,
  targets: Map<string, Placeable>,
  keyOf: KeyOf,
  sizes: [number, number]
): void {
  if (constraint.items.length === 0) return;
  // The area the layer was given: a label the chooser places stays inside
  // it, off the axes and titles around it. In axis order it is
  // `[0, size]` on each axis, so in pixels its y runs up from 0 when the
  // layer's y grows upward.
  const [w, h] = sizes;
  const frame =
    Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0
      ? {
          x0: 0,
          x1: w,
          y0: constraint.direction === 1 ? 0 : -h,
          y1: constraint.direction === 1 ? h : 0,
        }
      : undefined;
  const inFrame = ({ box }: LabelArea) =>
    frame === undefined ||
    (box.minX >= frame.x0 - 0.5 &&
      box.maxX <= frame.x1 + 0.5 &&
      box.minY >= frame.y0 - 0.5 &&
      box.maxY <= frame.y1 + 0.5);
  const session = constraint.items[0].node.node.getRenderSession();
  const hiddenLabels: HiddenLabels = (session.hiddenLabels ??= new Map());
  const get = (ref: ConstraintRef): Placeable => {
    const p = targets.get(keyOf(ref));
    if (p === undefined)
      throw new Error(`[gofish] .label(): "${ref.name}" was not laid out`);
    return p;
  };

  // Each labeled mark, read once, however many labels (each call with its own
  // ref) it has.
  const byNode = Map.groupBy(
    constraint.items.map((item) => {
      const ref = rawPlaceable(get(item.target)) as unknown as GoFishRef;
      return { item, ref, node: targetOf(ref)! };
    }),
    ({ node }) => node
  );

  let tallest = 4;
  for (const { node } of constraint.items)
    tallest = maxOf([tallest, ...node.texts.h]);
  const cell = Math.max(16, 4 * tallest);
  const grid = new ObstacleGrid(cell);
  // What marks of one shape draw, once.
  const pieces = new Map<readonly Outline[], ObstacleGrid>();
  const piecesOf = (outlines: readonly Outline[]): ObstacleGrid => {
    let own = pieces.get(outlines);
    if (own === undefined)
      pieces.set(outlines, (own = drawingPieces(outlines, cell)));
    return own;
  };

  // Where each label goes, for each label node (`GoFishNode.seatRows`).
  const seats = new Map(
    constraint.items.map(({ node }) => [
      node,
      new Float64Array(4 * node.texts.text.length),
    ])
  );

  // The calls, in the order their first label appears; each call's labels
  // in data order, each with its strategy and its offset resolved. A label
  // read from its mark's outline when the mark draws none (an inset that
  // empties a thin cell) has nothing to describe: it is hidden, and is no
  // label the note counts.
  const calls = new Map<unknown, Label[]>();
  for (const [mark, items] of byNode) {
    const shapes: PlacedShape[] = [];
    const resolved = items.map(({ item, ref }) => {
      const labels: Label[] = [];
      const markAt = rowPlaceables(ref);
      for (let row = 0; row < item.node.texts.text.length; row++) {
        const markRow = item.rows?.[row] ?? 0;
        let shape = shapes[markRow];
        if (shape === undefined) {
          const owner = mark.rowId(markRow);
          shape = new PlacedShape(markAt(markRow), mark.type, owner);
          shapes[markRow] = shape;
          const { local, at } = shape;
          grid.add({ kind: "drawing", pieces: piecesOf(local), at, owner });
        }
        const placement =
          item.placement === "outline"
            ? placeByOutline(shape.local)
            : item.placement;
        if (placement === undefined) {
          hide(item, row, shape);
          continue;
        }
        const offset = placeOffset(placement, item.offset);
        labels.push({ item, row, shape, placement, offset });
      }
      return labels;
    });
    // On one mark, the call of its first row's first label is first.
    const first = ([{ item, row }]: Label[]) => item.rows?.[row] ?? 0;
    for (const labels of resolved
      .filter((labels) => labels.length > 0)
      .sort((a, b) => first(a) - first(b))) {
      const { group } = labels[0].item;
      const list = calls.get(group);
      if (list) pushAll(list, labels);
      else calls.set(group, labels);
    }
  }
  // Each call's avoided nodes, for that call only, each once per call.
  const avoided = new Map<unknown, Set<unknown>>();
  for (const item of constraint.items) {
    const seen = avoided.get(item.group) ?? new Set<unknown>();
    avoided.set(item.group, seen);
    for (const ref of item.avoiding) {
      const p = get(ref);
      const mark = markOf(p);
      if (seen.has(mark)) continue;
      seen.add(mark);
      grid.add({
        kind: "drawing",
        pieces: drawingPieces(placedOutlines(p), cell),
        at: [0, 0],
        owner: mark,
        scope: item.group,
      });
    }
  }
  // The labels placed before this step; a hidden one takes no room.
  for (const { ref, label } of constraint.seated) {
    const p = rawPlaceable(get(ref));
    for (let row = 0; row < label.texts.text.length; row++) {
      if (label.hidden[row]) continue;
      const d = p.rowDims(row);
      const box = {
        minX: d[0].min ?? NaN,
        maxX: d[0].max ?? NaN,
        minY: d[1].min ?? NaN,
        maxY: d[1].max ?? NaN,
      };
      grid.add({ kind: "box", poly: turnedCorners(box, 0), owner: ref });
    }
  }

  /** Whether a label of `group` on `shape` is clear at `c`: its box covers
   *  no obstacle of its call and, unless it sits on its own mark's outline,
   *  not that outline's band either (a label may sit inside its own mark,
   *  filled or not). */
  const clear = (
    c: Spot & { onOutline: boolean },
    size: HalfSize,
    shape: PlacedShape,
    group: unknown
  ): boolean => {
    const area = LabelArea.at(c, size, CLEARANCE);
    const keep = (o: Obstacle) =>
      o.owner !== shape.mark && (o.scope === undefined || o.scope === group);
    if (grid.hits(area, keep)) return false;
    return (
      c.onOutline ||
      !piecesOf(shape.local).hits(
        area.movedBack(shape.at),
        (o) => o.kind === "segment"
      )
    );
  };
  // The render's counts of the labels of a call at a strategy. Labels come in
  // runs of the same two, so the last one is at hand.
  let counted: { call: string; kind: string; entry: HiddenCount } | undefined;
  const countOf = (call: string, placement: Placement): HiddenCount => {
    const { kind } = placement;
    if (counted?.call !== call || counted.kind !== kind) {
      const key = `${call} with ${placeName(placement)}`;
      const entry = hiddenLabels.get(key) ?? { hidden: 0, total: 0 };
      hiddenLabels.set(key, entry);
      counted = { call, kind, entry };
    }
    return counted.entry;
  };
  /** Seat a label at the spot it took and file its box (`size` at the
   *  spot), or hide it when it took none, counting it for the render's
   *  note. */
  const settle = (label: Label, spot: Spot | undefined, size: HalfSize) => {
    const { item, row, shape, placement } = label;
    const entry = countOf(item.call, placement);
    entry.total++;
    if (spot === undefined) {
      entry.hidden++;
      hide(item, row, shape);
      return;
    }
    seat(item, row, spot);
    grid.add({ kind: "box", poly: corners(spot, size), owner: item.label });
  };
  /** Seat a label at `spot`: its angle, and its box (`size`, its own turned
   *  box when not given), centered there. */
  function seat(
    { node }: LabelPlaceItem,
    row: number,
    spot: Spot,
    size?: HalfSize
  ) {
    const { hx, hy } = size ?? node.halfSize(spot.angle, row);
    node.angle[row] = spot.angle;
    const boxes = seats.get(node)!;
    boxes[4 * row] = spot.cx - hx;
    boxes[4 * row + 1] = 2 * hx;
    boxes[4 * row + 2] = spot.cy - hy;
    boxes[4 * row + 3] = 2 * hy;
  }
  /** Hide a label: it draws nothing, and its box is an empty one at its
   *  mark's center, so it takes no room. */
  function hide(item: LabelPlaceItem, row: number, shape: PlacedShape) {
    const { angle, hidden } = item.node;
    const [cx, cy] = shape.center();
    seat(item, row, { cx, cy, angle: angle[row] }, { hx: 0, hy: 0 });
    hidden[row] = 1;
  }

  for (const [group, labels] of calls) {
    // `start` and `end` labels: each at its path's end, slid apart from
    // the others of its kind it overlaps; one that is not clear there is
    // hidden. All are tested before any is filed: the slide already keeps
    // them off each other. The frame does not hold them: a path's end is
    // where its label goes, often past the area (a line chart's end labels
    // take the margin), and the labels join the layout's box.
    for (const which of ["start", "end"] as const) {
      const ends = labels.filter((l) => l.placement.kind === which);
      const spots = endSpots(ends, which).map((e) => ({
        ...e,
        ok: clear(
          { ...e.spot, onOutline: false },
          e.size,
          e.label.shape,
          group
        ),
      }));
      for (const { label, spot, size, ok } of spots)
        settle(label, ok ? spot : undefined, size);
    }
    // The rest take their first free candidate in the frame, in data order.
    for (const label of labels) {
      const { item, row, shape, placement, offset } = label;
      if (placement.kind === "start" || placement.kind === "end") continue;
      const angle = item.node.angle[row];
      const size = item.node.halfSize(angle, row);
      let chosen: Candidate | undefined;
      for (const c of candidatesFor(placement, offset, shape, size, angle))
        if (inFrame(LabelArea.at(c, size)) && clear(c, size, shape, group)) {
          chosen = c;
          break;
        }
      settle(label, chosen, size);
    }
  }
  for (const [{ node }, boxes] of seats) node.seatRows(boxes);
}

/** One label to place: a row of a label node, with its strategy and its offset
 *  resolved. */
type Label = {
  item: LabelPlaceItem;
  row: number;
  /** The mark it labels. */
  shape: PlacedShape;
  placement: Placement;
  offset: number;
};

/** What a mark draws, placed: its outlines about its own origin, which marks of
 *  one shape share (`GoFishNode.geometry`), and where that origin is in the
 *  layer's frame. */
export class PlacedOutlines {
  readonly local: Outline[];
  readonly at: Pt;
  private placed?: Outline[];
  constructor(p: { geometry(): Geometry; dims: Dimensions }) {
    const g = p.geometry();
    this.local = g.outline(LABEL_TOLERANCE);
    this.at = [
      (p.dims[0].min ?? 0) - g.box.min[0],
      (p.dims[1].min ?? 0) - g.box.min[1],
    ];
  }

  /** Its outlines in the layer's frame. */
  get outlines(): Outline[] {
    return (this.placed ??= this.local.map((o) =>
      translateOutline(o, this.at)
    ));
  }

  /** Whether `c` is so far from the box around its outlines that it is inside
   *  none of them. */
  farFrom(c: Pt): boolean {
    const { minX, maxX, minY, maxY } = boxAround(this.local);
    const [x, y] = [c[0] - this.at[0], c[1] - this.at[1]];
    return x < minX - 1 || x > maxX + 1 || y < minY - 1 || y > maxY + 1;
  }

  /** The middle of its outlines' box. */
  center(): Pt {
    const { minX, maxX, minY, maxY } = boxAround(this.local);
    return Number.isFinite(minX)
      ? [this.at[0] + (minX + maxX) / 2, this.at[1] + (minY + maxY) / 2]
      : [0, 0];
  }
}

/** A labeled mark, placed. */
class PlacedShape extends PlacedOutlines implements TargetShape {
  constructor(
    p: { geometry(): Geometry; dims: Dimensions },
    readonly type: string,
    /** What tells the mark from every other (`GoFishNode.rowId`). */
    readonly mark: string
  ) {
    super(p);
  }
}

/** A strategy's name as written: `Placement.around()`. */
const placeName = (p: Placement): string => `Placement.${p.kind}()`;

/**
 * The strategy of a label whose default is read from its mark's outline
 * (`labelPlacement: "outline"`): inside a filled region (a ring of 3 points
 * or more), around any other closed outline, and at the end of an open
 * path. A mark that draws no outline, or only empty ones, has none:
 * undefined.
 */
const placeByOutline = (outlines: Outline[]): Placement | undefined => {
  const drawn = outlines.filter((o) => o.points.length > 0);
  return drawn.some((o) => o.closed && o.filled && o.points.length >= 3)
    ? interior()
    : drawn.some((o) => o.closed)
      ? around()
      : drawn.length > 0
        ? end()
        : undefined;
};

/** Pixels between the outline and a label at a strategy that takes an
 *  `offset`, when neither it nor the label gives one. */
const DEFAULT_OFFSET = { around: 3, along: 3, start: 4, end: 4, interior: 0 };

/** The pixels between the outline and a label placed by `placement`: the
 *  strategy's `offset`, else the label's, else the strategy's default. */
const placeOffset = (placement: Placement, label: number | undefined): number =>
  ("offset" in placement ? placement.offset : undefined) ??
  label ??
  DEFAULT_OFFSET[placement.kind];

/** The candidates of a strategy that offers several, best first. */
function* candidatesFor(
  placement: AroundPlacement | AlongPlacement | InteriorPlacement,
  offset: number,
  shape: PlacedShape,
  size: HalfSize,
  angle: number
): Iterable<Candidate> {
  switch (placement.kind) {
    case "around": {
      // The spots about a mark are the same for every mark of its shape.
      const own = { outlines: shape.local, type: shape.type };
      yield* aroundCandidates(own, size, angle, placement, offset, shape.at);
      return;
    }
    case "along":
      yield* alongCandidates(shape, size, angle, placement, offset);
      return;
    case "interior":
      yield* interiorCandidates(shape, size, angle);
  }
}

/**
 * The spots of one call's `Placement.start()` or `Placement.end()` labels: each at
 * its path's end, then the labels whose boxes overlap in x slid apart
 * vertically, a run of them at a time (labels apart in x keep the heights
 * their ends want). In input order, with each label's box size.
 */
function endSpots(
  labels: Label[],
  which: "start" | "end"
): { label: Label; spot: Spot; size: HalfSize }[] {
  const wanted = labels.map((label) => {
    const { node } = label.item;
    const angle = node.angle[label.row];
    const size = node.halfSize(angle, label.row);
    const spot = endSpot(label.shape, size, angle, which, label.offset);
    return { label, size, spot };
  });
  // Runs of boxes that overlap in x, chained: sorted by left edge, a box
  // joins the run while it starts before the run's right edge.
  const left = (k: number) => wanted[k].spot.cx - wanted[k].size.hx;
  const right = (k: number) => wanted[k].spot.cx + wanted[k].size.hx;
  const order = wanted.map((_, k) => k).sort((a, b) => left(a) - left(b));
  const runs: number[][] = [];
  let reach = -Infinity;
  for (const k of order) {
    if (runs.length > 0 && left(k) < reach) {
      runs[runs.length - 1].push(k);
      reach = Math.max(reach, right(k));
    } else {
      runs.push([k]);
      reach = right(k);
    }
  }
  for (const run of runs) {
    const members = [...run].sort((a, b) => a - b);
    const ys = dodgeVertically(
      members.map((k) => ({
        want: wanted[k].spot.cy,
        h: 2 * wanted[k].size.hy,
      })),
      DODGE_GAP
    );
    members.forEach((k, i) => (wanted[k].spot.cy = ys[i]));
  }
  return wanted;
}

/** Print one note for a render's hidden labels, and clear them. */
export function reportHiddenLabels(hidden: HiddenLabels | undefined): void {
  if (hidden === undefined || hidden.size === 0) return;
  const parts = [...hidden]
    .filter(([, e]) => e.hidden > 0)
    .map(([call, e]) => `${e.hidden} of ${e.total} for ${call}`);
  hidden.clear();
  if (parts.length === 0) return;
  console.info(
    `[gofish] Some labels were hidden because no candidate spot was free: ${parts.join("; ")}.`
  );
}
