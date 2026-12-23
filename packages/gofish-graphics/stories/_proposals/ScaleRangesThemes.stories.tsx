// Throwaway prototype pictures for the scale-ranges / themes proposal.
// Each story draws, with today's API and literal values, the picture the
// PROPOSED spelling (in the comment above it) would produce. Not shipped.
import type { Meta, StoryObj } from "@storybook/html";
import { initializeContainer } from "../helper";
import {
  chart,
  spread,
  stack,
  rect,
  text,
  field,
  Color,
  layer,
  line,
  position,
  scatter,
  circle,
  partition,
  Binning,
  Constraint,
  Unit,
  typed,
  Trait,
  Tone,
  Theme,
  TextStyle,
  Font,
} from "../../src/lib";
import type { TypedOptions } from "../../src/lib";
import { penguins } from "../../src/data/penguins";
import { seafood } from "../../src/data/catch";
import { countryPopulations } from "../../src/data/countryPopulations";
import { gapminderCountries } from "../../src/data/gapminderCountries";
import { hierarchy, treemap, treemapSquarify } from "d3-hierarchy";

const meta: Meta = {
  title: "Proposals/Scale Ranges Themes",
};
export default meta;

// ─── A. Text styles ──────────────────────────────────────────────────────────

/** A titled figure: every text names a text style and a tone, and no font
 *  size is written. The axes and the bar labels read the same styles. The
 *  page color is the container's background, set by hand: a theme draws no
 *  page yet. */
const seafoodFigure = (scales: object, w: number, page?: string) => {
  const container = initializeContainer();
  container.style.display = "inline-block";
  if (page) {
    container.style.background = page;
    container.style.padding = "16px";
  }
  layer({ scales }, [
    spread({ dir: "y", spacing: 6, alignment: "start" }, [
      text({
        text: "Seafood catch by lake",
        font: TextStyle("title"),
        fill: Tone("ink"),
      }),
      text({
        text: "Fish counted in six lakes, by species",
        font: TextStyle("subtitle"),
        fill: Tone("muted"),
      }),
      chart(seafood, { w, h: 260 })
        .flow(
          // On the spread the label is one per lake (the bar's total).
          spread({ by: "lake", dir: "x" }).label(field("count").sum(), {
            placement: "outset-top",
            font: TextStyle("label"),
            color: Tone("ink"),
          }),
          stack({ by: "species", dir: "y" })
        )
        .mark(
          rect({
            h: "count",
            fill: "species",
            ...(page ? { stroke: Tone("background"), strokeWidth: 1 } : {}),
          })
        ),
      text({
        text: "Source: example data",
        font: TextStyle("caption"),
        fill: Tone("muted"),
      }),
    ]),
  ]).render(container);
  return container;
};

// The default theme: base 12; title 18 at weight 600, subtitle 14, body 12,
// label 11, caption 10.
export const TypeDefault: StoryObj = {
  render: () => seafoodFigure({}, 420),
};

// The same code; one statement makes the base 15, and every style, the
// axes' included, scales by 15/12.
export const TypeLarge: StoryObj = {
  render: () =>
    seafoodFigure(
      { textStyle: { font: Font.styles({ base: { size: 15 } }) } },
      520
    ),
};

// A print theme: Georgia for every style, warm tones, a print palette, and
// the bars outlined in the page color.
export const TypePrint: StoryObj = {
  render: () =>
    seafoodFigure(
      {
        tone: {
          color: Color.palette({
            ink: "#3b2a1e",
            muted: "#8a7c6d",
            accent: "#c27a54",
            background: "#f6f1e7",
          }),
        },
        textStyle: {
          font: Font.styles({ base: { family: "Georgia, serif" } }),
        },
        species: {
          color: Color.palette([
            "#5b7a8c",
            "#c9a35a",
            "#8c6d8a",
            "#c27a54",
            "#7d8f5c",
          ]),
        },
      },
      420,
      "#f6f1e7"
    ),
};

// ─── B. Data mapped onto roles ───────────────────────────────────────────────

const lakes = [...new Set(seafood.map((d) => d.lake))];
const lakeTotals = lakes.map((lake) => ({
  lake,
  count: seafood
    .filter((d) => d.lake === lake)
    .reduce((s, d) => s + d.count, 0),
}));
const maxTotal = Math.max(...lakeTotals.map((d) => d.count));
const totals = lakeTotals.map((d) => ({
  ...d,
  top: d.count === maxTotal ? "yes" : "no",
}));

/** The highlight, on the real API: the palette maps the data onto roles,
 *  and the theme spread into `scales` states the roles' colors. The dark
 *  stories draw the page in the theme's background tone (`background`). */
