// Prototype helpers for the coordinate-transforms proposal: a story-level
// `ternary` coord record and the text-warping emulation. Throwaway: not added
// to the library or the IR.

import type { CoordinateTransform } from "../../../src/ast/coordinateTransforms/coord";
import { GoFishNode } from "../../../src/ast/_node";

export type Pt = [number, number];

// ─── seeded RNG ────────────────────────────────────────────────────────────

/** mulberry32: a small seeded PRNG, so the synthetic data is stable. */
export const rng = (seed: number) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

// ─── polar (clock) helpers for the Circos story ────────────────────────────

/** A clock angle θ (radians clockwise from 12 o'clock) and radius r, as a
 *  point of the y-up plane, and back. */
export const clockToXY = ([theta, r]: Pt): Pt => [
  r * Math.sin(theta),
  r * Math.cos(theta),
];
export const xyToClock = ([x, y]: Pt): Pt => {
  let theta = Math.atan2(x, y);
  if (theta < 0) theta += 2 * Math.PI;
  return [theta, Math.hypot(x, y)];
};

/** Unwrap a run of angles so no step jumps by more than π. */
export const unwrap = (ring: Pt[]): Pt[] => {
  const out: Pt[] = [];
  for (const [t, r] of ring) {
    if (out.length === 0) {
      out.push([t, r]);
      continue;
    }
    let u = t;
    const prev = out[out.length - 1][0];
    while (u - prev > Math.PI) u -= 2 * Math.PI;
    while (u - prev < -Math.PI) u += 2 * Math.PI;
    out.push([u, r]);
  }
  return out;
};

/**
 * EMULATION of periodicity. The clock coord's θ is periodic in its
 * transform, but its FIT is not: the coord fits the content's θ extent onto
 * the 2π budget (coord.tsx:418-481), so a shape whose unwrapped θ runs past
 * 2π (or below 0) shrinks the whole picture. So a path that crosses 12
 * o'clock is cut there into pieces that each stay inside [0, 2π].
 * `closed` clips a polygon (Sutherland-Hodgman against θ = 0 and θ = 2π
 * after shifting); otherwise a polyline is split.
 */
export const cutAtSeam = (pts: Pt[], closed: boolean): Pt[][] => {
  const P = unwrap(pts);
  const TAU = 2 * Math.PI;
  const lo = Math.min(...P.map((p) => p[0]));
  const hi = Math.max(...P.map((p) => p[0]));
  const shifts: number[] = [];
  for (let k = Math.floor(lo / TAU); k <= Math.floor(hi / TAU); k++)
    shifts.push(k);
  const clipHalf = (ring: Pt[], keep: (p: Pt) => boolean, edge: number) => {
    const out: Pt[] = [];
    const n = ring.length;
    for (let i = 0; i < n; i++) {
      const a = ring[i];
      const b = ring[(i + 1) % n];
      if (!closed && i === n - 1) {
        if (keep(a)) out.push(a);
        break;
      }
      const ka = keep(a);
      const kb = keep(b);
      if (ka) out.push(a);
      if (ka !== kb) {
        const t = (edge - a[0]) / (b[0] - a[0]);
        out.push([edge, a[1] + t * (b[1] - a[1])]);
      }
    }
    return out;
  };
  const pieces: Pt[][] = [];
  for (const k of shifts) {
    const lo0 = k * TAU;
    const hi0 = (k + 1) * TAU;
    let ring = clipHalf(P, (p) => p[0] >= lo0, lo0);
    ring = clipHalf(ring, (p) => p[0] <= hi0, hi0);
    if (ring.length >= (closed ? 3 : 2))
      pieces.push(ring.map(([t, r]) => [t - lo0, r] as Pt));
  }
  return pieces;
};

/** A quadratic Bézier in the PLANE from a to b with its control point at the
 *  circle's center (the usual Circos link), sampled and read back as (θ, r).
 *  `bend` < 1 pulls the control point off the center toward the chord's
 *  midpoint, so links between near neighbours stay shallow. */
export const linkCurve = (a: Pt, b: Pt, n = 48, bend = 1): Pt[] => {
  const A = clockToXY(a);
  const B = clockToXY(b);
  const C: Pt = [((A[0] + B[0]) / 2) * (1 - bend), ((A[1] + B[1]) / 2) * (1 - bend)];
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    const u = 1 - t;
    return xyToClock([
      u * u * A[0] + 2 * u * t * C[0] + t * t * B[0],
      u * u * A[1] + 2 * u * t * C[1] + t * t * B[1],
    ]);
  });
};

