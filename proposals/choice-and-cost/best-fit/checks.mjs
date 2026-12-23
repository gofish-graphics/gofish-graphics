// Checks of solver.mjs against independent definitions. Run with `node checks.mjs`.
import { chart, even, pep, railroad } from "./costs.mjs";
import {
  add,
  alt,
  at,
  br,
  data,
  beside,
  box,
  branch,
  choose,
  cmp,
  edge,
  leaf,
  lines,
  places,
  row,
  solve,
  solved,
  wrap,
} from "./solver.mjs";
const past = (x, room) => Math.max(0, x - room) ** 2;
const over = (r) => past(r.to.end, r.room) - past(r.from.end, r.room);
let seed = 5;
// mulberry32
const rnd = (n) => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) % n;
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
      : d.t === "choose"
        ? d.xs.flatMap((q) => all(q, c, W))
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
      : d.t === "choose"
        ? d.xs.reduce((n, q) => n + cnt(q), 0)
        : cnt(d.a) * cnt(d.b);
  let N = 0,
    ok = 0,
    ov = 0,
    okv = 0;
  // the same text, for the listing above
  const plain = (d) =>
    d.t === "edge"
      ? { t: "lines", a: plain(d.a.a), b: plain(d.a.b.b) }
      : {
          ...d,
          a: d.a && plain(d.a),
          b: d.b && plain(d.b),
          xs: d.xs?.map(plain),
        };
  while (N < 3000) {
    const doc = gen(4),
      d = plain(doc),
      n = cnt(d);
    if (n < 2 || n > 2000) continue;
    const W = 3 + rnd(22),
      b = best(all(d, 0, W).map((m) => m.c)),
      s = solve(doc, W, pep).cost;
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
  const B = (a, b, k) => ({ t: "branch", a, b, k }),
    build = (d) =>
      d.t === "wrap"
        ? wrap(d.xs.map(build))
        : d.t === "branch"
          ? branch(build(d.a), build(d.b), d.k)
          : d;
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
        xs.push(B(gram(p), gram(m - 1 - p), 1 + rnd(2)));
      }
    }
    return { t: "wrap", xs };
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
      s = solve(build(d), W, railroad).cost,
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
  // the paper leaves the order of its three goals open: fewer and shallower wraps, wider content, lower height
  const goals = {
    "wraps, width, height": [0, 2, 1],
    "width, wraps, height": [2, 0, 1],
    "wraps, height, width": [0, 1, 2],
  };
  for (const [name, order] of Object.entries(goals)) {
    const place = (three) => order.map((i) => three[i]);
    const wanted = {
      nonneg: true,
      reads: ["height", "width"],
      extend: railroad.extend,
      row: (r) => [0, ...place([16 ** r.depth, 0, 0])],
      box: ({ width, height, root }) =>
        root ? [0, ...place([0, height, -width])] : [],
    };
    let N = 0,
      ok = 0;
    while (N < 500) {
      const d = gram(5 + rnd(12));
      if (d.t !== "wrap") continue;
      const g = wraps(d);
      if (g.length < 2 || g.length > 1500) continue;
      const W = 6 + rnd(24);
      const b = best(
        g.map((q) => {
          const acc = { o: 0, p: 0 },
            m = lay(q, 0, W, 0, acc);
          return [acc.o, ...place([acc.p + lone(d, 0), m.up + m.dn, -m.r])];
        })
      );
      N++;
      ok += near(b, solve(build(d), W, wanted).cost);
    }
    console.log(`  railroad, ${name}:`, { N, exact: ok });
  }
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
        const s = solve(build(big(n)), 40, railroad, { stop: 2000 });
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
    ok += near(F[0], solve(wrap(ws.map((w) => leaf(w))), W, even).cost);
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
    const s = solve(alt(one, two), 110, {}),
      picked = places(s.m)[0].d;
    console.log(
      `labels at ${at}: ${picked === one ? "one row" : "two rows"}, energy ${s.cost[0].toFixed(1)}`
    );
  }
}
// 6. Random descriptions of every kind of part, with random costs, against a listing that knows nothing of the solver: it reads
// the parts in order, one state at a time, and never forgets a layout
{
  const list = (d, W, cost) => {
    const flat = (st) => ({ ...st, row: { ...st.row }, rows: [...st.rows] });
    const grown = (st, x) =>
      add(
        st.c,
        cost.extend({ from: { end: st.x }, to: { end: x }, room: st.room })
      );
    const ended = (st, last) =>
      add(st.c, cost.row({ end: st.x, room: st.room, depth: st.z, last }));
    const read = (d, st) => {
      if (d.t === "beside") return read(d.a, st).flatMap((s) => read(d.b, s));
      if (d.t === "choose") return d.xs.flatMap((x) => read(x, st));
      if (d.t === "edge")
        return read(d.a, {
          ...st,
          left: d.by === undefined ? st.x : st.left + d.by,
        }).map((s) => ({ ...s, left: st.left }));
      if (d.t === "br") {
        const s = flat(st);
        s.c = add(ended(st, false), d.cost ?? []);
        s.rows.push(s.row);
        s.row = { u: 0, d: 0 };
        s.x = s.left;
        s.r = Math.max(s.r, s.x);
        return [s];
      }
      const put = (st, w, u, dn, c) => {
        const s = flat(st);
        s.c = add(grown(st, st.x + w), c);
        s.x += w;
        s.r = Math.max(s.r, s.x);
        s.row = { u: Math.max(s.row.u, u), d: Math.max(s.row.d, dn) };
        return s;
      };
      if (d.t === "leaf") return [put(st, d.w, d.h / 2, d.h / 2, d.cost ?? [])];
      const own = d.w !== undefined,
        at = own ? 0 : st.x;
      return read(d.a, {
        x: at,
        left: at,
        r: at,
        room: own ? d.w : st.room,
        z: st.z + 1,
        rows: [],
        row: { u: 0, d: 0 },
        c: [],
      }).map((s) => {
        const rows = [...s.rows, s.row],
          up = rows[0].u,
          all = rows.reduce((h, r) => h + r.u + r.d, 0),
          width = s.r - at;
        const c = add(
          ended(s, true),
          cost.box({ width, height: all, room: own ? d.w : st.room, tall: d.h })
        );
        return d.h === undefined
          ? put(st, own ? d.w : width, up, all - up, c)
          : put(st, own ? d.w : width, d.h / 2, d.h / 2, c);
      });
    };
    return read(d, {
      x: 0,
      left: 0,
      r: 0,
      room: W,
      z: 0,
      rows: [],
      row: { u: 0, d: 0 },
      c: [],
    }).map((s) => {
      const height = [...s.rows, s.row].reduce((h, r) => h + r.u + r.d, 0);
      return add(
        ended(s, true),
        cost.box({ width: s.r, height, room: W, root: true })
      );
    });
  };
  const gen = (d) => {
    if (!d || !rnd(5))
      return leaf(
        1 + rnd(7),
        1 + rnd(3),
        undefined,
        rnd(4) ? {} : { cost: [rnd(3), rnd(3)] }
      );
    const a = gen(d - 1),
      b = gen(d - 1);
    return [
      () => beside(a, b),
      () => lines(a, b),
      () => branch(a, b, 1 + rnd(2)),
      () => wrap([a, b, gen(0)], leaf(rnd(2))),
      () => alt(beside(a, b), lines(a, b)),
      () => choose([lines(a, b), beside(a, b), leaf(3, 2)]),
      () =>
        box(row([a, b]), {
          w: rnd(2) ? 3 + rnd(9) : undefined,
          h: rnd(2) ? 1 + rnd(6) : undefined,
        }),
      () => edge(lines(a, beside(leaf(1), b)), rnd(3)),
    ][rnd(8)]();
  };
  const cnt = (d) =>
    d.t === "choose"
      ? d.xs.reduce((n, q) => n + cnt(q), 0)
      : [d.a, d.b].reduce((n, q) => (q ? n * cnt(q) : n), 1);
  const over = (g) => (r) => g(r.to.end, r.room) - g(r.from.end, r.room);
  const upE = [over(past), over((x, W) => Math.max(0, x - W)), over((x) => x)],
    anyE = [...upE, (r) => (r.to.end - r.room) ** 2, (r) => r.from.end % 3],
    up = [() => 1, (r) => 4 ** r.depth, (r) => r.end],
    any = [...up, (r) => (r.last ? 0 : (r.room - r.end) ** 2), (r) => -r.end],
    upB = [
      () => 0,
      (b) => b.height,
      (b) => b.height ** 2,
      (b) => Math.max(0, b.height - (b.tall ?? 9)),
      (b) => b.width,
    ],
    anyB = [...upB, (b) => -b.width, (b) => Math.abs(b.height - 2)];
  for (const [name, terms, grows, boxes, monotone] of [
    ["monotone", up, upE, upB, true],
    ["any", any, anyE, anyB, false],
  ]) {
    let N = 0,
      ok = 0;
    while (N < 1500) {
      const d = gen(4),
        n = cnt(d);
      if (n < 2 || n > 1500) continue;
      const pick = (l) => l[rnd(l.length)],
        f = Array.from({ length: 1 + rnd(3) }, () => [
          pick(terms),
          1 + rnd(5),
          pick(grows),
          rnd(4),
          pick(boxes),
          rnd(4),
        ]),
        cost = {
          monotone,
          reads: ["height", "width"],
          row: (r) => f.map(([p, a]) => a * p(r)),
          extend: (r) => f.map(([, , g, k]) => k * g(r)),
          box: (r) => f.map(([, , , , b, k]) => k * b(r)),
        },
        W = 3 + rnd(25);
      N++;
      const same = near(solve(d, W, cost).cost, best(list(d, W, cost)));
      ok += same;
      if (!same && process.env.SHOW)
        console.log(
          solve(d, W, cost).cost,
          solve(d, W, cost, { keepAll: true }).cost,
          best(list(d, W, cost))
        );
    }
    console.log(`random ${name} costs`, { N, exact: ok });
  }
}
// 7. What a part would take up at every width: its room is the scale. Words on rows against filling each row in turn
{
  let ok = 0;
  const N = 300;
  for (let q = 0; q < N; q++) {
    const ws = Array.from({ length: 2 + rnd(12) }, () => 1 + rnd(9)),
      fill = (W) => {
        let rows = 1,
          x = 0;
        for (const w of ws) {
          if (x && x + 1 + w > W) {
            rows++;
            x = w;
          } else x += (x ? 1 : 0) + w;
        }
        return rows;
      };
    const words = wrap(
        ws.map((w) => leaf(w, 1)),
        leaf(1),
        br()
      ),
      { pieces } = solve(box(words, { w: data(1) }), 1e9, {
        ...chart(),
        reads: ["height"],
        box: (b) => (b.root ? [0, b.height] : []),
      });
    let good = true;
    for (let W = Math.max(...ws) + 0.5; W < 80; W += 1) {
      const least = Math.min(
        ...pieces
          .filter((m) => m.lo <= W && W <= m.hi && at(m.c[0] ?? 0, W) < 1e-6)
          .map((m) => at(m.c[1] ?? 0, W))
      );
      good &&= least === fill(W);
    }
    ok += good;
  }
  console.log("height at every width", { N, exact: ok });
}
// 8. speed on the nested call used before, and one paragraph under two costs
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
    const s = solve(nest(n), W, pep);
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
    const out = [];
    for (const { d, y } of places(m)) out[y] = (out[y] ?? "") + d.s;
    return out.map((r) => r.trimEnd());
  };
  for (const [k, cost] of Object.entries({ pep, even })) {
    const s = solve(wrap(words.map((w) => v(w + " "))), 7, cost);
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
    even
  );
  console.log("\nparagraph of 100 words:", p.ms, "ms");
}
for (const n of [1000, 5000]) {
  const s = solve(
    wrap(
      Array.from({ length: n }, () => leaf(1 + rnd(9))),
      leaf(1)
    ),
    80,
    even
  );
  console.log(`paragraph of ${n} words:`, s.ms, "ms");
}
