/**
 * The coords built on a shape (`Coord.along(path)`, `Coord.envelope(shape)`)
 * and `Coord.spiral()`: their maps, read through `fit` with the shape's
 * outlines handed in, then whole charts drawn with them, and the IR round
 * trip.
 *
 * Imports from `dist` for the same lodash-ESM reason as `baseline.test.ts`.
 */

// @ts-ignore -- dist may not exist at typecheck time; the test script builds first.
import * as GoFish from "../../dist/index.js";
import {
  check,
  items,
  pointsOf,
  report,
  textsOf,
  type Pt,
} from "./testHelpers";

const {
  chart,
  layer,
  ref,
  createName,
  table,
  rect,
  circle,
  spread,
  stack,
  scatter,
  line,
  ellipse,
  polygon,
  ribbon,
  group,
  selectAll,
  resolve,
  field,
  partition,
  Binning,
  fr,
  typed,
  Coord,
  Domain,
  Serialize,
  Spacing,
  Trait,
  Unit,
} = GoFish as any;

const near = (p: Pt, q: Pt, eps = 1e-6) =>
  Math.abs(p[0] - q[0]) < eps && Math.abs(p[1] - q[1]) < eps;

/** A space's map, fit to a box of `size` with no padding, on a shape whose
 *  outline is `points` (pixels, y down, in a box of `box`) drawn where it
 *  is (`placed`), so the map is the shape's own. Its content holds
 *  positions on `x`, or, with `lengths`, bars measured from 0, and takes
 *  the box's height in pixels on `y`. */
const mapOn = (
  coord: any,
  points: Pt[],
  closed: boolean,
  box: [number, number],
  scopes: any = [undefined, undefined],
  lengths = false
) =>
  coord.fit({
    size: box,
    padding: 0,
    operand: { outlines: [{ points, closed }], size: box, placed: true },
    spaces: [
      lengths
        ? {
            kind: "continuous",
            dataInterval: { min: 0, max: 1 },
            origin: "free",
            hasVector: true,
          }
        : undefined,
      undefined,
    ],
    pixels: (axis: 0 | 1) => (axis === 1 ? box[1] : undefined),
    scopes: () => scopes,
  });
/** {@link mapOn}, with bars measured from 0 on `x`. */
const lengthsOn = (
  coord: any,
  points: Pt[],
  closed: boolean,
  box: [number, number]
) => mapOn(coord, points, closed, box, undefined, true);

