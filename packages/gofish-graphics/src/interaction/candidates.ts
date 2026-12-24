// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Reactivity — /internals/frontend/reactivity
// </gofish-wiki>

/**
 * The marks a tooltip can describe ({@link Marks}), and the candidates the
 * drawn items make of them ({@link Candidates}).
 *
 * A mark of many rows is as many candidates, so none is made ahead of time.
 * The focus asks for the ones near the pointer, a grid (`grid.ts`) says which
 * rows are drawn there, and those are made. A grid is of a display item, so it
 * stays as long as the item does, over the re-runs of the chart that keep it.
 */
import { DisplayList } from "gofish-ir";
import { GEOMETRY_CHANNELS, itemNow } from "./liveSlots";
import { itemBox, walkItems, type Affine } from "./runtime";
import type { Box, Candidate, Outline, Point } from "./focus";
import { BoxGrid } from "./grid";
import {
  drawnRowPoints,
  type DrawnRowPoint,
} from "../ast/displayList/drawnRowPoints";
import {
  breadthFirst,
  GoFishNode,
  drawerOf,
  placedByOwnData,
} from "../ast/_node";
import { chainOn } from "../ast/layoutWarnings";
import { inCoordinateSpace } from "../ast/axisDirection";
import {
  continuousInterval,
  isUNDEFINED,
  type UnderlyingSpace,
} from "../ast/underlyingSpace";
import type { MarkAt } from "../ast/_ref";

/* -------------------------------- marks --------------------------------- */

/** The marks one node is, one for each row it holds (`GoFishNode.rowCount`),
 *  each with a tooltip. What is asked of a row is made then. */
export type NodeMarks = {
  node: GoFishNode;
  count: number;
  rows(row: number): unknown[];
  /** Derived from the mark's `.tooltip()` call and rows, so it survives a
   *  re-run, which makes every node anew (#673). Marks with one key are one
   *  candidate. */
  key(row: number): string;
  /** A number that is the same for equal keys, in less time than a key. */
  hash(row: number): number;
};

/** A mark a tooltip may describe, in the chart on screen. */
export type FocusMark = { rows: unknown[] } & MarkAt;

/** What tells a mark from the others over the re-runs of a chart. */
export type MarkKey = { key: string; hash: number };

/** Every mark with a tooltip of a frame, numbered in tree order. */
export class Marks {
  readonly count: number;
  private readonly starts: number[] = [];
  /** The marks by hash, made when it is first asked for: the first mark in
   *  each slot, and the one after each mark in its slot. */
  private table: { first: Int32Array; next: Int32Array } | undefined;

  constructor(readonly nodes: readonly NodeMarks[]) {
    let count = 0;
    for (const n of nodes) {
      this.starts.push(count);
      count += n.count;
    }
    this.count = count;
  }

  /** The number of the first mark of `nodes[i]`. */
  start(i: number): number {
    return this.starts[i];
  }

  at(mark: number): FocusMark {
    const [{ node, count, rows }, row] = this.find(mark);
    return { node, ...(count > 1 && { row }), rows: rows(row) };
  }

  /** Which of its node's marks a mark is. */
  row(mark: number): number {
    return this.find(mark)[1];
  }

  rows(mark: number): unknown[] {
    const [{ rows }, row] = this.find(mark);
    return rows(row);
  }

  key(mark: number): MarkKey {
    const [node, row] = this.find(mark);
    return { key: node.key(row), hash: node.hash(row) };
  }

  /** The marks with the key of `mark`, itself included, in order. */
  equal(mark: number): number[] {
    const [node, row] = this.find(mark);
    const out: number[] = [];
    // A key is long, and most hashes are of one mark alone.
    let key: string | undefined;
    for (const other of this.hashed(node.hash(row))) {
      if (other !== mark) {
        key ??= node.key(row);
        const [n, r] = this.find(other);
        if (n.key(r) !== key) continue;
      }
      out.push(other);
    }
    return out;
  }

  /** The first mark with a key. */
  first({ key, hash }: MarkKey): number | undefined {
    for (const mark of this.hashed(hash)) {
      const [node, row] = this.find(mark);
      if (node.key(row) === key) return mark;
    }
    return undefined;
  }

  /** The marks whose hash is `hash`, in order. */
  private hashed(hash: number): number[] {
    const { first, next } = (this.table ??= this.makeTable());
    const out: number[] = [];
    for (let m = first[hash & (first.length - 1)]; m >= 0; m = next[m]) {
      const [node, row] = this.find(m);
      if (node.hash(row) === hash) out.push(m);
    }
    return out;
  }

