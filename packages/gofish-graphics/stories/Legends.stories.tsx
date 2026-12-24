// Legends (#1322): a field's legend is stated under its `scales` entry,
// the chart's `legend` places the block, and a legend can be written by
// hand as a chart of `domain(field)` or placed as `legend(field)`.
import type { Meta, StoryObj } from "@storybook/html";
import { initializeContainer } from "./helper";
import {
  chart,
  spread,
  stack,
  scatter,
  rect,
  circle,
  text,
  layer,
  domain,
  legend,
  Legend,
  Constraint,
  Color,
  partition,
  field,
  Binning,
  derive,
  petal,
  Coord,
  Placement,
  datum,
  group,
  Tone,
  TextStyle,
} from "../src/lib";
import { seafood, catchLocations } from "../src/data/catch";
import { penguins } from "../src/data/penguins";
import { gapminderCountries } from "../src/data/gapminderCountries";
import { color } from "../src/color";
import { quantileSorted } from "d3-array";

const meta: Meta = {
  title: "Legends",
};
export default meta;

const show = async (
  node: { render: (c: HTMLElement, o?: object) => unknown },
  options: object = {}
) => {
  const container = initializeContainer();
  await node.render(container, options);
  return container;
};

// The render root owns every scale, so the default block of a figure that
// places its legend by hand is turned off where it is rendered.
// TODO(#1322): a nested chart's `legend: false` does not reach the root's
// block.
const handPlaced = { legend: false };

/** Stacked bars of the catch per lake, colored by species. */
const bars = (options: Record<string, unknown> = {}) =>
  chart(seafood, { w: 320, h: 220, ...options })
    .flow(spread({ by: "lake", dir: "x" }), stack({ by: "species", dir: "y" }))
    .mark(rect({ h: "count", fill: "species" }));

/** The default: swatches right of the plot, top-aligned. */
export const Default: StoryObj = {
  render: () => show(bars()),
};

/** One field's legend turned off; the marks keep their colors. */
export const FieldLegendOff: StoryObj = {
  render: () => show(bars({ scales: { species: { legend: false } } })),
};

/** Swatches laid out in a row, titled, in a block above the plot. */
export const SwatchesOnTop: StoryObj = {
  render: () =>
    show(
      bars({
        legend: { side: "top" },
        scales: {
          species: {
            legend: Legend.swatches({ dir: "x", title: "Species" }),
          },
        },
      })
    ),
};

/** A legend written by hand: a chart of the species scale's values, one
 *  circle and label each, placed beside the plot with spread. */
const handLegend = () =>
  chart(domain("species"))
    .flow(spread({ dir: "y", spacing: 6, alignment: "start" }))
    .mark(
      spread({ dir: "x", spacing: 6, alignment: "middle" }, [
        circle({ r: 5, fill: "species" }),
        text({ text: "species", fill: "#555" }),
      ])
    );

export const HandWrittenBeside: StoryObj = {
  render: () =>
    show(
      spread({ dir: "x", spacing: 24, alignment: "start" }, [
        bars(),
        handLegend(),
      ]),
      handPlaced
    ),
};

/** The same legend placed before the plot: its rows are read off the
 *  scale and add nothing to it, so the plot keeps its colors. */
export const HandWrittenFirst: StoryObj = {
  render: () =>
    show(
      spread({ dir: "x", spacing: 24, alignment: "start" }, [
        handLegend(),
        bars(),
      ]),
      handPlaced
    ),
};

/** A gradient's ramp, and beside the plot a strip of 24 samples of the
 *  same scale drawn by hand. */
export const RampAndSamples: StoryObj = {
  render: () =>
    show(
      spread({ dir: "y", spacing: 16, alignment: "start" }, [
        chart(penguins, { w: 300, h: 220 })
          .flow(scatter({ x: "Flipper Length (mm)", y: "Body Mass (g)" }))
          .mark(circle({ r: 3, fill: "Body Mass (g)" })),
        chart(domain("Body Mass (g)").sample(24))
          .flow(spread({ dir: "x", spacing: 0 }))
          .mark(rect({ w: 12, h: 12, fill: "Body Mass (g)" })),
      ])
    ),
};

