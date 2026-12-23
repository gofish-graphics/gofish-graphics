// Layouts as functions of the chart's scale, and a choice between functions.
//
// A length is a line in the scale: { k, b } is k * scale + b. A layout is a list of pieces. A piece holds on a range of
// scales, lo to hi, where its sizes and costs are lines. At any one scale, the pieces that hold there are the layouts worth
// having: none is at least as good as another in width, height and cost. A layout with no choices has one piece on each
// range, which is the function GoFish has today.
//
// Costs are lists compared in order. The first number is overflow.
const line = (v) => (typeof v === "number" ? { k: 0, b: v } : v);
export const data = (k, b = 0) => ({ k, b });
export const at = (f, s) => (f.k ? f.k * s : 0) + f.b;
const plus = (f, g) => ({ k: f.k + g.k, b: f.b + g.b });
const less = (f, g) => ({ k: f.k - g.k, b: f.b - g.b });
const ZERO = line(0);
const EPS = 1e-9;
const flat = (f) => Math.abs(f.k) < EPS && Math.abs(f.b) < EPS;
const addCost = (p, q) => {
  const o = [];
  for (let i = 0; i < Math.max(p.length, q.length); i++)
    o.push(plus(p[i] ?? ZERO, q[i] ?? ZERO));
  return o;
};
const middle = (lo, hi) => (hi === Infinity ? lo + 1 : (lo + hi) / 2);
// lo to hi, cut wherever two lines of a pair cross: on each part one of each pair is the larger throughout
const cut = (lo, hi, pairs) => {
  const cuts = [];
  for (const [f, g] of pairs) {
    const d = less(f, g);
    if (Math.abs(d.k) < EPS) continue;
    const s = -d.b / d.k;
    if (s > lo + EPS * (1 + lo) && s < hi - EPS * (1 + s)) cuts.push(s);
  }
  cuts.sort((a, b) => a - b);
  const ends = [lo, ...cuts, hi];
  return ends
    .slice(1)
    .map((to, i) => [ends[i], to])
    .filter(([a, b], i) => !i || b - a > EPS * (1 + a));
};
const larger = (f, g, s) => (at(f, s) >= at(g, s) ? f : g);
// the part of [lo, hi] where f <= g
const under = (f, g, [lo, hi]) => {
  const d = less(f, g);
  if (Math.abs(d.k) < EPS) return d.b <= EPS ? [lo, hi] : null;
  const s = -d.b / d.k;
  const r = d.k > 0 ? [lo, Math.min(hi, s)] : [Math.max(lo, s), hi];
  return r[1] >= r[0] ? r : null;
};
// the part of p and q's shared range where p is at least as good as q in everything: always one range
const beats = (p, q) => {
  let r = [Math.max(p.lo, q.lo), Math.min(p.hi, q.hi)];
  if (r[1] < r[0]) return null;
  for (const n of ["w", "up", "dn"])
    if (!(r = under(p[n], q[n], r))) return null;
  for (let i = 0; i < Math.max(p.c.length, q.c.length); i++) {
    const f = p.c[i] ?? ZERO,
      g = q.c[i] ?? ZERO;
    if (!flat(less(f, g))) return under(f, g, r);
  }
  return r;
};
// Keep what is worth having at each scale. A piece loses the ranges where another beats it.
const worth = (pieces) => {
  const kept = [];
  const order = (m) => m.c.map((f) => at(f, middle(m.lo, m.hi)));
  const sorted = pieces
    .map((m) => [order(m), m])
    .sort(([p], [q]) => {
      for (let i = 0; i < Math.max(p.length, q.length); i++) {
        const d = (p[i] ?? 0) - (q[i] ?? 0);
        if (d) return d;
      }
      return 0;
    })
    .map(([, m]) => m);
  const minus = (q, r) => {
    const wide = q.hi - q.lo > EPS * (1 + q.lo),
      out = [];
    if (r[0] - q.lo > EPS * (1 + q.lo)) out.push({ ...q, hi: r[0] });
    if (q.hi - r[1] > EPS * (1 + r[1])) out.push({ ...q, lo: r[1] });
    return wide || !out.length ? out : [q];
  };
  for (const m of sorted) {
    let left = [m];
    for (const p of kept)
      left = left.flatMap((q) => {
        const r = beats(p, q);
        return r ? minus(q, r) : [q];
      });
    if (!left.length) continue;
    for (let i = kept.length - 1; i >= 0; i--) {
      const old = kept[i];
      let rest = [old];
      for (const p of left)
        rest = rest.flatMap((q) => {
          const r = beats(p, q);
          return r ? minus(q, r) : [q];
        });
      if (rest.length !== 1 || rest[0] !== old) kept.splice(i, 1, ...rest);
    }
    kept.push(...left);
  }
  return kept;
};
const shared = (a, b) => {
  const lo = Math.max(a.lo, b.lo),
    hi = Math.min(a.hi, b.hi);
  return hi >= lo ? [lo, hi] : null;
};
const pairs = (A, B, join) => {
  const out = [];
  for (const a of A)
    for (const b of B) {
      const r = shared(a, b);
      if (r) out.push(...join(a, b, r));
    }
  return out;
};

