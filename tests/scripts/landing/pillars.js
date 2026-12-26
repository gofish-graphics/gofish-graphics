// Miniatures for the three ways of thinking about a graphic.
import {
  chart,
  circle,
  layer,
  rect,
  polygon,
  text,
  tile,
  Tiling,
  spread,
  Color,
} from "../../../packages/gofish-graphics/dist/index.js";
import { autoLabelColorForStyle } from "../../../packages/gofish-graphics/src/ast/labels/autoLabelColor";
const ink = "#493e34",
  green = "#238e79",
  blue = "#4883cc",
  ochre = "#e7a032",
  red = "#db644c";
const colors = [green, ochre, blue, red];
const frame = { w: 270, h: 104 };
const bar = (x, y, w, h, fill = ink) => rect({ x, y, w, h, fill });
const picture = (...parts) =>
  layer([bar(0, 0, frame.w, frame.h, "transparent"), ...parts]).toSVGElement(
    frame
  );
const label = (value, cx, cy, size = 15, fill = ink) =>
  text({ cx, cy, text: value, font: { size }, fill });
const poly = (points, fill, stroke = "none", strokeWidth = 0) =>
  polygon({ points, fill, stroke, strokeWidth });
// A straight line: a polygon closes its path, so it goes out and back.
const segment = (a, b, stroke, strokeWidth) =>
  poly([a, b, a], "none", stroke, strokeWidth);
const group = (svg, attrs = {}) => {
  const g = document.createElementNS("http://www.w3.org/2000/svg", "g");
  for (const [key, val] of Object.entries(attrs)) g.setAttribute(key, val);
  g.append(...svg.children);
  return g;
};

