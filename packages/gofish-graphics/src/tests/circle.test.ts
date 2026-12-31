/**
 * `circle` (#851): an ellipse locked to a 1:1 aspect ratio. Its one size is
 * the diameter, set by at most one of `r`, `w`, or `h`. `r` is a radius for
 * every channel kind: a number, a field name, a `field(...)` expression, and
 * an accessor all give a diameter of `2r`, on both axes. A data `w` or `h`
 * is set on its own axis; the aspect lock gives the other axis the same data
 * length when the claims are read (#1087).
 *
 * The unit checks read the built node's `dims` (the ellipse's box sizes before
 * layout). The rendered checks read the ellipses back from a display list.
 *
 * The rendering checks import from `dist` for the same lodash-ESM reason as
 * `axisDims.test.ts`.
 */

// @ts-ignore -- dist may not exist at typecheck time; the test script builds first.
import * as GoFish from "../../dist/index.js";

const { chart, spread, circle, field, datum, typed } = GoFish as any;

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

/** The message `run` throws, or "" when it does not. */
const errorOf = async (run: () => Promise<unknown>): Promise<string> => {
  try {
    await run();
    return "";
  } catch (e) {
    return (e as Error).message;
  }
};

/** The size the built ellipse asks for on each axis: a number (pixels) or a
 *  data value `{ datum, measure }` (`measure`: its quantity's name). */
const sizesOf = async (mark: any, rows: unknown) => {
  const node = await mark(rows);
  return node.args.dims.map((d: any) =>
    d.size !== null && typeof d.size === "object"
      ? { datum: d.size.datum, measure: d.size.quantity?.name }
      : d.size
  );
};

const rows = [{ v: 3 }, { v: 4 }];

/** Pinned from the layout before glyph units were per scope: a key that
 *  owns its scales, and a row of circles that no datum places, must not
 *  move (`[cx, cy, rx, ry]` per circle). */
const OWN_SCOPE_KEY: number[][] = [
  [335.6666666666667, 180.33333333333331, 61.666666666666686, 61.66666666666667],
  [366.5, 149.5, 92.5, 92.5],
];
const NO_GLYPH_ROW: number[][] = [
  [25, 125, 25, 25],
  [100, 100, 50, 50],
  [225, 75, 75, 75],
];

console.log("# circle: the diameter is 2r for every channel kind");
{
  const literal = await sizesOf(circle({ r: 5 }), rows);
  check(
    "a number r is a pixel radius",
    literal[0] === 10 && literal[1] === 10,
    JSON.stringify(literal)
  );

  const cases: [string, unknown][] = [
    ["a field name", "v"],
    ["a field(...) expression", field("v")],
    ["an accessor", (d: { v: number }) => d.v],
  ];
  for (const [label, r] of cases) {
    const sizes = await sizesOf(circle({ r }), rows);
    check(
      `${label} r: diameter = 2 x the summed radius, on both axes`,
      sizes.every((s: any) => s?.datum === 14),
      JSON.stringify(sizes)
    );
  }

  const fieldSizes = await sizesOf(circle({ r: "v" }), rows);
  check(
    "a field r keeps its field's measure",
    fieldSizes.every((s: any) => s.measure === "v"),
    JSON.stringify(fieldSizes)
  );

  const wrapped = await sizesOf(circle({ r: datum(6) }), rows);
  check(
    "a datum(...) r doubles too",
    wrapped.every((s: any) => s.datum === 12),
    JSON.stringify(wrapped)
  );
}

console.log("# circle: w or h sets the diameter");
{
  for (const key of ["w", "h"]) {
    const px = await sizesOf(circle({ [key]: 8 }), rows);
    check(
      `${key}: 8 is an 8 px diameter on both axes`,
      px[0] === 8 && px[1] === 8,
      JSON.stringify(px)
    );
    const data = await sizesOf(circle({ [key]: "v" }), rows);
    const own = key === "w" ? 0 : 1;
    check(
      `${key}: "v" is a data diameter on its own axis only (not doubled)`,
      data[own]?.datum === 7 && data[1 - own] === undefined,
      JSON.stringify(data)
    );
  }

  const none = await sizesOf(circle({}), rows);
  check(
    "with no size the circle fills its space",
    none[0] === undefined && none[1] === undefined,
    JSON.stringify(none)
  );

  const message = await errorOf(() => circle({ r: 3, h: 4 })(rows));
  check(
    "two of r, w, h is an error",
    message.includes("pass one of r, area, w, or h"),
    message
  );
}

/** Every display-list item whose kind is one of `kinds`, depth first. */
const kindsOf = (dl: any, kinds: readonly string[]): any[] => {
  const out: any[] = [];
  const walk = (it: any) => {
    if (kinds.includes(it.kind)) out.push(it);
    (it.children ?? []).forEach(walk);
  };
  dl.items.forEach(walk);
  return out;
};

/** Every ellipse in a display list. */
type Dot = { cx: number; cy: number; rx: number; ry: number };
const ellipsesOf = (dl: any): Dot[] =>
  kindsOf(dl, ["ellipse"]).map(({ cx, cy, rx, ry }) => ({ cx, cy, rx, ry }));

