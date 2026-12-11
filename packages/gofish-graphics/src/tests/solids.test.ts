/**
 * `Coord.geo` with a projection that faces the reader (`{ project, facing,
 * outline }`) and the cut at the horizon (`cut.ts`). The surfaces are the
 * story helper's solids of revolution (stories/forwardsyntax/solids.ts): the
 * library ships none, so the helper is checked here as well, for where known
 * points land, which way they face, and the outline against the silhouette.
 * Then what a chart draws on the far side, the error for `facing` without
 * `outline`, and that a projection by name crosses the wire.
 *
 * Run: `pnpm build && tsx src/tests/solids.test.ts` (wired as
 * `pnpm test:solids`).
 */
import { Frontend } from "gofish-ir";
import {
  solid,
  lemon,
  hotDog,
  egg,
  type SolidView,
} from "../../stories/forwardsyntax/solids";
// @ts-ignore -- dist may not exist at typecheck time; the test script builds first.
import * as GoFish from "../../dist/index.js";
import { check, items, report, type Pt } from "./testHelpers";

const { chart, circle, polygon, line, scatter, group, Coord, Serialize } =
  GoFish as any;

const PROFILES = { lemon, hotDog, egg };
const SOLIDS = Object.keys(PROFILES) as (keyof typeof PROFILES)[];
const near = (p: Pt, q: Pt, eps = 1e-6) =>
  Math.abs(p[0] - q[0]) < eps && Math.abs(p[1] - q[1]) < eps;

/** Seen head on (no turn), a solid's equator at longitude 0 is the middle
 *  of the picture, longitude 90 its right edge at the solid's radius, and
 *  the north pole its top at the solid's half length. */
function knownPoints() {
  const sizes = {
    // radius at the equator, half length
    lemon: [1 - 0.62, Math.sin(Math.acos(0.62))],
    hotDog: [0.5, 0.85 + 0.5],
    egg: [1, 1.32],
  } as const;
  for (const name of SOLIDS) {
    const s = solid(PROFILES[name]);
    const [r, half] = sizes[name];
    check(`${name}: (0, 0) is the middle`, near(s.project([0, 0]), [0, 0]));
    check(
      `${name}: (90, 0) is the right edge`,
      near(s.project([90, 0]), [r, 0])
    );
    check(
      `${name}: (-90, 0) is the left edge`,
      near(s.project([-90, 0]), [-r, 0])
    );
    check(
      `${name}: the north pole is the top`,
      near(s.project([0, 90]), [0, half], 1e-4)
    );
    // Not exactly 1: an egg's equator leans toward its wide end.
    check(`${name}: (0, 0) faces the reader`, s.facing([0, 0]) > 0.9);
    check(`${name}: (180, 0) faces away`, s.facing([180, 0]) < -0.9);
    check(
      `${name}: (90, 0) is on the edge`,
      Math.abs(s.facing([90, 0])) < 1e-6
    );
    // `rotate` turns the solid as d3-geo turns the globe: the longitude
    // facing the reader is -lambda.
    const spun = solid(PROFILES[name], { rotate: [40, 0] });
    check(
      `${name}: rotate [40, 0] puts longitude -40 in the middle`,
      near(spun.project([-40, 0]), [0, 0]) && spun.facing([-40, 0]) > 0.9
    );
    // `axis` [90, 0] lays the solid's axis along the equator: the point at
    // longitude 90 is its north end.
    const laid = solid(PROFILES[name], { axis: [90, 0] });
    check(
      `${name}: axis [90, 0] draws longitude 90 at the north end`,
      near(laid.project([90, 0]), [0, half], 1e-4)
    );
  }
}

/** The outline is a closed ring on the edge (`facing` 0), and it is the
 *  silhouette: along every direction on the page it reaches as far as the
 *  surface does, within a pixel at 400 pixels of height. */
