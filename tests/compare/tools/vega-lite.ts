import * as vega from "vega";
import { compile } from "vega-lite";
import {
  BIN,
  COLOR,
  DOT_RADIUS,
  HEIGHT,
  LINE_COLORS,
  LINE_DOMAIN,
  MARGIN,
  RAMP,
  rowsOf,
  WIDTH,
  X_DOMAIN,
  Y_DOMAIN,
  type Chart,
  type Tool,
} from "../charts";

const position = (field: string, domain?: number[]) => ({
  field,
  type: "quantitative",
  scale: domain && { domain, nice: false },
  axis: { grid: false },
});
const binned = (field: string, domain: number[]) => ({
  field,
  bin: { step: BIN, extent: domain },
  axis: { grid: false },
});
const count = { aggregate: "count", type: "quantitative" };

const encodings = (chart: Chart) => {
  switch (chart) {
    case "histogram":
      return {
        mark: { type: "bar", color: COLOR },
        encoding: {
          x: binned("x", X_DOMAIN),
          y: { ...count, axis: { grid: false } },
        },
      };
    case "density":
      return {
        mark: "rect",
        encoding: {
          x: binned("x", X_DOMAIN),
          y: binned("y", Y_DOMAIN),
          color: {
            ...count,
            scale: { range: RAMP, zero: true, interpolate: "lab" },
            legend: null,
          },
        },
      };
    case "scatter":
      return {
        mark: {
          type: "circle",
          size: (2 * DOT_RADIUS) ** 2,
          color: COLOR,
          opacity: 1,
        },
        encoding: { x: position("x", X_DOMAIN), y: position("y", Y_DOMAIN) },
      };
    case "lines":
      return {
        mark: { type: "line", strokeWidth: 1 },
        encoding: {
          x: position("x"),
          y: position("y", LINE_DOMAIN),
          color: {
            field: "series",
            type: "nominal",
            scale: { range: LINE_COLORS },
            legend: null,
          },
        },
      };
  }
};

export const tool: Tool = {
  prepare(chart, columns) {
    const rows = rowsOf(chart, columns);
    return async (container) => {
      // The rows go to the view by name. Written into the spec as `values`,
      // Vega-Lite would also hash them.
      const { spec } = compile({
        width: WIDTH - MARGIN.left - MARGIN.right,
        height: HEIGHT - MARGIN.top - MARGIN.bottom,
        data: { name: "table" },
        ...encodings(chart),
      } as any);
      const view = new vega.View(vega.parse(spec), {
        renderer: "canvas",
        container,
        hover: false,
      });
      await view.data("table", rows).runAsync();
      return { destroy: () => view.finalize() };
    };
  },
};
