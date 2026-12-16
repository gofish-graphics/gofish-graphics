/**
 * Ternary coordinates (`Coord.ternary()`): three shares of a whole, clay at
 * the top corner, sand at the bottom left and silt at the bottom right. A
 * point is written in all three (`dims: { a, b, c }`), and the axes and grid
 * follow the same rule as every coord's.
 */
import type { Meta, StoryObj } from "@storybook/html";
import { initializeContainer } from "../helper";
import { soilClasses, soilSamples } from "../../src/data/soilTexture";
import {
  chart,
  circle,
  polygon,
  scatter,
  text,
  Color,
  Coord,
} from "../../src/lib";

const meta: Meta = {
  title: "Forward Syntax/Ternary",
  argTypes: {
    w: { control: { type: "number", min: 100, max: 1200, step: 10 } },
    h: { control: { type: "number", min: 100, max: 1200, step: 10 } },
  },
};
export default meta;

type Args = { w: number; h: number };

export const Scatter: StoryObj<Args> = {
  args: { w: 420, h: 380 },
  render: (args: Args) => {
    const container = initializeContainer();
    chart(soilSamples, {
      coord: Coord.ternary(),
      axes: true,
      grid: true,
      w: args.w,
      h: args.h,
    })
      .flow(scatter({ dims: { a: "clay", b: "sand", c: "silt" } }))
      .mark(circle({ r: 3, fill: "texture" }))
      .render(container);
    return container;
  },
};

const TEXTURE_COLORS = {
  clay: "#e8c4a0",
  "sandy clay": "#f3d9b1",
  "silty clay": "#dcc7e6",
  "sandy clay loam": "#f7e3a3",
  "clay loam": "#d9e3b0",
  "silty clay loam": "#c8dcea",
  loam: "#e2efc8",
  "silt loam": "#cfe6d6",
  silt: "#bfe0e0",
  "sandy loam": "#fbeec6",
  "loamy sand": "#fdf3d8",
  sand: "#fff7e6",
};

export const SoilTexture: StoryObj<Args> = {
  args: { w: 600, h: 540 },
  tags: ["gallery"],
  parameters: {
    gallery: {
      title: "Soil Texture Triangle",
      description:
        "The twelve USDA soil texture classes as regions of a triangle of clay, sand and silt percentages, with 25 soil samples placed by their composition.",
    },
  },
  render: (args: Args) => {
    const container = initializeContainer();
    const at = { a: "clay", b: "sand", c: "silt" };
    chart(soilClasses, {
      coord: Coord.ternary(),
      axes: {
        a: { title: "Clay (%)" },
        b: { title: "Sand (%)" },
        c: { title: "Silt (%)" },
      },
      grid: true,
      scales: { discrete: { color: Color.palette(TEXTURE_COLORS) } },
      legend: false,
      w: args.w,
      h: args.h,
    })
      .mark(polygon({
          points: "ring",
          fill: "texture",
          stroke: "#999",
          strokeWidth: 1,
          opacity: 0.85,
        }))
      .layer(
        chart(soilClasses)
          .flow(scatter({ by: "texture", dims: at }))
          .mark(text({ text: "texture", font: { size: 10 }, fill: "#555" }))
      )
      .layer(
        chart(soilSamples)
          .flow(scatter({ dims: at }))
          .mark(circle({ r: 2.5, fill: "#333" }))
      )
      .render(container);
    return container;
  },
};
