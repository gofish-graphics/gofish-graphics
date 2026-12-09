// Prototype for the coordinate-transforms proposal: the equal-area bottle
// as a real coordinate space (`envelope` in protoCoords.ts), with the liquid
// written as ordinary marks inside it. Throwaway.
//
// The intended user code, not implemented:
//
//   layer([
//     polygon({ d: BOTTLE, w: 120, h: 300, fill: "none", stroke: "#555" }).name("glass"),
//     layer({ coord: Coord.envelope(ref("glass"), { y: "area" }) }, [
//       rect({ h: "amount", fill: "#2f9e44" }),
//     ]),
//   ])
//
// EMULATION of `ref("glass")`: the coord does not read the glass. The
// silhouette is a function (`BOTTLE`) handed to both the polygon (as pixel
// points) and the coord, and both are given the same w and h, so they line
// up. The coord is fitted (its budget is its data window: u in [0, 1]
// across, v in [0, 100] up), so the rect needs a data width and a position
// (`w: v(1)` at u = 0.5) where the intended code fills the width by itself.
//
// WALL: a fitted coord placed below the root by a `spread` or a `layer` is
// drawn against the bottom of the canvas, not where its parent puts it (see
// `DebugSpread`: the spread puts the glass at y 40-140, its liquid lands at
// y 151-201 of a 200 px canvas; the polygon beside it is placed correctly).
// So each glass here is its own render, on a canvas exactly its size, and
// the glasses and captions are laid out with HTML.
import type { Meta, StoryObj } from "@storybook/html";
import { initializeContainer } from "../../helper";
import { chart, layer, spread, scatter, stack, rect, polygon, v } from "../../../src/lib";
import { guides } from "./guides";
import { envelope, silhouetteRing, BOTTLE, MARTINI, type Silhouette } from "./protoCoords";

const meta: Meta = { title: "Proposals/Coords/Envelope" };
export default meta;

type Mode = "length" | "area";
const GREEN = "#2f9e44";

/** One glass: the outline outside the coord, the content inside it. */
const glass = (sil: Silhouette, mode: Mode, w: number, h: number, content: any[]) =>
  layer([
    polygon({ points: silhouetteRing(sil, w, h), fill: "none", stroke: "#555", strokeWidth: 1.5 }),
    layer({ coord: envelope(sil, { y: mode }), padding: 0, w, h }, content),
  ]);

/** The liquid: one rect, full width, `amount` high. */
const fill = (amount: number, color = GREEN) =>
  chart([{ u: 0.5, amount }])
    .flow(scatter({ x: "u" }))
    .mark(rect({ w: v(1), h: "amount", fill: color }));

// ─── HTML layout (see the WALL above) ──────────────────────────────────────

const el = (tag: string, style: Partial<CSSStyleDeclaration>, text?: string) => {
  const e = document.createElement(tag);
  Object.assign(e.style, style);
  if (text !== undefined) e.textContent = text;
  return e;
};
const font = { fontFamily: "system-ui, sans-serif", color: "#333" };

/** A column: an optional caption on top, renders below, caption under. */
const cell = (
  parts: { node: any; w: number; h: number }[],
  top?: string,
  bottom?: string
) => {
  const c = el("div", { display: "flex", flexDirection: "column", alignItems: "center", gap: "6px" });
  if (top) c.appendChild(el("div", { ...font, fontSize: "12px" }, top));
  for (const p of parts) {
    const d = el("div", {});
    p.node.render(d, { w: p.w, h: p.h, axes: false });
    c.appendChild(d);
  }
  if (bottom) c.appendChild(el("div", { ...font, fontSize: "11px" }, bottom));
  return c;
};

const rowOf = (children: HTMLElement[], gap = 16) => {
  const r = el("div", { display: "flex", alignItems: "flex-end", gap: `${gap}px` });
  children.forEach((ch) => r.appendChild(ch));
  return r;
};

const group = (title: string, child: HTMLElement) => {
  const g = el("div", { display: "flex", flexDirection: "column", alignItems: "center", gap: "10px" });
  g.appendChild(el("div", { ...font, fontSize: "12px" }, title));
  g.appendChild(child);
  return g;
};

