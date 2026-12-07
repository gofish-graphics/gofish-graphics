import type { Meta, StoryObj } from "@storybook/html";
import { initializeContainer } from "../helper";
import {
  Binning,
  Coord,
  Shape,
  Tiling,
  chart,
  field,
  layer,
  partition,
  circle,
  enclose,
  pack,
  rect,
  scatter,
  spread,
  stack,
  tile,
  v,
} from "../../src/lib";

// Throwaway renders for the stroke bounds design-space page
// (proposals/stroke-bounds). Thick, half-transparent strokes so the path
// (where the darker inner half meets the lighter outer half) and the ink
// edge are both visible. Not gallery-tagged.
const meta: Meta = {
  title: "Proposals/Stroke Bounds",
  excludeStories: /^[a-z]/,
};
export default meta;

const draw = (render: (c: HTMLElement) => unknown): StoryObj => ({
  render: () => {
    const container = initializeContainer();
    render(container);
    return container;
  },
});

const ink = { fill: "#cfe0f1", stroke: "rgba(31, 60, 110, 0.55)", strokeWidth: 10 };
const outline = { padding: 6, fill: "none", stroke: "#e15759", strokeWidth: 1 };

// (1) The same padding, 6 px, around a stroked rect and a stroked circle.
export const EnclosePadding = draw((container) =>
  spread({ dir: "x", spacing: 36, alignment: "middle" }, [
    enclose({ shape: Shape.box(), ...outline }, [rect({ w: 50, h: 50, ...ink })]),
    enclose({ shape: Shape.blob(), ...outline }, [rect({ w: 50, h: 50, ...ink })]),
    enclose({ shape: Shape.box(), ...outline }, [circle({ r: 25, ...ink })]),
    enclose({ shape: Shape.spine(), ...outline }, [circle({ r: 25, ...ink })]),
  ]).render(container, { w: 420, h: 110 })
);

// (2) Thick-stroked circles packed with spacing 0, and spread with spacing 0.
export const Touching = draw((container) =>
  spread({ dir: "x", spacing: 48, alignment: "middle" }, [
    pack({ spacing: 0 }, [
      circle({ r: 30, ...ink }),
      circle({ r: 22, ...ink }),
      circle({ r: 16, ...ink }),
    ]),
    spread({ dir: "x", spacing: 0, alignment: "middle" }, [
      circle({ r: 22, ...ink }),
      circle({ r: 22, ...ink }),
      circle({ r: 22, ...ink }),
    ]),
  ]).render(container, { w: 420, h: 130 })
);

// (3) Two bars of the same height on one baseline, one with no stroke and
// one with a 10 px stroke.
export const Baseline = draw((container) =>
  spread({ dir: "x", spacing: 16, alignment: "end" }, [
    rect({ w: 40, h: 80, fill: "#cfe0f1" }),
    rect({ w: 40, h: 80, ...ink }),
    rect({ w: 40, h: 80, fill: "#cfe0f1" }),
  ]).render(container, { w: 200, h: 120 })
);

// (4) Issue #1428: three stroked rects that fill a spread.
export const FillsRoom = draw((container) =>
  spread({ dir: "x", spacing: 12 }, [1, 2, 3].map(() => rect({ h: 40, ...ink }))).render(
    container,
    { w: 360, h: 70 }
  )
);

// Round 2: where is the line? Each case today, then a stand-in on today's API
// for what "the unit decides" would draw (the stroke width added to a spacing
// or a padding).

// Case 1a. A histogram: bins placed on a continuous x scale by partition.
const ratings = [1.2, 1.7, 2.1, 2.4, 2.6, 2.8, 3.1, 3.3, 3.4, 3.6, 3.9, 4.2, 4.4, 4.8].map(
  (rating, i) => ({ id: i, rating })
);
export const HistogramToday = draw((container) =>
  chart(ratings, { axes: true })
    .flow(partition({ by: field("rating").bin(Binning.step(1)), dir: "x" }))
    .mark(rect({ h: field("rating").count(), ...ink }))
    .render(container, { w: 240, h: 140 })
);

