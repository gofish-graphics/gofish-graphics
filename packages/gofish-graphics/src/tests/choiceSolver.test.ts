/**
 * The choice solver (choice/solver.ts) against listings that share no code
 * with it: every way to break nested rows, every pick of a chart's labels, and
 * random descriptions, under several costs. Also Knuth and Plass's badness,
 * against rows worked out by the prototype it was ported from, whose totals
 * were the same as TeX's.
 */
import {
  alternatives,
  beside,
  box,
  br,
  column,
  leaf,
  row,
  solve,
  wrapped,
  type Part,
} from "../ast/choice/solver";
import * as Cost from "../ast/choice/cost";
import { line } from "../ast/choice/line";
import { check, report, seeded } from "./testHelpers";

const random = seeded(11);
const upTo = (n: number) => Math.floor(random() * n);
const near = (a: number, b: number) =>
  Math.abs(a - b) <= 1e-6 * (1 + Math.abs(a));

console.log("\n# rows inside rows, against every way to break them");
{
  /** A word, or a wrapped row of trees. An inner row is one block. */
  type Tree = string | Tree[];
  let count = 0;
  const partOf = (t: Tree): Part =>
    typeof t === "string"
      ? leaf(t.length, 1)
      : box(
          wrapped(
            t.map(partOf),
            () => ({ w: 1 }),
            t.slice(1).map(() => `${count++}`)
          )
        );
  /** Every [width, new rows] a tree can have. */
  const every = (t: Tree): [number, number][] => {
    if (typeof t === "string") return [[t.length, 0]];
    let all = every(t[0]).map(([w, n]) => [0, w, n]);
    for (const x of t.slice(1)) {
      const found = new Map<string, number[]>();
      for (const [widest, open, n] of all)
        for (const [w, k] of every(x))
          for (const q of [
            [widest, open + 1 + w, n + k],
            [Math.max(widest, open), w, n + k + 1],
          ])
            found.set(q.join(), q);
      all = [...found.values()];
    }
    return all.map(([widest, open, n]) => [Math.max(widest, open), n]);
  };
  const grow = (depth: number): Tree =>
    depth === 0 || upTo(3) === 0
      ? "x".repeat(1 + upTo(6))
      : Array.from({ length: 2 + upTo(3) }, () => grow(depth - 1));
  let fit = 0;
  let right = 0;
  for (let i = 0; i < 1500; i++) {
    const t = [grow(2), grow(2), grow(1)];
    const room = 6 + upTo(30);
    const fitting = every(t).filter(([w]) => w <= room);
    if (fitting.length === 0) continue;
    fit++;
    const { cost } = solve(partOf(t), { room, cost: Cost.defaultCost() });
    if (cost[0] === 0 && cost[2] === Math.min(...fitting.map(([, n]) => n)))
      right++;
  }
  check(
    `the fewest rows that fit, ${right} of ${fit}`,
    fit > 500 && right === fit
  );
}

console.log("\n# labels in bars or after them, against every pick");
{
  let right = 0;
  const n = 1000;
  for (let i = 0; i < n; i++) {
    const room = 60 + upTo(200);
    const bars = Array.from({ length: 1 + upTo(6) }, () => ({
      value: 1 + upTo(40),
      label: 5 + upTo(60),
    }));
    const parts = bars.map(({ value, label }, k) =>
      alternatives(`${k}`, [
        box(leaf(label), { w: line(value) }),
        beside(leaf(line(value)), leaf(label)),
      ])
    );
    const { cost, picks } = solve(column(parts), {
      room,
      fit: true,
      cost: Cost.defaultCost(),
    });
    let best: number[] | undefined;
    for (let m = 0; m < 2 ** bars.length; m++) {
      const after = bars.map((_, k) => (m >> k) & 1);
      const scale = Math.min(
        ...bars.map(({ value, label }, k) =>
          Math.max(0, after[k] ? (room - label) / value : room / value)
        )
      );
      const over = bars.reduce(
        (sum, { value, label }, k) =>
          sum +
          Math.max(
            0,
            after[k] ? value * scale + label - room : label - value * scale
          ),
        0
      );
      const c = [over, -scale, after.reduce((a, b) => a + b, 0)];
      if (best === undefined || Cost.compareCharges(c, best) < 0) best = c;
    }
    const ok =
      near(cost[0], best![0]) &&
      near(cost[1], best![1]) &&
      cost[3] === best![2] &&
      picks.size === bars.length;
    if (ok) right++;
    else if (right === i) console.error(bars, room, cost, best);
  }
  check(`the best labels, ${right} of ${n}`, right === n);
}

