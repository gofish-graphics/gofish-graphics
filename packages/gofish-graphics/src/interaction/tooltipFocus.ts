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
 * it publishes and every pointer event. The candidates are the frame's marks,
 * with the drawn items' boxes (the layout's, not the DOM's) and where the
 * layout placed each mark (`candidates.ts`). On each event it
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
import type {
  FramePart,
  InputPrimitive,
  InteractionEventType,
  InteractionFrame,
  SvgPoint,
} from "./types";
import type { Registrar } from "./resolveContext";
import type { KeptFrame } from "../ast/keptFrame";
import type { InteractionRuntime } from "./runtime";
import { defaultFocus, type FocusBehavior, type Point } from "./focus";
import {
  Candidates,
  Marks,
  type FocusMark,
  type MarkKey,
  type PointCandidate,
} from "./candidates";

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
  /** The focused mark, or undefined with no focus. */
  mark: MarkKey | undefined;
  /** On a mark drawn through rows, the focused row (`Candidate.points`);
   *  undefined on any other mark. */
  point: FocusPoint | undefined;
  private runtime: InteractionRuntime | undefined;
  /** The frame on screen. */
  private frame: InteractionFrame | undefined;
  /** Its marks with a tooltip ({@link marks}). */
  private listed: Marks | undefined;
  /** The candidates of the frame, read from it at the first
   *  event on it ({@link candidates}), so a chart no pointer is on has
   *  none. A mark that moves on the frame (a live geometry channel, a
   *  build-in) drops them, and the next event reads them where the marks
   *  are then. */
  private drawn: Candidates | undefined;
  private readonly tracked = createRoot((dispose) => ({
    /** Run a function, and drop the candidates once a signal it read
     *  changes. */
    run: createReaction(() => (this.drawn = undefined)),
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
  private marks(): Marks {
    return (this.listed ??= new Marks(this.frame?.tooltips?.() ?? []));
  }

  private candidates(): Candidates {
    // Only when there are none: a run follows the signals it reads and no
    // longer those of the run before.
    if (this.drawn === undefined)
      this.tracked.run(() => {
        const { items = [], size = { width: 0, height: 0 } } = this.frame ?? {};
        this.drawn = new Candidates(items, this.marks(), size);
      });
    return this.drawn!;
  }

  /** The number of the first mark with the focused key: marks with one key are
   *  one candidate, and the box is beside the first. */
  private focusedMark(): number | undefined {
    return this.mark && this.marks().first(this.mark);
  }

  /** What the box describes: the mark on the frame with the focused key, and
   *  its focused row. */
  focused(): { mark: FocusMark; point: FocusPoint | undefined } | undefined {
    const mark = this.focusedMark();
    return mark === undefined
      ? undefined
      : { mark: this.marks().at(mark), point: this.point };
  }

  /** The box is the part of the frame a change of focus makes out of date. */
  redraw(frame: KeptFrame): Promise<void> {
    return frame.drawTooltip();
  }

  onFrame(frame: InteractionFrame): void {
    this.frame = frame;
    this.listed = undefined;
    this.drawn = undefined;
  }

  /** The chart is gone: drop its marks and its candidates. */
  detach(): void {
    this.mark = undefined;
    this.point = undefined;
    this.runtime = undefined;
    this.frame = undefined;
    this.listed = undefined;
    this.drawn = undefined;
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
    const { pointer, point } = this;
    const drawn = this.candidates();
    const focused = this.focusedMark();
    const current = focused === undefined ? undefined : drawn.of(focused);
    const choice = this.behavior({
      pointer,
      near: (reach) => (pointer ? drawn.near(pointer, reach) : []),
      current,
      currentPoint:
        point &&
        current?.points?.find((p: PointCandidate) => p.index === point.index),
      clicked: false,
    }) as PointCandidate | undefined;
    const mark =
      choice && this.marks().key((choice.of ?? choice).key as number);
    const next =
      choice?.index === undefined
        ? undefined
        : { index: choice.index, color: choice.color };
    if (mark?.key === this.mark?.key && next?.index === point?.index) return;
    this.mark = mark;
    this.point = next;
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
 * apart across re-runs is their key (`NodeMarks.key`), which comes from the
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