// Case 1b. A grouped bar chart: series spread with spacing 0 inside groups.
const sales = [
  { g: "A", s: "x", v: 60 },
  { g: "A", s: "y", v: 90 },
  { g: "B", s: "x", v: 40 },
  { g: "B", s: "y", v: 70 },
];
const grouped = (spacing: number) => (container: HTMLElement) =>
  chart(sales)
    .flow(
      spread({ by: "g", dir: "x", spacing: 24 }),
      spread({ by: "s", dir: "x", spacing })
    )
    .mark(rect({ w: 30, h: "v", ...ink }))
    .render(container, { w: 220, h: 170 });
export const GroupedToday = draw(grouped(0));
export const GroupedStandIn = draw(grouped(10));

// Case 2. A stack of stroked bars, with an axis for the total.
const parts = [
  { k: "a", v: 30 },
  { k: "b", v: 40 },
  { k: "c", v: 20 },
];
export const StackStroked = draw((container) =>
  chart(parts, { axes: true })
    .flow(stack({ by: "k", dir: "y" }))
    .mark(rect({ w: 40, h: "v", ...ink }))
    .render(container, { w: 120, h: 180 })
);

// Case 3. Circles in a spread whose inks touch (stand-in).
export const TouchingStandIn = draw((container) =>
  spread({ dir: "x", spacing: 48, alignment: "middle" }, [
    pack({ spacing: 0 }, [
      circle({ r: 30, ...ink }),
      circle({ r: 22, ...ink }),
      circle({ r: 16, ...ink }),
    ]),
    spread({ dir: "x", spacing: 10, alignment: "middle" }, [
      circle({ r: 22, ...ink }),
      circle({ r: 22, ...ink }),
      circle({ r: 22, ...ink }),
    ]),
  ]).render(container, { w: 420, h: 130 })
);

// Case 4. A highlighted bar whose ink takes room along x (stand-in).
export const HighlightStandIn = draw((container) =>
  spread({ dir: "x", spacing: 21, alignment: "end" }, [
    rect({ w: 40, h: 80, fill: "#cfe0f1" }),
    rect({ w: 40, h: 80, ...ink }),
    rect({ w: 40, h: 80, fill: "#cfe0f1" }),
  ]).render(container, { w: 200, h: 120 })
);

// Case 5. Every enclosure pads from the ink (stand-in).
export const EnclosePaddingStandIn = draw((container) =>
  spread({ dir: "x", spacing: 36, alignment: "middle" }, [
    enclose({ shape: Shape.box(), ...outline, padding: 11 }, [
      rect({ w: 50, h: 50, ...ink }),
    ]),
    enclose({ shape: Shape.blob(), ...outline, padding: 11 }, [
      rect({ w: 50, h: 50, ...ink }),
    ]),
    enclose({ shape: Shape.box(), ...outline, padding: 11 }, [
      circle({ r: 25, ...ink }),
    ]),
    enclose({ shape: Shape.spine(), ...outline }, [circle({ r: 25, ...ink })]),
  ]).render(container, { w: 440, h: 120 })
);

// Case 6. Scatter positions on a scale.
const points = [
  { id: "a", x: 10, y: 10 },
  { id: "b", x: 20, y: 30 },
  { id: "c", x: 30, y: 20 },
];
export const ScatterCenters = draw((container) =>
  chart(points, { axes: true })
    .flow(scatter({ by: "id", x: "x", y: "y" }))
    .mark(circle({ r: 14, ...ink }))
    .render(container, { w: 260, h: 180 })
);

// Case 7. Issue #1428, stand-in: each ink fills its room.
export const FillsRoomStandIn = draw((container) =>
  spread(
    { dir: "x", spacing: 22 },
    [1, 2, 3].map(() => rect({ w: 102, h: 40, ...ink }))
  ).render(container, { w: 360, h: 70 })
);

// Case 8. A treemap with spacing, today and stand-in.
const cells = [
  { k: "a", v: 6 },
  { k: "b", v: 3 },
  { k: "c", v: 2 },
  { k: "d", v: 1 },
];
const treemap = (spacing: number) => (container: HTMLElement) =>
  chart(cells)
    .flow(
      tile({ by: "k", size: "v", tiling: Tiling.squarify(), spacing, round: false })
    )
    .mark(rect({ ...ink }))
    .render(container, { w: 240, h: 150 });
export const TileToday = draw(treemap(8));
export const TileStandIn = draw(treemap(18));

// The fork: is a stroke paint, drawn after the coordinate transform, or
// embedded, a band of underlying space around the geometry? Bars spread
// apart along the angle (a plain-number width and spacing there are lengths
// of underlying space, which the clock turns into angles), and the same bars
// on straight axes.
const heights = [5, 8, 3, 6];

