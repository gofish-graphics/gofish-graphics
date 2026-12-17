// The places (floor, landing, the balcony's two wings, out to the entrance),
// looking around, up and down, headless and off screen:
//   node prototypes/gallery-atrium/shot-landing.mjs [base-url]
// Each place forward, back, up (and down from upstairs); each move's thing
// lit under the pointer; each move part way, and its frame trace; the map
// at the landing; out to the entrance and back in. Shots go to
// tests/tmp/gallery-atrium-landing/ (pub/ under it for pub).
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../..");
const { chromium } = await import(
  resolve(ROOT, "tests/node_modules/playwright/index.mjs")
);
const URL_ =
  process.argv.slice(2).find((a) => !a.startsWith("--")) ||
  "http://127.0.0.1:8762/gallery-atrium/atrium.html";
const PUB = URL_.includes("/pub/");
const OUT = resolve(ROOT, "tests/tmp/gallery-atrium-landing", PUB ? "pub" : "");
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
const SIZES = {
  desk: { width: 1440, height: 900 },
  phone: { width: 390, height: 844 },
};
const errors = [];
const shot = (p, name) => p.screenshot({ path: `${OUT}/${name}.png` });
const settle = (p, ms = 400) => p.waitForTimeout(ms);
const idle = (p) =>
  p.waitForFunction(
    () => {
      const g = window.__gallery;
      return g && !g.state.busy && !g.cam.anim && !g.arrival.running;
    },
    null,
    { timeout: 30000 }
  );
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
const traceEnd = (p, mark) =>
  p.evaluate((mark) => {
    window.__tracing = false;
    const m = performance.getEntriesByName(mark).at(-1);
    const f = window.__frames
      .filter(([t]) => !m || t > m.startTime)
      .slice(1)
      .map(([, d]) => d);
    const s = [...f].sort((a, b) => a - b);
    const end = window.__frames.at(-1)[0];
    return {
      ms: m ? Math.round(end - m.startTime) : null,
      frames: f.length,
      median: +s[Math.floor(s.length / 2)].toFixed(1),
      worst: +Math.max(...f).toFixed(1),
      over20: f.filter((x) => x > 20).length,
    };
  }, mark);
// face a way and tilt, eased, and wait for it
// (dyaw from the atrium's own way; `toward`: from the way to that place,
// or "here": from the way the place where one stands faces)
const look = async (p, dyaw, pitch, toward) => {
  await p.evaluate(
    ([dyaw, pitch, toward]) => {
      const g = window.__gallery,
        c = g.cam;
      const P = { floor: g.G.stand, landing: g.G.landing, ...g.G.wings };
      const t = toward === "here" ? P[g.state.at] : P[toward];
      const base = !t
        ? g.G.stand.yaw
        : toward === "here"
          ? t.yaw
          : (Math.atan2(t.x - c.x, -(t.z - c.z)) * 180) / Math.PI;
      c.yawTarget = base + dyaw;
      c.pitchTarget = pitch ?? c.pitchTarget;
      g.turnTo(c.yawTarget);
    },
    [dyaw, pitch, toward]
  );
  await p.waitForFunction(
    () => {
      const c = window.__gallery.cam;
      return c.yaw === c.yawTarget && c.pitch === c.pitchTarget;
    },
    null,
    { timeout: 8000 }
  );
  await settle(p, 150);
};
// the pointer over the screen until it lights a move to `to`
async function hoverFind(p, size, to) {
  const { width, height } = SIZES[size];
  // (on the phone, clear of the folded map: a touch there lifts it)
  for (let y = size === "phone" ? 0.85 : 0.95; y > 0.2; y -= 0.05)
    for (const x of [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8]) {
      await p.mouse.move(width * x, height * y);
      await p.waitForTimeout(40);
      if (
        await p.evaluate(
          ([to, x, y]) =>
            window.__gallery.C3.hover === to &&
            document.elementFromPoint(x, y)?.tagName === "CANVAS",
          [":" + to, width * x, height * y]
        )
      )
        return [width * x, height * y];
    }
  return null;
}
// pick a move: hover, shot, click (a tap on the phone), trace
async function move(p, size, to, name, dyaw, pitch) {
  if (dyaw !== undefined) await look(p, dyaw, pitch);
  const at = await hoverFind(p, size, to);
  await settle(p, 150);
  await shot(p, `hover-${name}-${size}`);
  const tip = await p.evaluate(() => {
    const t = document.getElementById("stairs-tip");
    return t.hidden ? null : t.textContent;
  });
  if (!at) errors.push(`${size}: nothing lit for ${name}`);
  else if (process.env.DEBUG) console.log(name, size, at);
  await traceStart(p);
  if (at && size === "phone") {
    await p.mouse.move(0, 0);
    await p.touchscreen.tap(...at);
  } else if (at) await p.mouse.click(...at);
  else await p.evaluate((to) => window.__gallery.walkTo(to), to);
  await p
    .waitForFunction(() => window.__gallery.state.busy, null, { timeout: 3000 })
    .catch(() => {});
  await idle(p);
  const tr = await traceEnd(p, to === "out" ? "walk-out" : "stairs-walk");
  const at2 = await p.evaluate(() => window.__gallery.state.at);
  return { tip, trace: tr, at: at2 };
}
// a walk part way, posed
const pose = (p, from, to, t) =>
  p.evaluate(
    ([from, to, t]) => {
      const g = window.__gallery;
      const P = { floor: g.G.stand, landing: g.G.landing, ...g.G.wings };
      const path = g.walkPath(g.placeAt(from), g.placeAt(to), P[from], P[to]);
      g.cam.anim = null;
      Object.assign(g.cam, path(t));
      g.cam.yawTarget = g.cam.yaw;
      g.cam.pitchTarget = g.cam.pitch;
      g.applyCam();
    },
    [from, to, t]
  );

