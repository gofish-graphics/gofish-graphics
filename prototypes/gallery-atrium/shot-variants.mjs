// Screenshots of each atrium layout (the prototype's Layout A B C D switch),
// at desk and phone sizes: the arrival frame, the atrium looking forward
// (the same yaw in every layout), a second yaw, the upper rooms as seen from
// the floor, and the map of each floor. Headless, off screen.
//   node prototypes/gallery-atrium/shot-variants.mjs [base-url] [letters]
// Shots go to tests/tmp/gallery-atrium-variants/<letter>-<what>-<size>.png
// (pub/ under it for pub).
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
const LETTERS = (process.argv[3] || "ABCD").split("");
const PUB = URL_.includes("/pub/");
const OUT = resolve(
  ROOT,
  "tests/tmp/gallery-atrium-variants",
  PUB ? "pub" : ""
);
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
const traces = {};
const SIZES = {
  desk: { width: 1440, height: 900 },
  phone: { width: 390, height: 844 },
};
const shot = (p, name) => p.screenshot({ path: `${OUT}/${name}.png` });

for (const size of ["desk", "phone"]) {
  const ctx = await browser.newContext({
    viewport: SIZES[size],
    hasTouch: size === "phone",
    isMobile: size === "phone",
  });
  const p = await ctx.newPage();
  p.on(
    "console",
    (m) => m.type() === "error" && errors.push(`${size}: ${m.text()}`)
  );
  p.on("pageerror", (e) => errors.push(`${size}: pageerror ${e.message}`));
  p.on("requestfailed", (r) => errors.push(`${size}: failed ${r.url()}`));
  await p.goto(URL_ + "#atrium");
  await p.waitForFunction(() => window.__atriumReady, null, {
    timeout: 30000,
  });
  for (const L of LETTERS) {
    await p.evaluate((L) => window.__gallery.setLayout(L), L);
    await p.waitForFunction(
      () => !window.__gallery.state.busy && !window.__gallery.cam.anim,
      null,
      { timeout: 20000 }
    );
    await p.waitForTimeout(1500); // the works' images
    const view = (v) =>
      p.evaluate((v) => {
        const g = window.__gallery;
        g.cam.anim = null;
        Object.assign(g.cam, v);
        g.cam.yawTarget = g.cam.yaw;
        g.applyCam();
      }, v);
    const G = await p.evaluate(() => {
      const g = window.__gallery;
      return {
        stand: g.G.stand,
        up: g.G.doors.filter((d) => d.floor).map((d) => d.yaw),
      };
    });
    const pitch = await p.evaluate((L) => window.__gallery.LAYOUTS[L].pitch, L);
    // the arrival: the first frame at the top of the stairs
    await p.evaluate(() => {
      const g = window.__gallery;
      Object.assign(g.cam, g.arrivePath()(0));
      g.cam.yawTarget = g.cam.yaw;
      g.applyCam();
    });
    await p.waitForTimeout(250);
    await shot(p, `${L}-arrival-${size}`);
    const at = { x: G.stand.x, y: 0, z: G.stand.z, pitch };
    await view({ ...at, yaw: G.stand.yaw });
    await p.waitForTimeout(250);
    await shot(p, `${L}-forward-${size}`);
    await view({ ...at, yaw: G.stand.yaw + 60 });
    await p.waitForTimeout(250);
    await shot(p, `${L}-right-${size}`);
    // the upper rooms from the floor: facing the middle of their doors
    const ys = G.up.map((y) => (y * Math.PI) / 180);
    const mean =
      (Math.atan2(
        ys.reduce((a, y) => a + Math.sin(y), 0),
        ys.reduce((a, y) => a + Math.cos(y), 0)
      ) *
        180) /
      Math.PI;
    await view({ ...at, yaw: mean });
    await p.waitForTimeout(250);
    await shot(p, `${L}-upper-${size}`);
    // the map, each floor
    await p.evaluate(() => window.__gallery.openMap());
    await p.waitForTimeout(900);
    for (const f of [0, 1]) {
      await p.click(`[data-floor="${f}"]`);
      await p.waitForTimeout(400);
      await shot(p, `${L}-map${f ? "-up" : ""}-${size}`);
    }
    await p.evaluate(() => window.__gallery.closeMap());
    await p.waitForTimeout(600);
    // a walk to an upper room and back, traced from the walk's start
    const upId = await p.evaluate(
      () =>
        window.__gallery.G.doors.find((d) => d.floor && d.room.id === "label")
          ?.room.id || window.__gallery.G.doors.find((d) => d.floor).room.id
    );
    for (const [to, mark] of [
      [upId, "door-walk"],
      [null, null],
    ]) {
      await p.evaluate(() => {
        window.__frames = [];
        window.__tracing = true;
        let last = performance.now();
        const tick = (t) => {
          window.__frames.push([t, t - last]);
          last = t;
          if (window.__tracing) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
        performance.clearMarks("door-walk");
        window.__t0 = performance.now();
      });
      await p.evaluate((to) => window.__gallery.go(to), to);
      await p.waitForFunction(
        (to) =>
          window.__gallery.state.view === to &&
          !window.__gallery.state.busy &&
          !window.__gallery.cam.anim,
        to,
        { timeout: 20000 }
      );
      const tr = await p.evaluate((mark) => {
        window.__tracing = false;
        const m = mark && performance.getEntriesByName(mark).at(-1);
        const t0 = m ? m.startTime : window.__t0;
        const f = window.__frames.filter(([t]) => t > t0).map(([, d]) => d);
        return {
          ms: Math.round(window.__frames.at(-1)[0] - t0),
          worst: +Math.max(...f.slice(2)).toFixed(1),
          over20: f.slice(2).filter((x) => x > 20).length,
        };
      }, mark);
      traces[`${L} ${size} ${to ? "into " + to : "out"}`] = tr;
      await p.waitForTimeout(400);
    }
  }
  await ctx.close();
}
await browser.close();
for (const [k, v] of Object.entries(traces)) console.log(k, v);
console.log(errors.length ? errors.join("\n") : "no console errors");
