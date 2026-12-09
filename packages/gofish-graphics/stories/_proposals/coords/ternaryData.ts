// Data for the ternary prototype: the USDA soil texture triangle (the 12
// classes as polygons in percent sand / silt / clay, from the USDA class
// definitions in the Soil Survey Manual), ~25 synthetic soil samples, and
// the guides (grid lines, ticks, tick labels, titles) as ordinary rows in
// the coord's data coordinates.

import { rng, type Pt } from "./tcHelpers";

/** A composition in percent; sand + silt + clay = 100. */
export type Share = { sand: number; silt: number; clay: number };

/** Vertices as [sand, silt, clay]. Boundaries: clay 7/12/20/27/35/40,
 *  silt 28/40/50/80, sand 20/45/52, and the two sloped lines
 *  silt + 1.5 clay = 15 and silt + 2 clay = 30. */
const CLASSES: { texture: string; v: [number, number, number][] }[] = [
  { texture: "clay", v: [[0, 0, 100], [45, 0, 55], [45, 15, 40], [20, 40, 40], [0, 40, 60]] },
  { texture: "sandy clay", v: [[45, 0, 55], [65, 0, 35], [45, 20, 35]] },
  { texture: "silty clay", v: [[0, 40, 60], [20, 40, 40], [0, 60, 40]] },
  { texture: "sandy clay loam", v: [[65, 0, 35], [80, 0, 20], [52, 28, 20], [45, 28, 27], [45, 20, 35]] },
  { texture: "clay loam", v: [[45, 15, 40], [45, 28, 27], [20, 53, 27], [20, 40, 40]] },
  { texture: "silty clay loam", v: [[20, 40, 40], [20, 53, 27], [0, 73, 27], [0, 60, 40]] },
  { texture: "loam", v: [[45, 28, 27], [52, 28, 20], [52, 41, 7], [43, 50, 7], [23, 50, 27]] },
  { texture: "silt loam", v: [[23, 50, 27], [43, 50, 7], [50, 50, 0], [20, 80, 0], [8, 80, 12], [0, 88, 12], [0, 73, 27]] },
  { texture: "silt", v: [[8, 80, 12], [20, 80, 0], [0, 100, 0], [0, 88, 12]] },
  { texture: "sandy loam", v: [[80, 0, 20], [85, 0, 15], [70, 30, 0], [50, 50, 0], [43, 50, 7], [52, 41, 7], [52, 28, 20]] },
  { texture: "loamy sand", v: [[85, 0, 15], [90, 0, 10], [85, 15, 0], [70, 30, 0]] },
  { texture: "sand", v: [[90, 0, 10], [100, 0, 0], [85, 15, 0]] },
];

/** Where each class's name sits, [sand, silt, clay]: the USDA figure's
 *  placements, since a vertex mean lands badly in the thin classes. */
const LABEL_AT: Record<string, [number, number, number]> = {
  clay: [20, 20, 60],
  "sandy clay": [51, 7, 42],
  "silty clay": [7, 46, 47],
  "sandy clay loam": [60, 12, 28],
  "clay loam": [32, 34, 34],
  "silty clay loam": [9, 58, 33],
  loam: [41, 40, 19],
  "silt loam": [22, 65, 13],
  silt: [7, 88, 5],
  "sandy loam": [63, 25, 12],
  "loamy sand": [80, 14, 6],
  sand: [92, 5, 3],
};

/** The coord's two data axes: x is silt (right corner), y is clay (top
 *  corner); sand (left corner) is what is left. */
export const TEXTURE_COLORS: Record<string, string> = {
  clay: "#e8c4a0",
  "sandy clay": "#f3d9b1",
  "silty clay": "#dcc7e6",
  "sandy clay loam": "#f7e3a3",
  "clay loam": "#d9e3b0",
  "silty clay loam": "#c8dcea",
  loam: "#e2efc8",
  "silt loam": "#cfe6d6",
  silt: "#bfe0e0",
  "sandy loam": "#fbeec6",
  "loamy sand": "#fdf3d8",
  sand: "#fff7e6",
};

export const textureRegions = CLASSES.map(({ texture, v }) => ({
  texture,
  ring: v.map(([, silt, clay]) => [silt, clay] as Pt),
}));

export const textureNames = CLASSES.map(({ texture }) => {
  const [, silt, clay] = LABEL_AT[texture];
  return { texture, silt, clay };
});

// ─── samples ───────────────────────────────────────────────────────────────