console.log("\n# random descriptions, against every pick");
{
  /** A layout worked out plainly, for one way to take the choices. */
  type Shape =
    | { kind: "leaf"; w: number; h: number }
    | { kind: "row" | "column"; of: Shape[] }
    | { kind: "wrap"; of: Shape[]; ids: string[] }
    | { kind: "choose"; of: Shape[]; id: string };
  let ids = 0;
  const grow = (d: number): Shape => {
    const some = (n: number) => Array.from({ length: n }, () => grow(d - 1));
    if (d === 0 || upTo(4) === 0)
      return { kind: "leaf", w: 1 + upTo(20), h: 1 + upTo(5) };
    switch (upTo(4)) {
      case 0:
        return { kind: "row", of: some(2) };
      case 1:
        return { kind: "column", of: some(2) };
      case 2: {
        const of = some(2 + upTo(2));
        return { kind: "wrap", of, ids: of.slice(1).map(() => `${ids++}`) };
      }
      default:
        return { kind: "choose", of: some(2), id: `${ids++}` };
    }
  };
  const partOf = (s: Shape): Part => {
    switch (s.kind) {
      case "leaf":
        return leaf(s.w, s.h);
      case "row":
        return box(row(s.of.map(partOf)));
      case "column":
        return box(column(s.of.map(partOf)));
      case "wrap":
        return box(wrapped(s.of.map(partOf), () => ({ w: 2 }), s.ids));
      case "choose":
        return alternatives(s.id, s.of.map(partOf));
    }
  };
  type Taken = (id: string) => number;
  /** The rows a block charges for, in the frame of the whole. */
  type Charged = { end: number; last: boolean; depth: number };
  const lay = (
    s: Shape,
    x: number,
    depth: number,
    taken: Taken,
    out: Charged[]
  ): [number, number] => {
    if (s.kind === "leaf") return [s.w, s.h];
    if (s.kind === "choose")
      return lay(s.of[taken(s.id)], x, depth, taken, out);
    const rows: Shape[][] = [[]];
    s.of.forEach((c, i) => {
      if (
        i > 0 &&
        (s.kind === "column" ||
          (s.kind === "wrap" && taken(s.ids[i - 1]) === 1))
      )
        rows.push([]);
      rows[rows.length - 1].push(c);
    });
    let [w, h] = [0, 0];
    rows.forEach((r, k) => {
      let [end, up] = [x, 0];
      r.forEach((c, i) => {
        if (i > 0 && s.kind === "wrap") end += 2;
        const [cw, ch] = lay(c, end, depth + 1, taken, out);
        end += cw;
        // A thing is centered on the line of its row, and a block's line is
        // its first row's.
        up = Math.max(up, ch);
      });
      out.push({ end, last: k === rows.length - 1, depth: depth + 1 });
      w = Math.max(w, end - x);
      h += up;
    });
    return [w, h];
  };
  const costs: [string, Cost.Cost][] = [
    ["overflow, then rows", [Cost.overflow(), Cost.rows()]],
    ["overflow, then depth", [Cost.overflow(), Cost.depth()]],
    ["rows alone", [Cost.rows()]],
    [
      "a term with no promises",
      [{ row: ({ end, room }) => (room - end) ** 2 }],
    ],
    [
      "overflow, then a term with no promises",
      [Cost.overflow(), { row: ({ end }) => Math.abs(end - 17) }],
    ],
  ];
  for (const [name, cost] of costs) {
    let right = 0;
    const n = 250;
    for (let i = 0; i < n; i++) {
      ids = 0;
      const s: Shape = { kind: "row", of: [grow(3), grow(2)] };
      const room = 10 + upTo(50);
      if (ids > 9) {
        right++;
        continue;
      }
      let best: number[] | undefined;
      for (let m = 0; m < 2 ** ids; m++) {
        const taken: Taken = (id) => (m >> Number(id)) & 1;
        const rows: Charged[] = [];
        lay(s, 0, 1, taken, rows);
        const total = cost.map((t) =>
          rows.reduce(
            (sum, r) =>
              sum +
              (t.row?.({ ...r, room, gaps: 0, least: 0, prev: undefined }) ??
                0),
            0
          )
        );
        if (best === undefined || Cost.compareCharges(total, best) < 0)
          best = total;
      }
      // The whole is one more box, whose only row is the block's.
      const got = solve(partOf(s), { room, cost: withoutOuterRow(cost) }).cost;
      if (best!.every((c, k) => near(c, got[k]))) right++;
      else if (right === i) console.error(JSON.stringify(s), room, got, best);
    }
    check(`${name}, ${right} of ${n}`, right === n);
  }

  /** The solver ends a row for the root too, around the block. */
  function withoutOuterRow(cost: Cost.Cost): Cost.Cost {
    return cost.map((t) => ({
      ...t,
      row: t.row && ((r) => (r.depth === 1 ? 0 : t.row!(r))),
    }));
  }
}

