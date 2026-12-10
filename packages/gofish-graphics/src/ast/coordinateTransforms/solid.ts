// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Flattening the Scenegraph — /internals/layout/coord-flattening
// </gofish-wiki>

/**
 * The globe drawn on a solid of revolution seen from outside, after Ágnes
 * Dénes's "Isometric Systems in Isotropic Space: Map Projections"
 * (1973-79): the lemon, the hot dog and the egg (#1344).
 *
 * A solid is data: a profile, its radius from its own axis and its height
 * as functions of `t` from its south pole (-1) to its north pole (1),
 * swept around the axis by longitude. Latitude is `t` times 90 degrees. The
 * solid is turned (`SolidView`) and seen along the page's normal, so a
 * point's place on the page is its position with depth dropped. What the
 * projection knows beyond its point map is the rest of the geo projection
 * contract (`Projection` in geo.ts): which way the surface at a point faces
 * (`facing`, the depth of its outward normal) and the edge of the part seen
 * (`outline`, the silhouette). Nothing here is drawn: a geo coord reads the
 * contract, and its cutter and guides draw.
 *
 * The three profiles are convex, so the part seen is one piece and the
 * silhouette is one closed curve. A solid that hides one part of itself
 * behind another (a doughnut, a snail) needs depth as well, and is #1344.
 */

type Pt = [number, number];
type V3 = [number, number, number];

const RAD = Math.PI / 180;

/** A profile: radius from the axis and height, for `t` in [-1, 1]. */
type Profile = (t: number) => { rho: number; z: number };

/** The names of the solids, each one profile. */
export type SolidName = "lemon" | "hotDog" | "egg";

/** How the solid is turned before it is seen. All angles in degrees. */
export type SolidView = {
  /** The turn of the solid about its own axis: the longitude facing the
   *  reader is `-spin` (before `tilt`). Default 0. */
  spin?: number;
  /** How far the north end tips toward the reader. Default 0. */
  tilt?: number;
  /** The turn of the picture in its plane, counter-clockwise. Default 0. */
  roll?: number;
  /** Where the solid's axis leaves the globe, `[lon, lat]`: the point drawn
   *  at its north end. Default the north pole, `[0, 90]`; `[90, 0]` lays
   *  the axis along the equator. */
  axis?: Pt;
};

/** A geo projection that draws on a solid: the contract of `Projection`
 *  with its two optional parts given. */
export type SolidProjection = {
  project: (lonLat: Pt) => Pt;
  facing: (lonLat: Pt) => number;
  outline: () => Pt[];
};

// ─── profiles ──────────────────────────────────────────────────────────────

/** The lemon: an arc of a unit circle whose center sits 0.62 past the axis,
 *  swept around it, pointed at both poles. */
const LEMON_OFFSET = 0.62;
const lemon: Profile = (t) => {
  const a = t * Math.acos(LEMON_OFFSET);
  return { rho: Math.cos(a) - LEMON_OFFSET, z: Math.sin(a) };
};

/** The hot dog: a cylinder of radius 0.5 and length 1.7 with round ends, at
 *  constant speed along the profile. */
const HOT_DOG_RADIUS = 0.5;
const HOT_DOG_HALF = 0.85;
const hotDog: Profile = (t) => {
  const r = HOT_DOG_RADIUS;
  const s = t * ((Math.PI / 2) * r + HOT_DOG_HALF);
  if (Math.abs(s) <= HOT_DOG_HALF) return { rho: r, z: s };
  const b = (Math.abs(s) - HOT_DOG_HALF) / r;
  return {
    rho: r * Math.cos(b),
    z: Math.sign(s) * (HOT_DOG_HALF + r * Math.sin(b)),
  };
};

/** The egg: an ovoid, wider toward its north end. */
const EGG_BULGE = 0.22;
const EGG_LENGTH = 1.32;
const egg: Profile = (t) => {
  const a = (t * Math.PI) / 2;
  return {
    rho: Math.cos(a) * (1 + EGG_BULGE * Math.sin(a)),
    z: EGG_LENGTH * Math.sin(a),
  };
};

const PROFILES: Record<SolidName, Profile> = { lemon, hotDog, egg };

/** Whether `name` names a solid. */
export const isSolidName = (name: unknown): name is SolidName =>
  typeof name === "string" && Object.keys(PROFILES).includes(name);

// ─── the globe's own frame ─────────────────────────────────────────────────

const unit = ([lon, lat]: Pt): V3 => [
  Math.cos(lat * RAD) * Math.cos(lon * RAD),
  Math.cos(lat * RAD) * Math.sin(lon * RAD),
  Math.sin(lat * RAD),
];
const lonLat = ([x, y, z]: V3): Pt => [
  Math.atan2(y, x) / RAD,
  Math.asin(Math.max(-1, Math.min(1, z))) / RAD,
];

/** Geographic `[lon, lat]` to the solid's own `[lon, lat]`, whose north pole
 *  is `axis`, and back: a turn of the globe (an oblique aspect). */
