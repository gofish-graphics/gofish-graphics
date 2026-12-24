/**
 * Axes and grid lines under a coordinate transform (`axes/coordGuides.tsx`):
 * one rule for every coord. A grid line is a line of constant coordinate
 * drawn through the coord, an axis is the one on an edge of its box, its
 * ticks are short straight segments, and its labels sit past them.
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

const {
  chart,
  layer,
  scatter,
  spread,
  circle,
  rect,
  polygon,
  percent,
  typed,
  Coord,
  Domain,
  Trait,
  Unit,
} = GoFish as any;
import { linear } from "../ast/coordinateTransforms/linear";

const points = [
  [0.5, 12],
  [3.1, 48],
  [6.7, 78],
  [11.2, 94],
].map(([x, y]) => ({ x, y }));

/** The guide paths of a display list: unfilled gray strokes (axis lines
 *  and ticks "gray", grid lines "#e3e3e3"). */
const guidePaths = (dl: any, stroke: string): Pt[][] =>
  items(dl)
    .filter(
      (it) =>
        it.kind === "path" &&
        it.style?.fill === "none" &&
        it.style?.stroke === stroke
    )
    .map((it) => pointsOf(it.d));

/** The center and radius of a path whose points lie on one circle, or
 *  undefined when they do not. */
const circleOf = (ps: Pt[]): { c: Pt; r: number } | undefined => {
  if (ps.length < 8) return undefined;
  const xs = ps.map((p) => p[0]);
  const ys = ps.map((p) => p[1]);
  const c: Pt = [
    (Math.min(...xs) + Math.max(...xs)) / 2,
    (Math.min(...ys) + Math.max(...ys)) / 2,
  ];
  const rs = ps.map((p) => Math.hypot(p[0] - c[0], p[1] - c[1]));
  const r = rs.reduce((a, b) => a + b, 0) / rs.length;
  return rs.every((x) => Math.abs(x - r) < 0.5) ? { c, r } : undefined;
};

/** The ticks around a loop are its column's own numbers: a loop cut at -180
 *  labels -150, not 210. */
async function cyclicTicks() {
  const labels = async (min: number) =>
    textsOf(
      await chart(
        typed(
          [-100, 10, 100].map((from) => ({ from, y: 1 })),
          {
            values: {
              from: Unit("°", {
                domain: Domain.continuous({ min, max: min + 360 }),
                traits: [Trait.cyclic()],
              }),
            },
          }
        ),
        { coord: Coord.clock(), axes: { x: true } }
      )
        .flow(scatter({ x: "from", y: "y" }))
        .mark(circle({ r: 3 }))
        .toDisplayList({ w: 300, h: 300 })
    )
      .map(Number)
      .filter((n) => !Number.isNaN(n));
  const south = await labels(-180);
  const north = await labels(0);
  check(
    "cyclic: a loop from -180 to 180 is labeled from -180 up to 180",
    south.length > 4 && Math.min(...south) < 0 && Math.max(...south) < 180,
    south
  );
  check(
    "cyclic: a loop from 0 to 360 is labeled from 0 up to 360",
    north.length > 4 && Math.min(...north) === 0 && Math.max(...north) < 360,
    north
  );
  // The labels start where the axis is drawn from.
  const labelsOver = async (
    values: number[],
    options: { domain: any; traits?: any[] },
    stated?: any
  ) =>
    textsOf(
      await chart(
        typed(
          values.map((v) => ({ v, y: 1 })),
          { values: { v: Unit("u", options) } }
        ),
        {
          coord: Coord.clock(),
          axes: { x: true },
          ...(stated === undefined ? {} : { scales: { u: { domain: stated } } }),
        }
      )
        .flow(scatter({ x: "v", y: "y" }))
        .mark(circle({ r: 3 }))
        .toDisplayList({ w: 300, h: 300 })
    )
      .map(Number)
      // The 1 is the radius's.
      .filter((n) => !Number.isNaN(n) && n !== 1);
  const loop = (min: number) => ({
    domain: Domain.continuous({ min, max: min + 360 }),
    traits: [Trait.cyclic()],
  });
  const near = [40, 50, 57];
  const cases: [string, Promise<number[]>, number, number][] = [
    [
      "one declared end",
      labelsOver(near, { domain: Domain.continuous({ min: 0 }) }),
      40,
      57,
    ],
    [
      "two declared ends",
      labelsOver(near, { domain: Domain.continuous({ min: 0, max: 100 }) }),
      0,
      100,
    ],
    [
      "a stated domain",
      labelsOver(
        near,
        { domain: Domain.continuous({ min: 0, max: 100 }) },
        [40, 60]
      ),
      40,
      60,
    ],
    [
      "a loop with a stated domain",
      labelsOver([100, 120, 170], loop(0), [90, 180]),
      90,
      180,
    ],
    [
      "a loop from -180 with a stated domain",
      labelsOver([100, 120, 170], loop(-180), [90, 180]),
      90,
      180,
    ],
    [
      "a loop over what the marks occupy",
      labelsOver([100, 120, 170], loop(0), Domain.extent()),
      100,
      170,
    ],
  ];
  for (const [name, of, lo, hi] of cases) {
    const at = await of;
    const step = at[1] - at[0];
    check(
      `cyclic: ${name}: labeled from ${lo} up to ${hi}`,
      at.length > 4 && at[0] - lo < step && at[0] >= lo && at.at(-1)! < hi &&
        hi - at.at(-1)! <= 2 * step,
      at
    );
  }
}