/** `legend("species")` placed by hand with `.relate`: left of the plot,
 *  aligned with its top. */
export const PlacedByRelate: StoryObj = {
  render: () =>
    show(
      layer([bars().name("plot"), legend("species").name("key")]).relate(
        ({ plot, key }: any) => [
          Constraint.distribute({ dir: "x", spacing: 24 }, [key, plot]),
          Constraint.align({ y: "start" }, [key, plot]),
        ]
      )
    ),
};

/** A length legend written by hand: a chart of round values of the count
 *  scale, each a bar drawn through the plot's own scale, beside the plot,
 *  its zero level with the plot's (`alignment: "baseline"`). */
export const HandWrittenLength: StoryObj = {
  render: () =>
    show(
      spread({ dir: "x", spacing: 24, alignment: "baseline" }, [
        bars(),
        chart(domain("count").ticks(3), { axes: false })
          .flow(
            derive((rows) => rows.filter((d) => (d.count as number) > 0)),
            spread({ dir: "x", spacing: 10, alignment: "start" })
          )
          .mark(
            spread({ dir: "x", spacing: 4, alignment: "end" }, [
              rect({ w: 8, h: "count", fill: "#bbb" }),
              text({ text: "count", fill: "#555" }),
            ])
          ),
      ]),
      handPlaced
    ),
};

/** A bubble chart of the countries, each circle's area its population. */
const bubbles = () =>
  chart(gapminderCountries, { w: 420, h: 300 })
    .flow(scatter({ by: "Country", x: "FertilityRate", y: "LifeExpectancy" }))
    .mark(circle({ area: "Population", fill: "Region", opacity: 0.7 }));

/** The rows of a size legend: round values of the population scale, one
 *  above another. */
const populationRows = () =>
  chart(domain("Population").ticks(3), { axes: false }).flow(
    derive((rows) => rows.filter((d) => d.Population > 0)),
    spread({ dir: "y", spacing: 8 })
  );

/** A size legend written by hand beside a bubble chart: a chart of round
 *  values of the population scale, each a circle drawn at the plot's own
 *  size for that value, labeled with its value on its right. */
export const SizeLegend: StoryObj = {
  render: () =>
    show(
      spread({ dir: "x", spacing: 24, alignment: "start" }, [
        bubbles(),
        populationRows().mark(
          circle({
            area: "Population",
            fill: "none",
            stroke: "#555",
            strokeWidth: 1,
          }).label((d: any) => compact.format(d[0].Population), {
            placement: "outset-right",
            color: "#555",
          })
        ),
      ]),
      handPlaced
    ),
};

/**
 * A nested size legend, as printed maps of proportional symbols draw it:
 * circles of round values of the population scale that share one center and
 * one bottom, each labeled inside its top. The largest country is drawn 70
 * px across, stated on the layer around the plot and the legend, so every
 * circle sized by `Population` in it is drawn by one size scale.
 */
export const NestedCircles: StoryObj = {
  render: () =>
    show(
      layer({ scales: { Population: { size: 70 } } }, [
        spread({ dir: "x", spacing: 24, alignment: "start" }, [
          bubbles(),
          chart(domain("Population").ticks(3), { axes: false })
            .flow(
              derive((rows) => rows.filter((d) => d.Population > 0)),
              group({ alignment: { x: "middle", y: "start" } })
            )
            .mark(
              circle({
                area: "Population",
                fill: "none",
                stroke: "#555",
                strokeWidth: 1,
              }).label((d) => compact.format(d[0].Population), {
                placement: "inset-top",
                color: "#555",
                font: { size: 10 },
              })
            ),
        ]),
      ]),
      handPlaced
    ),
};

const compact = new Intl.NumberFormat("en-US", { notation: "compact" });

const blues = Color.gradient(["#deebf7", "#08306b"]);

// The catch, its count of fish named `fish`, so it is not read in the
// unit of a count of rows (a histogram's bars), which is named `count`.
const catches = seafood.map(({ count, ...d }) => ({ ...d, fish: count }));