function alongMap() {
  // A straight path along the bottom of a 100 by 50 box, left to right.
  const straight: Pt[] = [
    [0, 50],
    [100, 50],
  ];
  const flat = mapOn(Coord.along({}), straight, false, [100, 50]);
  check(
    "along a straight line: x's budget is its length",
    flat.budget[0] === 100
  );
  const flatLengths = lengthsOn(Coord.along({}), straight, false, [100, 50]);
  check(
    "along a straight line left to right is the identity: (s, d) is (s, d), for positions and for lengths",
    [
      [0, 0],
      [30, 10],
      [100, 50],
    ].every(
      ([s, d]) =>
        near(flat.transform([s, d]), [s, d]) &&
        near(flatLengths.transform([s, d]), [s, d])
    )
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
  const ringMap = mapOn(Coord.along({}, { width: 30 }), ring, true, [
    2 * r,
    2 * r,
  ]);
  const lanes = lengthsOn(Coord.along({}, { width: 30 }), ring, true, [
    2 * r,
    2 * r,
  ]);
  check(
    "along a circle, x of positions is length along it, and a line of constant x is its normal: 60 of x is the same angle 0 and 20 out",
    [0, 20].every(
      (d) => Math.abs(angleAt(ringMap, [r, r], 60, d) - 60 / r) < 0.01
    )
  );
  check(
    "x of lengths keeps length: 50 of x is 50 px in the lanes 0, 10 and 30 out",
    [0, 10, 30].every((d) => within(drawnLength(lanes, 10, 60, d), 50))
  );
  check(
    "a lane out from the circle is longer than it: 60 of x is a smaller angle 20 out",
    Math.abs(angleAt(lanes, [r, r], 60, 20) - 60 / (r + 20)) < 0.01
  );
  check(
    "x's budget is the path for positions, and the shortest lane in the band for lengths: out from the circle, the circle both ways",
    Math.abs(ringMap.budget[0] - 2 * Math.PI * r) < 0.05 &&
      Math.abs(lanes.budget[0] - 2 * Math.PI * r) < 0.05
  );
  // The same circle the other way round: y is in toward its center.
  const inward = lengthsOn(
    Coord.along({}, { width: 30 }),
    [...ring].reverse(),
    true,
    [2 * r, 2 * r]
  );
  check(
    "in toward the center, the lanes are shorter: 50 of x is still 50 px, and the budget is the lane 30 in",
    [0, 10, 30].every((d) => within(drawnLength(inward, 10, 60, d), 50)) &&
      Math.abs(inward.budget[0] - 2 * Math.PI * (r - 30)) < 0.05,
    inward.budget
  );

  // A sine, sampled: a line of constant x meets it square, as the smooth
  // curve's normal, within half a degree.
  const W = 560;
  const H = 230;
  const sine: Pt[] = Array.from({ length: 201 }, (_, i) => {
    const u = (8 * i) / 200;
    return [(u / 8) * W, H / 2 - (H / 2) * Math.sin((Math.PI * u) / 4)];
  });
  const wave = mapOn(Coord.along({}, { width: 50 }), sine, false, [W, H]);
  let worst = 0;
  for (let x = 1; x < wave.budget[0] - 1; x += 0.37) {
    const a = wave.transform([x, 0]);
    const b = wave.transform([x, 40]);
    // The sine's slope where the line meets it, in the plane, y up.
    const u = (a[0] / W) * 8;
    const slope =
      (H / 2) * (Math.PI / 4) * Math.cos((Math.PI * u) / 4) * (8 / W);
    const turn = Math.atan2(b[1] - a[1], b[0] - a[0]) - Math.atan2(slope, 1);
    const deg = Math.abs((((turn * 180) / Math.PI + 540) % 360) - 180);
    worst = Math.max(worst, Math.abs(deg - 90));
  }
  check(
    "along a sine, a line of constant x is the sine's normal, within half a degree",
    worst < 0.5,
    worst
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
  const spiral = lengthsOn(
    Coord.along({}, { width: 72 }),
    pts,
    false,
    [500, 500]
  );
  check(
    "along a spiral, x of lengths keeps length: a unit of x is a pixel on the page 0, 12, 36 and 72 out",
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

/** The points of a path item's `d` (M, L, C, Z), its curves flattened. */
const pathPoints = (d: string): Pt[] => {
  const toks = d.match(/[MLCZ]|-?\d+(\.\d+)?(e-?\d+)?/g)!;
  const out: Pt[] = [];
  let cmd = "M";
  for (let i = 0; i < toks.length; ) {
    if (/[MLCZ]/.test(toks[i])) cmd = toks[i++];
    if (cmd === "Z") {
      out.push(out[0]);
      continue;
    }
    const v = toks.slice(i, (i += cmd === "C" ? 6 : 2)).map(Number);
    if (cmd !== "C") {
      out.push([v[0], v[1]]);
      continue;
    }
    const p = [out[out.length - 1], [v[0], v[1]], [v[2], v[3]], [v[4], v[5]]];
    for (let k = 1; k <= 20; k++) {
      const t = k / 20;
      const w = [
        (1 - t) ** 3,
        3 * (1 - t) ** 2 * t,
        3 * (1 - t) * t * t,
        t ** 3,
      ];
      out.push(
        [0, 1].map((c) => w.reduce((a, wj, j) => a + wj * p[j][c], 0)) as Pt
      );
    }
  }
  return out;
};
const polylineLength = (pts: Pt[]) =>
  pts.reduce(
    (a, p, i) =>
      i === 0 ? 0 : a + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]),
    0
  );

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
    coord: Coord.along(straight, { width: size.h }),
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

  // Bars measured from 0 hold lengths on x: a unit of value is as long in
  // every lane.
  const ring = (opts = {}) =>
    Coord.along(ellipse({ w: 200, h: 200 }), { width: 40, ...opts });
  const laneBars = await chart(
    [
      { k: "A", v: 30 },
      { k: "B", v: 60 },
      { k: "C", v: 90 },
    ],
    { coord: ring(), axes: false, padding: 0 }
  )
    .flow(spread({ by: "k", dir: "y", spacing: 4 }))
    .mark(rect({ w: "v", h: 6 }))
    .toDisplayList({ w: 300, h: 300 });
  const perUnit = items(laneBars).map(
    (i: any, k: number) => polylineLength(pathPoints(i.d)) / [30, 60, 90][k]
  );
  check(
    "lengths along a circle keep length: a unit of value is as long in each pixel lane, within 0.5%",
    perUnit.length === 3 && perUnit.every((u: number) => within(u, perUnit[0])),
    perUnit
  );

  // A spread's slots are positions on x: a line of constant x is the
  // normal, so a bar's outer edge spans its inner edge's angle.
  const standing = await chart(
    ["A", "B", "C", "D"].map((k) => ({ k, v: 1 })),
    { coord: ring(), axes: false, padding: 0 }
  )
    .flow(spread({ by: "k", dir: "x" }))
    .mark(rect({ h: "v" }))
    .toDisplayList({ w: 300, h: 300 });
  const ringPts = items(standing).map((i: any) => pathPoints(i.d));
  const all = ringPts.flat();
  const center: Pt = [0, 1].map(
    (c) =>
      (Math.min(...all.map((p: Pt) => p[c])) +
        Math.max(...all.map((p: Pt) => p[c]))) /
      2
  ) as Pt;
  const spans = ringPts.map((pts: Pt[]) => {
    const radius = (p: Pt) => Math.hypot(p[0] - center[0], p[1] - center[1]);
    const mid = pts[Math.floor(pts.length / 2)];
    const angle = (p: Pt) => {
      const a =
        Math.atan2(p[1] - center[1], p[0] - center[0]) -
        Math.atan2(mid[1] - center[1], mid[0] - center[0]);
      return Math.atan2(Math.sin(a), Math.cos(a));
    };
    const rs = pts.map(radius);
    const [lo, hi] = [Math.min(...rs), Math.max(...rs)];
    const span = (pick: (r: number) => boolean) => {
      const as = pts.filter((p) => pick(radius(p))).map(angle);
      return ((Math.max(...as) - Math.min(...as)) * 180) / Math.PI;
    };
    return [span((r) => r < lo + 0.5), span((r) => r > hi - 0.5)];
  });
  check(
    "bars of data height along a circle have square sides: the outer edge spans the inner edge's angle, within half a degree",
    spans.length === 4 &&
      spans.every(([inner, outer]: number[]) => Math.abs(inner - outer) < 0.5),
    spans
  );

  // A stack along x holds lengths: each segment starts where the one
  // before it ends.
  const sine = chart(
    Array.from({ length: 101 }, (_, i) => ({
      x: i / 10,
      y: Math.sin(i / 10),
    })),
    { axes: false }
  )
    .flow(scatter({ x: "x", y: "y" }))
    .mark(line());
  const stacked = await chart(
    ["p", "q"].flatMap((lane) =>
      ["A", "B", "C"].map((k, i) => ({ lane, k, v: [2, 3, 1][i] }))
    ),
    { coord: Coord.along(sine, { width: 50 }), axes: false, padding: 0 }
  )
    .flow(
      spread({ by: "lane", dir: "y", spacing: 20 }),
      stack({ by: "k", dir: "x" })
    )
    .mark(rect({ w: "v", h: 8 }))
    .toDisplayList({ w: 400, h: 200 });
  const segs = items(stacked).map((i: any) => pathPoints(i.d));
  const joins = [0, 1, 3, 4].map((i) => {
    const end = segs[i][segs[i].length - 1];
    const start = segs[i + 1][0];
    return Math.hypot(end[0] - start[0], end[1] - start[1]);
  });
  check(
    "a stack in a pixel lane is continuous: each segment starts where the one before it ends",
    segs.length === 6 && joins.every((d) => d < 0.01),
    joins
  );

  // Dots at data x hold positions, so in every pixel lane a dot at one x
  // is on the one normal there: along a circle, on one radius.
  const onRadius = await chart(
    ["p", "q", "r"].flatMap((lane) => [0, 4, 8].map((t) => ({ lane, t }))),
    { coord: ring({ width: undefined }), axes: false, padding: 0 }
  )
    .flow(spread({ by: "lane", dir: "y", spacing: 10 }), scatter({ x: "t" }))
    .mark(circle({ r: 2 }))
    .toDisplayList({ w: 300, h: 300 });
  const dotsAt = items(onRadius).map((i: any) => [i.cx, i.cy] as Pt);
  // In data order: lane p's dots at t = 0, 4, 8, then q's, then r's.
  const byT = [0, 1, 2].map((t) => [0, 3, 6].map((lane) => dotsAt[lane + t]));
  const offLine = byT.map(([a, b, c]) => {
    const cross = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    return Math.abs(cross) / Math.hypot(c[0] - a[0], c[1] - a[1]);
  });
  check(
    "positions along a circle: dots at one x in three pixel lanes lie on one line, within 0.05 px",
    dotsAt.length === 9 && offLine.every((d) => d < 0.05),
    offLine
  );

  // With no rows, the content claims nothing on y, so the band has no
  // width and draws nothing, as a clock over no rows does; with data on y
  // it still needs a width.
  let empty: any;
  let emptyError = "";
  try {
    empty = await chart([], { coord: ring({ width: undefined }) })
      .flow(spread({ by: "c", dir: "x" }))
      .mark(rect({ h: "v" }))
      .toDisplayList({ w: 300, h: 300 });
  } catch (e) {
    emptyError = (e as Error).message;
  }
  check(
    "along over no rows draws nothing",
    emptyError === "" && items(empty).length === 0,
    emptyError
  );
  let dataError = "";
  try {
    await chart([{ c: "a", v: 1 }], { coord: ring({ width: undefined }) })
      .flow(spread({ by: "c", dir: "x" }))
      .mark(rect({ h: "v" }))
      .toDisplayList({ w: 300, h: 300 });
  } catch (e) {
    dataError = (e as Error).message;
  }
  check(
    "along with data on y and no width is still an error",
    dataError.includes("give { width }"),
    dataError
  );
  // A mark with no size on y fills its room there, which the path does
  // not give: it needs a width too. Only content that holds nothing claims
  // no room.
  let fillError = "";
  try {
    await chart(
      [
        { c: "a", v: 1 },
        { c: "b", v: 2 },
      ],
      { coord: ring({ width: undefined }) }
    )
      .flow(spread({ by: "c", dir: "x" }))
      .mark(rect({ w: "v" }))
      .toDisplayList({ w: 300, h: 300 });
  } catch (e) {
    fillError = (e as Error).message;
  }
  check(
    "along with marks that fill y and no width is an error",
    fillError.includes("give { width }"),
    fillError
  );
  // Over no rows, with axes and their titles, the space draws nothing and
  // no guide reads its empty band: every number drawn is finite.
  let emptyAxesError = "";
  let emptyAxes: any;
  try {
    emptyAxes = await chart([], {
      coord: ring({ width: undefined }),
      axes: { x: { title: "X" }, y: { title: "Y" } },
    })
      .flow(spread({ by: "c", dir: "x" }))
      .mark(rect({ h: "v" }))
      .toDisplayList({ w: 300, h: 300 });
  } catch (e) {
    emptyAxesError = (e as Error).message;
  }
  const numbers: number[] = [];
  JSON.stringify(emptyAxes ?? {}, (_k, v) => {
    if (typeof v === "number") numbers.push(v);
    // JSON writes NaN and Infinity as null: catch them before it does.
    return v;
  });
  check(
    "along over no rows with axes draws only finite numbers",
    emptyAxesError === "" &&
      numbers.every(Number.isFinite) &&
      items(emptyAxes).length === 0,
    { emptyAxesError, numbers }
  );

  // A spread's default pixel spacing on a spiral's x is read in the angle's
  // units (#1176), so twelve bars claim more than the spiral holds: the
  // bars past its end are not drawn, which a warning names, and their keys
  // get no ticks.
  const months = ["J", "F", "M", "A", "My", "Jn", "Jl", "Au", "S", "O"];
  const warned: string[] = [];
  const warn = console.warn;
  console.warn = (...args: unknown[]) => warned.push(args.join(" "));
  let over: any;
  try {
    over = await chart(
      months.map((m, i) => ({ m, v: 5 + i })),
      { coord: Coord.spiral(), axes: true }
    )
      .flow(spread({ by: "m", dir: "x" }))
      .mark(rect({ h: "v" }))
      .toDisplayList({ w: 400, h: 400 });
  } finally {
    console.warn = warn;
  }
  const drawnBars = items(over).filter(
    (i: any) => i.kind === "path" && i.style?.fill !== "none"
  ).length;
  const ticked = items(over)
    .filter((i: any) => i.kind === "text")
    .map((i: any) => i.text)
    .filter((t: string) => months.includes(t));
  check(
    "a spiral that drops bars past its end says so",
    drawnBars < months.length &&
      warned.some((w) =>
        w.includes(
          `${months.length - drawnBars} marks lie past the end of the spiral space on x`
        )
      ),
    { drawnBars, warned }
  );
  check(
    "a spiral draws ticks only for the keys whose bars it draws",
    ticked.length === drawnBars,
    { ticked, drawnBars }
  );
  // A bar only partly past the end is drawn, though its band's center is
  // past it, so its key is ticked: the tick rule is the drawing rule.
  console.warn = () => {};
  let straddle: any;
  try {
    straddle = await chart(
      months.map((m, i) => ({ m, v: 5 + i })),
      { coord: Coord.spiral(), axes: true }
    )
      .flow(spread({ by: "m", dir: "x", spacing: 0.9 }))
      .mark(rect({ h: "v", w: GoFish.datum(1) }))
      .toDisplayList({ w: 400, h: 400 });
  } finally {
    console.warn = warn;
  }
  const straddleBars = items(straddle).filter(
    (i: any) => i.kind === "path" && i.style?.stroke === "#4190c5"
  ).length;
  const straddleTicked = items(straddle)
    .filter((i: any) => i.kind === "text" && months.includes(i.text))
    .map((i: any) => i.text);
  check(
    "a spiral ticks the key of a bar only partly past its end",
    straddleBars === 5 && straddleTicked.length === straddleBars,
    { straddleTicked, straddleBars }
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

/** The box of the points of every path a display list draws, on the
 *  page: each moved by the groups it is in, and grown by half its stroke. */
const pathsBox = (dl: any) => {
  const box = {
    minX: Infinity,
    minY: Infinity,
    maxX: -Infinity,
    maxY: -Infinity,
  };
  const walk = (it: any, [tx, ty]: Pt, [sx, sy]: Pt) => {
    if (it.kind === "group") {
      const [ax, ay] = it.transform?.translate ?? [0, 0];
      const [bx, by] = it.transform?.scale ?? [1, 1];
      for (const c of it.children)
        walk(c, [tx + sx * ax, ty + sy * ay], [sx * bx, sy * by]);
      return;
    }
    if (it.kind !== "path") return;
    const half = (it.style?.strokeWidth ?? 0) / 2;
    for (const [x, y] of pointsOf(it.d)) {
      box.minX = Math.min(box.minX, tx + sx * x - half);
      box.maxX = Math.max(box.maxX, tx + sx * x + half);
      box.minY = Math.min(box.minY, ty + sy * y - half);
      box.maxY = Math.max(box.maxY, ty + sy * y + half);
    }
  };
  for (const it of dl.items) walk(it, [0, 0], [1, 1]);
  return box;
};

async function alongBandOnRef() {
  // A line 3000 px long with one spike 40 px tall and 20 px wide, drawn in a
  // layer, and a band 20 px wide along it, on its left (up), by a ref: past
  // the spike's tip it reaches 20 px past the top of the line's box, and
  // more at the miter there. The canvas holds all of it, where a lattice of
  // samples 32 px apart along the path falls either side of the tip.
  const spike = [
    { x: 0, y: 0 },
    { x: 1000, y: 0 },
    { x: 1010, y: 40 },
    { x: 1020, y: 0 },
    { x: 3000, y: 0 },
  ];
  const path = createName("spike");
  const cells = Array.from({ length: 30 }, (_, i) => ({ i, lane: 0 }));
  const dl = await layer({ w: 3000, h: 40 }, [
    chart(spike, { axes: false })
      .flow(scatter({ x: "x", y: "y" }))
      .mark(line().name(path)),
    chart(cells, {
      coord: Coord.along(ref(path), { width: 20 }),
      axes: false,
    })
      .flow(table({ by: { x: "i", y: "lane" } }))
      .mark(rect({ stroke: "white" })),
  ]).toDisplayList({});
  const { w, h } = dl.viewport;
  const drawn = pathsBox(dl);
  check(
    "a band along a ref path with a spike, in a layer, is inside the canvas",
    drawn.minX > -0.5 &&
      drawn.minY > -0.5 &&
      drawn.maxX < w + 0.5 &&
      drawn.maxY < h + 0.5,
    { viewport: dl.viewport, drawn }
  );
}

/** A line or a ribbon along a cyclic column (`Trait.cyclic()`) closes when
 *  its axis is a full turn, and only then. */
async function loops() {
  const Degrees = Unit("°", {
    domain: Domain.continuous({ min: 0, max: 360 }),
    traits: [Trait.cyclic()],
  });
  const points = ["N", "E", "S", "W"];
  const Compass = Unit({
    domain: Domain.discrete(points),
    traits: [Trait.cyclic()],
  });
  const Listed = Unit({ domain: Domain.discrete(points) });
  const rows = points.map((at, i) => ({ at, from: 20 + 90 * i, v: 3 + i }));
  const numbers = (cyclic: boolean) =>
    cyclic ? typed(rows, { values: { from: Degrees } }) : rows;
  /** Whether each piece of each stroked or filled path `c` draws ends where
   *  it starts. */
  const closes = async (c: any): Promise<boolean> => {
    const dl = await c.toDisplayList({ w: 300, h: 300, axes: false });
    const pieces = items(dl)
      .filter((it) => it.kind === "path")
      .flatMap((it) => (it.d as string).split(/(?=M)/))
      .map((d) => pointsOf(d));
    return (
      pieces.length > 0 &&
      pieces.every((ps) => near(ps[0], ps[ps.length - 1], 1e-3))
    );
  };
  const clock = { coord: Coord.clock() };
  const half = { coord: Coord.polar({ centralAngle: Math.PI }) };
  const run = (cyclic: boolean, options: any, mark: any) =>
    chart(numbers(cyclic), options).mark(mark);
  const byNumber = line({ x: "from", y: "v" });
  check(
    "loops: a line over a cyclic number closes on a clock",
    await closes(run(true, clock, byNumber))
  );
  check(
    "loops: over a plain number it stays open",
    !(await closes(run(false, clock, byNumber)))
  );
  check(
    "loops: on half a turn it stays open",
    !(await closes(run(true, half, byNumber)))
  );
  check(
    "loops: on a straight axis it stays open",
    !(await closes(run(true, {}, byNumber)))
  );

  // A line through marks spread by a cyclic key of levels.
  const byKey = (unit: any, options: any) =>
    chart(typed(rows, { keys: { at: unit } }), options)
      .flow(
        spread({
          by: "at",
          dir: "x",
          spacing: Spacing.pitch(fr(1), { at: "middle" }),
        })
      )
      .mark(circle({ y: "v", r: 3 }).name("dots"))
      .layer(chart(selectAll("dots")).mark(line({})));
  check(
    "loops: a line through marks spread by a cyclic key closes on a clock",
    await closes(byKey(Compass, clock))
  );
  check(
    "loops: through a key that is no loop it stays open",
    !(await closes(byKey(Listed, clock)))
  );
  check(
    "loops: a cyclic key on a straight axis stays open",
    !(await closes(byKey(Compass, {})))
  );

  // An open band is one outline, down one edge and back up the other; a band
  // all the way around is two loops.
  const outlines = async (cyclic: boolean) => {
    const dl = await run(
      cyclic,
      clock,
      ribbon({ x: "from", h: "v" })
    ).toDisplayList({ w: 300, h: 300, axes: false });
    const d = items(dl).find((it) => it.kind === "path")!.d as string;
    return d.split(/(?=M)/).length;
  };
  check(
    "loops: a ribbon over a cyclic number is a ring on a clock",
    (await outlines(true)) === 2 && (await outlines(false)) === 1,
    [await outlines(true), await outlines(false)]
  );
  const two = rows.flatMap((r) => [
    { ...r, k: "a" },
    { ...r, k: "b" },
  ]);
  const stacked = chart(
    typed(two, {
      values: { from: Degrees, v: Unit("h", { traits: [Trait.summable()] }) },
    }),
    clock
  )
    .flow(stack({ by: "k", dir: "y" }))
    .mark(ribbon({ x: "from", h: "v", fill: "k" }));
  check("loops: stacked ribbons close too", await closes(stacked));

  // A connector closes when the key it runs along is the loop, whatever order
  // its rows are in and whatever values they hold.
  const connected = (from: number[], by: string | undefined, scales?: any) =>
    chart(
      typed(
        from.map((from, t) => ({ t, from, v: 3 + t })),
        { values: { from: Degrees } }
      ),
      { ...clock, ...(scales === undefined ? {} : { scales }) }
    )
      .flow(scatter({ by, x: "from", y: "v" }))
      .mark(line());
  for (const from of [
    [10, 50, 90],
    [10, 90, 50],
    [350, 10, 100],
  ]) {
    check(
      `loops: a run along the loop closes: ${from}`,
      await closes(connected(from, "from"))
    );
    for (const by of ["t", undefined])
      check(
        `loops: a run by ${by ?? "row"} stays open: ${from}`,
        !(await closes(connected(from, by)))
      );
  }
  // Two marks picked out by hand are no run around the loop.
  const pair = chart(typed(rows, { keys: { at: Compass } }), clock)
    .flow(
      spread({
        by: "at",
        dir: "x",
        spacing: Spacing.pitch(fr(1), { at: "middle" }),
      })
    )
    .mark(circle({ y: "v", r: 3 }).name("dots"))
    .layer(
      chart([{ a: "N", b: "E" }])
        .flow(resolve(["a", "b"], { from: selectAll("dots") }))
        .mark(line({ from: "a", to: "b" }))
    );
  check("loops: a line between two marks stays open", !(await closes(pair)));
  // One period is one turn, or the run does not meet its start.
  for (const [domain, joined] of [
    [[0, 360], true],
    [[0, 720], false],
    [[90, 450], false],
    [Domain.extent(), false],
  ] as const) {
    const scales = { "°": { domain } };
    const name = JSON.stringify(domain);
    check(
      `loops: a connector over ${name} ${joined ? "closes" : "stays open"}`,
      (await closes(connected([10, 50, 90], "from", scales))) === joined
    );
    check(
      `loops: and a line({ x, y }) does too over ${name}`,
      (await closes(run(true, { ...clock, scales }, byNumber))) === joined
    );
    const band = items(
      await run(
        true,
        { ...clock, scales },
        ribbon({ x: "from", h: "v" })
      ).toDisplayList({ w: 300, h: 300, axes: false })
    ).find((it) => it.kind === "path")!.d as string;
    check(
      `loops: a ribbon over ${name} is ${joined ? "a ring" : "one outline"}`,
      band.split(/(?=M)/).length === (joined ? 2 : 1)
    );
  }

  // The two forms agree on when an axis shows one turn, and draw no further
  // than their rows when it does not.
  const shapeOver = (mark: any, options: any, from = [100, 120, 170]) =>
    chart(
      typed(
        from.map((from, t) => ({ from, v: 3 + t })),
        { values: { from: Degrees } }
      ),
      { ...clock, ...options }
    ).mark(mark);
  /** The first and last point of the one path `c` draws. */
  const endsOf = async (c: any): Promise<Pt[]> => {
    const dl = await c.toDisplayList({ w: 300, h: 300, axes: false });
    const [path] = items(dl).filter((it) => it.kind === "path");
    const ps = pointsOf(path.d);
    return [ps[0], ps[ps.length - 1]];
  };
  for (const [domain, joined] of [
    [[0, 360], true],
    [[90, 450], true],
    [[-180, 180], true],
    [[0, 720], false],
    [[90, 180], false],
    [Domain.extent(), false],
  ] as const) {
    const options = { scales: { "°": { domain } } };
    const name = JSON.stringify(domain);
    const connector = connected([100, 120, 170], "from", options.scales);
    const shape = shapeOver(byNumber, options);
    check(
      `loops: over ${name}, both forms ${joined ? "close" : "stay open"}`,
      (await closes(connector)) === joined && (await closes(shape)) === joined
    );
    const band = shapeOver(ribbon({ x: "from", h: "v" }), options);
    const outline = items(
      await band.toDisplayList({ w: 300, h: 300, axes: false })
    ).find((it) => it.kind === "path")!.d as string;
    check(
      `loops: and so does a ribbon over ${name}`,
      outline.split(/(?=M)/).length === (joined ? 2 : 1)
    );
    // The labels of the angle: the shape widens no axis.
    const read = textsOf(
      await shapeOver(byNumber, {
        ...options,
        axes: { x: true },
      }).toDisplayList({ w: 300, h: 300 })
    )
      .map(Number)
      // The radius is labeled up to 5.
      .filter((n) => n < 0 || n > 5);
    check(
      `loops: the axis over ${name} holds no more than it states`,
      read.length > 2 &&
        (!Array.isArray(domain) ||
          read.every((n) => n >= domain[0] && n <= domain[1])),
      read
    );
    if (joined) continue;
    const [a, b] = [await endsOf(shape), await endsOf(connector)];
    check(
      `loops: over ${name}, both forms run from the first row to the last`,
      near(a[0], b[0], 0.01) && near(a[1], b[1], 0.01),
      [a, b]
    );
  }
  // Another mark can widen the axis past the turn: the shape is then open.
  const degrees = typed(
    [100, 120, 170, 350].map((from, t) => ({ from, v: 3 + t })),
    { values: { from: Degrees } }
  );
  const seams: Pt[][] = [];
  for (const [kind, over] of [
    ["line({ x, y })", chart(degrees).mark(byNumber)],
    [
      "connector",
      chart(degrees)
        .flow(scatter({ by: "from", x: "from", y: "v" }))
        .mark(line()),
    ],
  ] as [string, any][]) {
    const wide = chart(degrees, clock)
      .flow(partition({ by: field("from").bin(Binning.step(100)), dir: "x" }))
      .mark(rect({ h: 1 }))
      .layer(over);
    const dl = await wide.toDisplayList({ w: 300, h: 300, axes: false });
    const drawn = pointsOf(
      items(dl).filter(
        (it) => it.kind === "path" && it.style?.fill === "none"
      )[0]?.d ?? "M0 0"
    );
    check(
      `loops: a ${kind} on an axis bins widen past a turn stays open`,
      drawn.length > 2 && !near(drawn[0], drawn[drawn.length - 1], 1e-3),
      [drawn[0], drawn.at(-1)]
    );
    seams.push([drawn[0], drawn[drawn.length - 1]]);
  }
  check(
    "loops: and both run from the first row to the last there",
    near(seams[0][0], seams[1][0], 0.01) &&
      near(seams[0][1], seams[1][1], 0.01),
    seams
  );

  // Neighbors around north: 350, 10 and 100 degrees on a clock.
  const dl = await chart(
    typed(
      [350, 10, 100, 360].map((from) => ({ from, v: 1 })),
      { values: { from: Degrees } }
    ),
    clock
  )
    .flow(scatter({ x: "from", y: "v" }))
    .mark(circle({ r: 3 }))
    .toDisplayList({ w: 300, h: 300, axes: false });
  const [a, b, c, north] = items(dl)
    .filter((it) => it.kind === "ellipse")
    .map((it): Pt => [it.cx, it.cy]);
  const far = (p: Pt, q: Pt) => Math.hypot(p[0] - q[0], p[1] - q[1]);
  const chord = (degrees: number) => Math.sin((degrees * Math.PI) / 360);
  check(
    "loops: 350 and 10 are 20 degrees apart, and 360 is north between them",
    Math.abs(far(a, b) / far(b, c) - chord(20) / chord(90)) < 1e-3 &&
      Math.abs(far(a, north) - far(north, b)) < 1e-3 &&
      Math.abs(a[0] + b[0] - 2 * north[0]) < 1e-3,
    { a, b, c, north }
  );
}

async function main() {
  alongMap();
  alongSpiral();
  envelopeMap();
  spiralMap();
  await charts();
  await alongBandOnRef();
  await loops();
  report();
}

main();