console.log("# circle: rendered");
{
  const data = [
    { k: "a", v: 1 },
    { k: "b", v: 2 },
    { k: "c", v: 3 },
  ];
  // No axes: an axis titled by a field takes room an accessor's does not
  // (#1032), and these checks are about the circles.
  const render = (mark: unknown) =>
    chart(data, { axes: false })
      .flow(spread({ by: "k", dir: "x", spacing: 0 }))
      .mark(mark)
      .toDisplayList({ w: 300, h: 300 });

  const byR = ellipsesOf(await render(circle({ r: "v" })));
  check("one ellipse per row", byR.length === 3, `${byR.length}`);
  check(
    "a data r draws round circles",
    byR.every((e) => Math.abs(e.rx - e.ry) < 1e-6),
    JSON.stringify(byR)
  );
  check(
    "a data r draws radii in proportion to the data",
    Math.abs(byR[1].rx / byR[0].rx - 2) < 1e-6 &&
      Math.abs(byR[2].rx / byR[0].rx - 3) < 1e-6,
    JSON.stringify(byR)
  );
  const byFn = ellipsesOf(
    await render(circle({ r: (d: { v: number }) => d.v }))
  );
  check(
    "an accessor r draws the same circles as a field r",
    byFn.every(
      (e, i) =>
        Math.abs(e.rx - byR[i].rx) < 1e-6 && Math.abs(e.ry - byR[i].ry) < 1e-6
    ),
    JSON.stringify(byFn)
  );
  const byH = ellipsesOf(await render(circle({ h: "v" })));
  check(
    "a data h draws round circles",
    byH.every((e) => Math.abs(e.rx - e.ry) < 1e-6),
    JSON.stringify(byH)
  );
}

console.log("# a data center (cx/cy) positions the circle (#1099)");
{
  // A data center stays a center: the ellipse places itself by it, so the
  // center goes through the scale and half the size comes off in pixels.
  const node = await circle({ r: 5, cy: "v" })(rows);
  const dy = node.args.dims[1];
  check(
    'cy: "v" keeps the mean of v as the center, with no derived min',
    dy.center?.datum === 3.5 && dy.min === undefined,
    JSON.stringify(dy)
  );

  const data = [
    { k: "a", v: 20 },
    { k: "b", v: 80 },
    { k: "c", v: 50 },
  ];
  const centers = (mark: unknown) =>
    chart(data, { axes: true })
      .flow(spread({ by: "k", dir: "x" }))
      .mark(mark)
      .toDisplayList({ w: 300, h: 300 })
      .then(ellipsesOf);
  const dots = await centers(circle({ r: 5, cy: "v" }));
  check("one dot per row", dots.length === 3, `${dots.length}`);
  // The centers sit on one linear scale of v: c is halfway between a and b.
  const mid = (dots[0].cy + dots[1].cy) / 2;
  check(
    "each dot's center sits at its value on the value axis",
    Math.abs(dots[2].cy - mid) < 1e-6 && dots[0].cy !== dots[1].cy,
    JSON.stringify(dots)
  );
  check(
    "the dot keeps its pixel radius",
    dots.every((d) => Math.abs(d.rx - 5) < 1e-9),
    JSON.stringify(dots)
  );
}

console.log("# area: the circle's area is proportional to the value (#972)");
{
  // A number is square pixels: the disc of exactly that area.
  const px = await sizesOf(circle({ area: 100 * Math.PI }), rows);
  check(
    "a number area is square pixels (area 100π is a 20 px diameter)",
    Math.abs(px[0] - 20) < 1e-9 && Math.abs(px[1] - 20) < 1e-9,
    JSON.stringify(px)
  );

  // Data is summed, as a size is (areas add up), then rooted by the
  // channel: 3 + 4 = 7 gives a diameter of (2/√π)·√7, on both axes.
  const want = (2 / Math.sqrt(Math.PI)) * Math.sqrt(7);
  const cases: [string, unknown][] = [
    ["a field name", "v"],
    ["a field(...) expression", field("v")],
    ["an accessor", (d: { v: number }) => d.v],
  ];
  for (const [label, area] of cases) {
    const sizes = await sizesOf(circle({ area }), rows);
    check(
      `${label} area: diameter = (2/√π)·√(summed area), on both axes`,
      sizes.every((s: any) => Math.abs(s?.datum - want) < 1e-9),
      JSON.stringify(sizes)
    );
  }

  const fieldSizes = await sizesOf(circle({ area: "v" }), rows);
  check(
    "a field area is a length in the square root of its field's measure",
    fieldSizes.every((s: any) => s.measure === "√v"),
    JSON.stringify(fieldSizes)
  );

  const wrapped = await sizesOf(circle({ area: datum(9) }), rows);
  check(
    "a datum(...) area is an area too: it is rooted",
    wrapped.every(
      (s: any) => Math.abs(s.datum - (2 / Math.sqrt(Math.PI)) * 3) < 1e-9
    ),
    JSON.stringify(wrapped)
  );

  for (const other of ["r", "w", "h"]) {
    const message = await errorOf(() =>
      circle({ area: "v", [other]: 3 })(rows)
    );
    check(
      `area and ${other} together is an error`,
      message.includes("pass one of r, area, w, or h"),
      message
    );
  }

  const negative = await errorOf(() => circle({ area: -4 })(rows));
  check(
    "a negative area is an error",
    negative.includes("at least 0"),
    negative
  );

  // Rendered in a spread, the one σ that fits the row scales every circle's
  // side, so area / value is one constant and the radii go as √value.
  const data = [
    { k: "a", v: 1 },
    { k: "b", v: 4 },
    { k: "c", v: 9 },
  ];
  const dots = ellipsesOf(
    await chart(data, { axes: false })
      .flow(spread({ by: "k", dir: "x", spacing: 0 }))
      .mark(circle({ area: "v" }))
      .toDisplayList({ w: 300, h: 300 })
  );
  check("one ellipse per row", dots.length === 3, `${dots.length}`);
  check(
    "an area draws round circles",
    dots.every((e) => Math.abs(e.rx - e.ry) < 1e-6),
    JSON.stringify(dots)
  );
  const perValue = dots.map((e, i) => (Math.PI * e.rx * e.rx) / data[i].v);
  check(
    "each circle's area is proportional to its value",
    perValue.every((a) => Math.abs(a / perValue[0] - 1) < 1e-9),
    JSON.stringify(perValue)
  );
  check(
    "the row of circles fills the width it is given",
    Math.abs(2 * dots.reduce((s, e) => s + e.rx, 0) - 300) < 1e-6,
    JSON.stringify(dots)
  );
}

