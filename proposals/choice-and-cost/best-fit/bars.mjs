// A bar chart whose labels stay on one row, wrap, lean or turn. Writes bars.svg and bars-sideways.svg: `node --stack-size=50000 bars.mjs`
import { writeFileSync } from "node:fs";
import { alt, beside, cell, leaf, lines, places, wrap } from "./solver.mjs";
import { scales } from "./scale.mjs";
const data = [
  ["Bluegill", 46],
  ["Largemouth bass", 31],
  ["Channel catfish", 24],
  ["Yellow perch", 38],
  ["Rainbow trout", 17],
  ["Northern pike", 9],
];
const SIZE = 11,
  CH = 0.602 * SIZE,
  LH = 14,
  GAP = 6; // Menlo
const row = (xs) => xs.reduceRight((r, a) => beside(a, r));
const turn = (deg) => (deg * Math.PI) / 180;
const words = (name) => name.split(" ");
const wrapped = (name, w) =>
  cell(
    w,
    wrap(
      words(name).map((t) => leaf(t.length * CH, LH, { text: t })),
      words(name).map(() => ({ stay: { w: CH } }))
    )
  );
const upright = (W) => (k) => {
  const n = data.length;
  // bars in the room that is left beside a margin, over a row of labels
  const chart = (margin, label) => {
    const band = (W - margin) / n;
    return lines(
      row([
        leaf(margin, 0),
        ...data.map(([, v]) =>
          leaf(
            band,
            LH + v * k,
            { bar: v * k, value: v },
            { above: LH + v * k }
          )
        ),
      ]),
      lines(
        leaf(0, GAP),
        row([leaf(margin, 0), ...data.map(([name]) => label(name, band))])
      )
    );
  };
  const turned = (deg) => {
    const s = Math.sin(turn(deg)),
      c = Math.cos(turn(deg));
    // a leaning label reaches left of its bar, so the first ones may need a margin
    const margin = Math.max(
      0,
      ...data.map(([name], i) => {
        const before = (i + 0.5) / n;
        return (
          (name.length * CH * c + (LH / 2) * s - before * W) / (1 - before)
        );
      })
    );
    // side by side, turned labels need the height of a row measured across the slant
    return chart(margin, (name, band) =>
      cell(
        band,
        leaf(
          LH / s,
          name.length * CH * s + LH * c,
          { text: name, deg },
          { above: LH / 2 }
        )
      )
    );
  };
  return alt(chart(0, wrapped), alt(turned(45), turned(90)));
};
// labels beside the bars: the wider their column, the less room for the bars
const sideways = (W) => (k) => {
  const widths = [
    ...new Set(
      data.flatMap(([name]) => [name, ...words(name)]).map((t) => t.length)
    ),
  ].sort((a, b) => b - a);
  return widths
    .map((w) =>
      data
        .map(([name, v]) =>
          row([
            wrapped(name, w * CH + 0.01),
            leaf(
              GAP + v * k + 20,
              2 * LH + 2,
              { bar: v * k, value: v, side: true },
              { above: LH / 2 }
            ),
          ])
        )
        .reduceRight((r, a) => lines(a, r))
    )
    .reduceRight((r, a) => alt({ ...a }, r));
};
const cost = (H, step) => ({
  monotone: true,
  nonneg: true,
  reads: ["height"],
  extend: ({ from, to, room }) => [
    Math.max(0, to.end - room - 1e-9) - Math.max(0, from.end - room - 1e-9),
  ],
  row: (r) => [0, r.last || r.depth ? 0 : 1], // one for every extra row in a label
  option: (i) => [0, step * i], // for each alternative passed over
  whole: ({ height }) => [Math.max(0, height - H)],
});
// how much a smaller plot costs: the whole plot is worth `worth`
const pick = (steps, worth) => {
  const top = steps.at(-1).scale;
  return steps.reduce((a, b) =>
    b.cost[0] + worth * (1 - b.scale / top) <
    a.cost[0] + worth * (1 - a.scale / top)
      ? b
      : a
  );
};
const H = 190,
  pad = 16,
  out = [];
let X = pad;
const draw = (W, s, title) => {
  const g = [],
    rows = new Map();
  let band = 0;
  for (const { d, x, y } of places(s.layout)) {
    const q = d.s,
      Y = y + 14;
    if (!q) continue;
    if (q.side) {
      g.push(
        `<rect x="${x + GAP}" y="${Y - 7}" width="${q.bar}" height="14" fill="#4c78a8"/><text x="${x + GAP + q.bar + 4}" y="${Y + 4}">${q.value}</text>`
      );
    } else if (q.bar !== undefined) {
      band = d.w;
      g.push(
        `<rect x="${x + band * 0.12}" y="${Y - q.bar}" width="${band * 0.76}" height="${q.bar}" fill="#4c78a8"/><text x="${x + band / 2}" y="${Y - q.bar - 4}" text-anchor="middle">${q.value}</text>`
      );
    } else if (q.deg) {
      const a = turn(q.deg);
      g.push(
        `<text transform="translate(${x + band / 2 + 4 * Math.sin(a)},${Y - LH / 2 + 8 * Math.cos(a)}) rotate(${-q.deg})" text-anchor="end">${q.text}</text>`
      );
    } else {
      const key = band ? `${Math.floor((x + 0.01) / band)},${Y}` : Y;
      rows.set(key, [...(rows.get(key) ?? []), { q, x, Y }]);
    }
  }
  for (const ts of rows.values()) {
    const { x, Y } = ts[0],
      t = ts.map((t) => t.q.text).join(" ");
    g.push(
      band
        ? `<text x="${(Math.floor((x + 0.01) / band) + 0.5) * band}" y="${Y + 4}" text-anchor="middle">${t}</text>`
        : `<text x="${x}" y="${Y + 4}">${t}</text>`
    );
  }
  out.push(
    `<g transform="translate(${X},28)"><text fill="#777">${title}</text><rect x="0" y="12" width="${W}" height="${H + 6}" fill="none" stroke="#ddd"/>${g.join("")}</g>`
  );
  X += W + 28;
};
const save = (name) => {
  writeFileSync(
    new URL(name, import.meta.url),
    `<svg xmlns="http://www.w3.org/2000/svg" width="${X}" height="${H + 60}" font-family="Menlo" font-size="${SIZE}" fill="#222"><rect width="100%" height="100%" fill="white"/>${out.splice(0).join("\n")}</svg>`
  );
  X = pad;
};
const tell = (W, steps, ms) =>
  console.log(
    W,
    `${ms} ms`,
    steps
      .map((q) => `cost ${q.cost[0]} bars ${(q.scale * 46).toFixed(0)} px`)
      .join(", ")
  );
for (const W of [690, 420, 270, 110]) {
  const t = Date.now(),
    steps = scales(upright(W), W, cost(H, 5));
  tell(W, steps, Date.now() - t);
  draw(W, pick(steps, 40), `${W} px`);
}
save("bars.svg");
{
  const W = 250,
    t = Date.now(),
    steps = scales(sideways(W), W, cost(H, 0));
  tell(W, steps, Date.now() - t);
  const none = steps[0].cost[0];
  for (const s of steps) {
    const n = s.cost[0] - none;
    draw(W, s, n ? `${n} label${n > 1 ? "s" : ""} wrapped` : "none wrapped");
  }
}
save("bars-sideways.svg");
