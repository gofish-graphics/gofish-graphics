/**
 * Runs the rules of the proposal on the real engine: draws small charts with
 * main's own layout, reads the drawn geometry back, and checks what stays the
 * same. Nothing here is library code.
 *
 *   cd packages/gofish-graphics && npx tsx ../../proposals/type-rules/laws.ts
 */
import {
  chart,
  circle,
  line,
  rect,
  scatter,
  spread,
  stack,
  field,
  Coord,
} from "../../packages/gofish-graphics/src/lib";

type Row = Record<string, any>;
const items = async (c: any, w = 300, h = 300) =>
  ((await c.toDisplayList({ w, h })).items as any[]).filter(
    (i) => i.role === "node"
  );
const off = { axes: false, legend: false } as any;
const near = (a: number[], b: number[]) =>
  a.length === b.length &&
  a.every((v, i) => Math.abs(v - b[i]) < 1e-6 * Math.max(1, Math.abs(v)));
const f = (xs: number[]) => xs.map((x) => +x.toFixed(3)).join(" ");

const DAYS = ["Mon", "Tue", "Wed"];
const V = [
  [10, 20],
  [30, 5],
  [9, 15],
]; // tea, coffee
const table = (map: (v: number) => number = (v) => v, days = DAYS): Row[] =>
  days.flatMap((day) => {
    const i = DAYS.indexOf(day);
    return ["tea", "coffee"].map((drink, j) => ({
      day,
      drink,
      i: days.indexOf(day),
      v: map(V[i][j]),
    }));
  });
const tea = (rows: Row[]) => rows.filter((r) => r.drink === "tea");

// ---- what a reader gets from each drawing, as numbers
const heights = async (rows: Row[]) =>
  (
    await items(
      chart(tea(rows), off)
        .flow(spread({ by: "day", dir: "x" }))
        .mark(rect({ h: "v" }))
    )
  ).map((i) => i.h);
const readBars = async (rows: Row[]) => {
  const h = await heights(rows);
  return h.map((x) => x / h[0]);
};
const readStack = async (rows: Row[]) => {
  const it = await items(
    chart(rows, off)
      .flow(spread({ by: "day", dir: "x" }), stack({ by: "drink", dir: "y" }))
      .mark(rect({ h: "v" }))
  );
  const t = [0, 2, 4].map((k) => it[k].h + it[k + 1].h);
  return [t[1] / t[0], t[2] / t[0], ...[0, 2, 4].map((k, j) => it[k].h / t[j])];
};
const centre = (i: any) =>
  i.kind === "ellipse" || i.kind === "circle"
    ? [i.cx, i.cy]
    : [i.x + i.w / 2, i.y + i.h / 2];
const readDots = async (rows: Row[]) => {
  const p = (
    await items(
      chart(tea(rows), off)
        .flow(scatter({ by: "day", x: "i", y: "v" }))
        .mark(circle({ r: 3 }))
    )
  ).map(centre);
  return [(p[1][1] - p[0][1]) / (p[2][1] - p[1][1])]; // ratio of two gaps
};

console.log(
  "== 1. Rewrite the data in a way that changes nothing about it. Does the picture say the same?"
);
const base = table();
const rewrites: [string, (v: number) => number][] = [
  ["amount, other unit (x 1.8)", (v) => v * 1.8],
  ["point, other zero (x 1.8 + 32)", (v) => v * 1.8 + 32],
];
for (const [name, fn] of rewrites)
  for (const [claim, read] of [
    ["dots: gaps", readDots],
    ["bars: lengths", readBars],
    ["stack: total and shares", readStack],
  ] as const) {
    const a = await read(base),
      b = await read(table(fn));
    console.log(
      `${name} | ${claim} | ${near(a, b) ? "same" : "CHANGED"} | ${f(a)} -> ${f(b)}`
    );
  }

