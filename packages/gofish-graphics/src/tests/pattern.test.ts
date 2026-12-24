/**
 * Patterns as paints (`ast/paint.ts`): a mark with a pattern `fill` or
 * `stroke` stays that mark, and its style carries a display-list
 * `PatternPaint` the way it carries a color. The unit is an ordinary node,
 * laid out once; its ink plus its spacing is one tile.
 *
 * Run: `pnpm build && tsx src/tests/pattern.test.ts` (wired as
 * `pnpm test:pattern`).
 */
// @ts-ignore -- dist may not exist at typecheck time; the test script builds first.
import * as GoFish from "../../dist/index.js";
import { DisplayList, Frontend } from "gofish-ir";
import { check, items, report, textsOf } from "./testHelpers";
import { tileOf } from "../ast/paint";

const {
  chart,
  blank,
  circle,
  ellipse,
  line,
  ribbon,
  rect,
  region,
  tile,
  spread,
  stack,
  text,
  layer,
  Pattern,
  Color,
  Coord,
  Serialize,
  group,
  scatter,
  selectAll,
  time,
} = GoFish as any;

const rows = [
  { cat: "a", sex: "f", count: 30 },
  { cat: "a", sex: "m", count: 20 },
  { cat: "b", sex: "f", count: 80 },
  { cat: "b", sex: "m", count: 40 },
];

const rectsOf = (dl: any) => items(dl).filter((i: any) => i.kind === "rect");
const pathsOf = (dl: any) => items(dl).filter((i: any) => i.kind === "path");
const isPattern = DisplayList.isPatternPaint;
/** A rect item's top-left, or a path's: the least x and y of its points
 *  (numbers in exponent form included). */
const cornerOf = (item: any): [number, number] => {
  if (item.kind === "rect") return [item.x, item.y];
  const nums = (item.d.match(/-?\d+(\.\d+)?(e[-+]?\d+)?/g) ?? []).map(Number);
  const least = (k: number) =>
    Math.min(...nums.filter((_: number, i: number) => i % 2 === k));
  return [least(0), least(1)];
};
/** Whether a patterned item's pattern starts at the item's top-left. */
const originAtCorner = (item: any) => {
  const [x, y] = cornerOf(item);
  const [ox, oy] = item.style.fill.origin;
  return Math.abs(ox - x) < 1e-6 && Math.abs(oy - y) < 1e-6;
};

console.log("# a patterned bar is one rect whose fill is a PatternPaint");
{
  const dl = await chart(rows.slice(0, 1), { w: 100, h: 100, axes: false })
    .mark(rect({ w: 40, h: "count", fill: Pattern.lines }))
    .toDisplayList();
  const bars = rectsOf(dl);
  check("one rect", bars.length === 1, bars);
  const fill = bars[0]?.style?.fill;
  check("its fill is a pattern", isPattern(fill), fill);
  check(
    "Pattern.lines: a 6 by 6 tile turned 45 degrees, anchored to the page",
    fill.w === 6 &&
      fill.h === 6 &&
      fill.angle === 45 &&
      fill.origin[0] === 0 &&
      fill.origin[1] === 0,
    fill
  );
  const unit = JSON.stringify(fill.unit);
  check(
    "the unit is a 1 px black line on whole pixels",
    /"kind":"rect"/.test(unit) &&
      /"fill":"black"/.test(unit) &&
      /"translate":\[0,3\]/.test(unit),
    fill.unit
  );
  check("no background unless given", fill.background === undefined, fill);
}

console.log("\n# every member, and the paint on a stroke");
{
  for (const [name, p, w, h] of [
    ["cross", Pattern.cross, 6, 6],
    ["dots", Pattern.dots({ gap: 5, r: 1 }), 5, 5],
    ["solid", Pattern.solid({ color: "red" }), 8, 8],
    [
      "repeat",
      Pattern.repeat(circle({ r: 3, fill: "blue" }), { spacing: [2, 4] }),
      8,
      10,
    ],
  ] as const) {
    const dl = await chart(rows.slice(0, 1), { w: 100, h: 100, axes: false })
      .mark(rect({ w: 40, h: "count", fill: p }))
      .toDisplayList();
    const fill = rectsOf(dl)[0]?.style?.fill;
    check(
      `${name}: a ${w} by ${h} tile`,
      isPattern(fill) && fill.w === w && fill.h === h,
      fill
    );
  }
  const dl = await chart(rows.slice(0, 1), { w: 100, h: 100, axes: false })
    .mark(
      rect({
        w: 40,
        h: "count",
        fill: "white",
        stroke: Pattern.dots,
        strokeWidth: 6,
      })
    )
    .toDisplayList();
  const style = rectsOf(dl)[0]?.style;
  check(
    "a stroke takes a pattern",
    style?.fill === "white" && isPattern(style?.stroke),
    style
  );
}

console.log("\n# a box anchor starts the tiles at the shape's corner");
{
  const dl = await chart(rows.slice(0, 2), { w: 100, h: 100, axes: false })
    .flow(spread({ by: "sex", dir: "x", spacing: 10 }))
    .mark(rect({ w: 30, h: "count", fill: Pattern.lines({ anchor: "box" }) }))
    .toDisplayList();
  const bars = rectsOf(dl);
  check(
    "each origin is its rect's top-left",
    bars.length === 2 &&
      bars.every(originAtCorner),
    bars
  );
}

