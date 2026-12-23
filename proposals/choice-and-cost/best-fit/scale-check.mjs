// Checks of solver.mjs with data-sized parts. Run with `node scale-check.mjs`.
import { chart } from "./costs.mjs";
import {
  alt,
  at,
  beside,
  box,
  br,
  branch,
  choose,
  data,
  edge,
  leaf,
  lines,
  max,
  minus,
  places,
  plus,
  prefer,
  row,
  solve,
  stack,
  times,
  wrap,
} from "./solver.mjs";
import { steps } from "./steps.mjs";
const best = (d, W, H, cost = chart()) => {
  const s = solve(box(d, { w: W, h: H }), W, cost),
    all = steps(s);
  return { ...s, steps: all, runsOver: !all.length };
};
const above = (h) => ({ above: h }); // stands on the line
// the words of a label, on rows no wider than w. Each extra row costs 1
const label = (b, w) =>
  box(
    wrap(
      b.words.map((x) => leaf(x, LH)),
      leaf(1),
      br({ cost: [0, 1] })
    ),
    { w }
  );
const price = (xs, n) => prefer(n, xs);
let seed = 7;
// mulberry32
const rnd = (n) => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) % n;
};
const near = (a, b) => Math.abs(a - b) < 1e-6 * (1 + Math.abs(b));
const LH = 2;
// all ways to put words on rows no wider than `room`: { rows, wide }
const rowings = (words) => {
  const o = [];
  for (let bits = 0; bits < 2 ** (words.length - 1); bits++) {
    let rows = 1,
      x = words[0],
      wide = x;
    for (let i = 1; i < words.length; i++) {
      if ((bits >> (i - 1)) & 1) {
        rows++;
        x = words[i];
      } else x += 1 + words[i];
      wide = Math.max(wide, x);
    }
    o.push({ rows, wide });
  }
  return o;
};
const long = (words) => words.reduce((a, x) => a + x + 1, -1);
const cross = (sets) =>
  sets.reduce((a, o) => a.flatMap((p) => o.map((q) => [...p, q])), [[]]);
