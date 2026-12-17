/**
 * Unit tests for `label.angle: "auto"`: one choice per label row
 * (`src/ast/axes/autoLabelAngle.ts`) on the render's choice engine
 * (`src/ast/choice/firstFit.ts`), with its check (`src/ast/choice/score.ts`),
 * and the option's validation. Run: `tsx src/tests/autoLabelAngle.test.ts`
 * (wired into `pnpm test` as `test:auto-label-angle`).
 *
 * The contract: each label row (axis depth) is a choice among 0°, -45°, -90°
 * (and, for a category row, hidden), in that order. The render draws the
 * first straightline spec whose labels do not overlap; when none passes, the
 * one with the least overlap, ties going to the earlier.
 */
// The library first, so its modules initialize in their usual order.
import { chart, spread, rect, field, scatter, line, Unit, typed } from "../lib";
import * as Serialize from "../serialize";
import { inferColor } from "../ast/channels";
import { datum } from "../ast/data";
import { firstPassing, Straightline } from "../ast/choice/firstFit";
import {
  collectLabelBoxes,
  layoutPasses,
  scoreLabels,
  scoreLayout,
  type LabelBox,
} from "../ast/choice/score";
import { autoRowSetting } from "../ast/axes/autoLabelAngle";
import type { LabelRowSetting } from "../ast/axes/elaborate";
import type { RenderSession } from "../ast/_node";
import { readAxisOptions, runLayout } from "../ast/gofish";
import { Rect } from "../ast/shapes/rect";

