/** What every tool is given: the charts, their sizes, and one spelling of each
 *  bin width, domain and color, so the drawings differ only in styling. */

/** The size of the whole graphic, axes included. */
export const WIDTH = 800;
export const HEIGHT = 600;
/** The room left for axes, for the tools that ask the caller for it. */
export const MARGIN = { top: 10, right: 20, bottom: 40, left: 60 };

export const X_DOMAIN: [number, number] = [0, 100];
export const Y_DOMAIN: [number, number] = [0, 65];
/** 40 bins over x, 26 over y. The width is exact in binary, so every tool
 *  computes the same edges, and a bin holds its low edge and not its high one. */
export const BIN = 2.5;

export const LINE_COUNT = 10;
export const LINE_DOMAIN: [number, number] = [0, 100];

export const DOT_RADIUS = 2;
export const COLOR = "#4682b4";
export const RAMP = ["#deebf7", "#08306b"];
export const LINE_COLORS = [
  "#4e79a7",
  "#f28e2c",
  "#e15759",
  "#76b7b2",
  "#59a14f",
  "#edc949",
  "#af7aa1",
  "#ff9da7",
  "#9c755f",
  "#1f77b4",
];

export const CHARTS = {
  histogram: { columns: ["x"], sizes: [100_000, 1_000_000, 10_000_000] },
  density: { columns: ["x", "y"], sizes: [100_000, 1_000_000, 5_000_000] },
  scatter: { columns: ["x", "y"], sizes: [10_000, 100_000, 1_000_000] },
  lines: { columns: ["series", "x", "y"], sizes: [10_000, 100_000, 1_000_000] },
} as const;

export type Chart = keyof typeof CHARTS;
export type Columns = Record<string, Float64Array>;

/** What a tool drew. */
export type Drawn = {
  /** How many bars, cells, dots or lines are in the DOM, for an SVG tool. */
  marks?: () => number;
  destroy: () => void;
};

/** The timed part: resolves when the tool says that it is done. */
export type Render = (container: HTMLElement) => Promise<Drawn>;

export type Tool = {
  /** Starts what the tool needs once per page. Timed apart, as `startMs`. */
  start?: () => Promise<void>;
  /** Turns the columns into the tool's own input. Timed apart, as `prepareMs`. */
  prepare: (chart: Chart, columns: Columns) => Render | Promise<Render>;
};

/** The columns as an array of row objects. */
export const rowsOf = (chart: Chart, columns: Columns): any[] => {
  const { x, y, series } = columns;
  if (chart === "histogram") return Array.from(x, (v) => ({ x: v }));
  if (chart === "lines")
    return Array.from(x, (v, i) => ({
      series: seriesName(series[i]),
      x: v,
      y: y[i],
    }));
  return Array.from(x, (v, i) => ({ x: v, y: y[i] }));
};

export const seriesName = (i: number): string => `s${i}`;
