// One choice solver, generic in the cost and in what sits inside it.
// A row has an end, and whatever else the cost asks to have summed along it (`sums`). A cost is any of:
//   sums: ["stretch", ...]  the numbers to add up along a row. Any item, gap or break may carry them, by name
//   extend({ from, to, room }) -> list of numbers, charged as a row grows. `from` and `to` are rows: { end, ...sums }
//   row({ end, ...sums, room, height, depth, last, broke, prev }) -> list of numbers, charged when a row closes.
//     `broke` is the break that closed it. `prev` is what `carry` said about the row before
//   carry(the same) -> a number or string the next row's `prev` gets. Layouts that differ in it are kept apart
//   whole({ width, height, room }) -> list of numbers, charged once for the finished layout
//   option(i) -> list of numbers, charged when a choice takes alternative i
// Lists are added place by place and compared in order. A cost may also say:
//   reads: ["height"]   row looks at heights
//   monotone: true      growing by the same amount never costs less further right (PEP asks the same of `text`), and closing
//                       a row that ends sooner, or is shorter, never costs more
//   nonneg: true        the first number charged is never negative, so the search can try with 0 of it first, then allow more
let id = 0;
const mk = (t, o) => ({ t, ...o, id: id++ });
// more: sums such as { stretch: 2 }, and `above`, how much of h is above the line (half if not given)
export const leaf = (w, h = 1, s, more) => mk("leaf", { ...more, w, h, s }),
  beside = (a, b) => mk("beside", { a, b }),
  alt = (a, b) => mk("alt", { a, b });
