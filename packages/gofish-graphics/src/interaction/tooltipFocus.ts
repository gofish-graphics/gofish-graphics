// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Reactivity — /internals/frontend/reactivity
// </gofish-wiki>

/**
 * The input behind a tooltip (#1395): which of a mark's nodes the pointer
 * focuses. INTERNAL. It is the runtime half of the proposed
 * `pointer().snap(selectAll(name), focus)`: a dataset of zero or one mark
 * whose value changes only when the focused mark does. Exposing it later is
 * exporting a factory over {@link TooltipFocus}.
 *
 * It is an ordinary {@link InputPrimitive}: the runtime hands it every frame
 * it publishes and every pointer event. From the frame it builds the
 * candidates, one per mark, from the drawn items' boxes (the layout's, not
 * the DOM's) and from where the layout placed each mark. On each event it
 * runs the focus behavior (`focus.ts`), and only when the focused key
 * changes is it out of date (`FramePart`): the box is drawn again once per
 * change of focus, not once per pointer move, and the chart is not.
 *
 * A mark drawn through rows (a line in shape form) is one candidate with a
 * point per row (`Candidate.points`, from where its display item draws
 * them, `drawnRowPoints`), and the focus is one of its points: the line
 * nearest the pointer, then its row nearest the pointer (`Chain.snap`). A
 * move to another point is a change of focus, like a move to another bar,
 * and the box describes that row.
 */
import { createReaction, createRoot } from "solid-js";
import type { DisplayList } from "gofish-ir";
import type {
  FramePart,
  InputPrimitive,
  InteractionEventType,
  InteractionFrame,
  SvgPoint,
} from "./types";
import type { Registrar } from "./resolveContext";
import { GEOMETRY_CHANNELS, itemNow } from "./liveSlots";
import type { KeptFrame } from "../ast/keptFrame";
import {
  itemBox,
  walkItems,
  type Affine,
  type InteractionRuntime,
} from "./runtime";
import {
  defaultFocus,
  type Box,
  type Candidate,
  type FocusBehavior,
  type Outline,
  type Point,
} from "./focus";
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

/** A mark a tooltip may describe, in the chart on screen. */
export type FocusMark = {
  /** Derived from the mark's `.tooltip()` call and data (`tooltipKey`), so
   *  it survives a re-run, which makes every node anew (#673). Marks with
   *  one key are one candidate. */
  key: string;
  rows: unknown[];
} & MarkAt;

/**
 * The focused row of a mark drawn through rows: its place among the mark's
 * rows, and the color of the line that drew it. The place,
 * not the row: a held focus outlives the resolve it was chosen on, and the
 * next one's rows are new objects when the flow makes them anew (a
 * `derive` that copies its rows, any Python `derive`), so the row is found
 * by its place in the mark's rows (`rowAt`).
 */
export type FocusPoint = { index: number; color?: string };

/** The row of `rows` at a focused point's place. Marks with one key are
 *  one candidate, whose rows are theirs one after another (equal rows, as
 *  equal keys say), so the place is read modulo the mark's own rows. */
export const rowAt = (rows: readonly unknown[], point: FocusPoint): unknown =>
  rows[point.index % rows.length];

const POINTER_EVENTS: InteractionEventType[] = [
  "pointermove",
  "pointerdown",
  "pointerup",
  "pointerleave",
];

/** A chart's tooltip focus: the focused mark's key and row, chosen among the
 *  marks with a `.tooltip()` of the chart on screen. */
