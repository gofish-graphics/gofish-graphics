// One layout solver, with choices and a data scale.
//
// A LENGTH is a number of pixels, or a line in the chart's scale: data(k, b) is k * scale + b.
//
// A LAYOUT is placed at an entry, in a row that may already have something on it, and has an exit, where the next part goes.
// Its sizes and costs are lengths, and hold on a range of scales, lo to hi. What a description stands for is the list of
// layouts worth having: at any one scale, the ones there that nothing else beats. So a description is a function from where
// it starts, its room and the scale to its best sizes and costs. Text is the case with no data-sized part.
//
// A COST is a list of numbers (or lengths), added place by place and compared in order. It says any of:
//   sums: ["stretch", ...]  numbers to add up along a row. Any item, gap or break may carry them, by name
//   extend({ from, to, room }) -> list, charged as a row grows. `from` and `to` are rows: { end, ...sums }
//   row({ end, ...sums, room, height, depth, last, broke, prev }) -> list, charged when a row closes. `broke` is the break
//     that closed it, if a wrap did. `prev` is what `carry` said about the row before
//   carry(the same) -> a number or string the next row's `prev` gets. Layouts that differ in it are kept apart
//   option(i) -> list, charged when a choice takes alternative i
//   box({ width, height, room, tall, root }) -> list, charged when a box is done: every cell, and the whole layout
//   reads: ["height", "width"]  `row` or `box` looks at heights, or `box` at the width
//   monotone: true      growing by the same amount never costs less further right (PEP asks the same of `text`), and closing
//                       a row that ends sooner, or is shorter, never costs more
//   nonneg: true        the first number charged is never negative, so the search can try with 0 of it first, then allow more
// A cost that may meet data-sized lengths works them out with plus, minus, times and max below, not with + and Math.max.

// ---------------- lengths
export const data = (k, b = 0) => (k ? { k, b } : b);
export const at = (f, s) => (typeof f === "number" ? f : f.k * s + f.b);
const num = (f) => typeof f === "number";
export const plus = (f, g) =>
  num(f) && num(g)
    ? f + g
    : data((f.k ?? 0) + (g.k ?? 0), (f.b ?? f) + (g.b ?? g));
export const times = (n, f) => (num(f) ? n * f : data(n * f.k, n * f.b));
export const minus = (f, g) =>
  num(f) && num(g) ? f - g : plus(f, times(-1, g));
const EPS = 1e-9;
const middle = (lo, hi) => (hi === Infinity ? lo + 1 : (lo + hi) / 2);
// The range being worked on. `max` answers for the whole range. If its two lengths cross inside it, it says so in `cuts`.
let now;
export const max = (f, g) => {
  if (num(f) && num(g)) return Math.max(f, g);
  const d = minus(f, g);
  if (num(d)) return d >= 0 ? f : g;
  const s = -d.b / d.k;
  if (s > now.lo + EPS * (1 + now.lo) && s < now.hi - EPS * (1 + s))
    now.cuts.push(s);
  return at(d, middle(now.lo, now.hi)) >= 0 ? f : g;
};
// Work out a layout on a range of scales, in parts: wherever a max changes sides, the range is cut and each part done again
const on = (lo, hi, work) => {
  now = { lo, hi, cuts: [] };
  const m = work();
  if (!now.cuts.length) {
    m.lo = lo;
    m.hi = hi;
    return [m];
  }
  const ends = [lo, ...now.cuts.sort((a, b) => a - b), hi],
    out = [];
  for (let i = 1; i < ends.length; i++)
    if (ends[i] - ends[i - 1] > EPS * (1 + ends[i - 1]))
      out.push(...on(ends[i - 1], ends[i], work));
  return out;
};
// the part of a range where f <= g: always one range
const below = (f, g, r) => {
  if (num(f) && num(g)) return f <= g ? r : null;
  const d = minus(f, g);
  if (num(d)) return d <= EPS ? r : null;
  const s = -d.b / d.k,
    q = d.k > 0 ? [r[0], Math.min(r[1], s)] : [Math.max(r[0], s), r[1]];
  return q[1] >= q[0] ? q : null;
};
const same = (f, g) => {
  if (num(f) && num(g)) return f === g;
  const d = minus(f, g);
  return num(d) && Math.abs(d) < EPS;
};
const name = (f) => (num(f) ? f : `${f.k}s${f.b}`);

