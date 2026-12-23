// One rule for text and railroads: a part has a box, an entry and an exit; the next part's entry goes at this part's exit.
// solve(d, c): the layouts of d entered at column c that nothing beats. m = {x: exit x, r: right edge, up, dn: extent about the entry, y: exit drop, o: squared overflow}
let id = 0;
const mk = (t, o) => ({ t, ...o, id: id++ });
export const leaf = (w, h = 1) => mk("leaf", { w, h }),
  beside = (a, b) => mk("beside", { a, b }),
  alt = (a, b) => mk("alt", { a, b });
export const lines = (a, b) => mk("lines", { a, b }); // text: b under a, exit at b's exit
export const branch = (a, b, k = 2) => mk("branch", { a, b, k }); // railroad: b under a, inside brackets k wide, exit level with a at the right edge
export const wrap = (xs) => mk("wrap", { xs }); // rows, exit at the right edge of the last row
const text = (W, c, w) => {
  const s = c + w;
  if (s <= W) return 0;
  const m = Math.max(W, c),
    a = m - W,
    b = s - m;
  return b * (2 * a + b);
};
const under = (a, b) => {
  const dy = a.dn + b.up;
  return { r: Math.max(a.r, b.r), up: a.up, dn: dy + b.dn, dy, o: a.o + b.o };
};
const J = {
  beside: (a, b) => ({
    x: b.x,
    r: Math.max(a.r, b.r),
    up: Math.max(a.up, b.up - a.y),
    dn: Math.max(a.dn, b.dn + a.y),
    y: a.y + b.y,
    o: a.o + b.o,
  }),
  lines: (a, b) => {
    const u = under(a, b);
    return { x: b.x, r: u.r, up: u.up, dn: u.dn, y: u.dy + b.y, o: u.o };
  },
  branch: (a, b, k, W) => {
    const u = under(a, b);
    return {
      x: u.r + k,
      r: u.r + k,
      up: u.up,
      dn: u.dn,
      y: a.y,
      o: u.o + text(W, u.r, k),
    };
  },
  rows: (a, b) => {
    const u = under(a, b);
    return { x: u.r, r: u.r, up: u.up, dn: u.dn, y: u.dy + b.y, o: u.o };
  },
};
const leafM = (d, c, W) => ({
  x: c + d.w,
  r: c + d.w,
  up: d.h / 2,
  dn: d.h / 2,
  y: 0,
  o: text(W, c, d.w),
});
const F = ["o", "x", "r", "up", "dn"];
function prune(a) {
  const g = new Map();
  for (const m of a) {
    let l = g.get(m.y);
    if (!l) g.set(m.y, (l = []));
    l.push(m);
  }
  const out = [];
  for (const l of g.values()) {
    l.sort(
      (p, q) =>
        p.o - q.o || p.x - q.x || p.r - q.r || p.up - q.up || p.dn - q.dn
    );
    const k = [];
    for (const m of l)
      if (
        !k.some(
          (p) =>
            p.o <= m.o &&
            p.x <= m.x &&
            p.r <= m.r &&
            p.up <= m.up &&
            p.dn <= m.dn
        )
      )
        k.push(m);
    out.push(...k);
  }
  return out;
}
export function solve(root, W, stop = 8000) {
  const memo = new Map(),
    t0 = Date.now();
  let steps = 0,
    most = 0;
  const S = (d, c) => {
    const k = d.id * 1e5 + c;
    let v = memo.get(k);
    if (v) return v;
    if (Date.now() - t0 > stop) throw Error("time");
    steps++;
    v = prune(raw(d, c));
    most = Math.max(most, v.length);
    memo.set(k, v);
    return v;
  };
  const raw = (d, c) => {
    switch (d.t) {
      case "leaf":
        return [leafM(d, c, W)];
      case "alt":
        return [...S(d.a, c), ...S(d.b, c)];
      case "beside":
        return S(d.a, c).flatMap((a) => S(d.b, a.x).map((b) => J.beside(a, b)));
      case "lines": {
        const B = S(d.b, c);
        return S(d.a, c).flatMap((a) => B.map((b) => J.lines(a, b)));
      }
      case "branch": {
        const B = S(d.b, c + d.k);
        return S(d.a, c + d.k).flatMap((a) =>
          B.map((b) => J.branch(a, b, d.k, W))
        );
      }
      case "wrap": {
        const n = d.xs.length,
          tail = Array(n + 1);
        for (let i = n - 1; i >= 0; i--) {
          let row = S(d.xs[i], c),
            all = [];
          for (let j = i; ; ) {
            if (j === n - 1) {
              all.push(...row.map((m) => ({ ...m, x: m.r })));
              break;
            }
            for (const a of row)
              for (const b of tail[j + 1]) all.push(J.rows(a, b));
            j++;
            row = prune(
              row.flatMap((a) => S(d.xs[j], a.x).map((b) => J.beside(a, b)))
            );
          }
          tail[i] = prune(all);
        }
        return tail[0];
      }
    }
  };
  const R = S(root, 0);
  const best = R.map((m) => [m.o, m.up + m.dn]).reduce((p, q) =>
    q[0] < p[0] || (q[0] === p[0] && q[1] < p[1]) ? q : p
  );
  return { best, steps, most, ms: Date.now() - t0 };
}
function all(d, c, W) {
  switch (d.t) {
    case "leaf":
      return [leafM(d, c, W)];
    case "alt":
      return [...all(d.a, c, W), ...all(d.b, c, W)];
    case "beside":
      return all(d.a, c, W).flatMap((a) =>
        all(d.b, a.x, W).map((b) => J.beside(a, b))
      );
    case "lines":
    case "branch": {
      const k = d.t === "branch" ? d.k : 0,
        B = all(d.b, c + k, W);
      return all(d.a, c + k, W).flatMap((a) =>
        B.map((b) => J[d.t](a, b, k, W))
      );
    }
    case "wrap": {
      const go = (i) => {
        let o = [],
          row = all(d.xs[i], c, W);
        for (let j = i; ; ) {
          if (j === d.xs.length - 1) {
            o.push(...row.map((m) => ({ ...m, x: m.r })));
            return o;
          }
          const T = go(j + 1);
          for (const a of row) for (const b of T) o.push(J.rows(a, b));
          j++;
          row = row.flatMap((a) =>
            all(d.xs[j], a.x, W).map((b) => J.beside(a, b))
          );
        }
      };
      return go(0);
    }
  }
}
let seed = 5;
const rnd = (n) => {
  seed = (seed * 1103515245 + 12345) & 0x7fffffff;
  return (seed >> 8) % n;
};
const cnt = (d) =>
  d.t === "leaf"
    ? 1
    : d.t === "alt"
      ? cnt(d.a) + cnt(d.b)
      : d.t === "wrap"
        ? d.xs.reduce((p, x) => p * cnt(x), 1) * 2 ** (d.xs.length - 1)
        : cnt(d.a) * cnt(d.b);
