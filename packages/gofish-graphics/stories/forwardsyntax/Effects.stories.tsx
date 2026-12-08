import type { Meta, StoryObj } from "@storybook/html";
import { initializeContainer } from "../helper";
import {
  chart,
  Color,
  Effect,
  Pattern,
  rect,
  spread,
  text,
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

/** One small bar chart under `effect`, captioned. */
const panel = (effect: any, name: string) =>
  spread({ dir: "y", spacing: 12, alignment: "middle" }, [
    chart(values, { w: 200, h: 120, axes: false })
      .flow(spread({ by: "k", dir: "x", spacing: 10 }))
      .mark(rect({ h: "v", fill: "steelblue", effect })),
    text({ text: name, fontSize: 12, fill: "black" }),
  ]);

// One bar chart under each effect. The bars are where they are with no
// effect: an effect never moves a box.
export const Grid: StoryObj = {
  render: () => {
    const container = initializeContainer();
    spread({ dir: "y", spacing: 30 }, [
      spread({ dir: "x", spacing: 40 }, [
        panel(undefined, "no effect"),
        panel(Effect.shadow, "Effect.shadow()"),
        panel(Effect.blur(2), "Effect.blur(2)"),
      ]),
      spread({ dir: "x", spacing: 40 }, [
        panel(Effect.roughen, "Effect.roughen()"),
        panel(Effect.grain, "Effect.grain()"),
        panel(Effect.threshold, "Effect.threshold()"),
      ]),
    ]).render(container, { w: 760, h: 380 });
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
