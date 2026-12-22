// Render both demos with node tests/scripts/render-landing.mjs
import {
  chart,
  spread,
  rect,
  layer,
  ellipse,
  circle,
  text,
  image,
  Color,
} from "../../../packages/gofish-graphics/dist/index.js";

// Radius in kilometers. The SVG textures are the original prototype illustrations.
const data = [
  [
    "Mercury",
    2440,
    "#a89b91",
    '<g fill="#7f716a"><circle cx="-19" cy="-15" r="11"/><circle cx="21" cy="12" r="15"/><circle cx="-13" cy="32" r="6"/><circle cx="14" cy="-33" r="5"/></g>',
  ],
  [
    "Venus",
    6052,
    "#edaa42",
    '<path fill="none" stroke="#ffda87" stroke-width="10" d="M-65 -12Q-40 -35 0 -21T62 -39M-62 12Q-32 -9 1 4T60 -11M-52 39Q-30 20 0 29T60 15"/>',
  ],
  [
    "Earth",
    6371,
    "#5088df",
    '<path fill="#9bd6ad" d="M-47 -26L-18 -49 -3 -42 -9 -30 -1 -25 -24 -8 -19 2 -7 2 9 12 0 26 -11 40 -14 21 -24 10 -24 3 -41 -8ZM8 -46L40 -40 53 -14 39 -9 34 -19 22 -16 16 -24 8 -25ZM20 -9L38 -4 43 7 29 28 23 15 12 10 9 0Z"/>',
  ],
  [
    "Mars",
    3390,
    "#e06442",
    '<path fill="#b24731" d="M-50 -17Q-30 -31 -13 -14T32 -7L59 -18 50 0Q19 17 0 5T-55 1ZM-35 20Q-15 7 -6 25T30 33L0 51Z"/><path fill="#f9d3b8" d="M-31 -43Q0 -31 32 -43L0 -55Z"/>',
  ],
];

const frame = { w: 560, h: 345 };
const planets = data.map(([name, radius, color, texture], i) => ({
  name,
  radius,
  color,
  // Mean orbital radii in Earth-orbit units, with illustrative orbital phases.
  orbit: [0.387, 0.723, 1, 1.524][i],
  phase: [Math.PI, -Math.PI / 3, Math.PI / 3, 0][i],
  href:
    "data:image/svg+xml;base64," +
    btoa(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-50 -50 100 100">
  <clipPath id="disk"><circle r="50"/></clipPath>
  <g clip-path="url(#disk)"><circle r="50" fill="${color}"/>${texture}
  <path fill="#2c1d36" opacity=".13" d="M14 -50Q67 22 -15 50L50 50V-50Z"/></g></svg>`),
}));

const label = (value, cx, cy, size = 18) =>
  text({
    text: value,
    cx,
    cy,
    textAnchor: "middle",
    font: { size },
    fill: "#362d29",
  });
const globe = (planet, cx, cy, diameter) =>
  image({ href: planet.href, cx, cy, w: diameter, h: diameter });

// Give every layer the same drawing area, including the margins for labels.
const scene = (...marks) =>
  layer([rect({ x: 0, y: 0, ...frame, fill: "transparent" }), ...marks]).toSVG(
    frame
  );

async function radiusChart() {
  const bars = await chart(planets, {
    axes: false,
    legend: false,
    scales: { discrete: { color: Color.palette(planets.map((p) => p.color)) } },
  })
    .flow(spread({ by: "name", dir: "x", spacing: 56 }))
    .mark(rect({ h: "radius", fill: "name" }))
    .toSVGElement({ w: 504, h: 230 });
  // Position the annotations from the layout of the bars.
  const boxes = Array.from(bars.querySelectorAll("rect"), (r) => ({
    x: r.x.baseVal.value,
    y: r.y.baseVal.value,
    width: r.width.baseVal.value,
    height: r.height.baseVal.value,
  }));
  const baseline = 277;
  return scene(
    ...[0, 1, 2, 3].map((i) =>
      rect({ x: 10, y: baseline - i * 70, w: 540, h: 1, fill: "#ded9d5" })
    ),
    ...boxes.map(({ x, y, width, height }, i) =>
      rect({
        x: x + 28,
        y: y + 47,
        w: width,
        h: height,
        fill: planets[i].color,
      })
    ),
    ...boxes.map(({ x, y, width }, i) =>
      label(
        planets[i].radius.toLocaleString("en-US") + " km",
        28 + x + width / 2,
        y + 25,
        16
      )
    ),
    ...boxes.map(({ x, width }, i) =>
      label(planets[i].name, 28 + x + width / 2, 305)
    )
  );
}

function orbitalMap() {
  const cx = 280,
    cy = 168,
    scale = 160,
    tilt = 0.6;
  const bodies = planets.map((p) => ({
    ...p,
    x: cx + scale * p.orbit * Math.cos(p.phase),
    y: cy + tilt * scale * p.orbit * Math.sin(p.phase),
  }));
  return scene(
    ...bodies.map(({ orbit }) =>
      ellipse({
        cx,
        cy,
        w: 2 * scale * orbit,
        h: 2 * scale * orbit * tilt,
        fill: "none",
        stroke: "#b8afa5",
        strokeWidth: 1.4,
      })
    ),
    circle({
      cx,
      cy,
      r: 21,
      fill: "#f5bb3e",
      stroke: "#fff0c4",
      strokeWidth: 6,
    }),
    label("Sun", cx, cy, 14),
    ...bodies.map((p) => globe(p, p.x, p.y, 13 + p.radius * 0.003)),
    ...bodies.map((p, i) =>
      label(p.name, p.x + [0, 18, 30, -14][i], p.y + [-28, -33, 32, 32][i])
    )
  );
}

function scaleDiagram() {
  const widths = planets.map((p) => p.radius * 0.026);
  const gap = (frame.w - widths.reduce((a, b) => a + b)) / 3;
  let left = 0;
  const centers = widths.map((w) => {
    const cx = left + w / 2;
    left += w + gap;
    return cx;
  });
  return scene(
    ...Array.from({ length: 62 }, (_, i) =>
      rect({ x: i * 9, y: 153, w: 3, h: 1, fill: "#a59c94" })
    ),
    ...planets.map((p, i) => globe(p, centers[i], 153, widths[i])),
    ...planets.map((p, i) => label(p.name, Math.max(43, centers[i]), 272))
  );
}

window.buildScenes = async () =>
  Promise.all([radiusChart(), orbitalMap(), scaleDiagram()]);
