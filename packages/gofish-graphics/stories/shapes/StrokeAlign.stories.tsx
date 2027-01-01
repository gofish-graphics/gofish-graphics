import type { Meta, StoryObj } from "@storybook/html";
import { initializeContainer } from "../helper";
import { circle, rect, spread } from "../../src/lib";

const meta: Meta = {
  title: "Shapes/Stroke Align",
};
export default meta;

const paint = { fill: "#bfdbfe", stroke: "#1e3a8a", strokeWidth: 8 };

/** Four bars that fill a 320 px row. Each bar's stroke is inside it, so the
 *  bars are 80 px wide. */
export const Inside: StoryObj = {
  render: () => {
    const container = initializeContainer();
    spread({ dir: "x", spacing: 0 }, [
      rect({ h: 60, ...paint }),
      rect({ h: 60, ...paint }),
      rect({ h: 60, ...paint }),
      rect({ h: 60, ...paint }),
    ]).render(container, { w: 320 });
    return container;
  },
};

/** The same bars with a stroke centered on each edge. Neighbors share their
 *  border, and the outer halves take room, so the drawing is still 320 px
 *  wide. */
export const Center: StoryObj = {
  render: () => {
    const container = initializeContainer();
    spread({ dir: "x", spacing: 0 }, [
      rect({ h: 60, ...paint, strokeAlign: "center" }),
      rect({ h: 60, ...paint, strokeAlign: "center" }),
      rect({ h: 60, ...paint, strokeAlign: "center" }),
      rect({ h: 60, ...paint, strokeAlign: "center" }),
    ]).render(container, { w: 320 });
    return container;
  },
};

/** Rings of radius 30: with the default stroke a ring is 60 px across, and
 *  with a centered one it is 60 px and its 8 px stroke. */
export const Rings: StoryObj = {
  render: () => {
    const container = initializeContainer();
    spread({ dir: "x", spacing: 24, alignment: "middle" }, [
      circle({ r: 30, ...paint, fill: "none" }),
      circle({ r: 30, ...paint, fill: "none", strokeAlign: "center" }),
    ]).render(container);
    return container;
  },
};
