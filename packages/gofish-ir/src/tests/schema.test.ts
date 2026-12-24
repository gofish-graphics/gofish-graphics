/**
 * Tests for the frontend-IR schema + validator.
 *
 * Runnable as a script: `pnpm --filter gofish-ir test`. Uses plain assertions
 * + console.log to match the gofish-graphics test convention (tsx-runnable,
 * no test framework dep). Exits with code 1 on any failure.
 */

import {
  allExamples,
  validate,
  checkStrategy,
  checkStructBinning,
  checkPartition,
  checkOption,
  encodeIR,
  decodeNonFinite,
  FRONTEND_IR_JSON_SCHEMA,
  COMBINATOR_MARKS,
  acceptedFields,
  type FrontendIRDocument,
} from "../frontend/index.js";
import { encodeNonFinite } from "../frontend/nonFinite.js";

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

// ---------------------------------------------------------------------------
// Examples accept
// ---------------------------------------------------------------------------

console.log("\n# Examples validate");
for (const { name, doc } of allExamples) {
  const r = validate(doc);
  check(
    `${name} accepts`,
    r.valid,
    r.valid ? undefined : JSON.stringify(r.errors)
  );
}

// ---------------------------------------------------------------------------
// Targeted rejections
// ---------------------------------------------------------------------------

console.log("\n# Rejections (structural)");

check(
  "non-object root is rejected",
  !validate(null as unknown as FrontendIRDocument).valid
);

check(
  "missing irVersion is rejected",
  !validate({
    ir: "gofish-frontend",
    root: {
      type: "chart",
      data: { type: "table", id: "t0" },
      mark: { type: "rect" },
    },
  } as unknown as FrontendIRDocument).valid
);

check(
  "wrong irVersion is rejected",
  !validate({
    irVersion: 1,
    ir: "gofish-frontend",
    root: {
      type: "chart",
      data: { type: "table", id: "t0" },
      mark: { type: "rect" },
    },
  } as unknown as FrontendIRDocument).valid
);

check(
  "wrong ir name is rejected",
  !validate({
    irVersion: 0,
    ir: "gofish-runtime",
    root: {
      type: "chart",
      data: { type: "table", id: "t0" },
      mark: { type: "rect" },
    },
  } as unknown as FrontendIRDocument).valid
);

check(
  "a table reference carries the column types its rows were typed with",
  validate({
    irVersion: 0,
    ir: "gofish-frontend",
    root: {
      type: "chart",
      data: {
        type: "table",
        id: "t0",
        values: { date: { HasUnit: { unit: "instant", zone: "UTC" } } },
      },
      mark: { type: "rect" },
    },
    tables: { t0: [] },
  } as unknown as FrontendIRDocument).valid &&
    !validate({
      irVersion: 0,
      ir: "gofish-frontend",
      root: {
        type: "chart",
        data: { type: "table", id: "t0", values: { date: "USD" } },
        mark: { type: "rect" },
      },
      tables: { t0: [] },
    } as unknown as FrontendIRDocument).valid
);

check(
  "unknown root type is rejected",
  !validate({
    irVersion: 0,
    ir: "gofish-frontend",
    root: { type: "frobnicator", mark: { type: "rect" } },
  } as unknown as FrontendIRDocument).valid
);

check(
  "missing mark on chart is rejected",
  !validate({
    irVersion: 0,
    ir: "gofish-frontend",
    root: { type: "chart", data: { type: "table", id: "t0" } },
  } as unknown as FrontendIRDocument).valid
);

check(
  "unknown mark type is rejected",
  !validate({
    irVersion: 0,
    ir: "gofish-frontend",
    root: {
      type: "chart",
      data: { type: "table", id: "t0" },
      mark: { type: "wormhole" },
    },
  } as unknown as FrontendIRDocument).valid
);

check(
  "unknown operator type is rejected",
  !validate({
    irVersion: 0,
    ir: "gofish-frontend",
    root: {
      type: "chart",
      data: { type: "table", id: "t0" },
      operators: [{ type: "evaporate" }],
      mark: { type: "rect" },
    },
  } as unknown as FrontendIRDocument).valid
);

check(
  "ref without selection is rejected",
  !validate({
    irVersion: 0,
    ir: "gofish-frontend",
    root: {
      type: "chart",
      data: { type: "table", id: "t0" },
      mark: { type: "ref" },
    },
  } as unknown as FrontendIRDocument).valid
);

check(
  "combinator mark with non-array children is rejected",
  !validate({
    irVersion: 0,
    ir: "gofish-frontend",
    root: {
      type: "chart",
      data: { type: "table", id: "t0" },
      mark: {
        type: "layer",
        __combinator: true,
        children: "not an array",
      },
    },
  } as unknown as FrontendIRDocument).valid
);

// A root holds anything a mark position holds, by one rule (#1181).
const doc = (root: unknown) =>
  ({
    irVersion: 0,
    ir: "gofish-frontend",
    root,
    tables: { t0: [] },
  }) as FrontendIRDocument;

// A combinator's options may be left out unless it needs one of them:
// today only `attach` does, the edge its contents go on.
const NEEDS_OPTIONS: Record<string, string> = { attach: "at" };
for (const type of Object.keys(COMBINATOR_MARKS)) {
  const required = Object.entries(acceptedFields("combinator-mark", type)!)
    .filter(([, f]) => f.required)
    .map(([k]) => k);
  check(
    `a combinator ${type} requires ${NEEDS_OPTIONS[type] ?? "no option"}`,
    required.join(", ") === (NEEDS_OPTIONS[type] ?? ""),
    required.join(", ")
  );
}
check(
  "an attach with no `at` is rejected",
  !validate(
    doc({ type: "attach", __combinator: true, children: [{ type: "rect" }] })
  ).valid
);
check(
  "an attach with an `at` validates",
  validate(
    doc({
      type: "attach",
      __combinator: true,
      options: { at: "x-end" },
      children: [{ type: "rect" }],
    })
  ).valid
);
for (const type of ["group", "table"]) {
  check(
    `a combinator ${type} with no options validates (only the operator form splits by its by)`,
    validate(doc({ type, __combinator: true, children: [{ type: "rect" }] }))
      .valid
  );
}

check(
  "a leaf mark, a combinator mark and a chain each accept as the root",
  validate(doc({ type: "rect", w: 4, h: 4 })).valid &&
    validate(
      doc({ type: "layer", __combinator: true, children: [{ type: "rect" }] })
    ).valid &&
    validate(
      doc({
        type: "layer-chain",
        tiers: [
          {
            type: "chart",
            data: { type: "table", id: "t0" },
            mark: { type: "rect" },
          },
          { type: "text", text: "caption" },
        ],
      })
    ).valid
);

