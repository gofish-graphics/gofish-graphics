// Prototype pictures for the legends-and-guides proposal. Each story draws,
// with TODAY's API, a legend written as an ordinary small chart over a
// scale's values. The domain rows are passed by hand, since no data source
// reads a scale yet. Not shipped; no gallery tags.
import type { Meta, StoryObj } from "@storybook/html";
import { initializeContainer } from "../helper";
import {
  chart,
  spread,
  stack,
  scatter,
  group,
  rect,
  circle,
  line,
  text,
  petal,
  arrow,
  blank,
  ref,
  field,
  derive,
  typed,
  Unit,
  Color,
  Coord,
  Constraint,
  layer,
  Placement,
} from "../../src/lib";
import { seafood, catchLocations } from "../../src/data/catch";
import { penguins } from "../../src/data/penguins";
import { gapminderCountries } from "../../src/data/gapminderCountries";
import { unemployment } from "../../src/data/unemployment";
import { color } from "../../src/color";
import { quantileSorted } from "d3-array";

const meta: Meta = {
  title: "Proposals/Legends and Guides",
};
export default meta;

/** Render a node into a fresh container. */
const show = (node: { render: Function }, options: object = {}) => {
  const container = initializeContainer();
  node.render(container, options);
  return container;
};

/** An annotation's text. */
const note = (s: string, opts: object = {}) =>
  text({ text: s, font: { size: 10 }, fill: "#444", ...opts });

// ─── 1-3. Categorical color ──────────────────────────────────────────────────

const stackedBars = () =>
  chart(seafood, { w: 360, h: 260 })
    .flow(spread({ by: "lake", dir: "x" }), stack({ by: "species", dir: "y" }))
    .mark(rect({ h: "count", fill: "species" }));

// The scale's values, by hand. Listed top first, in the stack's order.
const species = ["Salmon", "Perch", "Catfish", "Trout", "Bass"].map((s) => ({
  species: s,
}));

// 1. Today's automatic legend: the baseline picture.
export const TodayDefault: StoryObj = {
  render: () => show(stackedBars()),
};

// 2. The legend as a chart over the species: one row per species, a
// swatch filled through the plot's color scale, and the name.
const speciesKey = chart(species, { axes: false })
  .flow(spread({ by: "species", dir: "y", spacing: 4 }))
  .mark(
    spread({ dir: "x", spacing: 6, alignment: "middle" }, [
      rect({ w: 10, h: 10, fill: "species" }),
      text({ text: "species", font: { size: 10 }, fill: "gray" }),
    ])
  );

export const LegendAsChart: StoryObj = {
  render: () =>
    show(
      spread({ dir: "x", spacing: 20, alignment: "start" }, [
        stackedBars(),
        speciesKey,
      ]),
      { legend: false }
    ),
};

// 2b. Names from `.label()` on the swatch.
export const LegendAsChartLabel: StoryObj = {
  render: () =>
    show(
      spread({ dir: "x", spacing: 20, alignment: "start" }, [
        stackedBars(),
        chart(species, { axes: false })
          .flow(spread({ by: "species", dir: "y", spacing: 4 }))
          .mark(
            rect({ w: 10, h: 10, fill: "species" }).label("species", {
              placement: "outset-right",
              font: { size: 10 },
              color: "gray",
            })
          ),
      ]),
      { legend: false }
    ),
};

// 2c. Names from the key's own ordinal axis. A nested chart's `side` is
// not read, so the names sit left of the swatches.
export const LegendAsChartAxis: StoryObj = {
  render: () =>
    show(
      spread({ dir: "x", spacing: 20, alignment: "start" }, [
        stackedBars(),
        chart(species, { axes: { x: false, y: { title: false, side: "end" } } })
          .flow(spread({ by: "species", dir: "y", spacing: 4 }))
          .mark(rect({ w: 10, h: 10, fill: "species" })),
      ]),
      { legend: false }
    ),
};

// 2d. One palette statement on the root: plot and key both follow.
export const LegendAsChartPalette: StoryObj = {
  render: () =>
    show(
      layer(
        {
          scales: {
            species: {
              color: Color.palette([
                "#1b9e77",
                "#d95f02",
                "#7570b3",
                "#e7298a",
                "#66a61e",
              ]),
            },
          },
        },
        [
          spread({ dir: "x", spacing: 20, alignment: "start" }, [
            stackedBars(),
            speciesKey,
          ]),
        ]
      ),
      { legend: false }
    ),
};

