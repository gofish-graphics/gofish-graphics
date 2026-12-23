// One solver, five kinds of layout, each at two sizes. Writes gallery.svg: `node gallery.mjs`
import { writeFileSync } from "node:fs";
import { chart, knuthPlass, pep, railroad } from "./costs.mjs";
import {
  box,
  br,
  choose,
  data,
  edge,
  leaf,
  lines,
  places,
  prefer,
  row,
  solve,
  stack,
  wrap,
} from "./solver.mjs";
const CH = 0.602 * 11,
  LH = 15,
  FONT = "Menlo";
const out = [];
let X = 16,
  Y = 40,
  tall = 0;
const panel = (title, W, H, g) => {
  out.push(
    `<g transform="translate(${X},${Y})"><text y="-10" fill="#777">${title}</text><path d="M${W},0V${H}" stroke="#ddd"/><path d="M0,0V${H}" stroke="#ddd"/>${g}</g>`
  );
  X += W + 40;
  tall = Math.max(tall, H);
};
const next = () => {
  X = 16;
  Y += tall + 50;
  tall = 0;
};
const text = (x, y, t, more = "") =>
  `<text x="${x}" y="${y}" xml:space="preserve" ${more}>${t}</text>`;
const seq = (xs, gap) => row(xs.flatMap((x, i) => (i ? [gap, x] : [x])));
const timed = (d, W, cost) => {
  const s = solve(d, W, cost);
  console.log(`${s.ms} ms, kept ${s.most}`);
  const all = places(s.m);
  return { all, H: Math.max(...all.map((q) => q.y + q.h)) };
};

// 1. code: a call on one line, or its arguments under each other
{
  const v = (s) => leaf(s.length * CH, LH, s);
  const call = (f, xs) => {
    const parts = xs.map((x, i) => (i < xs.length - 1 ? row([x, v(",")]) : x));
    return choose([
      row([v(f + "("), seq(parts, v(" ")), v(")")]),
      row([edge(row([v(f + "("), br(), v("  "), stack(parts), br(), v(")")]))]),
    ]);
  };
  const doc = call("chart", [
    v("fish"),
    call("spread", [v("species"), v("x")]),
    call("rect", [
      call("height", [v("count")]),
      call("fill", [v("lake"), v("blues")]),
    ]),
  ]);
  for (const chars of [74, 44, 24]) {
    const { all, H } = timed(doc, chars * CH, pep);
    panel(
      `${chars} columns`,
      chars * CH,
      H,
      all.map((q) => text(q.x, q.y + 11, q.d.s)).join("")
    );
  }
  next();
}

// 2. railroad diagrams. A grammar is a word, a sequence [..], or { a, b }: a over b
{
  let id = 0;
  const node = (g) => {
    if (typeof g === "string") {
      const n = { word: g, id: id++ },
        l = leaf(g.length * CH + 12, 26, n);
      return { d: l, first: n.id, last: n.id, edges: [] };
    }
    if (Array.isArray(g)) {
      const ns = g.map(node);
      return {
        d: wrap(
          ns.map((n) => n.d),
          leaf(12),
          row([leaf(10), br(), leaf(10, 36, undefined, { above: 23 })])
        ),
        first: ns[0].first,
        last: ns.at(-1).last,
        edges: [
          ...ns.flatMap((n) => n.edges),
          ...ns.slice(1).map((n, i) => [ns[i].last, n.first]),
        ],
      };
    }
    const [a, b] = [node(g.a), node(g.b)],
      [i, o] = [id++, id++];
    return {
      d: row([
        leaf(14, 0, { id: i, in: true }),
        box(lines(a.d, b.d)),
        leaf(14, 0, { id: o, out: true }),
      ]),
      first: i,
      last: o,
      edges: [
        ...a.edges,
        ...b.edges,
        [i, a.first],
        [i, b.first],
        [a.last, o],
        [b.last, o],
      ],
    };
  };
  const g = node([
    "SELECT",
    { a: "DISTINCT", b: "ALL" },
    { a: "*", b: ["column", { a: ["AS", "alias"], b: "," }] },
    "FROM",
    "table",
    { a: ["WHERE", "condition"], b: ["GROUP", "BY", "column"] },
    ";",
  ]);
  for (const W of [900, 420]) {
    const { all, H } = timed(g.d, W, railroad),
      at = new Map(
        all
          .filter((q) => q.d.s)
          .map((q) => [
            q.d.s.id,
            { ...q.d.s, x: q.x, y: q.y + q.h / 2, r: q.x + q.w },
          ])
      );
    const rail = ([i, j]) => {
      const a = at.get(i),
        b = at.get(j),
        from = a.in ? a.x : a.r,
        to = b.out ? b.r : b.x;
      if (Math.abs(a.y - b.y) < 0.01) return `M${from},${a.y}H${to}`;
      if (to < from)
        return `M${from},${a.y}h6V${b.y - 18}H${to - 6}V${b.y}H${to}`;
      return a.in
        ? `M${from},${a.y}h7V${b.y}H${to}`
        : `M${from},${a.y}H${to - 7}V${b.y}H${to}`;
    };
    panel(
      `${W} px`,
      W,
      H,
      `<path d="${g.edges.map(rail).join("")}" fill="none" stroke="#888" stroke-width="1.5"/>` +
        [...at.values()]
          .filter((q) => q.word)
          .map(
            (q) =>
              `<rect x="${q.x}" y="${q.y - 9}" width="${q.r - q.x}" height="18" rx="9" fill="#eaf0f7" stroke="#4c78a8"/>${text((q.x + q.r) / 2, q.y + 4, q.word, 'text-anchor="middle"')}`
          )
          .join("")
    );
  }
  next();
}