function outlineIsSilhouette() {
  const views = [
    { rotate: [20, -18] },
    { axis: [90, 0], rotate: [110, -12, -90] },
    { rotate: [10, -25, -12] },
  ] satisfies SolidView[];
  SOLIDS.forEach((name, i) => {
    const s = solid(PROFILES[name], views[i]);
    const ring = s.outline().map(s.project);
    const surface: Pt[] = [];
    for (let lon = -180; lon < 180; lon += 0.5)
      for (let lat = -90; lat <= 90; lat += 0.5)
        surface.push(s.project([lon, lat]));
    /** How far `ps` reach along the direction `(dx, dy)`. */
    const reachAlong = (ps: Pt[], dx: number, dy: number) =>
      ps.reduce((m, [x, y]) => Math.max(m, x * dx + y * dy), -Infinity);
    const span = (dx: number, dy: number) =>
      reachAlong(surface, dx, dy) + reachAlong(surface, -dx, -dy);
    const scale = 400 / Math.max(span(1, 0), span(0, 1));
    let worst = 0;
    for (let k = 0; k < 90; k++) {
      const a = (2 * Math.PI * k) / 90;
      const [dx, dy] = [Math.cos(a), Math.sin(a)];
      const reach = (ps: Pt[]) => reachAlong(ps, dx, dy);
      worst = Math.max(worst, Math.abs(reach(ring) - reach(surface)) * scale);
    }
    check(
      `${name}: the outline reaches as far as the surface in every direction, within 1 px`,
      worst < 1,
      worst
    );
    // Closed and never off the solid: each step of the ring, the closing
    // one included, is short, or a straight edge of the silhouette (the
    // side of the hot dog), whose middle is on the solid's surface.
    let offSurface = 0;
    ring.forEach((p, j) => {
      const q = ring[(j + 1) % ring.length];
      if (Math.hypot(q[0] - p[0], q[1] - p[1]) * scale < 5) return;
      const m: Pt = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
      const d = surface.reduce(
        (best, s) => Math.min(best, Math.hypot(s[0] - m[0], s[1] - m[1])),
        Infinity
      );
      offSurface = Math.max(offSurface, d * scale);
    });
    check(
      `${name}: the outline is a closed ring on the silhouette`,
      offSurface < 1,
      offSurface
    );
    // The pointed ends of the lemon have no one normal, so the edge test
    // leaves the poles out.
    check(
      `${name}: the outline lies where the surface turns away`,
      s
        .outline()
        .every(
          ([lon, lat]) =>
            Math.abs(Math.abs(lat) - 90) < 1e-6 ||
            Math.abs(s.facing([lon, lat])) < 1e-3
        )
    );
  });
}

/** What a chart on a solid draws: a dot on the far side is not drawn, a
 *  line wholly behind draws nothing, a line across the horizon is cut, a
 *  shape across it is joined along the outline, and grid draws the
 *  outline, closed. */
