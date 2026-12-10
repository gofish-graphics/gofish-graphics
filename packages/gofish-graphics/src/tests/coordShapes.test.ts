/**
 * The coords built on a shape (`Coord.along(path)`, `Coord.envelope(shape)`)
 * and `Coord.spiral()`: their maps, read through `fit` with the shape's
 * outlines handed in, then whole charts drawn with them, and the IR round
 * trip.
 *
 * Run: `pnpm build && tsx src/tests/coordShapes.test.ts` (wired as
 * `pnpm test:coord-shapes`). Imports from `dist` for the same lodash-ESM
 * reason as `baseline.test.ts`.
 */

// @ts-ignore -- dist may not exist at typecheck time; the test script builds first.
import * as GoFish from "../../dist/index.js";
import { check, items, report, type Pt } from "./testHelpers";

const {
  chart,
  rect,
  spread,
  scatter,
  line,
  ellipse,
  polygon,
  Coord,
  Serialize,
} = GoFish as any;

const near = (p: Pt, q: Pt, eps = 1e-6) =>
  Math.abs(p[0] - q[0]) < eps && Math.abs(p[1] - q[1]) < eps;

/** A space's map, fit to a box of `size` with no padding, on a shape whose
 *  outline is `points` (pixels, y down, in a box of `box`) drawn where it
 *  is (`placed`), so the map is the shape's own. */
const mapOn = (
  coord: any,
  points: Pt[],
  closed: boolean,
  box: [number, number],
  scopes: any = [undefined, undefined]
) =>
  coord.fit({
    size: box,
    padding: 0,
    operand: { outlines: [{ points, closed }], size: box, placed: true },
    scopes: () => scopes,
  });

function alongMap() {
  // A straight path along the bottom of a 100 by 50 box, left to right.
  const flat = mapOn(
    Coord.along({}),
    [
      [0, 50],
      [100, 50],
    ],
    false,
    [100, 50]
  );
  check(
    "along a straight line: x's budget is its length",
    flat.budget[0] === 100
  );
  check(
    "along a straight line left to right is the identity: (s, d) is (s, d)",
    [
      [0, 0],
      [30, 10],
      [100, 50],
    ].every(([s, d]) => near(flat.transform([s, d]), [s, d]))
  );
  // Arc length: a path of pieces 5 and 6 long.
  const bent = mapOn(
    Coord.along({}),
    [
      [0, 10],
      [3, 6],
      [3, 0],
    ],
    false,
    [3, 10]
  );
  check(
    "arc length is summed over the pieces: 11 along is the path's end",
    near(bent.transform([11, 0]), [3, 10])
  );
  check(
    "x is length along the path: 5 along is the corner",
    near(bent.transform([5, 0]), [3, 4])
  );
  check(
    "and 8 along is 3 up the second piece",
    near(bent.transform([8, 0]), [3, 7])
  );
  // Left of travel, in a frame whose y runs up.
  const down = mapOn(
    Coord.along({}),
    [
      [0, 0],
      [0, 10],
    ],
    false,
    [0, 10]
  );
  check(
    "y is to the left of travel: a path down the page has its left at +x",
    near(down.transform([5, 2]), [2, 5])
  );
  // A clockwise circle of radius 40 from 12 o'clock: y is out from it.
  const r = 40;
  const n = 2000;
  const ring: Pt[] = Array.from({ length: n }, (_, i) => {
    const a = (2 * Math.PI * i) / n;
    return [r + r * Math.sin(a), r - r * Math.cos(a)];
  });
  const circle = mapOn(Coord.along({}, { width: 30 }), ring, true, [
    2 * r,
    2 * r,
  ]);
  check(
    "along a circle, x is length on the page at every y: 50 of x is 50 px at 0, 10 and 30 out",
    [0, 10, 30].every((d) => within(drawnLength(circle, 10, 60, d), 50))
  );
  check(
    "a line out from the circle is longer than it: 60 of x is a smaller angle 20 out",
    Math.abs(angleAt(circle, [r, r], 60, 20) - 60 / (r + 20)) < 0.01
  );
  check(
    "x's budget is the shortest line in the band: out from the circle, the circle",
    Math.abs(circle.budget[0] - 2 * Math.PI * r) < 0.05
  );
  // The same circle the other way round: y is in toward its center.
  const inward = mapOn(
    Coord.along({}, { width: 30 }),
    [...ring].reverse(),
    true,
    [2 * r, 2 * r]
  );
  check(
    "in toward the center, the lines are shorter: 50 of x is still 50 px, and the budget is the line 30 in",
    [0, 10, 30].every((d) => within(drawnLength(inward, 10, 60, d), 50)) &&
      Math.abs(inward.budget[0] - 2 * Math.PI * (r - 30)) < 0.05,
    inward.budget
  );
}