// 2e. PROBE: the key drawn first. Its rows come first, so they set the
// order of the colors: Salmon takes the first palette color.
export const LegendKeyFirst: StoryObj = {
  render: () =>
    show(
      spread({ dir: "x", spacing: 20, alignment: "start" }, [
        speciesKey,
        stackedBars(),
      ]),
      { legend: false }
    ),
};

// 3a. One row of entries above the plot.
export const LegendRowOnTop: StoryObj = {
  render: () =>
    show(
      spread({ dir: "y", spacing: 12, alignment: "start" }, [
        chart([...species].reverse(), { axes: false })
          .flow(spread({ by: "species", dir: "x", spacing: 14 }))
          .mark(
            spread({ dir: "x", spacing: 4, alignment: "middle" }, [
              rect({ w: 10, h: 10, fill: "species" }),
              text({ text: "species", font: { size: 10 }, fill: "gray" }),
            ])
          ),
        stackedBars(),
      ]),
      { legend: false }
    ),
};

// 3b. Circle swatches for a scatter plot.
const beaks = penguins.filter((d) => d["Beak Length (mm)"] !== null);
const penguinSpecies = ["Adelie", "Chinstrap", "Gentoo"].map((s) => ({
  Species: s,
}));

export const LegendCircles: StoryObj = {
  render: () =>
    show(
      spread({ dir: "x", spacing: 20, alignment: "start" }, [
        chart(beaks, { w: 320, h: 260 })
          .flow(scatter({ x: "Beak Length (mm)", y: "Beak Depth (mm)" }))
          .mark(circle({ r: 3, fill: "Species", opacity: 0.8 })),
        chart(penguinSpecies, { axes: false })
          .flow(spread({ by: "Species", dir: "y", spacing: 6 }))
          .mark(
            spread({ dir: "x", spacing: 6, alignment: "middle" }, [
              circle({ r: 4, fill: "Species" }),
              text({ text: "Species", font: { size: 10 }, fill: "gray" }),
            ])
          ),
      ]),
      { legend: false }
    ),
};

// 3c. Short line segments as keys for a line chart. Each key is a line
// over two points, t = 0 and t = 1, at one height.
const industries = ["Construction", "Manufacturing", "Finance"];
const jobs = typed(
  unemployment.filter((d) => industries.includes(d.series)),
  { values: { date: Unit.time() } }
);
const seriesKeyRows = industries.flatMap((series) => [
  { series, t: 0, v: 0 },
  { series, t: 1, v: 0 },
]);

export const LegendLineKeys: StoryObj = {
  render: () =>
    show(
      spread({ dir: "x", spacing: 20, alignment: "start" }, [
        chart(jobs, { w: 360, h: 240 })
          .flow(group({ by: "series" }))
          .mark(
            line({ x: "date", y: "count", stroke: "series", strokeWidth: 2 })
          ),
        chart(seriesKeyRows, { axes: false })
          .flow(spread({ by: "series", dir: "y", spacing: 8 }))
          .mark(
            spread({ dir: "x", spacing: 6, alignment: "middle" }, [
              chart({ w: 18, h: 2, axes: false }).mark(
                line({ x: "t", y: "v", stroke: "series", strokeWidth: 2 })
              ),
              text({ text: "series", font: { size: 10 }, fill: "gray" }),
            ])
          ),
      ]),
      { legend: false }
    ),
};

// 3d. The legend as a small bar chart: one bar per species, as long as
// its total catch, sorted. Bar and name replace swatch and name.
const speciesTotals = ["Salmon", "Perch", "Catfish", "Trout", "Bass"]
  .map((s) => ({
    species: s,
    total: seafood
      .filter((d) => d.species === s)
      .reduce((a, d) => a + d.count, 0),
  }))
  .sort((a, b) => b.total - a.total);

export const LegendAsBars: StoryObj = {
  render: () =>
    show(
      spread({ dir: "x", spacing: 20, alignment: "start" }, [
        stackedBars(),
        chart(speciesTotals, { axes: false, w: 120 })
          .flow(spread({ by: "species", dir: "y", spacing: 3 }))
          .mark(
            spread({ dir: "x", spacing: 4, alignment: "middle" }, [
              rect({ w: "total", h: 10, fill: "species" }),
              text({ text: "species", font: { size: 10 }, fill: "gray" }),
            ])
          ),
      ]),
      { legend: false }
    ),
};

// ─── 4. Continuous color ─────────────────────────────────────────────────────

