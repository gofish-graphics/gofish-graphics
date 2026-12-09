// Prototype coordinate spaces for the coordinate-transforms proposal.
// Throwaway: plain `CoordinateTransform` records defined next to the stories,
// not library code and not in the IR.
//
// Every space here is built the same way (`unitCoord`): a map from the unit
// box (s across, t up, both in [0, 1]) to the plane, math-handed (y up), plus
// the data window each axis covers. The space is "fitted" in the manner of
// `geo` (coord.tsx `fit`): its budget is its data window, so its children's
// position scale is the identity in data units and nothing is niced. WALL:
// a fitted space needs a continuous, declared window on both axes
// (coord.tsx:356-373), so ordinal content (`spread`, `table`) cannot sit in
// one; bars are drawn with `scatter` at numeric positions instead.

import type { CoordinateTransform } from "../../../src/ast/coordinateTransforms/coord";

export type Pt = [number, number];
type Win = [number, number];

const iv = (w: Win) => ({ min: w[0], max: w[1], size: w[1] - w[0] });

export type UnitCoordOptions = {
  type: string;
  /** The data window along x (s = 0 at its low end, 1 at its high end). */
  x: Win;
  /** The data window along y. */
  y: Win;
  /** The unit box to the plane, y up. */
  map: (s: number, t: number) => Pt;
  /** Keep the plane's aspect ratio (one scale factor) or stretch the
   *  shape's bounding box to fill the pixel box. Default "keep". */
  aspect?: "keep" | "stretch";
  aliases?: { x?: string; y?: string };
};

/** A fitted space from a map of the unit box. */
export const unitCoord = (o: UnitCoordOptions): CoordinateTransform => {
  const { x, y, map, aspect = "keep" } = o;
  const xSpan = x[1] - x[0];
  const ySpan = y[1] - y[0];
  // The shape's bounding box in plane units, from a lattice of the box.
  const N = 64;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i <= N; i++)
    for (let j = 0; j <= N; j++) {
      const [px, py] = map(i / N, j / N);
      minX = Math.min(minX, px);
      maxX = Math.max(maxX, px);
      minY = Math.min(minY, py);
      maxY = Math.max(maxY, py);
    }
  return {
    type: o.type,
    aliases: o.aliases,
    dataWindow: [iv(x), iv(y)] as any,
    // Used only before `fit` runs.
    transform: (p) => p,
    domain: [iv(x), iv(y)],
    fit: ({ size, padding }) => {
      const bw = Math.max(size[0] - 2 * padding, 1);
      const bh = Math.max(size[1] - 2 * padding, 1);
      let sx = bw / (maxX - minX);
      let sy = bh / (maxY - minY);
      if (aspect === "keep") sx = sy = Math.min(sx, sy);
      // The shape centered in the whole box, padding included, so ticks and
      // labels drawn past the window's edge stay inside the coord's box.
      const ox = (size[0] - (maxX - minX) * sx) / 2;
      const oy = (size[1] - (maxY - minY) * sy) / 2;
      return {
        // The budget's coordinates run from 0 to the window's span.
        budget: [xSpan, ySpan],
        transform: ([u, v]) => {
          const [px, py] = map(u / xSpan, v / ySpan);
          return [ox + (px - minX) * sx, oy + (py - minY) * sy];
        },
        extent: { width: size[0], height: size[1] },
      };
    },
  };
};

/** Plain Cartesian as a fitted space: the identity, stretched to the box. */
export const cartesian = (x: Win, y: Win) =>
  unitCoord({ type: "cartesian", x, y, map: (s, t) => [s, t], aspect: "stretch" });

/** `Coord.wavy()`'s formula on a fitted unit box (the library's own record
 *  has no `fit`, so it takes the polar budget rule; see Guides.stories). */