check(
  "a chain whose first tier is not a chart is rejected",
  !validate(
    doc({
      type: "layer-chain",
      tiers: [{ type: "rect" }, { type: "rect" }],
    })
  ).valid
);

check(
  "a chain of one tier is rejected",
  !validate(
    doc({
      type: "layer-chain",
      tiers: [
        {
          type: "chart",
          data: { type: "table", id: "t0" },
          mark: { type: "rect" },
        },
      ],
    })
  ).valid
);

check(
  "a document's tables must be arrays of rows",
  validate({
    ...doc({
      type: "chart",
      data: { type: "table", id: "t0" },
      mark: { type: "rect" },
    }),
    tables: { t0: [{ x: 1 }] },
  }).valid &&
    !validate({
      ...doc({
        type: "chart",
        data: { type: "table", id: "t0" },
        mark: { type: "rect" },
      }),
      tables: { t0: { x: 1 } },
    } as unknown as FrontendIRDocument).valid
);

// ---------------------------------------------------------------------------
// Unknown fields are rejected
// ---------------------------------------------------------------------------

console.log("\n# Unknown fields are rejected");

check(
  "unknown root field rejected",
  !validate({
    irVersion: 0,
    ir: "gofish-frontend",
    root: {
      type: "chart",
      data: { type: "table", id: "t0" },
      mark: { type: "rect" },
    },
    extraTopLevel: "no",
  } as unknown as FrontendIRDocument).valid
);

check(
  "unknown chart field rejected",
  !validate({
    irVersion: 0,
    ir: "gofish-frontend",
    root: {
      type: "chart",
      data: { type: "table", id: "t0" },
      mark: { type: "rect" },
      unexpected: 1,
    },
  } as unknown as FrontendIRDocument).valid
);

check(
  "an unknown leaf-mark field is rejected",
  !validate({
    irVersion: 0,
    ir: "gofish-frontend",
    root: {
      type: "chart",
      data: { type: "table", id: "t0" },
      mark: {
        type: "rect",
        h: "count",
        w: 5,
        fill: "red",
        customChannel: "foo",
      },
    },
  } as unknown as FrontendIRDocument).valid
);

// ---------------------------------------------------------------------------
// Per-operator validation (P6)
// ---------------------------------------------------------------------------

console.log("\n# Per-operator field validation");

function chart(operators: any[], mark: any = { type: "rect" }) {
  return {
    irVersion: 0,
    ir: "gofish-frontend",
    root: { type: "chart", data: { type: "table", id: "t0" }, operators, mark },
    tables: { t0: [] },
  } as unknown as FrontendIRDocument;
}

// A mark position may hold a whole chart (#1180): as a chart's mark and as a
// combinator child, by one rule. A layer of charts is the `layer` combinator
// with chart children.
const nestedChart = {
  type: "chart",
  data: { type: "previous-tier" },
  mark: { type: "petal", w: "count" },
};
const layerOfCharts = {
  type: "layer",
  __combinator: true,
  children: [
    nestedChart,
    {
      type: "chart",
      data: { type: "table", id: "t0" },
      mark: { type: "rect" },
    },
  ],
};
check(
  "a nested chart as a chart's mark accepts",
  validate(chart([], nestedChart)).valid
);
check(
  "a nested chart and a layer of charts as combinator children accept",
  validate(
    chart([], {
      type: "layer",
      __combinator: true,
      children: [{ type: "rect" }, nestedChart, layerOfCharts],
    })
  ).valid
);
check(
  "a layer of charts as a chart's mark accepts",
  validate(chart([], layerOfCharts)).valid
);
check(
  "a nested chart with no mark is rejected",
  !validate(chart([], { type: "chart", data: { type: "table", id: "t0" } }))
    .valid
);
// A `.layer(...)` chain sits in a mark position by the same rule as a chart
// (#1181): as a chart's mark and as a combinator child.
const chain = {
  type: "layer-chain",
  tiers: [
    {
      type: "chart",
      data: { type: "previous-tier" },
      operators: [{ type: "spread", by: "site", dir: "x" }],
      mark: { type: "rect", h: "yield" },
    },
    {
      type: "chart",
      data: { type: "previous-tier" },
      mark: { type: "line" },
    },
  ],
};
check("a chain as a chart's mark accepts", validate(chart([], chain)).valid);
check(
  "a chain as a combinator child accepts",
  validate(
    chart([], {
      type: "layer",
      __combinator: true,
      children: [{ type: "rect" }, chain],
    })
  ).valid
);
{
  const nestedRows = chart([], {
    type: "chart",
    data: { type: "table", id: "t1" },
    mark: { type: "rect" },
  }) as any;
  check(
    "a nested chart with rows of its own names a table",
    validate({ ...nestedRows, tables: { t0: [], t1: [] } }).valid
  );
  // A chart's table, at any depth, must be one of the document's tables.
  const missing = validate(nestedRows);
  check(
    "a chart naming a table the document does not hold is rejected",
    !missing.valid &&
      missing.errors.some(
        (e) => e.path === "$.root.mark.data.id" && /"t1"/.test(e.message)
      ),
    JSON.stringify(missing)
  );
  check(
    "a document with no tables naming a table is rejected",
    !validate({ ...nestedRows, tables: undefined }).valid
  );
}

check(
  "spread with valid dir accepts",
  validate(chart([{ type: "spread", by: "lake", dir: "x" }])).valid
);

// `dir` names an axis the way the enclosing coordinate space does (#838), so
// the wire accepts any name; an undeclared one is a render-time error.
check(
  "spread with a coord-declared dir accepts",
  validate(chart([{ type: "spread", by: "lake", dir: "theta" }])).valid
);

check(
  "spread with non-string dir rejected",
  !validate(chart([{ type: "spread", by: "lake", dir: 0 }])).valid
);

check(
  "rect with dims (value and interval) accepts",
  validate(
    chart([], {
      type: "rect",
      dims: { theta: { size: { type: "datum", datum: 1 } }, r: "value" },
    })
  ).valid
);

check(
  "scatter with dims accepts",
  validate(
    chart([
      { type: "scatter", dims: { lon: "lon", lat: { min: "a", max: "b" } } },
    ])
  ).valid
);

// `AxisDimsValue` is declared in OPTION_TYPES: an interval is an object like
// any other declared object, so an unknown key and a mistyped anchor are both
// rejected.
check(
  "scatter dims interval with a non-anchor key rejected",
  !validate(chart([{ type: "scatter", dims: { lon: { width: 2 } } }])).valid
);

check(
  "scatter dims interval with a non-boolean embedded rejected",
  !validate(chart([{ type: "scatter", dims: { lon: { embedded: "yes" } } }]))
    .valid
);

