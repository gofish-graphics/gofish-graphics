// Prototype projections for the coordinate-transforms proposal: Agnes
// Denes's "Isometric Systems in Isotropic Space: Map Projections" (#1344).
// Throwaway story-level code, not part of the library or the IR.
//
// A solid of revolution about the polar axis is a profile (rho(t), z(t)),
// t in [-1, 1] from the south pole to the north pole, swept around the axis
// by longitude. It is turned (spin about its own axis, tilt toward the
// viewer, roll in the picture plane) and seen orthographically from +z.
//
// What a projection has to tell the engine beyond its point function is the
// point of this file: `visible` (the surface faces the viewer), `outline`
// (the silhouette, as a ring in lon/lat) and the splitting helpers below,
// which the engine would otherwise have to do (see the WALL notes).

export type Pt = [number, number];
type V3 = [number, number, number];

const RAD = Math.PI / 180;

/** A profile: radius from the axis and height, as functions of t in [-1, 1]
 *  (south pole to north pole). */
export type Profile = (t: number) => { rho: number; z: number };

export type View = {
  /** Degrees the solid turns about its own axis: the longitude at the
   *  middle of the view is `-spin`. */
  spin?: number;
  /** Degrees the north pole tips toward the viewer. */
  tilt?: number;
  /** Degrees the picture turns in its plane, counter-clockwise. */
  roll?: number;
  /** Where the solid's own axis comes out of the globe, [lon, lat]. Default
   *  the north pole. `[90, 0]` lays the axis along the equator. */
  axis?: Pt;
};

const unit = ([lon, lat]: Pt): V3 => [
  Math.cos(lat * RAD) * Math.cos(lon * RAD),
  Math.cos(lat * RAD) * Math.sin(lon * RAD),
  Math.sin(lat * RAD),
];
const lonLat = ([x, y, z]: V3): Pt => [
  Math.atan2(y, x) / RAD,
  Math.asin(Math.max(-1, Math.min(1, z))) / RAD,
];

/** The oblique aspect: geographic [lon, lat] to the solid's own [lon, lat],
 *  whose north pole is `axis`, and back. */
const aspect = ([plon, plat]: Pt) => {
  const [cl, sl] = [Math.cos(plon * RAD), Math.sin(plon * RAD)];
  const b = (90 - plat) * RAD;
  const [cb, sb] = [Math.cos(b), Math.sin(b)];
  const fwd = (ll: Pt): Pt => {
    let [x, y, z] = unit(ll);
    [x, y] = [x * cl + y * sl, -x * sl + y * cl]; // about z by -plon
    [x, z] = [x * cb - z * sb, x * sb + z * cb]; // about y: axis to +z
    return lonLat([x, y, z]);
  };
  const inv = (ll: Pt): Pt => {
    let [x, y, z] = unit(ll);
    [x, z] = [x * cb + z * sb, -x * sb + z * cb];
    [x, y] = [x * cl - y * sl, x * sl + y * cl];
    return lonLat([x, y, z]);
  };
  return { fwd, inv };
};

export type Solid = {
  /** [lon, lat] in degrees to the picture plane (math-handed, y up). */
  project: (p: Pt) => Pt;
  /** The surface at [lon, lat] faces the viewer. */
  visible: (p: Pt) => boolean;
  /** The silhouette: the curve on the surface where it turns away from the
   *  viewer, as a closed polyline in lon/lat (longitude unwrapped, so it may
   *  run past +-180, and its last point repeats its first, moved by a whole
   *  turn when the curve goes round a pole). */
  outline: () => Pt[];
};

// ─── profiles ──────────────────────────────────────────────────────────────

/** The Lemon: a spindle, an arc of a circle of radius 1 whose center sits
 *  `c` on the far side of the axis, swept around it. Pointed at both poles. */
export const lemonProfile =
  (c = 0.62): Profile =>
  (t) => {
    const t0 = Math.acos(c);
    const a = t * t0;
    return { rho: Math.cos(a) - c, z: Math.sin(a) };
  };

/** The Hot Dog: a capsule, a cylinder of radius `r` and length `2 * half`
 *  with hemispherical ends. t runs at constant speed along the profile. */
export const hotdogProfile =
  (r = 0.5, half = 0.85): Profile =>
  (t) => {
    const cap = (Math.PI / 2) * r;
    const S = cap + half;
    const s = t * S;
    if (Math.abs(s) <= half) return { rho: r, z: s };
    const b = (Math.abs(s) - half) / r;
    return { rho: r * Math.cos(b), z: Math.sign(s) * (half + r * Math.sin(b)) };
  };

/** The Egg: an ovoid, wider toward the north pole. */
export const eggProfile =
  (k = 0.22, aspect = 1.32): Profile =>
  (t) => {
    const a = (t * Math.PI) / 2;
    return {
      rho: Math.cos(a) * (1 + k * Math.sin(a)),
      z: aspect * Math.sin(a),
    };
  };

// ─── the solid ─────────────────────────────────────────────────────────────

