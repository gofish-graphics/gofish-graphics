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
} from "../../src/lib";
import { seafood } from "../../src/data/catch";
import { countryPopulations } from "../../src/data/countryPopulations";
import { hierarchy, treemap, treemapSquarify } from "d3-hierarchy";

const meta: Meta = {
  title: "Proposals/Scale Ranges Themes",
};
export default meta;

// ─── Helpers ─────────────────────────────────────────────────────────────────

type Theme = {
  body: number; // body size; every role scales by body / 12
  fontFamily?: string;
  ink: string;
  muted: string;
  paper?: string;
  palette?: string[];
  /** What today's gray chrome (tick labels, axis titles, legend labels,
   *  axis lines and ticks) becomes. Default: the muted color. */
  chrome?: string;
};

/** PROTOTYPE HACK: today's axes and legends take no font size, family or
 *  color, so once the chart is in the DOM, walk the SVG and restyle the
 *  chrome: scale the chrome text (today's 10 and 11 px) by `body / 12`, set
 *  every text's family, and repaint gray chrome. Layout ran with the old
 *  metrics, so each restyled chrome text is shifted to keep its anchor:
 *  numbers (y ticks) keep their right edge, legend labels their left edge,
 *  everything else its center. */
const restyleChrome = (container: HTMLElement, t: Theme) => {
  const k = t.body / 12;
  const chrome = t.chrome ?? t.muted;
  const isGray = (v: string | null) =>
    v === "gray" || v === "grey" || v === "#808080";
  const apply = () => {
    container.querySelectorAll("text").forEach((el) => {
      if (el.dataset.restyled) return;
      el.dataset.restyled = "1";
      const before = el.getBBox();
      const fs = parseFloat(el.getAttribute("font-size") ?? "");
      const isChrome = isGray(el.getAttribute("fill"));
      if (k !== 1 && isChrome && (fs === 10 || fs === 11))
        el.setAttribute("font-size", String(fs * k));
      if (t.fontFamily) el.setAttribute("font-family", t.fontFamily);
      if (isChrome) el.setAttribute("fill", chrome);
      const after = el.getBBox();
      if (el.getAttribute("transform")) return;
      const prev = el.previousElementSibling;
      const isLegend =
        prev?.tagName === "rect" &&
        prev.getAttribute("width") === "10" &&
        prev.getAttribute("height") === "10";
      const numeric = /^-?[\d.,]+$/.test((el.textContent ?? "").trim());
      const dx = isLegend
        ? before.x - after.x
        : isChrome && numeric
          ? before.x + before.width - (after.x + after.width)
          : before.x + before.width / 2 - (after.x + after.width / 2);
      const x = parseFloat(el.getAttribute("x") ?? "0");
      el.setAttribute("x", String(x + dx));
    });
    // Grown chrome text may pass the canvas the layout measured.
    container.querySelectorAll("svg").forEach((svg) => {
      svg.style.overflow = "visible";
      svg.style.marginRight = "24px";
    });
    container.querySelectorAll("rect, line, path").forEach((el) => {
      if (isGray(el.getAttribute("fill"))) el.setAttribute("fill", chrome);
      if (isGray(el.getAttribute("stroke"))) el.setAttribute("stroke", chrome);
    });
  };
  new MutationObserver(apply).observe(container, {
    childList: true,
    subtree: true,
  });
  apply();
  if (t.paper) {
    container.style.background = t.paper;
    container.style.padding = "16px";
  }
};

/** The role table, at body 12: title 18/600, subtitle 14, body 12, label 11,
 *  caption 10. Every role scales with the body. */
const roles = (body: number) => {
  const k = body / 12;
  return { title: 18 * k, subtitle: 14 * k, body: 12 * k, label: 11 * k, caption: 10 * k };
};