const gen = (d) => {
  if (!d || !rnd(5)) return leaf(1 + rnd(7), 1 + rnd(3));
  switch (rnd(6)) {
    case 0:
      return beside(gen(d - 1), gen(d - 1));
    case 1:
      return lines(gen(d - 1), gen(d - 1));
    case 2:
      return branch(gen(d - 1), gen(d - 1), 1 + rnd(2));
    case 3:
      return wrap(
        Array.from({ length: 2 + rnd(2) }, () => gen(d - 2 > 0 ? d - 2 : 0))
      );
    default: {
      const a = gen(d - 1),
        b = gen(d - 1);
      return alt(beside(a, b), lines(a, b));
    }
  }
};
{
  let N = 0,
    ok = 0,
    ov = 0,
    okv = 0;
  const t = Date.now();
  while (N < 4000 && Date.now() - t < 15000) {
    const d = gen(4);
    const n = cnt(d);
    if (n > 3000 || n < 2) continue;
    const W = 3 + rnd(25),
      b = all(d, 0, W)
        .map((m) => [m.o, m.up + m.dn])
        .reduce((p, q) =>
          q[0] < p[0] || (q[0] === p[0] && q[1] < p[1]) ? q : p
        ),
      s = solve(d, W).best;
    N++;
    const e = b[0] === s[0] && b[1] === s[1];
    ok += e;
    if (b[0] > 0) {
      ov++;
      okv += e;
    }
  }
  console.log("mixed text and railroad parts", {
    N,
    exact: ok,
    mustOverflow: ov,
    exactThere: okv,
  });
}
// grammar-shaped diagrams: sequences that wrap, holding tokens, options and loops. widths in units of 10 px
const size = (d) =>
  d.t === "leaf"
    ? 1
    : d.t === "wrap"
      ? 1 + d.xs.reduce((p, x) => p + size(x), 0)
      : 1 + size(d.a) + size(d.b);
const gram = (n) => {
  if (n <= 2) return leaf(3 + rnd(10), 2);
  const k = Math.min(n - 1, 2 + rnd(5));
  let left = n - 1;
  const xs = [];
  while (left > 0 && xs.length < k) {
    const m =
      xs.length === k - 1
        ? left
        : Math.max(1, Math.min(left, 1 + rnd(Math.ceil((2 * n) / k))));
    left -= m;
    xs.push(
      m < 3
        ? leaf(3 + rnd(10), 2)
        : (() => {
            const p = 1 + rnd(m - 2);
            return branch(gram(p), gram(m - 1 - p), 2);
          })()
    );
  }
  return wrap(xs);
};
for (const n of [13, 38, 74, 100, 180]) {
  const r = [];
  for (let i = 0; i < 3; i++) {
    const d = gram(n);
    let s;
    try {
      s = solve(d, 60, 3000);
      r.push(`${size(d)} parts: ${s.ms} ms, frontier ${s.most}`);
    } catch (e) {
      r.push(`${size(d)} parts: over 3 s`);
    }
  }
  console.log(r.join(" | "));
}
