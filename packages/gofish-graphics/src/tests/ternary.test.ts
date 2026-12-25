/**
 * Ternary coordinates (`Coord.ternary()`): the map from shares to the
 * triangle, a point's shares divided by their sum, the guides of three
 * coordinates, a polygon written in shares, and the IR round trip.
 *
 * Imports from `dist` for the same lodash-ESM reason as `baseline.test.ts`.
 */

// @ts-ignore -- dist may not exist at typecheck time; the test script builds first.
import * as GoFish from "../../dist/index.js";
import {
  check,
  items,
  report,
  textsOf,
  pointsOf,
  type Pt,
} from "./testHelpers";

const { chart, scatter, circle, polygon, Coord, Serialize } = GoFish as any;

const H = Math.sqrt(3) / 2;
const near = (p: Pt, q: Pt, eps = 1e-6) =>
  Math.abs(p[0] - q[0]) < eps && Math.abs(p[1] - q[1]) < eps;

function map() {
  const t = Coord.ternary();
  check("the type is ternary", t.type === "ternary");
  check(
    "three coordinates a, b, c, and c is 100 less a and b",
    t.coordinates.map((c: any) => c.name).join() === "a,b,c" &&
      JSON.stringify(t.coordinates[2].of) ===
        JSON.stringify({ gradient: [-1, -1], offset: 100 })
  );
  const fitted = t.fit({ size: [200, 200], padding: 0 });
  const s = 200; // width-bound: 200 * H < 200
  check(
    "fit: one side is the box's width, the height is √3/2 of it",
    near([fitted.extent.width, fitted.extent.height], [s, s * H])
  );
  check(
    "fit: the budget is 100 on both axes",
    fitted.budget.join() === "100,100"
  );
  const T = (a: number, b: number) => fitted.transform([a, b]);
  // Corners.
  check("a = 100 is the top corner", near(T(100, 0), [s / 2, s * H]));
  check("b = 100 is the bottom-left corner", near(T(0, 100), [0, 0]));
  check("c = 100 is the bottom-right corner", near(T(0, 0), [s, 0]));
  // Edge midpoints.
  check(
    "a = b = 50 is the left edge's midpoint",
    near(T(50, 50), [s / 4, (s * H) / 2])
  );
  check("b = c = 50 is the bottom edge's midpoint", near(T(0, 50), [s / 2, 0]));
  check(
    "a = c = 50 is the right edge's midpoint",
    near(T(50, 0), [(3 * s) / 4, (s * H) / 2])
  );
  // Centroid.
  check(
    "a = b = c is the centroid",
    near(T(100 / 3, 100 / 3), [s / 2, (s * H) / 3])
  );
  const tall = Coord.ternary().fit({ size: [400, 100], padding: 10 });
  check(
    "fit: a wide box is height-bound, inside its padding",
    Math.abs(tall.extent.height - 80) < 1e-9 &&
      Math.abs(tall.extent.width - 80 / H) < 1e-9
  );
}

