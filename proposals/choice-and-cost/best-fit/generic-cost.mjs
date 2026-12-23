// One choice solver, generic in the cost and in what sits inside it.
// A cost is { extend?, row?, option?, reads?, monotone? }:
//   extend({ from, to, room }) -> list of numbers, charged as a row grows from one column to another (PEP's `text`)
//   row({ end, room, height, depth, last }) -> list of numbers, charged when a row closes (PEP's `nl`)
//   option(i) -> list of numbers, charged when a choice takes alternative i
// Lists are added place by place and compared in order. `reads: ["height"]` says row looks at heights.
// `monotone: true` promises that growing by the same amount never costs less further right (PEP asks the same
// of `text`), and that closing a row that ends sooner, or is shorter, never costs more.
// `solved(run)` is a layout some other solver makes: run({ start, room }) -> { w, h, cost }.
let id = 0;
const mk = (t, o) => ({ t, ...o, id: id++ });
export const leaf = (w, h = 1, s) => mk("leaf", { w, h, s }),
  beside = (a, b) => mk("beside", { a, b }),
  alt = (a, b) => mk("alt", { a, b });
export const lines = (a, b) => mk("lines", { a, b }); // text: close a's row, start b at the same left edge
export const branch = (a, b, k = 2) => mk("branch", { a, b, k }); // railroad: a over b in brackets k wide; their rows are one level deeper
export const solved = (run) => mk("solved", { run });
export const wrap = (xs) => mk("wrap", { xs }); // rows of items
const add = (p, q) => {
  const n = Math.max(p.length, q.length),
    o = [];
  for (let i = 0; i < n; i++) o.push((p[i] ?? 0) + (q[i] ?? 0));
  return o;
};
const cmp = (p, q) => {
  const n = Math.max(p.length, q.length);
  for (let i = 0; i < n; i++) {
    const d = (p[i] ?? 0) - (q[i] ?? 0);
    if (d) return d;
  }
  return 0;
};
// m: e end of the open row, hu/hd its height above/below the line; x exit, y exit drop; r right edge, up/dn whole box; c cost of closed rows
export function solve(root, room, cost, stop = 20000, keepAll = false) {
  const memo = new Map(),
    t0 = Date.now(),
    mono = !!cost.monotone,
    opt = cost.option ?? (() => []);
  let steps = 0,
    most = 0;
  const grow = (from, to) =>
      cost.extend ? cost.extend({ from, to, room }) : [],
    rowCost = cost.row ?? (() => []);
  const close = (m, depth, last) =>
    add(m.c, rowCost({ end: m.e, room, height: m.hu + m.hd, depth, last }));
  const tall = (cost.reads ?? []).includes("height");
  const has = (d, seen = new Set()) => {
    if (seen.has(d)) return false;
    seen.add(d);
    return (
      d.t === "branch" ||
      d.t === "wrap" ||
      (d.a && (has(d.a, seen) || has(d.b, seen)))
    );
  };
  // compare only what something later reads: the exit always, the right edge if a wrap or branch is present, heights if the cost reads them
  const keys = [
    "e",
    "x",
    ...(has(root) ? ["r"] : []),
    ...(tall ? ["up", "dn", "hu", "hd"] : []),
  ];
  const beats = (p, q) => {
    if (cmp(p.c, q.c) > 0) return false;
    for (const k of keys) if (mono ? p[k] > q[k] : p[k] !== q[k]) return false;
    return true;
  };
  const prune = (a) => {
    if (keepAll) return a;
    const g = new Map();
    for (const m of a) {
      const y = tall ? m.y : 0,
        k = mono ? y : y + "," + m.e + "," + m.x;
      let l = g.get(k);
      if (!l) g.set(k, (l = []));
      l.push(m);
    }
    const out = [];
    for (const l of g.values()) {
      l.sort(
        (p, q) =>
          cmp(p.c, q.c) ||
          p.e - q.e ||
          p.r - q.r ||
          p.up - q.up ||
          p.dn - q.dn ||
          p.hu - q.hu ||
          p.hd - q.hd
      );
      const k = [];
      for (const m of l) if (!k.some((p) => beats(p, m))) k.push(m);
      out.push(...k);
    }
    return out;
  };
  const join = (a, b) => ({
    e: b.e,
    x: b.x,
    y: a.y + b.y,
    r: Math.max(a.r, b.r),
    up: Math.max(a.up, b.up - a.y),
    dn: Math.max(a.dn, b.dn + a.y),
    hu: b.y ? b.hu : Math.max(a.hu, b.hu),
    hd: b.y ? b.hd : Math.max(a.hd, b.hd),
    c: add(a.x > a.e ? add(a.c, grow(a.e, a.x)) : a.c, b.c),
    t: ["beside", a, b],
  });
  const under = (a, b, depth) => {
    const dy = a.dn + b.up;
    return {
      e: b.e,
      x: b.x,
      y: dy + b.y,
      r: Math.max(a.r, b.r),
      up: a.up,
      dn: dy + b.dn,
      hu: b.hu,
      hd: b.hd,
      c: add(close(a, depth, false), b.c),
      t: ["under", a, b],
    };
  };
  const S = (d, c, z) => {
    const k = d.id * 1e6 + c * 100 + z;
    let v = memo.get(k);
    if (v) return v;
    if (Date.now() - t0 > stop) throw Error("time");
    steps++;
    v = prune(raw(d, c, z));
    most = Math.max(most, v.length);
    memo.set(k, v);
    return v;
  };
  const raw = (d, c, z) => {
    switch (d.t) {
      case "leaf":
        return [
          {
            e: c + d.w,
            x: c + d.w,
            y: 0,
            r: c + d.w,
            up: d.h / 2,
            dn: d.h / 2,
            hu: d.h / 2,
            hd: d.h / 2,
            c: grow(c, c + d.w),
            t: d,
          },
        ];
      case "solved": {
        const q = d.run({ start: c, room }),
          h = q.h / 2;
        return [
          {
            e: c + q.w,
            x: c + q.w,
            y: 0,
            r: c + q.w,
            up: h,
            dn: h,
            hu: h,
            hd: h,
            c: add(grow(c, c + q.w), q.cost ?? []),
            t: d,
          },
        ];
      }
      case "alt":
        return [d.a, d.b].flatMap((q, i) =>
          S(q, c, z).map((m) => ({ ...m, c: add(m.c, opt(i)) }))
        );
      case "beside":
        return S(d.a, c, z).flatMap((a) =>
          S(d.b, a.x, z).map((b) => join(a, b))
        );
      case "lines": {
        const B = S(d.b, c, z);
        return S(d.a, c, z).flatMap((a) => B.map((b) => under(a, b, z)));
      }
      case "branch": {
        const B = S(d.b, c + d.k, z + 1);
        return S(d.a, c + d.k, z + 1).flatMap((a) =>
          B.map((b) => {
            const R = Math.max(a.r, b.r) + d.k,
              dn = a.dn + b.up + b.dn;
            return {
              e: R,
              x: R,
              y: 0,
              r: R,
              up: a.up,
              dn,
              hu: a.up,
              hd: dn,
              c: add(
                grow(c, R),
                add(close(a, z + 1, true), close(b, z + 1, true))
              ),
              t: ["branch", a, b],
            };
          })
        );
      }
      case "wrap": {
        const n = d.xs.length,
          tail = Array(n + 1);
        for (let i = n - 1; i >= 0; i--) {
          let row = S(d.xs[i], c, z),
            all = [];
          for (let j = i; ; ) {
            if (j === n - 1) {
              all.push(...row.map((m) => ({ ...m, x: m.r })));
              break;
            }
            for (const a of row)
              for (const b of tail[j + 1]) {
                const u = under(a, b, z);
                u.x = u.r;
                all.push(u);
              }
            j++;
            row = prune(
              row.flatMap((a) => S(d.xs[j], a.x, z).map((b) => join(a, b)))
            );
          }
          tail[i] = prune(all);
        }
        return tail[0];
      }
    }
  };
  let best;
  for (const m of S(root, 0, 0)) {
    const c = close(m, 0, true);
    if (!best || cmp(c, best.c) < 0) best = { c, m };
  }
  return { cost: best.c, m: best.m, steps, most, ms: Date.now() - t0 };
}
const past = (x, room) => Math.max(0, x - room) ** 2;
const overflow = (r) => [past(r.to, r.room) - past(r.from, r.room)]; // squared overflow, a piece at a time
export const Cost = {
  pep: { monotone: true, extend: overflow, row: () => [0, 1] }, // then fewer lines
  railroad: {
    monotone: true,
    reads: ["height"],
    extend: overflow,
    row: (r) => [0, 16 ** r.depth, r.depth ? 0 : r.height],
  }, // then fewer, shallower wraps, then height
  paragraph: {
    extend: overflow,
    row: (r) => [0, r.last ? 0 : Math.max(0, r.room - r.end) ** 2],
  }, // then an even right edge
};
// ---------------- checks against independent definitions
let seed = 5;
const rnd = (n) => {
  seed = (seed * 1103515245 + 12345) & 0x7fffffff;
  return (seed >> 8) % n;
};
const best = (xs) => xs.reduce((p, q) => (cmp(q, p) < 0 ? q : p));
const near = (a, b) => cmp(a, b) === 0;
// 1. PEP: list every text, score the finished lines with PEP's own text/newline costs, charged piece by piece
{
  const T = (W, c, l) => {
    const s = c + l;
    if (s <= W) return 0;
    const m = Math.max(W, c),
      a = m - W,
      b = s - m;
    return b * (2 * a + b);
  };
  const all = (d, c, W) =>
    d.t === "leaf"
      ? [{ l: c + d.w, c: [T(W, c, d.w), 0] }]
      : d.t === "alt"
        ? [...all(d.a, c, W), ...all(d.b, c, W)]
        : d.t === "beside"
          ? all(d.a, c, W).flatMap((x) =>
              all(d.b, x.l, W).map((y) => ({ l: y.l, c: add(x.c, y.c) }))
            )
          : all(d.a, c, W).flatMap((x) =>
              all(d.b, c, W).map((y) => ({
                l: y.l,
                c: add(add(x.c, y.c), [0, 1]),
              }))
            );
  const gen = (d) => {
    if (!d || !rnd(5)) return leaf(1 + rnd(7));
    const a = gen(d - 1),
      b = gen(d - 1);
    return [
      () => beside(a, b),
      () => lines(a, b),
      () => alt(beside(a, b), lines(a, b)),
    ][Math.min(2, rnd(4))]();
  };
  const cnt = (d) =>
    d.t === "leaf"
      ? 1
      : d.t === "alt"
        ? cnt(d.a) + cnt(d.b)
        : cnt(d.a) * cnt(d.b);
  let N = 0,
    ok = 0,
    ov = 0,
    okv = 0;
  while (N < 3000) {
    const d = gen(4),
      n = cnt(d);
    if (n < 2 || n > 2000) continue;
    const W = 3 + rnd(22),
      b = best(all(d, 0, W).map((m) => m.c)),
      s = solve(d, W, Cost.pep).cost;
    const e = near(b, [s[0], s[1] - 1]);
    N++;
    ok += e;
    if (b[0]) {
      ov++;
      okv += e;
    }
  }
  console.log("PEP objective", {
    N,
    exact: ok,
    mustOverflow: ov,
    exactThere: okv,
  });
}
// 2. railroads: list every global wrap, lay each out, score with the paper's definition: sum over sequences of (rows) * 4^depth
{
  const wraps = (d) => {
    if (d.t === "leaf") return [d];
    if (d.t === "branch")
      return wraps(d.a).flatMap((a) =>
        wraps(d.b).map((b) => ({ t: "branch", a, b, k: d.k }))
      );
    const parts = d.xs
        .map(wraps)
        .reduce((acc, o) => acc.flatMap((p) => o.map((q) => [...p, q])), [[]]),
      n = d.xs.length,
      out = [];
    for (let bits = 0; bits < 2 ** (n - 1); bits++)
      for (const p of parts) {
        const rows = [[p[0]]];
        for (let i = 1; i < n; i++)
          if ((bits >> (i - 1)) & 1) rows.push([p[i]]);
          else rows.at(-1).push(p[i]);
        out.push({ t: "wrap", rows });
      }
    return out;
  };
  const lay = (g, c, W, z, acc) => {
    if (g.t === "leaf") return { r: c + g.w, up: g.h / 2, dn: g.h / 2 };
    if (g.t === "branch") {
      const part = (q) => {
        const m = lay(q, c + g.k, W, z + 1, acc);
        if (q.t !== "wrap") acc.o += past(m.r, W) - past(c + g.k, W);
        return m;
      };
      const a = part(g.a),
        b = part(g.b);
      acc.o += past(Math.max(a.r, b.r) + g.k, W) - past(c, W);
      return { r: Math.max(a.r, b.r) + g.k, up: a.up, dn: a.dn + b.up + b.dn };
    }
    acc.p += g.rows.length * 4 ** z;
    let H = 0,
      r = 0,
      up0 = null;
    for (const row of g.rows) {
      let x = c,
        up = 0,
        dn = 0;
      for (const q of row) {
        const m = lay(q, x, W, z + 1, acc);
        if (q.t === "leaf") acc.o += past(m.r, W) - past(x, W);
        x = m.r;
        up = Math.max(up, m.up);
        dn = Math.max(dn, m.dn);
      }
      r = Math.max(r, x);
      up0 ??= up;
      H += up + dn;
    }
    return { r, up: up0, dn: H - up0 };
  };
  const gram = (n) => {
    if (n <= 2) return leaf(2 + rnd(6), 1 + rnd(3));
    const k = 2 + rnd(3),
      xs = [];
    let left = n - 1;
    while (left > 0 && xs.length < k) {
      const m = xs.length === k - 1 ? left : 1 + rnd(left);
      left -= m;
      if (m < 3) xs.push(leaf(2 + rnd(6), 1 + rnd(3)));
      else {
        const p = 1 + rnd(m - 2);
        xs.push(branch(gram(p), gram(m - 1 - p), 1 + rnd(2)));
      }
    }
    return wrap(xs);
  };
  // paper depth counts every term; a sequence inside a branch is 2 deeper, so 4^2 = 16 per level here. A lone token in a branch is a constant.
  const lone = (d, z) =>
    d.t === "leaf"
      ? 0
      : d.t === "wrap"
        ? d.xs.reduce((s, x) => s + lone(x, z), 0)
        : [d.a, d.b].reduce(
            (s, q) => s + lone(q, z + 1) + (q.t !== "wrap" ? 16 ** (z + 1) : 0),
            0
          );
  let N = 0,
    ok = 0,
    ov = 0,
    okv = 0;
  while (N < 1500) {
    const d = gram(5 + rnd(12));
    if (d.t !== "wrap") continue;
    const g = wraps(d);
    if (g.length < 2 || g.length > 1500) continue;
    const W = 6 + rnd(24);
    const b = best(
        g.map((q) => {
          const acc = { o: 0, p: 0 },
            m = lay(q, 0, W, 0, acc);
          return [acc.o, acc.p, m.up + m.dn];
        })
      ),
      s = solve(d, W, Cost.railroad).cost,
      e = near(b, [s[0], s[1] - lone(d, 0), s[2]]);
    N++;
    ok += e;
    if (b[0]) {
      ov++;
      okv += e;
    }
  }
  console.log("railroad objective", {
    N,
    exact: ok,
    mustOverflow: ov,
    exactThere: okv,
  });
  const big = (n) => {
    let d;
    do d = gram(n);
    while (d.t !== "wrap");
    return d;
  };
  for (const n of [40, 100, 180]) {
    const r = [];
    for (let i = 0; i < 3; i++) {
      try {
        const s = solve(big(n), 40, Cost.railroad, 2000);
        r.push(`${s.ms} ms (kept ${s.most})`);
      } catch {
        r.push("over 2 s");
      }
    }
    console.log("  railroad,", n, "parts:", r.join(", "));
  }
}
// 3. paragraphs against the textbook dynamic program
{
  let ok = 0;
  const N = 300;
  for (let q = 0; q < N; q++) {
    const ws = Array.from({ length: 5 + rnd(30) }, () => 1 + rnd(9)),
      W = 14 + rnd(20),
      n = ws.length,
      F = Array(n + 1).fill(null);
    F[n] = [0, 0];
    for (let i = n - 1; i >= 0; i--) {
      let l = 0;
      for (let j = i; j < n; j++) {
        l += ws[j];
        const c = add(
          [Math.max(0, l - W) ** 2, j === n - 1 ? 0 : Math.max(0, W - l) ** 2],
          F[j + 1]
        );
        if (!F[i] || cmp(c, F[i]) < 0) F[i] = c;
      }
    }
    ok += near(
      F[0],
      solve(wrap(ws.map((w) => leaf(w))), W, Cost.paragraph).cost
    );
  }
  console.log("paragraph objective", { N, exact: ok });
}
// 4. waffle: each column count is a finished grid from a layout with no choices; bestFit only picks
{
  const out = [];
  for (const [W, H] of [
    [360, 180],
    [180, 360],
    [300, 300],
    [500, 90],
    [120, 400],
  ]) {
    const cell = (cols) => Math.min(W / cols, H / Math.ceil(73 / cols));
    let d = null;
    for (let cols = 73; cols >= 1; cols--) {
      const g = solved(() => ({
        w: cols * cell(cols),
        h: Math.ceil(73 / cols) * cell(cols),
        cost: [-cell(cols)],
      }));
      d = d ? alt(g, d) : g;
    }
    const s = solve(d, W, {}),
      top = Math.max(...Array.from({ length: 73 }, (_, i) => cell(i + 1)));
    out.push(`${W}x${H} ${Math.abs(s.cost[0] + top) < 1e-9 ? "ok" : "WRONG"}`);
  }
  console.log("waffle, largest cell:", out.join(", "));
}
// 5. a numerical solver inside a choice: labels pulled to their points and pushed apart by gradient descent, on one row or two
{
  const settle = (at, w, room) => {
    const x = [...at];
    const E = (x) => {
      let e = 0;
      x.forEach((v, i) => {
        e +=
          (v - at[i]) ** 2 +
          50 * Math.max(0, v + w / 2 - room) ** 2 +
          50 * Math.max(0, w / 2 - v) ** 2;
        for (let j = 0; j < i; j++)
          e += 50 * Math.max(0, w - Math.abs(v - x[j])) ** 2;
      });
      return e;
    };
    for (let k = 0; k < 3000; k++) {
      const g = x.map((v, i) => {
        const h = 1e-4,
          y = [...x],
          z = [...x];
        y[i] += h;
        z[i] -= h;
        return (E(y) - E(z)) / (2 * h);
      });
      g.forEach((q, i) => (x[i] -= 0.002 * q));
    }
    return E(x);
  };
  for (const at of [
    [10, 40, 70, 95],
    [40, 44, 48, 52],
  ]) {
    const one = solved(({ room }) => ({
        w: room,
        h: 1,
        cost: [settle(at, 18, room)],
      })),
      two = solved(({ room }) => ({
        w: room,
        h: 2,
        cost: [
          settle(
            at.filter((_, i) => i % 2),
            18,
            room
          ) +
            settle(
              at.filter((_, i) => !(i % 2)),
              18,
              room
            ) +
            100,
        ],
      }));
    const s = solve(alt(one, two), 110, {});
    console.log(
      `labels at ${at}: ${s.m.t === one ? "one row" : "two rows"}, energy ${s.cost[0].toFixed(1)}`
    );
  }
}
// 6. random costs: the pruned search against keeping every layout
{
  const gen = (d) => {
    if (!d || !rnd(5)) return leaf(1 + rnd(7), 1 + rnd(3));
    const a = gen(d - 1),
      b = gen(d - 1);
    return [
      () => beside(a, b),
      () => lines(a, b),
      () => branch(a, b, 1 + rnd(2)),
      () => wrap([a, b, gen(0)]),
      () => alt(beside(a, b), lines(a, b)),
      () => alt(lines(a, b), beside(a, b)),
    ][rnd(6)]();
  };
  const cnt = (d) =>
    d.t === "leaf"
      ? 1
      : d.t === "alt"
        ? cnt(d.a) + cnt(d.b)
        : d.t === "wrap"
          ? 4 * d.xs.reduce((p, x) => p * cnt(x), 1)
          : cnt(d.a) * cnt(d.b);
  const upE = [
      (r) => overflow(r)[0],
      (r) => Math.max(0, r.to - r.room) - Math.max(0, r.from - r.room),
      (r) => r.to - r.from,
    ],
    anyE = [...upE, (r) => (r.to - r.room) ** 2, (r) => r.from % 3];
  const up = [
      () => 1,
      (r) => r.height,
      (r) => r.height ** 2,
      (r) => 4 ** r.depth,
      (r) => r.end,
    ],
    any = [
      ...up,
      (r) => (r.room - r.end) ** 2,
      (r) => -r.end,
      (r) => Math.abs(r.height - 2),
    ];
  for (const [name, terms, grows, monotone] of [
    ["monotone", up, upE, true],
    ["any", any, anyE, false],
  ]) {
    let N = 0,
      ok = 0;
    while (N < 1500) {
      const d = gen(4),
        n = cnt(d);
      if (n < 2 || n > 1500) continue;
      const f = Array.from({ length: 1 + rnd(3) }, () => [
          terms[rnd(terms.length)],
          1 + rnd(5),
          terms[rnd(terms.length)],
          rnd(4),
          grows[rnd(grows.length)],
          rnd(4),
        ]),
        cost = {
          monotone,
          reads: ["height"],
          row: (r) => f.map(([p, a, q, b]) => a * p(r) + b * q(r)),
          extend: (r) => f.map(([, , , , g, k]) => k * g(r)),
          option: (i) => [i],
        },
        W = 3 + rnd(25);
      N++;
      ok += near(solve(d, W, cost).cost, solve(d, W, cost, 20000, true).cost);
    }
    console.log(`random ${name} costs`, { N, exact: ok });
  }
}
// 7. speed on the nested call used before, and one paragraph under two costs
{
  const v = (s) => leaf(s.length, 1, s),
    seq = (x) => x.reduceRight((r, a) => beside(a, r)),
    col = (x) => x.reduceRight((r, a) => lines(a, r));
  const call = (f, xs) => {
    const n = xs.length - 1,
      h = seq(xs.map((a, i) => beside(a, v(i < n ? ", " : ")")))),
      w = col(xs.map((a, i) => beside(a, v(i < n ? "," : ")"))));
    return alt(
      beside(v(f + "("), alt(h, w)),
      lines(v(f + "("), beside(v("  "), alt(h, w)))
    );
  };
  const nest = (d) => (d ? call("f", [nest(d - 1), nest(d - 1)]) : v("abc"));
  for (const [n, W] of [
    [7, 80],
    [7, 20],
  ]) {
    const s = solve(nest(n), W, Cost.pep);
    console.log(
      `nested call, 128 leaves, room ${W}:`,
      s.cost.join("/"),
      s.steps,
      "steps",
      s.ms,
      "ms, kept",
      s.most
    );
  }
  const words = "aaa bb cc ddddd".split(" ");
  const show = (m) => {
    const out = [[]];
    const go = (m) => {
      if (Array.isArray(m.t)) {
        go(m.t[1]);
        if (m.t[0] === "under") out.push([]);
        go(m.t[2]);
      } else out.at(-1).push(m.t.s);
    };
    go(m);
    return out.map((r) => r.join("").trimEnd());
  };
  for (const k of ["pep", "paragraph"]) {
    const s = solve(wrap(words.map((w) => v(w + " "))), 7, Cost[k]);
    console.log(
      "\n" +
        k +
        ":\n" +
        show(s.m)
          .map((r) => "  " + r.padEnd(7) + "|")
          .join("\n")
    );
  }
  const p = solve(
    wrap(Array.from({ length: 100 }, () => leaf(1 + rnd(9)))),
    80,
    Cost.paragraph
  );
  console.log("\nparagraph of 100 words:", p.ms, "ms");
}