  private makeTable(): { first: Int32Array; next: Int32Array } {
    const slots = 2 ** Math.ceil(Math.log2(Math.max(1, this.count)));
    const first = new Int32Array(slots).fill(-1);
    const next = new Int32Array(this.count);
    // From the last mark back, so that each slot lists its marks in order.
    for (let i = this.nodes.length - 1; i >= 0; i--) {
      const { count, hash } = this.nodes[i];
      for (let row = count - 1; row >= 0; row--) {
        const mark = this.starts[i] + row;
        const slot = hash(row) & (slots - 1);
        next[mark] = first[slot];
        first[slot] = mark;
      }
    }
    return { first, next };
  }

  /** The node of a mark, and its row there. */
  private find(mark: number): readonly [NodeMarks, number] {
    const { starts } = this;
    let [low, high] = [0, starts.length - 1];
    while (low < high) {
      const mid = (low + high + 1) >> 1;
      if (starts[mid] <= mark) low = mid;
      else high = mid - 1;
    }
    return [this.nodes[low], mark - starts[low]];
  }
}

/* ------------------------------ candidates ------------------------------ */

/** The side of a grid's cells, in pixels: about the reach of a tooltip. */
const CELL = 16;

/** What tells a drawn box from one a rounding error away. */
const EPSILON = 1e-6;

/** Things drawn that make candidates, looked up by place: the marks with items
 *  of their own, or the rows of an item that holds many. */
type Source = {
  count: number;
  grid(): BoxGrid;
  /** The mark that drew box `i`. */
  mark(i: number): number;
};

/** The rows of an item that are marks of their own, from mark `start` on. */
type DrawnRows = {
  item: DisplayList.RowsItem;
  start: number;
  /** The paint place of its first row. */
  top: number;
};

/** The candidates a frame's drawn items make of its marks. */
export class Candidates {
  /** What each mark drew with items of its own. */
  private readonly drawn = new Map<number, Drawn>();
  /** The items that hold the rows of many marks, by the first mark. */
  private readonly rows = new Map<number, DrawnRows[]>();
  private readonly sources: Source[] = [];
  /** The candidates made so far, by mark. */
  private readonly made = new Map<number, Made>();

  constructor(
    items: DisplayList.PaintItem[],
    private readonly marks: Marks,
    { width, height }: { width: number; height: number }
  ) {
    // Which mark each node drew for: one per row, for a node whose rows are
    // marks of their own, else the one its node is or is in.
    const owners = new Map<
      string,
      { whole?: number; rows?: { start: number; count: number } }
    >();
    const ownersIn = (uid: string) => {
      let o = owners.get(uid);
      if (o === undefined) owners.set(uid, (o = {}));
      return o;
    };
    marks.nodes.forEach(({ node, count }, i) => {
      const start = marks.start(i);
      if (count > 1) ownersIn(node.uid).rows = { start, count };
      else if (count === 1)
        for (const n of breadthFirst(node)) ownersIn(n.uid).whole ??= start;
    });
    let painted = 0;
    /** What the owner of an item drew so far, when it has one. */
    const drawnFor = (uid: string, row?: number): Drawn | undefined => {
      const own = owners.get(uid);
      const mark =
        row !== undefined && own?.rows !== undefined && row < own.rows.count
          ? own.rows.start + row
          : own?.whole;
      if (mark === undefined) return undefined;
      let drawn = this.drawn.get(mark);
      if (drawn === undefined) this.drawn.set(mark, (drawn = emptyDrawn()));
      return drawn;
    };
    walkItems(items, (item, at) => {
      const top = painted;
      painted += DisplayList.hasInstances(item) ? item.rows.length : 1;
      if (item.kind === "labels") {
        // As a text item each: no box, so no part of an outline.
        for (let i = 0; i < item.rows.length; i++) {
          const drawn = drawnFor(item.id, item.rows[i]);
          if (drawn !== undefined) drawn.top = top + i;
        }
        return;
      }
      if (item.kind === "rows") {
        const own = owners.get(item.id);
        if (own?.rows !== undefined) {
          const drawn = { item, start: own.rows.start, top };
          const same = this.rows.get(drawn.start);
          if (same) same.push(drawn);
          else this.rows.set(drawn.start, [drawn]);
          this.sources.push({
            count: item.rows.length,
            grid: () => placesOf(item).grid(width, height),
            mark: (i) => drawn.start + item.rows[i],
          });
          return;
        }
        const drawn = drawnFor(item.id);
        if (drawn === undefined) return;
        drawn.top = painted - 1;
        for (let i = 0; i < item.rows.length; i++)
          addParts(drawn, [rowPart(item, i)]);
        return;
      }
      const { uid, row } = drawerOf(item.id ?? "");
      const drawn = drawnFor(uid, row);
      if (drawn === undefined) return;
      drawn.top = top;
      // A polyline holds no live channel (`plainItems`).
      const now =
        item.kind === "polyline"
          ? item
          : itemNow(
              item,
              item.kind === "path" ? PATH_CHANNELS : GEOMETRY_CHANNELS
            );
      addParts(drawn, outlineOf(now, at));
      const color = item.style?.stroke;
      for (const { row, x, y } of drawnRowPoints(item) ?? [])
        drawn.points.push({
          row,
          x: at.tx + at.sx * x,
          y: at.ty + at.sy * y,
          color: typeof color === "string" ? color : undefined,
        });
    });
    // A mark that drew nothing with a box is no candidate.
    const own = [...this.drawn].filter(([, d]) => d.outline.length > 0);
    let grid: BoxGrid | undefined;
    this.sources.push({
      count: own.length,
      grid: () =>
        (grid ??= new BoxGrid(
          own.length,
          (i, out) => void Object.assign(out, own[i][1].box),
          width,
          height,
          CELL
        )),
      mark: (i) => own[i][0],
    });
  }

