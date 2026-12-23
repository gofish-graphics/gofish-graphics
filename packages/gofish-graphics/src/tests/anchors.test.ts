/**
 * Anchors (#47): `.anchors({ ... })` lays each set out in the space of the
 * mark's edge (`attach`), the anchors are reached only through their mark
 * (`selectAll("nodes").out`), `join` takes a key with a different name on each side, and
 * all of it crosses the wire. Run via `tsx` (`pnpm test:anchors`).
 */
import { Frontend } from "gofish-ir";
import { energyLinks, energyNodes } from "../data/energySankey";
import {
  anchor,
  attach,
  blank,
  chart,
  circle,
  createMark,
  createName,
  field,
  firstFit,
  flow,
  fr,
  group,
  join,
  layer,
  line,
  pack,
  percent,
  rect,
  ref,
  resolve,
  ribbon,
  selectAll,
  Serialize,
  spread,
  stack,
} from "../lib";
import { check, items, pointsOf, report, textsOf } from "./testHelpers";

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
const ribbons = (fill = "source") =>
  chart([selectAll("nodes").out, selectAll("nodes").in])
    .flow(group({ by: "id" }))
    .mark(ribbon({ fill, opacity: 0.5 }));

type Alignment = "start" | "middle" | "end";

/** The sankey's nodes in the `.anchors` form, and the sankey. */
const sugaredNodes = (alignment?: Alignment) => {
  const al = alignment === undefined ? {} : { alignment };
  return nodesChart().mark(
    rect({ w: 12, h: "value" })
      .anchors({
        in: inFlow().anchor({ at: "x-start", size: "value", ...al }),
        out: outFlow().anchor({ at: "x-end", size: "value", ...al }),
      })
      .name("nodes")
  );
};
const sugared = (alignment?: Alignment, fill?: string) =>
  sugaredNodes(alignment).layer(ribbons(fill));

/** The same nodes with `.anchors` written out: one `attach` per set, each
 *  wrapping the one before, each set's chart `axes: false`. All of it is
 *  public. `.anchors` also seals the whole, which keeps the sets' names
 *  private and draws nothing different. Unsealed, the sets are selected by
 *  their own tokens. */
const inName = createName("in");
const outName = createName("out");
const writtenNodes = (alignment?: Alignment) => {
  const al = alignment === undefined ? {} : { alignment };
  const glyph = attach({ at: "x-end", ...al }, [
    attach({ at: "x-start", ...al }, [
      rect({ w: 12, h: "value" }),
      chart({ axes: false })
        .flow(...inOps())
        .mark(blank({ h: "value" }).name(inName)),
    ]),
    chart({ axes: false })
      .flow(...outOps())
      .mark(blank({ h: "value" }).name(outName)),
  ]);
  return nodesChart().mark(glyph.name("nodes"));
};
const written = (alignment?: Alignment) =>
  writtenNodes(alignment).layer(
    chart([selectAll(outName), selectAll(inName)])
      .flow(group({ by: "id" }))
      .mark(ribbon({ fill: "gray", opacity: 0.5 }))
  );

/** `b` sent over the wire and read back. */
const overTheWire = async (b: any) =>
  Serialize.buildIR(
    Serialize.readIR(JSON.stringify(await Serialize.toJSON(b)))
  );

/** Every drawn rect with an area, as `[x, y, w, h]`: the nodes, not the
 *  anchors, which have no width across their edge. */
const rectsOf = (dl: unknown) =>
  items(dl)
    .filter((it) => it.kind === "rect" && it.w! > 0 && it.h! > 0)
    .map((it) => [it.x!, it.y!, it.w!, it.h!]);

const near = (a: number, b: number) => Math.abs(a - b) < 1e-6;

const geometry = async (b: { toDisplayList: (o: object) => unknown }) =>
  JSON.stringify(
    items(await b.toDisplayList({ w: 400, h: 300, axes: false }))
  ).replace(/"(id|key)":"[^"]*"/g, "");

/** What `chain` throws when it is drawn, or "". */
const errorIn = async (chain: any): Promise<string> => {
  try {
    await chain.toDisplayList({ w: 400, h: 300, axes: false });
  } catch (e) {
    return String(e);
  }
  return "";
};

