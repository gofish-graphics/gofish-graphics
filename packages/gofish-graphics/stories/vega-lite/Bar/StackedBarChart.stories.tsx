import type { Meta, StoryObj } from "@storybook/html";
import { initializeContainer } from "../../helper";
import { chart, spread, stack, rect, derive, field, Color } from "../../../src/lib";
import data from "vega-datasets";

// Mirrors: https://vega.github.io/vega-lite/examples/stacked_bar_weather.html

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
  title: "Vega-Lite/Stacked Bar Chart",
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
  tags: ["gallery"],
  parameters: {
    gallery: {
      title: "Seattle Weather Stacked Bar Chart",
      description: "A vertical stacked bar chart of the count of Seattle weather days per month, with each bar segmented and colored by weather type.",
    },
  },
  render: (args: Args, context: any) => {
    const container = initializeContainer();

    // Seattle weather data: count of days per weather type per month.
    // Vega-Lite uses `timeUnit: "month"` and `aggregate: "count"` declaratively.
    // GoFish equivalent: use derive() to extract month from date, then group and count.

    // TODO: need a better way of aggregating by count or whatever.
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
        spread({ by: "month",  dir: "x" }),
        stack({ by: field("weather").sort(["sun", "fog", "drizzle", "rain", "snow"]), dir: "y" })
      )
      .mark(rect({ h: field("date").count(), fill: "weather" }))
      .render(container);

    return container;
  },
};
