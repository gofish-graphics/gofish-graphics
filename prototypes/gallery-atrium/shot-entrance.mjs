// Screenshots and frame traces of the entrance, the step in onto the
// landing, the stairs and the balcony, headless and off screen:
//   node prototypes/gallery-atrium/shot-entrance.mjs [base-url] [--load]
// Shots go to tests/tmp/gallery-atrium-entrance/ (pub/ under it for pub).
// With --load, it times the entrance from a cold cache instead, plain and
// throttled (Fast 3G, 4x CPU).
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../..");
const { chromium } = await import(
  resolve(ROOT, "tests/node_modules/playwright/index.mjs")
);
const args = process.argv.slice(2);
const LOAD = args.includes("--load");
const URL_ =
  args.find((a) => !a.startsWith("--")) ||
  "http://127.0.0.1:8762/gallery-atrium/atrium.html";
const PUB = URL_.includes("/pub/");
// --out=<dir> (under tests/tmp/) for another set, e.g. gallery-atrium-lit
const OUTSET =
  args.find((a) => a.startsWith("--out="))?.slice(6) ||
  "gallery-atrium-entrance";
const OUT = resolve(ROOT, "tests/tmp", OUTSET, PUB ? "pub" : "");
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
async function open(hash, size, init) {
  const ctx = await browser.newContext({
    viewport: SIZES[size],
    deviceScaleFactor: size === "phone" ? 3 : 1,
    hasTouch: size === "phone",
    isMobile: size === "phone",
  });
  const p = await ctx.newPage();
  if (init) await p.addInitScript(init);
  const tag = `${hash || "entrance"} ${size}`;
  p.on(
    "console",
    (m) => m.type() === "error" && errors.push(`${tag}: ${m.text()}`)
  );
  p.on("pageerror", (e) => errors.push(`${tag}: pageerror ${e.message}`));
  p.on("requestfailed", (r) => errors.push(`${tag}: failed ${r.url()}`));
  p.__ctx = ctx;
  return p;
}
const shot = (p, name) => p.screenshot({ path: `${OUT}/${name}.png` });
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
// the frames after the page's mark (the move itself)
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
      over34: f.filter((x) => x > 34).length,
    };
  }, mark);
// pose the camera on a walk between places, part way (for the mid shots)
const pose = (p, from, to, t) =>
  p.evaluate(
    ([from, to, t]) => {
      const g = window.__gallery;
      const P = { floor: g.G.stand, landing: g.G.landing, ...g.G.wings };
      const path = g.walkPath(g.placeAt(from), g.placeAt(to), P[from], P[to]);
      g.cam.anim = null;
      Object.assign(g.cam, path(t));
      g.applyCam();
    },
    [from, to, t]
  );
const settle = (p, ms = 400) => p.waitForTimeout(ms);
// the mouse over the stairs: down the middle of the screen until they light
async function hoverStairs(p, size) {
  const { width, height } = SIZES[size];
  for (let y = height * 0.95; y > height * 0.3; y -= height * 0.04) {
    await p.mouse.move(width / 2, y);
    await p.waitForTimeout(60);
    if (await p.evaluate(() => window.__gallery.C3.hover?.[0] === ":"))
      return [width / 2, y];
  }
  return null;
}
const turn = (p, dy) =>
  p.evaluate((dy) => {
    const g = window.__gallery;
    g.turnTo(g.cam.yaw + dy);
  }, dy);

if (LOAD) {
  // time to a usable entrance from a cold cache, and what the 3D atrium
  // takes to show from a cold cache (what a 3D entrance would wait for)
  const rows = {};
  for (const [name, throttle] of [
    ["plain", false],
    ["fast3g-4xcpu", true],
  ])
    for (const size of ["desk", "phone"]) {
      for (const hash of ["", "atrium"]) {
        const p = await open(hash, size);
        if (throttle) {
          const cdp = await p.__ctx.newCDPSession(p);
          await cdp.send("Network.enable");
          await cdp.send("Network.emulateNetworkConditions", {
            offline: false,
            latency: 562.5,
            downloadThroughput: (1.6 * 1024 * 1024 * 0.9) / 8,
            uploadThroughput: (750 * 1024 * 0.9) / 8,
          });
          await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
        }
        await p.goto(URL_ + (hash ? "#" + hash : ""));
        const r = await p.evaluate(async (hash) => {
          const at = (n) =>
            Math.round(performance.getEntriesByName(n)[0]?.startTime ?? -1);
          const until = (f) =>
            new Promise((ok) => {
              const t = () =>
                f() ? ok(Math.round(performance.now())) : setTimeout(t, 20);
              t();
            });
          const paint = performance
            .getEntriesByType("paint")
            .find((e) => e.name === "first-contentful-paint");
          if (hash) {
            const ready = await until(() => window.__atriumReady);
            return {
              fcp: Math.round(paint?.startTime ?? -1),
              atriumReady: ready,
            };
          }
          await until(() => window.__galleryReady);
          await until(
            () => performance.getEntriesByName("entrance-works").length
          );
          await until(
            () => performance.getEntriesByName("three-loaded").length
          );
          return {
            fcp: Math.round(
              performance
                .getEntriesByType("paint")
                .find((e) => e.name === "first-contentful-paint")?.startTime ??
                -1
            ),
            drawn: at("entrance-drawn"),
            doorsWork: at("gallery-ready"),
            worksHung: at("entrance-works"),
            threeLoaded: at("three-loaded"),
          };
        }, hash);
        if (!hash) {
          // in through the doors: from the click to standing on the landing
          await p.evaluate(() => (window.__t0 = performance.now()));
          await p.click("#walk-in");
          await p.waitForFunction(() => window.__atriumReady, null, {
            timeout: 120000,
          });
          await idle(p);
          r.walkInToLanding = await p.evaluate(() =>
            Math.round(performance.now() - window.__t0)
          );
        }
        rows[`${name} ${size} ${hash || "entrance"}`] = r;
        await p.__ctx.close();
      }
    }
  for (const [k, v] of Object.entries(rows)) console.log(k, JSON.stringify(v));
  console.log(errors.length ? errors.join("\n") : "no console errors");
  await browser.close();
  process.exit(0);
}

