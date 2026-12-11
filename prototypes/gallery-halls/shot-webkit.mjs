// Phone pass for the gallery halls prototype: Playwright WebKit with an
// iPhone profile (390x844 at devicePixelRatio 3), plus an estimate of the
// composited layer memory of the 3D corridor.
// Serve a folder first (prototypes/gallery-halls or its pub/), then run:
//   node prototypes/gallery-halls/shot-webkit.mjs [baseURL] [label]
// PNGs land in tests/tmp/gallery-halls-webkit/<label>/.
// Desktop WebKit cannot reproduce an iOS out-of-memory kill, so the layer
// estimate is the memory signal; console and page errors are the rest.
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import { mkdirSync } from "fs";

const here = dirname(fileURLToPath(import.meta.url));
const { webkit, devices } = await import(
  join(here, "../../tests/node_modules/playwright/index.mjs")
);
const base = process.argv[2] || "http://localhost:8737/";
const label = process.argv[3] || "run";
const out = join(here, "../../tests/tmp/gallery-halls-webkit", label);
mkdirSync(out, { recursive: true });

const browser = await webkit.launch();
// iPhone 13 profile (dpr 3, touch, mobile, WebKit) at the full 390x844 screen
const IPHONE = {
  ...devices["iPhone 13"],
  viewport: { width: 390, height: 844 },
};
let failures = 0;

async function open(hash = "", opts = {}) {
  const ctx = await browser.newContext({ ...IPHONE });
  const page = await ctx.newPage();
  page._errors = [];
  page._requests = [];
  page.on(
    "console",
    (m) => m.type() === "error" && page._errors.push(m.text())
  );
  page.on("pageerror", (e) => page._errors.push(String(e)));
  page.on("request", (r) => page._requests.push(r.url()));
  if (opts.slow) await page.addInitScript(`window.__animScale = ${opts.slow}`);
  if (opts.lite) await page.addInitScript(`window.__forceLite = true`);
  page._slow = opts.slow || 1;
  await page.goto(base + hash, { waitUntil: "load" });
  await page.waitForFunction(() => window.__galleryReady, null, {
    timeout: 20000,
  });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(600);
  return page;
}
async function snap(page, name) {
  await page.screenshot({ path: join(out, name + ".png") });
  const errs = page._errors.length
    ? " ERRORS: " + page._errors.join(" | ")
    : "";
  if (errs) failures++;
  console.log(`${name.padEnd(22)}${errs}`);
}

// Sum of width x height x 4 bytes x dpr^2 over every element that gets its
// own composited layer with painted content: everything with a transform in
// the 3D world, plus the full-screen overlays. Worst case: assumes every
// layer is rasterized whole (WebKit tiles only very large layers, and tile
// coverage for planes that run past the eye is unreliable).
function layerEstimate() {
  const dpr = devicePixelRatio;
  const zoomOf = (el) => {
    let z = 1;
    for (let e = el; e; e = e.parentElement)
      z *= parseFloat(getComputedStyle(e).zoom) || 1;
    return z;
  };
  const paints = (el, cs) => {
    if (cs.backgroundImage !== "none") return true;
    if (!/rgba\(.*,\s*0\)|transparent/.test(cs.backgroundColor)) return true;
    if (parseFloat(cs.borderTopWidth) || parseFloat(cs.borderLeftWidth))
      return true;
    if (cs.boxShadow !== "none") return true;
    for (const c of el.childNodes) {
      if (c.nodeType === 3 && c.textContent.trim()) return true;
      if (c.nodeType === 1 && getComputedStyle(c).transform === "none")
        return true;
    }
    return false;
  };
  const world = document.getElementById("world");
  const list = world ? [...world.querySelectorAll("*")] : [];
  const overlays = [...document.querySelectorAll(".corr-vignette, #corr-hint")];
  let px = 0,
    n = 0,
    biggest = [];
  for (const el of [...list, ...overlays]) {
    const cs = getComputedStyle(el);
    if (cs.display === "none" || cs.visibility === "hidden") continue;
    let hidden = false;
    for (let e = el; e; e = e.parentElement)
      if (getComputedStyle(e).display === "none") hidden = true;
    if (hidden) continue;
    const isOverlay = overlays.includes(el);
    if (!isOverlay && cs.transform === "none") continue;
    if (!paints(el, cs)) continue;
    const z = zoomOf(el);
    const w =
      (isOverlay ? el.offsetWidth : parseFloat(cs.width)) * (isOverlay ? 1 : z);
    const h =
      (isOverlay ? el.offsetHeight : parseFloat(cs.height)) *
      (isOverlay ? 1 : z);
    const a = w * h;
    px += a;
    n++;
    biggest.push([a, el.className, Math.round(w), Math.round(h)]);
  }
  biggest.sort((x, y) => y[0] - x[0]);
  return {
    layers: n,
    cssMegapixels: +(px / 1e6).toFixed(2),
    megabytes: Math.round((px * dpr * dpr * 4) / 1048576),
    dpr,
    biggest: biggest.slice(0, 6).map((b) => `${b[1]} ${b[2]}x${b[3]}`),
  };
}

