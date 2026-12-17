// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Labels — /internals/frontend/labels
// </gofish-wiki>

/**
 * A stretch of an outline: the outline as a polyline measured by arc
 * length, and the arc lengths `[from, to]` the stretch spans, the whole
 * outline or one of its named parts (`OutlinePart`, a box's `x-min` edge).
 * Along it are a point at each arc length, the direction of travel there,
 * and the normal to a side. Label placement walks a stretch for spots
 * (`labels/strategies.ts`), and `attach` lays contents out along a box's
 * edge (`graphicalOperators/attach.tsx`).
 *
 * Everything is in the frame of the outline it was read from.
 */
import type { Outline, OutlinePart, OutlinePoint as Pt } from "./outline";
import { signedArea2 } from "./plane";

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

// ── Stretches ──────────────────────────────────────────────────────────────

/** A stretch of an outline: its polyline, and the arc lengths it spans. */
export type Stretch = {
  path: Polyline;
  from: number;
  to: number;
  /** On a closed outline, whether its outside is left of travel (the ring
   *  winds with positive {@link signedArea2}); undefined on an open one. */
  outsideIsLeft: boolean | undefined;
};

/** The outline that has a part named `name`, and the part. */
export function partNamed(
  outlines: Outline[],
  name: string
): { outline: Outline; part: OutlinePart } | undefined {
  for (const outline of outlines) {
    const part = outline.parts?.find((p) => p.name === name);
    if (part !== undefined) return { outline, part };
  }
  return undefined;
}

/** The stretch of `outline` that `part` names, or the whole outline. */
export function stretchOf(outline: Outline, part?: OutlinePart): Stretch {
  const path = polyline(outline.points, outline.closed);
  return {
    path,
    from: part?.from ?? 0,
    to: part?.to ?? path.length,
    outsideIsLeft: path.closed
      ? signedArea2(path.points.slice(0, -1)) > 0
      : undefined,
  };
}

const unit = (a: Pt): Pt => {
  const l = Math.hypot(a[0], a[1]) || 1;
  return [a[0] / l, a[1] / l];
};

/** The direction of travel at arc length `s`: the unit chord from
 *  `s - reach` to `s + reach`. */
export const tangentAt = (p: Polyline, s: number, reach: number): Pt => {
  const a = pointAt(p, s - reach);
  const b = pointAt(p, s + reach);
  return unit([b[0] - a[0], b[1] - a[1]]);
};

/** Left of the direction of travel `u`, on a y-down screen. */
export const leftOf = (u: Pt): Pt => [u[1], -u[0]];

/**
 * A side of a stretch. `"on"` is the stretch itself. On an open path,
 * `"above"` and `"below"` are the screen's and `"left"` and `"right"` the
 * path's own; on a closed one, `"inset"` and `"outset"` are inside and
 * outside.
 */
export type StretchSide =
  | "on"
  | "left"
  | "right"
  | "above"
  | "below"
  | "inset"
  | "outset";

/** The normal toward `side`, given the direction of travel `u`; `null`
 *  where the side is not defined (above a stretch steeper than about
 *  75°). */
export function sideNormal(
  side: StretchSide,
  u: Pt,
  outsideIsLeft: boolean | undefined
): Pt | null {
  const L = leftOf(u);
  switch (side) {
    case "on":
      return [0, 0];
    case "left":
      return L;
    case "right":
      return [-L[0], -L[1]];
    case "above":
    case "below": {
      // Steeper than about 75°: neither normal points up the screen.
      if (Math.abs(L[1]) < 0.26) return null;
      const up: Pt = L[1] < 0 ? L : [-L[0], -L[1]];
      return side === "above" ? up : [-up[0], -up[1]];
    }
    case "inset":
    case "outset": {
      const out: Pt = outsideIsLeft ? L : [-L[0], -L[1]];
      return side === "outset" ? out : [-out[0], -out[1]];
    }
  }
}
