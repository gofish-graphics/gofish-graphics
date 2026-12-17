// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Rendering — /internals/core/rendering
// </gofish-wiki>

/**
 * The check a straightline spec's laid-out result must pass to be drawn
 * (`choice/firstFit.ts`): nothing is drawn past the render's size, and no
 * two labels overlap (axis labels and the text of `.label()`). Its score is
 * `[pixels drawn past the size, label overlap area, overlapping pairs]`,
 * lower is better, and it passes when the first and the last are zero.
 *
 * The check reads the finished layout, not a choice: one score for the whole
 * result, whatever made it.
 */
import { GoFishNode } from "../_node";
import type { LayoutWarning } from "../layoutWarnings";
import { labelNodes } from "../labels/labelNode";
import { turnPoint, turnedBox } from "../geometry/plane";
import type { BoundingBox } from "../../util/bbox";
import type { Score } from "./firstFit";

/** Clearance (px) two labels need to count as not overlapping. Default
 *  y-axis tick labels are often closer than this at ordinary heights, so a
 *  spec with them fails every straightline spec (#1487). */
const LABEL_GAP = 2;

/** Extents smaller than this are rounding noise, not overlap. */
const EPS = 1e-6;

/**
 * One label's final geometry, in the root node's frame: the label's
 * unrotated box `rel` around its origin `pivot`, turned by `rotate` degrees
 * (as `Text` and the label node apply it) about `pivot`.
 */