check(
  "scatter dims interval with an untagged object anchor rejected",
  !validate(chart([{ type: "scatter", dims: { lon: { min: { name: "a" } } } }]))
    .valid
);

check(
  "scatter dims with a field(...) value accepts",
  validate(
    chart([
      {
        type: "scatter",
        dims: { lon: { type: "field", name: "lon" }, lat: { size: 4 } },
      },
    ])
  ).valid
);

check(
  "an untagged object in a channel slot rejected",
  !validate(chart([{ type: "scatter", x: { name: "hp" } }])).valid
);

// ChartIR.options is walked against CHART_OPTIONS.
function chartWithOptions(options: unknown) {
  return {
    irVersion: 0,
    ir: "gofish-frontend",
    root: {
      type: "chart",
      data: { type: "table", id: "t0" },
      mark: { type: "rect" },
      options,
    },
    tables: { t0: [] },
  } as unknown as FrontendIRDocument;
}

check(
  "chart options accept every CHART_OPTIONS key",
  validate(
    chartWithOptions({
      w: 400,
      h: 300,
      coord: { type: "polar" },
      scales: { species: { color: { _tag: "palette", values: "tableau10" } } },
      axes: {
        x: { title: "Year", label: { angle: 45 }, side: "end" },
        y: true,
      },
      legend: false,
      padding: 20,
    })
  ).valid
);

check(
  "a scales entry's color is a Color scale: a palette of paints, or a gradient",
  validate(
    chartWithOptions({
      scales: {
        s: {
          color: {
            _tag: "palette",
            values: ["red", { kind: "repeat", unit: { type: "circle", r: 2 } }],
          },
        },
      },
    })
  ).valid &&
    validate(
      chartWithOptions({
        scales: { s: { color: { _tag: "palette", values: { a: "red" } } } },
      })
    ).valid &&
    validate(
      chartWithOptions({
        scales: { s: { color: { _tag: "gradient", stops: ["red", "blue"] } } },
      })
    ).valid
);
check(
  "the chart color option is gone: its range is stated in scales",
  !validate(
    chartWithOptions({ color: { _tag: "palette", values: "tableau10" } })
  ).valid
);
check(
  "a palette with no values, or an unknown scale, is rejected",
  !validate(chartWithOptions({ scales: { s: { color: { _tag: "palette" } } } }))
    .valid &&
    !validate(
      chartWithOptions({ scales: { s: { color: { _tag: "rainbow" } } } })
    ).valid
);

check(
  "a scales entry takes a font range: Font.styles with em sizes, or Font.modular",
  validate(
    chartWithOptions({
      scales: {
        textStyle: {
          font: {
            kind: "styles",
            styles: {
              base: { size: 15, family: "Georgia, serif" },
              title: { size: { type: "length", em: 1.5 }, weight: 600 },
            },
          },
        },
        depth: { font: { kind: "modular", size: 20, ratio: 0.8, min: 10 } },
      },
    })
  ).valid
);
check(
  "a font range of an unknown kind, or a modular with no ratio, is rejected",
  !validate(chartWithOptions({ scales: { d: { font: { kind: "ladder" } } } }))
    .valid &&
    !validate(
      chartWithOptions({
        scales: { d: { font: { kind: "modular", size: 20 } } },
      })
    ).valid
);

check(
  "chart options with a mistyped value rejected",
  !validate(chartWithOptions({ legend: "no" })).valid
);

check(
  "chart options with a bad nested axis option rejected",
  !validate(chartWithOptions({ axes: { x: { side: "left" } } })).valid
);

check(
  "chart options with an unknown key rejected",
  !validate(chartWithOptions({ bogus: 1 })).valid
);

check("chart options must be an object", !validate(chartWithOptions(5)).valid);

// `effect` takes an `Effect` strategy or a list of them; a CSS string, as
// Python can send one, is not an effect.
check(
  "an effect is an Effect strategy or a list of them",
  validate(chartWithOptions({ effect: { kind: "blur", radius: 2 } })).valid &&
    validate(chart([], { type: "rect", effect: [{ kind: "grayscale" }] })).valid
);
check(
  "a string effect is rejected on a chart and on a mark",
  !validate(chartWithOptions({ effect: "blur(2px)" })).valid &&
    !validate(chart([], { type: "rect", effect: "blur(2px)" })).valid
);

check(
  "JSON Schema ChartIR.options is the generated ChartOptions $def or a choice of them",
  (FRONTEND_IR_JSON_SCHEMA as any).$defs.ChartIR.properties.options.anyOf[0]
    .$ref === "#/$defs/ChartOptions" &&
    JSON.stringify(
      Object.keys(
        (FRONTEND_IR_JSON_SCHEMA as any).$defs.ChartOptions.properties
      )
    ) ===
      JSON.stringify([
        "w",
        "h",
        "coord",
        "axes",
        "grid",
        "legend",
        "padding",
        "background",
        "minimize",
        "scales",
        "effect",
      ])
);

check(
  "JSON Schema AxisDimsValue is generated: a channel value or an AxisInterval",
  JSON.stringify((FRONTEND_IR_JSON_SCHEMA as any).$defs.AxisDimsValue.anyOf) ===
    JSON.stringify([
      { $ref: "#/$defs/ChannelValue" },
      { $ref: "#/$defs/AxisInterval" },
    ])
);

check(
  "spread with non-string by rejected",
  !validate(chart([{ type: "spread", by: 123 }])).valid
);

check(
  "stack with valid alignment accepts",
  validate(chart([{ type: "stack", by: "s", dir: "y" }])).valid
);

check(
  "spread with a Spacing.pitch spacing accepts",
  validate(
    chart([
      {
        type: "spread",
        dir: "y",
        spacing: { kind: "pitch", distance: 70, at: "baseline" },
      },
    ])
  ).valid
);

check(
  "spread with an unknown Spacing kind rejected",
  !validate(
    chart([{ type: "spread", dir: "x", spacing: { kind: "contour", gap: 4 } }])
  ).valid
);

check(
  "group without by accepts (each row is its own group)",
  validate(chart([{ type: "group" }])).valid
);

check(
  "group with alignment on both axes accepts",
  validate(chart([{ type: "group", alignment: { x: "middle", y: "start" } }]))
    .valid
);

check(
  "group with an unknown alignment anchor is rejected",
  !validate(chart([{ type: "group", alignment: { x: "left" } }])).valid
);

check(
  "group with by accepts",
  validate(chart([{ type: "group", by: "category" }])).valid
);

check(
  "table with valid by accepts",
  validate(chart([{ type: "table", by: { x: "cat", y: "row" } }])).valid
);

check(
  "table with by missing x is rejected",
  !validate(chart([{ type: "table", by: { y: "row" } }])).valid
);

check(
  "table with by missing y is rejected",
  !validate(chart([{ type: "table", by: { x: "cat" } }])).valid
);

