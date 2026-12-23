import { at, cmp } from "./solver.mjs";
// The trade between prices and scale, for a chart in a box of a known size: from the cheapest layout, each with the largest
// scale it fits at. A layout that only fits at scale 0 is left out.
export const steps = ({ pieces }) => {
  const out = [],
    all = pieces
      .filter(
        (m) =>
          m.hi > 1e-6 &&
          at(m.c[0] ?? 0, m.hi === Infinity ? m.lo + 1 : (m.lo + m.hi) / 2) <=
            1e-9
      )
      .map((m) => ({
        scale: m.hi,
        cost: m.c.slice(1).map((f) => at(f, m.hi)),
        layout: m,
      }))
      .sort((a, b) => cmp(a.cost, b.cost) || b.scale - a.scale);
  for (const s of all)
    if (!out.length || s.scale > out.at(-1).scale + 1e-9) out.push(s);
  return out;
};