// ─── (1) one bottle per category, length vs area ───────────────────────────

const amounts = [30, 60, 75, 100];

export const Bottles: StoryObj = {
  render: () => {
    const container = initializeContainer();
    const side = (mode: Mode) =>
      group(
        `y: "${mode}"`,
        rowOf(
          amounts.map((a) => cell([{ node: glass(BOTTLE, mode, 56, 180, [fill(a)]), w: 56, h: 180 }], undefined, `${a}%`))
        )
      );
    container.appendChild(rowOf([side("length"), side("area")], 48));
    return container;
  },
};

// ─── (2) stacked liquids ───────────────────────────────────────────────────

const layers = [
  { u: 0.5, kind: "wine", amount: 45, color: "#7b1f3a" },
  { u: 0.5, kind: "water", amount: 30, color: "#4a90c2" },
  { u: 0.5, kind: "foam", amount: 15, color: "#e0b43c" },
];

const stacked = () =>
  chart(layers)
    .flow(scatter({ x: "u" }), stack({ by: "kind", dir: "y", spacing: 0 }))
    .mark(rect({ w: v(1), h: "amount", fill: (d: any) => (Array.isArray(d) ? d[0] : d).color }));

export const Stacked: StoryObj = {
  render: () => {
    const container = initializeContainer();
    container.appendChild(
      rowOf(
        (["length", "area"] as Mode[]).map((mode) =>
          cell([{ node: glass(BOTTLE, mode, 90, 240, [stacked()]), w: 90, h: 240 }], `y: "${mode}"`)
        ),
        48
      )
    );
    return container;
  },
};

// ─── (3) martini glass at 50% ──────────────────────────────────────────────

const stem = () =>
  spread({ dir: "y", spacing: 0, alignment: "middle" }, [
    rect({ w: 3, h: 60, fill: "#555" }),
    rect({ w: 70, h: 3, fill: "#555" }),
  ]);

export const Martini: StoryObj = {
  render: () => {
    const container = initializeContainer();
    container.appendChild(
      rowOf(
        (["length", "area"] as Mode[]).map((mode) => {
          const c = cell([{ node: glass(MARTINI, mode, 140, 100, [fill(50, "#b8d96b")]), w: 140, h: 100 }], `y: "${mode}"`);
          // The stem, its own render right under the bowl.
          const s = el("div", { marginTop: "-6px" });
          stem().render(s, { w: 70, h: 63, axes: false });
          c.appendChild(s);
          return c;
        }),
        48
      )
    );
    return container;
  },
};

// ─── (4) the envelope's grid: 10 x 10 cells ────────────────────────────────

const ten = Array.from({ length: 11 }, (_, i) => i);
const grid = (mode: Mode) => {
  const container = initializeContainer();
  // Lines only: labels would reach past the glass, which here must be the
  // whole canvas (see the WALL above).
  const g = guides({
    x: { window: [0, 1], ticks: ten.map((i) => i / 10), at: "none" },
    y: { window: [0, 100], ticks: ten.map((i) => i * 10), at: "none" },
    gridStroke: "#9a9a9a",
  });
  container.appendChild(
    cell([{ node: glass(BOTTLE, mode, 120, 300, [...g.lines, fill(50, "rgba(47,158,68,0.25)")]), w: 120, h: 300 }], `y: "${mode}"`)
  );
  return container;
};

export const GridLength: StoryObj = { render: () => grid("length") };
export const GridArea: StoryObj = { render: () => grid("area") };

// ─── the wall, for the record ──────────────────────────────────────────────

export const DebugSpread: StoryObj = {
  render: () => {
    const container = initializeContainer();
    spread({ dir: "y", spacing: 0 }, [
      rect({ w: 10, h: 40, fill: "red" }),
      glass(MARTINI, "length", 140, 100, [fill(50, "#b8d96b")]),
    ]).render(container, { w: 200, h: 200, axes: false });
    return container;
  },
};
