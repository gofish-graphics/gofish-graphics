// Checks of functions.mjs. Run with `node functions-check.mjs`.
import {
  at,
  best,
  box,
  cell,
  choose,
  data,
  row,
  stack,
  wrap,
} from "./functions.mjs";
let seed = 7;
const rnd = (n) => (
  (seed = (seed * 1103515245 + 12345) & 0x7fffffff),
  (seed >> 8) % n
);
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
    over = 0;
  const t = Date.now();
  while (N < 1500) {
    const n = 1 + rnd(4),
      W = 8 + rnd(40),
      H = LH * n + rnd(4 * n);
    const bars = Array.from({ length: n }, () => ({
      v: 1 + rnd(9),
      words: Array.from({ length: 1 + rnd(3) }, () => 1 + rnd(6)),
    }));
    const label = (b, w) =>
      wrap(
        w,
        b.words.map((x) => box(x, LH)),
        { gap: 1 }
      );
    const d = stack(
      bars.map((b) =>
        choose(
          [
            cell(data(b.v), label(b, data(b.v))),
            row([box(data(b.v), LH), box(long(b.words), LH)]),
          ],
          (i) => 3 * i
        )
      )
    );
    const every = cross(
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
      .filter((e) => e.h <= H && e.lo <= e.hi && e.hi >= 0);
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
        (w, i) => near(got.steps[i].scale, w.hi) && near(got.steps[i].cost, w.c)
      );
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
          got.pieces.map((m) => [m.lo, m.hi, at(m.c[1] ?? data(0), s)])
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
    const label = (b, w) =>
      wrap(
        w,
        b.words.map((x) => box(x, LH)),
        { gap: 1 }
      );
    let d, every;
    if (upright) {
      const band = W / n;
      d = stack([
        row(bars.map((b) => box(band, data(b.v), null, data(b.v)))),
        choose(
          [
            row(bars.map((b) => label(b, band))),
            row(bars.map((b) => cell(band, box(LH, long(b.words), null, 0)))),
          ],
          (i) => 4 * i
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
          stack(bars.map((b) => row([label(b, w), box(data(b.v), LH)])))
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
      .filter((e) => e.hi >= 0)
      .sort((a, b) => a.c - b.c || b.hi - a.hi))
      if (!want.length || e.hi > want.at(-1).hi + 1e-9) want.push(e);
    const got = best(d, W, H);
    N++;
    const same = want.length
      ? !got.runsOver &&
        got.steps.length === want.length &&
        want.every(
          (w, i) =>
            near(got.steps[i].scale, w.hi) && near(got.steps[i].cost, w.c)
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
        wrap(
          W,
          Array.from({ length: 73 }, () => box(data(1), data(1))),
          { price: 0 }
        ),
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
          W,
          ws.map((w) => box(data(0.5 * w), data(1.2))),
          { gap: data(0.25), price: 0 }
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