// ---------------- descriptions
let id = 0;
const mk = (t, o) => ({ t, ...o, id: id++ });
// more: sums such as { stretch: 2 }, and `above`, how much of h is above the line (half if not given). s: for the drawing
export const leaf = (w, h = 1, s, more) => mk("leaf", { ...more, w, h, s }),
  beside = (a, b) => mk("beside", { a, b }), // b starts at a's exit
  choose = (xs) => mk("choose", { xs }),
  alt = (a, b) => choose([a, b]);
export const lines = (a, b) => mk("lines", { a, b }); // close a's row, start b at the same left edge
export const row = (xs) => xs.reduceRight((r, a) => beside(a, r)),
  stack = (xs) => xs.reduceRight((r, a) => lines(a, r));
export const priced = (cost, a) => mk("priced", { cost, a }); // a, which costs this list more
export const branch = (a, b, k = 2) => mk("branch", { a, b, k }); // railroad: a over b in brackets k wide; their rows are one level deeper
export const solved = (run) => mk("solved", { run }); // a layout another solver makes: run({ start, room }) -> { w, h, cost }
// A box w wide with rows of its own, which have w as their room. With h it is also that tall, and what is inside sits
// `align` of the way down it: 0 at the top, 1 at the bottom. Without h it is as tall as its rows, and hangs from the line.
export const cell = (w, a, { h, align = 0.5, s } = {}) =>
  mk("cell", { w, a, h, align, s });
// rows of items. gaps[i] sits after item i: { stay: { w, ...sums }, brk: { w, ...sums, next, ... } }. `stay` is there when the
// row goes on. When it breaks, `brk.w` (a hyphen) ends this row, `brk.next` starts the next one, and the cost gets `brk`.
export const wrap = (xs, gaps = []) => mk("wrap", { xs, gaps });
const parts = (d) => d.xs ?? [d.a, d.b].filter(Boolean);
const some = (d, is, seen = new Set()) =>
  !seen.has(d) &&
  (seen.add(d), is(d) || parts(d).some((q) => some(q, is, seen)));

// ---------------- costs
export const add = (p, q) => {
  const n = Math.max(p.length, q.length),
    o = [];
  for (let i = 0; i < n; i++) o.push(plus(p[i] ?? 0, q[i] ?? 0));
  return o;
};
export const cmp = (p, q) => {
  const n = Math.max(p.length, q.length);
  for (let i = 0; i < n; i++) {
    const d = (p[i] ?? 0) - (q[i] ?? 0);
    if (d) return d;
  }
  return 0;
};
const checked = (c) => {
  for (const f of c)
    if (num(f) ? Number.isNaN(f) : !(f?.k === f?.k && f?.b === f?.b))
      throw Error("this cost cannot take a data-sized length");
  return c;
};