console.log(
  "\n== 1b. A loop value: wind direction, started from another side (+90, wrapped at 360)"
);
const dirs = [350, 10, 100];
const wind = (turn: number) => dirs.map((d, i) => ({ i, d: (d + turn) % 360 }));
{
  const cart = async (t: number) => {
    const p = (
      await items(
        chart(wind(t), off)
          .flow(scatter({ by: "i", x: "d", y: "i" }))
          .mark(circle({ r: 3 }))
      )
    ).map(centre);
    return [(p[1][0] - p[0][0]) / (p[2][0] - p[1][0])];
  };
  const clock = async (t: number) => {
    const p = (
      await items(
        chart(
          wind(t).map((r) => ({ ...r, d: (r.d * Math.PI) / 180, one: 1 })),
          { ...off, coord: Coord.clock() }
        )
          .flow(scatter({ by: "i", x: "d", y: "one" }))
          .mark(circle({ r: 3 }))
      )
    ).map(centre);
    const dist = (a: number[], b: number[]) =>
      Math.hypot(a[0] - b[0], a[1] - b[1]);
    return [
      dist(p[0], p[1]) / dist(p[1], p[2]),
      dist(p[0], p[2]) / dist(p[1], p[2]),
    ];
  };
  for (const [n, r] of [
    ["dots on a straight axis", cart],
    ["dots on Coord.clock()", clock],
  ] as const) {
    const a = await r(0),
      b = await r(90);
    console.log(
      `${n} | ${near(a, b) || a.every((v, i) => Math.abs(v - b[i]) < 1e-3) ? "same" : "CHANGED"} | ${f(a)} -> ${f(b)}`
    );
  }
  const m = (t: number) =>
    wind(t)
      .slice(0, 2)
      .reduce((s, r) => s + r.d, 0) / 2;
  console.log(
    `plain mean of 350 and 10 | ${m(0)}; turned by 90, averaged, turned back: ${m(90) - 90}`
  );
}

console.log("\n== 1c. A key with no order: write its rows in another order");
{
  const joined = async (days: string[]) => {
    const it = await items(
      chart(tea(table((v) => v, days)), off)
        .flow(spread({ by: "day", dir: "x" }))
        .mark(rect({ h: "v", w: 4 }))
    );
    // slots: the set of (name, height); line: the pairs that end up next to each other
    return {
      slots: it
        .map((i) => `${i.datum[0].day}:${i.h.toFixed(1)}`)
        .sort()
        .join(" "),
      pairs: it
        .slice(1)
        .map((i, k) => [it[k].datum[0].day, i.datum[0].day].sort().join("-"))
        .sort()
        .join(" "),
    };
  };
  const a = await joined(DAYS),
    b = await joined(["Tue", "Mon", "Wed"]);
  console.log(
    `slots | ${a.slots === b.slots ? "same" : "CHANGED"} | ${a.slots} -> ${b.slots}`
  );
  console.log(
    `a line's joined pairs | ${a.pairs === b.pairs ? "same" : "CHANGED"} | ${a.pairs} -> ${b.pairs}`
  );
}