async function drawn() {
  const coord = () => Coord.geo(solid(egg));
  const dots = [
    { lon: 0, lat: 0 },
    { lon: 180, lat: 0 },
    { lon: 170, lat: 30 },
  ];
  const dl = await chart(dots, { coord: coord() })
    .flow(scatter({ x: "lon", y: "lat" }))
    .mark(circle({ r: 3 }))
    .toDisplayList({ w: 300, h: 300 });
  check(
    "a dot on the far side is not drawn",
    items(dl).filter((it) => it.kind === "ellipse").length === 1,
    items(dl).map((it) => it.kind)
  );

  const path = (rows: { lon: number; lat: number }[]) =>
    chart(rows.map((r, i) => ({ ...r, i, s: "a" })), {
      coord: coord(),
      w: 300,
      h: 300,
    })
      .flow(group({ by: "s" }), scatter({ by: "i", x: "lon", y: "lat" }))
      .mark(line({ stroke: "black", strokeWidth: 1 }))
      .toDisplayList({ w: 300, h: 300 });
  const lineDs = (d: any) =>
    items(d)
      .filter((it) => it.kind === "path" && it.style?.stroke === "black")
      .map((it) => it.d as string);
  const behind = lineDs(
    await path([
      { lon: 150, lat: -40 },
      { lon: 150, lat: 40 },
    ])
  );
  check(
    "a line wholly behind draws nothing",
    behind.every((d) => d === ""),
    behind
  );
  const across = lineDs(
    await path([
      { lon: 60, lat: 0 },
      { lon: 150, lat: 0 },
      { lon: 150, lat: 30 },
      { lon: 60, lat: 30 },
    ])
  );
  check(
    "a line that goes behind and comes back is cut into its two parts seen",
    across.length === 1 && (across[0].match(/M/g) ?? []).length === 2,
    across
  );

  // A square across the right edge of the egg (lon 90) fills only the
  // part seen: every point it names is left of the edge on the page.
  const shape = [
    {
      ring: [
        [60, -20],
        [120, -20],
        [120, 20],
        [60, 20],
      ],
    },
  ];
  const withGrid = await chart(shape, { coord: coord(), grid: true })
    .mark(polygon({ points: "ring", fill: "red" }))
    .toDisplayList({ w: 300, h: 300 });
  const all = items(withGrid);
  const outline = all.filter(
    (it) => it.kind === "path" && it.style?.stroke === "gray"
  );
  const numbers = (d: string): Pt[] => {
    const ns = (d.match(/-?\d+(\.\d+)?(e-?\d+)?/g) ?? []).map(Number);
    const out: Pt[] = [];
    for (let i = 0; i + 1 < ns.length; i += 2) out.push([ns[i], ns[i + 1]]);
    return out;
  };
  const edge = outline.flatMap((it) => numbers(it.d));
  const right = Math.max(...edge.map((p) => p[0]));
  const fill = all.find((it) => it.kind === "path" && it.style?.fill === "red");
  const fillPts = numbers(fill?.d ?? "");
  check(
    "a shape across the edge fills only the part seen",
    fillPts.length > 0 && fillPts.every((p) => p[0] <= right + 0.5),
    { right, max: Math.max(...fillPts.map((p) => p[0])) }
  );
  check(
    "grid draws the outline, closed",
    outline.length === 1 && near(edge[0], edge[edge.length - 1], 1e-6),
    outline.length
  );
}

/** `facing` says where to cut, and the cut pieces of a closed shape are
 *  joined along `outline`: a projection with the one and not the other is
 *  an error that says so. A flat projection object needs neither. */
function facingNeedsOutline() {
  const { project, facing } = solid(egg);
  let error = "";
  try {
    Coord.geo({ project, facing });
  } catch (e) {
    error = (e as Error).message;
  }
  check(
    "a projection with facing and no outline is an error",
    error.includes("a projection with `facing` needs an `outline`"),
    error
  );
  let flat = "";
  try {
    Coord.geo({ project });
  } catch (e) {
    flat = (e as Error).message;
  }
  check("a projection object with project alone is fine", flat === "", flat);
}

/** A projection by name crosses the wire as its call, window and all, and
 *  renders as the chart does; one given as an object has no wire form. */
async function namedProjectionRoundTrip() {
  const c = chart([{ ring: [[0, 0], [30, 0], [30, 30]] }], {
    coord: Coord.geo("equalEarth", { lon: [-10, 40], lat: [-5, 35] }),
    grid: true,
  }).mark(polygon({ points: "ring", fill: "#eee" }));
  const doc = await c.toJSON();
  const ir = (doc.root as any).options?.coord;
  check(
    "the IR names the projection and its window",
    ir?.type === "geo" &&
      ir.projection === "equalEarth" &&
      JSON.stringify(ir.lon) === "[-10,40]" &&
      JSON.stringify(ir.lat) === "[-5,35]",
    ir
  );
  const r = Frontend.validate(doc);
  check("the IR validates", r.valid, r.valid ? undefined : r.errors);
  const noIds = (dl: unknown) =>
    JSON.stringify(dl).replace(/"id":"node-\d+"/g, "");
  const back = await Serialize.buildIR(
    JSON.parse(JSON.stringify(doc))
  ).toDisplayList({ w: 300, h: 300 });
  const direct = await c.toDisplayList({ w: 300, h: 300 });
  check("the IR renders as the chart does", noIds(back) === noIds(direct));
}