const report = {};
const ONLY = process.argv.find((a) => a === "--desk" || a === "--phone");
for (const size of ["desk", "phone"].filter(
  (k) => !ONLY || ONLY === "--" + k
)) {
  const ctx = await browser.newContext({
    viewport: SIZES[size],
    deviceScaleFactor: size === "phone" ? 3 : 1,
    hasTouch: size === "phone",
    isMobile: size === "phone",
  });
  const p = await ctx.newPage();
  p.on(
    "console",
    (m) => m.type() === "error" && errors.push(`${size}: ${m.text()}`)
  );
  p.on("pageerror", (e) => errors.push(`${size}: pageerror ${e.message}`));
  await p.goto(URL_);
  await p.waitForFunction(() => window.__galleryReady, null, {
    timeout: 30000,
  });
  await p.evaluate(() => window.__gallery.ent.worksLoaded);
  await settle(p, 700);
  await shot(p, `entrance-${size}`);
  await p.waitForFunction(
    () => performance.getEntriesByName("atrium-built").length,
    null,
    { timeout: 60000 }
  );
  // in
  await traceStart(p);
  await p.click("#walk-in");
  await p.waitForFunction(() => window.__atriumReady, null, { timeout: 30000 });
  await idle(p);
  report[`walk in ${size}`] = await traceEnd(p, "walk-in");
  await settle(p, 500);
  // the landing: forward, back to the doors, up, the map
  await shot(p, `landing-forward-${size}`);
  await look(p, 180, 0);
  await shot(p, `landing-back-${size}`);
  await look(p, 150, 0);
  await shot(p, `landing-back-turned-${size}`);
  await look(p, 0, 45);
  await shot(p, `landing-up-${size}`);
  await look(p, 0, -6);
  await p.evaluate(() => window.__gallery.openMap());
  await settle(p, 900);
  await shot(p, `map-landing-upper-${size}`);
  await p.click('[data-floor="0"]').catch(() => {});
  await settle(p, 500);
  await shot(p, `map-landing-ground-${size}`);
  await p.evaluate(() => window.__gallery.closeMap());
  await settle(p, 600);
  // down to the floor
  let r = await move(p, size, "floor", "landing-to-floor", 0, -6);
  report[`landing to floor ${size}`] = r;
  await settle(p, 300);
  await shot(p, `floor-forward-${size}`);
  await look(p, 180, 5);
  await shot(p, `floor-back-${size}`);
  await look(p, 0, 55);
  await shot(p, `floor-up-${size}`);
  // up to the landing
  r = await move(p, size, "landing", "floor-to-landing", 180, 5);
  report[`floor to landing ${size}`] = r;
  await settle(p, 300);
  await shot(p, `landing-from-floor-${size}`);
  // on to each wing of the balcony, across, and back
  for (const [from, to] of [
    ["landing", "left"],
    ["left", "right"],
    ["right", "landing"],
  ]) {
    if (from !== "landing") await look(p, 0, -12, to);
    r = await move(p, size, to, `${from}-to-${to}`);
    report[`${from} to ${to} ${size}`] = r;
    await settle(p, 300);
    if (to === "landing") break;
    await shot(p, `${to}-forward-${size}`);
    await look(p, 180, -5, "here");
    await shot(p, `${to}-back-${size}`);
    await look(p, 0, 60, "here");
    await shot(p, `${to}-up-${size}`);
    await look(p, 0, -35, "here");
    await shot(p, `${to}-down-${size}`);
    // the atrium floor over the railing: lit, and the way down
    await look(p, 0, -30, "here");
    const fl = await hoverFind(p, size, "floor");
    await settle(p, 150);
    await shot(p, `${to}-floor-hover-${size}`);
    if (!fl) errors.push(`${size}: the floor is not lit from ${to}`);
  }
  // out to the entrance
  r = await move(p, size, "out", "landing-to-out", 180, 0);
  report[`landing to out ${size}`] = r;
  await settle(p, 600);
  await shot(p, `out-at-entrance-${size}`);
  report[`landing to out ${size}`].hash = await p.evaluate(() => location.hash);
  // and back in
  await p.click("#walk-in");
  await idle(p);
  await settle(p, 500);
  await shot(p, `back-in-${size}`);
  report[`back in ${size}`] = await p.evaluate(() => ({
    at: window.__gallery.state.at,
    hash: location.hash,
  }));
  // the moves part way
  for (const [a, b] of [
    ["floor", "landing"],
    ["landing", "left"],
    ["left", "right"],
  ]) {
    await pose(p, a, b, 0.5);
    await settle(p, 250);
    await shot(p, `mid-${a}-to-${b}-${size}`);
  }
  await ctx.close();
  // the walk out part way
  {
    const c = await browser.newContext({
      viewport: SIZES[size],
      deviceScaleFactor: size === "phone" ? 3 : 1,
    });
    const q = await c.newPage();
    q.on("pageerror", (e) => errors.push(`${size}: pageerror ${e.message}`));
    await q.goto(URL_ + "#atrium");
    await q.waitForFunction(() => window.__atriumReady, null, {
      timeout: 60000,
    });
    await q.evaluate(() => window.__gallery.walkTo("landing"));
    await idle(q);
    await q.evaluate(() => {
      const g = window.__gallery;
      g.turnTo(g.G.stand.yaw);
    });
    await q.waitForTimeout(1200);
    // (not awaited: the shots are part way)
    await q.evaluate(() => void window.__gallery.walkTo("out"));
    await q.waitForTimeout(700);
    await shot(q, `mid-landing-to-out-${size}`);
    await q.waitForTimeout(500);
    await shot(q, `mid-landing-to-out-late-${size}`);
    await c.close();
  }
  // the Directory: in the atrium, and in a room with the keyboard
  {
    const c = await browser.newContext({
      viewport: SIZES[size],
      deviceScaleFactor: size === "phone" ? 3 : 1,
      hasTouch: size === "phone",
      isMobile: size === "phone",
    });
    const q = await c.newPage();
    q.on("pageerror", (e) => errors.push(`${size}: pageerror ${e.message}`));
    q.on(
      "console",
      (m) => m.type() === "error" && errors.push(`${size}: ${m.text()}`)
    );
    await q.goto(URL_ + "#atrium");
    await q.waitForFunction(() => window.__atriumReady, null, {
      timeout: 60000,
    });
    await settle(q, 600);
    // opened in one frame: the click's work, and the frame after it
    const opened = await q.evaluate(async () => {
      const t0 = performance.now();
      document.getElementById("toc-btn").click();
      const handler = performance.now() - t0;
      await new Promise((r) => requestAnimationFrame(r));
      return {
        handlerMs: Math.round(handler),
        frameMs: Math.round(performance.now() - t0),
        open: !document.getElementById("toc-panel").hidden,
      };
    });
    await settle(q, 300);
    await shot(q, `toc-atrium-${size}`);
    // the keyboard's focus, shown
    await q.keyboard.press("ArrowDown");
    await q.keyboard.press("ArrowDown");
    await shot(q, `toc-atrium-focus-${size}`);
    await q.keyboard.press("Escape");
    // into a room by the dropdown, then open it again from the keyboard
    await q.click("#toc-btn");
    await q.click('#toc-panel [data-key="scatter"]');
    await q.waitForFunction(() => location.hash === "#scatter", null, {
      timeout: 20000,
    });
    await settle(q, 1500);
    const label = await q.textContent("#toc-btn");
    await q.focus("#toc-btn");
    await q.keyboard.press("t");
    await q.keyboard.press("ArrowDown");
    await q.keyboard.type("co");
    await settle(q, 300);
    const focus = await q.evaluate(() =>
      document.activeElement.textContent.trim()
    );
    await shot(q, `toc-room-keys-${size}`);
    await q.keyboard.press("Escape");
    const back = await q.evaluate(() => document.activeElement.id);
    const wide = await q.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth
    );
    report[`directory ${size}`] = { opened, label, focus, back, wide };
    await c.close();
  }
}
for (const [k, v] of Object.entries(report)) console.log(k, JSON.stringify(v));
console.log(errors.length ? errors.join("\n") : "no console errors");
await browser.close();