console.log(
  "\n== 2. Laws of the operators (in cups: pixels over one bar's own pixels per cup)"
);
{
  const perDay = await items(
    chart(base, off)
      .flow(spread({ by: "day", dir: "x" }), stack({ by: "drink", dir: "y" }))
      .mark(rect({ h: "v" }))
  );
  const whole = await items(
    chart(base, off)
      .flow(spread({ by: "day", dir: "x" }))
      .mark(rect({ h: field("v").sum() }))
  );
  const t = [0, 2, 4].map((k) => perDay[k].h + perDay[k + 1].h);
  console.log(
    `split law: stack of parts = one bar of the sum | ${
      near(
        t,
        whole.map((i) => i.h)
      )
        ? "holds"
        : "FAILS"
    } | ${f(t)} = ${f(whole.map((i) => i.h))}`
  );

  const top = (it: any[]) =>
    Math.max(...it.map((i) => i.y + i.h)) - Math.min(...it.map((i) => i.y));
  // px per cup in each chart: any bar's height over its value
  const px = (it: any[]) => it[0].h / it[0].datum[0].v;
  const spreadOfStacks = await items(
    chart(base, off)
      .flow(spread({ by: "drink", dir: "x" }), stack({ by: "day", dir: "y" }))
      .mark(rect({ h: "v" }))
  );
  const stackOfSpreads = await items(
    chart(base, off)
      .flow(stack({ by: "day", dir: "y" }), spread({ by: "drink", dir: "x" }))
      .mark(rect({ h: "v" }))
  );
  console.log(
    `swap: spread of stacks reaches ${(top(spreadOfStacks) / px(spreadOfStacks)).toFixed(2)} cups (largest total); stack of spreads reaches ${(top(stackOfSpreads) / px(stackOfSpreads)).toFixed(2)} (sum of daily maxima)`
  );

  const a = await items(
    chart(base, off)
      .flow(stack({ by: "day", dir: "y" }), stack({ by: "drink", dir: "y" }))
      .mark(rect({ h: "v" }))
  );
  const b = await items(
    chart(base, off)
      .flow(stack({ by: "drink", dir: "y" }), stack({ by: "day", dir: "y" }))
      .mark(rect({ h: "v" }))
  );
  const reach = [a, b].map((it) => top(it) / px(it));
  console.log(
    `regroup: a stack of stacks should reach ${base.reduce((n, r) => n + r.v, 0)} cups | ${reach.every((r) => Math.abs(r - 89) < 0.5) ? "holds" : "FAILS"} | day outside ${reach[0].toFixed(2)}, drink outside ${reach[1].toFixed(2)}`
  );

  // A stack has a reach (the room it takes) and a net (where the next part
  // starts). They differ once a part is negative.
  const signed = [
    { g: "a", s: "in", v: 30 },
    { g: "a", s: "out", v: -25 },
    { g: "b", s: "in", v: 10 },
  ];
  const n = await items(
    chart(signed, off)
      .flow(stack({ by: "g", dir: "y" }), stack({ by: "s", dir: "y" }))
      .mark(rect({ w: 40, h: "v" }))
  );
  const u = n[0].h / 30;
  // y grows downward, so a bar's start is its lower edge.
  const from = (i: any) => ((n[0].y + n[0].h - (i.y + i.h)) / u).toFixed(1);
  console.log(
    `net: after +30 and -25 the next part should span 5 to 15 | it starts at ${from(n[2])} and is ${(n[2].h / u).toFixed(1)} long`
  );
}

console.log(
  "\n== 3. The same laws on a bent axis (arithmetic only, no engine)"
);
{
  const axes: Record<string, (v: number) => number> = {
    straight: (v) => v,
    log: (v) => Math.log10(v),
    sqrt: (v) => Math.sqrt(v),
  };
  for (const [name, g] of Object.entries(axes)) {
    // USD, then cents. A log axis has no 0, so its bars start at 1 of the unit.
    const from = name === "log" ? 1 : 0;
    const bars = (k: number) => (g(1000 * k) - g(from)) / (g(10 * k) - g(from));
    const gaps = (k: number) =>
      (g(1000 * k) - g(100 * k)) / (g(100 * k) - g(10 * k));
    // 16 stacked on 9, against 16 on its own
    const part = g(25) - g(9),
      alone = g(16) - g(from);
    console.log(
      `${name} | bars of 10 and 1000: ${bars(1).toFixed(2)} in USD, ${bars(100).toFixed(2)} in cents | gaps 10-100-1000: ${gaps(1).toFixed(2)}, ${gaps(100).toFixed(2)} | 16 stacked on 9: ${part.toFixed(2)}, alone: ${alone.toFixed(2)}`
    );
  }
}
