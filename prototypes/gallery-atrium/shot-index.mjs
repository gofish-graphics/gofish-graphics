// Screenshots of the entrance, the index and the by-operator atrium, headless.
//   node prototypes/gallery-atrium/shot-index.mjs [base-url] [only]
// base-url defaults to the local page; pass .../gallery-atrium/pub/index.html
// for the hosted copy. Shots go to tests/tmp/gallery-atrium-idx/.
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../..");
const { chromium } = await import(
  resolve(ROOT, "tests/node_modules/playwright/index.mjs")
);
const URL_ =
  process.argv[2] || "http://127.0.0.1:8762/gallery-atrium/atrium.html";
const ONLY = process.argv[3] || "";
const PUB = URL_.includes("/pub/");
const OUT = resolve(ROOT, "tests/tmp/gallery-atrium-idx", PUB ? "pub" : "");
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({
  headless: true,
  args: [
    "--headless=new",
    "--enable-gpu",
    "--use-angle=metal",
    "--ignore-gpu-blocklist",
  ],
});
const errors = [];
const SIZES = {
  desk: { width: 1440, height: 900 },
  phone: { width: 390, height: 844 },
};

async function open(hash, size, opts = {}) {
  const ctx = await browser.newContext({
    viewport: SIZES[size],
    deviceScaleFactor: 1,
    hasTouch: size === "phone",
    isMobile: size === "phone",
  });
  if (opts.grouping)
    await ctx.addInitScript(
      (g) => sessionStorage.setItem("atrium-grouping", g),
      opts.grouping
    );
  const page = await ctx.newPage();
  const three = [];
  page.on("request", (r) => r.url().includes("three") && three.push(r.url()));
  page.on(
    "console",
    (m) => m.type() === "error" && errors.push(`${hash} ${size}: ${m.text()}`)
  );
  page.on("pageerror", (e) =>
    errors.push(`${hash} ${size}: pageerror ${e.message}`)
  );
  page.on("requestfailed", (r) =>
    errors.push(`${hash} ${size}: failed ${r.url()}`)
  );
  const t0 = Date.now();
  await page.goto(URL_ + hash);
  await page.waitForFunction(() => window.__galleryReady);
  page.loadMs = Date.now() - t0;
  page.three = three;
  return page;
}
const settle = (p, ms = 700) => p.waitForTimeout(ms);
// wait until the index's visible thumbnails have their images
const thumbsIn = (p) =>
  p
    .waitForFunction(
      () => {
        const imgs = [...document.querySelectorAll("#index-view img")].filter(
          (i) => {
            const r = i.getBoundingClientRect();
            return r.bottom > 0 && r.top < innerHeight;
          }
        );
        return imgs.length && imgs.every((i) => i.complete && i.naturalWidth);
      },
      null,
      { timeout: 15000 }
    )
    .catch(() => {});
const shot = (p, name) => p.screenshot({ path: `${OUT}/${name}.png` });
const want = (name) => !ONLY || name.includes(ONLY);

