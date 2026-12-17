// Headless GPU screenshots and frame-time traces of the 3D atrium.
// Serve prototypes/ first, e.g. `python3 -m http.server 8762` from
// prototypes/, then run:
//   node prototypes/gallery-atrium/shot-atrium.mjs [pageURL] [outDir]
// The default page is the local atrium.html; pass the pub/ index.html to
// test the published build. PNGs and trace.json land in
// tests/tmp/gallery-atrium-3d/ (or outDir).
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import { mkdirSync, writeFileSync } from "fs";

const here = dirname(fileURLToPath(import.meta.url));
const { chromium } = await import(
  join(here, "../../tests/node_modules/playwright/index.mjs")
);
const url =
  process.argv[2] || "http://127.0.0.1:8762/gallery-atrium/atrium.html";
const out = process.argv[3] || join(here, "../../tests/tmp/gallery-atrium-3d");
mkdirSync(out, { recursive: true });
const only = process.env.ONLY ? process.env.ONLY.split(",") : null;

// a real GPU in headless Chrome, never a window on screen
const browser = await chromium.launch({
  headless: true,
  args: [
    "--headless=new",
    "--enable-gpu",
    "--use-angle=metal",
    "--ignore-gpu-blocklist",
    "--window-position=-2400,-2400",
  ],
});
const report = {
  url,
  renderer: null,
  gpu: {},
  traces: {},
  still: {},
  errors: [],
  outside: {},
};