check(
  "table.spacing as number accepts",
  validate(chart([{ type: "table", by: { x: "a", y: "b" }, spacing: 8 }])).valid
);

check(
  "table.spacing as [number, number] accepts",
  validate(chart([{ type: "table", by: { x: "a", y: "b" }, spacing: [4, 6] }]))
    .valid
);

check(
  "table.spacing as wrong shape rejected",
  !validate(
    chart([{ type: "table", by: { x: "a", y: "b" }, spacing: "tight" }])
  ).valid
);

check(
  "log with non-string prefix rejected",
  !validate(chart([{ type: "log", prefix: 5 }])).valid
);

check(
  "filter with a field predicate accepts",
  validate(
    chart([
      {
        type: "filter",
        predicate: { field: "day", between: [100, 120], closed: "right" },
      },
    ])
  ).valid
);

check(
  "filter predicate with a non-numeric bound rejected",
  !validate(
    chart([{ type: "filter", predicate: { field: "day", between: [1, "x"] } }])
  ).valid
);

check(
  "filter predicate with an unknown closed rejected",
  !validate(
    chart([
      {
        type: "filter",
        predicate: { field: "day", between: [1, 2], closed: "open" },
      },
    ])
  ).valid
);

const binBy = (partition: unknown) =>
  chart([
    {
      type: "spread",
      dir: "x",
      by: {
        type: "field",
        name: "d",
        ops: [{ op: "bin", ...(partition === undefined ? {} : { partition }) }],
      },
    },
  ]);
for (const [name, partition] of [
  ["no partition", undefined],
  ["a Calendar value", { kind: "month", every: 3 }],
  ["a week start", { kind: "week", every: 1, start: "sunday" }],
  ["a weekday", { kind: "weekday" }],
  ["a weekday start", { kind: "weekday", start: "sunday" }],
  ["a step", { kind: "step", size: 0.5 }],
  ["a threshold count", { kind: "thresholds", thresholds: 20 }],
  ["threshold edges", { kind: "thresholds", thresholds: [1, 2, 5] }],
  ["a quantile count", { kind: "quantiles", quantiles: 10 }],
  ["quantile probabilities", { kind: "quantiles", quantiles: [0.05, 0.5] }],
] as const) {
  const r = validate(binBy(partition));
  check(
    `bin with ${name} accepts`,
    r.valid,
    r.valid ? undefined : JSON.stringify(r.errors)
  );
}
for (const [name, partition] of [
  ["an unknown kind", { kind: "fortnight" }],
  ["a step with thresholds", { kind: "step", size: 1, thresholds: 10 }],
  ["a non-numeric step", { kind: "step", size: "1" }],
  ["a zero step", { kind: "step", size: 0 }],
  ["a threshold count below 1", { kind: "thresholds", thresholds: 0 }],
  ["a fractional threshold count", { kind: "thresholds", thresholds: 2.5 }],
  ["an empty list of edges", { kind: "thresholds", thresholds: [] }],
  ["a non-numeric edge", { kind: "thresholds", thresholds: [1, "2"] }],
  ["a quantile count below 1", { kind: "quantiles", quantiles: 0 }],
  ["a probability of 0", { kind: "quantiles", quantiles: [0, 0.5] }],
  ["a probability of 1", { kind: "quantiles", quantiles: [0.5, 1] }],
  ["a Calendar value with no kind", { every: 1, start: "sunday" }],
  ["the old untagged Calendar form", { unit: "month", step: 1 }],
  ["a start on a level other than weeks", { kind: "month", start: "sunday" }],
  ["a weekday step", { kind: "weekday", every: 2 }],
  ["the old Calendar step key", { kind: "month", step: 3 }],
  ["a fractional Calendar step", { kind: "month", every: 1.5 }],
  ["the old flat thresholds", 10],
  ["the untagged step", { step: 0.5 }],
  ["the untagged thresholds", { thresholds: 20 }],
  ["a bin of two fields", { kind: "hex", radius: 1 }],
  ["a product of one", [{ kind: "month" }]],
  [
    "a product with a numeric bin",
    [{ kind: "year" }, { kind: "step", size: 1 }],
  ],
] as const) {
  check(`bin with ${name} rejected`, !validate(binBy(partition)).valid);
}
{
  const r = validate(binBy([{ kind: "year" }, { kind: "month", every: 1 }]));
  check(
    "bin with a product of Calendar values accepts",
    r.valid,
    r.valid ? undefined : JSON.stringify(r.errors)
  );
  const chained = validate(
    chart([
      {
        type: "spread",
        dir: "x",
        by: {
          type: "field",
          name: "d",
          ops: [
            { op: "bin", partition: { kind: "year" } },
            { op: "bin", partition: { kind: "month" } },
          ],
        },
      },
    ])
  );
  check(
    "a chain of bins (one op per bin) accepts",
    chained.valid,
    chained.valid ? undefined : JSON.stringify(chained.errors)
  );
}
// The old flat spelling, `{ op: "bin", thresholds: 20 }`, is an unknown key
// on the op: rejected, not read as the default partition.
{
  const flat = {
    type: "field",
    name: "d",
    ops: [{ op: "bin", thresholds: 20 }],
  };
  check(
    "bin with a key beside the partition rejected",
    !validate(chart([{ type: "spread", dir: "x", by: flat }])).valid
  );
  // Where the key's `type` picks its branch, the error names the key.
  const r = validate(chart([{ type: "partition", by: flat, dir: "x" }]));
  check(
    "bin with a key beside the partition rejected, naming the key",
    !r.valid && r.errors.some((e) => e.path.endsWith(".thresholds")),
    JSON.stringify(r)
  );
}
// `median` is a fold, as `mean` is.
{
  const withOp = (op: string) =>
    validate(
      chart([{ type: "spread", dir: "x", by: "k" }], {
        type: "rect",
        h: { type: "field", name: "y", ops: [{ op }] },
      })
    );
  check(
    "a median fold accepts, an unknown fold rejects",
    withOp("median").valid && !withOp("medium").valid,
    JSON.stringify(withOp("median"))
  );
}