const seafoodFigure = (t: Theme, w: number) => {
  const r = roles(t.body);
  const fam = t.fontFamily ? { fontFamily: t.fontFamily } : {};
  // Today a stack only adds data amounts; a column of texts and a chart is
  // a spread with a pixel gap.
  return spread({ dir: "y", spacing: 6 * (t.body / 12), alignment: "start" }, [
    text({
      text: "Seafood catch by lake",
      fontSize: r.title,
      fontWeight: 600,
      fill: t.ink,
      ...fam,
    }),
    text({
      text: "Fish counted in six lakes, by species",
      fontSize: r.subtitle,
      fill: t.muted,
      ...fam,
    }),
    chart(seafood, {
      w,
      h: 260,
      ...(t.palette ? { color: Color.palette(t.palette) } : {}),
    })
      .flow(
        // On the spread the label is one per lake (the bar's total); on the
        // stack it goes to every segment.
        spread({ by: "lake", dir: "x" }).label(field("count").sum(), {
          placement: "outset-top",
          fontSize: r.label,
          color: t.ink,
          ...fam,
        }),
        stack({ by: "species", dir: "y" })
      )
      .mark(
        rect({
          h: "count",
          fill: "species",
          ...(t.paper ? { stroke: t.paper, strokeWidth: 1 } : {}),
        })
      ),
    text({
      text: "Source: example data",
      fontSize: r.caption,
      fill: t.muted,
      ...fam,
    }),
  ]);
};

const renderFigure = (t: Theme, w: number) => {
  const container = initializeContainer();
  container.style.display = "inline-block";
  seafoodFigure(t, w).render(container);
  restyleChrome(container, t);
  return container;
};

// ─── A. Text roles ───────────────────────────────────────────────────────────

/* PROPOSED (theme: default):
// every text is sized by role; no font size is written
stack({ dir: "y", spacing: 6, alignment: "start" }, [
  text({ text: "Seafood catch by lake", font: Font.title }),
  text({ text: "Fish counted in six lakes, by species", font: Font.subtitle, fill: Color.muted }),
  chart(seafood).flow(spread({ by: "lake", dir: "x" }), stack({ by: "species", dir: "y" }))
    .mark(rect({ h: "count", fill: "species" })),
  text({ text: "Source: example data", font: Font.caption, fill: Color.muted }),
])
*/
export const TypeDefault: StoryObj = {
  render: () => renderFigure({ body: 12, ink: "#222", muted: "#767676" }, 420),
};

/* PROPOSED (theme: body 15; same code as TypeDefault): every role scales
   by 15/12. */
export const TypeLarge: StoryObj = {
  render: () => renderFigure({ body: 15, ink: "#222", muted: "#767676" }, 520),
};

/* PROPOSED (theme: print; same code as TypeDefault): body 12, Georgia,
   ink #3b2a1e, muted #8a7c6d, paper #f6f1e7, print palette, rect stroke =
   paper. */
