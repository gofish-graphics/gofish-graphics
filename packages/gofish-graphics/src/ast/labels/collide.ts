// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Labels — /internals/frontend/labels
// </gofish-wiki>

/**
 * The geometry label placement runs on: polylines measured by arc length, a
 * label's turned box, and the obstacles a label must not cover, with a
 * uniform grid as the broad phase (like `overlap`'s `NeighborGrid`, but over
 * extended shapes: each obstacle is filed in every cell its box touches).
 *
 * Everything is in one frame, the frame of the layer the labels are placed
 * in, in pixels with y down.
 */

import type { Outline } from "../geometry";
import { ringExtent } from "../geometry/box";
import { outlineSegments } from "../geometry/outline";
import { pointInRing, turnedCorners } from "../geometry/plane";
import { overlaps, type BoundingBox } from "../../util/bbox";

export type Pt = [number, number];

/** A spot for a label: its center, and its angle in degrees, clockwise on
 *  the screen. */
export type Spot = { cx: number; cy: number; angle: number };

/** Half the width and height of a label's unturned box (text and chrome). */
export type HalfSize = { hx: number; hy: number };

/** An upright box's half extent along the unit vector `u`. */
export const halfAlong = (
  half: HalfSize,
  u: readonly [number, number]
): number => Math.abs(u[0]) * half.hx + Math.abs(u[1]) * half.hy;

// ── Polylines ──────────────────────────────────────────────────────────────

/** A polyline with its arc lengths. A closed one repeats its first point at
 *  the end, so its last stretch is measured too. */
export type Polyline = {
  points: Pt[];
  closed: boolean;
  /** `cum[i]` is the arc length at `points[i]`. */
  cum: number[];
  length: number;
};

/** The length of a path through `points`, back to the first when
 *  `closed`: a polyline's `length`, without building it. */
export function pathLength(points: Pt[], closed: boolean): number {
  let length = 0;
  const n = points.length;
  for (let i = 1; i < (closed && n > 0 ? n + 1 : n); i++) {
    const p = points[i - 1];
    const q = points[i % n];
    length += Math.hypot(q[0] - p[0], q[1] - p[1]);
  }
  return length;
}

export function polyline(points: Pt[], closed: boolean): Polyline {
  const pts = closed && points.length > 0 ? [...points, points[0]] : points;
  const cum = [0];
  for (let i = 1; i < pts.length; i++)
    cum.push(
      cum[i - 1] +
        Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])
    );
  return { points: pts, closed, cum, length: cum[cum.length - 1] ?? 0 };
}

/** The index of the stretch `[i, i + 1]` that holds arc length `s`. */
function stretchAt(p: Polyline, s: number): number {
  let lo = 0;
  let hi = p.cum.length - 2;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (p.cum[mid] <= s) lo = mid;
    else hi = mid - 1;
  }
  return Math.max(0, lo);
}

/** Arc length `s` brought onto the polyline: wrapped around a closed one,
 *  clamped to an open one. */
export const wrapLength = (p: Polyline, s: number): number =>
  p.closed && p.length > 0
    ? ((s % p.length) + p.length) % p.length
    : Math.min(Math.max(s, 0), p.length);

/** The point at arc length `s`. */
export function pointAt(p: Polyline, s: number): Pt {
  if (p.points.length === 1) return p.points[0];
  s = wrapLength(p, s);
  const i = stretchAt(p, s);
  const a = p.points[i];
  const b = p.points[i + 1];
  const seg = p.cum[i + 1] - p.cum[i];
  const u = seg === 0 ? 0 : (s - p.cum[i]) / seg;
  return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
}

/** The points of the polyline between arc lengths `s0 < s1`, ends
 *  included. On a closed polyline the stretch may run past its start. */
export function pointsBetween(p: Polyline, s0: number, s1: number): Pt[] {
  const out: Pt[] = [pointAt(p, s0)];
  if (p.closed) {
    // Walk the vertices passed, wrapping around.
    const L = p.length;
    for (const base of [Math.floor(s0 / L) * L, Math.floor(s0 / L) * L + L])
      for (let i = 0; i < p.points.length - 1; i++) {
        const s = base + p.cum[i];
        if (s > s0 && s < s1) out.push(p.points[i]);
      }
  } else {
    for (let i = 1; i < p.points.length - 1; i++)
      if (p.cum[i] > s0 && p.cum[i] < s1) out.push(p.points[i]);
  }
  out.push(pointAt(p, s1));
  return out;
}

