import type { Meta, StoryObj } from "@storybook/html";
import { initializeContainer } from "../helper";
import { seafood } from "../../src/data/catch";
import {
  atop,
  chart,
  circle,
  Color,
  Coord,
  ellipse,
  layer,
  Pattern,
  polygon,
  rect,
  spread,
  stack,
  text,
} from "../../src/lib";

const meta: Meta = { title: "Forward Syntax/Patterns" };
export default meta;

const counts = [
  { cat: "a", count: 30 },
  { cat: "b", count: 80 },
  { cat: "c", count: 55 },
  { cat: "d", count: 72 },
];

const catches = [
  { lake: "Erie", kind: "wild", count: 30 },
  { lake: "Erie", kind: "farmed", count: 20 },
  { lake: "Huron", kind: "wild", count: 45 },
  { lake: "Huron", kind: "farmed", count: 35 },
  { lake: "Ontario", kind: "wild", count: 25 },
  { lake: "Ontario", kind: "farmed", count: 50 },
  { lake: "Superior", kind: "wild", count: 40 },
  { lake: "Superior", kind: "farmed", count: 15 },
];

const methods = [
  { region: "North", method: "net", count: 42 },
  { region: "North", method: "line", count: 28 },
  { region: "North", method: "trap", count: 18 },
  { region: "South", method: "net", count: 30 },
  { region: "South", method: "line", count: 40 },
  { region: "South", method: "trap", count: 22 },
  { region: "East", method: "net", count: 25 },
  { region: "East", method: "line", count: 20 },
  { region: "East", method: "trap", count: 35 },
];

// Every member of the family, each on a square.
export const Grid: StoryObj = {
  render: () => {
    const container = initializeContainer();
    const swatch = (fill: any, name: string) =>
      spread({ dir: "y", spacing: 6, alignment: "middle" }, [
        rect({ w: 64, h: 64, fill, stroke: "black", strokeWidth: 1 }),
        text({ text: name, fontSize: 12 }),
      ]);
    spread({ dir: "x", spacing: 16 }, [
      swatch(Pattern.lines, "lines"),
      swatch(Pattern.lines({ angle: -45 }), "angle -45"),
      swatch(Pattern.lines({ angle: 0, gap: 4 }), "angle 0"),
      swatch(Pattern.cross, "cross"),
      swatch(Pattern.cross({ angle: 0, gap: 8 }), "cross 0"),
      swatch(Pattern.dots, "dots"),
      swatch(Pattern.dots({ gap: 8, r: 2 }), "dots r 2"),
      swatch(Pattern.solid({ color: "steelblue" }), "solid"),
      swatch(
        Pattern.lines({ color: "white", background: "black", width: 2 }),
        "background"
      ),
    ]).render(container, { w: 820, h: 120 });
    return container;
  },
};

// Bars that touch share one pattern per kind. The pattern is anchored to the
// page, so a hatch runs unbroken from one bar into its neighbor.
export const StackedBars: StoryObj = {
  tags: ["gallery"],
  parameters: {
    gallery: {
      title: "Hatched Stacked Bars",
      description:
        "Wild and farmed catch in four lakes as stacked bars told apart by hatching and dots instead of color, so the chart reads in black and white.",
    },
  },
  render: () => {
    const container = initializeContainer();
    chart(catches, {
      w: 360,
      h: 260,
      scales: { discrete: { color: Color.palette({
        wild: Pattern.lines({ gap: 7 }),
        farmed: Pattern.dots({ gap: 6, r: 1.5 }),
      }) } },
    })
      .flow(
        spread({ by: "lake", dir: "x", spacing: 0 }),
        stack({ by: "kind", dir: "y" })
      )
      .mark(rect({ h: "count", fill: "kind", stroke: "black", strokeWidth: 1 }))
      .render(container);
    return container;
  },
};

// A palette of patterns, Cogra-style: three fishing methods in black and
// white, and a legend that draws each swatch with its pattern.
export const Palette: StoryObj = {
  tags: ["gallery"],
  parameters: {
    gallery: {
      title: "Pattern Palette",
      description:
        "Catch by fishing method in three regions, drawn in black and white with one pattern per method and a legend that shows each pattern.",
    },
  },
  render: () => {
    const container = initializeContainer();
    chart(methods, {
      w: 360,
      h: 260,
      scales: { discrete: { color: Color.palette([
        Pattern.lines({ gap: 5 }),
        Pattern.cross({ angle: 0, gap: 7 }),
        Pattern.dots({ gap: 5, r: 1.2 }),
      ]) } },
    })
      .flow(
        spread({ by: "region", dir: "x", spacing: 24 }),
        spread({ by: "method", dir: "x", spacing: 2 })
      )
      .mark(
        rect({ h: "count", fill: "method", stroke: "black", strokeWidth: 1 })
      )
      .render(container);
    return container;
  },
};

