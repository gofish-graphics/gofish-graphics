/**
 * `.relate()` hands its callback the layer's children by position as its
 * second argument: one slot operand per child, in child order. A helper
 * function that takes an array of unnamed children relates them through
 * it, with no names. Positional operands work wherever a named one does:
 * in a constraint, with `measure(child)`, on a layer whose children are
 * marks it builds, and on one whose children are already-built nodes.
 *
 * Run: `tsx src/tests/relatePositional.test.ts` (wired as
 * `pnpm test:relate-positional`).
 */
// The library first, so its modules initialize in their usual order.
import {
  Constraint,
  Spacing,
  layer,
  maxLength,
  measure,
  rect,
  v,
} from "../lib";
import { runLayout } from "../ast/gofish";
import { lowerToDisplayList } from "../ast/displayList/lower";
import { Rect } from "../ast/shapes/rect";
import { layer as Layer } from "../ast/graphicalOperators/layer";
import { check, items, report } from "./testHelpers";

const close = (a: number | undefined, b: number, eps = 1e-6) =>
  a !== undefined && Math.abs(a - b) <= eps;

/** A helper over unnamed children: align their tops and lay them out
 *  along x, `gap` apart. */
const row = (gap: number, children: any[]) =>
  layer(children).relate((_, cs) => [
    Constraint.align({ y: "start" }, cs),
    Constraint.distribute({ dir: "x", spacing: gap }, cs),
  ]);

const rectsOf = async (node: any) =>
  items(await node.toDisplayList()).filter((i) => i.kind === "rect");

async function main() {
  console.log("\n# a helper relates unnamed mark children by position");
  {
    const rects = await rectsOf(
      row(5, [
        rect({ w: 10, h: 30, fill: "a" }),
        rect({ w: 20, h: 10, fill: "b" }),
        rect({ w: 30, h: 20, fill: "c" }),
      ])
    );
    const xs = rects.map((r) => r.x!);
    const ys = rects.map((r) => r.y!);
    const hs = rects.map((r) => r.h!);
    check(
      "the children run along x in order, 5 px apart",
      rects.length === 3 &&
        close(xs[1] - xs[0], 15) &&
        close(xs[2] - xs[1], 25),
      xs
    );
    // The display list keeps the layout's y-up space: a rect's y is its
    // start.
    check(
      "their starts on y are aligned",
      close(ys[0], ys[1]) && close(ys[1], ys[2]) && !close(hs[0], hs[1]),
      rects.map((r) => [r.y, r.h])
    );
  }

  console.log("\n# positions and names together");
  {
    const rects = await rectsOf(
      layer([
        rect({ w: 10, h: 10, fill: "a" }),
        rect({ w: 10, h: 10, fill: "b" }).name("b"),
      ]).relate(({ b }, [a, b2]) => [
        Constraint.align({ y: "start" }, [a, b]),
        Constraint.distribute({ dir: "x", spacing: 7 }, [a, b2]),
      ])
    );
    check(
      "a name and a position mean the same child",
      rects.length === 2 && close(rects[1].x! - rects[0].x!, 17),
      rects.map((r) => r.x)
    );
  }

  console.log("\n# built-node children, pitched by the widest of them");
  {
    // Children built before the layer (the internal operators build
    // nodes, not marks): the positional operands are their slots.
    const R = Rect as any;
    const bars = [3, 1, 4].map((w, i) =>
      R({ w: 10 * w, h: 20, fill: `bar${i}` })
    );
    const node = (Layer as any)(bars).relate((_: any, cs: any[]) => [
      Constraint.align({ y: "start" }, cs),
      Constraint.distribute(
        {
          dir: "x",
          spacing: Spacing.pitch(
            maxLength(...cs.map((c) => measure(c).w)).add(6),
            { at: "start" }
          ),
        },
        cs
      ),
    ]);
    const data = await runLayout({}, await node);
    const rects = items({ items: lowerToDisplayList(data.child) }).filter(
      (i) => i.kind === "rect"
    );
    const xs = rects.map((r) => r.x!);
    check(
      "each bar starts 46 px (40 + 6) after the one before",
      rects.length === 3 &&
        close(xs[1] - xs[0], 46) &&
        close(xs[2] - xs[1], 46),
      xs
    );
  }

  console.log("\n# a second call's children are the plain children only");
  {
    const node = layer([
      rect({ w: 10, h: 10, fill: "a" }),
      rect({ w: 10, h: 10, fill: "b" }),
    ]);
    let counts: number[] = [];
    const rects = await rectsOf(
      node
        .relate((_, cs) => {
          counts.push(cs.length);
          return [rect({ w: 4, h: 4, fill: "clause" })];
        })
        .relate((_, cs) => {
          counts.push(cs.length);
          return [Constraint.distribute({ dir: "x", spacing: 3 }, cs)];
        })
    );
    // On a mark, `.relate()` runs per built node, in order.
    check(
      "both calls see the two plain children",
      counts.length === 2 && counts.every((n) => n === 2),
      counts
    );
    check(
      "the second call places them and replaces the first call's clause",
      rects.length === 2 && close(rects[1].x! - rects[0].x!, 13),
      rects.map((r) => [r.style?.fill, r.x])
    );
  }

  report();
}

main();
