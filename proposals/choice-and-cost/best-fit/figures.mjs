// The pictures of the proposal page, one list of panels for each example: `node figures.mjs` checks them and prints what was chosen.
// They use the default cost the page proposes: the least overflow, the largest scale, the fewest new rows, the earlier alternative.
import {
  chart,
  inOrder,
  knuthPlass,
  largest,
  overflow,
  railroad,
  rows,
} from "./costs.mjs";
import {
  box,
  br,
  choose,
  data,
  edge,
  leaf,
  lines,
  places,
  priced,
  row,
  solve,
  stack,
  times,
  wrap,
} from "./solver.mjs";
import { steps } from "./steps.mjs";
const CH = 6.6,
  LH = 14,
  BLUE = "#4c78a8",
  PALE = "#eaf0f7",
  GREY = "#777";
// no xml:space="preserve": prettier puts the text on a line of its own, and those spaces would then be drawn
const text = (x, y, t, more = "") =>
  `<text x="${+x.toFixed(2)}" y="${+y.toFixed(2)}" ${more}>${t}</text>`;
const rect = (x, y, w, h, fill, more = "") =>
  `<rect x="${+x.toFixed(2)}" y="${+y.toFixed(2)}" width="${+w.toFixed(2)}" height="${+h.toFixed(2)}" fill="${fill}" ${more}/>`;
const panel = (title, w, h, body) => ({ title, w, h, body });
const BEST = { worth: (s) => times(-1, s) },
  ROW = { cost: [0, 0, 1] };
// alternatives in the order they are written
const ordered = (xs) =>
  choose(xs.map((x, i) => (i ? priced([0, 0, 0, i], x) : x)));
export const said = [];
export const asked = []; // every description with its room, for cost-terms.mjs
// the pictures charge new rows and the order of the alternatives in the description. Here rows are a term of the cost, and the
// order comes after the last term
export const retold = (d, n, done = new Map()) => {
  if (!d) return d;
  if (!done.has(d)) {
    const { xs, a, b, cost } = d,
      o = { ...d };
    if (cost) {
      if (cost[3]) o.cost = [...Array(n).fill(0), cost[3]];
      else if (d.t === "br") delete o.cost;
    }
    done.set(d, o);
    if (xs) o.xs = xs.map((x) => retold(x, n, done));
    if (a) o.a = retold(a, n, done);
    if (b) o.b = retold(b, n, done);
  }
  return done.get(d);
};
// the best layout under the default cost, checked against the list of trades between rows and scale: the last has the largest scale
const best = (d, W, H, name, check = true, terms) => {
  if (terms) {
    const q = retold(box(d, { w: W, h: H, fit: true }), terms.length);
    return { all: places(solve(q, W, inOrder(terms)).m) };
  }
  asked.push({ name, kind: "best", d: box(d, { w: W, h: H, fit: true }), W });
  const s = solve(asked.at(-1).d, W, chart(BEST));
  const last = check && steps(solve(box(d, { w: W, h: H }), W, chart())).at(-1);
  const near = (a = 0, b = 0) => Math.abs(a - b) < 1e-6;
  const agrees = !check
    ? ""
    : near(s.cost[1], -last.scale) &&
        near(s.cost[2], last.cost[1]) &&
        near(s.cost[3], last.cost[2])
      ? "agrees"
      : "WRONG";
  said.push(
    `${name}: cost ${s.cost.map((c) => +c.toFixed(1))}, ${s.ms} ms ${agrees}`
  );
  return { all: places(s.m) };
};
const fish = [
  ["Bluegill", 46],
  ["Largemouth bass", 31],
  ["Channel catfish", 24],
  ["Yellow perch", 38],
  ["Rainbow trout", 17],
  ["Northern pike", 9],
];
const label = (name, w, h) =>
  box(
    wrap(
      name.split(" ").map((t) => leaf(t.length * CH, LH, { text: t })),
      leaf(CH),
      br(ROW)
    ),
    { w, h }
  );