let passed = 0;
let failed = 0;
function ok(name: string, cond: boolean, detail?: string): void {
  if (cond) {
    passed++;
    console.log(`  ok  ${name}`);
  } else {
    failed++;
    console.error(`  FAIL ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

// --- label score -----------------------------------------------------------

// A row of `n` labels of width `w` and height 10 whose origins sit `pitch`
// apart along x, turned by `angle` (counterclockwise, like Text's `rotate`)
// about their start baseline, `y` down the page.
const row = (
  n: number,
  w: number,
  pitch: number,
  angle: number,
  y = 0
): LabelBox[] =>
  Array.from({ length: n }, (_, i) => ({
    pivot: [i * pitch, y] as [number, number],
    rotate: angle,
    rel: { minX: 0, maxX: w, minY: -3, maxY: 7 },
  }));

console.log("scoreLabels");
ok(
  "separated labels score zero",
  scoreLabels(row(4, 20, 30, 0)).join() === "0,0"
);
{
  const s = scoreLabels(row(3, 20, 15, 0));
  ok(
    "overlapping labels count area and pairs",
    s[0] === 100 && s[1] === 2,
    s.join()
  );
}
{
  const s = scoreLabels(row(2, 20, 21, 0));
  ok(
    "a 1px gap is a collision with no area",
    s[0] === 0 && s[1] === 1,
    s.join()
  );
}
{
  // Slanted parallel labels: their axis-aligned boxes overlap, but the
  // labels themselves do not (perpendicular clearance 30·sin45 ≈ 21 > 10).
  const s = scoreLabels(row(4, 60, 30, -45));
  ok(
    "parallel slanted labels are compared in their own frame",
    s.join() === "0,0",
    s.join()
  );
}
{
  // Every label is checked against every other, whatever row it is in.
  const s = scoreLabels([...row(2, 20, 30, 0), ...row(2, 20, 30, 0, 4)]);
  ok("labels of different rows are checked too", s[1] === 2, s.join());
}

// --- choosing a setting on synthetic label geometry --------------------------

// A labels-only "chart" with an inner row (depth 0) and an outer row (depth
// 1, far enough below that no turn reaches it), each its own choice
// (`autoRowSetting`), laid out by the engine. A
// hidden row draws no labels. The angle Text receives is counterclockwise;
// the screen-clockwise user angle is its negation.
const pickRows = async (
  inner: [w: number, pitch: number],
  outer: [w: number, pitch: number],
  innerKind: "ordinal" | "continuous" = "ordinal"
): Promise<LabelRowSetting[]> => {
  const draw = (c: LabelRowSetting, spec: [number, number], depth: number) =>
    c === "hidden"
      ? []
      : row(depth === 0 ? 6 : 2, spec[0], spec[1], -(c ?? 0), depth * 200);
  const { result } = await firstPassing(
    async (line) => {
      const session = { straightline: line } as RenderSession;
      const a = autoRowSetting({ dim: 0, kind: innerKind, depth: 0 }, session);
      const b = autoRowSetting({ dim: 0, kind: "ordinal", depth: 1 }, session);
      return {
        result: {
          picks: [a, b],
          boxes: [...draw(a, inner, 0), ...draw(b, outer, 1)],
        },
        line,
      };
    },
    (r) => scoreLabels(r.boxes),
    (s) => s[1] === 0
  );
  return result.picks;
};

console.log("choosing a setting per row");
ok("0° fits → 0°", (await pickRows([20, 30], [30, 100])).join() === "0,0");
ok(
  "inner collides at 0°, outer fits → inner -45°, outer 0°",
  (await pickRows([60, 20], [30, 100])).join() === "-45,0",
  (await pickRows([60, 20], [30, 100])).join()
);
ok(
  "inner fits only at -90°, outer fits → inner -90°, outer 0°",
  (await pickRows([60, 13], [30, 100])).join() === "-90,0",
  (await pickRows([60, 13], [30, 100])).join()
);
{
  const first = await pickRows([60, 4], [30, 100]);
  const again = await pickRows([60, 4], [30, 100]);
  ok(
    "a category row colliding at 0°, -45° and -90° is hidden, deterministically",
    first.join() === "hidden,0" && again.join() === "hidden,0",
    first.join()
  );
}
{
  // A numeric row is no choice: its axis draws fewer ticks instead.
  const s = await pickRows([60, 4], [30, 100], "continuous");
  ok(
    "a continuous row is upright, never turned or hidden",
    s.join() === ",0",
    s.join()
  );
}
{
  let threw = "";
  try {
    autoRowSetting({ dim: 0, kind: "ordinal", depth: 0 }, {} as RenderSession);
  } catch (e) {
    threw = (e as Error).message;
  }
  ok("a row chosen outside a render throws", threw.includes("runLayout"));
}

// --- validation --------------------------------------------------------------

const errorOf = async (fn: () => unknown): Promise<string> => {
  try {
    await fn();
  } catch (e) {
    return (e as Error).message;
  }
  return "";
};

console.log("validation");
const angleOf = (axes: any) =>
  readAxisOptions(axes)
    .map((r) => String(r.angle))
    .join("|");
ok(
  '"auto" inside a per-level array is an error',
  (
    await errorOf(() => angleOf({ x: { label: { angle: ["auto"] } } }))
  ).includes("axes.x.label.angle[0]: expected number")
);
ok(
  "an unknown string is an error",
  (
    await errorOf(() => angleOf({ x: { label: { angle: "sideways" } } }))
  ).includes('axes.x.label.angle: expected one of "auto", got "sideways"')
);
ok(
  "the old flat labelAngle key is an error naming label",
  (await errorOf(() => angleOf({ x: { labelAngle: 45 } }))).includes('"label"')
);
ok(
  '"auto" and numbers pass through',
  angleOf({
    x: { label: { angle: "auto" } },
    y: { label: { angle: [45, 0] } },
  }) === "auto|45,0"
);
ok(
  '"auto" on a prebuilt node with nothing to turn lays out once',
  (await errorOf(() =>
    runLayout(
      { w: 100, h: 100, axes: { x: { label: { angle: "auto" } } } },
      Rect({ w: 10, h: 10 })
    )
  )) === ""
);

// --- end to end through a chart builder -------------------------------------

// Grouped bars with long inner labels, as in the BarAxesPermutations stories.
// The builder rebuilds the chart for each candidate; the winner's layout is
// what gets lowered, so its label rotation shows the selected angles.
const regionProduct = [
  "Laptops",
  "Smartphones",
  "Accessories",
  "Wearables",
].flatMap((product, i) =>
  ["North", "South", "West"].map((region, j) => ({
    region,
    product,
    sales: 30 + ((i * 17 + j * 11) % 40),
  }))
);
const groupedProducts = () =>
  chart(regionProduct, { axes: { x: { label: { angle: "auto" } } } })
    .flow(
      spread({ by: "region", dir: "x", spacing: 24 }),
      spread({ by: "product", dir: "x", spacing: 0 })
    )
    .mark(rect({ h: "sales", fill: "product" }));

/** The distinct rotations of the inner (product) and outer (region) rows.
 *  The y axis is off: at this height its tick labels sit closer than the
 *  check's clearance, so no straightline spec would pass (see
 *  `choice/score.ts`). */
const rowAngles = async (w: number): Promise<[number[], number[]]> => {
  const doc = await groupedProducts().toDisplayList({
    w,
    h: 210,
    legend: false,
    axes: { x: { label: { angle: "auto" } }, y: false },
  });
  const inner = new Set<number>();
  const outer = new Set<number>();
  const walk = (it: any) => {
    if (it.kind === "text" && it.text === "Laptops") inner.add(it.rotate ?? 0);
    if (it.kind === "text" && it.text === "North") outer.add(it.rotate ?? 0);
    (it.children ?? []).forEach(walk);
  };
  doc.items.forEach(walk);
  return [[...inner], [...outer]];
};

console.log("end to end");
{
  const [wideIn, wideOut] = await rowAngles(900);
  ok(
    "a wide chart keeps both rows upright",
    wideIn.join() === "0" && wideOut.join() === "0",
    `${wideIn}|${wideOut}`
  );
  const [narrowIn, narrowOut] = await rowAngles(220);
  ok(
    "a narrow chart turns the inner row to read up and leaves the outer row upright",
    narrowIn.length === 1 && narrowIn[0] < 0 && narrowOut.join() === "0",
    `${narrowIn}|${narrowOut}`
  );
  // 130 px is the whole graphic, its y axis included (#1032).
  const [tinyIn, tinyOut] = await rowAngles(130);
  ok(
    "a tiny chart hides the colliding inner row and keeps the outer row upright",
    tinyIn.length === 0 && tinyOut.join() === "0",
    `${tinyIn}|${tinyOut}`
  );

  // The chosen layout passes the check: no two of its labels overlap.
  for (const w of [900, 400, 220, 90]) {
    const builder = groupedProducts();
    const options = {
      w,
      h: 210,
      legend: false,
      axes: { x: { label: { angle: "auto" as const } }, y: false as const },
    };
    const node = await builder.resolve();
    node.rebuild = async () => ({ node: await builder.resolve(), options });
    const data = await runLayout(options, node);
    const score = scoreLayout(data);
    ok(
      `w=${w}: the chosen layout passes the check`,
      layoutPasses(score),
      score.join()
    );
  }

  // The check reads every label: an axis's labels and the text of
  // `.label()`. A time axis's row labels are not read.
  {
    const labeled = chart([
      { g: "a", v: 10 },
      { g: "b", v: 40 },
    ])
      .flow(spread({ by: "g", dir: "x" }))
      .mark(rect({ h: "v" }).label("v"));
    const data = await runLayout(
      { w: 300, h: 200, axes: { x: true, y: false } },
      await (labeled as any).resolve()
    );
    ok(
      "axis labels and .label() text are both read",
      collectLabelBoxes(data.child).length === 4,
      String(collectLabelBoxes(data.child).length)
    );
    const timeChart = chart(
      typed(
        [
          { date: "2024-01-01", v: 1 },
          { date: "2024-06-01", v: 2 },
        ],
        { values: { date: Unit.time() } }
      )
    )
      .flow(scatter({ by: "date", x: "date", y: "v" }))
      .mark(line());
    const time = await runLayout(
      { w: 300, h: 200, axes: { x: true, y: false } },
      await (timeChart as any).resolve()
    );
    ok(
      "a time axis's row labels are not read",
      collectLabelBoxes(time.child).length === 0
    );
  }

  // A continuous axis: stacked tick labels never collide, so they stay upright.
  const doc = await chart(regionProduct, {
    axes: { y: { label: { angle: "auto" } } },
  })
    .flow(
      spread({ by: "region", dir: "x" }),
      spread({ by: "product", dir: "x" })
    )
    .mark(rect({ h: "sales" }))
    .toDisplayList({ w: 900, h: 400 });
  const ticks: number[] = [];
  const walk = (it: any) => {
    if (it.kind === "text" && /^\d+$/.test(it.text)) ticks.push(it.rotate ?? 0);
    (it.children ?? []).forEach(walk);
  };
  doc.items.forEach(walk);
  ok(
    "a continuous axis accepts auto (upright ticks)",
    ticks.length > 0 && ticks.every((a) => a === 0),
    ticks.join()
  );
}

// --- the unlabeled-categories warning ----------------------------------------

// At w=90 the product row collides at every angle and is hidden. It warns
// unless a rendered legend shows "product" (the color scale records the
// fields it maps).
const warningsOf = async (
  fill: any,
  opts: { legend?: boolean; viaIR?: boolean } = {}
): Promise<string[]> => {
  let builder: any = chart(regionProduct, {
    axes: { x: { label: { angle: "auto" } } },
  })
    .flow(
      spread({ by: "region", dir: "x", spacing: 24 }),
      spread({ by: "product", dir: "x", spacing: 0 })
    )
    .mark(rect({ h: "sales", fill }));
  if (opts.viaIR) {
    // The Python path: serialize to the frontend IR and rebuild from it.
    const doc = await builder.toJSON();
    builder = Serialize.buildIR(doc);
  }
  const warnings: string[] = [];
  const warn = console.warn;
  console.warn = (...args: unknown[]) => void warnings.push(args.join(" "));
  try {
    await builder.toDisplayList({
      w: 90,
      h: 210,
      axes: { x: { label: { angle: "auto" } }, y: false },
      ...(opts.legend === false ? { legend: false } : {}),
    });
  } finally {
    console.warn = warn;
  }
  // Only the product row's warning: at w=90 the legend does not fit, so no
  // straightline spec passes and the least bad one hides the region row too
  // (the check is one score for the whole chart).
  return warnings.filter(
    (w) => w.includes('label.angle: "auto"') && w.includes("product")
  );
};

console.log("unlabeled-categories warning");
{
  const shown = await warningsOf("product");
  ok(
    "a legend showing the field: no warning",
    shown.length === 0,
    shown.join()
  );
  const suppressed = await warningsOf("product", { legend: false });
  ok(
    "the legend suppressed: warns once, naming the field",
    suppressed.length === 1 &&
      suppressed[0].includes('x-axis "product" labels') &&
      suppressed[0].includes('no legend shows "product"'),
    suppressed.join()
  );
  const other = await warningsOf("region");
  ok("colored by another field: warns", other.length === 1, other.join());
  const fn = await warningsOf((d: any) => d.product);
  ok(
    "colored by a function accessor (no field): warns",
    fn.length === 1,
    fn.join()
  );
  const fieldAccessor = await warningsOf(field("product"));
  ok(
    'colored by field("product"): no warning',
    fieldAccessor.length === 0,
    fieldAccessor.join()
  );
  const ir = await warningsOf("product", { viaIR: true });
  ok(
    "rebuilt from the IR (the Python path): no warning",
    ir.length === 0,
    ir.join()
  );
  const irOther = await warningsOf("region", { viaIR: true });
  ok(
    "rebuilt from the IR, colored by another field: warns",
    irOther.length === 1,
    irOther.join()
  );
}

// --- color field provenance --------------------------------------------------

console.log("color field provenance");
{
  const rows = [{ product: "Laptops" }];
  const named = inferColor("product", rows) as any;
  ok("a field-name color records its field", named?.field === "product");
  ok(
    "field(...) records its field",
    (inferColor(field("product") as any, rows) as any)?.field === "product"
  );
  ok(
    "a function accessor records no field",
    (inferColor((d: any) => d.product, rows) as any)?.field === undefined
  );
  ok(
    "a literal color is not a value",
    inferColor("steelblue", rows) === "steelblue"
  );
  ok(
    "lighten / darken / offset keep the field",
    named.lighten(0.2).field === "product" &&
      named.darken(0.2).field === "product" &&
      named.offset(3).field === "product"
  );
  ok(
    "toJSON writes the field only when present",
    named.toJSON().field === "product" &&
      !("field" in (datum("x") as any).toJSON())
  );
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
