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
import type { GoFishNode, Placeable } from "../_node";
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
import { labelHalfSize, type LabelNode } from "./labelNode";
import { step } from "../../interaction/steps";
import type { BoundingBox } from "../../util/bbox";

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

/** The labels of a render the chooser placed and hid, per call, for the one
 *  note it prints (`reportHiddenLabels`). */
export type HiddenLabels = Map<string, HiddenCount>;
type HiddenCount = { hidden: number; total: number };

/**
 * Place the labels of one layer. What the chooser reads is taken from the
 * laid-out nodes as plain values first ({@link ChooserInput}), and what it
 * gives ({@link Chosen}) is written into the label nodes after. So in a re-run
 * whose marks and texts are the same it is a step of the last run
 * (`interaction/steps.ts`), and nothing is placed again.
 */
export function applyLabelPlacement(
  constraint: LabelPlaceConstraint,
  targets: Map<string, Placeable>,
  keyOf: KeyOf,
  sizes: [number, number]
): void {
  const { items, seated, direction } = constraint;
  if (items.length === 0) return;
  const session = items[0].node.node.getRenderSession();
  const input = readInput(
    items,
    seated,
    (ref) => {
      const p = targets.get(keyOf(ref));
      if (p === undefined)
        throw new Error(`[gofish] .label(): "${ref.name}" was not laid out`);
      return p;
    },
    direction,
    sizes
  );
  const { held } = items[0].node.node;
  const { labels, counts } =
    held === undefined
      ? choose(input)
      : step(session.registrar?.steps, held, "place", [givenBy(input)], () =>
          choose(input)
        );
  items.forEach(({ node }, i) => {
    node.angle.set(labels[i].angle);
    node.hidden.set(labels[i].hidden);
    node.node.seatRows(labels[i].boxes);
  });
  const all: HiddenLabels = (session.hiddenLabels ??= new Map());
  for (const [call, { hidden, total }] of counts) {
    const entry = all.get(call) ?? { hidden: 0, total: 0 };
    entry.hidden += hidden;
    entry.total += total;
    all.set(call, entry);
  }
}

/** The labels of one call on one mark node, as the chooser reads them. */
type LabelsInput = Pick<
  LabelPlaceItem,
  "rows" | "placement" | "offset" | "call"
> & {
  /** Which mark node they are on, and which call they come from. */
  mark: number;
  group: number;
  /** The size of each one's text, the pixels its chrome adds, and the angle it
   *  has when nothing turns it. */
  w: Float64Array;
  h: Float64Array;
  pad: readonly [number, number];
  angle: number;
};

/** All the chooser reads, in pixels, in the layer's frame. */
type ChooserInput = {
  /** The area the layer was given: a label the chooser places stays inside it,
   *  off the axes and titles around it. */
  frame: BoundingBox | undefined;
  labels: LabelsInput[];
  /** The outlines of the marks, each about its own origin, those of one shape
   *  once. */
  shapes: Outline[][];
  /** By mark node: the type its errors name, the number of its first row among
   *  all the marks (a mark is told by its number), and for each row its shape
   *  (-1 for one with no label) and where its origin is. */
  marks: {
    type: string;
    first: number;
    shape: Int32Array;
    at: Float64Array;
  }[];
  /** What a call keeps off: outlines, and the number of the mark they are of
   *  when it is a labeled one. */
  avoided: { group: number; mark: number | undefined; outlines: Outline[] }[];
  /** The boxes of the labels placed before, as x and y ranges. */
  seated: Float64Array;
};

/** What the chooser gives: for the labels of each {@link LabelsInput}, the
 *  angle of each, whether it is hidden, and its box (`GoFishNode.seatRows`),
 *  and the counts of {@link HiddenLabels}. */
type Chosen = {
  labels: { angle: Float64Array; hidden: Uint8Array; boxes: Float64Array }[];
  counts: HiddenLabels;
};

