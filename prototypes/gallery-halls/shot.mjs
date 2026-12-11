// Screenshot pass for the gallery halls prototype.
// Serve this folder first, e.g. `python3 -m http.server 8737` from
// prototypes/gallery-halls, then run:
//   node prototypes/gallery-halls/shot.mjs [baseURL] [outDir]
// PNGs land in tests/tmp/<outDir> (default gallery-halls/). For the hosted
// copy, serve pub/ (built by build-pub.py) instead, and also run
// shot-webkit.mjs against it for the iPhone pass.
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import { mkdirSync } from "fs";

const here = dirname(fileURLToPath(import.meta.url));
const { chromium } = await import(
  join(here, "../../tests/node_modules/playwright/index.mjs")
);
const base = process.argv[2] || "http://localhost:8737/";
const out = join(here, "../../tests/tmp", process.argv[3] || "gallery-halls");
mkdirSync(out, { recursive: true });

const browser = await chromium.launch();
const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 844 };
let failures = 0;

async function open(viewport, hash = "", opts = {}) {
  const page = await browser.newPage({
    viewport,
    deviceScaleFactor: 1,
    hasTouch: !!opts.touch,
    isMobile: !!opts.touch,
    reducedMotion: opts.reduced ? "reduce" : "no-preference",
  });
  page._errors = [];
  page.on(
    "console",
    (m) => m.type() === "error" && page._errors.push(m.text())
  );
  page.on("pageerror", (e) => page._errors.push(String(e)));
  // slow motion (testing hook in index.html) so mid-transition frames can be caught
  if (opts.slow) await page.addInitScript(`window.__animScale = ${opts.slow}`);
  page._slow = opts.slow || 1;
  await page.goto(base + hash, { waitUntil: "load" });
  await page.waitForFunction(() => window.__galleryReady, null, {
    timeout: 20000,
  });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(500);
  return page;
}
async function snap(page, name) {
  await page.screenshot({ path: join(out, name + ".png") });
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth > innerWidth ||
      document.documentElement.scrollHeight > innerHeight
  );
  const errs = page._errors.length
    ? " ERRORS: " + page._errors.join(" | ")
    : "";
  // a corridor shot whose WebGL canvas drew nothing is a failure
  const colors = await page.evaluate(() => {
    const c = document.querySelector(".corr-canvas");
    const view = document.getElementById("corridor-view");
    const C3 = window.__gallery && window.__gallery.C3;
    if (!c || !view || view.hidden || !C3 || !C3.ready) return null;
    // the drawing buffer is cleared after it is shown, so draw a frame and
    // read it back in the same task
    C3.renderer.render(C3.active, C3.camera);
    const t = document.createElement("canvas");
    t.width = t.height = 64;
    const g = t.getContext("2d");
    g.drawImage(c, 0, 0, 64, 64);
    const d = g.getImageData(0, 0, 64, 64).data;
    const seen = new Set();
    for (let k = 0; k < d.length; k += 4)
      seen.add((d[k] >> 3) * 1024 + (d[k + 1] >> 3) * 32 + (d[k + 2] >> 3));
    return seen.size;
  });
  const blank = colors !== null && colors < 8;
  if (errs || overflow || blank) failures++;
  console.log(
    `${name.padEnd(22)}${overflow ? " PAGE OVERFLOW" : ""}${blank ? " BLANK CANVAS" : ""}${errs}`
  );
}

// the map: raised over the current view, then folded again
async function mapShot(page, name) {
  await page.click("#map-btn");
  await page.waitForTimeout(1200 * (page._slow || 1));
  await snap(page, name);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(900 * (page._slow || 1));
}

// 1. corridor on load
let page = await open(DESKTOP, "", { slow: 8 });
await snap(page, "01-corridor-load");
await mapShot(page, "01b-map-raised");

// 2. walk halfway with the wheel
await page.mouse.move(720, 450);
const half = await page.evaluate(() => window.__gallery.G.walkMax / 2);
for (let i = 0; i < Math.round(half / 240); i++)
  await page.mouse.wheel(0, -100); // scrolling up walks forward
await page.waitForTimeout(1600);
await snap(page, "02-corridor-half");

// 3. mid-transition into a hall (8x slow motion): enter Time from here
await page.evaluate(() => window.__gallery.go("time"));
await page.waitForTimeout(2000);
await snap(page, "03-enter-mid");
await page.waitForTimeout(1600);
await snap(page, "03b-enter-late");
await page.waitForTimeout(3000);
await snap(page, "03c-enter-done");

// back out of the hall (slow), mid frame
await page.keyboard.press("Escape");
await page.waitForTimeout(2400);
await snap(page, "08-exit-mid");
await page.waitForTimeout(4000);
await snap(page, "08b-exit-done");
await page.close();

// 4. the Trees hall start, 5. scrolled to its end wall
page = await open(DESKTOP, "#trees", { slow: 8 });
await snap(page, "04-trees-start");
await mapShot(page, "04b-map-in-hall");
await page.evaluate(() => {
  const s = document.querySelector("#room .scroller");
  s.scrollLeft = s.scrollWidth;
});
await page.waitForTimeout(800);
await snap(page, "05-trees-end");

// 6. mid corner turn to the next hall (8x slow motion)
await page.keyboard.press("]");
await page.waitForTimeout(1800);
await snap(page, "06-turn-mid");
await page.waitForTimeout(2400);
await snap(page, "06b-turn-done");
console.log("   after ] hash =", await page.evaluate(() => location.hash));

// 7. search results for "bar"
await page.click("#search");
await page.keyboard.type("bar");
await page.waitForTimeout(700);
await snap(page, "07-search-bar");
await page.keyboard.press("Escape");
await page.waitForTimeout(300);
await snap(page, "07b-search-cleared");
await page.close();

// 9. phone: corridor, a hall
page = await open(PHONE, "", { touch: true });
await snap(page, "09-phone-corridor");
await mapShot(page, "09b-phone-map-raised");
await page.evaluate(() => window.__gallery.go("coords"));
await page.waitForTimeout(1600);
await snap(page, "10-phone-hall");
await mapShot(page, "10b-phone-map-in-hall");
await page.close();

// 11. reduced motion crossfade sanity
page = await open(DESKTOP, "#bars", { reduced: true });
await page.keyboard.press("]");
await page.waitForTimeout(100);
await snap(page, "11-reduced-fade");
await page.close();

await browser.close();
console.log(failures ? `${failures} problem(s)` : "ok");
