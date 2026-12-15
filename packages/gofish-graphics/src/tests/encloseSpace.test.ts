/**
 * `enclose` over fresh members is transparent to type: it reports the
 * overlay of its members' spaces, as a `layer` of them would
 * (`GoFishNode.reportContent`), and its outline and padding are decoration
 * around that space.
 *
 * Run: `tsx src/tests/encloseSpace.test.ts` (wired as
 * `pnpm test:enclose-space`).
 */
import { chart, spread, rect, layer, enclose } from "../lib";
import { check, items, report } from "./testHelpers";

const rows = [
  { k: "a", v: 10 },
  { k: "b", v: 30 },
];
const taller = [
  { k: "a", v: 60 },
  { k: "b", v: 20 },
];

/** A plot of 200 by 100 pixels, its axes around it. */
const bars = () =>
  chart(rows, { w: 200, h: 100 })
    .flow(spread({ by: "k", dir: "x" }))
    .mark(rect({ h: "v" }));

/** Bars with no size of their own, which take the scale they are handed. */
const free = (data: typeof rows) =>
  chart(data).flow(spread({ by: "k", dir: "x" })).mark(rect({ h: "v" }));

/** A display list's rects as [x, y, w, h], rounded, and its texts. */
const drawn = (dl: any) => ({
  rects: items(dl)
    .filter((i: any) => i.kind === "rect")
    .map((i: any) => [i.x, i.y, i.w, i.h].map((n: number) => +n.toFixed(3))),
  texts: items(dl)
    .filter((i: any) => i.kind === "text")
    .map((i: any) => i.text),
});

async function main() {
  // One chart in a spread, enclosed: the spread lays it out as the bare
  // chart grown by the padding on each side, and the chart inside draws as
  // it does bare.
  const bare = await spread({ dir: "x", spacing: 40 }, [
    bars(),
    bars(),
  ]).toDisplayList({});
  const padded = await spread({ dir: "x", spacing: 40 }, [
    bars(),
    enclose({ padding: 10, stroke: "none" }, [bars()]),
  ]).toDisplayList({});
  check(
    "an enclosed chart in a spread is the bare chart plus its padding",
    padded.viewport.w === bare.viewport.w + 20 &&
      padded.viewport.h === bare.viewport.h + 20,
    { bare: bare.viewport, padded: padded.viewport }
  );
  const b = drawn(bare);
  const p = drawn(padded);
  const panel = b.rects.length / 2;
  // The padded figure is the bare one with the outline before the second
  // panel; every rect moves down by the padding, the second panel's right
  // by it too.
  const outline = p.rects[panel];
  const moved = [...p.rects.slice(0, panel), ...p.rects.slice(panel + 1)];
  const expected = b.rects.map(([x, y, w, h], i) => [
    i < panel ? x : x + 10,
    +(y + 10).toFixed(3),
    w,
    h,
  ]);
  check(
    "and the chart inside draws as it does bare, moved by the padding",
    JSON.stringify(moved) === JSON.stringify(expected) &&
      JSON.stringify(p.texts) === JSON.stringify(b.texts),
    { moved, expected }
  );
  // Each bare panel is (w - 40) / 2 wide, the second one 40 past the first.
  const chartW = (bare.viewport.w - 40) / 2;
  check(
    "its outline is the chart's box grown by the padding",
    JSON.stringify(outline) ===
      JSON.stringify([chartW + 40, 0, chartW + 20, bare.viewport.h + 20]),
    outline
  );

  // Two charts with no size of their own, enclosed: they share one y
  // domain (0 to 60) and draw as a layer of them does.
  const layered = drawn(
    await layer([free(rows), free(taller)]).toDisplayList({ w: 300, h: 200 })
  );
  const enclosed = drawn(
    await enclose({ padding: 0, stroke: "none" }, [
      free(rows),
      free(taller),
    ]).toDisplayList({ w: 300, h: 200 })
  );
  check(
    "an enclose around two charts shares their axis as a layer of them does",
    JSON.stringify(enclosed.rects.slice(1)) ===
      JSON.stringify(layered.rects) &&
      JSON.stringify(enclosed.texts) === JSON.stringify(layered.texts) &&
      layered.texts.includes("60"),
    { enclosed, layered }
  );

  report();
}

main().catch((e) => {
  console.error(e);
  throw e;
});
