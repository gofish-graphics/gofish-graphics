// Renders the patterns and effects examples to PNGs at 2x.
//
//   node scratch/patterns-effects-post/render.mjs [view ...]
//
// With no arguments it renders every card, the poster and the collage into
// out/. A view is `poster`, `poster-features`, `collage`, `cover`, `cover-zoom` or `card-<id>`. It starts a Vite server
// on this folder (the library is imported from source), opens each view in
// headless Chromium and fails on any page error or console error.
//
// Vite, its Solid plugin and Playwright are the ones the tests package
// installs, so this folder needs no install of its own.
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const testsModules = resolve(here, "../../tests/node_modules");
const load = (path) => import(pathToFileURL(resolve(testsModules, path)).href);

const { createServer } = await load("vite/dist/node/index.js");
const { default: solid } = await load("vite-plugin-solid/dist/esm/index.mjs");
const { chromium } = await load("playwright/index.mjs");

const server = await createServer({
  configFile: false,
  root: here,
  logLevel: "warn",
  plugins: [solid()],
  // The Solid plugin dedupes solid-js from this folder, which has none: use
  // the library's own copy.
  resolve: {
    alias: [
      {
        find: /^solid-js(.*)$/,
        replacement: `${resolve(here, "../../packages/gofish-graphics/node_modules/solid-js")}$1`,
      },
    ],
  },
  server: { port: 3017, strictPort: false },
  // The library reads this build-time constant (see its vite.config.ts).
  define: { __GOFISH_PERF_INSTRUMENTATION__: "false" },
});
await server.listen();
const base = server.resolvedUrls.local[0];

/** Known warnings a view may print, matched exactly but for the distance.
 *  The Paper Cutout Streamgraph on poster-effects trips a GoFish layout
 *  bug: a wiggle-baseline stack draws past its own box (a minimal case
 *  draws 52 px past at 300 by 200). Only that warning, only there. */
const ALLOWED = {
  "poster-effects": [
    /^\[gofish:layout\] the graphic draws past the canvas on y: 0 px before it, [\d.]+ px after it\. Its own box reaches there, not a part the claim walk left out: layout drew it larger than its claim, or away from it\.$/,
  ],
};

const browser = await chromium.launch({ headless: true });
let failed = false;
try {
  const probe = await browser.newPage();
  await probe.goto(`${base}?view=list`);
  await probe.waitForFunction(() => window.__ids);
  const ids = await probe.evaluate(() => window.__ids);
  await probe.close();

  const sizes = {
    poster: [1200, 1500],
    "poster-features": [1200, 1500],
    "poster-code": [1200, 1500],
    "poster-code-og": [1200, 1500],
    "poster-code-paper": [1200, 1500],
    "poster-patterns": [1200, 1500],
    "poster-effects": [1200, 1500],
  };
  const all = [
    ...ids.map((id) => `card-${id}`),
    "poster",
    "poster-features",
    "poster-code",
    "poster-code-og",
    "poster-code-paper",
    "poster-patterns",
    "poster-effects",
    "collage",
    "cover",
    "cover-zoom",
    "cover-zoom-a",
    "cover-zoom-b",
    "cover-zoom-c",
    "cover-final",
  ];
  const wanted = process.argv.slice(2);
  const views = wanted.length ? wanted : all;

  for (const view of views) {
    const [w, h] = sizes[view] ?? [1200, 1200];
    const page = await browser.newPage({
      viewport: { width: w, height: h },
      deviceScaleFactor: 2,
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(`console: ${m.text()}`);
      if (
        m.type() === "warning" &&
        m.text().includes("[gofish") &&
        !(ALLOWED[view] ?? []).some((re) => re.test(m.text()))
      )
        errors.push(`warning: ${m.text()}`);
    });
    const query = view.startsWith("card-")
      ? `view=card&id=${view.slice(5)}`
      : `view=${view}`;
    await page.goto(`${base}?${query}`);
    await page
      .waitForFunction(() => window.__done || window.__error, null, {
        timeout: 60000,
      })
      .catch(() => errors.push("timed out waiting for the page"));
    const pageError = await page.evaluate(() => window.__error);
    if (pageError) errors.push(`render: ${pageError}`);
    const out = resolve(here, "out", `${view}.png`);
    await page.screenshot({
      path: out,
      clip: { x: 0, y: 0, width: w, height: h },
    });
    if (errors.length) {
      failed = true;
      console.error(`FAIL ${view}\n  ${errors.join("\n  ")}`);
    } else {
      console.log(`ok   ${view} -> ${out}`);
    }
    await page.close();
  }
} finally {
  await browser.close();
  await server.close();
}
if (failed) process.exit(1);
