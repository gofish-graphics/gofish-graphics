/**
 * Legends (#1322): the rows of a chart of `domain(field)`, and the rule
 * guides follow, as axes do: the data marks fix the domains, a guide is
 * made from them (its rows are inside them, so it changes no domain or
 * order), and then it is an ordinary part of the one layout, sharing the
 * pixels per unit of the scope it sits in, both ways.
 * Run: `tsx src/tests/legends.test.ts` (wired into `pnpm test` as
 * `test:legends`).
 */
// The library first, so its modules initialize in their usual order.
import { estimateTextDimensions } from "../ast/shapes/text";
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
  derive,
  layer,
  group,
  Constraint,
  firstFit,
  Baseline,
  typed,
  line,
  live,
  blank,
  selectAll,
  anchor,
  flow,
  Pattern,
  Color,
  Font,
  Coord,
  Spacing,
  field,
} from "../lib";
import { toJSON } from "../serialize/toJSON";
import { DEGREE } from "../ast/measure";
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
      "its rows are the scale's values, in the order the plot stacks them down the screen",
      JSON.stringify(textsOf(dl).filter((t) => /^[A-Z][a-z]/.test(t))) ===
        JSON.stringify(["Trout", "Bass", "Perch"]),
      textsOf(dl)
    );
  }

  console.log("\n# a guide changes no domain or order");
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
      samples.length >= 5 && samples.includes("3") && samples.includes("47"),
      samples
    );
    // The legend's five texts come last, after the plot's axis labels.
    const rows = samples.slice(-5).map(Number);
    check(
      "every row of domain(...) is inside the domain",
      rows.length === 5 && rows.every((v) => v >= 3 && v <= 47),
      rows
    );
    check(
      "the samples do not move the gradient",
      JSON.stringify(fills(sampled)) === JSON.stringify(alone),
      { alone, sampled: fills(sampled) }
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
      .flow(
        spread({ by: "lake", dir: "x" }),
        stack({ by: "species", dir: "y" })
      )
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
        .flow(
          spread({ by: "lake", dir: "x" }),
          stack({ by: "species", dir: "y" })
        )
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

  console.log("\n# a chart of domain(field) over a length draws through it");
  {
    // The bars' tallest stack is 30 count in 150 px: 5 px a count.
    const guide = chart(domain("count").ticks(4), { axes: false })
      .flow(spread({ dir: "x", spacing: 2 }))
      .mark(rect({ w: 7, h: "count" }));
    const guideHeights = (dl: unknown) =>
      items(dl)
        .filter((i) => i.kind === "rect" && i.w === 7)
        .map((i) => Math.round(i.h ?? 0));
    const same = await spread({ dir: "x", spacing: 20 }, [
      bars(),
      guide,
    ]).toDisplayList(NO_LEGEND);
    check(
      "its lengths are drawn at the plot's scale",
      JSON.stringify(guideHeights(same)) === JSON.stringify([0, 50, 100, 150]),
      guideHeights(same)
    );
  }

  console.log("\n# a guide shares the pixels per unit of its scope, both ways");
  {
    // The plot has no size of its own: the render's 300 px tall slot is
    // fit to everything in its scope, the guide included.
    const unsized = () =>
      chart(DATA)
        .flow(
          spread({ by: "lake", dir: "x" }),
          stack({ by: "species", dir: "y" })
        )
        .mark(rect({ h: "count", fill: "species" }));
    const guide = (
      options: object = {},
      rows: (r: Record<string, unknown>[]) => unknown[] = (r) => r
    ) =>
      chart(domain("count").ticks(3), { axes: false, ...options })
        .flow(derive(rows as any), spread({ dir: "x", spacing: 2 }))
        .mark(rect({ w: 7, h: "count" }));
    const R = { legend: false, w: 400, h: 300 } as any;
    // The height of the plot's tallest stack (30 count), and of each of
    // the guide's rects.
    const tallest = (dl: unknown) =>
      Math.round(
        Math.max(
          ...items(dl)
            .filter((i) => i.kind === "rect" && i.w !== 7 && i.w !== 30)
            .map((i) => i.h ?? 0)
        )
      );
    const guideHeights = (dl: unknown) =>
      items(dl)
        .filter((i) => i.kind === "rect" && i.w === 7)
        .map((i) => Math.round(i.h ?? 0));
    const alone = await unsized().toDisplayList(R);
    const ticks = await spread({ dir: "x", spacing: 20 }, [
      unsized(),
      guide(),
    ]).toDisplayList(R);
    check(
      "a guide of the domain's ticks leaves the plot's scale as it was",
      tallest(ticks) === tallest(alone) &&
        Math.max(...guideHeights(ticks)) === tallest(alone),
      {
        alone: tallest(alone),
        ticks: tallest(ticks),
        guide: guideHeights(ticks),
      }
    );
    // The guide stands on a 150 px block: the scope's one σ shrinks to fit
    // both, and the guide's 30 is still as tall as the plot's 30.
    const squeezed = await spread({ dir: "x", spacing: 20, alignment: "end" }, [
      unsized(),
      spread({ dir: "y", spacing: 4 }, [guide(), rect({ w: 30, h: 150 })]),
    ]).toDisplayList(R);
    check(
      "squeezing the guide shrinks the scale it shares with the plot",
      tallest(squeezed) < tallest(alone) - 50 &&
        Math.max(...guideHeights(squeezed)) === tallest(squeezed),
      {
        alone: tallest(alone),
        squeezed: tallest(squeezed),
        guide: guideHeights(squeezed),
      }
    );
    // Rows written past the domain (three times each tick) are lengths of
    // the scope like any sibling's: they take room, and the plot shrinks.
    const past = await spread({ dir: "x", spacing: 20 }, [
      unsized(),
      guide({}, (r) => r.map((d) => ({ count: (d.count as number) * 3 }))),
    ]).toDisplayList(R);
    check(
      "a guide's lengths past the domain take room from the shared scale",
      Math.abs(Math.max(...guideHeights(past)) - 3 * tallest(past)) <= 1 &&
        tallest(past) < tallest(alone) / 2,
      { alone: tallest(alone), past: tallest(past), guide: guideHeights(past) }
    );
    const apart = await spread({ dir: "x", spacing: 20 }, [
      unsized(),
      guide({ scales: { count: { domain: "independent" } } }, (r) =>
        r.map((d) => ({ count: (d.count as number) * 3 }))
      ),
    ]).toDisplayList(R);
    check(
      'a guide whose scales are "independent" fits its own and leaves the plot\'s',
      tallest(apart) === tallest(alone),
      {
        alone: tallest(alone),
        apart: tallest(apart),
        guide: guideHeights(apart),
      }
    );
  }

  console.log("\n# Legend.ramp({ dir: 'x' }) lies along x");
  {
    const dl = await chart(DATA, {
      w: 200,
      h: 150,
      scales: { count: { legend: Legend.ramp({ dir: "x" }) } },
    })
      .flow(
        spread({ by: "lake", dir: "x" }),
        stack({ by: "species", dir: "y" })
      )
      .mark(rect({ h: "count", fill: "count" }))
      .toDisplayList({});
    const samples = items(dl).filter((i) => i.kind === "rect" && i.h === 14);
    const xs = samples.map((i) => i.x ?? 0);
    const ys = new Set(samples.map((i) => Math.round(i.y ?? 0)));
    check(
      "its samples share one row, left to right",
      samples.length === 40 &&
        ys.size === 1 &&
        xs.every((x, k) => k === 0 || x > xs[k - 1]),
      { n: samples.length, ys: [...ys], xs }
    );
  }

  console.log("\n# a guide's glyphs share the plot's glyph sizes (#972)");
  {
    // At points, the plot's largest bubble (100) is 30 px across, so 25 is
    // 15 px: diameters go as √value.
    const P = [
      { x: 1, y: 1, v: 25 },
      { x: 2, y: 2, v: 100 },
    ];
    const plot = () =>
      chart(P, { w: 200, h: 150 })
        .flow(scatter({ x: "x", y: "y" }))
        .mark(circle({ area: "v" }));
    // The guide's rows: the domain's values 25 and 100 (an area's domain
    // runs from 0, so `.sample(5)` reads 0, 25, 50, 75 and 100), in a row.
    const guide = (mark: any = circle({ area: "v" })) =>
      chart(domain("v").sample(5), { axes: false, w: 200, h: 80 })
        .flow(
          derive((rows: any[]) =>
            rows
              .filter((r) => r.v === 25 || r.v === 100)
              .map((r, i) => ({ ...r, i }))
          ),
          scatter({ x: "i", y: 0 })
        )
        .mark(mark);
    // Each circle's center and diameter, by its value; the plot's first.
    const circles = (dl: unknown) =>
      items(dl)
        .filter((i) => i.kind === "ellipse")
        .map((i) => ({
          v: i.datum[0].v as number,
          plot: "x" in i.datum[0],
          at: [i.cx, i.cy].map((c: number) => +c.toFixed(3)),
          d: +(2 * i.rx).toFixed(3),
        }));
    const plotOf = (dl: unknown) => circles(dl).filter((c) => c.plot);
    const guideOf = (dl: unknown) =>
      circles(dl)
        .filter((c) => !c.plot)
        .map((c) => c.d);
    const alone = plotOf(await plot().toDisplayList(NO_LEGEND));
    check(
      "the fixture: the plot's bubbles of 25 and 100 are 15 and 30 px across",
      JSON.stringify(alone.map((c) => c.d)) === JSON.stringify([15, 30]),
      alone
    );
    const beside = await spread({ dir: "x", spacing: 20 }, [
      plot(),
      guide(),
    ]).toDisplayList(NO_LEGEND);
    check(
      "a guide's bubbles of the domain's values are the plot's sizes",
      JSON.stringify(guideOf(beside)) === JSON.stringify([15, 30]),
      guideOf(beside)
    );
    check(
      "and the plot's bubbles keep their places and sizes",
      JSON.stringify(plotOf(beside)) === JSON.stringify(alone),
      { alone, beside: plotOf(beside) }
    );
    const labeled = await spread({ dir: "x", spacing: 20 }, [
      plot(),
      guide(layer([circle({ area: "v" }), text({ text: "v" })])),
    ]).toDisplayList(NO_LEGEND);
    check(
      "a guide's circle in a layer with its label keeps its size",
      JSON.stringify(guideOf(labeled)) === JSON.stringify([15, 30]),
      guideOf(labeled)
    );

    // Two panels that each own their sizes: 100 is 30 px across in the
    // first and 60 px in the second, and each guide follows its own.
    const panel = (size: number) =>
      layer({ scales: { v: { domain: "independent", size } } } as any, [
        spread({ dir: "y", spacing: 10 }, [plot(), guide()]),
      ]);
    const panels = circles(
      await spread({ dir: "x", spacing: 20 }, [
        panel(30),
        panel(60),
      ]).toDisplayList(NO_LEGEND)
    ).map((c) => c.d);
    check(
      "each guide shares the sizes of the panel it is in",
      JSON.stringify(panels) ===
        JSON.stringify([15, 30, 15, 30, 30, 60, 30, 60]),
      panels
    );
  }

  console.log("\n# a length guide away from the plot");
  {
    // The bars' tallest stack is 30 count in 150 px: 5 px a count. A
    // guide that is not the plot's sibling still draws through the plot's
    // scale. TODO(#1322): a guide with a size of its own (`h: 60`, or in
    // a sized layer) fits its own σ to that size instead.
    const guide = chart(domain("count").ticks(3), { axes: false })
      .flow(spread({ dir: "x", spacing: 2 }))
      .mark(rect({ w: 7, h: "count" }));
    const heights = items(
      await spread({ dir: "x", spacing: 20 }, [
        bars(),
        spread({ dir: "y", spacing: 5 }, [rect({ w: 20, h: 20 }), guide]),
      ]).toDisplayList(NO_LEGEND)
    )
      .filter((i) => i.kind === "rect" && i.w === 7)
      .map((i) => Math.round(i.h ?? 0));
    check(
      "a length guide nested under another parent draws 10 count at 50 px",
      JSON.stringify(heights) === JSON.stringify([0, 50, 100, 150]),
      heights
    );
  }

  console.log("\n# legend: { example } hangs the guides on one mark");
  {
    // The rects drawn over the chart's rows: the plot's, then the example's.
    const dataRects = (dl: any) =>
      items(dl).filter(
        (i) =>
          i.kind === "rect" && Array.isArray(i.datum) && "lake" in i.datum[0]
      );
    const plain = await bars().toDisplayList({});
    const withExample = (example: unknown) =>
      chart(DATA, { w: 200, h: 150, legend: { example } } as any)
        .flow(
          spread({ by: "lake", dir: "x" }),
          stack({ by: "species", dir: "y" })
        )
        .mark(rect({ h: "count", fill: "species" }))
        .toDisplayList({});
    const dl = await withExample({
      where: { lake: "B", species: "Perch" },
      h: 100,
    });
    const before = dataRects(plain);
    const after = dataRects(dl);
    // Each rect's box, from the first one's corner.
    const boxes = (rs: any[]) =>
      rs.map((r) => [r.x - rs[0].x, r.y - rs[0].y, r.w, r.h]);
    const perch = before.find((r) => r.datum[0].species === "Perch");
    const drawn = after.filter((r) => r.datum[0].species === "Perch");
    check(
      "the example is painted with the plot's color for its species",
      drawn.length === 2 &&
        drawn.every((r) => r.style.fill === perch?.style.fill),
      drawn.map((r) => r.style.fill)
    );
    const unsized = dataRects(
      await withExample({ where: { lake: "B", species: "Perch" } })
    ).filter((r) => r.datum[0].species === "Perch");
    check(
      "with no room stated, the example's bar is drawn at the plot's pixels per count",
      unsized.length === 2 && unsized[0].h === unsized[1].h,
      unsized.map((r) => r.h)
    );
    check(
      "with a room stated, it owns its scale: its one bar fills the room",
      drawn.length === 2 && Math.abs((drawn[1].h ?? 0) - 100) < 0.5,
      drawn.map((r) => r.h)
    );
    check(
      "the plot's scales are as without the example",
      JSON.stringify(boxes(before)) ===
        JSON.stringify(boxes(after.slice(0, before.length))),
      {
        before: before.map((r) => [r.x, r.y, r.w, r.h]),
        after: after.map((r) => [r.x, r.y, r.w, r.h]),
      }
    );
    const texts = textsOf(dl);
    check(
      "its guides read its value, under no title of their own",
      ["5 count", "Bass", "Trout", "Perch"].every((t) => texts.includes(t)) &&
        !texts.some((t) => t.includes("=")),
      texts
    );
    let error = "";
    try {
      await withExample({ where: { lake: "Z" } });
    } catch (e) {
      error = String(e);
    }
    check(
      "a where that no mark's rows hold is an error",
      error.includes("no mark"),
      error
    );
    const first = textsOf(await withExample(true));
    check(
      "example: true draws the chart's first mark",
      first.includes("10 count"),
      first
    );
    // The plot splits by a column only its own derive adds.
    const derived = textsOf(
      await chart(DATA, { w: 200, h: 150, legend: { example: true } })
        .flow(
          derive((rows: any[]) =>
            rows.map((d) => ({ ...d, kind: `${d.species}!` }))
          ),
          spread({ by: "lake", dir: "x" }),
          stack({ by: "kind" as any, dir: "y" })
        )
        .mark(rect({ h: "count", fill: "kind" as any }))
        .toDisplayList({})
    );
    check(
      "the example is drawn after the flow's derive",
      derived.includes("10 count") && derived.includes("Bass!"),
      derived
    );
    const plain2 = await chart(DATA, {
      w: 200,
      h: 150,
      axes: false,
      legend: { example: { where: { lake: "B", species: "Perch" } } },
    })
      .flow(spread({ dir: "x" }))
      .mark(((d: any[]) => rect({ w: 9, h: d[0].count, fill: "red" })) as any)
      .toDisplayList({});
    const bars9 = items(plain2).filter((i) => i.kind === "rect" && i.w === 9);
    check(
      "a mark that is a plain function is drawn again too",
      bars9.length === 5 && bars9[4].h === 5,
      bars9.map((i) => i.h)
    );
    // A stem under a wider head: the stem's bracket is past the head.
    const headed = items(
      await chart([{ n: 10 }], {
        w: 100,
        h: 100,
        axes: false,
        legend: { example: true },
      })
        .flow(spread({ dir: "x" }))
        .mark(
          layer({ alignment: { x: "middle", y: "end" } }, [
            rect({ w: 4, h: "n", fill: "green" }),
            rect({ w: 40, h: 30, fill: "red" }),
          ])
        )
        .toDisplayList({})
    ).filter((i) => i.kind === "rect");
    const head = headed.filter((i) => i.w === 40)[1];
    const line = headed.find((i) => i.w === 1);
    check(
      "a guide of a part is past the edge of the whole mark",
      line.x + line.w <= head.x,
      { line, head }
    );
  }

  console.log("\n# layer and group align their children on both axes");
  {
    const rectBoxes = (dl: unknown) =>
      items(dl)
        .filter((i) => i.kind === "rect")
        .map((i) => [i.x, i.y, i.w, i.h]);
    const twoRects = () => [
      rect({ w: 40, h: 20, fill: "red" }).name("a"),
      rect({ w: 80, h: 60, fill: "blue" }).name("b"),
    ];
    const option = rectBoxes(
      await layer(
        { alignment: { x: "middle", y: "start" } },
        twoRects()
      ).toDisplayList(NO_LEGEND)
    );
    const relate = rectBoxes(
      await layer(twoRects())
        .relate(({ a, b }) => [
          Constraint.align({ x: "middle", y: "start" }, [a, b]),
        ])
        .toDisplayList(NO_LEGEND)
    );
    check(
      "layer({ alignment }) draws the boxes .relate with Constraint.align draws",
      JSON.stringify(option) === JSON.stringify(relate) && option.length === 2,
      { option, relate }
    );
    const [a, b] = option as number[][];
    check(
      "the boxes share a center on x and their start on y",
      a[0] + a[2] / 2 === b[0] + b[2] / 2 && a[1] === b[1],
      option
    );
    const xOnly = rectBoxes(
      await layer({ alignment: { x: "end" } }, twoRects()).toDisplayList(
        NO_LEGEND
      )
    );
    const plain = rectBoxes(await layer(twoRects()).toDisplayList(NO_LEGEND));
    check(
      "one axis only: the boxes share an end on x and keep their y",
      xOnly[0][0] + xOnly[0][2] === xOnly[1][0] + xOnly[1][2] &&
        xOnly[0][1] === plain[0][1] &&
        xOnly[1][1] === plain[1][1],
      { xOnly, plain }
    );
    const grouped = rectBoxes(
      await chart(
        [
          { w: 40, h: 20 },
          { w: 80, h: 60 },
        ],
        { axes: false }
      )
        .flow(group({ alignment: { x: "middle", y: "end" } }))
        .mark(rect({ w: "w", h: "h" }))
        .toDisplayList(NO_LEGEND)
    );
    // A chart draws y up, so its end, the top, is the least y on the page.
    const near = (p: number, q: number) => Math.abs(p - q) < 1e-6;
    check(
      "group with no by draws one child per row, aligned on both axes",
      grouped.length === 2 &&
        near(
          grouped[0][0] + grouped[0][2] / 2,
          grouped[1][0] + grouped[1][2] / 2
        ) &&
        near(grouped[0][1], grouped[1][1]) &&
        grouped[0][3] !== grouped[1][3],
      grouped
    );
  }

  console.log("\n# a node in a field's legend slot");
  {
    const keyed = (legend: object) =>
      chart(DATA, {
        w: 200,
        h: 150,
        ...legend,
        scales: {
          species: {
            legend: chart(domain("species"))
              .flow(spread({ dir: "y", spacing: 4 }))
              .mark(text({ text: (d: any) => `${d.species}!` })),
          },
        },
      } as any)
        .flow(
          spread({ by: "lake", dir: "x" }),
          stack({ by: "species", dir: "y" })
        )
        .mark(rect({ h: "count", fill: "species" }))
        .toDisplayList({});
    const listed = textsOf(await keyed({}));
    check(
      "a chart in the slot is drawn as the field's legend",
      ["Bass!", "Trout!", "Perch!"].every((t) => listed.includes(t)),
      listed
    );
    const hung = textsOf(await keyed({ legend: { example: true } }));
    check(
      "and beside an example",
      ["Bass!", "Trout!", "Perch!"].every((t) => hung.includes(t)),
      hung
    );
    let wrong = "";
    try {
      chart(DATA, { scales: { species: { legend: { title: "x" } } } } as any);
    } catch (e) {
      wrong = String(e);
    }
    check(
      "a record that is no Legend member is still an error",
      wrong.includes("species.legend"),
      wrong
    );
  }

  console.log("\n# a field that drives a color and a length states one member");
  {
    // `count` paints the bars and is their length in a stream, which has
    // no origin, so with nothing stated it has a ramp and a bracket. A
    // field states one legend: a member stated is the only one drawn.
    const stream = (member: unknown) =>
      chart(DATA, {
        w: 200,
        h: 150,
        scales: { count: { legend: member } },
      } as any)
        .flow(
          spread({ by: "lake", dir: "x" }),
          stack({ by: "species", dir: "y", baseline: Baseline.middle() })
        )
        .mark(rect({ h: "count", fill: "count" }))
        .toDisplayList({});
    const both = textsOf(await stream(undefined));
    check(
      "with nothing stated, the color has its ramp and the length its bracket",
      both.includes("10 count") && both.includes("30"),
      both
    );
    const ramp = await stream(Legend.ramp({ dir: "x" }));
    check(
      "Legend.ramp() draws the ramp alone",
      items(ramp).filter((i) => i.kind === "rect" && i.h === 14).length ===
        40 && !textsOf(ramp).includes("10 count"),
      textsOf(ramp)
    );
    const bracket = textsOf(await stream(Legend.bracket({ title: "fish" })));
    check(
      "Legend.bracket() draws the bracket alone",
      bracket.includes("fish") &&
        bracket.includes("10") &&
        !bracket.includes("30"),
      bracket
    );
    const node = textsOf(
      await stream(
        chart(domain("count").ticks(3))
          .flow(spread({ dir: "y" }))
          .mark(text({ text: (d: any) => `N${d.count}` }))
      )
    );
    check(
      "a chart in the slot is drawn once",
      node.filter((t) => t === "N10").length === 1,
      node
    );
    let error = "";
    try {
      await chart(DATA, {
        w: 200,
        h: 150,
        scales: { species: { legend: Legend.bracket() } },
      })
        .flow(spread({ by: "lake", dir: "x" }))
        .mark(rect({ h: "count", fill: "species" }))
        .toDisplayList({});
    } catch (e) {
      error = String(e);
    }
    check(
      "a member with no scale of its kind to draw is an error",
      error.includes("scales.species.legend"),
      error
    );
  }

  console.log("\n# a length in a declared unit is keyed by the unit's name");
  {
    const kg = typed(
      DATA.map(({ lake, species, count }) => ({ lake, species, v: count })),
      { values: { v: "kg" } } as any
    );
    const stream = (options: object) =>
      chart(kg, { w: 200, h: 150, ...options } as any)
        .flow(
          spread({ by: "lake", dir: "x" }),
          stack({ by: "species", dir: "y", baseline: Baseline.middle() })
        )
        .mark(rect({ h: "v", fill: "species" }))
        .toDisplayList({});
    const drawn = textsOf(await stream({}));
    const off = textsOf(await stream({ scales: { kg: { legend: false } } }));
    check(
      "scales: { kg: { legend: false } } turns its bracket off",
      drawn.includes("10 v (kg)") && !off.some((t) => t.startsWith("10 ")),
      { drawn, off }
    );
    const titled = textsOf(
      await stream({
        scales: { kg: { legend: Legend.bracket({ title: "KG" }) } },
      })
    );
    check(
      "and a member stated there titles it",
      titled.includes("KG") && titled.includes("10"),
      titled
    );
    const hung = textsOf(
      await stream({
        legend: { example: true },
        scales: { kg: { legend: Legend.bracket({ title: "KG" }) } },
      })
    );
    check(
      "as it titles the bracket seated on an example",
      hung.includes("KG") && hung.includes("10"),
      hung
    );
  }

  console.log(
    "\n# a legend turned off under one column of a scale is off under all"
  );
  {
    // `a` and `b` are lengths of one axis, so they are one scale.
    const two = async (scales: object) =>
      textsOf(
        await chart([{ g: 1, a: 10, b: 20 }], {
          w: 100,
          h: 100,
          axes: false,
          legend: { example: true },
          scales,
        } as any)
          .flow(spread({ by: "g", dir: "x" }))
          .mark(
            layer([rect({ x: 0, w: 5, h: "a" }), rect({ x: 9, w: 5, h: "b" })])
          )
          .toDisplayList({})
      );
    const on = await two({});
    const off = await two({ b: { legend: false } });
    check(
      "neither column's length has a guide on the example",
      on.includes("10 a") && on.includes("20 b") && off.length === 0,
      { on, off }
    );
  }

  console.log("\n# a legend ticks on its unit's steps, as an axis does");
  {
    const rows = [
      { lat: -62, v: 1 },
      { lat: 71, v: 2 },
      { lat: 10, v: 3 },
    ];
    // The plot's y axis over the same values in degrees goes by 15.
    const dl = await spread({ dir: "x", spacing: 20 }, [
      chart(typed(rows, { values: { lat: { HasUnit: DEGREE } } } as any), {
        w: 150,
        h: 300,
      })
        .flow(scatter({ x: "v", y: "lat" }))
        .mark(circle({ r: 3, fill: "lat" })),
      chart(domain("degree").ticks(10), { axes: false })
        .flow(spread({ dir: "y" }))
        .mark(text({ text: (d: any) => `${d.degree}°` })),
    ]).toDisplayList(NO_LEGEND);
    const ticks = textsOf(dl).filter((t) => t.endsWith("°"));
    const lengths = textsOf(
      await spread({ dir: "x", spacing: 20 }, [
        chart(typed(rows, { values: { lat: { HasUnit: DEGREE } } } as any), {
          w: 150,
          h: 300,
        })
          .flow(scatter({ x: "v", y: "lat" }))
          .mark(circle({ r: 3 })),
        chart(domain("degree").ticks(10), { axes: false })
          .flow(spread({ dir: "y" }))
          .mark(text({ text: (d: any) => `${d.degree}°` })),
      ]).toDisplayList(NO_LEGEND)
    ).filter((t) => t.endsWith("°"));
    check(
      "also where the field drives no color",
      lengths.includes("15°") && !lengths.includes("10°"),
      lengths
    );
    check(
      "domain(...).ticks(n) over degrees goes by 15, not 10",
      JSON.stringify(ticks) ===
        JSON.stringify(
          ["-60", "-45", "-30", "-15", "0", "15", "30", "45", "60"].map(
            (t) => `${t}°`
          )
        ),
      ticks
    );
  }

  console.log("\n# a guide draws its own axes, wherever it is");
  {
    const key = () =>
      chart(domain("v").sample(5), {
        h: 100,
        axes: { x: false, y: { title: "KEY" } },
      })
        .flow(scatter({ y: "v" }))
        .mark(rect({ w: 10, h: 4, fill: "v" }));
    const plot = (options: object) =>
      chart(
        [
          { x: 1, y: 2, v: 3 },
          { x: 2, y: 3, v: 47 },
        ],
        { w: 200, h: 150, axes: false, ...options }
      )
        .flow(scatter({ x: "x", y: "y" }))
        .mark(circle({ r: 3, fill: "v" }));
    const slot = textsOf(
      await plot({ scales: { v: { legend: key() } } }).toDisplayList({})
    );
    const byHand = textsOf(
      await spread({ dir: "x" }, [plot({}), key()]).toDisplayList(NO_LEGEND)
    );
    check(
      "a chart in a legend slot has the axis it has when placed by hand",
      slot.includes("KEY") && JSON.stringify(slot) === JSON.stringify(byHand),
      { slot, byHand }
    );
  }

  console.log("\n# legend(field) is the field's one legend");
  {
    const placed = textsOf(
      await spread({ dir: "x", spacing: 20 }, [
        bars(),
        legend("species"),
      ]).toDisplayList({})
    );
    check(
      "the block does not draw it again",
      placed.filter((t) => t === "Bass").length === 1,
      placed
    );
  }

  console.log(
    "\n# the default sample is the plot's own mark, when it is one kind"
  );
  {
    const ROWS = [
      { s: "Bass", x: 1, y: 2, o: 0.2, z: "p" },
      { s: "Trout", x: 2, y: 1, o: 0.6, z: "q" },
      { s: "Bass", x: 3, y: 3, o: 0.9, z: "p" },
    ];
    const plot = (mark: any, options: object = {}) =>
      chart(ROWS, { w: 200, h: 150, axes: false, ...options })
        .flow(scatter({ x: "x", y: "y" }))
        .mark(mark);
    // The item drawn just before the text of the first value.
    const sampleIn = async (node: any): Promise<any> => {
      const all = items(await node.toDisplayList({}));
      return all[
        all.findIndex((i) => i.kind === "text" && i.text === "Bass") - 1
      ];
    };
    const hollow = await sampleIn(
      plot(circle({ r: 3, fill: "none", stroke: "s", strokeWidth: 2 }))
    );
    check(
      "a hollow circle painted on its stroke is a hollow circle, 10 wide",
      hollow.kind === "ellipse" &&
        hollow.rx === 5 &&
        hollow.style.fill === "none" &&
        hollow.style.stroke.startsWith("#") &&
        hollow.style.strokeWidth === 2,
      hollow
    );
    const byData = await sampleIn(
      plot(circle({ r: 3, fill: "s", stroke: "z", opacity: "o" } as any))
    );
    check(
      "an opacity and a stroke read from other data are left out",
      byData.kind === "ellipse" &&
        byData.style.stroke === "none" &&
        byData.style.opacity === 1,
      byData
    );
    const clear = await sampleIn(
      plot(circle({ r: 3, fill: "s", opacity: 0.5 }))
    );
    check("a fixed opacity is copied", clear.style.opacity === 0.5, clear);
    const thread = await sampleIn(
      chart(ROWS, { w: 200, h: 150, axes: false })
        .flow(group({ by: "s" }))
        .mark(
          line({ x: "x", y: "y", stroke: "s", strokeWidth: live(() => 0.1) })
        )
    );
    check(
      "a width read with live() is left out",
      thread.kind === "path" && thread.style.strokeWidth === 1,
      thread
    );
    const dashed = await sampleIn(
      chart(ROWS, { w: 200, h: 150, axes: false })
        .flow(group({ by: "s" }))
        .mark(
          line({ x: "x", y: "y", stroke: "s", strokeDasharray: "4 2" } as any)
        )
    );
    check(
      "a line is a short line in its dash",
      dashed.kind === "path" && dashed.style.strokeDasharray === "4 2",
      dashed
    );
    const points = (seed: any) =>
      layer([
        plot(seed.name("p")),
        chart(selectAll("p"))
          .flow(group({ by: "s" }))
          .mark(line({ strokeWidth: 3 })),
      ]);
    const borrowed = await sampleIn(points(blank({ fill: "s" } as any)));
    check(
      "a line that borrows the color of blanks is a line",
      borrowed.kind === "path" && borrowed.style.strokeWidth === 3,
      borrowed
    );
    const mixed = await sampleIn(points(circle({ r: 2, fill: "s" })));
    check("lines and circles give the square", mixed.kind === "rect", mixed);
    const hatched = await sampleIn(
      plot(rect({ w: 9, h: 9, fill: Pattern.lines({ color: "s" }) } as any))
    );
    check(
      "a pattern in the field's color is that pattern",
      hatched.kind === "rect" && hatched.style.fill.kind === "pattern",
      hatched
    );
    const drawing = (dl: unknown) =>
      JSON.stringify(items(dl).map(({ id: _id, ...item }) => item));
    const written = (options: object) =>
      plot(circle({ r: 3, fill: "s", opacity: 0.5 }), options).toDisplayList(
        {}
      );
    check(
      "the default is what a user can write as the mark",
      drawing(await written({})) ===
        drawing(
          await written({
            scales: {
              s: {
                legend: Legend.swatches({
                  mark: circle({ r: 5, fill: "s", opacity: 0.5 }),
                }),
              },
            },
          })
        )
    );
    const guide = await sampleIn(
      spread({ dir: "x" }, [
        plot(circle({ r: 3, fill: "s" })),
        chart(domain("s"))
          .flow(spread({ dir: "y" }))
          .mark(rect({ w: 4, h: 4, fill: "s" })),
      ])
    );
    check(
      "a mark of a guide is not one of the plot's",
      guide.kind === "ellipse",
      guide
    );
  }

  console.log("\n# group() takes no options");
  {
    const grouped = items(
      await chart(DATA, { axes: false })
        .flow(group())
        .mark(rect({ w: 10, h: "count" }))
        .toDisplayList(NO_LEGEND)
    ).filter((i) => i.kind === "rect");
    check("group() draws one child per row", grouped.length === 4, grouped);
  }

  console.log("\n# unusual paints, slots and examples");
  {
    const ROWS = [
      { s: "a", v: 3, g: 5, x: 1, y: 1 },
      { s: "b", v: 7, g: 5, x: 2, y: 2 },
    ];
    const plot = (mark: any, options: object = {}) =>
      chart(ROWS, { w: 200, h: 150, axes: false, ...options })
        .flow(scatter({ x: "x", y: "y" }))
        .mark(mark);
    const errorOf = async (run: () => unknown): Promise<string> => {
      try {
        await run();
        return "";
      } catch (e) {
        return String(e);
      }
    };
    const dot = (o: object = {}) => circle({ r: 3, fill: "s", ...o } as any);
    const count = (dl: unknown, t: string) =>
      textsOf(dl).filter((x) => x === t).length;

    const css = items(
      await plot(dot(), {
        scales: {
          s: { color: Color.palette(["var(--a)", "color(display-p3 1 0 0)"]) },
        },
      }).toDisplayList({})
    ).filter((i) => i.kind === "ellipse" && i.rx === 5);
    check(
      "a palette of CSS colors the parser cannot read is drawn as it is",
      css.length === 2 && css[0].style.fill === "var(--a)",
      css.map((i) => i.style)
    );

    const flat = await plot(circle({ r: 3, fill: "g" })).toDisplayList({});
    const strip = items(flat).filter((i) => i.kind === "rect" && i.w === 14);
    const ys = strip.flatMap((r) => [r.y!, r.y! + r.h!]);
    check(
      "a gradient of one value is a whole strip, ticked at the value",
      Math.max(...ys) - Math.min(...ys) > 100 && count(flat, "5") === 1,
      { ys, texts: textsOf(flat) }
    );

    const stated = {
      scales: { s: { legend: Legend.swatches({ title: "Stated" }) } },
    };
    const shared = chart(ROWS, {
      w: 200,
      h: 150,
      axes: false,
      ...stated,
    } as any)
      .flow(spread({ dir: "x" }))
      .mark(rect({ h: "v", fill: "s" }))
      .layer(legend("s") as any);
    const one = await shared.toDisplayList({});
    check(
      "legend(field) is the member the field states, drawn once",
      count(one, "Stated") === 1 && count(one, "a") === 1,
      textsOf(one)
    );

    for (const [what, slot] of [
      ["a spread", spread({ dir: "y" }, [text({ text: "note" })] as any)],
      ["a layer", layer([text({ text: "note" })])],
      ["a mark", text({ text: "note" })],
      ["legend(field)", layer([text({ text: "note" }), legend("s")])],
    ] as const) {
      const dl = await plot(dot(), {
        scales: { s: { legend: slot } },
      }).toDisplayList({});
      check(
        `${what} is taken in a field's legend slot`,
        count(dl, "note") === 1 &&
          count(dl, "a") === (what === "legend(field)" ? 1 : 0),
        textsOf(dl)
      );
    }
    const bareKind = await layer(
      { scales: { s: { legend: Legend.swatches } } } as any,
      [plot(dot())]
    ).toDisplayList({});
    check("a bare Legend.swatches is a member", count(bareKind, "a") === 1);
    check(
      "and crosses the wire as one",
      JSON.stringify(
        await toJSON(
          layer({ scales: { s: { legend: Legend.swatches } } } as any, [
            plot(dot()),
          ]) as any
        )
      ).includes('"legend":{"kind":"swatches"}')
    );
    const labeled = await plot(dot(), {
      scales: {
        s: {
          legend: Legend.swatches({
            mark: rect({ w: 20, h: 12, fill: "s" }).label(
              (d: any) => `<${[d].flat()[0].s}>`
            ),
          }),
        },
      },
    }).toDisplayList({});
    check(
      "a sample can be labeled",
      count(labeled, "<a>") === 1,
      textsOf(labeled)
    );
    const byHand = await chart(ROWS, {
      w: 200,
      h: 150,
      axes: false,
      scales: { v: { legend: Legend.bracket() } },
    } as any)
      .flow(stack({ dir: "y" }))
      .mark(rect({ w: 9, h: "v", fill: "v" }))
      .layer(legend("v") as any)
      .toDisplayList({})
      .catch(String);
    check(
      "legend(field) draws the color where the field states a bracket",
      typeof byHand !== "string",
      byHand
    );

    const exampleOf = async (mark: any, options: object = {}) =>
      plot(mark, { legend: { example: true }, ...options }).toDisplayList({});
    for (const [what, mark, label] of [
      ["r", circle({ r: "v" }), "3 v"],
      ["area", circle({ area: "v" }), "3 v"],
      ["a mean", circle({ area: field("v").mean() } as any), "3 v"],
    ] as const) {
      const dl = await exampleOf(mark);
      check(
        `an example's circle is labeled with its value (${what})`,
        count(dl, label) === 1,
        textsOf(dl)
      );
    }
    const both = await exampleOf(rect({ w: 6, h: "v", fill: "v" }), {
      scales: { v: { legend: Legend.ramp() } },
    });
    check(
      "a field that states a ramp gets no bracket on the example",
      !textsOf(both).some((t) => t.endsWith(" v")),
      textsOf(both)
    );
    // A length with an axis is in no block, so a node it states is not drawn.
    const noted = await exampleOf(rect({ w: 6, h: "v", fill: "s" }), {
      scales: { v: { legend: text({ text: "note" }) } },
    });
    check(
      "a field with no listed scale keeps its bracket",
      textsOf(noted).includes("3 v"),
      textsOf(noted)
    );
    const outer = await layer(
      { scales: { v: { legend: Legend.ramp() } } } as any,
      [
        plot(rect({ w: 6, h: "v", fill: "v" }), {
          legend: { example: true },
        }),
      ]
    )
      .toDisplayList({})
      .catch(String);
    check(
      "a color the example reads may belong to a chart around it",
      typeof outer !== "string",
      outer
    );
    const polar = await exampleOf(circle({ area: "v", fill: "s" }), {
      coord: Coord.polar(),
      legend: { example: { h: 120 } },
    }).catch(String);
    check(
      "an area in a coordinate space takes a room",
      typeof polar !== "string",
      polar
    );
    // A mark's `.anchors` are hidden marks on it, with sizes of their own.
    const anchored = (mark: any) =>
      mark.anchors({
        out: flow(
          derive((rows: any) => rows.map((r: any) => ({ ...r, w: 2 })))
        ).anchor({ at: "x-end", size: "w" }),
      });
    const bar = () => rect({ w: 6, h: "v", fill: "s", stroke: "black" });
    const [bare, withAnchors] = await Promise.all(
      [bar(), anchored(bar())].map((m) => exampleOf(m))
    );
    const looks = (dl: any) =>
      items(dl).map((i: any) => [i.kind, i.w, i.h, i.style?.fill, i.text]);
    check(
      "a legend and an example of a mark with anchors are the mark's own",
      JSON.stringify(looks(bare)) === JSON.stringify(looks(withAnchors)),
      textsOf(withAnchors)
    );
    const wedges = await exampleOf(rect({ h: "v", fill: "s" }), {
      coord: Coord.polar(),
    }).catch(String);
    check(
      "an example of a polar chart lists its colors",
      typeof wedges !== "string" &&
        items(wedges).filter((i) => i.kind === "rect").length === 2,
      wedges
    );
    // A scale that states a `size` draws a value as large in a polar plot,
    // in its example and in a size legend beside it.
    const sized = await layer(
      { w: 400, h: 200, scales: { v: { size: 60 } } } as any,
      [
        spread({ dir: "x", spacing: 10 }, [
          chart(ROWS, {
            w: 200,
            h: 200,
            coord: Coord.clock(),
            legend: { example: true },
          } as any)
            .flow(
              spread({
                by: "s",
                dir: "x",
                spacing: Spacing.pitch(1, { at: "middle" }),
                y: 40,
              } as any)
            )
            .mark(circle({ r: "v" })),
          chart(domain("v").ticks(3))
            .flow(spread({ dir: "y" }))
            .mark(circle({ r: "v" })),
        ] as any),
      ]
    ).toDisplayList({});
    const perUnit = items(sized)
      .filter((i: any) => i.kind === "ellipse" && i.rx > 0)
      .map((i: any) => i.rx / [i.datum].flat()[0].v);
    check(
      "a polar plot, its example and a size legend draw one size per value",
      perUnit.length > 3 &&
        perUnit.every((k) => Math.abs(k - perUnit[0]) < 1e-6),
      perUnit
    );
    const seated = await exampleOf(rect({ w: 6, h: "v" }));
    check(
      "a bracket on an example stands for no datum",
      items(seated).every(
        (i: any) => i.datum == null || "s" in [i.datum].flat()[0]
      )
    );
    const radii = async (example: unknown) =>
      items(
        await chart(ROWS, {
          w: 200,
          h: 150,
          axes: false,
          legend: { example },
        } as any)
          .flow(scatter({ x: "x", y: "y" }))
          .mark(circle({ area: "v" }))
          .toDisplayList({})
      )
        .filter((i) => i.kind === "ellipse")
        .map((i) => i.rx!);
    const roomy = await radii({ h: 120 });
    check(
      "a room does not grow an example's area",
      roomy.length === 3 && Math.abs(roomy[0] - roomy[2]) < 0.01,
      roomy
    );
    check(
      "an example asked of the render says where it goes",
      (
        await errorOf(() =>
          plot(dot()).toDisplayList({ legend: { example: true } } as any)
        )
      ).includes("not of a render")
    );

    check(
      "a legend that is a chart is refused by toJSON, by name",
      (
        await errorOf(() =>
          toJSON(plot(dot(), { scales: { s: { legend: labels("s") } } }) as any)
        )
      ).includes("scales.s.legend")
    );

    const rowsOfLegend = items(await plot(dot()).toDisplayList({})).filter(
      (i: any) => i.datum !== undefined && i.kind !== "ellipse"
    );
    const swatches = items(await plot(dot()).toDisplayList({})).filter(
      (i) => i.kind === "ellipse" && i.rx === 5
    );
    check(
      "the marks of a legend stand for no datum",
      rowsOfLegend.length === 0 && swatches.every((i: any) => i.datum == null),
      { rowsOfLegend, swatches }
    );

    const late = (scales: object) =>
      spread({ dir: "x" }, [
        plot(dot()),
        chart(domain("s"), { scales } as any)
          .flow(spread({ dir: "y" }))
          .mark(rect({ w: 4, h: 4, fill: "s" })),
      ]).toDisplayList({});
    check(
      "a color stated on a chart of domain() is an error, not ignored",
      (
        await errorOf(() =>
          late({ s: { color: Color.palette(["red", "green"]) } })
        )
      ).includes("chart around both")
    );
    check(
      "a tier that reads a chart of domain() layered before it is an error",
      (
        await errorOf(() =>
          plot(dot())
            .layer(
              chart(domain("s"))
                .flow(spread({ dir: "y" }))
                .mark(circle({ r: 2 })) as any
            )
            .layer(line())
            .toDisplayList({})
        )
      ).includes("a tier follows")
    );

    // Two charts paint `s`, one in its color and one in a pattern of it.
    const mixedFill = items(
      await layer({ axes: false } as any, [
        plot(rect({ w: 9, h: 9, fill: "s" })),
        plot(rect({ w: 9, h: 9, fill: Pattern.lines({ color: "s" }) } as any)),
      ]).toDisplayList({})
    ).filter((i) => i.kind === "rect" && i.w === 10);
    check(
      "marks that differ in their fill give the field's color",
      mixedFill.length === 2 &&
        mixedFill.every((i) => String(i.style.fill).startsWith("#")),
      mixedFill.map((i) => i.style)
    );
  }

  console.log("\n# a block is one group, which stands on the plot");
  {
    // A bar below 0, so the plot's bottom is not where its data 0 is.
    const rows = [
      { k: "a", v: -10 },
      { k: "b", v: 20 },
    ];
    const drawnWith = async (options: object) =>
      items(
        await chart(rows, { w: 100, h: 120, ...options } as any)
          .flow(spread({ by: "k", dir: "x" }))
          .mark(rect({ h: "v", fill: "k" }))
          .toDisplayList({})
      );
    // The plot's two bars, then the example's.
    const barsOf = (drawn: any[]) =>
      drawn.filter((i) => i.kind === "rect" && i.w > 10 && i.h > 10);
    const bottom = (i: any) => i.y + i.h;
    for (const [what, options] of [
      ["alone", {}],
      ["past the axis labels", { axes: true }],
      ["under a title", { axes: true, legend: { example: true, title: "T" } }],
      ["on the left", { axes: true, legend: { example: true, side: "left" } }],
      [
        "taller than the plot",
        { axes: true, legend: { example: { h: 300 }, title: "T" } },
      ],
    ] as [string, object][]) {
      const bars = barsOf(
        await drawnWith({ axes: false, legend: { example: true }, ...options })
      );
      const plotBottom = Math.max(...bars.map(bottom));
      check(
        `the example's bottom is the plot's (${what})`,
        bars.filter((b) => Math.abs(bottom(b) - plotBottom) < 0.01).length ===
          2,
        bars.map((b) => [b.x, b.y, b.h])
      );
    }
    const tall = await drawnWith({
      axes: false,
      legend: { example: { h: 300 }, title: "T" },
    });
    const title: any = tall.find((i: any) => i.text === "T");
    check(
      "the title is above an example taller than the plot",
      title.y < Math.min(...barsOf(tall).map((b) => b.y)),
      title
    );
    // The pieces of the block, past the plot's own marks, relative to the
    // first of them.
    const offsets = async (legend: object, plotItems: number) => {
      const drawn = (await drawnWith({ axes: false, legend })).slice(plotItems);
      return drawn
        .map(
          (i: any) => `${round2(i.x - drawn[0].x)},${round2(i.y - drawn[0].y)}`
        )
        .join(" ");
    };
    const round2 = (n: number) => Math.round(n * 100) / 100 + 0;
    for (const side of ["right", "left", "top", "bottom"])
      for (const example of [{ where: { k: "b" } }, undefined]) {
        const made = await Promise.all(
          [undefined, "start", "center", "end"].map((align) =>
            offsets(
              {
                side,
                title: "T",
                ...(example && { example }),
                ...(align && { align }),
              },
              2
            )
          )
        );
        check(
          `align moves the block whole (${side}, ${example ? "an example" : "listed"})`,
          made[0].length > 0 && new Set(made).size === 1,
          made
        );
      }

    // Whatever the pieces hold, and whichever way the plot's y runs, the row
    // is level at the bottom, under the title.
    for (const [what, flow, mark] of [
      ["bars up", { dir: "x" }, { h: "v", fill: "k" }],
      ["bars across", { dir: "y" }, { w: "v", fill: "k" }],
    ] as [string, object, object][])
      for (const example of [{}, { h: 60 }]) {
        const drawn = items(
          await chart(
            DATA.map((d: any) => ({
              k: d.species,
              v: d.count,
              l: d.lake,
            })).filter((d) => d.l === DATA[0].lake),
            {
              w: 200,
              h: 200,
              axes: false,
              legend: { title: "T", example },
            } as any
          )
            .flow(spread({ by: "k", ...flow } as any))
            .mark(rect(mark as any))
            .toDisplayList({})
        );
        const rects: any[] = drawn.filter((i) => i.kind === "rect");
        const ex = rects.filter((i) => i.w > 10 && i.h > 10).at(-1);
        const last = Math.max(
          ...rects.filter((i) => i.w === 10 && i.h === 10).map(bottom)
        );
        const title: any = drawn.find((i: any) => i.text === "T");
        const tops = rects.filter((i) => i.x >= ex.x).map((i) => i.y);
        check(
          `the row is level at the bottom (${what}, ${JSON.stringify(example)})`,
          Math.abs(bottom(ex) - last) < 2 && title.y < Math.min(...tops),
          { ex, last, title, tops }
        );
      }

    // A title wider than the block is part of it, on every side.
    const long = "Catch of each species, by lake, 2019";
    for (const side of ["left", "right"]) {
      const dl: any = await chart(rows, {
        w: 200,
        h: 80,
        axes: false,
        legend: { side, title: long, example: { where: { k: "b" } } },
      } as any)
        .flow(spread({ by: "k", dir: "x" }))
        .mark(rect({ h: "v", fill: "k" }))
        .toDisplayList({});
      const drawn = items(dl);
      const title: any = drawn.find((i: any) => i.text === long);
      const w = estimateTextDimensions(long, {
        size: 14,
        weight: 600,
      } as any).width;
      const plot = barsOf(drawn).slice(0, 2);
      check(
        `a long title is past the plot and inside the canvas (${side})`,
        side === "left"
          ? title.x + w <= Math.min(...plot.map((b) => b.x)) && title.x >= 0
          : title.x >= Math.max(...plot.map((b) => b.x + b.w)) &&
              title.x + w <= dl.viewport.w + 0.5,
        { title, w, width: dl.viewport.w, plot }
      );
    }

    // The rows of labels under nested categories are no part of the plot.
    const nested = [
      { lake: "A", species: "p", count: 10 },
      { lake: "A", species: "q", count: 20 },
      { lake: "B", species: "p", count: 15 },
      { lake: "B", species: "q", count: 5 },
    ];
    const grouped = async (legend: object) =>
      items(
        await chart(nested, { w: 240, h: 80, axes: true, legend } as any)
          .flow(
            spread({ by: "lake", dir: "x", spacing: 20 }),
            spread({ by: "species", dir: "x" })
          )
          .mark(rect({ h: "count", fill: "species" }))
          .toDisplayList({})
      );
    const nestedBars = barsOf(await grouped({ example: true }));
    check(
      "an example is on the baseline of bars under nested categories",
      nestedBars.length === 5 &&
        new Set(nestedBars.map((b) => round2(bottom(b)))).size === 1,
      nestedBars.map(bottom)
    );
    const listed = await grouped({ align: "end" });
    const swatches: any[] = listed.filter(
      (i: any) => i.kind === "rect" && i.w === 10 && i.h === 10
    );
    check(
      "a list aligned at the end stands there too",
      round2(Math.max(...swatches.map(bottom))) ===
        round2(bottom(barsOf(listed)[0])),
      [swatches.map(bottom), barsOf(listed).map(bottom)]
    );

    // A mark that is a choice between marks of one name.
    const either = barsOf(
      items(
        await chart(rows, {
          w: 100,
          h: 80,
          axes: false,
          legend: { example: true },
        } as any)
          .flow(spread({ by: "k", dir: "x" }))
          .mark(
            firstFit([
              rect({ h: "v", fill: "k" }).name("m"),
              rect({ h: "v", fill: "k" }).name("m"),
            ])
          )
          .toDisplayList({})
      )
    );
    check("an example of a named firstFit mark", either.length === 3, either);
    check(
      "no line joins a color's legend to the example",
      tall.every((i) => i.kind === "rect" || i.kind === "text"),
      tall.map((i) => i.kind)
    );
  }

  console.log("\n# the titles of legends are text styles of the theme");
  {
    const fonts = async (styles?: object) => {
      const dl = await chart(DATA, {
        w: 200,
        h: 150,
        legend: { title: "Block" },
        scales: {
          species: { legend: Legend.swatches({ title: "Field" }) },
          ...(styles && { textStyle: { font: Font.styles(styles as any) } }),
        },
      } as any)
        .flow(
          spread({ by: "lake", dir: "x" }),
          stack({ by: "species", dir: "y" })
        )
        .mark(rect({ h: "count", fill: "species" }))
        .toDisplayList({});
      const of = (text: string) => {
        const t: any = items(dl).find((i: any) => i.text === text);
        return [t.fontSize, t.fontWeight, t.style.fill].join(" ");
      };
      return {
        block: of("Block"),
        field: of("Field"),
        item: of("Trout"),
        axisTitle: of("lake"),
      };
    };
    const plain = await fonts();
    check(
      "the titles of a block and of a field are bold and in ink",
      plain.block === "14 600 black" && plain.field === "11 600 black",
      plain
    );
    const restyled = await fonts({ fieldTitle: { size: 20, weight: 400 } });
    check(
      "a fieldTitle stated in the chart's scales restyles that title only",
      restyled.field === "20 400 black" &&
        restyled.block === plain.block &&
        restyled.item === plain.item &&
        restyled.axisTitle === plain.axisTitle,
      restyled
    );
    const rescaled = await fonts({ base: { size: 24 } });
    check(
      "a base size rescales every level",
      rescaled.block.startsWith("28 ") &&
        rescaled.field.startsWith("22 ") &&
        rescaled.item.startsWith("20 "),
      rescaled
    );
  }

  console.log("\n# a legend and a choice (`firstFit`)");
  {
    const LONG = "A species with a long name";
    const rows = [
      { lake: "A", species: LONG, count: 10 },
      { lake: "B", species: "Trout", count: 20 },
    ];
    const plot = (options: any) =>
      chart(rows, options)
        .flow(
          spread({ by: "lake", dir: "x" }),
          stack({ by: "species", dir: "y" })
        )
        .mark(rect({ h: "count", fill: "species" }));
    const side = firstFit([{ legend: { side: "right" } }, { legend: false }]);
    const drawnAt = async (w: number, options: any = side) =>
      textsOf(await plot(options).toDisplayList({ w, h: 150 }));
    check(
      "a legend inside the canvas is drawn",
      (await drawnAt(400)).filter((t) => t === LONG).length === 1
    );
    check(
      "a legend past the canvas does not fit, so the next alternative is drawn",
      !(await drawnAt(200)).includes(LONG)
    );

    const thrown = async (f: () => unknown) => {
      try {
        await f();
        return "";
      } catch (e) {
        return (e as Error).message;
      }
    };
    const LEGEND = { species: { legend: false } };
    for (const [where, options] of [
      ["legend", { legend: firstFit([{ side: "right" }, false]) }],
      ["legend.side", { legend: { side: firstFit(["right", "top"]) } }],
      ["scales", { scales: firstFit([LEGEND, {}]) }],
      [
        "scales.species.legend",
        {
          scales: { species: { legend: firstFit([Legend.swatches(), false]) } },
        },
      ],
    ] as [string, any][]) {
      const message = await thrown(() => plot(options));
      check(
        `a choice as ${where} is an error that names the option`,
        message.includes(`"${where}" of chart() does not take a choice`),
        message
      );
    }

    // The guides a render makes late are made in each try, as its choices
    // say: the first alternative of each is too wide for the canvas.
    const key = () =>
      chart(domain("species"), { axes: false })
        .flow(spread({ dir: "y", spacing: 4 }))
        .mark(
          firstFit([
            rect({ w: 900, h: 5, fill: "species" }),
            text({ text: (d: any) => `key ${d.species[0]}` } as any),
          ]) as any
        );
    const keys = (texts: string[]) =>
      JSON.stringify(texts.filter((t) => t.startsWith("key ")).sort());
    const inFigure = textsOf(
      await spread({ dir: "x" }, [plot({ w: 80, h: 80 }), key()]).toDisplayList(
        { w: 300, h: 150, ...NO_LEGEND }
      )
    );
    check(
      "a choice in a chart of domain(field) takes the alternative that fits",
      keys(inFigure) === JSON.stringify(["key A", "key T"]),
      inFigure
    );
    const inSlot = await drawnAt(300, {
      scales: { species: { legend: key() } },
    });
    check(
      "so does one in the chart a field's `legend` holds",
      keys(inSlot) === JSON.stringify(["key A", "key T"]),
      inSlot
    );

    const beside = (w: number, title: string) =>
      spread({ dir: "x" }, [
        plot({ w, h: 80 }),
        legend("species", Legend.swatches({ title })),
      ]);
    const placed = textsOf(
      await layer([
        firstFit([beside(900, "wide"), beside(40, "narrow")]),
      ]).toDisplayList({ w: 400, h: 150 })
    );
    check(
      "a legend(field) is made again for the alternative drawn, once",
      placed.includes("narrow") &&
        !placed.includes("wide") &&
        placed.filter((t) => t === LONG).length === 1,
      placed
    );

    const example = textsOf(
      await chart(
        rows,
        firstFit([
          { w: 900, h: 80, legend: { example: true, title: "wide" } },
          { w: 40, h: 80, legend: { example: true, title: "narrow" } },
        ])
      )
        .flow(spread({ by: "lake", dir: "x" }))
        .mark(rect({ h: "count", fill: "lake" }))
        .toDisplayList({ w: 500, h: 150 })
    );
    check(
      "an example is drawn from the marks of the alternative drawn",
      example.includes("narrow") &&
        !example.includes("wide") &&
        example.filter((t) => t.endsWith(" count")).length === 1,
      example
    );

    const built = await (rect({ w: 8, h: 8, fill: "red" }) as any)([{}]);
    const message = await thrown(() =>
      plot(
        firstFit(
          [900, 40].map((w) => ({
            w,
            h: 80,
            scales: { species: { legend: built } },
          }))
        )
      ).toDisplayList({ w: 300, h: 150 })
    );
    check(
      "a legend that is a node built before the render cannot be laid out again",
      message.includes("part of it is a node, which was built once"),
      message
    );
  }

  report();
}

main();