// partition's `by`: one binned key with a `dir`, or a binned struct
// (#1059). A key per axis is two partitions on the wire.
const binned = (
  name: string,
  partition: unknown = { kind: "step", size: 1 }
) => ({
  type: "field",
  name,
  ops: [{ op: "bin", partition }],
});
for (const [name, op] of [
  ["one key and a dir", { type: "partition", by: binned("a"), dir: "x" }],
  [
    "a binned struct",
    {
      type: "partition",
      by: {
        type: "struct",
        fields: { x: "a", y: "b" },
        ops: [{ op: "bin", partition: { kind: "hex", radius: 1 } }],
      },
    },
  ],
] as const) {
  const r = validate(chart([op]));
  check(
    `partition with ${name} accepts`,
    r.valid,
    r.valid ? undefined : JSON.stringify(r.errors)
  );
}
check(
  "partition with a struct binned by a field bin rejected",
  !validate(
    chart([
      {
        type: "partition",
        by: {
          type: "struct",
          fields: { x: "a", y: "b" },
          ops: [{ op: "bin", partition: { kind: "step", size: 1 } }],
        },
      },
    ])
  ).valid
);
for (const [name, by] of [
  ["a key per axis", { x: binned("a"), y: binned("b") }],
  ["a string per axis", { x: "a", y: "b" }],
] as const) {
  check(
    `partition with ${name} rejected`,
    !validate(chart([{ type: "partition", by }])).valid
  );
}
// A key's `type` picks the branch it is checked against, so a bad bin
// reports what is wrong with the bin, not that no shape matched.
{
  const r = validate(
    chart([
      {
        type: "partition",
        by: binned("a", { kind: "step", size: "1" }),
        dir: "x",
      },
    ])
  );
  check(
    "partition with a bad bin names the bin",
    !r.valid &&
      r.errors.every(
        (e) => e.path.includes(".by.ops") && !/did not match/.test(e.message)
      ),
    JSON.stringify(r.errors)
  );
}
// A partition is one tagged union: an unknown kind is named at its `kind`.
{
  const r = validate(
    chart([
      {
        type: "partition",
        by: binned("a", { kind: "fortnight" }),
        dir: "x",
      },
    ])
  );
  check(
    "partition with an unknown kind names the kind",
    !r.valid && r.errors.every((e) => e.path.endsWith(".partition.kind")),
    JSON.stringify(r.errors)
  );
}

check(
  "filter without a predicate rejected",
  !validate(chart([{ type: "filter" }])).valid
);

check(
  "derive with non-string lambdaId rejected",
  !validate(chart([{ type: "derive", lambdaId: 42 }])).valid
);

check(
  "scatter with field/literal channel constructors accepts",
  validate(
    chart([
      {
        type: "scatter",
        x: { type: "field", name: "hp" },
        y: { type: "literal", value: 0 },
      },
    ])
  ).valid
);

check(
  "scatter with field missing name rejected",
  !validate(chart([{ type: "scatter", x: { type: "field" } }])).valid
);

check(
  "scatter with literal missing value rejected",
  !validate(chart([{ type: "scatter", x: { type: "literal" } }])).valid
);

console.log("\n# Unknown operator fields are rejected");

check(
  "unknown spread field rejected",
  !validate(chart([{ type: "spread", by: "lake", quux: 1 }])).valid
);

// Per-operator `axes` override — boolean and object forms (matches the
// node-based axis rendering added in main).
console.log("\n# Per-operator axes overrides");

check(
  "spread with axes: true accepts",
  validate(chart([{ type: "spread", by: "lake", dir: "x", axes: true }])).valid
);

check(
  "spread with axes: false accepts",
  validate(chart([{ type: "spread", by: "lake", dir: "x", axes: false }])).valid
);

check(
  "spread with axes object form accepts",
  validate(
    chart([
      {
        type: "spread",
        by: "lake",
        dir: "x",
        axes: { x: false, y: { title: "Count" } },
      },
    ])
  ).valid
);

check(
  "stack with axes accepts",
  validate(chart([{ type: "stack", by: "s", dir: "y", axes: { y: true } }]))
    .valid
);

check(
  "scatter with axes accepts",
  validate(
    chart([{ type: "scatter", x: "hp", y: "mpg", axes: { x: true, y: true } }])
  ).valid
);

check(
  "axes: 'truthy-string' rejected",
  !validate(chart([{ type: "spread", axes: "yes" }])).valid
);

check(
  "axes object with bogus title type rejected",
  !validate(chart([{ type: "spread", axes: { x: { title: 7 } } }])).valid
);

check(
  "axes object with unknown sub-key rejected",
  !validate(chart([{ type: "spread", axes: { z: true } as any }])).valid
);

check(
  "axis side and label.angle accept",
  validate(
    chart([
      {
        type: "spread",
        by: "lake",
        dir: "x",
        axes: {
          x: { side: "end", label: { angle: [45] } },
          y: { label: { angle: "auto" } },
        },
      },
    ])
  ).valid
);

check(
  "axis option with unknown key rejected",
  !validate(
    chart([{ type: "spread", axes: { x: { label_angle: 45 } } as any }])
  ).valid
);

{
  // The flat keys this nested object replaced are unknown keys now, and the
  // error lists the accepted ones, `label` among them.
  const result = validate(
    chart([{ type: "spread", axes: { x: { labelAngle: 45 } } as any }])
  );
  check(
    "the old flat labelAngle key is rejected, naming label",
    !result.valid &&
      result.errors.some(
        (e) => e.message.includes("labelAngle") && e.message.includes("label")
      )
  );
}

check(
  "axis label.angle of the wrong type rejected",
  !validate(
    chart([{ type: "spread", axes: { x: { label: { angle: "45" } } } as any }])
  ).valid
);

check(
  "axis label.align accepts a value or a per-level array with true",
  validate(
    chart([
      {
        type: "spread",
        by: "lake",
        dir: "x",
        axes: {
          x: { label: { align: [true, "start"] } },
          y: { label: { align: "center" } },
        },
      },
    ])
  ).valid
);

check(
  "axis label.align of an unknown value rejected",
  !validate(
    chart([
      { type: "spread", axes: { x: { label: { align: "left" } } } as any },
    ])
  ).valid
);

check(
  "axis levels of booleans and Calendar values accept",
  validate(
    chart([
      {
        type: "spread",
        by: "lake",
        dir: "x",
        axes: { x: { levels: [false, true, { kind: "year", every: 1 }] } },
      },
    ])
  ).valid
);

for (const [name, levels] of [
  ["a field name", ["weather"]],
  ["an unknown kind", [{ kind: "decade" }]],
  ["the old untagged Calendar form", [{ unit: "year", step: 1 }]],
  ["a list of lists", [[true]]],
] as const) {
  check(
    `axis levels with ${name} rejected`,
    !validate(chart([{ type: "spread", axes: { x: { levels } } as any }])).valid
  );
}

check(
  "the old axis rows option is gone: rejected",
  !validate(
    chart([
      { type: "spread", axes: { x: { rows: [{ kind: "month" }] } } as any },
    ])
  ).valid
);

// JS types an axis title `string | false`: `false` suppresses the inferred
// title, and `true` is not a title.
check(
  "axis title false and a string accept",
  validate(
    chart([
      {
        type: "spread",
        by: "lake",
        dir: "x",
        axes: { x: { title: false }, y: { title: "Count" } },
      },
    ])
  ).valid
);

