// A bar chart whose labels stay on one row, wrap, lean or turn, and the same bars sideways.
// Writes bars.svg and bars-sideways.svg: `node bars.mjs`
import { writeFileSync } from "node:fs";
import {
  best,
  box,
  cell,
  choose,
  data,
  places,
  row,
  stack,
  wrap,
} from "./functions.mjs";
const fish = [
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
const words = (name) => name.split(" ");
const wrapped = (name, w) =>
  wrap(
    w,
    words(name).map((t) => box(t.length * CH, LH, { text: t })),
    { gap: CH }
  );
const upright = (W) => {
  const n = fish.length;
  // bars in the room that is left beside a margin, over a row of labels
  const chart = (margin, label) => {
    const band = (W - margin) / n;
    return stack([
      row([
        box(margin, 0),
        ...fish.map(([, v]) =>
          box(band, data(v, LH), { bar: true, value: v }, data(v, LH))
        ),
      ]),
      box(0, GAP),
      row([box(margin, 0), ...fish.map(([name]) => label(name, band))]),
    ]);
  };
  const turned = (deg) => {
    const a = (deg * Math.PI) / 180,
      s = Math.sin(a),
      c = Math.cos(a);
    // a leaning label reaches left of its bar, so the first ones may need a margin
    const margin = Math.max(
      0,
      ...fish.map(([name], i) => {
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
        box(LH / s, name.length * CH * s + LH * c, { text: name, a, band }, 0)
      )
    );
  };
  return choose([chart(0, wrapped), turned(45), turned(90)], (i) => 5 * i);
};
// labels beside the bars: the wider their column, the less room for the bars
const sideways = () => {
  const widths = [
    ...new Set(
      fish.flatMap(([name]) => [name, ...words(name)]).map((t) => t.length)
    ),
  ].sort((a, b) => b - a);
  return choose(
    widths.map((w) =>
      stack(
        fish.map(([name, v]) =>
          row([
            wrapped(name, w * CH),
            box(GAP, 0),
            box(
              data(v),
              2 * LH + 2,
              { bar: true, value: v, side: true },
              LH / 2
            ),
            box(20, 0),
          ])
        )
      )
    )
  );
};
const H = 190,
  pad = 16,
  out = [];
let X = pad;
const draw = (W, { layout, scale }, title) => {
  const g = [],
    rows = new Map(),
    all = places(layout, scale).filter((p) => p.d.s);
  const band = all.find((p) => p.d.s.bar && !p.d.s.side)?.w;
  for (const { d, x, y, w, h } of all) {
    const q = d.s;
    if (q.side)
      g.push(
        `<rect x="${x}" y="${y}" width="${w}" height="${LH}" fill="#4c78a8"/><text x="${x + w + 4}" y="${y + 11}">${q.value}</text>`
      );
    else if (q.bar)
      g.push(
        `<rect x="${x + w * 0.12}" y="${y + LH}" width="${w * 0.76}" height="${h - LH}" fill="#4c78a8"/><text x="${x + w / 2}" y="${y + LH - 4}" text-anchor="middle">${q.value}</text>`
      );
    else if (q.a)
      g.push(
        `<text transform="translate(${x + q.band / 2 + 4 * Math.sin(q.a)},${y + 8 * Math.cos(q.a)}) rotate(${(-q.a * 180) / Math.PI})" text-anchor="end">${q.text}</text>`
      );
    else {
      const key = `${band ? Math.floor((x + 0.01) / band) : 0},${y.toFixed(3)}`;
      rows.set(key, [...(rows.get(key) ?? []), { q, x, y }]);
    }
  }
  for (const ts of rows.values()) {
    const { x, y } = ts[0],
      t = ts.map((t) => t.q.text).join(" ");
    g.push(
      band
        ? `<text x="${(Math.floor((x + 0.01) / band) + 0.5) * band}" y="${y + 11}" text-anchor="middle">${t}</text>`
        : `<text x="${x}" y="${y + 11}">${t}</text>`
    );
  }
  out.push(
    `<g transform="translate(${X},28)"><text fill="#777">${title}</text><rect y="12" width="${W}" height="${H + 6}" fill="none" stroke="#ddd"/><g transform="translate(0,14)">${g.join("")}</g></g>`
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
const run = (d, W) => {
  const t = Date.now(),
    { steps } = best(d, W, H);
  console.log(
    W,
    `${Date.now() - t} ms`,
    steps
      .map((q) => `cost ${q.cost} bars ${(q.scale * 46).toFixed(0)} px`)
      .join(", ")
  );
  return steps;
};
// how much a smaller plot costs: the whole plot is worth 40
const pick = (steps) => {
  const price = (s) => s.cost + 40 * (1 - s.scale / steps.at(-1).scale);
  return steps.reduce((a, b) => (price(b) < price(a) ? b : a));
};
for (const W of [690, 420, 270, 110])
  draw(W, pick(run(upright(W), W)), `${W} px`);
save("bars.svg");
for (const s of run(sideways(), 250))
  draw(
    250,
    s,
    s.cost ? `${s.cost} label${s.cost > 1 ? "s" : ""} wrapped` : "none wrapped"
  );
save("bars-sideways.svg");
