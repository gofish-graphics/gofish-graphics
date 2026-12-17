// Screenshots and frame traces of the two-floor museum: the entrance, the
// landing, the atrium showing both floors, every atrium door with
// its previews, the balcony, the walk up to an upper door and back down, a
// ground-floor door walk, the start of each room's wall, the map on both
// floors and the index. Headless, off screen.
//   node prototypes/gallery-atrium/shot-floors.mjs [base-url]
// Shots go to tests/tmp/gallery-atrium-floors/ (pub/ under it for pub).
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
const OUT = resolve(ROOT, "tests/tmp/gallery-atrium-floors", PUB ? "pub" : "");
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
const shot = (p, name) => p.screenshot({ path: `${OUT}/${name}.png` });

async function open(hash, size) {
  const ctx = await browser.newContext({
    viewport: SIZES[size],
    hasTouch: size === "phone",
    isMobile: size === "phone",
  });
  const page = await ctx.newPage();
  const tag = `${hash || "entrance"} ${size}`;
  page.on(
    "console",
    (m) => m.type() === "error" && errors.push(`${tag}: ${m.text()}`)
  );
  page.on("pageerror", (e) => errors.push(`${tag}: pageerror ${e.message}`));
  page.on("requestfailed", (r) => errors.push(`${tag}: failed ${r.url()}`));
  await page.goto(URL_ + (hash ? "#" + hash : ""));
  return page;
}
const ready = (p) =>
  p.waitForFunction(() => window.__atriumReady, null, { timeout: 30000 });