/** A label is drawn exactly when its mark is: on a solid, by whether its
 *  dot faces the reader, and in a framed window, by whether its dot is
 *  inside, never by where its own box was laid out. */
async function labelsFollowTheirMarks() {
  const texts = (dl: any) =>
    items(dl)
      .filter((i: any) => i.kind === "text")
      .map((i: any) => i.text);
  const globe = (lon: number, placement: string) =>
    chart([{ lon, lat: 0, n: `L${lon}` }], { coord: Coord.geo(solid(egg)) })
      .flow(scatter({ x: "lon", y: "lat" }))
      .mark(circle({ r: 3 }).label("n", { placement }))
      .toDisplayList({ w: 300, h: 300 });
  const seen = await globe(80, "outset-right");
  check(
    "a dot facing the reader near the edge keeps its label past the edge",
    texts(seen).includes("L80"),
    JSON.stringify(texts(seen))
  );
  const hidden = await globe(100, "outset-left");
  check(
    "a dot behind the solid has no label, though its label's box faces",
    !texts(hidden).includes("L100"),
    JSON.stringify(texts(hidden))
  );
  const windowed = await chart(
    [
      { lon: 50, lat: 20, n: "A" },
      { lon: 98, lat: 20, n: "B" },
    ],
    { coord: Coord.geo("equalEarth", { lon: [0, 100], lat: [0, 40] }) }
  )
    .flow(scatter({ x: "lon", y: "lat" }))
    .mark(circle({ r: 3 }).label("n", { placement: "outset-right" }))
    .toDisplayList({ w: 300, h: 300 });
  check(
    "a dot inside a window keeps its label past the window's edge",
    texts(windowed).includes("B"),
    JSON.stringify(texts(windowed))
  );
}

/** A mark that draws nothing of its own (a blank) is not culled: under a
 *  coord its label is drawn at its center, where a dot's centered label
 *  is. The blank is the dot's size, so the two lay out alike: a label
 *  takes no room in the space, so a blank of no size would claim less than
 *  the dot. */
async function blankMarksKeepTheirLabels() {
  const rows = [
    { x: 1, y: 2, n: "A" },
    { x: 2, y: 3, n: "B" },
    { x: 3, y: 1, n: "C" },
  ];
  const labels = async (mark: any) =>
    items(
      await chart(rows, { coord: Coord.clock() })
        .flow(scatter({ x: "x", y: "y" }))
        .mark(mark)
        .toDisplayList({ w: 300, h: 300 })
    )
      .filter((i: any) => i.kind === "text")
      .map((i: any) => JSON.stringify([i.text, i.x, i.y, i.transform]));
  const onBlank = await labels(
    GoFish.blank({ w: 6, h: 6 }).label("n", { placement: "center" })
  );
  const onDot = await labels(circle({ r: 3 }).label("n", { placement: "center" }));
  check(
    "each blank mark's label is drawn under a coord",
    onBlank.length === 3,
    JSON.stringify(onBlank)
  );
  check(
    "a blank mark's label sits where a dot's centered label does",
    JSON.stringify(onBlank) === JSON.stringify(onDot),
    `${JSON.stringify(onBlank)} vs ${JSON.stringify(onDot)}`
  );
}

async function main() {
  knownPoints();
  outlineIsSilhouette();
  await drawn();
  facingNeedsOutline();
  await namedProjectionRoundTrip();
  await labelsFollowTheirMarks();
  await blankMarksKeepTheirLabels();
  report();
}

main();