// ---------------- the solver
// A layout m: { end, s, prev, room } is its open row, s its sums, and hu/hd that row's height above/below the line; x is the
// exit, y the exit's drop, 0 if `one` row; r the right edge; up/dn the whole box about the entry; c the cost so far.
export function solve(
  root,
  room,
  cost,
  { tall, stop = 20000, keepAll = false } = {}
) {
  const t0 = Date.now(),
    mono = !!cost.monotone,
    rowCost = cost.row ?? (() => []),
    names = cost.sums ?? [],
    zeros = names.map(() => 0);
  let steps = 0,
    most = 0,
    memo,
    budget,
    refused; // a first number the budget turned away
  // compare only what something later reads: the open row and the exit always, the right edge if a branch or an inner wrap
  // is present, heights if the cost or a box reads them
  const wide = cost.reads?.includes("width"),
    high =
      cost.reads?.includes("height") ||
      some(root, (d) => d.h !== undefined && d.t === "cell");
  const inner = (d) => some(d, (q) => q !== root && q.t === "wrap");
  const right =
      wide ||
      some(root, (d) => d.t === "branch" || (parts(d).length > 1 && inner(d)))
        ? ["r"]
        : [],
    heights = high ? ["up", "dn", "hu", "hd"] : [];
  // what must be equal, not just no worse: a wider layout can be the better one when `box` reads the width
  const equal = wide ? ["r"] : [],
    level = [...equal, ...(high ? ["y", "one"] : [])];
  const openKeys = ["end", "x", ...right, ...heights],
    openSame = mono ? level : [...level, "end", "x"],
    closedKeys = [...right, ...(high ? ["up", "dn"] : [])];
  const within = (m) => {
    const f = m.c[0] ?? 0;
    if (f === Infinity) return [];
    const r = below(f, budget, [m.lo, m.hi]);
    if (r && r[0] === m.lo && r[1] === m.hi) return [m];
    const past = at(f, middle(m.lo, m.hi));
    refused = Math.min(refused, past > budget ? past : budget + 1e-6);
    return r ? [{ ...m, lo: r[0], hi: r[1] }] : [];
  };
  // the part of their shared range where p is at least as good as q
  const beats = (p, q, keys) => {
    let r = [Math.max(p.lo, q.lo), Math.min(p.hi, q.hi)];
    if (r[1] < r[0]) return null;
    for (const k of keys)
      if (mono) {
        if (!(r = below(p[k], q[k], r))) return null;
      } else if (!same(p[k], q[k])) return null;
    for (let i = 0; i < Math.max(p.c.length, q.c.length); i++) {
      const f = p.c[i] ?? 0,
        g = q.c[i] ?? 0;
      if (!same(f, g)) return below(f, g, r);
    }
    return r;
  };
  const less = (q, r) => {
    const out = [];
    if (r[0] - q.lo > EPS * (1 + q.lo)) out.push({ ...q, hi: r[0] });
    if (q.hi - r[1] > EPS * (1 + r[1])) out.push({ ...q, lo: r[1] });
    return out;
  };
  const prune = (a, keys, equal) => {
    a = a.flatMap(within);
    if (keepAll || a.length < 2) return a;
    const g = new Map();
    for (const m of a) {
      let k = m.prev + "," + m.s.map(name);
      for (const q of equal)
        k += "," + name(num(m[q]) || m[q].b !== undefined ? m[q] : +m[q]);
      const l = g.get(k);
      if (l) l.push(m);
      else g.set(k, [m]);
    }
    const out = [];
    for (const l of g.values()) {
      if (l.length < 2) {
        out.push(...l);
        continue;
      }
      const s = new Map(l.map((m) => [m, middle(m.lo, m.hi)]));
      const varies = l.some(
        (m) =>
          m.lo > 0 ||
          m.hi < Infinity ||
          keys.some((k) => !num(m[k])) ||
          m.c.some((f) => !num(f))
      );
      l.sort((p, q) => {
        const n = Math.max(p.c.length, q.c.length);
        for (let i = 0; i < n; i++) {
          const d = at(p.c[i] ?? 0, s.get(p)) - at(q.c[i] ?? 0, s.get(q));
          if (d) return d;
        }
        for (const k of keys) {
          const d = at(p[k], s.get(p)) - at(q[k], s.get(q));
          if (d) return d;
        }
        return 0;
      });
      const kept = [];
      const cutBy = (by, q) => {
        let left = [q];
        for (const p of by) {
          left = left.flatMap((q) => {
            const r = beats(p, q, keys);
            return r ? less(q, r) : [q];
          });
          if (!left.length) break;
        }
        return left;
      };
      for (const m of l) {
        const left = cutBy(kept, m);
        // in order of cost, a later layout can only beat an earlier one if something varies with the scale
        if (varies && left.length)
          for (let i = kept.length - 1; i >= 0; i--) {
            const rest = cutBy(left, kept[i]);
            if (rest.length !== 1 || rest[0] !== kept[i])
              kept.splice(i, 1, ...rest);
          }
        kept.push(...left);
      }
      out.push(...kept);
    }
    return out;
  };
  const pruneOpen = (a) => prune(a, openKeys, openSame),
    pruneClosed = (a) => prune(a, closedKeys, equal);
  // work out a layout made of two, on the scales they share
  const both = (a, b, work) => {
    const lo = Math.max(a.lo, b.lo),
      hi = Math.min(a.hi, b.hi);
    if (hi < lo || (hi === lo && a.lo < a.hi && b.lo < b.hi)) return [];
    return on(lo, hi, work);
  };
  const named = (s) => {
    const o = {};
    for (let i = 0; i < names.length; i++) o[names[i]] = s[i];
    return o;
  };
  const summed = (s, item) => s.map((v, i) => plus(v, item[names[i]] ?? 0));
  const grow = (from, to) =>
    cost.extend
      ? checked(
          cost.extend({
            from: { ...named(from.s), end: from.end },
            to: { ...named(to.s), end: to.end },
            room: from.room,
          })
        )
      : [];
  const start = (end, prev, room) => ({ end, s: zeros, prev, room });
  // add a gap or a break's own piece to the open row of m
  const more = (m, item) => {
    const to = { ...m, end: plus(m.end, item.w ?? 0), s: summed(m.s, item) };
    to.x = to.end;
    to.r = max(m.r, to.end);
    to.c = add(m.c, grow(m, to));
    return to;
  };
  const close = (m, depth, last, broke) => {
    const row = {
      ...named(m.s),
      end: m.end,
      room: m.room,
      height: plus(m.hu, m.hd),
      depth,
      last,
      broke,
      prev: m.prev,
    };
    return {
      ...m,
      c: add(m.c, checked(rowCost(row))),
      prev: cost.carry?.(row),
    };
  };
  const done = (m, room, tall, root) =>
    cost.box
      ? checked(
          cost.box({ width: m.r, height: plus(m.up, m.dn), room, tall, root })
        )
      : [];
  // the open row the next item continues, once the exit has moved to x
  const go = (m) =>
    same(m.x, m.end)
      ? m
      : { ...m, end: m.x, c: add(m.c, grow(m, { ...m, end: m.x })) };
  const join = (a, b) => ({
    ...b,
    y: plus(a.y, b.y),
    one: a.one && b.one,
    r: max(a.r, b.r),
    up: max(a.up, minus(b.up, a.y)),
    dn: max(a.dn, plus(b.dn, a.y)),
    hu: b.one ? max(a.hu, b.hu) : b.hu,
    hd: b.one ? max(a.hd, b.hd) : b.hd,
    c: add(a.c, b.c),
    t: ["beside", a, b],
  });
  const under = (a, b) => {
    const dy = plus(a.dn, b.up);
    return {
      ...b,
      y: plus(dy, b.y),
      one: false,
      r: max(a.r, b.r),
      up: a.up,
      dn: plus(dy, b.dn),
      c: add(a.c, b.c),
      t: ["under", a, b],
    };
  };
  // the layouts of d worth having, placed into the open row R, z levels deep
  const S = (d, R, z) => {
    const k = `${d.id},${name(R.end)},${R.s.map(name)},${R.prev},${name(R.room)},${z}`;
    let v = memo.get(k);
    if (v) return v;
    if (Date.now() - t0 > stop) throw Error("time");
    steps++;
    v = pruneOpen(raw(d, R, z));
    most = Math.max(most, v.length);
    memo.set(k, v);
    return v;
  };
  // a box in the open row
  const box = (d, R, w, up, dn, c = [], item) => {
    const end = plus(R.end, w);
    const m = {
      from: R.end,
      end,
      s: item ? summed(R.s, item) : R.s,
      prev: R.prev,
      room: R.room,
      x: end,
      y: 0,
      one: true,
      r: end,
      up,
      dn,
      hu: up,
      hd: dn,
      t: d,
    };
    m.c = add(grow(R, m), c);
    return m;
  };
  const all = (f) => on(0, Infinity, f);
  const raw = (d, R, z) => {
    switch (d.t) {
      case "leaf": {
        const up = d.above ?? times(0.5, d.h);
        return all(() => box(d, R, d.w, up, minus(d.h, up), [], d));
      }
      case "solved": {
        const q = d.run({ start: R.end, room: R.room });
        return all(() =>
          box(d, R, q.w, times(0.5, q.h), times(0.5, q.h), q.cost, q)
        );
      }
      case "cell":
        // the box is w wide whatever is in it
        return S(d.a, start(0, undefined, d.w), z).flatMap((a) =>
          on(a.lo, a.hi, () => {
            const q = close(a, z, true),
              up = d.h === undefined ? a.up : times(0.5, d.h),
              dn = d.h === undefined ? a.dn : up;
            const m = box(
              d,
              R,
              d.w,
              up,
              dn,
              add(q.c, done(q, d.w, d.h, false))
            );
            m.t = ["cell", a, d];
            return m;
          })
        );
      case "choose":
        return d.xs.flatMap((q, i) =>
          S(q, R, z).map((m) => ({
            ...m,
            c: cost.option ? add(m.c, cost.option(i)) : m.c,
            t: ["pick", m, d, i],
          }))
        );
      case "priced":
        return S(d.a, R, z).map((m) => ({ ...m, c: add(m.c, d.cost) }));
      case "beside":
        return S(d.a, R, z).flatMap((m) =>
          on(m.lo, m.hi, () => ({ ...go(m) })).flatMap((a) =>
            S(d.b, a, z).flatMap((b) => both(a, b, () => join(a, b)))
          )
        );
      case "lines":
        return S(d.a, R, z).flatMap((m) =>
          on(m.lo, m.hi, () => close(m, z, false)).flatMap((a) =>
            S(d.b, start(R.end, a.prev, R.room), z).flatMap((b) =>
              both(a, b, () => under(a, b))
            )
          )
        );
      case "branch": {
        const inner = start(plus(R.end, d.k), undefined, R.room);
        const shut = (q) =>
          S(q, inner, z + 1).flatMap((m) =>
            on(m.lo, m.hi, () => close(m, z + 1, true))
          );
        const B = shut(d.b);
        return shut(d.a).flatMap((a) =>
          B.flatMap((b) =>
            both(a, b, () => {
              const m = box(
                d,
                R,
                minus(plus(max(a.r, b.r), d.k), R.end),
                a.up,
                plus(a.dn, plus(b.up, b.dn)),
                add(a.c, b.c)
              );
              m.t = ["branch", a, b];
              return m;
            })
          )
        );
      }
      case "wrap": {
        // before[i]: the closed rows that end just before item i
        const n = d.xs.length,
          before = Array.from({ length: n }, () => []),
          out = [];
        const after = (p, m) => (p ? both(p, m, () => under(p, m)) : [m]);
        for (let i = 0; i < n; i++) {
          const groups = new Map();
          if (!i) groups.set(R.prev, [null]);
          else
            for (const p of pruneClosed(before[i])) {
              const l = groups.get(p.prev);
              if (l) l.push(p);
              else groups.set(p.prev, [p]);
            }
          for (const [prev, closed] of groups) {
            const from = i
              ? start(plus(R.end, d.gaps[i - 1]?.brk?.next ?? 0), prev, R.room)
              : R;
            let row = S(d.xs[i], from, z);
            for (let j = i; row.length; j++) {
              if (j === n - 1) {
                for (const m of row)
                  for (const p of closed)
                    for (const q of after(p, m)) out.push({ ...q, x: q.r });
                break;
              }
              const { stay = {}, brk = {} } = d.gaps[j] ?? {};
              for (const m of row)
                for (const ended of on(m.lo, m.hi, () =>
                  close(brk.w ? more(m, { w: brk.w }) : m, z, false, brk)
                ))
                  for (const p of closed)
                    for (const q of after(p, ended))
                      before[j + 1].push(...within({ ...q, at: j }));
              row = pruneOpen(
                row.flatMap((m) =>
                  on(m.lo, m.hi, () => more(go(m), stay)).flatMap((a) =>
                    S(d.xs[j + 1], a, z).flatMap((b) =>
                      both(a, b, () => join(a, b))
                    )
                  )
                )
              );
            }
          }
        }
        return out;
      }
    }
  };
  // Raise the budget until there is a layout within it. What was refused then costs more than that layout.
  for (
    budget = cost.nonneg && !keepAll ? 0 : Infinity;
    ;
    budget = Math.max(2 * refused, 4 * budget)
  ) {
    memo = new Map();
    refused = Infinity;
    const pieces = S(root, start(0, undefined, room), 0)
      .flatMap((m) =>
        on(m.lo, m.hi, () => {
          const q = close(m, 0, true);
          return { ...q, prev: m.prev, c: add(q.c, done(q, room, tall, true)) };
        })
      )
      .flatMap(within);
    if (!pieces.length && refused < Infinity) continue;
    // the least cost, for a layout with no data-sized part
    let m;
    for (const p of pieces)
      if (
        !m ||
        cmp(
          p.c.map((f) => at(f, p.lo)),
          m.c.map((f) => at(f, m.lo))
        ) < 0
      )
        m = p;
    return { cost: m?.c, m, pieces, steps, most, ms: Date.now() - t0 };
  }
}
// The layouts worth having once a chart's box is known: from the cheapest, each with the largest scale it fits at. The first
// number of the cost is overflow, which is left out. If nothing fits at any scale, there are none.
export function scales({ pieces }) {
  const out = [];
  const all = pieces
    .filter((m) => at(m.c[0] ?? 0, middle(m.lo, m.hi)) <= EPS)
    .map((m) => ({
      scale: m.hi,
      cost: m.c.slice(1).map((f) => at(f, num(f) ? 0 : m.hi)),
      layout: m,
    }))
    .sort((a, b) => cmp(a.cost, b.cost) || b.scale - a.scale);
  for (const s of all)
    if (!out.length || s.scale > out.at(-1).scale + EPS) out.push(s);
  return out;
}
// Where the leaves of a layout are at one scale, and the cells that have an `s`: { d, x, y, w, h }, y at the top
export function places(m, s, x = 0, y = at(m.up, s), out = []) {
  const put = (d, w, up, h) =>
    out.push({
      d,
      x: x + at(m.from, s),
      y: y - at(up, s),
      w: at(w, s),
      h: at(h, s),
    });
  if (!Array.isArray(m.t)) put(m.t, m.t.w ?? 0, m.up, plus(m.up, m.dn));
  else {
    const [kind, a, b] = m.t;
    if (kind === "pick") places(a, s, x, y, out);
    else if (kind === "cell") {
      if (b.s) put(b, b.w, m.up, plus(m.up, m.dn));
      const slack =
        b.h === undefined ? 0 : at(b.h, s) - at(a.up, s) - at(a.dn, s);
      places(
        a,
        s,
        x + at(m.from, s),
        b.h === undefined ? y : y - at(m.up, s) + b.align * slack + at(a.up, s),
        out
      );
    } else {
      places(a, s, x, y, out);
      places(
        b,
        s,
        x,
        y + (kind === "beside" ? at(a.y, s) : at(a.dn, s) + at(b.up, s)),
        out
      );
    }
  }
  return out;
}
// squared overflow past what the row can shrink, a piece at a time
const past = (row, room) =>
  Math.max(0, row.end - (row.shrink ?? 0) - room) ** 2;