async function open(name, hash = "", opts = {}) {
  const ctx = await browser.newContext({
    viewport: opts.phone
      ? { width: 390, height: 844 }
      : { width: 1440, height: 900 },
    deviceScaleFactor: opts.phone ? 3 : 2,
    isMobile: !!opts.phone,
    hasTouch: !!opts.phone,
    reducedMotion: opts.reduce ? "reduce" : "no-preference",
  });
  if (opts.scale)
    await ctx.addInitScript((s) => (window.__animScale = s), opts.scale);
  const page = await ctx.newPage();
  page.on("console", (m) => {
    if (m.type() === "error" || m.type() === "warning")
      report.errors.push(`${name}: ${m.type()}: ${m.text()}`);
  });
  page.on("pageerror", (e) =>
    report.errors.push(`${name}: pageerror: ${e.message}`)
  );
  page.on("requestfailed", (r) =>
    report.errors.push(`${name}: failed: ${r.url()}`)
  );
  // what the page loads from outside its own folder
  const home = url.slice(0, url.lastIndexOf("/") + 1);
  page.on("request", (r) => {
    const u = r.url();
    if (u.startsWith("data:") || u.startsWith("blob:") || u.startsWith(home))
      return;
    const host = new URL(u).host;
    const ok =
      host === "fonts.googleapis.com" ||
      host === "fonts.gstatic.com" ||
      u === "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js";
    const key = ok ? host : u.replace(/[?#].*$/, "");
    report.outside[key] = (report.outside[key] || 0) + 1;
  });
  await page.goto(url + hash);
  await page.waitForFunction(() => window.__galleryReady, null, {
    timeout: 30000,
  });
  // no hash is the entrance: walk in, as a visitor does
  if (!hash) await page.click("#walk-in");
  await page.waitForFunction(() => window.__atriumReady, null, {
    timeout: 30000,
  });
  if (opts.grouping)
    await page.evaluate((g) => window.__gallery.setGrouping(g), opts.grouping);
  return page;
}
const shot = (page, name) =>
  page.screenshot({ path: join(out, name + ".png") });
const settle = (page, ms = 600) => page.waitForTimeout(ms);
// art arrives over the network: wait until every preview has its image
async function artReady(page) {
  await page
    .waitForFunction(
      () => {
        const g = window.__gallery;
        return g.C3.arts.every((a) => a.sharp);
      },
      null,
      { timeout: 15000 }
    )
    .catch(() => {});
  await settle(page, 400);
}
async function stopArrival(page) {
  await page.evaluate(() => {
    const g = window.__gallery;
    g.arrival.pending = false;
    if (g.cam.anim) g.cam.anim.skip = true;
  });
  await settle(page, 300);
}
async function face(page, yaw) {
  await page.evaluate((y) => window.__gallery.turnTo(y), yaw);
  await settle(page, 900);
}
// frame times between a performance mark and the end of a move
async function trace(page, mark, start, ms) {
  await page.evaluate((mark) => {
    window.__frames = [];
    performance.clearMarks(mark);
    let last = 0;
    const tick = (now) => {
      if (performance.getEntriesByName(mark).length) {
        if (last) window.__frames.push(now - last);
        last = now;
      }
      if (window.__frames.length < 400)
        window.__traceRAF = requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, mark);
  await start();
  await page.waitForTimeout(ms);
  return page.evaluate(() => {
    cancelAnimationFrame(window.__traceRAF);
    const f = window.__frames;
    return {
      frames: f.length,
      worst: +Math.max(...f).toFixed(1),
      over20: f.filter((x) => x > 20).length,
      median: +f
        .slice()
        .sort((a, b) => a - b)
        [f.length >> 1].toFixed(1),
      slow: f.map((x, i) => [i, Math.round(x)]).filter(([, x]) => x > 20),
    };
  });
}
const want = (n) => !only || only.some((o) => n.startsWith(o));

// ---- the arrival: top of the stairs, halfway down -----------------------------
if (want("arrive")) {
  const p = await open("arrive", "", { scale: 40 });
  report.renderer = await p.evaluate(() => {
    const gl = window.__gallery.C3.renderer.getContext();
    const e = gl.getExtension("WEBGL_debug_renderer_info");
    return e
      ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL)
      : gl.getParameter(gl.RENDERER);
  });
  report.gpu.desktop = await p.evaluate(() => window.__gallery.gpuEstimate());
  // posed from the descent's own path, so the frames are exact
  for (const [name, t] of [
    ["01-arrive-top", 0],
    ["02-arrive-mid", 0.3],
  ]) {
    await p.evaluate((t) => {
      const g = window.__gallery;
      if (g.cam.anim) g.cam.anim = null;
      g.arrival.running = false;
      Object.assign(
        g.cam,
        g.walkPath(
          g.placeAt("landing"),
          g.placeAt("floor"),
          g.G.landing,
          g.G.stand
        )(t)
      );
      g.applyCam();
    }, t);
    await settle(p, 1500);
    await shot(p, name);
  }
  await p.context().close();
}

// ---- traces at full speed: the descent, a door walk, a room move ------------
if (want("trace")) {
  const p = await open("trace-arrive", "");
  // the page starts the descent itself; time it from its mark
  report.traces.descent = await p.evaluate(
    () =>
      new Promise((done) => {
        const f = [];
        let last = 0;
        const tick = (now) => {
          if (performance.getEntriesByName("arrive").length) {
            if (last) f.push(now - last);
            last = now;
          }
          if (window.__gallery.arrival.running || !last)
            requestAnimationFrame(tick);
          else
            done({
              frames: f.length,
              worst: +Math.max(...f).toFixed(1),
              over20: f.filter((x) => x > 20).length,
              median: +f
                .slice()
                .sort((a, b) => a - b)
                [f.length >> 1].toFixed(1),
            });
        };
        requestAnimationFrame(tick);
      })
  );
  await artReady(p);
  const id = await p.evaluate(() => window.__gallery.G.doors[1].room.id);
  await face(
    p,
    await p.evaluate(
      (id) => window.__gallery.G.doors.find((d) => d.room.id === id).yaw,
      id
    )
  );
  report.traces.doorWalk = await trace(
    p,
    "door-walk",
    () => p.evaluate((id) => window.__gallery.go(id), id),
    1300
  );
  await settle(p, 800);
  const next = await p.evaluate(() => {
    const g = window.__gallery;
    const r = g.data.roomById.get(g.state.view);
    return r.neighbors[0]?.room;
  });
  if (next)
    report.traces.roomMove = await trace(
      p,
      "hall-move",
      () => p.evaluate((id) => window.__gallery.go(id), next),
      1000
    );
  await p.context().close();
}

// ---- the atrium, four ways round, a hover and a still check --------------------
if (want("atrium")) {
  const p = await open("atrium", "");
  await stopArrival(p);
  await artReady(p);
  const stand = await p.evaluate(() => window.__gallery.G.stand.yaw);
  for (const [i, dy] of [0, 90, 180, 270].entries()) {
    await face(p, stand + dy);
    await shot(
      p,
      `03-atrium-${i + 1}-yaw${Math.round((((stand + dy) % 360) + 360) % 360)}`
    );
  }
  // a still camera draws the same frame twice
  await face(p, stand);
  const a = await p.screenshot();
  await p.evaluate(() => window.__gallery.applyCam());
  await settle(p, 500);
  const b = await p.screenshot();
  report.still.atrium = Buffer.compare(a, b) === 0;
  // hover on the door group straight ahead
  const d = await p.evaluate(() => {
    const g = window.__gallery;
    const near = (y) => Math.abs(((((y - g.cam.yaw) % 360) + 540) % 360) - 180);
    const d = g.G.doors.slice().sort((a, b) => near(a.yaw) - near(b.yaw))[0];
    return { id: d.room.id, yaw: d.yaw };
  });
  await face(p, d.yaw);
  await p.mouse.move(720, 520);
  await settle(p, 500);
  await shot(p, "04-atrium-hover");
  await p.mouse.move(720, 880);
  await p.context().close();
}

// ---- the door walk, slowed down, as a filmstrip -------------------------------
async function filmstrip(p, prefix, go, ms, n = 5) {
  await go();
  const T = ms / (n - 1);
  for (let i = 0; i < n; i++) {
    await shot(p, `${prefix}-${i + 1}`);
    if (i < n - 1) await p.waitForTimeout(T);
  }
}
if (want("walk")) {
  const p = await open("walk", "", { scale: 10 });
  await stopArrival(p);
  await artReady(p);
  const d = await p.evaluate(() => {
    const g = window.__gallery;
    const d = g.G.doors.find((d) => d.room.neighbors.length) || g.G.doors[0];
    return { id: d.room.id, yaw: d.yaw };
  });
  await face(p, d.yaw);
  await settle(p, 2000);
  await filmstrip(
    p,
    "05-door-walk",
    () => p.evaluate((id) => window.__gallery.go(id), d.id),
    9000
  );
  await settle(p, 1500);
  await shot(p, "06-room-start");
  // the end of the wall: the doors on to the next rooms
  await p.evaluate(() => {
    const s = document.querySelector("#room .face")._scroller;
    s.scrollLeft = s.scrollWidth;
  });
  await settle(p, 900);
  await shot(p, "07-room-end-doors");
  const next = await p.evaluate(() => {
    const g = window.__gallery;
    const r = g.data.roomById.get(g.state.view);
    return (r.neighbors.find((n) => n.offset > 0) || r.neighbors[0])?.room;
  });
  if (next)
    await filmstrip(
      p,
      "08-room-to-room",
      () => p.evaluate((id) => window.__gallery.go(id), next),
      5500
    );
  await settle(p, 1500);
  await shot(p, "09-room-arrived");
  await p.context().close();
}

// ---- the map, in the atrium and in a room; search -----------------------------
if (want("map")) {
  const p = await open("map", "");
  await stopArrival(p);
  await artReady(p);
  await p.keyboard.press("m");
  await settle(p, 900);
  await shot(p, "10-map-atrium");
  await p.keyboard.press("Escape");
  await settle(p, 500);
  const rid = await p.evaluate(() => window.__gallery.data.rooms[3].id);
  await p.evaluate((id) => window.__gallery.go(id), rid);
  await settle(p, 2200);
  await p.keyboard.press("m");
  await settle(p, 900);
  await shot(p, "11-map-room");
  await p.keyboard.press("Escape");
  await settle(p, 500);
  await p.click("#search");
  await p.keyboard.type("polar");
  await settle(p, 1500);
  await shot(p, "12-search");
  await p.context().close();
}

// ---- the curated grouping ------------------------------------------------------
if (want("curated")) {
  const p = await open("curated", "", { grouping: "curated" });
  await stopArrival(p);
  await artReady(p);
  const stand = await p.evaluate(() => window.__gallery.G.stand.yaw);
  await face(p, stand);
  await shot(p, "13-curated-atrium");
  await face(p, stand + 90);
  await shot(p, "13-curated-atrium-2");
  await p.keyboard.press("m");
  await settle(p, 900);
  await shot(p, "14-curated-map");
  await p.context().close();
}

// ---- a phone ----------------------------------------------------------------------
if (want("phone")) {
  const p = await open("phone", "", { phone: true });
  await stopArrival(p);
  await artReady(p);
  report.gpu.phone = await p.evaluate(() => window.__gallery.gpuEstimate());
  await shot(p, "15-phone-atrium");
  // drag to turn
  const s = await p.evaluate(() => window.__gallery.cam.yaw);
  const cdp = await p.context().newCDPSession(p);
  const touch = async (type, x, y) =>
    cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: type === "touchEnd" ? [] : [{ x, y }],
    });
  await touch("touchStart", 300, 500);
  for (let i = 1; i <= 10; i++) await touch("touchMove", 300 - i * 20, 500);
  await touch("touchEnd");
  await settle(p, 1200);
  report.phoneTurn = {
    before: s,
    after: await p.evaluate(() => window.__gallery.cam.yaw),
  };
  await shot(p, "16-phone-turned");
  // tap the door ahead
  const d = await p.evaluate(() => {
    const g = window.__gallery;
    const near = (y) => Math.abs(((((y - g.cam.yaw) % 360) + 540) % 360) - 180);
    return g.G.doors.slice().sort((a, b) => near(a.yaw) - near(b.yaw))[0];
  });
  await face(p, d.yaw);
  await p.touchscreen.tap(195, 470);
  await settle(p, 2200);
  report.phoneTap = await p.evaluate(() => window.__gallery.state.view);
  await shot(p, "17-phone-room");
  await p.evaluate(() => {
    const s = document.querySelector("#room .face")._scroller;
    s.scrollLeft = s.scrollWidth * 0.4;
  });
  await settle(p, 700);
  await shot(p, "18-phone-room-scrolled");
  await p.click("#map-btn");
  await settle(p, 900);
  await shot(p, "19-phone-map");
  await p.context().close();
}

await browser.close();
writeFileSync(join(out, "trace.json"), JSON.stringify(report, null, 1));
console.log(JSON.stringify(report, null, 1));
