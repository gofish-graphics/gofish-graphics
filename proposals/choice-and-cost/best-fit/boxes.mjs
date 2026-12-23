// Boxes with real heights. A box's answer is a staircase h(w): the least height it needs in width w.
// kept as [[w,h],...] with w rising and h falling. stack = sum, best = min, row = split the width.
const prune = (a) => {
  a.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  const o = [];
  let m = Infinity;
  for (const p of a)
    if (p[1] < m) {
      o.push(p);
      m = p[1];
    }
  return o;
};
const at = (f, w) => {
  let h = null;
  for (const p of f) if (p[0] <= w) h = p[1];
  return h;
};
const size = (w, h) => [[w, h]];
const best = (...fs) => prune(fs.flat());
const stack = (f, g) => {
  const lo = Math.max(f[0][0], g[0][0]);
  return prune(
    [...f, ...g]
      .map((p) => Math.max(p[0], lo))
      .map((w) => [w, at(f, w) + at(g, w)])
  );
};
const row = (f, g) =>
  prune(
    [...f, ...g]
      .map((p) => p[1])
      .flatMap((H) => {
        const a = f.find((p) => p[1] <= H),
          b = g.find((p) => p[1] <= H);
        return a && b ? [[a[0] + b[0], H]] : [];
      })
  );
// wrap: break a sequence into rows, exactly. least height at every width
const wrap = (fs) => {
  let F = [[0, 0]];
  F = null;
  const n = fs.length,
    tail = Array(n + 1);
  tail[n] = [[0, 0]];
  for (let i = n - 1; i >= 0; i--) {
    let r = null;
    const alts = [];
    for (let j = i; j < n; j++) {
      r = r ? row(r, fs[j]) : fs[j];
      alts.push(stack(r, tail[j + 1]));
    }
    tail[i] = best(...alts);
  }
  return tail[0];
};
let seed = 3;
const rnd = (n) => {
  seed = (seed * 1103515245 + 12345) & 0x7fffffff;
  return (seed >> 8) % n;
};
// random check against listing every layout
const gen = (d) => {
  if (!d || !rnd(5)) {
    const s = [1 + rnd(8), 1 + rnd(5)];
    return { f: size(...s), all: [s] };
  }
  const k = rnd(4);
  if (k === 3) {
    const xs = Array.from({ length: 2 + rnd(3) }, () =>
      gen(d - 2 > 0 ? d - 2 : 0)
    );
    const go = (i) => {
      if (i === xs.length) return [[0, 0]];
      let o = [],
        r = [[0, 0]];
      for (let j = i; j < xs.length; j++) {
        r = r.flatMap((p) =>
          xs[j].all.map((q) => [p[0] + q[0], Math.max(p[1], q[1])])
        );
        const T = go(j + 1);
        if (r.length * T.length > 4000) return ((go.big = true), o);
        o.push(
          ...r.flatMap((p) => T.map((q) => [Math.max(p[0], q[0]), p[1] + q[1]]))
        );
      }
      return o;
    };
    return { f: wrap(xs.map((x) => x.f)), all: go(0) };
  }
  const a = gen(d - 1),
    b = gen(d - 1),
    R = () =>
      a.all.flatMap((p) =>
        b.all.map((q) => [p[0] + q[0], Math.max(p[1], q[1])])
      ),
    S = () =>
      a.all.flatMap((p) =>
        b.all.map((q) => [Math.max(p[0], q[0]), p[1] + q[1]])
      );
  if (a.all.length * b.all.length > 4000) return a;
  return k === 0
    ? { f: row(a.f, b.f), all: R() }
    : k === 1
      ? { f: stack(a.f, b.f), all: S() }
      : { f: best(row(a.f, b.f), stack(a.f, b.f)), all: [...R(), ...S()] };
};
let ok = 0,
  N = 0,
  skip = 0,
  maxS = 0;
while (N < 3000) {
  const g = gen(5);
  if (g.all.length === 0) {
    skip++;
    continue;
  }
  const e = prune(g.all.map((p) => [...p]));
  N++;
  if (JSON.stringify(e) === JSON.stringify(g.f)) ok++;
  maxS = Math.max(maxS, g.f.length);
}
console.log({
  N,
  exactAtEveryWidth: ok,
  skippedOrTruncatedPossible: skip,
  mostSteps: maxS,
});
for (const n of [50, 100, 200, 400]) {
  const fs = Array.from({ length: n }, () =>
    rnd(2)
      ? size(4 + rnd(30), 4 + rnd(8))
      : best(size(20 + rnd(30), 6), size(8 + rnd(8), 14 + rnd(8)))
  );
  const t = performance.now(),
    f = wrap(fs);
  console.log(
    "wrap",
    n,
    "items, every width:",
    f.length,
    "steps in",
    (performance.now() - t).toFixed(0) + "ms"
  );
}
// text fill, breaks return to the wrap's own left edge: one pass per starting edge
for (const n of [1000, 10000]) {
  const w = Array.from({ length: n }, () => 1 + rnd(9));
  const t = performance.now(),
    W = 80,
    F = Array(n + 1).fill(0);
  let steps = 0;
  for (let i = n - 1; i >= 0; i--) {
    let len = -1,
      b = [Infinity, Infinity];
    for (let j = i; j < n; j++) {
      len += w[j] + 1;
      if (len > W && j > i) break;
      steps++;
      const c = (j === n - 1 ? 0 : (W - len) ** 2) + F[j + 1];
      if (c < b[0]) b = [c];
    }
    F[i] = b[0];
  }
  console.log(
    "paragraph",
    n,
    "words, least raggedness:",
    steps,
    "steps",
    (performance.now() - t).toFixed(1) + "ms"
  );
}
