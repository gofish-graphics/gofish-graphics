/**
 * One node for all the rows of a mark (`marks/rowMarks.ts`): it draws what a
 * node per row draws, the number of nodes stays the same as the rows grow,
 * and every case that needs a node per row (`oneMark`) gets one.
 * Run via `tsx` (`pnpm test:row-marks`).
 */
import {
  Animation,
  blank,
  chart,
  circle,
  Coord,
  Constraint,
  createName,
  ellipse,
  enclose,
  arrow,
  field,
  filter,
  group,
  intersect,
  layer,
  line,
  literal,
  live,
  Overlap,
  partition,
  Placement,
  rect,
  ref,
  resolve,
  ribbon,
  scatter,
  selectAll,
  spread,
  table,
  text,
  time,
} from "../lib";
import * as Font from "../families/font";
import * as Bin from "../families/binning";
import { breadthFirst, GoFishNode } from "../ast/_node";
import { GoFishRef } from "../ast/_ref";
import { LayerContext, resolveMarkResult } from "../ast/marks/markResult";
import { resolveRefData } from "../ast/marks/resolveRefData";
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
    pair: i >> 1,
  }));
const some = rows(40);
/** A build-in animation held part way through. */
const paused = { playing: false, at: 250 } as any;
const at = scatter({ x: "x", y: "y" });
const dot = circle({ r: 2 });

/** The nodes `spec` builds, and the most rows any of them holds. */
const built = async (spec: any) => {
  const root = await resolveMarkResult(spec, new LayerContext());
  const nodes = [...breadthFirst(root)].filter((n) => n instanceof GoFishNode);
  return {
    count: nodes.length,
    rows: Math.max(...nodes.map((n) => (n as GoFishNode).rowCount)),
  };
};

/** Check that `f` throws an error whose message matches `message`. */
const throwsAsync = async (
  name: string,
  message: RegExp,
  f: () => Promise<unknown>
): Promise<void> => {
  const thrown = await f().then(
    () => undefined,
    (e: Error) => e.message
  );
  check(name, thrown !== undefined && message.test(thrown), thrown);
};

/* ---------------------------- the same picture --------------------------- */

const isItem = (v: any): v is Item =>
  typeof v?.kind === "string" && "style" in v;
const number = /-?\d+\.?\d*(?:e-?\d+)?/g;
/** Whether two display lists draw the same items in the same order, with
 *  every number equal up to rounding, whichever nodes drew them. A ref in an
 *  item's datum stands for the rows of its mark, and the order an item's
 *  fields are written in says nothing. */
const sameDrawing = (a: Item[], b: Item[]): boolean => {
  const written = (list: Item[]) =>
    JSON.stringify(list, (key, value) =>
      key === "id"
        ? undefined
        : value instanceof GoFishRef
          ? value.datum
          : isItem(value)
            ? Object.fromEntries(Object.entries(value).sort())
            : value
    );
  const [s, t] = [written(a), written(b)];
  const [m, n] = [s.match(number) ?? [], t.match(number) ?? []];
  return (
    s.replace(number, "#") === t.replace(number, "#") &&
    m.every((v, i) => v === n[i] || Math.abs(Number(v) - Number(n[i])) < 1e-6)
  );
};
const drawn = async (spec: any): Promise<Item[]> =>
  items(await spec.toDisplayList({ w: 300, h: 200, axes: true }));

/** `mark` as a function that applies it, which can build anything for a row,
 *  so it is drawn with a node per row: the picture to match. */
const each = (mark: any) => (d: any, key: any, context: any) =>
  mark(d, key, context);
const same = (mark: any) => mark;

/** Text marks over `d`, whose `name` is the same in many rows and empty in
 *  some. */
const named = (d: any[]) =>
  d.map((r, i) => ({ ...r, name: ["Ann", "Bo Lee", "", "Christine"][i % 4] }));
const turned = { text: "name", rotate: 30 } as const;
const texts: Record<string, (d: any[], m: (mark: any) => any) => any> = {
  "a text": (d, m) =>
    chart(named(d))
      .flow(at)
      .mark(m(text({ text: "name" }))),
  "a text, a color from data and a literal font": (d, m) =>
    chart(named(d))
      .flow(at)
      .mark(
        m(text({ text: "name", fill: "k", font: { size: 9, weight: 600 } }))
      ),
  "a text with an outline, about its middle": (d, m) =>
    chart(named(d))
      .flow(at)
      .mark(
        m(
          text({
            text: "name",
            textAnchor: "middle",
            fill: "v",
            stroke: "k",
            strokeWidth: 2,
          } as any)
        )
      ),
  "a text turned about its end": (d, m) =>
    chart(named(d))
      .flow(at)
      .mark(m(text({ ...turned, textAnchor: "end" }))),
  "a text with its debug box": (d, m) =>
    chart(named(d))
      .flow(at)
      .mark(m(text({ ...turned, debugBoundingBox: true }))),
  "numbers as text": (d, m) =>
    chart(d)
      .flow(at)
      .mark(m(text({ text: "v" }))),
  "dates as text": (d, m) =>
    chart(d.map((r) => ({ ...r, day: new Date(2020, 0, 1 + (r.t % 9)) })))
      .flow(at)
      .mark(m(text({ text: "day" }))),
  "one text": (d, m) =>
    chart(d)
      .flow(at)
      .mark(m(text({ text: literal("x") }))),
  "a text a function gives": (d, m) =>
    chart(d)
      .flow(at)
      .mark(m(text({ text: (r: any) => `${r.k}, ${r.t}` }))),
  "a text with no value in some rows": (d, m) =>
    chart(d.map((r, i) => ({ ...r, w: i % 3 ? r.v : null })))
      .flow(at)
      .mark(m(text({ text: field("w").mean() } as any))),
  "a text in a size it does not read": (d, m) =>
    chart(named(d))
      .flow(at)
      .mark(m(text({ text: "name", w: 20 }))),
  "a text of groups of rows": (d, m) =>
    chart(named(d))
      .flow(scatter({ by: "pair", x: "x", y: "y" }))
      .mark(m(text({ text: field("v").count() } as any))),
  "a text in polar": (d, m) =>
    chart(named(d), { coord: Coord.polar() })
      .flow(at)
      .mark(m(text({ ...turned, fill: "k" }))),
  "a text on a map": (d, m) =>
    chart(named(d), {
      coord: Coord.geo("equalEarth", { lon: [0, 50], lat: [0, 30] }),
    })
      .flow(at)
      .mark(m(text({ text: "name", textAnchor: "middle" }))),
  "a text in a spread": (d, m) =>
    chart(named(d))
      .flow(spread({ by: "k", dir: "x" }), at)
      .mark(m(text({ text: "name", fill: "k" }))),
  "a text in groups, each with an outline": (d, m) =>
    chart(named(d))
      .flow(group({ by: "k" }), enclose({ padding: 2 }), at)
      .mark(m(text(turned))),
  "a line through texts": (d, m) =>
    chart(named(d))
      .flow(at)
      .mark(m(text({ text: "name", fill: "k" })))
      .layer(line()),
  "a text with a tooltip, a name, an order and a label": (d, m) =>
    chart(named(d))
      .flow(at)
      .mark(
        m(
          text({ text: "k" })
            .name("m")
            .tooltip()
            .zOrder((r: any) => -r[0].v)
            .hidden((r: any) => r[0].k === "b")
            .label("t", { placement: "outset-top" })
        )
      ),
};