export class TooltipFocus implements InputPrimitive, FramePart {
  /** No spec reads it: what it changes is the box, a part of the frame. */
  readonly specReaders = [];
  readonly events = POINTER_EVENTS;
  readonly needsFrame = true;
  /** The focused mark's key, or undefined with no focus. */
  key: string | undefined;
  /** On a mark drawn through rows, the focused row (`Candidate.points`);
   *  undefined on any other mark. */
  point: FocusPoint | undefined;
  private runtime: InteractionRuntime | undefined;
  /** The frame on screen. */
  private frame: InteractionFrame | undefined;
  /** Its marks with a tooltip ({@link marks}). */
  private listed: FocusMark[] | undefined;
  /** The first of them with each key: marks with one key are one
   *  candidate, and the box is beside the first. */
  private byKey: Map<string, FocusMark> | undefined;
  /** The candidates of the frame, and, by key, each candidate and
   *  each point of one, with the mark it belongs to: made at the first
   *  event on the frame ({@link choices}), so a chart no pointer is on makes
   *  none. A mark that moves on the frame (a live geometry channel, a
   *  build-in) drops them, and the next event makes them where the marks
   *  are then. */
  private made:
    | {
        candidates: Candidate[];
        byKey: Map<unknown, { choice: Candidate; mark: Candidate }>;
      }
    | undefined;
  private readonly tracked = createRoot((dispose) => ({
    /** Run a function, and drop the candidates once a signal it read
     *  changes. */
    run: createReaction(() => (this.made = undefined)),
    dispose,
  }));
  /** The pointer of the last event (a tap holds it, see `onEvent`). */
  private pointer: Point | undefined;
  private touch = false;

  constructor(private readonly behavior: FocusBehavior = defaultFocus) {}

  attach(runtime: InteractionRuntime): void {
    this.runtime = runtime;
  }

  /** The marks with a tooltip on the frame, listed once, when a pointer or a
   *  held focus asks for them. */
  private marks(): FocusMark[] {
    return (this.listed ??= this.frame?.tooltips?.() ?? []);
  }

  private choices(): NonNullable<TooltipFocus["made"]> {
    if (this.made !== undefined) return this.made;
    let candidates!: Candidate[];
    this.tracked.run(() => {
      candidates = candidatesOf(this.frame?.items ?? [], this.marks());
    });
    const byKey = new Map<unknown, { choice: Candidate; mark: Candidate }>();
    for (const c of candidates) {
      byKey.set(c.key, { choice: c, mark: c });
      for (const p of c.points ?? []) byKey.set(p.key, { choice: p, mark: c });
    }
    return (this.made = { candidates, byKey });
  }

  /** The focused candidate: the focused point, or the focused mark. */
  private current(): Candidate | undefined {
    if (this.key === undefined) return undefined;
    const mark = this.choices().byKey.get(this.key)?.mark;
    const point = this.point;
    return point === undefined
      ? mark
      : mark?.points?.find((p: PointCandidate) => p.index === point.index);
  }

  /** What the box describes: the mark on the frame with the focused key, and
   *  its focused row. */
  focused(): { mark: FocusMark; point: FocusPoint | undefined } | undefined {
    if (this.key === undefined) return undefined;
    if (this.byKey === undefined) {
      this.byKey = new Map();
      for (const m of this.marks())
        if (!this.byKey.has(m.key)) this.byKey.set(m.key, m);
    }
    const mark = this.byKey.get(this.key);
    return mark && { mark, point: this.point };
  }

  /** The box is the part of the frame a change of focus makes out of date. */
  redraw(frame: KeptFrame): Promise<void> {
    return frame.drawTooltip();
  }

  onFrame(frame: InteractionFrame): void {
    this.frame = frame;
    this.listed = undefined;
    this.byKey = undefined;
    this.made = undefined;
  }

  /** The chart is gone: drop its marks and its candidates. */
  detach(): void {
    this.key = undefined;
    this.point = undefined;
    this.runtime = undefined;
    this.frame = undefined;
    this.listed = undefined;
    this.byKey = undefined;
    this.made = undefined;
    this.tracked.dispose();
    this.pointer = undefined;
  }

  onEvent(
    type: InteractionEventType,
    event: Event,
    _hit: unknown,
    pt: SvgPoint | undefined
  ): void {
    // A tap holds the pointer where it tapped until the next tap: a touch
    // ends with `pointerleave`, which would close the box at once. A mouse
    // move goes back to plain hover.
    const kind = (event as PointerEvent).pointerType;
    if (type === "pointerdown")
      this.touch = kind !== undefined && kind !== "" && kind !== "mouse";
    else if (type === "pointermove" && kind === "mouse") this.touch = false;
    if (type === "pointerleave") {
      if (!this.touch) this.pointer = undefined;
    } else if (type !== "pointerup") this.pointer = pt && { x: pt.x, y: pt.y };
    this.choose();
  }