async function normalization() {
  const rows = [
    { a: 1, b: 1, c: 1 }, // raw counts: the centroid
    { a: 50, b: 25, c: 25 },
    { a: 2, b: 1, c: 1 }, // the same point as the one above
  ];
  const dl = await chart(rows, { coord: Coord.ternary() })
    .flow(scatter({ dims: { a: "a", b: "b", c: "c" } }))
    .mark(circle({ r: 2 }))
    .toDisplayList({ w: 300, h: 300 });
  const dots = items(dl).filter((it) => it.kind === "ellipse");
  check("three dots", dots.length === 3, dots.length);
  if (dots.length !== 3) return;
  check(
    "a point is divided by its sum: [2, 1, 1] lands on [50, 25, 25]",
    near([dots[1].cx, dots[1].cy], [dots[2].cx, dots[2].cy], 1e-6)
  );
  // The centroid is equidistant from the other two's... check it is the
  // triangle's centroid against the axis lines below.
  const sorted = [...dots].sort((p, q) => p.cy - q.cy);
  check(
    "a larger a is higher on the page",
    sorted[0] === dots[1] || sorted[0] === dots[2]
  );

  let message = "";
  try {
    await chart(rows, { coord: Coord.ternary() })
      .flow(scatter({ dims: { a: "a", b: "b" } }))
      .mark(circle({ r: 2 }))
      .toDisplayList({ w: 300, h: 300 });
  } catch (e) {
    message = String((e as Error).message);
  }
  check(
    "two of three coordinates is an error naming the missing one",
    /without c/.test(message),
    message
  );
  message = "";
  try {
    await chart(rows, { coord: Coord.ternary() })
      .flow(scatter({ dims: { a: "a" }, y: "b" }))
      .mark(circle({ r: 2 }))
      .toDisplayList({ w: 300, h: 300 });
  } catch (e) {
    message = String((e as Error).message);
  }
  check("one coordinate alone is an error", message.length > 0, message);
}

async function guides() {
  const rows = [{ a: 20, b: 30, c: 50 }];
  const dl = await chart(rows, {
    coord: Coord.ternary(),
    axes: true,
    grid: true,
  })
    .flow(scatter({ dims: { a: "a", b: "b", c: "c" } }))
    .mark(circle({ r: 2 }))
    .toDisplayList({ w: 400, h: 400 });
  const strokes = (stroke: string) =>
    items(dl)
      .filter(
        (it) =>
          it.kind === "path" &&
          it.style?.fill === "none" &&
          it.style?.stroke === stroke
      )
      .map((it) => pointsOf(it.d));
  const axisPaths = strokes("gray");
  const lines = axisPaths.filter((ps) => {
    const [p, q] = [ps[0], ps[ps.length - 1]];
    return Math.hypot(q[0] - p[0], q[1] - p[1]) > 100;
  });
  check("three axis lines", lines.length === 3, lines.length);
  // The three axis lines are the triangle's sides: equal lengths, and their
  // ends are three corners.
  const lengths = lines.map((ps) => {
    const [p, q] = [ps[0], ps[ps.length - 1]];
    return Math.hypot(q[0] - p[0], q[1] - p[1]);
  });
  check(
    "the axis lines are the sides of an equilateral triangle",
    lengths.every((l) => Math.abs(l - lengths[0]) < 1e-6),
    lengths
  );
  const ends = lines.flatMap((ps) => [ps[0], ps[ps.length - 1]]);
  const corners: Pt[] = [];
  for (const p of ends)
    if (!corners.some((c) => near(c, p, 1e-6))) corners.push(p);
  check("the axis lines meet at three corners", corners.length === 3, corners);
  const top = corners.reduce((p, q) => (q[1] < p[1] ? q : p));
  const bottom = corners.filter((c) => c !== top);
  check(
    "one corner on top, two level at the bottom",
    Math.abs(bottom[0][1] - bottom[1][1]) < 1e-6
  );
  // Grid lines: on each of three directions, of constant a (level), b and c.
  const grid = strokes("#e3e3e3");
  const dir = (ps: Pt[]) => {
    const [p, q] = [ps[0], ps[ps.length - 1]];
    const ang = (Math.atan2(q[1] - p[1], q[0] - p[0]) * 180) / Math.PI;
    return Math.round(((ang % 180) + 180) % 180);
  };
  const dirs = new Set(grid.map(dir));
  check(
    "the grid lines run in three directions, 60° apart",
    dirs.size === 3 && [0, 60, 120].every((d) => dirs.has(d)),
    [...dirs]
  );
  // Every grid line ends on the triangle's edges: none reaches past it.
  const [L, R] = bottom[0][0] < bottom[1][0] ? bottom : [bottom[1], bottom[0]];
  const inside = (p: Pt) => {
    const cross = (u: Pt, v: Pt) =>
      (v[0] - u[0]) * (p[1] - u[1]) - (v[1] - u[1]) * (p[0] - u[0]);
    const s1 = cross(L, R);
    const s2 = cross(R, top);
    const s3 = cross(top, L);
    const eps = 1e-6 * 400;
    return (
      (s1 >= -eps && s2 >= -eps && s3 >= -eps) ||
      (s1 <= eps && s2 <= eps && s3 <= eps)
    );
  };
  check(
    "every grid line lies in the triangle",
    grid.every((ps) => ps.every(inside))
  );
  // Ticks continue their grid line: a tick is 4 px, in one of the grid's
  // three directions.
  const ticks = axisPaths.filter((ps) => {
    if (ps.length !== 2) return false;
    return (
      Math.abs(Math.hypot(ps[1][0] - ps[0][0], ps[1][1] - ps[0][1]) - 4) < 1e-6
    );
  });
  check("the axes have ticks", ticks.length >= 12, ticks.length);
  check(
    "every tick runs along a grid direction",
    ticks.every((ps) => dirs.has(dir(ps))),
    ticks.map(dir)
  );
  check(
    "every tick points out of the triangle",
    ticks.every((ps) => inside(ps[0]) && !inside(ps[1]))
  );
  const texts = textsOf(dl);
  check(
    "the axes are titled by their fields",
    ["a", "b", "c"].every((t) => texts.includes(t)),
    texts
  );
  const soil = await chart([{ clay: 20, sand: 30, silt: 50 }], {
    coord: Coord.ternary(),
    axes: true,
  })
    .flow(scatter({ dims: { a: "clay", b: "sand", c: "silt" } }))
    .mark(circle({ r: 2 }))
    .toDisplayList({ w: 400, h: 400 });
  const soilTexts = textsOf(soil);
  check(
    "every axis is titled by the field bound to its coordinate, c too",
    ["clay", "sand", "silt"].every((t) => soilTexts.includes(t)) &&
      !soilTexts.includes("c"),
    soilTexts
  );
  // Each title is at the middle of its side, turned to run along it and
  // readable: the left side climbs, the right side falls, the base is flat.
  const turn = (t: string) =>
    items(soil).find((it) => it.kind === "text" && it.text === t)?.rotate ?? 0;
  check(
    "a title runs along its side, never upside down",
    Math.abs(turn("clay") + 60) < 1e-6 &&
      Math.abs(turn("silt") - 60) < 1e-6 &&
      turn("sand") === 0,
    { clay: turn("clay"), silt: turn("silt"), sand: turn("sand") }
  );
}

