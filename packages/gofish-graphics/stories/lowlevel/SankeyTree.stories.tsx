import type { Meta, StoryObj } from "@storybook/html";
import { initializeContainer } from "../helper";
import { titanic } from "../../src/data/titanic";
import {
  anchor,
  chart,
  Color,
  flow,
  fr,
  group,
  layer,
  rect,
  selectAll,
  spread,
  stack,
  ribbon,
} from "../../src/lib";
import { color6, gray, neutral } from "../../src/color";

const meta: Meta = {
  title: "Low Level Syntax/Sankey Tree",
};
export default meta;

const classColor = {
  First: color6[0],
  Second: color6[1],
  Third: color6[2],
  Crew: color6[3],
};

const sexColor: Record<string, string> = {
  Female: color6[4],
  Male: color6[5],
};

// A bar's anchor sets are named by the split they belong to: the set `bySex` is
// where a class bar splits by sex, and the left side of each sex bar.
export const Default: StoryObj = {
  tags: ["gallery"],
  parameters: {
    gallery: {
      title: "Sankey Tree",
      description:
        "A branching flow diagram where the width of each tapering band encodes the magnitude of a quantity as it splits across successive tiers.",
    },
  },
  render: () => {
    const container = initializeContainer();

    const splitBy = (by: string) =>
      flow(stack({ by, dir: "y" })).anchor({ at: "x-end", size: "count" });
    const wholeSide = anchor({ at: "x-start", size: fr(1) });

    const tiers = { dir: "x", spacing: 64, alignment: "middle" } as const;
    const branches = (by: string, spacing: number) =>
      spread({ by, dir: "y", spacing, reverse: true });

    const bar = { w: 40, h: "count" };
    const fate = (d: { sex: string; survived: string }) =>
      d.survived === "No" ? gray : sexColor[d.sex];

    const total = rect({ ...bar, fill: neutral })
      .anchors({ byClass: splitBy("class") })
      .name("bars");
    const cls = rect({ ...bar, fill: "class" })
      .anchors({ byClass: wholeSide, bySex: splitBy("sex") })
      .name("bars");
    const sex = rect({ ...bar, fill: "sex" })
      .anchors({ bySex: wholeSide, bySurvived: splitBy("survived") })
      .name("bars");
    const survived = rect({ ...bar, fill: fate })
      .anchors({ bySurvived: wholeSide })
      .name("bars");

    const sexes = chart({ axes: false })
      .flow(branches("sex", 4))
      .mark(
        spread(tiers, [
          sex,
          chart({ axes: false }).flow(branches("survived", 8)).mark(survived),
        ])
      );
    const classes = chart({ axes: false })
      .flow(branches("class", 2))
      .mark(spread(tiers, [cls, sexes]));

    const band = { opacity: 0.7, blendMode: "multiply" } as const;

    layer(
      {
        scales: {
          class: { color: Color.palette(classColor) },
          sex: { color: Color.palette(sexColor) },
        },
      },
      [
        chart(titanic).mark(spread(tiers, [total, classes])),
        chart(selectAll("bars").byClass)
          .flow(group({ by: "class" }))
          .mark(ribbon({ ...band, fill: "class" })),
        chart(selectAll("bars").bySex)
          .flow(group({ by: "class" }), group({ by: "sex" }))
          .mark(ribbon({ ...band, fill: "sex" })),
        chart(selectAll("bars").bySurvived)
          .flow(
            group({ by: "class" }),
            group({ by: "sex" }),
            group({ by: "survived" })
          )
          .mark(ribbon({ ...band, fill: fate })),
      ]
    ).render(container, { h: 306.1, axes: false, legend: false });
    return container;
  },
};
