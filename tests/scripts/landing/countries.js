import {
  chart,
  spread,
  rect,
  layer,
  circle,
  text,
  polygon,
  scatter,
  Coord,
  Color,
} from "../../../packages/gofish-graphics/dist/index.js";
import { world110m } from "../../../packages/gofish-graphics/src/data/world110m";
import { countryPopulations } from "../../../packages/gofish-graphics/src/data/countryPopulations";

// ISO country number, point inside the country, diagram position and land
// neighbors in this selection. Each undirected border is listed only once.
const countries = [
  ["Portugal", "620", -8, 39.5, 51, 162, ["Spain"], "#238e79"],
  ["Spain", "724", -3.3, 40, 170, 162, ["France"], "#e7a032"],
  ["France", "250", 2, 46.7, 306, 162, ["Italy", "Germany"], "#4883cc"],
  ["Italy", "380", 12.6, 42.7, 474, 246, [], "#de674c"],
  ["Germany", "276", 10.4, 51, 474, 78, [], "#9770b5"],
].map(([name, id, lon, lat, x, y, neighbors, color]) => ({
  name,
  id,
  lon,
  lat,
  x,
  y,
  neighbors,
  color,
  pop: countryPopulations.find((p) => p.country === name).pop,
}));
const frame = { w: 560, h: 345 };
const label = (value, cx, cy) =>
  text({
    text: value,
    cx,
    cy,
    textAnchor: "middle",
    font: { size: 18 },
    fill: "#362d29",
  });
// Give every layer the same drawing area, including the margins for labels.
const scene = (...marks) =>
  layer([rect({ x: 0, y: 0, ...frame, fill: "transparent" }), ...marks]).toSVG(
    frame
  );
const palette = Color.palette(countries.map((p) => p.color));
const scales = { discrete: { color: palette } };
async function populationChart() {
  const bars = await chart(countries, { axes: false, legend: false, scales })
    .flow(spread({ by: "name", dir: "x", spacing: 42 }))
    .mark(rect({ h: "pop", fill: "name" }))
    .toSVGElement({ w: 516, h: 230 });
  const boxes = Array.from(bars.querySelectorAll("rect"), (r, i) => ({
    ...countries[i],
    x: 22 + r.x.baseVal.value,
    y: 47 + r.y.baseVal.value,
    w: r.width.baseVal.value,
    h: r.height.baseVal.value,
  }));
  return scene(
    ...[0, 20, 40, 60, 80].map((n) =>
      rect({ x: 6, y: 277 - (230 * n) / 84, w: 548, h: 1, fill: "#ded9d5" })
    ),
    ...boxes.map(({ x, y, w, h, color }) => rect({ x, y, w, h, fill: color })),
    ...boxes.map((b) => label(b.pop + "M", b.x + b.w / 2, b.y - 21)),
    ...boxes.map((b) => label(b.name, b.x + b.w / 2, 304))
  );
}

async function map() {
  const land = world110m.filter(({ ring }) =>
    ring.some(([x, y]) => x >= -19 && x <= 27 && y >= 33 && y <= 57)
  );
  let base = chart(land, {
    coord: Coord.geo("mercator", { lon: [-18, 26], lat: [35, 55] }),
    axes: false,
    legend: false,
    scales,
    ...frame,
  }).mark(
    polygon({
      points: "ring",
      fill: "#e9e5d9",
      stroke: "#fffefa",
      strokeWidth: 1.4,
    })
  );
  for (const p of countries)
    base = base.layer(
      chart(land.filter((d) => d.id === p.id)).mark(
        polygon({
          points: "ring",
          fill: p.color,
          stroke: "#fffefa",
          strokeWidth: 1.6,
          opacity: 0.58,
        })
      )
    );
  return base
    .layer(
      chart(countries)
        .flow(scatter({ x: "lon", y: "lat" }))
        .mark(circle({ r: 8, fill: "name", stroke: "#ffffff", strokeWidth: 2 }))
    )
    .layer(
      chart(
        countries.map((p, i) => ({
          ...p,
          lon: [-12.1, -2.3, 2, 14.6, 10.4][i],
          lat: [39.5, 41.5, 48, 41.1, 52.4][i],
        }))
      )
        .flow(scatter({ x: "lon", y: "lat" }))
        .mark(
          text({
            text: "name",
            font: { size: 18 },
            textAnchor: "middle",
            fill: "#362d29",
          })
        )
    )
    .toSVG();
}

function borders() {
  const edges = countries.flatMap((p) =>
    p.neighbors.map((name) => {
      const q = countries.find((c) => c.name === name);
      return polygon({
        points: [
          [p.x, p.y],
          [q.x, q.y],
          [p.x, p.y],
        ],
        stroke: "#635953",
        strokeWidth: 3,
        fill: "none",
      });
    })
  );
  const radius = (p) => Math.sqrt(p.pop) * 6.4;
  return scene(
    ...edges,
    ...countries.map((p) =>
      circle({ cx: p.x, cy: p.y, r: radius(p), fill: p.color })
    ),
    ...countries.map((p) => label(p.name, p.x, p.y + radius(p) + 21))
  );
}
// Split each scene into the marks the page animates and the static background.
// A scene draws its marks last, then one label for each mark.
function toFrames(scenes) {
  const svg = scenes.map(
    (s) => new DOMParser().parseFromString(s, "image/svg+xml").documentElement
  );
  const count = svg[2].querySelectorAll("text").length;
  return svg.map((scene, i) => {
    const labels = [...scene.querySelectorAll("text")].slice(-count);
    const shapes = [...scene.querySelectorAll(i ? "ellipse" : "rect")].slice(
      -count
    );
    if (shapes.length !== count || !count)
      throw Error("Expected one mark for each label");
    const marks = shapes.map((node, j) => {
      const label = labels[j],
        circle = node.tagName === "ellipse";
      const n = (k) => Number(node.getAttribute(k));
      const w = circle ? 2 * n("rx") : n("width"),
        h = circle ? 2 * n("ry") : n("height");
      node.remove();
      label.remove();
      return {
        name: label.textContent,
        x: circle ? n("cx") - w / 2 : n("x"),
        y: circle ? n("cy") - h / 2 : n("y"),
        w,
        h,
        tx: +label.getAttribute("x"),
        ty: +label.getAttribute("y"),
        fill: node.getAttribute("fill"),
      };
    });
    return {
      marks,
      background: scene.innerHTML.replace(/(\d+\.\d{2})\d+/g, "$1"),
    };
  });
}

window.render = async () => ({
  "countries.json": toFrames(
    await Promise.all([populationChart(), map(), borders()])
  ),
});
