/**
 * The `spacing` options of the waffle templates (#1382): the gap between the
 * squares, and, for `waffleTemplate`, the gap between the groups.
 */
// The library first, so its modules initialize in their usual order.
import "../lib";
import { waffleMark } from "../templates/waffle";
import { waffleTemplate } from "../templates/waffleTemplate";
import { check, items, report } from "./testHelpers";

const data = ["a", "a", "a", "a", "b", "b", "b", "b"].map((k) => ({ k }));
const options = {
  chunkSize: 2,
  spacing: 3,
  rectSize: 10,
  fillFn: () => "red",
};

/** The gaps between neighboring squares on one axis, one per distinct pair. */
const gaps = async (node: any, axis: "x" | "y"): Promise<number[]> => {
  const dl = await node.toDisplayList({ w: 200, h: 200, axes: false });
  const at = items(dl)
    .filter((i) => i.kind === "rect")
    .map((i) => Math.round(i[axis]! * 1e6) / 1e6);
  const sorted = [...new Set(at)].sort((a, b) => a - b);
  return sorted.slice(1).map((v, i) => v - sorted[i] - options.rectSize);
};
const same = (a: number[], b: number[]) =>
  a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) < 1e-6);

console.log("# waffleMark leaves its spacing between squares");
{
  const x = await gaps(waffleMark(data, options), "x");
  const y = await gaps(waffleMark(data, options), "y");
  check("along a row", same(x, [3]), x);
  check("between rows", same(y, [3, 3, 3]), y);
}

console.log("# waffleTemplate also leaves x.spacing between groups");
{
  const node = () =>
    waffleTemplate(data, {
      ...options,
      x: { field: "k", sort: ["a", "b"], spacing: 7 },
    });
  const x = await gaps(node(), "x");
  const y = await gaps(node(), "y");
  check("in a row, and between groups", same(x, [3, 7, 3]), x);
  check("between rows", same(y, [3]), y);
}
report();