console.log("# area: a square root does not add up (#972, #1197)");
{
  const { stack, Unit, Trait } = GoFish as any;
  const revenue = [
    { k: "a", revenue: 10 },
    { k: "b", revenue: 20 },
  ];
  // √(a + b) is not √a + √b, so √USD has no CanSum, whether USD's own
  // traits are known (summable) or unknown (its name alone).
  for (const [label, unit] of [
    ["a summable unit", Unit("USD", { traits: [Trait.summable()] })],
    ["a unit known by its name alone", "USD"],
  ] as const) {
    const message = await errorOf(() =>
      chart(typed(revenue, { values: { revenue: unit } }))
        .flow(stack({ by: "k", dir: "y" }))
        .mark(circle({ area: "revenue" }))
        .toDisplayList({ w: 300, h: 300 })
    );
    check(
      `${label}: a stack of area circles is refused (√USD cannot be summed)`,
      message.includes('"√USD", the square root of "USD"') &&
        message.includes("Square roots do not add up"),
      message
    );
  }
  const spreadMessage = await errorOf(() =>
    chart(
      typed(revenue, {
        values: { revenue: Unit("USD", { traits: [Trait.summable()] }) },
      })
    )
      .flow(spread({ by: "k", dir: "y" }))
      .mark(circle({ area: "revenue" }))
      .toDisplayList({ w: 300, h: 300 })
  );
  check(
    "a spread of area circles in √USD sums nothing, so it draws",
    spreadMessage === "",
    spreadMessage
  );
}

console.log("# #1087: an aspect lock ties its data unit's σ on both axes");
{
  const data = [
    { k: "A", v: 30 },
    { k: "B", v: 80 },
    { k: "C", v: 45 },
  ];
  for (const mark of [
    ["circle({ r })", circle({ r: "v" })],
    ["circle({ h })", circle({ h: "v" })],
    ["circle({ w })", circle({ w: "v" })],
    [
      "ellipse({ h, aspectRatio: 1 })",
      GoFish.ellipse({ h: "v", aspectRatio: 1 }),
    ],
  ] as const) {
    const dots = ellipsesOf(
      await chart(data, { axes: false })
        .flow(spread({ by: "k", dir: "x", spacing: 0 }))
        .mark(mark[1])
        .toDisplayList({ w: 400, h: 300 })
    );
    const right = Math.max(...dots.map((e) => e.cx + e.rx));
    const bottom = Math.max(...dots.map((e) => e.cy + e.ry));
    check(
      `${mark[0]} in a spread fits the width (σ = min(H / max v, W / Σv))`,
      right <= 400 + 1e-6 && bottom <= 300 + 1e-6,
      JSON.stringify(dots)
    );
    check(
      `${mark[0]}: the row fills the binding axis, x`,
      Math.abs(2 * dots.reduce((s, e) => s + e.rx, 0) - 400) < 1e-6,
      JSON.stringify(dots)
    );
  }
}

