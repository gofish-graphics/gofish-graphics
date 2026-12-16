// Screenshots of the doors inside rooms: both ends of several rooms in all
// three groupings, a hovered door, a click on a door's preview, and the
// frame times of that walk. Headless.
//   node prototypes/gallery-atrium/shot-doors.mjs [base-url]
// Shots go to tests/tmp/gallery-atrium-doors/ (pub/ under it for pub).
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
const PUB = URL_.includes("/pub/");
const OUT = resolve(ROOT, "tests/tmp/gallery-atrium-doors", PUB ? "pub" : "");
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

async function open(room, size, grouping) {
  const ctx = await browser.newContext({
    viewport: SIZES[size],
    hasTouch: size === "phone",
    isMobile: size === "phone",
  });
  await ctx.addInitScript(
    (g) => sessionStorage.setItem("atrium-grouping", g),
    grouping
  );
  const page = await ctx.newPage();
  page.on(
    "console",
    (m) => m.type() === "error" && errors.push(`${room} ${size}: ${m.text()}`)
  );
  page.on("pageerror", (e) =>
    errors.push(`${room} ${size}: pageerror ${e.message}`)
  );
  page.on("requestfailed", (r) =>
    errors.push(`${room} ${size}: failed ${r.url()}`)
  );
  await page.goto(URL_ + "#" + room);
  await page.waitForFunction(() => window.__atriumReady, null, {
    timeout: 30000,
  });
  await page.waitForTimeout(900);
  return page;
}
const scrollTo = (p, end) =>
  p.evaluate((end) => {
    const s = document.querySelector("#room .face")._scroller;
    s.scrollLeft = end ? s.scrollWidth : 0;
  }, end);
const shot = (p, name) => p.screenshot({ path: `${OUT}/${name}.png` });

const ROOMS = [
  ["curated", "annotations"],
  ["curated", "motion"],
  ["curated", "coords"],
  ["curated", "points"],
  ["curated", "diagrams"], // no atrium door
  ["operators", "spread"],
  ["operators", "pack"],
  ["computed", "nesting"], // no atrium door
];
for (const size of ["desk", "phone"]) {
  for (const [g, room] of ROOMS) {
    const p = await open(room, size, g);
    await scrollTo(p, false);
    await p.waitForTimeout(300);
    await shot(p, `${g}-${room}-${size}-start`);
    await scrollTo(p, true);
    await p.waitForTimeout(300);
    await shot(p, `${g}-${room}-${size}-end`);
    await p.context().close();
  }
  // a crowded end: four doors to rooms at the start of a wall (made up by
  // adding neighbors, since no plan has one)
  {
    const p = await open("annotations", size, "curated");
    await p.evaluate(() => {
      const { data, go } = window.__gallery;
      const r = data.roomById.get("annotations");
      for (const id of ["bars", "grids", "time"])
        r.neighbors.push({ room: id, offset: -2 });
      go("motion");
    });
    await p.waitForTimeout(1500);
    await p.evaluate(() => window.__gallery.go("annotations"));
    await p.waitForTimeout(1500);
    await scrollTo(p, false);
    await p.waitForTimeout(300);
    await shot(p, `crowded-${size}-start`);
    await p.context().close();
  }
  // hover a door group, then click one of its previews and time the walk
  {
    const p = await open("annotations", size, "curated");
    await scrollTo(p, false);
    const door = p.locator(".door-row .doorway.to-room").first();
    const to = await door.getAttribute("data-to");
    if (size === "desk") {
      await door.hover();
      await p.waitForTimeout(400);
      await shot(p, `hover-${size}`);
    }
    await p.evaluate(() => {
      window.__frames = [];
      let last = performance.now();
      const tick = (t) => {
        window.__frames.push(t - last);
        last = t;
        if (window.__frames.length < 120) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    await door.locator(".pf").first().click();
    await p.waitForTimeout(250);
    await shot(p, `walk-${size}-mid`);
    await p.waitForTimeout(1600);
    const res = await p.evaluate(() => {
      const f = window.__frames.slice(2);
      return {
        hash: location.hash,
        worst: Math.max(...f).toFixed(1),
        over20: f.filter((x) => x > 20).length,
      };
    });
    console.log(size, "preview click into", to, "->", res);
    await shot(p, `walk-${size}-after`);
    await p.context().close();
  }
}
await browser.close();
console.log(
  errors.length ? "ERRORS:\n" + errors.join("\n") : "no console errors"
);
