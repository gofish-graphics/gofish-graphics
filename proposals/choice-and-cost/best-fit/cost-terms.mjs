// The costs written as lists of terms, against the ones they replace, on every solver picture of the page: `node cost-terms.mjs`
import {
  badness,
  depth,
  height,
  inOrder,
  largest,
  overflow,
  rows,
  tightOverflow,
} from "./costs.mjs";
import { asked, retold } from "./figures.mjs";
import { places, solve } from "./solver.mjs";
import * as old from "./costs.mjs";

const drawn = (s) =>
  JSON.stringify(
    places(s.m)
      .filter((q) => q.d.s)
      .map((q) => [q.d.s, ...[q.x, q.y, q.w].map((v) => +(+v).toFixed(4))])
  );
const want = {
  best: [
    old.chart({ worth: (s) => old.largest().box({ scale: s }) }),
    [overflow(), largest(), rows()],
  ],
  railroad: [old.railroad, [overflow(), depth(), height()]],
  paragraph: [
    old.knuthPlass({ tolerance: 10000 }),
    [tightOverflow(), badness()],
  ],
};
let bad = 0;
for (const { name, kind, d, W } of asked) {
  const [before, terms] = want[kind];
  const p = solve(d, W, before),
    q = solve(retold(d, terms.length), W, inOrder(terms));
  const ok = drawn(p) === drawn(q);
  bad += !ok;
  console.log(ok ? "same " : "OTHER", name, `${p.ms} ms, ${q.ms} ms`);
}
console.log(`${asked.length - bad} of ${asked.length} the same`);
// the paragraph with the ideal gap in the cost: the rows are the same
{
  const plain = (d, done = new Map()) => {
    if (!d) return d;
    if (!done.has(d)) {
      const { xs, a, b, stretch, shrink } = d,
        o = { ...d };
      if (stretch) {
        delete o.stretch;
        delete o.shrink;
        if (stretch < 1e15)
          Object.assign(o, { w: d.w - shrink, gaps: 1, least: d.w - shrink });
      }
      done.set(d, o);
      if (xs) o.xs = xs.map((x) => plain(x, done));
      if (a) o.a = plain(a, done);
      if (b) o.b = plain(b, done);
    }
    return done.get(d);
  };
  const rowsOf = (s) => {
    const by = {};
    for (const q of places(s.m)) if (q.d.s) (by[q.y] ??= []).push(q.d.s);
    return JSON.stringify(Object.values(by));
  };
  let same = 0,
    n = 0;
  const para = asked.find((a) => a.kind === "paragraph"),
    px = para.W / 560;
  for (let w = 120; w <= 600; w += 5) {
    n++;
    const before = solve(para.d, w * px, old.knuthPlass({ tolerance: 10000 }));
    const after = solve(
      plain(para.d),
      w * px,
      inOrder([overflow(), old.badnessFrom(Math.round(6.6 * px))])
    );
    same += rowsOf(before) === rowsOf(after);
  }
  console.log(
    `ideal gap in the cost: ${same} of ${n} widths have the same rows`
  );
}
// one picture under other costs
for (const [say, terms] of [
  ["overflow, largest, rows", [overflow(), largest(), rows()]],
  ["overflow, rows, largest", [overflow(), rows(), largest()]],
  ["overflow", [overflow()]],
  ["largest", [largest()]],
])
  for (const w of ["690", "460", "270"]) {
    const { d, W } = asked.find((a) => a.name === `under ${w}`),
      s = solve(retold(d, terms.length), W, inOrder(terms));
    console.log(
      `under ${w}, [${say}]:`,
      s.cost?.map((c) => +c.toFixed(2)).join(", ")
    );
  }
