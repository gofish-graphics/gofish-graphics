/**
 * A box sized from data (`layer({ w: "length" })`, `spread({ w: "length" })`)
 * is a magnitude in its parent's unit, laid out at its parent's scale. What
 * it holds in that same unit is drawn at that scale too, so 200 Mb of
 * content fills a 200 Mb box. Content in another unit is fitted to the box,
 * as a mosaic's is. Small flat figures rendered to a display list.
 *
 * Run: `tsx src/tests/boxScale.test.ts` (wired as `pnpm test:box-scale`).
 */
import {
  chart,
  spread,
  scatter,
  stack,
  rect,
  join,
  layer,
  typed,
} from "../lib";
import { check, items, report } from "./testHelpers";

declare const process: { exit(code: number): never };

const close = (a: number | undefined, b: number, eps = 1e-6) =>
  a !== undefined && Math.abs(a - b) <= eps;

const chroms = [
  { chrom: "a", length: 200, count: 1 },
  { chrom: "b", length: 100, count: 3 },
];
// Each chromosome tiled by segments, and covered by intervals.
const segments = [
  { chrom: "a", start: 0, size: 120 },
  { chrom: "a", start: 120, size: 80 },
  { chrom: "b", start: 0, size: 60 },
  { chrom: "b", start: 60, size: 40 },
];
const intervals = [
  { chrom: "a", id: 0, start: 0, end: 120 },
  { chrom: "a", id: 1, start: 120, end: 200 },
  { chrom: "b", id: 0, start: 0, end: 60 },
  { chrom: "b", id: 1, start: 60, end: 100 },
];
const values = {
  length: "Mb",
  size: "Mb",
  start: "Mb",
  end: "Mb",
  count: "people",
} as const;

/** One box per chromosome, 30 px apart, in a 330 px wide chart: the boxes
 *  take 300 px, so 1 Mb is 1 px. */
const boxes = (box: any) =>
  chart(typed(chroms, { values }), { axes: false })
    .flow(spread({ by: "chrom", dir: "x", spacing: 30 }))
    .mark(box)
    .toDisplayList({ w: 330, h: 100 });

const geometry = (dl: any) =>
  items(dl)
    .filter((i) => i.kind === "rect")
    .map((r) => [r.x, r.y, r.w, r.h].map((v) => Math.round(v! * 1e6) / 1e6));

async function main() {
  console.log("\n# a layer and a spread read a data-valued size off the row");
  {
    const viaLayer = await boxes(layer({ w: "length" }, [rect({ h: 10 })]));
    const viaSpread = await boxes(
      spread({ dir: "y", w: "length" }, [rect({ h: 10 })])
    );
    const widths = geometry(viaLayer).map((g) => g[2]);
    check(
      "layer({ w: 'length' }) boxes are 200 and 100 px",
      widths.length === 2 && close(widths[0], 200) && close(widths[1], 100),
      widths
    );
    check(
      "spread({ w: 'length' }) draws the same geometry",
      JSON.stringify(geometry(viaLayer)) ===
        JSON.stringify(geometry(viaSpread)),
      { layer: geometry(viaLayer), spread: geometry(viaSpread) }
    );
  }

  console.log("\n# content in the box's own unit fills the box");
  {
    // A rect as long as the chromosome, in the box as long as it.
    for (const [name, box] of [
      ["layer", layer({ w: "length" }, [rect({ w: "length", h: 10 })])],
      [
        "spread",
        spread({ dir: "y", w: "length" }, [rect({ w: "length", h: 10 })]),
      ],
    ] as const) {
      const widths = geometry(await boxes(box)).map((g) => g[2]);
      check(
        `${name}: a 100 Mb rect in a 100 Mb box is 100 px`,
        close(widths[0], 200) && close(widths[1], 100),
        widths
      );
    }
    // A stack of segments that tile the chromosome.
    const tiled = geometry(
      await boxes(
        spread({ dir: "y", w: "length" }, [
          chart()
            .flow(
              join(segments, { on: "chrom" }),
              stack({ by: "start", dir: "x" })
            )
            .mark(rect({ w: "size", h: 10 })),
        ])
      )
    );
    check(
      "a stack of segments ends where its box ends (200 and 330 px)",
      tiled.length === 4 &&
        close(tiled[1][0] + tiled[1][2], 200) &&
        close(tiled[2][0], 230) &&
        close(tiled[3][0] + tiled[3][2], 330),
      tiled
    );
    // Intervals placed at their start and end.
    const placed = geometry(
      await boxes(
        spread({ dir: "y", w: "length" }, [
          chart()
            .flow(
              join(intervals, { on: "chrom" }),
              scatter({ by: "id", xMin: "start", xMax: "end" })
            )
            .mark(rect({ h: 10 })),
        ])
      )
    );
    check(
      "intervals end where their box ends (200 and 330 px)",
      placed.length === 4 &&
        close(placed[1][0] + placed[1][2], 200) &&
        close(placed[2][0], 230) &&
        close(placed[3][0] + placed[3][2], 330),
      placed
    );
  }

  console.log("\n# content in another unit is fitted to its box");
  {
    // Boxes by head count (1 : 3), each holding a rect in megabases: the
    // megabases of every box share one domain, [0, 200], mapped into each
    // box, so a's rect fills its box and b's fills half of it.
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
