// Wraps inside wraps under one cost, against a listing of every way to break that shares no code with the solver: `node nested-check.mjs`
import { chart } from "./costs.mjs";
import { box, br, leaf, places, solve, times, wrap } from "./solver.mjs";
const cost = chart({ worth: (s) => times(-1, s) });
let seed = 11;
const rnd = (n) => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) % n;
};
// a tree is a word, or a wrapping row of trees. `block`: an inner wrap is one block, as in the syntax. Otherwise it reads on
const make = (t, block, root = true) => {
  if (typeof t === "string") return leaf(t.length, 1, t);
  const w = wrap(
    t.map((x) => make(x, block, false)),
    leaf(1),
    br({ cost: [0, 0, 1] })
  );
  return block && !root ? box(w) : w;
};
// every layout of a tree of blocks: [width, new rows]
const every = (t) => {
  if (typeof t === "string") return [[t.length, 0]];
  // [widest finished row, open row, new rows]
  let all = every(t[0]).map(([w, n]) => [0, w, n]);
  for (const x of t.slice(1)) {
    const xs = every(x),
      seen = new Map();
    for (const [m, r, n] of all)
      for (const [w, k] of xs)
        for (const q of [
          [m, r + 1 + w, n + k],
          [Math.max(m, r), w, n + k + 1],
        ])
          seen.set(q.join(), q);
    all = [...seen.values()];
  }
  return all.map(([m, r, n]) => [Math.max(m, r), n]);
};
const gen = (d) =>
  !d || !rnd(3)
    ? "x".repeat(1 + rnd(6))
    : Array.from({ length: 2 + rnd(3) }, () => gen(d - 1));
const flat = (t) => (typeof t === "string" ? [t] : t.flatMap(flat));
const r = {
  fit: 0,
  best: 0,

  insideFirstWorse: 0,
  flow: 0,
  sameAsFlat: 0,
};
// settling each inner wrap by itself, at the full width, before the outer one
const alone = (t, W) => {
  if (typeof t === "string") return [[t.length, 0]];
  let all = alone(t[0], W).map(([w, n]) => [0, w, n]);
  for (const x of t.slice(1)) {
    const [[w, k]] = alone(x, W);
    all = all.flatMap(([m, r, n]) => [
      [m, r + 1 + w, n + k],
      [Math.max(m, r), w, n + k + 1],
    ]);
  }
  return [
    all
      .map(([m, r, n]) => [Math.max(m, r), n])
      .sort(
        (a, b) => Math.max(0, a[0] - W) - Math.max(0, b[0] - W) || a[1] - b[1]
      )[0],
  ];
};
for (let i = 0; i < 2000; i++) {
  const t = [gen(2), gen(2), gen(1)],
    W = 6 + rnd(30);
  const fits = every(t).filter(([w]) => w <= W);
  if (fits.length) {
    const want = Math.min(...fits.map(([, n]) => n)),
      c = solve(make(t, true), W, cost).cost;
    r.fit++;
    r.best += !((c[0] ?? 0) > 1e-9) && (c[2] ?? 0) === want;
    const [[w, n]] = alone(t, W);
    r.insideFirstWorse += w > W || n > want;
  }
  const a = solve(make(t, false), W, cost).cost,
    b = solve(make(flat(t), false), W, cost).cost;
  r.flow++;
  r.sameAsFlat +=
    Math.abs((a[0] ?? 0) - (b[0] ?? 0)) < 1e-9 && (a[2] ?? 0) === (b[2] ?? 0);
}
console.log(r);
const show = (t, W, block) => {
  const rows = {};
  for (const q of places(solve(make(t, block), W, cost).m))
    if (q.d.s) (rows[q.y] ??= []).push([q.x, q.d.s]);
  return Object.keys(rows)
    .sort((a, b) => a - b)
    .map((y) =>
      rows[y]
        .sort((a, b) => a[0] - b[0])
        .reduce((l, [x, s]) => l.padEnd(x) + s, "")
    )
    .join("\n");
};
const t = ["Caught:", ["rainbow", "trout", "and", "bass"], "in", "May"];
for (const W of [36, 26, 18])
  console.log(
    `\n${W} wide, a block\n${show(t, W, true)}\n-- reads on\n${show(t, W, false)}`
  );
