/**
 * Tests for the frontend-IR emitter (gofish-graphics/serialize/toJSON).
 *
 * Builds charts via the fluent chart API, calls .toJSON(), and validates the
 * resulting documents against the canonical schema in gofish-ir.
 *
 * No test framework — plain assertions + a pass/fail counter.
 */

import { Frontend } from "gofish-ir";
import { resolveLabelText } from "../ast/labels/labelPlacement";
// Import from the built dist rather than source: lodash's named exports
// don't survive Node ESM resolution without bundling, but the Vite-built
// dist has them inlined.
// @ts-ignore -- dist may not exist at typecheck time; the test script builds first.
import * as GoFish from "../../dist/index.js";

/** A display list's top-level items as JSON, for comparing two renders.
 *  Node ids count up across renders, so the items compare without them. */
const itemsJSON = (dl: any): string =>
  JSON.stringify(dl.items.map(({ id: _id, ...it }: any) => it));

const {
  chart,
  typed,
  spread,
  stack,
  scatter,
  rect,
  circle,
  line,
  ribbon,
  text,
  layer,
  pack,
  resolve,
  selectAll,
  derive,
  join,
  filter,
  log,
  v,
  field,
  datum,
  literal,
  Serialize,
  Overlap,
  Placement,
  group,
  table,
  blank,
  Unit,
} = GoFish as any;

declare const process: { exit(code: number): never };

let passed = 0;
let failed = 0;

