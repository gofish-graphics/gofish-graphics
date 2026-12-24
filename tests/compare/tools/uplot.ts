import uPlot from "uplot";
import "uplot/dist/uPlot.min.css";
import {
  HEIGHT,
  LINE_COLORS,
  LINE_COUNT,
  LINE_DOMAIN,
  seriesName,
  WIDTH,
  type Tool,
} from "../charts";

export const tool: Tool = {
  // One x column that the lines share, then one y column per line.
  prepare(_chart, { x, y }) {
    const length = x.length / LINE_COUNT;
    const data = [
      x.subarray(0, length),
      ...LINE_COLORS.map((_, i) => y.subarray(i * length, (i + 1) * length)),
    ] as uPlot.AlignedData;
    return (container) =>
      new Promise((resolve) => {
        const chart = new uPlot(
          {
            width: WIDTH,
            height: HEIGHT,
            legend: { show: false },
            cursor: { show: false },
            scales: {
              x: { time: false, range: [0, length] },
              y: { range: LINE_DOMAIN },
            },
            axes: [{ grid: { show: false } }, { grid: { show: false } }],
            series: [
              {},
              ...LINE_COLORS.map((stroke, i) => ({
                label: seriesName(i),
                stroke,
                width: 1,
              })),
            ],
            hooks: {
              // Called when the lines and axes are on the canvas.
              draw: [() => resolve({ destroy: () => chart.destroy() })],
            },
          },
          data,
          container
        );
      });
  },
};
