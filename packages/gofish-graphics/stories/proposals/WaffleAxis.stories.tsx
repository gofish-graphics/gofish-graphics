import type { Meta, StoryObj } from "@storybook/html";
import { initializeContainer } from "../helper";
import { seafood } from "../../src/data/catch";
import { chart, chunk, datum, derive, rect, repeat, spread, stack } from "../../src/lib";

const meta: Meta = { title: "Proposals/Waffle Axis" };
export default meta;

// A cell is `cols` counts tall, because its row holds `cols` cells. The rows
// stack like any bar, so the y axis needs nothing special.
const waffle = (cols: number) => () => {
  const container = initializeContainer();
  chart(seafood, { axes: true })
    .flow(
      spread({ by: "lake", spacing: 12, dir: "x" }),
      derive((rows) => rows.flatMap((d) => repeat(d, "count"))),
      stack({ by: chunk(cols), dir: "y", axes: false }),
      stack({ dir: "x", axes: false })
    )
    .mark(rect({ h: datum(cols), aspectRatio: 1, fill: "species", stroke: "white", strokeWidth: 1 }))
    .render(container, { w: 500, h: 300 });
  return container;
};
export const FiveColumns: StoryObj = { render: waffle(5) };
export const EightColumns: StoryObj = { render: waffle(8) };
