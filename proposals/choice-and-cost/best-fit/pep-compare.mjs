// Port of PrettyExpressive's resolver (core.rkt / printer.ml): text, nl, concat, choice, align. No `full`, no memo weights.
let id = 0;
const mk = (t, o, nl) => ({ t, ...o, nl, id: id++ });
const text = (s) => mk("text", { s, w: s.length }, 0),
  NL = () => mk("nl", {}, 1),
  cat = (a, b) => mk("cat", { a, b }, a.nl + b.nl),
  alt = (a, b) => mk("alt", { a, b }, Math.max(a.nl, b.nl)),
  align = (d) => mk("align", { d }, d.nl);
const beside = (a, b) => cat(a, align(b)),
  above = (a, b) => align(cat(cat(a, NL()), b));
const le = (p, q) => p[0] < q[0] || (p[0] === q[0] && p[1] <= q[1]),
  plus = (p, q) => [p[0] + q[0], p[1] + q[1]];
const tcost = (W, c, l) => {
  const s = c + l;
  if (s <= W) return [0, 0];
  const m = Math.max(W, c),
    a = m - W,
    b = s - m;
  return [b * (2 * a + b), 0];
};
export function pep(root, W, L, heur = "nl") {
  let steps = 0;
  const memo = new Map();
  const T = (nl, f) => {
      let v,
        done = false;
      return { nl, force: () => (done ? v : ((done = true), (v = f()))) };
    },
    isT = (x) => !Array.isArray(x),
    one = (x) => (isT(x) ? x.force() : x[0]);
  const dom = (p, q) => p.l <= q.l && le(p.c, q.c);
  const merge = (A, B) => {
    if (isT(A) && isT(B)) return heur === "nl" ? (A.nl >= B.nl ? A : B) : A;
    if (isT(B)) return A;
    if (isT(A)) return B;
    const o = [];
    let i = 0,
      j = 0;
    while (i < A.length && j < B.length) {
      if (dom(A[i], B[j])) j++;
      else if (dom(B[j], A[i])) i++;
      else if (A[i].l > B[j].l) o.push(A[i++]);
      else o.push(B[j++]);
    }
    return [...o, ...A.slice(i), ...B.slice(j)];
  };
  const J = (x, y) => ({ l: y.l, c: plus(x.c, y.c) });
  const res = (d, c, i) => {
    if (c > L || i > L) return raw(d, c, i);
    const k = d.id * 4e6 + i * 2000 + c;
    let v = memo.get(k);
    if (!v) {
      v = raw(d, c, i);
      memo.set(k, v);
    }
    return v;
  };
  const core = (d, c, i) => {
    steps++;
    switch (d.t) {
      case "text":
        return [{ l: c + d.w, c: tcost(W, c, d.w) }];
      case "nl":
        return [{ l: i, c: [0, 1] }];
      case "align":
        return res(d.d, c, c);
      case "alt":
        return merge(res(d.a, c, i), res(d.b, c, i));
      case "cat": {
        const A = res(d.a, c, i);
        if (isT(A))
          return T(d.nl, () => {
            const x = A.force();
            return J(x, one(res(d.b, x.l, i)));
          });
        return A.map((x) => {
          const B = res(d.b, x.l, i);
          if (isT(B)) return T(d.nl, () => J(x, B.force()));
          const o = [];
          let best = J(x, B[0]);
          for (const y of B.slice(1)) {
            const cur = J(x, y);
            if (!le(cur.c, best.c)) o.push(best);
            best = cur;
          }
          o.push(best);
          return o;
        }).reduceRight((r, a) => (r === null ? a : merge(a, r)), null);
      }
    }
  };
  const raw = (d, c, i) =>
    (d.t === "text" ? c + d.w : c) > L || i > L
      ? T(d.nl, () => one(core(d, c, i)))
      : core(d, c, i);
  const R = res(root, 0, 0);
  const m = one(R);
  return { c: m.c, taint: isT(R), steps };
}
function all(d, c, i, W) {
  switch (d.t) {
    case "text":
      return [{ l: c + d.w, c: tcost(W, c, d.w) }];
    case "nl":
      return [{ l: i, c: [0, 1] }];
    case "align":
      return all(d.d, c, c, W);
    case "alt":
      return [...all(d.a, c, i, W), ...all(d.b, c, i, W)];
    case "cat":
      return all(d.a, c, i, W).flatMap((x) =>
        all(d.b, x.l, i, W).map((y) => ({ l: y.l, c: plus(x.c, y.c) }))
      );
  }
}
let seed = 11;
const rnd = (n) => {
  seed = (seed * 1103515245 + 12345) & 0x7fffffff;
  return (seed >> 8) % n;
};
const cnt = (d) =>
  d.t === "alt"
    ? cnt(d.a) + cnt(d.b)
    : d.t === "cat"
      ? cnt(d.a) * cnt(d.b)
      : d.t === "align"
        ? cnt(d.d)
        : 1;
