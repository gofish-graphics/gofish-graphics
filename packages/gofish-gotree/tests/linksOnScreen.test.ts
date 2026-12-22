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

  // A step link that turns at the parent: along the parent's x first, then
  // across to the child, so every link out of one parent starts down one
  // vertical line. Under a coord and in a flat tree alike.
  console.log("\n# a step link turns at its parent's end");
  const stepLinks = async (
    coord: unknown,
    curve: unknown = Curve.orthogonal({ turn: "start", bend: "x" })
  ) => {
    const dl = await layer({ w: 300, h: 300 }, [
      tree(
        {
          node: () => circle({ r: 4, fill: "black" }),
          link: {
            curve,
            stroke: "red",
          },
          parentChild: spread({ dir: "y", spacing: 40 }),
          sibling: spread({ dir: "x", spacing: coord ? 1 : 20 }),
          ...(coord ? { coord } : {}),
        },
        data
      ),
    ]).toDisplayList();
    const all = walk(dl.items);
    const nodes: Pt[] = all
      .filter((it) => it.kind === "ellipse")
      .map((it) => [it.cx, it.cy]);
    const paths: Pt[][] = all
      .filter((it) => it.kind === "path" && it.style?.stroke === "red")
      .map((it) => pointsOf(it.d));
    return { nodes, paths };
  };
  for (const [name, coord] of [
    ["flat", undefined],
    ["under a coord", Coord.clock()],
  ] as const) {
    const { nodes, paths } = await stepLinks(coord);
    const onNode = (p: Pt) => nodes.some((c) => near(c, p));
    check(
      `${name}: each step link is two legs, first along the parent's x`,
      paths.length === 5 &&
        paths.every(
          (l) =>
            l.length === 3 &&
            onNode(l[0]) &&
            onNode(l[2]) &&
            Math.abs(l[1][0] - l[0][0]) < 0.01 &&
            Math.abs(l[1][1] - l[2][1]) < 0.01
        ),
      JSON.stringify(paths)
    );
  }

  {
    const { nodes, paths } = await stepLinks(
      undefined,
      Curve.orthogonal({ turn: "end", bend: "x" })
    );
    const onNode = (p: Pt) => nodes.some((c) => near(c, p));
    check(
      "a step link that turns at its child's end runs across first",
      paths.length === 5 &&
        paths.every(
          (l) =>
            l.length === 3 &&
            onNode(l[0]) &&
            onNode(l[2]) &&
            Math.abs(l[1][1] - l[0][1]) < 0.01 &&
            Math.abs(l[1][0] - l[2][0]) < 0.01
        ),
      JSON.stringify(paths)
    );
  }

  // With no `bend`, an elbow under a coord (whose links have no `dir`) runs
  // along the axis that separates its two ends more, and crosses midway.
  {
    const { nodes, paths } = await stepLinks(Coord.clock(), Curve.orthogonal());
    const onNode = (p: Pt) => nodes.some((c) => near(c, p));
    check(
      "under a coord, an elbow with no bend reads its axis off its ends",
      paths.length === 5 &&
        paths.every((l) => {
          if (l.length !== 4 || !onNode(l[0]) || !onNode(l[3])) return false;
          const a =
            Math.abs(l[3][0] - l[0][0]) > Math.abs(l[3][1] - l[0][1]) ? 0 : 1;
          const mid = (l[0][a] + l[3][a]) / 2;
          return (
            Math.abs(l[1][1 - a] - l[0][1 - a]) < 0.01 &&
            Math.abs(l[1][a] - mid) < 0.01 &&
            Math.abs(l[2][a] - mid) < 0.01 &&
            Math.abs(l[2][1 - a] - l[3][1 - a]) < 0.01
          );
        }),
      JSON.stringify(paths)
    );
  }

  // Under a coord the default gaps are one share of the room each, and a
  // circle sized in pixels takes none of it. So the root is at the center,
  // the leaves are even steps around the turn, and neither depends on how
  // large the circles are.
  console.log("\n# a tree() with default gaps under a coord");
  const radialTree = async (r: number) => {
    const dl = await tree(
      {
        node: (d) => circle({ r, fill: d.children ? "black" : "blue" }),
        link: "none",
        coord: Coord.clock(),
      },
      data
    ).toDisplayList({ w: 300, h: 300 });
    const nodes = walk(dl.items).filter((it) => it.kind === "ellipse");
    // Preorder: the root, a, a1, a2, b, c.
    const [root, ...rest] = nodes.map((it): Pt => [it.cx, it.cy]);
    return rest.map(([x, y]) => ({
      angle:
        (Math.atan2(x - root[0], root[1] - y) + 2 * Math.PI) % (2 * Math.PI),
      radius: Math.hypot(x - root[0], y - root[1]),
    }));
  };
  const [small, large] = [await radialTree(4), await radialTree(20)];
  const close = (a: number, b: number) => Math.abs(a - b) < 1e-6;
  const turnTo = (a: number, b: number) =>
    (b - a + 2 * Math.PI) % (2 * Math.PI);
  const [, a1, a2, b, c] = small;
  check(
    "its four leaves are a quarter turn apart",
    [
      turnTo(a1.angle, a2.angle),
      turnTo(a2.angle, b.angle),
      turnTo(b.angle, c.angle),
    ].every((step) => close(step, Math.PI / 2)),
    JSON.stringify(small)
  );
  check(
    "larger circles keep every angle and the ratio of the rings",
    small.length === 5 &&
      small.every(
        ({ angle, radius }, i) =>
          close(angle, large[i].angle) &&
          close(radius / small[1].radius, large[i].radius / large[1].radius)
      ),
    JSON.stringify([small, large])
  );

  console.log(`\n${failed === 0 ? "all passed" : `${failed} failed`}`);
  if (failed > 0) (globalThis as any).process.exit(1);
}

main().catch((e) => {
  console.error(e);
  (globalThis as any).process.exit(1);
});
