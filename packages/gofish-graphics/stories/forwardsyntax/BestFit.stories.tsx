import type { Meta, StoryObj } from "@storybook/html";
import { initializeContainer } from "../helper";
import { seafood } from "../../src/data/catch";
import {
  atLeast,
  bestFit,
  blank,
  chart,
  chunk,
  circle,
  Cost,
  datum,
  derive,
  firstFit,
  fr,
  layer,
  rect,
  repeat,
  scatter,
  Slack,
  spread,
  stack,
  text,
} from "../../src/lib";

// `bestFit([a, b, c])` is a choice whose alternatives are compared by the
// `minimize` of the chart around it, and `wrap` is a `bestFit` over every way to
// break a row. Each group of stories renders one spec at a few sizes, so the
// switch shows.
const meta: Meta = { title: "Forward Syntax/Best Fit" };
export default meta;

const show = (spec: () => any, w: number, h: number) => () => {
  const container = initializeContainer();
  spec().render(container, { w, h });
  return container;
};

/** Fish caught, by species. */
const fish = [
  { species: "Bluegill", count: 46 },
  { species: "Largemouth bass", count: 31 },
  { species: "Channel catfish", count: 24 },
  { species: "Yellow perch", count: 38 },
  { species: "Rainbow trout", count: 17 },
  { species: "Northern pike", count: 9 },
];

// ─── Circles in a row or a column ────────────────────────────────────────
// The circles share one scale, the largest that fits. Which of the two leaves
// them larger depends on the room. `firstFit` draws the row wherever it fits,
// and a row that can shrink always does.

const circles = [46, 31, 24].map((n) =>
  circle({ r: datum(n), fill: "steelblue" })
);
const rowOrColumn = [
  spread({ dir: "x", spacing: 8 }, circles),
  spread({ dir: "y", spacing: 8 }, circles),
];

export const CirclesWide: StoryObj = {
  render: show(() => layer([bestFit(rowOrColumn)]), 400, 140),
};
export const CirclesTall: StoryObj = {
  render: show(() => layer([bestFit(rowOrColumn)]), 140, 400),
};
export const CirclesWideFirstFit: StoryObj = {
  render: show(() => layer([firstFit(rowOrColumn)]), 400, 140),
};
export const CirclesTallFirstFit: StoryObj = {
  render: show(() => layer([firstFit(rowOrColumn)]), 140, 400),
};

// ─── Axis labels that wrap, slant or stand ───────────────────────────────
// Wide, every name is on one row. Narrower, the names wrap. Narrower still,
// they slant. The first that fits is drawn.

const labelAngles = [{ wrap: true }, { angle: -45 }, { angle: -90 }];
const axisLabels = (label: any = firstFit(labelAngles), minimize?: Cost.Cost) =>
  chart(fish, { minimize, axes: { x: { label } } })
    .flow(spread({ by: "species", dir: "x" }))
    .mark(rect({ h: "count", fill: "steelblue" }).label("count"));

export const AxisLabelsWide: StoryObj = {
  render: show(axisLabels, 690, 190),
};
export const AxisLabelsMedium: StoryObj = {
  tags: ["gallery"],
  parameters: {
    gallery: {
      title: "Wrapped Axis Labels",
      description:
        "Names under the bars that wrap onto more rows, slant where they do not fit that way, and stand on end where they do not slant either.",
    },
  },
  render: () => {
    const container = initializeContainer();
    axisLabels().render(container, { w: 460, h: 190 });
    return container;
  },
};
export const AxisLabelsNarrow: StoryObj = {
  render: show(axisLabels, 270, 190),
};

// The best of the three, with the fewest rows ahead of the longest bars: the
// names slant where they would wrap.
export const AxisLabelsFewestRows: StoryObj = {
  render: show(
    () =>
      axisLabels(bestFit(labelAngles), [
        Cost.overflow(),
        Cost.overlap(),
        Cost.rows(),
        Cost.shrink(),
      ]),
    460,
    190
  ),
};

// ─── Labels with space between them ──────────────────────────────────────
// `spacing` is the least distance between two labels.

