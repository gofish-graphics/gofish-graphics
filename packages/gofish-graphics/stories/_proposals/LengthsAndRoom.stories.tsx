import type { Meta, StoryObj } from "@storybook/html";
import { initializeContainer } from "../helper";
import {
  chart,
  circle,
  createName,
  Coord,
  enclose,
  group,
  layer,
  pack,
  percent,
  rect,
  ref,
  scatter,
  Shape,
  spread,
  v,
} from "../../src/lib";

// Throwaway prototype stories for the design note
// `proposals/lengths-and-room/` (lengths and their room). Each story is the
// smallest spec that shows one fault on main. The canvas edge is drawn as a
// dashed red outline so a mark that draws past it shows. Not gallery-tagged.
const meta: Meta = { title: "Proposals/Lengths And Room" };
export default meta;

/** Render `node` at `size` and outline the canvas in dashed red. */
const show = (node: any, size: { w: number; h: number }) => {
  if (!document.getElementById("lr-style")) {
    const style = document.createElement("style");
    style.id = "lr-style";
    style.textContent =
      ".lr-room svg { overflow: visible !important; }" +
      ".lr-room { position: relative; outline: 1px dashed red; }";
    document.head.appendChild(style);
  }
  const outer = initializeContainer();
  outer.style.padding = "50px";
  const container = document.createElement("div");
  container.className = "lr-room";
  container.style.width = `${size.w}px`;
  container.style.height = `${size.h}px`;
  outer.appendChild(container);
  try {
    node.render(container, size);
  } catch (e: any) {
    const p = document.createElement("pre");
    p.textContent = `threw: ${e?.message ?? e}`;
    p.style.whiteSpace = "pre-wrap";
    p.style.maxWidth = "420px";
    p.style.font = "12px monospace";
    outer.appendChild(p);
  }
  return outer;
};

/** Same, for a chart builder, which takes the container first. */
const showChart = (c: any, size: { w: number; h: number }) =>
  show({ render: (el: any, s: any) => c.render(el, s) }, size);

// #1434: a data position plus a data size in another unit.
export const DataSizeOtherUnit: StoryObj = {
  render: () =>
    showChart(
      chart([
        { gdp: 100, life: 50, pop: 1000 },
        { gdp: 200, life: 60, pop: 10 },
        { gdp: 300, life: 70, pop: 100 },
      ])
        .flow(group({ by: "gdp" }))
        .mark(
          circle({ x: "gdp", y: "life", r: "pop", fill: "#4c78a8", fillOpacity: 0.6 })
        ),
      { w: 400, h: 300 }
    ),
};

// #1434, the scatter spelling: pop is a glyph size with a scale of its own.
export const ScatterSpelling: StoryObj = {
  render: () =>
    showChart(
      chart([
        { gdp: 100, life: 50, pop: 1000 },
        { gdp: 200, life: 60, pop: 10 },
        { gdp: 300, life: 70, pop: 100 },
      ])
        .flow(scatter({ by: "gdp", x: "gdp", y: "life" }))
        .mark(circle({ r: "pop", fill: "#4c78a8", fillOpacity: 0.6 })),
      { w: 400, h: 300 }
    ),
};

// #1417: a data position plus a data size in the same unit.
export const DataSizeSameUnit: StoryObj = {
  render: () =>
    show(
      layer([
        circle({ x: v(3), w: v(2), fill: "#4c78a8", fillOpacity: 0.6 }),
        circle({ x: v(0), w: v(1), fill: "#e45756", fillOpacity: 0.6 }),
      ]),
      { w: 300, h: 300 }
    ),
};

// The same in a rect, which spans both (for comparison with #1417).
export const DataSizeSameUnitRect: StoryObj = {
  render: () =>
    show(
      layer([
        rect({ x: v(3), w: v(2), h: 40, fill: "#4c78a8", fillOpacity: 0.6 }),
        rect({ x: v(0), w: v(1), h: 40, fill: "#e45756", fillOpacity: 0.6 }),
      ]),
      { w: 300, h: 300 }
    ),
};

// #1433: a pack of data sizes inside a scatter.
const places = [
  { g: "a", lon: 10, lat: 10, c: 4 },
  { g: "a", lon: 10, lat: 10, c: 2 },
  { g: "a", lon: 10, lat: 10, c: 1 },
  { g: "b", lon: 40, lat: 30, c: 3 },
  { g: "b", lon: 40, lat: 30, c: 3 },
  { g: "c", lon: 70, lat: 20, c: 9 },
  { g: "c", lon: 70, lat: 20, c: 1 },
];
export const PackInScatter: StoryObj = {
  render: () =>
    showChart(
      chart(places)
        .flow(scatter({ by: "g", x: "lon", y: "lat" }), pack({ spacing: 1 }))
        .mark(circle({ r: "c", fill: "#4c78a8" })),
      { w: 400, h: 300 }
    ),
};

// The plain circle in a scatter, which gets a size scale of its own.
export const CircleInScatter: StoryObj = {
  render: () =>
    showChart(
      chart(places)
        .flow(scatter({ by: "g", x: "lon", y: "lat" }))
        .mark(circle({ r: "c", fill: "#4c78a8", fillOpacity: 0.6 })),
      { w: 400, h: 300 }
    ),
};