  /** Run the behavior on the current pointer and candidates, and have the box
   *  drawn again when the focused mark or point changes. */
  private choose(): void {
    // The box is no pointer target: the behavior runs on the frame's
    // geometry, as if the box were not there, so a mark or a row under the
    // open box is reachable, and the box is open exactly when the behavior
    // chooses a mark.
    const { candidates, byKey } = this.choices();
    const choice = this.behavior({
      pointer: this.pointer,
      candidates,
      current: this.current(),
      clicked: false,
    });
    const found = choice && byKey.get(choice.key);
    const key = found?.mark.key as string | undefined;
    const point =
      found && found.choice !== found.mark
        ? {
            index: (found.choice as PointCandidate).index!,
            color: (found.choice as PointCandidate).color,
          }
        : undefined;
    if (key === this.key && point?.index === this.point?.index) return;
    this.key = key;
    this.point = point;
    this.runtime?.invalidate(this);
  }
}

/**
 * Each registrar's focus: one per chart, for every `.tooltip()` in it, so
 * one pointer opens one box. It outlives the resolves of the chart, and two
 * charts drawing one spec focus apart.
 *
 * The focus is the chart's, not a `.tooltip()` call's, because a call is
 * not stable across resolves: a call written in a mark function, a
 * component thunk or a Python lambda mark is made anew on every resolve,
 * and once per group the function is called for. What tells its marks
 * apart across re-runs is their key (`FocusMark.key`), which comes from the
 * call's mark and fields and from the mark's rows.
 */
const focuses = new WeakMap<Registrar, TooltipFocus>();

/** The focus of the chart `registrar` renders, or undefined when no resolve
 *  of it met a `.tooltip()`. */
export const focusIn = (registrar: Registrar): TooltipFocus | undefined =>
  focuses.get(registrar);

/** The focus of the chart `registrar` renders, made on its first resolve
 *  that met a `.tooltip()`. */
export function focusOf(registrar: Registrar): TooltipFocus {
  let focus = focuses.get(registrar);
  if (focus === undefined) focuses.set(registrar, (focus = new TooltipFocus()));
  return focus;
}

/* ------------------------------ candidates ------------------------------ */

/** The candidates the drawn `items` make of `marks`: per key, the outline
 *  of every item the key's marks drew, their box, and where the layout
 *  placed them, in paint order (the last is on top). A mark that drew
 *  nothing with a box is no candidate. */
