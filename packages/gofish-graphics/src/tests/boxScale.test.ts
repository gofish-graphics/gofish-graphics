/**
 * A box sized from data (`layer({ w: "length" })`, `spread({ w: "length" })`)
 * is a magnitude in its parent's unit, laid out at its parent's scale. A
 * layer and a spread read that size off their rows the same way. Content in
 * another unit is fitted to the box, as a mosaic's is. Small flat figures
 * rendered to a display list.
 *
 * Run: `tsx src/tests/boxScale.test.ts` (wired as `pnpm test:box-scale`).
 */
import { chart, spread, rect, layer } from "../lib";
import { check, items, report } from "./testHelpers";

declare const process: { exit(code: number): never };

const close = (a: number | undefined, b: number, eps = 1e-6) =>
  a !== undefined && Math.abs(a - b) <= eps;

const chroms = [
  { chrom: "a", length: 200, count: 1 },
  { chrom: "b", length: 100, count: 3 },
];
const schema = { length: "Mb", count: "people" } as const;

/** One box per chromosome, 30 px apart, in a 330 px wide chart: the boxes
 *  take 300 px. */
const boxes = (box: any) =>
  chart(chroms, { schema, axes: false })
    .flow(spread({ by: "chrom", dir: "x", spacing: 30 }))
    .mark(box)
    .toDisplayList({ w: 330, h: 100 });

/** Each rect's x, y, w and h. */
const geometry = (dl: any) =>
  items(dl)
    .filter((i) => i.kind === "rect")
    .map((r) => [r.x, r.y, r.w, r.h].map((v) => Math.round(v! * 1e6) / 1e6));

async function main() {
  console.log("\n# a layer and a spread read a data-valued size off the row");
  {
    // 300 Mb in 300 px: 1 Mb is 1 px.
    const viaLayer = geometry(
      await boxes(layer({ w: "length" }, [rect({ h: 10 })]))
    );
    const viaSpread = geometry(
      await boxes(spread({ dir: "y", w: "length" }, [rect({ h: 10 })]))
    );
    check(
      "layer({ w: 'length' }) boxes are 200 and 100 px",
      viaLayer.length === 2 &&
        close(viaLayer[0][2], 200) &&
        close(viaLayer[1][2], 100),
      viaLayer
    );
    check(
      "spread({ w: 'length' }) draws the same geometry",
      JSON.stringify(viaLayer) === JSON.stringify(viaSpread),
      { layer: viaLayer, spread: viaSpread }
    );
  }

  console.log("\n# content in another unit is fitted to its box");
  {
    // Boxes by head count (1 : 3, so 75 and 225 px), each holding a rect in
    // megabases: the megabases of every box share one domain, [0, 200],
    // mapped into each box, so a's rect fills its box and b's half of it.
    const g = geometry(
      await boxes(layer({ w: "count" }, [rect({ w: "length", h: 10 })]))
    );
    check(
      "a box by count holds megabases at a scale of its own",
      g.length === 2 && close(g[0][2], 75) && close(g[1][2], 225 / 2),
      g
    );
  }

  report();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
