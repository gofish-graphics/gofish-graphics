import type { Meta, StoryObj } from "@storybook/html";
import { initializeContainer } from "../helper";
import {
  chart,
  blank,
  field,
  join,
  stack,
  Coord,
  spread,
  scatter,
  rect,
  circle,
  Color,
} from "../../src/lib";

const meta: Meta = {
  title: "Forward Syntax/Scale Scopes",
};
export default meta;

// Rain in mm by quarter at three stations. Station C is about ten times
// drier than A and B.
const rain = [
  { station: "A", quarter: "Q1", rain: 80, temp: 4 },
  { station: "A", quarter: "Q2", rain: 62, temp: 12 },
  { station: "A", quarter: "Q3", rain: 40, temp: 21 },
  { station: "A", quarter: "Q4", rain: 95, temp: 9 },
  { station: "B", quarter: "Q1", rain: 70, temp: 2 },
  { station: "B", quarter: "Q2", rain: 88, temp: 10 },
  { station: "B", quarter: "Q3", rain: 52, temp: 18 },
  { station: "B", quarter: "Q4", rain: 66, temp: 7 },
  { station: "C", quarter: "Q1", rain: 6, temp: 14 },
  { station: "C", quarter: "Q2", rain: 4, temp: 22 },
  { station: "C", quarter: "Q3", rain: 2, temp: 29 },
  { station: "C", quarter: "Q4", rain: 8, temp: 17 },
];
const at = (station: string) => rain.filter((d) => d.station === station);

// Shared, the default: every panel's rain is one unit, so one domain, and
// C's bars are barely visible.
export const BarPanelsShared: StoryObj = {
  render: () => {
    const container = initializeContainer();
    chart(rain, { w: 520, h: 160 })
      .flow(spread({ by: "station", dir: "x", spacing: 40 }))
      .mark(
        chart()
          .flow(spread({ by: "quarter", dir: "x" }))
          .mark(rect({ h: "rain" }))
      )
      .render(container);
    return container;
  },
};

// Each panel owns its rain scale: its own domain, fitted to its room, with
// its own y axis.
export const BarPanelsIndependent: StoryObj = {
  tags: ["gallery"],
  parameters: {
    gallery: {
      title: "Small Multiples with Independent Scales",
      description:
        "Quarterly rain at three stations, one bar chart per station, each on its own y scale so the dry station's pattern is as easy to read as the wet ones'.",
    },
  },
  render: () => {
    const container = initializeContainer();
    chart(rain, { w: 520, h: 160 })
      .flow(spread({ by: "station", dir: "x", spacing: 40 }))
      .mark(
        chart({ scales: { rain: { domain: "independent" } } })
          .flow(spread({ by: "quarter", dir: "x" }))
          .mark(rect({ h: "rain" }))
      )
      .render(container);
    return container;
  },
};

// Two runs of one reading over the same minutes, and a zoom on a few
// minutes of the second run. The two runs share their time scale, so they
// compare; the zoom owns its own.
const reading = (
  panel: string,
  phase: number,
  t0: number,
  t1: number,
  step: number
) => {
  const out: { panel: string; t: number; v: number }[] = [];
  for (let t = t0; t <= t1 + 1e-9; t += step)
    out.push({
      panel,
      t: Math.round(t * 100) / 100,
      v: 50 + 30 * Math.sin(t / 6 + phase) + 8 * Math.sin(t * 1.7),
    });
  return out;
};
const runs = [
  ...reading("first run", 0, 0, 60, 1.5),
  ...reading("zoom", 0.6, 20, 28, 0.25),
  ...reading("second run", 0.6, 0, 60, 1.5),
];

export const ZoomedInset: StoryObj = {
  render: () => {
    const container = initializeContainer();
    chart(runs, { w: 640, h: 140 })
      .flow(spread({ by: "panel", dir: "x", spacing: 40 }))
      .mark((d: typeof runs) =>
        chart(d, d[0].panel === "zoom" ? { scales: { t: { domain: "independent" } } } : {})
          .flow(scatter({ x: "t", y: "v", axes: { x: true } }))
          .mark(
            circle({
              r: 2.5,
              fill: d[0].panel === "zoom" ? "#e45756" : "#4c78a8",
            })
          )
      )
      .render(container);
    return container;
  },
};