const besideLabels = (spacing: number) =>
  chart(fish, {
    axes: { y: { label: { wrap: true, spacing: atLeast(spacing) } } },
  })
    .flow(spread({ by: "species", dir: "y" }))
    .mark(
      rect({ w: "count", fill: "steelblue" }).label("count", {
        placement: "outset-right",
      })
    );

export const BesideLabelsClose: StoryObj = {
  render: show(() => besideLabels(2), 230, 180),
};
export const BesideLabelsApart: StoryObj = {
  render: show(() => besideLabels(10), 230, 180),
};
export const BesideLabelsTall: StoryObj = {
  render: show(() => besideLabels(10), 230, 250),
};

// ─── Labels inside the bars or after them ────────────────────────────────
// `by: "species"` is one decision per bar. The bars share one scale.

const insideLabels = () =>
  chart(fish, { axes: false })
    .flow(spread({ by: "species", dir: "y", spacing: 6 }))
    .mark(
      rect({ w: "count", fill: "steelblue" }).label("species", {
        placement: bestFit(["inset-left", "outset-right"], { by: "species" }),
      })
    );

export const InsideLabelsWide: StoryObj = {
  render: show(insideLabels, 420, 156),
};
export const InsideLabelsMedium: StoryObj = {
  tags: ["gallery"],
  parameters: {
    gallery: {
      title: "Labels Inside or After Bars",
      description:
        "Each name goes inside its bar where it fits and after the bar where it does not, on one shared scale.",
    },
  },
  render: () => {
    const container = initializeContainer();
    insideLabels().render(container, { w: 260, h: 156 });
    return container;
  },
};
export const InsideLabelsNarrow: StoryObj = {
  render: show(insideLabels, 150, 156),
};

// ─── A waffle with the largest cells ─────────────────────────────────────
// A cell is a square one `fr` wide, and the wrap finds the largest `fr` at
// which the rows fit. The `inset` draws the cells 1 px apart.

const waffleFish = [
  { species: "Bluegill", count: 31 },
  { species: "Largemouth bass", count: 24 },
  { species: "Channel catfish", count: 18 },
];
const waffle = () =>
  chart(waffleFish, { legend: false })
    .flow(
      derive((rows) => rows.flatMap((d) => repeat(d, "count"))),
      spread({ dir: "x", spacing: 0, wrap: true })
    )
    .mark(
      layer({ w: fr(1), aspectRatio: 1 }, [
        rect({ fill: "species", inset: 0.5 }),
      ])
    );

export const WaffleWide: StoryObj = { render: show(waffle, 360, 180) };
export const WaffleTall: StoryObj = { render: show(waffle, 180, 240) };
export const WaffleShort: StoryObj = { render: show(waffle, 420, 80) };

// ─── A waffle with a number axis ─────────────────────────────────────────
// A cell is `cols` counts tall, because its row holds `cols` cells. The rows
// stack like any bar, so the y axis is the usual one. An `inset` is only drawn,
// so the cells stay on the axis.

const waffleAxis = (cols: number) =>
  chart(seafood, { axes: true })
    .flow(
      spread({ by: "lake", spacing: 12, dir: "x" }),
      derive((rows) => rows.flatMap((d) => repeat(d, "count"))),
      stack({ by: chunk(cols), dir: "y", axes: false }),
      stack({ dir: "x", axes: false })
    )
    .mark(
      layer({ h: datum(cols), aspectRatio: 1 }, [
        rect({ fill: "species", inset: 0.5 }),
      ])
    );
const waffleAxisFit = () =>
  layer([firstFit([12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1], waffleAxis)]);

export const WaffleAxisWide: StoryObj = {
  tags: ["gallery"],
  parameters: {
    gallery: {
      title: "Waffle With a Number Axis",
      description:
        "Fish caught in each lake as square cells, with as many cells in a row as fit and an ordinary axis beside them.",
    },
  },
  render: () => {
    const container = initializeContainer();
    waffleAxisFit().render(container, { w: 620, h: 260 });
    return container;
  },
};
export const WaffleAxisMedium: StoryObj = {
  render: show(waffleAxisFit, 420, 260),
};
export const WaffleAxisNarrow: StoryObj = {
  render: show(waffleAxisFit, 340, 260),
};