/** A solid of revolution with `profile`, turned by `view`, seen from +z. */
export const solid = (profile: Profile, view: View = {}): Solid => {
  const spin = (view.spin ?? 0) * RAD;
  const tilt = (view.tilt ?? 0) * RAD;
  const roll = (view.roll ?? 0) * RAD;
  const polar = !view.axis || view.axis[1] === 90;
  const { fwd, inv } = aspect(view.axis ?? [0, 90]);
  const [ct, st, cr, sr] = [
    Math.cos(tilt),
    Math.sin(tilt),
    Math.cos(roll),
    Math.sin(roll),
  ];

  // Body frame: z is the polar axis, x is longitude 0. The view starts with
  // north up and longitude `-spin` facing the viewer.
  const toView = ([x, y, z]: V3): V3 => {
    // body (x, y, z) -> view (y, z, x): lon 90E to the right, north up.
    let [X, Y, Z] = [y, z, x];
    [Y, Z] = [Y * ct - Z * st, Y * st + Z * ct]; // tilt about view x
    [X, Y] = [X * cr - Y * sr, X * sr + Y * cr]; // roll about view z
    return [X, Y, Z];
  };
  const toBody = ([X, Y, Z]: V3): V3 => {
    [X, Y] = [X * cr + Y * sr, -X * sr + Y * cr];
    [Y, Z] = [Y * ct + Z * st, -Y * st + Z * ct];
    return [Z, X, Y];
  };

  const h = 1e-4;
  // The profile's outward normal (horizontal, vertical) at t, from its
  // tangent; one-sided at the poles.
  const profileNormal = (t: number): [number, number] => {
    const t0 = Math.max(-1, t - h);
    const t1 = Math.min(1, t + h);
    const p0 = profile(t0);
    const p1 = profile(t1);
    const dr = p1.rho - p0.rho;
    const dz = p1.z - p0.z;
    const l = Math.hypot(dr, dz) || 1;
    return [dz / l, -dr / l];
  };

  const body = (geo: Pt): { p: V3; n: V3 } => {
    const [lon, lat] = polar ? geo : fwd(geo);
    const t = lat / 90;
    const lam = lon * RAD + spin;
    const { rho, z } = profile(t);
    const [nh, nz] = profileNormal(t);
    const [c, s] = [Math.cos(lam), Math.sin(lam)];
    return { p: [rho * c, rho * s, z], n: [nh * c, nh * s, nz] };
  };

  const project = (ll: Pt): Pt => {
    const [X, Y] = toView(body(ll).p);
    return [X, Y];
  };
  const facing = (ll: Pt) => toView(body(ll).n)[2];
  const visible = (ll: Pt) => facing(ll) > 0;

  // The silhouette by support points: for each direction alpha in the
  // picture plane, the point whose normal is that direction. Its body
  // normal gives the longitude (its azimuth) and the profile point (the t
  // whose profile normal has the same angle, found by bisection; the angle
  // grows with t on a convex profile, and a cusp takes the angles past its
  // own at the tip).
  const profileAngle = (t: number) => {
    const [nh, nz] = profileNormal(t);
    return Math.atan2(nz, nh);
  };
  const tOfAngle = (target: number) => {
    if (target <= profileAngle(-1)) return -1;
    if (target >= profileAngle(1)) return 1;
    let [lo, hi] = [-1, 1];
    for (let i = 0; i < 50; i++) {
      const mid = (lo + hi) / 2;
      if (profileAngle(mid) < target) lo = mid;
      else hi = mid;
    }
    return (lo + hi) / 2;
  };
  const outline = (n = 720): Pt[] => {
    const ring: Pt[] = [];
    let prevLon: number | undefined;
    for (let i = 0; i < n; i++) {
      const a = (2 * Math.PI * i) / n;
      const [bx, by, bz] = toBody([Math.cos(a), Math.sin(a), 0]);
      const az = Math.atan2(by, bx);
      const t = tOfAngle(Math.atan2(bz, Math.hypot(bx, by)));
      let [lon, lat] = [(az - spin) / RAD, t * 90];
      if (!polar) [lon, lat] = inv([lon, lat]);
      if (prevLon !== undefined) {
        // Passing over a pole, longitude turns by half a turn at once: go
        // up to the pole along one meridian and down the other.
        let d = lon - prevLon;
        d -= 360 * Math.round(d / 360);
        if (Math.abs(d) > 90) {
          const pole = Math.sign(lat) * 90;
          ring.push([prevLon, pole]);
          lon = prevLon + d;
          ring.push([lon, pole]);
        }
        // Unwrap, so the ring's edges never jump across the antimeridian.
        while (lon - prevLon > 180) lon -= 360;
        while (lon - prevLon < -180) lon += 360;
      }
      prevLon = lon;
      ring.push([lon, lat]);
    }
    // Close it. Not as a polygon ring: a curve round a pole ends a whole
    // turn of longitude from where it began, and a ring's closing edge
    // would run once round the solid along that parallel.
    const [l0, p0] = ring[0];
    let l1 = l0;
    while (l1 - prevLon! > 180) l1 -= 360;
    while (l1 - prevLon! < -180) l1 += 360;
    ring.push([l1, p0]);
    return ring;
  };

  return { project, visible, outline };
};

