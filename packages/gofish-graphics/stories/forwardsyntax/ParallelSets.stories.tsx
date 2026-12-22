import type { Meta, StoryObj } from "@storybook/html";
import { initializeContainer } from "../helper";
import { titanic } from "../../src/data/titanic";
import {
  chart,
  spread,
  stack,
  flow,
  resolve,
  selectAll,
  rect,
  ribbon,
  field,
  Color,
} from "../../src/lib";

const meta: Meta = { title: "Forward Syntax/Parallel Sets" };
export default meta;

// The groups of passengers and crew, { id, class, sex, fate, count }, in the
// order they sit in a bar: survivors first, and women first among them.
const groups = titanic
  .map((d) => {
    const fate = d.survived === "Yes" ? "Survived" : "Died";
    return { ...d, id: `${d.class} ${d.sex} ${fate}`, fate };
  })
  .sort(
    (a, b) => b.fate.localeCompare(a.fate) || a.sex.localeCompare(b.sex)
  );

// Each group once per variable: { key, variable, category, count }.
const sets = (["class", "sex", "fate"] as const).flatMap((variable) =>
  groups.map((d) => ({
    key: `${d.id} ${variable}`,
    variable,
    category: d[variable],
    count: d.count,
  }))
);

// Each group's two steps, class to sex and sex to fate: { from, to, fate }.
// Later rows are drawn on top, so the survivors come last.
const steps = [...groups].reverse().flatMap((d) => [
  { from: `${d.id} class`, to: `${d.id} sex`, fate: d.fate },
  { from: `${d.id} sex`, to: `${d.id} fate`, fate: d.fate },
]);

export const Titanic: StoryObj = {
  tags: ["gallery"],
  parameters: {
    gallery: {
      title: "Titanic Parallel Sets",
      description:
        "Who lived and who died on the Titanic: every group of people is a ribbon as wide as its count, running from its class through its sex to its fate.",
    },
  },
  render: () => {
    const container = initializeContainer();

    const split = flow(stack({ by: "key", dir: "x" }));

    chart(sets, {
      axes: { x: false, y: { title: false } },
      legend: false,
      scales: { fate: { color: Color.palette({ Survived: "#e07a3f", Died: "#b8bec6" }) } },
    })
      .flow(
        spread({ by: "variable", dir: "y", spacing: 140, alignment: "middle" }),
        spread({ by: "category", dir: "x", spacing: 24 })
      )
      .mark(
        rect({ w: "count", h: 30, fill: "#333" })
          .anchors({
            in: split.anchor({ at: "y-start", size: "count" }),
            out: split.anchor({ at: "y-end", size: "count" }),
          })
          .label("category", { placement: "inset-left", font: { size: 13, weight: 600 } })
          .label(field("count").sum(), { placement: "inset-right", font: { size: 13 } })
          .name("bars")
      )
      .layer(
        chart(steps)
          .flow(
            resolve(["from"], { from: selectAll("bars").out }),
            resolve(["to"], { from: selectAll("bars").in })
          )
          .mark(ribbon({ from: "from", to: "to", dir: "y", fill: "fate", opacity: 0.7 }))
      )
      .render(container, { w: 860, h: 370 });

    return container;
  },
};