// ─── ternary ───────────────────────────────────────────────────────────────

const H = Math.sqrt(3) / 2;

/** The unit triangle the shares map to (y up): `left` share at (0, 0),
 *  `right` share (x axis of the coord) at (1, 0), `top` share (y axis of the
 *  coord) at (1/2, √3/2). */
export const ternaryPoint = (right: number, top: number): Pt => [
  (right + top / 2) / 100,
  (top * H) / 100,
];

export type TernaryOptions = {
  /**
   * EMULATION: how far past 0 and 100 the data window reaches, in percent.
   * A fitted space culls whatever falls wholly outside its window
   * (coord.tsx:733-758), and its window is all the room it frames, so the
   * tick labels and titles outside the triangle need the window widened.
   */
  margin?: number;
};

/**
 * Proposed `Coord.ternary()`: the coord's x is the share at the right corner,
 * its y the share at the top corner, and the third share (left corner) is
 * 100 − x − y, never stated. The map is affine: (x, y) goes to
 * x·R + y·T + (100 − x − y)·L with L, R, T the corners of an equilateral
 * triangle. A fitted space, like `geo`: its budget is its data window (in
 * percent), and ONE scale fits the triangle (plus the margin) to the box.
 */
export const ternary = (opts: TernaryOptions = {}): CoordinateTransform => {
  const m = opts.margin ?? 0;
  const win = { min: -m, max: 100 + m, size: 100 + 2 * m };
  // The framed box in triangle units: the triangle grown by the margin on
  // every side (the margin is measured in share units, which are 1/100 of
  // the side along an edge and H/100 across it).
  const pad = m / 100;
  const box = {
    minX: -pad,
    maxX: 1 + pad,
    minY: -pad * H,
    maxY: H + pad * H,
  };
  return {
    type: "ternary",
    aliases: { x: "b", y: "c" },
    dataWindow: [win, win] as any,
    transform: ([x, y]) => ternaryPoint(x, y),
    domain: [win, win],
    fit: ({ size, padding }) => {
      const bw = box.maxX - box.minX;
      const bh = box.maxY - box.minY;
      const scale = Math.min(
        Math.max(size[0] - 2 * padding, 1) / bw,
        Math.max(size[1] - 2 * padding, 1) / bh
      );
      return {
        budget: [win.size, win.size],
        transform: ([u, v]) => {
          const [x, y] = ternaryPoint(u + win.min, v + win.min);
          return [(x - box.minX) * scale, (y - box.minY) * scale];
        },
        extent: { width: bw * scale, height: bh * scale },
      };
    },
  };
};

// ─── EMULATION: text that follows the coord ────────────────────────────────
//
// WALL (#952): a label (labels/labelNode.tsx) and a text (shapes/text.tsx,
// `lower`, ~line 336-342) lower their position through `toPixel` only, never
// through the coordinate transform they are lowered under, so inside any
// non-identity coord a text is drawn at its UNWARPED layout position (the
// budget's coordinate units read as pixels). This patch, adapted from the
// periodic-table prototype, moves the center of each text and label lowered
// inside a coord marked by `warpText` through that coord's transform; the
// glyphs stay upright (or at their own literal `rotate`). It touches only
// coords marked by these stories.
const WARP = "__warpText";
const proto = GoFishNode.prototype as any;
if (!proto[WARP]) {
  proto[WARP] = true;
  const lower = proto.INTERNAL_lower;
  proto.INTERNAL_lower = function (
    space: CoordinateTransform | undefined,
    override?: any
  ) {
    if (
      (this.type === "label" || this.type === "text") &&
      space &&
      (space as any)[WARP]
    ) {
      const t = override ?? this._displayTransform;
      const [tx, ty] = [t?.translate?.[0] ?? 0, t?.translate?.[1] ?? 0];
      // `scatter` centers the box on the data point, so the box center (in
      // the interior's coordinate units) IS the data point: warp it, then
      // center the pixel-sized glyph box on the warped point.
      const [dx, dy] = this.intrinsicDims;
      const cx = tx + dx.min + dx.size / 2;
      const cy = ty + dy.min + dy.size / 2;
      const [wx, wy] = space.transform([cx, cy]);
      override = {
        ...t,
        translate: [wx - dx.min - dx.size / 2, wy - dy.min - dy.size / 2],
      };
    }
    return lower.call(this, space, override);
  };
}

/** Mark a coord so the texts and labels inside it follow it (see above). */
export const warpText = (space: CoordinateTransform): CoordinateTransform =>
  ({ ...space, [WARP]: true }) as CoordinateTransform;
