/**
 * Legends (#1322): the rows of a chart of `domain(field)`, and the
 * read-only rule (a guide reads the scales and adds to none of them).
 * Run: `tsx src/tests/legends.test.ts` (wired into `pnpm test` as
 * `test:legends`).
 */
// The library first, so its modules initialize in their usual order.
import {
  chart,
  spread,
  stack,
  scatter,
  rect,
  circle,
  text,
  domain,
  legend,
  Legend,
} from "../lib";
import { check, items, report, textsOf } from "./testHelpers";

const DATA = [
  { lake: "A", species: "Bass", count: 10 },
  { lake: "A", species: "Trout", count: 20 },
  { lake: "B", species: "Bass", count: 15 },
  { lake: "B", species: "Perch", count: 5 },
];

const bars = () =>
  chart(DATA, { w: 200, h: 150 })
    .flow(spread({ by: "lake", dir: "x" }), stack({ by: "species", dir: "y" }))
    .mark(rect({ h: "count", fill: "species" }));

/** A legend of the species scale, one label per row. */
const labels = (field = "species") =>
  chart(domain(field))
    .flow(spread({ dir: "y", spacing: 4 }))
    .mark(text({ text: field }));

/** The fills of the bars, in paint order (the bars are the rects that are
 *  taller than a swatch). */
const barFills = (dl: unknown) =>
  items(dl)
    .filter((i) => i.kind === "rect" && (i.h ?? 0) > 10.5)
    .map((i) => JSON.stringify(i.style?.fill ?? i.fill));

const NO_LEGEND = { legend: false } as any;

async function main() {
  console.log("\n# a chart of domain(field) has one row per value");
  {
    const dl = await spread({ dir: "x", spacing: 20 }, [
      bars(),
      labels(),
    ]).toDisplayList(NO_LEGEND);
    check(
      "its rows are the scale's values, in the scale's order",
      JSON.stringify(textsOf(dl).filter((t) => /^[A-Z][a-z]/.test(t))) ===
        JSON.stringify(["Bass", "Trout", "Perch"]),
      textsOf(dl)
    );
  }

  console.log("\n# the read-only rule");
  {
    const alone = barFills(await bars().toDisplayList(NO_LEGEND));
    const first = barFills(
      await spread({ dir: "x", spacing: 20 }, [labels(), bars()]).toDisplayList(
        NO_LEGEND
      )
    );
    check(
      "a legend placed before the plot does not recolor it",
      JSON.stringify(first) === JSON.stringify(alone),
      { alone, first }
    );
    // A swatch filled by the field is drawn with the plot's color.
    const swatched = await spread({ dir: "x", spacing: 20 }, [
      chart(domain("species"))
        .flow(spread({ dir: "y" }))
        .mark(rect({ w: 10, h: 10, fill: "species" })),
      bars(),
    ]).toDisplayList(NO_LEGEND);
    const swatchFills = items(swatched)
      .filter((i) => i.kind === "rect" && i.w === 10 && i.h === 10)
      .map((i) => JSON.stringify(i.style?.fill ?? i.fill));
    check(
      "its swatches take the plot's colors",
      new Set(swatchFills).size === 3 &&
        swatchFills.every((f) => alone.includes(f)),
      { swatchFills, alone }
    );
  }

  console.log("\n# a continuous scale: ticks and samples");
  {
    const pts = [
      { x: 1, y: 1, v: 3 },
      { x: 2, y: 2, v: 47 },
      { x: 3, y: 1, v: 21 },
    ];
    const plot = () =>
      chart(pts, { w: 150, h: 100 })
        .flow(scatter({ x: "x", y: "y" }))
        .mark(circle({ r: 4, fill: "v" }));
    const fills = (dl: unknown) =>
      items(dl)
        .filter((i) => i.kind === "ellipse" || i.kind === "circle")
        .map((i) => JSON.stringify(i.style?.fill ?? i.fill));
    const alone = fills(await plot().toDisplayList(NO_LEGEND));
    const ticked = await spread({ dir: "x", spacing: 20 }, [
      chart(domain("v").ticks(5))
        .flow(spread({ dir: "y" }))
        .mark(text({ text: "v" })),
      plot(),
    ]).toDisplayList(NO_LEGEND);
    // The legend's texts come first; the plot's axis labels follow.
    const ticks = textsOf(ticked);
    check(
      ".ticks(n) reads round values inside the domain",
      JSON.stringify(ticks.slice(0, 4)) ===
        JSON.stringify(["10", "20", "30", "40"]) &&
        !ticks.includes("0") &&
        !ticks.includes("50"),
      ticks
    );
    check(
      "the ticks do not move the gradient",
      JSON.stringify(fills(ticked)) === JSON.stringify(alone),
      { alone, ticked: fills(ticked) }
    );
    const sampled = await spread({ dir: "x", spacing: 20 }, [
      plot(),
      chart(domain("v").sample(5))
        .flow(spread({ dir: "y" }))
        .mark(text({ text: "v" })),
    ]).toDisplayList(NO_LEGEND);
    const samples = textsOf(sampled).filter((t) => /^[\d.]+$/.test(t));
    check(
      ".sample(n) reads n values from the bottom of the domain to its top",
      samples.length >= 5 &&
        samples.includes("3") &&
        samples.includes("47"),
      samples
    );
  }

  console.log("\n# legend members and errors");
  {
    const dl = await bars().toDisplayList({
      legend: { title: "Key", side: "bottom" },
    } as any);
    check(
      "the block's title is drawn",
      textsOf(dl).includes("Key"),
      textsOf(dl)
    );
    const titled = await chart(DATA, {
      w: 200,
      h: 150,
      scales: {
        species: { legend: Legend.swatches({ title: "Fish" }) },
      },
    })
      .flow(spread({ by: "lake", dir: "x" }), stack({ by: "species", dir: "y" }))
      .mark(rect({ h: "count", fill: "species" }))
      .toDisplayList({});
    check(
      "a member's title heads its legend",
      textsOf(titled).includes("Fish"),
      textsOf(titled)
    );
    const placed = await spread({ dir: "x", spacing: 20 }, [
      bars(),
      legend("species"),
    ]).toDisplayList(NO_LEGEND);
    check(
      "legend(field) draws the field's swatches where it is placed",
      ["Bass", "Trout", "Perch"].every((s) => textsOf(placed).includes(s)),
      textsOf(placed)
    );
    let alone = "";
    try {
      await labels().toDisplayList({});
    } catch (e) {
      alone = String(e);
    }
    check(
      "a chart of domain(...) with no scale to read is an error",
      alone.includes("domain"),
      alone
    );
    let wrong = "";
    try {
      await chart(DATA, {
        w: 200,
        h: 150,
        scales: { species: { legend: Legend.ramp() } },
      })
        .flow(spread({ by: "lake", dir: "x" }), stack({ by: "species", dir: "y" }))
        .mark(rect({ h: "count", fill: "species" }))
        .toDisplayList({});
    } catch (e) {
      wrong = String(e);
    }
    check(
      "Legend.ramp() over a palette is an error",
      wrong.includes("Legend.ramp()"),
      wrong
    );
  }

  report();
}

main();
