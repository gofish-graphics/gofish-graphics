// A tidy tree whose labels may wrap: how much must a subtree say about itself for the choice to be exact? `node tree-labels.mjs [seed] [trees]`
// Subtrees are placed by Walker's rule (d3's), with each node as wide as its label. A label on more rows is narrower and costs 1 a
// row. The tree must fit a width. What a subtree says is its outline: how far it reaches left and right of its root at each depth.
import { cmp } from "./solver.mjs";
let seed = +(process.argv[2] ?? 3);
const N = +(process.argv[3] ?? 400);
// mulberry32
const rnd = (n) => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) % n;
};
const GAP = 1,
  EPS = 1e-9;
// Walker: each child as near its left neighbor as the outlines allow. If it then overlaps an earlier sibling, the gaps between those
// two take equal steps. The root sits at the mean of its first and last child
const put = (w, kids) => {
  const need = (a, b) => {
    let n = 0;
    for (let d = 0; d < Math.min(a.length, b.length); d++)
      n = Math.max(n, a[d][1] - b[d][0] + GAP);
    return n;
  };
  const xs = kids.length ? [0] : [];
  for (let j = 1; j < kids.length; j++) {
    xs[j] = xs[j - 1] + need(kids[j - 1], kids[j]);
    for (let i = j - 2; i >= 0; i--) {
      const push = xs[i] + need(kids[i], kids[j]) - xs[j];
      if (push > EPS)
        for (let q = i + 1; q <= j; q++) xs[q] += (push * (q - i)) / (j - i);
    }
  }
  const mid = kids.length ? xs.at(-1) / 2 : 0,
    out = [[-w / 2, w / 2]];
  kids.forEach((k, i) =>
    k.forEach(([l, r], d) => {
      const o = (out[d + 1] ??= [Infinity, -Infinity]);
      o[0] = Math.min(o[0], xs[i] - mid + l);
      o[1] = Math.max(o[1], xs[i] - mid + r);
    })
  );
  return out;
};
const width = (out) =>
  Math.max(...out.map((o) => o[1])) - Math.min(...out.map((o) => o[0]));
// the least width of a label on 1, 2, 3 rows
const label = () => {
  const ws = Array.from({ length: 1 + rnd(3) }, () => 2 + rnd(7)),
    out = [];
  for (let bits = 0; bits < 2 ** (ws.length - 1); bits++) {
    let rows = 1,
      x = ws[0],
      wide = x;
    for (let i = 1; i < ws.length; i++) {
      if ((bits >> (i - 1)) & 1) {
        rows++;
        x = ws[i];
      } else x += 1 + ws[i];
      wide = Math.max(wide, x);
    }
    out[rows - 1] = Math.min(out[rows - 1] ?? Infinity, wide);
  }
  return out;
};
const gen = (n) => {
  const kids = [];
  let left = n - 1;
  while (left) {
    const m = kids.length === 2 ? left : 1 + rnd(left);
    kids.push(gen(m));
    left -= m;
  }
  return { label: label(), kids };
};
// `drop(a, b)`: may layout b go, given a, which costs no more
const solve = (t, drop, count) => {
  const all = [];
  const go = (i, kids, c) => {
    if (i < t.kids.length)
      for (const k of below[i]) go(i + 1, [...kids, k.out], c + k.c);
    else
      t.label.forEach((w, rows) =>
        all.push({ out: put(w, kids), c: c + rows })
      );
  };
  const below = t.kids.map((k) => solve(k, drop, count));
  if (below.reduce((n, l) => n * l.length, 3) > (count.limit ? 2e4 : 3e5))
    throw Error("too many");
  go(0, [], 0);
  all.sort((a, b) => a.c - b.c);
  const kept = [];
  for (const m of all)
    if (!kept.some((k) => drop(k, m))) {
      kept.push(m);
      if (kept.length > (count.limit ?? Infinity)) throw Error("too many");
    }
  count.most = Math.max(count.most, kept.length);
  return kept;
};
const inside = (a, b) =>
    a.out.every(
      ([l, r], d) => l >= b.out[d][0] - EPS && r <= b.out[d][1] + EPS
    ),
  equal = (a, b) => inside(a, b) && inside(b, a),
  box = (a, b) => width(a.out) <= width(b.out) + EPS;
const best = (l, W) =>
  l
    .map((m) => [Math.max(0, width(m.out) - W), m.c])
    .reduce((a, b) => (cmp(b, a) < 0 ? b : a));
const rules = {
  "keep the narrower box": box,
  "keep the narrower outline": inside,
  "keep all different outlines": equal,
};
{
  const right = {};
  for (let q = 0; q < N; q++) {
    const t = gen(4 + rnd(5)),
      every = solve(t, () => false, { most: 0 }),
      ws = every.map((m) => width(m.out)),
      W = Math.min(...ws) + (Math.max(...ws) - Math.min(...ws)) * (rnd(10) / 9),
      want = best(every, W);
    for (const [name, drop] of Object.entries(rules)) {
      const got = best(solve(t, drop, { most: 0 }), W);
      right[name] =
        (right[name] ?? 0) +
        (Math.abs(got[0] - want[0]) < 1e-6 && got[1] === want[1]);
    }
  }
  console.log(`best layout found, of ${N} trees of 4 to 8 nodes`, right);
}
for (const n of N === 400 ? [10, 15, 20, 30, 60] : []) {
  for (const [name, drop] of Object.entries(rules)) {
    const kept = [];
    let failed = 0;
    const t0 = Date.now();
    seed = n;
    for (let i = 0; i < 10; i++) {
      const count = { most: 0, limit: 1500 },
        t = gen(n);
      try {
        solve(t, drop, count);
        kept.push(count.most);
      } catch {
        failed++;
      }
      if (Date.now() - t0 > 2500) {
        failed += 9 - i;
        break;
      }
    }
    console.log(
      `${n} nodes, ${name}: most kept ${kept.sort((a, b) => a - b).join(" ") || "none"}; given up ${failed}; ${Date.now() - t0} ms`
    );
  }
}