async function clock() {
  const dl = await chart(points, { coord: Coord.clock(), axes: true })
    .flow(scatter({ x: "x", y: "y" }))
    .mark(circle({ r: 3 }))
    .toDisplayList({ w: 300, h: 300 });
  const axisPaths = guidePaths(dl, "gray");
  const ring = axisPaths.map(circleOf).find((c) => c !== undefined);
  check("clock: the angle axis is a full circle", ring !== undefined);
  if (ring === undefined) return;
  // The radius axis is the spoke at 12 o'clock: a vertical segment from the
  // center up to the ring.
  const spoke = axisPaths.find(
    (ps) =>
      ps.length >= 2 &&
      ps.every((p) => Math.abs(p[0] - ring.c[0]) < 0.5) &&
      Math.min(...ps.map((p) => p[1])) < ring.c[1] - ring.r + 0.5
  );
  check("clock: the radius axis runs up the 12 o'clock spoke", !!spoke);
  // Every dot lies inside the ring: the ring is the edge of the box.
  const dots = items(dl).filter((it) => it.kind === "ellipse");
  const far = Math.max(
    ...dots.map((d) => Math.hypot(d.cx - ring.c[0], d.cy - ring.c[1]))
  );
  check("clock: the dots lie inside the angle axis", far <= ring.r + 0.5, {
    far,
    ring: ring.r,
  });
  // Ticks are straight segments 4 px long: on the ring they point out from
  // the center, on the spoke they point left (the way the angle runs back).
  const ticks = axisPaths.filter((ps) => {
    if (ps.length !== 2) return false;
    const l = Math.hypot(ps[1][0] - ps[0][0], ps[1][1] - ps[0][1]);
    return Math.abs(l - 4) < 1e-6;
  });
  const out = ticks.filter((ps) => {
    const r0 = Math.hypot(ps[0][0] - ring.c[0], ps[0][1] - ring.c[1]);
    const r1 = Math.hypot(ps[1][0] - ring.c[0], ps[1][1] - ring.c[1]);
    return Math.abs(r0 - ring.r) < 0.5 && Math.abs(r1 - ring.r - 4) < 0.05;
  });
  const left = ticks.filter(
    (ps) =>
      Math.abs(ps[0][0] - ring.c[0]) < 0.5 &&
      Math.abs(ps[1][0] - (ring.c[0] - 4)) < 0.01 &&
      Math.abs(ps[0][1] - ps[1][1]) < 0.01
  );
  check("clock: the angle ticks point out of the ring", out.length >= 4, out);
  check("clock: the radius ticks point left of the spoke", left.length >= 2);
  // No radius tick lies along the ring (its last value is the ring's).
  check(
    "clock: every tick is on one axis or the other",
    out.length + left.length === ticks.length,
    { ticks: ticks.length, out: out.length, left: left.length }
  );
  // A tick of the angle that cycles is drawn once: no two ticks share a
  // point.
  const keys = out.map((ps) => ps[0].map((v) => v.toFixed(1)).join(","));
  check(
    "clock: no angle tick is drawn twice",
    new Set(keys).size === keys.length
  );
  // A tick is drawn straight on the page, though the angle's line through
  // its point bends round the center, so its label goes on straight along
  // it: square to the spoke, its right side 3 px past the tick's end. The
  // fallback measure without a DOM is about 0.6 em a character, its
  // baseline about 0.3 em below the middle of its line.
  for (const [a, b] of left) {
    const label = items(dl).find(
      (it) =>
        it.kind === "text" && Math.abs(it.y - 0.3 * it.fontSize - a[1]) < 0.05
    );
    const right =
      label === undefined
        ? undefined
        : label.x + String(label.text).length * 0.6 * label.fontSize;
    check(
      `clock: the radius label at height ${a[1].toFixed(1)} is 3 px past its tick`,
      right !== undefined && Math.abs(right - (b[0] - 3)) < 0.01,
      { right, tickEnd: b[0] }
    );
  }
  const texts = textsOf(dl);
  check("clock: the radius axis has its title", texts.includes("y"), texts);
  // The title sits at the middle of the spoke, left of its tick labels, and
  // runs along the spoke, reading upward.
  const title = items(dl).find((it) => it.kind === "text" && it.text === "y");
  const radiusLabels = items(dl).filter(
    (it) =>
      it.kind === "text" &&
      /^\d+$/.test(String(it.text)) &&
      it.x! < ring.c[0] &&
      it.x! > ring.c[0] - 30 &&
      it.y! < ring.c[1]
  );
  check(
    "clock: the radius title is turned to read up the spoke",
    title?.rotate === -90,
    title?.rotate
  );
  check(
    "clock: the radius title is left of the radius tick labels",
    radiusLabels.length > 0 && radiusLabels.every((it) => title!.x! < it.x!),
    { title: title?.x, labels: radiusLabels.map((it) => it.x) }
  );
}