/** The length on the page of the line at `d` from `x0` to `x1` of `x`. */
const drawnLength = (map: any, x0: number, x1: number, d: number, k = 1000) => {
  let length = 0;
  let p = map.transform([x0, d]);
  for (let i = 1; i <= k; i++) {
    const q = map.transform([x0 + ((x1 - x0) * i) / k, d]);
    length += Math.hypot(q[0] - p[0], q[1] - p[1]);
    p = q;
  }
  return length;
};
/** Within 0.5% of `want`. */
const within = (got: number, want: number) =>
  Math.abs(got - want) <= 0.005 * Math.abs(want);
/** The angle from the start of the line at `d`, clockwise, to its point
 *  `x` along, about `center`. */
const angleAt = (map: any, center: Pt, x: number, d: number) => {
  const angle = (p: Pt) => Math.atan2(p[0] - center[0], p[1] - center[1]);
  return angle(map.transform([x, d])) - angle(map.transform([0, d]));
};

function alongSpiral() {
  // Three turns in from radius 230, 72 apart a turn, clockwise on the
  // screen from 12 o'clock: out from it is to its left.
  const pts: Pt[] = [];
  for (let i = 0; i <= 3 * 360; i++) {
    const th = (2 * Math.PI * i) / 360;
    const rr = 230 - (72 / (2 * Math.PI)) * th;
    pts.push([250 + rr * Math.sin(th), 250 - rr * Math.cos(th)]);
  }
  const spiral = mapOn(Coord.along({}, { width: 72 }), pts, false, [500, 500]);
  check(
    "along a spiral, a unit of x is a pixel on the page at 0, 12, 36 and 72 out",
    [0, 12, 36, 72].every((d) =>
      within(drawnLength(spiral, 200, 1200, d, 4000), 1000)
    )
  );
}

/** A chart's display list, with the layout warnings it gave. */
const drawn = async (c: any, size: { w: number; h: number }) => {
  const warnings: string[] = [];
  const warn = console.warn;
  console.warn = (...args: unknown[]) => void warnings.push(args.join(" "));
  try {
    return { list: await c.toDisplayList(size), warnings };
  } finally {
    console.warn = warn;
  }
};

/** The area of a polygon, by the shoelace formula. */
const areaOf = (ring: Pt[]) =>
  Math.abs(
    ring.reduce(
      (a, [x, y], i) =>
        a +
        x * ring[(i + 1) % ring.length][1] -
        ring[(i + 1) % ring.length][0] * y,
      0
    ) / 2
  );

/** The image of the cell [u0, u1] x [v0, v1] under `map`, as a ring. */
const cellImage = (
  map: (p: Pt) => Pt,
  u0: number,
  u1: number,
  v0: number,
  v1: number
) => {
  const k = 60;
  const out: Pt[] = [];
  for (let i = 0; i <= k; i++) out.push(map([u0 + ((u1 - u0) * i) / k, v0]));
  for (let i = 0; i <= k; i++) out.push(map([u1, v0 + ((v1 - v0) * i) / k]));
  for (let i = 0; i <= k; i++) out.push(map([u1 - ((u1 - u0) * i) / k, v1]));
  for (let i = 0; i <= k; i++) out.push(map([u0, v1 - ((v1 - v0) * i) / k]));
  return out;
};

