/**
 * The `background` option of `chart` and `layer`: a rect nested around the
 * node's whole box, its chrome included, and painted below it
 * (`backgroundRing` in axes/elaborate.tsx).
 *
 * Run: `tsx src/tests/background.test.ts` (wired as `pnpm test:background`).
 */
import { chart, spread, rect, layer, Pattern, Theme, Tone, Serialize } from "../lib";
import { check, items, report } from "./testHelpers";

const rows = [
  { k: "a", v: 10 },
  { k: "b", v: 30 },
];

/** A plot of 200 by 100 pixels, its axes around it. */
const bars = (options: object = {}) =>
  chart(rows, { w: 200, h: 100, ...options })
    .flow(spread({ by: "k", dir: "x" }))
    .mark(rect({ h: "v" }));

/** Laid out at its own size, so the viewport is the whole figure. */
const SIZE = {};

/** A display list as JSON, without the node ids each build mints. */
const shape = (dl: unknown) =>
  JSON.stringify(dl, (k, v) => (k === "id" ? undefined : v));

async function main() {
  // A string: the first thing painted is a rect of that color the size of
  // the whole figure, axes included.
  const plain = await bars().toDisplayList(SIZE);
  const paged = await bars({ background: "#fe0" }).toDisplayList(SIZE);
  const [page, ...rest] = items(paged);
  check(
    "a string background is the first thing painted, in that color",
    page.kind === "rect" && page.style?.fill === "#fe0",
    page
  );
  check(
    "it covers the whole figure, its axes included",
    page.x === 0 &&
      page.y === 0 &&
      Math.abs(page.w! - paged.viewport.w) < 1e-6 &&
      Math.abs(page.h! - paged.viewport.h) < 1e-6 &&
      paged.viewport.w > 200 &&
      paged.viewport.h > 100,
    { page, viewport: paged.viewport }
  );
  check(
    "and moves nothing else",
    shape(rest) === shape(items(plain)) &&
      shape(paged.viewport) === shape(plain.viewport),
    { rest: rest.length, plain: items(plain).length }
  );

  // No option: nothing is added.
  const again = await bars({}).toDisplayList(SIZE);
  check(
    "a chart with no background draws as before",
    shape(again) === shape(plain)
  );

  // A role, read in the chart's own scales.
  const dark = await bars({
    background: Tone("background"),
    scales: { ...Theme.dark },
  }).toDisplayList(SIZE);
  check(
    "Tone('background') under Theme.dark on the same chart is the dark page",
    items(dark)[0].style?.fill === "#16161d",
    items(dark)[0]
  );
  const light = await bars({ background: Tone("background") }).toDisplayList(SIZE);
  check(
    "and the light page with no theme",
    items(light)[0].style?.fill === "white",
    items(light)[0]
  );

  // A pattern.
  const hatched = await bars({
    background: Pattern.lines({ color: "#999" }),
  }).toDisplayList(SIZE);
  check(
    "a pattern background paints a pattern",
    typeof items(hatched)[0].style?.fill === "object",
    items(hatched)[0]
  );

  // A nested chart: only that panel gets a page.
  const nested = await spread({ dir: "x", spacing: 40 }, [
    bars(),
    bars({ background: Tone("background"), scales: { ...Theme.dark } }),
  ]).toDisplayList({});
  const pages = items(nested).filter(
    (i) => i.kind === "rect" && i.style?.fill === "#16161d"
  );
  const lightPanel = await spread({ dir: "x", spacing: 40 }, [
    bars(),
    bars({ scales: { ...Theme.dark } }),
  ]).toDisplayList({});
  check(
    "a nested chart's background draws one page, for that chart only",
    pages.length === 1 &&
      shape(nested.viewport) === shape(lightPanel.viewport),
    { pages: pages.length, viewports: [nested.viewport, lightPanel.viewport] }
  );

  // A layer.
  const layered = await layer({ background: "#eee" }, [
    rect({ w: 40, h: 20, fill: "red" }),
    rect({ x: 60, w: 40, h: 30, fill: "blue" }),
  ]).toDisplayList({});
  const lp = items(layered)[0];
  check(
    "a layer's background covers its children",
    lp.style?.fill === "#eee" && lp.w === 100 && lp.h === 30,
    lp
  );

  // Over the wire, as Python sends it.
  const wired = bars({ background: Tone("background"), scales: { ...Theme.dark } });
  const doc = JSON.parse(JSON.stringify(await wired.toJSON()));
  const rebuilt = await Serialize.buildIR(doc).toDisplayList(SIZE);
  check(
    "a background reads back from its IR",
    shape(rebuilt) === shape(dark),
    doc.options
  );

  report();
}

main().catch((e) => {
  console.error(e);
  throw e;
});