console.log("\n# an inset shape's box anchor is the box it draws");
{
  const dl = await chart(
    ["a", "b", "c"].map((cat) => ({ cat, count: 10 })),
    { w: 213, h: 100, axes: false }
  )
    .flow(spread({ by: "cat", dir: "x", spacing: 0 }))
    .mark(
      rect({
        h: "count",
        fill: Pattern.lines({ anchor: "box", angle: 90 }),
        inset: 3,
      })
    )
    .toDisplayList();
  const bars = rectsOf(dl);
  check(
    "each origin is the corner of the inset rect it paints",
    bars.length === 3 && bars[0].x >= 3 && bars.every(originAtCorner),
    bars.map((r: any) => ({ x: r.x, y: r.y, origin: r.style.fill.origin }))
  );
}
{
  const cells = pathsOf(
    await chart(
      [
        { k: "a", v: 3 },
        { k: "b", v: 2 },
      ],
      { axes: false }
    )
      .flow(tile({ by: "k", size: "v" }))
      .mark(region({ fill: Pattern.lines({ anchor: "box" }), inset: 3 }))
      .toDisplayList({ w: 200, h: 100 })
  );
  check(
    "each origin is the corner of the inset region it paints",
    cells.length === 2 &&
      cells.every(originAtCorner) &&
      cells[0].style.fill.origin[0] >= 3,
    cells.map((c: any) => ({ d: c.d, origin: c.style.fill.origin }))
  );
  const [band] = pathsOf(
    await chart([
      { x: 0, h: 1 },
      { x: 1, h: 2 },
    ])
      .mark(
        ribbon({
          x: "x",
          h: "h",
          fill: Pattern.lines({ anchor: "box" }),
          inset: 5,
        })
      )
      .toDisplayList({ w: 200, h: 100, axes: false })
  );
  check(
    "a ribbon's origin is the corner of the band it draws, inside its inset",
    band !== undefined &&
      originAtCorner(band) &&
      band.style.fill.origin[0] >= 5,
    { origin: band?.style?.fill?.origin, d: band?.d }
  );
}

console.log("\n# a field color in the unit is read over the mark's rows");
{
  const dl = await chart(rows, { w: 200, h: 200, axes: false, legend: false })
    .flow(spread({ by: "cat", dir: "x" }), stack({ by: "sex", dir: "y" }))
    .mark(
      rect({
        h: "count",
        fill: Pattern.lines({ color: "sex", background: "white" }),
      })
    )
    .toDisplayList();
  const fills = rectsOf(dl)
    .map((r: any) => r.style.fill)
    .filter(isPattern);
  const colors = fills.map(
    (f: any) => JSON.stringify(f.unit).match(/"fill":"([^"]+)"/)?.[1]
  );
  check(
    "four patterned bars",
    fills.length === 4 && fills.every(isPattern),
    fills
  );
  check(
    "the two sexes get two colors from the scale",
    new Set(colors).size === 2 &&
      colors.every((c: any) => c !== "f" && c !== "m"),
    colors
  );
  check(
    "background passes through",
    fills.every((f: any) => f.background === "white"),
    fills
  );
}

console.log("\n# a palette may hold patterns");
{
  const dl = await chart(rows, {
    w: 200,
    h: 200,
    axes: false,
    scales: { discrete: { color: Color.palette([Pattern.lines, Pattern.dots]) } },
  })
    .flow(spread({ by: "cat", dir: "x" }), stack({ by: "sex", dir: "y" }))
    .mark(rect({ h: "count", fill: "sex" }))
    .toDisplayList();
  const fills = rectsOf(dl)
    .filter((r: any) => r.w > 20)
    .map((r: any) => r.style.fill);
  check(
    "every bar is patterned",
    fills.length === 4 && fills.every(isPattern),
    fills
  );
  check(
    "one pattern per sex",
    new Set(fills.map((f: any) => JSON.stringify(f))).size === 2,
    fills
  );
}

console.log("\n# a legend's swatches are one size, each pattern from its corner");
{
  const three = [...rows, { cat: "a", sex: "x", count: 10 }];
  const dl = await chart(three, {
    w: 200,
    h: 200,
    axes: false,
    scales: { discrete: { color: Color.palette({
      f: Pattern.lines({ gap: 8 }),
      m: "steelblue",
      x: Pattern.dots({ gap: 3 }),
    }) } },
  })
    .flow(spread({ by: "cat", dir: "x" }), stack({ by: "sex", dir: "y" }))
    .mark(rect({ h: "count", fill: "sex" }))
    .toDisplayList();
  const all = items(dl);
  const label = (s: string) =>
    all.find((i: any) => i.kind === "text" && i.text === s);
  const swatches = rectsOf(dl).filter((r: any) => r.x > 200);
  const patterned = swatches.filter((r: any) => isPattern(r.style.fill));
  const tiles = patterned.map((r: any) => r.style.fill);
  const w = Math.max(10, ...tiles.map((t: any) => 2 * t.w));
  const h = Math.max(10, ...tiles.map((t: any) => 2 * t.h));
  check(
    "three swatches, two of them patterns of different tiles",
    swatches.length === 3 &&
      patterned.length === 2 &&
      tiles[0].w !== tiles[1].w,
    swatches
  );
  check(
    "every swatch, a color's too, is the largest any entry needs",
    swatches.every(
      (r: any) => Math.abs(r.w - w) < 1e-6 && Math.abs(r.h - h) < 1e-6
    ),
    { w, h, swatches }
  );
  check(
    "each swatch's pattern starts at the swatch's corner",
    patterned.every(originAtCorner),
    patterned.map((r: any) => ({ x: r.x, y: r.y, origin: r.style.fill.origin }))
  );
  const bars = rectsOf(dl).filter(
    (r: any) => r.x < 200 && isPattern(r.style.fill)
  );
  check(
    "the bars keep the palette's own anchor, the page",
    bars.length > 0 &&
      bars.every(
        (r: any) => r.style.fill.origin[0] === 0 && r.style.fill.origin[1] === 0
      ),
    bars
  );
  const labels = ["f", "m", "x"].map(label);
  check(
    "the labels line up past the swatches",
    labels.every(
      (t: any) =>
        t !== undefined &&
        Math.abs(t.x - labels[0].x) < 1e-6 &&
        t.x > swatches[0].x + w
    ),
    labels
  );
}

