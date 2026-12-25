/**
 * Measures what each coordinate transform keeps, from the library's own
 * transforms: how long the same data length is drawn at different places, how
 * large the same data box is, and whether an axis's two ends meet.
 *
 *   cd packages/gofish-graphics && npx tsx ../../proposals/type-rules/coords.ts
 */
import {
  chart,
  rect,
  scatter,
  spread,
  circle,
  line,
  polygon,
  Coord,
} from "../../packages/gofish-graphics/src/lib";

type P = [number, number];
type T = (p: P) => P;
const N = 9,
  SUB = 40;

/** Length of the image of a step `w` along `axis` from `p`. */
const drawn = (t: T, p: P, axis: 0 | 1, w: number) => {
  let len = 0,
    a = t(p);
  for (let k = 1; k <= SUB; k++) {
    const q: P = [...p];
    q[axis] += (w * k) / SUB;
    const b = t(q);
    len += Math.hypot(b[0] - a[0], b[1] - a[1]);
    a = b;
  }
  return len;
};
/** Area of the image of a small box at `p`. */
const area = (t: T, p: P, w: P) => {
  const pts: P[] = [];
  for (let k = 0; k < SUB; k++) pts.push([p[0] + (w[0] * k) / SUB, p[1]]);
  for (let k = 0; k < SUB; k++)
    pts.push([p[0] + w[0], p[1] + (w[1] * k) / SUB]);
  for (let k = 0; k < SUB; k++)
    pts.push([p[0] + w[0] * (1 - k / SUB), p[1] + w[1]]);
  for (let k = 0; k < SUB; k++) pts.push([p[0], p[1] + w[1] * (1 - k / SUB)]);
  const q = pts.map(t);
  return Math.abs(
    q.reduce((s, a, i) => {
      const b = q[(i + 1) % q.length];
      return s + a[0] * b[1] - b[0] * a[1];
    }, 0) / 2
  );
};
const spreadOf = (xs: number[]) =>
  Math.max(...xs) / Math.max(1e-12, Math.min(...xs));

/** `dataArea` is how much area a data box at `p` stands for: 1 on a plane, the
 *  cosine of the latitude for degrees on a globe. */
export function audit(
  name: string,
  t: T,
  lo: P,
  budget: P,
  dataArea: (p: P) => number = () => 1
) {
  const w: P = [budget[0] / 20, budget[1] / 20];
  const at = (k: number, a: 0 | 1) =>
    lo[a] + (budget[a] - w[a]) * ((k + 0.5) / N);
  const ks = [...Array(N).keys()];
  const res: any = { name };
  for (const a of [0, 1] as const) {
    const o = (1 - a) as 0 | 1;
    const p = (i: number, j: number): P =>
      a === 0 ? [at(i, 0), at(j, 1)] : [at(j, 0), at(i, 1)];
    // same step, moved along its own axis (worst case over the other axis)
    res[`${"xy"[a]}Along`] = Math.max(
      ...ks.map((j) => spreadOf(ks.map((i) => drawn(t, p(i, j), a, w[a]))))
    );
    // same step, at other places on the other axis
    res[`${"xy"[a]}Across`] = Math.max(
      ...ks.map((i) => spreadOf(ks.map((j) => drawn(t, p(i, j), a, w[a]))))
    );
    res[`${"xy"[a]}Closes`] = ks.every((j) => {
      const s: P = a === 0 ? [lo[0], at(j, 1)] : [at(j, 0), lo[1]];
      const e: P = [...s];
      e[a] = lo[a] + budget[a];
      const A = t(s),
        B = t(e);
      return (
        Math.hypot(A[0] - B[0], A[1] - B[1]) < 1e-6 * drawn(t, s, a, budget[a])
      );
    });
  }
  res.area = spreadOf(
    ks.flatMap((i) =>
      ks.map(
        (j) =>
          area(t, [at(i, 0), at(j, 1)], w) /
          dataArea([at(i, 0) + w[0] / 2, at(j, 1) + w[1] / 2])
      )
    )
  );
  return res;
}

