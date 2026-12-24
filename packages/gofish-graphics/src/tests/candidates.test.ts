/**
 * The candidates of a tooltip near the pointer (`interaction/candidates.ts`):
 * the focus chooses among those as it does among all of the frame's, over
 * charts of every kind of mark, as a pointer wanders over them.
 *
 * Run: `tsx src/tests/candidates.test.ts` (wired as `pnpm test:candidates`).
 */
import * as GoFish from "../lib";
import { DisplayList } from "gofish-ir";
import { GoFishNode } from "../ast/_node";
import { runLayout } from "../ast/gofish";
import { lowerToDisplayList } from "../ast/displayList/lower";
import { rowsHash, rowsKey, tooltipMarks } from "../ast/tooltip/request";
import {
  Candidates,
  Marks,
  type MarkKey,
  type PointCandidate,
} from "../interaction/candidates";
import { defaultFocus, type Candidate } from "../interaction/focus";
import { BoxGrid, type Box } from "../interaction/grid";
import { check, report, seeded } from "./testHelpers";
import { seafood } from "../data/catch";

const {
  chart,
  circle,
  rect,
  line,
  text,
  ribbon,
  enclose,
  scatter,
  spread,
  stack,
  group,
  layer,
  selectAll,
  Coord,
  live,
  signal,
} = GoFish as any;

/* --------------------------------- charts --------------------------------- */

const rnd = seeded(5);
const data = (n: number, dup = 0) => {
  const rows: any[] = Array.from({ length: n }, (_, i) => ({
    id: i,
    x: rnd() * 100,
    y: rnd() * 60,
    v: 1 + rnd() * 5,
    t: i,
    k: "abcd"[(rnd() * 4) | 0],
  }));
  for (let i = 0; i < dup; i++) rows.push({ ...rows[(rnd() * n) | 0] });
  return rows;
};
const at = () => scatter({ x: "x", y: "y" });
const plain = (n: number, dup = 0) =>
  data(n, dup).map(({ id, t, ...r }) => ({
    ...r,
    x: Math.round(r.x),
    y: Math.round(r.y),
    v: Math.round(r.v),
  }));
const many = data(6000),
  few = data(300);