for (const size of ["desk", "phone"]) {
  if (want("entrance")) {
    const p = await open("", size);
    await settle(p, 1400);
    await shot(p, `entrance-${size}`);
    await p.click("#shuffle");
    await settle(p, 1400);
    await shot(p, `entrance-${size}-shuffle`);
    console.log(
      size,
      "entrance works",
      await p.evaluate(() => window.__gallery.ent.set.join(", "))
    );
    await p.context().close();
  }
  if (want("index")) {
    const p = await open("#index", size);
    const usable = await p.evaluate(() =>
      performance.getEntriesByType("navigation")[0]
        ? Math.round(performance.now())
        : -1
    );
    console.log(
      size,
      "#index usable after",
      p.loadMs,
      "ms wall,",
      usable,
      "ms page time; three requested:",
      p.three.length
    );
    await thumbsIn(p);
    await shot(p, `index-${size}`);
    // two facets
    await p.click('[data-key="f:operator:stack"]');
    await p.click('[data-key="f:coord:polar"]');
    await settle(p, 300);
    await thumbsIn(p);
    await shot(p, `index-${size}-two-facets`);
    await p.click("#ix-clear");
    for (const q of ["polar", "label", "time"]) {
      await p.fill("#search", q);
      await settle(p, 300);
      await thumbsIn(p);
      await shot(p, `index-${size}-q-${q}`);
    }
    await p.fill("#search", "");
    await p.dispatchEvent("#search", "input");
    // list mode
    await p.click('[data-mode="list"]');
    await settle(p, 300);
    await thumbsIn(p);
    await shot(p, `index-${size}-list`);
    await p.click('[data-mode="grid"]');
    // a variant group, opened in place
    await p.fill("#search", "seattle");
    await settle(p, 200);
    await p.click(".ix-more");
    await settle(p, 300);
    await thumbsIn(p);
    await shot(p, `index-${size}-variants`);
    await p.fill("#search", "");
    await p.dispatchEvent("#search", "input");
    // no grouping: the drift
    await p.selectOption("#ix-group", "none");
    await settle(p, 300);
    await thumbsIn(p);
    await shot(p, `index-${size}-ungrouped`);
    await p.evaluate(
      () => (
        (document.querySelector("#ix-results").scrollTop = 1800),
        (document.querySelector("#index-view").scrollTop = 1800)
      )
    );
    await settle(p, 500);
    await thumbsIn(p);
    await shot(p, `index-${size}-ungrouped-scrolled`);
    await p.selectOption("#ix-group", "operator");
    // keyboard alone: / to search, arrows, Enter opens a new tab
    await p.evaluate(() => document.activeElement.blur());
    await p.keyboard.press("/");
    await p.keyboard.type("tree");
    await p.keyboard.press("ArrowDown");
    await p.keyboard.press("ArrowRight");
    await p.keyboard.press("ArrowDown");
    const focused = await p.evaluate(() => document.activeElement.dataset.key);
    const [popup] = await Promise.all([
      p
        .context()
        .waitForEvent("page", { timeout: 3000 })
        .catch(() => null),
      p.keyboard.press("Enter"),
    ]);
    console.log(
      size,
      "keyboard: focused",
      focused,
      "Enter opened",
      popup ? popup.url() : "nothing"
    );
    if (popup) await popup.close();
    await p.fill("#search", "");
    await p.dispatchEvent("#search", "input");
    // show in the museum
    await p.fill("#search", "beeswarm");
    await settle(p, 200);
    await p.hover(".ix-card");
    await p.click(".ix-museum");
    await p
      .waitForFunction(() => document.querySelector(".piece.spotlit"), null, {
        timeout: 8000,
      })
      .catch(() => {});
    await settle(p, 400);
    await shot(p, `museum-${size}-spotlit`);
    console.log(
      size,
      "show in the museum:",
      await p.evaluate(() => [
        location.hash,
        !!document.querySelector(".piece.spotlit"),
      ])
    );
    await p.context().close();
  }
  if (want("operators")) {
    const p = await open("#atrium", size, { grouping: "operators" });
    await p.waitForFunction(() => window.__atriumReady, null, {
      timeout: 20000,
    });
    await settle(p, 1500);
    await shot(p, `atrium-operators-${size}`);
    await p.click("#map-btn");
    await settle(p, 1200);
    await shot(p, `atrium-operators-${size}-map`);
    await p.keyboard.press("Escape");
    await settle(p, 600);
    await p.evaluate(() => window.__gallery.go("spread"));
    await settle(p, 2500);
    await shot(p, `room-spread-${size}`);
    await p.context().close();
  }
  if (want("walk")) {
    const p = await open("", size);
    await settle(p, 600);
    await p.click("#walk-in");
    await p.waitForFunction(() => window.__atriumReady, null, {
      timeout: 20000,
    });
    await settle(p, 3500);
    await shot(p, `walk-in-${size}`);
    await p.context().close();
  }
}
if (want("tags") && !PUB) {
  const ctx = await browser.newContext({ viewport: SIZES.desk });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push("review: " + e.message));
  await p.goto(URL_.replace("atrium.html", "index.html") + "#tags");
  await p.waitForFunction(() => window.__galleryReady);
  await settle(p, 1500);
  await shot(p, "review-tags");
  await ctx.close();
}
if (want("tags") && PUB) {
  const ctx = await browser.newContext({ viewport: SIZES.desk });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push("review: " + e.message));
  p.on(
    "console",
    (m) => m.type() === "error" && errors.push(`review: ${m.text()}`)
  );
  await p.goto(URL_.replace("index.html", "review.html") + "#tags");
  await p.waitForFunction(() => window.__galleryReady);
  await settle(p, 1500);
  await shot(p, "review-tags");
  await ctx.close();
}
await browser.close();
console.log(
  errors.length ? "ERRORS:\n" + errors.join("\n") : "no console errors"
);