console.log("\n# a label on a patterned mark reads the pattern's background");
{
  const bars = await chart(rows.slice(0, 1), { w: 100, h: 100, axes: false })
    .mark(
      rect({
        w: 60,
        h: "count",
        fill: Pattern.lines({ background: "black" }),
      }).label("count", { placement: "center" })
    )
    .toDisplayList();
  const onBlack = items(bars).find((i: any) => i.kind === "text");
  check(
    "a label on a black background is white",
    onBlack?.style?.fill === "white",
    onBlack
  );
  const plain = await chart(rows.slice(0, 1), { w: 100, h: 100, axes: false })
    .mark(
      rect({ w: 60, h: "count", fill: Pattern.lines }).label("count", {
        placement: "center",
      })
    )
    .toDisplayList();
  const onPaper = items(plain).find((i: any) => i.kind === "text");
  check(
    "with no background, a label reads against the paper",
    onPaper?.style?.fill !== "white",
    onPaper
  );
}

console.log("\n# a pattern is not bent by a coordinate transform");
{
  const dl = await chart(rows, {
    w: 200,
    h: 200,
    axes: false,
    coord: Coord.clock(),
  })
    .flow(stack({ by: "cat", dir: "x" }))
    .mark(rect({ w: "count", fill: Pattern.dots }))
    .toDisplayList();
  const paths = items(dl).filter((i: any) => i.kind === "path");
  check(
    "each wedge is a path with a flat pattern",
    paths.length === 2 &&
      paths.every(
        (p: any) =>
          isPattern(p.style.fill) && p.style.fill.unit[0]?.kind !== "path"
      ),
    paths
  );
}

console.log("\n# a node lays out every pattern it paints with, fill or stroke");
{
  const dl = await chart(rows, { w: 200, h: 200, axes: false, legend: false })
    .flow(spread({ by: "cat", dir: "x" }), stack({ by: "sex", dir: "y" }))
    .mark(
      rect({
        h: "count",
        fill: "sex",
        stroke: Pattern.lines({ gap: 3 }),
        strokeWidth: 6,
      })
    )
    .toDisplayList();
  const bars = rectsOf(dl);
  check(
    "a data fill and a pattern stroke: the fill is a color, the stroke a pattern",
    bars.length === 4 &&
      bars.every(
        (b: any) =>
          typeof b.style.fill === "string" &&
          isPattern(b.style.stroke) &&
          b.style.stroke.w === 3
      ),
    bars.map((b: any) => b.style)
  );
}
{
  const dl = await chart(rows.slice(0, 1), { w: 100, h: 100, axes: false })
    .mark(
      rect({
        w: 60,
        h: "count",
        fill: Pattern.dots,
        stroke: Pattern.lines({ gap: 4 }),
        strokeWidth: 8,
      })
    )
    .toDisplayList();
  const { fill, stroke } = rectsOf(dl)[0]?.style ?? {};
  check(
    "a pattern fill and another pattern stroke: each is its own pattern",
    isPattern(fill) &&
      isPattern(stroke) &&
      fill.w === 6 &&
      stroke.w === 4 &&
      JSON.stringify(fill.unit) !== JSON.stringify(stroke.unit),
    { fill, stroke }
  );
}
{
  const dl = await chart(rows.slice(0, 1), { w: 200, h: 100, axes: false })
    .mark(
      text({
        text: "GoFish",
        font: { size: 48 },
        fill: Pattern.lines({ gap: 3 }),
      })
    )
    .toDisplayList();
  const t = items(dl).find((i: any) => i.kind === "text");
  check(
    "a pattern fills text",
    isPattern(t?.style?.fill) && t.style.fill.w === 3,
    t?.style
  );
}

