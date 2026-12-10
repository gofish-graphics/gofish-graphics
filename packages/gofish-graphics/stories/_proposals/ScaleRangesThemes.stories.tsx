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
} from "../../src/lib";
import { seafood } from "../../src/data/catch";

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