// 1. Bars with their label inside (on one row or wrapped) or after the end. Every combination of choices holds on a range of
// scales, found by hand here: inside needs a long enough bar, and everything needs a scale small enough for the chart.
{
  let N = 0,
    ok = 0,
    points = 0,
    okPoints = 0,
    back = 0,
    many = 0,
    over = 0,
    fitted = 0;
  const t = Date.now();
  while (N < 1500) {
    const n = 1 + rnd(4),
      W = 8 + rnd(40),
      H = LH * n + rnd(4 * n);
    const bars = Array.from({ length: n }, () => ({
      v: 1 + rnd(9),
      words: Array.from({ length: 1 + rnd(3) }, () => 1 + rnd(6)),
    }));
    const d = stack(
      bars.map((b) =>
        price(
          [
            label(b, data(b.v)),
            row([leaf(data(b.v), LH), leaf(long(b.words), LH)]),
          ],
          3
        )
      )
    );
    const every0 = cross(
        bars.map((b) => [
          ...rowings(b.words).map((r) => ({
            lo: r.wide / b.v,
            hi: W / b.v,
            c: r.rows - 1,
            h: r.rows * LH,
          })),
          { lo: 0, hi: (W - long(b.words)) / b.v, c: 3, h: LH },
        ])
      )
        .map((ps) => ({
          lo: Math.max(...ps.map((p) => p.lo)),
          hi: Math.min(...ps.map((p) => p.hi)),
          c: ps.reduce((a, p) => a + p.c, 0),
          h: ps.reduce((a, p) => a + p.h, 0),
        }))
        .filter((e) => e.h <= H && e.lo <= e.hi && e.hi >= 0),
      every = every0.filter((e) => e.hi > 1e-6);
    const got = best(d, W, H);
    N++;
    if (!every.length) {
      ok += got.runsOver;
      over++;
      continue;
    }
    // the layouts worth having
    const want = [];
    for (const e of [...every].sort((a, b) => a.c - b.c || b.hi - a.hi))
      if (!want.length || e.hi > want.at(-1).hi + 1e-9) want.push(e);
    const same =
      !got.runsOver &&
      got.steps.length === want.length &&
      want.every(
        (w, i) =>
          near(got.steps[i].scale, w.hi) && near(got.steps[i].cost[0] ?? 0, w.c)
      );
    // a box with its own scale takes the first of these, or the best by weight
    const own = box(d, { w: W, h: H, fit: true }),
      one = solve(own, W, chart()).cost,
      weigh = 0.1 + rnd(20) / 10,
      other = solve(own, W, chart({ worth: (s) => times(-weigh, s) })).cost,
      sum = Math.min(...every0.map((w) => w.c - weigh * w.hi)),
      first = [...every0].sort((a, b) => a.c - b.c || b.hi - a.hi)[0];
    fitted +=
      near(one[1], first.c) && near(one[2], -first.hi) && near(other[1], sum);
    ok += same;
    if (!same && process.env.SHOW)
      console.log(
        JSON.stringify({
          W,
          H,
          bars,
          want,
          got: got.steps.map((s) => [s.cost, s.scale]),
        })
      );
    many += want.length > 1;
    // and the function itself: the least cost at some scales
    const least = (s, l) =>
      l.reduce(
        (a, x) => (x[0] <= s && s <= x[1] ? Math.min(a, x[2]) : a),
        Infinity
      );
    let last = -1,
      falls = false;
    for (let q = 1; q <= 25; q++) {
      const s =
        (q * (W * 1.05)) / 25 / Math.max(...bars.map((b) => b.v)) + 1e-4;
      const a = least(
          s,
          every.map((e) => [e.lo, e.hi, e.c])
        ),
        b = least(
          s,
          got.pieces.map((m) => [m.lo, m.hi, at(m.c[1] ?? 0, s)])
        );
      points++;
      okPoints += a === b || near(a, b);
      if (a < last) falls = true;
      last = a;
    }
    back += falls;
  }
  console.log("labels inside or after bars", {
    N,
    exact: ok,
    ownScale: fitted + over,
    moreThanOneLayout: many,
    nothingFits: over,
    scalesTried: points,
    sameCostThere: okPoints,
    costFallsAsItGrows: back,
    ms: Date.now() - t,
  });
}
// 2. Labels that wrap or turn under upright bars, and a label column that takes room from sideways bars
{
  let N = 0,
    ok = 0;
  const t = Date.now();
  while (N < 1500) {
    const n = 2 + rnd(3),
      W = 10 + rnd(40),
      H = 8 + rnd(30),
      upright = rnd(2) === 1,
      top = (bars) => Math.max(...bars.map((b) => b.v));
    const bars = Array.from({ length: n }, () => ({
      v: 1 + rnd(9),
      words: Array.from({ length: 1 + rnd(3) }, () => 1 + rnd(6)),
    }));
    let d, every;
    if (upright) {
      const band = W / n;
      d = stack([
        row(bars.map((b) => leaf(band, data(b.v), null, above(data(b.v))))),
        price(
          [
            row(bars.map((b) => label(b, band))),
            row(
              bars.map((b) =>
                box(leaf(LH, long(b.words), null, above(0)), { w: band })
              )
            ),
          ],
          4
        ),
      ]);
      every = cross(
        bars.map((b) => rowings(b.words).filter((r) => r.wide <= band + 1e-9))
      ).map((ps) => ({
        c: ps.reduce((a, p) => a + p.rows - 1, 0),
        hi: (H - LH * Math.max(...ps.map((p) => p.rows))) / top(bars),
      }));
      if (LH <= band)
        every.push({
          c: 4,
          hi: (H - Math.max(...bars.map((b) => long(b.words)))) / top(bars),
        });
    } else {
      const wides = [
        ...new Set(bars.flatMap((b) => rowings(b.words).map((r) => r.wide))),
      ].sort((a, b) => b - a);
      d = choose(
        wides.map((w) =>
          stack(bars.map((b) => row([label(b, w), leaf(data(b.v), LH)])))
        )
      );
      every = wides.flatMap((w) =>
        cross(bars.map((b) => rowings(b.words).filter((r) => r.wide <= w)))
          .filter((ps) => LH * ps.reduce((a, p) => a + p.rows, 0) <= H)
          .map((ps) => ({
            c: ps.reduce((a, p) => a + p.rows - 1, 0),
            hi: Math.min(...bars.map((b) => (W - w) / b.v)),
          }))
      );
    }
    const want = [];
    for (const e of every
      .filter((e) => e.hi > 1e-6)
      .sort((a, b) => a.c - b.c || b.hi - a.hi))
      if (!want.length || e.hi > want.at(-1).hi + 1e-9) want.push(e);
    const got = best(d, W, H);
    N++;
    const same = want.length
      ? !got.runsOver &&
        got.steps.length === want.length &&
        want.every(
          (w, i) =>
            near(got.steps[i].scale, w.hi) &&
            near(got.steps[i].cost[0] ?? 0, w.c)
        )
      : got.runsOver;
    ok += same;
    if (!same && process.env.SHOW)
      console.log(
        JSON.stringify({
          upright,
          W,
          H,
          bars,
          want,
          got: got.steps.map((s) => [s.cost, s.scale]),
          ro: got.runsOver,
        })
      );
  }
  console.log("labels that wrap or turn", { N, exact: ok, ms: Date.now() - t });
}
// 3. Waffles and the largest type that fits, as before
{
  const out = [];
  for (const [W, H] of [
    [360, 180],
    [180, 360],
    [300, 300],
    [500, 90],
    [120, 400],
  ]) {
    const t = Date.now(),
      g = best(
        wrap(Array.from({ length: 73 }, () => leaf(data(1), data(1)))),
        W,
        H
      );
    const want = Math.max(
      ...Array.from({ length: 73 }, (_, i) =>
        Math.min(W / (i + 1), H / Math.ceil(73 / (i + 1)))
      )
    );
    out.push(
      `${W}x${H} ${near(g.steps.at(-1).scale, want) ? "ok" : `WRONG ${g.steps.at(-1).scale} ${want}`} (${Date.now() - t} ms)`
    );
  }
  console.log("waffle, largest cell:", out.join(", "));
  let ok = 0,
    pieces = 0;
  const t = Date.now(),
    N = 40;
  for (let q = 0; q < N; q++) {
    const ws = Array.from({ length: 10 + rnd(40) }, () => 1 + rnd(9)),
      W = 100 + rnd(300),
      H = 60 + rnd(200);
    const g = best(
        wrap(
          ws.map((w) => leaf(data(0.5 * w), data(1.2))),
          leaf(data(0.25))
        ),
        W,
        H
      ),
      s = g.steps.at(-1).scale;
    pieces = Math.max(pieces, g.most);
    const fits = (k) => {
      let rows = 1,
        x = 0;
      for (const w of ws) {
        const u = w * 0.5 * k;
        if (u > W) return false;
        if (x && x + 0.25 * k + u > W) {
          rows++;
          x = u;
        } else x += (x ? 0.25 * k : 0) + u;
      }
      return rows * 1.2 * k <= H;
    };
    ok += fits(s * (1 - 1e-7)) && !fits(s * (1 + 1e-7));
  }
  console.log("largest type that fits", {
    N,
    exact: ok,
    msEach: (Date.now() - t) / N,
    mostPieces: pieces,
  });
}
// 4. Everything at once: text that flows, railroads, wraps, boxes, choices and boxes with their own scale, with data-sized
// parts. At any scale, the function must agree with the same description with its sizes fixed at that scale.
{
  const size = () => (rnd(3) ? 1 + rnd(7) : data(1 + rnd(3), rnd(4)));
  const gen = (d) => {
    if (!d || !rnd(5))
      return leaf(
        size(),
        rnd(4) ? 1 + rnd(3) : data(1, 1),
        undefined,
        rnd(3) ? {} : { cost: [0, rnd(3)] }
      );
    const a = gen(d - 1),
      b = gen(d - 1);
    return [
      () => beside(a, b),
      () => lines(a, b),
      () => alt(beside(a, b), lines(a, b)),
      () => alt(lines(a, b), beside(a, b)),
      () => branch(a, b, size()),
      () =>
        wrap(
          [a, b, gen(0)],
          leaf(size()),
          row([leaf(1), br({ cost: [0, 1] }), leaf(2)])
        ),
      () => box(a, { w: size(), h: rnd(2) ? size() : undefined }),
      () => box(a, { w: size(), h: rnd(2) ? size() : undefined, fit: true }),
      () => edge(lines(a, b), size()),
    ][rnd(9)]();
  };
  const fixed = (d, s) => {
    const f = (x) => (x === undefined ? x : at(x, s)),
      go = (x) => fixed(x, s);
    switch (d.t) {
      case "leaf":
        return leaf(f(d.w), f(d.h), undefined, { cost: d.cost });
      case "br":
        return d;
      case "beside":
        return beside(go(d.a), go(d.b));
      case "choose":
        return choose(d.xs.map(go));
      case "edge":
        return edge(go(d.a), f(d.by));
      case "box":
        // what is in a box with its own scale does not change with the scale outside
        return box(d.fit ? d.a : go(d.a), { w: f(d.w), h: f(d.h), fit: d.fit });
    }
  };
  const count = { fits: 0, runsOver: 0 };
  let N = 0,
    ok = 0,
    pieces = 0;
  const t = Date.now();
  while (N < 1000 && Date.now() - t < 25000) {
    const d = gen(3),
      W = 8 + rnd(30),
      H = 5 + rnd(20),
      base = chart(),
      [a, c, e] = [rnd(3), rnd(2), rnd(2)];
    // prices for deep rows and tall boxes, and for empty room at the end of a row, so that a longer row can cost less
    const cost = {
      ...base,
      monotone: !c,
      reads: ["height"],
      row: (r) => [
        0,
        a * r.depth,
        c && r.room !== Infinity ? max(0, minus(r.room, r.end)) : 0,
      ],
      box: (r) => [
        base.box(r)[0],
        0,
        r.scale === undefined ? 0 : times(-1, r.scale),
        e ? r.height : 0,
      ],
    };
    const g = solve(box(d, { w: W, h: H }), W, cost);
    let good = true;
    for (const s of [0.05, 0.3, 0.77, 1.3, 2.1, 3.7, 6.3]) {
      const want = solve(box(fixed(d, s), { w: W, h: H }), W, cost).cost,
        here = g.pieces
          .filter((m) => m.lo <= s && s <= m.hi)
          .map((m) => m.c.map((f) => at(f, s)));
      if (want[0] > 1e-6) {
        count.runsOver++;
        good &&= here.every((c) => c[0] > 1e-9);
        continue;
      }
      count.fits++;
      const order = (p, q) => {
        for (let i = 0; i < 5; i++) {
          const d = (p[i] ?? 0) - (q[i] ?? 0);
          if (Math.abs(d) > 1e-6) return d;
        }
        return 0;
      };
      const least = here.sort(order)[0],
        fine = !!least && order(want, least) === 0;
      if (!fine && good && process.env.SHOW)
        console.log(
          s,
          want,
          least,
          "every layout:",
          solve(box(fixed(d, s), { w: W, h: H }), W, cost, { keepAll: true })
            .cost,
          JSON.stringify(d)
        );
      good &&= fine;
    }
    N++;
    ok += good;
    pieces = Math.max(pieces, g.pieces.length);
  }
  console.log("mixed parts, function against fixed sizes", {
    N,
    exact: ok,
    scales: count,
    mostPieces: pieces,
    ms: Date.now() - t,
  });
}
// 5. Springs. A flex row, a justified row and a chart axis are the same thing: a row whose scale is set by its room.
{
  let N = 0,
    fr = 0,
    glue = 0;
  for (; N < 1000; N++) {
    const n = 1 + rnd(6),
      px = Array.from({ length: n }, () => rnd(20)),
      k = Array.from({ length: n }, () => rnd(4)),
      W = 20 + rnd(200),
      left = W - px.reduce((a, b) => a + b, 0),
      all = k.reduce((a, b) => a + b, 0);
    if (left < 0 || !all) {
      N--;
      continue;
    }
    // CSS: what is left is shared by weight
    const want = px.map((p, i) => p + (left * k[i]) / all),
      widths = (d) => places(solve(d, W, chart()).m).map((q) => q.w);
    const good = (l) => l.every((w, i) => near(w, want[i]));
    fr += good(
      widths(
        box(row(px.map((p, i) => leaf(data(k[i], p), 1))), { w: W, fit: true })
      )
    );
    glue += good(
      widths(row(px.map((p, i) => leaf(p, 1, undefined, { stretch: k[i] }))))
    );
  }
  console.log("springs: shares of the room left over", {
    N,
    asOwnScale: fr,
    asSprings: glue,
  });
}