// Two units, one owned and one shared: each station's panel owns its rain
// (y) and shares its temperature (x) with the other panels.
export const OwnedAndSharedUnits: StoryObj = {
  render: () => {
    const container = initializeContainer();
    chart(rain, { w: 720, h: 160 })
      .flow(spread({ by: "station", dir: "x", spacing: 40 }))
      .mark(
        chart({ scales: { rain: { domain: "independent" } } })
          .flow(
            scatter({ by: "quarter", x: "temp", y: "rain", axes: { x: true } })
          )
          .mark(circle({ r: 4, fill: "#54a24b" }))
      )
      .render(container);
    return container;
  },
};

// #1422: three charts each state the same gradient, and the dry station is
// drawn first. They share one color extent, 2 to 95, whatever their order,
// and the legend shows it.
const blues = Color.gradient(["#deebf7", "#08519c"]);
const gradientPanel = (s: string) =>
  chart(at(s), { w: 120, h: 140, scales: { continuous: { color: blues } } })
    .flow(spread({ by: "quarter", dir: "x", spacing: 2 }))
    .mark(rect({ h: "rain", fill: "rain" }));

export const GradientRestated: StoryObj = {
  render: () => {
    const container = initializeContainer();
    spread({ dir: "x", spacing: 40 }, [
      gradientPanel("C"),
      gradientPanel("A"),
      gradientPanel("B"),
    ]).render(container, { axes: true });
    return container;
  },
};

// The same charts in the other order draw the same colors.
export const GradientRestatedReordered: StoryObj = {
  render: () => {
    const container = initializeContainer();
    spread({ dir: "x", spacing: 40 }, [
      gradientPanel("A"),
      gradientPanel("B"),
      gradientPanel("C"),
    ]).render(container, { axes: true });
    return container;
  },
};

// Each station's strip owns its temperature, which only its color shows:
// each strip runs over its own extent, from pale to dark.
export const IndependentColorExtent: StoryObj = {
  render: () => {
    const container = initializeContainer();
    chart(rain, { scales: { continuous: { color: blues } } })
      .flow(spread({ by: "station", dir: "y", spacing: 12 }))
      .mark(
        chart({ scales: { temp: { domain: "independent" } } })
          .flow(spread({ by: "quarter", dir: "x", spacing: 2 }))
          .mark(rect({ w: 32, h: 32, fill: "temp" }))
      )
      .render(container);
    return container;
  },
};

// Where each station is on a map, in kilometers. Two blank marks at the
// map's corners keep the axes at its extent.
const stations = [
  { station: "A", east: 20, north: 70 },
  { station: "B", east: 55, north: 30 },
  { station: "C", east: 90, north: 60 },
];
const mapExtent = chart([
  { east: 0, north: 0 },
  { east: 110, north: 100 },
])
  .flow(scatter({ x: "east", y: "north" }))
  .mark(blank());

// A small bar chart at each station. The glyphs share one domain of rain,
// as a spread's panels do, so C's bars are tiny. Each glyph draws that
// domain across its own 40 px.
const glyphMap = (glyph: ReturnType<typeof chart>) =>
  chart(stations, { w: 360, h: 260 })
    .flow(scatter({ by: "station", x: "east", y: "north" }))
    .mark(glyph)
    .layer(mapExtent);

export const GlyphsShared: StoryObj = {
  render: () => {
    const container = initializeContainer();
    glyphMap(
      chart({ w: 60, h: 40 })
        .flow(
          join(rain, { on: "station" }),
          spread({ by: "quarter", dir: "x", spacing: 2 })
        )
        .mark(rect({ h: "rain", fill: "quarter" }))
    ).render(container, { axes: true });
    return container;
  },
};

