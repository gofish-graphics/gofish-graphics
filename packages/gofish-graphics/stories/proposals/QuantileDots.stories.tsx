import type { Meta, StoryObj } from "@storybook/html";
import { initializeContainer } from "../helper";
import {
  chart,
  datum,
  derive,
  ellipse,
  firstFit,
  layer,
  scatter,
  spread,
} from "../../src/lib";

const meta: Meta = { title: "Proposals/Quantile Dots" };
export default meta;

// Minutes until the bus comes: 50 equally likely values of a lognormal with
// median 11, by the inverse of the normal CDF (bisection on erf).
const cdf = (z: number) => {
  let sum = 0,
    term = z;
  for (let k = 1; k < 80; k++) {
    sum += term;
    term *= (z * z) / (2 * k + 1);
  }
  return 0.5 + (sum * Math.exp((-z * z) / 2)) / Math.sqrt(2 * Math.PI);
};
const inverse = (p: number) => {
  let lo = -5,
    hi = 5;
  for (let i = 0; i < 60; i++) {
    const m = (lo + hi) / 2;
    if (cdf(m) < p) lo = m;
    else hi = m;
  }
  return lo;
};
const buses = Array.from({ length: 50 }, (_, i) => ({
  minutes: 11 * Math.exp(0.35 * inverse((i + 0.5) / 50)),
}));

// Each time moves to the middle of its bin, and a dot is one bin wide.
const dots = (width: number) =>
  chart(buses, { axes: { x: true } })
    .flow(
      derive((rows) =>
        rows.map((d) => ({
          minutes: (Math.floor(d.minutes / width) + 0.5) * width,
        }))
      ),
      scatter({ by: "minutes", x: "minutes", alignment: "end" }),
      spread({ dir: "y", spacing: 0 })
    )
    .mark(ellipse({ w: datum(width), aspectRatio: 1, fill: "steelblue" }));

// 3, 2.9, ..., 0.2
const widths = Array.from({ length: 29 }, (_, i) => (30 - i) / 10);
const at = (w: number, h: number): StoryObj => ({
  render: () => {
    const container = initializeContainer();
    layer([firstFit(widths.map(dots))]).render(container, { w, h });
    return container;
  },
});
export const Wide = at(420, 170);
export const Narrow = at(240, 170);
export const Short = at(420, 90);
