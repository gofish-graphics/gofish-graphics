/**
 * [prototype] Row-local choices: an axis label row's angle and a numeric
 * axis's tick step are settled from one layout, on the row's own labels,
 * with the same check every straightline spec passes (`score.ts`).
 *
 * A row's labels are re-made from the layout without laying anything out
 * again. Each label keeps its anchor: the point of its text that sits on its
 * tick. The anchor is the middle of the text when the text runs along the
 * axis, and otherwise the end of the text nearer the axis (the start of a
 * label that hangs away from the axis, the end of one that runs toward it).
 * This restates where `elaborate.tsx` places a turned label, which it does
 * with constraints rather than one function; a shared placement function
 * would be the right home for the rule (declared shortcut).
 */
import type { GoFishNode } from "../_node";
import type { LayoutData } from "../gofish";
import { estimateTextDimensions } from "../shapes/text";
import { turnPoint } from "../geometry/plane";
import { fmtNum } from "../elaborationUtils";
import { ticksAtStep } from "../axes/elaborate";
import type { ResolvedFont } from "../font";
import {
  axisOfAnglePath,
  type LocalChoice,
  type Straightline,
} from "./firstFit";
import { boxIn, collectLabelBoxes, scoreLabels, type LabelBox } from "./score";

type Row = NonNullable<LabelBox["row"]>;

/** Where along its text a label's anchor sits, from 0 (start) to 1 (end),
 *  for a label at `angle` degrees in a row on `dim`. */
function anchorAlong(dim: 0 | 1, angle: number, side: "start" | "end"): number {
  const r = (angle * Math.PI) / 180;
  const across = dim === 0 ? Math.sin(r) : Math.cos(r);
  if (Math.abs(across) < 1e-9) return 0.5;
  // The axis is toward smaller cross coordinates from a row on the pixel
  // end side (below an x axis, right of a y axis), larger from the start.
  const towardAxis = side === "end" ? -1 : 1;
  return across * towardAxis > 0 ? 1 : 0;
}

/** The point of `b`'s text, on its baseline, a fraction `f` along it. */
function textPoint(b: LabelBox, f: number): [number, number] {
  const u = b.rel.minX + f * (b.rel.maxX - b.rel.minX);
  const [dx, dy] = turnPoint([u, 0], b.rotate);
  return [b.pivot[0] + dx, b.pivot[1] + dy];
}

/** `b` turned to `angle` about its anchor. */
function turned(b: LabelBox, row: Row, angle: number): LabelBox {
  const side = row.pixelSide ?? "end";
  const a = textPoint(b, anchorAlong(row.dim, b.rotate, side));
  const f = anchorAlong(row.dim, angle, side);
  const u = b.rel.minX + f * (b.rel.maxX - b.rel.minX);
  const [dx, dy] = turnPoint([u, 0], angle);
  return { ...b, pivot: [a[0] - dx, a[1] - dy], rotate: angle };
}

/** Whether no two labels of one row overlap. Rows are checked apart: a
 *  turn deepens a row and moves the rows outside it, so their anchors in
 *  the first layout say nothing about where they sit against each other
 *  (and no overlap between two rows was ever recorded). */
const passes = (boxes: readonly LabelBox[]) => {
  const rows = new Map<string, LabelBox[]>();
  for (const b of boxes) {
    const k = b.row ? `${b.row.dim}:${b.row.depth}` : "";
    rows.set(k, [...(rows.get(k) ?? []), b]);
  }
  return [...rows.values()].every((r) => scoreLabels(r)[1] === 0);
};

/** Whether a drawn row fails the check on its own: two of its labels
 *  overlap, or a label whose anchor is on the canvas reaches past it (the
 *  row's own overhang, #1115). A label whose tick is already off the canvas
 *  is the graphic's overflow, which no setting of the row can fix. */
const rowFails = (boxes: readonly LabelBox[], r: LayoutData) =>
  !passes(boxes) ||
  boxes.some((b) => {
    const [ax, ay] = textPoint(
      b,
      anchorAlong(b.row!.dim, b.rotate, b.row!.pixelSide ?? "end")
    );
    const on = (v: number, size: number) => v >= -0.5 && v <= size + 0.5;
    if (!on(ax, r.width) || !on(ay, r.height)) return false;
    const x = boxIn(b, 0);
    return (
      x.minX < -0.5 ||
      x.maxX > r.width + 0.5 ||
      x.minY < -0.5 ||
      x.maxY > r.height + 0.5
    );
  });

/** The labels of the rows `inRow` picks out, in a laid-out root. */
const rowBoxes = (root: GoFishNode, inRow: (r: Row) => boolean) =>
  collectLabelBoxes(root).filter((b) => b.row !== undefined && inRow(b.row));

