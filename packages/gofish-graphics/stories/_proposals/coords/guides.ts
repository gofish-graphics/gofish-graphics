// One rule for axes and grid lines under any coordinate space (prototype).
//
// A grid line is a line of constant coordinate drawn through the space. An
// axis is the grid line on one edge of the space's box, plus tick marks and
// tick labels. Grid lines and axis edges are ordinary marks in the space's
// own data coordinates, drawn in a layer inside the same coord as the data,
// so the engine bends them; nothing here knows which space it is drawn in.
//
// Ticks and labels are not bent: a tick is a straight segment on the page,
// a fixed number of pixels long, leaving the axis in the local direction of
// the other coordinate (out of the box), and its label sits a fixed gap
// beyond the tick's end in that same direction, upright. See `warpLabels`.

import { chart, group, scatter, line, text } from "../../../src/lib";
import { GoFishNode } from "../../../src/ast/_node";
import type { CoordinateTransform } from "../../../src/ast/coordinateTransforms/coord";

export type GuideAxis = {
  /** The data window of this coordinate (the space's declared window). */
  window: [number, number];
  /** Where grid lines, ticks and labels go. */
  ticks: number[];
  format?: (t: number) => string;
  /** The edge of the OTHER coordinate the axis sits on, or none. Default
   *  "min". */
  at?: "min" | "max" | "none";
  /** Draw grid lines across the box. Default true. */
  grid?: boolean;
};

export type GuideOptions = {
  x: GuideAxis;
  y: GuideAxis;
  /** Tick length in pixels. Default 5. */
  tick?: number;
  /** Label font size. Default 9. */
  fontSize?: number;
  /** Points per line. Default 32. */
  samples?: number;
  /** Grid line color. Default a light grey. */
  gridStroke?: string;
};

const GRID = "#e3e3e3";
const AXIS = "#777";
const LABEL = "#555";
const TICK = 5;

/** The grid, the axis edges, the ticks and the tick labels, as marks to
 *  put in a layer inside the coord, lines under the data and labels over
 *  it. Ticks and labels need `warpLabels` on the coord. */
export const guides = ({ x, y, tick = TICK, fontSize = 9, samples = 32, gridStroke = GRID }: GuideOptions) => {
  const grid: any[] = [];
  const edges: any[] = [];
  const ticks: any[] = [];
  const labels: any[] = [];
  // WALL: a line's segments are resampled adaptively through the transform
  // (adaptive-resampling.ts:95-120), and a segment whose ends map to one
  // point (a full circle) or whose midpoint lands on the chord (a symmetric
  // S) is never split. So each line is handed `samples` points, not two.
  const seg = (into: any[], id: string, a: number[], b: number[]) => {
    for (let i = 0; i <= samples; i++) {
      const f = i / samples;
      into.push({ id, i, x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f });
    }
  };
  // Axis 0 is x, axis 1 is y; `pt(axis, c, o)` is the point with coordinate
  // c on `axis` and o on the other one.
  const pt = (axis: 0 | 1, c: number, o: number) => (axis === 0 ? [c, o] : [o, c]);
  ([x, y] as const).forEach((ax, axis) => {
    const other = axis === 0 ? y : x;
    const [lo, hi] = other.window;
    const a = axis as 0 | 1;
    for (const t of ax.ticks) {
      if (ax.grid !== false) seg(grid, `g${axis}:${t}`, pt(a, t, lo), pt(a, t, hi));
      if (ax.at === "none") continue;
      const edge = ax.at === "max" ? hi : lo;
      const out = ax.at === "max" ? 1 : -1;
      // Both anchored where the tick meets the axis; `warpLabels` draws the
      // tick and places the label from there, along `dir` (the other
      // coordinate, pointing out of the box).
      const [fx, fy] = pt(a, t, edge);
      const dir = pt(a, 0, out);
      ticks.push({ id: `t${axis}:${t}`, x: fx, y: fy, label: "", __guide: { dx: dir[0], dy: dir[1], tick } });
      labels.push({
        id: `l${axis}:${t}`,
        x: fx,
        y: fy,
        label: ax.format ? ax.format(t) : String(t),
        __guide: { dx: dir[0], dy: dir[1], push: tick },
      });
    }
    if (ax.at !== "none") {
      const edge = ax.at === "max" ? hi : lo;
      seg(edges, `e${axis}`, pt(a, ax.window[0], edge), pt(a, ax.window[1], edge));
    }
  });
  const lines = (rows: any[], stroke: string, strokeWidth: number) =>
    chart(rows)
      .flow(group({ by: "id" }), scatter({ by: "i", x: "x", y: "y" }))
      .mark(line({ stroke, strokeWidth }));
  // A tick is an empty text at its foot, which `warpLabels` lowers as a
  // pixel segment instead.
  const anchored = (rows: any[]) =>
    chart(rows)
      .flow(scatter({ by: "id", x: "x", y: "y" }))
      .mark(
        text({
          text: (d: any) => (Array.isArray(d) ? d[0] : d).label,
          fontSize,
          fill: LABEL,
        })
      );
  return {
    /** Grid, axis edges and ticks: draw under the data. */
    lines: [lines(grid, gridStroke, 0.75), lines(edges, AXIS, 1), ...(ticks.length ? [anchored(ticks)] : [])],
    /** Tick labels: draw over the data. */
    labels: anchored(labels),
  };
};