function readInput(
  items: LabelPlaceItem[],
  seated: SeatedLabel[],
  get: (ref: ConstraintRef) => Placeable,
  direction: 1 | -1,
  [w, h]: [number, number]
): ChooserInput {
  // In axis order the area is `[0, size]` on each axis, so in pixels its y
  // runs up from 0 when the layer's y grows upward.
  const frame =
    Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0
      ? {
          minX: 0,
          maxX: w,
          minY: direction === 1 ? 0 : -h,
          maxY: direction === 1 ? h : 0,
        }
      : undefined;

  // Each labeled mark, read once, however many labels (each call with its own
  // ref) it has.
  const shapes = new Map<Outline[], number>();
  const marks: ChooserInput["marks"] = [];
  const markOfNode = new Map<GoFishNode, number>();
  let count = 0;
  const groups = new Map<unknown, number>();
  const groupOf = (group: unknown) =>
    groups.get(group) ?? (groups.set(group, groups.size), groups.size - 1);
  const labels = items.map((item): LabelsInput => {
    const ref = rawPlaceable(get(item.target)) as unknown as GoFishRef;
    const node = targetOf(ref)!;
    const known = markOfNode.get(node);
    const index = known ?? marks.length;
    if (known === undefined) {
      const n = node.rowCount;
      markOfNode.set(node, index);
      marks.push({
        type: node.type,
        first: count,
        shape: new Int32Array(n).fill(-1),
        at: new Float64Array(2 * n),
      });
      count += n;
    }
    const mark = marks[index];
    const { texts, pad, angle } = item.node;
    const markAt = rowPlaceables(ref);
    for (let k = 0; k < texts.text.length; k++) {
      const row = item.rows?.[k] ?? 0;
      if (mark.shape[row] >= 0) continue;
      const { local, at } = PlacedOutlines.of(markAt(row));
      let shape = shapes.get(local);
      if (shape === undefined) shapes.set(local, (shape = shapes.size));
      mark.shape[row] = shape;
      mark.at.set(at, 2 * row);
    }
    return {
      mark: index,
      rows: item.rows,
      group: groupOf(item.group),
      placement: item.placement,
      offset: item.offset,
      call: item.call,
      w: texts.w,
      h: texts.h,
      pad,
      angle: angle[0],
    };
  });

  // Each call's avoided nodes, each once per call.
  const avoided: ChooserInput["avoided"] = [];
  const seen = new Map<number, Set<unknown>>();
  const numbers = new Map<unknown, number>();
  if (items.some(({ avoiding }) => avoiding.length > 0))
    for (const [node, index] of markOfNode)
      for (let row = 0; row < node.rowCount; row++)
        numbers.set(node.rowId(row), marks[index].first + row);
  for (const item of items) {
    const group = groupOf(item.group);
    const own = seen.get(group) ?? new Set();
    seen.set(group, own);
    for (const ref of item.avoiding) {
      const p = get(ref);
      const id = markOf(p);
      if (own.has(id)) continue;
      own.add(id);
      avoided.push({
        group,
        mark: numbers.get(id),
        outlines: placedOutlines(p),
      });
    }
  }

  // The labels placed before this step; a hidden one takes no room.
  const boxes: number[] = [];
  for (const { ref, label } of seated) {
    const p = rawPlaceable(get(ref));
    for (let row = 0; row < label.texts.text.length; row++) {
      if (label.hidden[row]) continue;
      for (const { min, max } of p.rowDims(row))
        boxes.push(min ?? NaN, max ?? NaN);
    }
  }
  return {
    frame,
    labels,
    shapes: [...shapes.keys()],
    marks,
    avoided,
    seated: Float64Array.from(boxes),
  };
}

/** `input` as a step of a run is given it: a record that is the same as
 *  another when they hold the same. Its outlines are in one list, each with its
 *  points in one array, since a run reads records to a depth. */
const givenBy = ({ shapes, avoided, ...rest }: ChooserInput) => {
  const lists = [...shapes, ...avoided.map(({ outlines }) => outlines)];
  return {
    ...rest,
    outlines: lists.flat().map(({ points, ...outline }) => ({
      ...outline,
      points: Float64Array.from(points.flat()),
    })),
    lengths: lists.map(({ length }) => length),
    avoided: avoided.map(({ group, mark }) => [group, mark]),
  };
};

