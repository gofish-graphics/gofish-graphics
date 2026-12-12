// Headless screenshots of the three views of the atrium review page.
// Serve prototypes/ first, e.g. `python3 -m http.server 8761` from
// prototypes/, then run:
//   node prototypes/gallery-atrium/shot.mjs [baseURL]
// PNGs land in tests/tmp/gallery-atrium/.
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import { mkdirSync } from "fs";

const here = dirname(fileURLToPath(import.meta.url));
const { chromium } = await import(
  join(here, "../../tests/node_modules/playwright/index.mjs")
);
const base = process.argv[2] || "http://localhost:8761/gallery-atrium/";
const out = join(here, "../../tests/tmp/gallery-atrium");
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ headless: true });
for (const [name, hash, act] of [
  ["map", "#map"],
  ["map-hall", "#map", async (p) => p.click('[data-color="hall"]')],
  ["map-umap", "#map", async (p) => p.click('[data-pos="umap"]')],
  [
    "map-hover",
    "#map",
    async (p) => {
      const g = await p.$$("#map-svg g[style] ");
      const b = await g[40].boundingBox();
      await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    },
  ],
  ["plan", "#plan"],
  [
    "plan-hover",
    "#plan",
    async (p) => {
      const g = await p.$$("#plan-svg g[style] polygon");
      const b = await g[2].boundingBox();
      await p.mouse.move(b.x + 20, b.y + 20);
    },
  ],
  ["rooms", "#rooms"],
]) {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
  });
  const errs = [];
  page.on("pageerror", (e) => errs.push(String(e)));
  page.on("console", (m) => m.type() === "error" && errs.push(m.text()));
  await page.goto(base + hash);
  await page.waitForFunction(() => window.__galleryReady, null, {
    timeout: 20000,
  });
  await page.waitForTimeout(800);
  if (act) await act(page);
  await page.waitForTimeout(400);
  await page.screenshot({
    path: join(out, name + ".png"),
    fullPage: name === "rooms",
  });
  console.log(name, errs.length ? "ERRORS " + errs.join(" | ") : "ok");
  await page.close();
}
await browser.close();
