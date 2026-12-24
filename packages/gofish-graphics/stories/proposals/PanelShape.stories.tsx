import type { Meta, StoryObj } from "@storybook/html";
import { initializeContainer } from "../helper";
import { seafood } from "../../src/data/catch";
import { chart, firstFit, layer, rect, spread } from "../../src/lib";

const meta: Meta = { title: "Proposals/Panel Shape" };
export default meta;

// Three panels in a row or a column. `Row` is what `firstFit` picks: the names
// fit, so the first alternative stays. The column needs `bestFit` and a cost,
// which are not built, so it is written out.
const panel = (lake: string) =>
  chart(
    seafood
      .filter((d) => d.lake === lake)
      .map((d) => ({ ...d, species: d.species.slice(0, 3) })),
    { axes: true }
  )
    .flow(spread({ by: "species", dir: "x", spacing: 4 }))
    .mark(rect({ h: "count", fill: "steelblue" }));
const panels = (dir: "x" | "y") =>
  spread({ dir, spacing: 24 }, ["Lake A", "Lake B", "Lake C"].map(panel));
const at = (make: () => any, w: number, h: number): StoryObj => ({
  render: () => {
    const container = initializeContainer();
    layer([make()]).render(container, { w, h });
    return container;
  },
});
const first = () => firstFit([panels("x"), panels("y")]);
export const Wide = at(first, 620, 190);
export const Tall = at(first, 480, 620);
export const TallColumn = at(() => panels("y"), 480, 620);