  /** Every candidate drawn within `reach` px of `p`, and maybe others a little
   *  further, in paint order: the last is on top. */
  near(p: Point, reach: number): Candidate[] {
    const found = new Set<Made>();
    for (const { count, grid, mark } of this.sources) {
      const add = (i: number) => {
        const made = this.make(mark(i));
        if (made !== undefined) found.add(made);
      };
      if (reach === Infinity) for (let i = 0; i < count; i++) add(i);
      else if (count > 0) grid().near(p.x, p.y, reach + EPSILON, add);
    }
    return [...found]
      .sort((a, b) => a.top - b.top)
      .map(({ candidate }) => candidate);
  }

  /** The candidate `mark` is or is a part of, when it drew something. */
  of(mark: number): Candidate | undefined {
    return this.make(mark)?.candidate;
  }

  /**
   * Marks with one key are one candidate: the union of their outlines, over
   * the rows of them all, placed as the first of them is.
   */
  private make(mark: number): Made | undefined {
    const before = this.made.get(mark);
    if (before !== undefined) return before;
    const [marks, parts]: [number[], Drawn[]] = [[], []];
    for (const m of this.marks.equal(mark)) {
      const drawn = this.drawnBy(m);
      if (drawn === undefined) continue;
      marks.push(m);
      parts.push(drawn);
    }
    if (parts.length === 0) return undefined;
    const [first] = marks;
    const { outline, box, points, top } =
      parts.length === 1 ? parts[0] : union(parts);
    const { marks: all } = this;
    const once = <T>(make: () => T) => {
      let made: { v: T } | undefined;
      return () => (made ??= { v: make() }).v;
    };
    const datum = once(() =>
      marks.length === 1
        ? all.rows(first)
        : marks.flatMap((m) => [...all.rows(m)])
    );
    // Read when a behavior asks how near the mark is, which it does of the few
    // marks within its reach.
    const position = once(() => {
      const [px, py] = positionAxes(all.at(first));
      return {
        x: px ? (box.x0 + box.x1) / 2 : undefined,
        y: py ? (box.y0 + box.y1) / 2 : undefined,
      };
    });
    const candidate: Candidate = {
      key: first,
      get datum() {
        return datum();
      },
      box,
      get position() {
        return position();
      },
      outline,
      ...(points.length > 0 && { points: pointsOf(first, datum(), points) }),
    };
    for (const p of candidate.points ?? []) p.of = candidate;
    const made = { candidate, top };
    for (const m of marks) this.made.set(m, made);
    return made;
  }