const highlight = (theme: object, background?: object) => {
  const container = initializeContainer();
  container.style.display = "inline-block";
  chart(totals, {
    w: 360,
    h: 220,
    ...(background !== undefined ? { background } : {}),
    scales: {
      ...theme,
      top: {
        color: Color.palette({ yes: Tone("accent"), no: Tone("muted") }),
      },
    },
  })
    .flow(spread({ by: "lake", dir: "x" }))
    .mark(
      rect({ h: "count", fill: "top" }).label("count", {
        placement: "outset-top",
        color: Tone("ink"),
      })
    )
    .render(container, { legend: false });
  return container;
};

export const HighlightLight: StoryObj = {
  render: () => highlight(Theme.light),
};

// ─── C. Ranges and `scales` together (real renders) ─────────────────────────

// Normal monthly rainfall in mm, rounded. Mumbai's monsoon is ten times
// wetter than anything Seattle or Phoenix gets.
const months = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
const monthly: Record<string, number[]> = {
  Mumbai: [1, 1, 0, 1, 11, 580, 800, 600, 340, 90, 15, 5],
  Seattle: [140, 90, 95, 70, 50, 40, 20, 25, 40, 90, 140, 135],
  Phoenix: [25, 25, 25, 7, 3, 0, 25, 25, 17, 15, 15, 22],
};
const cityRain = Object.entries(monthly).flatMap(([city, mm]) =>
  mm.map((rain, i) => ({ city, month: months[i], rain }))
);
const rainBlues = Color.gradient(["#eef4fa", "#08306b"]);

/** Presentation only: today the legend's top tick label hangs a few pixels
 *  above the SVG's top edge and is clipped. Let the SVG draw past its edge
 *  and give it room; nothing in the chart changes. */
const unclip = (container: HTMLElement) => {
  container.style.display = "inline-block";
  const apply = () =>
    container.querySelectorAll("svg").forEach((svg) => {
      svg.style.overflow = "visible";
      svg.style.margin = "8px 8px 8px 0";
    });
  new MutationObserver(apply).observe(container, { childList: true });
  apply();
};

// Shared, the default: one rain extent (0 to 800) for every strip, one
// legend; Seattle and Phoenix are nearly all pale.
export const RainShared: StoryObj = {
  render: () => {
    const container = initializeContainer();
    unclip(container);
    chart(cityRain, { scales: { rain: { color: rainBlues } } })
      .flow(spread({ by: "city", dir: "x", spacing: 24 }))
      .mark(
        chart({ axes: { y: { title: false } } })
          .flow(spread({ by: "month", dir: "y", spacing: 2 }))
          .mark(rect({ w: 56, h: 20, fill: "rain" }))
      )
      .render(container);
    return container;
  },
};

// Each city's strip owns its rain: each runs the whole gradient over its
// own extent, and draws its own legend.
export const RainOwn: StoryObj = {
  render: () => {
    const container = initializeContainer();
    unclip(container);
    chart(cityRain, { scales: { rain: { color: rainBlues } } })
      .flow(spread({ by: "city", dir: "x", spacing: 24 }))
      .mark(
        chart({
          scales: { rain: { domain: "independent" } },
          axes: { y: { title: false } },
        })
          .flow(spread({ by: "month", dir: "y", spacing: 2 }))
          .mark(rect({ w: 56, h: 20, fill: "rain" }))
      )
      .render(container);
    return container;
  },
};

export const HighlightDark: StoryObj = {
  render: () => highlight(Theme.dark, Tone("background")),
};

// The page with a margin: the record form of `background`, whose padding
// grows the page past the chart, so its labels clear the page's edge.
export const BackgroundPadded: StoryObj = {
  render: () =>
    highlight(Theme.dark, { fill: Tone("background"), padding: 12 }),
};

// ─── D. Text size that follows a data column (depth) ────────────────────────

/** A node's depth in the tree, a unit whose values a `Font.modular` range
 *  draws: depth 0 at `size`, each level `ratio` times the one above. */
const Depth = Unit("depth");
const depthFont = (size: number, ratio: number) => ({
  depth: { font: Font.modular({ size, ratio }) },
});

type Tree = { name: string; pop?: number; children?: Tree[] };
/** World > continent > region > country, from the bubble treemap data. */
const worldTree = (): Tree => {
  const byKey = <T,>(xs: T[], k: (x: T) => string) => {
    const m = new Map<string, T[]>();
    xs.forEach((x) => m.set(k(x), [...(m.get(k(x)) ?? []), x]));
    return [...m];
  };
  return {
    name: "World",
    children: byKey(countryPopulations, (d) => d.continent).map(([c, cs]) => ({
      name: c,
      children: byKey(cs, (d) => d.region).map(([r, rs]) => ({
        name: r,
        children: rs.map((d) => ({ name: d.country, pop: d.pop })),
      })),
    })),
  };
};

const measureCtx = document.createElement("canvas").getContext("2d")!;
const textWidth = (s: string, size: number) => {
  measureCtx.font = `${size}px system-ui, sans-serif`;
  return measureCtx.measureText(s).width;
};

