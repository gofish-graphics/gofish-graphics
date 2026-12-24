/**
 * The cut at a space's frame (`cut.ts`): a space that frames a window it
 * declares (`Coord.geo` with a lon/lat window) cuts what it draws to the box
 * of the window's image, wherever the space sits. First the cutter on its
 * own, under an identity map with a frame: a line and a filled region
 * across each edge of the frame. Then the bird migration map, whose window
 * cuts Greenland at the frame's right edge, at the root, in a larger box,
 * and beside another mark in a layer.
 *
 * Run: `tsx src/tests/frameCut.test.ts` (wired as `pnpm test:frame-cut`).
 */
import { adaptiveResamplePath } from "../adaptive-resampling";
import { path, type Path, type Point } from "../path";
import { signedArea2 } from "../ast/geometry/plane";
import type { CoordinateTransform } from "../ast/coordinateTransforms/coord";
import {
  chart,
  polygon,
  line,
  rect,
  scatter,
  group,
  spread,
  Coord,
} from "../lib";
import { world110m } from "../data/world110m";
import { check, items, report } from "./testHelpers";

const BOX = { minX: 0, maxX: 100, minY: 0, maxY: 100 };
const framed = {
  type: "test",
  transform: (p: Point) => p,
  domain: [
    { min: -1000, max: 1000, size: 2000 },
    { min: -1000, max: 1000, size: 2000 },
  ],
  frame: BOX,
} as unknown as CoordinateTransform;

const EPS = 1e-5;
const ends = (p: Path): Point[] =>
  p.flatMap((s) => (s.type === "line" ? s.points : [s.start, s.end]));
const inBox = (q: Point) =>
  q[0] >= BOX.minX - EPS &&
  q[0] <= BOX.maxX + EPS &&
  q[1] >= BOX.minY - EPS &&
  q[1] <= BOX.maxY + EPS;
const near = (p: Point, q: Point, eps = 1e-5) =>
  Math.abs(p[0] - q[0]) < eps && Math.abs(p[1] - q[1]) < eps;

/** A line from the frame's middle out across each edge is cut where it
 *  crosses it; one wholly outside draws nothing. */
function lines() {
  const edges: [string, Point, Point][] = [
    ["right", [150, 50], [100, 50]],
    ["left", [-50, 50], [0, 50]],
    ["bottom", [50, 150], [50, 100]],
    ["top", [50, -50], [50, 0]],
  ];
  for (const [name, out, at] of edges) {
    const cut = adaptiveResamplePath(path([[50, 50], out], {}), framed);
    const pts = ends(cut);
    check(
      `a line across the ${name} edge stays in the frame`,
      pts.every(inBox),
      pts
    );
    check(
      `a line across the ${name} edge ends on it`,
      near(pts[pts.length - 1], at),
      pts[pts.length - 1]
    );
  }
  const across = ends(
    adaptiveResamplePath(
      path(
        [
          [-50, 50],
          [150, 50],
        ],
        {}
      ),
      framed
    )
  );
  check(
    "a line across the whole frame is cut at both edges",
    near(across[0], [0, 50]) && near(across[across.length - 1], [100, 50]),
    across
  );
  check(
    "a line wholly outside the frame draws nothing",
    adaptiveResamplePath(
      path(
        [
          [150, 50],
          [250, 50],
        ],
        {}
      ),
      framed
    ).length === 0
  );
}

/** The area of a closed path cut to the frame, read at its segments' ends
 *  (each piece is straight under the identity map). */
const areaOf = (p: Path) => Math.abs(signedArea2(ends(p))) / 2;

/** A square across each edge fills only the part inside, closed along the
 *  edge; one that holds the frame fills the frame; one wholly outside draws
 *  nothing. */