  /** Everything `mark` drew, or undefined when that is nothing with a box. */
  private drawnBy(mark: number): Drawn | undefined {
    const parts: Drawn[] = [];
    const own = this.drawn.get(mark);
    if (own !== undefined) parts.push(own);
    const start = mark - this.marks.row(mark);
    for (const { item, top } of this.rows.get(start) ?? []) {
      const i = placesOf(item).of(mark - start);
      if (i === undefined) continue;
      const part = rowPart(item, i);
      parts.push({ outline: [part], box: part.box, points: [], top: top + i });
    }
    const all = parts.length === 1 ? parts[0] : union(parts);
    return all.outline.length > 0 ? all : undefined;
  }
}

/** A candidate, and the paint place of the last item it drew. */
type Made = { candidate: Candidate; top: number };

/** Where the rows of an item are drawn: kept beside the item, which is never
 *  changed. */
type Places = {
  /** The boxes of the rows, for a chart of a size. */
  grid(width: number, height: number): BoxGrid;
  /** The place of a row in the item, when it is drawn. */
  of(row: number): number | undefined;
};

const places = new WeakMap<DisplayList.RowsItem, Places>();

function placesOf(item: DisplayList.RowsItem): Places {
  let found = places.get(item);
  if (found !== undefined) return found;
  const { rows } = item;
  let grid: BoxGrid | undefined;
  let order: Map<number, number> | undefined;
  found = {
    // The size only says which cells there are, so any grid of the item is
    // right for a chart of another size.
    grid: (width, height) =>
      (grid ??= new BoxGrid(
        rows.length,
        (i, out) => rowBox(item, i, out),
        width,
        height,
        CELL
      )),
    of: (row) => {
      if (rows[row] === row) return row;
      if (order === undefined) {
        order = new Map();
        for (let i = 0; i < rows.length; i++) order.set(rows[i], i);
      }
      return order.get(row);
    },
  };
  places.set(item, found);
  return found;
}

/** The box of row `i` of an item, its corners in order. */
function rowBox(
  { shape, x, y, w, h }: DisplayList.RowsItem,
  i: number,
  out: Box
): void {
  const [dx, dy] = shape === "rect" ? [0, 0] : [w[i], h[i]];
  const [ax, ay] = [x[i] - dx, y[i] - dy];
  const [bx, by] = [
    ax + (shape === "rect" ? w[i] : 2 * w[i]),
    ay + (shape === "rect" ? h[i] : 2 * h[i]),
  ];
  out.x0 = Math.min(ax, bx);
  out.x1 = Math.max(ax, bx);
  out.y0 = Math.min(ay, by);
  out.y1 = Math.max(ay, by);
}

const rowPart = (item: DisplayList.RowsItem, i: number): Outline[number] => {
  const box = { x0: 0, y0: 0, x1: 0, y1: 0 };
  rowBox(item, i, box);
  const round = item.shape !== "rect" && isCircle(item.w[i], item.h[i]);
  return { box, round };
};

/** What several marks, or several items of one, drew together. */
function union(parts: readonly Drawn[]): Drawn {
  const all = emptyDrawn();
  for (const { outline, points, top } of parts) {
    addParts(all, outline);
    for (const p of points) all.points.push(p);
    all.top = Math.max(all.top, top);
  }
  return all;
}

/** A row point as drawn, in svg px, with the stroke of the item that drew
 *  it (the marker on a focused point takes it). */
type DrawnPoint = DrawnRowPoint & { color: string | undefined };

/** A point candidate, with its row's place among its mark's rows and the
 *  color its line is drawn in. */
export type PointCandidate = Candidate & { index?: number; color?: string };

/** The drawn row points of the frame's candidate `mark` as candidates. A
 *  point's key is its row's place among the mark's rows, after the mark's
 *  number, so it tells the points of one frame apart. The focus keeps the
 *  mark's {@link MarkKey} and the row's place, which are stable across
 *  re-runs. A point whose row is not among the mark's rows is left
 *  out. */
function pointsOf(
  mark: number,
  rows: readonly unknown[],
  drawn: DrawnPoint[]
): PointCandidate[] {
  const index = new Map(rows.map((r, i) => [r, i]));
  const out: PointCandidate[] = [];
  for (const { row, x, y, color } of drawn) {
    const i = index.get(row);
    if (i === undefined) continue;
    const box = { x0: x, y0: y, x1: x, y1: y };
    out.push({
      key: `${mark}#${i}`,
      datum: [row],
      box,
      position: { x, y },
      outline: [{ box, round: true }],
      index: i,
      color,
    });
  }
  return out;
}

/** What a mark drew: its outline, its box, its row points, and the paint place
 *  of its last item (`top`). */
