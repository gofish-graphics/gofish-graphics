// Bars with their labels inside where they fit and after the end where they do not, and the function behind the choice.
// Writes bars-inside.svg: `node --stack-size=50000 inside.mjs`
import { writeFileSync } from "node:fs";
import {
  at,
  cell,
  chart as cost,
  choose,
  data,
  leaf,
  places,
  row,
  scales,
  solve,
  stack,
} from "./solver.mjs";
const fish = [
  ["Bluegill", 46],
  ["Largemouth bass", 31],
  ["Channel catfish", 24],
  ["Yellow perch", 38],
  ["Rainbow trout", 17],
  ["Northern pike", 9],
];
const CH = 0.602 * 11,
  BAR = 20,
  STEP = 26,
  PAD = 5;
const long = (name) => name.length * CH + 2 * PAD;
const bar = ([name, v]) =>
  choose([
    cell(data(v), leaf(long(name), BAR, { text: name, inside: true }), {
      h: BAR,
      above: BAR / 2,
      s: { bar: true },
    }),
    row([
      leaf(data(v), BAR, { bar: true }),
      leaf(long(name), BAR, { text: name }),
    ]),
  ]);
const chart = stack(
  fish.flatMap((f, i) => (i ? [leaf(0, STEP - BAR), bar(f)] : [bar(f)]))
);
const H = STEP * fish.length - (STEP - BAR),
  out = [];
let X = 16;
for (const W of [420, 260, 150]) {
  const found = solve(chart, W, cost(1), { tall: H }),
    steps = scales(found),
    { pieces } = found,
    s = steps.at(-1);
  console.log(
    W,
    `scale ${s.scale.toFixed(2)}, ${s.cost[0]} labels after their bar, ${pieces.length} pieces`
  );
  const g = places(s.layout, s.scale)
    .filter((p) => p.d.s)
    .map(({ d, x, y, w, h }) => {
      const q = d.s;
      return q.bar
        ? `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#4c78a8"/>`
        : `<text x="${x + PAD}" y="${y + 14}" fill="${q.inside ? "white" : "#222"}">${q.text}</text>`;
    });
  out.push(
    `<g transform="translate(${X},34)"><text y="-12" fill="#777">${W} px</text><rect width="${W}" height="${H}" fill="none" stroke="#ddd"/>${g.join("")}</g>`
  );
  X += W + 28;
}
// the width one bar needs, as the scale grows
{
  const [name] = fish[4],
    { pieces } = solve(bar(fish[4]), 1e6, cost(1)),
    w = 300,
    top = 12,
    wide = 230;
  const x = (s) => (s / top) * w,
    y = (n) => H - (n / wide) * H;
  const lines = pieces.map((m) => {
    const hi = Math.min(m.hi, top),
      inside = m.t[3] === 0;
    return `<line x1="${x(m.lo)}" y1="${y(at(m.r, m.lo))}" x2="${x(hi)}" y2="${y(at(m.r, hi))}" stroke="${inside ? "#4c78a8" : "#e08214"}" stroke-width="2.5"/><text x="${x((m.lo + hi) / 2) + 8}" y="${y(at(m.r, (m.lo + hi) / 2)) + (inside ? 16 : -10)}" text-anchor="${inside ? "start" : "end"}" fill="${inside ? "#4c78a8" : "#b35806"}">${inside ? "inside" : "after"}</text>`;
  });
  out.push(
    `<g transform="translate(${X + 10},34)"><text y="-12" fill="#777">width "${name}" needs at each scale</text><path d="M0,0V${H}H${w}" fill="none" stroke="#999"/>${lines.join("")}<text x="${w}" y="${H + 16}" text-anchor="end" fill="#777">scale (px per fish)</text></g>`
  );
  X += w + 30;
}
writeFileSync(
  new URL("bars-inside.svg", import.meta.url),
  `<svg xmlns="http://www.w3.org/2000/svg" width="${X}" height="${H + 60}" font-family="Menlo" font-size="11" fill="#222"><rect width="100%" height="100%" fill="white"/>${out.join("\n")}</svg>`
);