export const wavyFitted = (x: Win, y: Win) =>
  unitCoord({
    type: "wavyFitted",
    x,
    y,
    aspect: "stretch",
    map: (s, t) => {
      const [X, Y] = [100 * s, 100 * t];
      return [X + 5 * Math.sin(Y / 10), Y + 5 * Math.sin(X / 10)];
    },
  });

// ─── spiral ────────────────────────────────────────────────────────────────

/** An equal-angle spiral: x goes round, `turns` turns clockwise from 12
 *  o'clock; y is the band's thickness, and each turn's band sits `gap`
 *  bands outside the one before. `hole` is the inner radius in bands. */
export const spiral = (
  x: Win,
  y: Win,
  { turns, gap = 0.6, hole = 1 }: { turns: number; gap?: number; hole?: number }
) =>
  unitCoord({
    type: "spiral",
    x,
    y,
    aliases: { x: "theta", y: "r" },
    map: (s, t) => {
      const turn = s * turns;
      const r = hole + (1 + gap) * turn + t;
      const a = Math.PI / 2 - 2 * Math.PI * turn;
      return [r * Math.cos(a), r * Math.sin(a)];
    },
  });

// ─── along a path ──────────────────────────────────────────────────────────

/** A polyline as a band (copied from the spiral prototype, simplified to an
 *  open path): the point at arc length s and offset d to the LEFT of travel,
 *  with miter joins. */
export const miterBand = (pts: Pt[]) => {
  const P = pts;
  const m = P.length - 1;
  const cum = [0];
  const segN: Pt[] = [];
  for (let i = 0; i < m; i++) {
    const dx = P[i + 1][0] - P[i][0];
    const dy = P[i + 1][1] - P[i][1];
    const len = Math.hypot(dx, dy);
    cum.push(cum[i] + len);
    segN.push([-dy / len, dx / len]);
  }
  const L = cum[m];
  const miter = (a: Pt, b: Pt): Pt => {
    const k = 1 + a[0] * b[0] + a[1] * b[1];
    return [(a[0] + b[0]) / k, (a[1] + b[1]) / k];
  };
  const M: Pt[] = P.map((_, i) =>
    i === 0 ? segN[0] : i === m ? segN[m - 1] : miter(segN[i - 1], segN[i])
  );
  const at = (s: number, d: number): Pt => {
    const sc = Math.max(0, Math.min(L, s));
    let lo = 0;
    let hi = m;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (cum[mid] <= sc) lo = mid;
      else hi = mid;
    }
    const t = (s - cum[lo]) / (cum[hi] - cum[lo]);
    const a: Pt = [P[lo][0] + d * M[lo][0], P[lo][1] + d * M[lo][1]];
    const b: Pt = [P[hi][0] + d * M[hi][0], P[hi][1] + d * M[hi][1]];
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  };
  return { L, at };
};

/** x = arc length along `path`, y = offset to the left of travel, `width`
 *  path units at the top of the y window. Along a straight left-to-right
 *  path it is the identity (up to scale). */
export const along = (path: Pt[], x: Win, y: Win, { width }: { width: number }) => {
  const band = miterBand(path);
  return unitCoord({
    type: "along",
    x,
    y,
    aliases: { x: "along", y: "across" },
    map: (s, t) => band.at(s * band.L, t * width),
  });
};

/** An S-curve: one full sine period, left to right. */
export const sCurve = (n = 200): Pt[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const X = (8 * i) / n;
    return [X, Math.sin((Math.PI * X) / 4)];
  });

// ─── between two curves ───────────────────────────────────────────────────

/** The unit box between a bottom curve and a top curve over x: (s, t) goes
 *  to x = s, y = bottom(s) + t (top(s) - bottom(s)). The x unit is the
 *  plane's width; curves are in the same units. */
export const between = (
  bottom: (s: number) => number,
  top: (s: number) => number,
  x: Win,
  y: Win
) =>
  unitCoord({
    type: "between",
    x,
    y,
    aspect: "stretch",
    map: (s, t) => [s, bottom(s) + t * (top(s) - bottom(s))],
  });

