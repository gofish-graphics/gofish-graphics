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
          .flow(
            scatter({ x: "Flipper Length (mm)", y: "Body Mass (g)" })
          )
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
      layer([
        bars().name("plot"),
        legend("species").name("key"),
      ]).relate(({ plot, key }: any) => [
        Constraint.distribute({ dir: "x", spacing: 24 }, [key, plot]),
        Constraint.align({ y: "start" }, [key, plot]),
      ]),
      handPlaced
    ),
};
