import type { Meta, StoryObj } from "@storybook/html";
import { initializeContainer } from "../../helper";
import { chart, spread, rect, Unit, Trait, typed } from "../../../src/lib";

const meta: Meta = {
  title: "Forward Syntax/Bar/Bar Needs Zero",
  argTypes: {
    w: {
      control: { type: "number", min: 100, max: 1000, step: 10 },
    },
    h: {
      control: { type: "number", min: 100, max: 1000, step: 10 },
    },
  },
};
export default meta;

type Args = { w: number; h: number };

// A bar's length is measured from 0, and 0 °C is a point on the scale, not "no
// temperature". Trait.point() says so, and GoFish refuses a bar from 0. A bar
// from the low to the high is a difference of two points, so it draws. The
// numbers are illustrative.
const days = [
  { day: "Mon", low: 4, high: 13 },
  { day: "Tue", low: 7, high: 18 },
  { day: "Wed", low: 9, high: 16 },
  { day: "Thu", low: -2, high: 8 },
  { day: "Fri", low: 1, high: 12 },
];

const Celsius = Unit("°C", { traits: [Trait.point()] });
const values = { low: Celsius, high: Celsius };

// The spec is meant to be refused: the story shows the message GoFish throws
// (render rejects its promise) in place of the chart.
export const BarFromZeroRefused: StoryObj<Args> = {
  args: { w: 460, h: 300 },
  render: (args: Args) => {
    const container = initializeContainer();
    chart(typed(days, { values }), { w: args.w, h: args.h })
      .flow(spread({ by: "day", dir: "x" }))
      .mark(rect({ h: "high" }))
      .render(container)
      .then(
        () => console.error("A bar of °C from 0 was expected to throw"),
        (err: unknown) => {
          const box = document.createElement("pre");
          box.style.cssText =
            `width: ${args.w}px; box-sizing: border-box; margin: 0; ` +
            "padding: 12px 16px; white-space: pre-wrap; " +
            "font: 14px/1.4 monospace; color: #8a1c1c; background: #fdecec; " +
            "border: 1px solid #e3a0a0; border-radius: 4px;";
          box.textContent = err instanceof Error ? err.message : String(err);
          container.replaceChildren(box);
        }
      );
    return container;
  },
};

export const LowToHigh: StoryObj<Args> = {
  args: { w: 460, h: 300 },
  render: (args: Args) => {
    const container = initializeContainer();
    chart(typed(days, { values }), { w: args.w, h: args.h })
      .flow(spread({ by: "day", dir: "x" }))
      .mark(rect({ y: "low", y2: "high" }))
      .render(container);
    return container;
  },
};