console.log("# #1087: rect's aspect lock follows the same rules as circle's");
{
  const { rect, scatter } = GoFish as any;
  // A rect's aspect lock is the circle's (`elaborateOwnDims`): the derived
  // axis takes the given data size, so a row of locked rects lays out as a
  // row of circles of the same sizes does.
  const boxesOf = (dl: any) =>
    kindsOf(dl, ["rect", "ellipse"]).map((it) =>
      it.kind === "rect"
        ? [it.x, it.y, it.w ?? it.width, it.h ?? it.height]
        : [it.cx - it.rx, it.cy - it.ry, 2 * it.rx, 2 * it.ry]
    );
  const same = (a: number[][], b: number[][]) =>
    a.length === b.length &&
    a.every((r, i) => r.every((v, j) => Math.abs(v - b[i][j]) < 1e-6));
  const spreadData = [
    { k: "A", v: 30 },
    { k: "B", v: 80 },
    { k: "C", v: 45 },
  ];
  const inSpread = (mark: unknown) =>
    chart(spreadData, { axes: false })
      .flow(spread({ by: "k", dir: "x", spacing: 0 }))
      .mark(mark)
      .toDisplayList({ w: 400, h: 300 })
      .then(boxesOf);
  for (const key of ["w", "h"]) {
    const boxes = await inSpread(rect({ [key]: "v", aspectRatio: 1 }));
    const circles = await inSpread(circle({ [key]: "v" }));
    check(
      `rect({ ${key}, aspectRatio: 1 }) in a spread lays out as circle({ ${key} })`,
      same(boxes, circles),
      JSON.stringify({ boxes, circles })
    );
  }
  const years = [
    { year: 2000, value: 10 },
    { year: 2001, value: 40 },
    { year: 2002, value: 20 },
  ];
  const atYears = (mark: unknown) =>
    chart(years, { axes: false })
      .flow(scatter({ by: "year", x: "year" }))
      .mark(mark)
      .toDisplayList({ w: 300, h: 300 })
      .then(boxesOf);
  for (const key of ["w", "h"]) {
    const boxes = await atYears(rect({ [key]: "value", aspectRatio: 1 }));
    const circles = await atYears(circle({ [key]: "value" }));
    check(
      `rect({ ${key}, aspectRatio: 1 }) placed on x only lays out as circle({ ${key} })`,
      same(boxes, circles),
      JSON.stringify({ boxes, circles })
    );
  }
}

console.log("# a mark returned by a function reads the scatter group's rows");
{
  const { scatter, Coord } = GoFish as any;
  const rows = [
    { s: 1, y: 1 },
    { s: 2, y: 2 },
    { s: 3, y: 3 },
  ];
  // The radius shares the x axis's field. Losing the row makes the radius
  // zero and changes the room the coordinate transform leaves for each dot.
  for (const coord of ["polar", "clock", "wavy"]) {
    const draw = async (mark: unknown) =>
      ellipsesOf(
        await chart(rows, { coord: Coord[coord]() })
          .flow(scatter({ x: "s", y: "y" }))
          .mark(mark)
          .toDisplayList({ w: 200, h: 200 })
      );
    const direct = await draw(circle({ r: "s" }));
    const returned = await draw(() => circle({ r: "s" }));
    check(
      `${coord}: a returned circle has the same centers and radii as a direct circle`,
      direct.length === rows.length &&
        direct.every((d) => d.rx > 0) &&
        JSON.stringify(returned) === JSON.stringify(direct),
      JSON.stringify({ direct, returned })
    );
  }
}

console.log("# a callback returning a combinator has already chosen its children");
{
  const { scatter, tile, group } = GoFish as any;
  for (const [name, combine] of [["tile", tile], ["group", group]] as const) {
    for (const named of [false, true]) {
      const seen: number[] = [];
      const child = (input: unknown[]) => {
        seen.push(input.length);
        return circle({ r: 3 });
      };
      await chart([{ s: 1, y: 1 }, { s: 2, y: 2 }])
        .flow(scatter({ x: "s", y: "y" }))
        .mark(() => {
          const mark = combine({}, [child]);
          return named ? mark.name("cells") : mark;
        })
        .toDisplayList({ w: 200, h: 200 });
      check(
        `a returned ${named ? "named " : ""}${name} keeps its root input`,
        seen.join() === "0,0",
        JSON.stringify(seen)
      );
    }
  }
}