const blues = Color.gradient(["#deebf7", "#08306b"]);
// The gradient is stated on the root, the scope plot and key share.
const countBlues = { count: { color: blues } };
const heatmap = () =>
  chart(seafood)
    .flow(
      spread({ by: "lake", dir: "x", spacing: 2 }),
      spread({ by: "species", dir: "y", spacing: 2 })
    )
    .mark(rect({ w: 44, h: 28, fill: "count" }));

export const GradientToday: StoryObj = {
  render: () => show(layer({ scales: countBlues }, [heatmap()])),
};

// Sampled values over the data's extent (4 to 47), one per unit.
const counts = seafood.map((d) => d.count);
const lo = Math.min(...counts);
const hi = Math.max(...counts);
const samples = Array.from({ length: hi - lo + 1 }, (_, i) => ({
  count: lo + i,
}));

const strip = () =>
  chart(samples, { w: 160, axes: { x: { title: "count" }, y: false } })
    .flow(scatter({ x: "count" }))
    .mark(rect({ w: 4, h: 12, fill: "count" }));

export const GradientAsChart: StoryObj = {
  render: () =>
    show(
      layer({ scales: countBlues }, [
        spread({ dir: "x", spacing: 24, alignment: "start" }, [
          heatmap(),
          strip(),
        ]),
      ]),
      { legend: false }
    ),
};

// The data binned by 5, each bin's bar filled at its middle value. The
// middles (5 to 45) lie inside the data's extent (4 to 47): a middle past
// it, such as 47.5, would widen the shared color domain and recolor the
// heatmap.
const bins = Array.from({ length: 9 }, (_, i) => ({
  count: 5 + i * 5,
  n: counts.filter((c) => c >= 2.5 + i * 5 && c < 7.5 + i * 5).length,
}));

export const GradientWithHistogram: StoryObj = {
  render: () =>
    show(
      layer({ scales: countBlues }, [
        spread({ dir: "x", spacing: 24, alignment: "start" }, [
          heatmap(),
          spread({ dir: "y", spacing: 2, alignment: "start" }, [
            chart(bins, { w: 160, h: 50, axes: false })
              .flow(scatter({ x: "count" }))
              .mark(rect({ w: 16, h: "n", fill: "count" })),
            strip(),
          ]),
        ]),
      ]),
      { legend: false }
    ),
};

// ─── 5. Size ─────────────────────────────────────────────────────────────────
// No size is stated: the root fits one size scale for plot and key alike.

const bubbles = () =>
  chart(gapminderCountries, { w: 420, h: 300 })
    .flow(scatter({ by: "Country", x: "FertilityRate", y: "LifeExpectancy" }))
    .mark(circle({ area: "Population", fill: "Region", opacity: 0.7 }));

// The key's rows, by hand: three round values, each at a point.
const sizeValues = [1e8, 3e8, 1e9].map((p, i) => ({
  Population: p,
  label: p >= 1e9 ? `${p / 1e9}B` : `${p / 1e6}M`,
  i,
}));
const ring = () =>
  circle({ area: "Population", fill: "none", stroke: "gray", strokeWidth: 1 });

export const SizeLadder: StoryObj = {
  render: () =>
    show(
      spread({ dir: "x", spacing: 24, alignment: "start" }, [
        bubbles(),
        // Circles and values are two charts over the same rows: a circle
        // and its text in one layer trips BugAreaInLayerCollapsesScatter.
        spread({ dir: "y", spacing: 4 }, [
          chart(sizeValues, { axes: false, w: 110, h: 30 })
            .flow(scatter({ by: "Population", x: "i", y: 0 }))
            .mark(ring()),
          chart(sizeValues, { axes: false, w: 110, h: 12 })
            .flow(scatter({ by: "Population", x: "i", y: 0 }))
            .mark(text({ text: "label", font: { size: 10 }, fill: "gray" })),
        ]),
      ]),
      { legend: false }
    ),
};

// The nested key: the circles share their bottom point (`alignment:
// "start"` on the scatter's free y). They are bare marks at points, so
// they are drawn by the plot's size scale, stated on the root (1 billion
// = 40 px across) so the values below can be placed from it. The key sits
// below the plot: beside it, in a spread on x, it trips
// BugAreaKeyWidensPlotAxis.
// SKETCH: hand-placed. Each leader and value is set at its circle's top,
// 40 * sqrt(p / 1e9) px up from the shared bottom, computed by hand from
// the stated size: a `.label()` on the circle is hidden (it covers the
// larger circle), and a text in the circle's own cell refits the circle
// to the room.
const popSize = { Population: { domain: [0, 1e9], size: 40 } };
const nestedValues = [2e8, 5e8, 1e9].map((p) => ({
  Population: p,
  label: p >= 1e9 ? `${p / 1e9}B` : `${p / 1e6}M`,
  at: 0,
}));
// Pixels down from the top of the largest circle (40 px across) to the
// top of a circle of value p. In this layer, position y grows downward.
const topOf = (p: number) => 40 - 40 * Math.sqrt(p / 1e9);