async function polarAt() {
  // polar(): angle 0 at 3 o'clock. The radius axis on the spoke at data 3
  // (90° counter-clockwise from the start, so 12 o'clock is not it), and
  // the angle axis at radius 48.
  const dl = await chart(points, {
    coord: Coord.polar(),
    axes: { theta: { at: 48 }, r: { at: 0, title: false } },
  })
    .flow(scatter({ x: "x", y: "y" }))
    .mark(circle({ r: 3 }))
    .toDisplayList({ w: 300, h: 300 });
  const axisPaths = guidePaths(dl, "gray");
  const ring = axisPaths.map(circleOf).find((c) => c !== undefined);
  check("polar at: the angle axis is a circle", ring !== undefined);
  const dot = items(dl)
    .filter((it) => it.kind === "ellipse")
    .find((_, i) => i === 1);
  if (ring && dot)
    check(
      "polar at: the angle axis passes through the dot at 48",
      Math.abs(Math.hypot(dot.cx - ring.c[0], dot.cy - ring.c[1]) - ring.r) <
        0.5
    );
  check(
    "polar at: title false drops the radius title",
    !textsOf(dl).includes("y")
  );
}

async function wavy() {
  const dl = await chart(points, {
    coord: Coord.wavy(),
    axes: true,
    grid: true,
  })
    .flow(scatter({ x: "x", y: "y" }))
    .mark(circle({ r: 3 }))
    .toDisplayList({ w: 300, h: 300 });
  const axes = guidePaths(dl, "gray").filter((ps) => ps.length > 2);
  const grid = guidePaths(dl, "#e3e3e3");
  check("wavy: two axis lines, resampled", axes.length === 2, axes.length);
  check("wavy: grid lines on both coordinates", grid.length >= 4, grid.length);
  // A line of constant y bends under wavy: it is not straight.
  const bent = axes.some((ps) => {
    const ys = ps.map((p) => p[1]);
    const xs = ps.map((p) => p[0]);
    return (
      Math.max(...ys) - Math.min(...ys) > 1 &&
      Math.max(...xs) - Math.min(...xs) > 1
    );
  });
  check("wavy: an axis line bends with the coord", bent);
  check("wavy: tick labels are drawn", textsOf(dl).length >= 4);
}