const traces = {};
for (const size of ["desk", "phone"]) {
  const p = await open("", size);
  await p.goto(URL_);
  await p.waitForFunction(() => window.__galleryReady, null, {
    timeout: 30000,
  });
  // the entrance, two shuffles
  await p.evaluate(() => window.__gallery.ent.worksLoaded);
  await settle(p, 700);
  await shot(p, `entrance-a-${size}`);
  await p.click("#shuffle");
  await p.evaluate(() => window.__gallery.ent.worksLoaded);
  await settle(p, 700);
  await shot(p, `entrance-b-${size}`);
  // the front doors lit
  const box = await (await p.$("#walk-in")).boundingBox();
  await p.mouse.move(box.x + box.width / 2, box.y + box.height * 0.6);
  await settle(p, 500);
  await shot(p, `doors-hover-${size}`);
  // the museum and the 3D atrium built behind it, as after a moment's look
  await p.waitForFunction(
    () => performance.getEntriesByName("atrium-built").length,
    null,
    { timeout: 30000 }
  );
  // in through the doors: traced, then once more for the shot part way
  await traceStart(p);
  await p.click("#walk-in");
  await p.waitForFunction(() => window.__atriumReady, null, { timeout: 30000 });
  await idle(p);
  traces[`walk in ${size}`] = await traceEnd(p, "walk-in");
  await settle(p, 600);
  await shot(p, `landing-forward-${size}`);
  await turn(p, -55);
  await settle(p, 900);
  await shot(p, `landing-around-${size}`);
  await turn(p, 55);
  await settle(p, 900);
  // the stairs lit under the pointer
  let at = await hoverStairs(p, size);
  await settle(p, 200);
  await shot(p, `stairs-hover-landing-${size}`);
  if (!at) errors.push(`${size}: the stairs did not light from the landing`);
  // down the stairs: a click on them (a tap on the phone)
  await traceStart(p);
  if (at) await p.mouse.click(...at);
  else await p.keyboard.press("ArrowDown");
  await p
    .waitForFunction(() => window.__gallery.state.busy, null, { timeout: 5000 })
    .catch(() => {});
  await idle(p);
  traces[`stairs down ${size}`] = await traceEnd(p, "stairs-walk");
  await settle(p, 500);
  await shot(p, `floor-forward-${size}`);
  await pose(p, "landing", "floor", 0.5);
  await settle(p);
  await shot(p, `descent-mid-${size}`);
  await pose(p, "landing", "floor", 1);
  await p.evaluate(
    () =>
      window.__gallery.state.at === "floor" || console.error("not on the floor")
  );
  // back up: face the stairs, light them, click
  await p.evaluate(() => {
    const g = window.__gallery;
    g.turnTo(g.G.stand.yaw + 180);
  });
  await settle(p, 1200);
  at = await hoverStairs(p, size);
  await settle(p, 200);
  await shot(p, `stairs-hover-floor-${size}`);
  if (!at) errors.push(`${size}: the stairs did not light from the floor`);
  await traceStart(p);
  if (at) await p.mouse.click(...at);
  else await p.keyboard.press("ArrowDown"); // (the stairs are behind)
  await p
    .waitForFunction(() => window.__gallery.state.busy, null, { timeout: 5000 })
    .catch(() => {});
  await idle(p);
  traces[`stairs up ${size}`] = await traceEnd(p, "stairs-walk");
  await settle(p, 500);
  // on from the landing to the Customization wing, by the key (right)
  await traceStart(p);
  await p.keyboard.press("ArrowRight");
  await p
    .waitForFunction(() => window.__gallery.state.busy, null, { timeout: 5000 })
    .catch(() => {});
  await idle(p);
  traces[`landing to the right wing ${size}`] = await traceEnd(
    p,
    "stairs-walk"
  );
  await settle(p, 500);
  await shot(p, `balcony-forward-${size}`);
  for (const dy of [-70, 70]) {
    await p.evaluate((dy) => {
      const g = window.__gallery;
      g.turnTo(g.G.stand.yaw + dy);
    }, dy);
    await settle(p, 1100);
    await shot(p, `balcony-${dy < 0 ? "left" : "right"}-${size}`);
  }
  // the map upstairs
  await p.evaluate(() => window.__gallery.openMap());
  await settle(p, 900);
  await shot(p, `map-upper-${size}`);
  await p.evaluate(() => window.__gallery.closeMap());
  await settle(p, 500);
  // an upper door from the balcony, and out again onto the balcony
  await traceStart(p);
  await p.evaluate(() => window.__gallery.go("timer"));
  await p.waitForFunction(() => window.__gallery.state.view === "timer", null, {
    timeout: 5000,
  });
  await idle(p);
  traces[`upper door from the balcony ${size}`] = await traceEnd(
    p,
    "door-walk"
  );
  await settle(p, 400);
  await p.evaluate(() => window.__gallery.go(null));
  await p.waitForFunction(() => window.__gallery.state.view === null, null, {
    timeout: 5000,
  });
  await idle(p);
  await settle(p, 500);
  await shot(p, `out-of-timer-${size}`);
  const where = await p.evaluate(() => window.__gallery.state.at);
  if (where !== "right") errors.push(`${size}: out of Timer onto ${where}`);
  // by the keys: back to the landing (down), then ahead down the stairs
  // (up); the map on the floor
  for (const key of ["ArrowDown", "ArrowUp"]) {
    await p.keyboard.press(key);
    await p
      .waitForFunction(() => window.__gallery.state.busy, null, {
        timeout: 5000,
      })
      .catch(() => {});
    await idle(p);
  }
  await p.evaluate(() => window.__gallery.openMap());
  await settle(p, 900);
  await shot(p, `map-ground-${size}`);
  await p.evaluate(() => window.__gallery.closeMap());
  await settle(p, 500);
  // an upper door from the floor, in one move
  await traceStart(p);
  await p.evaluate(() => window.__gallery.go("coord"));
  await p.waitForFunction(() => window.__gallery.state.view === "coord", null, {
    timeout: 5000,
  });
  await idle(p);
  traces[`upper door from the floor ${size}`] = await traceEnd(p, "door-walk");
  await p.__ctx.close();

  // the walk in, part way (the doors closing in, the landing behind)
  {
    const q = await open("", size);
    await q.goto(URL_);
    await q.waitForFunction(() => window.__galleryReady, null, {
      timeout: 30000,
    });
    await q.evaluate(() => window.__gallery.ent.worksLoaded);
    await q.waitForFunction(
      () => performance.getEntriesByName("three-loaded").length,
      null,
      { timeout: 30000 }
    );
    await q.click("#walk-in");
    await q.waitForTimeout(420);
    await shot(q, `walk-in-mid-${size}`);
    await q.waitForFunction(() => window.__atriumReady, null, {
      timeout: 30000,
    });
    await q.__ctx.close();
  }
  // the index from the entrance: its cabinet, and a typed letter
  {
    const q = await open("", size);
    await q.goto(URL_);
    await q.waitForFunction(() => window.__galleryReady, null, {
      timeout: 30000,
    });
    await q.click(".ent-index");
    await q.waitForFunction(() => window.__gallery.state.overlay === "index");
    await settle(q, 900);
    await shot(q, `index-from-entrance-${size}`);
    await q.goto(URL_ + "#lobby");
    await q.waitForFunction(
      () => window.__gallery.state.overlay === "entrance"
    );
    await q.keyboard.press("t");
    await q.waitForFunction(() => window.__gallery.state.overlay === "index");
    const typed = await q.evaluate(
      () => document.getElementById("search").value
    );
    if (typed !== "t") errors.push(`${size}: typing t gave "${typed}"`);
    await q.__ctx.close();
  }
  // no WebGL: the entrance, then the flat rooms
  {
    const q = await open("", size, () => (window.__forceLite = true));
    await q.goto(URL_);
    await q.waitForFunction(() => window.__galleryReady, null, {
      timeout: 30000,
    });
    await q.click("#walk-in");
    await q.waitForFunction(() => window.__atriumReady, null, {
      timeout: 30000,
    });
    await settle(q, 900);
    await shot(q, `lite-after-walk-in-${size}`);
    const hidden = await q.evaluate(
      () => document.getElementById("entrance-view").hidden
    );
    if (!hidden) errors.push(`${size}: lite, the entrance stayed`);
    await q.__ctx.close();
  }
}
for (const [k, v] of Object.entries(traces)) console.log(k, JSON.stringify(v));
console.log(errors.length ? errors.join("\n") : "no console errors");
await browser.close();