// ---- labels under bars
const under = (W, H = 190, terms, title) => {
  const n = fish.length;
  const plot = (margin, lab) => {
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
      leaf(0, 6),
      row([leaf(margin, 0), ...fish.map(([name]) => lab(name, band))]),
    ]);
  };
  const turned = (deg) => {
    const a = (deg * Math.PI) / 180,
      s = Math.sin(a),
      c = Math.cos(a);
    const margin = Math.max(
      0,
      ...fish.map(([name], i) => {
        const before = (i + 0.5) / n;
        return (
          (name.length * CH * c + (LH / 2) * s - before * W) / (1 - before)
        );
      })
    );
    return plot(margin, (name, band) =>
      box(
        leaf(
          LH / s,
          name.length * CH * s + LH * c,
          { text: name, a, band },
          { above: 0 }
        ),
        { w: band }
      )
    );
  };
  const { all } = best(
    ordered([plot(0, (name, w) => label(name, w - 6)), turned(45), turned(90)]),
    W,
    H,
    `under ${W}`,
    true,
    terms
  );
  const g = [],
    bars = all.filter((q) => q.d.s?.bar);
  for (const { d, x, y, w, h } of all.filter((q) => q.d.s)) {
    const q = d.s;
    if (q.bar)
      g.push(
        rect(x + w * 0.12, y + LH, w * 0.76, h - LH, BLUE),
        text(x + w / 2, y + LH - 4, q.value, 'text-anchor="middle"')
      );
    else if (q.a)
      g.push(
        `<text transform="translate(${(x + q.band / 2 + 4 * Math.sin(q.a)).toFixed(2)},${(y + 8 * Math.cos(q.a)).toFixed(2)}) rotate(${(-q.a * 180) / Math.PI})" text-anchor="end">${q.text}</text>`
      );
  }
  // the upright labels: words on one row of one band are one text
  const rows = new Map(),
    band = bars[0].w;
  for (const { d, x, y } of all.filter((q) => q.d.s?.text && !q.d.s.a)) {
    const i = bars.findIndex(
        (b) =>
          Math.abs(b.x - x) < band &&
          fish[bars.indexOf(b)][0].includes(d.s.text)
      ),
      k = `${i},${y.toFixed(1)}`;
    rows.set(k, { i, y, t: [...(rows.get(k)?.t ?? []), d.s.text] });
  }
  for (const { i, y, t } of rows.values())
    g.push(text((i + 0.5) * band, y + 11, t.join(" "), 'text-anchor="middle"'));
  return panel(title ?? `${W} px`, W, H + 4, g.join(""));
};

// ---- labels beside bars, no closer than `apart`
const beside = (H, apart, W = 230) => {
  const pitch = (H + apart) / fish.length,
    h = pitch - apart;
  const widths = [
    ...new Set(
      fish.flatMap(([n]) => [n, ...n.split(" ")]).map((t) => t.length)
    ),
  ].sort((a, b) => b - a);
  const d = choose(
    widths.map((w) =>
      stack(
        fish.flatMap(([name, v], i) => [
          ...(i ? [leaf(0, apart)] : []),
          row([
            label(name, w * CH, h),
            leaf(6, 0),
            leaf(data(v), LH, { bar: v }),
            leaf(20, 0),
          ]),
        ])
      )
    )
  );
  const { all } = best(d, W, H, `beside ${H}, ${apart} apart`);
  // names end at the bars, as on a y axis: each row of words moves right by the space after it
  const shown = all.filter((q) => q.d.s),
    left = shown.find((q) => q.d.s.bar).x - 6;
  const shift = (y) =>
    left -
    Math.max(
      ...shown
        .filter((q) => q.d.s.text && Math.abs(q.y - y) < 0.01)
        .map((q) => q.x + q.w)
    );
  return panel(
    `${H} px tall, ${apart} px apart`,
    W,
    H,
    shown
      .map(({ d: { s: q }, x, y, w }) =>
        q.bar
          ? rect(x, y, w, LH, BLUE) + text(x + w + 4, y + 11, q.bar)
          : text(x + shift(y), y + 11, q.text)
      )
      .join("")
  );
};

