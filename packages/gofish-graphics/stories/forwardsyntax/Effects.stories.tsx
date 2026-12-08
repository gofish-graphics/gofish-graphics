import type { Meta, StoryObj } from "@storybook/html";
import { initializeContainer } from "../helper";
import { nightingale } from "../../src/data/nightingale";
import { unemployment } from "../../src/data/unemployment";
import { drivingShifts } from "../../src/data/drivingShifts";
import {
  Baseline,
  chart,
  Color,
  Coord,
  derive,
  Effect,
  line,
  Pattern,
  rect,
  ribbon,
  spread,
  stack,
  text,
  Unit,
} from "../../src/lib";

const meta: Meta = { title: "Forward Syntax/Effects" };
export default meta;

const values = [
  { k: "a", v: 28 },
  { k: "b", v: 55 },
  { k: "c", v: 43 },
  { k: "d", v: 91 },
  { k: "e", v: 64 },
];

const methods = [
  { region: "North", method: "net", count: 42 },
  { region: "North", method: "line", count: 28 },
  { region: "North", method: "trap", count: 18 },
  { region: "South", method: "net", count: 30 },
  { region: "South", method: "line", count: 40 },
  { region: "South", method: "trap", count: 22 },
  { region: "East", method: "net", count: 25 },
  { region: "East", method: "line", count: 20 },
  { region: "East", method: "trap", count: 35 },
];

const tones = [
  { k: "a", v: 20 },
  { k: "b", v: 32 },
  { k: "c", v: 44 },
  { k: "d", v: 70 },
  { k: "e", v: 82 },
  { k: "f", v: 95 },
];

/** One small bar chart under `effect`, captioned. The bars run from light to
 * dark, so an effect that reads tone (threshold, grayscale) shows what it
 * does, and a thin black outline keeps a bar that turns to paper visible. */
const panel = (effect: any, name: string) =>
  spread({ dir: "y", spacing: 12, alignment: "middle" }, [
    chart(tones, {
      w: 160,
      h: 110,
      axes: false,
      color: Color.gradient(["#fde68a", "#f97316", "#7c2d12"]),
    })
      .flow(spread({ by: "k", dir: "x", spacing: 6 }))
      .mark(
        rect({ h: "v", fill: "v", stroke: "black", strokeWidth: 1, effect })
      ),
    text({ text: name, fontSize: 12, fill: "black" }),
  ]);

// One bar chart under each effect. The bars are where they are with no
// effect: an effect never moves a box.
export const Grid: StoryObj = {
  render: () => {
    const container = initializeContainer();
    spread({ dir: "y", spacing: 30 }, [
      spread({ dir: "x", spacing: 30 }, [
        panel(undefined, "no effect"),
        panel(Effect.shadow(), "Effect.shadow()"),
        panel(Effect.blur(2), "Effect.blur(2)"),
        panel(Effect.roughen(), "Effect.roughen()"),
      ]),
      spread({ dir: "x", spacing: 30 }, [
        panel(Effect.grain(), "Effect.grain()"),
        panel(Effect.grayscale(), "Effect.grayscale()"),
        panel(Effect.threshold(), "Effect.threshold()"),
        panel(
          [Effect.roughen(), Effect.threshold()],
          "[Effect.roughen(), Effect.threshold()]"
        ),
      ]),
    ]).render(container, { w: 820, h: 340, legend: false });
    return container;
  },
};

// A list of effects is applied in order: the bars are wobbled, then the
// wobbled bars cast a shadow.
export const List: StoryObj = {
  render: () => {
    const container = initializeContainer();
    chart(values, { w: 300, h: 200 })
      .flow(spread({ by: "k", dir: "x", spacing: 12 }))
      .mark(
        rect({
          h: "v",
          fill: "#e8a33d",
          effect: [Effect.roughen(), Effect.shadow({ y: 3, blur: 3 })],
        })
      )
      .render(container);
    return container;
  },
};

// A sketch: pattern fills drawn with a wobbled pen.
export const Sketch: StoryObj = {
  tags: ["gallery"],
  parameters: {
    gallery: {
      title: "Sketched Pattern Bars",
      description:
        "Catch by fishing method in three regions, drawn as hatched and dotted bars with wobbly edges, as if sketched by hand.",
    },
  },
  render: () => {
    const container = initializeContainer();
    chart(methods, {
      w: 360,
      h: 260,
      color: Color.palette([
        Pattern.lines({ gap: 6 }),
        Pattern.cross({ angle: 0, gap: 8 }),
        Pattern.dots({ gap: 6, r: 1.5 }),
      ]),
    })
      .flow(
        spread({ by: "region", dir: "x", spacing: 24 }),
        spread({ by: "method", dir: "x", spacing: 4 })
      )
      .mark(
        rect({
          h: "count",
          fill: "method",
          stroke: "black",
          strokeWidth: 1.5,
          effect: Effect.roughen({ amount: 1.5 }),
        })
      )
      .render(container);
    return container;
  },
};

