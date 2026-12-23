// Boxes: text(s) | beside(a,b) [b starts where a's last line ends] | above(a,b) | best(a,b)
let id = 0;
const mk = (o) => ({ ...o, id: id++ });
const text = (s) => mk({ t: "text", s, w: s.length }),
  beside = (a, b) => mk({ t: "beside", a, b }),
  above = (a, b) => mk({ t: "above", a, b }),
  best = (a, b) => mk({ t: "best", a, b });
const add = (p, q) => [p[0] + q[0], p[1] + q[1]],
  lt = (p, q) => p[0] < q[0] || (p[0] === q[0] && p[1] < q[1]);
const over = (r) => Math.max(0, -r);
// cost of putting w in room r: extra overflow
const ink = (r, w) => [over(r - w) - over(r), 0];
// ---- continuation solver: solve(node, rest)(room) = least cost of node and everything after it on its last line
function solver() {
  let calls = 0;
  const memo = new Map();
  const END = { id: "end", f: () => [[0, 0], null] };
  let kid = 0;
  const ks = new Map();
  const K = (n, k) => {
    const key = n.id + "|" + k.id;
    let v = ks.get(key);
    if (!v) {
      v = { id: "k" + kid++, f: (r) => run(n, k, r) };
      ks.set(key, v);
    }
    return v;
  };
  const run = (n, k, r) => {
    const key = n.id + "|" + k.id + "|" + r;
    let v = memo.get(key);
    if (v) return v;
    calls++;
    if (n.t === "text") {
      const [c, t] = k.f(r - n.w);
      v = [add(ink(r, n.w), c), { n, k: t }];
    } else if (n.t === "beside") v = run(n.a, K(n.b, k), r);
    else if (n.t === "above") {
      const [c1, t1] = run(n.a, END, r),
        [c2, t2] = run(n.b, k, r);
      v = [add(add(c1, c2), [0, 1]), { above: [t1, t2], r }];
    } else {
      const x = run(n.a, k, r),
        y = run(n.b, k, r);
      v = lt(y[0], x[0]) ? y : x;
    }
    memo.set(key, v);
    return v;
  };
  return { solve: (n, W) => run(n, END, W), stats: () => calls };
}
// ---- draw a trace
function draw(t, W) {
  const rows = [];
  const put = (row, col, s) => {
    while (rows.length <= row) rows.push("");
    rows[row] = rows[row].padEnd(col) + s;
  };
  const go = (t, row, col) => {
    if (!t) return row;
    if (t.n) {
      put(row, col, t.n.s);
      return go(t.k, row, col + t.n.w);
    }
    const e = go(t.above[0], row, col);
    return go(t.above[1], e + 1, col);
  };
  go(t, 0, 0);
  return rows;
}
// ---- all layouts (brute force): list of {last, cost at room r}
function brute(n, r) {
  if (n.t === "text") return [{ l: n.w, c: ink(r, n.w) }];
  if (n.t === "best") return [...brute(n.a, r), ...brute(n.b, r)];
  if (n.t === "above") {
    const B = brute(n.b, r);
    return brute(n.a, r).flatMap((x) =>
      B.map((y) => ({ l: y.l, c: add(add(x.c, y.c), [0, 1]) }))
    );
  }
  return brute(n.a, r).flatMap((x) =>
    brute(n.b, r - x.l).map((y) => ({ l: x.l + y.l, c: add(x.c, y.c) }))
  );
}
// ---- PEP as I understand it: frontier of (last, cost), "tainted" past the computation limit
function pep(root, W, L) {
  let calls = 0;
  const memo = new Map();
  const S = (a) => ({ set: a }),
    T = (f) => ({ taint: f });
  const dedup = (a) => {
    a.sort((p, q) => (lt(p.c, q.c) ? -1 : lt(q.c, p.c) ? 1 : p.l - q.l));
    const o = [];
    let m = Infinity;
    for (const x of a)
      if (x.l < m) {
        o.push(x);
        m = x.l;
      }
    return o;
  };
  const merge = (A, B) =>
    A.taint ? (B.taint ? A : B) : B.taint ? A : S(dedup([...A.set, ...B.set]));
  const force = (A) => (A.taint ? A.taint() : A.set[0]);
  const res = (n, c) => {
    const key = n.id + "|" + c;
    let v = c <= L && memo.get(key);
    if (v) return v;
    calls++;
    const go = () => {
      if (n.t === "text") {
        const m = { l: n.w, c: ink(W - c, n.w), s: [n] };
        return S([m]);
      }
      if (n.t === "best") return merge(res(n.a, c), res(n.b, c));
      if (n.t === "above") {
        const A = res(n.a, c),
          J = (x, y) => ({ l: y.l, c: add(add(x.c, y.c), [0, 1]) });
        const B = res(n.b, c);
        if (A.taint || B.taint) return T(() => J(force(A), force(B)));
        const x = A.set[0];
        return S(dedup(B.set.map((y) => J(x, y))));
      }
      const A = res(n.a, c),
        J = (x, y) => ({ l: x.l + y.l, c: add(x.c, y.c) });
      if (A.taint)
        return T(() => {
          const x = force(A);
          return J(x, force(res(n.b, c + x.l)));
        });
      return A.set
        .map((x) => {
          const B = res(n.b, c + x.l);
          return B.taint
            ? T(() => J(x, force(B)))
            : S(B.set.map((y) => J(x, y)));
        })
        .reduce(merge);
    };
    const g = go();
    v = c > L || (n.t === "text" && c + n.w > L) ? T(() => force(g)) : g;
    if (c <= L) memo.set(key, v);
    return v;
  };
  const R = res(root, 0);
  return { cost: force(R).c, taint: !!R.taint, calls: () => calls };
}
// ---- random check
let seed = 7;
const rnd = (n) => {
  seed = (seed * 1103515245 + 12345) & 0x7fffffff;
  return (seed >> 8) % n;
};
const gen = (d) => {
  if (d === 0 || rnd(5) === 0) return text("x".repeat(1 + rnd(7)));
  const k = rnd(4),
    a = gen(d - 1),
    b = gen(d - 1);
  return k === 0
    ? beside(a, b)
    : k === 1
      ? above(a, b)
      : best(beside(a, b), above(a, b));
};
let N = 0,
  okS = 0,
  okP = 0,
  ovN = 0,
  okPov = 0,
  okSov = 0;
