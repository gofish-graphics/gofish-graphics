// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Rendering — /internals/core/rendering
// </gofish-wiki>

/**
 * What only a finished layout knows of whether it fits (`finishedCost.ts`): the
 * area its labels cover each other by (axis labels and the text of
 * `.label()`), and the pixels it warned are drawn past the render's size.
 */
import { GoFishNode } from "../_node";
import type { LayoutWarning } from "../layoutWarnings";
import { labelNodes } from "../labels/labelNode";
import { turnPoint, turnedBox } from "../geometry/plane";
import type { BoundingBox } from "../../util/bbox";

/** Clearance (px) two labels need to count as not overlapping. */
const LABEL_GAP = 2;

/** Extents smaller than this are rounding noise, not overlap. */
const EPS = 1e-6;

/**
 * One label's final geometry, in the root node's frame: the label's
 * unrotated box `rel` around its origin `pivot`, turned by `rotate` degrees
 * (as `Text` and the label node apply it) about `pivot`.
 */
export type LabelBox = {
  pivot: [number, number];
  rotate: number;
  rel: BoundingBox;
  /** The least distance from another label, if it states one. */
  spacing?: number;
};

/** Where `n`'s local origin is in the root's frame, plus `local`. */
function inRootFrame(n: GoFishNode, local: [number, number]): [number, number] {
  const p: [number, number] = [local[0], local[1]];
  for (const dir of [0, 1] as const) {
    let a: GoFishNode | undefined = n;
    while (a) {
      p[dir] += a.projectedTranslate(dir) ?? 0;
      a = a.parent as GoFishNode | undefined;
    }
  }
  return p;
}

/**
 * Read every label's final geometry off a laid-out tree, in the root's frame:
 * layout pixels, which are the screen up to the gutter offset, so overlap
 * measured here equals overlap on screen. An axis label is a `Text` tagged
 * `axisLabel`; a `.label()` label, or a coordinate space's axis label, is a
 * label node. A label drawn on the page inside a coordinate space (one with
 * moves) is placed only when it is lowered, so it is not read.
 * TODO(#1486): a time axis's label rows are plain `Text` with no tag, so
 * they are not read either.
 */
export function collectLabelBoxes(root: GoFishNode): LabelBox[] {
  const out: LabelBox[] = [];
  let skipped = 0;
  // A box with a coordinate that is not finite would never overlap
  // anything, so it is skipped out loud instead of passing silently.
  const push = (b: LabelBox) => {
    const { minX, maxX, minY, maxY } = b.rel;
    if ([...b.pivot, b.rotate, minX, maxX, minY, maxY].every(Number.isFinite))
      out.push(b);
    else skipped++;
  };
  const visit = (n: GoFishNode) => {
    const label = labelNodes.get(n);
    if ((label !== undefined || n.axisLabel) && n.visibility() !== "shown") {
      // Not painted (it, its mark or an ancestor is hidden): not read.
    } else if (label !== undefined) {
      if (!label.state.hidden && !label.onPage && n.transform !== undefined) {
        const { hx, hy } = label.halfSize(0);
        // The box's center is its extent's middle, as the label node lowers
        // it: a placement that turns the label resizes its extent about the
        // laid-out `min` (`setExtent`), so the center is not the origin.
        // Its translate is the one it is lowered at: a node is lowered at
        // `_displayTransform`, which is `projectedTranslate` on each axis.
        // An ancestor that shifts its children only when lowered (`offset`)
        // is not seen here (#1491).
        const [x, y] = n.intrinsicDims ?? [];
        push({
          pivot: inRootFrame(n, [
            x ? x.min! + x.size! / 2 : 0,
            y ? y.min! + y.size! / 2 : 0,
          ]),
          rotate: label.state.angle,
          rel: { minX: -hx, maxX: hx, minY: -hy, maxY: hy },
        });
      }
    } else if (n.axisLabel) {
      const layout = n.renderData?.layout as
        | { bbox: BoundingBox; anchor: { x: number; y: number } }
        | undefined;
      if (layout) {
        // The pivot is the glyph anchor, which sits `glyphDy` below the
        // text's origin (its box's start edge).
        push({
          pivot: inRootFrame(n, [
            0,
            (n.renderData?.glyphDy as number | undefined) ?? 0,
          ]),
          rotate: (n.args?.rotate as number | undefined) ?? 0,
          rel: {
            minX: layout.bbox.minX - layout.anchor.x,
            maxX: layout.bbox.maxX - layout.anchor.x,
            minY: layout.bbox.minY - layout.anchor.y,
            maxY: layout.bbox.maxY - layout.anchor.y,
          },
          spacing: n.axisLabel.spacing,
        });
      }
    }
    for (const c of n.children) if (c instanceof GoFishNode) visit(c);
  };
  visit(root);
  if (skipped > 0)
    console.warn(
      `[gofish:layout] ${skipped} label(s) have no finite ` +
        "box after layout and are left out of the overlap check."
    );
  return out;
}

