// One choice solver, generic in the cost and in what sits inside it.
// A row has a natural end, and how far it can stretch and shrink. A cost is any of:
//   extend({ from, to, room }) -> list of numbers, charged as a row grows. `from` and `to` are rows: { end, stretch, shrink }
//   row({ end, stretch, shrink, room, height, depth, last, broke, prev }) -> list of numbers, charged when a row closes.
//     `broke` is the break that closed it. `prev` is what `carry` said about the row before
//   carry(the same) -> a number or string the next row's `prev` gets. Layouts that differ in it are kept apart
//   option(i) -> list of numbers, charged when a choice takes alternative i
// Lists are added place by place and compared in order. A cost may also say:
//   reads: ["height"]   row looks at heights
//   monotone: true      growing by the same amount never costs less further right (PEP asks the same of `text`), and closing
//                       a row that ends sooner, or is shorter, never costs more
//   nonneg: true        the first number charged is never negative, so the search can try with 0 of it first, then allow more
let id = 0;
const mk = (t, o) => ({ t, ...o, id: id++ });
export const leaf = (w, h = 1, s) => mk("leaf", { w, h, s }),
  beside = (a, b) => mk("beside", { a, b }),
  alt = (a, b) => mk("alt", { a, b });
export const lines = (a, b) => mk("lines", { a, b }); // text: close a's row, start b at the same left edge
export const branch = (a, b, k = 2) => mk("branch", { a, b, k }); // railroad: a over b in brackets k wide; their rows are one level deeper
export const solved = (run) => mk("solved", { run }); // a layout another solver makes: run({ start, room }) -> { w, h, cost }
// rows of items. gaps[i] sits after item i: { stay: { w, stretch, shrink }, brk: { w, next, ... } }. `stay` is there when the
// row goes on. When it breaks, `brk.w` (a hyphen) ends this row, `brk.next` starts the next one, and the cost gets `brk`.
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
// A layout m: { end, stretch, shrink, prev } is its open row, and hu/hd that row's height above/below the line; x is the
// exit, y the exit's drop; r the right edge; up/dn the whole box about the entry; c the cost so far.
export function solve(root, room, cost, stop = 20000, keepAll = false) {
  const t0 = Date.now(),
    mono = !!cost.monotone,
    opt = cost.option ?? (() => []),
    rowCost = cost.row ?? (() => []);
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
    return (d.xs ?? (d.a ? [d.a, d.b] : [])).some((q) =>
      readsRight(q, false, seen)
    );
  };
  // compare only what something later reads: the open row and the exit always, the right edge if a branch or an inner wrap
  // is present, heights if the cost reads them
  const right = readsRight(root, true) ? ["r"] : [],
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
      let k = "" + m.prev;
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
  const flex = ["stretch", "shrink", ...(tall ? ["y"] : [])],
    pruneOpen = (a) => prune(a, openKeys, mono ? flex : [...flex, "end", "x"]),
    pruneClosed = (a) => prune(a, closedKeys, []);
  const grow = (from, to) =>
    cost.extend ? cost.extend({ from, to, room }) : [];
  const start = (end, prev) => ({ end, stretch: 0, shrink: 0, prev });
  // add w (and stretch, shrink) to the open row of m
  const more = (m, { w = 0, stretch = 0, shrink = 0 }) => {
    if (!w && !stretch && !shrink) return m;
    const to = {
      ...m,
      end: m.end + w,
      stretch: m.stretch + stretch,
      shrink: m.shrink + shrink,
    };
    return {
      ...to,
      x: to.end,
      r: Math.max(m.r, to.end),
      c: add(m.c, grow(m, to)),
    };
  };
  const close = (m, depth, last, broke) => {
    const row = {
      end: m.end,
      stretch: m.stretch,
      shrink: m.shrink,
      room,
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
    const k = `${d.id},${R.end},${R.stretch},${R.shrink},${R.prev},${z}`;
    let v = memo.get(k);
    if (v) return v;
    if (Date.now() - t0 > stop) throw Error("time");
    steps++;
    v = pruneOpen(raw(d, R, z));
    most = Math.max(most, v.length);
    memo.set(k, v);
    return v;
  };
  const box = (d, R, w, h, c = []) => {
    const m = {
      end: R.end + w,
      stretch: R.stretch,
      shrink: R.shrink,
      prev: R.prev,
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
      case "leaf":
        return [box(d, R, d.w, d.h)];
      case "solved": {
        const q = d.run({ start: R.end, room });
        return [box(d, R, q.w, q.h, q.cost)];
      }
      case "alt":
        return [d.a, d.b].flatMap((q, i) =>
          S(q, R, z).map((m) => ({ ...m, c: add(m.c, opt(i)) }))
        );
      case "beside":
        return S(d.a, R, z).flatMap((m) => {
          const a = at(m);
          return S(d.b, a, z).map((b) => join(a, b));
        });
      case "lines":
        return S(d.a, R, z).flatMap((a) => {
          const { c, prev } = close(a, z, false);
          return S(d.b, start(R.end, prev), z).map((b) => under(a, b, c));
        });
      case "branch": {
        const inner = start(R.end + d.k),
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
              ? start(R.end + (d.gaps[i - 1]?.brk?.next ?? 0), prev)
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
              const { stay = {}, brk = {} } = d.gaps[j] ?? {};
              for (const m of row) {
                const ended = more(m, { w: brk.w }),
                  { c, prev: next } = close(ended, z, false, brk);
                for (const p of closed) {
                  const q = {
                    ...finish(p, { ...ended, c }),
                    prev: next,
                    at: j,
                  };
                  if (within(q)) before[j + 1].push(q);
                }
              }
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
    for (const m of S(root, start(0), 0)) {
      const { c } = close(m, 0, true);
      if (!best || cmp(c, best.c) < 0) best = { c, m };
    }
    if (best && ((best.c[0] ?? 0) <= budget || refused === Infinity))
      return { cost: best.c, m: best.m, steps, most, ms: Date.now() - t0 };
  }
}
// squared overflow past what the row can shrink, a piece at a time
const past = (row, room) => Math.max(0, row.end - row.shrink - room) ** 2;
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