async function geo() {
  // A fitted space: its coordinates are its data units (degrees).
  const world = [
    {
      ring: [
        [-120, -30],
        [-60, -30],
        [-60, 40],
        [-120, 40],
      ],
    },
  ];
  const dl = await chart(world, {
    coord: Coord.geo("equalEarth", { lon: [-130, -50], lat: [-40, 50] }),
    axes: true,
    grid: true,
  })
    .mark(polygon({ points: "ring", fill: "#eee" }))
    .toDisplayList({ w: 300, h: 300 });
  const grid = guidePaths(dl, "#e3e3e3");
  const texts = textsOf(dl);
  check("geo: grid lines are drawn", grid.length >= 4, grid.length);
  // 80 degrees of longitude go by 15 (degree steps), not by 20.
  check("geo: longitudes are labeled", texts.includes("-105"), texts);
  check("geo: latitudes are labeled", texts.includes("20"), texts);
}

async function bars() {
  // An ordinal angle: one label per band, at its center, and no ticks.
  const data = ["A", "B", "C"].map((k, i) => ({ k, v: [3, 5, 4][i] }));
  const dl = await chart(data, {
    coord: Coord.clock(),
    axes: { r: false },
  })
    .flow(spread({ by: "k", dir: "x", spacing: 0 }))
    .mark(rect({ w: (2 * Math.PI) / 3, emX: true, h: "v" }))
    .toDisplayList({ w: 300, h: 300 });
  const texts = textsOf(dl);
  check(
    "clock bars: a label per band",
    ["A", "B", "C"].every((k) => texts.includes(k)),
    texts
  );
  const ticks = guidePaths(dl, "gray").filter((ps) => ps.length === 2);
  check("clock bars: an ordinal axis has no ticks", ticks.length === 0, ticks);
  // A space that does not frame its own window draws every mark, so every
  // key of its ordinal axes is labeled: rings on a clock, bands on wavy.
  const keys = ["A", "B", "C", "D", "E"];
  const rows = keys.map((k, i) => ({ k, v: 1 + i }));
  const rings = textsOf(
    await chart(rows, { coord: Coord.clock(), axes: true })
      .flow(spread({ by: "k", dir: "y" }))
      .mark(rect({ w: "v", h: 10 }))
      .toDisplayList({ w: 300, h: 300 })
  );
  check(
    "clock rings: a label per ring",
    keys.every((k) => rings.includes(k)),
    rings
  );
  const bands = textsOf(
    await chart(rows, { coord: Coord.wavy(), axes: true })
      .flow(spread({ by: "k", dir: "x" }))
      .mark(rect({ h: "v" }))
      .toDisplayList({ w: 300, h: 300 })
  );
  check(
    "wavy bands: a label per band",
    keys.every((k) => bands.includes(k)),
    bands
  );
}

async function rejects(name: string, f: () => Promise<unknown>, says: string) {
  let message = "";
  try {
    await f();
  } catch (e) {
    message = String((e as Error).message);
  }
  check(name, message.includes(says), message);
}

