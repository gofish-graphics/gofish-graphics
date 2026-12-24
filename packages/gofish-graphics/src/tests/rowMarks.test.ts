/**
 * One node for all the rows of a mark (`marks/rowMarks.ts`): it draws what a
 * node per row draws, the number of nodes stays the same as the rows grow,
 * and every case that needs a node per row (`oneMark`) gets one. A mark with
 * a `.name(...)` always has a node per row, so it is the picture to match.
 * Run via `tsx` (`pnpm test:row-marks`).
 */
import {
  Animation,
  blank,
  chart,
  circle,
  Coord,
  ellipse,
  field,
  group,
  layer,
  line,
  live,
  Overlap,
  partition,
  rect,
  ribbon,
  scatter,
  selectAll,
  spread,
  table,
  time,
} from "../lib";
import * as Bin from "../families/binning";
import { breadthFirst, GoFishNode } from "../ast/_node";
import { LayerContext, resolveMarkResult } from "../ast/marks/markResult";
import { check, items, report, seeded, type Item } from "./testHelpers";

const random = seeded(11);
const rows = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    t: i,
    x: random() * 100,
    y: random() * 60,
    v: random() * 10 + 1,
    k: "abc"[i % 3],
    yr: 2000 + (i % 2),
  }));
const some = rows(40);
const at = scatter({ x: "x", y: "y" });

/** The nodes `spec` builds, and the most rows any of them holds. */
const built = async (spec: any) => {
  const root = await resolveMarkResult(spec, new LayerContext());
  const nodes = [...breadthFirst(root)].filter((n) => n instanceof GoFishNode);
  return {
    count: nodes.length,
    rows: Math.max(...nodes.map((n) => (n as GoFishNode).rowCount)),
  };
};

/* ---------------------------- the same picture --------------------------- */

const number = /-?\d+\.?\d*(?:e-?\d+)?/g;
/** Whether two display lists draw the same items in the same order, with
 *  every number equal up to rounding, whichever nodes drew them. */
const sameDrawing = (a: Item[], b: Item[]): boolean => {
  const text = (list: Item[]) =>
    JSON.stringify(list.map(({ id: _id, ...item }) => item));
  const [s, t] = [text(a), text(b)];
  const [m, n] = [s.match(number) ?? [], t.match(number) ?? []];
  return (
    s.replace(number, "#") === t.replace(number, "#") &&
    m.every((v, i) => v === n[i] || Math.abs(Number(v) - Number(n[i])) < 1e-6)
  );
};
const drawn = async (spec: any): Promise<Item[]> =>
  items(await spec.toDisplayList({ w: 300, h: 200, axes: true }));

const pairs: Record<string, (data: any[]) => [any, any]> = {
  circle: (d) => {
    const mark = circle({ r: 2 });
    return [
      chart(d).flow(at).mark(mark),
      chart(d).flow(at).mark(mark.name("m")),
    ];
  },
  "circle, a size and a color from data": (d) => {
    const mark = circle({ r: "v", fill: "k", stroke: "white" });
    return [
      chart(d).flow(at).mark(mark),
      chart(d).flow(at).mark(mark.name("m")),
    ];
  },
  "circle, a gradient": (d) => {
    const mark = circle({ r: 3, fill: "v" });
    return [
      chart(d).flow(at).mark(mark),
      chart(d).flow(at).mark(mark.name("m")),
    ];
  },
  "ellipse in polar": (d) => {
    const mark = ellipse({ w: 4, h: 6, fill: "k" });
    const polar = { coord: Coord.polar() };
    return [
      chart(d, polar).flow(at).mark(mark),
      chart(d, polar).flow(at).mark(mark.name("m")),
    ];
  },
  "circle, some past the frame of a map": (d) => {
    const mark = circle({ r: 3, fill: "k" });
    const map = {
      coord: Coord.geo("equalEarth", { lon: [0, 50], lat: [0, 30] }),
    };
    return [
      chart(d, map).flow(at).mark(mark),
      chart(d, map).flow(at).mark(mark.name("m")),
    ];
  },
  "rect in groups": (d) => {
    const mark = rect({ w: 4, h: "v", fill: "k" });
    const flow = [spread({ by: "k", dir: "x" }), at] as const;
    return [
      chart(d)
        .flow(...flow)
        .mark(mark),
      chart(d)
        .flow(...flow)
        .mark(mark.name("m")),
    ];
  },
  "a row with no position": (d) => {
    const mark = circle({ r: 2, fill: "k" });
    const gap = d.map((r, i) => (i === 1 ? { ...r, y: null } : r));
    return [
      chart(gap).flow(at).mark(mark),
      chart(gap).flow(at).mark(mark.name("m")),
    ];
  },
  line: (d) => {
    const flow = scatter({ x: "t", y: "y" });
    return [
      chart(d).flow(flow).mark(line()),
      chart(d).flow(flow).mark(blank().name("m")).layer(line()),
    ];
  },
  "a line per group": (d) => {
    const flow = [group({ by: "k" }), scatter({ x: "t", y: "y" })] as const;
    return [
      chart(d)
        .flow(...flow)
        .mark(line({ stroke: "k" })),
      chart(d)
        .flow(...flow)
        .mark(blank().name("m"))
        .layer(line({ stroke: "k" })),
    ];
  },
  "a line over its points, in their color": (d) => {
    const flow = scatter({ x: "t", y: "y" });
    const mark = circle({ r: "v", fill: "gold" });
    return [
      chart(d).flow(flow).mark(mark).layer(line()),
      chart(d).flow(flow).mark(mark.name("m")).layer(line()),
    ];
  },
};
for (const [name, pair] of Object.entries(pairs))
  for (const n of [0, 1, 2, 40]) {
    const [one, each] = pair(some.slice(0, n));
    const [a, b] = [await drawn(one), await drawn(each)];
    check(`${name}: ${n} rows draw the same items`, sameDrawing(a, b));
  }