// ─── A quantile dot plot ─────────────────────────────────────────────────
// Minutes until the bus comes, as 50 equally likely times. A dot is as wide
// as its bin, and the widest bins whose dots fit are drawn.

// The times are the quantiles of a lognormal with median 11.
const buses = [
  4.87, 5.7, 6.19, 6.56, 6.88, 7.16, 7.42, 7.65, 7.88, 8.09, 8.29, 8.49, 8.69,
  8.88, 9.06, 9.25, 9.43, 9.61, 9.79, 9.98, 10.16, 10.34, 10.53, 10.71, 10.9,
  11.1, 11.29, 11.49, 11.7, 11.91, 12.13, 12.35, 12.59, 12.83, 13.08, 13.35,
  13.63, 13.93, 14.25, 14.59, 14.96, 15.36, 15.81, 16.32, 16.9, 17.59, 18.44,
  19.56, 21.25, 24.83,
].map((minutes) => ({ minutes }));
const dots = (width: number) =>
  chart(buses, { axes: { x: true } })
    .flow(
      // Each time moves to the middle of its bin.
      derive((rows) =>
        rows.map((d) => ({
          minutes: (Math.floor(d.minutes / width) + 0.5) * width,
        }))
      ),
      scatter({ by: "minutes", x: "minutes", alignment: "end" }),
      spread({ dir: "y", spacing: 0 })
    )
    .mark(circle({ w: datum(width), fill: "steelblue" }));
// 3, 2.9, ..., 0.2 minutes
const binWidths = Array.from({ length: 29 }, (_, i) => (30 - i) / 10);
const quantileDots = () => layer([firstFit(binWidths, dots)]);

export const QuantileDotsWide: StoryObj = {
  tags: ["gallery"],
  parameters: {
    gallery: {
      title: "Quantile Dot Plot",
      description:
        "Minutes until the bus comes, as 50 equally likely times, with the largest dots whose stacks fit.",
    },
  },
  render: () => {
    const container = initializeContainer();
    quantileDots().render(container, { w: 420, h: 170 });
    return container;
  },
};
export const QuantileDotsNarrow: StoryObj = {
  render: show(quantileDots, 240, 170),
};
export const QuantileDotsShort: StoryObj = {
  render: show(quantileDots, 420, 90),
};

// ─── The largest type that fits ──────────────────────────────────────────

const largestType = (w: number, h: number) =>
  text({
    text: "Fish caught in six lakes",
    w,
    h,
    font: { size: fr(1) },
    wrap: true,
  });

export const LargestTypeWide: StoryObj = {
  render: show(() => largestType(330, 110), 330, 110),
};
export const LargestTypeSquare: StoryObj = {
  render: show(() => largestType(150, 150), 150, 150),
};

// ─── A flex row whose text wraps ─────────────────────────────────────────
// Shares of 1, 2 and 1. Each text wraps to the width its share gets.

const flexRow = (w: number) =>
  spread({ dir: "x", spacing: 8, w }, [
    text({ text: "Bluegill", w: fr(1), wrap: true }),
    text({ text: "Largemouth bass and rainbow trout", w: fr(2), wrap: true }),
    text({ text: "Northern pike", w: fr(1), wrap: true }),
  ]);

export const FlexRowWide: StoryObj = {
  render: show(() => flexRow(600), 600, 60),
};
export const FlexRowNarrow: StoryObj = {
  render: show(() => flexRow(320), 320, 60),
};

// ─── A justified paragraph ───────────────────────────────────────────────
// A gap would like to be 6.6 px, can go down to 3.3, and grows as far as it
// has to. The cost is Knuth and Plass's, which TeX uses.

