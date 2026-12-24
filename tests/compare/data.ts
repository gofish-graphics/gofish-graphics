/** The one data generator. Its columns are written to a file of float64 values,
 *  one column after another, which the page and the Python script both read. */
import {
  BIN,
  CHARTS,
  LINE_COUNT,
  LINE_DOMAIN,
  X_DOMAIN,
  Y_DOMAIN,
  type Chart,
  type Columns,
} from "./charts";

/** mulberry32: a small seeded generator of numbers in [0, 1). */
const random = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const normal = (rand: () => number): number =>
  Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());

/** Clusters: share of the rows, center, spread, and how y follows x. */
const CLUSTERS = [
  { share: 0.45, x: 34, y: 24, sx: 9, sy: 6, slope: 0.4 },
  { share: 0.3, x: 66, y: 41, sx: 7, sy: 7, slope: -0.3 },
  { share: 0.15, x: 78, y: 15, sx: 5, sy: 4, slope: 0 },
];

/** One point: from a cluster, or (a tenth of the time) from anywhere. */
const point = (rand: () => number): [number, number] => {
  for (;;) {
    let pick = rand();
    const c = CLUSTERS.find((c) => (pick -= c.share) < 0);
    if (!c) return [rand() * X_DOMAIN[1], rand() * Y_DOMAIN[1]];
    const dx = normal(rand) * c.sx;
    const x = c.x + dx;
    const y = c.y + c.slope * dx + normal(rand) * c.sy;
    if (x >= 0 && x < X_DOMAIN[1] && y >= 0 && y < Y_DOMAIN[1]) return [x, y];
  }
};

export const generate = (chart: Chart, n: number): Columns => {
  const rand = random(1);
  const x = new Float64Array(n);
  const y = new Float64Array(n);
  if (chart !== "lines") {
    for (let i = 0; i < n; i++) [x[i], y[i]] = point(rand);
    return chart === "histogram" ? { x } : { x, y };
  }
  // Random walks that turn back at the edges of the domain. A step shrinks as
  // the walk gets longer, so the lines look alike at every n.
  const series = new Float64Array(n);
  const length = n / LINE_COUNT;
  const [low, high] = LINE_DOMAIN;
  const step = 25 / Math.sqrt(length);
  for (let s = 0; s < LINE_COUNT; s++) {
    let v = 5 + 10 * s;
    for (let i = 0; i < length; i++) {
      const row = s * length + i;
      series[row] = s;
      x[row] = i;
      v += normal(rand) * step;
      if (v < low) v = 2 * low - v;
      if (v > high) v = 2 * high - v;
      y[row] = v;
    }
  }
  return { series, x, y };
};

export const toBytes = (chart: Chart, columns: Columns): Uint8Array =>
  Buffer.concat(
    CHARTS[chart].columns.map((name) => new Uint8Array(columns[name].buffer))
  );

/** How many marks the chart has: a bin or cell with no rows has none. */
export const markCount = (chart: Chart, { x, y }: Columns): number => {
  if (chart === "scatter") return x.length;
  if (chart === "lines") return LINE_COUNT;
  const cells = new Set<number>();
  for (let i = 0; i < x.length; i++)
    cells.add(
      Math.floor(x[i] / BIN) +
        (chart === "density" ? 1000 * Math.floor(y[i] / BIN) : 0)
    );
  return cells.size;
};