// An axis nothing gives a length to: a spread or a table of scatters, and a
// coordinate space, drawn with no size of their own.
for (const [name, options, before] of [
  ["a spread", {}, [spread({ by: "k", dir: "x" })]],
  ["a table", {}, [table({ by: { x: "k", y: "yr" } })]],
  ["polar", { coord: Coord.polar() }, []],
  ["wavy", { coord: Coord.wavy() }, []],
] as [string, any, any[]][])
  for (const size of [{}, { w: 300 }, { h: 200 }])
    for (const mark of [circle({ r: "v" }), rect({ w: 4, h: 3 })]) {
      const draw = async (m: any) => {
        const spec = chart(some, options) as any;
        const doc = await spec
          .flow(...before, at)
          .mark(m)
          .toDisplayList({ axes: false, ...size });
        const { w, h } = doc.viewport;
        // The viewport as one more item, so that it is compared too.
        const page = { kind: "rect", x: 0, y: 0, w, h } as Item;
        return [page, ...items(doc)];
      };
      check(
        `${name} sized ${JSON.stringify(size)} draws the same items`,
        sameDrawing(await draw(mark), await draw((mark as any).name("m")))
      );
    }

/* ------------------------ the nodes, and the items ----------------------- */

for (const [name, pair] of Object.entries(pairs)) {
  const [few, many] = [
    await built(pair(rows(30))[0]),
    await built(pair(rows(300))[0]),
  ];
  check(
    `${name}: as many nodes for 300 rows as for 30`,
    few.count === many.count && many.rows > 30,
    { few, many }
  );
}
{
  const dots = (
    await drawn(
      chart(some)
        .flow(at)
        .mark(circle({ r: 2 }))
    )
  ).filter((i) => i.kind === "ellipse");
  check(
    "each row's item carries its row",
    dots.length === 40 &&
      dots.every((d, i) => d.datum.length === 1 && d.datum[0] === some[i])
  );
  check(
    "each row's item has an id of its own",
    new Set(dots.map((d) => d.id)).size === 40
  );
}

{
  // A mark its own data places is the mark a scatter places, also when its
  // size is data in another unit than the axes.
  const placed = chart(some)
    .flow(group({ by: "t" }))
    .mark(circle({ cx: "x", cy: "y", r: "v" }));
  const scattered = chart(some)
    .flow(at)
    .mark(circle({ r: "v" }));
  check(
    "circle({ cx, cy, r }) draws what circle({ r }) in a scatter does",
    sameDrawing(await drawn(placed), await drawn(scattered))
  );
}

for (const enter of [Animation.fadeIn(), Animation.grow()]) {
  // A chart animated by its name is one mark to the animation, whose rows
  // each grow from their own baseline.
  const halfway = async (mark: any) =>
    items(
      await layer([
        chart(some).flow(at).mark(mark).name("dots"),
        chart(selectAll("dots")).mark(time.transition({ enter }) as any),
      ] as any).toDisplayList({
        w: 300,
        h: 200,
        playing: false,
        at: 250,
      } as any)
    );
  const mark = circle({ r: "v" });
  check(
    `${enter.kind}: each row of a named chart enters from its own place`,
    sameDrawing(await halfway(mark), await halfway(mark.name("m")))
  );
}

{
  // A transition between named groups pairs the marks of one with another's.
  const between = async (mark: any) =>
    drawn(
      layer([
        chart(some)
          .flow(group({ by: "yr" }).name("years"), at)
          .mark(mark),
        chart(selectAll("years")).mark(
          time.transition({ along: "yr", at: 2000.5 }) as any
        ),
      ] as any)
    );
  const mark = circle({ r: "v" });
  check(
    "a transition between named groups moves each row's mark",
    sameDrawing(await between(mark), await between(mark.name("m")))
  );
}

