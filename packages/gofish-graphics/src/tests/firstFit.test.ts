/**
 * `firstFit([a, b, c])` (graphicalOperators/firstFit.tsx): it draws the first
 * alternative, in order, that fits the room it is given, and when none fits,
 * the one that overflows least, the earlier one on a tie. It shares its
 * parent's scales, so every alternative maps the same domain.
 */
import { chart, firstFit, line, rect, spread, v } from "../lib";
import { check, items, report } from "./testHelpers";

declare const process: { exit(code: number): never };

const rectsOf = async (node: any, size: { w?: number; h?: number }) =>
  items(await node.toDisplayList(size)).filter((i) => i.kind === "rect");

const fills = (rects: { style?: { fill?: string } }[]) =>
  rects.map((r) => r.style?.fill);

const near = (a: number | undefined, b: number) =>
  a !== undefined && Math.abs(a - b) < 0.01;

/** The message `f` throws, or undefined. */
const thrown = async (f: () => Promise<unknown>) => {
  try {
    await f();
    return undefined;
  } catch (e) {
    return (e as Error).message;
  }
};

async function main() {
  console.log("\n# it draws the first alternative that fits");
  {
    const spec = () =>
      firstFit([
        rect({ w: 300, h: 20, fill: "red" }),
        rect({ w: 100, h: 20, fill: "blue" }),
      ]);
    const wide = await rectsOf(spec(), { w: 400, h: 100 });
    const narrow = await rectsOf(spec(), { w: 200, h: 100 });
    check("wide: the first", fills(wide).join() === "red", fills(wide));
    check("narrow: the second", fills(narrow).join() === "blue", fills(narrow));
    check("it sizes itself to its pick", near(narrow[0]?.w, 100), narrow[0]);
  }

  console.log("\n# a fit is tested on both axes");
  {
    const spec = () =>
      firstFit([
        rect({ w: 50, h: 300, fill: "red" }),
        rect({ w: 50, h: 50, fill: "blue" }),
      ]);
    const tall = await rectsOf(spec(), { w: 100, h: 400 });
    const short = await rectsOf(spec(), { w: 100, h: 100 });
    check("tall: the first", fills(tall).join() === "red", fills(tall));
    check("short: the second", fills(short).join() === "blue", fills(short));
  }

  console.log("\n# none fits: the least overflow, the earlier on a tie");
  {
    const least = await rectsOf(
      firstFit([
        rect({ w: 320, h: 20, fill: "red" }),
        rect({ w: 260, h: 20, fill: "blue" }),
        rect({ w: 290, h: 20, fill: "green" }),
      ]),
      { w: 200, h: 100 }
    );
    check("the least overflow", fills(least).join() === "blue", fills(least));
    const tie = await rectsOf(
      firstFit([
        rect({ w: 320, h: 20, fill: "red" }),
        rect({ w: 260, h: 20, fill: "blue" }),
        rect({ w: 260, h: 20, fill: "green" }),
      ]),
      { w: 200, h: 100 }
    );
    check("a tie: the earlier", fills(tie).join() === "blue", fills(tie));
  }

  console.log("\n# with no render size every alternative fits");
  {
    const rects = await rectsOf(
      firstFit([
        rect({ w: 3000, h: 20, fill: "red" }),
        rect({ w: 10, h: 20, fill: "blue" }),
      ]),
      {}
    );
    check("the first", fills(rects).join() === "red", fills(rects));
  }

  console.log("\n# beside siblings it shares their scale");
  {
    const spec = () =>
      spread({ dir: "x", spacing: 10 }, [
        rect({ w: 40, h: v(10), fill: "gray" }),
        firstFit([
          rect({ w: 300, h: v(20), fill: "red" }),
          rect({ w: 40, h: v(20), fill: "blue" }),
        ]),
        rect({ w: 40, h: v(30), fill: "gray" }),
      ]);
    for (const [w, pick] of [
      [400, "red"],
      [200, "blue"],
    ] as const) {
      const rects = await rectsOf(spec(), { w, h: 300 });
      check(`w ${w}: ${pick}`, fills(rects)[1] === pick, fills(rects));
      // One σ for all three: heights 10, 20, 30 at the one scale.
      const hs = rects.map((r) => r.h ?? 0);
      check(
        `w ${w}: one scale`,
        near(hs[1], 2 * hs[0]) && near(hs[2], 3 * hs[0]),
        hs
      );
    }
  }

  console.log("\n# choices in tree order: the earlier gives way first");
  {
    // Three bars that are each 60 px wide or 10 px wide, in 160 px: all
    // three wide need 196 px; the first thin leaves 146 px.
    const spec = () =>
      spread(
        { dir: "x", spacing: 8 },
        [0, 1, 2].map(() =>
          firstFit([
            rect({ w: 60, h: 20, fill: "orange" }),
            rect({ w: 10, h: 20, fill: "purple" }),
          ])
        )
      );
    const rects = await rectsOf(spec(), { w: 160, h: 50 });
    check(
      "thin, wide, wide (purple, orange, orange)",
      fills(rects).join() === "purple,orange,orange",
      fills(rects)
    );
  }

  console.log("\n# a nested firstFit is picked in the drawn alternative");
  {
    const spec = () =>
      firstFit([
        rect({ w: 500, h: 20, fill: "gray" }),
        firstFit([
          rect({ w: 300, h: 20, fill: "red" }),
          rect({ w: 100, h: 20, fill: "blue" }),
        ]),
      ]);
    const mid = await rectsOf(spec(), { w: 400, h: 50 });
    const small = await rectsOf(spec(), { w: 200, h: 50 });
    check("400: the inner wide one", fills(mid).join() === "red", fills(mid));
    check(
      "200: the inner narrow one",
      fills(small).join() === "blue",
      fills(small)
    );
  }

  console.log("\n# inside a node with a size of its own");
  {
    const spec = () =>
      chart([{ a: 1 }], { w: 150, h: 40 }).mark(() =>
        firstFit([
          rect({ w: 200, h: 20, fill: "red" }),
          rect({ w: 100, h: 20, fill: "blue" }),
        ])
      );
    const rects = await rectsOf(spec(), { w: 600, h: 100 });
    check(
      "its size is the room, not the canvas",
      fills(rects).join() === "blue",
      fills(rects)
    );
  }

  console.log("\n# a choice never changes a domain");
  {
    const data = [
      { x: 0, y: 1 },
      { x: 4, y: 3 },
    ];
    const more = [
      { x: 0, y: 1 },
      { x: 9, y: 3 },
    ];
    const msg = await thrown(() =>
      (
        firstFit([
          chart(data).mark(line({ x: "x", y: "y" })),
          chart(more).mark(line({ x: "x", y: "y" })),
        ]) as any
      ).toDisplayList({ w: 300, h: 100 })
    );
    check(
      "differing domains are an error",
      msg?.includes("map different domains on x") === true,
      msg
    );
    const same = await thrown(() =>
      (
        firstFit([
          chart(data, { w: 280, h: 80 }).mark(line({ x: "x", y: "y" })),
          chart(data).mark(line({ x: "x", y: "y" })),
        ]) as any
      ).toDisplayList({ w: 300, h: 100 })
    );
    check("the same domain at two sizes is not", same === undefined, same);
  }

  console.log("\n# an alternative that owns its scales cannot be tested yet");
  {
    const data = [
      { k: "a", n: 3 },
      { k: "b", n: 5 },
    ];
    const msg = await thrown(() =>
      (
        firstFit([
          chart(data, { scales: "independent" })
            .flow(spread({ by: "k", dir: "x" }))
            .mark(rect({ w: 40, h: "n" })),
          chart(data, { scales: "independent" })
            .flow(spread({ by: "k", dir: "x" }))
            .mark(rect({ w: 10, h: "n" })),
        ]) as any
      ).toDisplayList({ w: 60, h: 100 })
    );
    check(
      "the error names the room given at layout",
      msg?.includes("given at layout") === true,
      msg
    );
  }

  report();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