/** Place the labels of `input`. */
function choose(input: ChooserInput): Chosen {
  const { frame, shapes } = input;
  const inFrame = ({ box }: LabelArea) =>
    frame === undefined ||
    (box.minX >= frame.minX - 0.5 &&
      box.maxX <= frame.maxX + 0.5 &&
      box.minY >= frame.minY - 0.5 &&
      box.maxY <= frame.maxY + 0.5);

  const tallest = input.labels.reduce((t, { h }) => maxOf([t, ...h]), 4);
  const cell = Math.max(16, 4 * tallest);
  const grid = new ObstacleGrid(cell);
  // What marks of one shape draw, once.
  const pieces = new Map<Outline[], ObstacleGrid>();
  const piecesOf = (outlines: Outline[]): ObstacleGrid => {
    let own = pieces.get(outlines);
    if (own === undefined)
      pieces.set(outlines, (own = drawingPieces(outlines, cell)));
    return own;
  };

  const chosen = input.labels.map(({ w, angle }) => ({
    angle: new Float64Array(w.length).fill(angle),
    hidden: new Uint8Array(w.length),
    boxes: new Float64Array(4 * w.length),
  }));
  const counts: HiddenLabels = new Map();
  // The counts of the labels of a call at a strategy. Labels come in runs of
  // the same two, so the last one is at hand.
  let counted: { call: string; kind: string; entry: HiddenCount } | undefined;
  const countOf = (call: string, placement: Placement): HiddenCount => {
    const { kind } = placement;
    if (counted?.call !== call || counted.kind !== kind) {
      const key = `${call} with ${placeName(placement)}`;
      const entry = counts.get(key) ?? { hidden: 0, total: 0 };
      counts.set(key, entry);
      counted = { call, kind, entry };
    }
    return counted.entry;
  };
  /** Half the box of a label turned by `angle`. */
  const halfOf = ({ item, row }: Row, angle: number): HalfSize => {
    const { w, h, pad } = input.labels[item];
    return labelHalfSize(w[row], h[row], pad, angle);
  };
  /** Seat a label at `spot`: its angle, and its box (`size`, its own turned
   *  box when not given), centered there. */
  function seat(label: Row, spot: Spot, size = halfOf(label, spot.angle)) {
    const { angle, boxes } = chosen[label.item];
    angle[label.row] = spot.angle;
    const at = 4 * label.row;
    boxes[at] = spot.cx - size.hx;
    boxes[at + 1] = 2 * size.hx;
    boxes[at + 2] = spot.cy - size.hy;
    boxes[at + 3] = 2 * size.hy;
  }
  /** Hide a label: it draws nothing, and its box is an empty one at its
   *  mark's center, so it takes no room. */
  function hide(label: Row, shape: PlacedOutlines) {
    const { angle, hidden } = chosen[label.item];
    const [cx, cy] = shape.center();
    seat(label, { cx, cy, angle: angle[label.row] }, { hx: 0, hy: 0 });
    hidden[label.row] = 1;
  }

  // The calls, in the order their first label appears; each call's labels
  // in data order, each with its strategy and its offset resolved. A label
  // read from its mark's outline when the mark draws none (an inset that
  // empties a thin cell) has nothing to describe: it is hidden, and is no
  // label the note counts. The labeled marks are obstacles, each once.
  const calls = new Map<number, Label[]>();
  const byMark = Map.groupBy(
    input.labels.keys(),
    (item) => input.labels[item].mark
  );
  for (const [markNode, items] of byMark) {
    const { type, first, shape: shapeAt, at: origins } = input.marks[markNode];
    const placed: PlacedShape[] = [];
    const resolved = items.map((item) => {
      const { rows, w, placement: given, offset } = input.labels[item];
      const labels: Label[] = [];
      for (let row = 0; row < w.length; row++) {
        const markRow = rows?.[row] ?? 0;
        let shape = placed[markRow];
        if (shape === undefined) {
          const local = shapes[shapeAt[markRow]];
          const at: Pt = [origins[2 * markRow], origins[2 * markRow + 1]];
          const owner = first + markRow;
          placed[markRow] = shape = new PlacedShape(local, at, type, owner);
          grid.add({ kind: "drawing", pieces: piecesOf(local), at, owner });
        }
        const placement =
          given === "outline" ? placeByOutline(shape.local) : given;
        if (placement === undefined) hide({ item, row }, shape);
        else
          labels.push({
            item,
            row,
            shape,
            placement,
            offset: placeOffset(placement, offset),
          });
      }
      return labels;
    });
    // On one mark, the call of its first row's first label is first.
    for (const labels of resolved
      .filter((labels) => labels.length > 0)
      .sort((a, b) => a[0].shape.mark - b[0].shape.mark)) {
      const { group } = input.labels[labels[0].item];
      const list = calls.get(group);
      if (list) pushAll(list, labels);
      else calls.set(group, labels);
    }
  }
  // Each call's avoided nodes, for that call only.
  for (const { group, mark, outlines } of input.avoided)
    grid.add({
      kind: "drawing",
      pieces: drawingPieces(outlines, cell),
      at: [0, 0],
      owner: mark,
      scope: group,
    });
  for (let i = 0; i < input.seated.length; i += 4) {
    const [minX, maxX, minY, maxY] = input.seated.subarray(i, i + 4);
    const poly = turnedCorners({ minX, maxX, minY, maxY }, 0);
    grid.add({ kind: "box", poly, owner: undefined });
  }

  /** Whether a label of `group` on `shape` is clear at `c`: its box covers
   *  no obstacle of its call and, unless it sits on its own mark's outline,
   *  not that outline's band either (a label may sit inside its own mark,
   *  filled or not). */
  const clear = (
    c: Spot & { onOutline: boolean },
    size: HalfSize,
    shape: PlacedShape,
    group: number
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
  /** Seat a label at the spot it took and file its box (`size` at the
   *  spot), or hide it when it took none, counting it for the render's
   *  note. */
  const settle = (label: Label, spot: Spot | undefined, size: HalfSize) => {
    const entry = countOf(input.labels[label.item].call, label.placement);
    entry.total++;
    if (spot === undefined) {
      entry.hidden++;
      hide(label, label.shape);
      return;
    }
    seat(label, spot);
    grid.add({ kind: "box", poly: corners(spot, size), owner: undefined });
  };

  for (const [group, labels] of calls) {
    // `start` and `end` labels: each at its path's end, slid apart from
    // the others of its kind it overlaps; one that is not clear there is
    // hidden. All are tested before any is filed: the slide already keeps
    // them off each other. The frame does not hold them: a path's end is
    // where its label goes, often past the area (a line chart's end labels
    // take the margin), and the labels join the layout's box.
    const sized = (label: Label) => {
      const { angle } = input.labels[label.item];
      return { label, angle, size: halfOf(label, angle) };
    };
    for (const which of ["start", "end"] as const) {
      const ends = labels.filter((l) => l.placement.kind === which);
      const spots = endSpots(ends.map(sized), which).map((e) => ({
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
      const { shape, placement, offset } = label;
      if (placement.kind === "start" || placement.kind === "end") continue;
      const { angle, size } = sized(label);
      let spot: Candidate | undefined;
      for (const c of candidatesFor(placement, offset, shape, size, angle))
        if (inFrame(LabelArea.at(c, size)) && clear(c, size, shape, group)) {
          spot = c;
          break;
        }
      settle(label, spot, size);
    }
  }
  return { labels: chosen, counts };
}

/** A label: which of the {@link LabelsInput} it is in, and its row there. */
type Row = { item: number; row: number };

/** One label to place, with its strategy and its offset resolved. */
type Label = Row & {
  /** The mark it labels. */
  shape: PlacedShape;
  placement: Placement;
  offset: number;
};

/** What a mark draws, placed: its outlines about its own origin, which marks of
 *  one shape share (`GoFishNode.geometry`), and where that origin is in the
 *  layer's frame. */
export class PlacedOutlines {
  private placed?: Outline[];
  constructor(
    readonly local: Outline[],
    readonly at: Pt
  ) {}

  static of(p: { geometry(): Geometry; dims: Dimensions }): PlacedOutlines {
    const g = p.geometry();
    return new PlacedOutlines(g.outline(LABEL_TOLERANCE), [
      (p.dims[0].min ?? 0) - g.box.min[0],
      (p.dims[1].min ?? 0) - g.box.min[1],
    ]);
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
    local: Outline[],
    at: Pt,
    readonly type: string,
    /** Its number among the marks ({@link ChooserInput}). */
    readonly mark: number
  ) {
    super(local, at);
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
  labels: { label: Label; angle: number; size: HalfSize }[],
  which: "start" | "end"
): { label: Label; spot: Spot; size: HalfSize }[] {
  const wanted = labels.map(({ label, angle, size }) => ({
    label,
    size,
    spot: endSpot(label.shape, size, angle, which, label.offset),
  }));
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