{
  // A size at a datum is a bubble's there, not a share of the cell around it.
  const cells = partition({ by: field("x").bin(Bin.step(10)), dir: "x" });
  const inCells = (mark: any) => drawn(chart(some).flow(cells, at).mark(mark));
  const mark = circle({ r: "v" });
  check(
    "bubbles in the cells of a partition keep their size",
    sameDrawing(await inCells(mark), await inCells(mark.name("m")))
  );
}

/* ---------------------- the cases with a node per row --------------------- */

const dot = circle({ r: 2 });
const onSome = (...flow: any[]) => (chart(some) as any).flow(...flow);
const perRow: Record<string, any> = {
  "a name": onSome(at).mark(dot.name("m")),
  "a label": onSome(at).mark(dot.label("k")),
  "a zOrder": onSome(at).mark(dot.zOrder(1)),
  "a hidden mark": onSome(at).mark(dot.hidden()),
  "a tooltip": onSome(at).mark(dot.tooltip()),
  "a transition": onSome(at).mark(
    dot.transition({ enter: Animation.fadeIn() })
  ),
  "a function": onSome(at).mark(() => circle({ r: 2 })),
  "a combinator": onSome(at).mark(layer([circle({ r: 2 }), rect({ w: 1 })])),
  "a live channel": onSome(at).mark(circle({ r: 2, opacity: live(() => 1) })),
  "a position of the mark's own": onSome(at).mark(circle({ r: 2, cx: 3 })),
  "an operator with a transition": onSome(
    scatter({ x: "x", y: "y" }).transition({
      enter: time.stagger({ lag: 10 }),
    })
  ).mark(dot),
  "a scatter by a field": onSome(scatter({ by: "t", x: "x", y: "y" })).mark(
    dot
  ),
  "overlap: separate": onSome(
    scatter({ x: "x", y: "y", overlap: Overlap.separate() })
  ).mark(dot),
  "a span": onSome(scatter({ xMin: "x", xMax: "y", y: "t" })).mark(
    rect({ h: 2 })
  ),
  "one axis": onSome(scatter({ x: "x" })).mark(dot),
  "a category": onSome(scatter({ x: "k", y: "y" })).mark(dot),
  "three coordinates": (chart(some, { coord: Coord.ternary() }) as any)
    .flow(scatter({ dims: { a: "x", b: "y", c: "v" } }))
    .mark(dot),
  "a channel with no value in a row": (
    chart(some.map((r, i) => (i === 3 ? { ...r, v: null } : r))) as any
  )
    .flow(at)
    .mark(circle({ r: "v" })),
  "literals that differ": onSome(at).mark(circle({ r: (d: any) => d.x / 20 })),
  "a size in the axis's unit": onSome(at).mark(rect({ w: "x", h: 2 })),
  "no size": onSome(at).mark(rect({ w: 2 })),
  "a time.sequence in the flow": onSome(
    time.sequence({ by: "yr", duration: 100 }),
    at
  ).mark(dot),
  "a chart in a time.sequence": onSome(
    time.sequence({ by: "yr", duration: 100 })
  ).mark((chart() as any).flow(at).mark(dot)),
  "a chart in a mark with a transition": onSome(group({ by: "k" })).mark(
    spread({ dir: "x" }, [(chart() as any).flow(at).mark(dot)]).transition({
      enter: Animation.grow(),
    })
  ),
  "a label on a layer around them": layer([
    chart(some).flow(at).mark(dot),
  ]).label("k"),
  "a name on the groups around them": onSome(
    group({ by: "yr" }).name("years"),
    at
  ).mark(dot),
  "a ribbon through them": onSome(at).mark(dot).layer(ribbon()),
  "a chart over them": onSome(at)
    .mark(dot)
    .layer((chart() as any).mark(rect({ w: 1, h: 1 }))),
  "a legend's example": (
    chart(some, { legend: { example: { where: { k: "a" } } } } as any) as any
  )
    .flow(at)
    .mark(circle({ r: 2, fill: "k" })),
};
for (const [name, spec] of Object.entries(perRow)) {
  const got = await built(spec);
  check(`${name}: a node per row`, got.rows === 1 && got.count > 40, got);
}
{
  const read = layer([
    chart(some).flow(at).mark(dot.name("pts")),
    chart(selectAll("pts")).mark(line()),
  ]);
  check(
    "a selectAll of a named mark: a node per row",
    (await built(read)).rows === 1
  );
  const over = chart(some)
    .flow(at)
    .mark(dot)
    .layer(chart(some.slice(0, 5)).flow(at).mark(dot));
  check(
    "a tier with rows of its own: one node",
    (await built(over)).rows === 40
  );
}

report();