/** PROTOTYPE: today's `tile` has one `padding` for every edge and every
 *  level, so it cannot leave a header strip sized by depth above each
 *  group's children. The treemap is laid out by hand with d3-hierarchy and
 *  drawn as positioned rects and texts in one `layer`; the header strips
 *  and the fit test repeat the modular rule (`size * ratio ** depth`) by
 *  hand. The texts' sizes come from the `depth` range. */
const nestedLevels = (size: number, ratio: number) => {
  const px = (depth: number) => size * ratio ** depth;
  const W = 860;
  const H = 560;
  const fills = ["#f4f4f6", "#e9edf3", "#dde5ef", "#ffffff"];
  const root = treemap<Tree>()
    .size([W - 1, H - 1])
    .tile(treemapSquarify)
    .paddingTop((n) => Math.ceil(px(n.depth) * 1.45) + 2)
    .paddingInner(3)
    .paddingRight(4)
    .paddingBottom(4)
    .paddingLeft(4)
    .round(true)(
    hierarchy(worldTree())
      .sum((d) => d.pop ?? 0)
      .sort((a, b) => b.value! - a.value!)
  );
  const marks: any[] = [];
  root.each((n) => {
    const w = n.x1 - n.x0;
    const h = n.y1 - n.y0;
    const leaf = !n.children;
    // A literal y in a layer reads top-down, as d3 does.
    marks.push(
      rect({
        x: n.x0,
        y: n.y0,
        w,
        h,
        fill: leaf ? "#ffffff" : fills[n.depth],
        stroke: leaf ? "#b9c3d1" : "#8792a3",
        strokeWidth: leaf ? 0.75 : 1,
      })
    );
    const pad = leaf ? 3 : 5;
    if (
      textWidth(n.data.name, px(n.depth)) + 2 * pad <= w &&
      px(n.depth) * 1.3 + 2 <= h
    )
      marks.push(
        text({
          x: n.x0 + pad,
          y: n.y0 + (leaf ? 2 : 3),
          text: n.data.name,
          font: Depth(n.depth),
          fill: leaf ? "#444" : "#1d2433",
        })
      );
  });
  const container = initializeContainer();
  container.style.display = "inline-block";
  layer({ scales: depthFont(size, ratio) }, marks).render(container, {
    w: W,
    h: H,
  });
  return container;
};

// depth 0 -> 20 px, 1 -> 16, 2 -> 12.8, 3 -> 10.2
export const NestedLevels: StoryObj = {
  render: () => nestedLevels(20, 0.8),
};

// The same figure; only the one statement changes.
// depth 0 -> 16 px, 1 -> 14.4, 2 -> 13.0, 3 -> 11.7
export const NestedLevelsTight: StoryObj = {
  render: () => nestedLevels(16, 0.9),
};

/** One outline column: a heading row, then its subtree, each row indented
 *  by depth. Today a row is a spread of a blank spacer (the indent) and a
 *  text, because a text in a spread takes no x offset of its own. */
const outlineRows = (node: Tree, depth: number): any[] => {
  const indent = Math.max(0, depth - 1) * 14;
  const row = spread({ dir: "x", spacing: 0, alignment: "end" }, [
    rect({ w: indent, h: 1, fill: "none" }),
    text({
      text: node.name,
      font: Depth(depth),
      fill: depth >= 3 ? "#444" : "#1d2433",
    }),
  ]);
  return [
    row,
    ...(node.children ?? []).flatMap((c) => outlineRows(c, depth + 1)),
  ];
};

// The same range on a second layout: an outline, one row per node.
export const NestedOutline: StoryObj = {
  render: () => {
    const world = worldTree();
    const container = initializeContainer();
    container.style.display = "inline-block";
    layer({ scales: depthFont(20, 0.8) }, [
      spread({ dir: "y", spacing: 8, alignment: "start" }, [
        text({ text: world.name, font: Depth(0), fill: "#1d2433" }),
        spread(
          { dir: "x", spacing: 36, alignment: "start" },
          world.children!.map((c) =>
            spread(
              { dir: "y", spacing: 3, alignment: "start" },
              outlineRows(c, 1)
            )
          )
        ),
      ]),
    ]).render(container);
    return container;
  },
};

// The theme's text styles, and the same styles stated as a modular scale
// from the smallest: each level 1.2 times the one below.
const STYLES = [
  "title",
  "subtitle",
  "legendTitle",
  "body",
  "fieldTitle",
  "dataLabel",
  "label",
  "caption",
];
export const TextLevelsLadder: StoryObj = {
  render: () => {
    const column = (head: string, scales: object) =>
      layer({ scales }, [
        spread({ dir: "y", spacing: 10, alignment: "start" }, [
          text({ text: head, font: TextStyle("label"), fill: "#767676" }),
          ...STYLES.map((style) =>
            text({ text: style, font: TextStyle(style), fill: "#1d2433" })
          ),
        ]),
      ]);
    const container = initializeContainer();
    container.style.display = "inline-block";
    spread({ dir: "x", spacing: 48, alignment: "start" }, [
      column("the theme", {}),
      column("Font.modular, ratio 1.2", {
        textStyle: { font: Font.modular({ size: 12 / 1.2 ** 4, ratio: 1.2 }) },
      }),
    ]).render(container);
    return container;
  },
};

