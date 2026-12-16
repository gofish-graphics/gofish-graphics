/**
 * Anchors (#47): `.anchors({ ... })` is short for the spread it means, the
 * anchors are reached only through their mark (`anchors()`), and `join`
 * takes a key with a different name on each side. Run via `tsx`
 * (`pnpm test:anchors`).
 */
import { GoFishNode } from "../ast/_node";
import {
  anchor,
  anchors,
  chart,
  createName,
  field,
  flow,
  fr,
  group,
  join,
  layer,
  line,
  rect,
  ref,
  ribbon,
  selectAll,
  spread,
  stack,
} from "../lib";
import type { Mark } from "../ast/types";
import { check, items, report, textsOf } from "./testHelpers";

const links = [
  { id: "a-c", source: "A", target: "C", value: 5, so: 0, to: 0 },
  { id: "a-d", source: "A", target: "D", value: 3, so: 0, to: 1 },
  { id: "b-c", source: "B", target: "C", value: 2, so: 1, to: 0 },
  { id: "b-d", source: "B", target: "D", value: 4, so: 1, to: 1 },
  { id: "d-e", source: "D", target: "E", value: 5, so: 1, to: 0 },
];
const nodes = [
  { name: "A", depth: 0, value: 8 },
  { name: "B", depth: 0, value: 6 },
  { name: "C", depth: 1, value: 7 },
  { name: "D", depth: 1, value: 7 },
  { name: "E", depth: 2, value: 5 },
];

const inOps = () =>
  [
    join(links, { on: { name: "target" } }),
    stack({ by: field("id").sort("so", "desc"), dir: "y" }),
  ] as const;
const outOps = () =>
  [
    join(links, { on: { name: "source" } }),
    stack({ by: field("id").sort("to", "desc"), dir: "y" }),
  ] as const;
const inFlow = () => flow(...inOps());
const outFlow = () => flow(...outOps());

const nodesChart = () =>
  chart(nodes).flow(
    spread({ by: "depth", dir: "x", spacing: 80 }),
    spread({ by: "name", dir: "y", spacing: 10 })
  );
const ribbons = () =>
  chart()
    .flow(anchors(), group({ by: "id" }))
    .mark(ribbon({ fill: "source", opacity: 0.5 }));

/** The sankey in the `.anchors` form. */
const sugared = (alignment?: "middle") => {
  const al = alignment === undefined ? {} : { alignment };
  return nodesChart()
    .mark(
      rect({ w: 12, h: "value" }).anchors({
        in: inFlow().anchor({ at: "x-start", size: "value", ...al }),
        out: outFlow().anchor({ at: "x-end", size: "value", ...al }),
      })
    )
    .layer(ribbons());
};

/** The same sankey with `.anchors` written out by hand: one spread per set,
 *  each wrapping the one before, each set's chart `axes: false`, and a node
 *  made a scope root. */
const written = (alignment?: "middle") => {
  const al = alignment === undefined ? {} : { alignment };
  const glyph = spread({ dir: "x", spacing: 0, ...al }, [
    spread({ dir: "x", spacing: 0, ...al }, [
      chart({ axes: false })
        .flow(...inOps())
        .mark(anchor({ size: "value" }).name(createName("in"))),
      rect({ w: 12, h: "value" }),
    ]),
    chart({ axes: false })
      .flow(...outOps())
      .mark(anchor({ size: "value" }).name(createName("out"))),
  ]);
  const scoped: Mark<any> = async (d, key, ctx) =>
    ((await glyph(d, key, ctx)) as GoFishNode).scope();
  return nodesChart().mark(scoped).layer(ribbons());
};

const geometry = async (b: { toDisplayList: (o: object) => unknown }) =>
  JSON.stringify(
    items(await b.toDisplayList({ w: 400, h: 300, axes: false }))
  ).replace(/"(id|key)":"[^"]*"/g, "");

/** The y of each point of a drawn path, in order. */
const ysOf = (d: string): number[] =>
  [...d.matchAll(/-?\d+(?:\.\d+)?,(-?\d+(?:\.\d+)?)/g)].map((m) => +m[1]);