console.log("# #972: a glyph size is a scale of its own");
{
  const { scatter, partition, Binning, Coord } = GoFish as any;
  const rows = [
    { a: 1, b: 10, n: 4 },
    { a: 3, b: 30, n: 9 },
    { a: 9, b: 90, n: 1 },
  ];
  // At a point, the unit's widest glyph spans the glyph range (30 px, a
  // placeholder until chart options set it), whatever the axes' scales.
  const dots = ellipsesOf(
    await chart(rows)
      .flow(scatter({ by: "a", x: "a", y: "b" }))
      .mark(circle({ area: "n" }))
      .toDisplayList({ w: 300, h: 300 })
  );
  check(
    "a scatter's largest bubble is the glyph range across",
    Math.abs(Math.max(...dots.map((e) => 2 * e.rx)) - 30) < 1e-6,
    JSON.stringify(dots)
  );
  check(
    "a bubble's area is proportional to its value",
    dots.every(
      (e, i) => Math.abs((e.rx * e.rx) / rows[i].n / ((15 * 15) / 9) - 1) < 1e-9
    ),
    JSON.stringify(dots)
  );

  // In a cell, the unit's σ is the largest at which every glyph fits its
  // cell: k = min_i(cell_i / d_i).
  const cells = ellipsesOf(
    await chart(rows)
      .flow(
        partition({
          by: {
            x: field("a").bin(Binning.step(1)),
            y: field("b").bin(Binning.step(10)),
          },
        })
      )
      .mark(circle({ area: field("a").count() }))
      .toDisplayList({ w: 300, h: 300 })
  ).filter((e) => e.rx > 0);
  // The first two rows are two cells apart on both axes.
  const cellPx = Math.min(
    Math.abs(cells[1].cx - cells[0].cx) / 2,
    Math.abs(cells[1].cy - cells[0].cy) / 2
  );
  check(
    "a 2D histogram's largest circle fits its cell exactly",
    Math.abs(Math.max(...cells.map((e) => 2 * e.rx)) - cellPx) < 1e-6,
    JSON.stringify({ cells, cellPx })
  );

  // A coordinate transform warps a length of its space, not a glyph.
  const kinds = async (flow: unknown) =>
    kindsOf(
      await chart(rows, { coord: Coord.polar() })
        .flow(flow)
        .mark(circle({ area: "n" }))
        .toDisplayList({ w: 300, h: 300 }),
      ["ellipse", "path"]
    ).map((it) => it.kind);
  const bubbles = await kinds(scatter({ by: "a", x: "a", y: "b" }));
  check(
    "in polar, a scatter's bubbles stay round",
    bubbles.length === 3 && bubbles.every((k) => k === "ellipse"),
    JSON.stringify(bubbles)
  );
  const warped = await kinds(spread({ by: "a", dir: "x" }));
  check(
    "in polar, a spread's circles are lengths of the space, so they warp",
    warped.length === 3 && warped.every((k) => k === "path"),
    JSON.stringify(warped)
  );

  // Glyph status is per axis: a histogram bar is placed in a bin cell on x,
  // but its height is not in x's unit and it has no datum position on y, so
  // the height is a length of y. The tallest bar fills the plot's height.
  const { rect } = GoFish as any;
  const bars = kindsOf(
    await chart([{ v: 1 }, { v: 1.2 }, { v: 2.5 }, { v: 3 }, { v: 3.1 }], {
      axes: true,
      w: 300,
      h: 200,
    })
      .flow(partition({ by: field("v").bin(Binning.step(1)), dir: "x" }))
      .mark(rect({ h: field("v").count(), inset: 0.5 }))
      .toDisplayList(),
    ["rect"]
  );
  check(
    "a histogram bar's height is a length of y, not a glyph",
    Math.abs(Math.max(...bars.map((b) => Math.abs(b.h ?? b.height))) - 200) <
      1e-6,
    JSON.stringify(bars)
  );
}

console.log(
  "# #972: an aspect lock's derived size follows the size it is given"
);
{
  const { scatter, Coord } = GoFish as any;
  const years = [
    { year: 2000, value: 10 },
    { year: 2001, value: 40 },
    { year: 2002, value: 20 },
  ];
  const draw = (mark: unknown, opts: object = { axes: false }) =>
    chart(years, opts)
      .flow(scatter({ by: "year", x: "year" }))
      .mark(mark)
      .toDisplayList({ w: 300, h: 300 });
  // `h` is given on y, where nothing places the circle at a datum, so it is
  // a length of y: the tallest circle fills the plot's height, as a
  // histogram bar does. The width follows it in pixels and claims nothing on
  // x, where the circle sits at a year: the years span the whole width.
  const byH = ellipsesOf(await draw(circle({ h: "value" })));
  check(
    "circle({ h }) placed on x only is a length of y: the tallest fills the height",
    Math.abs(Math.max(...byH.map((e) => 2 * e.ry)) - 300) < 1e-6 &&
      byH.every((e) => Math.abs(e.rx - e.ry) < 1e-9),
    JSON.stringify(byH)
  );
  check(
    "its derived width claims nothing on x: the years span the width",
    Math.abs(byH[0].cx - 0) < 1e-6 && Math.abs(byH[2].cx - 300) < 1e-6,
    JSON.stringify(byH)
  );
  // A length of the space warps in polar, as a histogram bar's height does.
  const kinds = async (mark: unknown) =>
    kindsOf(await draw(mark, { coord: Coord.polar() }), [
      "ellipse",
      "path",
    ]).map((it) => it.kind);
  const warped = await kinds(circle({ h: "value" }));
  check(
    "in polar, circle({ h }) placed on x only warps (a length of r)",
    warped.length === 3 && warped.every((k) => k === "path"),
    JSON.stringify(warped)
  );
  // `w` is given on x, where the circle sits at a year: a glyph, and its
  // derived height is the same glyph size.
  const byW = ellipsesOf(await draw(circle({ w: "value" })));
  check(
    "circle({ w }) placed on x is a glyph: the widest is the glyph range",
    Math.abs(Math.max(...byW.map((e) => 2 * e.rx)) - 30) < 1e-6 &&
      byW.every((e) => Math.abs(e.rx - e.ry) < 1e-9),
    JSON.stringify(byW)
  );
  const round = await kinds(circle({ w: "value" }));
  check(
    "in polar, circle({ w }) placed on x stays round",
    round.length === 3 && round.every((k) => k === "ellipse"),
    JSON.stringify(round)
  );
}

