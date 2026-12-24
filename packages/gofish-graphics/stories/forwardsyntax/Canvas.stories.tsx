import type { Meta, StoryObj } from "@storybook/html";
import { initializeContainer } from "../helper";
import { chart, circle, layer, line, scatter, text } from "../../src/lib";

// A mark of 5,000 rows or more, and a line through as many points, is drawn on
// a canvas, and the rest of the chart is SVG.
const meta: Meta = {
  title: "Forward Syntax/Canvas",
};
export default meta;

/** `n` rows: `x` and `y` each the mean of two random numbers, and `walk` a
 *  random walk. The random numbers are the same every time. */
const rows = (n: number) => {
  let seed = 7;
  const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let walk = 0;
  return Array.from({ length: n }, (_, i) => {
    walk += next() - 0.5;
    return {
      step: i,
      walk,
      x: (next() + next()) / 2,
      y: (next() + next()) / 2,
      kind: "abcd"[i % 4],
    };
  });
};

// See-through dots, with a word over them: the SVG above the canvas.
export const Dots: StoryObj = {
  render: () => {
    const container = initializeContainer();

    layer([
      chart(rows(8000))
        .flow(scatter({ x: "x", y: "y" }))
        .mark(circle({ r: 3, fill: "kind", fillOpacity: 0.4 })),
      chart([{ x: 0.5, y: 0.5, word: "over the dots" }])
        .flow(scatter({ x: "x", y: "y" }))
        .mark(text({ text: "word", font: { size: 32 }, fill: "black" })),
    ]).render(container, { w: 500, h: 400, axes: true });

    return container;
  },
};

export const Line: StoryObj = {
  render: () => {
    const container = initializeContainer();

    chart(rows(6000), { axes: true })
      .mark(line({ x: "step", y: "walk" }))
      .render(container, { w: 600, h: 300 });

    return container;
  },
};