console.log("\n# marks that share a pattern value draw one def");
{
  const shared = Pattern.lines({ gap: 5 });
  const dl = await chart(rows, { w: 200, h: 200, axes: false })
    .flow(spread({ by: "cat", dir: "x" }), stack({ by: "sex", dir: "y" }))
    .mark(rect({ h: "count", fill: shared }))
    .toDisplayList();
  const fills = rectsOf(dl).map((r: any) => r.style.fill);
  check(
    "four bars, one tile: equal paints, so one pattern def",
    fills.length === 4 &&
      fills.every(
        (f: any) =>
          isPattern(f) &&
          DisplayList.patternKey(f) === DisplayList.patternKey(fills[0])
      ) &&
      (DisplayList.displayListToSVG(dl).match(/<pattern /g) ?? []).length ===
        1,
    fills
  );
  const byField = await chart(rows, { w: 200, h: 200, axes: false })
    .flow(spread({ by: "cat", dir: "x" }), stack({ by: "sex", dir: "y" }))
    .mark(rect({ h: "count", fill: Pattern.lines({ color: "sex" }) }))
    .toDisplayList();
  const colors = new Set(
    rectsOf(byField)
      .map((r: any) => r.style.fill)
      .filter(isPattern)
      .map((f: any) => JSON.stringify(f.unit))
  );
  check(
    "a pattern whose color reads a field is laid out per mark",
    colors.size === 2,
    [...colors]
  );
  // A gradient's domain is fit inside `layout()`, so the patterns are laid
  // out after it: each pattern's lines are drawn in a color, not the number.
  const byGradient = await chart(rows, {
    w: 200,
    h: 200,
    axes: false,
    scales: { count: { color: Color.gradient("viridis") } },
  })
    .flow(spread({ by: "cat", dir: "x" }), stack({ by: "sex", dir: "y" }))
    .mark(rect({ h: "count", fill: Pattern.lines({ color: "count" }) }))
    .toDisplayList({ legend: false });
  const inks = rectsOf(byGradient)
    .map((r: any) => r.style.fill)
    .filter(isPattern)
    .flatMap((f: any) =>
      JSON.stringify(f.unit).match(/"(?:stroke|fill)":[^,}]*/g) ?? []
    );
  check(
    "a pattern drawn in a gradient is laid out once the gradient is fit",
    inks.length > 0 && inks.every((s: string) => !/":-?\d/.test(s)),
    inks
  );
}

console.log("\n# a tween between patterned keyframes");
{
  // A tween does not interpolate paint: the moving mark wears the paint of
  // the keyframe nearest the playhead, as it does a color (`sampleRun`).
  const frames = [
    { id: "a", year: 1, phase: "early", x: 10, y: 10 },
    { id: "a", year: 2, phase: "late", x: 90, y: 90 },
  ];
  const tweenAt = async (fill: any, color: any, at: number) => {
    const dl = await chart(frames, {
      w: 200,
      h: 200,
      axes: false,
      legend: false,
      ...(color ? { scales: { discrete: { color } } } : {}),
    })
      .flow(group({ by: "year" }), scatter({ by: "id", x: "x", y: "y" }))
      .mark(rect({ w: 40, h: 40, fill }).name("kf"))
      .layer(
        chart(selectAll("kf"))
          .flow(group({ by: "id" }))
          .mark(time.transition({ along: "year", at }))
      )
      .toDisplayList();
    return rectsOf(dl).map((r: any) => r.style.fill);
  };
  const cases: [string, any, any][] = [
    ["a pattern per keyframe", Pattern.lines({ color: "phase" }), undefined],
    [
      "a palette of patterns",
      "phase",
      Color.palette({ early: Pattern.lines, late: Pattern.dots }),
    ],
  ];
  for (const [name, fill, color] of cases) {
    const early = await tweenAt(fill, color, 1.25);
    const late = await tweenAt(fill, color, 1.75);
    check(
      `${name}: the paint switches to the nearest keyframe's, uninterpolated`,
      early.length === 1 &&
        late.length === 1 &&
        isPattern(early[0]) &&
        isPattern(late[0]) &&
        JSON.stringify(early[0].unit) !== JSON.stringify(late[0].unit),
      { early, late }
    );
  }
  // The tween's own `fill` and `stroke` are colors: a pattern there is an
  // error that says so.
  let error: unknown;
  try {
    await chart(frames, { w: 200, h: 200, axes: false, legend: false })
      .flow(group({ by: "year" }), scatter({ by: "id", x: "x", y: "y" }))
      .mark(rect({ w: 40, h: 40 }).name("kf"))
      .layer(
        chart(selectAll("kf"))
          .flow(group({ by: "id" }))
          .mark(
            time.transition({ along: "year", at: 1.5, fill: Pattern.lines })
          )
      )
      .toDisplayList();
  } catch (e) {
    error = e;
  }
  check(
    "a pattern as the tween's own fill is a clear error",
    /takes colors only/.test(String(error)),
    String(error)
  );
}

console.log("\n# patterns round-trip through the IR");
{
  const spec = chart(rows, { w: 200, h: 200, axes: false })
    .flow(spread({ by: "cat", dir: "x" }))
    .mark(
      rect({
        h: "count",
        fill: Pattern.repeat(circle({ r: 2, fill: "red" }), { spacing: 2 }),
      })
    );
  const ir = await Serialize.toJSON(spec);
  const json = JSON.stringify(ir);
  check(
    "the IR holds the pattern and its unit mark",
    /"kind":"repeat"/.test(json) && /"type":"circle"/.test(json),
    ir
  );
  const errors = Frontend.validate(ir).errors ?? [];
  check("the IR validates", errors.length === 0, errors);
  const back = await Serialize.buildIR(ir).toDisplayList();
  const fill = rectsOf(back)[0]?.style?.fill;
  check("and renders back to a pattern", isPattern(fill) && fill.w === 6, fill);
}