export const SizeNested: StoryObj = {
  render: () =>
    show(
      layer({ scales: popSize }, [
        spread({ dir: "y", spacing: 16, alignment: "start" }, [
          bubbles(),
          layer([
            chart(nestedValues, { axes: false, w: 40 })
              .flow(scatter({ by: "Population", x: "at", alignment: "start" }))
              .mark(ring())
              .name("rings"),
            ...nestedValues.map((d) =>
              rect({ w: 30, h: 0.75, fill: "gray" }).name(`l${d.label}`)
            ),
            ...nestedValues.map((d) =>
              note(d.label, { fill: "gray" }).name(`t${d.label}`)
            ),
          ]).relate((n) => [
            Constraint.position({ y: 0, anchor: "start" }, [n.rings]),
            ...nestedValues.flatMap((d) => [
              Constraint.align({ x: ["middle", "start"] }, [
                n.rings,
                n[`l${d.label}`],
              ]),
              Constraint.position({ y: topOf(d.Population) }, [
                n[`l${d.label}`],
              ]),
              Constraint.distribute({ dir: "x", spacing: 3 }, [
                n[`l${d.label}`],
                n[`t${d.label}`],
              ]),
              Constraint.align({ y: "middle" }, [
                n[`l${d.label}`],
                n[`t${d.label}`],
              ]),
            ]),
          ]),
        ]),
      ]),
      { legend: false }
    ),
};

// ─── 6. Bivariate ────────────────────────────────────────────────────────────

const bivar = [
  ["#e8e8e8", "#ace4e4", "#5ac8c8"],
  ["#dfb0d6", "#a5add3", "#5698b9"],
  ["#be64ac", "#8c62aa", "#3b4994"],
];
const tertile = (xs: number[], x: number) =>
  x < quantileSorted(xs, 1 / 3)! ? 0 : x < quantileSorted(xs, 2 / 3)! ? 1 : 2;
const beakFull = penguins.filter(
  (d) => d["Beak Length (mm)"] !== null && d["Beak Depth (mm)"] !== null
);
const lens = beakFull.map((d) => d["Beak Length (mm)"]!).sort((a, b) => a - b);
const deps = beakFull.map((d) => d["Beak Depth (mm)"]!).sort((a, b) => a - b);
const beaksBivar = beakFull.map((d) => ({
  ...d,
  color:
    bivar[tertile(deps, d["Beak Depth (mm)"]!)][
      tertile(lens, d["Beak Length (mm)"]!)
    ],
}));
// The key's rows: one cell per pair of tertiles, deepest first so the
// top-down spread puts it on top.
const bivarCells = [2, 1, 0].flatMap((dy) =>
  [0, 1, 2].map((lx) => ({ lx, dy, color: bivar[dy][lx] }))
);

const bivarKey = () =>
  layer([
    chart(bivarCells, { axes: false })
      .flow(
        spread({ by: "lx", dir: "x", spacing: 1 }),
        spread({ by: "dy", dir: "y", spacing: 1 })
      )
      .mark(rect({ w: 22, h: 22, fill: "color" }))
      .name("grid"),
    note("longer beak →").name("xTitle"),
    note("deeper beak →", { rotate: -90 }).name("yTitle"),
  ]).relate(({ grid, xTitle, yTitle }) => [
    Constraint.distribute({ dir: "y", spacing: 4 }, [xTitle, grid]),
    Constraint.align({ x: "middle" }, [grid, xTitle]),
    Constraint.distribute({ dir: "x", spacing: 4 }, [yTitle, grid]),
    Constraint.align({ y: "middle" }, [grid, yTitle]),
  ]);

export const BivariateLegend: StoryObj = {
  render: () =>
    show(
      spread({ dir: "x", spacing: 24, alignment: "start" }, [
        chart(beaksBivar, { w: 320, h: 260 })
          .flow(scatter({ x: "Beak Length (mm)", y: "Beak Depth (mm)" }))
          .mark(circle({ r: 3.5, fill: "color" })),
        bivarKey(),
      ]),
      { legend: false }
    ),
};
// ─── 7. How to read a glyph ──────────────────────────────────────────────────

