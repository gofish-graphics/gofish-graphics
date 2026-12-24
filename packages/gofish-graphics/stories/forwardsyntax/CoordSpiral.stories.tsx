/**
 * `Coord.spiral({ pitch, period })`: x runs clockwise around an
 * Archimedean spiral, `period` of it to a turn, and y runs out, each turn
 * `pitch` farther out.
 */
import type { Meta, StoryObj } from "@storybook/html";
import { initializeContainer } from "../helper";
import { chart, rect, scatter, Coord, v } from "../../src/lib";

const meta: Meta = {
  title: "Forward Syntax/Coord Spiral",
};
export default meta;

/** Three years of a monthly count with a yearly swing. */
const months = Array.from({ length: 36 }, (_, i) => ({
  month: i,
  count: Math.round(40 + 25 * Math.sin((2 * Math.PI * (i - 2)) / 12) + i),
}));

export const MonthlyBars: StoryObj = {
  render: () => {
    const container = initializeContainer();
    chart(months, {
      coord: Coord.spiral({ period: 12 }),
      axes: true,
      grid: true,
      w: 400,
      h: 400,
    })
      .flow(scatter({ x: "month" }))
      .mark(rect({ w: v(0.8), h: "count", fill: "#3d7cc9" }))
      .render(container);
    return container;
  },
};