/** A heatmap of the catch, each cell filled by its count. */
const heatmap = (options: Record<string, unknown> = {}) =>
  chart(catches, options)
    .flow(
      spread({ by: "lake", dir: "x", spacing: 2 }),
      spread({ by: "species", dir: "y", spacing: 2 })
    )
    .mark(rect({ w: 44, h: 28, fill: "fish" }));

/** The gradient's ramp, laid along x, in a block above the plot. */
export const RampOnTop: StoryObj = {
  render: () =>
    show(
      heatmap({
        legend: { side: "top" },
        scales: { fish: { color: blues, legend: Legend.ramp({ dir: "x" }) } },
      })
    ),
};

/** The gradient's ramp written by hand, with a histogram of the plot's
 *  counts above it: the two charts are spread along y, so they share one
 *  map along x, and the strip of samples of the color scale lies under
 *  the bins of the values it colors. */
export const RampWithHistogram: StoryObj = {
  render: () =>
    show(
      layer({ scales: { fish: { color: blues } } }, [
        spread({ dir: "x", spacing: 24, alignment: "start" }, [
          heatmap(),
          spread({ dir: "y", spacing: 2, alignment: "start" }, [
            chart(catches, { w: 160, h: 50, axes: false })
              .flow(
                partition({ by: field("fish").bin(Binning.step(5)), dir: "x" })
              )
              .mark(
                rect({ h: field("fish").count(), fill: "#bbb", inset: 0.5 })
              ),
            chart(domain("fish").sample(40), {
              w: 160,
              axes: { x: { title: "fish" }, y: false },
            })
              .flow(scatter({ x: "fish" }))
              .mark(rect({ w: 5, h: 12, fill: "fish" })),
          ]),
        ]),
      ]),
      handPlaced
    ),
};

// ─── Guides hung on an example of the mark ───────────────────────────────────

// The catch at each lake, placed along x by the lake's location.
const catchByLake = seafood.map((d) => ({
  ...d,
  x: catchLocations[d.lake].x,
}));

/** A fan of petals, one per species, each as wide as its share of the
 *  catch. */
const petals = (radius: number, rows?: typeof catchByLake) => {
  const options = { coord: Coord.polar(), axes: false };
  return (rows === undefined ? chart(options) : chart(rows, options))
    .flow(
      stack({
        by: "species",
        dir: "x",
        h: radius,
        size: field("count").normalize(),
      })
    )
    .mark(petal({ fill: "species" }));
};

/** A stem as tall as the lake's catch. */
const stem = () => rect({ w: 4, h: "count", fill: color.green[5] });

/** The flower glyph: the petals at the top of the stem. */
const flower = (radius: number) =>
  layer([stem().name("stem"), petals(radius).name("head")]).relate(
    ({ stem, head }: any) => [
      Constraint.align({ x: "middle", y: ["end", "middle"] }, [stem, head]),
    ]
  );

/** The flower chart with its two guides hung on Lake F's flower, drawn at
 *  the plot's size and on its baseline: a bracket along its stem, under the
 *  species' swatches. */
export const FlowerOnExample: StoryObj = {
  render: () =>
    show(
      chart(catchByLake, {
        w: 380,
        h: 340,
        axes: false,
        scales: {
          count: {
            legend: Legend.bracket({ title: "stem height = the lake's catch" }),
          },
          species: { legend: Legend.swatches({ dir: "x", title: "petal color = species" }) },
        },
        legend: {
          title: "one flower = one lake",
          align: "end",
          example: { where: { lake: "Lake F" } },
        },
      })
        .flow(scatter({ by: "lake", x: "x" }))
        .mark(flower(30))
    ),
};

const lakeF = catchByLake.filter((d) => d.lake === "Lake F");