async function polygonShares() {
  const dl = await chart(
    [
      {
        ring: [
          [100, 0, 0],
          [0, 100, 0],
          [0, 0, 100],
        ],
      },
    ],
    {
      coord: Coord.ternary(),
    }
  )
    .mark(polygon({ points: "ring", fill: "#ccc" }))
    .toDisplayList({ w: 300, h: 300 });
  const ring = items(dl).find((it) => it.kind === "path");
  const ps = ring ? pointsOf(ring.d) : [];
  check("a polygon in shares draws its three corners", ps.length >= 3, ps);
  const dl2 = await chart(
    [
      {
        ring: [
          [2, 0, 0],
          [0, 2, 0],
          [0, 0, 2],
        ],
      },
    ],
    {
      coord: Coord.ternary(),
    }
  )
    .mark(polygon({ points: "ring", fill: "#ccc" }))
    .toDisplayList({ w: 300, h: 300 });
  const ring2 = items(dl2).find((it) => it.kind === "path");
  check(
    "a polygon's vertices are divided by their sum, as a point's are",
    ring2?.d === ring?.d,
    [ring?.d, ring2?.d]
  );
}

// A display list as JSON with its node ids left out: they count the nodes
// built so far in the process.
const noIds = (dl: unknown) =>
  JSON.stringify(dl).replace(/"id":"node-\d+"/g, "");