const aspect = ([plon, plat]: Pt) => {
  const [cl, sl] = [Math.cos(plon * RAD), Math.sin(plon * RAD)];
  const b = (90 - plat) * RAD;
  const [cb, sb] = [Math.cos(b), Math.sin(b)];
  return {
    fwd: (ll: Pt): Pt => {
      let [x, y, z] = unit(ll);
      [x, y] = [x * cl + y * sl, -x * sl + y * cl];
      [x, z] = [x * cb - z * sb, x * sb + z * cb];
      return lonLat([x, y, z]);
    },
    inv: (ll: Pt): Pt => {
      let [x, y, z] = unit(ll);
      [x, z] = [x * cb + z * sb, -x * sb + z * cb];
      [x, y] = [x * cl - y * sl, x * sl + y * cl];
      return lonLat([x, y, z]);
    },
  };
};

// ─── the solid ─────────────────────────────────────────────────────────────

/** Silhouette points: one per direction on the page. */
const OUTLINE_POINTS = 720;
/** The step of the profile's numerical tangent. */
const H = 1e-4;
/** Bisection steps for the profile point with a given normal. */
const BISECT = 50;

/**
 * The solid `name`, turned by `view`, as a geo projection: the point map,
 * which way the surface faces the reader at a point, and its silhouette.
 *
 * The page's x runs right and its y up, as every projection's do; the view
 * starts with the solid's north end up and longitude `-spin` facing the
 * reader, longitude growing to the right.
 */
export function solidProjection(
  name: SolidName,
  view: SolidView = {}
): SolidProjection {
  const profile = PROFILES[name];
  const spin = (view.spin ?? 0) * RAD;
  const tilt = (view.tilt ?? 0) * RAD;
  const roll = (view.roll ?? 0) * RAD;
  const axis = view.axis ?? [0, 90];
  const turned = axis[1] !== 90;
  const { fwd, inv } = aspect(axis);
  const [ct, st] = [Math.cos(tilt), Math.sin(tilt)];
  const [cr, sr] = [Math.cos(roll), Math.sin(roll)];

  // The solid's frame (z its axis, x longitude 0) to the view's (x right,
  // y up, z toward the reader), and back.
  const toView = ([x, y, z]: V3): V3 => {
    let [X, Y, Z] = [y, z, x];
    [Y, Z] = [Y * ct - Z * st, Y * st + Z * ct];
    [X, Y] = [X * cr - Y * sr, X * sr + Y * cr];
    return [X, Y, Z];
  };
  const toSolid = ([X, Y, Z]: V3): V3 => {
    [X, Y] = [X * cr + Y * sr, -X * sr + Y * cr];
    [Y, Z] = [Y * ct + Z * st, -Y * st + Z * ct];
    return [Z, X, Y];
  };

  /** The profile's outward normal at `t`, (across, along the axis), from
   *  its tangent; one-sided at the poles. */
  const profileNormal = (t: number): [number, number] => {
    const p0 = profile(Math.max(-1, t - H));
    const p1 = profile(Math.min(1, t + H));
    const dr = p1.rho - p0.rho;
    const dz = p1.z - p0.z;
    const l = Math.hypot(dr, dz) || 1;
    return [dz / l, -dr / l];
  };

  /** The point on the solid at geographic `ll` and its outward normal. */
  const onSolid = (ll: Pt): { p: V3; n: V3 } => {
    const [lon, lat] = turned ? fwd(ll) : ll;
    const t = lat / 90;
    const lam = lon * RAD + spin;
    const { rho, z } = profile(t);
    const [nh, nz] = profileNormal(t);
    const [c, s] = [Math.cos(lam), Math.sin(lam)];
    return { p: [rho * c, rho * s, z], n: [nh * c, nh * s, nz] };
  };

  // The silhouette by support points: for each direction on the page, the
  // point whose normal is that direction. Its normal's azimuth about the
  // axis is its longitude, and its profile point is the `t` whose normal
  // has the normal's angle to the axis, by bisection: on a convex profile
  // that angle grows with `t`, and a pointed end takes every angle past
  // its own at its tip.
  const profileAngle = (t: number) => {
    const [nh, nz] = profileNormal(t);
    return Math.atan2(nz, nh);
  };
  const tOfAngle = (target: number) => {
    if (target <= profileAngle(-1)) return -1;
    if (target >= profileAngle(1)) return 1;
    let [lo, hi] = [-1, 1];
    for (let i = 0; i < BISECT; i++) {
      const mid = (lo + hi) / 2;
      if (profileAngle(mid) < target) lo = mid;
      else hi = mid;
    }
    return (lo + hi) / 2;
  };
  let outline: Pt[] | undefined;

  return {
    project: (ll) => {
      const [X, Y] = toView(onSolid(ll).p);
      return [X, Y];
    },
    facing: (ll) => toView(onSolid(ll).n)[2],
    outline: () =>
      (outline ??= Array.from({ length: OUTLINE_POINTS }, (_, i): Pt => {
        const a = (2 * Math.PI * i) / OUTLINE_POINTS;
        const [bx, by, bz] = toSolid([Math.cos(a), Math.sin(a), 0]);
        const t = tOfAngle(Math.atan2(bz, Math.hypot(bx, by)));
        const own: Pt = [(Math.atan2(by, bx) - spin) / RAD, t * 90];
        const [lon, lat] = turned ? inv(own) : own;
        // Longitude in [-180, 180).
        return [((((lon + 180) % 360) + 360) % 360) - 180, lat];
      })),
  };
}