// frame intervals from now until `done` resolves in the page
const traceStart = (p) =>
  p.evaluate(() => {
    window.__frames = [];
    window.__tracing = true;
    let last = performance.now();
    const tick = (t) => {
      window.__frames.push([t, t - last]);
      last = t;
      if (window.__tracing) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
// with a mark, only the frames after the page set it (the walk itself,
// not the room being built before it)
const traceEnd = (p, mark) =>
  p.evaluate((mark) => {
    window.__tracing = false;
    const m = mark && performance.getEntriesByName(mark).at(-1);
    const f = window.__frames
      .slice(2)
      .filter(([t]) => !m || t > m.startTime)
      .map(([, d]) => d);
    const s = [...f].sort((a, b) => a - b);
    return {
      frames: f.length,
      median: +s[Math.floor(s.length / 2)].toFixed(1),
      worst: +Math.max(...f).toFixed(1),
      over20: f.filter((x) => x > 20).length,
      over34: f.filter((x) => x > 34).length,
    };
  }, mark);
const idle = (p) =>
  p.waitForFunction(
    () => !window.__gallery.state.busy && !window.__gallery.cam.anim,
    null,
    { timeout: 20000 }
  );
// stand in the middle of the atrium facing a door (or a yaw)
const face = (p, yaw) =>
  p.evaluate((yaw) => {
    const g = window.__gallery;
    g.cam.anim = null;
    Object.assign(g.cam, {
      x: g.G.stand.x,
      y: 0,
      z: g.G.stand.z,
      yaw,
      yawTarget: yaw,
      pitch: 8,
    });
    g.applyCam();
  }, yaw);

const traces = {};
for (const size of ["desk", "phone"]) {
  // the entrance, then the step in through its doors onto the landing
  {
    const p = await open("", size);
    await p.waitForSelector("#walk-in");
    await p.waitForTimeout(1200);
    await shot(p, `entrance-${size}`);
    await traceStart(p);
    await p.click("#walk-in");
    await ready(p);
    await p.waitForFunction(() => !window.__gallery.arrival.running, null, {
      timeout: 20000,
    });
    traces[`walk in ${size}`] = await traceEnd(p, "arrive");
    // where the visitor stops: the landing
    await p.waitForTimeout(500);
    await shot(p, `landing-${size}`);
    await p.context().close();
  }
  // the atrium: both floors, every door, the balcony, walks
  {
    const p = await open("atrium", size);
    await ready(p);
    await p.waitForTimeout(1500);
    const G = await p.evaluate(() => ({
      stand: window.__gallery.G.stand,
      doors: window.__gallery.G.doors.map((d) => ({
        id: d.room.id,
        floor: d.floor,
        yaw: d.yaw,
      })),
    }));
    await face(p, G.stand.yaw);
    await p.waitForTimeout(300);
    await shot(p, `atrium-${size}`);
    await face(p, G.stand.yaw + 180);
    await p.waitForTimeout(300);
    await shot(p, `atrium-stairs-${size}`);
    for (const d of G.doors) {
      await face(p, d.yaw);
      await p.waitForTimeout(250);
      await shot(p, `door-${d.floor ? "up" : "gr"}-${d.id}-${size}`);
    }
    // the balcony, from part way along the walk to an upper door
    const up = G.doors.find((d) => d.floor);
    await p.evaluate((id) => {
      const g = window.__gallery;
      const d = g.G.doors.find((x) => x.room.id === id);
      const path = g.walkPath(g.placeAt("floor"), g.doorPlace(d), {
        ...g.G.stand,
        pitch: 8,
      });
      Object.assign(g.cam, path(0.72));
      g.applyCam();
    }, up.id);
    await p.waitForTimeout(300);
    await shot(p, `balcony-${size}`);
    await face(p, G.stand.yaw);
    // hover an upper door group (desktop)
    if (size === "desk") {
      const far =
        G.doors.find((d) => d.floor && Math.abs(d.yaw - G.stand.yaw) < 30) ||
        up;
      await face(p, far.yaw);
      await p.mouse.move(720, 205); // its sign
      await p.waitForTimeout(400);
      await shot(p, `hover-up-${size}`);
      await p.mouse.move(5, 880);
    }
    // up the stairs and into an upper room, then back out and down
    await face(p, G.stand.yaw);
    await traceStart(p);
    await p.evaluate((id) => window.__gallery.go(id), up.id);
    await p.waitForTimeout(900);
    await shot(p, `walk-up-mid-${size}`);
    await idle(p);
    traces[`walk up to ${up.id} ${size}`] = await traceEnd(p, "door-walk");
    await p.waitForTimeout(500);
    await shot(p, `room-${up.id}-${size}`);
    await traceStart(p);
    await p.evaluate(() => window.__gallery.go(null));
    await idle(p);
    traces[`walk down from ${up.id} ${size}`] = await traceEnd(p);
    // a ground-floor door walk
    const gr = G.doors.find((d) => !d.floor);
    await traceStart(p);
    await p.evaluate((id) => window.__gallery.go(id), gr.id);
    // the walk starts on the hash change, after this returns
    await p.waitForFunction(
      (id) =>
        window.__gallery.state.view === id &&
        !window.__gallery.state.busy &&
        !window.__gallery.cam.anim,
      gr.id,
      { timeout: 20000 }
    );
    traces[`door walk to ${gr.id} ${size}`] = await traceEnd(p, "door-walk");
    // the map, both floors
    await p.evaluate(() => window.__gallery.go(null));
    await idle(p);
    await p.evaluate(() => window.__gallery.openMap());
    await p.waitForTimeout(900);
    await shot(p, `map-ground-${size}`);
    await p.click('[data-floor="1"]');
    await p.waitForTimeout(400);
    await shot(p, `map-upper-${size}`);
    await p.context().close();
  }
  // the start of each room's wall
  const rooms = [
    "line",
    "ribbon",
    "partition",
    "table",
    "label",
    "pattern",
    "effect",
    "color",
    "timer",
    "coord",
    "tree",
    "distribution",
    "time",
    "diagram",
  ];
  for (const id of size === "desk"
    ? rooms
    : ["ribbon", "label", "coord", "distribution", "time", "diagram"]) {
    const p = await open(id, size);
    await ready(p);
    await p.waitForTimeout(900);
    await shot(p, `wall-${id}-${size}`);
    await p.context().close();
  }
  // the index, grouped by construct
  {
    const p = await open("index", size);
    await p.waitForSelector("#ix-results .ix-card, #ix-results a", {
      timeout: 20000,
    });
    await p.waitForTimeout(1200);
    await shot(p, `index-${size}`);
    await p.context().close();
  }
}
await browser.close();
for (const [k, v] of Object.entries(traces)) console.log(k, JSON.stringify(v));
console.log(
  errors.length ? "ERRORS:\n" + errors.join("\n") : "no console errors"
);