// ─── D. A palette stated on each panel (real renders) ───────────────────────

// Three lakes, each with a different set of species, first seen in a
// different order.
const lakeSpecies: Record<string, string[]> = {
  "Lake A": ["Bass", "Trout", "Catfish"],
  "Lake B": ["Trout", "Perch", "Salmon"],
  "Lake C": ["Salmon", "Bass", "Perch"],
};
const panelRows = Object.entries(lakeSpecies).flatMap(([lake, species]) =>
  species.map((s) => seafood.find((d) => d.lake === lake && d.species === s)!)
);

// Each panel states the palette; the three panels share one species scale.
export const PaletteShared: StoryObj = {
  render: () => {
    const container = initializeContainer();
    unclip(container);
    chart(panelRows, { w: 640, h: 220 })
      .flow(spread({ by: "lake", dir: "x", spacing: 24 }))
      .mark(
        chart({ scales: { species: { color: Color.palette("tableau10") } } })
          .flow(spread({ by: "species", dir: "x" }))
          .mark(rect({ h: "count", fill: "species" }))
      )
      .render(container);
    return container;
  },
};

// The same, and each panel also owns its species scale.
export const PaletteOwn: StoryObj = {
  render: () => {
    const container = initializeContainer();
    unclip(container);
    chart(panelRows, { w: 640, h: 220 })
      .flow(spread({ by: "lake", dir: "x", spacing: 24 }))
      .mark(
        chart({
          scales: {
            species: {
              domain: "independent",
              color: Color.palette("tableau10"),
            },
          },
        })
          .flow(spread({ by: "species", dir: "x" }))
          .mark(rect({ h: "count", fill: "species" }))
      )
      .render(container);
    return container;
  },
};

// ─── E. Example corpus for the nested-scale rule (real renders, main) ───────

// Monthly visitors (thousands) at three museums. The city museum gets about
// ten times the others.
const museumMonths = "Jan Feb Mar Apr May Jun".split(" ");
const museumVisits: Record<string, number[]> = {
  City: [120, 135, 160, 210, 190, 140],
  Harbor: [8, 12, 15, 22, 18, 10],
  Hill: [5, 7, 6, 11, 14, 9],
};
const visits = Object.entries(museumVisits).flatMap(([museum, vs]) =>
  vs.map((visitors, i) => ({ museum, month: museumMonths[i], visitors }))
);

const corpus = (draw: (container: HTMLElement) => unknown) => {
  const container = initializeContainer();
  unclip(container);
  draw(container);
  return container;
};

// 1a. Small multiples on one shared y.
export const CorpusFreeYShared: StoryObj = {
  render: () =>
    corpus((container) =>
      chart(visits, { w: 600, h: 140 })
        .flow(spread({ by: "museum", dir: "x", spacing: 40 }))
        .mark(
          chart()
            .flow(spread({ by: "month", dir: "x", spacing: 2 }))
            .mark(rect({ h: "visitors" }))
        )
        .render(container)
    ),
};

// 1b. Each panel owns its y.
export const CorpusFreeYOwn: StoryObj = {
  render: () =>
    corpus((container) =>
      chart(visits, { w: 600, h: 140 })
        .flow(spread({ by: "museum", dir: "x", spacing: 40 }))
        .mark(
          chart({ scales: { visitors: { domain: "independent" } } })
            .flow(spread({ by: "month", dir: "x", spacing: 2 }))
            .mark(rect({ h: "visitors" }))
        )
        .render(container)
    ),
};

// 2. Rows by region, columns by store: the row owns its y, so the three
// panels of a row share one y and the rows differ.
const regionScale: Record<string, number> = { North: 100, South: 8 };
const storeSales = ["North", "South"].flatMap((region) =>
  ["Store A", "Store B", "Store C"].flatMap((store, s) =>
    ["Q1", "Q2", "Q3", "Q4"].map((quarter, q) => ({
      region,
      store,
      quarter,
      sales: Math.round(
        regionScale[region] * (1 + 0.4 * s + 0.3 * ((q + s) % 3))
      ),
    }))
  )
);

export const CorpusRowSharedY: StoryObj = {
  render: () =>
    corpus((container) =>
      chart(storeSales, { w: 600, h: 400 })
        .flow(spread({ by: "region", dir: "y", spacing: 30 }))
        .mark(
          chart({ scales: { sales: { domain: "independent" } } })
            .flow(spread({ by: "store", dir: "x", spacing: 30 }))
            .mark(
              chart()
                .flow(spread({ by: "quarter", dir: "x", spacing: 2 }))
                .mark(rect({ h: "sales" }))
            )
        )
        .render(container)
    ),
};