const radius = signal(3);
const deep = (d: any) => (Array.isArray(d) ? d[0] : d);
const specs: Record<string, () => any> = {
  dots: () =>
    chart(many)
      .flow(at())
      .mark(circle({ r: 1.5, fill: "k" }).tooltip()),
  "equal rows": () =>
    chart(plain(6000))
      .flow(at())
      .mark(circle({ r: 1.5, fill: "k" }).tooltip()),
  "equal keys by field": () =>
    chart(many)
      .flow(at())
      .mark(circle({ r: 1.5, fill: "k" }).tooltip(["k"])),
  bubbles: () =>
    chart(many)
      .flow(at())
      .mark(circle({ r: "v", fill: "k" }).tooltip()),
  rects: () =>
    chart(many)
      .flow(at())
      .mark(rect({ w: 3, h: 5, fill: "k" }).tooltip()),
  facets: () =>
    chart(many)
      .flow(spread({ by: "k", dir: "x" }), at())
      .mark(circle({ r: 2 }).tooltip()),
  "same rows twice": () =>
    layer([
      chart(many)
        .flow(at())
        .mark(circle({ r: 1.5 }).tooltip()),
      chart(many)
        .flow(scatter({ x: "y", y: "x" }))
        .mark(circle({ r: 1.5 }).tooltip()),
    ]),
  "two marks": () =>
    layer([
      chart(many)
        .flow(at())
        .mark(circle({ r: 1.5 }).tooltip()),
      chart(few)
        .flow(at())
        .mark(rect({ w: 8, h: 8 }).tooltip(["k"])),
    ]),
  polar: () =>
    chart(many, { coord: Coord.polar() })
      .flow(at())
      .mark(circle({ r: 1.5, fill: "k" }).tooltip()),
  "polar few": () =>
    chart(few, { coord: Coord.polar() })
      .flow(at())
      .mark(circle({ r: 3, fill: "k" }).tooltip()),
  rose: () =>
    chart(seafood, { coord: Coord.polar() })
      .flow(spread({ by: "species", dir: "x" }))
      .mark(rect({ h: "count", fill: "species" }).tooltip()),
  bars: () =>
    chart(seafood)
      .flow(
        spread({ by: "lake", dir: "x" }),
        stack({ by: "species", dir: "y" })
      )
      .mark(rect({ h: "count", fill: "species" }).tooltip()),
  "bars across": () =>
    chart(few)
      .flow(spread({ by: "id", dir: "y" }))
      .mark(rect({ w: "v" }).tooltip()),
  lines: () =>
    chart(few)
      .flow(group({ by: "k" }))
      .mark(line({ x: "t", y: "v", stroke: "k" }).tooltip()),
  "a long line": () =>
    chart(many)
      .flow(group({ by: "k" }))
      .mark(line({ x: "t", y: "v", stroke: "k" }).tooltip()),
  "lines over dots": () =>
    layer([
      chart(many)
        .flow(at())
        .mark(circle({ r: 1 }).tooltip()),
      chart(few)
        .flow(group({ by: "k" }))
        .mark(line({ x: "x", y: "y", stroke: "k" }).tooltip()),
    ]),
  area: () =>
    chart(few)
      .flow(group({ by: "k" }))
      .mark(ribbon({ x: "t", h: "v", fill: "k" }).tooltip()),
  "live geometry": () =>
    chart(many)
      .flow(at())
      .mark(circle({ r: live(() => radius()) }).tooltip()),
  "live fill": () =>
    chart(few)
      .flow(at())
      .mark(
        circle({
          r: 3,
          fill: live((d: any) => (deep(d).v > 3 ? "red" : "none")),
        }).tooltip()
      ),
  "category axis": () =>
    chart(many)
      .flow(spread({ by: "k", dir: "x" }), scatter({ y: "y" }))
      .mark(circle({ r: 2 }).tooltip()),
  "z order": () =>
    chart(many)
      .flow(at())
      .mark(
        circle({ r: 3 })
          .zOrder((d: any) => -deep(d).id)
          .tooltip()
      ),
  hidden: () =>
    chart(many)
      .flow(at())
      .mark(
        circle({ r: 3 })
          .hidden((d: any) => deep(d).id % 3 === 0)
          .tooltip()
      ),
  "missing places": () =>
    chart(many.map((r) => (r.id % 5 ? r : { ...r, x: null })))
      .flow(at())
      .mark(circle({ r: 2 }).tooltip()),
  "a mark of many": () =>
    chart(many)
      .flow(group({ by: "k" }))
      .mark(
        chart()
          .flow(at())
          .mark(circle({ r: 2 }))
      )
      .layer(enclose({}).tooltip()),
  labels: () =>
    chart(few)
      .flow(at())
      .mark(text({ text: "k" }).tooltip()),
  "labelled dots": () =>
    chart(few)
      .flow(at())
      .mark(circle({ r: 2 }).label("k").tooltip()),
  "tooltips on a line's refs": () =>
    layer([
      chart(few)
        .flow(at())
        .mark(circle({ r: 2 }).name("p").tooltip()),
      chart(selectAll("p")).mark(line().tooltip()),
    ]),
  dates: () =>
    chart(many.map((r) => ({ ...r, d: new Date(1e12 + r.t * 864e5) })))
      .flow(scatter({ x: "d", y: "y" }))
      .mark(circle({ r: 2 }).tooltip()),
};

/** A frame of a live chart, laid out and drawn as `gofish()` does, with no
 *  page. */
let mounted: { node: GoFishNode; options: any };
(GoFishNode.prototype as any).render = function (_: unknown, options: any) {
  mounted = { node: this, options };
};
const frameOf = async (chart: any) => {
  await chart.render({}, { w: 500, h: 350, axes: true });
  const data = await runLayout(mounted.options, mounted.node);
  const items = lowerToDisplayList(data.child);
  const marks = new Marks(tooltipMarks(data.child));
  return {
    data,
    items,
    marks,
    candidates: () => new Candidates(items, marks, data),
  };
};

/** A tooltip's focus as it follows a pointer. `reach` limits what it asks for,
 *  or gives it every candidate. */
const follower = (marks: Marks, everything: boolean) => {
  let held: { mark: MarkKey; index?: number } | undefined;
  return (drawn: Candidates, pointer: { x: number; y: number }) => {
    const first = held && marks.first(held.mark);
    const current = first === undefined ? undefined : drawn.of(first);
    const choice = defaultFocus({
      pointer,
      near: (reach) => drawn.near(pointer, everything ? Infinity : reach),
      current,
      currentPoint:
        held?.index === undefined
          ? undefined
          : current?.points?.find(
              (p: PointCandidate) => p.index === held!.index
            ),
      clicked: false,
    }) as PointCandidate | undefined;
    const mark = choice && marks.key((choice.of ?? choice).key as number);
    held = mark && { mark, index: choice!.index };
    return JSON.stringify([mark?.key, choice?.index]);
  };
};