/** The error a chart with a `Pattern.repeat(unit)` fill throws, or "". */
const unitErrorOf = async (unit: any) => {
  try {
    await chart(rows.slice(0, 1), { w: 100, h: 100, axes: false })
      .mark(rect({ w: 40, h: "count", fill: Pattern.repeat(unit) }))
      .toDisplayList();
    return "";
  } catch (e) {
    return String(e);
  }
};

console.log("\n# text in a pattern's unit is a clear error (#1437)");
{
  const alone = await unitErrorOf(text({ text: "x" }));
  check("a unit of text alone", /text in a pattern's unit.*#1437/.test(alone), alone);
  const mixed = await unitErrorOf(
    layer([circle({ r: 2 }), text({ text: "x" })])
  );
  check("a unit of a circle and text", /text in a pattern's unit.*#1437/.test(mixed), mixed);
}

console.log("\n# a unit with a position or size that is not finite is a clear error");
{
  const notFinite = (message: string, ink: string) =>
    new RegExp(
      `\\[gofish\\] Pattern\\.repeat: the unit's ink is ${ink} pixels, since a position or size in the unit is not a finite number`
    ).test(message);
  const sizeless = await unitErrorOf(ellipse({}));
  check("an ellipse with no size", notFinite(sizeless, "NaN by NaN"), sizeless);
  // A mark's layout replaces a NaN position or an infinite size before the
  // unit is lowered (`circle({ cx: NaN })` draws at 0, `rect({ w: Infinity })`
  // at the default width), so these reach `tileOf` only as display items.
  const tileError = (item: DisplayList.DisplayItem) => {
    try {
      tileOf([item]);
      return "";
    } catch (e) {
      return String(e);
    }
  };
  const style = { fill: "black" };
  const nanPosition = tileError({ kind: "ellipse", cx: NaN, cy: 2, rx: 2, ry: 2, style });
  check("an ellipse at a NaN position", notFinite(nanPosition, "NaN by 4"), nanPosition);
  const infinite = tileError({ kind: "rect", x: 0, y: 0, w: Infinity, h: 4, style });
  check("a rect of infinite width", notFinite(infinite, "Infinity by 4"), infinite);
}

console.log("\n# a palette's repeated mark round-trips through the IR");
{
  const spec = chart(rows, {
    w: 200,
    h: 200,
    axes: false,
    scales: { discrete: { color: Color.palette([
      Pattern.repeat(circle({ r: 2, fill: "red" }), { spacing: 2 }),
      Pattern.lines,
    ]) } },
  })
    .flow(spread({ by: "cat", dir: "x" }))
    .mark(rect({ h: "count", fill: "cat" }));
  const ir = await Serialize.toJSON(spec);
  const json = JSON.stringify(ir);
  check(
    "the IR holds the palette's unit mark",
    /"kind":"repeat"/.test(json) && /"type":"circle"/.test(json),
    ir
  );
  const errors = Frontend.validate(ir).errors ?? [];
  check("the IR validates", errors.length === 0, errors);
  // The def ids' prefix hashes the document, so it is left out.
  const svgOf = async (s: any) =>
    DisplayList.displayListToSVG(await s.toDisplayList()).replace(
      /gf-\w+-/g,
      "gf-"
    );
  const back = await svgOf(Serialize.buildIR(ir));
  check(
    "and renders back as the chart it came from",
    back === (await svgOf(spec)),
    back
  );
}

console.log("\n# a palette with no values is a named error");
{
  const errorOf = (f: () => unknown) => {
    try {
      f();
      return "";
    } catch (e) {
      return String(e);
    }
  };
  const ir = {
    irVersion: 0,
    ir: "gofish-frontend",
    root: {
      type: "chart",
      data: { type: "table", id: "t0" },
      operators: [],
      mark: { type: "rect" },
      options: { scales: { discrete: { color: { _tag: "palette" } } } },
    },
    tables: { t0: [] },
  };
  const wire = errorOf(() => Serialize.buildIR(ir));
  check(
    "from the IR",
    wire.includes("[gofish] chart({ scales })") && wire.includes("values"),
    wire
  );
  const js = errorOf(() =>
    chart(rows, {
      scales: { discrete: { color: { _tag: "palette" } as any } },
    })
  );
  check(
    "and from JS",
    js.includes("[gofish] chart({ scales })") && js.includes("values"),
    js
  );
  check(
    "a null scales is no scales option",
    errorOf(() => chart(rows, { scales: null as any })) === ""
  );
}

console.log("\n# the SVG painter writes url(#…) on the mark's own shape");
{
  const dl = await chart(rows.slice(0, 1), { w: 100, h: 100, axes: false })
    .mark(rect({ w: 40, h: "count", fill: Pattern.lines }))
    .toDisplayList();
  const svg = DisplayList.displayListToSVG(dl);
  check(
    "one <pattern> def and a rect filled from it",
    (svg.match(/<pattern /g) ?? []).length === 1 &&
      /<rect[^>]*fill="url\(#gf-\w+-pattern-\d+\)"/.test(svg) &&
      /patternTransform="rotate\(-45/.test(svg),
    svg
  );
  const other = DisplayList.displayListToSVG(
    await chart(rows.slice(1, 2), { w: 100, h: 100, axes: false })
      .mark(rect({ w: 40, h: "count", fill: Pattern.dots }))
      .toDisplayList()
  );
  const idOf = (s: string) => /<pattern id="([^"]+)"/.exec(s)?.[1];
  check(
    "two documents never share a def id, and one is always written the same",
    idOf(svg) !== idOf(other) && DisplayList.displayListToSVG(dl) === svg,
    [idOf(svg), idOf(other)]
  );
}

