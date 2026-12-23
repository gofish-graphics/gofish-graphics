// The generic solver with Typst's cost, against real Typst. `node typst.mjs [data.jsonl]`, data from read-typst.py.
import { readFileSync } from "node:fs";
import { leaf, solve, typst, wrap } from "./solver.mjs";
const paragraphs = readFileSync(
  process.argv[2] ?? new URL("typst.jsonl", import.meta.url),
  "utf8"
)
  .trim()
  .split("\n")
  .map((line) => JSON.parse(line));
const r = {
  paragraphs: 0,
  sameLines: 0,
  sameCost: 0,
  TypstCheaper: 0,
  oursCheaper: 0,
  otherHyphens: 0,
  runOver: 0,
  ms: 0,
  slowest: 0,
};
for (const p of paragraphs) {
  const cost = typst({ size: p.size });
  const gaps = p.gaps.map((g) =>
    g
      ? {
          stay: { gaps: 1 },
          brk: { w: p.hyphen, dash: true, before: g[0], after: g[1] },
        }
      : {
          stay: {
            w: p.space,
            stretch: p.space / 2,
            shrink: p.space / 3,
            spaces: 1,
            gaps: 1,
          },
        }
  );
  const s = solve(
    wrap(
      p.segs.map((w) => leaf(w)),
      gaps
    ),
    p.room,
    cost,
    5000
  );
  const breaks = [];
  for (let q = s.m; q; q = q.t?.[0] === "under" ? q.t[1] : null)
    if (q.at !== undefined) breaks.unshift(q.at);
  // the text of the rows that end at the given breaks, and their cost worked out row by row
  const text = (ends) => {
    let i = 0;
    return [...ends, p.segs.length - 1].map((j) => {
      let t = "";
      for (; i <= j; i++)
        t +=
          p.pieces[i] +
          (i === j ? (p.gaps[i] ? "-" : "") : p.gaps[i] ? "" : " ");
      return t;
    });
  };
  const price = (ends) => {
    let i = 0,
      prev,
      total = [0, 0];
    for (const j of [...ends, p.segs.length - 1]) {
      const row = {
        end: 0,
        stretch: 0,
        shrink: 0,
        spaces: 0,
        gaps: 0,
        room: p.room,
        last: j === p.segs.length - 1,
        prev,
        broke: gaps[j]?.brk,
      };
      for (; i <= j; i++) {
        row.end += p.segs[i];
        if (i < j)
          for (const [k, v] of Object.entries(gaps[i].stay))
            row[k === "w" ? "end" : k] += v;
      }
      row.end += row.broke?.w ?? 0;
      total[0] += row.end - row.shrink > p.room + 1e-6;
      total[1] += cost.row(row)[1];
      prev = cost.carry(row);
    }
    return total;
  };
  r.paragraphs++;
  r.ms += s.ms;
  r.slowest = Math.max(r.slowest, s.ms);
  r.runOver += s.cost[0] > 0;
  if (text(breaks).join("\n") === p.lines.join("\n")) {
    r.sameLines++;
    r.sameCost++;
    continue;
  }
  // find Typst's breaks among ours
  const theirs = [];
  let at = 0,
    known = true;
  for (const l of p.lines.slice(0, -1)) {
    let t = "",
      k = at;
    for (; k < p.segs.length; k++) {
      t += p.pieces[k];
      if (t + (p.gaps[k] ? "-" : "") === l) break;
      if (!p.gaps[k]) t += " ";
    }
    if (k === p.segs.length) {
      known = false;
      break;
    }
    theirs.push(k);
    at = k + 1;
  }
  if (!known) {
    r.otherHyphens++;
    if (process.env.SHOW)
      console.log("other hyphens", p.room, p.lines.join(" / ").slice(0, 300));
    continue;
  }
  const [a, b] = [s.cost, price(theirs)],
    d = b[0] - a[0] || (b[1] - a[1]) / a[1];
  r[Math.abs(d) < 1e-6 ? "sameCost" : d > 0 ? "oursCheaper" : "TypstCheaper"]++;
  if (process.env.SHOW && Math.abs(d) >= 1e-6)
    console.log(
      p.room,
      a,
      price(breaks),
      b,
      "\n ours  ",
      text(breaks).join(" / "),
      "\n typst ",
      p.lines.join(" / ")
    );
}
console.log(r);