export function candidatesOf(
  items: DisplayList.PaintItem[],
  marks: FocusMark[]
): Candidate[] {
  // Which mark each node drew for: one per row, for a node whose rows are
  // marks of their own, else the one its node is or is in.
  const owners = new Map<string, { whole?: FocusMark; rows?: FocusMark[] }>();
  const ownersIn = (uid: string) => {
    let o = owners.get(uid);
    if (o === undefined) owners.set(uid, (o = {}));
    return o;
  };
  for (const m of marks)
    if (m.row === undefined)
      for (const n of breadthFirst(m.node)) ownersIn(n.uid).whole ??= m;
    else if (m.node.rowCount === 1) ownersIn(m.node.uid).whole = m;
    else (ownersIn(m.node.uid).rows ??= [])[m.row] = m;
  const parts = new Map<FocusMark, Drawn>();
  let painted = 0;
  /** What the owner of the next item painted drew so far, when it has one. */
  const drawnFor = (uid: string, row?: number): Drawn | undefined => {
    const order = painted++;
    const own = owners.get(uid);
    const m = (row === undefined ? undefined : own?.rows?.[row]) ?? own?.whole;
    if (m === undefined) return undefined;
    let drawn = parts.get(m);
    if (drawn === undefined) parts.set(m, (drawn = emptyDrawn()));
    drawn.top = order;
    return drawn;
  };
  walkItems(items, (item, at) => {
    if (item.kind === "rows") {
      const { id, shape, x, y, w, h, rows } = item;
      for (let i = 0; i < rows.length; i++) {
        const drawn = drawnFor(id, rows[i]);
        if (drawn === undefined) continue;
        const part =
          shape === "rect"
            ? boxPart(x[i], y[i], w[i], h[i], false)
            : boxPart(
                x[i] - w[i],
                y[i] - h[i],
                2 * w[i],
                2 * h[i],
                isCircle(w[i], h[i])
              );
        addParts(drawn, [part]);
      }
      return;
    }
    const { uid, row } = drawerOf(item.id ?? "");
    const drawn = drawnFor(uid, row);
    if (drawn === undefined) return;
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
  const byKey = new Map<
    string,
    Candidate & { marks: FocusMark[]; drawnPoints: DrawnPoint[]; top: number }
  >();
  for (const m of marks) {
    const drawn = parts.get(m);
    if (drawn === undefined || drawn.outline.length === 0) continue;
    const c = byKey.get(m.key);
    if (c === undefined)
      byKey.set(m.key, {
        key: m.key,
        datum: m.rows,
        box: drawn.box,
        position: {},
        outline: drawn.outline,
        marks: [m],
        drawnPoints: drawn.points,
        top: drawn.top,
      });
    else {
      // Marks that share a key are one candidate: the union of their parts,
      // grown part by part (rebuilding the box from the merged outline on
      // each merge is quadratic in the number of marks).
      // The first mark's rows are its own: copy them before adding to them.
      if (c.marks.length === 1) c.datum = [...c.datum];
      for (const r of m.rows) c.datum.push(r);
      const merged = { outline: c.outline, box: c.box, points: c.drawnPoints };
      addParts(merged, drawn.outline);
      c.box = merged.box;
      for (const p of drawn.points) c.drawnPoints.push(p);
      c.marks.push(m);
      c.top = Math.max(c.top, drawn.top);
    }
  }
  // In paint order, by the last item each candidate painted: a candidate
  // after another is drawn over it where they overlap (`Focus.hit`).
  return [...byKey.values()]
    .sort((a, b) => a.top - b.top)
    .map(({ marks: ms, drawnPoints, top: _top, ...c }, i): Candidate => {
      let position: Candidate["position"] | undefined;
      return {
        ...c,
        // Read when a behavior asks how near the mark is, which it does of
        // the few marks within its reach.
        get position() {
          if (position === undefined) {
            const [px, py] = positionAxes(ms[0]);
            position = {
              x: px ? (c.box.x0 + c.box.x1) / 2 : undefined,
              y: py ? (c.box.y0 + c.box.y1) / 2 : undefined,
            };
          }
          return position;
        },
        ...(drawnPoints.length > 0 && {
          points: pointsOf(i, c.datum, drawnPoints),
        }),
      };
    });
}

/** A row point as drawn, in svg px, with the stroke of the item that drew
 *  it (the marker on a focused point takes it). */
type DrawnPoint = DrawnRowPoint & { color: string | undefined };

/** A point candidate, with its row's place among its mark's rows and the
 *  color its line is drawn in. */
type PointCandidate = Candidate & { index?: number; color?: string };

/** The drawn row points of the frame's candidate `mark` as candidates. A
 *  point's key is its row's place among the mark's rows, after the mark's
 *  place among the candidates, so it tells the points of one frame apart. It
 *  leaves out the mark's own key, which holds all of the mark's rows, so
 *  that a key per point takes time in the points alone. The focus keeps the
 *  mark's key and the row's place ({@link FocusPoint}), which are stable
 *  across re-runs. A point whose row is not among the mark's rows is left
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

/** An outline being collected, the box of its parts so far, and the
 *  points of the rows it is drawn through. */
/** What one owner drew: its outline, its box, its row points, and the paint
 *  place of its last item (`top`). */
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
