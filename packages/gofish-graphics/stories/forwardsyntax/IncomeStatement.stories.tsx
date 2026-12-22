import type { Meta, StoryObj } from "@storybook/html";
import { initializeContainer } from "../helper";
import { incomeLinks, incomeNodes } from "../../src/data/appleIncome";
import {
  chart,
  spread,
  stack,
  flow,
  join,
  selectAll,
  group,
  rect,
  ribbon,
  Color,
} from "../../src/lib";

const meta: Meta = { title: "Forward Syntax/Income Statement" };
export default meta;

// Lines of the statement, { name, depth, kind, value, amount }, and the flows
// between them, { id, source, target, kind, value }. `amount` is label text.
const nodes = incomeNodes.map((d) => ({
  ...d,
  amount: `$${(d.value / 1000).toFixed(1)}B`,
}));

const kinds = Color.palette({
  revenue: "#8c96a3",
  profit: "#3f9b6c",
  cost: "#d1605e",
});

export const Apple: StoryObj = {
  tags: ["gallery"],
  parameters: {
    gallery: {
      title: "Income Statement Sankey",
      description:
        "How Apple's $391 billion of sales in fiscal 2024 became $94 billion of net income, with the money it kept in green and the money it spent in red.",
    },
  },
  render: () => {
    const container = initializeContainer();

    chart(nodes, {
      axes: false,
      legend: false,
      scales: { kind: { color: kinds } },
    })
      .flow(
        spread({ by: "depth", dir: "x", spacing: 170, alignment: "middle" }),
        spread({ by: "name", dir: "y", spacing: 44 })
      )
      .mark(
        rect({ w: 14, h: "value", fill: "kind" })
          .anchors({
            in: flow(
              join(incomeLinks, { on: { name: "target" } }),
              stack({ by: "id", dir: "y", reverse: true })
            ).anchor({ at: "x-start", size: "value" }),
            out: flow(
              join(incomeLinks, { on: { name: "source" } }),
              stack({ by: "id", dir: "y", reverse: true })
            ).anchor({ at: "x-end", size: "value" }),
          })
          .label("name", {
            placement: "outset-top",
            offset: 19,
            font: { size: 13, weight: 600 },
            color: "#333",
          })
          .label("amount", {
            placement: "outset-top",
            offset: 4,
            font: { size: 12 },
            color: "#333",
          })
          .name("nodes")
      )
      .layer(
        chart([selectAll("nodes").out, selectAll("nodes").in])
          .flow(group({ by: "id" }))
          .mark(ribbon({ fill: "kind", opacity: 0.4 }))
      )
      .render(container, { w: 1040, h: 560 });

    return container;
  },
};
