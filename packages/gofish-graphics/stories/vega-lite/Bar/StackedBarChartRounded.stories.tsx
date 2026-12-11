import type { Meta, StoryObj } from "@storybook/html";
import { initializeContainer } from "../../helper";
import { chart, spread, stack, rect, derive, field, Color } from "../../../src/lib";
import data from "vega-datasets";

// Mirrors: https://vega.github.io/vega-lite/examples/stacked_bar_count_corner_radius_mark.html

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

const meta: Meta = {
  title: "Vega-Lite/Stacked Bar chart (Rounded Corners)",
  argTypes: {
    w: { control: { type: "number", min: 100, max: 1000, step: 10 } },
    h: { control: { type: "number", min: 100, max: 1000, step: 10 } },
  },
};

export default meta;

type Args = { w: number; h: number };

export const Default: StoryObj<Args> = {
  // Vega-Lite's size: a 20 px step per month, and a continuous y is 300 px
  // tall.
  args: { w: 12 * 20, h: 300 },
  loaders: [async () => ({ weather: await data["seattle-weather.csv"]() })],
  render: (args: Args, context: any) => {
    const container = initializeContainer();

    // MISSING FEATURE: Per-corner radius is not supported. Vega-Lite supports
    // `cornerRadiusTopLeft` and `cornerRadiusTopRight` to round only the top corners
    // of each bar segment. GoFish's `rx`/`ry` applies the same radius to all four
    // corners of every bar.
    // arguably this should be done with some kind of clip path or something.
    chart(context.loaded.weather as any[], {
      scales: { discrete: { color: Color.palette({ sun: "#e7ba52", fog: "#dfdfdf", drizzle: "#79a1d5", rain: "#1f77b4", snow: "#9467bd" }) } },
      w: args.w,
      h: args.h,
    })
      .flow(
        derive((d: any[]) =>
          d.map((row) => ({
            month: MONTHS[new Date(row.date).getMonth()],
            ...row,
          }))
        ),
        spread({ by: field("month").sort(MONTHS),  dir: "x" }),
        stack({ by: "weather",  dir: "y" })
      )
      .mark(rect({ h: field("date").count(), fill: "weather", rx: 3, ry: 3 }))
      .render(container);

    return container;
  },
};
