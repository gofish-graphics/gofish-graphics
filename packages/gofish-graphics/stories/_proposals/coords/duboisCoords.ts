// Prototype helpers for the Du Bois furniture spiral in the coordinate
// transforms proposal. Throwaway: the data, a story-level `along` coord
// (x by arc length along a path, y across it, each lane measured along its
// own offset curve), and the spiral path. Ported from the folded-bars
// proposal (foldedBars.ts); nothing here is in the library or the IR.

import type { CoordinateTransform } from "../../../src/ast/coordinateTransforms/coord";

export type Pt = [number, number];

/** Du Bois, assessed value of household and kitchen furniture owned by
 *  Georgia Negroes, dollars. */
export const furniture = [
  { year: "1875", value: 21186 },
  { year: "1880", value: 498532 },
  { year: "1885", value: 736170 },
  { year: "1890", value: 1173624 },
  { year: "1895", value: 1322694 },
  { year: "1899", value: 1434975 },
];

export const PARCHMENT = "#e8d9c5";

const win = (w: [number, number]) => ({ min: w[0], max: w[1], size: w[1] - w[0] });

/** A path in the space's box, in pixels, y DOWN (screen), and how many
 *  pixels of it `at` data units cover. */
export type BoxPath = { points: Pt[]; run: number };

export type AlongOptions = {
  /** Builds the path in the box the space is laid out in. The path is the
   *  TOP of the rows: a row whose band starts q pixels down runs along the
   *  path moved q pixels to the right of travel. */
  path: (box: { width: number; height: number }) => BoxPath;
  /** The data length of the path's `run` pixels. */
  at: number;
};

/** Resample a polyline every `step` pixels. */
const resample = (pts: Pt[], step = 1): Pt[] => {
  const out: Pt[] = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1];
    const [bx, by] = pts[i];
    const len = Math.hypot(bx - ax, by - ay);
    const n = Math.max(1, Math.ceil(len / step));
    for (let j = 1; j <= n; j++) out.push([ax + ((bx - ax) * j) / n, ay + ((by - ay) * j) / n]);
  }
  return out;
};

/** A polyline offset d to the right of travel (y down), measured by arc
 *  length, extended straight past both ends. */
const offsetCurve = (base: Pt[], d: number) => {
  const n = base.length;
  const pts: Pt[] = base.map((p, i) => {
    const a = base[Math.max(0, i - 1)];
    const b = base[Math.min(n - 1, i + 1)];
    const tx = b[0] - a[0];
    const ty = b[1] - a[1];
    const l = Math.hypot(tx, ty) || 1;
    return [p[0] - (ty / l) * d, p[1] + (tx / l) * d];
  });
  const cum = [0];
  for (let i = 1; i < n; i++)
    cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const L = cum[n - 1];
  const dir = (i: number, j: number): Pt => {
    const l = Math.hypot(pts[j][0] - pts[i][0], pts[j][1] - pts[i][1]) || 1;
    return [(pts[j][0] - pts[i][0]) / l, (pts[j][1] - pts[i][1]) / l];
  };
  const at = (s: number): Pt => {
    if (s <= 0) {
      const [ux, uy] = dir(0, 1);
      return [pts[0][0] + ux * s, pts[0][1] + uy * s];
    }
    if (s >= L) {
      const [ux, uy] = dir(n - 2, n - 1);
      return [pts[n - 1][0] + ux * (s - L), pts[n - 1][1] + uy * (s - L)];
    }
    let lo = 0;
    let hi = n - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (cum[mid] <= s) lo = mid;
      else hi = mid;
    }
    const t = (s - cum[lo]) / (cum[hi] - cum[lo] || 1);
    return [pts[lo][0] + (pts[hi][0] - pts[lo][0]) * t, pts[lo][1] + (pts[hi][1] - pts[lo][1]) * t];
  };
  return { at, L };
};

/**
 * `along({ path, at })`: x runs along a path, measured by arc length, `at`
 * data units to the path's `run` pixels; y is the offset across it, in
 * pixels. A row q pixels down runs along the path's offset curve at q, the
 * way the lanes of a running track do, and is measured along that curve.
 */
export const along = (opts: AlongOptions): CoordinateTransform => {
  const { at } = opts;
  return {
    type: "along",
    aliases: { x: "along", y: "across" },
    dataWindow: [win([0, at]), win([0, 1])] as any,
    transform: (p) => p,
    domain: [win([0, at]), win([0, 1])],
    fit: ({ size, padding, window }) => {
      const W = Math.max(1, size[0] - 2 * padding);
      const H = Math.max(1, size[1] - 2 * padding);
      const { points, run } = opts.path({ width: W, height: H });
      const base = resample(points, 1);
      const k = run / at;
      const curves = new Map<number, ReturnType<typeof offsetCurve>>();
      const curveAt = (d: number) => {
        const key = Math.round(d * 100) / 100;
        let c = curves.get(key);
        if (!c) {
          c = offsetCurve(base, key);
          curves.set(key, c);
        }
        return c;
      };
      return {
        budget: [window[0].max - window[0].min, H],
        transform: ([u, v]) => {
          // A spread lays its first row out at v = 0; read v as the
          // distance DOWN from the path, so the first row runs on it.
          const [x, y] = curveAt(v).at((u + window[0].min) * k);
          return [x, H - y];
        },
        extent: { width: W, height: H },
      };
    },
  };
};

/**
 * Du Bois's furniture plate: a short straight run to the right, then a
 * clockwise spiral inward from 12 o'clock. The radius shrinks `pitch`
 * pixels per turn once the spiral is under way, but it eases in: with θ the
 * angle turned, r(θ) = R − pitch/2π · (θ − e·(1 − exp(−θ/e))), whose
 * derivative is zero at θ = 0. So the path leaves the straight run with a
 * horizontal tangent and no kink, and every lane's start (its offset of the
 * straight run) is a vertical cut, the lanes' ends one under another.
 * `run` is one outer turn (2π · R). y down.
 */
export const duboisSpiral =
  (o: { margin: number; pitch: number; turns: number; leadIn: number; ease?: number }) =>
  ({ width, height }: { width: number; height: number }): BoxPath => {
    const { margin, pitch, turns, leadIn } = o;
    const e = o.ease ?? Math.PI / 4;
    const R = Math.min(width, height) / 2 - margin;
    const cx = width / 2;
    const cy = height / 2;
    const pts: Pt[] = leadIn > 0 ? [[cx - leadIn, cy - R]] : [];
    const n = Math.ceil(turns * 720);
    for (let i = 0; i <= n; i++) {
      const th = (2 * Math.PI * turns * i) / n;
      const r = R - (pitch / (2 * Math.PI)) * (th - e * (1 - Math.exp(-th / e)));
      pts.push([cx + r * Math.sin(th), cy - r * Math.cos(th)]);
    }
    return { points: pts, run: 2 * Math.PI * R };
  };