/** Lake F's stem, with a bracket as long as it and the catch it shows. */
const stemKey = () =>
  chart(lakeF, { axes: false }).mark(
    layer([
      stem().name("stem"),
      rect({ w: 1, h: "count", fill: Tone("muted") }).name("line"),
      rect({ w: 6, h: 1, fill: Tone("muted") }).name("top"),
      rect({ w: 6, h: 1, fill: Tone("muted") }).name("bottom"),
      spread({ dir: "y", spacing: 3, alignment: "start" }, [
        text({
          text: "stem height = the lake's catch",
          font: TextStyle("fieldTitle"),
        }),
        text({
          text: field("count").sum(),
          font: TextStyle("caption"),
          fill: Tone("muted"),
        }),
      ]).name("label"),
    ]).relate(({ stem, line, top, bottom, label }: any) => [
      Constraint.distribute({ dir: "x", spacing: 6 }, [stem, line, label]),
      Constraint.align({ x: "start" }, [line, top, bottom]),
      Constraint.align({ y: "start" }, [stem, line, bottom]),
      Constraint.align({ y: "end" }, [line, top]),
      Constraint.align({ y: "middle" }, [line, label]),
    ])
  );

/** The flower chart with a legend written by hand in two parts, both drawn
 *  from Lake F's catch at the plot's scales: the flower alone over the colors
 *  of its petals, and the stem alone with its height. */
export const FlowerInTwoParts: StoryObj = {
  render: () =>
    show(
      spread({ dir: "x", spacing: 24, alignment: "end" }, [
        chart(catchByLake, { w: 380, h: 340, axes: false })
          .flow(scatter({ by: "lake", x: "x" }))
          .mark(flower(30)),
        spread({ dir: "y", spacing: 20, alignment: "start" }, [
          text({ text: "one flower = one lake", font: TextStyle("legendTitle") }),
          spread({ dir: "y", spacing: 8, alignment: "start" }, [
            petals(30, lakeF),
            legend(
              "species",
              Legend.swatches({ dir: "x", title: "petal color = species" })
            ),
          ]),
          stemKey(),
        ]),
      ]),
      handPlaced
    ),
};

/** A bubble chart with its region guide hung on China's bubble, at
 *  the plot's size. */
export const BubbleOnExample: StoryObj = {
  render: () =>
    show(
      chart(gapminderCountries, {
        w: 420,
        h: 300,
        scales: {
          Population: {
            legend: Legend.bracket({ title: "area = population" }),
          },
          Region: { legend: Legend.swatches({ title: "color = region" }) },
        },
        legend: { example: { where: { Country: "China" } } },
      })
        .flow(
          scatter({ by: "Country", x: "FertilityRate", y: "LifeExpectancy" })
        )
        .mark(circle({ area: "Population", fill: "Region", opacity: 0.7 }))
    ),
};

/** Stacked bars with the guides hung on the first bar the chart draws. */
export const BarsOnExample: StoryObj = {
  render: () => show(bars({ legend: { example: true } })),
};

/** The same, the block left of the plot. */
export const BarsOnExampleLeft: StoryObj = {
  render: () => show(bars({ legend: { side: "left", example: true } })),
};

// ─── Two legends the members do not draw ─────────────────────────────────────

// Each penguin's thirds of beak depth and beak length, as one value: "0 2"
// is the shallowest third and the longest.
const beaks = penguins.filter(
  (d) => d["Beak Length (mm)"] !== null && d["Beak Depth (mm)"] !== null
);
const third = (column: "Beak Length (mm)" | "Beak Depth (mm)") => {
  const xs = beaks.map((d) => d[column]!).sort((a, b) => a - b);
  const cuts = [1 / 3, 2 / 3].map((q) => quantileSorted(xs, q)!);
  return (x: number) => cuts.filter((c) => x >= c).length;
};
const depthThird = third("Beak Depth (mm)");
const lengthThird = third("Beak Length (mm)");
const beakThirds = beaks.map((d) => ({
  ...d,
  thirds: `${depthThird(d["Beak Depth (mm)"]!)} ${lengthThird(d["Beak Length (mm)"]!)}`,
}));

const bivariate = Color.palette({
  "0 0": "#e8e8e8",
  "0 1": "#ace4e4",
  "0 2": "#5ac8c8",
  "1 0": "#dfb0d6",
  "1 1": "#a5add3",
  "1 2": "#5698b9",
  "2 0": "#be64ac",
  "2 1": "#8c62aa",
  "2 2": "#3b4994",
});

/** An annotation's text. */
const note = (s: string, options: object = {}) =>
  text({ text: s, font: { size: 10 }, fill: "#444", ...options });