// ─── envelope ──────────────────────────────────────────────────────────────

/**
 * A silhouette: its left and right boundary as functions of height h in
 * [0, 1] (0 = bottom), in the same units as h scaled by `aspect` (width over
 * height of the bounding box: the boundaries return x in [0, 1]).
 */
export type Silhouette = {
  left: (h: number) => number;
  right: (h: number) => number;
};

/** A symmetric silhouette from a half-width profile (x in [0, 1]). */
export const symmetric = (half: (h: number) => number): Silhouette => ({
  left: (h) => 0.5 - half(h),
  right: (h) => 0.5 + half(h),
});

const smooth = (a: number, b: number, h: number) => {
  const t = Math.max(0, Math.min(1, (h - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** A wine bottle: rounded heel, straight body, a shoulder, a long neck and
 *  a lip. Half-width as a fraction of the box width. */
export const BOTTLE = symmetric((h) => {
  const body = 0.5;
  const neck = 0.14;
  const heel = Math.sqrt(Math.min(1, h / 0.03)) * 0.06; // rounded bottom
  const w = body - 0.06 + heel;
  const shoulder = smooth(0.52, 0.72, h);
  const lip = h > 0.93 ? 0.025 : 0;
  return w + (neck - w) * shoulder + lip;
});

/** A martini glass: a cone, wide at the top, closing to a point at the
 *  bottom (the bowl only; the stem is not part of what holds liquid). */
export const MARTINI = symmetric((h) => 0.5 * h);

/** The silhouette as a ring of pixel points (y down) in a w x h box. */
export const silhouetteRing = (sil: Silhouette, w: number, h: number, n = 200): Pt[] => {
  const right: Pt[] = [];
  const left: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    right.push([sil.right(t) * w, (1 - t) * h]);
    left.push([sil.left(t) * w, (1 - t) * h]);
  }
  return [...right, ...left.reverse()];
};

/**
 * The height (in [0, 1]) below which a fraction `v` of the silhouette's
 * measure lies: "length" is v itself, "area" inverts the cumulative area
 * under the width profile.
 */
export const levelMap = (sil: Silhouette, y: "length" | "area") => {
  if (y === "length") return (v: number) => v;
  const N = 2000;
  const cum = [0];
  for (let i = 0; i < N; i++) {
    const h = (i + 0.5) / N;
    cum.push(cum[i] + (sil.right(h) - sil.left(h)) / N);
  }
  const total = cum[N];
  return (v: number) => {
    const target = Math.max(0, Math.min(1, v)) * total;
    let lo = 0;
    let hi = N;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (cum[mid] <= target) lo = mid;
      else hi = mid;
    }
    const seg = cum[hi] - cum[lo];
    return (lo + (seg > 0 ? (target - cum[lo]) / seg : 0)) / N;
  };
};

/**
 * Proposed `Coord.envelope(shape, { y })`: the unit box goes into the
 * silhouette, u across from the left boundary to the right one, v up. With
 * `y: "length"` v is height; with `y: "area"` the area below level v is the
 * fraction v of the whole. The silhouette's bounding box is stretched to
 * the coord's pixel box, so a polygon drawn in the same box lines up
 * (EMULATION of `ref("glass")`: the caller gives both the same w and h).
 */
export const envelope = (
  sil: Silhouette,
  { y = "length", x: xWin = [0, 1], v: vWin = [0, 100] }: {
    y?: "length" | "area";
    x?: Win;
    v?: Win;
  } = {}
) => {
  const level = levelMap(sil, y);
  return unitCoord({
    type: "envelope",
    x: xWin,
    y: vWin,
    aspect: "stretch",
    map: (s, t) => {
      const h = level(t);
      const l = sil.left(h);
      const r = sil.right(h);
      return [l + s * (r - l), h];
    },
  });
};
