import type { Meta, StoryObj } from "@storybook/html";
import { initializeContainer } from "../helper";
import {
  Shape,
  circle,
  enclose,
  pack,
  rect,
  spread,
} from "../../src/lib";

// Throwaway renders for the stroke bounds design-space page
// (proposals/stroke-bounds). Thick, half-transparent strokes so the path
// (where the darker inner half meets the lighter outer half) and the ink
// edge are both visible. Not gallery-tagged.
const meta: Meta = {
  title: "Proposals/Stroke Bounds",
  excludeStories: /^[a-z]/,
};
export default meta;

const draw = (render: (c: HTMLElement) => unknown): StoryObj => ({
  render: () => {
    const container = initializeContainer();
    render(container);
    return container;
  },
});

const ink = { fill: "#cfe0f1", stroke: "rgba(31, 60, 110, 0.55)", strokeWidth: 10 };
const outline = { padding: 6, fill: "none", stroke: "#e15759", strokeWidth: 1 };

// (1) The same padding, 6 px, around a stroked rect and a stroked circle.
export const EnclosePadding = draw((container) =>
  spread({ dir: "x", spacing: 36, alignment: "middle" }, [
    enclose({ shape: Shape.box(), ...outline }, [rect({ w: 50, h: 50, ...ink })]),
    enclose({ shape: Shape.blob(), ...outline }, [rect({ w: 50, h: 50, ...ink })]),
    enclose({ shape: Shape.box(), ...outline }, [circle({ r: 25, ...ink })]),
    enclose({ shape: Shape.spine(), ...outline }, [circle({ r: 25, ...ink })]),
  ]).render(container, { w: 420, h: 110 })
);

// (2) Thick-stroked circles packed with spacing 0, and spread with spacing 0.
export const Touching = draw((container) =>
  spread({ dir: "x", spacing: 48, alignment: "middle" }, [
    pack({ spacing: 0 }, [
      circle({ r: 30, ...ink }),
      circle({ r: 22, ...ink }),
      circle({ r: 16, ...ink }),
    ]),
    spread({ dir: "x", spacing: 0, alignment: "middle" }, [
      circle({ r: 22, ...ink }),
      circle({ r: 22, ...ink }),
      circle({ r: 22, ...ink }),
    ]),
  ]).render(container, { w: 420, h: 130 })
);

// (3) Two bars of the same height on one baseline, one with no stroke and
// one with a 10 px stroke.
export const Baseline = draw((container) =>
  spread({ dir: "x", spacing: 16, alignment: "end" }, [
    rect({ w: 40, h: 80, fill: "#cfe0f1" }),
    rect({ w: 40, h: 80, ...ink }),
    rect({ w: 40, h: 80, fill: "#cfe0f1" }),
  ]).render(container, { w: 200, h: 120 })
);

// (4) Issue #1428: three stroked rects that fill a spread.
export const FillsRoom = draw((container) =>
  spread({ dir: "x", spacing: 12 }, [1, 2, 3].map(() => rect({ h: 40, ...ink }))).render(
    container,
    { w: 360, h: 70 }
  )
);
