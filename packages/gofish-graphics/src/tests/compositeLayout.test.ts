/**
 * The layout of a compositor whose result lies inside its first operand
 * (`atop`, `subtract`): each later operand is laid out in the first
 * operand's box, so one that fills the room it is given covers the first
 * operand exactly, wherever the first operand sits.
 *
 * Run: `pnpm build && tsx src/tests/compositeLayout.test.ts` (wired as
 * `pnpm test:composite-layout`).
 */
// @ts-ignore -- dist may not exist at typecheck time; the test script builds first.
import * as GoFish from "../../dist/index.js";
import { check, items, report } from "./testHelpers";

const { atop, chart, rect, spread } = GoFish as any;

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

report();