// Color by one field, pattern by another: the lake picks the color of the
// lines, the kind picks the pattern.
export const ColorAndPattern: StoryObj = {
  tags: ["gallery"],
  parameters: {
    gallery: {
      title: "Color and Pattern",
      description:
        "Stacked catch by lake, where the lake sets the color and hatched or dotted fills tell wild fish from farmed fish.",
    },
  },
  render: () => {
    const container = initializeContainer();
    chart(catches, { w: 360, h: 260 })
      .flow(
        spread({ by: "lake", dir: "x", spacing: 8 }),
        stack({ by: "kind", dir: "y" })
      )
      .mark((d: any, k?: any, ctx?: any) =>
        rect({
          h: "count",
          fill:
            d[0].kind === "wild"
              ? Pattern.lines({ color: "lake", width: 2, gap: 6 })
              : Pattern.dots({ color: "lake", r: 1.5, gap: 5 }),
          stroke: "lake",
          strokeWidth: 1,
        })(d, k, ctx)
      )
      .render(container);
    return container;
  },
};

// A pattern in polar coordinates: the wedges bend, the hatch does not.
export const Polar: StoryObj = {
  render: () => {
    const container = initializeContainer();
    chart(counts, {
      coord: Coord.clock(),
      w: 300,
      h: 300,
      scales: { discrete: { color: Color.palette([
        Pattern.lines,
        Pattern.cross({ angle: 0, gap: 8 }),
        Pattern.dots,
        Pattern.lines({ angle: -45, gap: 4 }),
      ]) } },
    })
      .flow(stack({ by: "cat", dir: "x" }))
      .mark(rect({ w: "count", fill: "cat", stroke: "black", strokeWidth: 1 }))
      .render(container);
    return container;
  },
};

// Any mark as the unit: a ring, repeated.
export const RepeatCustomUnit: StoryObj = {
  render: () => {
    const container = initializeContainer();
    chart(counts, { w: 320, h: 220 })
      .flow(spread({ by: "cat", dir: "x" }))
      .mark(
        rect({
          h: "count",
          fill: Pattern.repeat(
            circle({ r: 3.5, fill: "none", stroke: "teal", strokeWidth: 1 }),
            { spacing: 2 }
          ),
          stroke: "teal",
          strokeWidth: 1,
        })
      )
      .render(container);
    return container;
  },
};

// A palette that holds a repeated mark beside a named pattern.
export const PaletteRepeat: StoryObj = {
  render: () => {
    const container = initializeContainer();
    chart(catches, {
      w: 360,
      h: 260,
      scales: { discrete: { color: Color.palette([
        Pattern.repeat(circle({ r: 2, fill: "black" }), { spacing: 3 }),
        Pattern.lines({ gap: 5 }),
      ]) } },
    })
      .flow(spread({ by: "lake", dir: "x", spacing: 8 }), stack({ by: "kind", dir: "y" }))
      .mark(rect({ h: "count", fill: "kind", stroke: "black", strokeWidth: 1 }))
      .render(container);
    return container;
  },
};

// A pattern on a stroke: a wide outline painted with hatching.
export const Stroke: StoryObj = {
  render: () => {
    const container = initializeContainer();
    chart(counts, { w: 320, h: 220 })
      .flow(spread({ by: "cat", dir: "x", spacing: 16 }))
      .mark(
        rect({
          h: "count",
          fill: "white",
          stroke: Pattern.lines({ gap: 4 }),
          strokeWidth: 8,
        })
      )
      .render(container);
    return container;
  },
};

// A pattern stroke beside any fill: a data color (a, b), or another
// pattern (c, d).
export const FillAndStroke: StoryObj = {
  render: () => {
    const container = initializeContainer();
    chart(counts, { w: 320, h: 220 })
      .flow(spread({ by: "cat", dir: "x", spacing: 16 }))
      .mark((d: any, k?: any, ctx?: any) =>
        rect({
          h: "count",
          fill: d[0].count < 60 ? "cat" : Pattern.dots,
          stroke: Pattern.lines({ gap: 4 }),
          strokeWidth: 8,
        })(d, k, ctx)
      )
      .render(container);
    return container;
  },
};

