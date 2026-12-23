// One layout solver, with choices and scales.
//
// A LENGTH is a number of pixels, or a line in the scale of the box it is in: data(k, b) is k * scale + b.
//
// A DESCRIPTION is a sequence of parts, read like text. Each part goes at the end of the row the last one left open.
//   leaf(w, h)     a thing w wide and h tall
//   br()           ends the row and starts the next one at the left edge
//   beside(a, b)   a, then b
//   choose([...])  any one of these
//   edge(a)        a, with the left edge moved to where a starts
//   box(a)         a as one thing. What follows goes to its right, on its first row. A box can have a size, and a scale
// Everything else is written with these. A wrap is a row with a choice between a gap and a break at each place.
//
// A LAYOUT of a part holds on a range of scales, lo to hi. What a part stands for is the list of layouts worth having: at any
// one scale, the ones there that nothing else beats. So a part is a function from where it starts, its room and the scale to
// its best sizes and costs. Text is the case with no scale in it.
//
// A COST is a list of numbers (or lengths), added place by place and compared in order. Any leaf or break can carry one, as
// `cost`. The rest is charged by the cost given to `solve`, which can say any of:
//   extend({ from, to, room }) -> list, as a row grows. `from` and `to` are rows: { end, ...sums }
//   row({ end, ...sums, room, fill, depth, last, broke, prev }) -> list, when a row ends. `broke` is the break that ended it,
//     `prev` is what `carry` said about the row before, and `fill` is how far its springs moved to fill the room
//     A box with its own scale only knows its room once its rows are done, so their `room` is Infinity
//   carry(the same) -> a number or string the next row's `prev` gets. Layouts that differ in it are kept apart
//   box({ width, height, room, tall, scale, root }) -> list, when a box is done, and for the whole layout
//   sums: ["spaces", ...]       more numbers to add up along a row. Any leaf can carry them, by name
//   reads: ["height", "width"]  `box` looks at these
//   monotone: true      growing by the same amount never costs less further right (PEP asks the same of `text`), and a row or
//                       a box that is smaller never costs more
//   nonneg: true        the first number charged is never negative, so the search can try with 0 of it first, then allow more
// A cost that may meet lengths with a scale in them works them out with plus, minus, times and max, not with + and Math.max.

// ---------------- lengths
export const data = (k, b = 0) => (k ? { k, b } : b);
const num = (f) => typeof f === "number";
export const at = (f, s) => (num(f) ? f : f.k * s + f.b);
export const plus = (f, g) =>
  num(f) && num(g)
    ? f + g
    : data((f.k ?? 0) + (g.k ?? 0), (f.b ?? f) + (g.b ?? g));
export const times = (n, f) => (num(f) ? n * f : data(n * f.k, n * f.b));
export const minus = (f, g) =>
  num(f) && num(g) ? f - g : plus(f, times(-1, g));