const words = (
  "A line of text is a row of words with a spring between each two. The row " +
  "picks how far its springs move so that it fills the room it has, which is " +
  "how a flex row shares what is left over, and how a chart picks the scale " +
  "of its axis."
).split(" ");
const paragraph = (w: number) =>
  layer({ w, minimize: [Cost.overflow(), Cost.badness({ ideal: 6.6 })] }, [
    spread(
      { dir: "x", spacing: atLeast(3.3), slack: Slack.even(), wrap: true },
      words.map((word) => text({ text: word }))
    ),
  ]);

export const ParagraphWide: StoryObj = {
  render: show(() => paragraph(560), 560, 70),
};
export const ParagraphMedium: StoryObj = {
  tags: ["gallery"],
  parameters: {
    gallery: {
      title: "Justified Paragraph",
      description:
        "Words with a loose gap between each two, broken into rows the way TeX breaks a paragraph.",
    },
  },
  render: () => {
    const container = initializeContainer();
    paragraph(330).render(container, { w: 330, h: 110 });
    return container;
  },
};
export const ParagraphNarrow: StoryObj = {
  render: show(() => paragraph(230), 230, 150),
};

// ─── Code that breaks where it must ──────────────────────────────────────
// A call goes on one row, or in a column: its opening, its arguments and its
// closing. The fewest rows win, so a call breaks only when it has to.

type Expr = string | { name: string; args: Expr[] };

const word = (s: string) =>
  text({ text: s, font: { family: "monospace", size: 11 } });
const row = (items: any[]) => spread({ dir: "x", spacing: 0 }, items);
const column = (items: any[]) =>
  spread({ dir: "y", spacing: 0, alignment: "start" }, items);
const comma = (items: Expr[], i: number) => (i < items.length - 1 ? "," : "");
const inline = (e: Expr): string =>
  typeof e === "string" ? e : `${e.name}(${e.args.map(inline).join(", ")})`;

// `after` is what has to follow on the last row, e.g., a comma.
const code = (e: Expr, after = ""): any =>
  typeof e === "string"
    ? word(e + after)
    : bestFit([
        word(inline(e) + after),
        column([
          word(`${e.name}(`),
          row([
            blank({ w: 13 }),
            column(e.args.map((x, i) => code(x, comma(e.args, i)))),
          ]),
          word(`)${after}`),
        ]),
      ]);

const call = (name: string, ...args: Expr[]): Expr => ({ name, args });
const expression = call(
  "chart",
  "fish",
  call("spread", "species", "x"),
  call("rect", call("height", "count"), call("fill", "lake", "blues"))
);
const codeAt = (w: number) => layer({ w }, [code(expression)]);

export const CodeWide: StoryObj = { render: show(() => codeAt(490), 490, 20) };
export const CodeMedium: StoryObj = {
  render: show(() => codeAt(290), 290, 80),
};
export const CodeNarrow: StoryObj = {
  render: show(() => codeAt(160), 160, 130),
};

// ─── Small multiples in a row or a column ────────────────────────────────
// This layer brings a term of its own to minimize, for the shape of a panel. It
// charges nothing for a square one, and more the further it is from square.

const square: Cost.CostTerm = {
  box: ({ root, width, height }) =>
    root ? 0 : Math.abs(Math.log(width / height)),
};
const panel = (lake: string) =>
  chart(
    seafood
      .filter((d) => d.lake === lake)
      .map((d) => ({ ...d, species: d.species.slice(0, 3) })),
    { axes: true }
  )
    .flow(spread({ by: "species", dir: "x", spacing: 4 }))
    .mark(rect({ h: "count", fill: "steelblue" }));
const lakes = ["Lake A", "Lake B", "Lake C"];
const panels = () =>
  layer({ minimize: [Cost.overflow(), Cost.overlap(), square] }, [
    bestFit([
      spread({ dir: "x", spacing: 24 }, lakes.map(panel)),
      spread({ dir: "y", spacing: 24 }, lakes.map(panel)),
    ]),
  ]);

export const PanelsRow: StoryObj = { render: show(panels, 620, 190) };
export const PanelsColumn: StoryObj = { render: show(panels, 480, 620) };