// 4. Three panels; the middle one alone uses a colored palette for the same
// species, the others grays.
const highlightRows = seafood.filter(
  (d) =>
    ["Lake A", "Lake B", "Lake C"].includes(d.lake) &&
    ["Bass", "Trout", "Catfish", "Perch"].includes(d.species)
);
const grays = Color.palette(["#4d4d4d", "#7a7a7a", "#a6a6a6", "#d0d0d0"]);
const colors = Color.palette(["#4e79a7", "#f28e2b", "#e15759", "#76b7b2"]);

// (a) A nested `color` that differs per panel, from a mark function.
export const CorpusHighlightPanelNested: StoryObj = {
  render: () =>
    corpus((container) =>
      chart(highlightRows, { w: 640, h: 160 })
        .flow(spread({ by: "lake", dir: "x", spacing: 30 }))
        .mark((d: typeof highlightRows) =>
          chart(d, {
            scales: {
              species: { color: d[0].lake === "Lake B" ? colors : grays },
            },
          })
            .flow(spread({ by: "species", dir: "x", spacing: 2 }))
            .mark(rect({ h: "count", fill: "species" }))
        )
        .render(container)
    ),
};

// (a') The same, with each lake listing its species in another order: a
// species keeps its slot, its place in the one species domain, in every
// panel's palette.
const speciesOrder: Record<string, string[]> = {
  "Lake A": ["Bass", "Trout", "Catfish", "Perch"],
  "Lake B": ["Perch", "Catfish", "Bass", "Trout"],
  "Lake C": ["Trout", "Perch", "Bass", "Catfish"],
};
const highlightRowsReordered = Object.entries(speciesOrder).flatMap(
  ([lake, species]) =>
    species.map(
      (s) => highlightRows.find((d) => d.lake === lake && d.species === s)!
    )
);

export const CorpusHighlightPanelNestedReordered: StoryObj = {
  render: () =>
    corpus((container) =>
      chart(highlightRowsReordered, { w: 640, h: 160 })
        .flow(spread({ by: "lake", dir: "x", spacing: 30 }))
        .mark((d: typeof highlightRows) =>
          chart(d, {
            scales: {
              species: { color: d[0].lake === "Lake B" ? colors : grays },
            },
          })
            .flow(spread({ by: "species", dir: "x", spacing: 2 }))
            .mark(rect({ h: "count", fill: "species" }))
        )
        .render(container)
    ),
};

// Example C: two groups of bars over one `value` field, one drawn with a
// warm gradient and one with a cold one. Both span the field's one
// domain, 0 (the bars) to the largest value of either group.
const pairedValues = ["P1", "P2", "P3", "P4"].flatMap((pair, i) =>
  ["warm", "cold"].map((type, j) => ({
    pair,
    type,
    value: [20, 45, 70, 90][i] - 10 * j,
  }))
);
const warm = Color.gradient(["#ffe0b2", "#e65100"]);
const cold = Color.gradient(["#bbdefb", "#0d47a1"]);

export const TwoGradientsOneField: StoryObj = {
  render: () =>
    corpus((container) =>
      chart(pairedValues, { w: 420, h: 180 })
        .flow(spread({ by: "type", dir: "x", spacing: 30 }))
        .mark((d: typeof pairedValues) =>
          chart(d, {
            scales: { value: { color: d[0].type === "warm" ? warm : cold } },
          })
            .flow(spread({ by: "pair", dir: "x", spacing: 2 }))
            .mark(rect({ h: "value", fill: "value" }))
        )
        .render(container)
    ),
};

// (b) The same, each panel owning its species.
export const CorpusHighlightPanelOwn: StoryObj = {
  render: () =>
    corpus((container) =>
      chart(highlightRows, { w: 640, h: 160 })
        .flow(spread({ by: "lake", dir: "x", spacing: 30 }))
        .mark((d: typeof highlightRows) =>
          chart(d, {
            scales: {
              species: {
                domain: "independent",
                color: d[0].lake === "Lake B" ? colors : grays,
              },
            },
          })
            .flow(spread({ by: "species", dir: "x", spacing: 2 }))
            .mark(rect({ h: "count", fill: "species" }))
        )
        .render(container)
    ),
};

// 5. A line over a reading, with an inset that zooms on a few minutes of it
// and owns its scales.
const signal = Array.from({ length: 121 }, (_, i) => {
  const t = i / 2;
  return { t, v: 50 + 30 * Math.sin(t / 6) + 8 * Math.sin(t * 1.7) };
});
const zoomed = signal.filter((d) => d.t >= 20 && d.t <= 28);

export const CorpusInsetZoom: StoryObj = {
  render: () =>
    corpus((container) =>
      layer([
        chart(signal, { w: 480, h: 220 }).mark(
          line({ x: "t", y: "v", stroke: "#4c78a8", strokeWidth: 1.5 })
        ),
        position({ x: 170, y: 150 }, [
          chart(zoomed, {
            w: 120,
            h: 70,
            scales: "independent",
            axes: { x: { title: false }, y: { title: false } },
          }).mark(
            line({ x: "t", y: "v", stroke: "#e45756", strokeWidth: 1.5 })
          ),
        ]),
      ]).render(container)
    ),
};