type Drawn = { outline: Outline; box: Box; points: DrawnPoint[]; top: number };

const emptyDrawn = (): Drawn => ({
  top: -1,
  outline: [],
  box: { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity },
  points: [],
});

/** Add `parts` to `drawn`, growing its box by each. A loop, not a spread
 *  into `push` or `Math.min`: a long path has more parts than a call takes
 *  arguments. */
function addParts(drawn: Pick<Drawn, "outline" | "box">, parts: Outline): void {
  const { outline, box } = drawn;
  for (const p of parts) {
    outline.push(p);
    if (p.box.x0 < box.x0) box.x0 = p.box.x0;
    if (p.box.y0 < box.y0) box.y0 = p.box.y0;
    if (p.box.x1 > box.x1) box.x1 = p.box.x1;
    if (p.box.y1 > box.y1) box.y1 = p.box.y1;
  }
}

/** The channels a path's outline is read from: where it is drawn, and
 *  whether it is filled ({@link isFilled}). */
const PATH_CHANNELS: ReadonlySet<string> = new Set([
  ...GEOMETRY_CHANNELS,
  "fill",
  "fillOpacity",
  "opacity",
]);
/** A box as an outline part, its corners in order, under a negative scale
 *  too. */
const boxPart = (
  x: number,
  y: number,
  w: number,
  h: number,
  round: boolean
): Outline[number] => ({
  box: {
    x0: Math.min(x, x + w),
    x1: Math.max(x, x + w),
    y0: Math.min(y, y + h),
    y1: Math.max(y, y + h),
  },
  round,
});

const isCircle = (rx: number, ry: number): boolean => Math.abs(rx - ry) < 1e-9;

/** The outline parts one drawn item adds, in svg px. A text item carries
 *  no box, so it adds none. */
function outlineOf(
  item: DisplayList.DisplayItem | DisplayList.PolylineItem,
  at: Affine
): Outline {
  switch (item.kind) {
    case "rect":
    case "image":
    case "ellipse":
    case "composite": {
      const { x, y, w, h } = itemBox(item, at)!;
      return [
        boxPart(
          x,
          y,
          w,
          h,
          item.kind === "ellipse" && isCircle(item.rx, item.ry)
        ),
      ];
    }
    case "path":
    case "polyline": {
      // SVG fills every subpath of a path with a painted fill, closed by a
      // `Z` or not (a wedge in a coordinate space ends on its start point
      // with no `Z`), so a painted fill makes a region.
      const filled = isFilled(item.style);
      const segments =
        item.kind === "path"
          ? pathSegments(item.d, filled)
          : polylineSegments(item.points, filled);
      const edge = segments.map(([a, b]) => [
        { x: at.tx + at.sx * a.x, y: at.ty + at.sy * a.y },
        { x: at.tx + at.sx * b.x, y: at.ty + at.sy * b.y },
      ]) as [Point, Point][];
      if (filled) {
        // A filled path is a region: the pointer inside it is on
        // the mark (a wedge, an area), not only near its edge.
        const drawn = emptyDrawn();
        for (const [p, q] of edge) {
          drawn.box.x0 = Math.min(drawn.box.x0, p.x, q.x);
          drawn.box.x1 = Math.max(drawn.box.x1, p.x, q.x);
          drawn.box.y0 = Math.min(drawn.box.y0, p.y, q.y);
          drawn.box.y1 = Math.max(drawn.box.y1, p.y, q.y);
        }
        return edge.length > 0
          ? [{ box: drawn.box, round: false, region: edge }]
          : [];
      }
      return edge.map(([p, q]) => {
        return {
          box: {
            x0: Math.min(p.x, q.x),
            x1: Math.max(p.x, q.x),
            y0: Math.min(p.y, q.y),
            y1: Math.max(p.y, q.y),
          },
          round: false,
          segment: [p, q] as const,
        };
      });
    }
    default:
      return [];
  }
}

/** Whether a style paints a fill: SVG fills a path black unless told
 *  otherwise, so only `none`, `transparent` and a zero opacity do not. */
const isFilled = (style: DisplayList.Style | undefined): boolean =>
  style?.fill !== "none" &&
  style?.fill !== "transparent" &&
  style?.fillOpacity !== 0 &&
  style?.opacity !== 0;

/** The segments through `points`, x, y pairs. With `close`, back to the
 *  first point, as a fill closes a path. */