// the map: raised over the current view, then folded again
async function mapShot(page, name) {
  await page.click("#map-btn");
  await page.waitForTimeout(1200 * (page._slow || 1));
  await snap(page, name);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(900 * (page._slow || 1));
}

// 1. corridor on load, and its layer memory
let page = await open("", { slow: 6 });
await snap(page, "01-corridor-load");
await mapShot(page, "01b-map-raised");
const est = await page.evaluate(layerEstimate);
console.log("   layer estimate:", JSON.stringify(est));
const lite = await page.evaluate(() =>
  document.documentElement.classList.contains("lite")
);
console.log("   lite corridor:", lite);
const firstLoad = page._requests.filter(
  (u) => !u.startsWith("data:") && !u.startsWith("blob:")
);
console.log(
  "   requests on load:",
  firstLoad.map((u) => u.replace(base, "./")).join(" ")
);

// 2. walk a little by touch-like steps
await page.evaluate(() =>
  window.__gallery.walkTo(window.__gallery.G.walkMax / 2 || 0)
);
await page.waitForTimeout(1800);
await snap(page, "02-corridor-half");

// 3. entering a hall (6x slow motion), mid and done
await page.evaluate(() => window.__gallery.go("trees"));
await page.waitForTimeout(2600);
await snap(page, "03-enter-mid");
await page.waitForTimeout(5000);
await snap(page, "04-hall-trees");
await mapShot(page, "04b-map-in-hall");
const imgs = await page.evaluate(
  () =>
    [...document.querySelectorAll("#room img")].filter(
      (i) => i.complete && i.naturalWidth
    ).length
);
console.log("   loaded images in the hall:", imgs);
const packsSoFar = () =>
  page._requests
    .filter((u) => u.includes("pack-"))
    .map((u) => u.split("/").pop());
console.log("   packs fetched after entering Trees:", packsSoFar().join(" "));

// 4. a corner turn to the next hall, mid and done
await page.evaluate(() => window.__gallery.go("diagrams"));
await page.waitForTimeout(1300);
await snap(page, "05-turn-mid");
await page.waitForTimeout(2600);
await snap(page, "06-turn-done");

// 5. search across halls
await page.click("#search");
await page.keyboard.type("polar");
await page.waitForTimeout(2500);
await snap(page, "07-search-polar");
const hits = await page.evaluate(() => {
  const all = [...document.querySelectorAll("#search-view img")];
  return `${all.filter((i) => i.getAttribute("src")).length}/${all.length}`;
});
console.log("   search frames with a source:", hits);
console.log("   packs fetched so far:", packsSoFar().join(" "));
console.log(
  "   blob URLs alive:",
  await page.evaluate(
    () =>
      [...document.querySelectorAll("img")].filter((i) =>
        i.src.startsWith("blob:")
      ).length
  )
);
await page.keyboard.press("Escape");
await page.waitForTimeout(400);

// 6. back out to the corridor
await page.evaluate(() => window.__gallery.go(null));
await page.waitForTimeout(6000);
await snap(page, "08-back-in-corridor");
await page.context().close();

// 7. the lite corridor (the safety net), forced
page = await open("", { lite: true });
await snap(page, "09-lite-corridor");
await mapShot(page, "09c-lite-map-raised");
await page.evaluate(() => window.__gallery.go("bars"));
await page.waitForTimeout(900);
await snap(page, "10-lite-hall");
await page.evaluate(() => window.__gallery.go("lines"));
await page.waitForTimeout(900);
await snap(page, "11-lite-next-hall");
await page.evaluate(() => window.__gallery.go(null));
await page.waitForTimeout(900);
await snap(page, "12-lite-back");
await page.context().close();

await browser.close();
console.log(failures ? `${failures} problem(s)` : "ok");
