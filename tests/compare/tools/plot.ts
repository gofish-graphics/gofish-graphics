import * as Plot from "@observablehq/plot";
import {
  BIN,
  COLOR,
  DOT_RADIUS,
  HEIGHT,
  LINE_COLORS,
  LINE_DOMAIN,
  MARGIN,
  RAMP,
  seriesName,
  WIDTH,
  X_DOMAIN,
  Y_DOMAIN,
  type Chart,
  type Tool,
} from "../charts";

const size = {
  width: WIDTH,
  height: HEIGHT,
  marginTop: MARGIN.top,
  marginRight: MARGIN.right,
  marginBottom: MARGIN.bottom,
  marginLeft: MARGIN.left,
};

// Channels are given as whole columns, which Plot takes as they are.
const spec = (chart: Chart, channels: any, length: number): any => {
  switch (chart) {
    case "histogram":
      return {
        x: { domain: X_DOMAIN },
        y: { nice: true },
        marks: [
          Plot.rectY(
            { length },
            Plot.binX(
              { y: "count" },
              { ...channels, interval: BIN, fill: COLOR }
            )
          ),
        ],
      };
    case "density":
      return {
        x: { domain: X_DOMAIN },
        y: { domain: Y_DOMAIN },
        color: { type: "linear", range: RAMP, zero: true, interpolate: "lab" },
        marks: [
          Plot.rect(
            { length },
            Plot.bin({ fill: "count" }, {
              x: { value: channels.x, interval: BIN },
              y: { value: channels.y, interval: BIN },
              inset: 0,
            } as any)
          ),
        ],
      };
    case "scatter":
      return {
        x: { domain: X_DOMAIN },
        y: { domain: Y_DOMAIN },
        marks: [
          Plot.dot({ length }, { ...channels, r: DOT_RADIUS, fill: COLOR }),
        ],
      };
    case "lines":
      return {
        x: { nice: true },
        y: { domain: LINE_DOMAIN },
        color: { range: LINE_COLORS },
        marks: [
          Plot.lineY(
            { length },
            {
              x: channels.x,
              y: channels.y,
              stroke: channels.series,
              strokeWidth: 1,
            }
          ),
        ],
      };
  }
};

const MARKS: Record<Chart, string> = {
  histogram: "[aria-label=rect] rect",
  density: "[aria-label=rect] rect",
  scatter: "[aria-label=dot] circle",
  lines: "[aria-label=line] path",
};

export const tool: Tool = {
  prepare(chart, columns) {
    const channels: any = { ...columns };
    if (chart === "lines")
      channels.series = Array.from(columns.series, seriesName);
    return async (container) => {
      container.append(
        Plot.plot({ ...size, ...spec(chart, channels, columns.x.length) })
      );
      return {
        marks: () => container.querySelectorAll(MARKS[chart]).length,
        destroy: () => {},
      };
    };
  },
};