const stemData = seafood.map((d) => ({
  ...d,
  x: catchLocations[d.lake as keyof typeof catchLocations].x,
}));

/** The flower chart's glyph, as FlowerChart.stories.tsx draws it: a stem
 *  as tall as the lake's catch, and a fan of petals, one per species, each
 *  as wide as its share of the catch. `labeled` names each petal. */
const flower = (radius: number, labeled = false) => {
  const p = petal({ fill: "species" });
  return layer([
    rect({ w: 4, h: "count", fill: color.green[5] }).name("stem"),
    chart({ coord: Coord.polar(), axes: false })
      .flow(
        stack({
          by: "species",
          dir: "x",
          h: radius,
          size: field("count").normalize(),
        })
      )
      .mark(labeled ? p.label("species", { font: { size: 9 } }) : p)
      .name("head"),
  ]).relate(({ stem, head }) => [
    Constraint.align({ x: "middle", y: ["end", "middle"] }, [stem, head]),
  ]);
};

const meadow = () =>
  chart(stemData, { axes: false, w: 380, h: 340 })
    .flow(scatter({ by: "lake", x: "x" }))
    .mark(flower(30));

/** A dimension bracket: a line `h` long with a tick at each end. There is
 *  no bracket primitive; this is the one today's length legend builds
 *  internally (legends/elaborate.tsx, lengthEntryNode), in public API. */
const bracket = (h: "count") =>
  layer([
    rect({ w: 1, h, fill: "#666" }).name("bar"),
    rect({ w: 5, h: 1, fill: "#666" }).name("lo"),
    rect({ w: 5, h: 1, fill: "#666" }).name("hi"),
  ]).relate(({ bar, lo, hi }) => [
    Constraint.align({ x: "end" }, [bar, lo, hi]),
    Constraint.align({ y: "start" }, [bar, lo]),
    Constraint.align({ y: "end" }, [bar, hi]),
  ]);

const leader = {
  stroke: "#999",
  strokeWidth: 1,
  bow: 0,
  stretch: 0,
  padStart: 3,
  padEnd: 3,
};

// One exemplar, Lake B, drawn by the same `flower` at twice the radius,
// with notes on its parts. `stem` and `head` are names inside the glyph,
// reached from the key's own `.relate`.
const flowerKey = () =>
  chart(
    stemData.filter((d) => d.lake === "Lake B"),
    { axes: false, h: 300 }
  ).mark(
    layer([
      flower(60, true).name("glyph"),
      bracket("count").name("dim"),
      note("stem height = the lake's catch (137 fish)").name("nStem"),
      note("petal angle = the species' share of it").name("nPetal"),
      note("one flower = one lake", { font: { size: 12, weight: 600 } }).name(
        "title"
      ),
    ]).relate(({ stem, head, dim, nStem, nPetal, title }) => [
      // A dimension line beside the stem, as tall as the stem.
      Constraint.distribute({ dir: "x", spacing: 6 }, [stem, dim]),
      Constraint.align({ y: "start" }, [stem, dim]),
      Constraint.distribute({ dir: "x", spacing: 6 }, [dim, nStem]),
      Constraint.align({ y: "middle" }, [dim, nStem]),
      // The petal note to the right of the head, with a leader.
      Constraint.distribute({ dir: "x", spacing: 30 }, [head, nPetal]),
      Constraint.align({ y: "middle" }, [head, nPetal]),
      arrow(leader, [ref("nPetal"), ref("head")]),
      // The title above it all.
      Constraint.distribute({ dir: "y", spacing: 28 }, [head, title]),
      Constraint.align({ x: "start" }, [head, title]),
    ])
  );

export const HowToReadGlyph: StoryObj = {
  render: () =>
    show(
      spread({ dir: "x", spacing: 30, alignment: "start" }, [
        meadow(),
        flowerKey(),
      ]),
      { legend: false }
    ),
};

// ─── 8. How to read a box plot ───────────────────────────────────────────────

const fiveNumbers = (xs: (number | null)[]) => {
  const s = xs.filter((x): x is number => x !== null).sort((a, b) => a - b);
  return {
    lo: s[0],
    q1: quantileSorted(s, 0.25)!,
    median: quantileSorted(s, 0.5)!,
    q3: quantileSorted(s, 0.75)!,
    hi: s[s.length - 1],
  };
};
const box = field("Body Mass (g)").reduce(fiveNumbers, { unit: "g" });

