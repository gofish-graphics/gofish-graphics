/**
 * Under a coord, `tree()` lays its nodes out inside the coord and draws its
 * links outside it, on the screen, between where the nodes are drawn
 * (`tree.tsx`). So a `linear` link is a straight chord from one drawn node
 * center to the other, not an arc through the space.
 *
 * Run: `pnpm --filter gofish-gotree test` (needs gofish-graphics built).
 */
import {
  circle,
  Coord,
  Curve,
  firstFit,
  fr,
  layer,
  rect,
  Spacing,
} from "gofish-graphics";
import { combine, distribute, tree, spread } from "../src";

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
          sibling: spread({
            dir: "x",
            spacing: coord ? Spacing.pitch(1, { at: "middle" }) : 20,
          }),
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

  // A bezier's `bend` is the axis of every link, whatever way its ends lie:
  // its two control points stand straight above or below them.
  {
    const { nodes, paths } = await stepLinks(
      Coord.clock(),
      Curve.bezier({ bend: "y" })
    );
    const onNode = (p: Pt) => nodes.some((c) => near(c, p));
    check(
      "a bezier with a bend runs along it at both ends of every link",
      paths.length === 5 &&
        paths.every(
          (l) =>
            l.length === 4 &&
            onNode(l[0]) &&
            onNode(l[3]) &&
            Math.abs(l[1][0] - l[0][0]) < 0.01 &&
            Math.abs(l[2][0] - l[3][0]) < 0.01
        ),
      JSON.stringify(paths)
    );
  }

  // Under a coord each leaf has a slot of one share of the turn and each ring is
  // one share out, and a circle in its slot takes none of it. So the root is at the center,
  // the leaves are even steps around the turn, and neither depends on how
  // large the circles are.
  console.log("\n# a tree() with its defaults under a coord");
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

  // A slot is the least room a child takes, and a subtree wider than one keeps
  // its own. So leaves are one slot apart at any depth, and a parent is over the
  // middle of its own leaves' slots. The depth-1 leaf b has one slot, as a1 has.
  console.log("\n# slots");
  check(
    "a parent is centered over the slots of its leaves",
    close(turnTo(a1.angle, small[0].angle), Math.PI / 4),
    JSON.stringify(small)
  );
  check(
    "the leaves of subtrees of different sizes start half a slot from the seam",
    close(a1.angle, Math.PI / 4),
    JSON.stringify(small)
  );
  const slotted = async (by: "combine" | "distribute", slot: any) => {
    const marks = [4, 9, 14].map((r) => circle({ r, fill: "black" }));
    const row =
      by === "combine"
        ? combine({ x: { kind: "distribute", slot }, y: "align" })(marks)
        : distribute({ dir: "x", slot, alignment: "middle" })(marks);
    const dl = await layer({ coord: Coord.clock(), w: 300, h: 300 }, [
      layer([row, rect({ w: 0, h: 80, emY: true })]),
    ]).toDisplayList();
    return walk(dl.items)
      .filter((it) => it.kind === "ellipse")
      .map((it) => [it.rx, it.cx, it.cy]);
  };
  check(
    "`distribute` and `combine` take the same slot",
    JSON.stringify(await slotted("distribute", fr(1))) ===
      JSON.stringify(await slotted("combine", fr(1)))
  );
  {
    // A row in a flat tree: a number is pixels there, and a wider child wins.
    const flat = async (slot?: number) => {
      const dl = await layer({ w: 300, h: 100 }, [
        distribute({ dir: "x", slot })([
          circle({ r: 5 }),
          circle({ r: 30 }),
          circle({ r: 5 }),
        ]),
      ]).toDisplayList();
      const xs = walk(dl.items)
        .filter((it) => it.kind === "ellipse")
        .map((it) => it.cx);
      return [xs[1] - xs[0], xs[2] - xs[1]];
    };
    const [plain, held] = [await flat(), await flat(40)];
    check(
      "a number is a length of the axis, and a child wider than it keeps its size",
      plain.every((d) => close(d, 35)) && held.every((d) => close(d, 50)),
      JSON.stringify([plain, held])
    );
  }

  // A spec with a choice is built and laid out once per alternative it tries.
  // A tree under a coord, and circles sized in pixels in one, are drawn by the
  // layout that is kept as if it were the only one: nothing (a circle's size
  // as a point, a link's reading across the coord) is left from another.
  console.log("\n# a coordinate space in a spec with a firstFit");
  {
    const radial = (size: number, r: number): any =>
      layer({ w: size, h: size }, [
        tree(
          {
            node: () => circle({ r, fill: "black" }),
            link: { curve: Curve.orthogonal(), stroke: "red" },
            coord: Coord.clock(),
          },
          data
        ),
      ]);
    const dots = (size: number, r: number): any =>
      layer({ coord: Coord.polar(), w: size, h: size }, [
        spread(
          { dir: "x", spacing: Spacing.pitch(1, { at: "middle" }) },
          [1, 2, 3].map(() => circle({ r, fill: "black" }))
        ),
        rect({ w: 0, h: 80, emY: true }),
      ]);
    const bar = (w: number): any => rect({ w, h: 20, fill: "gray" });
    const draw = async (...marks: any[]) =>
      JSON.stringify(
        walk((await layer(marks).toDisplayList({ w: 300, h: 300 })).items).map(
          ({ id, children, ...item }) => item
        )
      );
    for (const [name, make] of [
      ["a polar tree", radial],
      ["pixel circles in polar", dots],
    ] as const) {
      const alone = await draw(make(200, 6));
      const chosen = await draw(firstFit([make(900, 20), make(200, 6)]));
      check(
        `${name}, the second alternative, is drawn as it is alone`,
        chosen === alone && alone !== (await draw(make(900, 20))),
        `${chosen}\n${alone}`
      );
      // Here the choice is beside it, so the same marks are built again for
      // each of the three layouts.
      const beside = await draw(
        make(200, 6),
        firstFit([bar(900), bar(800), bar(60)])
      );
      const plain = await draw(make(200, 6), bar(60));
      check(
        `${name} beside a choice is drawn as beside the bar it takes`,
        beside === plain,
        `${beside}\n${plain}`
      );
    }
  }

  console.log(`\n${failed === 0 ? "all passed" : `${failed} failed`}`);
  if (failed > 0) (globalThis as any).process.exit(1);
}

main().catch((e) => {
  console.error(e);
  (globalThis as any).process.exit(1);
});