console.log("\n# a data stroke beside a pattern fill still joins the color scale");
{
  const dl = await chart(rows, { w: 200, h: 100, axes: false })
    .flow(spread({ by: "cat", dir: "x" }))
    .mark(
      rect({ h: "count", fill: Pattern.lines, stroke: "sex", strokeWidth: 2 })
    )
    .toDisplayList();
  const strokes = rectsOf(dl).map((r: any) => r.style?.stroke);
  check(
    "each stroke is a color, not the raw value",
    strokes.length > 0 &&
      strokes.every((s: any) => typeof s === "string" && s !== "f" && s !== "m"),
    strokes
  );
}

console.log("\n# a pattern's background read from a field goes through the scale");
{
  const dl = await chart(rows, { w: 200, h: 100, axes: false })
    .flow(spread({ by: "cat", dir: "x" }))
    .mark(rect({ h: "count", fill: Pattern.lines({ background: "sex" }) }))
    .toDisplayList();
  const backgrounds = rectsOf(dl)
    .filter((r: any) => isPattern(r.style?.fill))
    .map((r: any) => r.style.fill.background);
  check(
    "each background is a color, not the raw value",
    backgrounds.length > 0 &&
      backgrounds.every(
        (b: any) => typeof b === "string" && b !== "f" && b !== "m"
      ),
    backgrounds
  );
}

console.log("\n# a pattern's unit may read a value the palette maps to a pattern");
{
  let dl: any;
  try {
    dl = await chart(rows, {
      w: 200,
      h: 100,
      axes: false,
      legend: false,
      scales: { discrete: { color: Color.palette([Pattern.dots, Pattern.cross]) } },
    })
      .flow(spread({ by: "cat", dir: "x" }))
      .mark(rect({ h: "count", fill: Pattern.lines({ color: "sex" }) }))
      .toDisplayList();
  } catch (e) {
    dl = e;
  }
  check(
    "it renders, the unit's lines drawn in the palette's patterns",
    !(dl instanceof Error) &&
      // The bars themselves, not the rects inside their tiles.
      dl.items
        .flatMap(function bars(i: any): any[] {
          return i.kind === "group" ? i.children.flatMap(bars) : [i];
        })
        .filter((r: any) => r.kind === "rect" && isPattern(r.style?.fill))
        .every((r: any) =>
          JSON.stringify(r.style.fill.unit).includes('"kind":"pattern"')
        ),
    dl instanceof Error ? dl.message : dl.items
  );
}

console.log("\n# a tile counts a stroke by the rule a mark's outline follows");
{
  // `outlinePaint`: a stroke inks unless it is "none" or "transparent",
  // and only with a width.
  const square = (style: DisplayList.Style) => [
    { kind: "rect" as const, x: 0, y: 0, w: 4, h: 4, style },
  ];
  const transparent = tileOf(
    square({ fill: "black", stroke: "transparent", strokeWidth: 4 })
  );
  check(
    "a transparent stroke adds nothing to the tile",
    transparent.w === 4 && transparent.h === 4,
    transparent
  );
  const unset = tileOf(square({ fill: "black", strokeWidth: 4 }));
  check(
    "a stroke width with no stroke set is ink, as on a mark's outline",
    unset.w === 8 && unset.h === 8,
    unset
  );
}

console.log("\n# an enclosure anchors its pattern to its box");
{
  const { enclose, circle, layer } = GoFish as any;
  const dl = await chart([{}], { axes: false })
    .mark(
      layer([
        enclose({ padding: 8, fill: Pattern.dots({ anchor: "box" }) }, [
          circle({ r: 10, fill: "none", stroke: "black" }),
        ]),
      ])
    )
    .toDisplayList();
  const box = items(dl).find((i: any) => isPattern(i.style?.fill));
  const [x, y] = box?.style.fill.origin ?? [0, 0];
  check(
    "the origin is the enclosure's top-left, not the page's",
    box !== undefined && (x !== 0 || y !== 0),
    box
  );
}

console.log("\n# a line through points takes their paint as its stroke");
{
  // A connector's default paint is its first child's `color`, the color its
  // mark declares: a shape's data fill, else its stroke, which defaults to
  // its fill. A point with no fill still has the palette's first color.
  const pts = [
    { x: 0, y: 0 },
    { x: 1, y: 2 },
    { x: 2, y: 1 },
  ];
  const strokeOf = async (point: any) => {
    const dl = await chart(pts, { w: 200, h: 200, axes: false })
      .flow(scatter({ x: "x", y: "y" }))
      .mark(point)
      .layer(line())
      .toDisplayList();
    return items(dl).find((i: any) => i.kind === "path")?.style?.stroke;
  };
  const literal = await strokeOf(blank({ fill: "tomato" }));
  check("a literal fill becomes the line's stroke", literal === "tomato", literal);
  const plain = await strokeOf(blank());
  check(
    "no fill gives the default palette color, not black",
    plain === "#4190c5",
    plain
  );
}