export const lines = (a, b) => mk("lines", { a, b }); // text: close a's row, start b at the same left edge
export const branch = (a, b, k = 2) => mk("branch", { a, b, k }); // railroad: a over b in brackets k wide; their rows are one level deeper
export const solved = (run) => mk("solved", { run }); // a layout another solver makes: run({ start, room }) -> { w, h, cost }
// a box w wide with rows of its own, which have w as their room. It hangs from the line of the row it is in
export const cell = (w, a) => mk("cell", { w, a });
// rows of items. gaps[i] sits after item i: { stay: { w, ...sums }, brk: { w, ...sums, next, ... } }. `stay` is there when the
// row goes on. When it breaks, `brk.w` (a hyphen) ends this row, `brk.next` starts the next one, and the cost gets `brk`.
// A gap may also have `must: "stay"` or `must: "break"`, which takes the choice away.
export const wrap = (xs, gaps = []) => mk("wrap", { xs, gaps });
export const add = (p, q) => {
  const n = Math.max(p.length, q.length),
    o = [];
  for (let i = 0; i < n; i++) o.push((p[i] ?? 0) + (q[i] ?? 0));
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
const parts = (d) => d.xs ?? [d.a, d.b].filter(Boolean);
// The choices a layout made, and the same description with those choices taken: nothing in it is left to choose.
// `again` is a description built the same way as `d`, perhaps with other sizes.
export function decided(d, m, again = d) {
  const picks = new Map(),
    breaks = new Map();
  const go = (m) => {
    if (m.at !== undefined) {
      if (!breaks.has(m.of)) breaks.set(m.of, new Set());
      breaks.get(m.of).add(m.at);
    }
    if (!Array.isArray(m.t)) return;
    if (m.t[0] === "pick") picks.set(m.t[2], m.t[3]);
    else if (m.t[2]) go(m.t[2]);
    go(m.t[1]);
  };
  go(m);
  const take = (d, e) => {
    if (d.t === "alt") return picks.get(d) ? take(d.b, e.b) : take(d.a, e.a);
    if (d.t === "wrap")
      return wrap(
        d.xs.map((x, i) => take(x, e.xs[i])),
        d.xs.slice(1).map((_, i) => ({
          ...e.gaps[i],
          must: breaks.get(d)?.has(i) ? "break" : "stay",
        }))
      );
    if (!d.a) return e;
    return mk(d.t, {
      ...e,
      a: take(d.a, e.a),
      ...(d.b && { b: take(d.b, e.b) }),
    });
  };
  return take(d, again);
}
// Where a layout put its leaves: { d, x, y }, y at the line of the leaf's row.
export function places(m, x = 0, y = m.up, out = []) {
  if (!Array.isArray(m.t)) out.push({ d: m.t, x: x + m.from, y });
  else if (m.t[0] === "pick") places(m.t[1], x, y, out);
  else if (m.t[0] === "cell") places(m.t[1], x + m.from, y, out);
  else {
    const [kind, a, b] = m.t;
    places(a, x, y, out);
    places(b, x, y + (kind === "beside" ? a.y : a.dn + b.up), out);
  }
  return out;
}
// A layout m: { end, s, prev } is its open row, s its sums, and hu/hd that row's height above/below the line; x is the
// exit, y the exit's drop; r the right edge; up/dn the whole box about the entry; c the cost so far.
// `limit`: give up, and return null, if the first number of the cost has to be more than this
export function solve(
  root,
  room,
  cost,
  stop = 20000,
  keepAll = false,
  limit = Infinity
) {
  const t0 = Date.now(),
    mono = !!cost.monotone,
    opt = cost.option ?? (() => []),
    rowCost = cost.row ?? (() => []);
  const names = cost.sums ?? [],
    zeros = names.map(() => 0);
  const tall = (cost.reads ?? []).includes("height");
  let steps = 0,
    most = 0,
    memo,
    budget,
    refused; // the least first number among the layouts the budget turned away
  const readsRight = (d, top, seen = new Set()) => {
    if (seen.has(d)) return false;
    seen.add(d);
    if (d.t === "branch" || (d.t === "wrap" && !top)) return true;
    return parts(d).some((q) => readsRight(q, false, seen));
  };
  // compare only what something later reads: the open row and the exit always, the right edge if a branch or an inner wrap
  // is present, heights if the cost reads them
  const right = cost.whole || readsRight(root, true) ? ["r"] : [],
    heights = tall ? ["up", "dn", "hu", "hd"] : [];
  const openKeys = ["end", "x", ...right, ...heights],
    closedKeys = [...right, ...(tall ? ["up", "dn"] : [])];
  const within = (m) => {
    if ((m.c[0] ?? 0) <= budget) return true;
    refused = Math.min(refused, m.c[0]);
    return false;
  };
  const prune = (a, keys, same) => {
    a = a.filter(within);
    if (keepAll || a.length < 2) return a;
    const g = new Map();
    for (const m of a) {
      let k = m.prev + "," + m.s;
      for (const q of same) k += "," + m[q];
      const l = g.get(k);
      if (l) l.push(m);
      else g.set(k, [m]);
    }
    const out = [];
    for (const l of g.values()) {
      l.sort((p, q) => {
        let d = cmp(p.c, q.c);
        for (let i = 0; !d && i < keys.length; i++) d = p[keys[i]] - q[keys[i]];
        return d;
      });
      const k = [];
      for (const m of l)
        if (
          !k.some((p) =>
            keys.every((q) => (mono ? p[q] <= m[q] : p[q] === m[q]))
          )
        )
          k.push(m);
      out.push(...k);
    }
    return out;
  };
  // what must be equal, not just no worse: a wider layout can be the better one when `whole` reads the width
  const equal = cost.whole ? ["r"] : [],
    level = [...equal, ...(tall ? ["y"] : [])],
    pruneOpen = (a) =>
      prune(a, openKeys, mono ? level : [...level, "end", "x"]),
    pruneClosed = (a) => prune(a, closedKeys, equal);
  const named = (s) => {
    const o = {};
    for (let i = 0; i < names.length; i++) o[names[i]] = s[i];
    return o;
  };
  const grow = (from, to) =>
    cost.extend
      ? cost.extend({
          from: { ...named(from.s), end: from.end },
          to: { ...named(to.s), end: to.end },
          room: from.room,
        })
      : [];
  const summed = (s, item) => s.map((v, i) => v + (item[names[i]] ?? 0));
  const start = (end, prev, room) => ({ end, s: zeros, prev, room });
  // add a gap or a break's own piece to the open row of m
  const more = (m, item) => {
    const to = { ...m, end: m.end + (item.w ?? 0), s: summed(m.s, item) };
    return {
      ...to,
      x: to.end,
      r: Math.max(m.r, to.end),
      c: add(m.c, grow(m, to)),
    };
  };
  const close = (m, depth, last, broke) => {
    const row = {
      ...named(m.s),
      end: m.end,
      room: m.room,
      height: m.hu + m.hd,
      depth,
      last,
      broke,
      prev: m.prev,
    };
    return { c: add(m.c, rowCost(row)), prev: cost.carry?.(row) };
  };
  // the open row the next item continues, once the exit has moved to x
  const at = (m) =>
    m.x > m.end
      ? { ...m, end: m.x, c: add(m.c, grow(m, { ...m, end: m.x })) }
      : m;
  const join = (a, b) => ({
    ...b,
    y: a.y + b.y,
    r: Math.max(a.r, b.r),
    up: Math.max(a.up, b.up - a.y),
    dn: Math.max(a.dn, b.dn + a.y),
    hu: b.y ? b.hu : Math.max(a.hu, b.hu),
    hd: b.y ? b.hd : Math.max(a.hd, b.hd),
    c: add(a.c, b.c),
    t: ["beside", a, b],
  });
  const under = (a, b, c) => {
    const dy = a.dn + b.up;
    return {
      ...b,
      y: dy + b.y,
      r: Math.max(a.r, b.r),
      up: a.up,
      dn: dy + b.dn,
      c: add(c, b.c),
      t: ["under", a, b],
    };
  };
  // the best layouts of d placed into the open row R, z levels deep
  const S = (d, R, z) => {
    const k = `${d.id},${R.end},${R.s},${R.prev},${R.room},${z}`;
    let v = memo.get(k);
    if (v) return v;
    if (Date.now() - t0 > stop) throw Error("time");
    steps++;
    v = pruneOpen(raw(d, R, z));
    most = Math.max(most, v.length);
    memo.set(k, v);
    return v;
  };
  const box = (d, R, w, h, c = [], item) => {
    const m = {
      from: R.end,
      end: R.end + w,
      s: item ? summed(R.s, item) : R.s,
      prev: R.prev,
      room: R.room,
      x: R.end + w,
      y: 0,
      r: R.end + w,
      up: h / 2,
      dn: h / 2,
      hu: h / 2,
      hd: h / 2,
      t: d,
    };
    m.c = add(grow(R, m), c);
    return m;
  };
  const raw = (d, R, z) => {
    switch (d.t) {
      case "leaf": {
        const m = box(d, R, d.w, d.h, [], d);
        if (d.above !== undefined) {
          m.up = m.hu = d.above;
          m.dn = m.hd = d.h - d.above;
        }
        return [m];
      }
      case "cell": {
        // the box is w wide whatever is in it, and as tall as its rows
        return S(d.a, start(0, undefined, d.w), z).map((a) => {
          const m = box(d, R, d.w, 0, close(a, z, true).c);
          m.up = m.hu = a.up;
          m.dn = m.hd = a.dn;
          m.t = ["cell", a];
          return m;
        });
      }
      case "solved": {
        const q = d.run({ start: R.end, room: R.room });
        return [box(d, R, q.w, q.h, q.cost, q)];
      }
      case "alt":
        return [d.a, d.b].flatMap((q, i) =>
          S(q, R, z).map((m) => ({
            ...m,
            c: add(m.c, opt(i)),
            t: ["pick", m, d, i],
          }))
        );
      case "beside":
        return S(d.a, R, z).flatMap((m) => {
          const a = at(m);
          return S(d.b, a, z).map((b) => join(a, b));
        });
      case "lines":
        return S(d.a, R, z).flatMap((a) => {
          const { c, prev } = close(a, z, false);
          return S(d.b, start(R.end, prev, R.room), z).map((b) =>
            under(a, b, c)
          );
        });
      case "branch": {
        const inner = start(R.end + d.k, undefined, R.room),
          B = S(d.b, inner, z + 1).map((b) => [b, close(b, z + 1, true).c]);
        return S(d.a, inner, z + 1).flatMap((a) => {
          const ca = close(a, z + 1, true).c;
          return B.map(([b, cb]) => {
            const m = box(
              d,
              R,
              Math.max(a.r, b.r) + d.k - R.end,
              0,
              add(ca, cb)
            );
            m.up = m.hu = a.up;
            m.dn = m.hd = a.dn + b.up + b.dn;
            m.t = ["branch", a, b];
            return m;
          });
        });
      }
      case "wrap": {
        // before[i]: the closed rows that end just before item i
        const n = d.xs.length,
          before = Array.from({ length: n }, () => []),
          out = [];
        const finish = (p, m) => (p ? under(p, m, p.c) : m);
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
              ? start(R.end + (d.gaps[i - 1]?.brk?.next ?? 0), prev, R.room)
              : R;
            let row = S(d.xs[i], from, z);
            for (let j = i; row.length; j++) {
              if (j === n - 1) {
                for (const m of row)
                  for (const p of closed) {
                    const q = finish(p, m);
                    out.push({ ...q, x: q.r });
                  }
                break;
              }
              const { stay = {}, brk = {}, must } = d.gaps[j] ?? {};
              for (const m of must === "stay" ? [] : row) {
                const ended = more(m, { w: brk.w }),
                  { c, prev: next } = close(ended, z, false, brk);
                for (const p of closed) {
                  const q = {
                    ...finish(p, { ...ended, c }),
                    prev: next,
                    at: j,
                    of: d,
                  };
                  if (within(q)) before[j + 1].push(q);
                }
              }
              if (must === "break") break;
              row = pruneOpen(
                row.flatMap((m) => {
                  const a = more(at(m), stay);
                  return S(d.xs[j + 1], a, z).map((b) => join(a, b));
                })
              );
            }
          }
        }
        return out;
      }
    }
  };
  // Raise the budget until the best layout found is within it. What was refused then costs more than that layout.
  for (
    budget = cost.nonneg && !keepAll ? 0 : Infinity;
    ;
    budget = Math.max(2 * refused, 4 * budget)
  ) {
    memo = new Map();
    refused = Infinity;
    let best;
    for (const m of S(root, start(0, undefined, room), 0)) {
      const closed = close(m, 0, true).c,
        c = cost.whole
          ? add(closed, cost.whole({ width: m.r, height: m.up + m.dn, room }))
          : closed;
      if (!best || cmp(c, best.c) < 0) best = { c, m };
    }
    const first = best ? (best.c[0] ?? 0) : Infinity;
    if (first <= budget || (best && refused === Infinity))
      return first <= limit
        ? { cost: best.c, m: best.m, steps, most, ms: Date.now() - t0 }
        : null;
    if (Math.min(refused, first) > limit) return null;
  }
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
