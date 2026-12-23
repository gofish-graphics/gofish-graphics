// The generic solver with Knuth and Plass's cost, against real TeX. `node knuth-plass.mjs [data.jsonl]`
// The data comes from knuth-plass.tex: for each paragraph, the pieces and gaps TeX measured, the lines it chose, and its
// total demerits `t`. `forced` marks a paragraph TeX could not set within its tolerance.
import { readFileSync } from "node:fs";
import { knuthPlass } from "./costs.mjs";
import { br, choose, edge, leaf, row, rowsOf, solve } from "./solver.mjs";
const paragraphs = readFileSync(
  process.argv[2] ?? new URL("knuth-plass.jsonl", import.meta.url),
  "utf8"
)
  .trim()
  .split("\n")
  .map((line) => JSON.parse(line));
// g is a space, [width, stretch, shrink], or a place for a hyphen: [before the break, after it, if there is none, penalty]
const gap = (g) =>
  g.length === 3
    ? choose([leaf(g[0], 0, "gap", { stretch: g[1], shrink: g[2] }), br()])
    : choose([
        leaf(g[2]),
        row([leaf(g[0]), br({ penalty: g[3], hyphen: true }), leaf(g[1])]),
      ]);
export const paragraph = ({ segs, gaps }) =>
  edge(
    row([
      ...segs.flatMap((w, i) => (i ? [gap(gaps[i - 1]), leaf(w)] : [leaf(w)])),
      leaf(0, 0, "end", { stretch: 1e15 }),
    ])
  );
// natural width and shrink of each line
const rows = (m) =>
  rowsOf(m.t, 0).map(({ things }) => [
    things.reduce((n, q) => n + (q.d.w ?? 0), 0),
    things.reduce((n, q) => n + (q.d.shrink ?? 0), 0),
  ]);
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
      ls = rows(s.m);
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
    // TeX leaves out the last line when only one way to end is left
    const end = p.lastFree ? cost.row(rowsOf(s.m.t, 0).at(-1).row)[2] : 0,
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
