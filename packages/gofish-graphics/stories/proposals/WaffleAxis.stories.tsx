import type { Meta, StoryObj } from "@storybook/html";
import { initializeContainer } from "../helper";
import { seafood } from "../../src/data/catch";
import { chart, chunk, datum, derive, firstFit, layer, rect, repeat, spread, stack } from "../../src/lib";

const meta: Meta = { title: "Proposals/Waffle Axis" };
export default meta;

// A cell is `cols` counts tall, because its row holds `cols` cells. The rows
// stack like any bar, so the y axis needs nothing special.
const waffle = (cols: number) =>
  chart(seafood, { axes: true })
    .flow(
      spread({ by: "lake", spacing: 12, dir: "x" }),
      derive((rows) => rows.flatMap((d) => repeat(d, "count"))),
      stack({ by: chunk(cols), dir: "y", axes: false }),
      stack({ dir: "x", axes: false })
    )
    .mark(rect({ h: datum(cols), aspectRatio: 1, fill: "species", stroke: "white", strokeWidth: 1 }));

const at = (w: number, h: number): StoryObj => ({
  render: () => {
    const container = initializeContainer();
    layer([firstFit([12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map(waffle))]).render(container, { w, h });
    return container;
  },
});
export const Wide = at(620, 260);
export const Medium = at(420, 260);
export const Narrow = at(340, 260);
