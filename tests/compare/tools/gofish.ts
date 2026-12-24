import { tableFromArrays } from "apache-arrow";
import {
  Binning,
  chart as gofish,
  circle,
  Color,
  Curve,
  field,
  group,
  line,
  partition,
  rect,
  region,
  scatter,
} from "gofish-graphics";
import {
  BIN,
  COLOR,
  DOT_RADIUS,
  HEIGHT,
  LINE_COLORS,
  RAMP,
  rowsOf,
  WIDTH,
  type Chart,
  type Columns,
  type Tool,
} from "../charts";

const LINES = {
  legend: false,
  scales: { series: { color: Color.palette(LINE_COLORS) } },
};

const spec = (chart: Chart, rows: any) => {
  switch (chart) {
    case "histogram":
      return gofish(rows)
        .flow(partition({ by: field("x").bin(Binning.step(BIN)), dir: "x" }))
        .mark(rect({ h: field("x").count(), fill: COLOR }));
    case "density":
      return gofish(rows, {
        legend: false,
        scales: { continuous: { color: Color.gradient(RAMP) } },
      })
        .flow(
          partition({
            by: {
              x: field("x").bin(Binning.step(BIN)),
              y: field("y").bin(Binning.step(BIN)),
            },
          })
        )
        .mark(region({ fill: field("x").count() }));
    case "scatter":
      return gofish(rows)
        .flow(scatter({ x: "x", y: "y" }))
        .mark(circle({ r: DOT_RADIUS, fill: COLOR }));
    case "lines":
      return gofish(rows, LINES)
        .flow(group({ by: "series" }))
        .mark(
          line({ x: "x", y: "y", stroke: "series", curve: Curve.linear() })
        );
  }
};

const svgIn = (container: HTMLElement) =>
  new Promise<void>((resolve) => {
    const check = () => {
      if (!container.querySelector("svg")) return;
      observer.disconnect();
      resolve();
    };
    const observer = new MutationObserver(check);
    observer.observe(container, { childList: true, subtree: true });
    check();
  });

/** Every mark but the ticks of the axes, which are gray rects. */
const MARKS: Record<Chart, string> = {
  histogram: `rect[fill="${COLOR}"]`,
  density: `rect:not([fill="gray"])`,
  scatter: "ellipse",
  lines: "path",
};

const toolOf = (
  spec: (chart: Chart, data: any) => any,
  dataOf: (chart: Chart, columns: Columns) => unknown = rowsOf,
  renderer?: "svg"
): Tool => ({
  prepare(chart, columns) {
    const data = dataOf(chart, columns);
    return async (container) => {
      const view = await spec(chart, data).render(container, {
        w: WIDTH,
        h: HEIGHT,
        renderer,
      });
      // `render` resolves before the chart is laid out, so wait for its SVG,
      // which arrives whole.
      await svgIn(container);
      return {
        // Marks on a canvas are not in the DOM.
        marks: container.querySelector("canvas")
          ? undefined
          : () => container.querySelectorAll(MARKS[chart]).length,
        destroy: () => view.unmount(),
      };
    };
  },
});

export const tool = toolOf(spec);

/** The same charts with every mark drawn as SVG. */
export const svg = toolOf(spec, rowsOf, "svg");

/** The same charts over an Arrow table. */
export const arrow = toolOf(spec, (_chart, columns) =>
  tableFromArrays(columns)
);

/** The same lines in GoFish's other spelling: each row is placed, and a line
 *  connects the places. */
export const scatterLine = toolOf((_chart, rows) =>
  gofish(rows, LINES)
    .flow(group({ by: "series" }), scatter({ x: "x", y: "y" }))
    .mark(line({ stroke: "series", curve: Curve.linear() }))
);