/** The box plot's glyph, as BoxPlot.stories.tsx draws it. */
const boxGlyph = () =>
  layer([
    rect({ x: 11.5, w: 1, y: box.lo(), y2: box.hi(), fill: "gray" }).name(
      "whisker"
    ),
    rect({ w: 24, y: box.q1(), y2: box.q3(), fill: "Species" }).name("box"),
    rect({ w: 24, h: 1.5, y: box.median(), fill: "white" }).name("median"),
  ]);

// One exemplar, the Gentoo box, drawn by the same `boxGlyph` on its own
// y scale (so it is taller), each part named by a note on a leader. A
// leader is a thin rect: it starts at the part it names (the whisker sits
// 12.5 px into the box, so its leaders are 11.5 px longer) and the notes
// line up at its end.
const boxKey = () => {
  const tick = (w: number) => rect({ w, h: 0.75, fill: "#999" });
  return chart(
    penguins.filter((d) => d.Species === "Gentoo"),
    { axes: false, h: 320, scales: { g: { domain: "independent" } } }
  ).mark(
    layer([
      boxGlyph(),
      tick(41.5).name("tHi"),
      tick(30).name("tQ3"),
      tick(30).name("tMed"),
      tick(30).name("tQ1"),
      tick(41.5).name("tLo"),
      note("largest value").name("nHi"),
      note("75% of penguins weigh less").name("nQ3"),
      note("median").name("nMed"),
      note("25% of penguins weigh less").name("nQ1"),
      note("smallest value").name("nLo"),
    ]).relate((n) => [
      ...(
        [
          [n.whisker, "end", n.tHi, n.nHi],
          [n.box, "end", n.tQ3, n.nQ3],
          [n.median, "middle", n.tMed, n.nMed],
          [n.box, "start", n.tQ1, n.nQ1],
          [n.whisker, "start", n.tLo, n.nLo],
        ] as const
      ).flatMap(([part, edge, t, label]) => [
        Constraint.distribute({ dir: "x", spacing: 1 }, [part, t]),
        Constraint.distribute({ dir: "x", spacing: 4 }, [t, label]),
        Constraint.align({ y: [edge, "middle", "middle"] }, [part, t, label]),
      ]),
    ])
  );
};

export const HowToReadBoxplot: StoryObj = {
  render: () =>
    show(
      spread({ dir: "x", spacing: 40, alignment: "end" }, [
        chart(penguins, { h: 300 })
          .flow(spread({ by: "Species", dir: "x", spacing: 40 }))
          .mark(boxGlyph()),
        boxKey(),
      ]),
      { legend: false }
    ),
};

// ─── Library bugs found while writing the keys ──────────────────────────────

// FIXED: a circle sized by `area` inside a `layer` in a scatter cell fed its
// size (in √Population) into the scatter's x claim, so the three cells,
// at x = 0, 1, 2, landed within 0.01 px of each other. The layer is a
// glyph, and its parent read its box off its plan, in the layer's own σ;
// now it reads its claim (`planOf`), and the cells sit as the bare
// circles do.
export const BugAreaInLayerCollapsesScatter: StoryObj = {
  render: () =>
    show(
      chart(sizeValues, { axes: false, w: 110, h: 40 })
        .flow(scatter({ by: "Population", x: "i", y: 0 }))
        .mark(layer([ring()]))
    ),
};

// OPEN (a design question): a key of area-sized circles in a spread,
// beside a scatter plot, widens the plot's LifeExpectancy axis to 0..40000
// (about √1e9). Circles in a spread's slots are lengths of the space, not
// glyphs, so their heights are a length of y in √Population, and the outer
// spread's y joins that unit with the plot's. Whether every size in a unit
// another mark draws as a glyph is a glyph too is open.
export const BugAreaKeyWidensPlotAxis: StoryObj = {
  render: () =>
    show(
      spread({ dir: "x", spacing: 24 }, [
        bubbles(),
        chart(sizeValues, { axes: false })
          .flow(spread({ by: "Population", dir: "x", spacing: 10 }))
          .mark(ring()),
      ]),
      { legend: false }
    ),
};

// ─── 9. One guide per field, two arrangements ───────────────────────────────
// Each field's guide is one piece: a title and a small chart over the
// field's values. The same pieces are listed in a column beside the plot,
// or hung on one enlarged example of the plot's own mark.

// The meadow with no size of its own: the render's size is the root's, so
// the root fits the count scale, and a bracket outside the meadow (but in
// the same render) is drawn by the same scale. With `h: 340` on the
// meadow's chart, its scale is its own and the bracket gets another.
const meadowFree = () =>
  chart(stemData, { axes: false })
    .flow(scatter({ by: "lake", x: "x" }))
    .mark(flower(30));

