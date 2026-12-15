/**
 * The `background` option of `chart` and `layer`: a rect nested around the
 * node's whole box, its chrome included, grown by its padding (the
 * record form `{ fill, padding }`), and painted below it
 * (`backgroundRing` in axes/elaborate.tsx).
 *
 * Run: `tsx src/tests/background.test.ts` (wired as `pnpm test:background`).
 */
import { chart, spread, rect, layer, Pattern, Theme, Tone, Serialize } from "../lib";
import { check, items, report, type Item } from "./testHelpers";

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

/** Drawn items as JSON, without ids, each position moved by `d` on both
 *  axes and rounded, so a move does not show as float noise. */
const movedShape = (list: Item[], d: number) =>
  JSON.stringify(
    list.map((item) => ({
      ...item,
      ...(item.x !== undefined ? { x: item.x + d } : {}),
      ...(item.y !== undefined ? { y: item.y + d } : {}),
    })),
    (k, v) =>
      k === "id" ? undefined : typeof v === "number" ? +v.toFixed(6) : v
  );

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

  // The record form: a page with padding.
  const PAD = 12;
  const padded = await bars({
    background: { fill: "#fe0", padding: PAD },
  }).toDisplayList(SIZE);
  const [padPage, ...padRest] = items(padded);
  check(
    "padding grows the figure by twice the padding each way",
    Math.abs(padded.viewport.w - (paged.viewport.w + 2 * PAD)) < 1e-6 &&
      Math.abs(padded.viewport.h - (paged.viewport.h + 2 * PAD)) < 1e-6,
    { padded: padded.viewport, paged: paged.viewport }
  );
  check(
    "and the page covers it",
    padPage.kind === "rect" &&
      padPage.style?.fill === "#fe0" &&
      padPage.x === 0 &&
      padPage.y === 0 &&
      Math.abs(padPage.w! - padded.viewport.w) < 1e-6 &&
      Math.abs(padPage.h! - padded.viewport.h) < 1e-6,
    padPage
  );
  check(
    "the chart inside draws as without padding, moved in by the padding",
    movedShape(padRest, -PAD) === movedShape(rest, 0),
    { padded: padRest.slice(0, 2), plain: rest.slice(0, 2) }
  );
  const zero = await bars({ background: { fill: "#fe0" } }).toDisplayList(
    SIZE
  );
  check(
    "a record with no padding draws as the short form",
    shape(zero) === shape(paged)
  );
  const toned = await bars({
    background: { fill: Tone("background"), padding: PAD },
    scales: { ...Theme.dark },
  }).toDisplayList(SIZE);
  check(
    "a record's fill takes a role",
    items(toned)[0].style?.fill === "#16161d",
    items(toned)[0]
  );

  // A padded chart takes more room beside another.
  const side = async (background?: object) =>
    (
      await spread({ dir: "x", spacing: 40 }, [
        bars(),
        bars(background === undefined ? {} : { background }),
      ]).toDisplayList({})
    ).viewport;
  const [bare, pad] = [await side(), await side({ fill: "#eee", padding: PAD })];
  check(
    "a padded chart in a spread takes twice the padding more room",
    Math.abs(pad.w - (bare.w + 2 * PAD)) < 1e-6 &&
      Math.abs(pad.h - (bare.h + 2 * PAD)) < 1e-6,
    { bare, pad }
  );

  // A layer's record.
  const padLayer = await layer({ background: { fill: "#eee", padding: 5 } }, [
    rect({ w: 40, h: 20, fill: "red" }),
    rect({ x: 60, w: 40, h: 30, fill: "blue" }),
  ]).toDisplayList({});
  const plp = items(padLayer)[0];
  check(
    "a layer's padded page reaches past its children",
    plp.style?.fill === "#eee" && plp.w === 110 && plp.h === 40,
    plp
  );

  // What the record form refuses.
  const refuses = async (background: unknown, says: RegExp, name: string) => {
    let message = "";
    try {
      await bars({ background }).toDisplayList(SIZE);
    } catch (e) {
      message = (e as Error).message;
    }
    check(name, says.test(message), message);
  };
  await refuses(
    { fill: "#fe0", padding: -1 },
    /background\.padding: expected a number of at least 0/,
    "a negative padding is an error"
  );
  await refuses(
    { fill: "#fe0", padding: "12px" },
    /background\.padding: expected number/,
    "a padding that is not a number is an error"
  );
  await refuses(
    { fill: "#fe0", padding: Infinity },
    /background\.padding: expected a finite number/,
    "an infinite padding is an error"
  );
  await refuses(
    { fill: "#fe0", shape: "box" },
    /background\.shape: unknown field "shape"/,
    "an unknown key is an error"
  );
  await refuses(
    { padding: 12 },
    /required field "fill" is missing/,
    "a record with no fill is an error"
  );

  // The record over the wire, as Python sends it.
  const wiredPad = bars({
    background: { fill: Tone("background"), padding: PAD },
    scales: { ...Theme.dark },
  });
  const padDoc = JSON.parse(JSON.stringify(await wiredPad.toJSON()));
  const padRebuilt = await Serialize.buildIR(padDoc).toDisplayList(SIZE);
  check(
    "a padded background reads back from its IR",
    shape(padRebuilt) === shape(toned),
    padDoc.options
  );
  const patDoc = JSON.parse(
    JSON.stringify(
      await bars({
        background: { fill: Pattern.lines({ color: "#999" }), padding: PAD },
      }).toJSON()
    )
  );
  const patRebuilt = await Serialize.buildIR(patDoc).toDisplayList(SIZE);
  check(
    "and so does one with a pattern fill",
    typeof items(patRebuilt)[0].style?.fill === "object" &&
      Math.abs(patRebuilt.viewport.w - padded.viewport.w) < 1e-6,
    patDoc.options
  );

  report();
}

main().catch((e) => {
  console.error(e);
  throw e;
});
