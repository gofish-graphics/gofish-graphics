/** Times GoFish next to other visualization tools. See README.md. */
import { chromium, type BrowserServer, type Page } from "playwright";
import { build, preview } from "vite";
import { PNG } from "pngjs";
import { execSync, spawn, type ChildProcess } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { cpus, platform, release } from "node:os";
import { join, relative } from "node:path";
import { createInterface } from "node:readline";
import { parseArgs } from "node:util";
import {
  CHARTS,
  COLOR,
  DOT_RADIUS,
  HEIGHT,
  LINE_COLORS,
  LINE_COUNT,
  LINE_DOMAIN,
  WIDTH,
  X_DOMAIN,
  Y_DOMAIN,
  type Chart,
} from "./charts";
import { generate, markCount, toBytes } from "./data";
import type { Bench } from "./page/main";

const HERE = import.meta.dirname;
const REPO = join(HERE, "../..");
const GOFISH = join(REPO, "packages/gofish-graphics");
const OUT = join(REPO, "tests/tmp/compare");
/** The built page and its data. `dist` is ignored by git, ESLint and Prettier. */
const SITE = join(HERE, "dist");
const DATA = join(SITE, "data");
const SCREENSHOTS = join(OUT, "screenshots");
const PYTHON_SCRIPT = join(HERE, "tools/fastplotlib_bench.py");

/** A render longer than this is a failure. */
const RENDER_LIMIT_MS = 60_000;
/** How long the untimed steps (starting, preparing the data) may take. */
const SETUP_LIMIT_MS = 300_000;
/** At least this share of the picture must be colored for a chart to count as
 *  drawn. The thinnest chart, ten lines, colors about 3% of it. */
const MIN_INK = 0.01;

const TOOLS: Record<Chart, string[]> = {
  histogram: ["gofish", "gofish-arrow", "mosaic", "vega-lite", "plot"],
  density: ["gofish", "gofish-arrow", "mosaic", "vega-lite", "plot"],
  scatter: [
    "gofish",
    "gofish-svg",
    "gofish-arrow",
    "genomespy",
    "vega-lite",
    "plot",
    "fastplotlib",
  ],
  lines: [
    "gofish",
    "gofish-svg",
    "gofish-scatter-line",
    "uplot",
    "vega-lite",
    "plot",
    "fastplotlib",
  ],
};

const { values: flags } = parseArgs({
  options: {
    chart: { type: "string", multiple: true },
    tool: { type: "string", multiple: true },
    n: { type: "string", multiple: true },
    /** The graphics backend of the browser. Left out, Chrome picks one, which
     *  is software where there is no GPU. */
    gl: {
      type: "string",
      default: platform() === "darwin" ? "metal" : undefined,
    },
    "skip-build": { type: "boolean", default: false },
  },
});
const allTools = [...new Set(Object.values(TOOLS).flat())];
const oneOf = (flag: string, given: string[] | undefined, known: string[]) => {
  for (const value of given ?? [])
    if (!known.includes(value))
      throw new Error(`--${flag} ${value}: expected ${known.join(", ")}`);
  return given ?? known;
};
const charts = oneOf("chart", flags.chart, Object.keys(CHARTS)) as Chart[];
const tools = oneOf("tool", flags.tool, allTools);
const sizesOf = (chart: Chart): number[] =>
  flags.n?.map((n) => Number(n)) ?? [...CHARTS[chart].sizes];

// --- One render session per tool, chart and size --------------------------

type Setup = { startMs: number; prepareMs: number };
type Sample = { ms: number; marks?: number };
/** A tool that has its data and is ready to draw it. */
type Session = {
  setup: Setup;
  sample: () => Promise<Sample>;
  screenshot: () => Promise<PNG>;
  kill: () => Promise<void> | void;
};

const within = async <T>(ms: number, what: string, work: Promise<T>) => {
  let timer: NodeJS.Timeout;
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error(`${what} took over ${ms / 1000} s`)),
      ms
    );
  });
  return Promise.race([work, limit]).finally(() => clearTimeout(timer));
};

const launch = (): Promise<BrowserServer> =>
  chromium.launchServer({
    // The full browser in its new headless mode. The default headless shell
    // cannot use a GPU.
    channel: "chromium",
    headless: true,
    args: [
      ...(flags.gl
        ? [`--use-angle=${flags.gl}`, "--ignore-gpu-blocklist"]
        : []),
      "--js-flags=--expose-gc",
    ],
  });

