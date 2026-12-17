/**
 * Under a coord, `tree()` lays its nodes out inside the coord and draws its
 * links outside it, on the screen, between where the nodes are drawn
 * (`tree.tsx`). So a `linear` link is a straight chord from one drawn node
 * center to the other, not an arc through the space.
 *
 * Run: `pnpm --filter gofish-gotree test` (needs gofish-graphics built).
 */
import { circle, Coord, Curve, layer, Spacing } from "gofish-graphics";
import { tree, spread } from "../src";

type Pt = [number, number];
let failed = 0;
const check = (name: string, ok: boolean, detail?: string) => {
  if (!ok) failed++;
  console.log(
    `  ${ok ? "ok " : "FAIL"} ${name}${ok ? "" : ` ${detail ?? ""}`}`
  );
};
const pointsOf = (d: string): Pt[] => {
  const nums = (d.match(/-?\d+(\.\d+)?(e-?\d+)?/g) ?? []).map(Number);
  const out: Pt[] = [];
  for (let i = 0; i + 1 < nums.length; i += 2) out.push([nums[i], nums[i + 1]]);
  return out;
};
const walk = (items: any[], out: any[] = []): any[] => {
  for (const it of items) {
    out.push(it);
    if (it.children) walk(it.children, out);
  }
  return out;
};
const near = (a: Pt, b: Pt) =>
  Math.abs(a[0] - b[0]) < 0.01 && Math.abs(a[1] - b[1]) < 0.01;

const data = {
  name: "root",
  children: [
    { name: "a", children: [{ name: "a1" }, { name: "a2" }] },
    { name: "b" },
    { name: "c" },
  ],
};

async function main() {
  console.log("\n# tree() draws its links on the screen");
  const dl = await layer({ w: 300, h: 300 }, [
    tree(
      {
        node: () => circle({ r: 4, fill: "black" }),
        link: { curve: Curve.linear(), stroke: "red" },
        parentChild: spread({
          dir: "y",
          spacing: Spacing.pitch(60, { at: "middle" }),
        }),
        sibling: spread({
          dir: "x",
          spacing: Spacing.pitch(Math.PI / 3, { at: "middle" }),
        }),
        coord: Coord.polar(),
      },
      data
    ),
  ]).toDisplayList();
  const items = walk(dl.items);
  const centers: Pt[] = items
    .filter((it) => it.kind === "ellipse")
    .map((it) => [it.cx, it.cy]);
  const links: Pt[][] = items
    .filter((it) => it.kind === "path" && it.style?.stroke === "red")
    .map((it) => pointsOf(it.d));
  const onCenter = (p: Pt) => centers.some((c) => near(c, p));
  check(
    "each link is a straight segment between two drawn node centers",
    links.length === 5 &&
      links.every((l) => l.length === 2 && onCenter(l[0]) && onCenter(l[1])),
    JSON.stringify(links)
  );
  console.log(`\n${failed === 0 ? "all passed" : `${failed} failed`}`);
  if (failed > 0) (globalThis as any).process.exit(1);
}

main().catch((e) => {
  console.error(e);
  (globalThis as any).process.exit(1);
});