const heading = () =>
  note("one flower = one lake", { font: { size: 12, weight: 600 } });

/** One petal in the flower's own shape, filled through the species scale.
 *  There is no petal outside a polar stack, so this is a polar stack of
 *  three parts, the outer two hidden: the petal spans a fifth of the turn,
 *  as an average petal does, and points left. */
const petalSwatch = () =>
  chart({ coord: Coord.polar(), axes: false })
    .flow(
      derive((rows: any[]) =>
        (
          [
            ["before", 2],
            ["petal", 1],
            ["after", 2],
          ] as const
        ).map(([part, share]) => ({ ...rows[0], part, share }))
      ),
      stack({ by: "part", dir: "x", h: 12, size: "share" })
    )
    .mark(
      petal({ fill: "species" }).hidden(
        (d: any) => (Array.isArray(d) ? d[0] : d).part !== "petal"
      )
    );

/** The species guide: a title over one row per species, a petal and its
 *  name. The hidden parts of a swatch still take room (a full disc), so
 *  rows, and petal and name, are pulled together by negative spacings. */
const speciesGuide = () =>
  spread({ dir: "y", spacing: 6, alignment: "start" }, [
    note("petal color = species"),
    chart(species, { axes: false })
      .flow(spread({ by: "species", dir: "y", spacing: -10 }))
      .mark(
        spread({ dir: "x", spacing: -7, alignment: "middle" }, [
          petalSwatch(),
          note("species"),
        ])
      ),
  ]);

/** The count guide, listed: a title over a bracket 50 fish long, drawn by
 *  the plot's own count scale. */
const countGuide = () =>
  spread({ dir: "y", spacing: 6, alignment: "start" }, [
    note("stem height = the lake's catch"),
    spread({ dir: "x", spacing: 6, alignment: "middle" }, [
      chart([{ count: 50 }], { axes: false }).mark(bracket("count")),
      note("50 fish"),
    ]),
  ]);

export const FlowerGuidesListed: StoryObj = {
  render: () =>
    show(
      spread({ dir: "x", spacing: 30, alignment: "end" }, [
        meadowFree(),
        spread({ dir: "y", spacing: 16, alignment: "start" }, [
          heading(),
          countGuide(),
          speciesGuide(),
        ]),
      ]),
      { legend: false, w: 580, h: 340 }
    ),
};

// The same two guides hung on one flower, Lake B, drawn by the same
// `flower` with twice the head. Its chart has no size, so its stem is
// drawn by the plot's count scale, as tall as Lake B's in the meadow. The
// count guide's bracket runs the length of the stem, and the species guide
// sits right of the head, joined to it by a leader.
const flowerExample = () =>
  chart(
    stemData.filter((d) => d.lake === "Lake B"),
    { axes: false }
  ).mark(
    layer([
      flower(60).name("glyph"),
      bracket("count").name("dim"),
      spread({ dir: "y", spacing: 3, alignment: "start" }, [
        note("stem height = the lake's catch"),
        note("137 fish"),
      ]).name("nStem"),
      speciesGuide().name("guide"),
      heading().name("title"),
    ]).relate(({ stem, head, dim, nStem, guide, title }) => [
      Constraint.distribute({ dir: "x", spacing: 6 }, [stem, dim]),
      Constraint.align({ y: "start" }, [stem, dim]),
      Constraint.distribute({ dir: "x", spacing: 6 }, [dim, nStem]),
      Constraint.align({ y: "middle" }, [dim, nStem]),
      Constraint.distribute({ dir: "x", spacing: 40 }, [head, guide]),
      Constraint.align({ y: "middle" }, [head, guide]),
      arrow(leader, [ref("guide"), ref("head")]),
      Constraint.distribute({ dir: "y", spacing: 28 }, [head, title]),
      Constraint.align({ x: "start" }, [head, title]),
    ])
  );

export const FlowerGuidesOnExample: StoryObj = {
  render: () =>
    show(
      spread({ dir: "x", spacing: 30, alignment: "start" }, [
        meadowFree(),
        flowerExample(),
      ]),
      { legend: false, w: 720, h: 340 }
    ),
};

// The bubble chart's two guides. Regions listed by hand, in name order.
const regions = [
  "America",
  "East Asia & Pacific",
  "Europe & Central Asia",
  "Middle East & North Africa",
  "South Asia",
  "Sub-Saharan Africa",
].map((r) => ({ Region: r }));