// A pattern fills text as it fills a shape.
export const PatternText: StoryObj = {
  render: () => {
    const container = initializeContainer();
    chart(counts.slice(0, 1), { w: 320, h: 100, axes: false })
      .mark(
        text({
          text: "GoFish",
          fontSize: 72,
          fontWeight: "bold",
          fill: Pattern.lines({ gap: 3, width: 1.5 }),
        })
      )
      .render(container);
    return container;
  },
};

// A label on a patterned bar picks its color against the pattern's
// background: white on black, black on the paper.
export const Labeled: StoryObj = {
  render: () => {
    const container = initializeContainer();
    chart(counts, { w: 320, h: 220 })
      .flow(spread({ by: "cat", dir: "x" }))
      .mark((d: any, k?: any, ctx?: any) =>
        rect({
          h: "count",
          fill:
            d[0].count > 60
              ? Pattern.lines({ color: "#888", background: "black", width: 2 })
              : Pattern.dots({ color: "#bbb" }),
        }).label("count", { placement: "center" })(d, k, ctx)
      )
      .render(container);
    return container;
  },
};

// What `Pattern.dots` means, written by hand: a grid of copies clipped to
// the bar with `atop`, whose first operand only gives the box. The copies
// must be counted by hand to cover the tallest bar; the pattern needs no
// count.
const DOT_GAP = 6;
const dotsGrid = (cols: number, rows: number) =>
  layer(
    Array.from({ length: rows * cols }, (_, i) =>
      circle({
        cx: DOT_GAP / 2 + (i % cols) * DOT_GAP,
        cy: DOT_GAP / 2 + Math.floor(i / cols) * DOT_GAP,
        r: 1,
        fill: "black",
      })
    )
  );
export const AtopEquivalence: StoryObj = {
  render: () => {
    const container = initializeContainer();
    const bars = (mark: any) =>
      chart(counts, { w: 240, h: 200 })
        .flow(spread({ by: "cat", dir: "x" }))
        .mark(mark);
    layer([
      spread({ dir: "x", spacing: 40 }, [
        bars(rect({ h: "count", fill: Pattern.dots({ anchor: "box" }) })),
        bars(
          atop([rect({ h: "count", fill: "black" }).hidden(), dotsGrid(10, 34)])
        ),
      ]),
    ]).render(container, { w: 640, h: 260 });
    return container;
  },
};

// A stratigraphic column: the beds of a section, oldest at the bottom, each as
// tall as it is thick and drawn in its rock's conventional lithology pattern.
// The column's width follows grain size, so the resistant coarse beds stand
// out to the right as they do in a weathered outcrop.
const strata = [
  { bed: 1, rock: "conglomerate", thickness: 6, grain: 5 },
  { bed: 2, rock: "sandstone", thickness: 14, grain: 4 },
  { bed: 3, rock: "shale", thickness: 9, grain: 1 },
  { bed: 4, rock: "coal", thickness: 2, grain: 1 },
  { bed: 5, rock: "shale", thickness: 6, grain: 1 },
  { bed: 6, rock: "sandstone", thickness: 8, grain: 4 },
  { bed: 7, rock: "limestone", thickness: 16, grain: 3 },
  { bed: 8, rock: "shale", thickness: 5, grain: 1 },
  { bed: 9, rock: "limestone", thickness: 10, grain: 3 },
];

/** Pebbles: two rounded stones of different size. */
const pebbles = layer([
  circle({ cx: 4, cy: 4, r: 3.5, fill: "white", stroke: "black", strokeWidth: 1 }),
  circle({ cx: 12, cy: 9, r: 2.5, fill: "white", stroke: "black", strokeWidth: 1 }),
]);
/** Shale: short dashes in staggered rows. */
const dashes = layer([
  rect({ x: 0, y: 0, w: 7, h: 1, fill: "black" }),
  rect({ x: 6, y: 4, w: 7, h: 1, fill: "black" }),
]);
/** Limestone: brickwork, each row half a brick off the one below. */
const bricks = layer([
  rect({ x: 0, y: 0, w: 16, h: 0.8, fill: "black" }),
  rect({ x: 0, y: 0, w: 0.8, h: 5, fill: "black" }),
  rect({ x: 0, y: 5, w: 16, h: 0.8, fill: "black" }),
  rect({ x: 8, y: 5, w: 0.8, h: 5, fill: "black" }),
]);