// The same glyphs, each owning its rain: the wettest quarter of each
// station is the full 40 px, C's included. An owner draws its own axis
// unless it says not to.
export const GlyphsIndependent: StoryObj = {
  render: () => {
    const container = initializeContainer();
    glyphMap(
      chart({ w: 60, h: 40, scales: { rain: { domain: "independent" } }, axes: false })
        .flow(
          join(rain, { on: "station" }),
          spread({ by: "quarter", dir: "x", spacing: 2 })
        )
        .mark(rect({ h: "rain", fill: "quarter" }))
    ).render(container, { axes: true });
    return container;
  },
};

// A pie at each station, each quarter its share of the station's total
// rain, so every pie's values run from 0 to 1 and every pie is a full
// circle. The pies share that domain, as any charts do.
export const PiesOfShares: StoryObj = {
  render: () => {
    const container = initializeContainer();
    glyphMap(
      chart({ coord: Coord.clock() })
        .flow(
          join(rain, { on: "station" }),
          stack({
            by: "quarter",
            dir: "x",
            h: 24,
            size: field("rain").normalize(),
          })
        )
        .mark(rect({ fill: "quarter" }))
    ).render(container, { axes: true });
    return container;
  },
};

// The same pies with raw rain: they share one domain of rain, from 0 to
// the wettest station's total, so a drier station's pie is part of a
// circle and C's is a sliver.
export const PiesOfRawValues: StoryObj = {
  render: () => {
    const container = initializeContainer();
    glyphMap(
      chart({ coord: Coord.clock() })
        .flow(
          join(rain, { on: "station" }),
          stack({ by: "quarter", dir: "x", h: 24 })
        )
        .mark(rect({ w: "rain", fill: "quarter" }))
    ).render(container, { axes: true });
    return container;
  },
};

// The same pies, each owning its rain: each pie is a full circle of its
// own total.
export const PiesOfRawValuesIndependent: StoryObj = {
  render: () => {
    const container = initializeContainer();
    glyphMap(
      chart({ coord: Coord.clock(), scales: { rain: { domain: "independent" } } })
        .flow(
          join(rain, { on: "station" }),
          stack({ by: "quarter", dir: "x", h: 24 })
        )
        .mark(rect({ w: "rain", fill: "quarter" }))
    ).render(container, { axes: true });
    return container;
  },
};

// Each station's panel owns its quarters' colors, so each draws its own
// legend beside itself.
export const NestedLegends: StoryObj = {
  render: () => {
    const container = initializeContainer();
    chart(rain, { w: 440, h: 140 })
      .flow(spread({ by: "station", dir: "x", spacing: 40 }))
      .mark(
        chart({
          scales: {
            quarter: { domain: "independent", color: Color.palette("tableau10") },
          },
        })
          .flow(spread({ by: "quarter", dir: "x", spacing: 2 }))
          .mark(rect({ h: "rain", fill: "quarter" }))
      )
      .render(container);
    return container;
  },
};

// The independent panels with no size anywhere: each panel maps its own
// rain onto the default canvas, as the render does with no size.
export const OwnersWithNoSize: StoryObj = {
  render: () => {
    const container = initializeContainer();
    chart(rain)
      .flow(spread({ by: "station", dir: "x", spacing: 40 }))
      .mark(
        chart({ scales: { rain: { domain: "independent" } } })
          .flow(spread({ by: "quarter", dir: "x" }))
          .mark(rect({ h: "rain" }))
      )
      .render(container);
    return container;
  },
};

// Two stations share their rain scale and the third owns its own. The
// owner's plot box is the box the sharing panels' plots get; only its axis
// values are its own.
const rainPanel = (s: string, scales?: { rain: { domain: "independent" } }) =>
  chart(at(s), scales ? { scales } : {})
    .flow(spread({ by: "quarter", dir: "x" }))
    .mark(rect({ h: "rain" }));

export const OwnerBesideShared: StoryObj = {
  render: () => {
    const container = initializeContainer();
    spread({ dir: "x", spacing: 40 }, [
      rainPanel("A"),
      rainPanel("B"),
      rainPanel("C", { rain: { domain: "independent" } }),
    ]).render(container, { w: 600, h: 180, axes: true });
    return container;
  },
};
