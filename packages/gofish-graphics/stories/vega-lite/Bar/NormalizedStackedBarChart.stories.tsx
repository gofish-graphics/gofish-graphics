import type { Meta, StoryObj } from "@storybook/html";
import { initializeContainer } from "../../helper";
import { chart, spread, stack, rect, derive, field, Color } from "../../../src/lib";
import data from "vega-datasets";

// Mirrors: https://vega.github.io/vega-lite/examples/stacked_bar_normalize.html

const meta: Meta = {
  title: "Vega-Lite/Normalized Stacked Bar Chart",
  argTypes: {
    w: { control: { type: "number", min: 100, max: 1000, step: 10 } },
    h: { control: { type: "number", min: 100, max: 1000, step: 10 } },
  },
};

export default meta;

type Args = { w: number; h: number };

export const Default: StoryObj<Args> = {
  // Vega-Lite's size: `width: {step: 17}` over the 19 age groups, and a
  // continuous y is 300 px tall, Vega-Lite's default (its compiled
  // stacked_bar_normalize plot is 323 × 300).
  args: { w: 19 * 17, h: 300 },
  loaders: [async () => ({ population: await data["population.json"]() })],
  tags: ["gallery"],
  parameters: {
    gallery: {
      title: "Normalized Stacked Bar Chart",
      description: "A normalized stacked bar chart showing the male and female proportion of the US population within each age group, with every bar scaled to a full height of one.",
    },
  },
  render: (args: Args, context: any) => {
    const container = initializeContainer();

    chart(context.loaded.population.filter((row) => row.year === 2000) as any[], {
      scales: { discrete: { color: Color.palette({ Female: "#675193", Male: "#ca8861" }) } },
      w: args.w,
      h: args.h,
    })
      .flow(
        derive((d) =>
          d.map((row) => ({ ...row, sex: row.sex === 1 ? "Male" : "Female" }))
        ),
        spread({ by: "age",  dir: "x" }),
        stack({ by: "sex", dir: "y", size: field("people").normalize() })
      )
      .mark(rect({ fill: "sex" }))
      .render(container);

    return container;
  },
};