async function errors() {
  const cartesian = (opts: object) =>
    chart(points, opts)
      .flow(scatter({ x: "x", y: "y" }))
      .mark(circle({ r: 3 }))
      .toDisplayList({ w: 300, h: 300 });
  await rejects(
    "a chart with no coord rejects grid",
    () => cartesian({ grid: true }),
    "grid lines are drawn under a coord only"
  );
  await rejects(
    "a chart with no coord rejects a coordinate name",
    () => cartesian({ axes: { theta: true } }),
    'does not declare the axis name "theta"'
  );
  await rejects(
    "a chart with no coord rejects at",
    () => cartesian({ axes: { x: { at: "end" } } }),
    "takes side"
  );
  await rejects(
    "a coord rejects a name that is not one of its coordinates",
    () => cartesian({ coord: Coord.clock(), axes: { lon: true } }),
    'does not declare the axis name "lon"'
  );
  await rejects(
    "a coord rejects one coordinate named twice",
    () => cartesian({ coord: Coord.clock(), axes: { theta: true, x: true } }),
    "name the same coordinate"
  );
  await rejects(
    "a coord rejects a Cartesian axis option",
    () => cartesian({ coord: Coord.clock(), axes: { r: { side: "end" } } }),
    "axes.r.side is not supported"
  );
  await rejects(
    "an operator's axes that asks for an axis inside a coord is an error",
    () =>
      chart(points, { coord: Coord.clock(), axes: true })
        .flow(scatter({ x: "x", y: "y", axes: true }))
        .mark(circle({ r: 3 }))
        .toDisplayList({ w: 300, h: 300 }),
    "cannot draw an axis inside a coordinate transform"
  );
  await rejects(
    "one axis asked for is enough to be an error",
    () =>
      chart(points, { coord: Coord.clock(), axes: true })
        .flow(scatter({ x: "x", y: "y", axes: { x: false, y: true } }))
        .mark(circle({ r: 3 }))
        .toDisplayList({ w: 300, h: 300 }),
    "cannot draw an axis inside a coordinate transform"
  );
}

/** An operator's `axes` that only turns axes off asks for nothing: it is
 *  accepted inside any coord, and draws what the coord draws without it. */
async function operatorAxesOff() {
  const render = (axes: unknown) =>
    chart(points, { coord: Coord.clock(), axes: { theta: false } })
      .flow(
        scatter({ x: "x", y: "y", ...(axes === undefined ? {} : { axes }) })
      )
      .mark(circle({ r: 3 }))
      .toDisplayList({ w: 300, h: 300 })
      // Node ids count up across renders; the drawing is the rest.
      .then((dl: unknown) =>
        JSON.stringify(dl).replace(/"node-\d+"/g, '"node"')
      );
  const plain = await render(undefined);
  for (const axes of [false, { x: false }, { x: false, y: false }])
    check(
      `operator axes ${JSON.stringify(axes)} inside a clock draws the same`,
      (await render(axes)) === plain
    );
  // Under the identity coord a layer gives to make a frame (as the
  // gapminder sparklines do), too.
  let threw = false;
  try {
    await layer({ w: 200, h: 60, coord: linear(), padding: 0 }, [
      chart(points, { axes: false })
        .flow(scatter({ x: "x", y: "y", axes: false }))
        .mark(circle({ r: 3 })),
    ]).toDisplayList({ w: 200, h: 60 });
  } catch (e) {
    threw = true;
    console.error(e);
  }
  check("operator axes: false inside a linear coord is accepted", !threw);
}

async function cartesianUnchanged() {
  // A chart with no coord draws no coord guides: its axes are the
  // elaborated ones, with no grid lines.
  const dl = await chart(points)
    .flow(scatter({ x: "x", y: "y" }))
    .mark(circle({ r: 3 }))
    .toDisplayList({ w: 300, h: 300 });
  check("cartesian: no grid lines", guidePaths(dl, "#e3e3e3").length === 0);
}

async function oneValue() {
  // A continuous axis over one value has a scope with no scale: it ticks
  // the value, as a Cartesian axis over one value does.
  const dl = await chart([{ x: 3, y: 5 }], {
    coord: Coord.clock(),
    axes: true,
  })
    .flow(scatter({ x: "x", y: "y" }))
    .mark(circle({ r: 3 }))
    .toDisplayList({ w: 300, h: 300 });
  const texts = textsOf(dl);
  check(
    "one value: each axis ticks its value",
    texts.includes("5") && texts.includes("3"),
    JSON.stringify(texts)
  );
}

