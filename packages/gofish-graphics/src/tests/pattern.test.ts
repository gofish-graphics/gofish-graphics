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
import { check, items, report } from "./testHelpers";

const {
  chart,
  circle,
  rect,
  spread,
  stack,
  text,
  layer,
  Pattern,
  Color,
  Coord,
  Serialize,
} = GoFish as any;

const rows = [
  { cat: "a", sex: "f", count: 30 },
  { cat: "a", sex: "m", count: 20 },
  { cat: "b", sex: "f", count: 80 },
  { cat: "b", sex: "m", count: 40 },
];

const rectsOf = (dl: any) => items(dl).filter((i: any) => i.kind === "rect");
const isPattern = DisplayList.isPatternPaint;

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
      bars.every(
        (b: any) =>
          Math.abs(b.style.fill.origin[0] - b.x) < 1e-6 &&
          Math.abs(b.style.fill.origin[1] - b.y) < 1e-6
      ),
    bars
  );
}

console.log("\n# a field color in the unit is read over the mark's rows");
{
  const dl = await chart(rows, { w: 200, h: 200, axes: false })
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
    color: Color.palette([Pattern.lines, Pattern.dots]),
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

console.log("\n# the SVG painter writes url(#…) on the mark's own shape");
{
  const dl = await chart(rows.slice(0, 1), { w: 100, h: 100, axes: false })
    .mark(rect({ w: 40, h: "count", fill: Pattern.lines }))
    .toDisplayList();
  const svg = DisplayList.displayListToSVG(dl);
  check(
    "one <pattern> def and a rect filled from it",
    (svg.match(/<pattern /g) ?? []).length === 1 &&
      /<rect[^>]*fill="url\(#gf-pattern-\d+\)"/.test(svg) &&
      /patternTransform="rotate\(-45/.test(svg),
    svg
  );
}

report();
