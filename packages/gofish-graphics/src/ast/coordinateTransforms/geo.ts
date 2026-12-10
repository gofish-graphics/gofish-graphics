// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Flattening the Scenegraph — /internals/layout/coord-flattening
// </gofish-wiki>

import { CoordinateTransform } from "./coord";
import { interval, type Interval } from "../../util/interval";
import { withWire, type CoordWire } from "../wire";
import {
  isSolidName,
  solidProjection,
  type SolidName,
  type SolidView,
} from "./solid";

/** What `fit` returns — the budget plus the budget-to-pixels map. */
type Fitted = ReturnType<NonNullable<CoordinateTransform["fit"]>>;

/** Lattice resolution for measuring a window's projected extent. */
const FIT_SAMPLES = 24;

type LonLat = [number, number];

/**
 * What a projection says about the globe. `project` takes longitude and
 * latitude in degrees to a point on the plane (x right, y up). A projection
 * onto a solid seen from one side says two things more:
 *
 * - `facing`: a signed number, positive where the surface at a point faces
 *   the reader and negative where it faces away. The coord draws only where
 *   it is positive, and cuts every line and outline where it changes sign.
 * - `outline`: the edge of what is seen, a closed ring of `[lon, lat]`
 *   points in order around it. The coord draws it with its grid, and joins
 *   the cut pieces of a closed shape along it.
 *
 * `facing` needs `outline`: a closed shape cut at the edge is joined there.
 */
export type ProjectionContract = {
  project: (lonLat: LonLat) => [number, number];
  facing?: (lonLat: LonLat) => number;
  outline?: () => LonLat[];
};

/**
 * A map projection: by name, as a function `[lon, lat] => [x, y]` (a d3-geo
 * projection is one), or as a {@link ProjectionContract}. The flat maps by
 * name are `"equalEarth"` and `"mercator"`. The solids by name, `"lemon"`,
 * `"hotDog"` and `"egg"`, draw the globe on a solid seen from one side
 * (`solid.ts`), turned by the `spin`, `tilt`, `roll` and `axis` options.
 */
export type Projection =
  | "equalEarth"
  | "mercator"
  | SolidName
  | ((lonLat: LonLat) => [number, number])
  | ProjectionContract;

const RADIANS = Math.PI / 180;

// Equal Earth (Šavrič, Patterson & Jenny 2018), the closed-form polynomial
// d3-geo's `equalEarth.js` uses. Input radians, output plane units.
const A1 = 1.340264;
const A2 = -0.081106;
const A3 = 0.000893;
const A4 = 0.003796;
const M = Math.sqrt(3) / 2;

const equalEarthRaw = ([lon, lat]: LonLat): [number, number] => {
  const lambda = lon * RADIANS;
  const phi = lat * RADIANS;
  const l = Math.asin(M * Math.sin(phi));
  const l2 = l * l;
  const l6 = l2 * l2 * l2;
  return [
    (lambda * Math.cos(l)) /
      (M * (A1 + 3 * A2 * l2 + l6 * (7 * A3 + 9 * A4 * l2))),
    l * (A1 + A2 * l2 + l6 * (A3 + A4 * l2)),
  ];
};

// Web Mercator, with latitude clamped to the conventional ±85° so the poles
// (which the projection sends to infinity) stay finite.
const MERCATOR_MAX_LAT = 85;

const mercatorRaw = ([lon, lat]: LonLat): [number, number] => {
  const clamped = Math.max(-MERCATOR_MAX_LAT, Math.min(MERCATOR_MAX_LAT, lat));
  return [
    lon * RADIANS,
    Math.log(Math.tan(Math.PI / 4 + (clamped * RADIANS) / 2)),
  ];
};

/** The options only a solid reads. */
const VIEW_OPTIONS = ["spin", "tilt", "roll", "axis"] as const;

const projectionOf = (
  projection: Projection,
  view: SolidView
): ProjectionContract => {
  if (isSolidName(projection)) return solidProjection(projection, view);
  const turned = VIEW_OPTIONS.filter((k) => view[k] !== undefined);
  if (turned.length > 0)
    throw new Error(
      `[gofish] geo(...): ${turned.map((k) => `"${k}"`).join(", ")} turn ` +
        `a solid, and this projection is not one: use "lemon", "hotDog" ` +
        `or "egg", or turn the globe in a projection of your own.`
    );
  if (projection === "equalEarth") return { project: equalEarthRaw };
  if (projection === "mercator") return { project: mercatorRaw };
  if (typeof projection === "function") return { project: projection };
  if (
    typeof projection === "object" &&
    projection !== null &&
    typeof projection.project === "function"
  ) {
    if (projection.facing !== undefined && projection.outline === undefined)
      throw new Error(
        "[gofish] geo(...): a projection with `facing` needs an `outline`, " +
          "the edge of what is seen: a closed shape cut where the surface " +
          "turns away is joined along it."
      );
    return projection;
  }
  throw new Error(
    `[gofish] geo(...): unknown projection ${JSON.stringify(projection)}: ` +
      `use "equalEarth", "mercator", "lemon", "hotDog", "egg", a function ` +
      `[lon, lat] => [x, y], or { project, facing, outline }.`
  );
};

export type GeoOptions = {
  /** Longitude window in degrees. Defaults to the data's own extent, or,
   *  under a projection with an outline, the whole globe. */
  lon?: [number, number];
  /** Latitude window in degrees. Defaults to the data's own extent, or,
   *  under a projection with an outline, the whole globe. */
  lat?: [number, number];
} & SolidView;