async function roundTrip() {
  const rows = [{ a: 20, b: 30, c: 50 }];
  const c = chart(rows, { coord: Coord.ternary(), axes: true, grid: true })
    .flow(scatter({ dims: { a: "a", b: "b", c: "c" } }))
    .mark(circle({ r: 3 }));
  const doc = await c.toJSON();
  const coord = (doc.root as any).options?.coord;
  check(
    "the IR's coord is ternary",
    coord?.type === "ternary",
    JSON.stringify(doc.root).slice(0, 300)
  );
  const rebuilt = Serialize.rebuild("coord", "ternary", {});
  check(
    "rebuild gives Coord.ternary()",
    rebuilt.type === "ternary" && rebuilt.coordinates.length === 3
  );
  const direct = await c.toDisplayList({ w: 300, h: 300 });
  const back = await Serialize.buildIR(
    JSON.parse(JSON.stringify(doc))
  ).toDisplayList({ w: 300, h: 300 });
  check(
    "the IR renders as the chart does (node ids aside)",
    noIds(direct) === noIds(back)
  );
}

/** A coord that frames its own window, with a size of its own, nested in a
 *  layer beside a shape of that size: its box is its size, its drawing is
 *  centered in it, and it sits where the layer places its box, not at the
 *  bottom of the canvas. */
async function nestedInLayer() {
  const rows = [{ a: 1, b: 1, c: 1 }];
  const ternaryChart = () =>
    chart(rows, { coord: Coord.ternary(), w: 200, h: 200 })
      .flow(scatter({ dims: { a: "a", b: "b", c: "c" } }))
      .mark(circle({ r: 3, fill: "red" }));
  const centroid = async (root: any, w: number) => {
    const dl = await root.toDisplayList({ w, h: 200 });
    const dot = items(dl).find((it) => it.kind === "ellipse");
    return [dot?.cx, dot?.cy] as Pt;
  };
  // The triangle is 200 wide (the box, with no padding) and 200·√3/2
  // high; centered in the 200 box, its centroid sits a third of its height
  // above its bottom edge.
  const side = 200;
  const expected: Pt = [100, 100 + (side * H) / 2 - (side * H) / 3];
  const alone = await centroid(ternaryChart(), 200);
  check("alone: the drawing is centered in its box", near(alone, expected));
  const nested = await centroid(
    GoFish.layer([
      GoFish.rect({ w: 200, h: 200, fill: "none", stroke: "black" }),
      ternaryChart(),
    ]),
    200
  );
  check(
    "nested in a layer: drawn where it is drawn alone",
    near(nested, expected),
    nested
  );
}

/** A share is never below 0, the end each of the three axes declares. */
async function ends() {
  const draw = (rows: any[]) =>
    chart(rows, { coord: Coord.ternary(), w: 200, h: 200 })
      .flow(scatter({ dims: { a: "a", b: "b", c: "c" } }))
      .mark(circle({ r: 3 }))
      .toDisplayList({ w: 200, h: 200 })
      .then(
        () => undefined,
        (e: Error) => e.message
      );
  const e = await draw([
    { a: 1, b: 1, c: 1 },
    { a: 3, b: -1, c: 2 },
  ]);
  check(
    "a negative share throws, naming its column, value and axis",
    e ===
      `The column "b" has the value -1 on the b axis of a ternary space, ` +
        `which is outside the ends of the axis: its values are at least 0. ` +
        `The coordinates of a point there are parts of one whole.`,
    e
  );
  const zero = await draw([{ a: 0, b: 1, c: 2 }]);
  check("a share of 0 draws", zero === undefined, zero);
  const rounded = await draw([{ a: 0.9, b: 0.1, c: 1 - 0.9 - 0.1 }]);
  check("a share 0 but for rounding draws", rounded === undefined, rounded);
}

