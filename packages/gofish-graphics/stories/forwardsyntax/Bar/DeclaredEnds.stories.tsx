import type { Meta, StoryObj } from "@storybook/html";
import { initializeContainer, renderRefused } from "../../helper";
import {
  chart,
  Coord,
  Domain,
  field,
  rect,
  spread,
  typed,
  Unit,
} from "../../../src/lib";

const meta: Meta = {
  title: "Forward Syntax/Bar/Declared Ends",
  argTypes: {
    w: {
      control: { type: "number", min: 100, max: 1000, step: 10 },
    },
    h: {
      control: { type: "number", min: 100, max: 1000, step: 10 },
    },
  },
};
export default meta;

type Args = { w: number; h: number };

// Humidity is a share, so it stops at 0 and at 1. The domain says so, and the
// axis runs from one end to the other, not to the largest bar. The numbers are
// illustrative.
const days = [
  { day: "Mon", humidity: 0.42 },
  { day: "Tue", humidity: 0.55 },
  { day: "Wed", humidity: 0.61 },
  { day: "Thu", humidity: 0.38 },
  { day: "Fri", humidity: 0.47 },
];

const Share = Unit("share", { domain: Domain.continuous({ min: 0, max: 1 }) });
const humidity = typed(days, {
  values: { humidity: { name: "Humidity", unit: Share } },
});

export const Humidity: StoryObj<Args> = {
  args: { w: 460, h: 300 },
  render: (args: Args) => {
    const container = initializeContainer();
    chart(humidity, { w: args.w, h: args.h })
      .flow(spread({ by: "day", dir: "x" }))
      .mark(rect({ h: field("humidity").mean() }))
      .render(container);
    return container;
  },
};

// A chart that wants a closer look states its own domain, which replaces the
// ends.
export const HumidityToData: StoryObj<Args> = {
  args: { w: 460, h: 300 },
  render: (args: Args) => {
    const container = initializeContainer();
    chart(humidity, {
      w: args.w,
      h: args.h,
      scales: { share: { domain: Domain.extent().nice() } },
    })
      .flow(spread({ by: "day", dir: "x" }))
      .mark(rect({ h: field("humidity").mean() }))
      .render(container);
    return container;
  },
};

// An axis has ends too. A radius starts at the center, and shop B lost money,
// so its bar has nowhere to go. The story shows the message GoFish throws.
const profit = [
  { shop: "A", usd: 20 },
  { shop: "B", usd: -10 },
  { shop: "C", usd: 15 },
];

export const ProfitOnRadiusRefused: StoryObj<Args> = {
  args: { w: 460, h: 300 },
  render: (args: Args) => {
    const container = initializeContainer();
    renderRefused(
      container,
      chart(profit, { w: args.w, h: args.h, coord: Coord.clock() })
        .flow(spread({ by: "shop", dir: "x", spacing: 0 }))
        .mark(rect({ h: "usd", fill: "shop" })),
      args.w
    );
    return container;
  },
};