/** Specs over `d`, whose mark goes through `m`: `same` or `each`. */
const specs: Record<string, (d: any[], m: (mark: any) => any) => any> = {
  circle: (d, m) =>
    chart(d)
      .flow(at)
      .mark(m(circle({ r: 2 }))),
  "circle, a size and a color from data": (d, m) =>
    chart(d)
      .flow(at)
      .mark(m(circle({ r: "v", fill: "k", stroke: "white" }))),
  "circle, a gradient": (d, m) =>
    chart(d)
      .flow(at)
      .mark(m(circle({ r: 3, fill: "v" }))),
  "ellipse in polar": (d, m) =>
    chart(d, { coord: Coord.polar() })
      .flow(at)
      .mark(m(ellipse({ w: 4, h: 6, fill: "k" }))),
  "circle, some past the frame of a map": (d, m) =>
    chart(d, {
      coord: Coord.geo("equalEarth", { lon: [0, 50], lat: [0, 30] }),
    })
      .flow(at)
      .mark(m(circle({ r: 3, fill: "k" }))),
  "rect in groups": (d, m) =>
    chart(d)
      .flow(spread({ by: "k", dir: "x" }), at)
      .mark(m(rect({ w: 4, h: "v", fill: "k" }))),
  "a row with no position": (d, m) =>
    chart(d.map((r, i) => (i === 1 ? { ...r, y: null } : r)))
      .flow(at)
      .mark(m(circle({ r: 2, fill: "k" }))),
  line: (d, m) =>
    chart(d)
      .flow(scatter({ x: "t", y: "y" }))
      .mark(m(blank()))
      .layer(line()),
  "a line per group": (d, m) =>
    chart(d)
      .flow(group({ by: "k" }), scatter({ x: "t", y: "y" }))
      .mark(m(blank()))
      .layer(line({ stroke: "k" })),
  "a line over its points, in their color": (d, m) =>
    chart(d)
      .flow(scatter({ x: "t", y: "y" }))
      .mark(m(circle({ r: "v", fill: "gold" })))
      .layer(line()),
  "a ribbon through them": (d, m) =>
    chart(d)
      .flow(group({ by: "k" }), scatter({ x: "t", y: "y" }))
      .mark(m(rect({ w: 1, h: 6, fill: "k" })))
      .layer(ribbon({ opacity: 0.5 })),
  "a name": (d, m) =>
    chart(d)
      .flow(at)
      .mark(m(circle({ r: "v", fill: "k" }).name("m"))),
  "a tooltip": (d, m) =>
    chart(d)
      .flow(at)
      .mark(m(circle({ r: "v", fill: "k" }).tooltip())),
  "a tooltip of two fields, on a named mark": (d, m) =>
    chart(d)
      .flow(spread({ by: "k", dir: "x" }), at)
      .mark(m(circle({ r: 2 }).tooltip(["k", "v"]).name("m"))),
  "a zOrder": (d, m) =>
    chart(d)
      .flow(at)
      .mark(m(circle({ r: "v", fill: "k" }).zOrder(1))),
  "a zOrder from the datum, with ties": (d, m) =>
    chart(d)
      .flow(at)
      .mark(m(circle({ r: "v", fill: "k" }).zOrder((r: any) => -r[0].yr))),
  "a zOrder from the datum, in polar": (d, m) =>
    chart(d, { coord: Coord.polar() })
      .flow(at)
      .mark(m(circle({ r: 4, fill: "k" }).zOrder((r: any) => r[0].v))),
  "a hidden mark": (d, m) =>
    chart(d)
      .flow(at)
      .mark(m(circle({ r: "v", fill: "k" }).hidden())),
  "marks hidden by their datum": (d, m) =>
    chart(d)
      .flow(at)
      .mark(m(circle({ r: "v", fill: "k" }).hidden((r: any) => r[0].x > 50))),
  "hidden, ordered and named, under a line": (d, m) =>
    chart(d)
      .flow(scatter({ x: "t", y: "y" }))
      .mark(
        m(
          circle({ r: 3, fill: "k" })
            .name("m")
            .zOrder((r: any) => r[0].v)
            .hidden((r: any) => r[0].k === "b")
        )
      )
      .layer(line()),
  "hidden by its datum in a mask": (d, m) =>
    intersect([
      rect({ w: 100, h: 80, fill: "gold" }),
      chart(d)
        .flow(at)
        .mark(m(circle({ r: 9 }).hidden((r: any) => r[0].k === "b"))),
    ] as any),
  // The two axes share a unit, but a size in pixels ties no scale of it.
  "one field on both axes": (d, m) =>
    chart(d)
      .flow(scatter({ x: "x", y: "x" }))
      .mark(m(circle({ r: 4 }))),
  "colors a function gives as literals": (d, m) =>
    chart(d)
      .flow(at)
      .mark(
        m(
          circle({
            r: 4,
            strokeWidth: 2,
            fill: (r: any) => literal(r.k === "a" ? "red" : "blue"),
            stroke: (r: any) => literal(r.v > 5 ? "black" : "gray"),
          } as any)
        )
      ),
  "a color and an opacity a function reads": (d, m) =>
    chart(d)
      .flow(at)
      .mark(
        m(
          circle({
            r: 4,
            fill: (r: any) => r.k + "!",
            opacity: (r: any) => r.v / 20 + 0.2,
          } as any)
        )
      ),
  "a scatter by a field": (d, m) =>
    chart(d)
      .flow(scatter({ by: "t", x: "x", y: "y" }))
      .mark(m(circle({ r: "v", fill: "k" }))),
  "a scatter of groups of rows, with their tooltips": (d, m) =>
    chart(d)
      .flow(scatter({ by: "pair", x: "x", y: "y" }))
      .mark(m(circle({ r: "v", fill: "k" }).tooltip())),
  "lines through the groups of a scatter": (d, m) =>
    chart(d)
      .flow(group({ by: "k" }), scatter({ by: "t", x: "t", y: "y" }))
      .mark(m(circle({ r: 2, fill: "k" })))
      .layer(line({ stroke: "k" })),
  "a radius in the unit of an axis": (d, m) =>
    chart(d)
      .flow(at)
      .mark(m(circle({ r: "x", fill: "k" }))),
  "a radius a function computes from the data of an axis": (d, m) =>
    chart(d)
      .flow(at)
      .mark(m(circle({ r: (r: any) => 1 + r.x / 20 }))),
  "a radius in the unit of both axes": (d, m) =>
    chart(d)
      .flow(scatter({ x: "x", y: "x" }))
      .mark(m(circle({ r: "x" }))),
  "a width that is a length of its axis": (d, m) =>
    chart(d)
      .flow(at)
      .mark(m(rect({ w: "x", h: 3, stroke: "black", strokeWidth: 2 }))),
  "a width and a height that are lengths of their axes": (d, m) =>
    chart(d)
      .flow(at)
      .mark(m(rect({ w: "x", h: "y" }))),
  "a length in a ratio with the other axis": (d, m) =>
    chart(d)
      .flow(at)
      .mark(m(ellipse({ w: (r: any) => r.x / 10, aspectRatio: 2 } as any))),
  "lengths, some of them 0": (d, m) =>
    chart(d)
      .flow(at)
      .mark(m(rect({ w: (r: any) => (r.k === "a" ? 0 : r.x / 9), h: 3 }))),
  "lengths of the space in polar": (d, m) =>
    chart(d, { coord: Coord.polar() })
      .flow(at)
      .mark(
        m(rect({ w: (r: any) => r.x / 50, h: (r: any) => r.y / 9, fill: "k" }))
      ),
  "a length in polar beside pixels": (d, m) =>
    chart(d, { coord: Coord.polar() })
      .flow(at)
      .mark(m(ellipse({ w: (r: any) => r.x / 50, h: 3, fill: "k" }))),
  "pixels made lengths of the space": (d, m) =>
    chart(d, { coord: Coord.polar() })
      .flow(at)
      .mark(m(rect({ w: 0.1, h: 5, emX: true, emY: true } as any))),
  "lengths in a spread, with a tooltip": (d, m) =>
    chart(d)
      .flow(spread({ by: "k", dir: "x" }), at)
      .mark(m(rect({ w: "x", h: 3, fill: "k" }).tooltip())),
  "lengths under a line": (d, m) =>
    chart(d)
      .flow(at)
      .mark(m(rect({ w: "x", h: 3 })))
      .layer(line()),
  "a name on their operator": (d, m) =>
    chart(d)
      .flow(scatter({ x: "x", y: "y" }).name("m"))
      .mark(m(circle({ r: "v", fill: "k" }))),
  ...texts,
};
// A selection needs a mark to select.
for (const [name, spec] of Object.entries(specs))
  for (const n of [0, 1, 2, 40]) {
    const [a, b] = [
      await drawn(spec(some.slice(0, n), same)),
      await drawn(spec(some.slice(0, n), each)),
    ];
    check(`${name}: ${n} rows draw the same items`, sameDrawing(a, b));
  }