/** A size on a share's axis is drawn from 0, so it is not below 0 either. */
async function sizes() {
  const { rect, ribbon, spread, stack, layer, Curve } = GoFish as any;
  const errorOf = (c: any): Promise<string | undefined> =>
    c.toDisplayList({ w: 200, h: 200 }).then(
      () => undefined,
      (e: Error) => e.message
    );
  const start = (rows: any[]) =>
    chart(rows, { coord: Coord.ternary(), axes: false });
  const bars = (rows: any[], mark: any) =>
    start(rows)
      .flow(spread({ by: "k", dir: "x", spacing: 0 }))
      .mark(mark);
  const curve = (values: number[], mark: any) =>
    start(values.map((v, t) => ({ t, v }))).mark(ribbon(mark));
  const smooth = { x: "t", h: "v", curve: Curve.smooth() };
  const rows = [
    { k: "A", v: 20, low: 5 },
    { k: "B", v: -10, low: -12 },
    { k: "C", v: 15, low: 4 },
  ];
  const up = rows.map((d) => ({ ...d, v: Math.abs(d.v) }));
  const message =
    `The column "v" has the value -10 on the b axis of a ternary space, ` +
    `which is outside the ends of the axis: its values are at least 0. ` +
    `A size is drawn from 0, and the axis has nothing past its ends: ` +
    `place a mark at the value instead of sizing it, or draw the chart on ` +
    `a straight axis.`;
  const refused: Record<string, any> = {
    "a negative size": bars(rows, rect({ h: "v" })),
    "a negative size in a layer": bars(rows, layer({}, [rect({ h: "v" })])),
    // 5 and then -10: the second part ends below 0.
    "a stack that ends below 0": start([{ k: "A", v: 5 }, rows[1]])
      .flow(stack({ by: "k", dir: "y" }))
      .mark(rect({ h: "v" })),
    "a row of a ribbon below 0": curve([5, -10, 8], smooth),
  };
  for (const [name, c] of Object.entries(refused)) {
    const e = await errorOf(c);
    check(`${name} throws`, e === message, e);
  }
  // Neither a large value beside it nor its own size excuses one below 0.
  for (const [v, beside] of [
    [-500, 1e15],
    [-1e-19, 0],
    [-Infinity, 0],
  ]) {
    const e = await errorOf(
      bars(
        [
          { k: "A", v: beside },
          { k: "B", v },
        ],
        rect({ h: "v" })
      )
    );
    check(
      `${v} beside ${beside} throws`,
      e?.includes(`has the value ${v} on the b axis`) === true,
      e
    );
  }
  const drawn: Record<string, any> = {
    "a size from 0 up": bars(up, rect({ h: "v" })),
    "a negative position": bars(rows, rect({ cy: "v", h: 4 })),
    "a bar between two values": bars(rows, rect({ y: "low", y2: "v" })),
    // It reaches below the 0 of the stack, but no part of it is below 0.
    "a stack centered on its middle": start(up)
      .flow(
        spread({ by: "low", dir: "x", spacing: 0, alignment: "middle" }),
        stack({ by: "k", dir: "y" })
      )
      .mark(rect({ h: "v" })),
    // Its rows are above 0, though the curve swings below it between them.
    "a smooth ribbon whose curve overshoots": curve(
      [0, 40, 0, 0, 40, 0],
      smooth
    ),
    "a size below 0 by rounding": bars(
      [...up, { k: "D", v: 1 - 0.9 - 0.1 }],
      rect({ h: "v" })
    ),
  };
  for (const [name, c] of Object.entries(drawn)) {
    const e = await errorOf(c);
    check(`${name} draws`, e === undefined, e);
  }
}

async function main() {
  console.log("\n# Coord.ternary()");
  map();
  await nestedInLayer();
  await normalization();
  await ends();
  await sizes();
  await guides();
  await polygonShares();
  await roundTrip();
  report();
}

main();