check(
  "axis title true rejected",
  !validate(chart([{ type: "spread", axes: { x: { title: true } } as any }]))
    .valid
);

// ---------------------------------------------------------------------------
// Bug fixes — label shorthand, table.by required (from PR review)
// ---------------------------------------------------------------------------

console.log("\n# Label forms (array of specs / boolean shorthand)");

function chartWithLabel(label: any) {
  return {
    irVersion: 0,
    ir: "gofish-frontend",
    root: {
      type: "chart",
      data: { type: "table", id: "t0" },
      mark: { type: "rect", label },
    },
    tables: { t0: [] },
  } as unknown as FrontendIRDocument;
}

check(
  "label: true accepts (boolean shorthand)",
  validate(chartWithLabel(true)).valid
);
check(
  "label: false accepts (boolean shorthand)",
  validate(chartWithLabel(false)).valid
);
check(
  "label: 'field' is rejected (bare-string shorthand was dropped)",
  !validate(chartWithLabel("amount")).valid
);
check(
  "label: [{ accessor }] accepts (array-of-specs form)",
  validate(chartWithLabel([{ accessor: "amount", placement: "outset" }])).valid
);
check(
  "label: [{ accessor }, { accessor }] accepts (multiple specs)",
  validate(
    chartWithLabel([
      { accessor: "amount", placement: "outset" },
      { accessor: "count", placement: "center", font: { weight: "bold" } },
    ])
  ).valid
);
check(
  "label: { accessor } is rejected (bare object shorthand was dropped; must be an array)",
  !validate(chartWithLabel({ accessor: "amount", placement: "outset" })).valid
);
check(
  "label: number is rejected (not a recognized shape)",
  !validate(chartWithLabel(42)).valid
);

console.log("\n# table.by is required");

check(
  "table without by is rejected",
  !validate(chart([{ type: "table" }])).valid
);
check(
  "table with by accepts",
  validate(chart([{ type: "table", by: { x: "a", y: "b" } }])).valid
);

// ---------------------------------------------------------------------------
// Report
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Non-finite numbers ({ "$numberDouble": ... })
// ---------------------------------------------------------------------------

console.log("\n# Non-finite numbers");
{
  const inf = { $numberDouble: "Infinity" };
  const nan = { $numberDouble: "NaN" };
  const doc = (smoothing: unknown, zOrder: unknown = 1) =>
    ({
      irVersion: 0,
      ir: "gofish-frontend",
      root: {
        type: "chart",
        data: { type: "table", id: "t0" },
        operators: [
          {
            type: "scatter",
            x: "v",
            overlap: { kind: "noise", smoothing },
          },
        ],
        mark: { type: "circle", r: 3 },
        zOrder,
      },
      tables: { t0: [] },
    }) as unknown as FrontendIRDocument;

  const plain = validate(doc(5));
  check("a finite number field validates", plain.valid, JSON.stringify(plain));
  const tagged = validate(doc(inf, { $numberDouble: "-Infinity" }));
  check(
    "a number field accepts the tagged Infinity and -Infinity",
    tagged.valid,
    JSON.stringify(tagged.errors)
  );
  const bad = validate(doc(nan));
  check(
    "a number field rejects the tagged NaN loudly",
    !bad.valid && bad.errors.some((e) => /NaN/.test(e.message)),
    JSON.stringify(bad.errors)
  );
  const channel = validate({
    ...doc(5),
    root: { ...(doc(5).root as object), mark: { type: "circle", r: inf } },
  } as unknown as FrontendIRDocument);
  check(
    "a channel value accepts the tagged Infinity",
    channel.valid,
    JSON.stringify(channel.errors)
  );
  const silverman = validate(doc("silverman"));
  check(
    'noise smoothing accepts "silverman" (sina())',
    silverman.valid,
    JSON.stringify(silverman.errors)
  );
  check("noise smoothing rejects another name", !validate(doc("scott")).valid);
  const zero = validate(doc(0));
  check(
    "noise smoothing accepts 0 (the default)",
    zero.valid,
    JSON.stringify(zero.errors)
  );

  const raw = {
    a: Infinity,
    b: [-Infinity, 2, NaN],
    c: { d: "x", e: { f: Infinity } },
  };
  const enc = encodeNonFinite(raw);
  check(
    "encode writes every non-finite number as its tag",
    JSON.stringify(enc) ===
      '{"a":{"$numberDouble":"Infinity"},"b":[{"$numberDouble":"-Infinity"},2,{"$numberDouble":"NaN"}],"c":{"d":"x","e":{"f":{"$numberDouble":"Infinity"}}}}',
    JSON.stringify(enc)
  );
  const back = decodeNonFinite(JSON.parse(JSON.stringify(enc)));
  check(
    "decode after JSON text restores Infinity, -Infinity and NaN",
    back.a === Infinity &&
      back.b[0] === -Infinity &&
      back.b[1] === 2 &&
      Number.isNaN(back.b[2]) &&
      back.c.e.f === Infinity &&
      back.c.d === "x"
  );
  const finite = { a: 1, b: [2, { c: "x" }] };
  check(
    "encode and decode share an unchanged value",
    encodeNonFinite(finite) === finite && decodeNonFinite(finite) === finite
  );
  {
    // encodeIR: IR value instances become their plain form in the same
    // pass; data rows with nothing to encode are shared, and a Date stays.
    class Tagged {
      constructor(readonly v: number) {}
      toJSON() {
        return { type: "datum", datum: this.v };
      }
    }
    const when = new Date(0);
    const rows = [{ t: when, n: 1 }];
    const doc = { mark: { h: new Tagged(Infinity) }, rows };
    const enc = encodeIR(doc) as any;
    check(
      "encodeIR writes an IR value instance as its plain form, encoded",
      enc.mark.h.type === "datum" &&
        enc.mark.h.datum.$numberDouble === "Infinity" &&
        Object.getPrototypeOf(enc.mark.h) === Object.prototype
    );
    check("encodeIR shares unchanged data rows", enc.rows === rows);
    check("encodeIR leaves a Date as it is", enc.rows[0].t === when);
  }
  check(
    "a look-alike object with another key is not decoded",
    (decodeNonFinite({ x: { $numberDouble: "Infinity", y: 1 } }) as any).x
      .$numberDouble === "Infinity"
  );
  const defs = (FRONTEND_IR_JSON_SCHEMA as any).$defs;
  check(
    "the JSON Schema has one shared Number def admitting the tag",
    JSON.stringify(defs.Number).includes("$numberDouble")
  );
}

// ---------------------------------------------------------------------------
// Strategies (STRATEGIES, checkStrategy)
// ---------------------------------------------------------------------------