/** A color of two fields at once, and its legend: the values of the one
 *  color scale, split back into their two parts and laid out as a grid. */
export const Bivariate: StoryObj = {
  render: () =>
    show(
      layer({ scales: { thirds: { color: bivariate } } }, [
        spread({ dir: "x", spacing: 24, alignment: "end" }, [
          chart(beakThirds, { w: 320, h: 260 })
            .flow(scatter({ x: "Beak Length (mm)", y: "Beak Depth (mm)" }))
            .mark(circle({ r: 3.5, fill: "thirds" })),
          layer([
            chart(domain("thirds"), { axes: false })
              .flow(
                derive((rows) =>
                  rows
                    .map((d) => {
                      const [depth, length] = String(d.thirds).split(" ");
                      return { ...d, depth, length };
                    })
                    // Deepest first, so it is on top.
                    .sort(
                      (a, b) => +b.depth - +a.depth || +a.length - +b.length
                    )
                ),
                spread({ by: "length", dir: "x", spacing: 1 }),
                spread({ by: "depth", dir: "y", spacing: 1 })
              )
              .mark(rect({ w: 22, h: 22, fill: "thirds" }))
              .name("grid"),
            note("longer beak →").name("xTitle"),
            note("deeper beak →", { rotate: -90 }).name("yTitle"),
          ]).relate(({ grid, xTitle, yTitle }: any) => [
            Constraint.distribute({ dir: "y", spacing: 4 }, [xTitle, grid]),
            Constraint.align({ x: "middle" }, [grid, xTitle]),
            Constraint.distribute({ dir: "x", spacing: 4 }, [yTitle, grid]),
            Constraint.align({ y: "middle" }, [grid, yTitle]),
          ]),
        ]),
      ]),
      handPlaced
    ),
};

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
const mass = field("Body Mass (g)").reduce(fiveNumbers, { unit: "g" });

/** The box plot's glyph, as the BoxPlot story draws it. */
const boxGlyph = () =>
  layer([
    rect({ x: 11.5, w: 1, y: mass.lo(), y2: mass.hi(), fill: "gray" }).name(
      "whisker"
    ),
    rect({ w: 24, y: mass.q1(), y2: mass.q3(), fill: "Species" }).name("box"),
    rect({ w: 24, h: 1.5, y: mass.median(), fill: "white" }).name("median"),
  ]);

/** A thin line from a part to its note. */
const tick = (w: number) => rect({ w, h: 0.75, fill: "#999" });

/** How to read a box plot: the Gentoo box drawn again by the same glyph,
 *  taller, on a scale of its own, with a note on each of its parts. An
 *  `example` hangs a guide on a field; a note on a part of a mark that
 *  shows a statistic is written by hand. */
export const HowToReadBoxPlot: StoryObj = {
  render: () =>
    show(
      spread({ dir: "x", spacing: 40, alignment: "end" }, [
        chart(penguins, { h: 300 })
          .flow(spread({ by: "Species", dir: "x", spacing: 40 }))
          .mark(boxGlyph()),
        chart(
          penguins.filter((d) => d.Species === "Gentoo"),
          { axes: false, h: 320, scales: { g: { domain: "independent" } } }
        ).mark(
          layer([
            boxGlyph(),
            // The whisker sits 12.5 px into the box, so its lines are longer.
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
          ]).relate((n: any) =>
            (
              [
                [n.whisker, "end", n.tHi, n.nHi],
                [n.box, "end", n.tQ3, n.nQ3],
                [n.median, "middle", n.tMed, n.nMed],
                [n.box, "start", n.tQ1, n.nQ1],
                [n.whisker, "start", n.tLo, n.nLo],
              ] as const
            ).flatMap(([part, edge, line, label]) => [
              Constraint.distribute({ dir: "x", spacing: 1 }, [part, line]),
              Constraint.distribute({ dir: "x", spacing: 4 }, [line, label]),
              Constraint.align({ y: [edge, "middle", "middle"] }, [
                part,
                line,
                label,
              ]),
            ])
          )
        ),
      ]),
      handPlaced
    ),
};
