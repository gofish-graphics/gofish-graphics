/** The page `run.ts` drives: it loads one tool and times its renders. */
import {
  CHARTS,
  type Chart,
  type Columns,
  type Drawn,
  type Render,
  type Tool,
} from "../charts";

const TOOLS: Record<string, () => Promise<{ tool: Tool }>> = {
  gofish: () => import("../tools/gofish"),
  "gofish-svg": async () => ({
    tool: (await import("../tools/gofish")).svg,
  }),
  "gofish-arrow": async () => ({
    tool: (await import("../tools/gofish")).arrow,
  }),
  "gofish-scatter-line": async () => ({
    tool: (await import("../tools/gofish")).scatterLine,
  }),
  mosaic: () => import("../tools/mosaic"),
  "vega-lite": () => import("../tools/vega-lite"),
  plot: () => import("../tools/plot"),
  genomespy: () => import("../tools/genomespy"),
  uplot: () => import("../tools/uplot"),
};

const container = document.getElementById("chart")!;
const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
const task = () => new Promise((resolve) => setTimeout(resolve));
const collect = () => (globalThis as any).gc?.();

/** When the next frame is on the screen, by the browser's own clock: a dot of
 *  text is put on the page, and its Element Timing entry says when the frame
 *  that holds it was presented. Animation frame callbacks would come too early,
 *  since they do not wait until a large SVG is turned into pixels. */
const nextFramePresented = (): Promise<number> =>
  new Promise((resolve) => {
    new PerformanceObserver((list, observer) => {
      observer.disconnect();
      resolve((list.getEntries()[0] as any).renderTime);
    }).observe({ type: "element", buffered: false });
    const dot = document.createElement("p");
    dot.setAttribute("elementtiming", "dot");
    dot.textContent = ".";
    document.getElementById("dot")!.replaceChildren(dot);
  });

/** Reading a pixel waits until everything drawn on the canvas is done. */
const finishCanvas = (canvas: HTMLCanvasElement) => {
  const gl = canvas.getContext("webgl2");
  if (gl) {
    gl.finish();
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  } else canvas.getContext("2d")?.getImageData(0, 0, 1, 1);
};

let render: Render;
let drawn: Drawn | undefined;

const bench = {
  async prepare(name: string, chart: Chart, n: number) {
    const { tool } = await TOOLS[name]();
    const response = await fetch(`/data/${chart}-${n}.bin`);
    const buffer = await response.arrayBuffer();
    const columns: Columns = Object.fromEntries(
      CHARTS[chart].columns.map((column, i) => [
        column,
        new Float64Array(buffer, i * n * 8, n),
      ])
    );
    const t0 = performance.now();
    await tool.start?.();
    const t1 = performance.now();
    render = await tool.prepare(chart, columns);
    return { startMs: t1 - t0, prepareMs: performance.now() - t1 };
  },

  /** One render, from the call to the first frame that shows it. */
  async sample() {
    drawn?.destroy();
    drawn = undefined;
    container.replaceChildren();
    collect();
    await frame();
    await task();
    const t0 = performance.now();
    drawn = await render(container);
    let end = await nextFramePresented();
    // A canvas may be presented while the GPU is still drawing it.
    const canvases = container.querySelectorAll("canvas");
    if (canvases.length > 0) {
      canvases.forEach(finishCanvas);
      end = performance.now();
    }
    return { ms: end - t0, marks: drawn.marks?.() };
  },

  webglRenderer(): string {
    const gl = document.createElement("canvas").getContext("webgl2");
    const info = gl?.getExtension("WEBGL_debug_renderer_info");
    return gl && info
      ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL)
      : "no WebGL";
  },
};

export type Bench = typeof bench;
(globalThis as any).bench = bench;