console.log("\n# Strategies");
{
  /** The error checkStrategy throws, or "" when it accepts the value. */
  const thrown = (
    family: Parameters<typeof checkStrategy>[0],
    value: unknown
  ): string => {
    try {
      checkStrategy(family, value, "where");
      return "";
    } catch (e) {
      return (e as Error).message;
    }
  };
  const accepts: Array<[Parameters<typeof checkStrategy>[0], unknown]> = [
    ["Tiling", { kind: "squarify" }],
    ["Tiling", { kind: "squarify", ratio: 1 }],
    ["Tiling", { kind: "squarify", ratio: undefined }],
    ["Tiling", { kind: "voronoi" }],
    ["Tiling", { kind: "voronoi", seed: 7 }],
    ["Overlap", { kind: "separate", padding: 2 }],
    ["Overlap", { kind: "noise", smoothing: Infinity, randomness: "uniform" }],
    ["Overlap", { kind: "noise", smoothing: { $numberDouble: "Infinity" } }],
    ["Overlap", { kind: "noise", smoothing: "silverman", seed: 3 }],
    ["Curve", { kind: "monotone" }],
    ["Curve", { kind: "arc", direction: "down" }],
    ["Curve", { kind: "perfectArrows", bow: 0.3, padEnd: 4 }],
    ["Binning", { kind: "step", size: 0.5 }],
    ["Binning", { kind: "thresholds", thresholds: 20 }],
    ["Binning", { kind: "thresholds", thresholds: [0, 5, 10] }],
    ["Binning", { kind: "hex", radius: 1 }],
    ["Calendar", { kind: "month" }],
    ["Calendar", { kind: "month", every: 3 }],
    ["Calendar", { kind: "week", every: 2, start: "sunday" }],
    ["Spacing", { kind: "box", gap: 4 }],
    ["Spacing", { kind: "box", gap: -20 }],
    ["Spacing", { kind: "box", gap: { type: "length", fr: 1 } }],
    ["Spacing", { kind: "pitch", distance: 70 }],
    ["Spacing", { kind: "pitch", distance: 70, at: "baseline" }],
    ["Spacing", { kind: "pitch", distance: 0.42, at: "middle" }],
    [
      "Spacing",
      { kind: "pitch", distance: { type: "length", percent: 10 }, at: "end" },
    ],
  ];
  for (const [family, value] of accepts) {
    const why = thrown(family, value);
    check(`${family} accepts ${JSON.stringify(value)}`, why === "", why);
  }
  const rejects: Array<[Parameters<typeof checkStrategy>[0], unknown, RegExp]> =
    [
      // A strategy kind used bare is read as its value where the option
      // enters (gofish-graphics' withKindValues), so a function never
      // reaches the check: one that does is not a strategy.
      [
        "Curve",
        Object.assign(() => ({ kind: "monotone" }), {
          kind: "monotone",
          toJSON: () => ({ kind: "monotone" }),
        }),
        /expected object, got function/,
      ],
      ["Tiling", { kind: "strip" }, /where\.kind: unknown kind "strip"/],
      ["Tiling", "squarify", /expected object/],
      ["Tiling", { kind: "squarify", ratio: 0.5 }, /at least 1/],
      ["Tiling", { kind: "slice", ratio: 2 }, /unknown field "ratio"/],
      ["Tiling", { kind: "sliceDice" }, /unknown kind "sliceDice"/],
      ["Tiling", { kind: "voronoi", seed: NaN }, /seed/],
      ["Overlap", { kind: "separate", padding: -1 }, /at least 0/],
      ["Overlap", { kind: "separate", padding: Infinity }, /finite/],
      ["Overlap", { kind: "noise", randomness: "pink" }, /randomness/],
      ["Overlap", { kind: "noise", smoothing: -1 }, /smoothing/],
      ["Overlap", { kind: "noise", smoothing: NaN }, /smoothing/],
      ["Overlap", { kind: "noise", smoothing: "scott" }, /smoothing/],
      ["Overlap", { kind: "noise", seed: Infinity }, /seed: expected a finite/],
      ["Overlap", { kind: "swarm" }, /unknown kind "swarm"/],
      ["Curve", { type: "monotone" }, /unknown kind undefined/],
      ["Curve", { kind: "arc", direction: "left" }, /direction/],
      ["Curve", { kind: "linear", options: {} }, /unknown field "options"/],
      ["Binning", { kind: "step", size: 0 }, /above 0/],
      ["Binning", { kind: "step", size: Infinity }, /finite/],
      ["Binning", { kind: "step" }, /size/],
      ["Binning", { step: 1 }, /unknown kind undefined/],
      ["Binning", { kind: "thresholds", thresholds: 0 }, /at least 1/],
      ["Binning", { kind: "quantiles", quantiles: [1] }, /below 1/],
      ["Calendar", { kind: "month", every: 0 }, /at least 1/],
      ["Calendar", { kind: "month", every: 1.5 }, /whole number/],
      [
        "Calendar",
        { kind: "month", step: 3 },
        /unknown field "step"; expected one of "kind", "every"/,
      ],
      ["Calendar", { kind: "weekday", every: 2 }, /unknown field "every"/],
      ["Curve", () => ({ kind: "monotone" }), /expected object, got function/],
      ["Spacing", { kind: "contour", gap: 4 }, /unknown kind "contour"/],
      ["Spacing", { kind: "edge", gap: 4 }, /unknown kind "edge"/],
      ["Spacing", { kind: "box" }, /gap/],
      ["Spacing", { kind: "pitch", at: "middle" }, /distance/],
      ["Spacing", { kind: "pitch", distance: 4, at: "edge" }, /at/],
      ["Spacing", { kind: "box", gap: 4, at: "middle" }, /unknown field "at"/],
      ["Spacing", { kind: "box", gap: "4" }, /gap/],
      ["Spacing", { kind: "box", gap: NaN }, /gap/],
      ["Spacing", { kind: "pitch", distance: Infinity }, /distance/],
    ];
  for (const [family, value, pattern] of rejects) {
    const why = thrown(family, value);
    check(
      `${family} rejects ${JSON.stringify(value)}`,
      pattern.test(why) && why.includes(`the ${family} family`),
      why
    );
  }

  // A Binning kind is valid only on its key, and the error names the key that
  // takes it.
  const errorIn = (fn: () => void): string => {
    try {
      fn();
      return "";
    } catch (e) {
      return (e as Error).message;
    }
  };
  check(
    "checkPartition accepts a field bin",
    errorIn(() => checkPartition({ kind: "step", size: 1 }, "where")) === ""
  );
  check(
    "checkStructBinning accepts a struct bin",
    errorIn(() => checkStructBinning({ kind: "hex", radius: 1 }, "where")) ===
      ""
  );
  {
    const why = errorIn(() =>
      checkPartition({ kind: "hex", radius: 1 }, "where")
    );
    check(
      "checkPartition rejects Binning.hex, naming struct",
      /Binning\.hex bins two fields/.test(why) &&
        why.includes("struct({ x, y })"),
      why
    );
  }
  {
    const why = errorIn(() =>
      checkStructBinning({ kind: "step", size: 1 }, "where")
    );
    check(
      "checkStructBinning rejects Binning.step, naming field",
      /Binning\.step bins one field/.test(why) && why.includes("field(x).bin"),
      why
    );
  }
  check(
    "checkPartition checks the params",
    /above 0/.test(
      errorIn(() => checkPartition({ kind: "step", size: -1 }, "where"))
    )
  );
  check(
    "checkOption rejects an unknown axis option, naming the declared ones",
    /axes\.x\.dividers: unknown field "dividers"; expected one of .*"divider"/.test(
      errorIn(() => checkOption("AxisOptions", { dividers: true }, "axes.x"))
    )
  );
  check(
    "checkOption checks a nested option's type",
    /axes\.x\.label\.align/.test(
      errorIn(() =>
        checkOption("AxisOptions", { label: { align: "left" } }, "axes.x")
      )
    )
  );

  // The validator walks a strategy option the same way.
  const doc = (tiling: unknown) =>
    ({
      irVersion: 0,
      ir: "gofish-frontend",
      root: {
        type: "chart",
        data: { type: "table", id: "t0" },
        operators: [{ type: "tile", tiling }],
        mark: { type: "rect" },
      },
    }) as unknown as FrontendIRDocument;
  const unknownKind = validate(doc({ kind: "strip" }));
  check(
    "the validator names an unknown strategy kind",
    !unknownKind.valid &&
      unknownKind.errors.some(
        (e) =>
          /tiling\.kind$/.test(e.path) && /unknown kind "strip"/.test(e.message)
      ),
    JSON.stringify(unknownKind)
  );
  check(
    "the validator checks a strategy's param bounds",
    !validate(doc({ kind: "squarify", ratio: 0 })).valid
  );
}