// The black and white pattern chart, worn as a photocopy: the whole figure,
// axes and legend included, is wobbled, then its ink is spread and cut to
// pure black on white. The axes and labels are drawn in gray, which is half
// ink, so the cut is lowered to keep them; a one-ink theme (#1396) would
// draw them black and keep the default.
export const Scan: StoryObj = {
  tags: ["gallery"],
  parameters: {
    gallery: {
      title: "Scanned Pattern Bars",
      description:
        "Catch by fishing method in three regions in black and white patterns, worn as if photocopied: every stroke and letter is cut to pure black ink on white paper.",
    },
  },
  render: () => {
    const container = initializeContainer();
    chart(methods, {
      w: 360,
      h: 260,
      color: Color.palette([
        Pattern.lines({ gap: 5 }),
        Pattern.cross({ angle: 0, gap: 7 }),
        Pattern.dots({ gap: 6, r: 1.4 }),
      ]),
      effect: [Effect.roughen(), Effect.threshold({ level: 0.25 })],
    })
      .flow(
        spread({ by: "region", dir: "x", spacing: 24 }),
        spread({ by: "method", dir: "x", spacing: 2 })
      )
      .mark(
        rect({ h: "count", fill: "method", stroke: "black", strokeWidth: 1 })
      )
      .render(container);
    return container;
  },
};

// Nightingale's rose as an old print: her muted inks, each wedge wobbled as
// if drawn by hand and grained as if printed on rough paper. The effects sit
// on the wedges, so the legend stays crisp.
export const VintageRose: StoryObj = {
  tags: ["gallery"],
  parameters: {
    gallery: {
      title: "Vintage Nightingale Rose",
      description:
        "Florence Nightingale's diagram of deaths in the Crimean War by month and cause, in muted inks with wobbly edges and paper grain, as if printed in 1858.",
    },
  },
  render: () => {
    const container = initializeContainer();
    chart(nightingale, {
      coord: Coord.clock(),
      axes: false,
      w: 400,
      h: 400,
      padding: 20,
      color: Color.palette({
        Disease: "#8fa9b8",
        Wounds: "#d9908a",
        Other: "#4a4a48",
      }),
    })
      .flow(
        spread({ by: "Month", dir: "x", spacing: 0 }),
        stack({ by: "Type", dir: "y" }),
        derive((d) => d.map((d) => ({ ...d, Death: Math.sqrt(d.Death) })))
      )
      .mark(
        rect({
          h: "Death",
          fill: "Type",
          stroke: "#3b3026",
          strokeWidth: 0.8,
          effect: [Effect.roughen(), Effect.grain({ amount: 0.4 })],
        })
      )
      .render(container);
    return container;
  },
};

// A line drawn by hand: the line wobbles as a pen would draw it, while the
// axes and their lettering stay crisp.
export const HandDrawnLines: StoryObj = {
  tags: ["gallery"],
  parameters: {
    gallery: {
      title: "Hand-Drawn Line Chart",
      description:
        "The average US price of gasoline from 1956 to 2010, drawn as a thick wobbly line as if sketched with a pen.",
    },
  },
  render: () => {
    const container = initializeContainer();
    chart(drivingShifts, {
      w: 480,
      h: 280,
      axes: { x: { title: false }, y: { title: "dollars per gallon" } },
    })
      .mark(
        line({
          x: "year",
          y: "gas",
          stroke: "#222",
          strokeWidth: 3,
          effect: Effect.roughen({ amount: 5, scale: 60 }),
        })
      )
      .render(container);
    return container;
  },
};

const largest = [
  "Wholesale and Retail Trade",
  "Manufacturing",
  "Leisure and hospitality",
  "Business services",
  "Construction",
  "Education and Health",
];

// Paper cutout: each band of a streamgraph casts its own shadow on the band
// below, so the chart looks cut from sheets of colored paper and stacked.
export const PaperCutout: StoryObj = {
  tags: ["gallery"],
  parameters: {
    gallery: {
      title: "Paper Cutout Streamgraph",
      description:
        "Unemployment in the six largest US industries from 2000 to 2010 as a streamgraph whose bands each cast a soft shadow, as if cut from colored paper and layered.",
    },
  },
  render: () => {
    const container = initializeContainer();
    chart(
      unemployment.filter((d) => largest.includes(d.series)),
      {
        w: 560,
        h: 360,
        schema: { date: Unit.time() },
        axes: { x: { title: false } },
        legend: { y: { title: "unemployed (thousands)" } },
        color: Color.palette([
          "#264653",
          "#2a9d8f",
          "#8ab17d",
          "#e9c46a",
          "#f4a261",
          "#e76f51",
        ]),
      }
    )
      .flow(stack({ by: "series", dir: "y", baseline: Baseline.wiggle() }))
      .mark(
        ribbon({
          x: "date",
          h: "count",
          fill: "series",
          effect: Effect.shadow({ y: 3, blur: 3, color: "rgba(0, 0, 0, 0.45)" }),
        })
      )
      .render(container);
    return container;
  },
};