/**
 * Geographic coordinate transform: children lay out in DEGREES (alias `lon` on
 * x, `lat` on y) and the projection maps that window onto the chart box.
 *
 * Unlike the polar family, whose children lay out in a synthetic coordinate
 * budget (radians x pixels of radius), a geo space's coordinate units ARE its
 * data units. That is what `fit` says: the content budget is the window's span
 * in degrees, so the position scale a child sees is the identity in degrees —
 * no nicing, no zero inclusion, no padding, because the domain is the declared
 * window and the map takes it to a range of the same width. The projection then
 * fits the window's projected extent into the pixel box with ONE scale factor,
 * so the map keeps its aspect ratio.
 *
 * `lon`/`lat` fix the window; omitted, it is the union of the data extents in
 * scope (a coordinate with no `window` is left to the children, as `coord`
 * computes it), or the whole globe for a projection with an outline: the
 * outline is the edge of the whole globe seen, so a window cut from the data
 * would end the grid short of it.
 *
 * A projection that says which way the surface faces (`facing`) and where
 * the edge of what is seen lies (`outline`) hands both to the coord in its
 * budget's units (`fit`), and the coord cuts what it draws there.
 */
export const geo = (
  projection: Projection,
  opts: GeoOptions = {}
): CoordinateTransform => {
  const { lon: lonOpt, lat: latOpt, ...view } = opts;
  const contract = projectionOf(projection, view);
  const { project, facing } = contract;
  const outline = contract.outline?.();
  const whole = outline !== undefined;
  const windowOf = (
    w: [number, number] | undefined,
    globe: [number, number]
  ): Interval | undefined => {
    const [lo, hi] = w ?? (whole ? globe : []);
    return lo === undefined ? undefined : interval(lo, hi!);
  };
  const lonWindow = windowOf(lonOpt, [-180, 180]);
  const latWindow = windowOf(latOpt, [-90, 90]);

  // `fit` is called on every layout pass, and both its results — the projected
  // extent and the budget-to-pixels closure — depend only on the pixel box, the
  // padding and the resolved window. Memoize on exactly those so a re-render at
  // the same size hands back the SAME closure (a new one per frame would make
  // `transformRef` in coord.tsx churn) and re-projects nothing.
  let memo: { key: string; value: Fitted } | undefined;

  const space: CoordinateTransform = {
    type: "geo",
    coordinates: [
      { name: "lon", window: lonWindow },
      { name: "lat", window: latWindow },
    ],
    // Used only before `fit` has run (e.g. a bare `transform` call in a test):
    // the unfitted projection of absolute degrees.
    transform: project,
    domain: [
      lonWindow ?? { min: -180, max: 180, size: 360 },
      latWindow ?? { min: -90, max: 90, size: 180 },
    ],
    fit: ({ size, padding, window }) => {
      const [lon, lat] = window;
      const key = `${size[0]},${size[1]},${padding},${lon.min},${lon.max},${lat.min},${lat.max}`;
      if (memo?.key === key) return memo.value;

      const lonSpan = lon.max - lon.min;
      const latSpan = lat.max - lat.min;

      // The projected extent of the window. A projection curves in both axes,
      // so it takes a LATTICE over the window rather than its four corners or
      // its boundary: an extremum can sit strictly inside the window (Equal
      // Earth is widest at the equator). This is the space's one measurement
      // of its own window: it is handed back as `extent` (scaled to pixels)
      // so coord.tsx frames the space against the same box the scale factor
      // came from. Under a projection that faces the reader, only the points
      // seen count, and the outline points in the window are added: on a
      // solid they are its widest points, which a lattice misses.
      let [minX, minY, maxX, maxY] = [Infinity, Infinity, -Infinity, -Infinity];
      const add = ([x, y]: [number, number]) => {
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
        minY = Math.min(minY, y);
        maxY = Math.max(maxY, y);
      };
      for (let i = 0; i <= FIT_SAMPLES; i++)
        for (let j = 0; j <= FIT_SAMPLES; j++) {
          const p: LonLat = [
            lon.min + (lonSpan * i) / FIT_SAMPLES,
            lat.min + (latSpan * j) / FIT_SAMPLES,
          ];
          if (facing === undefined || facing(p) > 0) add(project(p));
        }
      const inWindow = ([x, y]: LonLat) =>
        x >= lon.min && x <= lon.max && y >= lat.min && y <= lat.max;
      for (const p of outline ?? []) if (inWindow(p)) add(project(p));
      const projW = maxX - minX;
      const projH = maxY - minY;

      const boxW = Math.max(size[0] - 2 * padding, 1);
      const boxH = Math.max(size[1] - 2 * padding, 1);
      // ONE scale for both axes: a map is not stretched to fill its frame.
      const scale = Math.min(boxW / (projW || 1), boxH / (projH || 1));
      // Children lay out in degrees offset from the window's low corner, so
      // their position scale is the identity in degrees.
      const degrees = ([u, v]: [number, number]): LonLat => [
        lon.min + u,
        lat.min + v,
      ];

      const value: Fitted = {
        budget: [lonSpan, latSpan],
        transform: (p) => {
          const [px, py] = project(degrees(p));
          return [(px - minX) * scale, (py - minY) * scale];
        },
        // `transform` puts the window's low corner at the origin, so its pixel
        // extent runs [0, projW*scale] x [0, projH*scale].
        extent: { width: projW * scale, height: projH * scale },
        facing: facing && ((p) => facing(degrees(p))),
        outline: outline?.map(([x, y]) => [x - lon.min, y - lat.min]),
      };
      memo = { key, value };
      return value;
    },
  };
  // A projection by name crosses the wire as its call; one given as a
  // function or an object has no wire form.
  return typeof projection === "string"
    ? withWire<CoordinateTransform, CoordWire>(space, {
        kind: "coord",
        type: "geo",
        opts: { projection, ...opts },
      })
    : space;
};