console.log("# a .relate() operand's scope");
{
  const withOperand = (operand: unknown) =>
    ({
      irVersion: 0,
      ir: "gofish-frontend",
      root: {
        type: "layer",
        __combinator: true,
        children: [{ type: "rect", name: "a" }],
        relate: {
          scope: "r1",
          clauses: [
            { type: "align", options: { x: "middle" }, refs: [operand] },
          ],
        },
      },
    }) as unknown as FrontendIRDocument;
  check(
    "an operand with a scope validates",
    validate(withOperand({ type: "ref", selection: "a", scope: "r1" })).valid
  );
  const bad = validate(withOperand({ type: "ref", selection: "a", scope: 3 }));
  check(
    "a malformed scope is one error",
    !bad.valid &&
      bad.errors.filter((e) => e.path.endsWith(".scope")).length === 1,
    JSON.stringify(bad.errors)
  );
  const missing = validate(withOperand({ type: "ref", selection: "a" }));
  check(
    "a missing scope is one error",
    !missing.valid &&
      missing.errors.filter((e) => e.path.endsWith(".scope")).length === 1,
    JSON.stringify(missing.errors)
  );
}

console.log("# a constraint's options, as CONSTRAINTS declares them");
{
  const withClause = (clause: Record<string, unknown>) =>
    ({
      irVersion: 0,
      ir: "gofish-frontend",
      root: {
        type: "layer",
        __combinator: true,
        children: [
          { type: "rect", name: "a" },
          { type: "rect", name: "b" },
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
    }) as unknown as FrontendIRDocument;
  const distribute = (options: Record<string, unknown>) =>
    validate(withClause({ type: "distribute", options }));
  check(
    "a distribute spacing of Spacing.pitch validates",
    distribute({
      dir: "y",
      spacing: { kind: "pitch", distance: 70, at: "middle" },
    }).valid
  );
  const unknownKind = distribute({
    dir: "y",
    spacing: { kind: "contour", gap: 4 },
  });
  check(
    "a distribute spacing of an unknown Spacing kind is rejected",
    !unknownKind.valid &&
      unknownKind.errors.some((e) => /kind/.test(`${e.path} ${e.message}`)),
    JSON.stringify(unknownKind.errors)
  );
  const unknownKey = distribute({ dir: "y", anchor: "middle" });
  check(
    "a distribute option the table does not declare is rejected",
    !unknownKey.valid &&
      unknownKey.errors.some((e) => e.path.endsWith(".options.anchor")),
    JSON.stringify(unknownKey.errors)
  );
  check(
    "a distribute without its dir is rejected",
    !validate(withClause({ type: "distribute", options: {} })).valid
  );
  check(
    "an align of a list of anchors validates",
    validate(withClause({ type: "align", options: { x: ["middle", "start"] } }))
      .valid
  );
  check(
    "an align of an unknown anchor is rejected",
    !validate(withClause({ type: "align", options: { x: "center" } })).valid
  );
  check(
    "a nest with padding validates",
    validate(withClause({ type: "nest", options: { x: 4 } })).valid
  );
  check(
    "a nest with no padding is rejected",
    !validate(withClause({ type: "nest", options: {} })).valid
  );
  for (const type of ["align", "position"]) {
    const neither = validate(withClause({ type, options: {} }));
    check(
      `${type} with neither x nor y is rejected`,
      !neither.valid &&
        neither.errors.some((e) =>
          e.message.includes(
            `${type} options must specify at least one of x, y`
          )
        ),
      JSON.stringify(neither.errors)
    );
    check(
      `${type} with no options is rejected`,
      !validate(withClause({ type })).valid
    );
    check(
      `${type} with x: null and no y is rejected`,
      !validate(withClause({ type, options: { x: null } })).valid
    );
  }
  const datum = (v: unknown) => ({ type: "datum", datum: v });
  check(
    "a position at a pixel, a datum, or an interval of them validates",
    [
      { x: 0, y: 0, anchor: "baseline" },
      { y: datum(50) },
      { x: [datum(1), 40] },
    ].every(
      (options) => validate(withClause({ type: "position", options })).valid
    )
  );
  for (const [what, x] of [
    ["a string", "50"],
    ["an interval of three", [0, 1, 2]],
    ["a field", { type: "field", field: "a" }],
  ] as const) {
    check(
      `a position at ${what} is rejected`,
      !validate(withClause({ type: "position", options: { x } })).valid
    );
  }
  check(
    "a zAbove with no options validates",
    validate(withClause({ type: "zAbove" })).valid
  );
  check(
    "an unknown constraint type is rejected",
    !validate(withClause({ type: "grid", options: {} })).valid
  );
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) {
  process.exit(1);
}