/** A chart nested in a coord that says its own `axes` draws that axis
 *  along its own box, ticked from its own data 0; its keys resolve like
 *  dims (the coord's names, or the generic x/y). */
async function nestedAxes() {
  const sectors = [
    { k: "a", n: 40 },
    { k: "b", n: 20 },
  ];
  const cells = [
    { k: "a", s: 10 },
    { k: "a", s: 30 },
    { k: "b", s: 20 },
  ];
  const render = (axes: unknown) =>
    chart(sectors, {
      coord: Coord.clock({ innerRadius: percent(50) }),
      axes: false,
    })
      .flow(spread({ by: "k", dir: "theta", spacing: 0.05 }))
      .mark((d: any[]) =>
        chart(
          cells.filter((c) => c.k === d[0].k),
          { axes }
        )
          .flow(GoFish.stack({ by: "s", dir: "theta" }))
          .mark(rect({ w: "s", h: 10 }))
      )
      .toDisplayList({ w: 300, h: 300 });
  const none = textsOf(await render(undefined));
  check("nested: no axes said, no labels", none.length === 0, none);
  const theta = textsOf(await render({ theta: { at: "end" } }));
  // Each sector ticks from its own 0: sector a runs to 40, b to 20.
  check(
    "nested: each sector's theta axis starts at 0",
    theta.filter((t: string) => t === "0").length === 2,
    theta
  );
  check(
    "nested: sector a ticks past b's length",
    theta.includes("40") || theta.includes("30"),
    theta
  );
  const generic = textsOf(await render({ x: { at: "end" } }));
  check(
    "nested: x names the coord's first coordinate",
    JSON.stringify(generic) === JSON.stringify(theta),
    generic
  );
  await rejects(
    "nested: a name not of the coord is an error",
    () => render({ lon: true }),
    'does not declare the axis name "lon"'
  );
  // A nested chart over one value on r has a frame of σ 0 there: its axis
  // ticks that value, as a coord's own axis over one value does.
  const one = textsOf(
    await chart(sectors, {
      coord: Coord.clock({ innerRadius: percent(50) }),
      axes: false,
    })
      .flow(spread({ by: "k", dir: "theta", spacing: GoFish.fr(1) }))
      .mark((d: any[]) =>
        chart(
          cells
            .filter((c) => c.k === d[0].k)
            .slice(0, 1)
            .map((c) => ({ ...c, t: 4 })),
          { axes: { r: true, theta: false } }
        )
          .flow(scatter({ x: "s", y: "t" }))
          .mark(circle({ r: 3 }))
      )
      .toDisplayList({ w: 300, h: 300 })
  );
  check(
    "nested: an axis over one value ticks it",
    one.filter((t: string) => t === "4").length === 2,
    one
  );
  // A nested chart's ordinal ticks read the keys of its content, not the
  // key its parent gave the chart: sector "2" ticks its own band "2", not
  // its window's middle, where the label would overlap band "2"'s and one
  // of them be dropped. So every sector draws all three labels.
  const keyed = await chart(
    ["1", "2", "3"].map((k) => ({ k })),
    { coord: Coord.clock({ innerRadius: percent(30) }), axes: false }
  )
    .flow(spread({ by: "k", dir: "theta", spacing: 0.05 }))
    .mark(() =>
      chart(
        ["1", "2", "3"].map((c) => ({ c })),
        { axes: { r: true, theta: false } }
      )
        .flow(spread({ by: "c", dir: "r", spacing: 0 }))
        .mark(rect({ h: 20 }))
    )
    .toDisplayList({ w: 300, h: 300 });
  const labels = textsOf(keyed);
  check(
    "nested: each sector ticks its own keys, not the key it was given",
    ["1", "2", "3"].every(
      (t) => labels.filter((l: string) => l === t).length === 3
    ),
    labels
  );
}

await clock();
await nestedAxes();
await oneValue();
await cyclicTicks();
await polarAt();
await wavy();
await geo();
await bars();
await errors();
await operatorAxesOff();
await cartesianUnchanged();
report();