// ─── splitting at the visibility boundary ──────────────────────────────────

export type Run = { visible: boolean; points: Pt[] };

const lerp = (a: Pt, b: Pt, s: number): Pt => [
  a[0] + (b[0] - a[0]) * s,
  a[1] + (b[1] - a[1]) * s,
];

/**
 * WALL (story-level splitting): a polyline in lon/lat cut into runs that
 * are wholly visible or wholly hidden. Each edge is subdivided to `step`
 * degrees, the visibility of each sample is tested, and where it flips the
 * crossing is found by bisection and ends one run and starts the next. This
 * is what d3-geo's `clipAngle` does for the sphere's front hemisphere, as a
 * stream transform inside the projection.
 */
export const splitRuns = (
  line: Pt[],
  visible: (p: Pt) => boolean,
  step = 2
): Run[] => {
  const runs: Run[] = [];
  if (line.length === 0) return runs;
  let cur: Run = { visible: visible(line[0]), points: [line[0]] };
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1];
    const b = line[i];
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
    let prev = a;
    for (let k = 1; k <= n; k++) {
      const p = lerp(a, b, k / n);
      const v = visible(p);
      if (v !== cur.visible) {
        let [lo, hi] = [0, 1];
        for (let j = 0; j < 30; j++) {
          const m = (lo + hi) / 2;
          if (visible(lerp(prev, p, m)) === cur.visible) lo = m;
          else hi = m;
        }
        const x = lerp(prev, p, (lo + hi) / 2);
        cur.points.push(x);
        runs.push(cur);
        cur = { visible: v, points: [x] };
      }
      // Only the ends of edges and the crossings are kept: the engine
      // resamples each edge through the projection when it draws it.
      if (k === n) cur.points.push(p);
      prev = p;
    }
  }
  runs.push(cur);
  return runs.filter((r) => r.points.length >= 2);
};

// ─── what gets drawn ───────────────────────────────────────────────────────

/** Lines of constant longitude and of constant latitude, every `every`
 *  degrees, as lon/lat polylines (the poles left out of the parallels). */
export const graticule = (every = 15): Pt[][] => {
  const lines: Pt[][] = [];
  for (let lon = -180; lon < 180; lon += every) {
    const m: Pt[] = [];
    for (let lat = -90; lat <= 90; lat += 3) m.push([lon, lat]);
    lines.push(m);
  }
  for (let lat = -90 + every; lat < 90; lat += every) {
    const p: Pt[] = [];
    for (let lon = -180; lon <= 180; lon += 3) p.push([lon, lat]);
    lines.push(p);
  }
  return lines;
};

/**
 * The coastlines of a set of country rings: every edge that only one ring
 * uses (a border between two countries is used by both), chained back into
 * polylines. The rings share their border vertices exactly, as they come
 * from one TopoJSON topology.
 */
export const coastlines = (rings: Pt[][]): Pt[][] => {
  const key = (p: Pt) => `${p[0]},${p[1]}`;
  const ekey = (a: Pt, b: Pt) => {
    const [ka, kb] = [key(a), key(b)];
    return ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
  };
  const count = new Map<string, number>();
  for (const r of rings)
    for (let i = 0; i < r.length; i++) {
      const k = ekey(r[i], r[(i + 1) % r.length]);
      count.set(k, (count.get(k) ?? 0) + 1);
    }
  const out: Pt[][] = [];
  for (const r of rings) {
    let cur: Pt[] = [];
    // Start the walk at a border edge if there is one, so a coast that
    // wraps past the ring's first vertex stays one polyline.
    const n = r.length;
    let start = 0;
    for (let i = 0; i < n; i++)
      if ((count.get(ekey(r[i], r[(i + 1) % n])) ?? 0) > 1) {
        start = (i + 1) % n;
        break;
      }
    for (let j = 0; j < n; j++) {
      const a = r[(start + j) % n];
      const b = r[(start + j + 1) % n];
      // The antimeridian cut of the topology is not a coast either.
      const cut = Math.abs(a[0]) === 180 && a[0] === b[0];
      if (count.get(ekey(a, b)) === 1 && !cut) {
        if (cur.length === 0) cur.push(a);
        cur.push(b);
      } else if (cur.length) {
        out.push(cur);
        cur = [];
      }
    }
    if (cur.length) out.push(cur);
  }
  return out;
};

/** One row per vertex of each run, for `group` + `scatter` + a connecting
 *  `line`: `seg` names the run and `i` orders its points. */
export const runRows = (runs: Run[], prefix: string) =>
  runs.flatMap((r, s) =>
    r.points.map(([lon, lat], i) => ({ seg: `${prefix}${s}`, i, lon, lat }))
  );