const inside = (p: Pt, ring: Pt[]) => {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi)
      c = !c;
  }
  return c;
};

export const classify = (silt: number, clay: number) =>
  textureRegions.find((r) => inside([silt, clay], r.ring))?.texture ?? "loam";

/** 25 synthetic samples, clustered the way field soils are (most are loams,
 *  few are near the corners): a seeded jitter around a few centers. */
export const soils: (Share & { id: number; texture: string })[] = (() => {
  const rand = rng(11);
  const centers: [number, number][] = [
    [40, 18], [62, 15], [30, 32], [22, 45], [55, 30], [15, 10], [42, 8],
  ];
  return Array.from({ length: 25 }, (_, id) => {
    const [cs, cc] = centers[id % centers.length];
    let silt = cs + (rand() - 0.5) * 24;
    let clay = cc + (rand() - 0.5) * 18;
    silt = Math.max(2, Math.min(96, silt));
    clay = Math.max(2, Math.min(96 - silt, clay));
    const r = (n: number) => Math.round(n * 10) / 10;
    silt = r(silt);
    clay = r(clay);
    return { id, silt, clay, sand: r(100 - silt - clay), texture: classify(silt, clay) };
  });
})();

// ─── guides, as rows in data coordinates ───────────────────────────────────

/** A line of constant clay, silt or sand, as two rows sharing an `id`. */
type GuideRow = { id: string; silt: number; clay: number };

const STEP = 10;
const LEVELS = Array.from({ length: 100 / STEP - 1 }, (_, i) => (i + 1) * STEP);

/** Grid lines: for each level k, the three lines of constant share k,
 *  each from one edge of the triangle to another. */
export const gridLines: GuideRow[] = LEVELS.flatMap((k) => [
  // clay = k: horizontal, from the left edge (silt 0) to the right (sand 0)
  { id: `clay${k}`, silt: 0, clay: k },
  { id: `clay${k}`, silt: 100 - k, clay: k },
  // silt = k: parallel to the left edge, from the bottom to the right edge
  { id: `silt${k}`, silt: k, clay: 0 },
  { id: `silt${k}`, silt: k, clay: 100 - k },
  // sand = k: parallel to the right edge, from the bottom to the left edge
  { id: `sand${k}`, silt: 100 - k, clay: 0 },
  { id: `sand${k}`, silt: 0, clay: 100 - k },
]);

/** The triangle's three edges, as lines too. */
export const frame: GuideRow[] = [
  { id: "bottom", silt: 0, clay: 0 },
  { id: "bottom", silt: 100, clay: 0 },
  { id: "left", silt: 0, clay: 0 },
  { id: "left", silt: 0, clay: 100 },
  { id: "right", silt: 100, clay: 0 },
  { id: "right", silt: 0, clay: 100 },
];

const TICK = 3; // percent, outward along the grid line
const LABEL = 7; // percent, where the tick label's center sits
const ALL = [0, ...LEVELS, 100];

/**
 * Ticks extend each grid line past the edge it ends on, the USDA figure's
 * convention (clockwise): clay is read on the left edge along horizontal
 * lines, silt on the right edge along lines parallel to the left edge, sand
 * on the bottom edge along lines parallel to the right edge.
 */
const tickAt = (share: "clay" | "silt" | "sand", k: number, out: number) => {
  if (share === "clay") return { silt: -out, clay: k }; // left edge, leftward
  if (share === "silt") return { silt: k, clay: 100 - k + out }; // right edge, sand < 0
  return { silt: 100 - k + out, clay: -out }; // bottom edge, down-left
};

export const ticks: GuideRow[] = (["clay", "silt", "sand"] as const).flatMap((s) =>
  ALL.flatMap((k) => [
    { id: `${s}${k}t`, ...tickAt(s, k, 0) },
    { id: `${s}${k}t`, ...tickAt(s, k, TICK) },
  ])
);

export const tickLabels = (["clay", "silt", "sand"] as const).flatMap((s) =>
  ALL.filter((k) => k % 20 === 0 || STEP === 20).map((k) => ({
    id: `${s}${k}`,
    text: String(k),
    ...tickAt(s, k, LABEL),
  }))
);

/** Axis titles, centered on each edge and pushed out past the tick labels. */
export const titles = [
  { text: "Clay (%)", silt: -15, clay: 50, rotate: -60 },
  { text: "Silt (%)", silt: 57.5, clay: 57.5, rotate: 60 },
  { text: "Sand (%)", silt: 57.5, clay: -15, rotate: 0 },
];