// 5b. The same inset without `scales`: it shares t and v with the main
// chart.
export const CorpusInsetShared: StoryObj = {
  render: () =>
    corpus((container) =>
      layer([
        chart(signal, { w: 480, h: 220 }).mark(
          line({ x: "t", y: "v", stroke: "#4c78a8", strokeWidth: 1.5 })
        ),
        position({ x: 170, y: 150 }, [
          chart(zoomed, {
            w: 120,
            h: 70,
            axes: { x: { title: false }, y: { title: false } },
          }).mark(
            line({ x: "t", y: "v", stroke: "#e45756", strokeWidth: 1.5 })
          ),
        ]),
      ]).render(container)
    ),
};

// 6a. One field read by two channels: bar height and fill.
const stationRain = (
  [
    ["A", [80, 62, 40, 95]],
    ["B", [70, 88, 52, 66]],
    ["C", [6, 4, 2, 8]],
  ] as [string, number[]][]
).flatMap(([station, mm]) =>
  mm.map((rain, i) => ({ station, quarter: `Q${i + 1}`, rain }))
);
const rainGradient = Color.gradient(["#deebf7", "#08519c"]);

export const CorpusTwoChannels: StoryObj = {
  render: () =>
    corpus((container) =>
      chart(
        stationRain.filter((d) => d.station === "A"),
        { w: 180, h: 140, scales: { rain: { color: rainGradient } } }
      )
        .flow(spread({ by: "quarter", dir: "x", spacing: 2 }))
        .mark(rect({ h: "rain", fill: "rain" }))
        .render(container)
    ),
};

// 6b. The same in three panels, each owning its rain.
export const CorpusTwoChannelsPanelsOwn: StoryObj = {
  render: () =>
    corpus((container) =>
      chart(stationRain, {
        w: 640,
        h: 140,
        scales: { rain: { color: rainGradient } },
      })
        .flow(spread({ by: "station", dir: "x", spacing: 40 }))
        .mark(
          chart({ scales: { rain: { domain: "independent" } } })
            .flow(spread({ by: "quarter", dir: "x", spacing: 2 }))
            .mark(rect({ h: "rain", fill: "rain" }))
        )
        .render(container)
    ),
};

// 7. A scatter with a histogram of x on top and of y at the right, as the
// Seaborn jointplot story builds it, smaller.
const beaks = penguins
  .filter(
    (d: any) => d["Beak Length (mm)"] != null && d["Beak Depth (mm)"] != null
  )
  .map((d, i) => ({ ...d, id: i }));

export const CorpusMargins: StoryObj = {
  render: () =>
    corpus(async (container) => {
      const sc = await chart(beaks)
        .flow(
          scatter({
            by: "id",
            x: "Beak Length (mm)",
            y: "Beak Depth (mm)",
          } as any)
        )
        .mark(circle({ r: 2.5, fill: "steelblue", fillOpacity: 0.6 }))
        .resolve();
      sc.name("scatter");
      const top = await chart(beaks, { h: 80 })
        .flow(
          partition({
            by: field("Beak Length (mm)").bin(Binning.step(2)),
            dir: "x",
          })
        )
        .mark(rect({ h: field("Beak Length (mm)").count(), fill: "steelblue" }))
        .resolve();
      top.name("top");
      const right = await chart(beaks, { w: 90 })
        .flow(
          partition({
            by: field("Beak Depth (mm)").bin(Binning.step(1)),
            dir: "y",
          })
        )
        .mark(rect({ w: field("Beak Depth (mm)").count(), fill: "steelblue" }))
        .resolve();
      right.name("right");
      await layer([sc, top, right])
        .relate(({ scatter, top, right }: any) => [
          Constraint.position({ x: 0, y: 0, anchor: "baseline" }, [scatter]),
          Constraint.align({ x: "baseline" } as any, [scatter, top]),
          Constraint.align({ y: "baseline" } as any, [scatter, right]),
          Constraint.distribute({ dir: "y", spacing: 8 }, [scatter, top]),
          Constraint.distribute({ dir: "x", spacing: 8 }, [scatter, right]),
        ])
        .render(container, { w: 420, h: 420 } as any);
    }),
};

// 8. A percent axis meant to run 0 to 100 though the data reaches 62: the
// chart states the domain.
const taskScores = [
  { task: "Read", pct: 62 },
  { task: "Write", pct: 48 },
  { task: "Count", pct: 35 },
  { task: "Draw", pct: 55 },
];

export const CorpusFixedDomain: StoryObj = {
  render: () =>
    corpus((container) =>
      chart(taskScores, {
        w: 240,
        h: 160,
        scales: { pct: { domain: [0, 100] } },
      })
        .flow(spread({ by: "task", dir: "x", spacing: 4 }))
        .mark(rect({ h: "pct" }))
        .render(container)
    ),
};

