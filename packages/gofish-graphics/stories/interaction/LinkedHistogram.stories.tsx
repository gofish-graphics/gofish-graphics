/**
 * A linked histogram: the pointer is read in the `filter` of a chart that is
 * part of a layout. Hovering a dot shows the x values of its group under the
 * scatter, on the scatter's x axis and in its colors.
 *
 * Each change of the group re-runs the whole layout, and what does not depend
 * on the pointer, e.g., the scatter's 8,000 dots, is kept from the last run
 * (`src/interaction/steps.ts`).
 */
import type { Meta, StoryObj } from "@storybook/html";
import { initializeContainer } from "../helper";
import {
  Binning,
  chart,
  circle,
  field,
  filter,
  partition,
  pointer,
  rect,
  scatter,
  spread,
} from "../../src/lib";

const meta: Meta = {
  title: "Interaction/Linked Histogram",
  argTypes: {
    w: { control: { type: "number", min: 100, max: 1000, step: 10 } },
    h: { control: { type: "number", min: 100, max: 1000, step: 10 } },
  },
};
export default meta;

type Args = { w: number; h: number };

/** The center and the spread of each group's cloud. */
const clouds = [
  { group: "group a", x: 30, y: 22, dx: 9, dy: 5 },
  { group: "group b", x: 62, y: 40, dx: 7, dy: 7 },
  { group: "group c", x: 70, y: 16, dx: 11, dy: 4 },
  { group: "group d", x: 38, y: 48, dx: 6, dy: 4 },
];

/** `n` rows, a quarter in each cloud. The random numbers are the same every
 *  time. */
const rows = (n: number) => {
  let seed = 7;
  const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const normal = () =>
    Math.sqrt(-2 * Math.log(next())) * Math.cos(2 * Math.PI * next());
  return Array.from({ length: n }, (_, i) => {
    const { group, x, y, dx, dy } = clouds[i % clouds.length];
    return { x: x + dx * normal(), y: y + dy * normal(), group };
  });
};

export const Default: StoryObj<Args> = {
  args: { w: 500, h: 400 },
  render: (args: Args) => {
    const container = initializeContainer();

    const data = rows(8000);
    const p = pointer();
    const hovered = () =>
      (p.datum() as typeof data | undefined)?.[0].group ?? "group c";

    spread({ dir: "y", spacing: 24, alignment: "baseline" }, [
      chart(data)
        .flow(scatter({ x: "x", y: "y" }))
        .mark(circle({ r: 2, fill: "group", opacity: 0.4 })),
      chart(data, { h: 70, axes: false })
        .flow(
          filter((d) => d.group === hovered()),
          partition({ by: field("x").bin(Binning.step(2)), dir: "x" })
        )
        .mark(rect({ h: field("x").count(), fill: "group" })),
    ]).render(container, { w: args.w, h: args.h, axes: true });

    return container;
  },
};
