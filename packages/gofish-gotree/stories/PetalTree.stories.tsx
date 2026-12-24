import type { Meta, StoryObj } from "@storybook/html";
import {
  circle,
  Coord,
  enclose,
  fr,
  layer,
  ref,
  Shape,
  Spacing,
  spread,
} from "gofish-graphics";
import { flareVis, gotreeBlues, type FlareNode } from "./data";
import { initializeContainer } from "./helper";

// A flower by composition: the leaves are a pitch apart around a clock, from
// center to center, so their pixel sizes take no room there, and each
// parent is an oval drawn on the screen over its leaves. The ovals are outside
// the coordinate space, so they read where the leaves are drawn and move none
// of them. Not a GoTree picture: FlowerTree is that port.
const meta: Meta = { title: "GoTree / PetalTree" };
export default meta;

const [DARK, MIDDLE, LIGHT] = gotreeBlues;

// Each child of the root with the names of its leaves: a child with no
// children is its own leaf.
const petals = flareVis.children!.map((child: FlareNode, i) =>
  (child.children ?? [child]).map((_, j) => `leaf-${i}-${j}`)
);

const leaf = (name: string) =>
  circle({ r: 8, fill: DARK, stroke: "white", strokeWidth: 1.5 }).name(name);

export const PetalTree: StoryObj = {
  tags: ["gallery"],
  parameters: {
    gallery: {
      title: "Petal Tree",
      description:
        "A two-level hierarchy as a flower: leaves around a clock, with each group held in an oval petal.",
    },
  },
  render: () => {
    const container = initializeContainer();
    layer([
      layer({ coord: Coord.clock(), w: 420, h: 420 }, [
        // Twice the gap between petals as inside one.
        spread(
          { dir: "theta", spacing: fr(2), y: 180 },
          petals.map((names) =>
            spread(
              { dir: "theta", spacing: Spacing.pitch(fr(1), { at: "middle" }) },
              names.map(leaf)
            )
          )
        ),
      ]),
    ])
      .relate(() =>
        petals.map((names) =>
          enclose(
            {
              shape: Shape.oval(),
              padding: 5,
              fill: names.length > 1 ? MIDDLE : LIGHT,
            },
            names.map((name) => ref(name))
          ).zOrder(-1)
        )
      )
      .render(container, { w: 420, h: 420 });
    return container;
  },
};