async function main() {
  console.log("\n# .anchors({ ... }) is the spread it means");
  for (const alignment of [undefined, "middle"] as const) {
    const a = await geometry(sugared(alignment));
    const b = await geometry(written(alignment));
    check(
      `same drawing as the written-out spread (alignment ${alignment ?? "default"})`,
      a === b,
      { sugared: a.slice(0, 300), written: b.slice(0, 300) }
    );
  }
  {
    const drawn = items(
      await sugared("middle").toDisplayList({ w: 400, h: 300, axes: false })
    );
    const paths = drawn.filter((it) => it.kind === "path");
    check("one ribbon per link", paths.length === links.length, paths.length);
  }

  console.log("\n# an anchor flow draws no axes");
  {
    // One box with a port per row, the ports spread by name: a chart over
    // that spread labels each port and titles the axis "port".
    const ports = [
      { box: "m", port: "p" },
      { box: "m", port: "q" },
    ];
    const ops = () =>
      [
        join(ports, { on: "box" }),
        spread({ by: "port", dir: "y", spacing: 0 }),
      ] as const;
    const box = (sink: "anchor" | "mark") =>
      layer([
        chart([{ box: "m" }], { axes: false }).mark(
          sink === "anchor"
            ? rect({ w: 20, h: 40 }).anchors({
                in: flow(...ops()).anchor({ at: "x-start", size: fr(1) }),
              })
            : spread({ dir: "x", spacing: 0 }, [
                flow(...ops()).mark(anchor({ size: fr(1) })),
                rect({ w: 20, h: 40 }),
              ])
        ),
      ]);
    const opts = { w: 200, h: 100, axes: false, legend: false };
    const anchorTexts = textsOf(await box("anchor").toDisplayList(opts));
    check(
      "flow(...).anchor(...) draws no axis labels or titles",
      anchorTexts.length === 0,
      anchorTexts
    );
    const userTexts = textsOf(await box("mark").toDisplayList(opts));
    check(
      "a user-written flow(...).mark(...) keeps its axes",
      userTexts.includes("p") && userTexts.includes("q"),
      userTexts
    );
  }

  console.log("\n# at: y-start is the bottom, y-end the top");
  {
    const box = rect({ w: 20, h: 20 }).anchors({
      top: flow().anchor({ at: "y-end" }),
      bottom: flow().anchor({ at: "y-start" }),
    });
    const dl = await chart([{ k: 1 }])
      .mark(box)
      .layer(
        chart()
          .flow(anchors())
          .mark(line({ stroke: "black" }))
      )
      .toDisplayList({ w: 100, h: 100, axes: false });
    const drawn = items(dl);
    const rectItem = drawn.find((it) => it.kind === "rect");
    const path = drawn.find((it) => it.kind === "path");
    const ys = ysOf(path?.d ?? "");
    check(
      "the line runs from the top anchor down to the bottom one",
      ys.length >= 2 && ys[0] < ys[ys.length - 1],
      { ys, rect: rectItem }
    );
    check(
      "the anchors sit on the rect's top and bottom edges",
      rectItem !== undefined &&
        Math.abs(ys[0] - rectItem.y!) < 1e-6 &&
        Math.abs(ys[ys.length - 1] - (rectItem.y! + rectItem.h!)) < 1e-6,
      { ys, rect: rectItem }
    );
  }

  console.log("\n# anchors are reached only through their mark");
  {
    // Two sankeys in one layer: each ribbon tier reads its own nodes.
    const dl = await layer([
      sugared("middle"),
      sugared("middle"),
    ]).toDisplayList({ w: 400, h: 300, axes: false });
    const paths = items(dl).filter((it) => it.kind === "path");
    check(
      "two sankeys in one layer draw a ribbon per link each",
      paths.length === 2 * links.length,
      paths.length
    );
  }
  {
    let error: unknown;
    try {
      await layer([
        sugared("middle"),
        chart(selectAll("in")).mark(ribbon({})),
      ]).toDisplayList({ w: 400, h: 300, axes: false });
    } catch (e) {
      error = e;
    }
    check(
      'selectAll("in") from outside finds no anchors',
      error instanceof Error && /"in"/.test(error.message),
      String(error)
    );
  }
  {
    // anchors("out") is one set; a name no mark has is an error.
    let got: any[] = [];
    await nodesChart()
      .mark(
        rect({ w: 12, h: "value" }).anchors({
          in: inFlow().anchor({ at: "x-start", size: "value" }),
          out: outFlow().anchor({ at: "x-end", size: "value" }),
        })
      )
      .layer(
        chart()
          .flow(anchors("out"))
          .mark(((rows: any[]) => {
            got = rows;
            return rect({ w: 1, h: 1 })(rows as any);
          }) as any)
      )
      .toDisplayList({ w: 400, h: 300, axes: false });
    check(
      'anchors("out") gives the out set only, one anchor per link',
      got.length === links.length &&
        got.every((r) => r.datum?.[0]?.name === r.datum?.[0]?.source),
      got.map((r) => r.datum)
    );
    let error: unknown;
    try {
      await nodesChart()
        .mark(
          rect({ w: 12, h: "value" }).anchors({
            out: outFlow().anchor({ at: "x-end", size: "value" }),
          })
        )
        .layer(chart().flow(anchors("ot")).mark(ribbon({})))
        .toDisplayList({ w: 400, h: 300, axes: false });
    } catch (e) {
      error = e;
    }
    check(
      'anchors("ot") names no set: an error listing the sets',
      error instanceof Error && /"out"/.test(error.message),
      String(error)
    );
  }
  {
    // The path ref(token).name reaches the one anchor of a set.
    const a = createName("A");
    const b = createName("B");
    const box = (name: typeof a, set: "in" | "out") =>
      chart([{ k: 1 }]).mark(
        rect({ w: 10, h: 10 })
          .anchors({
            [set]: flow().anchor({ at: set === "in" ? "x-start" : "x-end" }),
          })
          .name(name)
      );
    const dl = await layer([
      spread({ dir: "x", spacing: 50 }, [box(a, "out"), box(b, "in")]),
      line({ stroke: "black" }, [ref(a).out, ref(b).in]),
    ]).toDisplayList({ w: 200, h: 100, axes: false });
    const drawn = items(dl);
    const rects = drawn.filter((it) => it.kind === "rect");
    const path = drawn.find((it) => it.kind === "path");
    const xs = [...(path?.d ?? "").matchAll(/(-?\d+(?:\.\d+)?),-?\d/g)].map(
      (m) => +m[1]
    );
    check(
      "ref(token).out and ref(token).in end on the boxes' facing edges",
      rects.length === 2 &&
        Math.abs(xs[0] - (rects[0].x! + rects[0].w!)) < 1e-6 &&
        Math.abs(xs[xs.length - 1] - rects[1].x!) < 1e-6,
      { xs, rects }
    );
  }

  console.log("\n# join on a key with a different name on each side");
  {
    const capture = async (on: any) => {
      let got: any[] = [];
      const op = join(links, { on });
      const mark = await op(((rows: any[]) => {
        got = rows;
        return rect({ w: 1, h: 1 })(rows as any);
      }) as any);
      await (mark as any)([{ name: "A" }, { name: "D" }]);
      return got;
    };
    const bySource = await capture({ name: "source" });
    check(
      'on: { name: "source" } pulls in the links whose source is the name',
      JSON.stringify(bySource.map((r) => r.id)) ===
        JSON.stringify(["a-c", "a-d", "d-e"]),
      bySource
    );
    const shared = await capture("source");
    check(
      'on: "source" still matches one shared field (none here: the rows have no source)',
      shared.length === 0,
      shared
    );
    let error: unknown;
    try {
      join(links, { on: { name: "source", id: "id" } });
    } catch (e) {
      error = e;
    }
    check(
      "on with two pairs is an error",
      error instanceof Error &&
        /one \{ left: "right" \} pair/.test(error.message),
      String(error)
    );
  }

  report();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