// ─── EMULATION: ticks and tick labels that follow the coord ───────────────
//
// WALL: a text lowers its anchor through `toPixel` only, never through the
// coordinate transform it is lowered under (shapes/text.tsx:336-342), so
// inside any non-identity coord it is drawn at its UNWARPED layout position.
// This patch (adapted from the spiral prototype's `warpLabels`) handles the
// guide rows inside a coord marked by `warpLabels`. It maps a row's anchor
// (where the tick meets the axis) through the coord, and takes the outward
// direction u there: the image of a tiny step along the other coordinate,
// normalized, i.e. the tangent of the other coordinate's grid line where it
// meets the axis.
//   - A tick is drawn as the straight segment from the anchor to `tick`
//     pixels along u.
//   - A label's center is moved along u by the tick length, a gap, and half
//     its box in that direction, so it clears the tick's end by the gap.
//     Glyphs stay upright.
// A tick or label landing within 2 px of one already drawn on the same axis
// in the same space is dropped (a cyclic axis's first and last tick, e.g. 0 and 12 on a
// clock).
const WARP = "__warpLabels";
const GAP = 3;
// The patch's own guard, apart from the coord marker: WarpedText.stories
// installs a patch of its own under `__warpLabels`, and with one shared
// guard only the first module loaded would patch.
const PATCHED = "__guidesPatched";
const proto = GoFishNode.prototype as any;
if (!proto[PATCHED]) {
  proto[PATCHED] = true;
  const lower = proto.INTERNAL_lower;
  const drawn = new WeakMap<object, Record<string, [number, number][]>>();
  proto.INTERNAL_lower = function (space: CoordinateTransform | undefined, override?: any) {
    const datum = Array.isArray(this.datum) ? this.datum[0] : this.datum;
    const g = datum?.__guide;
    if (this.type === "text" && g && space && (space as any)[WARP]) {
      const t = override ?? this._displayTransform;
      const [tx, ty] = [t?.translate?.[0] ?? 0, t?.translate?.[1] ?? 0];
      const [bx, by] = this.intrinsicDims;
      const cx = tx + bx.min + bx.size / 2;
      const cy = ty + by.min + by.size / 2;
      // The interior is y-down (`inPixels`), so the outward data direction
      // flips in y.
      const eps = 1e-3;
      const [px, py] = space.transform([cx, cy]);
      const [qx, qy] = space.transform([cx + eps * g.dx, cy - eps * g.dy]);
      const len = Math.hypot(qx - px, qy - py) || 1;
      const [ux, uy] = [(qx - px) / len, (qy - py) / len];
      const kind = g.tick !== undefined ? "tick" : "label";
      const seen = drawn.get(space) ?? {};
      drawn.set(space, seen);
      // Per axis: the two axes' ticks at a shared corner both draw.
      const list = (seen[`${kind}:${g.dx},${g.dy}`] ??= []);
      if (list.some(([sx, sy]) => Math.hypot(sx - px, sy - py) < 2)) return [];
      list.push([px, py]);
      if (kind === "tick") {
        const toPixel = this.getRenderSession().toPixel;
        const a = toPixel([px, py]);
        const b = toPixel([px + ux * g.tick, py + uy * g.tick]);
        return [
          {
            kind: "path",
            d: `M${a[0]},${a[1]} L${b[0]},${b[1]}`,
            role: "overlay",
            style: { fill: "none", stroke: AXIS, strokeWidth: 1 },
          },
        ];
      }
      const push = (g.push ?? 0) + GAP + Math.abs(ux) * (bx.size / 2) + Math.abs(uy) * (by.size / 2);
      const [wx, wy] = [px + ux * push, py + uy * push];
      override = { ...t, translate: [tx + wx - cx, ty + wy - cy] };
    }
    return lower.call(this, space, override);
  };
}

/** Mark a coord so the guide ticks and labels inside it follow it. */
export const warpLabels = (space: CoordinateTransform): CoordinateTransform =>
  ({ ...space, [WARP]: true }) as CoordinateTransform;