// Painted: today's stroke, drawn in pixels after the transform.
const painted = (w: number, spacing: number, strokeWidth: number) =>
  spread(
    { dir: "x", spacing, alignment: "start" },
    heights.map((h) => rect({ w, h: v(h), ...ink, strokeWidth }))
  );

// Stand-in for an embedded stroke: the border is geometry. A back row of
// bars of the stroke color, `side` wider on each side and `top` taller, with
// the spacing between them, and a front row of fills inset by `side` with
// empty rects of height 0, at the same spacing. Both rows are chains, so
// every edge is a length of underlying space. The bars start at the center,
// so there is no border below.
const embedded = (w: number, spacing: number, side: number, top: number) => {
  const gap = (g: number) => rect({ w: g, h: v(0), fill: "none" });
  return layer([
    spread(
      { dir: "x", spacing, alignment: "start" },
      heights.map((h) =>
        rect({ w: w + 2 * side, h: v(h + top), fill: ink.stroke })
      )
    ),
    spread(
      { dir: "x", spacing, alignment: "start" },
      heights.map((h) =>
        spread({ dir: "x", spacing: 0, alignment: "start" }, [
          gap(side),
          rect({ w, h: v(h), fill: ink.fill }),
          gap(side),
        ])
      )
    ),
  ]);
};

const polar = (node: Parameters<typeof layer>[1][number]) => (container: HTMLElement) =>
  layer({ coord: Coord.clock(), w: 180, h: 180 }, [node]).render(container, {
    axes: false,
  });
export const PolarPainted = draw(polar(painted(1.2, 0.2, 10)));
export const PolarEmbedded = draw(polar(embedded(1.2, 0.2, 0.06, 0.4)));
export const PolarPaintedThin = draw(polar(painted(1.2, 0.2, 1)));
export const PolarEmbeddedThin = draw(polar(embedded(1.2, 0.2, 0.012, 0.06)));

const straight = (node: Parameters<typeof layer>[1][number]) => (container: HTMLElement) =>
  layer([node]).render(container, { w: 200, h: 130 });
export const StraightPainted = draw(straight(painted(30, 12, 10)));
export const StraightEmbedded = draw(straight(embedded(30, 12, 5, 0.4)));

// Case 9. Marks that are only a stroke, with stroke widths 2, 8 and 16:
// unfilled rects in a spread and in a stack.
const only = (strokeWidth: number) => ({
  fill: "none",
  stroke: "rgba(31, 60, 110, 0.55)",
  strokeWidth,
});
const widths = [2, 8, 16];
export const StrokeOnly = draw((container) =>
  spread({ dir: "x", spacing: 40, alignment: "end" }, [
    spread(
      { dir: "x", spacing: 10, alignment: "end" },
      widths.map((s) => rect({ w: 40, h: 60, ...only(s) }))
    ),
    stack(
      { dir: "y" },
      widths.map((s) => rect({ w: 40, h: v(30), ...only(s) }))
    ),
  ]).render(container, { w: 420, h: 150 })
);

// Option C, the pen draws inside the edge. STAND-IN: GoFish draws centered
// strokes, so after the render this doubles each closed shape's stroke width
// and clips the shape to its own outline, which leaves a stroke of the
// original width inside the edge. Figma draws inside strokes the same way.
// Open paths (an unfilled path without a closing "z") keep their centered
// stroke. A chart may draw after `render` returns, so it runs again on
// every change to the container, once per element.
let clipCount = 0;
const SVG = "http://www.w3.org/2000/svg";
const clipInside = (root: HTMLElement) => {
  const shapes = root.querySelectorAll<SVGGraphicsElement>(
    "rect, circle, ellipse, polygon, path"
  );
  shapes.forEach((el) => {
    const stroke = el.getAttribute("stroke") ?? el.style.stroke;
    const width = Number(
      el.getAttribute("stroke-width") ?? el.style.strokeWidth ?? 0
    );
    if (!stroke || stroke === "none" || !(width > 0)) return;
    if (el.dataset.inside) return;
    const fill = el.getAttribute("fill") ?? el.style.fill;
    const closed =
      el.tagName !== "path" ||
      (fill !== "none" && fill !== "") ||
      /z\s*$/i.test(el.getAttribute("d") ?? "");
    if (!closed) return;
    el.dataset.inside = "1";
    const svg = el.ownerSVGElement;
    if (!svg) return;
    let defs = svg.querySelector("defs");
    if (!defs) {
      defs = document.createElementNS(SVG, "defs");
      svg.prepend(defs);
    }
    const id = `stroke-inside-${clipCount++}`;
    const clip = document.createElementNS(SVG, "clipPath");
    clip.setAttribute("id", id);
    const copy = el.cloneNode(false) as SVGGraphicsElement;
    copy.removeAttribute("transform");
    copy.removeAttribute("clip-path");
    clip.appendChild(copy);
    defs.appendChild(clip);
    el.setAttribute("stroke-width", String(width * 2));
    el.style.strokeWidth = String(width * 2);
    el.setAttribute("clip-path", `url(#${id})`);
  });
};
const inside = (render: (c: HTMLElement) => unknown) => (container: HTMLElement) => {
  render(container);
  clipInside(container);
  new MutationObserver(() => clipInside(container)).observe(container, {
    childList: true,
    subtree: true,
  });
};