console.log("\n# literal paints stand for their mark");
{
  const bars = [
    { k: "a", v: 3 },
    { k: "b", v: 5 },
  ];
  const ribbonDl = await chart(bars, { w: 200, h: 200, axes: false })
    .flow(spread({ by: "k", dir: "x" }))
    .mark(
      rect({ h: "v", fill: "white", stroke: "steelblue", strokeWidth: 2 }).name(
        "bars"
      )
    )
    .layer(chart(selectAll("bars")).mark(ribbon({ opacity: 0.5 })))
    .toDisplayList();
  const band = items(ribbonDl).find((i: any) => i.kind === "path");
  check(
    "a ribbon between bars with a literal stroke takes that stroke",
    band?.style?.fill === "steelblue",
    band?.style
  );

  const words = [
    { x: 0, y: 0, t: "a" },
    { x: 1, y: 1, t: "b" },
  ];
  const textDl = await chart(words, { w: 200, h: 200, axes: false })
    .flow(scatter({ x: "x", y: "y" }))
    .mark(text({ text: "t", fill: "crimson" }))
    .layer(line())
    .toDisplayList();
  const textLine = items(textDl).find((i: any) => i.kind === "path");
  check(
    "a line between texts with a literal fill takes that fill",
    textLine?.style?.stroke === "crimson",
    textLine?.style
  );

  // A text stands for its fill, the glyphs' color, not its halo stroke.
  const haloDl = await chart(words, { w: 200, h: 200, axes: false })
    .flow(scatter({ x: "x", y: "y" }))
    .mark(text({ text: "t", fill: "crimson", stroke: "white", strokeWidth: 3 }))
    .layer(line())
    .toDisplayList();
  const haloLine = items(haloDl).find((i: any) => i.kind === "path");
  check(
    "a line between haloed texts takes their fill, not their stroke",
    haloLine?.style?.stroke === "crimson",
    haloLine?.style
  );

  // A color is never a pattern: a mark whose paint is a pattern has no
  // color, and a line over it falls back to black.
  const dotsDl = await chart(words, { w: 200, h: 200, axes: false })
    .flow(scatter({ x: "x", y: "y" }))
    .mark(rect({ w: 10, h: 10, fill: Pattern.dots }))
    .layer(line())
    .toDisplayList();
  const dotsLine = items(dotsDl).find((i: any) => i.kind === "path");
  check(
    "a line over patterned marks is black, not a pattern",
    dotsLine?.style?.stroke === "black",
    dotsLine?.style
  );
}

// Every data paint takes a scale, a stroke as much as a fill; a literal
// color is a constant (the scale-scopes decision of 2026-12-09).
console.log("\n# a constant stroke beside a data fill is drawn as it is");
{
  const dl = await chart(rows, { w: 200, h: 200, axes: false })
    .flow(spread({ by: "cat", dir: "x" }), stack({ by: "sex", dir: "y" }))
    .mark(rect({ h: "count", fill: "sex", stroke: "black", strokeWidth: 1 }))
    .toDisplayList();
  // The legend's samples have the outline too, at the swatch's size.
  const bars = rectsOf(dl).filter(
    (r: any) => r.style?.strokeWidth === 1 && r.w > 12
  );
  check(
    "a constant stroke beside a data fill is drawn as it is",
    bars.length === 4 && bars.every((r: any) => r.style.stroke === "black"),
    bars.map((r: any) => r.style)
  );
  const fills = new Set(bars.map((r: any) => r.style.fill));
  check(
    "the fills take the palette's first two colors",
    fills.size === 2 && fills.has("#4190c5") && fills.has("#f2cf57"),
    [...fills]
  );
  const legend = textsOf(dl);
  check(
    "the legend lists the fill's values only",
    !legend.includes("black") && legend.includes("m") && legend.includes("f"),
    legend
  );
}

console.log("\n# a data stroke beside a data fill takes a scale of its own");
{
  const dl = await chart(rows, { w: 200, h: 200, axes: false })
    .flow(spread({ by: "cat", dir: "x" }), stack({ by: "sex", dir: "y" }))
    .mark(
      rect({
        h: "count",
        fill: "sex",
        stroke: (_d: any) => "black",
        strokeWidth: 1,
      })
    )
    .toDisplayList();
  // The legend's samples have the outline too, at the swatch's size.
  const bars = rectsOf(dl).filter(
    (r: any) => r.style?.strokeWidth === 1 && r.w > 12
  );
  check(
    "the stroke's value maps through its scale",
    bars.length === 4 &&
      bars.every((r: any) => r.style.stroke !== "black") &&
      new Set(bars.map((r: any) => r.style.stroke)).size === 1,
    bars.map((r: any) => r.style)
  );
  const legend = textsOf(dl);
  check(
    "the legend lists both scales' values",
    legend.includes("black") && legend.includes("m") && legend.includes("f"),
    legend
  );
}

// Patterns under scale scopes: a pattern is a paint like a color, so it goes
// through the per-scope, per-unit paint binding a color does.

/** The pattern of a patterned item: "lines" (turned 45 degrees) or "dots"
 *  (not turned), as `Pattern.lines` and `Pattern.dots` draw them. */