// ---- labels in or after bars
const inside = (W) => {
  const long = (n) => n.length * CH + 10,
    H = 26 * fish.length - 6;
  const { all } = best(
    stack(
      fish.flatMap(([name, v], i) => [
        ...(i ? [leaf(0, 6)] : []),
        ordered([
          box(leaf(long(name), 20, { text: name, inside: true }), {
            w: data(v),
            h: 20,
            s: { bar: true },
          }),
          row([
            leaf(data(v), 20, { bar: true }),
            leaf(long(name), 20, { text: name }),
          ]),
        ]),
      ])
    ),
    W,
    H,
    `inside ${W}`
  );
  return panel(
    `${W} px`,
    W,
    H,
    all
      .filter((q) => q.d.s)
      .map(({ d: { s: q }, x, y, w, h }) =>
        q.bar
          ? rect(x, y, w, h, BLUE)
          : text(x + 5, y + 14, q.text, q.inside ? 'fill="white"' : "")
      )
      .join("")
  );
};

// ---- a waffle: the largest cell
const waffle = (W, H) => {
  const kinds = [
    ["#4c78a8", 31],
    ["#e08214", 24],
    ["#59a14f", 18],
  ].flatMap(([c, n]) => Array(n).fill(c));
  // many rows of breaks reach the same cell size. The picture takes the one that fills each row before the next
  const { all } = best(
    wrap(kinds.map(() => leaf(data(1), data(1), {}))),
    W,
    H,
    `waffle ${W}x${H}`,
    false
  );
  const size = all.find((q) => q.d.s).w,
    cols = Math.floor(W / size + 1e-6);
  return panel(
    `${W} by ${H} px`,
    W,
    H,
    kinds
      .map((c, i) =>
        rect(
          (i % cols) * size + 0.75,
          Math.floor(i / cols) * size + 0.75,
          size - 1.5,
          size - 1.5,
          c
        )
      )
      .join("")
  );
};

// ---- the largest type that fits
const type = (t, W, H) => {
  const { all } = best(
    wrap(
      t.split(" ").map((q) => leaf(data(0.6 * q.length), data(1.2), { t: q })),
      leaf(data(0.6))
    ),
    W,
    H,
    `type ${W}x${H}`,
    false
  );
  return panel(
    `${W} by ${H} px`,
    W,
    H,
    all
      .filter((q) => q.d.s)
      .map(({ d, x, y, h }) =>
        text(x, y + h * 0.78, d.s.t, `font-size="${(h / 1.2).toFixed(2)}"`)
      )
      .join("")
  );
};

// ---- a flex row: 1, 2, 1
const flex = (W) => {
  const col = (fr, t) =>
    row([
      leaf(8),
      box(
        wrap(
          t.split(" ").map((q) => leaf(q.length * CH, LH, { t: q })),
          leaf(CH),
          br(ROW)
        ),
        { w: data(fr), s: { col: true } }
      ),
      leaf(8),
    ]);
  const s = solve(
      box(
        row([
          col(1, "Bluegill"),
          col(2, "Largemouth bass and rainbow trout"),
          col(1, "Northern pike"),
        ]),
        { w: W, fit: true }
      ),
      W,
      chart()
    ),
    all = places(s.m).filter((q) => q.d.s);
  const H = Math.max(...all.map((q) => q.y + q.h)) + 8;
  return panel(
    `${W} px`,
    W,
    H,
    all
      .map(({ d: { s: q }, x, y, w }) =>
        q.col
          ? rect(x - 4, 0, w + 8, H, PALE)
          : text(x, 4 + y - Math.min(...all.map((q) => q.y)) + 11, q.t)
      )
      .join("")
  );
};