/** A chart over `data` beside the sankey's nodes, and the refs it is given. */
const overNodes = (data: any, onRows: (rows: any[]) => void = () => {}) =>
  sugaredNodes().layer(
    chart(data).mark(((rows: any[]) => {
      onRows(rows);
      return rect({ w: 1, h: 1 })(rows as any);
    }) as any)
  );
const selected = async (data: any): Promise<any[]> => {
  let got: any[] = [];
  await overNodes(data, (rows) => (got = rows)).toDisplayList({
    w: 400,
    h: 300,
    axes: false,
  });
  return got;
};
const errorOf = (data: any) => errorIn(overNodes(data));
const fails = async (data: any, message: RegExp) =>
  message.test(await errorOf(data));

async function main() {
  console.log("\n# .anchors({ ... }) is the attach it means");
  for (const alignment of [undefined, "start", "middle", "end"] as const) {
    // The two list their ribbons in different orders, so one color for all.
    const sorted = async (b: any) =>
      (await geometry(b))
        .slice(1, -1)
        .concat(",")
        .split('{"kind"')
        .sort()
        .join("");
    const a = await sorted(sugared(alignment, "gray"));
    const b = await sorted(written(alignment));
    check(
      `same drawing as the written-out attach (alignment ${alignment ?? "default"})`,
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

  console.log("\n# the anchors change neither the mark's box nor the scale");
  {
    const energyChart = (withAnchors: boolean) => {
      const node = rect({ w: 12, h: "value" });
      return chart(energyNodes)
        .flow(
          spread({ by: "depth", dir: "x", spacing: 60 }),
          spread({ by: "name", dir: "y", spacing: 10 })
        )
        .mark(
          withAnchors
            ? node.anchors({
                in: flow(
                  join(energyLinks, { on: { name: "target" } }),
                  stack({ by: "id", dir: "y" })
                ).anchor({ at: "x-start", size: "value" }),
                out: flow(
                  join(energyLinks, { on: { name: "source" } }),
                  stack({ by: "id", dir: "y" })
                ).anchor({ at: "x-end", size: "value" }),
              })
            : node
        );
    };
    const opts = { w: 1240, h: 600, axes: false, legend: false };
    const plain = rectsOf(await energyChart(false).toDisplayList(opts));
    const anchored = rectsOf(await energyChart(true).toDisplayList(opts));
    check(
      "energy: every node's box is the same with and without anchors",
      plain.length === anchored.length &&
        plain.every((r, i) => r.every((v, j) => near(v, anchored[i][j]))),
      { plain: plain.slice(0, 4), anchored: anchored.slice(0, 4) }
    );
    // One scale: sorted heights over sorted values is one ratio.
    const hs = anchored.map((r) => r[3]).sort((a, b) => a - b);
    const vs = energyNodes.map((n) => n.value).sort((a, b) => a - b);
    const ratios = hs.map((h, i) => h / vs[i]).filter((_, i) => vs[i] > 1);
    check(
      "energy, default alignment: one pixel-per-unit across every column",
      Math.max(...ratios) - Math.min(...ratios) < 1e-6,
      ratios
    );
  }

  console.log("\n# alignment places the slack");
  {
    // N sends out 3 + 4 of its 10: three units of slack.
    const outLinks = [
      { id: "n-p", source: "N", value: 3 },
      { id: "n-q", source: "N", value: 4 },
    ];
    const centersOf = async (alignment?: Alignment) => {
      const dl = await chart([{ name: "N", value: 10 }])
        .mark(
          rect({ w: 12, h: "value" })
            .anchors({
              out: flow(
                join(outLinks, { on: { name: "source" } }),
                stack({ by: "id", dir: "y" })
              ).anchor({
                at: "x-end",
                size: "value",
                ...(alignment === undefined ? {} : { alignment }),
              }),
            })
            .name("nodes")
        )
        .layer(chart(selectAll("nodes").out).mark(line({ stroke: "black" })))
        .toDisplayList({ w: 100, h: 200, axes: false });
      const drawn = items(dl);
      const box = drawn.find((it) => it.kind === "rect")!;
      const pts = pointsOf(drawn.find((it) => it.kind === "path")?.d ?? "");
      const unit = box.h! / 10;
      // Each anchor's center, in units up from the box's bottom.
      return {
        ups: pts
          .map(([, y]) => (box.y! + box.h! - y) / unit)
          .sort((a, b) => a - b),
        onEdge: pts.every(([x]) => near(x, box.x! + box.w!)),
      };
    };
    const expect = { start: 0, middle: 1.5, end: 3 };
    for (const alignment of [undefined, "start", "middle", "end"] as const) {
      const got = await centersOf(alignment);
      const shift = expect[alignment ?? "middle"];
      check(
        `alignment ${alignment ?? "default"}: the slack is ${
          shift === 0 ? "after" : shift === 3 ? "before" : "around"
        } the anchors`,
        got.onEdge &&
          got.ups.length === 2 &&
          near(got.ups[0], shift + 1.5) &&
          near(got.ups[1], shift + 5),
        got
      );
    }
  }

  console.log("\n# fr anchors divide the mark's edge");
  {
    const ports = ["a", "b", "c"].map((port) => ({ box: "m", port }));
    const dl = await chart([{ box: "m" }])
      .mark(
        rect({ w: 40, h: 90 })
          .anchors({
            in: flow(
              join(ports, { on: "box" }),
              spread({ by: "port", dir: "y", spacing: 0 })
            ).anchor({ at: "x-start", size: fr(1) }),
          })
          .name("box")
      )
      .layer(chart(selectAll("box").in).mark(line({ stroke: "black" })))
      .toDisplayList({ w: 300, h: 300, axes: false });
    const drawn = items(dl);
    const box = drawn.find((it) => it.kind === "rect")!;
    const pts = pointsOf(drawn.find((it) => it.kind === "path")?.d ?? "");
    const ys = pts.map(([, y]) => y - box.y!).sort((a, b) => a - b);
    check(
      "three fr(1) ports sit at the centers of the edge's thirds",
      box.h === 90 &&
        pts.every(([x]) => near(x, box.x!)) &&
        ys.length === 3 &&
        near(ys[0], 15) &&
        near(ys[1], 45) &&
        near(ys[2], 75),
      { box, pts }
    );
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
                flow(...ops()).mark(blank({ h: fr(1) })),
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
    const box = createName("box");
    // A data height: y is a quantity axis, so it counts up (axisDirection.ts).
    const dl = await layer([
      chart([{ k: 1, v: 20 }]).mark(
        rect({ w: 20, h: "v" })
          .anchors({
            top: anchor({ at: "y-end" }),
            bottom: anchor({ at: "y-start" }),
          })
          .name(box)
      ),
      line({ stroke: "black" }, [ref(box).top, ref(box).bottom]),
    ]).toDisplayList({ w: 100, h: 100, axes: false });
    const drawn = items(dl);
    const r = drawn.find((it) => it.kind === "rect" && it.w! > 0)!;
    const ys = pointsOf(drawn.find((it) => it.kind === "path")?.d ?? "").map(
      ([, y]) => y
    );
    check(
      "on a quantity y, y-end is the rect's top edge and y-start its bottom",
      ys.length >= 2 &&
        near(ys[0], r.y!) &&
        near(ys[ys.length - 1], r.y! + r.h!),
      { ys, rect: r }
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
    // One set is a path of one step, and keeps every match.
    const got = await selected(selectAll("nodes").out);
    check(
      'selectAll("nodes").out is the out set of every node, one anchor per link',
      got.length === links.length &&
        got.every((r) => r.datum?.[0]?.name === r.datum?.[0]?.source),
      got.map((r) => r.datum)
    );
    const same = await selected(selectAll("nodes").path("out"));
    check(
      '.path("out") is the same',
      JSON.stringify(same.map((r) => r.datum)) ===
        JSON.stringify(got.map((r) => r.datum)),
      same.length
    );
    // A and B take in no link, and C and E send none out: neither is an
    // error while some node has the set.
    const both = await selected([
      selectAll("nodes").out,
      selectAll("nodes").in,
    ]);
    check(
      "a list of selections is each one's nodes, one after another",
      both.length === 2 * links.length &&
        both.every((r, i) => {
          const { name, source, target } = r.datum[0];
          return name === (i < links.length ? source : target);
        }),
      both.map((r) => r.datum)
    );
    check(
      "a name no node has is an error that lists the names there are",
      await fails(
        selectAll("nodes").ot,
        /"ot" not found under "nodes".*out, in/
      ),
      await errorOf(selectAll("nodes").ot)
    );
    check(
      "a list of a selection and a row is an error",
      await fails([selectAll("nodes").out, { id: 1 }], /item 1/),
      await errorOf([selectAll("nodes").out, { id: 1 }])
    );
  }
  {
    // A path is about names, not anchors: a component's named parts, a step
    // into a component inside it, and a child by position.
    const leaf = createMark((opts: { k: number }) =>
      layer([
        rect({ w: opts.k, h: 5 }).name(createName("tip")),
        rect({ w: 2, h: 2 }).name(createName("stem")),
      ])
    );
    const plant = createMark((opts: { k: number }) =>
      layer([
        rect({ w: 30, h: 30 }).name(createName("pot")),
        leaf({ k: opts.k }).name(createName("leaf")),
        leaf({ k: opts.k + 1 }).name(createName("leaf")),
      ])
    );
    const picked = async (data: any) => {
      let got: any[] = [];
      await layer([
        chart([{ k: 3 }, { k: 6 }])
          .flow(spread({ by: "k", dir: "x", spacing: 10 }))
          .mark(plant({ k: 8 }).name("plants")),
        chart(data).mark(((rows: any[]) => {
          got = rows;
          return rect({ w: 1, h: 1 })(rows as any);
        }) as any),
      ]).toDisplayList({ w: 300, h: 100, axes: false });
      return got.map((r) => r.targetNode);
    };
    const pots = await picked(selectAll("plants").pot);
    check(
      "a path reaches any scoped name, not only an anchor",
      pots.length === 2 && pots.every((n) => n._name.__tag === "pot"),
      pots.length
    );
    const tips = await picked(selectAll("plants").leaf.tip);
    check(
      "a path of two steps: every leaf of every plant, every tip in it",
      tips.length === 4 && tips.every((n) => n._name.__tag === "tip"),
      tips.length
    );
    const second = await picked(selectAll("plants")[1].tip);
    check(
      "a number is the child at that position",
      second.length === 2 && second.every((n) => n._name.__tag === "tip"),
      second.length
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
            [set]: anchor({ at: set === "in" ? "x-start" : "x-end" }),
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

  {
    const bare = nodesChart().mark(rect({ w: 12, h: "value" }).name("nodes"));
    const message = await errorIn(bare.layer(ribbons()));
    check(
      "a path into marks with no names inside them is an error",
      /"out" not found under "nodes"\. Available: none/.test(message),
      message
    );
  }

  console.log("\n# the edge is a side of the mark's box, on its scale");
  {
    // The ends of a single part of 4, on a mark of 10, as heights on screen.
    const parts = [
      { id: "p", source: "N", value: 3 },
      { id: "q", source: "N", value: 4 },
    ];
    const spans = async (base: any) => {
      const drawn = items(
        await chart([{ name: "N", value: 10 }])
          .mark(
            base
              .anchors({
                out: flow(
                  join(parts, { on: { name: "source" } }),
                  stack({ by: "id", dir: "y" })
                ).anchor({ at: "x-end", size: "value", alignment: "start" }),
              })
              .name("nodes")
          )
          .layer(chart(selectAll("nodes").out).mark(line({ stroke: "black" })))
          .toDisplayList({ w: 100, h: 200, axes: false })
      );
      return pointsOf(drawn.find((it) => it.kind === "path")?.d ?? "");
    };
    const at = (pts: [number, number][], want: [number, number][]) =>
      pts.length === want.length &&
      pts.every(([x, y], i) => near(x, want[i][0]) && near(y, want[i][1]));
    // 20 pixels a unit, up from 200: centers at 1.5 and 5 units.
    const square = await spans(rect({ w: 12, h: "value" }));
    check(
      "a rect with a data height: its scale",
      at(square, [
        [12, 170],
        [12, 100],
      ]),
      square
    );
    const rounded = await spans(rect({ w: 12, h: "value", rx: 6, ry: 6 }));
    check(
      "a rounded rect has the same edge",
      JSON.stringify(rounded) === JSON.stringify(square),
      rounded
    );
    // 80 pixels for 3 + 4: each part its share, centers at 3/14 and 5/7.
    const round = await spans(circle({ r: 40 }));
    const ys = round.map(([, y]) => y).sort((a, b) => b - a);
    check(
      "a circle sized in pixels: its box's side, shared in proportion",
      round.every(([x]) => near(x, 80)) &&
        ys.length === 2 &&
        near(ys[0] - ys[1], 40),
      round
    );
    // A pixel mark beside a bar of 20 over 200 pixels: 10 pixels a unit.
    const beside = items(
      await spread({ dir: "x", spacing: 10 }, [
        attach({ at: "x-end" }, [
          rect({ w: 12, h: 100 }),
          chart(parts, { axes: false })
            .flow(stack({ by: "id", dir: "y" }))
            .mark(rect({ w: 5, h: "value" })),
        ]),
        chart([{ value: 20 }], { axes: false }).mark(
          rect({ w: 12, h: "value" })
        ),
      ]).toDisplayList({ w: 200, h: 200, axes: false })
    )
      .filter((it) => it.kind === "rect" && it.w === 5)
      .map((it) => it.h!);
    check(
      "a rect sized in pixels beside data bars: the bars' scale",
      beside.length === 2 && near(beside[0], 30) && near(beside[1], 40),
      beside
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

  {
    const table = [{ id: "a", v: 1 }];
    const joined = chart([{ id: "a" }])
      .flow(join(table, { on: "id" }), spread({ by: "v", dir: "x" }))
      .mark(rect({ w: 10, h: 10 }));
    const count = async () =>
      rectsOf(await joined.toDisplayList({ w: 100, h: 100, axes: false }))
        .length;
    const before = await count();
    table.push({ id: "a", v: 2 });
    check(
      "rows added to the table are in the next render",
      before === 1 && (await count()) === 2,
      [before, await count()]
    );
  }

  console.log("\n# it crosses the wire");
  {
    const ir = await Serialize.toJSON(sugaredNodes("middle"));
    const written_ = await Serialize.toJSON(writtenNodes("middle"));
    const strip = (x: unknown) =>
      JSON.stringify(x)
        .replace(/"__gofish_token":"[^"]*"/g, "")
        .replace(/,"__scope":true/g, "");
    check(
      ".anchors writes the IR of its written-out form, sealed",
      strip(ir) === strip(written_) &&
        JSON.stringify(ir).includes('"__scope":true'),
      {
        sugared: strip(ir).slice(0, 400),
        written: strip(written_).slice(0, 400),
      }
    );
    const whole = await Serialize.toJSON(sugared("middle"));
    check(
      "the IR validates",
      Frontend.validate(whole).valid,
      Frontend.validate(whole).errors
    );
    const all = { type: "select", layer: "nodes", mode: "all" };
    check(
      "a list of selections is a list of select references with their paths",
      JSON.stringify((whole as any).root.tiers[1].data) ===
        JSON.stringify([
          { type: "select", layer: "nodes", path: ["out"], mode: "all" },
          { type: "select", layer: "nodes", path: ["in"], mode: "all" },
        ]),
      (whole as any).root.tiers[1].data
    );
    // A token crosses as one sentinel, on the mark and on its selection, and
    // names the same marks when the document is read back.
    const bars = createName("bars");
    const byToken = () =>
      nodesChart()
        .mark(rect({ w: 12, h: "value" }).name(bars))
        .layer(chart(selectAll(bars)).mark(line({ stroke: "black" })));
    const tokenIR = await Serialize.toJSON(byToken());
    const back = await overTheWire(byToken());
    check(
      "a selectAll by a createName token round trips",
      Frontend.validate(tokenIR).valid &&
        (tokenIR as any).root.tiers[1].data.layer.__tag === "bars" &&
        (await geometry(back)) === (await geometry(byToken())),
      (tokenIR as any).root.tiers[1].data
    );
    const [first, tier] = (whole as any).root.tiers;
    const withData = (data: unknown) =>
      Frontend.validate({
        ...whole,
        root: { ...(whole as any).root, tiers: [first, { ...tier, data }] },
      }).valid;
    check(
      "a path needs mode all, and holds names and positions",
      withData({ ...all, path: ["a", 0] }) &&
        !withData({ ...all, mode: "one", path: ["a"] }) &&
        !withData({ ...all, path: [0.5] }) &&
        !withData({ ...all, path: "a" }) &&
        !withData([all, { ...all, mode: "one" }]) &&
        !withData([]),
      ""
    );
    for (const alignment of [undefined, "middle", "end"] as const) {
      const a = await geometry(sugared(alignment));
      const b = await geometry(await overTheWire(sugared(alignment)));
      check(
        `read back, it draws the same (alignment ${alignment ?? "default"})`,
        a === b,
        { here: a.slice(0, 300), back: b.slice(0, 300) }
      );
    }
    const resolved = () =>
      nodesChart()
        .mark(
          rect({ w: 12, h: "value" })
            .anchors({
              in: inFlow().anchor({ at: "x-start", size: "value" }),
              out: outFlow().anchor({ at: "x-end", size: "value" }),
            })
            .name("nodes")
        )
        .layer(
          chart(links.map((l) => ({ start: l.id, end: l.id })))
            .flow(
              resolve(["start"], { from: selectAll("nodes").out, key: "id" }),
              resolve(["end"], { from: selectAll("nodes").in, key: "id" })
            )
            .mark(line({ from: "start", to: "end", stroke: "black" }))
        );
    const paths = async (b: any) =>
      JSON.stringify(
        items(await b.toDisplayList({ w: 400, h: 300, axes: false }))
          .filter((it) => it.kind === "path")
          .map((it) => it.d)
      );
    const a = await paths(resolved());
    const b = await paths(await overTheWire(resolved()));
    check(
      "a path in resolve({ from }) reads back the same",
      a === b && JSON.parse(a).length === links.length,
      { here: a.slice(0, 300), back: b.slice(0, 300) }
    );
  }

  console.log("\n# what is attached changes nothing about the mark");
  {
    const size = { w: 200, h: 200, axes: false } as const;
    const two = [
      { name: "A", value: 8 },
      { name: "B", value: 6 },
    ];
    const parts = two.flatMap(({ name, value }) =>
      [1, 2].map((id) => ({ name, id, value }))
    );
    const point = () => anchor({ at: "x-end" });
    const data = () =>
      flow(join(parts, { on: "name" }), stack({ by: "id", dir: "y" })).anchor({
        at: "x-end",
        size: "value",
      });
    const column = (mark: any) =>
      chart(two)
        .flow(spread({ by: "name", dir: "y", spacing: 10 }))
        .mark(mark);
    const rects = async (b: any) =>
      JSON.stringify(rectsOf(await b.toDisplayList(size)));

    const free = () => rect({ w: 12 });
    check(
      "a mark that fills its room fills it with data-sized anchors on it",
      (await rects(column(free()))) ===
        (await rects(column(free().anchors({ o: data() })))),
      await rects(column(free().anchors({ o: data() })))
    );

    const circles = async (anchored: boolean) =>
      items(
        await (
          pack(
            {},
            [0, 1, 2].map(() => {
              const c = circle({ r: 20 });
              return anchored ? c.anchors({ o: point() }) : c;
            })
          ) as any
        ).toDisplayList(size)
      )
        .filter((it) => it.kind === "ellipse")
        .map((it: any) => [it.cx, it.cy]);
    check(
      "a circle packs by its circle, not its box",
      JSON.stringify(await circles(true)) ===
        JSON.stringify(await circles(false)) &&
        (await circles(true)).length === 3,
      { anchored: await circles(true), plain: await circles(false) }
    );

    const ends = (sink: () => any) =>
      column(
        rect({ w: 12, h: "value" }).anchors({ o: sink() }).name("bars")
      ).layer(chart(selectAll("bars").o).mark(line({ stroke: "black" })));
    check(
      "anchor(...) is flow().anchor(...)",
      (await geometry(ends(() => anchor({ at: "x-end", size: 10 })))) ===
        (await geometry(ends(() => flow().anchor({ at: "x-end", size: 10 })))),
      ""
    );

    let message = "";
    try {
      await (
        attach({ at: "x-end" }, [
          rect({ w: 12, h: 100 }),
          rect({ w: 5, h: percent(50) }),
        ]) as any
      ).toDisplayList(size);
    } catch (e) {
      message = (e as Error).message;
    }
    check(
      "a percent of the edge is an error that names the edge",
      message.includes("the edge it is attached to"),
      message
    );

    const moved = items(
      await column(
        rect({ w: 12, h: "value" })
          .anchors({ o: point() })
          .translate({ x: 20 })
          .name("bars")
      )
        .layer(chart(selectAll("bars").o).mark(line({ stroke: "black" })))
        .toDisplayList(size)
    );
    const bar0 = moved.find((it) => it.kind === "rect" && it.w! > 0)!;
    const joined = moved.filter((it) => it.kind === "path");
    check(
      "a path finds the anchors of a translated mark, on its edge",
      joined.length === 1 &&
        pointsOf(joined[0].d!).every(([x]) => near(x, bar0.x! + bar0.w!)),
      joined.map((it) => it.d)
    );

    // Each bar sums two rows, so only a channel of the mark can say `value`.
    const titles = async (mark: any) =>
      JSON.stringify(
        items(
          await chart(parts)
            .flow(spread({ by: "name", dir: "y" }))
            .mark(mark)
            .toDisplayList(size)
        )
      ).match(/value: \d+/g);
    const bar = () => rect({ w: "value", h: 6 }) as any;
    const plain = JSON.stringify(await titles(bar().tooltip(["value"])));
    const tip: [string, (m: any) => any] = [
      "tooltip",
      (m) => m.tooltip(["value"]),
    ];
    const chains: [string, (m: any) => any][][] = [
      [tip],
      [["label", (m) => m.label("name")], tip],
      [["name", (m) => m.name("bars")], tip],
      [tip, ["name", (m) => m.name("bars")]],
      [
        ["translate", (m) => m.translate({ x: 5 })],
        ["zOrder", (m) => m.zOrder(1)],
        tip,
      ],
    ];
    for (const chain of chains) {
      const mark = () =>
        chain.reduce((m, [, f]) => f(m), bar().anchors({ o: point() }));
      const way = chain.map(([n]) => `.${n}()`).join("");
      const here = JSON.stringify(await titles(mark()));
      const back = JSON.stringify(
        JSON.stringify(
          items(
            await (
              await overTheWire(
                chart(parts)
                  .flow(spread({ by: "name", dir: "y" }))
                  .mark(mark())
              )
            ).toDisplayList(size)
          )
        ).match(/value: \d+/g)
      );
      check(
        `.anchors()${way} is the mark's tooltip, here and read back`,
        plain.includes("value: ") && here === plain && back === plain,
        { plain, here, back }
      );
    }

    let nested = "";
    try {
      await column(
        attach({ at: "x-end" }, [
          rect({ w: 12, h: 40 }),
          layer([rect({ w: 5, h: percent(50) }), rect({ w: 5 })]),
        ])
      ).toDisplayList(size);
    } catch (e) {
      nested = (e as Error).message;
    }
    check(
      "so is a percent nested in what is attached",
      nested.includes("the edge it is attached to"),
      nested
    );
    let slotted = "";
    try {
      await column(
        attach({ at: "x-end" }, [
          rect({ w: 12, h: "value" }),
          spread({ dir: "y" }, [
            layer([rect({ w: 5, h: percent(50) }), rect({ w: 5 })]),
            rect({ w: 5 }),
          ]),
        ])
      ).toDisplayList(size);
    } catch (e) {
      slotted = (e as Error).message;
    }
    check(
      "and one in a slot of a spread on the edge",
      slotted.includes("the edge it is attached to"),
      slotted
    );

    // A label on an anchored or moved mark reads that mark's fill and default
    // placement, so its color and its x are the bare mark's.
    const label = async (b: any) =>
      JSON.stringify(
        items(await b.toDisplayList(size))
          .filter((it: any) => it.kind === "text")
          .map((it: any) => [it.x, it.text, it.style?.fill])
      );
    const inked: [string, () => any, object][] = [
      [
        "a dark bar",
        () => rect({ w: 40, h: "value", fill: "#222" }),
        { placement: "center" },
      ],
      ["a circle", () => circle({ r: 20 }), {}],
    ];
    for (const [what, mark, options] of inked) {
      const bare = await label(column(mark().label("name", options)));
      for (const [way, f] of [
        [".anchors", (m: any) => m.anchors({ o: point() })],
        [".translate", (m: any) => m.translate({ y: 0 })],
      ] as const) {
        const after = await label(column(f(mark()).label("name", options)));
        check(`${what} with ${way} is labeled as without it`, after === bare, {
          bare,
          after,
        });
      }
    }

    let cutError = "";
    try {
      (rect({ w: 40, h: 20 }) as any)
        .cut({ dir: "x", size: "value" })
        .anchors({ o: point() });
    } catch (e) {
      cutError = (e as Error).message;
    }
    check(
      "a cut mark takes no anchors yet, and says so",
      cutError.includes(".cut("),
      cutError
    );

    const labeled = column(
      rect({ w: 12, h: "value" }).anchors({ o: point() }).label("name")
    );
    const back = await overTheWire(labeled);
    check(
      ".label() after .anchors() crosses the wire",
      (await geometry(labeled)) === (await geometry(back)) &&
        textsOf((await back.toDisplayList(size)) as any).join() === "A,B",
      textsOf((await back.toDisplayList(size)) as any)
    );

    const one = () =>
      column(
        rect({ w: 12, h: "value" })
          .anchors({
            a: point(),
            b: anchor({ at: "x-start" }),
          })
          .name("bars")
      ).layer(chart(selectAll("bars").b).mark(line({ stroke: "black" })));
    check(
      'selectAll("bars").b reads back as that set',
      (await geometry(one())) === (await geometry(await overTheWire(one()))),
      await geometry(await overTheWire(one()))
    );
  }

  console.log("\n# anchors and firstFit");
  {
    // The nodes at two widths, each with its anchors. Three columns of the
    // wide ones pass the 400 px of `geometry`'s canvas.
    const node = (w: number) =>
      rect({ w, h: "value" })
        .anchors({
          in: inFlow().anchor({ at: "x-start", size: "value" }),
          out: outFlow().anchor({ at: "x-end", size: "value" }),
        })
        .name("nodes");
    const sankey = (mark: any) => nodesChart().mark(mark).layer(ribbons());
    const wide = await geometry(sankey(node(200)));
    const narrow = await geometry(sankey(node(12)));
    const smaller = await geometry(sankey(node(20)));
    check("the widths draw differently", wide !== narrow && narrow !== smaller);
    const second = sankey(firstFit([node(200), node(12)]));
    check(
      "a second alternative with anchors is drawn as it is alone, ribbons too",
      (await geometry(second)) === narrow
    );
    check(
      "a first alternative with anchors that fits is drawn as it is alone",
      (await geometry(sankey(firstFit([node(20), node(12)])))) === smaller
    );
    check(
      "and so when read back from the wire",
      (await geometry(await overTheWire(second))) === narrow
    );

    // A choice as the mark of an attach, and one in what is attached. What
    // is attached is outside the attach's box, which is the mark's, so the
    // check does not see it pass the canvas: the first dot is kept.
    const box = (w: number) => rect({ w, h: 40, fill: "gray" });
    const dot = (r: number) => circle({ r, fill: "red" });
    const pair = (mark: any, content: any) =>
      layer([attach({ at: "y-end" }, [mark, content])]);
    const picked = pair(
      firstFit([box(900), box(60)]),
      firstFit([dot(5), dot(3)])
    );
    const alone = await geometry(pair(box(60), dot(5)));
    check(
      "a choice in each child of an attach is made for each",
      (await geometry(picked)) === alone,
      [await geometry(picked), alone]
    );
    check(
      "and so when read back from the wire",
      (await geometry(await overTheWire(picked))) === alone
    );

    for (const [option, sink] of Object.entries({
      at: { at: firstFit(["x-start", "x-end"]) },
      size: { at: "x-start", size: firstFit([1, 2]) },
      alignment: { at: "x-start", alignment: firstFit(["start", "end"]) },
    })) {
      let message = "";
      try {
        rect({ w: 10, h: 10 }).anchors({ in: anchor(sink as any) });
      } catch (e) {
        message = (e as Error).message;
      }
      check(
        `a choice as an anchor's ${option} is an error that names it`,
        message.includes(`"${option}" of .anchors({ in })`),
        message
      );
    }
  }

  report();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
