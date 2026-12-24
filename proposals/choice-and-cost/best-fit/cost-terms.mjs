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