/** Overlap of [a0, a1] and [b0, b1], which have to be `gap` apart; negative
 *  when they are further. */
const overlap1 = (
  a0: number,
  a1: number,
  b0: number,
  b1: number,
  gap: number
) => Math.min(a1, b1) - Math.max(a0, b0) + gap;

/** `b`'s box, turned by `turn` about the frame's origin first: in the
 *  frame where labels at angle `-turn` are upright. */
const boxIn = (b: LabelBox, turn: number): BoundingBox => {
  const [px, py] = turnPoint(b.pivot, turn);
  const r = turnedBox(b.rel, b.rotate + turn);
  return {
    minX: px + r.minX,
    maxX: px + r.maxX,
    minY: py + r.minY,
    maxY: py + r.maxY,
  };
};

/** The area two boxes that have to be `gap` apart share. */
function boxOverlap(a: BoundingBox, b: BoundingBox, gap: number): number {
  const ox = overlap1(a.minX, a.maxX, b.minX, b.maxX, gap);
  const oy = overlap1(a.minY, a.maxY, b.minY, b.maxY, gap);
  return ox <= EPS || oy <= EPS ? 0 : ox * oy;
}

/**
 * The area a set of labels cover each other by. Two labels have to be as far
 * apart as the one that asks for more says, or else `LABEL_GAP`, and the area
 * counts that space: it is the overlap of the two boxes, each widened by half
 * of it on every side. Two labels at one angle are compared in the frame where
 * they are upright, which is exact (a slanted label's axis-aligned bounding box
 * would report overlaps between parallel slanted labels that do not touch); two
 * at different angles are compared by their bounding boxes on the screen.
 */
export function overlapOf(labels: readonly LabelBox[]): number {
  /** How far apart two labels have to be. */
  const gapOf = (a: LabelBox, b?: LabelBox) =>
    Math.max(a.spacing ?? LABEL_GAP, b?.spacing ?? LABEL_GAP);
  const widest = Math.max(LABEL_GAP, ...labels.map((l) => gapOf(l)));
  const screen = labels.map((b) => ({ b, box: boxIn(b, 0) }));
  // Sweep along screen x: once a box starts past the current one's widened
  // end, no later box (sorted by start) can touch it.
  screen.sort((a, b) => a.box.minX - b.box.minX);
  let area = 0;
  for (let i = 0; i < screen.length; i++) {
    const a = screen[i];
    for (let j = i + 1; j < screen.length; j++) {
      const b = screen[j];
      if (b.box.minX > a.box.maxX + widest) break;
      const gap = gapOf(a.b, b.b);
      let shared = boxOverlap(a.box, b.box, gap);
      if (shared > 0 && a.b.rotate === b.b.rotate)
        shared = boxOverlap(
          boxIn(a.b, -a.b.rotate),
          boxIn(b.b, -a.b.rotate),
          gap
        );
      area += shared;
    }
  }
  return area;
}

/** How many pixels a layout's graphic draws past where it may: its fixed
 *  parts past their slot, and its ink past the render's size, as the
 *  layout warned (`layoutWarnings.ts`). */
export function overflowOf(warnings: readonly LayoutWarning[]): number {
  let px = 0;
  for (const w of warnings) {
    if (w.kind === "fixed-overflow") px += Math.max(0, w.needed - w.available);
    else if (w.kind === "ink-overflow" && w.overflow)
      px += Math.max(0, w.overflow[0]) + Math.max(0, w.overflow[1]);
  }
  return px;
}