const bench = <K extends "prepare" | "sample" | "webglRenderer">(
  page: Page,
  method: K,
  ...args: Parameters<Bench[K]>
): Promise<Awaited<ReturnType<Bench[K]>>> =>
  page.evaluate(
    ([method, args]) => (globalThis as any).bench[method](...args),
    [method, args] as const
  );

const openPage = async (url: string) => {
  const server = await launch();
  try {
    const browser = await chromium.connect(server.wsEndpoint());
    const page = await browser.newPage({
      // Room under the chart for the dot that times its frame.
      viewport: { width: WIDTH, height: HEIGHT + 40 },
      deviceScaleFactor: 1,
    });
    page.setDefaultTimeout(SETUP_LIMIT_MS);
    await page.goto(url);
    return { server, browser, page };
  } catch (error) {
    await server.kill();
    throw error;
  }
};

const openInBrowser = async (
  url: string,
  tool: string,
  chart: Chart,
  n: number
): Promise<Session> => {
  const { server, page } = await openPage(url);
  // An error that the tool does not pass on: from a crash, an event handler,
  // or one that it only logs.
  const errors: string[] = [];
  const crash = new Promise<never>((_, reject) =>
    page.on("crash", () =>
      reject(new Error("the page crashed (out of memory)"))
    )
  );
  crash.catch(() => {});
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  const run = async <T>(ms: number, what: string, work: Promise<T>) => {
    try {
      const result = await within(ms, what, Promise.race([work, crash]));
      if (errors.length > 0) throw new Error("it logged an error");
      return result;
    } catch (error) {
      const message = (error as Error).message.split("\n")[0];
      throw new Error([message, ...new Set(errors)].join("; "), {
        cause: error,
      });
    }
  };
  const kill = () => server.kill();
  try {
    const setup = await run(
      SETUP_LIMIT_MS,
      "preparing the data",
      bench(page, "prepare", tool, chart, n)
    );
    return {
      setup,
      sample: () => run(RENDER_LIMIT_MS, "the render", bench(page, "sample")),
      screenshot: async () =>
        PNG.sync.read(
          await page.screenshot({
            clip: { x: 0, y: 0, width: WIDTH, height: HEIGHT },
          })
        ),
      kill,
    };
  } catch (error) {
    await kill();
    throw error;
  }
};

let vulkanAdapter: string | undefined;

const openPython = async (chart: Chart, n: number): Promise<Session> => {
  const pixels = join(OUT, "fastplotlib.rgba");
  const job = {
    chart,
    n,
    file: join(DATA, `${chart}-${n}.bin`),
    pixels,
    width: WIDTH,
    height: HEIGHT,
    radius: DOT_RADIUS,
    color: COLOR,
    lineColors: LINE_COLORS,
    xDomain: chart === "scatter" ? X_DOMAIN : [0, n / LINE_COUNT],
    yDomain: chart === "scatter" ? Y_DOMAIN : LINE_DOMAIN,
  };
  const child: ChildProcess = spawn(
    "uv",
    ["run", "--script", PYTHON_SCRIPT, JSON.stringify(job)],
    { stdio: ["pipe", "pipe", "pipe"], detached: true }
  );
  let stderr = "";
  child.stderr!.on("data", (chunk) => (stderr += chunk));
  const lines = createInterface({ input: child.stdout! })[
    Symbol.asyncIterator
  ]();
  const ended = new Promise<void>((resolve) => {
    child.on("close", () => resolve());
    child.on("error", (error) => {
      stderr += error.message;
      resolve();
    });
  });
  const next = async (): Promise<any> => {
    const { value, done } = await lines.next();
    if (!done) return JSON.parse(value);
    await ended;
    throw new Error(stderr.trim().split("\n").at(-1) || "the script ended");
  };
  // uv runs Python as a child, so stop the whole group.
  const kill = () => {
    if (child.pid && child.exitCode === null)
      process.kill(-child.pid, "SIGKILL");
  };
  let shape = { width: WIDTH, height: HEIGHT };
  try {
    const { adapter, ...setup } = await within(
      SETUP_LIMIT_MS,
      "starting Python",
      next()
    );
    vulkanAdapter = adapter;
    return {
      setup,
      sample: async () => {
        child.stdin!.write("\n");
        const { ms, ...size } = await within(
          RENDER_LIMIT_MS,
          "the render",
          next()
        );
        shape = size;
        return { ms };
      },
      screenshot: async () => {
        const png = new PNG(shape);
        png.data = readFileSync(pixels);
        return png;
      },
      kill,
    };
  } catch (error) {
    kill();
    throw error;
  }
};