/** A row's angle choice: its labels turned to each alternative. */
function angleChoice(
  root: GoFishNode,
  inRow: (r: Row) => boolean,
  alternatives: readonly unknown[]
): LocalChoice<LayoutData> {
  return {
    solve: () => {
      const boxes = rowBoxes(root, inRow);
      for (let i = 0; i < alternatives.length; i++) {
        const a = alternatives[i];
        if (a === "hidden") return i;
        const angle = typeof a === "number" ? a : 0;
        if (passes(boxes.map((b) => turned(b, b.row!, angle)))) return i;
      }
      return alternatives.length - 1;
    },
    failsIn: (r) => rowFails(rowBoxes(r.child, inRow), r),
  };
}

/** A numeric axis's tick-step choice: the labels each step draws, placed
 *  by the map from value to anchor that the drawn labels give. */
function tickChoice(
  root: GoFishNode,
  inRow: (r: Row) => boolean,
  alternatives: readonly unknown[],
  meta: { lo: number; hi: number; mirrored: boolean }
): LocalChoice<LayoutData> {
  return {
    solve: () => {
      const drawn = rowBoxes(root, inRow).filter(
        (b) => b.row!.value !== undefined
      );
      if (drawn.length < 2) return 0;
      const row = drawn[0].row!;
      const side = row.pixelSide ?? "end";
      const along = row.dim;
      // The anchor of each drawn label, and a line through them by value.
      const pts = drawn.map((b) => ({
        v: b.row!.value!,
        a: textPoint(b, anchorAlong(along, b.rotate, side)),
      }));
      const n = pts.length;
      const mv = pts.reduce((s, p) => s + p.v, 0) / n;
      const ma = pts.reduce((s, p) => s + p.a[along], 0) / n;
      const cross = pts.reduce((s, p) => s + p.a[1 - along], 0) / n;
      const sv = pts.reduce((s, p) => s + (p.v - mv) ** 2, 0);
      const slope =
        pts.reduce((s, p) => s + (p.v - mv) * (p.a[along] - ma), 0) / sv;
      const angle = drawn[0].rotate;
      const font = drawn[0].font as ResolvedFont;
      for (let i = 0; i < alternatives.length; i++) {
        const step = alternatives[i];
        if (step === undefined) {
          if (passes(drawn)) return i;
          continue;
        }
        const boxes = ticksAtStep(meta.lo, meta.hi, step as number).map(
          (v): LabelBox => {
            const text = fmtNum(meta.mirrored ? Math.abs(v) : v);
            const d = estimateTextDimensions(text, font);
            const rel = {
              minX: 0,
              maxX: d.width,
              minY: -d.ascent,
              maxY: -d.descent,
            };
            const anchor: [number, number] = [0, 0];
            anchor[along] = ma + slope * (v - mv);
            anchor[1 - along] = cross;
            const u = anchorAlong(along, angle, side) * d.width;
            const [dx, dy] = turnPoint([u, 0], angle);
            return {
              pivot: [anchor[0] - dx, anchor[1] - dy],
              rotate: angle,
              rel,
            };
          }
        );
        if (passes(boxes)) return i;
      }
      return alternatives.length - 1;
    },
    // A sparser step can drop the end tick whose label overhangs, so an
    // overhang is the row's to fix too.
    failsIn: (r) => rowFails(rowBoxes(r.child, inRow), r),
  };
}

/** The local choices `line` met, each ready to solve from `result`, the
 *  layout where every local choice took its first alternative. */
export function localChoices(
  result: LayoutData,
  line: Straightline
): Map<unknown, LocalChoice<LayoutData>> {
  const out = new Map<unknown, LocalChoice<LayoutData>>();
  const session = result.child.tryGetRenderSession();
  for (const m of line.met) {
    if (!m.local) continue;
    if (typeof m.key === "string" && m.key.startsWith("label.angle auto ")) {
      const [dim, kind, depth] = m.key.slice(17).split(":");
      out.set(
        m.key,
        angleChoice(
          result.child,
          (r) => r.dim === +dim && r.kind === kind && r.depth === +depth,
          m.alternatives
        )
      );
    } else if (typeof m.key === "string" && m.key.startsWith("ticks ")) {
      const [dim, depth] = m.key.slice(6).split(":");
      const meta = session?.tickChoices?.get(m.key);
      if (meta === undefined) continue;
      out.set(
        m.key,
        tickChoice(
          result.child,
          (r) =>
            r.dim === +dim && r.kind === "continuous" && r.depth === +depth,
          m.alternatives,
          meta
        )
      );
    } else {
      const dim = axisOfAnglePath(m.path);
      if (dim === undefined) continue;
      out.set(
        m.key,
        angleChoice(result.child, (r) => r.dim === dim, m.alternatives)
      );
    }
  }
  return out;
}