const regionGuide = () =>
  spread({ dir: "y", spacing: 6, alignment: "start" }, [
    note("color = region"),
    chart(regions, { axes: false })
      .flow(spread({ by: "Region", dir: "y", spacing: 4 }))
      .mark(
        spread({ dir: "x", spacing: 6, alignment: "middle" }, [
          circle({ r: 4, fill: "Region", opacity: 0.7 }),
          note("Region"),
        ])
      ),
  ]);

/** The size guide, as SizeLadder draws it, under a title. */
const populationGuide = () =>
  spread({ dir: "y", spacing: 6, alignment: "start" }, [
    note("area = population"),
    spread({ dir: "y", spacing: 4 }, [
      chart(sizeValues, { axes: false, w: 110, h: 30 })
        .flow(scatter({ by: "Population", x: "i", y: 0 }))
        .mark(ring()),
      chart(sizeValues, { axes: false, w: 110, h: 12 })
        .flow(scatter({ by: "Population", x: "i", y: 0 }))
        .mark(note("label")),
    ]),
  ]);

export const BubbleGuidesListed: StoryObj = {
  render: () =>
    show(
      spread({ dir: "x", spacing: 24, alignment: "end" }, [
        bubbles(),
        spread({ dir: "y", spacing: 16, alignment: "start" }, [
          regionGuide(),
          populationGuide(),
        ]),
      ]),
      { legend: false }
    ),
};

/** A horizontal dimension bracket, `w` px long, ticks hanging up. */
const hBracket = (w: number) =>
  layer([
    rect({ w, h: 1, fill: "#666" }).name("bar"),
    rect({ w: 1, h: 5, fill: "#666" }).name("lo"),
    rect({ w: 1, h: 5, fill: "#666" }).name("hi"),
  ]).relate(({ bar, lo, hi }) => [
    Constraint.align({ y: "start" }, [bar, lo, hi]),
    Constraint.align({ x: "start" }, [bar, lo]),
    Constraint.align({ x: "end" }, [bar, hi]),
  ]);

// The same two guides hung on one enlarged bubble, China, filled through
// the plot's region scale (its size is not the plot's). The leader runs
// from inside the bubble to China's own row, East Asia & Pacific.
// SKETCH: hand-placed. A row of the guide cannot be named from outside its
// chart, so the guide is set by hand so that the East Asia row (70 px above
// the guide's bottom) is level with the bubble's middle, and the leader
// starts at a zero-size `tip` left of the guide at that height.
const R = 44;
const EAST_ASIA_ROW = 70;
const bubbleExample = () =>
  chart(
    gapminderCountries.filter((d) => d.Country === "China"),
    { axes: false }
  ).mark(
    layer([
      circle({ r: R, fill: "Region", opacity: 0.7 }).name("bubble"),
      hBracket(2 * R).name("dim"),
      spread({ dir: "y", spacing: 3, alignment: "middle" }, [
        note("area = population"),
        note("1.27B people"),
      ]).name("nDim"),
      note("China", { font: { size: 12, weight: 600 } }).name("title"),
      regionGuide().name("guide"),
      blank({ w: 1, h: EAST_ASIA_ROW }).name("spacer"),
      blank({ w: 0, h: 0 }).name("tip"),
    ]).relate(({ bubble, dim, nDim, guide, title, spacer, tip }) => [
      Constraint.distribute({ dir: "y", spacing: 6 }, [dim, bubble]),
      Constraint.align({ x: "middle" }, [bubble, dim]),
      Constraint.distribute({ dir: "y", spacing: 4 }, [nDim, dim]),
      Constraint.align({ x: "middle" }, [dim, nDim]),
      Constraint.distribute({ dir: "x", spacing: 40 }, [bubble, guide]),
      Constraint.align({ y: "start" }, [spacer, guide]),
      Constraint.align({ y: ["end", "middle"] }, [spacer, bubble]),
      Constraint.align({ y: "middle" }, [bubble, tip]),
      Constraint.distribute({ dir: "x", spacing: 0 }, [tip, guide]),
      arrow({ ...leader, padEnd: -R / 2 }, [ref("tip"), ref("bubble")]),
      Constraint.distribute({ dir: "y", spacing: 16 }, [bubble, title]),
      Constraint.align({ x: "middle" }, [bubble, title]),
    ])
  );

export const BubbleGuidesOnExample: StoryObj = {
  render: () =>
    show(
      spread({ dir: "x", spacing: 30, alignment: "end" }, [
        bubbles(),
        bubbleExample(),
      ]),
      { legend: false }
    ),
};