// #1451: a percent inside an enclose reads the room outside the padding.
export const PercentInEnclose: StoryObj = {
  render: () =>
    show(
      enclose({ shape: Shape.box(), padding: 12, stroke: "black", fill: "none" }, [
        rect({ w: percent(100), h: 50, fill: "#e45756" }),
      ]),
      { w: 200, h: 100 }
    ),
};

// #1451, second case: the same in a band of a spread.
const padded = () =>
  enclose({ padding: 12, stroke: "black", fill: "none" }, [
    rect({ h: 50, fill: "#ccc" }),
    rect({ w: percent(50), h: 20, fill: "#4c78a8" }),
  ]);
export const PercentInEncloseBand: StoryObj = {
  render: () =>
    show(spread({ dir: "x", spacing: 0 }, [padded(), padded()]), {
      w: 400,
      h: 100,
    }),
};

// #1450: a percent in a band beside an enclose.
const o = { padding: 10, stroke: "black", fill: "none" };
const band = () =>
  layer([
    enclose(o, [rect({ h: 50, fill: "#ccc" })]),
    rect({ w: percent(100), h: 20, fill: "#4c78a8" }),
  ]);
export const PercentBesideEncloseInBand: StoryObj = {
  render: () =>
    show(spread({ dir: "x", spacing: 0 }, [band(), band()]), { w: 400, h: 100 }),
};

// #1450, second case: an enclose around an enclose and the percent rect.
const nestedBand = () =>
  enclose(o, [
    enclose(o, [rect({ h: 50, fill: "#ccc" })]),
    rect({ w: percent(100), h: 20, fill: "#4c78a8" }),
  ]);
export const PercentBesideEncloseNested: StoryObj = {
  render: () =>
    show(spread({ dir: "x", spacing: 0 }, [nestedBand(), nestedBand()]), {
      w: 400,
      h: 120,
    }),
};

// #1449: an enclose's pixel padding under polar.
const kv = [
  { k: "a", v: 3 },
  { k: "b", v: 2 },
  { k: "c", v: 1 },
];
export const PaddingUnderPolar: StoryObj = {
  render: () =>
    showChart(
      chart(kv, { coord: Coord.polar() })
        .flow(spread({ by: "k", dir: "x" }), enclose({ padding: 2 }))
        .mark(rect({ h: "v", fill: "#4c78a8" })),
      { w: 200, h: 200 }
    ),
};

// #1449, second case: a spread's pixel spacing under polar.
const spreadPolar = (spacing: number) =>
  chart(kv, { coord: Coord.polar() })
    .flow(spread({ by: "k", dir: "x", spacing }))
    .mark(rect({ h: "v", fill: "#4c78a8", stroke: "white" }));
export const SpacingUnderPolar0: StoryObj = {
  render: () => showChart(spreadPolar(0), { w: 200, h: 200 }),
};
export const SpacingUnderPolar1: StoryObj = {
  render: () => showChart(spreadPolar(1), { w: 200, h: 200 }),
};

// #1446: a layer gives each child the whole room.
export const LayerRoomEnclose: StoryObj = {
  render: () =>
    show(
      layer([
        rect({ h: 10, fill: "#999" }),
        enclose({ padding: 12, shape: Shape.box(), stroke: "black", fill: "none" }, [
          rect({ h: 40, fill: "#4c78a8" }),
        ]),
      ]),
      { w: 200, h: 80 }
    ),
};
export const LayerRoomNegativeBar: StoryObj = {
  render: () =>
    show(
      layer([
        rect({ h: 10, fill: "#999" }),
        rect({ w: -40, h: 30, fill: "#e45756" }),
      ]),
      { w: 200, h: 80 }
    ),
};

// #1447: a percent inside an enclose with avoiding.
const OB = createName("ob");
const avoidingE = (avoiding?: any[]) =>
  enclose({ padding: 10, stroke: "black", fill: "none", avoiding }, [
    rect({ h: 50, fill: "#ccc" }),
    rect({ w: percent(50), h: 20, fill: "#4c78a8" }),
  ]);
export const PercentInEncloseAvoiding: StoryObj = {
  render: () =>
    show(
      layer([
        rect({ x: 0, y: 200, w: 5, h: 5, fill: "red" }).name(OB),
        spread({ dir: "x", spacing: 0 }, [
          avoidingE([ref(OB)]),
          avoidingE([ref(OB)]),
        ]),
      ]),
      { w: 400, h: 300 }
    ),
};
export const PercentInEncloseNotAvoiding: StoryObj = {
  render: () =>
    show(
      layer([
        rect({ x: 0, y: 200, w: 5, h: 5, fill: "red" }).name(OB),
        spread({ dir: "x", spacing: 0 }, [avoidingE(), avoidingE()]),
      ]),
      { w: 400, h: 300 }
    ),
};

// #1428 (decided by #1431): a stroked rect that fills its room.
export const StrokeFillsRoom: StoryObj = {
  render: () =>
    show(
      spread(
        { dir: "x", spacing: 12 },
        [1, 2, 3].map(() => rect({ h: 40, fill: "#ccc", stroke: "#000", strokeWidth: 1 }))
      ),
      { w: 564, h: 120 }
    ),
};