export const StratigraphicColumn: StoryObj = {
  tags: ["gallery"],
  parameters: {
    gallery: {
      title: "Stratigraphic Column",
      description:
        "A stratigraphic column of a sedimentary section, each bed as tall as it is thick and filled with the geologist's pattern for its rock: pebbles, sand dots, shale dashes, limestone bricks and black coal.",
    },
  },
  render: () => {
    const container = initializeContainer();
    chart(strata, {
      w: 200,
      h: 420,
      axes: { x: false, y: { title: "m" } },
      scales: { discrete: { color: Color.palette({
        conglomerate: Pattern.repeat(pebbles, { spacing: 1 }),
        sandstone: Pattern.dots({ gap: 5, r: 1 }),
        shale: Pattern.repeat(dashes, { spacing: 2 }),
        coal: Pattern.solid({ color: "black" }),
        limestone: Pattern.repeat(bricks),
      }) } },
    })
      .flow(stack({ by: "bed", dir: "y", alignment: "start" }))
      .mark(
        rect({
          h: "thickness",
          w: "grain",
          fill: "rock",
          stroke: "black",
          strokeWidth: 1,
        })
      )
      .render(container);
    return container;
  },
};

// Actual against projected: the years that have happened are solid, the
// forecast years are hatched in the same color, the usual way to mark values
// that are not yet measured.
const sales = [
  { year: "2018", value: 21, status: "actual" },
  { year: "2019", value: 24, status: "actual" },
  { year: "2020", value: 22, status: "actual" },
  { year: "2021", value: 27, status: "actual" },
  { year: "2022", value: 31, status: "actual" },
  { year: "2023", value: 34, status: "actual" },
  { year: "2024", value: 38, status: "actual" },
  { year: "2025", value: 41, status: "projected" },
  { year: "2026", value: 45, status: "projected" },
  { year: "2027", value: 48, status: "projected" },
  { year: "2028", value: 52, status: "projected" },
];

export const ActualVersusProjected: StoryObj = {
  tags: ["gallery"],
  parameters: {
    gallery: {
      title: "Actual Versus Projected",
      description:
        "Yearly values as bars, solid for the years already measured and hatched in the same blue for the years that are only forecast.",
    },
  },
  render: () => {
    const container = initializeContainer();
    chart(sales, {
      w: 440,
      h: 260,
      scales: { discrete: { color: Color.palette({
        actual: Pattern.solid({ color: "#2f6690" }),
        projected: Pattern.lines({ color: "#2f6690", gap: 5, width: 1.5 }),
      }) } },
    })
      .flow(spread({ by: "year", dir: "x", spacing: 6 }))
      .mark(
        rect({ h: "value", fill: "status", stroke: "#2f6690", strokeWidth: 1.5 })
      )
      .render(container);
    return container;
  },
};

// Pictogram bars, in the Isotype manner: each bar is a row of little fish,
// as long as the lake's catch, and one fish stands for 10 caught. The pattern
// starts at each bar's corner, so every row begins with a whole fish; a row
// ends wherever its catch does, often partway through a fish.
//
// The sizes are matched by hand: the count axis runs 0 to 140 over 420
// pixels, so 10 caught are 30 pixels, and the fish (26 wide) plus its gap (4)
// is 30 pixels. A tile cannot yet be sized in data units (#1454), so a
// different chart width or axis range needs new sizes here.
const fish = layer([
  ellipse({ x: 0, y: 0, w: 20, h: 13, fill: "#1d4e89" }),
  polygon({ points: [[17, 6.5], [26, 0], [26, 13]], fill: "#1d4e89" }),
  circle({ cx: 5.5, cy: 5, r: 1.5, fill: "white" }),
]);

export const Pictogram: StoryObj = {
  tags: ["gallery"],
  parameters: {
    gallery: {
      title: "Fish Pictogram Bars",
      description:
        "Fish caught in six lakes as bars drawn as rows of little fish, in the manner of Isotype, where one fish stands for 10 caught and the last fish in a row is cut where the catch ends.",
    },
  },
  render: () => {
    const container = initializeContainer();
    chart(seafood, { w: 420, h: 190 })
      .flow(spread({ by: "lake", dir: "y", spacing: 22 }))
      .mark(
        rect({
          w: "count",
          h: 13,
          fill: Pattern.repeat(fish, { spacing: [4, 0], anchor: "box" }),
        })
      )
      .render(container);
    return container;
  },
};