export const TypePrint: StoryObj = {
  render: () =>
    renderFigure(
      {
        body: 12,
        fontFamily: "Georgia, serif",
        ink: "#3b2a1e",
        muted: "#8a7c6d",
        paper: "#f6f1e7",
        palette: ["#5b7a8c", "#c9a35a", "#8c6d8a", "#c27a54", "#7d8f5c"],
      },
      420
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

const highlight = (t: Theme & { accent: string }) => {
  const container = initializeContainer();
  container.style.display = "inline-block";
  restyleChrome(container, t);
  chart(totals, {
    w: 360,
    h: 220,
    // Today: the theme's accent and muted written as literal colors.
    color: Color.palette({ yes: t.accent, no: t.muted }),
  })
    .flow(spread({ by: "lake", dir: "x" }))
    .mark(
      rect({ h: "count", fill: "top" }).label("count", {
        placement: "outset-top",
        fontSize: roles(t.body).label,
        color: t.ink,
      })
    )
    .render(container, { legend: false });
  return container;
};

/* PROPOSED (theme: light):
chart(totals, {
  color: { top: Color.palette({ yes: Color.accent, no: Color.muted }) },
})
  .flow(spread({ by: "lake", dir: "x" }))
  .mark(rect({ h: "count", fill: "top" }).label("count"));
*/
export const HighlightLight: StoryObj = {
  render: () =>
    highlight({
      body: 12,
      ink: "#222",
      muted: "#c9c9c9",
      accent: "#e4572e",
      paper: "#ffffff",
      chrome: "#767676",
    }),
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
    chart(cityRain, { color: rainBlues })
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
    chart(cityRain, { color: rainBlues })
      .flow(spread({ by: "city", dir: "x", spacing: 24 }))
      .mark(
        chart({
          scales: { rain: "independent" },
          axes: { y: { title: false } },
        })
          .flow(spread({ by: "month", dir: "y", spacing: 2 }))
          .mark(rect({ w: 56, h: 20, fill: "rain" }))
      )
      .render(container);
    return container;
  },
};

/* PROPOSED (theme: dark; same chart code as HighlightLight):
chart(totals, {
  color: { top: Color.palette({ yes: Color.accent, no: Color.muted }) },
})
  .flow(spread({ by: "lake", dir: "x" }))
  .mark(rect({ h: "count", fill: "top" }).label("count"));
*/
export const HighlightDark: StoryObj = {
  render: () =>
    highlight({
      body: 12,
      ink: "#c9c9d3",
      muted: "#4a4a57",
      accent: "#ffac8a",
      paper: "#16161d",
      chrome: "#c9c9d3",
    }),
};

// ─── D. Text size that follows a data column (depth) ────────────────────────

/** The proposed `Font.modular({ size, ratio })`, computed by hand: the font
 *  at a depth is `size * ratio ** depth`; weight 600 at depth 0 and 1, 400
 *  below. */
const modular = (size: number, ratio: number) => (depth: number) => ({
  fontSize: size * ratio ** depth,
  fontWeight: depth <= 1 ? 600 : 400,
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
const textWidth = (s: string, size: number, weight: number) => {
  measureCtx.font = `${weight} ${size}px system-ui, sans-serif`;
  return measureCtx.measureText(s).width;
};

/** PROTOTYPE: today's `tile` has one `padding` for every edge and every
 *  level, so it cannot leave a header strip sized by depth above each
 *  group's children. The treemap is laid out by hand with d3-hierarchy
 *  (`paddingTop` = the depth's line height) and drawn as positioned rects
 *  and texts in one `layer`. */
const nestedLevels = (size: number, ratio: number) => {
  const font = modular(size, ratio);
  const W = 860;
  const H = 560;
  const fills = ["#f4f4f6", "#e9edf3", "#dde5ef", "#ffffff"];
  const root = treemap<Tree>()
    .size([W - 1, H - 1])
    .tile(treemapSquarify)
    .paddingTop((n) => Math.ceil(font(n.depth).fontSize * 1.45) + 2)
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
    const { fontSize, fontWeight } = font(n.depth);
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
    const lineH = fontSize * 1.3;
    if (
      textWidth(n.data.name, fontSize, fontWeight) + 2 * pad <= w &&
      lineH + 2 <= h
    )
      marks.push(
        text({
          x: n.x0 + pad,
          y: n.y0 + (leaf ? 2 : 3),
          text: n.data.name,
          fontSize,
          fontWeight,
          fill: leaf ? "#444" : "#1d2433",
        })
      );
  });
  const container = initializeContainer();
  container.style.display = "inline-block";
  layer(marks).render(container, { w: W, h: H });
  return container;
};

/* PROPOSED:
chart(tree, { scales: { depth: Font.modular({ size: 20, ratio: 0.8 }) } })
  // ... the nested layout (World > continent > region > country) ...
  .mark(text({ text: "name", font: "depth" }));
// depth 0 -> 20 px, 1 -> 16, 2 -> 12.8, 3 -> 10.2
*/
export const NestedLevels: StoryObj = {
  render: () => nestedLevels(20, 0.8),
};

/* PROPOSED: the same figure; only the one statement changes:
chart(tree, { scales: { depth: Font.modular({ size: 16, ratio: 0.9 }) } })
// depth 0 -> 16 px, 1 -> 14.4, 2 -> 13.0, 3 -> 11.7
*/
export const NestedLevelsTight: StoryObj = {
  render: () => nestedLevels(16, 0.9),
};

/** One outline column: a heading row, then its subtree, each row indented
 *  by depth. Today a row is a spread of a blank spacer (the indent) and a
 *  text, because a text in a spread takes no x offset of its own. */
const outlineRows = (node: Tree, depth: number, font: ReturnType<typeof modular>): any[] => {
  const { fontSize, fontWeight } = font(depth);
  const indent = Math.max(0, depth - 1) * 14;
  const row = spread({ dir: "x", spacing: 0, alignment: "end" }, [
    rect({ w: indent, h: 1, fill: "none" }),
    text({
      text: node.name,
      fontSize,
      fontWeight,
      fill: depth >= 3 ? "#444" : "#1d2433",
    }),
  ]);
  return [row, ...(node.children ?? []).flatMap((c) => outlineRows(c, depth + 1, font))];
};

/* PROPOSED: the same scale on a second layout:
chart(tree, { scales: { depth: Font.modular({ size: 20, ratio: 0.8 }) } })
  // ... an outline: one row per node, indented by depth ...
  .mark(text({ text: "name", font: "depth" }));
*/
export const NestedOutline: StoryObj = {
  render: () => {
    const font = modular(20, 0.8);
    const world = worldTree();
    const container = initializeContainer();
    container.style.display = "inline-block";
    spread({ dir: "y", spacing: 8, alignment: "start" }, [
      text({ text: world.name, ...font(0), fill: "#1d2433" }),
      spread(
        { dir: "x", spacing: 36, alignment: "start" },
        world.children!.map((c) =>
          spread({ dir: "y", spacing: 3, alignment: "start" }, outlineRows(c, 1, font))
        )
      ),
    ]).render(container);
    return container;
  },
};

/* PROPOSED: the theme's five text roles, and the same five generated by
   a ratio from the body size:
theme({ text: { title: { size: 18, weight: 600 }, subtitle: 14, body: 12, label: 11, caption: 10 } })
theme({ text: Font.modular({ body: 12, ratio: 1.2 }) })
// caption 8.3, label 10, body 12, subtitle 14.4, title 17.3
*/
export const TextLevelsLadder: StoryObj = {
  render: () => {
    const column = (
      head: string,
      rows: [string, number][]
    ) =>
      spread({ dir: "y", spacing: 10, alignment: "start" }, [
        text({ text: head, fontSize: 11, fontWeight: 600, fill: "#767676" }),
        ...rows.map(([role, size]) =>
          text({
            text: `${role}, ${+size.toFixed(1)} px${role === "title" ? ", weight 600" : ""}`,
            fontSize: size,
            fontWeight: role === "title" ? 600 : 400,
            fill: "#1d2433",
          })
        ),
      ]);
    const r = 1.2;
    const container = initializeContainer();
    container.style.display = "inline-block";
    spread({ dir: "x", spacing: 48, alignment: "start" }, [
      column("hand-tuned", [
        ["title", 18],
        ["subtitle", 14],
        ["body", 12],
        ["label", 11],
        ["caption", 10],
      ]),
      column("ratio 1.2", [
        ["title", 12 * r ** 2],
        ["subtitle", 12 * r],
        ["body", 12],
        ["label", 12 / r],
        ["caption", 12 / r ** 2],
      ]),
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
        chart({ color: Color.palette("tableau10") })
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
          color: Color.palette("tableau10"),
          scales: { species: "independent" },
        })
          .flow(spread({ by: "species", dir: "x" }))
          .mark(rect({ h: "count", fill: "species" }))
      )
      .render(container);
    return container;
  },
};