// 3. a justified paragraph: Knuth and Plass's cost, and every gap a spring
{
  const words =
    "A line of text is a row of words with a spring between each two. The row picks how far its springs move so that it fills the room it has, which is how a flex row shares what is left over, and how a chart picks the scale of its axis.".split(
      " "
    );
  const sp = 65536, // TeX's unit
    w = (n) => Math.round(n * sp);
  const doc = edge(
    row([
      ...words.flatMap((t, i) => {
        const word = leaf(w(t.length * CH), w(LH), t);
        return i
          ? [
              choose([
                leaf(w(CH), 0, undefined, {
                  stretch: w(CH),
                  shrink: w(CH / 2),
                }),
                br(),
              ]),
              word,
            ]
          : [word];
      }),
      leaf(0, 0, undefined, { stretch: 1e15 }),
    ])
  );
  for (const W of [560, 330, 230]) {
    const { all, H } = timed(doc, w(W), knuthPlass({ tolerance: 10000 }));
    panel(
      `${W} px`,
      W,
      H / sp,
      all
        .filter((q) => q.d.s)
        .map((q) => text(q.x / sp, q.y / sp + 11, q.d.s))
        .join("")
    );
  }
  next();
}

// 4. a flex row: shares of 1, 2 and 1, whose text wraps to the width its column gets
{
  const words = (t) =>
    wrap(
      t.split(" ").map((q) => leaf(q.length * CH, LH, q)),
      leaf(CH),
      br({ cost: [0, 1] })
    );
  const column = (fr, t) =>
    row([
      leaf(8),
      box(words(t), { w: data(fr), s: { column: true } }),
      leaf(8),
    ]);
  const doc = (W) =>
    box(
      row([
        column(1, "Bluegill"),
        column(2, "Largemouth bass and rainbow trout"),
        column(1, "Northern pike"),
      ]),
      { w: W, fit: true }
    );
  for (const W of [600, 320]) {
    const { all, H } = timed(doc(W), W, chart());
    panel(
      `${W} px`,
      W,
      H,
      all
        .filter((q) => q.d.s)
        .map((q) =>
          q.d.s.column
            ? `<rect x="${q.x - 4}" y="${q.y - 2}" width="${q.w + 8}" height="${q.h + 2}" fill="#eaf0f7"/>`
            : text(q.x, q.y + 11, q.d.s)
        )
        .join("")
    );
  }
  next();
}

// 5. a chart inside a chart's label: every box has its own scale
{
  const bars = (vs, w, color) =>
    box(row(vs.map((v) => leaf(5, data(v), { color }, { above: data(v) }))), {
      w: vs.length * 5,
      h: 26,
      fit: true,
      align: 1,
      s: undefined,
    });
  const lakes = [
    ["North lake", 46, [3, 5, 9, 14, 15]],
    ["East lake", 31, [12, 9, 6, 3, 1]],
    ["Long lake", 14, [2, 4, 3, 2, 3]],
  ];
  const doc = (W, H) =>
    box(
      stack(
        lakes.flatMap(([name, v, by], i) => {
          const label = row([
            leaf(6),
            leaf(name.length * CH, LH, name),
            leaf(6),
            bars(by, 25, "#e08214"),
            leaf(6),
          ]);
          return [
            ...(i ? [leaf(0, 8)] : []),
            prefer(1, [
              box(label, { w: data(v), h: 30, s: { bar: true, inside: true } }),
              row([leaf(data(v), 30, { bar: true }), label]),
            ]),
          ];
        })
      ),
      { w: W, h: H, fit: true }
    );
  for (const W of [520, 300, 190]) {
    const { all, H } = timed(doc(W, 110), W, chart());
    panel(
      `${W} px`,
      W,
      H,
      all
        .filter((q) => q.d.s)
        .map((q) =>
          q.d.s.bar || q.d.s.color
            ? `<rect x="${q.x}" y="${q.y}" width="${q.w - (q.d.s.color ? 1 : 0)}" height="${q.h}" fill="${q.d.s.color ?? "#9ecae1"}"/>`
            : text(q.x, q.y + 11, q.d.s)
        )
        .join("")
    );
  }
  next();
}
writeFileSync(
  new URL("gallery.svg", import.meta.url),
  `<svg xmlns="http://www.w3.org/2000/svg" width="1440" height="${Y}" font-family="${FONT}" font-size="11" fill="#222"><rect width="100%" height="100%" fill="white"/>${out.join("\n")}</svg>`
);