// --- Measuring ------------------------------------------------------------

/** The share of pixels with a color. The axes are gray. */
const inkOf = ({ data }: PNG): number => {
  let colored = 0;
  for (let i = 0; i < data.length; i += 4) {
    const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
    if (Math.max(r, g, b) - Math.min(r, g, b) > 10) colored++;
  }
  return colored / (data.length / 4);
};

const median = (values: number[]): number => {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length >> 1;
  return sorted.length % 2
    ? sorted[middle]
    : (sorted[middle - 1] + sorted[middle]) / 2;
};

/** How many samples to take after a warmup that took `ms`. */
const sampleCount = (ms: number): number =>
  ms < 2_000 ? 5 : ms < 10_000 ? 3 : 1;

type Result = {
  chart: Chart;
  tool: string;
  n: number;
  /** Why there is no time. */
  failure?: string;
  medianMs?: number;
  minMs?: number;
  samplesMs: number[];
  warmupMs?: number;
  /** The share of the picture that is colored, to compare the drawings. */
  ink?: number;
} & Partial<Setup>;

const measure = async (
  url: string,
  chart: Chart,
  tool: string,
  n: number,
  marks: number,
  saveScreenshot: boolean
): Promise<Result> => {
  const result: Result = { chart, tool, n, samplesMs: [] };
  let session: Session | undefined;
  try {
    session = await (tool === "fastplotlib"
      ? openPython(chart, n)
      : openInBrowser(url, tool, chart, n));
    Object.assign(result, session.setup);
    /** One render, checked to have drawn the chart. */
    const sample = async () => {
      const { ms, marks: drawn } = await session!.sample();
      if (ms > RENDER_LIMIT_MS) throw new Error("the render took over 60 s");
      if (drawn !== undefined && drawn < marks)
        throw new Error(`it drew ${drawn} of ${marks} marks`);
      const picture = await session!.screenshot();
      result.ink = inkOf(picture);
      if (saveScreenshot)
        writeFileSync(
          join(SCREENSHOTS, `${chart}-${tool}.png`),
          PNG.sync.write(picture)
        );
      if (result.ink < MIN_INK) throw new Error("it drew an empty chart");
      return ms;
    };
    result.warmupMs = await sample();
    for (let i = sampleCount(result.warmupMs); i > 0; i--)
      result.samplesMs.push(await sample());
    result.medianMs = median(result.samplesMs);
    result.minMs = Math.min(...result.samplesMs);
  } catch (error) {
    result.failure = (error as Error).message.split("\n")[0];
  } finally {
    await session?.kill();
  }
  return result;
};

// --- Reporting ------------------------------------------------------------

const count = (n: number): string =>
  n >= 1e6 ? `${n / 1e6}M` : n >= 1e3 ? `${n / 1e3}k` : `${n}`;

const table = (
  results: Result[],
  chart: Chart,
  cell: (result: Result) => string
): string => {
  const mine = results.filter((r) => r.chart === chart);
  const sizes = [...new Set(mine.map((r) => r.n))];
  const names = [...new Set(mine.map((r) => r.tool))];
  return [
    `| tool | ${sizes.map(count).join(" | ")} |`,
    `| --- |${" ---: |".repeat(sizes.length)}`,
    ...names.map((tool) => {
      const cells = sizes.map((n) => {
        const result = mine.find((r) => r.tool === tool && r.n === n);
        return result ? cell(result) : "skipped";
      });
      return `| ${tool} | ${cells.join(" | ")} |`;
    }),
  ].join("\n");
};

const ms = (value: number): string =>
  value < 100 ? value.toFixed(1) : value.toFixed(0);