const patternName = (item: any) =>
  isPattern(item?.style?.fill)
    ? item.style.fill.angle === 45
      ? "lines"
      : "dots"
    : undefined;
/** The bars a mark drew: the rects that carry a datum. */
// The bars: the legend's swatches carry their rows of the scale too.
const barsOf = (dl: any) =>
  rectsOf(dl).filter((r: any) => r.datum?.[0]?.count !== undefined);

console.log("\n# a palette of patterns restarts in a chart that owns its scale");
{
  const panels = [
    { cat: "a", sex: "f", count: 30 },
    { cat: "a", sex: "m", count: 20 },
    { cat: "b", sex: "m", count: 40 },
  ];
  const draw = (scales: any, legend = false) =>
    chart(panels, {
      w: 300,
      h: 100,
      axes: false,
      legend,
      scales: { discrete: { color: Color.palette([Pattern.lines, Pattern.dots]) } },
    })
      .flow(spread({ by: "cat", dir: "x", spacing: 40 }))
      .mark(
        chart({ scales })
          .flow(stack({ by: "sex", dir: "y" }))
          .mark(rect({ h: "count", fill: "sex" }))
      )
      .toDisplayList({ w: 300, h: 100 });
  const named = (dl: any) =>
    barsOf(dl).map((r: any) => [r.datum[0].cat + r.datum[0].sex, patternName(r)]);
  const owned = new Map(named(await draw({ sex: { domain: "independent" } })));
  check(
    "owned: panel b's only value takes the palette's first pattern",
    owned.get("af") === "lines" &&
      owned.get("am") === "dots" &&
      owned.get("bm") === "lines",
    [...owned]
  );
  const shared = new Map(named(await draw("shared")));
  check(
    "shared: one value has one pattern in every panel",
    shared.get("af") === "lines" &&
      shared.get("am") === "dots" &&
      shared.get("bm") === "dots",
    [...shared]
  );
  const withLegend = await draw({ sex: { domain: "independent" } }, true);
  const swatches = rectsOf(withLegend).filter(
    (r: any) => !r.datum?.[0]?.cat && isPattern(r.style?.fill)
  );
  check(
    "each owner's legend draws its own pattern swatches, 2 and 1",
    swatches.length === 3 &&
      swatches.map(patternName).sort().join() === "dots,lines,lines",
    swatches.map(patternName)
  );
  check(
    "a swatch's pattern starts at its own corner",
    swatches.every(originAtCorner),
    swatches.map((r: any) => [cornerOf(r), r.style.fill.origin])
  );
}

console.log("\n# a pattern fill and a data stroke on another column take two scales");
{
  const dl = await chart(rows, { w: 200, h: 100, axes: false })
    .flow(spread({ by: "cat", dir: "x" }), stack({ by: "sex", dir: "y" }))
    .mark(
      rect({
        h: "count",
        fill: Pattern.lines({ color: "sex" }),
        stroke: "cat",
        strokeWidth: 2,
      })
    )
    .toDisplayList();
  const bars = barsOf(dl);
  const strokeOf = new Map(bars.map((r: any) => [r.datum[0].cat, r.style.stroke]));
  /** The colors a patterned bar's tile is drawn in. */
  const unitColors = (r: any) => {
    const out = new Set<string>();
    const walk = (is: any[]) => {
      for (const i of is) {
        if (i.style?.fill && typeof i.style.fill === "string")
          out.add(i.style.fill);
        if (i.children) walk(i.children);
      }
    };
    walk(r.style.fill.unit);
    return [...out];
  };
  const lineOf = new Map(
    bars.map((r: any) => [r.datum[0].sex, unitColors(r).join()])
  );
  check(
    "the strokes take the cat scale from its start",
    strokeOf.get("a") === "#4190c5" && strokeOf.get("b") === "#f2cf57",
    [...strokeOf]
  );
  check(
    "the pattern's lines take the sex scale from its start",
    lineOf.get("f") === "#4190c5" && lineOf.get("m") === "#f2cf57",
    [...lineOf]
  );
}

console.log("\n# sibling charts that state one palette of patterns share it");
{
  const palette = Color.palette([Pattern.lines, Pattern.dots]);
  const panel = (data: any[]) =>
    chart(data, { w: 80, h: 80, axes: false, scales: { discrete: { color: palette } } })
      .flow(spread({ by: "cat", dir: "x" }))
      .mark(rect({ h: "count", fill: "sex" }));
  const dl = await spread({ dir: "x", spacing: 20 }, [
    panel([{ cat: "a", sex: "f", count: 30 }]),
    panel([
      { cat: "a", sex: "m", count: 20 },
      { cat: "b", sex: "f", count: 40 },
    ]),
  ]).toDisplayList({ w: 220, h: 100, legend: false });
  const bySex = new Map<string, Set<string>>();
  for (const r of barsOf(dl) as any[]) {
    const sex = r.datum[0].sex;
    if (!bySex.has(sex)) bySex.set(sex, new Set());
    bySex.get(sex)!.add(patternName(r)!);
  }
  check(
    "one key, one pattern, in either chart",
    bySex.get("f")?.size === 1 &&
      bySex.get("m")?.size === 1 &&
      [...bySex.get("f")!][0] === "lines" &&
      [...bySex.get("m")!][0] === "dots",
    [...bySex].map(([k, v]) => [k, [...v]])
  );
}

report();