const overflow = (r) => [past(r.to, r.room) - past(r.from, r.room)];
export const Cost = {
  // then fewer lines
  pep: { monotone: true, nonneg: true, extend: overflow, row: () => [0, 1] },
  // then fewer, shallower wraps, then height
  railroad: {
    monotone: true,
    nonneg: true,
    reads: ["height"],
    extend: overflow,
    row: (r) => [0, 16 ** r.depth, r.depth ? 0 : r.height],
  },
  // then the least squared empty room, the last row free
  paragraph: {
    nonneg: true,
    extend: overflow,
    row: (r) => [0, r.last ? 0 : Math.max(0, r.room - r.end) ** 2],
  },
};
// A chart: overflow in either direction, then a price for each extra row of a wrap, and for each alternative passed over
export const chart = (option = 1) => {
  const over = (f, room) => max(0, minus(f, plus(room, EPS)));
  return {
    monotone: true,
    nonneg: true,
    reads: ["height"],
    extend: ({ from, to, room }) => [
      minus(over(to.end, room), over(from.end, room)),
    ],
    row: (r) => [0, r.broke ? 1 : 0],
    option: (i) => [0, option * i],
    box: ({ height, tall }) => [tall === undefined ? 0 : over(height, tall)],
  };
};
// Knuth and Plass, with the arithmetic and defaults of TeX. Lengths are in TeX's units (sp).
// fit: 0 very loose, 1 loose, 2 decent, 3 tight
export function knuthPlass({
  tolerance = 200,
  line = 10,
  clash = 10000,
  twoHyphens = 10000,
  endHyphen = 5000,
} = {}) {
  const badness = (t, s) => {
    if (!t) return 0;
    if (s <= 0) return 10000;
    const r =
      t <= 7230584
        ? Math.floor((t * 297) / s)
        : s >= 1663497
          ? Math.floor(t / Math.floor(s / 297))
          : t;
    return r > 1290 ? 10000 : Math.floor((r ** 3 + 131072) / 262144);
  };
  const look = (r) => {
    const gap = r.room - r.end;
    if (gap >= 0 && r.last) return { b: 0, fit: 2 };
    const b =
      gap >= 0
        ? badness(gap, r.stretch)
        : badness(Math.min(-gap, r.shrink), r.shrink);
    return { b, fit: b <= 12 ? 2 : gap < 0 ? 3 : b > 99 ? 0 : 1 };
  };
  return {
    nonneg: true,
    sums: ["stretch", "shrink"],
    extend: overflow,
    carry: (r) => look(r).fit + (r.broke?.hyphen ? 4 : 0),
    row: (r) => {
      const { b, fit } = look(r),
        before = (r.prev ?? 2) % 4,
        hyphens = (r.prev ?? 2) >= 4;
      return [
        0,
        Math.max(0, b - tolerance), // looser than TeX accepts
        (line + b >= 10000 ? 1e8 : (line + b) ** 2) +
          (r.broke?.penalty ?? 0) ** 2 +
          (hyphens && r.last
            ? endHyphen
            : hyphens && r.broke?.hyphen
              ? twoHyphens
              : 0) +
          (Math.abs(fit - before) > 1 ? clash : 0),
      ];
    },
  };
}
// Typst's cost, from its source (crates/typst-layout/src/inline/linebreak.rs). `spaces` counts what can be stretched past the
// normal limit, shared out and measured against half the font size. `gaps` counts the places the row could have broken: a
// last row without any is a lone word. A row that cannot shrink enough costs the same however
// much it runs over, and must break at the first chance.
export function typst({ size = 11, hyphen = 135, lone = 100 } = {}) {
  const over = (row, room) => row.end - row.shrink > room + 1e-6;
  const ratio = (r) => {
    const gap = Math.abs(r.room - r.end) < 1e-6 ? 0 : r.room - r.end;
    if (!gap) return 0;
    const q = gap / Math.max(0, gap > 0 ? r.stretch : r.shrink);
    return q > 1
      ? Math.min(10, 1 + (gap - r.stretch) / Math.max(1, r.spaces) / (size / 2))
      : q;
  };
  return {
    nonneg: true,
    sums: ["stretch", "shrink", "spaces", "gaps"],
    extend: ({ from, to, room }) => [
      over(from, room) && to.gaps > from.gaps
        ? Infinity
        : over(to, room) - over(from, room),
    ],
    carry: (r) => (r.broke?.dash ? 1 : 0),
    row: (r) => {
      const q = ratio(r),
        bad = over(r, r.room)
          ? 1e6
          : r.last && q >= 0
            ? 0
            : 100 * Math.abs(q) ** 3;
      const { dash, before = 5, after = 5 } = r.broke ?? {};
      const edge = Math.max(0, 5 - before) + Math.max(0, 5 - after);
      const penalty =
        (r.last && !r.gaps ? lone : 0) +
        (dash ? (1 + 0.15 * edge) * hyphen : 0) +
        (dash && r.prev ? hyphen : 0);
      return [0, (1 + bad + penalty) ** 2];
    },
  };
}