function polylineSegments(
  points: Float64Array,
  close: boolean
): [Point, Point][] {
  const out: [Point, Point][] = [];
  const at = (i: number) => ({ x: points[i], y: points[i + 1] });
  const end = points.length - 2;
  for (let i = 0; i < end; i += 2) out.push([at(i), at(i + 2)]);
  if (close && out.length > 0) {
    const [first, last] = [at(0), at(end)];
    if (first.x !== last.x || first.y !== last.y) out.push([last, first]);
  }
  return out;
}

/**
 * The segments of a path's `d`, from point to point of each command. A
 * curve is read as the chord from its start to its end: near enough to
 * measure a pointer's distance to a line mark, which is what it is for.
 * Commands are read in absolute and relative form. With `close`, every
 * subpath is closed, as a fill closes it.
 */
export function pathSegments(d: string, close = false): [Point, Point][] {
  const tokens = d.match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/g) ?? [];
  const out: [Point, Point][] = [];
  let cur: Point = { x: 0, y: 0 };
  let start: Point = cur;
  let cmd = "";
  let i = 0;
  const num = () => Number(tokens[i++]);
  const isNum = () => i < tokens.length && !/[a-zA-Z]/.test(tokens[i]);
  const lineTo = (p: Point) => {
    out.push([cur, p]);
    cur = p;
  };
  // The number of coordinates each command takes, and the end point of one.
  const ARITY: Record<string, number> = {
    m: 2,
    l: 2,
    h: 1,
    v: 1,
    c: 6,
    s: 4,
    q: 4,
    t: 2,
    a: 7,
  };
  while (i < tokens.length) {
    if (!isNum()) cmd = tokens[i++];
    const lower = cmd.toLowerCase();
    if (lower === "z") {
      if (cur.x !== start.x || cur.y !== start.y) lineTo(start);
      continue;
    }
    const arity = ARITY[lower];
    if (arity === undefined) break;
    const args: number[] = [];
    for (let k = 0; k < arity && isNum(); k++) args.push(num());
    if (args.length < arity) break;
    const rel = cmd !== cmd.toUpperCase();
    const base = rel ? cur : { x: 0, y: 0 };
    let end: Point;
    if (lower === "h") end = { x: base.x + args[0], y: cur.y };
    else if (lower === "v") end = { x: cur.x, y: base.y + args[0] };
    else end = { x: base.x + args[arity - 2], y: base.y + args[arity - 1] };
    if (lower === "m") {
      if (close && (cur.x !== start.x || cur.y !== start.y)) lineTo(start);
      cur = start = end;
      // Further pairs after a moveto are linetos.
      cmd = rel ? "l" : "L";
    } else lineTo(end);
  }
  if (close && (cur.x !== start.x || cur.y !== start.y)) lineTo(start);
  return out;
}

/* ------------------------------ positions -------------------------------- */

/**
 * Per axis, whether the layout places the mark at a point there, so its box
 * center there is its position. It does when a chain along the axis (a
 * `spread` slot, a `stack` place, `chainOn`) lays it out between it and its
 * chart, and when the mark is a point there (its own space has no data
 * extent, as a circle's) that data places in an ancestor's frame
 * (`placedByOwnData`: a `scatter`'s `x`/`y`). A mark with only a size there
 * (a bar's length from a baseline) or drawn across its data (a line) has no
 * position there. Inside a coordinate space (`Coord.polar()`), a mark's
 * drawn box is not its data box, so its drawn center is its position on
 * both screen axes: a wedge is as near as its center, as a dot is.
 */
export function positionAxes({ node, row }: MarkAt): [boolean, boolean] {
  if (inCoordinateSpace(node)) return [true, true];
  return ([0, 1] as const).map((axis) => {
    const point = isPoint(node.resolveUnderlyingSpace(row)[axis]);
    let byData = false;
    for (let n = node; n.parent instanceof GoFishNode && !n._chartBox; ) {
      const parent: GoFishNode = n.parent;
      if (chainOn(parent, axis) !== undefined) return true;
      byData ||=
        point && placedByOwnData(parent, parent.indexOfChild(n) ?? -1, axis);
      n = parent;
    }
    return byData;
  }) as [boolean, boolean];
}

/** A space with no data extent: undefined (pixels only), or a pinned
 *  space of one value. */
const isPoint = (space: UnderlyingSpace): boolean => {
  if (isUNDEFINED(space)) return true;
  const iv = continuousInterval(space);
  return iv !== undefined && iv.min === iv.max;
};