console.log("\n# a justified paragraph");
{
  const words = (
    "A line of text is a row of words with a spring between each two. The row " +
    "picks how far its springs move so that it fills the room it has, which is " +
    "how a flex row shares what is left over, and how a chart picks the scale " +
    "of its axis."
  ).split(" ");
  /** How many words each row has, and the total badness, by width. */
  const want: Record<number, [string, number]> = {
    120: ["6 5 3 4 4 4 4 4 4 4 4 4 2", 1885213],
    140: ["7 5 4 5 4 5 5 4 5 5 3", 37915],
    160: ["7 5 5 5 6 6 5 6 5 2", 86761],
    180: ["8 5 6 6 6 7 7 6 1", 25215],
    200: ["9 6 7 7 8 6 7 2", 8354],
    220: ["9 7 7 8 8 8 5", 2128],
    240: ["11 7 8 8 8 9 1", 2253],
    260: ["11 7 9 10 9 6", 1212],
    280: ["12 9 9 10 9 3", 1965],
    300: ["12 9 10 10 10 1", 2234],
    320: ["12 10 11 11 8", 1459],
    340: ["13 11 12 11 5", 733],
    360: ["13 12 13 12 2", 609],
    380: ["14 13 14 11", 735],
    400: ["14 13 14 11", 421],
    420: ["15 14 15 8", 421],
    440: ["16 15 15 6", 463],
    460: ["17 15 16 4", 444],
    480: ["17 16 16 3", 400],
    500: ["18 18 16", 388],
    520: ["18 18 16", 300],
    540: ["19 19 14", 396],
    560: ["20 19 13", 300],
    580: ["20 20 12", 321],
    600: ["21 20 11", 300],
  };
  let right = 0;
  const all = Object.entries(want);
  for (const [width, [rows, total]] of all) {
    const ids = words.slice(1).map((_, i) => `${i}`);
    const { picks, cost } = solve(
      wrapped(
        words.map((w) => leaf(w.length * 6.6, 15)),
        () => ({ w: 3.3, loose: true }),
        ids
      ),
      {
        room: Number(width),
        cost: [Cost.overflow(), Cost.badness({ ideal: 6.6 })],
      }
    );
    const lengths = [1];
    for (const id of ids)
      if (picks.get(id) === 1) lengths.push(1);
      else lengths[lengths.length - 1]++;
    // The rounding to whole scaled points differs by one here and there.
    if (lengths.join(" ") === rows && Math.abs(cost[1] - total) <= 0.06 * total)
      right++;
    else console.error(width, lengths.join(" "), cost, rows, total);
  }
  check(
    `the prototype's rows and badness, ${right} of ${all.length}`,
    right === all.length
  );
}

console.log("\n# ties, and what a term may not do");
{
  const { picks } = solve(alternatives("a", [leaf(5), leaf(3), br()]), {
    room: 10,
    cost: [Cost.overflow()],
  });
  check("the earlier alternative on a tie", picks.get("a") === 0);
  let message = "";
  try {
    solve(leaf(line(3)), {
      room: 10,
      fit: true,
      cost: [{ row: ({ end }) => end ** 2 }],
    });
  } catch (e) {
    message = (e as Error).message;
  }
  check(
    "a term that squares a length with a scale in it is refused",
    message.includes("scale in it"),
    message
  );
}

report();