const report = (meta: object, results: Result[]): string =>
  [
    "# Comparison",
    Object.entries(meta)
      .map(([key, value]) =>
        typeof value === "object"
          ? `- ${key}: ${Object.entries(value)
              .map(([name, version]) => `${name} ${version}`)
              .join(", ")}`
          : `- ${key}: ${value}`
      )
      .join("\n"),
    ...charts.flatMap((chart) => [
      `## ${chart}`,
      "Median ms to draw (fastest, number of samples).",
      table(results, chart, (r) =>
        r.failure
          ? `failed: ${r.failure.replaceAll("|", "\\|")}`
          : `${ms(r.medianMs!)} (${ms(r.minMs!)}, ${r.samplesMs.length})`
      ),
      "Not part of the times above: ms to turn the columns into the tool's own input.",
      table(results, chart, (r) =>
        r.prepareMs === undefined ? "failed" : ms(r.prepareMs)
      ),
    ]),
  ].join("\n\n") + "\n";

const versionOf = (name: string): string =>
  JSON.parse(
    readFileSync(join(HERE, "node_modules", name, "package.json"), "utf-8")
  ).version;

const shell = (command: string): string =>
  execSync(command, { cwd: REPO, encoding: "utf-8" }).trim();

// --- Main -----------------------------------------------------------------

if (!flags["skip-build"]) {
  const step = (command: string) =>
    execSync(command, { cwd: REPO, stdio: "inherit" });
  step("pnpm --filter gofish-ir build");
  step("pnpm --filter gofish-graphics build");
}
await build({
  root: join(HERE, "page"),
  configFile: false,
  logLevel: "warn",
  resolve: {
    alias: { "gofish-graphics": join(GOFISH, "dist/index.js") },
    dedupe: ["solid-js"],
  },
  build: {
    outDir: SITE,
    emptyOutDir: true,
    target: "esnext",
    chunkSizeWarningLimit: Infinity,
  },
});
mkdirSync(DATA, { recursive: true });
mkdirSync(SCREENSHOTS, { recursive: true });
const site = await preview({
  configFile: false,
  root: HERE,
  logLevel: "warn",
  build: { outDir: SITE },
  preview: { port: 0 },
});
const url = site.resolvedUrls!.local[0];

try {
  const { server, browser, page } = await openPage(url);
  const meta: Record<string, unknown> = {
    date: new Date().toISOString(),
    system: `${platform()} ${release()}, ${cpus()[0].model}, ${cpus().length} cores`,
    chromium: browser.version(),
    webgl: await bench(page, "webglRenderer"),
    versions: {
      gofish: `${shell("git describe --always --dirty")}`,
      ...Object.fromEntries(
        [
          "@uwdata/vgplot",
          "@observablehq/plot",
          "@genome-spy/core",
          "uplot",
          "vega",
          "vega-lite",
        ].map((name) => [name, versionOf(name)])
      ),
      fastplotlib: readFileSync(PYTHON_SCRIPT, "utf-8").match(
        /fastplotlib==([\d.]+)/
      )![1],
    },
  };
  await server.kill();

  const results: Result[] = [];
  const save = () => {
    if (vulkanAdapter) meta["wgpu (fastplotlib)"] = vulkanAdapter;
    writeFileSync(
      join(OUT, "results.json"),
      JSON.stringify({ meta, results }, null, 2)
    );
    writeFileSync(join(OUT, "results.md"), report(meta, results));
  };
  for (const chart of charts) {
    const failed = new Set<string>();
    for (const [i, n] of sizesOf(chart).entries()) {
      const columns = generate(chart, n);
      writeFileSync(join(DATA, `${chart}-${n}.bin`), toBytes(chart, columns));
      const marks = markCount(chart, columns);
      for (const tool of TOOLS[chart]) {
        if (!tools.includes(tool) || failed.has(tool)) continue;
        const result = await measure(url, chart, tool, n, marks, i === 0);
        results.push(result);
        // Larger data would fail as well.
        if (result.failure) failed.add(tool);
        console.log(
          `${chart} ${tool} ${count(n)}: ${result.failure ?? `${ms(result.medianMs!)} ms`}`
        );
        save();
      }
    }
  }
  console.log(`\n${report(meta, results)}`);
  console.log(
    `Results and screenshots: ${relative(process.cwd(), OUT) || OUT}`
  );
} finally {
  await site.close();
}
process.exit(0);
