import { embed } from "@genome-spy/core";
import { COLOR, DOT_RADIUS, X_DOMAIN, Y_DOMAIN, type Tool } from "../charts";

const spec: any = {
  datasets: { table: [] },
  data: { name: "table" },
  mark: {
    type: "point",
    size: (2 * DOT_RADIUS) ** 2,
    color: COLOR,
    opacity: 1,
    strokeWidth: 0,
    tooltip: null,
  },
  encoding: {
    x: {
      field: "x",
      type: "quantitative",
      scale: { domain: X_DOMAIN, zoom: false },
    },
    y: {
      field: "y",
      type: "quantitative",
      scale: { domain: Y_DOMAIN, zoom: false },
    },
  },
};

export const tool: Tool = {
  prepare(_chart, { x, y }) {
    // Its shaders read 32-bit floats.
    const table = {
      length: x.length,
      columns: { x: Float32Array.from(x), y: Float32Array.from(y) },
    };
    return async (container) => {
      let failure: unknown;
      const api = await embed(container, spec, {
        renderer: "webgl",
        onError: (error) => {
          failure = error;
        },
      });
      if (failure) throw failure;
      // Schedules the draw for the next animation frame.
      api.datasets.setColumns("table", table);
      return { destroy: () => api.finalize() };
    };
  },
};