// A mark beside each row's, aligned with it: at an edge, or on its baseline,
// which on x is a box's start and a text's anchor.
const beside: Record<string, any> = {
  rects: rect({ w: "v", h: 9 }),
  ...Object.fromEntries(
    (["start", "middle", "end"] as const).map((textAnchor) => [
      `texts anchored at their ${textAnchor}`,
      text({ text: "k", textAnchor }),
    ])
  ),
};
for (const [name, mark] of Object.entries(beside))
  for (const alignment of ["start", "end", "baseline"] as const)
    for (const dir of ["x", "y"] as const)
      for (const n of [1, 2, 40]) {
        const spec = (m: (mark: any) => any) =>
          layer([
            chart(some.slice(0, n))
              .flow(at)
              .mark(m(mark.name("m"))),
            chart(selectAll("m"))
              .flow(group({ by: "t" }))
              .mark((([q]: any[]) =>
                spread({ dir, alignment, spacing: 3 }, [
                  q,
                  rect({ w: 40, h: 4 }),
                ])) as any),
          ]);
        check(
          `${n} ${name}, one beside each on ${dir}, by its ${alignment}`,
          sameDrawing(await drawn(spec(same)), await drawn(spec(each)))
        );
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

{
  // A line through one point draws nothing, and has no part in where the
  // rest is drawn.
  const one = chart(some.slice(0, 1)).flow(scatter({ x: "t", y: "y" }));
  const inside = async (spec: any) => {
    const { items: all, viewport } = await spec.toDisplayList({
      w: 300,
      h: 200,
      axes: true,
    });
    return (all as Item[])
      .filter((i) => i.kind === "rect")
      .every((i) => i.x >= 0 && i.y + i.h <= viewport.h);
  };
  for (const mark of [line(), ribbon({ h: 4 } as any)])
    check(
      "the axes of a line through one point are on the page",
      await inside(one.mark(mark as any))
    );
}

/* ------------------------ the nodes, and the items ----------------------- */

for (const [name, spec] of Object.entries(specs)) {
  const [few, many] = [
    await built(spec(rows(30), same)),
    await built(spec(rows(300), same)),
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
{
  // Also when its size is a length of the axis.
  const placed = chart(some)
    .flow(group({ by: "t" }))
    .mark(rect({ cx: "x", cy: "y", w: "x", h: 3 }));
  const scattered = chart(some)
    .flow(at)
    .mark(rect({ w: "x", h: 3 }));
  check(
    "rect({ cx, cy, w }) draws what rect({ w }) in a scatter does",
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
    sameDrawing(await halfway(mark), await halfway(each(mark)))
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
    sameDrawing(await between(mark), await between(each(mark)))
  );
}

{
  // A size at a datum is a bubble's there, not a share of the cell around it.
  const cells = partition({ by: field("x").bin(Bin.step(10)), dir: "x" });
  const inCells = (mark: any) => drawn(chart(some).flow(cells, at).mark(mark));
  const mark = circle({ r: "v" });
  check(
    "bubbles in the cells of a partition keep their size",
    sameDrawing(await inCells(mark), await inCells(each(mark)))
  );
}

{
  const dots = await drawn(
    chart(some)
      .flow(at)
      .mark(dot.tooltip(["t"])) as any
  );
  check(
    "each row's item has a title of its own",
    dots
      .filter((i) => i.kind === "ellipse")
      .every((d, i) => d.title === `t: ${some[i].t}`)
  );
  await throwsAsync(
    "a tooltip's field that some row lacks fails the render",
    /"k" is not a field of this mark's rows/,
    () =>
      drawn(
        chart(some.map((r, i) => (i === 7 ? { x: r.x, y: r.y } : r)) as any)
          .flow(at)
          .mark(dot.tooltip(["k"])) as any
      )
  );
}

/* --------------------- rows some channel has no value in ------------------ */

/** Specs over `d`, whose `v` and `w` are null in some rows. `w` is a length
 *  of the x axis. */
const missing: Record<string, (d: any[], m: (mark: any) => any) => any> = {
  "a radius": (d, m) =>
    chart(d)
      .flow(at)
      .mark(m(circle({ r: "v", fill: "k" }))),
  "an area, with a tooltip": (d, m) =>
    chart(d)
      .flow(at)
      .mark(m(circle({ area: "v", stroke: "k" }).tooltip())),
  "a width beside pixels": (d, m) =>
    chart(d)
      .flow(at)
      .mark(m(rect({ w: "v", h: 3, stroke: "black", strokeWidth: 2 }))),
  "a width and a height": (d, m) =>
    chart(d)
      .flow(at)
      .mark(m(rect({ w: "v", h: "w" }))),
  "a width in a ratio with the height": (d, m) =>
    chart(d)
      .flow(at)
      .mark(m(ellipse({ w: "v", aspectRatio: 2 }))),
  "the width of a circle": (d, m) =>
    chart(d)
      .flow(at)
      .mark(m(circle({ w: "w" }))),
  "a length of its axis": (d, m) =>
    chart(d)
      .flow(at)
      .mark(m(rect({ w: "w", h: 3, fill: "k" }))),
  "a color from a mean": (d, m) =>
    chart(d)
      .flow(at)
      .mark(m(circle({ r: 3, fill: field("v").mean() }))),
  "a stroke from a mean, in the fill's color elsewhere": (d, m) =>
    chart(d)
      .flow(at)
      .mark(
        m(rect({ w: 5, h: 5, fill: "k", stroke: field("v").mean() } as any))
      ),
  "an opacity from a mean": (d, m) =>
    chart(d)
      .flow(at)
      .mark(m(circle({ r: 3, opacity: field("o").mean() } as any))),
  "an opacity with no value": (d, m) =>
    chart(d.map((r) => ({ ...r, o: r.o ?? undefined })))
      .flow(at)
      .mark(m(circle({ r: 3, opacity: "o" }))),
  "groups of rows": (d, m) =>
    chart(d)
      .flow(scatter({ by: "pair", x: "x", y: "y" }))
      .mark(m(circle({ r: field("v").mean() }))),
  "a radius in polar": (d, m) =>
    chart(d, { coord: Coord.polar() })
      .flow(at)
      .mark(m(circle({ r: "v", fill: "k" }))),
  "a width in polar": (d, m) =>
    chart(d, { coord: Coord.polar() })
      .flow(at)
      .mark(m(rect({ w: "v", h: 4 }))),
  "a height in polar": (d, m) =>
    chart(d, { coord: Coord.polar() })
      .flow(at)
      .mark(m(rect({ w: 4, h: "v" }))),
  "lengths of the space in polar": (d, m) =>
    chart(d, { coord: Coord.polar() })
      .flow(at)
      .mark(m(rect({ w: "w", h: 4 }))),
  "a radius on a map": (d, m) =>
    chart(d, {
      coord: Coord.geo("equalEarth", { lon: [0, 50], lat: [0, 30] }),
    })
      .flow(at)
      .mark(m(circle({ r: "v" }))),
  "a radius in a wavy space": (d, m) =>
    chart(d, { coord: Coord.wavy() })
      .flow(at)
      .mark(m(circle({ r: "v" }))),
  "in a spread": (d, m) =>
    chart(d)
      .flow(spread({ by: "k", dir: "x" }), at)
      .mark(m(circle({ r: "v", fill: "k" }))),
  "in a spread, lengths": (d, m) =>
    chart(d)
      .flow(spread({ by: "k", dir: "x" }), at)
      .mark(m(rect({ w: "w", h: "v" }))),
  "in groups, each with an outline": (d, m) =>
    chart(d)
      .flow(group({ by: "k" }), enclose({ padding: 2 }), at)
      .mark(m(circle({ r: "v" }))),
  "under a line in the color of the first": (d, m) =>
    chart(d)
      .flow(scatter({ x: "t", y: "y" }))
      .mark(m(circle({ r: 3, fill: field("v").mean() } as any)))
      .layer(line()),
  "under a line": (d, m) =>
    chart(d)
      .flow(at)
      .mark(m(circle({ r: "v", fill: "k" })))
      .layer(line()),
  "a line of blanks": (d, m) =>
    chart(d)
      .flow(at)
      .mark(m(blank({ w: 2, h: "v" })))
      .layer(ribbon()),
  "a selection of them": (d, m) =>
    layer([
      chart(d)
        .flow(at)
        .mark(m(circle({ r: "v" }).name("m"))),
      chart(selectAll("m"))
        .flow(group({ by: "t" }))
        .mark(enclose({ padding: 1 })),
    ]),
  "a label beside each": (d, m) =>
    chart(d)
      .flow(at)
      .mark(m(circle({ r: "v", fill: "k" }).label("t"))),
  "a label above each": (d, m) =>
    chart(d)
      .flow(at)
      .mark(
        m(rect({ w: "v", h: "v" }).label("t", { placement: "outset-top" }))
      ),
  "a label above each, beside a legend": (d, m) =>
    chart(d, { axes: true })
      .flow(at)
      .mark(
        m(circle({ r: "v", fill: "k" }).label("t", { placement: "outset-top" }))
      ),
  "a label in polar": (d, m) =>
    chart(d, { coord: Coord.polar() })
      .flow(at)
      .mark(m(circle({ r: "v" }).label("t"))),
  "ordered and hidden": (d, m) =>
    chart(d)
      .flow(at)
      .mark(
        m(
          circle({ r: "v", fill: "k" })
            .zOrder((r: any) => -r[0].t)
            .hidden((r: any) => r[0].k === "b")
        )
      ),
  "in a mask": (d, m) =>
    intersect([
      rect({ w: 100, h: 80, fill: "gold" }),
      chart(d)
        .flow(at)
        .mark(m(circle({ r: "v" }))),
    ] as any),
  "beside a chart of the same rows": (d, m) =>
    spread({ dir: "x", spacing: 9 }, [
      chart(d)
        .flow(at)
        .mark(m(circle({ r: "v" }))),
      chart(d).flow(at).mark(dot),
    ]),
};
/** The rows with no value: the first, the last two, one that has the least and
 *  the greatest place, and all but one. */
const gaps: Record<string, (i: number, n: number) => boolean> = {
  "the first": (i) => i === 0,
  "the last two": (i, n) => i > n - 3,
  "every third": (i) => i % 3 === 1,
  "all but the last": (i, n) => i < n - 1,
};
for (const [name, spec] of Object.entries(missing))
  for (const [where, isGap] of Object.entries(gaps))
    for (const size of [{ w: 300, h: 200, axes: true }, { axes: false }]) {
      const d = some.slice(0, 12).map((r, i) => ({
        ...r,
        ...(i === 0 && { x: 130, y: -20 }),
        v: isGap(i, 12) ? null : r.v,
        w: isGap(i, 12) ? null : r.x / 9,
        o: isGap(i, 12) ? null : r.v / 20,
      }));
      const draw = async (m: (mark: any) => any) => {
        const doc = await (spec(d, m) as any).toDisplayList(size);
        const { w, h } = doc.viewport;
        return [{ kind: "rect", x: 0, y: 0, w, h } as Item, ...items(doc)];
      };
      const label = `${name}: ${where} with no value, ${JSON.stringify(size)}`;
      const a = await draw(same);
      // A row that fills a room with no size has no place, and a node per row
      // has no layout for the label beside one: its solve throws. One node
      // draws the rest.
      if (name === "a label in polar" && size.w === undefined) {
        const threw = await draw(each).then(
          () => false,
          () => true
        );
        const left = d.filter((r) => r.v !== null).length;
        const of = (kind: string) => a.filter((item) => item.kind === kind);
        check(
          label,
          threw &&
            !JSON.stringify(a).includes("null") &&
            of("ellipse").length === left &&
            of("text").length === left,
          a
        );
        continue;
      }
      check(label, sameDrawing(a, await draw(each)));
    }
for (const [name, spec] of Object.entries(missing)) {
  const d = some.map((r, i) => ({
    ...r,
    v: i % 5 ? r.v : null,
    w: i % 5 ? r.x : null,
    o: i % 5 ? r.v / 20 : null,
  }));
  const { rows: held } = await built(spec(d, same));
  check(`${name}: one node holds them`, held > 1, held);
}

for (const [name, spec] of Object.entries(texts)) {
  const { rows: held } = await built(spec(some, same));
  check(`${name}: one node holds them`, held > 1, held);
}

/* ---------------------- the cases with a node per row --------------------- */

const onSome = (...flow: any[]) => (chart(some) as any).flow(...flow);
const perRow: Record<string, any> = {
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
  "a size with no value in any row": (
    chart(some.map((r) => ({ ...r, v: null }))) as any
  )
    .flow(at)
    .mark(circle({ r: "v" })),
  "a size less than 0": onSome(at).mark(
    rect({ w: (d: any) => d.x - 50, h: 2 })
  ),
  "a color that is none in some rows": onSome(at).mark(
    circle({ r: 2, fill: (d: any) => literal(d.t < 3 ? "none" : "red") } as any)
  ),
  "colors that are data in some rows": onSome(at).mark(
    circle({ r: 2, fill: (d: any) => (d.t < 3 ? literal("red") : d.k) } as any)
  ),
  "no size": onSome(at).mark(rect({ w: 2 })),
  "a text in fonts from data": (
    chart(some, {
      scales: { k: { font: Font.modular({ size: 20, ratio: 0.8, min: 10 }) } },
    }) as any
  )
    .flow(at)
    .mark(text({ text: "k", font: "k" })),
  "a text in a width from data": onSome(at).mark(text({ text: "k", w: "v" })),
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
};
for (const [name, spec] of Object.entries(perRow)) {
  const got = await built(spec);
  check(`${name}: a node per row`, got.rows === 1 && got.count > 40, got);
}

/* --------------------------------- labels -------------------------------- */

const labels: Record<string, (m: (mark: any) => any) => any> = {
  "a label beside each": (m) => onSome(at).mark(m(dot.label("k"))),
  "a label at a position": (m) =>
    onSome(at).mark(
      m(
        rect({ w: "v", h: 9, fill: "k" }).label("k", {
          placement: "center",
        })
      )
    ),
  "a label at the end of each length": (m) =>
    onSome(at).mark(
      m(
        rect({ w: "x", h: 9, fill: "k" }).label("k", {
          placement: "outset-right",
        })
      )
    ),
  "a label on some": (m) =>
    onSome(at).mark(
      m(
        circle({ r: "v", fill: "k" }).label((r: any) =>
          (r[0] ?? r).t % 9 === 0 ? `row ${(r[0] ?? r).t}` : undefined
        )
      )
    ),
  "two labels on each": (m) =>
    onSome(at).mark(
      m(
        circle({ r: 9, fill: "k" })
          .label("k", { placement: "center" })
          .label("t", { placement: "outset-right" })
      )
    ),
  "a label that avoids other marks": (m) =>
    layer([
      onSome(at).mark(m(dot.name("pts"))),
      chart(some.slice(0, 5))
        .flow(at)
        .mark(m(dot.label("t", { avoiding: selectAll("pts") }))),
    ]),
  "three overlapping labels on each, two by the chooser": (m) =>
    onSome(at).mark(
      m(
        circle({ r: 4, fill: "k" })
          .label("k", { placement: "center", halo: { color: "white" } })
          .label("t", { background: { fill: "yellow" } })
          .label("v", { placement: Placement.around({ side: "inset" }) })
      )
    ),
  ...Object.fromEntries(
    [
      "outset",
      "outset-top-start",
      "outset-top-end",
      "outset-bottom",
      "outset-left-start",
      "outset-left-end",
      "outset-right-end",
      "inset-top",
      "inset-top-start",
      "inset-bottom-end",
      "inset-left",
      "inset-right-end",
    ].map((placement) => [
      `a label at ${placement}`,
      (m: (mark: any) => any) =>
        onSome(at).mark(
          m(
            rect({ w: "v", h: "v", fill: "k" }).label("t", {
              placement: placement as any,
              rotate: 30,
              offset: 4,
            })
          )
        ),
    ])
  ),
  "a label along each": (m) =>
    onSome(at).mark(
      m(
        circle({ r: 12, fill: "k" }).label("k", {
          placement: Placement.along({ orient: "sloped", side: "outset" }),
        })
      )
    ),
  "labels in cells": (m) =>
    onSome(spread({ by: "k", dir: "x", spacing: 20 }), at).mark(
      m(circle({ r: "v", fill: "k" }).label("t").label("k"))
    ),
  "labels at a position in cells, with sizes to find": (m) =>
    (chart(some) as any)
      .flow(spread({ by: "k", dir: "x", spacing: 20 }), at)
      .mark(
        m(rect({ w: "v", h: "v" }).label("t", { placement: "outset-right" }))
      ),
  "a label on each hidden or ordered mark": (m) =>
    onSome(at).mark(
      m(
        dot
          .label("t", { placement: "outset-right" })
          .hidden((r: any) => r[0].k === "a")
          .zOrder((r: any) => r[0].v)
      )
    ),
  "a label in polar": (m) =>
    (chart(some, { coord: Coord.polar() }) as any)
      .flow(at)
      .mark(m(circle({ r: "v", fill: "k" }).label("t"))),
  "a label on a map that leaves some out": (m) =>
    (
      chart(some, {
        coord: Coord.geo("equalEarth", { lon: [0, 50], lat: [0, 30] }),
      }) as any
    )
      .flow(at)
      .mark(m(circle({ r: 3, fill: "k" }).label("t"))),
  "a label on their operator": (m) =>
    (chart(some) as any)
      .flow((scatter({ x: "x", y: "y" }) as any).label("t"))
      .mark(m(dot)),
  "a label on a layer around them": (m) =>
    (layer([onSome(at).mark(m(dot))]) as any).label("k"),
  "labels of marks that a time.transition moves": (m) =>
    layer([
      onSome(group({ by: "yr" }), at).mark(
        m(circle({ r: "v" }).name("pts").label("t"))
      ),
      chart(selectAll("pts"))
        .flow(group({ by: "pair" }))
        .mark(time.transition({ along: "yr", at: 2000.5 }) as any),
    ] as any),
  "labels of marks that enter one after another": (m) =>
    layer([
      onSome(at).mark(
        m(circle({ r: "v" }).name("pts").label("t", { placement: "center" }))
      ),
      chart(selectAll("pts"))
        .flow(
          group({ by: "t" }).transition({ enter: time.stagger({ lag: 9 }) })
        )
        .mark(time.transition({ enter: Animation.grow() }) as any),
    ] as any),
};
for (const [name, spec] of Object.entries(labels)) {
  const { rows: held } = await built(spec(same));
  check(`${name}: one node holds the marks`, held > 1, held);
  const [a, b] = [
    items(await spec(same).toDisplayList({ w: 300, h: 200, ...paused })),
    items(await spec(each).toDisplayList({ w: 300, h: 200, ...paused })),
  ];
  check(
    `${name}: the same picture`,
    a.some((i) => i.kind === "text") && sameDrawing(a, b)
  );
}

// The labels of a call are one node, which holds a label for each row that has
// a text, whatever places them.
for (const placement of [undefined, "center", "outset-top"] as const) {
  const spec = (d: any[], texts: (r: any) => string | undefined) =>
    chart(d)
      .flow(at)
      .mark(dot.label((r: any) => texts(r[0] ?? r), { placement }));
  const laidOut = async (d: any[], texts: (r: any) => string | undefined) => {
    const root = (await spec(d, texts).resolve()) as GoFishNode;
    await root.toDisplayList({ w: 300, h: 200 });
    const nodes = [...breadthFirst(root)] as GoFishNode[];
    return {
      count: nodes.length,
      rows: nodes.filter((n) => n.type === "label").map((n) => n.rowCount),
    };
  };
  const name = placement ?? "around";
  const all = await laidOut(some, (r) => r.k);
  check(
    `${name}: one label node holds every label`,
    JSON.stringify(all.rows) === JSON.stringify([some.length]),
    all.rows
  );
  const few = await laidOut(some, (r) => (r.t % 9 === 0 ? r.k : undefined));
  check(
    `${name}: a row with no text has no label`,
    few.rows.length === 1 &&
      few.rows[0] === some.filter((r: any) => r.t % 9 === 0).length,
    few.rows
  );
  const none = await laidOut(some, () => undefined);
  check(`${name}: no text, no label node`, none.rows.length === 0, none.rows);
  const first = some.slice(0, 1);
  const one = await laidOut(first, (r) => r.k);
  const bare = await laidOut(first, () => undefined);
  check(
    `${name}: labels add as many nodes to one mark as to many`,
    one.count - bare.count === all.count - none.count,
    [one, bare, all, none]
  );
}

/* ---------------------------- readers of the marks ------------------------ */

/** A small mark in a spread with each mark of a scatter, through its ref. */
const besideEach = (
  m: (mark: any) => any,
  dir: "x" | "y",
  alignment: "start" | "middle" | "end" | "baseline",
  mark: any = rect({ w: 6, h: 9 })
) =>
  layer([
    chart(some)
      .flow(at)
      .mark(m(mark.name("pts"))),
    chart(selectAll("pts"))
      .flow(group({ by: "t" }))
      .mark((([r]: any[]) =>
        spread({ dir, alignment, spacing: 3 }, [
          r,
          rect({ w: 2, h: 3 }),
        ])) as any),
  ]);

/** Specs that read marks by name or by the tier before, whose first tier's
 *  mark goes through `m`. */
const readers: Record<string, (m: (mark: any) => any) => any> = {
  "a selectAll, one mark over each": (m) =>
    layer([
      chart(some)
        .flow(at)
        .mark(m(dot.name("pts"))),
      chart(selectAll("pts"))
        .flow(group({ by: "t" }))
        .mark(circle({ r: 5, fill: "none", stroke: "k", strokeWidth: 1 })),
    ]),
  "a line through a selectAll": (m) =>
    layer([
      chart(some)
        .flow(at)
        .mark(m(dot.name("pts"))),
      chart(selectAll("pts")).mark(line()),
    ]),
  "a line through some of a selectAll": (m) =>
    layer([
      chart(some)
        .flow(at)
        .mark(m(dot.name("pts"))),
      chart(selectAll("pts"))
        .flow(filter((d: any) => d.k !== "b"))
        .mark(line()),
    ]),
  "a filter that keeps none of a selectAll": (m) =>
    layer([
      chart(some)
        .flow(at)
        .mark(m(dot.name("pts"))),
      chart(selectAll("pts"))
        .flow(filter(() => false))
        .mark(line()),
    ]),
  "an outline around each group of a selectAll": (m) =>
    layer([
      chart(some)
        .flow(at)
        .mark(m(circle({ r: "v", fill: "k" }).name("pts"))),
      chart(selectAll("pts"))
        .flow(group({ by: "k" }))
        .mark(enclose({ padding: 4 })),
    ]),
  "an outline that avoids other marks": (m) =>
    layer([
      chart(some.slice(0, 6))
        .flow(at)
        .mark(m(circle({ r: 3 }).name("pts"))),
      chart(selectAll("pts"))
        .flow(filter((d: any) => d.t < 3))
        .mark(enclose({ padding: 4, avoiding: selectAll("pts") })),
    ]),
  "an outline around marks in polar": (m) =>
    layer([
      chart(some, { coord: Coord.polar() })
        .flow(at)
        .mark(m(circle({ r: 3 }).name("pts"))),
      chart(selectAll("pts"))
        .flow(filter((d: any) => d.k === "a"))
        .mark(enclose()),
    ]),
  "an outline around marks in groups": (m) =>
    chart(some)
      .flow(spread({ by: "k", dir: "x" }), at)
      .mark(m(rect({ w: 4, h: 6, stroke: "black", strokeWidth: 3 })))
      .layer(
        (chart() as any)
          .flow(filter((d: any) => d.t < 12))
          .mark(enclose({ padding: 2 }))
      ),
  "edges between marks found by a key": (m) =>
    layer([
      chart(some)
        .flow(at)
        .mark(m(dot.name("pts"))),
      chart([
        { a: 1, b: 2 },
        { a: 7, b: 3 },
      ])
        .flow(resolve(["a", "b"], { from: selectAll("pts"), key: "t" }))
        .mark(line({ from: "a", to: "b" })),
    ]),
  "edges between marks found by what their scatter groups by": (m) =>
    layer([
      chart(some)
        .flow(scatter({ by: "t", x: "x", y: "y" }))
        .mark(m(dot.name("pts"))),
      chart([
        { a: 1, b: 2 },
        { a: 7, b: 3 },
      ])
        .flow(resolve(["a", "b"], { from: selectAll("pts") }))
        .mark(line({ from: "a", to: "b" })),
    ]),
  "a line for each group a scatter made": (m) =>
    chart(some)
      .flow(
        scatter({ by: "k", x: "x", y: "y" }),
        scatter({ by: "yr", x: "x", y: "y" })
      )
      .mark(m(dot))
      .layer(line({ along: "k" })),
  // A row's mark read alone: in the frame of its own box, as a node of its own
  // would be, for each way a relation reads it.
  ...Object.fromEntries(
    (["start", "middle", "end", "baseline"] as const).flatMap((alignment) =>
      (["x", "y"] as const).map((dir) => [
        `a mark beside each of them, along ${dir}, aligned at its ${alignment}`,
        (m: any) => besideEach(m, dir, alignment),
      ])
    )
  ),
  "a mark beside each of them, for a size in data": (m) =>
    besideEach(m, "x", "start", rect({ w: "v", h: 5 })),
  "an arrow between two of them": (m) =>
    layer([
      chart(some)
        .flow(at)
        .mark(m(circle({ r: 5 }).name("pts"))),
      chart([{ a: 1, b: 2 }])
        .flow(resolve(["a", "b"], { from: selectAll("pts"), key: "t" }))
        .mark((([r]: any[]) => arrow({}, [r.a, r.b])) as any),
    ]),
  "a mark in the middle of each of them, in polar": (m) =>
    layer([
      chart(some, { coord: Coord.polar() })
        .flow(at)
        .mark(m(rect({ w: 6, h: 9 }).name("pts"))),
      chart(selectAll("pts"))
        .flow(group({ by: "t" }))
        .mark((([r]: any[]) =>
          layer([r.name("r"), rect({ w: 2, h: 3 }).name("c")]).relate(
            ({ r, c }: any) => [
              Constraint.align({ x: "middle", y: "start" }, [r, c]),
            ]
          )) as any),
    ]),
  "a chart over them": (m) =>
    chart(some)
      .flow(at)
      .mark(m(dot))
      .layer((chart() as any).mark(rect({ w: 1, h: 1 }))),
  "a ribbon through them": (m) =>
    chart(some)
      .flow(scatter({ x: "t", y: "y" }))
      .mark(m(rect({ w: 2, h: 5 })))
      .layer(ribbon()),
  "a legend's example": (m) =>
    chart(some, { legend: { example: { where: { k: "a" } } } } as any)
      .flow(at)
      .mark(m(circle({ r: "v", fill: "k" }))),
  "a tier with rows of its own": (m) =>
    chart(some)
      .flow(at)
      .mark(m(dot))
      .layer(chart(some.slice(0, 5)).flow(at).mark(dot)),
  "a transition between marks of two named groups": (m) =>
    layer([
      chart(some)
        .flow(group({ by: "yr" }).name("years"), at)
        .mark(m(circle({ r: "v" }))),
      chart(selectAll("years")).mark(
        time.transition({ along: "yr", at: 2000.5 }) as any
      ),
    ] as any),
  "a transition between named marks": (m) =>
    layer([
      chart(some)
        .flow(group({ by: "yr" }), at)
        .mark(m(circle({ r: "v" }).name("pts"))),
      chart(selectAll("pts"))
        .flow(group({ by: "pair" }))
        .mark(time.transition({ along: "yr", at: 2000.5 }) as any),
    ] as any),
  "a build-in of named marks, one after another": (m) =>
    layer([
      chart(some)
        .flow(at)
        .mark(m(circle({ r: "v" }).name("pts"))),
      chart(selectAll("pts"))
        .flow(
          group({ by: "t" }).transition({ enter: time.stagger({ lag: 9 }) })
        )
        .mark(time.transition({ enter: Animation.grow() }) as any),
    ] as any),
};
for (const [name, spec] of Object.entries(readers)) {
  const { rows: held } = await built(spec(same));
  check(`${name}: one node holds the marks`, held > 1, held);
  const [a, b] = [
    items(await spec(same).toDisplayList({ w: 300, h: 200, ...paused })),
    items(await spec(each).toDisplayList({ w: 300, h: 200, ...paused })),
  ];
  check(`${name}: the same picture`, a.length > 0 && sameDrawing(a, b));
}
{
  // A selection has a ref for each mark, with the mark's own row.
  const context = new LayerContext();
  const root = await resolveMarkResult(
    chart(some).flow(at).mark(dot.name("pts")) as any,
    context
  );
  const lookup = new LayerContext();
  const pts = [...breadthFirst(root)].find(
    (n) => (n as GoFishNode).rowCount > 1
  ) as GoFishNode;
  lookup.register("pts", pts);
  const refs = resolveRefData(selectAll("pts") as any, lookup);
  check(
    "a selection of one node is a ref per row, each with its row",
    refs.length === 40 && refs.every((r, i) => r.datum[0] === some[i])
  );
  await throwsAsync(
    "ref to a name many rows have",
    /matched 40 nodes; use selectAll\("pts"\)/,
    async () => resolveRefData(ref("pts"), lookup)
  );
}
{
  const token = createName("pts");
  const pts = (rows: any[]) =>
    chart(rows).flow(at).mark(dot.name(token)) as any;
  await throwsAsync(
    "ref to a token many rows have",
    /ref\(createName\("pts"\)\) is ambiguous: it matched 40 nodes/,
    () =>
      drawn(
        layer([
          pts(some),
          circle({ r: 1 }),
          arrow({}, [ref(token), ref(token)]),
        ] as any)
      )
  );
  await throwsAsync(
    ".relate() with a name many rows have",
    /"pts" is ambiguous: it matched 40 nodes|matched 40 nodes/,
    () =>
      drawn(
        layer([
          chart(some).flow(at).mark(dot.name("pts")),
          rect({ w: 4, h: 4 }).name("box"),
        ] as any).relate(({ pts, box }: any) => [
          Constraint.align({ x: "middle" }, [pts, box]),
        ])
      )
  );
  check(
    "ref to a name one row has",
    (
      await drawn(
        layer([
          pts(some.slice(0, 1)),
          circle({ r: 9, fill: "none" }),
          enclose({}, [ref(token)]),
        ] as any)
      )
    ).length > 0
  );
}

/* ----------------------- a row's datum and its key ----------------------- */
{
  // Rows 3 and 9 have no place, so the rows of the mark are not the data's.
  const placed = some.map((r, i) =>
    i === 3 || i === 9 ? { ...r, x: null } : r
  );
  const drawnRows = placed.filter((r) => r.x !== null);
  const heldBy = async (spec: any) =>
    [...breadthFirst(await resolveMarkResult(spec, new LayerContext()))].find(
      (n) => (n as GoFishNode).rowCount > 1
    ) as GoFishNode;
  const node = await heldBy(
    chart(placed as any)
      .flow(at)
      .mark(circle({ r: "v", fill: "k" }))
  );
  const datums = drawnRows.map((_, i) => node.rowDatum(i)).reverse();
  check(
    "a row's datum is a list of its row",
    node.rowCount === 38 &&
      datums.every(
        (d, i) => d.length === 1 && d[0] === drawnRows[drawnRows.length - 1 - i]
      )
  );
  check(
    "the same frozen list each time",
    datums.every(
      (d, i) => Object.isFrozen(d) && d === node.rowDatum(datums.length - 1 - i)
    )
  );
  const pairs = await heldBy(
    chart(some)
      .flow(scatter({ by: field("pair").reverse(), x: "x", y: "y" }))
      .mark(dot)
  );
  check(
    "a row of a split by a key has the rows and the key of its group",
    pairs.rowCount === 20 &&
      Array.from({ length: 20 }, (_, i) => 19 - i).every(
        (pair, row) =>
          pairs.rowKey!(row) === String(pair) &&
          pairs.rowDatum(row).length === 2 &&
          pairs.rowDatum(row)[0] === some[pair * 2]
      )
  );
  const seen: number[] = [];
  await built(
    chart(some)
      .flow(at)
      .mark(circle({ r: 2, fill: ((d: any) => (seen.push(d.t), d.k)) as any }))
  );
  check(
    "a function is called once per row, in order",
    seen.length === 40 && seen.every((t, i) => t === i),
    seen
  );
}

report();