function regions() {
  const square = (cx: number, cy: number, r: number): Point[] => [
    [cx - r, cy - r],
    [cx + r, cy - r],
    [cx + r, cy + r],
    [cx - r, cy + r],
  ];
  const edges: [string, number, number][] = [
    ["right", 100, 50],
    ["left", 0, 50],
    ["bottom", 50, 100],
    ["top", 50, 0],
  ];
  for (const [name, cx, cy] of edges)
    for (const turn of ["one way", "the other way"]) {
      const ring = square(cx, cy, 20);
      if (turn !== "one way") ring.reverse();
      const cut = adaptiveResamplePath(path(ring, { closed: true }), framed);
      const pts = ends(cut);
      check(
        `a region across the ${name} edge (${turn}) stays in the frame`,
        pts.every(inBox),
        pts
      );
      check(
        `a region across the ${name} edge (${turn}) fills its half`,
        Math.abs(areaOf(cut) - 800) < 1e-3,
        areaOf(cut)
      );
      check(
        `a region across the ${name} edge (${turn}) is closed`,
        near(pts[0], pts[pts.length - 1])
      );
    }
  const corner = adaptiveResamplePath(
    path(square(100, 100, 20), { closed: true }),
    framed
  );
  check(
    "a region across a corner fills its quarter",
    Math.abs(areaOf(corner) - 400) < 1e-3,
    areaOf(corner)
  );
  const holds = adaptiveResamplePath(
    path(square(50, 50, 100), { closed: true }),
    framed
  );
  check(
    "a region that holds the frame fills the frame",
    Math.abs(areaOf(holds) - 100 * 100) < 1e-3,
    areaOf(holds)
  );
  check(
    "a region wholly outside the frame draws nothing",
    adaptiveResamplePath(path(square(300, 50, 20), { closed: true }), framed)
      .length === 0
  );
}

/** The x of every point a path's `d` names, in pixels. */
const xsOf = (d: string): number[] => {
  const nums = (d.match(/-?\d+(\.\d+)?(e-?\d+)?/g) ?? []).map(Number);
  return nums.filter((_, i) => i % 2 === 0);
};

/**
 * The bird migration map (`Coord.geo("equalEarth")` with the window lon
 * [-180, -58.7], lat [-60, 84]): its frame's right edge is the window's
 * right side at its widest, where the meridian -58.7 meets latitude 84.
 * Land past it (Greenland) is cut there, and so is a line along the
 * equator, at the longitude that is as far right at the equator.
 */
async function birdMap() {
  const map = () =>
    chart(world110m as any, {
      coord: Coord.geo("equalEarth", { lon: [-180, -58.7], lat: [-60, 84] }),
      legend: false,
      w: 600,
      h: 600,
      padding: 0,
    })
      .mark(polygon({ points: "ring", fill: "#f7f7f7", stroke: "#aaa" }))
      .layer(
        chart([
          { s: "edge", i: 0, lon: -58.7, lat: -60 },
          { s: "edge", i: 1, lon: -58.7, lat: 84 },
          { s: "equator", i: 0, lon: -100, lat: 0 },
          { s: "equator", i: 1, lon: -20, lat: 0 },
        ])
          .flow(group({ by: "s" }), scatter({ by: "i", x: "lon", y: "lat" }))
          .mark(line({ stroke: "s", strokeWidth: 1 }))
      );
  // A legend of the lines would draw lines past the frame.
  const placements: [string, () => Promise<any>][] = [
    ["at the root", () => map().toDisplayList({ w: 600, h: 600, legend: false })],
    ["centered in a larger box", () => map().toDisplayList({ w: 900, h: 700, legend: false })],
    [
      "beside another mark",
      () =>
        (spread as any)({ dir: "x", spacing: 0, alignment: "middle" }, [
          rect({ w: 150, h: 600, fill: "#ddd" }),
          map(),
        ]).toDisplayList({ w: 900, h: 700, legend: false }),
    ],
  ];
  for (const [where, render] of placements) {
    const dl = await render();
    const paths = items(dl).filter((it) => it.kind === "path" && it.d);
    const lines = paths.filter((it) => it.style?.fill === "none");
    const land = paths.filter((it) => it.style?.fill === "#f7f7f7");
    // The window's right side is the line drawn with no data past it; its
    // rightmost point is the frame's right edge.
    const sides = lines.map((it) => Math.max(...xsOf(it.d)));
    const edge = Math.min(...sides);
    const equator = Math.max(...sides);
    const landRight = Math.max(...land.flatMap((it) => xsOf(it.d)));
    check(
      `bird map ${where}: Greenland does not pass the frame's right edge`,
      landRight <= edge + 0.5,
      { landRight, edge }
    );
    check(
      `bird map ${where}: Greenland is cut at the frame's right edge`,
      landRight >= edge - 0.5,
      { landRight, edge }
    );
    check(
      `bird map ${where}: a line along the equator is cut at the frame's right edge`,
      Math.abs(equator - edge) < 0.5,
      { equator, edge }
    );
  }
}

lines();
regions();
await birdMap();
report();
