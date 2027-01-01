/**
 * The layout of a compositor whose result lies inside its first operand
 * (`atop`, `subtract`): each later operand is laid out in the first
 * operand's box, so one that fills the room it is given covers the first
 * operand exactly, wherever the first operand sits.
 */
// @ts-ignore -- dist may not exist at typecheck time; the test script builds first.
import * as GoFish from "../../dist/index.js";
import { check, items, report } from "./testHelpers";

const { atop, chart, Coord, exclude, rect, spread, subtract } = GoFish as any;

const rows = [
  { cat: "a", count: 30 },
  { cat: "b", count: 80 },
  { cat: "c", count: 55 },
];

console.log("# atop lays a filling operand out in its first operand's box");
{
  const dl = await chart(rows, { w: 200, h: 300, axes: false })
    .flow(spread({ by: "cat", dir: "x" }))
    .mark(
      atop([rect({ h: "count", fill: "steelblue" }), rect({ fill: "orange" })])
    )
    .toDisplayList();
  // Each composite draws its operands' paint: the rects are inside them.
  const drawn = items(dl)
    .flatMap((c) => (c.operands ?? []).flatMap((o: any) => o.paint))
    .filter((i: any) => i.kind === "rect");
  const firsts = drawn.filter((i) => i.style?.fill === "steelblue");
  const fills = drawn.filter((i) => i.style?.fill === "orange");
  check(
    "one first operand and one filler per row",
    firsts.length === 3 && fills.length === 3,
    drawn
  );
  const same = (a: any, b: any) =>
    ["x", "y", "w", "h"].every((k) => Math.abs(a[k] - b[k]) < 1e-6);
  check(
    "each filler has its bar's box, not the whole column's",
    firsts.every((f, i) => same(f, fills[i])),
    { firsts, fills }
  );
}

console.log(
  "\n# a compositor's bbox under a curved coord holds its drawing (#1298)"
);
{
  const wide = () => rect({ h: "count", fill: "steelblue" });
  const small = () => rect({ w: 10, h: 10 });
  const cases: [string, any, () => any][] = [
    ["subtract of wedges", subtract, wide],
    ["exclude of wedges", exclude, wide],
    ["subtract of pixel rects", subtract, small],
    ["exclude of pixel rects", exclude, small],
  ];
  for (const [name, operator, operand] of cases) {
    const dl = await chart([rows[1]], {
      w: 200,
      h: 200,
      axes: false,
      coord: Coord.polar(),
    })
      .mark(() => operator([operand(), operand()]))
      .toDisplayList();
    const [composite] = items(dl).filter((i) => i.kind === "composite");
    const first = composite.operands[0].paint[0];
    // The points of a path's straight pieces, or a rect's two corners.
    const points: number[][] =
      first.kind === "rect"
        ? [
            [first.x, first.y],
            [first.x + first.w, first.y + first.h],
          ]
        : [...first.d.matchAll(/[ML] ?(-?[\d.]+)[ ,](-?[\d.]+)/g)].map((m) => [
            Number(m[1]),
            Number(m[2]),
          ]);
    const { x, y, w, h } = composite.bbox;
    const tol = 0.5;
    check(
      name,
      points.length > 1 &&
        points.every(
          ([px, py]) =>
            px >= x - tol &&
            px <= x + w + tol &&
            py >= y - tol &&
            py <= y + h + tol
        ),
      { bbox: composite.bbox, first }
    );
  }
}

report();