console.log("# #972: a glyph's sizes join no unit of an axis it sits on");
{
  const { scatter, layer } = GoFish as any;
  const near = (a: number[][], b: number[][]) =>
    a.length === b.length &&
    a.every((r, i) => r.every((v, j) => Math.abs(v - b[i][j]) < 1e-6));
  const flat = (dots: Dot[]) => dots.map((e) => [e.cx, e.cy, e.rx, e.ry]);
  const plotRows = [
    { k: "a", x: 1, y: 1, n: 100 },
    { k: "b", x: 2, y: 3, n: 400 },
    { k: "c", x: 3, y: 2, n: 900 },
  ];
  const plot = () =>
    chart(plotRows, { w: 300, h: 300, axes: false })
      .flow(scatter({ by: "k", x: "x", y: "y" }))
      .mark(circle({ area: "n" }));
  // A circle placed at a datum on x only is a glyph on y too: its size
  // there is drawn by the glyph scale, so its √n never joins the plot's
  // y beside it (the spread's cross axis), and the plot is drawn as it is
  // alone.
  const alone = flat(ellipsesOf(await plot().toDisplayList()));
  const both = flat(
    ellipsesOf(
      await spread({ dir: "x", spacing: 24, alignment: "start" }, [
        plot(),
        chart(
          [
            { n: 400, at: 0 },
            { n: 900, at: 0 },
          ],
          { axes: false }
        )
          .flow(scatter({ x: "at", alignment: "start" }))
          .mark(circle({ area: "n" })),
      ]).toDisplayList()
    )
  );
  check(
    "a key placed on x only beside a bubble plot leaves the plot as it is alone",
    near(alone, [
      [5, 295, 5, 5],
      [145, 10, 10, 10],
      [285, 152.5, 15, 15],
    ]) && near(both.slice(0, 3), alone),
    JSON.stringify({ alone, both })
  );
  check(
    "its circles are the plot's sizes, on one center and one bottom",
    near(both.slice(3), [
      [339, 290, 10, 10],
      [339, 285, 15, 15],
    ]),
    JSON.stringify(both.slice(3))
  );

  // A layer that holds a glyph is the glyph to its parent: placed at its
  // point and drawn at the glyph scale, as the bare circle is.
  const rows = [
    { n: 100, i: 0 },
    { n: 400, i: 1 },
    { n: 900, i: 2 },
  ];
  const row = async (mark: unknown) =>
    flat(
      ellipsesOf(
        await chart(rows, { axes: false, w: 120, h: 40 })
          .flow(scatter({ by: "n", x: "i", y: 0 }))
          .mark(mark)
          .toDisplayList()
      )
    );
  const bare = await row(circle({ area: "n" }));
  const held = await row(layer([circle({ area: "n" })]));
  check(
    "a circle in a layer at a point is placed and sized as the bare circle",
    near(bare, [
      [5, 15, 5, 5],
      [55, 15, 10, 10],
      [105, 15, 15, 15],
    ]) && near(held, bare),
    JSON.stringify({ bare, held })
  );

  // A key over `domain("n")` is made once the plot's scales are fixed, so
  // its units are newer than the plot's. A hidden circle of a column of its
  // own (`m`) joins `n`'s class on the layer's axes; the class keeps the
  // plot's key, so the plot keeps its sizes and the key is drawn at them.
  const { domain, derive } = GoFish as any;
  const late = flat(
    ellipsesOf(
      await spread({ dir: "x", spacing: 24, alignment: "start" }, [
        plot(),
        chart(domain("n").ticks(3), { axes: false })
          .flow(
            derive((r: { n: number }[]) =>
              r.filter((d) => d.n > 0).map((d) => ({ ...d, m: 900 }))
            ),
            scatter({ x: datum(0), alignment: "start" })
          )
          .mark(
            layer([circle({ area: "m" }).hidden(true), circle({ area: "n" })])
          ),
      ]).toDisplayList()
    )
  );
  check(
    "a key over domain() whose layer joins a column of its own keeps the plot's sizes",
    near(late.slice(0, 3), alone) &&
      near(
        late.slice(3).map((r) => [r[2]]),
        [[Math.sqrt(50)], [10], [Math.sqrt(150)], [Math.sqrt(200)]]
      ),
    JSON.stringify(late)
  );
}