export type LabelBox = {
  /** [ff-stats] a key stable across straightline specs. */
  key?: string;
  /** [prototype] The axis label row the label is in, if it is one. */
  row?: {
    dim: 0 | 1;
    kind: "ordinal" | "continuous";
    depth: number;
    pixelSide?: "start" | "end";
    value?: number;
  };
  /** [prototype] The font an axis label is drawn in. */
  font?: unknown;
  pivot: [number, number];
  rotate: number;
  rel: BoundingBox;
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
  const seen = new Map<string, number>();
  const keyOf = (base: string) => {
    const i = seen.get(base) ?? 0;
    seen.set(base, i + 1);
    return `${base}#${i}`;
  };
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
    if (label !== undefined) {
      if (!label.state.hidden && !label.onPage && n.transform !== undefined) {
        const hx = label.metrics.w / 2 + label.metrics.pad[0];
        const hy = label.metrics.h / 2 + label.metrics.pad[1];
        // The box's center is its extent's middle, as the label node lowers
        // it: a placement that turns the label resizes its extent about the
        // laid-out `min` (`setExtent`), so the center is not the origin.
        // Its translate is the one it is lowered at: a node is lowered at
        // `_displayTransform`, which is `projectedTranslate` on each axis.
        // An ancestor that shifts its children only when lowered (`offset`)
        // is not seen here (#1491).
        const [x, y] = n.intrinsicDims ?? [];
        push({
          key: keyOf(`label:${(label as any).text ?? ""}`),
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
        | {
            bbox: BoundingBox;
            anchor: { x: number; y: number };
            font: unknown;
          }
        | undefined;
      if (layout) {
        // The pivot is the glyph anchor, which sits `glyphDy` below the
        // text's origin (its box's start edge).
        push({
          key: keyOf(
            `axis${n.axisLabel.dim}.${n.axisLabel.depth}:${String(n.args?.text ?? "")}`
          ),
          row: n.axisLabel,
          font: layout.font,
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
        });
      }
    }
    for (const c of n.children) if (c instanceof GoFishNode) visit(c);
  };
  visit(root);
  if (skipped > 0)
    console.warn(
      `[gofish:layout] firstFit check: ${skipped} label(s) have no finite ` +
        "box after layout and are left out of the overlap check."
    );
  return out;
}

/** Overlap of [a0, a1] and [b0, b1], after widening each by `pad` on both
 *  sides; negative when they are apart. */
const overlap1 = (a0: number, a1: number, b0: number, b1: number, pad = 0) =>
  Math.min(a1, b1) - Math.max(a0, b0) + 2 * pad;

/** `b`'s box, turned by `turn` about the frame's origin first: in the
 *  frame where labels at angle `-turn` are upright. */
export const boxIn = (b: LabelBox, turn: number): BoundingBox => {
  const [px, py] = turnPoint(b.pivot, turn);
  const r = turnedBox(b.rel, b.rotate + turn);
  return {
    minX: px + r.minX,
    maxX: px + r.maxX,
    minY: py + r.minY,
    maxY: py + r.maxY,
  };
};

/** Whether two boxes overlap with the clearance, and the area they share. */
function boxOverlap(
  a: BoundingBox,
  b: BoundingBox
): { hit: boolean; area: number } {
  const pad = LABEL_GAP / 2;
  const ox = overlap1(a.minX, a.maxX, b.minX, b.maxX, pad);
  const oy = overlap1(a.minY, a.maxY, b.minY, b.maxY, pad);
  if (ox <= EPS || oy <= EPS) return { hit: false, area: 0 };
  const ax = overlap1(a.minX, a.maxX, b.minX, b.maxX);
  const ay = overlap1(a.minY, a.maxY, b.minY, b.maxY);
  return { hit: true, area: ax > EPS && ay > EPS ? ax * ay : 0 };
}

/**
 * Score a set of labels: `[overlap area, overlapping pairs]`. A pair
 * overlaps when the boxes, each widened by half of `LABEL_GAP` on every
 * side, overlap; the area counts only the unwidened overlap. Two labels at
 * one angle are compared in the frame where they are upright, which is
 * exact (a slanted label's axis-aligned bounding box would report overlaps
 * between parallel slanted labels that do not touch); two at different
 * angles are compared by their bounding boxes on the screen.
 */
export function scoreLabels(labels: readonly LabelBox[]): [number, number] {
  const screen = labels.map((b) => ({ b, box: boxIn(b, 0) }));
  const info = (globalThis as any).__ffScoreInfo;
  if (info)
    for (const { b, box } of screen)
      info.labels[b.key ?? "?"] = [box.minX, box.minY, box.maxX, box.maxY].map(
        (v) => Math.round(v * 10) / 10
      );
  if (info)
    for (const { b } of screen)
      (info.geo ??= {})[b.key ?? "?"] = [
        ...b.pivot,
        b.rotate,
        b.rel.minX,
        b.rel.minY,
        b.rel.maxX,
        b.rel.maxY,
      ].map((v) => Math.round(v * 100) / 100);
  // Sweep along screen x: once a box starts past the current one's widened
  // end, no later box (sorted by start) can touch it.
  screen.sort((a, b) => a.box.minX - b.box.minX);
  let area = 0;
  let pairs = 0;
  for (let i = 0; i < screen.length; i++) {
    const a = screen[i];
    for (let j = i + 1; j < screen.length; j++) {
      const b = screen[j];
      if (b.box.minX > a.box.maxX + LABEL_GAP) break;
      let o = boxOverlap(a.box, b.box);
      if (!o.hit) continue;
      if (a.b.rotate === b.b.rotate) {
        o = boxOverlap(boxIn(a.b, -a.b.rotate), boxIn(b.b, -a.b.rotate));
        if (!o.hit) continue;
      }
      pairs++;
      area += o.area;
      (globalThis as any).__ffScoreInfo?.pairs.push([a.b.key, b.b.key]);
    }
  }
  return [area, pairs];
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

/** The score of a laid-out result (see the module header). */
export function scoreLayout(data: {
  child: GoFishNode;
  warnings: readonly LayoutWarning[];
}): Score {
  const [area, pairs] = scoreLabels(collectLabelBoxes(data.child));
  return [overflowOf(data.warnings), area, pairs];
}

/** The check: nothing past the size, and no two labels overlapping. */
export const layoutPasses = (score: Score): boolean =>
  score[0] <= EPS && score[2] === 0;