// ── A label's box ──────────────────────────────────────────────────────────

/** The corners of a label's box at a spot, grown by `pad` on every side. */
export const corners = (spot: Spot, size: HalfSize, pad = 0): Pt[] =>
  turnedCorners(
    {
      minX: -(size.hx + pad),
      maxX: size.hx + pad,
      minY: -(size.hy + pad),
      maxY: size.hy + pad,
    },
    spot.angle,
    [spot.cx, spot.cy]
  );

/**
 * The area a label takes at a spot: its box, grown by `pad` on every side. An
 * upright one is told apart from a turned one, whose corners are needed to
 * test it: most spots a chooser tries are upright, and most are rejected by a
 * box alone.
 */
export class LabelArea {
  private constructor(
    /** The box around it, which is the area itself when it is upright. */
    readonly box: BoundingBox,
    readonly upright: boolean,
    private ring: Pt[] | undefined
  ) {}

  static at(spot: Spot, size: HalfSize, pad = 0): LabelArea {
    if (spot.angle) return LabelArea.of(corners(spot, size, pad));
    const [hx, hy] = [size.hx + pad, size.hy + pad];
    const box = {
      minX: spot.cx - hx,
      maxX: spot.cx + hx,
      minY: spot.cy - hy,
      maxY: spot.cy + hy,
    };
    return new LabelArea(box, true, undefined);
  }

  /** The area inside a convex polygon. */
  static of(poly: Pt[]): LabelArea {
    return new LabelArea(ringExtent(poly), false, poly);
  }

  /** Its corners. */
  get poly(): Pt[] {
    const { minX, maxX, minY, maxY } = this.box;
    return (this.ring ??= [
      [minX, minY],
      [maxX, minY],
      [maxX, maxY],
      [minX, maxY],
    ]);
  }

  /** The area as it reads in the frame that sits at `at`. */
  movedBack([x, y]: Pt): LabelArea {
    const { minX, maxX, minY, maxY } = this.box;
    return new LabelArea(
      { minX: minX - x, maxX: maxX - x, minY: minY - y, maxY: maxY - y },
      this.upright,
      this.upright ? undefined : this.poly.map(([px, py]) => [px - x, py - y])
    );
  }
}

/** Whether the normal of an edge of `poly` (a segment is a two-point polygon)
 *  separates the convex polygons `a` and `b`, which may touch at it. */
function separates(poly: Pt[], a: Pt[], b: Pt[]): boolean {
  const n = poly.length;
  for (let i = 0; i < (n === 2 ? 1 : n); i++) {
    const p = poly[i];
    const q = poly[(i + 1) % n];
    const ax = q[1] - p[1];
    const ay = p[0] - q[0];
    let a0 = Infinity;
    let a1 = -Infinity;
    for (const r of a) {
      const d = r[0] * ax + r[1] * ay;
      if (d < a0) a0 = d;
      if (d > a1) a1 = d;
    }
    let b0 = Infinity;
    let b1 = -Infinity;
    for (const r of b) {
      const d = r[0] * ax + r[1] * ay;
      if (d < b0) b0 = d;
      if (d > b1) b1 = d;
    }
    if (a1 <= b0 || b1 <= a0) return true;
  }
  return false;
}

/** Whether two convex polygons overlap with positive area or touch along a
 *  segment (separating axes; a segment is a two-point polygon). Two segments
 *  with no area are separated only along their normals; a segment against a
 *  polygon also needs the polygon's. */
export const convexOverlap = (a: Pt[], b: Pt[]): boolean =>
  !separates(a, a, b) && !separates(b, a, b);

// ── Obstacles ──────────────────────────────────────────────────────────────