const gen = (d) => {
  if (!d || !rnd(5)) return text("x".repeat(1 + rnd(7)));
  const k = rnd(4),
    a = gen(d - 1),
    b = gen(d - 1);
  return k === 0
    ? beside(a, b)
    : k === 1
      ? above(a, b)
      : rnd(2)
        ? alt(beside(a, b), above(a, b))
        : alt(above(a, b), beside(a, b));
};
const seq = (x) => x.reduceRight((r, a) => beside(a, r)),
  col = (x) => x.reduceRight((r, a) => above(a, r));
const call = (f, xs) => {
  const n = xs.length - 1,
    h = seq(xs.map((a, i) => beside(a, text(i < n ? ", " : ")")))),
    v = col(xs.map((a, i) => beside(a, text(i < n ? "," : ")"))));
  return alt(
    beside(text(f + "("), alt(h, v)),
    above(text(f + "("), beside(text("  "), alt(h, v)))
  );
};
const genCall = (d) =>
  !d || !rnd(4)
    ? text("x".repeat(1 + rnd(12)))
    : call(
        "f".repeat(1 + rnd(6)),
        Array.from({ length: 1 + rnd(2) }, () => genCall(d - 1))
      );
const same = (a, b) => a[0] === b[0] && a[1] === b[1];
for (const [name, g, n] of [
  ["random", () => gen(4), 4000],
  ["calls", () => genCall(3), 1500],
]) {
  const r = {
    fits: 0,
    overflows: 0,
    paperLeft_ok: 0,
    real_ok: 0,
    noLimit_ok: 0,
    fits_ok: 0,
    extra: [],
  };
  let N = 0,
    tries = 0;
  while (N < n && tries++ < n * 20) {
    const d = g();
    if (cnt(d) > 4000 || cnt(d) < 2) continue;
    const W = name === "calls" ? 6 + rnd(24) : 3 + rnd(22),
      L = Math.floor(W * 1.2);
    N++;
    const b = all(d, 0, 0, W)
      .map((x) => x.c)
      .reduce((p, q) => (le(p, q) ? p : q));
    const R = pep(d, W, L),
      U = pep(d, W, 1999);
    if (!same(U.c, b)) throw "nolimit wrong";
    if (b[0] === 0) {
      r.fits++;
      r.fits_ok += same(R.c, b);
    } else {
      r.overflows++;
      r.noLimit_ok++;
      r.real_ok += same(R.c, b);
      r.paperLeft_ok += same(pep(d, W, L, "left").c, b);
      if (!same(R.c, b)) r.extra.push(R.c[0] / b[0]);
    }
  }
  r.extra.sort((a, b) => a - b);
  r.medianExtraOverflowWhenWrong = r.extra[r.extra.length >> 1]?.toFixed(2);
  r.worst = r.extra.at(-1)?.toFixed(1);
  delete r.extra;
  console.log(name, r);
}
const nest = (d) => (d ? call("f", [nest(d - 1), nest(d - 1)]) : text("abc"));
for (const d of [3, 5, 7])
  for (const [W] of [[80], [20]]) {
    const e = nest(d);
    for (const [n, L] of [
      ["1.2x", Math.floor(1.2 * W)],
      ["none", 1999],
    ]) {
      const t = performance.now(),
        x = pep(e, W, L);
      console.log(
        `${2 ** d} leaves, room ${W}, limit ${n}: cost ${x.c} steps ${x.steps} ${(performance.now() - t).toFixed(0)}ms`
      );
    }
  }
const fillw = (ws) =>
  ws
    .slice(1)
    .reduce(
      (a, w) => alt(cat(a, text(" " + w)), cat(cat(a, NL()), text(w))),
      text(ws[0])
    );
{
  const ws = Array.from({ length: 2000 }, () => "x".repeat(1 + rnd(9)));
  for (const L of [96, 1999]) {
    const e = fillw(ws),
      t = performance.now(),
      x = pep(e, 80, L);
    console.log(
      "fill 2000 words limit",
      L,
      x.c,
      x.steps,
      (performance.now() - t).toFixed(0) + "ms"
    );
  }
}