// The polar spread, thick and 1 px, under C.
export const PolarInside = draw(inside(polar(painted(1.2, 0.2, 10))));
export const PolarInsideThin = draw(inside(polar(painted(1.2, 0.2, 1))));

// Grouped bars and the highlighted bar under C.
export const GroupedInside = draw(inside(grouped(0)));
export const HighlightInside = draw(
  inside((container) =>
    spread({ dir: "x", spacing: 16, alignment: "end" }, [
      rect({ w: 40, h: 80, fill: "#cfe0f1" }),
      rect({ w: 40, h: 80, ...ink }),
      rect({ w: 40, h: 80, fill: "#cfe0f1" }),
    ]).render(container, { w: 200, h: 120 })
  )
);

// Abutting marks: a stack, a histogram and a pie, with the thick stroke and
// with the white 1 px separator the stories use.
type Paint = { fill: string; stroke: string; strokeWidth: number };
const white: Paint = { fill: "#4c78a8", stroke: "white", strokeWidth: 1 };
const stackOf = (paint: Paint) => (container: HTMLElement) =>
  chart(parts)
    .flow(stack({ by: "k", dir: "y" }))
    .mark(rect({ w: 40, h: "v", ...paint }))
    .render(container, { w: 120, h: 140 });
const histogramOf = (paint: Paint) => (container: HTMLElement) =>
  chart(ratings)
    .flow(partition({ by: field("rating").bin(Binning.step(1)), dir: "x" }))
    .mark(rect({ h: field("rating").count(), ...paint }))
    .render(container, { w: 160, h: 140 });
const pieOf = (paint: Paint) => (container: HTMLElement) =>
  chart(parts, { coord: Coord.clock(), w: 140, h: 140 })
    .flow(stack({ by: "k", dir: "x" }))
    .mark(rect({ w: "v", ...paint }))
    .render(container);
export const AbutStack = draw(stackOf(ink));
export const AbutStackInside = draw(inside(stackOf(ink)));
export const AbutHistogram = draw(histogramOf(ink));
export const AbutHistogramInside = draw(inside(histogramOf(ink)));
export const AbutPie = draw(pieOf(ink));
export const AbutPieInside = draw(inside(pieOf(ink)));
export const WhiteStack = draw(stackOf(white));
export const WhiteStackInside = draw(inside(stackOf(white)));
export const WhiteHistogram = draw(histogramOf(white));
export const WhiteHistogramInside = draw(inside(histogramOf(white)));
export const WhitePie = draw(pieOf(white));
export const WhitePieInside = draw(inside(pieOf(white)));

// Scatter dots, r 3 with a 2 px stroke, today and under C.
const dots = [
  { id: "a", x: 1, y: 1 },
  { id: "b", x: 2, y: 3 },
  { id: "c", x: 3, y: 2 },
];
const dotsOf = (container: HTMLElement) =>
  chart(dots)
    .flow(scatter({ by: "id", x: "x", y: "y" }))
    .mark(circle({ r: 3, fill: "#4c78a8", stroke: "#1f3c6e", strokeWidth: 2 }))
    .render(container, { w: 140, h: 100 });
export const Dots = draw(dotsOf);
export const DotsInside = draw(inside(dotsOf));
