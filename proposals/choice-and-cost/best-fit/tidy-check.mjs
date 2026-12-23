// Tidy trees from springs, against d3's: `node tidy-check.mjs`
// Children are placed from left to right. A child goes as near to its left neighbor as their outlines allow. If it then overlaps an
// earlier sibling, the gaps between the two are springs, and stretch until the outlines only touch.
import { readdirSync } from "node:fs";
import { chart } from "./costs.mjs";
import { leaf, places, row, solve } from "./solver.mjs";
const p = new URL("../../../node_modules/.pnpm/", import.meta.url).pathname;
const { hierarchy, tree } = await import(
  p +
    readdirSync(p).find((x) => x.startsWith("d3-hierarchy@3")) +
    "/node_modules/d3-hierarchy/src/index.js"
);
const rnd = (n) => Math.floor(Math.random() * n);
const gen = (d) => ({
  children:
    d && rnd(4) ? Array.from({ length: 1 + rnd(5) }, () => gen(d - 1)) : [],
});
// n.xs: where its children are. The answer is its outline: how far it reaches left and right at each depth
const lay = (n) => {
  const kids = n.children.map(lay);
  let gaps = [];
  const room = (i, j) => {
    let need = 0;
    for (let d = 0; d < Math.min(kids[i].length, kids[j].length); d++)
      need = Math.max(need, kids[i][d][1] - kids[j][d][0] + 1);
    return need;
  };
  for (let j = 1; j < kids.length; j++) {
    gaps.push(room(j - 1, j));
    for (let i = j - 2; i >= 0; i--) {
      const between = gaps.slice(i),
        need = room(i, j);
      if (need <= between.reduce((a, b) => a + b, 0) + 1e-9) continue;
      const s = solve(
        row(between.map((g) => leaf(g, 0, undefined, { stretch: 1 }))),
        need,
        chart()
      );
      gaps = [...gaps.slice(0, i), ...places(s.m).map((q) => q.w)];
    }
  }
  const xs = kids.length ? [0] : [];
  for (const g of gaps) xs.push(xs.at(-1) + g);
  const mid = kids.length ? xs.at(-1) / 2 : 0,
    outline = [[0, 0]];
  n.xs = xs.map((x) => x - mid);
  kids.forEach((k, i) =>
    k.forEach(([l, r], d) => {
      const o = (outline[d + 1] ??= [Infinity, -Infinity]);
      o[0] = Math.min(o[0], n.xs[i] + l);
      o[1] = Math.max(o[1], n.xs[i] + r);
    })
  );
  return outline;
};
let N = 0,
  same = 0,
  nodes = 0;
for (; N < 5000; N++) {
  const t = gen(4),
    h = tree()
      .nodeSize([1, 1])
      .separation(() => 1)(hierarchy(t));
  lay(t);
  const agree = (t, h) =>
    ++nodes &&
    t.children.every(
      (c, i) =>
        Math.abs(t.xs[i] - (h.children[i].x - h.x)) < 1e-6 &&
        agree(c, h.children[i])
    );
  same += agree(t, h);
}
console.log("tidy trees from springs, against d3", {
  N,
  same,
  nodesEach: Math.round(nodes / N),
});
