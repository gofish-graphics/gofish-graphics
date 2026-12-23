// A bar chart whose labels stay on one row, wrap, lean or turn, and the same bars sideways.
// Writes bars.svg and bars-sideways.svg: `node --stack-size=50000 bars.mjs`
import { writeFileSync } from "node:fs";
import {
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
  wrap,
} from "./solver.mjs";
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
const wrapped = (name, w, size) =>
  cell(
    w,
    wrap(
      words(name).map((t) => leaf(t.length * CH, LH, { text: t })),
      words(name).map(() => ({ stay: { w: CH } }))
    ),
    size
  );
const upright = (W) => {
  const n = fish.length;
  // bars in the room that is left beside a margin, over a row of labels
  const chart = (margin, label) => {
    const band = (W - margin) / n;
    return stack([
      row([
        leaf(margin, 0),
        ...fish.map(([, v]) =>
          leaf(
            band,
            data(v, LH),
            { bar: true, value: v },
            { above: data(v, LH) }
          )
        ),
      ]),
      leaf(0, GAP),
      row([leaf(margin, 0), ...fish.map(([name]) => label(name, band))]),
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
        leaf(
          LH / s,
          name.length * CH * s + LH * c,
          { text: name, a, band },
          { above: 0 }
        )
      )
    );
  };
  return choose([
    chart(0, (name, w) => wrapped(name, w)),
    turned(45),
    turned(90),
  ]);
};
// Labels beside the bars: the wider their column, the less room for the bars. Every bar has a band of the same height, and
// `apart` is the least space between one label and the next. A label that would come closer does not fit its band.
const sideways = (H, apart) => {
  const widths = [
    ...new Set(
      fish.flatMap(([name]) => [name, ...words(name)]).map((t) => t.length)
    ),
  ].sort((a, b) => b - a);
  const pitch = (H + apart) / fish.length,
    h = pitch - apart;
  return choose(
    widths.map((w) =>
      stack(
        fish.flatMap(([name, v], i) => [
          ...(i ? [leaf(0, apart)] : []),
          row([
            wrapped(name, w * CH, { h }),
            leaf(GAP, 0),
            leaf(data(v), LH, { bar: true, value: v, side: true }),
            leaf(20, 0),
          ]),
        ])
      )
    )
  );
};
const pad = 16,
  out = [];
let X = pad,
  tallest = 0;
const draw = (W, H, { layout, scale }, title) => {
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
  tallest = Math.max(tallest, H);
};
const save = (name) => {
  writeFileSync(
    new URL(name, import.meta.url),
    `<svg xmlns="http://www.w3.org/2000/svg" width="${X}" height="${tallest + 60}" font-family="Menlo" font-size="${SIZE}" fill="#222"><rect width="100%" height="100%" fill="white"/>${out.splice(0).join("\n")}</svg>`
  );
  X = pad;
  tallest = 0;
};
const run = (d, W, H, price) => {
  const t = Date.now(),
    steps = scales(solve(d, W, cost(price), { tall: H }));
  console.log(
    `${W}x${H}`,
    `${Date.now() - t} ms`,
    steps
      .map((q) => `cost ${q.cost[0]} bars ${(q.scale * 46).toFixed(0)} px`)
      .join(", ")
  );
  return steps;
};
// how much a smaller plot costs: the whole plot is worth 40
const pick = (steps) => {
  const price = (s) => s.cost[0] + 40 * (1 - s.scale / steps.at(-1).scale);
  return steps.reduce((a, b) => (price(b) < price(a) ? b : a));
};
for (const W of [690, 420, 270, 110])
  draw(W, 190, pick(run(upright(W), W, 190, 5)), `${W} px`);
save("bars.svg");
const wrappedCount = (s) =>
  s.cost[0]
    ? `${s.cost[0]} label${s.cost[0] > 1 ? "s" : ""} wrapped`
    : "none wrapped";
for (const [H, apart, title] of [
  [180, 2, "2 px apart: "],
  [180, 10, "10 px apart: "],
  [240, 10, "taller: "],
]) {
  const steps = run(sideways(H, apart), 230, H, 0);
  for (const s of H === 240 ? steps : steps.slice(-1))
    draw(230, H, s, title + wrappedCount(s));
}
save("bars-sideways.svg");