// Each group sits in the outer spread. Its bars occupy an inner spread.
// The exploded diagram uses the positions of the six rendered rectangles.
async function compose() {
  const rows = [
    [4, 9, 6],
    [7, 4, 10],
  ].flatMap((values, i) =>
    values.map((value, j) => ({
      group: i ? "B" : "A",
      category: String(j),
      value,
    }))
  );
  const bars = await chart(rows, {
    axes: false,
    legend: false,
    scales: { discrete: { color: Color.palette(colors) } },
  })
    .flow(
      spread({ by: "group", dir: "x", spacing: 12 }),
      spread({ by: "category", dir: "x", spacing: 2 })
    )
    .mark(rect({ h: "value", fill: "category" }))
    .toSVGElement({ w: 80, h: 50 });
  const scene = await picture();
  scene.setAttribute("viewBox", "0 0 270 104");
  const panel = (x, y, w, h, stroke = ink) =>
    rect({ x, y, w, h, fill: "#fffaf0", stroke, strokeWidth: 1.3, rx: 4 });
  const shell = await picture(
    panel(52, 6, 116, 92),
    ...[0, 5, 10].flatMap((v, i) => [
      label(String(v), 64, 76 - i * 25, 10),
      bar(73, 75.5 - i * 25, 86, 1, "#d5cbb9"),
    ]),
    bar(75, 20, 1.4, 57),
    bar(75, 76, 86, 1.4)
  );
  scene.append(group(shell, { class: "axes" }));

  // Keep each spread's empty slots on its own sheet. The original marks
  // lift directly off the inner sheets.
  const slot = (x, w) =>
    rect({ x, y: 26, w, h: 50, fill: "#d9ccb1", stroke: "#93856e", rx: 2 });
  const outer = await picture(
    panel(72, 19, 94, 76),
    slot(79, 34),
    slot(125, 34)
  );
  scene.append(group(outer, { class: "paper outer" }));
  const names = await picture(label("A", 96, 86, 12), label("B", 142, 86, 12));
  scene.append(group(names, { class: "names" }));

  const items = [...bars.querySelectorAll("rect")];
  const fronts = [];
  for (const i of [0, 1]) {
    const x = 79 + i * 46;
    const style = `transform-origin:${x + 17}px 51px;--dx:${(i ? 150 : 144) - x - 17}px;--dy:${i ? 33 : -35}px;--tilt:${i ? 2 : -2}deg`;
    const slots = await picture(
      panel(x - 8, 20, 50, 62),
      ...[0, 1, 2].map((j) => slot(x + j * 12, 10))
    );
    scene.append(group(slots, { class: "paper inner", style }));
    const front = document.createElementNS(scene.namespaceURI, "g");
    front.setAttribute("class", "front");
    front.setAttribute("style", style);
    const twist = i ? [5, -9, 2] : [-7, 8, -3];
    const stagger = i ? [-4, -12, 2] : [-10, 2, -6];
    for (const [j, mark] of items.slice(i * 3, i * 3 + 3).entries()) {
      mark.setAttribute("x", 79 + Number(mark.getAttribute("x")));
      mark.setAttribute("y", 26 + Number(mark.getAttribute("y")));
      mark.setAttribute("class", "individual");
      mark.setAttribute(
        "style",
        `--spread:${4 + 10 * j}px;--stagger:${stagger[j]}px;--twist:${twist[j]}deg`
      );
      front.append(mark);
    }
    fronts.push(front);
  }
  scene.append(...fronts);
  return scene.outerHTML;
}
async function layout() {
  // One declaration, sampled across widths so dragging needs no runtime engine.
  const data = [36, 24, 18, 12, 10].map((share) => ({
    share,
    key: share + "%",
  }));
  const palette = [...colors, "#9770b5"];
  const options = {
    axes: false,
    legend: false,
    scales: { discrete: { color: Color.palette(palette) } },
  };
  const spec = chart(data, options)
    .flow(tile({ size: "share", tiling: Tiling.squarify, spacing: 0 }))
    .mark(rect({ fill: "key" }));
  const frames = [];
  for (let width = 96; width <= 224; width += 4) {
    const svg = await spec.toSVGElement({ w: width, h: 84 });
    const tiles = Array.from(svg.querySelectorAll("rect"), (r) => ({
      fill: r.getAttribute("fill"),
      x: r.x.baseVal.value,
      y: r.y.baseVal.value,
      w: r.width.baseVal.value,
      h: r.height.baseVal.value,
    })).sort((a, b) => b.w * b.h - a.w * a.h);
    if (tiles.length !== data.length) throw Error("Missing treemap marks");
    frames.push({
      width,
      tiles: tiles.map(({ x, y, w, h }) =>
        [x, y, w, h].map((n) => +n.toFixed(2))
      ),
    });
    for (const [i, t] of tiles.entries()) {
      if (
        t.fill !== palette[i] ||
        Math.abs((t.w * t.h) / (84 * width) - data[i].share / 100) > 0.01
      )
        throw Error("Layout changed the tile identities or shares");
    }
  }

  return {
    labels: data.map((d) => d.key),
    palette,
    labelColors: palette.map((fill) => autoLabelColorForStyle({ fill }, true)),
    frames,
  };
}
async function safety() {
  // Temperatures can be compared but not added, and 0°C is not "no temperature",
  // so the repair shows them as positions on an axis instead of bars.
  const slash = (x, y, x2, y2) =>
    [7, 4].map((strokeWidth, i) =>
      segment([x, y], [x2, y2], i ? "#d23e30" : "#fffaf0", strokeWidth)
    );
  const readings = [
    { time: "8 am", value: 12, fill: blue },
    { time: "2 pm", value: 24, fill: ochre },
  ];
  const stacked = await picture(
    bar(58, 82, 136, 1.8),
    ...readings.flatMap(({ value, fill }, i) => [
      bar(88, i ? 10 : 58, 76, value * 2, fill),
      label(
        value + "°C",
        i ? 111 : 139,
        i ? 26 : 70,
        16,
        autoLabelColorForStyle({ fill }, true)
      ),
    ]),
    ...slash(68, 92, 184, 6)
  );
  const x = (i) => 98 + i * 70;
  const y = (value) => 82 - (value - 8) * 3.4;
  const line = await picture(
    ...[10, 20].flatMap((value) => [
      bar(58, y(value) - 0.5, 136, 1, "#d5cbb9"),
      label(value + "°", 45, y(value), 11),
    ]),
    bar(58, 82, 136, 1.8),
    segment(...readings.map(({ value }, i) => [x(i), y(value)]), ink, 2.5),
    ...readings.flatMap(({ time, value, fill }, i) => [
      circle({ cx: x(i), cy: y(value), r: 5.5, fill }),
      label(
        value + "°C",
        x(i) - 12,
        y(value) - 15,
        16,
        autoLabelColorForStyle({ fill }, false)
      ),
      label(time, x(i), 93, 13),
    ])
  );
  return [stacked, line].map((svg) => svg.innerHTML);
}
window.render = async () => ({
  "composition.svg": await compose(),
  "layouts.json": await layout(),
  "safety.json": await safety(),
});