/**
 * What a label must not cover: the ink a mark puts down, or a placed label.
 * `owner` names the mark it came from (a label's own target is read
 * separately, as its outline only), and `scope` limits it to one `.label()`
 * call (that call's `avoiding`).
 *  - `segment`: a stretch of an outline, open or closed, as the band its
 *    stroke draws: `w` wide, centered on it (no width when it has no stroke).
 *  - `area`: the inside of a filled closed outline. A label covers it when
 *    one of its corners is inside; its boundary is filed as segments beside
 *    it.
 *  - `box`: a placed label, a convex polygon.
 *  - `drawing`: all a mark draws, as the pieces of its own frame
 *    ({@link drawingPieces}), which marks of one shape share, and where that
 *    frame is.
 */
export type Obstacle = (
  | { kind: "segment"; a: Pt; b: Pt; w?: number }
  | { kind: "area"; ring: Pt[] }
  | { kind: "box"; poly: Pt[] }
  | { kind: "drawing"; pieces: ObstacleGrid; at: Pt }
) & {
  owner: unknown;
  /** Who it is an obstacle for: everyone when undefined. */
  scope?: unknown;
};

/**
 * The ink of a segment as a convex polygon: the segment itself when it has
 * no width, and otherwise the rectangle a square-capped pen `w` wide sweeps
 * along it (a square for a single point).
 */
export function segmentInk(a: Pt, b: Pt, w = 0): Pt[] {
  if (!(w > 0)) return [a, b];
  const h = w / 2;
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const [ux, uy] =
    len > 0 ? [(b[0] - a[0]) / len, (b[1] - a[1]) / len] : [1, 0];
  // Along the segment (u) and across it (n), each h long.
  const [tx, ty] = [ux * h, uy * h];
  const [nx, ny] = [-uy * h, ux * h];
  return [
    [a[0] - tx + nx, a[1] - ty + ny],
    [b[0] + tx + nx, b[1] + ty + ny],
    [b[0] + tx - nx, b[1] + ty - ny],
    [a[0] - tx - nx, a[1] - ty - ny],
  ];
}

/** Whether a label's box (a convex polygon) covers an obstacle. */
export function covers(poly: Pt[], o: Obstacle): boolean {
  switch (o.kind) {
    case "segment":
      return convexOverlap(poly, segmentInk(o.a, o.b, o.w));
    case "box":
      return convexOverlap(poly, o.poly);
    case "area":
      return poly.some((p) => pointInRing(p, o.ring));
    case "drawing":
      return o.pieces.hits(LabelArea.of(poly).movedBack(o.at));
  }
}

/**
 * The obstacles an outline's ink stands for: its pieces
 * (`outlineSegments`), as wide as its stroke `width`, and the area inside
 * when it is closed and filled. A closed outline that is not filled is only
 * its band. `scope` limits them to one `.label()` call.
 */
export function outlineObstacles(
  o: Outline,
  owner: unknown,
  scope?: unknown
): Obstacle[] {
  const w = o.width !== undefined && o.width > 0 ? { w: o.width } : {};
  const s = scope === undefined ? {} : { scope };
  const out: Obstacle[] = outlineSegments(o).map(([a, b]) => ({
    kind: "segment",
    a,
    b,
    ...w,
    owner,
    ...s,
  }));
  if (o.closed && o.filled && o.points.length > 2)
    out.push({ kind: "area", ring: o.points, owner, ...s });
  return out;
}

/** The pieces of a mark whose outlines are `outlines`, in the frame they are
 *  in, filed in cells `cell` wide. */
export function drawingPieces(
  outlines: readonly Outline[],
  cell: number
): ObstacleGrid {
  const pieces = new ObstacleGrid(cell);
  for (const outline of outlines)
    for (const o of outlineObstacles(outline, undefined)) pieces.add(o);
  return pieces;
}

/** The convex polygon of an obstacle's ink, for a segment or a box; an
 *  area has none (its ring may be concave), nor has a whole drawing. */
const inkOf = (o: Obstacle): Pt[] | undefined =>
  o.kind === "segment"
    ? segmentInk(o.a, o.b, o.w)
    : o.kind === "box"
      ? o.poly
      : undefined;

/** The box around what an obstacle covers, whose ink is `ink`. */
const boxOf = (o: Obstacle, ink: Pt[] | undefined): BoundingBox =>
  o.kind === "drawing"
    ? movedBox(o.pieces.box, o.at)
    : ringExtent(ink ?? (o as { ring: Pt[] }).ring);