console.log("# #972: a size's kind belongs to its unit in its scale scope");
{
  const { scatter, group, rect } = GoFish as any;
  const near = (a: number[][], b: number[][]) =>
    a.length === b.length &&
    a.every((r, i) => r.every((v, j) => Math.abs(v - b[i][j]) < 1e-6));
  const flat = (dots: Dot[]) => dots.map((e) => [e.cx, e.cy, e.rx, e.ry]);
  const plotRows = [
    { name: "a", x: 1, y: 1, pop: 100 },
    { name: "b", x: 2, y: 3, pop: 400 },
    { name: "c", x: 3, y: 2, pop: 900 },
  ];
  const keyRows = [{ pop: 400 }, { pop: 900 }];
  const plot = () =>
    chart(plotRows, { w: 200, h: 200 })
      .flow(scatter({ by: "name", x: "x", y: "y" }))
      .mark(circle({ area: "pop" }));
  // The plot alone: its widest bubble (900) spans the glyph range, so its
  // size scale draws a value v at radius 15 √(v / 900).
  const alone = flat(ellipsesOf(await plot().toDisplayList()));
  const radiusOf = (v: number) => 15 * Math.sqrt(v / 900);
  const beside = async (flow: unknown, options: object = { axes: false }) =>
    flat(
      ellipsesOf(
        await spread({ dir: "x", spacing: 24, alignment: "start" }, [
          plot(),
          chart(keyRows, options).flow(flow).mark(circle({ area: "pop" })),
        ]).toDisplayList()
      )
    );
  // Every circle sized by `pop` in the plot's scope is drawn by the plot's
  // size scale, whatever operator holds it: no datum places the key's
  // circles, but `pop` is a glyph unit of the scope.
  for (const [label, flow] of [
    ["group", group({})],
    ['spread({ dir: "x" })', spread({ dir: "x" })],
    ["scatter({ x: 0 }) (a literal pixel)", scatter({ x: 0 })],
  ] as const) {
    const both = await beside(flow);
    check(
      `a key under ${label} beside a bubble plot leaves the plot as it is alone`,
      near(both.slice(0, 3), alone),
      JSON.stringify({ alone, both })
    );
    check(
      `a key under ${label} draws its circles at the plot's size scale`,
      both.length === 5 &&
        both
          .slice(3)
          .every(
            (r, i) =>
              Math.abs(r[2] - radiusOf(keyRows[i].pop)) < 1e-6 &&
              Math.abs(r[3] - r[2]) < 1e-9
          ),
      JSON.stringify(both.slice(3))
    );
  }
  // Side by side under spread, overlaid under group.
  const spreadKey = (await beside(spread({ dir: "x" }))).slice(3);
  check(
    "under spread the key's circles sit side by side",
    spreadKey[1][0] - spreadKey[1][2] >= spreadKey[0][0] + spreadKey[0][2] - 1e-6,
    JSON.stringify(spreadKey)
  );

  // A glyph carries no data into its parent, as its type is UNDEFINED
  // there: a key of glyphs beside a plot with axes (a layer whose x the
  // spread's scope reads) leaves no data on the spread's x to mix with.
  const warnings: string[] = [];
  const warn = console.warn;
  console.warn = (...args: unknown[]) => warnings.push(args.join(" "));
  try {
    await spread({ dir: "x", spacing: 24, alignment: "start" }, [
      chart(plotRows, { w: 200, h: 200 })
        .flow(scatter({ by: "name", x: "x", y: "y" }))
        .mark(circle({ area: "pop" })),
      chart(keyRows, { axes: false }).flow(group({})).mark(circle({ area: "pop" })),
    ]).toDisplayList();
  } finally {
    console.warn = warn;
  }
  check(
    "a key of glyphs beside a plot with axes mixes no data-driven and flexible sizes",
    !warnings.some((w) => w.includes("mixes data-driven")),
    JSON.stringify(warnings)
  );

  // A key chart that owns its scales sizes its circles over its own domain:
  // `pop` is no glyph unit of its scope, so they are lengths, as before.
  const own = (
    await beside(group({}), { axes: false, scales: "independent" })
  ).slice(3);
  check(
    'a key with scales: "independent" draws its circles as lengths of its own space',
    near(own, OWN_SCOPE_KEY),
    JSON.stringify(own)
  );

  // With no circle placed at a datum anywhere, no unit is a glyph unit:
  // circles in a spread are lengths and fill the room.
  const lengths = flat(
    ellipsesOf(
      await chart(plotRows, { w: 300, h: 300, axes: false })
        .flow(spread({ by: "name", dir: "x", spacing: 0 }))
        .mark(circle({ area: "pop" }))
        .toDisplayList()
    )
  );
  check(
    "circles no datum places are lengths: the row fills the width",
    near(lengths, NO_GLYPH_ROW),
    JSON.stringify(lengths)
  );

  // Bars of `pop` beside bubbles of `pop`: the bars' heights are in `pop`,
  // the bubbles' lengths in √pop, two units, so the bars stay lengths and
  // the tallest fills its chart's height.
  const bars = kindsOf(
    await spread({ dir: "x", spacing: 24, alignment: "start" }, [
      plot(),
      chart(plotRows, { w: 90, h: 120, axes: false })
        .flow(spread({ by: "name", dir: "x" }))
        .mark(rect({ h: "pop" })),
    ]).toDisplayList(),
    ["rect"]
  ).filter((b) => b.datum !== undefined);
  check(
    "bars of pop beside bubbles of pop are lengths: the tallest fills 120 px",
    Math.abs(Math.max(...bars.map((b) => Math.abs(b.h ?? b.height))) - 120) <
      1e-6,
    JSON.stringify(bars)
  );

  // One unit drawn by two kinds of mark: `circle({ r: "pop" })` placed at a
  // datum makes `pop` a glyph unit, so a `rect({ w: "pop" })` in the same
  // scope that no datum places is drawn at the same size scale.
  const mixed = await spread({ dir: "y", spacing: 24, alignment: "start" }, [
    chart(plotRows, { w: 200, h: 200, axes: false })
      .flow(scatter({ by: "name", x: "x", y: "y" }))
      .mark(circle({ r: "pop" })),
    chart(plotRows, { axes: false })
      .flow(spread({ by: "name", dir: "y" }))
      .mark(rect({ w: "pop", h: 10 })),
  ]).toDisplayList();
  const rings = ellipsesOf(mixed);
  const widths = kindsOf(mixed, ["rect"]).map((b) => Math.abs(b.w ?? b.width));
  // A circle draws `r` at twice its value across, so a rect as wide as a
  // value is as wide as the circle of that value's radius.
  check(
    "a rect({ w: pop }) beside placed circle({ r: pop }) is drawn at the circles' scale",
    widths.length === 3 &&
      widths.every((w, i) => Math.abs(w - rings[i].rx) < 1e-6),
    JSON.stringify({ rings, widths })
  );
}

