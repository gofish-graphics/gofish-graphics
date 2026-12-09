// Prototype coordinate spaces for the warped-text stories of the
// coordinate-transforms proposal. Throwaway: plain `CoordinateTransform`
// records, not added to the library or the IR. Both are fitted spaces, in
// the manner of `geo`: the budget is the declared data window, and `fit`
// scales the space's own plane units into the pixel box with one factor.

import type { CoordinateTransform } from "../../../src/ast/coordinateTransforms/coord";
import type { Outlined } from "./textOutlines";

export type Pt = [number, number];

const win = ([lo, hi]: Pt) => ({ min: lo, max: hi, size: hi - lo });

/**
 * A fitted space from a map `at(u, v)`, u and v in [0, 1] across the data
 * window, to a plane in any units. `fit` samples the map on a lattice for
 * its box and scales that box into the pixels with one factor, centered.
 */
const fitted = (
  type: string,
  x: Pt,
  y: Pt,
  at: (u: number, v: number) => Pt
) => {
  const xs: number[] = [];
  const ys: number[] = [];
  const N = 48;
  for (let i = 0; i <= N; i++)
    for (let j = 0; j <= N; j++) {
      const [px, py] = at(i / N, j / N);
      xs.push(px);
      ys.push(py);
    }
  const box = {
    minX: Math.min(...xs),
    maxX: Math.max(...xs),
    minY: Math.min(...ys),
    maxY: Math.max(...ys),
  };
  const [xw, yw] = [x[1] - x[0], y[1] - y[0]];
  const coord: CoordinateTransform = {
    type,
    dataWindow: [win(x), win(y)] as any,
    domain: [win(x), win(y)],
    transform: (p) => p, // only before `fit` runs
    fit: ({ size, padding }) => {
      const s = Math.min(
        Math.max(size[0] - 2 * padding, 1) / (box.maxX - box.minX),
        Math.max(size[1] - 2 * padding, 1) / (box.maxY - box.minY)
      );
      return {
        budget: [xw, yw],
        transform: ([u, v]) => {
          const [px, py] = at(u / xw, v / yw);
          return [(px - box.minX) * s, (py - box.minY) * s];
        },
        extent: {
          width: (box.maxX - box.minX) * s,
          height: (box.maxY - box.minY) * s,
        },
      };
    },
  };
  return { coord, box };
};

// ─── envelope ──────────────────────────────────────────────────────────────

/** An envelope: a bottom and a top curve, each a point of the plane for
 *  u in [0, 1]. The unit box goes between them: (u, v) to the point v of
 *  the way from bottom(u) to top(u). */
export type Envelope = { bottom: (u: number) => Pt; top: (u: number) => Pt };

/**
 * The data window [x] by [y] mapped into an envelope: a column of the
 * window (constant x) is the straight segment from bottom(u) to top(u), a
 * row (constant y) the curve between the two.
 */
export const envelope = (env: Envelope, x: Pt, y: Pt): CoordinateTransform =>
  fitted("envelope", x, y, (u, v) => {
    const [bx, by] = env.bottom(u);
    const [tx, ty] = env.top(u);
    return [bx + (tx - bx) * v, by + (ty - by) * v];
  }).coord;

/** Envelopes after Illustrator's warp presets, for a word of aspect `a`
 *  (its width over its height): the plane units are the word's heights. */
export const presets = (a: number): Record<string, Envelope> => {
  const cosInterp = (keys: Pt[]) => (u: number) => {
    let i = 0;
    while (i < keys.length - 2 && u > keys[i + 1][0]) i++;
    const [[u0, k0], [u1, k1]] = [keys[i], keys[i + 1]];
    const t = (u - u0) / (u1 - u0);
    return k0 + (k1 - k0) * (1 - Math.cos(Math.PI * t)) * 0.5;
  };
  // Arc: an annular sector, columns along the radii.
  const span = 1.6; // radians the word sweeps
  const R = a / span; // inner radius: the baseline keeps the word's length
  const polar = (r: number, u: number): Pt => {
    const th = Math.PI / 2 + span * (0.5 - u);
    return [r * Math.cos(th), r * Math.sin(th)];
  };
  // Fish: the thickness swells at the head, pinches, flares at the tail.
  const fish = cosInterp([
    [0, 1],
    [0.32, 1.55],
    [0.74, 0.62],
    [1, 1.2],
  ]);
  return {
    arc: { bottom: (u) => polar(R, u), top: (u) => polar(R + 1, u) },
    bulge: {
      bottom: (u) => [a * u, -0.35 * Math.sin(Math.PI * u)],
      top: (u) => [a * u, 1 + 0.35 * Math.sin(Math.PI * u)],
    },
    flag: {
      bottom: (u) => [a * u, 0.3 * Math.sin(2 * Math.PI * u)],
      top: (u) => [a * u, 1 + 0.3 * Math.sin(2 * Math.PI * u)],
    },
    fish: {
      bottom: (u) => [a * u, 0.5 - fish(u) / 2],
      top: (u) => [a * u, 0.5 + fish(u) / 2],
    },
    none: { bottom: (u) => [a * u, 0], top: (u) => [a * u, 1] },
  };
};

// ─── along ─────────────────────────────────────────────────────────────────

/** A densely sampled path, with arc length, the point at arc length s and
 *  its unit tangent (by the chord through its neighbors). */
export const arcPath = (pts: Pt[]) => {
  const cum = [0];
  for (let i = 1; i < pts.length; i++)
    cum.push(
      cum[i - 1] +
        Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])
    );
  const L = cum[cum.length - 1];
  const seg = (s: number) => {
    let lo = 0;
    let hi = pts.length - 1;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (cum[m] <= s) lo = m;
      else hi = m;
    }
    return lo;
  };
  const at = (s: number): Pt => {
    const sc = Math.max(0, Math.min(L, s));
    const i = seg(sc);
    const t = (sc - cum[i]) / (cum[i + 1] - cum[i]);
    return [
      pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t,
      pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t,
    ];
  };
  const tangent = (s: number): Pt => {
    const h = L / 2000;
    const [a, b] = [at(s - h), at(s + h)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
  };
  return { L, at, tangent };
};

/** An S-curve: one period of a sine wave, y up. */
export const sCurve = (n = 600): Pt[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    return [t * 10, 2.4 * Math.sin(Math.PI * 2 * t)];
  });

/**
 * A band along a path: (x, y) in the data window goes to the point at arc
 * length `start + (x - x0) * em` along the path, moved `y * em` to the left
 * of travel. `em` makes the text's x window fill `fill` of the path. The
 * text's y window is [descender, ascender], so its baseline (y = 0) sits on
 * the path.
 */
export const alongText = (
  path: Pt[],
  text: Outlined,
  fill = 0.94
) => {
  const p = arcPath(path);
  const em = (p.L * fill) / text.width;
  const start = (p.L - text.width * em) / 2;
  const at = (s: number, d: number): Pt => {
    const [x, y] = p.at(s);
    const [tx, ty] = p.tangent(s);
    return [x - ty * d, y + tx * d];
  };
  const y: Pt = [text.descender, text.ascender];
  const { coord, box } = fitted("along", [0, text.width], y, (u, v) =>
    at(start + u * text.width * em, (y[0] + v * (y[1] - y[0])) * em)
  );
  return { coord, box, em, start };
};
