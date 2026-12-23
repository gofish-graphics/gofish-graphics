// Checks of scale.mjs. Run with `node --stack-size=50000 scale-check.mjs`.
import { alt, beside, cell, cmp, leaf, lines, solve, wrap } from "./solver.mjs";
import { scales } from "./scale.mjs";
let seed = 7;
const rnd = (n) => {
  seed = (seed * 1103515245 + 12345) & 0x7fffffff;
  return (seed >> 8) % n;
};
const row = (xs) => xs.reduceRight((r, a) => beside(a, r));
const past = (r, room) => Math.max(0, r.end - room);
export const chartCost = (H) => ({
  monotone: true,
  nonneg: true,
  reads: ["height"],
  extend: ({ from, to, room }) => [past(to, room) - past(from, room)],
  row: (r) => [0, r.last ? 0 : 1], // every row after the first
  option: (i) => [0, 4 * i], // every step down a list of alternatives
  whole: ({ height }) => [Math.max(0, height - H)],
});
// 1. Random charts, against every combination of choices, each with its own largest scale.
// A chart is bars over labels, or labels beside bars. A label is one row of words, wrapped rows, or turned.
{
  const lh = 2;
  const label = (words, w) =>
    cell(
      w,
      wrap(
        words.map((n) => leaf(n, lh)),
        words.map(() => ({ stay: { w: 1 } }))
      )
    );
  let N = 0,
    ok = 0,
    steps = 0,
    mixed = 0;
  while (N < 400) {
    const n = 2 + rnd(3),
      W = 10 + rnd(40),
      H = 8 + rnd(30),
      upright = rnd(2) === 1;
    const bars = Array.from({ length: n }, () => ({
      v: 1 + rnd(9),
      words: Array.from({ length: 1 + rnd(3) }, () => 1 + rnd(6)),
    }));
    const long = (b) => b.words.reduce((a, x) => a + x + 1, -1);
    let build, every;
    if (upright) {
      const band = W / n;
      const turned = (b) => cell(band, leaf(lh, long(b), "", { above: 0 }));
      build = (k) =>
        lines(
          row(bars.map((b) => leaf(band, b.v * k, "", { above: b.v * k }))),
          alt(row(bars.map((b) => label(b.words, band))), row(bars.map(turned)))
        );
      // each way to break each label: rows, widest row
      const ways = bars.map((b) => {
        const o = [];
        for (let bits = 0; bits < 2 ** (b.words.length - 1); bits++) {
          let rows = 1,
            x = b.words[0],
            wide = x;
          for (let i = 1; i < b.words.length; i++) {
            if ((bits >> (i - 1)) & 1) {
              rows++;
              x = b.words[i];
            } else x += 1 + b.words[i];
            wide = Math.max(wide, x);
          }
          if (wide <= band) o.push(rows);
        }
        return o;
      });
      const top = Math.max(...bars.map((b) => b.v));
      every = ways
        .reduce((a, o) => a.flatMap((p) => o.map((q) => [...p, q])), [[]])
        .map((p) => ({
          c: p.reduce((a, q) => a + q - 1, 0),
          k: (H - lh * Math.max(...p)) / top,
        }));
      if (lh <= band)
        every.push({ c: 4, k: (H - Math.max(...bars.map(long))) / top });
    } else {
      // the label column is as wide as its widest label, and that takes room from the bars: one choice of width for all
      const wides = [
        ...new Set(
          bars.flatMap((b) =>
            b.words.flatMap((_, i) =>
              b.words
                .slice(i)
                .map((__, j) =>
                  b.words.slice(i, i + j + 1).reduce((a, x) => a + x + 1, -1)
                )
            )
          )
        ),
      ].sort((a, b) => b - a);
      const table = (w, k) =>
        bars
          .map((b) => beside(label(b.words, w), leaf(b.v * k, lh)))
          .reduceRight((r, a) => lines(a, r));
      build = (k) =>
        wides.map((w) => table(w, k)).reduceRight((r, a) => alt(a, r));
      every = wides.flatMap((w, i) => {
        // fewest rows at this width, word by word
        const rows = bars.map((b) => {
          let q = 1,
            x = 0;
          for (const u of b.words) {
            if (u > w) return Infinity;
            if (x && x + 1 + u > w) {
              q++;
              x = u;
            } else x += (x ? 1 : 0) + u;
          }
          return q;
        });
        return [
          {
            c: 4 * i + rows.reduce((a, q) => a + q, 0) - n,
            k: Math.min(...bars.map((b) => (W - w) / b.v)),
            h: rows.reduce((a, q) => a + q * lh, 0),
          },
        ]
          .filter((e) => e.h <= H)
          .map((e) => ({ ...e, c: e.c + n - 1 }));
      });
    }
    every = every.filter((e) => e.k > 0 && Number.isFinite(e.c));
    const want = every
      .filter(
        (e) =>
          !every.some(
            (f) =>
              (f.c <= e.c && f.k > e.k + 1e-9) ||
              (f.c < e.c && f.k > e.k - 1e-9)
          )
      )
      .map((e) => [e.c - 0, e.k]);
    const uniq = [...new Map(want.map((w) => [w[0], w])).values()].sort(
      (a, b) => a[0] - b[0]
    );
    const got = scales(build, W, chartCost(H))
      .filter((s) => s.scale > 1e-9)
      .map((s) => [s.cost[0] - (upright ? 1 : 0), s.scale]);
    N++;
    steps += got.length;
    mixed += got.length > 1;
    const same =
      got.length === uniq.length &&
      got.every(
        (g, i) => g[0] === uniq[i][0] && Math.abs(g[1] - uniq[i][1]) < 1e-6
      );
    ok += same;
    if (!same && process.env.SHOW)
      console.log({ upright, W, H, bars: JSON.stringify(bars), got, uniq });
  }
  console.log("random charts", {
    N,
    exact: ok,
    moreThanOneLayout: mixed,
    layouts: steps,
  });
}
// 2. Waffle again, now as wrapped cells whose size is the scale, against trying every column count
{
  const out = [];
  for (const [W, H] of [
    [360, 180],
    [180, 360],
    [300, 300],
    [500, 90],
    [120, 400],
  ]) {
    const t = Date.now();
    const s = scales(
      (k) => wrap(Array.from({ length: 73 }, () => leaf(k, k))),
      W,
      { ...chartCost(H), row: undefined },
      { largest: true }
    ).at(-1);
    const best = Math.max(
      ...Array.from({ length: 73 }, (_, i) =>
        Math.min(W / (i + 1), H / Math.ceil(73 / (i + 1)))
      )
    );
    out.push(
      `${W}x${H} ${Math.abs(s.scale - best) < 1e-6 ? "ok" : `WRONG ${s.scale} ${best}`} (${Date.now() - t} ms)`
    );
  }
  console.log("waffle, largest cell:", out.join(", "));
}
// 3. The largest type size at which a paragraph fits its box, against greedy wrapping at sizes close to it
{
  let ok = 0,
    ms = 0;
  const N = 40;
  for (let q = 0; q < N; q++) {
    const ws = Array.from({ length: 10 + rnd(40) }, () => 1 + rnd(9)),
      W = 100 + rnd(300),
      H = 60 + rnd(200),
      t = Date.now();
    const s = scales(
      (k) =>
        wrap(
          ws.map((w) => leaf(w * 0.5 * k, 1.2 * k)),
          ws.map(() => ({ stay: { w: 0.25 * k } }))
        ),
      W,
      { ...chartCost(H), row: undefined },
      { largest: true }
    ).at(-1);
    ms += Date.now() - t;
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
    ok += fits(s.scale * (1 - 1e-7)) && !fits(s.scale * (1 + 1e-7));
  }
  console.log("largest type that fits", {
    N,
    exact: ok,
    msEach: Math.round(ms / N),
  });
}