// ---------------- descriptions. `s` is anything the drawing wants to know
export const box = (w, h, s, above) => {
  const H = line(h),
    up = above === undefined ? { k: H.k / 2, b: H.b / 2 } : line(above);
  return { t: "box", w: line(w), up, dn: less(H, up), s };
};
export const row = (xs) => ({ t: "row", xs }); // side by side, on one line
export const stack = (xs) => ({ t: "stack", xs }); // one under another
// a w by h box with a layout inside it, which runs over if it needs more. h may be left out: as tall as what is inside
export const cell = (w, a, { h, above, s } = {}) => ({
  t: "cell",
  w: line(w),
  h: h === undefined ? h : line(h),
  above: line(above ?? 0),
  a,
  s,
});
// rows of items in a box w wide. Every row after the first costs `price`
export const wrap = (w, xs, { gap = 0, price = 1 } = {}) => ({
  t: "wrap",
  w: line(w),
  xs,
  gap: line(gap),
  price,
});
export const choose = (xs, price = () => 0) => ({ t: "choose", xs, price }); // alternative i costs price(i)

// ---------------- the function a description stands for
export function layouts(root, { runOver = false } = {}) {
  const memo = new Map();
  let most = 0;
  // cost of what `need` takes past `room`, on the parts of a range where that is one line
  const past = (m, need, room, rest = []) =>
    cut(m.lo, m.hi, [[need, room]]).flatMap(([lo, hi]) => {
      const s = middle(lo, hi),
        d = less(need, room),
        over = at(d, s) > EPS;
      if (over && !runOver) {
        // it may still fit exactly at one end of the range
        return [lo, hi]
          .filter((e) => e < Infinity && at(d, e) <= EPS)
          .map((e) => ({
            ...m,
            lo: e,
            hi: e,
            c: addCost(m.c, [ZERO, ...rest]),
          }));
      }
      return [{ ...m, lo, hi, c: addCost(m.c, [over ? d : ZERO, ...rest]) }];
    });
  const beside = (a, b, [lo, hi], gap = ZERO) =>
    cut(lo, hi, [
      [a.up, b.up],
      [a.dn, b.dn],
    ]).map(([lo, hi]) => {
      const s = middle(lo, hi);
      return {
        lo,
        hi,
        w: plus(plus(a.w, gap), b.w),
        up: larger(a.up, b.up, s),
        dn: larger(a.dn, b.dn, s),
        c: addCost(a.c, b.c),
        t: ["beside", a, b, gap],
      };
    });
  const below = (a, b, [lo, hi], price = []) =>
    cut(lo, hi, [[a.w, b.w]]).map(([lo, hi]) => ({
      lo,
      hi,
      w: larger(a.w, b.w, middle(lo, hi)),
      up: a.up,
      dn: plus(a.dn, plus(b.up, b.dn)),
      c: addCost(addCost(a.c, b.c), price),
      t: ["below", a, b],
    }));
  const of = (d) => {
    let v = memo.get(d);
    if (!v) {
      v = worth(raw(d));
      most = Math.max(most, v.length);
      memo.set(d, v);
    }
    return v;
  };
  const raw = (d) => {
    switch (d.t) {
      case "box":
        return [
          { lo: 0, hi: Infinity, w: d.w, up: d.up, dn: d.dn, c: [ZERO], t: d },
        ];
      case "row":
        return d.xs.map(of).reduce((A, B) => worth(pairs(A, B, beside)));
      case "stack":
        return d.xs.map(of).reduce((A, B) => worth(pairs(A, B, below)));
      case "choose":
        return d.xs.flatMap((x, i) =>
          of(x).map((m) => ({
            ...m,
            c: addCost(m.c, [ZERO, line(d.price(i))]),
            t: ["pick", m, d, i],
          }))
        );
      case "cell":
        return of(d.a).flatMap((a) => {
          const m = { ...a, t: ["cell", a, d] };
          const sized = (m) => ({
            ...m,
            w: d.w,
            ...(d.h && { up: d.above, dn: less(d.h, d.above) }),
          });
          return past(m, a.w, d.w)
            .flatMap((q) => (d.h ? past(q, plus(a.up, a.dn), d.h) : [q]))
            .map(sized);
        });
      case "wrap": {
        const n = d.xs.length,
          before = Array.from({ length: n + 1 }, () => []);
        for (let i = 0; i < n; i++) {
          const closed = i ? (before[i] = worth(before[i])) : [null];
          let line_ = of(d.xs[i]);
          for (let j = i; line_.length; ) {
            const rows = worth(
              line_
                .flatMap((m) => past(m, m.w, d.w))
                .map((m) => ({ ...m, w: d.w }))
            );
            for (const p of closed)
              before[j + 1].push(
                ...(p
                  ? pairs([p], rows, (a, b, r) =>
                      below(a, b, r, [ZERO, line(d.price)])
                    )
                  : rows)
              );
            if (++j === n) break;
            // a row that never fits will not fit with more on it
            if (!runOver && !rows.length) break;
            line_ = worth(
              pairs(line_, of(d.xs[j]), (a, b, r) => beside(a, b, r, d.gap))
            );
          }
        }
        return before[n];
      }
    }
  };
  const pieces = of(root);
  return { pieces, most };
}
// Everything worth having once the chart's box is known: the layouts by cost, each with the largest scale it fits at. If
// nothing fits at any scale, the one that runs over least.
export function best(root, W, H) {
  const whole = cell(W, root, { h: H });
  let { pieces, most } = layouts(whole);
  const runsOver = !pieces.length;
  if (runsOver) ({ pieces, most } = layouts(whole, { runOver: true }));
  const price = (m) => at(m.c[1] ?? ZERO, middle(m.lo, m.hi));
  const all = pieces
    .map((m) => ({
      scale: runsOver ? m.lo : m.hi,
      from: m.lo,
      cost: price(m),
      layout: m,
    }))
    .sort((a, b) => a.cost - b.cost || b.scale - a.scale);
  const steps = [];
  for (const s of runsOver ? all.slice(0, 1) : all)
    if (!steps.length || s.scale > steps.at(-1).scale + EPS) steps.push(s);
  return { steps, pieces, most, runsOver };
}
// where the boxes of a layout are at one scale: { d, x, y, w, h }, y at the top
export function places(m, s, x = 0, y = at(m.up, s), out = []) {
  const put = (d, w, up, dn) =>
    out.push({ d, x, y: y - at(up, s), w: at(w, s), h: at(up, s) + at(dn, s) });
  if (!Array.isArray(m.t)) put(m.t, m.w, m.up, m.dn);
  else {
    const [kind, a, b, gap] = m.t;
    if (kind === "pick") places(a, s, x, y, out);
    else if (kind === "cell") {
      if (b.s) put(b, m.w, m.up, m.dn);
      places(a, s, x, b.h ? y - at(m.up, s) + at(a.up, s) : y, out);
    } else {
      places(a, s, x, y, out);
      if (kind === "beside") places(b, s, x + at(a.w, s) + at(gap, s), y, out);
      else places(b, s, x, y + at(a.dn, s) + at(b.up, s), out);
    }
  }
  return out;
}