while (N < 1500) {
  const d = gen(4);
  let cnt = 1;
  const W = 3 + rnd(22);
  let B;
  const size = (n) =>
    n.t === "text"
      ? 1
      : n.t === "best"
        ? size(n.a) + size(n.b)
        : size(n.a) * size(n.b);
  if (size(d) > 3000) continue;
  B = brute(d, W)
    .map((x) => x.c)
    .reduce((p, q) => (lt(q, p) ? q : p));
  const s = solver().solve(d, W)[0],
    p = pep(d, W, Math.ceil(W * 1.2)).cost;
  const eq = (a, b) => a[0] === b[0] && a[1] === b[1];
  N++;
  okS += eq(s, B);
  okP += eq(p, B);
  if (B[0] > 0) {
    ovN++;
    okSov += eq(s, B);
    okPov += eq(p, B);
  }
}
console.log({
  N,
  continuationExact: okS,
  pepExact: okP,
  overflowing: ovN,
  contExactOverflow: okSov,
  pepExactOverflow: okPov,
});
// ---- a real shape: function call, args beside or stacked
const seq = (xs) => xs.reduceRight((r, x) => beside(x, r)),
  col = (xs) => xs.reduceRight((r, x) => above(x, r));
const call = (f, args) => {
  const h = args.map((a, i) =>
      i < args.length - 1 ? beside(a, text(", ")) : beside(a, text(")"))
    ),
    v = args.map((a, i) => beside(a, text(i < args.length - 1 ? "," : ")")));
  return best(
    beside(text(f + "("), best(seq(h), col(v))),
    above(text(f + "("), beside(text("  "), best(seq(h), col(v))))
  );
};
const v = text;
const ex = () =>
  call("spread", [
    call("by", [v("species"), v("lake")]),
    call("mark", [
      call("rectangle", [v("averyveryverylongname"), v("fill")]),
      v("w"),
    ]),
    v("dir"),
  ]);
for (const W of [60, 36, 18]) {
  const s = solver(),
    [c, t] = s.solve(ex(), W);
  const p = pep(ex(), W, Math.ceil(1.2 * W));
  console.log(
    `\nroom ${W}: cost [overflow,breaks] ${c}  pep ${p.cost} tainted=${p.taint}`
  );
  console.log(
    draw(t, W)
      .map((r) => r.padEnd(W) + (r.length <= W ? "|" : ""))
      .join("\n")
  );
}
const nest = (d) =>
  d === 0 ? v("abc") : call("f", [nest(d - 1), nest(d - 1)]);
for (const d of [3, 5, 7]) {
  id = 0;
  const s = solver(),
    e = nest(d),
    n = id;
  const t0 = performance.now();
  s.solve(e, 80);
  console.log(
    "nested calls",
    2 ** d,
    "leaves, nodes",
    n,
    "steps",
    s.stats(),
    (performance.now() - t0).toFixed(0) + "ms"
  );
  const p = pep(e, 80, 96);
  console.log("   pep steps", p.calls());
}
// ---- one solve, every width: height against room
{
  const s = solver(),
    e = ex();
  const out = [];
  let prev;
  for (let W = 8; W <= 90; W++) {
    const c = s.solve(e, W)[0].join("/");
    if (c !== prev) out.push(W + ":" + c);
    prev = c;
  }
  console.log(
    "\nroom:overflow/breaks steps in the answer:",
    out.join("  "),
    "steps",
    s.stats()
  );
}