// ---- a justified paragraph
const paragraph = (W) => {
  const sp = 65536,
    w = (n) => Math.round(n * sp);
  const words =
    "A line of text is a row of words with a spring between each two. The row picks how far its springs move so that it fills the room it has, which is how a flex row shares what is left over, and how a chart picks the scale of its axis.".split(
      " "
    );
  const d = edge(
    row([
      ...words.flatMap((t, i) => {
        const word = leaf(w(t.length * CH), w(LH + 1), t);
        return i
          ? [
              choose([
                leaf(w(CH), 0, undefined, {
                  stretch: w(CH / 2),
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
  asked.push({ name: `paragraph ${W}`, kind: "paragraph", d, W: w(W) });
  const s = solve(d, w(W), knuthPlass({ tolerance: 10000 })),
    all = places(s.m);
  said.push(`paragraph ${W}: ${s.ms} ms`);
  return panel(
    `${W} px`,
    W,
    Math.max(...all.map((q) => q.y + q.h)) / sp,
    all
      .filter((q) => q.d.s)
      .map((q) => text(q.x / sp, q.y / sp + 11, q.d.s))
      .join("")
  );
};

// ---- code: a call on one row, or a column of its opening, its arguments and its closing. `after` follows on the last line
const code = (cols) => {
  const v = (s) => leaf(s.length * CH, LH + 1, s);
  const join = (xs) =>
    row(xs.flatMap((x, i) => (i < xs.length - 1 ? [x, v(", ")] : [x])));
  const column = (xs) =>
    box(edge(row(xs.flatMap((x, i) => (i ? [br(ROW), x] : [x])))));
  const inline = (e) =>
    typeof e === "string"
      ? v(e)
      : row([v(e[0] + "("), join(e.slice(1).map(inline)), v(")")]);
  const pretty = (e, after = "") =>
    typeof e === "string"
      ? v(e + after)
      : ordered([
          row([inline(e), v(after)]),
          column([
            v(e[0] + "("),
            row([
              leaf(2 * CH),
              column(
                e
                  .slice(1)
                  .map((x, i, xs) => pretty(x, i < xs.length - 1 ? "," : ""))
              ),
            ]),
            v(")" + after),
          ]),
        ]);
  const d = pretty([
    "chart",
    "fish",
    ["spread", "species", "x"],
    ["rect", ["height", "count"], ["fill", "lake", "blues"]],
  ]);
  asked.push({ name: `code ${cols}`, kind: "best", d, W: cols * CH });
  const s = solve(d, cols * CH, chart()),
    all = places(s.m);
  said.push(`code ${cols}: cost ${s.cost}, ${s.ms} ms`);
  return panel(
    `${cols} columns`,
    cols * CH,
    Math.max(...all.map((q) => q.y + q.h)),
    all
      .filter((q) => q.d.s)
      .map((q) => text(q.x, q.y + 11, q.d.s))
      .join("")
  );
};

// ---- a railroad diagram
const rails = (W) => {
  let id = 0;
  const node = (g) => {
    if (typeof g === "string") {
      const n = { word: g, id: id++ };
      return {
        d: leaf(g.length * CH + 12, 26, n),
        first: n.id,
        last: n.id,
        edges: [],
      };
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
  asked.push({ name: `railroad ${W}`, kind: "railroad", d: g.d, W });
  const s = solve(g.d, W, railroad),
    all = places(s.m);
  said.push(`railroad ${W}: ${s.ms} ms`);
  const at = new Map(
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
  return panel(
    `${W} px`,
    W,
    Math.max(...all.map((q) => q.y + q.h)),
    `<path d="${g.edges.map(rail).join("")}" fill="none" stroke="#888" stroke-width="1.5"/>` +
      [...at.values()]
        .filter((q) => q.word)
        .map(
          (q) =>
            rect(q.x, q.y - 9, q.r - q.x, 18, PALE, `rx="9" stroke="${BLUE}"`) +
            text((q.x + q.r) / 2, q.y + 4, q.word, 'text-anchor="middle"')
        )
        .join("")
  );
};

// ---- a tidy tree with one label width: one whole tree for each width, and the best is kept. No choice inside the tree
const tidy = (W) => {
  const T = (name, ...kids) => ({ name, kids });
  const t = T(
    "Freshwater fish",
    T("Sunfish family", T("Largemouth bass"), T("Bluegill sunfish")),
    T(
      "Salmon family",
      T("Sea-run rainbow trout"),
      T("Landlocked Atlantic salmon")
    ),
    T("Northern pike")
  );
  const GAP = 12,
    lay = (w) => {
      const node = (n) => {
        const rows = [""];
        for (const q of n.name.split(" ")) {
          const more = (rows.at(-1) + " " + q).trim();
          if (more.length * CH <= w || !rows.at(-1))
            rows[rows.length - 1] = more;
          else rows.push(q);
        }
        const wide = Math.max(...rows.map((r) => r.length * CH)) + 8,
          kids = n.kids.map(node),
          xs = kids.length ? [0] : [];
        const need = (a, b) =>
          Math.max(
            ...a.out
              .slice(0, b.out.length)
              .map((o, d) => o[1] - b.out[d][0] + GAP)
          );
        for (let j = 1; j < kids.length; j++) {
          xs[j] = xs[j - 1] + need(kids[j - 1], kids[j]);
          for (let i = j - 2; i >= 0; i--) {
            const push = xs[i] + need(kids[i], kids[j]) - xs[j];
            if (push > 0)
              for (let q = i + 1; q <= j; q++)
                xs[q] += (push * (q - i)) / (j - i);
          }
        }
        const mid = kids.length ? xs.at(-1) / 2 : 0,
          out = [[-wide / 2, wide / 2]];
        kids.forEach((k, i) =>
          k.out.forEach(([l, r], d) => {
            const o = (out[d + 1] ??= [Infinity, -Infinity]);
            o[0] = Math.min(o[0], xs[i] - mid + l);
            o[1] = Math.max(o[1], xs[i] - mid + r);
          })
        );
        return { rows, wide, kids, xs: xs.map((x) => x - mid), out };
      };
      const r = node(t),
        left = Math.min(...r.out.map((o) => o[0])),
        width = Math.max(...r.out.map((o) => o[1])) - left;
      return { r, left, width };
    };
  const all = [180, 110, 70].map((w, i) => ({ ...lay(w), w, i }));
  const c = (q) => [Math.max(0, q.width - W), q.i];
  const b = all.reduce((a, q) =>
    c(q)[0] < c(a)[0] || (c(q)[0] === c(a)[0] && c(q)[1] < c(a)[1]) ? q : a
  );
  said.push(
    `tidy ${W}: label width ${b.w}, tree ${b.width.toFixed(0)} px, all ${all.map((q) => q.width.toFixed(0))}`
  );
  const hs = [],
    g = [];
  const tall = (n, d) => {
    hs[d] = Math.max(hs[d] ?? 0, n.rows.length * LH + 6);
    n.kids.forEach((k) => tall(k, d + 1));
  };
  tall(b.r, 0);
  const ys = hs.map((_, d) => hs.slice(0, d).reduce((a, h) => a + h + 24, 0));
  const draw = (n, x, d) => {
    const h = n.rows.length * LH + 6;
    n.kids.forEach((k, i) => {
      g.push(
        `<path d="M${x},${ys[d] + h}V${ys[d + 1] - 12}H${x + n.xs[i]}V${ys[d + 1]}" fill="none" stroke="#aaa"/>`
      );
      draw(k, x + n.xs[i], d + 1);
    });
    g.push(
      rect(x - n.wide / 2, ys[d], n.wide, h, PALE, 'rx="3"'),
      ...n.rows.map((r, i) =>
        text(x, ys[d] + 14 + i * LH, r, 'text-anchor="middle"')
      )
    );
  };
  draw(b.r, (W - b.width) / 2 - b.left, 0);
  return panel(
    `${W} px, labels up to ${b.w} px`,
    W,
    ys.at(-1) + hs.at(-1),
    g.join("")
  );
};

export const figures = {
  costs: [
    under(460, 190, [overflow(), largest(), rows()], "largest(), then rows()"),
    under(460, 190, [overflow(), rows(), largest()], "rows(), then largest()"),
  ],
  under: [690, 460, 270].map((w) => under(w)),
  beside: [beside(180, 2), beside(180, 10), beside(250, 10)],
  inside: [420, 260, 150].map(inside),
  waffle: [waffle(360, 180), waffle(180, 240), waffle(420, 80)],
  type: [
    type("Fish caught in six lakes", 330, 110),
    type("Fish caught in six lakes", 150, 150),
  ],
  flex: [600, 320].map(flex),
  paragraph: [560, 330, 230].map(paragraph),
  code: [74, 44, 24].map(code),
  rails: [900, 420].map(rails),
  tidy: [680, 530, 340].map(tidy),
};
export const svg = ({ w, h, body, title }, name) =>
  `<figure class="bf-p"><figcaption>${title}</figcaption><svg viewBox="-1 -1 ${w + 2} ${Math.ceil(h) + 2}" width="${w + 2}" role="img" aria-label="${name}, ${title}" font-family="'IBM Plex Mono', Menlo, monospace" font-size="11" fill="#222">${rect(0, 0, w, h, "none", 'stroke="#ddd"')}${body}</svg></figure>`;
if (process.argv[1].endsWith("figures.mjs")) console.log(said.join("\n"));