// 9. A diverging gradient meant to center on 0: temperature anomalies,
// -1.2 to 0.5.
const anomalies = [-1.2, -0.8, -0.5, -0.3, 0.0, 0.1, 0.3, 0.2, 0.4, 0.5].map(
  (anomaly, i) => ({ year: String(2015 + i), anomaly })
);

export const CorpusDiverging: StoryObj = {
  render: () =>
    corpus((container) =>
      chart(anomalies, {
        scales: {
          anomaly: {
            color: Color.gradient(["#2166ac", "#f7f7f7", "#b2182b"]),
          },
        },
      })
        .flow(spread({ by: "year", dir: "x", spacing: 1 }))
        .mark(rect({ w: 28, h: 40, fill: "anomaly" }))
        .render(container)
    ),
};

// 9b. The field's type states its middle, so the middle stop falls on 0.
export const CorpusDivergingPadded: StoryObj = {
  render: () =>
    corpus((container) =>
      chart(
        typed(anomalies, {
          values: { anomaly: Unit({ traits: [Trait.diverging(0)] }) },
        }),
        {
          scales: {
            anomaly: {
              color: Color.gradient(["#2166ac", "#f7f7f7", "#b2182b"]),
            },
          },
        }
      )
        .flow(spread({ by: "year", dir: "x", spacing: 1 }))
        .mark(rect({ w: 28, h: 40, fill: "anomaly" }))
        .render(container)
    ),
};

// 10. One field drives both bar height and fill: should the color span the
// data's own range, or the axis's 0-based range?
const oneDomain = [62, 40, 78, 95, 55, 87, 48, 70].map((v, i) => ({
  k: String.fromCharCode(65 + i),
  v,
}));
const seqGradient = Color.gradient(["#eef4fa", "#08306b"]);

// 10a. One domain for the field: the bars occupy 0 to their value, so the
// gradient starts at 0, as the axis does.
export const OneDomainExtent: StoryObj = {
  render: () =>
    corpus((container) =>
      chart(oneDomain, {
        w: 260,
        h: 160,
        scales: { continuous: { color: seqGradient } },
      })
        .flow(spread({ by: "k", dir: "x", spacing: 4 }))
        .mark(rect({ h: "v", fill: "v" }))
        .render(container)
    ),
};

// 11. A signed anomaly drives height and a diverging fill.
const signedAnomaly = [
  -1.2, -0.9, -0.7, -0.4, -0.5, -0.2, 0.1, -0.1, 0.2, 0.3, 0.4, 0.5,
].map((a, i) => ({ year: `’${13 + i}`, a }));
const divergingGradient = Color.gradient(["#2166ac", "#f7f7f7", "#b2182b"]);

// 11a. Main's default: white lands mid-extent (-0.35), not at 0.
export const DivergingBarsExtent: StoryObj = {
  render: () =>
    corpus((container) =>
      chart(signedAnomaly, {
        w: 260,
        h: 160,
        scales: { continuous: { color: divergingGradient } },
      })
        .flow(spread({ by: "year", dir: "x", spacing: 2 }))
        .mark(rect({ h: "a", fill: "a" }))
        .render(container)
    ),
};

// 11b. The field's type states its middle: white lands on 0, and the
// legend ends at the data's ends.
export const DivergingBarsSymmetric: StoryObj = {
  render: () =>
    corpus((container) =>
      chart(
        typed(signedAnomaly, {
          values: { a: Unit({ traits: [Trait.diverging(0)] }) },
        }),
        {
          w: 260,
          h: 160,
          scales: {
            continuous: {
              color: Color.gradient(["#2166ac", "#f7f7f7", "#b2182b"]),
            },
          },
        }
      )
        .flow(spread({ by: "year", dir: "x", spacing: 2 }))
        .mark(rect({ h: "a", fill: "a" }))
        .render(container)
    ),
};

// 12. One outlier: nine values 10 to 40 and one 400.
const outlier = [12, 25, 18, 33, 400, 22, 40, 15, 29, 36].map((v, i) => ({
  k: String.fromCharCode(65 + i),
  v,
  vClamped: Math.min(v, 40),
}));

// 12a. Main's default: the nine share nearly one pale color.
export const OutlierExtent: StoryObj = {
  render: () =>
    corpus((container) =>
      chart(outlier, {
        w: 260,
        h: 160,
        scales: { continuous: { color: seqGradient } },
      })
        .flow(spread({ by: "k", dir: "x", spacing: 4 }))
        .mark(rect({ h: "v", fill: "v" }))
        .render(container)
    ),
};

// 12b. The fill reads a clamped column, so the nine separate.
export const OutlierClamped: StoryObj = {
  render: () =>
    corpus((container) =>
      chart(outlier, {
        w: 260,
        h: 160,
        scales: { continuous: { color: seqGradient } },
      })
        .flow(spread({ by: "k", dir: "x", spacing: 4 }))
        .mark(rect({ h: "v", fill: "vClamped" }))
        .render(container)
    ),
};