const through = (f, g) => (num(f) ? f : plus(times(f.k, g), f.b)); // f at a scale that is itself a length
const EPS = 1e-9;
const settled = (f) => (num(f) && Math.abs(f) < 1e-7 ? 0 : f); // rounding left over where two lines cross
const middle = (lo, hi) => (hi === Infinity ? lo + 1 : (lo + hi) / 2);
// The range being worked on. `max` answers for the whole range. If its two lengths cross inside it, it says so in `cuts`.
let now;
export const max = (f, g) => {
  if (num(f) && num(g)) return f > g ? f : g;
  const d = minus(f, g);
  if (num(d)) return d >= 0 ? f : g;
  const s = -d.b / d.k;
  if (s > now.lo + EPS * (1 + now.lo) && s < now.hi - EPS * (1 + s))
    now.cuts.push(s);
  return at(d, middle(now.lo, now.hi)) >= 0 ? f : g;
};
export const min = (f, g) => times(-1, max(times(-1, f), times(-1, g)));
// Work out a layout on a range of scales, in parts: wherever a max changes sides, the range is cut and each part done again
const on = (lo, hi, work, out = []) => {
  now = { lo, hi, cuts: [] };
  const m = work(),
    { cuts } = now;
  if (!cuts.length) {
    m.lo = lo;
    m.hi = hi;
    out.push(m);
    return out;
  }
  cuts.sort((a, b) => a - b).push(hi);
  for (const s of cuts)
    if (s - lo > EPS * (1 + lo)) {
      on(lo, s, work, out);
      lo = s;
    }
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

// ---------------- descriptions
let id = 0;
const mk = (t, o) => ({ t, ...o, id: id++ });
// `more`: above (how much of h is above the line, half if not given), cost, stretch and shrink (a spring: how much wider or
// narrower it can get), and any of the cost's sums. s: for the drawing. For a leaf another solver lays out, `run` answers
// { start, room } with { w, h, cost, ... }.
export const leaf = (w, h = 0, s, more) => mk("leaf", { ...more, w, h, s }),
  solved = (run, s) => mk("leaf", { run, s, h: 0 }),
  br = (more) => mk("br", { ...more }),
  beside = (a, b) => mk("beside", { a, b }),
  choose = (xs) => mk("choose", { xs }),
  edge = (a, by) => mk("edge", { a, by }), // by: how far past the old left edge, instead of where a starts
  // w: its room, and its width whatever is in it. h: its height; what is inside sits `align` of the way down, 0 at the top and
  // 1 at the bottom. fit: it has a scale of its own, as large as fits
  box = (a, { w, h, align = 0.5, fit = false, s } = {}) =>
    mk("box", { a, w, h, align, fit, s });
// written with those
export const row = (xs) => xs.reduceRight((r, a) => beside(a, r)),
  lines = (a, b, more) => edge(row([a, br(more), b])),
  stack = (xs) => xs.reduceRight((r, a) => lines(a, r)),
  alt = (a, b) => choose([a, b]),
  priced = (cost, a) => beside(leaf(0, 0, undefined, { cost }), a),
  // the first is free, the second costs n, the third 2n
  prefer = (n, xs) => choose(xs.map((x, i) => (i ? priced([0, n * i], x) : x))),
  // rows of parts, with a gap or a break between each two
  wrap = (xs, gap = leaf(0), brk = br()) =>
    edge(row(xs.flatMap((x, i) => (i ? [choose([gap, brk]), x] : [x])))),
  // a railroad branch: a over b, in brackets k wide
  branch = (a, b, k = 2) => row([leaf(k), box(lines(a, b)), leaf(k)]);
const some = (d, is, seen = new Set()) =>
  !seen.has(d) &&
  (seen.add(d),
  is(d) || (d.xs ?? [d.a, d.b]).some((q) => q && some(q, is, seen)));

// ---------------- costs
export const add = (p, q) => {
  if (!q?.length) return p;
  if (!p.length) return q;
  const n = Math.max(p.length, q.length),
    o = Array(n);
  for (let i = 0; i < n; i++) o[i] = plus(p[i] ?? 0, q[i] ?? 0);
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
    if (num(f) ? f !== f : !(f?.k === f?.k && f?.b === f?.b))
      throw Error("this cost cannot take a length with a scale in it");
  return c;
};
const FREE = [];
const DEEP = 400;
class Deep {
  constructor(d, R) {
    this.d = d;
    this.R = R;
  }
}

// ---------------- the solver
// Where a part starts, R: { end, s } the open row and its sums, { left, room, z } its left edge, room and depth, and `prev`.
// A layout m of it: { end, s, prev } where it leaves off, r its right edge, c its cost. Its rows: `one` if it never breaks,
// then u/d is the height above/below the line of its only row. If it breaks, u/d is its first row, U/D its last, which stays
// open, and `mid` the height of the rows between. So putting two parts together joins the last row of one with the first
// row of the other.
export function solve(
  root,
  room,
  cost,
  { stop = 20000, keepAll = false } = {}
) {
  const t0 = Date.now(),
    mono = !!cost.monotone,
    springs = some(root, (d) => d.stretch || d.shrink),
    names = [
      ...new Set([
        ...(springs ? ["stretch", "shrink"] : []),
        ...(cost.sums ?? []),
      ]),
    ],
    zeros = names.map(() => 0),
    seen = new Set(),
    shared = new Set(); // parts used in two places
  some(root, (d) => {
    for (const q of d.xs ?? [d.a, d.b])
      if (q) (seen.has(q) ? shared : seen).add(q);
    return false;
  });
  let depth = 0,
    steps = 0,
    most = 0,
    budget,
    refused, // a first number the budget turned away
    memo,
    spots; // left edge, room and depth, by number
  // compare only what something later reads
  const wide = cost.reads?.includes("width"),
    high =
      cost.reads?.includes("height") ||
      some(root, (d) => d.t === "box" && d.h !== undefined),
    right =
      wide || some(root, (d) => d.t === "box" && (d.fit || d.w === undefined));
  const upTo = [
      ...(right && !(wide && !mono) ? ["r"] : []),
      ...(high ? ["u", "d", "mid", "U", "D"] : []),
      ...(mono ? ["end"] : []),
    ],
    equal = [...(mono ? [] : ["end"]), ...(wide && !mono ? ["r"] : [])];
  const within = (m, out) => {
    const f = m.c[0] ?? 0;
    if (f === Infinity) return;
    const r = below(f, budget, [m.lo, m.hi]);
    if (r && r[0] === m.lo && r[1] === m.hi) return void out.push(m);
    const past = at(f, middle(m.lo, m.hi));
    refused = Math.min(refused, past > budget ? past : budget + 1e-6);
    if (r) out.push({ ...m, lo: r[0], hi: r[1] });
  };
  const alike = (p, q) => {
    if (p.prev !== q.prev || (high && p.one !== q.one)) return false;
    for (let i = 0; i < names.length; i++)
      if (!same(p.s[i], q.s[i])) return false;
    for (const k of equal) if (!same(p[k], q[k])) return false;
    return true;
  };
  // the part of their shared range where p is at least as good as q
  const beats = (p, q) => {
    let r = [Math.max(p.lo, q.lo), Math.min(p.hi, q.hi)];
    if (r[1] < r[0]) return null;
    for (const k of upTo)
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
  const less = (q, r, out) => {
    if (r[0] - q.lo > EPS * (1 + q.lo)) out.push({ ...q, hi: r[0] });
    if (q.hi - r[1] > EPS * (1 + r[1])) out.push({ ...q, lo: r[1] });
  };
  const cutBy = (by, q) => {
    let left = [q];
    for (const p of by) {
      let next = left;
      for (const [i, q] of left.entries()) {
        const r = beats(p, q);
        if (r) {
          if (next === left) next = left.slice(0, i);
          less(q, r, next);
        } else if (next !== left) next.push(q);
      }
      left = next;
      if (!left.length) break;
    }
    return left;
  };
  const prune = (all) => {
    const a = [];
    for (const m of all) within(m, a);
    if (keepAll || a.length < 2) return a;
    const groups = [];
    for (const m of a) {
      const g = groups.find((g) => alike(g[0], m));
      if (g) g.push(m);
      else groups.push([m]);
    }
    const out = [];
    for (const l of groups) {
      if (l.length < 2) {
        out.push(l[0]);
        continue;
      }
      const varies = l.some(
        (m) =>
          m.lo > 0 ||
          m.hi < Infinity ||
          !num(m.end) ||
          upTo.some((k) => !num(m[k])) ||
          !m.c.every(num)
      );
      const value = new Map(
        l.map((m) => {
          const s = middle(m.lo, m.hi);
          return [
            m,
            varies
              ? [m.c.map((f) => at(f, s)), upTo.map((k) => at(m[k], s))]
              : [m.c, upTo.map((k) => m[k])],
          ];
        })
      );
      l.sort((p, q) => {
        const [a, b] = [value.get(p), value.get(q)];
        return cmp(a[0], b[0]) || cmp(a[1], b[1]);
      });
      const kept = [];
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
  const named = (s, o) => {
    for (let i = 0; i < names.length; i++) o[names[i]] = s[i];
    return o;
  };
  const grow = (R, end, s) =>
    cost.extend
      ? checked(
          cost.extend({
            from: named(R.s, { end: R.end }),
            to: named(s, { end }),
            room: R.room,
          })
        )
      : FREE;
  // How far a row's springs move, as a part of what they can: 0 to rest, below 0 when pressed (at most -1)
  const filled = (m, R) => {
    if (!springs) return 0;
    const gap = minus(R.room, m.end),
      [stretch, shrink] = m.s;
    return plus(
      stretch ? times(1 / stretch, max(0, gap)) : 0,
      shrink ? max(-1, times(1 / shrink, min(0, gap))) : 0
    );
  };
  // the open row of m, which started in R, ends
  const close = (m, R, last, broke) => {
    const fill = filled(m, R),
      row = named(m.s, {
        end: m.end,
        room: R.at.fit ? Infinity : R.room,
        fill,
        depth: R.at.z,
        last,
        broke,
        prev: m.prev,
      });
    return {
      row,
      c: cost.row ? checked(cost.row(row)) : FREE,
      prev: cost.carry?.(row),
    };
  };
  // `ends`: what goes here is the last thing in its box, so it also ends the row, and where it leaves off is forgotten
  const place = (left, room, z, ends, fit) => {
    const k = `${left.k},${left.b ?? left},${room.k},${room.b ?? room},${z},${ends},${fit}`;
    let p = spots.get(k);
    if (!p) spots.set(k, (p = { left, room, z, ends, fit, memo: [] }));
    return p;
  };
  const start = (end, room, z, fit = false) => ({
    end,
    s: zeros,
    prev: undefined,
    room,
    at: place(end, room, z, true, fit),
  });
  // a thing in the open row
  const thing = (d, R, w, u, dn, c, item, t) => {
    const end = plus(R.end, w);
    let s = R.s;
    if (names.length && item) {
      s = names.map((n, i) => plus(R.s[i], item[n] ?? 0));
    }
    return {
      end,
      s,
      prev: R.prev,
      one: true,
      r: end,
      u,
      d: dn,
      U: 0,
      D: 0,
      mid: 0,
      c: add(add(grow(R, end, s), c), item?.cost),
      t: t ?? d,
      from: R,
    };
  };
  const join = (a, b) => {
    const m = {
      end: b.end,
      s: b.s,
      prev: b.prev,
      one: a.one && b.one,
      r: right ? max(a.r, b.r) : b.r,
      u: a.u,
      d: a.d,
      U: b.U,
      D: b.D,
      mid: b.mid,
      c: add(a.c, b.c),
      t: [a, b],
    };
    if (!high) return m;
    if (a.one) {
      m.u = max(a.u, b.u);
      m.d = max(a.d, b.d);
    } else if (b.one) {
      m.U = max(a.U, b.u);
      m.D = max(a.D, b.d);
      m.mid = a.mid;
    } else m.mid = plus(plus(a.mid, b.mid), plus(max(a.U, b.u), max(a.D, b.d)));
    return m;
  };
  // The layouts of d worth having from R on. They are remembered where two ways to R can meet: after another part (`meet`), and
  // for a part used in two places.
  const S = (d, R, meet) => {
    if (!meet && !shared.has(d)) return prune(raw(d, R));
    const memo = (R.at.memo[d.id] ??= new Map()),
      k = num(R.end) ? R.end : `${R.end.k},${R.end.b}`;
    let l = memo.get(k);
    if (!l) memo.set(k, (l = []));
    for (const q of l)
      if (q.prev === R.prev && q.s.every((f, i) => same(f, R.s[i]))) return q.v;
    if (!(++steps & 255) && Date.now() - t0 > stop) throw Error("time");
    if (depth === DEEP) throw new Deep(d, R);
    depth++;
    const v = prune(raw(d, R));
    depth--;
    if (v.length > most) most = v.length;
    l.push({ prev: R.prev, s: R.s, v });
    return v;
  };
  // Text is as deep as it is long. Past DEEP parts, what is needed next is worked out first, on a fresh stack
  const deep = (d, R) => {
    const todo = [new Deep(d, R)];
    while (todo.length)
      try {
        depth = 0;
        S(todo.at(-1).d, todo.at(-1).R, true);
        todo.pop();
      } catch (e) {
        if (!(e instanceof Deep)) throw e;
        todo.push(e);
      }
    depth = 0;
  };
  const inside = (d, R, w) => {
    const own = d.fit || d.w !== undefined;
    // where the room depends on the scale outside, a box with its own scale checks it at the end, in `boxed`
    const I = own
      ? start(0, d.fit && !num(w) ? Infinity : w, R.at.z + 1, d.fit)
      : start(R.end, R.room, R.at.z + 1, R.at.fit);
    const out = [];
    for (const a of S(d.a, I, true))
      on(
        a.lo,
        a.hi,
        () => {
          const up = a.u,
            rest = a.one ? a.d : plus(plus(a.d, a.mid), plus(a.U, a.D));
          return {
            a,
            c: a.c,
            up,
            rest,
            wide: own ? a.r : minus(a.r, R.end),
          };
        },
        out
      );
    return out;
  };
  // the largest scale at which a layout made for scales lo to hi stays in its box
  const largest = (q, d, w) => {
    let s = q.hi;
    const limit = (size, most) => {
      if (!num(size)) s = min(s, times(1 / size.k, minus(most, size.b)));
    };
    limit(q.wide, w);
    if (d.h !== undefined) limit(plus(q.up, q.rest), d.h);
    return s === Infinity ? q.lo : max(q.lo, s);
  };
  const charge = (q, d, w, scale, root) =>
    cost.box
      ? checked(
          cost.box({
            width: q.wide,
            height: plus(q.up, q.rest),
            room: w,
            tall: d.h,
            scale,
            root,
          })
        )
      : FREE;
  const boxed = (d, R, out) => {
    const w = d.w ?? (d.fit ? minus(R.room, R.end) : R.room);
    for (const q of inside(d, R, w)) {
      const finish = () => {
        let scale,
          p = q;
        if (d.fit) {
          scale = largest(q, d, w);
          p = {
            ...q,
            up: through(q.up, scale),
            rest: through(q.rest, scale),
            wide: through(q.wide, scale),
            c: q.c.map((f) => settled(through(f, scale))),
          };
          if (!num(w) && cost.extend)
            p.c = add(
              p.c,
              checked(
                cost.extend({
                  from: named(zeros, { end: 0 }),
                  to: named(zeros, { end: p.wide }),
                  room: w,
                })
              )
            );
        }
        const u = d.h === undefined ? p.up : times(0.5, d.h),
          dn = d.h === undefined ? p.rest : u;
        return thing(
          d,
          R,
          d.w ?? p.wide,
          u,
          dn,
          add(p.c, charge(p, d, w, scale, false)),
          d,
          { box: d, a: q.a, scale }
        );
      };
      if (d.fit) on(0, Infinity, finish, out);
      else on(q.lo, q.hi, finish, out);
    }
    return out;
  };
  const raw = (d, R) => {
    const out = part(d, R);
    if (!R.at.ends || !["leaf", "br", "box"].includes(d.t)) return out;
    const ended = [];
    for (const m of out)
      on(
        m.lo,
        m.hi,
        () => {
          const { row, c } = close(m, R, true);
          return {
            ...m,
            end: 0,
            s: zeros,
            prev: undefined,
            c: add(m.c, c),
            t: [m, { t: { row } }],
          };
        },
        ended
      );
    return ended;
  };
  const part = (d, R) => {
    const out = [];
    switch (d.t) {
      case "leaf":
        on(
          0,
          Infinity,
          () => {
            const q = d.run ? d.run({ start: R.end, room: R.room }) : d,
              u = q.above ?? times(0.5, q.h);
            return thing(d, R, q.w, u, minus(q.h, u), FREE, q);
          },
          out
        );
        return out;
      case "br":
        on(
          0,
          Infinity,
          () => {
            const q = close(R, R, false, d);
            return {
              end: R.at.left,
              s: zeros,
              prev: q.prev,
              one: false,
              r: R.at.left,
              u: 0,
              d: 0,
              U: 0,
              D: 0,
              mid: 0,
              c: add(q.c, d.cost),
              t: { br: d, row: q.row },
            };
          },
          out
        );
        return out;
      case "beside": {
        const { left, room, z, ends, fit } = R.at;
        const more = ends
          ? (R.at.more ??= place(left, room, z, false, fit))
          : R.at;
        for (const a of S(d.a, ends ? { ...R, at: more } : R)) {
          const next = {
            end: a.end,
            s: a.s,
            prev: a.prev,
            room: R.room,
            at: R.at,
          };
          for (const b of S(d.b, next, true)) {
            const lo = Math.max(a.lo, b.lo),
              hi = Math.min(a.hi, b.hi);
            if (hi > lo || (hi === lo && (a.lo === a.hi || b.lo === b.hi)))
              on(lo, hi, () => join(a, b), out);
          }
        }
        return out;
      }
      case "choose":
        for (const x of d.xs) out.push(...S(x, R));
        return out;
      case "edge":
        return S(d.a, {
          ...R,
          at: place(
            d.by === undefined ? R.end : plus(R.at.left, d.by),
            R.room,
            R.at.z,
            R.at.ends,
            R.at.fit
          ),
        });
      case "box":
        return boxed(d, R, out);
    }
  };
  const whole = box(root, { w: room });
  // Raise the budget until there is a layout within it. What was refused then costs more than that layout.
  for (
    budget = cost.nonneg && !keepAll ? 0 : Infinity;
    ;
    budget = Math.max(2 * refused, 4 * budget)
  ) {
    spots = new Map();
    refused = Infinity;
    const top = { ...start(0, Infinity, -1) };
    const pieces = [];
    deep(root, start(0, room, 0));
    for (const q of inside(whole, top, room))
      on(q.lo, q.hi, () => ({
        c: add(q.c, charge(q, whole, room, undefined, true)),
        r: q.wide,
        t: { box: whole, a: q.a },
        up: q.up,
      })).forEach((m) => within(m, pieces));
    if (!pieces.length && refused < Infinity) continue;
    // the least cost, for a description with no scale of its own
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

// ---------------- where things go
// The rows of a layout, in order, at one scale: { things: [{ d, x, w, u, dn, rows }], u, dn, row }, where `u` and `dn` are the
// height above and below the line, and `row` is what the cost was told. A thing that is a box has rows of its own.
export function rowsOf(t, s) {
  const rows = [{ things: [], u: 0, dn: 0 }];
  const end = (row) => {
    const f = at(row.fill, s),
      by = f < 0 ? 1 : 0; // stretch comes first in the sums, then shrink
    for (const { q, m } of rows.at(-1).things) {
      q.x += f * at(m.from.s[by] ?? 0, s);
      q.w += f * at(minus(m.s[by] ?? 0, m.from.s[by] ?? 0), s);
    }
    Object.assign(rows.at(-1), {
      row,
      things: rows.at(-1).things.map((p) => p.q),
    });
  };
  const go = (m) => {
    if (Array.isArray(m.t)) {
      go(m.t[0]);
      go(m.t[1]);
    } else if (m.t.row) {
      end(m.t.row);
      if (m.t.br) rows.push({ things: [], u: 0, dn: 0 });
    } else {
      const x = at(m.from.end, s),
        d = m.t.box ?? m.t,
        q = { d, x, w: at(m.end, s) - x, u: at(m.u, s), dn: at(m.d, s) };
      if (m.t.box) {
        const own = d.fit || d.w !== undefined;
        q.rows = rowsOf(m.t, d.fit ? at(m.t.scale, s) : s);
        // its rows count from where it starts
        if (!own) for (const r of q.rows) for (const p of r.things) p.x -= x;
        if (d.h === undefined) {
          q.u = q.rows[0].u;
          q.dn = tall(q.rows) - q.u;
        }
      }
      const r = rows.at(-1);
      r.things.push({ q, m });
      r.u = Math.max(r.u, q.u);
      r.dn = Math.max(r.dn, q.dn);
    }
  };
  go(t.a);
  return rows;
}
const tall = (rows) => rows.reduce((h, r) => h + r.u + r.dn, 0);
// Where the leaves are, and the boxes that have an `s`: { d, x, y, w, h }, y at the top. m is a layout `solve` returned.
export function places(m, s = 0) {
  const out = [];
  const put = (rows, X, Y) => {
    for (const { things, u, dn } of rows) {
      for (const q of things) {
        const x = X + q.x,
          y = Y + u - q.u,
          h = q.u + q.dn;
        if (!q.rows || q.d.s) out.push({ d: q.d, x, y, w: q.w, h });
        if (q.rows)
          put(
            q.rows,
            x,
            y + (q.d.h === undefined ? 0 : q.d.align * (h - tall(q.rows)))
          );
      }
      Y += u + dn;
    }
  };
  put(rowsOf(m.t, s), 0, 0);
  return out;
}