function envelopeMap() {
  // A glass narrow at the bottom and wide at the top (pixels, y down).
  const glass: Pt[] = [
    [40, 100],
    [60, 100],
    [100, 0],
    [0, 0],
  ];
  const box: [number, number] = [100, 100];
  const byLength = mapOn(Coord.envelope({}), glass, true, box);
  const byArea = mapOn(Coord.envelope({}, { y: "area" }), glass, true, box);
  check(
    "envelope's budget is the shape's box",
    byArea.budget.join() === "100,100"
  );
  check(
    "by length, y is height: half of y is half way up",
    Math.abs(byLength.transform([50, 50])[1] - 50) < 0.5
  );
  check(
    "each row is all of x: x from 0 to 100 runs from the left edge to the right",
    near(byLength.transform([0, 50]), [20, 50], 0.5) &&
      near(byLength.transform([100, 50]), [80, 50], 0.5)
  );
  const steps = [0, 20, 40, 60, 80, 100];
  const areas = steps
    .slice(1)
    .map((v, i) => areaOf(cellImage(byArea.transform, 0, 100, steps[i], v)));
  const total = areas.reduce((a, b) => a + b, 0);
  check(
    "by area, equal steps of y fill equal areas, within 1%",
    areas.every((a) => Math.abs(a - total / 5) / (total / 5) < 0.01),
    areas
  );
  const lengths = steps
    .slice(1)
    .map((v, i) => areaOf(cellImage(byLength.transform, 0, 100, steps[i], v)));
  check(
    "by length, they do not: the bottom fifth holds less than the top fifth",
    lengths[0] < 0.5 * lengths[4],
    lengths
  );
  const columns = [0, 25, 50, 75, 100].map((u) => byArea.transform([u, 50])[0]);
  const parts = [0, 25, 50, 75].map((u) =>
    areaOf(cellImage(byArea.transform, u, u + 25, 0, 100))
  );
  check(
    "cut into rows by area, x measures area too",
    parts.every((a) => Math.abs(a - parts[0]) / parts[0] < 0.01),
    { parts, columns }
  );
  let threw = false;
  try {
    Coord.envelope({}, { x: "area", y: "area" });
  } catch {
    threw = true;
  }
  check("area on both coordinates is an error", threw);
}

function spiralMap() {
  const size: [number, number] = [200, 200];
  const fitOf = (opts: any, scopes: any) =>
    Coord.spiral(opts).fit({ size, padding: 0, scopes: () => scopes });
  // σ of 1 on both axes: data units are budget units.
  const one = [{ sigma: 1 }, { sigma: 1 }];
  const s = fitOf({ period: 12, pitch: 10 }, one);
  const at = (u: number, v: number) => s.transform([u, v]);
  const center = at(0, 0);
  const radius = (p: Pt) => Math.hypot(p[0] - center[0], p[1] - center[1]);
  check(
    "period: 12 of x is one turn, back at 12 o'clock",
    Math.abs(at(12, 5)[0] - center[0]) < 1e-6 && at(12, 5)[1] > center[1]
  );
  check(
    "a quarter period is 3 o'clock, clockwise",
    at(3, 5)[0] > center[0] && Math.abs(at(3, 5)[1] - center[1]) < 1e-6
  );
  const k = radius(at(0, 5)) / 5;
  check(
    "pitch: each turn is 10 farther out",
    Math.abs(radius(at(12, 5)) - radius(at(0, 5)) - 10 * k) < 1e-6 &&
      Math.abs(radius(at(24, 5)) - radius(at(12, 5)) - 10 * k) < 1e-6
  );
  let threw = false;
  try {
    fitOf({ period: 12 }, [undefined, undefined]);
  } catch {
    threw = true;
  }
  check(
    "a data-unit option reads the solved scopes, so with none it is an error",
    threw
  );
}

// A display list as JSON with its node ids left out.
const noIds = (dl: unknown) =>
  JSON.stringify(dl).replace(/"id":"node-\d+"/g, "");

/** The box of every point a display item's path data names. */
const bboxOf = (i: any): number[] => {
  if (i.kind === "rect") return [i.x, i.y, i.x + i.w, i.y + i.h];
  const nums = (i.d as string).match(/-?\d+(\.\d+)?(e-?\d+)?/g)!.map(Number);
  const xs = nums.filter((_, k) => k % 2 === 0);
  const ys = nums.filter((_, k) => k % 2 === 1);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
};

const bars = [
  { k: "A", v: 1 },
  { k: "B", v: 3 },
  { k: "C", v: 2 },
];

