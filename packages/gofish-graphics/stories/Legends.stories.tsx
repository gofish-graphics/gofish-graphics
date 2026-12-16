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
} from "../src/lib";
import { seafood } from "../src/data/catch";
import { penguins } from "../src/data/penguins";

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
      ),
      handPlaced
    ),
};

/** A length legend written by hand: a chart of round values of the count
 *  scale, each a bar drawn through the plot's own scale, beside the plot.
 *  The guide stands on the bottom of the plot's box, which holds its axis,
 *  not on the plot's zero. */
export const HandWrittenLength: StoryObj = {
  render: () =>
    show(
      spread({ dir: "x", spacing: 24, alignment: "start" }, [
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