console.log("# the focus chooses as it does among all candidates");
for (const [name, spec] of Object.entries(specs)) {
  const { data, items, marks, candidates } = await frameOf(spec());
  let drawn = candidates();
  const all = drawn.near({ x: 0, y: 0 }, Infinity);
  // One for each key that drew something, in the order they were painted.
  const keys = new Set(
    all.map((c: Candidate) => marks.key(c.key as number).key)
  );
  const [near, reference] = [follower(marks, false), follower(marks, true)];
  const wrong: unknown[] = [];
  let chosen = 0;
  let p = { x: 0, y: 0 };
  for (let i = 0; i < 400; i++) {
    p =
      i % 50 === 0
        ? {
            x: rnd() * data.width * 1.1 - 20,
            y: rnd() * data.height * 1.1 - 20,
          }
        : { x: p.x + (rnd() - 0.5) * 12, y: p.y + (rnd() - 0.5) * 12 };
    if (name === "live geometry" && i === 200) {
      radius.set(7);
      drawn = new Candidates(items, marks, data);
    }
    const [got, want] = [near(drawn, p), reference(drawn, p)];
    if (got !== want) wrong.push([p, got, want]);
    if (want !== "[null,null]") chosen++;
  }
  check(
    `${name} (${all.length} candidates, ${chosen} of 400 moves on one)`,
    wrong.length === 0 &&
      keys.size === all.length &&
      (chosen > 0 || name === "labels"),
    [keys.size, wrong[0]]
  );
}

console.log("# labels held as one item stand where the texts they are do");
{
  const { data, items, marks } = await frameOf(specs.dots());
  const n = 2000;
  // Under the id of the mark with the tooltip, over half of its rows.
  const labels: DisplayList.LabelsItem = {
    kind: "labels",
    x: new Float64Array(n),
    y: new Float64Array(n),
    text: new Array(n).fill("a"),
    font: { size: 9, family: "serif" },
    styles: [{}],
    styleOf: new Uint32Array(n),
    rows: Uint32Array.from({ length: n }, (_, i) => 3 * (n - 1 - i)),
    id: marks.nodes[0].node.uid,
    datum: () => undefined,
  };
  const order = (more: DisplayList.PaintItem[]) =>
    new Candidates([...items, ...more], marks, data)
      .near({ x: 0, y: 0 }, Infinity)
      .map((c) => [c.key, c.box]);
  const [got, want] = [[labels], DisplayList.toDisplayItems(labels)].map(order);
  check(
    "the same candidates in the same order",
    got.length === many.length &&
      JSON.stringify(got) === JSON.stringify(want) &&
      JSON.stringify(got) !== JSON.stringify(order([])),
    [got.at(-1), want.at(-1)]
  );
}

console.log("# marks with equal keys");
{
  const equal: [unknown, unknown][] = [
    [{ a: 0 }, { a: -0 }],
    [
      { a: null, b: 1 },
      { a: NaN, b: 1 },
    ],
    [{ a: 1, b: undefined }, { a: 1 }],
    [{ a: 10n }, { a: "10" }],
    [{ a: new Date(5) }, { a: { date: 5 } }],
    [{ a: [undefined, 2] }, { a: [null, 2] }],
    [{ a: new Number(3) }, { a: 3 }],
    [
      { a: { b: { c: "x".repeat(100) } } },
      { a: { b: { c: "x".repeat(100) } } },
    ],
  ];
  check(
    "equal keys have equal hashes",
    equal.every(
      ([a, b]) =>
        rowsKey([a]) === rowsKey([b]) && rowsHash([a]) === rowsHash([b])
    )
  );
  const cyclic: any = { a: 1 };
  cyclic.self = cyclic;
  check("a cycle has a hash", Number.isInteger(rowsHash([cyclic])));
  check(
    "rows of numbers have hashes of their own",
    new Set(many.map((r) => rowsHash([r]))).size === many.length
  );
}

console.log("# the grid");
{
  const boxes: Box[] = Array.from({ length: 2000 }, (_, i) => {
    const [x, y] = [rnd() * 400 - 50, rnd() * 300 - 50];
    const size = i % 50 === 0 ? 200 : 5;
    return { x0: x, y0: y, x1: x + rnd() * size, y1: y + rnd() * size };
  });
  boxes[7] = { x0: NaN, y0: 0, x1: NaN, y1: 1 };
  boxes[8] = { x0: -Infinity, y0: 0, x1: Infinity, y1: 1 };
  const grid = new BoxGrid(
    boxes.length,
    (i, out) => void Object.assign(out, boxes[i]),
    300,
    200,
    4
  );
  let wrong = 0;
  for (let i = 0; i < 500; i++) {
    const [x, y, by] = [rnd() * 400 - 50, rnd() * 300 - 50, rnd() * 40];
    const got: number[] = [];
    grid.near(x, y, by, (b) => got.push(b));
    const want = boxes.flatMap((b, j) =>
      b.x1 >= x - by && b.x0 <= x + by && b.y1 >= y - by && b.y0 <= y + by
        ? [j]
        : []
    );
    if (got.toSorted((a, b) => a - b).join() !== want.join()) wrong++;
  }
  check("each box near a point, once", wrong === 0, wrong);
}

report();
