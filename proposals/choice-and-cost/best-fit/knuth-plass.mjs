// The generic solver with Knuth and Plass's cost, against real TeX. `node knuth-plass.mjs [data.jsonl]`
// The data comes from knuth-plass.tex: for each paragraph, the pieces and gaps TeX measured, the lines it chose, and its
// total demerits `t`. `forced` marks a paragraph TeX could not set within its tolerance.
import { readFileSync } from "node:fs";
import { knuthPlass, leaf, solve, wrap } from "./solver.mjs";
const paragraphs = readFileSync(
  process.argv[2] ?? new URL("knuth-plass.jsonl", import.meta.url),
  "utf8"
)
  .trim()
  .split("\n")
  .map((line) => JSON.parse(line));
export const paragraph = ({ segs, gaps }) =>
  wrap(
    segs.map((w) => leaf(w)),
    gaps.map((g) =>
      g.length === 3
        ? { stay: { w: g[0], stretch: g[1], shrink: g[2] } }
        : {
            stay: { w: g[2] },
            brk: { w: g[0], next: g[1], penalty: g[3], hyphen: true },
          }
    )
  );
// natural width and shrink of each line between the chosen breaks
const rows = (p, m) => {
  const breaks = [];
  const go = (q) => {
    if (!q) return;
    if (q.at !== undefined) breaks.push(q.at);
    if (Array.isArray(q.t) && q.t[0] === "under") go(q.t[1]);
  };
  go(m);
  breaks.reverse().push(p.segs.length - 1);
  let i = 0;
  return breaks.map((j) => {
    let w = i && p.gaps[i - 1].length === 4 ? p.gaps[i - 1][1] : 0,
      s = 0;
    for (let k = i; k <= j; k++) {
      w += p.segs[k];
      if (k < j && p.gaps[k].length === 3) {
        w += p.gaps[k][0];
        s += p.gaps[k][2];
      } else if (k < j) w += p.gaps[k][2];
    }
    if (p.gaps[j]?.length === 4) w += p.gaps[j][0];
    i = j + 1;
    return [w, s];
  });
};
const spill = (p, ls) =>
  ls.reduce((n, [w, s]) => n + Math.max(0, w - s - p.room) / 65536, 0);
for (const tolerance of [200, 10000]) {
  const cost = knuthPlass({ tolerance });
  const r = {
    fits: 0,
    sameDemerits: 0,
    sameLines: 0,
    tied: 0,
    forced: 0,
    lessOverflow: 0,
    sameOverflow: 0,
    moreOverflow: 0,
    overflowTeX: 0,
    overflowOurs: 0,
    ms: 0,
    slowest: 0,
  };
  for (const p of paragraphs.filter((p) => p.tolerance === tolerance)) {
    const s = solve(paragraph(p), p.room, cost, { stop: 5000 }),
      ls = rows(p, s.m);
    r.ms += s.ms;
    r.slowest = Math.max(r.slowest, s.ms);
    if (p.forced) {
      const a = spill(p, ls),
        b = spill(p, p.lines);
      r.forced++;
      r.overflowOurs += a;
      r.overflowTeX += b;
      r[
        a < b - 0.01
          ? "lessOverflow"
          : a > b + 0.01
            ? "moreOverflow"
            : "sameOverflow"
      ]++;
      continue;
    }
    const end = p.lastFree
        ? cost.row({ ...s.m, room: p.room, last: true })[2]
        : 0,
      demerits = !s.cost[0] && !s.cost[1] && s.cost[2] - end === p.t,
      lines =
        ls.length === p.lines.length &&
        ls.every(
          ([w], i) => i === ls.length - 1 || Math.abs(w - p.lines[i][0]) < 2
        );
    r.fits++;
    r.sameDemerits += demerits;
    r.sameLines += lines;
    r.tied += demerits && !lines;
    if (process.env.SHOW && !(demerits && lines))
      console.log(
        tolerance,
        p.t,
        s.cost,
        ls.map((l) => l[0]).join(),
        "|",
        p.lines.map((l) => l[0]).join()
      );
  }
  console.log(`tolerance ${tolerance}`, r);
}