// ─── Size (#1324 step 2c) ────────────────────────────────────────────────────
//
// A `scales` entry's `size` is how many pixels long the top of the field's
// domain is drawn.

const bubbles = (data: typeof gapminderCountries, scales?: object) =>
  chart(data, { w: 600, h: 400, scales })
    .flow(scatter({ by: "Country", x: "FertilityRate", y: "LifeExpectancy" }))
    .mark(circle({ area: "Population", fill: "Region", opacity: 0.7 }));

// The largest bubble, China, is 30 px across: the fallback for a glyph at a
// point, which has nothing to fill.
export const SizeFit: StoryObj = {
  render: () =>
    corpus((container) => bubbles(gapminderCountries).render(container)),
};

// `size: 60`: China is 60 px across.
export const SizeMax: StoryObj = {
  render: () =>
    corpus((container) =>
      bubbles(gapminderCountries, { Population: { size: 60 } }).render(
        container
      )
    ),
};

const africa = gapminderCountries.filter(
  (d) => d.Region === "Sub-Saharan Africa"
);

// `size: 60` on Africa: the largest country shown is 60 px, so filtering
// regrows every bubble.
export const SizeMaxAfrica: StoryObj = {
  render: () =>
    corpus((container) =>
      bubbles(africa, { Population: { size: 60 } }).render(container)
    ),
};

// `domain: [0, 1e9], size: 60`: one billion people is 60 px across,
// whatever is shown.
export const SizeAtAfrica: StoryObj = {
  render: () =>
    corpus((container) =>
      bubbles(africa, {
        Population: { domain: [0, 1e9], size: 60 },
      }).render(container)
    ),
};

const lakeRow = (scales?: object) =>
  chart(seafood, { w: 480, h: 160, scales })
    .flow(spread({ by: "lake", dir: "x", spacing: 8 }))
    .mark(circle({ area: "count", fill: "lake" }));

// Default: the row of circles grows until it fills the chart.
export const RowFit: StoryObj = {
  render: () => corpus((container) => lakeRow().render(container)),
};

// `size: 40`: the largest circle is 40 px across, whatever the chart's
// width.
export const RowMax: StoryObj = {
  render: () =>
    corpus((container) => lakeRow({ count: { size: 40 } }).render(container)),
};

// `domain: [0, 200], size: 40`: a circle of 200 fish is 40 px across, so
// Lake B's 137 fish are 40 * sqrt(137 / 200) = 33 px across.
export const RowAt: StoryObj = {
  render: () =>
    corpus((container) =>
      lakeRow({ count: { domain: [0, 200], size: 40 } }).render(container)
    ),
};

// One panel in the dark theme: `Theme.dark` spread into the right chart's
// `scales` restyles its bars and axes; the left chart keeps the light theme
// around it. Its `background` draws the page in the dark theme's background tone,
// under its axes too.
const lakeBars = (scales: object, background?: ReturnType<typeof Tone>) =>
  chart(totals, {
    w: 240,
    h: 160,
    scales,
    ...(background ? { background } : {}),
  })
    .flow(spread({ by: "lake", dir: "x" }))
    .mark(rect({ h: "count" }));

export const ThemeOnePanel: StoryObj = {
  render: () => {
    const container = initializeContainer();
    spread({ dir: "x", spacing: 40 }, [
      lakeBars({}),
      lakeBars({ ...Theme.dark }, Tone("background")),
    ]).render(container, {});
    return container;
  },
};

// --- A field of literal colors draws them under any palette. A column named
// `tone` would share its key with the role unit `tone`, so it takes a unit
// of its own.

const flags = [
  { team: "Reds", wins: 12, hex: "#e15759", tone: "warm" },
  { team: "Golds", wins: 9, hex: "#edc948", tone: "warm" },
  { team: "Blues", wins: 15, hex: "#4e79a7", tone: "cool" },
  { team: "Greens", wins: 7, hex: "#59a14f", tone: "cool" },
];
const flagBars = (
  fill: string,
  scales?: object,
  values?: TypedOptions["values"]
) =>
  chart(typed(flags, { values }), {
    w: 260,
    h: 160,
    ...(scales ? { scales } : {}),
  })
    .flow(spread({ by: "team", dir: "x" }))
    .mark(rect({ h: "wins", fill }));

export const LiteralColorsDefault: StoryObj = {
  render: () => corpus((container) => flagBars("hex").render(container)),
};
export const LiteralColorsPalette: StoryObj = {
  render: () =>
    corpus((container) =>
      flagBars("hex", {
        discrete: { color: Color.palette("tableau10") },
      }).render(container)
    ),
};
export const ColumnNamedTone: StoryObj = {
  render: () =>
    corpus((container) =>
      flagBars("tone", undefined, { tone: Unit("mood") }).render(container)
    ),
};