const rows = [
  { i: 0, x: 0, y: 0 },
  { i: 1, x: 50, y: 30 },
  { i: 2, x: 100, y: 60 },
];
/** The transform a coord builds when it lays a chart out. */
const fitted = async (
  coord: any,
  data = rows,
  as: "dots" | "bars" = "dots"
) => {
  let got: any;
  const fit = coord.fit;
  const spied = { ...coord, fit: (args: any) => (got = fit.call(coord, args)) };
  const c = chart(data, { coord: spied, axes: false } as any);
  await (
    as === "dots"
      ? c.flow(scatter({ by: "i", x: "x", y: "y" })).mark(circle({ r: 2 }))
      : c.flow(spread({ by: "i", dir: "y", spacing: 0 })).mark(rect({ w: "x" }))
  ).toDisplayList({ w: 400, h: 400 });
  return got;
};

const out: any[] = [];
const push = (r: any) => out.push(r);
push(audit("none (straight axes)", (p) => p, [0, 0], [100, 100]));
for (const [n, c] of [
  ["Coord.polar()", Coord.polar()],
  ["Coord.wavy()", (Coord as any).wavy()],
] as any[]) {
  const d = c.domain;
  push(
    audit(
      n,
      c.transform,
      [0, n.includes("polar") ? 0 : 0],
      [d[0].size, d[1].size]
    )
  );
}
const tryFit = async (
  n: string,
  make: () => any,
  data?: any,
  as?: "dots" | "bars",
  dataArea?: (p: P) => number,
  lo: P = [0, 0]
) => {
  try {
    const c = make();
    const g = await fitted(c, data, as);
    if (!g) return console.log(n, "no fit called");
    push(audit(n, g.transform, lo, g.budget, dataArea));
  } catch (e: any) {
    console.log(n, "ERR", e.message?.slice(0, 200));
  }
};
const world = [
  { i: 0, x: -120, y: -50 },
  { i: 1, x: 0, y: 0 },
  { i: 2, x: 120, y: 60 },
];
// The budget starts at the window's low corner.
const GEO_LAT0 = -50;
for (const p of ["equalEarth", "mercator"] as const)
  await tryFit(
    `Coord.geo("${p}")`,
    () => Coord.geo(p, { lon: [-120, 120], lat: [-50, 60] }),
    world,
    "dots",
    ([, lat]) => Math.cos(((lat + GEO_LAT0) * Math.PI) / 180)
  );
const wave = chart(
  Array.from({ length: 201 }, (_, i) => ({
    x: (8 * i) / 200,
    y: Math.sin((Math.PI * i) / 100),
  })),
  { axes: false } as any
)
  .flow(scatter({ x: "x", y: "y" }))
  .mark(line());
await tryFit(
  "Coord.along(wave), positions on x",
  () => Coord.along(wave, { width: 50 }),
  rows
);
await tryFit(
  "Coord.along(wave), lengths on x",
  () => Coord.along(wave, { width: 50 }),
  rows,
  "bars"
);
await tryFit("Coord.spiral()", () => Coord.spiral({ period: 30 }), rows);
const vase = (w = 200, h = 300) =>
  polygon({
    points: [
      [60, 0],
      [140, 0],
      [200, 300],
      [0, 300],
    ] as any,
    fill: "white",
  } as any);
await tryFit("Coord.envelope(vase)", () => Coord.envelope(vase()), rows);
await tryFit(
  'Coord.envelope(vase, { y: "area" })',
  () => Coord.envelope(vase(), { y: "area" }),
  rows
);
{
  // a triangle: audit only the half of the box that is inside it
  const g = (Coord.ternary() as any).fit({ size: [400, 400], padding: 0 });
  push(audit("Coord.ternary() (one corner)", g.transform, [0, 0], [50, 50]));
}
push(
  audit(
    "log x (not in GoFish)",
    ([x, y]) => [Math.log10(1 + x) * 50, y],
    [0, 0],
    [99, 100]
  )
);
for (const r of out)
  console.log(
    JSON.stringify(r, (_, v) => (typeof v === "number" ? +v.toFixed(2) : v))
  );