console.log("# #972: a size given with its own start is a length from it");
{
  const { rect } = GoFish as any;
  // A Gantt bar: `x` and `w` on one axis are one span, `[start, start +
  // days]`, so `days` is a length of x, though it is another field than
  // `start`. x spans 0 to 10 over 100 px: 10 px a day.
  const bars = kindsOf(
    await chart(
      [
        { task: "a", start: 0, days: 5 },
        { task: "b", start: 4, days: 6 },
      ],
      { w: 100, h: 50, axes: false }
    )
      .flow(spread({ by: "task", dir: "y", spacing: 0 }))
      .mark(rect({ x: "start", w: "days", h: 10 }))
      .toDisplayList(),
    ["rect"]
  ).map((b) => [b.x, Math.abs(b.w ?? b.width)]);
  const want = [
    [0, 50],
    [40, 60],
  ];
  check(
    "rect({ x: start, w: days }) spans its days on x: [[0, 50], [40, 60]]",
    bars.length === 2 &&
      bars.every((r, i) => r.every((v, j) => Math.abs(v - want[i][j]) < 1e-6)),
    JSON.stringify(bars)
  );
}

console.log("# a dims option takes a datum only in a slot");
{
  // Each channel kind reads a wrapped value itself; a dims bag is axis
  // names, so one datum for the whole bag is an error, not a mark with no
  // value (which would not be drawn) or a bag keyed by the datum's fields.
  const message = await errorOf(() => circle({ r: 5, dims: datum(5) })(rows));
  check(
    "dims: datum(5) is an error naming the slot form",
    message.includes("A dims option takes axis names"),
    message
  );
  const drawn = ellipsesOf(
    await chart(rows)
      .mark(circle({ r: 5, dims: { y: datum(5) } }))
      .toDisplayList({ w: 100, h: 100 })
  );
  check(
    "dims: { y: datum(5) } is drawn",
    drawn.length === 1 && drawn[0].rx === 5,
    JSON.stringify(drawn)
  );
}

console.log("# #972: a glyph unit's σ with no room to bound it");
{
  const { scatter } = GoFish as any;
  const radii = async (ns: number[]) =>
    ellipsesOf(
      await chart(ns.map((n, i) => ({ a: i, b: i, n })))
        .flow(scatter({ by: "a", x: "a", y: "b" }))
        .mark(circle({ area: "n" }))
        .toDisplayList({ w: 300, h: 300 })
    ).map((e) => e.rx);
  // Every value 0: the unit's widest glyph is 0 wide, so no room bounds σ,
  // and every glyph is drawn 0 wide at any σ.
  const zero = await radii([0, 0]);
  check(
    "areas that are all 0 draw circles 0 wide",
    zero.length === 2 && zero.every((r) => r === 0),
    JSON.stringify(zero)
  );
  const equal = await radii([5, 5]);
  check(
    "equal areas each fill the glyph range",
    equal.every((r) => Math.abs(2 * r - 30) < 1e-9),
    JSON.stringify(equal)
  );
  const some = await radii([0, 4]);
  check(
    "a 0 area beside another draws 0 wide, and the other fills the range",
    some[0] === 0 && Math.abs(2 * some[1] - 30) < 1e-9,
    JSON.stringify(some)
  );
}

console.log("# #972: glyph sizes lay out in linear time");
{
  const { scatter } = GoFish as any;
  // Each glyph's room comes from its parent's sharing plan, and its unit's
  // σ from bounds built once before the claim walk, so a bubble scatter's layout
  // grows with its points, not their square (5k points took ~9 s when each
  // glyph rescanned every constraint and room).
  const n = 5000;
  const points = Array.from({ length: n }, (_, i) => ({
    id: i,
    a: (i * 37) % 101,
    b: (i * 53) % 97,
    n: 1 + (i % 7),
  }));
  const start = performance.now();
  const bubbles = ellipsesOf(
    await chart(points)
      .flow(scatter({ by: "id", x: "a", y: "b" }))
      .mark(circle({ area: "n" }))
      .toDisplayList({ w: 300, h: 300 })
  );
  const ms = performance.now() - start;
  check(
    `a ${n}-point bubble scatter lays out in under 4 s (${Math.round(ms)} ms)`,
    bubbles.length === n && ms < 4000,
    `${bubbles.length} bubbles in ${Math.round(ms)} ms`
  );
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