function check(name: string, ok: boolean, detail?: string): void {
  if (ok) {
    passed += 1;
    console.log(`  ok  ${name}`);
  } else {
    failed += 1;
    console.error(`  FAIL ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

/** A document whose root is `root`, with `tables`. */
function irDoc(root: any, tables: Record<string, any[]>): any {
  return { irVersion: 0, ir: "gofish-frontend", root, tables };
}

/** A bridge whose callbacks are accessors, answering as a Python host does:
 *  a reply whose root names the list of values, `values(id, rows)`. */
function accessorBridge(values: (id: string, rows: any[]) => unknown[]) {
  return {
    async call(id: string, rows: any[]) {
      return {
        root: { type: "table" as const, id: "r" },
        tables: { r: values(id, rows) },
      };
    },
  };
}

function validateDoc(doc: unknown, label: string) {
  const r = Frontend.validate(doc);
  check(
    `${label} validates`,
    r.valid,
    r.valid ? undefined : JSON.stringify(r.errors).slice(0, 200)
  );
  return r;
}

async function main() {
  console.log("\n# Frontend-IR emitter — toJSON()");

  check(
    "translate modifier exists on createOperator output",
    typeof scatter({ x: "hp" }).translate === "function"
  );
  check(
    "translate modifier exists on createMark output",
    typeof rect({ h: "value" }).translate === "function"
  );
  check(
    "translate modifier preserves transform modifiers",
    typeof rect({ h: "value" }).translate({ x: 10 }).cut === "function"
  );

  // -------------------------------------------------------------------------
  // Simple chart: data → spread → rect mark.
  // -------------------------------------------------------------------------
  {
    const seafood = [
      { lake: "A", species: "trout", count: 12 },
      { lake: "A", species: "bass", count: 8 },
      { lake: "B", species: "trout", count: 5 },
    ];
    const c = chart(seafood)
      .flow(spread({ by: "lake", dir: "x" }))
      .mark(rect({ h: "count", fill: "species" }));
    const doc = await c.toJSON();
    validateDoc(doc, "simple bar chart");
    check(
      "bar chart root is chart",
      (doc.root as Frontend.ChartIR).type === "chart"
    );
    const operators = (doc.root as Frontend.ChartIR).operators!;
    check("bar chart has one operator", operators.length === 1);
    check(
      "bar chart operator is spread",
      operators[0].type === "spread" && (operators[0] as any).by === "lake"
    );
    check(
      "bar chart mark is rect",
      (doc.root as Frontend.ChartIR).mark.type === "rect"
    );
  }

  // -------------------------------------------------------------------------
  // Stack operator emits as type: "stack" (not spread w/ glue: true).
  // -------------------------------------------------------------------------
  {
    const data = [
      { x: "A", s: "a", v: 1 },
      { x: "A", s: "b", v: 2 },
    ];
    const c = chart(data)
      .flow(
        spread({ by: "x", dir: "x" }),
        stack({ by: "s", dir: "y" })
      )
      .mark(rect({ h: "v", fill: "s" }));
    const doc = await c.toJSON();
    validateDoc(doc, "spread+stack chart");
    const ops = (doc.root as Frontend.ChartIR).operators!;
    check("two operators", ops.length === 2);
    check("first is spread", ops[0].type === "spread");
    check("second is stack", ops[1].type === "stack");
    check(
      "stack opts do not leak the 'glue: true' implementation detail",
      !("glue" in (ops[1] as any))
    );
  }

  // -------------------------------------------------------------------------
  // Derive operator emits opaque.
  // -------------------------------------------------------------------------
  {
    const c = chart([{ x: 1 }, { x: 2 }])
      .flow(
        derive((rows: any[]) => rows.map((r) => ({ ...r, y: r.x * 2 })))
      )
      .mark(circle({ r: 3 }));
    const doc = await c.toJSON();
    validateDoc(doc, "derive chart");
    const ops = (doc.root as Frontend.ChartIR).operators!;
    check("derive operator emits as type: derive", ops[0].type === "derive");
    check(
      "derive operator has no function body in IR",
      !("fn" in (ops[0] as any))
    );
  }

  // -------------------------------------------------------------------------
  // Join operator inlines its right table and round-trips (unlike derive,
  // a join has no opaque function body — the right table is plain JSON).
  // -------------------------------------------------------------------------
  {
    const right = [
      { k: "a", v: 1 },
      { k: "a", v: 2 },
      { k: "b", v: 3 },
    ];
    const c = chart([{ k: "a" }, { k: "b" }])
      .flow(join(right, { on: "k" }))
      .mark(circle({ r: 3 }));
    const doc = await c.toJSON();
    validateDoc(doc, "join chart");
    const ops = (doc.root as Frontend.ChartIR).operators!;
    check("join operator emits as type: join", ops[0].type === "join");
    check("join operator emits `on`", (ops[0] as any).on === "k");
    check(
      "join operator inlines `right` table as JSON",
      JSON.stringify((ops[0] as any).right) === JSON.stringify(right)
    );
    // fromJSON rebuilds the join via the registry (site 2a) and re-emits it.
    const rebuilt = Serialize.buildIR(doc);
    const doc2 = await rebuilt.toJSON();
    const ops2 = (doc2.root as Frontend.ChartIR).operators!;
    check(
      "round-trip preserves join op",
      JSON.stringify(ops2[0]) === JSON.stringify(ops[0])
    );
  }

  // -------------------------------------------------------------------------
  // A nested chart in a mark position is its own ChartIR (#1180), as a
  // chart's `.mark(...)` and as a `layer([...])` child, and round-trips.
  // -------------------------------------------------------------------------
  {
    const rows = [
      { lake: "A", species: "Bass", count: 3 },
      { lake: "A", species: "Trout", count: 5 },
    ];
    const flower = () =>
      chart({ axes: false })
        .flow(stack({ by: "species", dir: "x", h: 40 }))
        .mark(rect({ w: "count", fill: "species" }))
        .name("flower");
    const direct = chart(rows)
      .flow(spread({ by: "lake", dir: "x" }))
      .mark(flower());
    const child = chart(rows)
      .flow(spread({ by: "lake", dir: "x" }))
      .mark(layer([rect({ w: 4, h: "count" }), flower()]));
    const directDoc = await direct.toJSON();
    const childDoc = await child.toJSON();
    validateDoc(directDoc, "nested chart as .mark()");
    validateDoc(childDoc, "nested chart as a layer child");
    const directMark = (directDoc.root as Frontend.ChartIR).mark as any;
    const childMark = ((childDoc.root as Frontend.ChartIR).mark as any)
      .children[1];
    check(
      "nested chart emits a ChartIR with previous-tier data and its name",
      directMark.type === "chart" &&
        directMark.data?.type === "previous-tier" &&
        directMark.name === "flower",
      JSON.stringify(directMark)
    );
    check(
      "a chart's .mark() and a layer child share one encoding",
      JSON.stringify(directMark) === JSON.stringify(childMark)
    );
    for (const [label, doc] of [
      [".mark()", directDoc],
      ["layer child", childDoc],
    ] as const) {
      const rebuilt = Serialize.buildIR(doc);
      const doc2 = await rebuilt.toJSON();
      check(
        `round-trip preserves a nested chart as ${label}`,
        JSON.stringify(doc2.root) === JSON.stringify(doc.root),
        JSON.stringify(doc2.root)
      );
    }
  }

  // -------------------------------------------------------------------------
  // Legends by hand (#1322): a chart of `domain(field)` and `legend(field)`.
  // -------------------------------------------------------------------------
  {
    const { domain, legend, Legend } = GoFish as any;
    const row = () => rect({ w: 4, h: 4 });
    const doc = await chart([{ s: 1 }])
      .mark(
        layer([
          chart(domain("s")).mark(row()),
          chart(domain("n").ticks(3)).mark(row()),
          chart(domain("n").sample(9)).mark(row()),
          legend("s"),
          legend("s", Legend.swatches({ mark: row() })).name("key"),
        ])
      )
      .toJSON();
    validateDoc(doc, "hand-written legends");
    const children = (doc.root as any).mark.children;
    check(
      "domain(...) and legend(...) cross as their fields and options",
      JSON.stringify(children.slice(0, 3).map((c: any) => c.data)) ===
        JSON.stringify([
          { type: "domain", field: "s" },
          { type: "domain", field: "n", ticks: 3 },
          { type: "domain", field: "n", sample: 9 },
        ]) &&
        JSON.stringify(children[3]) ===
          JSON.stringify({ type: "legend", field: "s" }) &&
        children[4].name === "key" &&
        children[4].legend.mark.type === "rect",
      JSON.stringify(children)
    );
    const again = await Serialize.buildIR(doc).toJSON();
    check(
      "round-trip preserves hand-written legends",
      JSON.stringify(again.root) === JSON.stringify(doc.root),
      JSON.stringify(again.root)
    );
  }

  // -------------------------------------------------------------------------
  // Tables by id (#1088): a chart with rows of its own names a table, by one
  // rule wherever it sits. The rows travel in the document's tables, minted
  // in walk order; the same rows object is one table.
  // -------------------------------------------------------------------------
  {
    const rows = [
      { lake: "A", count: 3 },
      { lake: "B", count: 5 },
    ];
    const own = [
      { day: new Date(Date.UTC(2024, 0, 1)), v: 2 },
      { day: new Date(Date.UTC(2024, 0, 2)), v: 4 },
    ];
    const inner = () =>
      chart(own, { axes: false })
        .flow(spread({ by: "day", dir: "x" }))
        .mark(rect({ h: "v", w: 4 }));
    const c = chart(rows)
      .flow(spread({ by: "lake", dir: "x" }))
      .mark(layer([inner(), inner()]));
    const doc = await c.toJSON();
    validateDoc(doc, "nested charts with their own rows");
    const root = doc.root as Frontend.ChartIR;
    const children = (root.mark as Frontend.CombinatorMarkIR).children as any[];
    check(
      "the root and a nested chart each name a table, in walk order",
      JSON.stringify(root.data) === '{"type":"table","id":"t0"}' &&
        children.every(
          (ch) => JSON.stringify(ch.data) === '{"type":"table","id":"t1"}'
        ),
      JSON.stringify([root.data, children.map((ch) => ch.data)])
    );
    check(
      "the document carries each table once",
      Object.keys(doc.tables ?? {}).join() === "t0,t1" &&
        doc.tables!.t1 === own
    );
    const rebuilt = Serialize.buildIR(doc);
    const doc2 = await rebuilt.toJSON();
    check(
      "round-trip preserves nested tables",
      JSON.stringify(doc2) === JSON.stringify(doc)
    );
    let message = "";
    try {
      await Serialize.buildIR({ ...doc, tables: { t0: rows } }).toDisplayList(
        { w: 200, h: 100 }
      );
    } catch (e) {
      message = e instanceof Error ? e.message : String(e);
    }
    check(
      "a table the payload does not carry is an error, by id",
      message.includes('table "t1"'),
      message || "did not throw"
    );
  }

  // -------------------------------------------------------------------------
  // A `.layer(...)` chain sits wherever a chart can (#1181): at the root, as a
  // chart's `.mark(...)`, and as a combinator child, by one wire type,
  // `layer-chain`. `layer` means one thing, the combinator mark, at the root
  // too.
  // -------------------------------------------------------------------------
  {
    const rows = [
      { site: "A", year: 1931, yield: 3 },
      { site: "A", year: 1932, yield: 5 },
      { site: "B", year: 1931, yield: 4 },
      { site: "B", year: 1932, yield: 2 },
    ];
    const chain = () =>
      chart({ axes: false })
        .flow(spread({ by: "year", dir: "x", spacing: 4 }))
        .mark(rect({ h: "yield", w: 8 }))
        .layer(line({ stroke: "black" }));
    const inMark = chart(rows)
      .flow(spread({ by: "site", dir: "x", spacing: 20 }))
      .mark(chain());
    const asChild = chart(rows)
      .flow(spread({ by: "site", dir: "x", spacing: 20 }))
      .mark(layer([rect({ w: 2, h: 2 }), chain()]));
    const inMarkDoc = await inMark.toJSON();
    const asChildDoc = await asChild.toJSON();
    validateDoc(inMarkDoc, "a chain in .mark()");
    validateDoc(asChildDoc, "a chain as a combinator child");
    const direct = (inMarkDoc.root as Frontend.ChartIR).mark as any;
    const child = ((asChildDoc.root as Frontend.ChartIR).mark as any)
      .children[1];
    check(
      "a chain in .mark() is a layer-chain whose first tier is previous-tier",
      direct.type === "layer-chain" &&
        direct.tiers.length === 2 &&
        direct.tiers[0].data?.type === "previous-tier" &&
        direct.tiers[1].type === "line",
      JSON.stringify(direct)
    );
    check(
      "a chain in .mark() and as a combinator child share one encoding",
      JSON.stringify(direct) === JSON.stringify(child)
    );
    for (const [label, built, doc] of [
      [".mark()", inMark, inMarkDoc],
      ["combinator child", asChild, asChildDoc],
    ] as const) {
      const rebuilt = Serialize.buildIR(doc);
      const doc2 = await rebuilt.toJSON();
      check(
        `round-trip preserves a chain as ${label}`,
        JSON.stringify(doc2) === JSON.stringify(doc),
        JSON.stringify(doc2.root)
      );
      // Node ids come from a global counter, so they are left out.
      const paint = async (b: any) =>
        JSON.stringify(await b.toDisplayList({ w: 300, h: 200 }), (k, v) =>
          k === "id" ? undefined : v
        );
      const original = await paint(built);
      check(
        `a rebuilt chain as ${label} draws what the original draws`,
        original === (await paint(rebuilt)) && original.includes('"path"'),
        original.slice(0, 200)
      );
    }

    // The root holds anything a mark position does: a chain, a layer of
    // charts (the combinator), a bare mark.
    const rootChain = await chart(rows)
      .flow(spread({ by: "site", dir: "x" }))
      .mark(rect({ h: "yield" }))
      .layer(line({}))
      .toJSON();
    validateDoc(rootChain, "a chain at the root");
    check(
      "a chain at the root is the same layer-chain",
      (rootChain.root as any).type === "layer-chain" &&
        (rootChain.root as any).tiers[0].data.type === "table"
    );
    const rootLayer = await Serialize.toJSON(
      layer({ coord: GoFish.Coord.polar() }, [
        chart(rows).mark(rect({ h: "yield" })),
        chart(rows).mark(rect({ w: "yield" })),
      ])
    );
    validateDoc(rootLayer, "a layer of charts at the root");
    check(
      "a layer of charts at the root is the combinator mark",
      (rootLayer.root as any).type === "layer" &&
        (rootLayer.root as any).__combinator === true &&
        (rootLayer.root as any).options.coord.type === "polar",
      JSON.stringify(rootLayer.root).slice(0, 200)
    );
    const rootMark = await Serialize.toJSON(rect({ w: 4, h: 4 }));
    validateDoc(rootMark, "a bare mark at the root");
    check(
      "a bare mark at the root is the mark itself",
      (rootMark.root as any).type === "rect"
    );
  }

  // -------------------------------------------------------------------------
  // Filter: a field predicate is data, so the operator gets its own wire type
  // and round-trips; a hand-written predicate is a live callback, so that
  // filter stays an opaque derive (#853).
  // -------------------------------------------------------------------------
  {
    const rows = [{ day: 99 }, { day: 100 }, { day: 110 }, { day: 120 }];
    const c = chart(rows)
      .flow(filter(field("day").between(100, 120, { closed: "right" })))
      .mark(circle({ r: 3 }));
    const doc = await c.toJSON();
    validateDoc(doc, "filter chart");
    const ops = (doc.root as Frontend.ChartIR).operators!;
    check(
      "field-predicate filter emits { type: filter, predicate }",
      JSON.stringify(ops[0]) ===
        JSON.stringify({
          type: "filter",
          predicate: { field: "day", between: [100, 120], closed: "right" },
        }),
      JSON.stringify(ops[0])
    );
    const rebuilt = Serialize.buildIR(doc);
    const doc2 = await rebuilt.toJSON();
    check(
      "round-trip preserves filter op",
      JSON.stringify((doc2.root as Frontend.ChartIR).operators![0]) ===
        JSON.stringify(ops[0])
    );
    // The rebuilt operator runs the same predicate: (100, 120] keeps 110, 120.
    const op = Serialize.rebuild("operator", "filter", ops[0]);
    const kept = await (await op(async (d: any) => d))(rows);
    check(
      "rebuilt filter keeps the rows the predicate accepts",
      JSON.stringify(kept) === JSON.stringify([{ day: 110 }, { day: 120 }]),
      JSON.stringify(kept)
    );
    const { type: _t, ...noClosed } = (
      await chart(rows)
        .flow(filter(field("day").between(1, 2)))
        .mark(circle({ r: 3 }))
        .toJSON()
    ).root.operators[0];
    check(
      "an unset closed stays off the wire",
      JSON.stringify(noClosed) ===
        JSON.stringify({ predicate: { field: "day", between: [1, 2] } })
    );
    const opaque = (
      await chart(rows)
        .flow(filter((d: any) => d.day > 100))
        .mark(circle({ r: 3 }))
        .toJSON()
    ).root.operators[0];
    check(
      "hand-written predicate filter stays an opaque derive",
      JSON.stringify(opaque) === JSON.stringify({ type: "derive" })
    );
  }

  // -------------------------------------------------------------------------
  // Layer combinator-form mark.
  // -------------------------------------------------------------------------
  {
    const c = chart([{ a: 1, b: 2 }])
      .mark(
        layer([
          rect({ w: 10, h: 20, fill: "steelblue" }),
          text({ text: "label", font: { size: 12 } }),
        ])
      );
    const doc = await c.toJSON();
    validateDoc(doc, "layer combinator chart");
    const mark = (doc.root as Frontend.ChartIR).mark;
    check("mark is layer combinator", mark.type === "layer");
    check(
      "layer has __combinator flag",
      (mark as Frontend.CombinatorMarkIR).__combinator === true
    );
    const children = (mark as Frontend.CombinatorMarkIR).children;
    check("layer has 2 children", children.length === 2);
    check("first child is rect", children[0].type === "rect");
    check("second child is text", children[1].type === "text");
  }

  // -------------------------------------------------------------------------
  // Scatter operator with explicit x/y channels.
  // -------------------------------------------------------------------------
  {
    const c = chart([
      { mpg: 22, hp: 110 },
      { mpg: 19, hp: 150 },
    ])
      .flow(scatter({ x: "hp", y: "mpg" }))
      .mark(circle({ r: 3, fill: "steelblue" }));
    const doc = await c.toJSON();
    validateDoc(doc, "scatter chart");
    const ops = (doc.root as Frontend.ChartIR).operators!;
    check("scatter operator", ops[0].type === "scatter");
    check("scatter carries x", (ops[0] as any).x === "hp");
    check("scatter carries y", (ops[0] as any).y === "mpg");
  }

  // -------------------------------------------------------------------------
  // Axis-name `dims` (#838): carried verbatim on scatter and on a leaf mark,
  // validated against the value-or-interval schema, and round-tripped.
  // -------------------------------------------------------------------------
  {
    const c = chart([
      { bearing: 1, distance: 3 },
      { bearing: 2, distance: 5 },
    ])
      .flow(
        scatter({ dims: { theta: "bearing", r: "distance" } }),
        spread({ dir: "theta" })
      )
      .mark(rect({ dims: { theta: { size: datum(1) }, r: 4 } }));
    const doc = await c.toJSON();
    validateDoc(doc, "dims chart");
    const root = doc.root as Frontend.ChartIR;
    const ops = root.operators!;
    check(
      "scatter carries dims verbatim",
      JSON.stringify((ops[0] as any).dims) ===
        JSON.stringify({ theta: "bearing", r: "distance" })
    );
    check("spread carries dir: theta", (ops[1] as any).dir === "theta");
    check(
      "rect carries dims with a datum size",
      JSON.stringify((root.mark as any).dims) ===
        JSON.stringify({ theta: { size: { type: "datum", datum: 1 } }, r: 4 })
    );
    const rebuilt = Serialize.buildIR({ ...doc, root });
    const doc2 = await rebuilt.toJSON();
    check(
      "round-trip preserves dims",
      JSON.stringify(doc2.root) === JSON.stringify(doc.root)
    );
    const bad = Frontend.validate(
      {
        ...doc,
        root: {
          ...root,
          mark: { type: "rect", dims: { theta: { width: 2 } } },
        },
      }
    );
    check(
      "an interval with a non-anchor key is rejected",
      !bad.valid && bad.errors.some((e: any) => e.message.includes('"width"'))
    );
  }

  // -------------------------------------------------------------------------
  // Log operator with a prefix.
  // -------------------------------------------------------------------------
  {
    const c = chart([{ a: 1 }])
      .flow(log("debug-label"))
      .mark(rect({}));
    const doc = await c.toJSON();
    validateDoc(doc, "log chart");
    const ops = (doc.root as Frontend.ChartIR).operators!;
    check("log operator", ops[0].type === "log");
    check("log prefix preserved", (ops[0] as any).prefix === "debug-label");
  }

  // -------------------------------------------------------------------------
  // A strategy kind used bare is its call with no arguments (#1133): the
  // same IR, through toJSON, real JSON text, and the validator, for one
  // kind of each family that has kinds with no required option.
  // -------------------------------------------------------------------------
  {
    const { Curve, Calendar, Baseline } = GoFish as any;
    const rows = [
      { a: 1, b: 2, d: Date.UTC(2024, 0, 3), g: "x" },
      { a: 2, b: 3, d: Date.UTC(2024, 4, 9), g: "y" },
    ];
    const builds: Array<[string, (s: any) => any]> = [
      [
        "Curve.monotone in line({ curve })",
        (s) => ({
          toJSON: () =>
            Serialize.toJSON(
              line({ curve: s ? Curve.monotone : Curve.monotone() })
            ),
        }),
      ],
      [
        "Overlap.separate in scatter({ overlap })",
        (s) =>
          chart(rows)
            .flow(
              scatter({
                x: "a",
                overlap: s ? Overlap.separate : Overlap.separate(),
              })
            )
            .mark(circle({ r: 3 })),
      ],
      [
        "Overlap.jitter (a preset, with Infinity) in scatter({ overlap })",
        (s) =>
          chart(rows)
            .flow(
              scatter({ x: "a", overlap: s ? Overlap.jitter : Overlap.jitter() })
            )
            .mark(circle({ r: 3 })),
      ],
      [
        "Baseline.middle in stack({ baseline })",
        (s) =>
          chart(rows)
            .flow(
              stack({
                by: "g",
                dir: "y",
                baseline: s ? Baseline.middle : Baseline.middle(),
              })
            )
            .mark(rect({ h: "a" })),
      ],
      // (A JS `tile` has no IR form yet, so Tiling is covered by
      // families.test.ts, which compares each Tiling kind's JSON.)
      [
        "Calendar.month in field(x).bin(...) and an axis's levels",
        (s) =>
          chart(rows, {
            axes: { x: { levels: [s ? Calendar.year : Calendar.year()] } },
          })
            .flow(
              spread({
                by: field("d").bin(s ? Calendar.month : Calendar.month()),
                dir: "x",
              })
            )
            .mark(rect({ h: "a" })),
      ],
    ];
    for (const [name, build] of builds) {
      const bare = JSON.stringify(await build(true).toJSON());
      const called = JSON.stringify(await build(false).toJSON());
      const kind = name.split(" ")[0].split(".")[1];
      check(
        `bare ${name} writes the IR of its call`,
        bare === called &&
          (bare.includes(`"kind":"${kind}"`) || kind === "jitter"),
        bare
      );
      validateDoc(JSON.parse(bare), `bare ${name}`);
    }
  }

  // -------------------------------------------------------------------------
  // A stack's baseline round-trips: `Baseline.at` with a column value and a
  // fraction or an anchor, through toJSON, the validator, and buildIR.
  // -------------------------------------------------------------------------
  {
    const { Baseline } = GoFish as any;
    const rows = [
      { a: 1, g: "x" },
      { a: 2, g: "y" },
    ];
    for (const baseline of [
      Baseline.at("y", 0.5),
      Baseline.at("x", "end"),
      Baseline.end(),
      Baseline.wiggle(),
    ]) {
      const c = chart(rows)
        .flow(stack({ by: "g", dir: "y", baseline }))
        .mark(rect({ h: "a" }));
      const doc = await c.toJSON();
      validateDoc(doc, `stack({ baseline: ${JSON.stringify(baseline)} })`);
      const op = (doc.root as Frontend.ChartIR).operators![0] as any;
      const doc2 = await Serialize.buildIR(doc).toJSON();
      check(
        `stack's baseline ${JSON.stringify(baseline)} round-trips`,
        JSON.stringify(op.baseline) === JSON.stringify(baseline) &&
          JSON.stringify(doc2.root) === JSON.stringify(doc.root),
        JSON.stringify(op)
      );
    }
    const bad = Frontend.validate({
      ...(await chart(rows)
        .flow(stack({ by: "g", dir: "y" }))
        .mark(rect({ h: "a" }))
        .toJSON()),
    });
    check("a stack with no baseline validates", bad.valid);
    const doc = await chart(rows)
      .flow(stack({ by: "g", dir: "y", baseline: Baseline.at("x", 0.5) }))
      .mark(rect({ h: "a" }))
      .toJSON();
    (doc.root as any).operators[0].baseline.point = 2;
    const outOfRange = Frontend.validate(doc);
    check(
      "a baseline point past 1 is rejected",
      !outOfRange.valid,
      JSON.stringify(outOfRange)
    );
  }

  // -------------------------------------------------------------------------
  // Non-finite numbers round-trip: toJSON tags them, the validator accepts
  // the tag, and decoding before reconstruction gives the same chart.
  // -------------------------------------------------------------------------
  {
    const rows = Array.from({ length: 60 }, (_, i) => ({
      v: (i * 7) % 23,
      w: i === 0 ? -Infinity : i,
    }));
    const c = chart(rows)
      .flow(
        scatter({
          x: "v",
          alignment: "middle",
          overlap: Overlap.jitter(),
        })
      )
      .mark(circle({ r: 3 }));
    const doc = await c.toJSON();
    const root = doc.root as Frontend.ChartIR;
    check(
      "toJSON tags smoothing: Infinity",
      JSON.stringify((root.operators![0] as any).overlap.smoothing) ===
        '{"$numberDouble":"Infinity"}'
    );
    check(
      "toJSON tags -Infinity inside data rows",
      JSON.stringify((doc.tables as any).t0[0].w) ===
        '{"$numberDouble":"-Infinity"}'
    );
    // Through real JSON text, as a file or a bridge would carry it.
    const parsed = JSON.parse(JSON.stringify(doc));
    validateDoc(parsed, "chart with non-finite numbers");
    const decoded = Serialize.readIR(JSON.stringify(doc));
    check(
      "decode restores Infinity and -Infinity",
      (decoded.root as any).operators[0].overlap.smoothing === Infinity &&
        (decoded.tables as any).t0[0].w === -Infinity
    );
    const rebuilt = Serialize.buildIR(decoded);
    const doc2 = await rebuilt.toJSON();
    check(
      "the rebuilt chart re-emits the same IR",
      JSON.stringify(doc2) === JSON.stringify(doc)
    );
    const opts = { w: 300, h: 120 };
    // Item ids are node uids, which differ between two builds; compare the
    // drawing without them.
    const drawing = async (chartToDraw: any) =>
      JSON.stringify(await chartToDraw.toDisplayList(opts), (k, val) =>
        k === "id" ? undefined : val
      );
    const a = await drawing(c);
    const b = await drawing(rebuilt);
    check(
      "the rebuilt chart draws the same display list",
      a === b,
      `${a.slice(0, 120)} vs ${b.slice(0, 120)}`
    );
  }

  // -------------------------------------------------------------------------
  // Chart options propagate.
  // -------------------------------------------------------------------------
  {
    const c = chart([{ a: 1 }], { axes: true } as any).mark(rect({}));
    const doc = await c.toJSON();
    validateDoc(doc, "chart with options");
    check(
      "options.axes propagated",
      (doc.root as Frontend.ChartIR).options?.axes === true
    );
  }

  // -------------------------------------------------------------------------
  // Per-operator `axes` override propagates and validates.
  // -------------------------------------------------------------------------
  {
    const c = chart([
      { lake: "A", count: 1 },
      { lake: "B", count: 2 },
    ])
      .flow(
        spread({ by: "lake", dir: "x", axes: { x: false, y: true } } as any)
      )
      .mark(rect({ h: "count" }));
    const doc = await c.toJSON();
    validateDoc(doc, "spread with axes override");
    const ops = (doc.root as Frontend.ChartIR).operators!;
    check("spread carries axes object", typeof (ops[0] as any).axes === "object");
    check(
      "spread.axes.x preserved",
      (ops[0] as any).axes.x === false &&
        (ops[0] as any).axes.y === true
    );
  }

  // -------------------------------------------------------------------------
  // No-operator chart (mark only).
  // -------------------------------------------------------------------------
  {
    const c = chart([{ a: 1 }]).mark(rect({ w: 5, h: 10 }));
    const doc = await c.toJSON();
    validateDoc(doc, "no-operator chart");
    const ops = (doc.root as Frontend.ChartIR).operators;
    check(
      "operators array is empty (or absent)",
      ops === undefined || ops.length === 0
    );
  }

  // -------------------------------------------------------------------------
  // v(value) wrapper survives — appears in the channel slot as-is.
  // -------------------------------------------------------------------------
  {
    const c = chart([{ a: 1 }]).mark(rect({ fill: v("crimson") }));
    const doc = await c.toJSON();
    validateDoc(doc, "v()-wrapped channel", false /* permissive */);
    const mark = (doc.root as Frontend.ChartIR).mark as Frontend.LeafMarkIR;
    const fill = (mark as any).fill;
    check(
      "v() wrapper preserved as datum",
      fill && typeof fill === "object" && fill.type === "datum"
    );
  }

  // -------------------------------------------------------------------------
  // field() / datum() / literal() explicit channel constructors.
  // -------------------------------------------------------------------------
  console.log("\n# Explicit channel constructors (field / datum / literal)");

  // field() should produce the same runtime behavior as a bare field-name
  // string. The chart renders identically; the IR carries the field tag.
  {
    const data = [{ count: 5 }, { count: 10 }];
    const c = chart(data)
      .mark(rect({ h: field("count"), fill: literal("steelblue") }));
    const doc = await c.toJSON();
    validateDoc(doc, "field/literal explicit chart");
    const mark = (doc.root as Frontend.ChartIR).mark as any;
    check(
      "field('count') survives on the wire",
      mark.h && typeof mark.h === "object" && mark.h.type === "field"
    );
    check("field carries name", mark.h.name === "count");
    check(
      "literal('steelblue') survives on the wire",
      mark.fill && typeof mark.fill === "object" && mark.fill.type === "literal"
    );
    check("literal carries value", mark.fill.value === "steelblue");
  }

  // datum() is an alias for v() — same runtime tag, same wire shape.
  {
    const data = [{ a: 1 }];
    const viaDatum = await chart(data)
      .mark(rect({ fill: datum("crimson") }))
      .toJSON();
    const viaV = await chart(data).mark(rect({ fill: v("crimson") })).toJSON();
    const fillDatum = (viaDatum.root as any).mark.fill;
    const fillV = (viaV.root as any).mark.fill;
    check(
      "datum() and v() emit identical IR",
      JSON.stringify(fillDatum) === JSON.stringify(fillV)
    );
    check(
      "datum() emits type: 'datum' (Vega-Lite convention)",
      fillDatum && typeof fillDatum === "object" && fillDatum.type === "datum"
    );
  }

  // Disambiguation example: literal("count") means the string literal "count"
  // (not the column "count"); field("0.5") means the column named "0.5"
  // (not the number 0.5).
  {
    const data = [{ count: 5 }];
    const c = chart(data).mark(text({ text: literal("count") }));
    const doc = await c.toJSON();
    const txt = (doc.root as any).mark.text;
    check(
      "literal('count') is not interpreted as a field",
      txt && typeof txt === "object" && txt.type === "literal" && txt.value === "count"
    );
  }

  // -------------------------------------------------------------------------
  // Chained .name() and .label() propagate through __serialize.
  // -------------------------------------------------------------------------
  console.log("\n# Chained .name() and .label() survive toJSON");

  // .name("bars") on a leaf mark — the prior bug was that the chain
  // returned a new mark without __serialize, throwing in toJSON.
  {
    const c = chart([{ a: 1 }]).mark(rect({ h: 10 }).name("bars"));
    const doc = await c.toJSON();
    validateDoc(doc, "chart with .name()");
    const mark = (doc.root as Frontend.ChartIR).mark as any;
    check(".name('bars') survives toJSON", mark.name === "bars");
    check(".name() preserves other channel opts", mark.h === 10);
  }

  // .name(...) on a combinator-form mark.
  {
    const c = chart([{ a: 1 }]).mark(
      layer([rect({ w: 5 }), rect({ w: 10 })]).name("layered-rects")
    );
    const doc = await c.toJSON();
    validateDoc(doc, "combinator with .name()");
    const mark = (doc.root as Frontend.ChartIR).mark as any;
    check(
      "combinator .name() survives",
      mark.name === "layered-rects" &&
        mark.type === "layer" &&
        mark.__combinator === true
    );
  }

  // Chained .label("accessor", {options})
  {
    const c = chart([{ a: 1, count: 5 }]).mark(
      rect({ h: "count" }).label("count", { placement: "outset", font: { size: 10 } })
    );
    const doc = await c.toJSON();
    validateDoc(doc, "chart with chained .label()");
    const mark = (doc.root as Frontend.ChartIR).mark as any;
    check(".label() preserved as an array", Array.isArray(mark.label));
    check(".label() array has one entry", mark.label?.length === 1);
    check(".label() accessor preserved", mark.label?.[0]?.accessor === "count");
    check(
      ".label() options preserved",
      mark.label?.[0]?.placement === "outset" &&
        mark.label?.[0]?.font?.size === 10
    );
  }

  // Two chained .label() calls on the same mark — each appends its own
  // entry to the wire array, and both round-trip through fromJSON.
  {
    const c = chart([{ a: 1, count: 5, lake: "A" }]).mark(
      rect({ h: "count" })
        .label("count", {
          placement: "center",
          color: "white",
          font: { weight: "bold" },
        })
        .label("lake", { placement: "outset-top", font: { size: 9 } })
    );
    const doc = await c.toJSON();
    validateDoc(doc, "chart with two chained .label() calls");
    const mark = (doc.root as Frontend.ChartIR).mark as any;
    check("two .label() calls preserved as a 2-entry array", mark.label?.length === 2);
    check(
      "first .label() entry preserved",
      mark.label?.[0]?.accessor === "count" &&
        mark.label?.[0]?.placement === "center" &&
        mark.label?.[0]?.color === "white" &&
        mark.label?.[0]?.font?.weight === "bold"
    );
    check(
      "second .label() entry preserved",
      mark.label?.[1]?.accessor === "lake" &&
        mark.label?.[1]?.placement === "outset-top" &&
        mark.label?.[1]?.font?.size === 9
    );

    const rebuilt = Serialize.buildIR(doc);
    const doc2 = await rebuilt.toJSON();
    const mark2 = (doc2.root as Frontend.ChartIR).mark as any;
    check(
      "round-trip preserves both .label() calls",
      mark2.label?.length === 2 &&
        mark2.label?.[0]?.accessor === "count" &&
        mark2.label?.[1]?.accessor === "lake"
    );
  }

  // A label's font round-trips through toJSON/fromJSON.
  {
    const c = chart([{ a: 1, count: 5 }]).mark(
      rect({ h: "count" }).label("count", {
        font: { family: "Georgia, serif", weight: 700, style: "italic" },
      })
    );
    const doc = await c.toJSON();
    validateDoc(doc, "chart with label font-style options");
    const mark = (doc.root as Frontend.ChartIR).mark as any;
    check(
      "a label's font is preserved in emitted IR",
      mark.label?.[0]?.font?.family === "Georgia, serif" &&
        mark.label?.[0]?.font?.weight === 700 &&
        mark.label?.[0]?.font?.style === "italic"
    );

    const rebuilt = Serialize.buildIR(doc);
    const doc2 = await rebuilt.toJSON();
    const mark2 = (doc2.root as Frontend.ChartIR).mark as any;
    check(
      "a label's font round-trips",
      mark2.label?.[0]?.font?.family === "Georgia, serif" &&
        mark2.label?.[0]?.font?.weight === 700 &&
        mark2.label?.[0]?.font?.style === "italic"
    );
  }

  // -------------------------------------------------------------------------
  // Label placement: a Placement strategy, avoiding, halo and background.
  // -------------------------------------------------------------------------
  console.log("\n# Placement, avoiding, halo and background round-trip");
  {
    const paint = async (b: any) =>
      JSON.stringify(await b.toDisplayList({ w: 300, h: 200 }), (k, v) =>
        k === "id" ? undefined : v
      );
    const dots = [
      { c: "a", x: 1, y: 1 },
      { c: "b", x: 2, y: 3 },
      { c: "c", x: 3, y: 2 },
    ];
    const series = [
      { s: "p", x: 0, y: 1 },
      { s: "p", x: 1, y: 2 },
      { s: "p", x: 2, y: 1.5 },
      { s: "q", x: 0, y: 3 },
      { s: "q", x: 1, y: 2.5 },
      { s: "q", x: 2, y: 3.5 },
    ];
    const lines = (position: unknown) =>
      chart(series)
        .flow(group({ by: "s" }), scatter({ by: "x", x: "x", y: "y" }))
        .mark(line({ stroke: "s" }).label("s", { placement: position }));
    const cases: [string, any, unknown][] = [
      [
        "Placement.around({...})",
        chart(dots)
          .flow(scatter({ by: "c", x: "x", y: "y" }))
          .mark(
            circle({ r: 4 }).label("c", {
              placement: Placement.around({
                directions: ["top-right", "bottom-left"],
                side: ["outset", "inset"],
                offset: 2,
              }),
            })
          ),
        {
          kind: "around",
          directions: ["top-right", "bottom-left"],
          side: ["outset", "inset"],
          offset: 2,
        },
      ],
      [
        "Placement.along({...})",
        lines(Placement.along({ at: 0.6, side: "above", orient: "sloped" })),
        { kind: "along", at: 0.6, side: "above", orient: "sloped" },
      ],
      ["Placement.start({ offset })", lines(Placement.start({ offset: 6 })), { kind: "start", offset: 6 }],
      ["Placement.end used bare", lines(Placement.end), { kind: "end" }],
      [
        "Placement.interior()",
        chart(series)
          .flow(
            spread({ by: "x", dir: "x", spacing: 40 }),
            stack({ by: "s", dir: "y" })
          )
          .mark(ribbon({ h: "y", fill: "s" }).label("s", { placement: Placement.interior() })),
        { kind: "interior" },
      ],
    ];
    for (const [name, built, wire] of cases) {
      const doc = await built.toJSON();
      validateDoc(doc, `a label at ${name}`);
      const position = JSON.stringify(doc).match(
        /"placement":(\{[^}]*\})/
      )?.[1];
      check(
        `${name} is written as its plain object`,
        position === JSON.stringify(wire),
        position
      );
      const rebuilt = Serialize.buildIR(JSON.parse(JSON.stringify(doc)));
      check(
        `${name} round-trips`,
        JSON.stringify(await rebuilt.toJSON()) === JSON.stringify(doc)
      );
      const original = await paint(built);
      check(
        `a rebuilt label at ${name} draws what the original draws`,
        original === (await paint(rebuilt)) && original.includes('"text"'),
        original.slice(0, 200)
      );
    }

    // avoiding: selectAll(name), with a halo and a background.
    const avoidingChart = () =>
      chart([
        { x: 0, y: 2 },
        { x: 4, y: 2 },
      ])
        .flow(scatter({ by: "x", x: "x", y: "y" }))
        .mark(blank().name("ends"))
        .layer(chart(selectAll("ends")).mark(line({ stroke: "gray" }).name("trend")))
        .layer(
          chart(dots)
            .flow(scatter({ by: "c", x: "x", y: "y" }))
            .mark(
              circle({ r: 4 }).label("c", {
                avoiding: selectAll("trend"),
                halo: { color: "#fafafa", width: 2 },
                background: { fill: "#eee", padding: [3, 2] },
                notAnOption: true,
              })
            )
        );
    const doc = await avoidingChart().toJSON();
    validateDoc(doc, "a label avoiding a layer");
    const spec = JSON.stringify(doc).match(/"label":\[(\{.*?\}\})\]/)?.[1];
    check(
      "avoiding, halo and background are written; an unknown key is dropped",
      spec ===
        JSON.stringify({
          accessor: "c",
          avoiding: { type: "select", layer: "trend", mode: "all" },
          halo: { color: "#fafafa", width: 2 },
          background: { fill: "#eee", padding: [3, 2] },
        }),
      spec
    );
    const rebuilt = Serialize.buildIR(JSON.parse(JSON.stringify(doc)));
    check(
      "avoiding, halo and background round-trip",
      JSON.stringify(await rebuilt.toJSON()) === JSON.stringify(doc)
    );
    const original = await paint(avoidingChart());
    check(
      "a rebuilt label avoiding a layer draws what the original draws",
      original === (await paint(rebuilt)) && original.includes('"text"'),
      original.slice(0, 200)
    );
    const bad = Frontend.validate({
      ...(doc as object),
      root: JSON.parse(
        JSON.stringify((doc as any).root).replace(
          '"halo":{',
          '"halo":{"radius":1,'
        )
      ),
    });
    check("an unknown halo key is a validation error", !bad.valid);
  }

  // -------------------------------------------------------------------------
  // Chained .label() on operators (#702) — the traversal form used inside
  // .flow(...), not the mark-level .label() tested above.
  // -------------------------------------------------------------------------
  console.log("\n# Chained .label() on operators survives toJSON (#702)");

  const groupData = [
    { lake: "A", species: "trout", count: 12 },
    { lake: "A", species: "bass", count: 8 },
    { lake: "B", species: "trout", count: 5 },
  ];

  // String accessor: appears in the emitted IR and survives fromJSON.
  {
    check(
      ".label exists on stack(...) operator",
      typeof stack({ by: "lake", dir: "x" }).label === "function"
    );
    check(
      ".label exists on spread(...) operator",
      typeof spread({ by: "lake", dir: "x" }).label === "function"
    );

    const built = chart(groupData)
      .flow(
        stack({ by: "lake", dir: "y" }).label("lake", {
          placement: "outset-top",
        })
      )
      .mark(rect({ h: "count", fill: "species" }));
    const doc = await built.toJSON();
    validateDoc(doc, "chart with chained operator .label()");
    const op = (doc.root as Frontend.ChartIR).operators![0] as any;
    check("operator .label() preserved as an array", Array.isArray(op.label));
    check("operator .label() accessor preserved", op.label?.[0]?.accessor === "lake");
    check(
      "operator .label() options preserved",
      op.label?.[0]?.placement === "outset-top"
    );

    const rebuilt = Serialize.buildIR(doc);
    const doc2 = await rebuilt.toJSON();
    const op2 = (doc2.root as Frontend.ChartIR).operators![0] as any;
    check(
      "round-trip preserves operator .label()",
      op2.label?.[0]?.accessor === "lake" &&
        op2.label?.[0]?.placement === "outset-top"
    );
  }

  // Repeated .label() on the same operator (traversal form) — each call
  // appends its own entry to the wire array, and both round-trip.
  {
    const built = chart(groupData)
      .flow(
        stack({ by: "lake", dir: "y" })
          .label("lake", { placement: "outset-top" })
          .label(field("count").sum(), { placement: "center" })
      )
      .mark(rect({ h: "count", fill: "species" }));
    const doc = await built.toJSON();
    validateDoc(doc, "chart with two chained operator .label() calls");
    const op = (doc.root as Frontend.ChartIR).operators![0] as any;
    check("two operator .label() calls preserved as a 2-entry array", op.label?.length === 2);
    check(
      "first operator .label() entry preserved",
      op.label?.[0]?.accessor === "lake" && op.label?.[0]?.placement === "outset-top"
    );
    check(
      "second operator .label() entry preserved",
      op.label?.[1]?.accessor?.type === "field" &&
        op.label?.[1]?.accessor?.name === "count" &&
        op.label?.[1]?.placement === "center"
    );

    const rebuilt = Serialize.buildIR(doc);
    const doc2 = await rebuilt.toJSON();
    const op2 = (doc2.root as Frontend.ChartIR).operators![0] as any;
    check(
      "round-trip preserves both operator .label() calls",
      op2.label?.length === 2 &&
        op2.label?.[0]?.accessor === "lake" &&
        op2.label?.[1]?.accessor?.name === "count"
    );
  }

  // Function accessor: warns and is omitted from the emitted IR.
  {
    const warnings: unknown[][] = [];
    const originalWarn = console.warn;
    console.warn = (...args: unknown[]) => {
      warnings.push(args);
    };
    let op: any;
    try {
      const built = chart(groupData)
        .flow(spread({ by: "lake", dir: "x" }).label((d: any) => d[0]?.lake))
        .mark(rect({ h: "count" }));
      const doc = await built.toJSON();
      op = (doc.root as Frontend.ChartIR).operators![0] as any;
    } finally {
      console.warn = originalWarn;
    }
    check(
      "function accessor on operator .label() warns",
      warnings.length === 1 && /function accessors aren't serializable/.test(
        String(warnings[0]?.[0])
      )
    );
    check("function accessor omitted from operator IR", op.label === undefined);
  }

  // `.translate().label()` and `.label().translate()` both serialize both
  // fields, regardless of chain order (createOperator.ts's translateOperator
  // delegates .label() back to the base operator's own setter).
  {
    const translateThenLabel = scatter({ by: "lake", x: "count" })
      .translate({ y: 5 })
      .label("lake");
    const labelThenTranslate = scatter({ by: "lake", x: "count" })
      .label("lake")
      .translate({ y: 5 });

    for (const [name, op] of [
      ["translate().label()", translateThenLabel],
      ["label().translate()", labelThenTranslate],
    ] as const) {
      const built = chart(groupData).flow(op).mark(rect({ h: "count" }));
      const doc = await built.toJSON();
      const opIR = (doc.root as Frontend.ChartIR).operators![0] as any;
      check(
        `${name} serializes translate`,
        opIR.translate?.y === 5
      );
      check(`${name} serializes label`, opIR.label?.[0]?.accessor === "lake");
    }
  }

  // -------------------------------------------------------------------------
  // Field-expression accessor on .label() (group-total aggregate labels) —
  // the redesign that replaced silently reading a group's first row.
  // -------------------------------------------------------------------------
  console.log("\n# field(...) aggregate accessor on .label() survives toJSON");

  // Mark-level .label(field(...).sum())
  {
    const built = chart(groupData)
      .flow(stack({ by: "lake", dir: "y" }))
      .mark(rect({ h: "count" }).label(field("count").sum()));
    const doc = await built.toJSON();
    validateDoc(doc, "chart with mark field-expr .label()");
    const mark = (doc.root as Frontend.ChartIR).mark as any;
    check(
      "mark field-expr .label() accessor serialized as wire object",
      mark.label?.[0]?.accessor?.type === "field" &&
        mark.label?.[0]?.accessor?.name === "count" &&
        mark.label?.[0]?.accessor?.ops?.[0]?.op === "sum"
    );

    const rebuilt = Serialize.buildIR(doc);
    const doc2 = await rebuilt.toJSON();
    const mark2 = (doc2.root as Frontend.ChartIR).mark as any;
    check(
      "round-trip preserves mark field-expr .label()",
      mark2.label?.[0]?.accessor?.type === "field" &&
        mark2.label?.[0]?.accessor?.name === "count" &&
        mark2.label?.[0]?.accessor?.ops?.[0]?.op === "sum"
    );
  }

  // Operator-level .label(field(...).sum())
  {
    const built = chart(groupData)
      .flow(stack({ by: "lake", dir: "y" }).label(field("count").sum()))
      .mark(rect({ h: "count" }));
    const doc = await built.toJSON();
    validateDoc(doc, "chart with operator field-expr .label()");
    const op = (doc.root as Frontend.ChartIR).operators![0] as any;
    check(
      "operator field-expr .label() accessor serialized as wire object",
      op.label?.[0]?.accessor?.type === "field" &&
        op.label?.[0]?.accessor?.name === "count" &&
        op.label?.[0]?.accessor?.ops?.[0]?.op === "sum"
    );

    const rebuilt = Serialize.buildIR(doc);
    const doc2 = await rebuilt.toJSON();
    const op2 = (doc2.root as Frontend.ChartIR).operators![0] as any;
    check(
      "round-trip preserves operator field-expr .label()",
      op2.label?.[0]?.accessor?.type === "field" &&
        op2.label?.[0]?.accessor?.name === "count" &&
        op2.label?.[0]?.accessor?.ops?.[0]?.op === "sum"
    );
  }

  // -------------------------------------------------------------------------
  // resolveLabelText: heterogeneous bare-string accessor over an array datum
  // throws loudly instead of silently reading the first row.
  // -------------------------------------------------------------------------
  console.log("\n# resolveLabelText homogeneity check");
  {
    const rows = [
      { lake: "A", count: 12 },
      { lake: "A", count: 8 },
      { lake: "B", count: 5 },
    ];
    let threw = false;
    let message = "";
    try {
      resolveLabelText("lake", rows);
    } catch (e) {
      threw = true;
      message = String((e as Error).message);
    }
    check(
      "heterogeneous bare-string accessor over an array datum throws",
      threw && message.includes("lake")
    );

    // Homogeneous case (a real `by`-field) still resolves normally.
    const homogeneousRows = rows.filter((r) => r.lake === "A");
    check(
      "homogeneous bare-string accessor over an array datum resolves",
      resolveLabelText("lake", homogeneousRows) === "A"
    );

    // An aggregate accessor over the same heterogeneous rows works fine.
    // (`.toJSON()` here — `field` comes from the built dist bundle in this
    // test file, a different module instance than the `FieldExpr` class
    // `resolveLabelText` imports from source, so `instanceof` wouldn't
    // match; the wire form is what real cross-boundary accessors look like
    // anyway, e.g. after a JSON round-trip through fromJSON.)
    check(
      "field(...).sum() over a heterogeneous array datum resolves",
      resolveLabelText(field("count").sum().toJSON(), rows) === "25"
    );

    // Empty array does not throw — no rows, no label.
    check(
      "empty array datum resolves to empty string, no throw",
      resolveLabelText("lake", []) === ""
    );
    // An aggregate of no rows is what a channel reads there (#1260).
    check(
      "field(...).count() over an empty array datum is 0",
      resolveLabelText(field("lake").count().toJSON(), []) === "0"
    );
    check(
      "field(...).mean() over an empty array datum has no text",
      resolveLabelText(field("count").mean().toJSON(), []) === ""
    );

    // A field(...) accessor WITHOUT an aggregate op gets the same
    // group-constant rule as a bare string — no first-row backdoor.
    let fieldThrew = false;
    try {
      resolveLabelText(field("count").toJSON(), rows);
    } catch (e) {
      fieldThrew = true;
    }
    check(
      "aggregate-less field accessor over heterogeneous rows throws",
      fieldThrew
    );
    check(
      "aggregate-less field accessor over homogeneous rows resolves",
      resolveLabelText(field("lake").toJSON(), homogeneousRows) === "A"
    );
  }

  // Round-trip after .name() — fromJSON should recreate the named mark.
  {
    const built = chart([{ a: 1 }]).mark(
      rect({ fill: "red" }).name("named")
    );
    const doc = await built.toJSON();
    const mark = (doc.root as Frontend.ChartIR).mark as any;
    check(
      "round-trip .name() preserves field on second pass",
      mark.name === "named"
    );
  }

  // Combinator-form stack: once emitted by toJSON with no deserializer
  // factory, so fromJSON threw "Unknown combinator mark type". This test pins
  // the round trip.
  {
    const c = chart([{ a: 1 }]).mark(
      stack({ dir: "y" }, [rect({ h: "a" }), rect({ h: "a" })])
    );
    const doc = await c.toJSON();
    validateDoc(doc, "combinator-form stack");
    const mark = (doc.root as Frontend.ChartIR).mark as any;
    check("combinator stack emits", mark.type === "stack");
    check("combinator stack is flagged", mark.__combinator === true);
    check("combinator stack has children", Array.isArray(mark.children));
  }

  // Combinator-form pack (nested): toJSON flags it `__combinator`, and
  // fromJSON rebuilds it through pack's `(opts, marks)` overload.
  {
    const c = chart([{ a: 1 }]).mark(
      pack({}, [
        circle({ r: 10 }),
        pack({}, [circle({ r: 4 }), circle({ r: 3 })]),
      ])
    );
    const doc = await c.toJSON();
    validateDoc(doc, "combinator-form pack");
    const mark = (doc.root as Frontend.ChartIR).mark as any;
    check("combinator pack emits", mark.type === "pack");
    check("combinator pack is flagged", mark.__combinator === true);
    check(
      "combinator pack has no method",
      mark.options?.method === undefined
    );
    check(
      "nested combinator pack is flagged",
      mark.children?.[1]?.type === "pack" &&
        mark.children[1].__combinator === true
    );
    const rebuilt = Serialize.buildIR(doc);
    const doc2 = await rebuilt.toJSON();
    check(
      "combinator pack round-trips through fromJSON",
      JSON.stringify((doc2.root as Frontend.ChartIR).mark) ===
        JSON.stringify(mark),
      JSON.stringify((doc2.root as Frontend.ChartIR).mark)
    );
  }

  // -------------------------------------------------------------------------
  // Relational marks (`line`/`ribbon`) — `along` option and the mark
  // carrying a `__serialize` tag through `.layer(...)` (the replacement for
  // the removed `.connect()` sugar).
  // -------------------------------------------------------------------------
  console.log("\n# relational mark `along` option");

  const connectData = [
    { g: "x", a: 1, b: 2 },
    { g: "y", a: 2, b: 3 },
    { g: "x", a: 3, b: 1 },
  ];

  // Bag-form `ribbon({ along })` stamps `along` into its own `__serialize`
  // tag verbatim (the split it implies is computed separately by
  // `ChartBuilder` and never written into `opts` — see `notes/design/
  // relational-mark-default-split.md`).
  {
    const rib = ribbon({ along: "g", opacity: 0.8 });
    check(
      "ribbon({ along }) carries along in its wire opts",
      Serialize.wireOf(rib)?.opts?.along === "g"
    );
  }

  // The shape form (`ribbon({ x, h })`, `line({ x, y })`): its position
  // channels ride in the wire opts, and a rebuilt chart draws the same.
  console.log("\n# shape form of ribbon and line");
  {
    const rows = [
      { date: "2020-01-01", n: 1, s: "a" },
      { date: "2020-02-01", n: -2, s: "a" },
      { date: "2020-01-01", n: 3, s: "b" },
      { date: "2020-02-01", n: 4, s: "b" },
    ];
    const values = { date: Unit.time() };
    const paint = async (b: any) =>
      JSON.stringify(await b.toDisplayList({ w: 300, h: 200 }), (k, v) =>
        k === "id" ? undefined : v
      );
    const built = chart(typed(rows, { values }))
      .flow(group({ by: "s" }))
      .mark(ribbon({ x: "date", h: "n", fill: "s", opacity: 0.5 }).name("areas"))
      .layer(
        chart(typed(rows, { values }))
          .flow(group({ by: "s" }))
          .mark(line({ x: "date", y: "n", stroke: "s" }).label("s"))
      );
    const doc = await built.toJSON();
    validateDoc(doc, "shape-form ribbon and line");
    const text = JSON.stringify(doc);
    check(
      "the shape form writes its position channels, and the data its types",
      text.includes('"x":"date"') &&
        text.includes('"h":"n"') &&
        text.includes('"y":"n"') &&
        text.includes('"values":{"date":{"HasUnit":'),
      text.slice(0, 400)
    );
    const rebuilt = Serialize.buildIR(JSON.parse(text));
    check(
      "a shape-form ribbon and line round-trip",
      JSON.stringify(await rebuilt.toJSON()) === text
    );
    const original = await paint(built);
    check(
      "a rebuilt shape-form chart draws what the original draws",
      original === (await paint(rebuilt)) && original.includes('"path"'),
      original.slice(0, 200)
    );
  }

  // A `.layer(line())` chart still resolves and its `.toJSON()` (the
  // producer tier's ChartBuilder) round-trips through fromJSON.
  {
    const built = chart(connectData)
      .flow(scatter({ by: "g", x: "a", y: "b" }))
      .mark(circle({ r: 4 }).name("pts"));
    const doc = await built.toJSON();
    validateDoc(doc, "layer() producer tier");
    const rebuilt = Serialize.buildIR(doc);
    const doc2 = await rebuilt.toJSON();
    check(
      "round-trip preserves mark.name",
      (doc2.root as Frontend.ChartIR).mark.name ===
        (doc.root as Frontend.ChartIR).mark.name
    );
  }

  // A relational mark over rows fuses into a layer, so `.mark(line(...))`
  // returns a LayerBuilder, which has no `.name()` or `.zOrder()` in JS. A
  // named or ordered fused chart in the IR (Python can emit one) must fail
  // with the one clear error, for both modifiers, not a TypeError.
  {
    const rows = [
      { x: 1, y: 2 },
      { x: 2, y: 3 },
    ];
    const fusedJS = chart(rows)
      .flow(scatter({ x: "x", y: "y" }))
      .mark(line({}));
    check(
      "JS: a fused relational chart has no .name() or .zOrder()",
      typeof fusedJS.name !== "function" &&
        typeof fusedJS.zOrder !== "function"
    );
    const ir = {
      type: "chart",
      data: { type: "table", id: "t0" },
      operators: [{ type: "scatter", x: "x", y: "y" }],
      mark: { type: "line" },
      options: {},
    };
    for (const [label, extra] of [
      ["name", { name: "trend" }],
      ["zOrder", { zOrder: 1 }],
    ] as const) {
      let message = "";
      try {
        Serialize.buildIR(irDoc({ ...ir, ...extra } as any, { t0: rows }));
      } catch (e) {
        message = e instanceof Error ? e.message : String(e);
      }
      check(
        `fused line chart with ${label} throws the fused-layer error`,
        message.includes("fuses into a layer"),
        message || "did not throw"
      );
    }
  }

  // -------------------------------------------------------------------------
  // The deserializer's factory table agrees with the descriptor table: every
  // descriptor has a factory, and every factory has a descriptor (#691).
  // -------------------------------------------------------------------------
  {
    // Wire types the descriptor table declares that `mapMark` rebuilds
    // structurally rather than through a factory.
    const STRUCTURAL = new Set(["mark-fn"]);
    const kinds = Object.keys(
      Frontend.DESCRIPTOR_TABLES
    ) as Frontend.ConstructKind[];
    // A constraint is its own namespace (`position` is also a combinator),
    // rebuilt from CONSTRAINT_FACTORIES, never from FACTORIES.
    const factoryOf = (kind: Frontend.ConstructKind, type: string) =>
      kind === "constraint"
        ? (Serialize.CONSTRAINT_FACTORIES as Record<string, unknown>)[type]
        : Serialize.FACTORIES[type];
    const tables = kinds
      .filter((kind) => kind !== "constraint")
      .map((kind) => Frontend.DESCRIPTOR_TABLES[kind]);
    const missing: string[] = [];
    for (const kind of kinds) {
      for (const type of Object.keys(Frontend.DESCRIPTOR_TABLES[kind])) {
        if (STRUCTURAL.has(type)) continue;
        const built =
          kind === "operator" &&
          Object.hasOwn(Serialize.OPERATOR_BUILDERS, type);
        if (!built && typeof factoryOf(kind, type) !== "function") {
          missing.push(`${kind} ${type}`);
        }
      }
    }
    check(
      "every descriptor has a deserializer factory",
      missing.length === 0,
      missing.join(", ")
    );
    // The entries of a factory map that no descriptor table declares.
    const orphans = (map: object, tables: object[]) =>
      Object.keys(map).filter((type) => !tables.some((t) => Object.hasOwn(t, type)));
    for (const [what, map, inTables] of [
      ["deserializer factory", Serialize.FACTORIES, tables],
      ["constraint factory", Serialize.CONSTRAINT_FACTORIES, [Frontend.CONSTRAINTS]],
      ["hand-written operator builder", Serialize.OPERATOR_BUILDERS, [Frontend.OPERATORS]],
    ] as const) {
      const found = orphans(map, [...inTables]);
      check(
        `every ${what} has a descriptor`,
        found.length === 0,
        found.join(", ")
      );
    }
    // Each constraint kind round-trips through the registry: a document with
    // one such clause validates, and rebuilds and lays out.
    const withClause = (
      clause: Record<string, unknown>,
      // nest sizes its outer ref from its inner one.
      outer: Record<string, unknown> = { w: 10, h: 20 }
    ) => ({
      irVersion: 0,
      ir: "gofish-frontend",
      root: {
        type: "layer",
        __combinator: true,
        options: {},
        children: [
          { type: "rect", ...outer, name: "a" },
          { type: "rect", w: 30, h: 40, name: "b" },
        ],
        relate: {
          scope: "r1",
          clauses: [
            {
              ...clause,
              refs: [
                { type: "ref", selection: "a", scope: "r1" },
                { type: "ref", selection: "b", scope: "r1" },
              ],
            },
          ],
        },
      },
    });
    const CLAUSES: Record<string, Record<string, unknown>> = {
      align: { type: "align", options: { y: "middle" } },
      distribute: { type: "distribute", options: { dir: "x", spacing: 4 } },
      position: { type: "position", options: { x: 5, y: 0 } },
      nest: { type: "nest", options: { x: 2 } },
      zAbove: { type: "zAbove" },
      zBelow: { type: "zBelow" },
    };
    check(
      "the round-trip clauses cover every constraint kind",
      JSON.stringify(Object.keys(CLAUSES).sort()) ===
        JSON.stringify(Object.keys(Frontend.CONSTRAINTS).sort())
    );
    for (const [type, clause] of Object.entries(CLAUSES)) {
      const doc = withClause(clause, type === "nest" ? { h: 20 } : undefined);
      const valid = Frontend.validate(doc as any);
      let drawn = "";
      try {
        const dl = await (Serialize.buildIR(doc as any) as any).toDisplayList(
          {}
        );
        drawn = JSON.stringify(dl).includes('"rect"') ? "ok" : "no rects";
      } catch (e) {
        drawn = (e as Error).message;
      }
      check(
        `a ${type} constraint validates, rebuilds and lays out`,
        valid.valid && drawn === "ok",
        JSON.stringify({ errors: (valid as any).errors, drawn })
      );
      const spec = Serialize.rebuild(
        "constraint",
        type,
        (clause.options ?? {}) as Record<string, any>,
        { children: [{}, {}] }
      );
      check(
        `rebuild("constraint", "${type}") is a ${type} constraint`,
        spec?.type === type,
        JSON.stringify(spec?.type)
      );
    }
    let unknownError = "";
    try {
      await (
        Serialize.buildIR(withClause({ type: "squash", options: {} }) as any) as any
      ).toDisplayList({});
    } catch (e) {
      unknownError = (e as Error).message;
    }
    check(
      "an unknown constraint type throws, naming it",
      unknownError.includes('unknown constraint type "squash"'),
      unknownError
    );
    // The combinator form of group and table takes no `by`: `group({}, ...)`
    // emits no options, and validates.
    for (const [name, factory] of [
      ["group", group],
      ["table", table],
    ] as const) {
      const doc = await chart([{ a: 1 }])
        .mark(factory({}, [rect({ w: 4, h: 4 }), rect({ w: 6, h: 6 })]))
        .toJSON();
      validateDoc(doc, `a combinator ${name} with empty options`);
    }
    // geo takes its projection positionally and the rest as options.
    const geoWindow: { lon: [number, number]; lat: [number, number] } = {
      lon: [-170, -30],
      lat: [-60, 75],
    };
    const geoRebuilt = Serialize.rebuild("coord", "geo", {
      projection: "mercator",
      ...geoWindow,
    });
    const geoDirect = GoFish.Coord.geo("mercator", geoWindow);
    check(
      "a rebuilt geo keeps its lon/lat window",
      JSON.stringify(geoRebuilt.coordinates) ===
        JSON.stringify(geoDirect.coordinates)
    );
    check(
      "a rebuilt geo projects with its projection",
      JSON.stringify(geoRebuilt.transform([-100, 40])) ===
        JSON.stringify(geoDirect.transform([-100, 40]))
    );
    let missingProjection = "";
    try {
      Serialize.rebuild("coord", "geo", geoWindow);
    } catch (e) {
      missingProjection = (e as Error).message;
    }
    check(
      "a missing required positional field throws, naming it",
      missingProjection === 'coord geo: missing required field "projection"',
      missingProjection
    );
    check(
      "rebuild is kind-checked (no operator `layer`)",
      Serialize.rebuild("operator", "layer", {}) === undefined
    );
  }

  // -------------------------------------------------------------------------
  // toJSON keeps only the keys a construct's descriptor declares (#691).
  // -------------------------------------------------------------------------
  {
    const rows = [{ k: "a", v: 1 }];
    const doc = await chart(rows)
      .flow(spread({ by: "k", dir: "x", bogus: 1, label: false } as any))
      .mark(
        circle({
          r: 3,
          rx: "v",
          bogus: 0.5,
          fillOpacity: 0.6,
          debug: false,
          opacity: (d: any) => d.v,
        } as any)
      )
      .toJSON();
    const op = (doc.root as any).operators[0];
    const mark = (doc.root as any).mark;
    check("unknown operator key is dropped", !("bogus" in op));
    check(
      "operator base field `label` is kept",
      op.label === false && op.by === "k"
    );
    check(
      "unknown leaf-mark keys are dropped",
      !("rx" in mark) && !("bogus" in mark)
    );
    check("leaf-mark base field `debug` is kept", mark.debug === false);
    check("a callback channel is dropped", !("opacity" in mark));
    check(
      "declared leaf-mark keys are kept",
      mark.r === 3 && mark.fillOpacity === 0.6
    );

    const combDoc = await chart(rows)
      .mark(spread({ dir: "x", spacing: 4, bogus: 1 } as any, [rect({ w: 4, h: 4 })]))
      .toJSON();
    const comb = (combDoc.root as any).mark;
    check(
      "unknown combinator option is dropped",
      comb.options.spacing === 4 && !("bogus" in comb.options)
    );

    const undeclared: any = Serialize.withWire(async () => undefined, {
      type: "not-a-construct",
      opts: {},
    });
    let message = "";
    try {
      await chart(rows).mark(undeclared).toJSON();
    } catch (e) {
      message = e instanceof Error ? e.message : String(e);
    }
    check(
      "a mark type with no descriptor has no IR form",
      message.includes("no leaf-mark descriptor"),
      message || "did not throw"
    );
  }

  console.log("\n# Python lambda sentinels nested in operator options (#937)");
  {
    // Python emits `{__gofish_lambda: id}` wherever a callable sat in an
    // option, e.g. inside scatter's `dims`. The deserializer turns it into an
    // accessor that calls the bridge, in operator options as in mark options.
    const spec = { type: "scatter", dims: { x: { __gofish_lambda: "px" } } };
    let message = "";
    try {
      Serialize.mapOperator(spec);
    } catch (e) {
      message = e instanceof Error ? e.message : String(e);
    }
    check(
      "a nested operator sentinel needs a bridge",
      message.includes("no DeriveBridge"),
      message || "did not throw"
    );
    const calls: string[] = [];
    const bridge = accessorBridge((id, rows) => {
      calls.push(id);
      return rows.map((r) => r.a);
    });
    const op = Serialize.mapOperator(spec, bridge);
    await chart([{ a: 1 }, { a: 2 }])
      .flow(op)
      .mark(circle({ r: 2 }))
      .toDisplayList({ w: 100, h: 100 });
    check(
      "a nested operator sentinel becomes an accessor that calls the bridge",
      calls.length > 0 && calls.every((id) => id === "px"),
      JSON.stringify(calls)
    );
  }

  console.log("\n# Python accessors in size and position channels (#1080)");
  {
    // A Python lambda reaches JS as an accessor with a batch form. The mark
    // and operator factories resolve it over the rows before inference, one
    // bridge call per accessor, so size and position channels read numbers.
    const rows = [
      { k: "a", v: 1 },
      { k: "b", v: 3 },
    ];
    const rectsOf = (dl: any): { w: number; h: number }[] => {
      const out: { w: number; h: number }[] = [];
      const walk = (it: any) => {
        if (it.kind === "rect") out.push({ w: it.w, h: it.h });
        for (const c of it.children ?? []) walk(c);
      };
      dl.items.forEach(walk);
      return out;
    };
    const bars = (h: unknown) =>
      chart(rows)
        .flow(spread({ by: "k", dir: "x" }))
        .mark(rect({ w: 10, h } as any))
        .toDisplayList({ w: 100, h: 100 });
    const expected = rectsOf(await bars("v"));
    const sameAs = (got: { w: number; h: number }[]) =>
      got.length === expected.length &&
      got.every(
        (r, i) =>
          Math.abs(r.w - expected[i].w) < 1e-9 &&
          Math.abs(r.h - expected[i].h) < 1e-9
      );
    const calls: string[] = [];
    const bridge = accessorBridge((id, batch) => {
      calls.push(id);
      return batch.map((r) => r.v);
    });
    const ir = {
      type: "chart",
      data: { type: "table", id: "t0" },
      operators: [{ type: "spread", by: "k", dir: "x" }],
      mark: { type: "rect", w: 10, h: { __gofish_lambda: "hv" } },
    } as any;
    const fromPython = rectsOf(
      await Serialize.buildIR(irDoc(ir, { t0: rows }), bridge).toDisplayList({ w: 100, h: 100 })
    );
    check(
      "a bridged h accessor (a Python lambda) draws the same bars as a field",
      sameAs(fromPython) && calls.length > 0,
      JSON.stringify({ fromPython, expected, calls })
    );

    const dimsIR = {
      type: "chart",
      data: { type: "table", id: "t0" },
      operators: [{ type: "spread", by: "k", dir: "x" }],
      mark: {
        type: "rect",
        w: 10,
        dims: { y: { size: { __gofish_lambda: "hv" } } },
      },
    } as any;
    const fromDims = rectsOf(
      await Serialize.buildIR(irDoc(dimsIR, { t0: rows }), bridge).toDisplayList({ w: 100, h: 100 })
    );
    check(
      "a bridged accessor nested in dims draws the same bars as a field",
      sameAs(fromDims),
      JSON.stringify({ fromDims, expected })
    );

    const scatterIR = {
      type: "chart",
      data: { type: "table", id: "t0" },
      operators: [
        {
          type: "scatter",
          by: "k",
          x: { __gofish_lambda: "hv" },
          y: "v",
        },
      ],
      mark: { type: "circle", r: 2 },
    } as any;
    const dl = await Serialize.buildIR(irDoc(scatterIR, { t0: rows }), bridge).toDisplayList({ w: 100, h: 100 });
    const cxs: number[] = [];
    const walk = (it: any) => {
      if (it.kind === "ellipse") cxs.push(it.cx);
      for (const c of it.children ?? []) walk(c);
    };
    dl.items.forEach(walk);
    check(
      "a bridged operator position accessor places the points",
      cxs.length === 2 && cxs.every(Number.isFinite) && cxs[0] < cxs[1],
      JSON.stringify(cxs)
    );
  }

  console.log("\n# a bridged derive's reply carries the types it typed its rows with");
  {
    // A Python derive that returns `typed(rows, values=...)` answers with a
    // table reference that carries the values, as chart data does. The
    // levels order the spread, against the rows' own order.
    const rows = [
      { m: "Feb", n: 2 },
      { m: "Jan", n: 1 },
    ];
    const reply = (values?: Record<string, unknown>) => ({
      async call(_id: string, batch: any[]) {
        return {
          root: { type: "table" as const, id: "r", ...(values && { values }) },
          tables: { r: batch },
        };
      },
    });
    const ir = {
      type: "chart",
      data: { type: "table", id: "t0" },
      options: { axes: false },
      operators: [
        { type: "derive", lambdaId: "d" },
        { type: "spread", by: "m", dir: "x" },
      ],
      mark: { type: "rect", w: 10, h: "n" },
    } as any;
    const hs = async (bridge: any) => {
      const dl = await Serialize.buildIR(irDoc(ir, { t0: rows }), bridge).toDisplayList({ w: 100, h: 100 });
      const out: { x: number; h: number }[] = [];
      const walk = (it: any) => {
        if (it.kind === "rect") out.push({ x: it.x, h: it.h });
        for (const c of it.children ?? []) walk(c);
      };
      dl.items.forEach(walk);
      return out.sort((a, b) => a.x - b.x).map((r) => r.h);
    };
    const levels = { m: { HasLevels: { levels: ["Jan", "Feb"] }, HasOrder: {} } };
    const typedHs = await hs(reply(levels));
    const plainHs = await hs(reply());
    check(
      "the reply's levels order the spread; with no values, the rows' order",
      typedHs[0] < typedHs[1] && plainHs[0] > plainHs[1],
      JSON.stringify({ typedHs, plainHs })
    );
  }

  console.log("\n# An empty chart() scope as a combinator child in a mark position");
  {
    // A chart sits in any mark position by one rule: an empty scope binds
    // the rows of the partition it sits in, as a `spread([...])` child as in
    // `.mark(...)`. Each group's bar chart draws that group's rows, natively
    // and through the IR.
    const rows = [
      { g: "a", q: 1, v: 3 },
      { g: "a", q: 2, v: 5 },
      { g: "b", q: 1, v: 2 },
    ];
    const heights = (dl: any): number[] => {
      const out: number[] = [];
      const walk = (it: any) => {
        if (it.kind === "rect" && it.w === 7) out.push(it.h);
        for (const c of it.children ?? []) walk(c);
      };
      dl.items.forEach(walk);
      return out.sort((x, y) => x - y);
    };
    const c = chart(rows, { axes: false })
      .flow(spread({ by: "g", dir: "x" }))
      .mark(
        spread({ dir: "y" }, [
          chart()
            .flow(spread({ by: "q", dir: "x" }))
            .mark(rect({ w: 7, h: "v" })),
          rect({ w: 20, h: 2 }),
        ])
      );
    const native = heights(await c.toDisplayList({ w: 200, h: 100 }));
    const doc = await c.toJSON();
    const viaIR = heights(
      await Serialize.buildIR(doc).toDisplayList({ w: 200, h: 100 })
    );
    const bars = native.length === 3 && native.every((h) => h > 0);
    check(
      "an empty-scope chart() child of spread([...]) draws its group's rows",
      bars && JSON.stringify(viaIR) === JSON.stringify(native),
      JSON.stringify({ native, viaIR })
    );
  }

  console.log("\n# A chart's data on the wire");
  {
    // A chart with no rows names one shared empty table, and a data shape
    // with no wire form is an error.
    const noRows = await Serialize.toJSON(
      layer([
        chart(null).mark(rect({ w: 4, h: 4 })),
        chart(null).mark(rect({ w: 6, h: 6 })),
      ])
    );
    const ids = (noRows.root as any).children.map((c: any) => c.data.id);
    check(
      "charts with no rows name one shared empty table",
      ids[0] === ids[1] &&
        JSON.stringify(noRows.tables) === JSON.stringify({ [ids[0]]: [] }),
      JSON.stringify(noRows)
    );
    let message = "";
    try {
      await chart({ x: 1 } as any)
        .mark(rect({ w: 4, h: 4 }))
        .toJSON();
    } catch (e) {
      message = e instanceof Error ? e.message : String(e);
    }
    check(
      "an unknown data shape throws",
      message.includes("must be an array of rows"),
      message || "did not throw"
    );
  }

  console.log("\n# A mark applied to its input (`__datum` / `__key`)");
  {
    // A mark function that applies the mark it builds to its own rows,
    // `(d) => circle({...})(d)`: the reply's root is the mark with the rows
    // as `__datum`, and it draws what the JS mark function draws (the
    // field-name fill binds the color scale).
    const rows = [
      { s: "a", v: 1 },
      { s: "b", v: 2 },
      { s: "c", v: 3 },
    ];
    const native = await chart(rows, { axes: false })
      .flow(spread({ by: "s", dir: "x" }))
      .mark((d: any[]) => circle({ r: 2 + d[0].v, fill: "s" })(d))
      .toDisplayList({ w: 200, h: 100 });
    const bridge = {
      async call(_id: string, d: any[]) {
        return {
          root: { type: "circle", r: 2 + d[0].v, fill: "s", __datum: d },
          tables: {},
        };
      },
    };
    const root = {
      type: "chart",
      data: { type: "table", id: "t0" },
      options: { axes: false },
      operators: [{ type: "spread", by: "s", dir: "x" }],
      mark: { type: "mark-fn", lambdaId: "m" },
    };
    const viaIR = await Serialize.buildIR(
      irDoc(root, { t0: rows }),
      bridge
    ).toDisplayList({ w: 200, h: 100 });
    const fills = new Set(
      viaIR.items
        .filter((it: any) => it.kind === "ellipse")
        .map((it: any) => it.style.fill)
    );
    check(
      "a mark applied to a mark function's rows draws as the JS one does",
      fills.size === 3 &&
        itemsJSON(viaIR) === itemsJSON(native),
      JSON.stringify({ fills: [...fills] })
    );

    // A combinator applied to its own rows and a key, in a position that
    // offers other rows, draws from its own, as the JS one does.
    const own = [{ s: "a", v: 30 }];
    const other = [{ s: "z", v: 5 }];
    const nativeLayer = await chart(other, { axes: false })
      .mark(layer([rect({ w: 10, h: "v", fill: "s" })])(own, "a"))
      .toDisplayList({ w: 100, h: 100 });
    const applied = irDoc(
      {
        type: "chart",
        data: { type: "table", id: "t0" },
        options: { axes: false },
        mark: {
          type: "layer",
          __combinator: true,
          children: [{ type: "rect", w: 10, h: "v", fill: "s" }],
          __datum: own,
          __key: "a",
        },
      },
      { t0: other }
    );
    validateDoc(applied, "an applied combinator");
    const appliedDL = await Serialize.buildIR(applied).toDisplayList({
      w: 100,
      h: 100,
    });
    check(
      "an applied combinator draws from its own input, as the JS one does",
      itemsJSON(appliedDL) === itemsJSON(nativeLayer) &&
        itemsJSON(appliedDL).includes('"text":"a"'),
      itemsJSON(appliedDL).slice(0, 300)
    );
  }

  console.log("\n# Refs cross the bridge wherever the input holds them");
  {
    // `resolve` fills each label row's `ref` field with the node it names.
    // The mark function's rows cross with each ref as a `BridgeRef` (its
    // datum beside the rows, in the call's refs), and a reply that places
    // one by its index draws the live ref, as the JS mark function places
    // `r.ref` (#1046).
    const nodes = [
      { id: "a", grp: 0 },
      { id: "b", grp: 1 },
    ];
    const labels = [
      { ref: "a", label: "Alpha" },
      { ref: "b", label: "Bravo" },
    ];
    const nodesTier = () =>
      chart(nodes, { axes: false })
        .flow(scatter({ by: "id", x: "grp", y: "grp" }))
        .mark(circle({ r: 16, fill: "#59a14f" }).name("nodes"));
    const native = await nodesTier()
      .layer(
        chart(labels)
          .flow(resolve(["ref"], { from: selectAll("nodes") }))
          .mark((rows: any[]) =>
            layer(
              rows.map((r) =>
                spread({ dir: "x", spacing: 6 }, [
                  r.ref,
                  text({ text: r.label }),
                ])
              )
            )
          )
      )
      .toDisplayList({ w: 300, h: 200 });
    const doc = await Serialize.toJSON(
      nodesTier().layer(
        chart(labels)
          .flow(resolve(["ref"], { from: selectAll("nodes") }))
          .mark(rect({ w: 1, h: 1 }))
      )
    );
    (doc.root as any).tiers[1].mark = { type: "mark-fn", lambdaId: "m" };
    let sent: any[] = [];
    let sentRefs: any[] = [];
    const bridge = {
      async call(_id: string, rows: any[], refs: any[]) {
        sent = rows;
        sentRefs = refs;
        return {
          root: {
            type: "layer",
            __combinator: true,
            options: {},
            children: rows.map((r) => ({
              type: "spread",
              __combinator: true,
              options: { dir: "x", spacing: 6 },
              children: [
                { type: "ref", __inputRef: r.ref.index },
                { type: "text", text: r.label },
              ],
            })),
          },
          tables: {},
        };
      },
    };
    const viaIR = await Serialize.buildIR(doc, bridge).toDisplayList({
      w: 300,
      h: 200,
    });
    check(
      "a ref in a row's field crosses as a BridgeRef, its datum in the refs",
      sent.length === 2 &&
        sent[0].ref instanceof Serialize.BridgeRef &&
        sent[0].ref.index === 0 &&
        sent[1].ref.index === 1 &&
        Object.keys(sent[0]).join() === "ref,label" &&
        JSON.stringify(sentRefs[1]) === JSON.stringify([nodes[1]]) &&
        sent[0].label === "Alpha",
      JSON.stringify({ sent, sentRefs })
    );
    check(
      "a reply that places a row's ref draws as the JS mark function does",
      itemsJSON(viaIR) === itemsJSON(native) && itemsJSON(viaIR).includes("Bravo"),
      itemsJSON(viaIR).slice(0, 300)
    );
  }

  console.log("\n# A reply hands the refs it was given back");
  {
    // `resolve` fills each edge's `source` and `target` with nodes; a derive
    // that keeps some of the rows answers with the refs by index, and they
    // draw as the live refs, as the JS derive's rows do.
    const nodes = [
      { id: "a", x: 0, y: 0 },
      { id: "b", x: 1, y: 2 },
      { id: "c", x: 2, y: 0 },
    ];
    const edges = [
      { source: "a", target: "b" },
      { source: "b", target: "c" },
      { source: "c", target: "a" },
    ];
    const graph = (keep: any) =>
      chart(nodes, { axes: false })
        .flow(scatter({ by: "id", x: "x", y: "y" }))
        .mark(circle({ r: 5 }).name("nodes"))
        .layer(
          chart(edges)
            .flow(
              resolve(["source", "target"], { from: selectAll("nodes") }),
              keep
            )
            .mark(line({ from: "source", to: "target" }))
        );
    const native = await graph(
      derive((rows: any[]) => rows.slice(0, 2))
    ).toDisplayList({ w: 200, h: 200 });
    const doc = await Serialize.toJSON(graph(filter(() => true)));
    const ops = (doc.root as any).tiers[1].operators;
    ops[ops.length - 1] = { type: "derive", lambdaId: "keep" };
    let sentRefs: any[] = [];
    let sent: any[] = [];
    const viaIR = await Serialize.buildIR(doc, {
      async call(_id: string, rows: any[], refs: any[]) {
        sent = rows;
        sentRefs = refs;
        return {
          root: { type: "table" as const, id: "r" },
          tables: { r: rows.slice(0, 2) },
        };
      },
    }).toDisplayList({ w: 200, h: 200 });
    check(
      "a node a call holds many times crosses once",
      sentRefs.length === 3 &&
        sent[0].target === sent[1].source &&
        sent[2].target === sent[0].source,
      JSON.stringify({ sent, sentRefs })
    );
    // A connector's item holds its live refs, so it is compared by its
    // drawing.
    const drawing = (dl: any) =>
      JSON.stringify(dl.items, (k, v) =>
        k === "id" || k === "datum" ? undefined : v
      );
    check(
      "a derive's reply that keeps its refs draws as the JS derive does",
      drawing(viaIR) === drawing(native) &&
        viaIR.items.length === native.items.length,
      drawing(viaIR).slice(0, 300)
    );
  }

  console.log("\n# A Python `zOrder` function");
  {
    // `zOrder: {__gofish_lambda}` is called through the bridge once with the
    // input of every mark instance the spread applies the mark to, and gives
    // each instance the value a JS `.zOrder((d) => ...)` gives it.
    const rows = [
      { s: "a", v: 3 },
      { s: "b", v: 2 },
      { s: "c", v: 1 },
    ];
    const z = (d: any[]) => (d[0].s === "a" ? 1 : 0);
    const native = await chart(rows, { axes: false })
      .flow(spread({ by: "s", dir: "x", spacing: -5 }))
      .mark(rect({ w: 10, h: "v", fill: "s" }).zOrder(z))
      .toDisplayList({ w: 100, h: 100 });
    const doc = irDoc(
      {
        type: "chart",
        data: { type: "table", id: "t0" },
        options: { axes: false },
        operators: [{ type: "spread", by: "s", dir: "x", spacing: -5 }],
        mark: {
          type: "rect",
          w: 10,
          h: "v",
          fill: "s",
          zOrder: { __gofish_lambda: "z" },
        },
      },
      { t0: rows }
    );
    validateDoc(doc, "a mark whose zOrder is a Python function");
    let calls = 0;
    const viaIR = await Serialize.buildIR(
      doc,
      accessorBridge((_id, inputs) => {
        calls += 1;
        return inputs.map(z);
      })
    ).toDisplayList({ w: 100, h: 100 });
    const unordered = await chart(rows, { axes: false })
      .flow(spread({ by: "s", dir: "x", spacing: -5 }))
      .mark(rect({ w: 10, h: "v", fill: "s" }))
      .toDisplayList({ w: 100, h: 100 });
    const fills = viaIR.items.map((it: any) => it.style?.fill);
    check(
      "a Python zOrder function orders paint as the JS one does",
      calls === 1 &&
        itemsJSON(viaIR) === itemsJSON(native) &&
        itemsJSON(native) !== itemsJSON(unordered),
      JSON.stringify({ calls, fills })
    );
    const bad = Frontend.validate(
      irDoc(
        { ...doc.root, mark: { ...doc.root.mark, zOrder: { fn: "z" } } },
        { t0: rows }
      )
    );
    check(
      "a zOrder that is neither a number nor a bridge handle is rejected",
      !bad.valid
    );
    // A mark inside a mark that wraps it (a combinator's child, a mark
    // applied to a fixed input) is still resolved once for every input.
    const nativeLayered = await chart(rows, { axes: false })
      .flow(spread({ by: "s", dir: "x", spacing: -5 }))
      .mark(layer([rect({ w: 10, h: "v", fill: "s" }).zOrder(z)]))
      .toDisplayList({ w: 100, h: 100 });
    const layered = irDoc(
      {
        ...doc.root,
        mark: {
          type: "layer",
          __combinator: true,
          options: {},
          children: [doc.root.mark],
        },
      },
      { t0: rows }
    );
    calls = 0;
    const layeredViaIR = await Serialize.buildIR(
      layered,
      accessorBridge((_id, inputs) => {
        calls += 1;
        return inputs.map(z);
      })
    ).toDisplayList({ w: 100, h: 100 });
    check(
      "a Python zOrder on a combinator's child is one call for every input",
      calls === 1 && itemsJSON(layeredViaIR) === itemsJSON(nativeLayered),
      JSON.stringify({ calls })
    );
    const applied = irDoc(
      { ...doc.root, mark: { ...doc.root.mark, __datum: [rows[0]] } },
      { t0: rows }
    );
    const inputs: unknown[][] = [];
    await Serialize.buildIR(
      applied,
      accessorBridge((_id, batch) => {
        inputs.push(batch);
        return batch.map(z);
      })
    ).toDisplayList({ w: 100, h: 100 });
    check(
      "a Python zOrder on a mark applied to its input is one call",
      inputs.length === 1 && inputs[0].length === 1,
      JSON.stringify(inputs)
    );
  }

  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("Test runner crashed:", err);
  process.exit(1);
});
