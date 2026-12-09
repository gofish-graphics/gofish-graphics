/**
 * Agnes Denes, "Isometric Systems in Isotropic Space: Map Projections"
 * (1973-79), #1344: the world drawn on a curved solid seen from outside.
 * Prototype renders for the coordinate-transforms proposal: the solid is a
 * plain `[lon, lat] => [x, y]` function handed to `Coord.geo`, and
 * everything the function cannot say (what is hidden, where the outline
 * is) is worked out in the story. See surfaces.ts.
 */
import type { Meta, StoryObj } from "@storybook/html";
import { initializeContainer } from "../../helper";
import { world110m } from "../../../src/data/world110m";
import {
  chart,
  group,
  line,
  scatter,
  Coord,
  Curve,
} from "../../../src/lib";
import {
  coastlines,
  eggProfile,
  graticule,
  hotdogProfile,
  lemonProfile,
  runRows,
  solid,
  splitRuns,
  type Profile,
  type Pt,
  type View,
} from "./surfaces";

const meta: Meta = { title: "Proposals/Coords/Denes Surfaces" };
export default meta;

const INK = "#1a1a1a";
const COASTS = coastlines(world110m.map((r) => r.ring as Pt[]));

/** Polylines (rows with seg, i, lon, lat) drawn as one connected line per
 *  `seg`, in `i` order. */
const polylines = (
  rows: ReturnType<typeof runRows>,
  style: { stroke: string; strokeWidth: number; strokeDasharray?: string }
) =>
  chart(rows)
    .flow(group({ by: "seg" }), scatter({ by: "i", x: "lon", y: "lat" }))
    .mark(line({ ...style, curve: Curve.linear() }));

const draw = (profile: Profile, view: View, back: boolean) => {
  const container = initializeContainer();
  const s = solid(profile, view);

  // WALL: the projection cannot say what is hidden, so every line is split
  // at the visibility boundary here, and only the front runs are drawn (the
  // back runs too, faint, when `back`).
  const gratRuns = graticule(15).flatMap((l) => splitRuns(l, s.visible));
  const coastRuns = COASTS.flatMap((l) => splitRuns(l, s.visible, 1));
  const front = (rs: typeof gratRuns) => rs.filter((r) => r.visible);
  const hidden = (rs: typeof gratRuns) => rs.filter((r) => !r.visible);

  // The outline, a closed polyline in lon/lat: the curve on the surface
  // where it turns away (WALL: computed in the story from the solid's
  // normals).
  const outline = runRows([{ visible: true, points: s.outline() }], "o");
  let c = chart(outline, {
    coord: Coord.geo(s.project, { lon: [-180, 180], lat: [-90, 90] }),
    axes: false,
    w: 420,
    h: 420,
  })
    .flow(group({ by: "seg" }), scatter({ by: "i", x: "lon", y: "lat" }))
    .mark(line({ stroke: INK, strokeWidth: 1.4, curve: Curve.linear() }));
  if (back) {
    const faint = { stroke: "#9a9a9a", strokeWidth: 0.5, strokeDasharray: "2 2" };
    c = c
      .layer(polylines(runRows(hidden(gratRuns), "gb"), faint))
      .layer(polylines(runRows(hidden(coastRuns), "cb"), faint));
  }
  c.layer(
    polylines(runRows(front(gratRuns), "g"), { stroke: "#777", strokeWidth: 0.5 })
  )
    .layer(
      polylines(runRows(front(coastRuns), "c"), { stroke: INK, strokeWidth: 0.9 })
    )
    .render(container);
  return container;
};

// Intended user-facing code (not implemented):
//   chart(world, { coord: Coord.geo(lemon({ tilt: 20, spin: -30 })), axes: true })
//     .mark(polygon({ lon: "lon", lat: "lat", fill: "none", stroke: "black" }))
// `axes: true` under a geo coord would draw the graticule: lines of constant
// lon and lat through the coord, the front ones only.
const LEMON: View = { spin: 20, tilt: 18 };
export const Lemon: StoryObj = {
  render: () => draw(lemonProfile(), LEMON, false),
};
export const LemonWithBack: StoryObj = {
  render: () => draw(lemonProfile(), LEMON, true),
};

// Intended:
//   chart(world, { coord: Coord.geo(hotdog({ axis: [90, 0], tilt: 12, spin: 110, roll: -90 })), axes: true })
//     .mark(polygon({ lon: "lon", lat: "lat", fill: "none", stroke: "black" }))
// The long axis runs along the equator (through lon 90E and 90W), so north
// stays up and the land stretches east-west along the sausage; `roll: 90`
// lays it down.
const HOTDOG: View = { axis: [90, 0], spin: 110, tilt: 12, roll: -90 };
export const HotDog: StoryObj = {
  render: () => draw(hotdogProfile(), HOTDOG, false),
};
export const HotDogWithBack: StoryObj = {
  render: () => draw(hotdogProfile(), HOTDOG, true),
};

// Intended:
//   chart(world, { coord: Coord.geo(egg({ tilt: 25, spin: -10 })), axes: true })
//     .mark(polygon({ lon: "lon", lat: "lat", fill: "none", stroke: "black" }))
const EGG: View = { spin: 10, tilt: 25, roll: -12 };
export const Egg: StoryObj = {
  render: () => draw(eggProfile(), EGG, false),
};
export const EggWithBack: StoryObj = {
  render: () => draw(eggProfile(), EGG, true),
};