const movedBox = (b: BoundingBox, [x, y]: Pt): BoundingBox => ({
  minX: b.minX + x,
  maxX: b.maxX + x,
  minY: b.minY + y,
  maxY: b.maxY + y,
});

/** A grid cell's key: its column and row, packed into one number (rows
 *  within ±2^19 of the origin, far beyond any drawing). */
const cellKey = (i: number, j: number) => i * 1048576 + j;

/** Whether two boxes share some area, or a line with one of them. */
const crosses = (a: BoundingBox, b: BoundingBox): boolean =>
  a.minX < b.maxX && b.minX < a.maxX && a.minY < b.maxY && b.minY < a.maxY;

/**
 * A uniform grid of obstacles: each is filed in every cell its box touches,
 * or, for a mark's drawing over several cells, in those the boxes of its
 * pieces touch. A query visits each obstacle near a box once, in the order
 * filed, so a placement is the same every time.
 */
export class ObstacleGrid {
  private readonly cells = new Map<number, number[]>();
  /** Each obstacle with its box and, for a segment or a box, its ink. */
  private readonly items: {
    o: Obstacle;
    box: BoundingBox;
    ink: Pt[] | undefined;
  }[] = [];
  /** The box around every obstacle. */
  readonly box: BoundingBox = {
    minX: Infinity,
    maxX: -Infinity,
    minY: Infinity,
    maxY: -Infinity,
  };
  private stamp = 0;
  private readonly seen: number[] = [];

  constructor(private readonly cell: number) {}

  private range(b: BoundingBox): [number, number, number, number] {
    const c = this.cell;
    return [
      Math.floor(b.minX / c),
      Math.floor(b.minY / c),
      Math.floor(b.maxX / c),
      Math.floor(b.maxY / c),
    ];
  }

  add(o: Obstacle): void {
    const ink = inkOf(o);
    const box = boxOf(o, ink);
    if (![box.minX, box.minY, box.maxX, box.maxY].every(Number.isFinite))
      return;
    const id = this.items.length;
    this.items.push({ o, box, ink });
    this.seen.push(0);
    const all = this.box;
    all.minX = Math.min(all.minX, box.minX);
    all.maxX = Math.max(all.maxX, box.maxX);
    all.minY = Math.min(all.minY, box.minY);
    all.maxY = Math.max(all.maxY, box.maxY);
    const range = this.range(box);
    if (o.kind === "drawing" && (range[0] < range[2] || range[1] < range[3]))
      for (const piece of o.pieces.items)
        this.file(id, this.range(movedBox(piece.box, o.at)));
    else this.file(id, range);
  }

  /** File obstacle `id`, the last one added, in a range of cells. */
  private file(id: number, [i0, j0, i1, j1]: [number, number, number, number]) {
    for (let i = i0; i <= i1; i++)
      for (let j = j0; j <= j1; j++) {
        const k = cellKey(i, j);
        const bucket = this.cells.get(k);
        if (bucket === undefined) this.cells.set(k, [id]);
        else if (bucket[bucket.length - 1] !== id) bucket.push(id);
      }
  }

  /** Whether `area` covers any obstacle `keep` accepts. */
  hits(area: LabelArea, keep: (o: Obstacle) => boolean = () => true): boolean {
    const { box, upright } = area;
    const stamp = ++this.stamp;
    const [i0, j0, i1, j1] = this.range(box);
    for (let i = i0; i <= i1; i++)
      for (let j = j0; j <= j1; j++) {
        const bucket = this.cells.get(cellKey(i, j));
        if (!bucket) continue;
        for (const id of bucket) {
          if (this.seen[id] === stamp) continue;
          this.seen[id] = stamp;
          const { o, box: ob, ink } = this.items[id];
          if (!overlaps(box, ob) || !keep(o)) continue;
          if (o.kind === "drawing") {
            if (o.pieces.hits(area.movedBack(o.at))) return true;
          } else if (ink === undefined) {
            if (covers(area.poly, o)) return true;
          } else if (
            upright
              ? crosses(box, ob) && !separates(ink, area.poly, ink)
              : convexOverlap(area.poly, ink)
          )
            return true;
        }
      }
    return false;
  }
}