async function charts() {
  const straight = chart(
    [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
    ],
    { axes: false }
  )
    .flow(scatter({ x: "x", y: "y" }))
    .mark(line());
  const size = { w: 300, h: 200 };
  const plain = await chart(bars, { axes: false })
    .flow(spread({ by: "k", dir: "x" }))
    .mark(rect({ h: "v" }))
    .toDisplayList(size);
  const along = await chart(bars, {
    coord: Coord.along(straight),
    axes: false,
    padding: 0,
  })
    .flow(spread({ by: "k", dir: "x" }))
    .mark(rect({ h: "v" }))
    .toDisplayList(size);
  const a = items(plain).map(bboxOf);
  const b = items(along).map(bboxOf);
  check(
    "a chart along a straight line left to right draws as the plain chart",
    a.length === b.length &&
      a.every((box: number[], i: number) =>
        box.every((v, j) => Math.abs(v - b[i][j]) < 0.5)
      ),
    { a, b }
  );

  // A path with a size of its own is the plot, and the content along it
  // keeps its pixel sizes in any room: a bar 8 px across more, centered on
  // a circle, draws a ring 8 px wider, in a small room and in a large one.
  const ringWidth = async (size: { w: number; h: number }, h: number) => {
    const { list } = await drawn(
      chart([{ k: "A", v: 1 }], {
        coord: Coord.along(ellipse({ w: 100, h: 100 }), { width: 30 }),
        axes: false,
        padding: 0,
      })
        .flow(spread({ by: "k", dir: "x", spacing: 0 }))
        .mark(rect({ w: "v", h })),
      size
    );
    const [box] = items(list).map(bboxOf);
    return box[2] - box[0];
  };
  const widths = [];
  for (const size of [
    { w: 200, h: 200 },
    { w: 600, h: 400 },
  ])
    widths.push(
      (await ringWidth(size, 16)) - (await ringWidth(size, 8)),
      await ringWidth(size, 8)
    );
  check(
    "along a sized path, a bar 8 px more across draws a ring 8 px wider, in a small room and a large one alike",
    Math.abs(widths[0] - 8) < 0.5 &&
      Math.abs(widths[2] - 8) < 0.5 &&
      Math.abs(widths[1] - widths[3]) < 1e-6,
    widths
  );

  // A coord with no size of its own solves its plot so all it draws fits
  // the room: its guides and their labels too.
  const regions = [
    "Northern Region",
    "Southern Region",
    "Eastern Seaboard",
    "Western Plains",
    "Central Valley",
  ].map((k, i) => ({ k, v: [1234567, 2345678, 987654, 3456789, 1500000][i] }));
  const wave = chart(
    Array.from({ length: 101 }, (_, i) => ({
      x: i / 10,
      y: Math.sin(i / 10),
    })),
    { axes: false }
  )
    .flow(scatter({ x: "x", y: "y" }))
    .mark(line());
  for (const [name, c, size] of [
    [
      "clock",
      chart(regions, { coord: Coord.clock(), axes: true })
        .flow(spread({ by: "k", dir: "x", spacing: 0 }))
        .mark(rect({ h: "v" })),
      { w: 200, h: 200 },
    ],
    [
      "ternary",
      chart(
        [
          { a: 20, b: 30, c: 50 },
          { a: 60, b: 20, c: 20 },
        ],
        { coord: Coord.ternary(), axes: true }
      )
        .flow(scatter({ dims: { a: "a", b: "b", c: "c" } }))
        .mark(rect({ w: 4, h: 4 })),
      { w: 300, h: 260 },
    ],
    [
      "along",
      chart(bars, { coord: Coord.along(wave, { width: 40 }), axes: true })
        .flow(spread({ by: "k", dir: "x" }))
        .mark(rect({ h: "v" })),
      { w: 400, h: 200 },
    ],
  ] as const) {
    const { warnings } = await drawn(c, size);
    check(
      `${name} with no size of its own fits all it draws in a ${size.w} by ${size.h} room`,
      !warnings.some((w) => w.includes("past the canvas")),
      warnings
    );
  }

  for (const coord of [
    Coord.along(ellipse({}), { width: 30 }),
    Coord.envelope(
      polygon({
        points: [
          [0, 0],
          [100, 0],
          [50, 100],
        ],
      }),
      { y: "area" }
    ),
    Coord.spiral({ period: 2 }),
  ]) {
    const c = chart(bars, { coord })
      .flow(spread({ by: "k", dir: "x" }))
      .mark(rect({ h: "v" }));
    const doc = await c.toJSON();
    const back = await Serialize.buildIR(
      JSON.parse(JSON.stringify(doc))
    ).toDisplayList({ w: 300, h: 300 });
    const direct = await c.toDisplayList({ w: 300, h: 300 });
    check(
      `${coord.type}: the IR names its options and renders as the chart does`,
      (doc.root as any).options?.coord?.type === coord.type &&
        noIds(direct) === noIds(back),
      JSON.stringify((doc.root as any).options?.coord)
    );
  }
}

async function main() {
  alongMap();
  alongSpiral();
  envelopeMap();
  spiralMap();
  await charts();
  report();
}

main();
