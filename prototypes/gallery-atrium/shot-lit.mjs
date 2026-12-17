// The lit mode beside the drawn one, headless and off screen:
//   node prototypes/gallery-atrium/shot-lit.mjs [base-url]
// Pairs of screenshots from identical cameras (drawn, lit) at desk and
// phone size, a contact sheet of them, and the numbers: time to the first
// lit frame (shipped bake, and baking at load), the white of a picture in
// a lit screenshot, a flicker test, a GPU memory estimate. Shots go to
// tests/tmp/gallery-atrium-lit/ (pub/ under it for pub). The walks' frame
// traces in the lit mode come from shot-entrance.mjs:
//   node prototypes/gallery-atrium/shot-entrance.mjs <url>?light=lit --out=gallery-atrium-lit
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../..");
const { chromium } = await import(
  resolve(ROOT, "tests/node_modules/playwright/index.mjs")
);
// --quick: desk only, the lit shots only, no numbers (to iterate on the light)
const QUICK = process.argv.includes("--quick");
const URL_ =
  process.argv.slice(2).find((a) => !a.startsWith("--")) ||
  "http://127.0.0.1:8762/gallery-atrium/atrium.html";
const PUB = URL_.includes("/pub/");
const OUT = resolve(ROOT, "tests/tmp/gallery-atrium-lit", PUB ? "pub" : "");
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
async function open(url, size) {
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
  p.__ctx = ctx;
  await p.goto(url);
  return p;
}
const ready = (p) =>
  p.waitForFunction(() => window.__atriumReady, null, { timeout: 60000 });
const lit = (p) =>
  p.waitForFunction(() => window.__gallery.LIT.applied, null, {
    timeout: 120000,
  });

// the cameras, from the building's own places
const VIEWS = () => {
  const g = window.__gallery,
    { G, C3 } = g;
  const U = 200,
    STORY = 4.5 * U;
  const look = (x, z, tx, tz) =>
    (Math.atan2(tx - x, -(tz - z)) * 180) / Math.PI;
  const wp = (s, a, out) => [
    s.O[0] + s.d[0] * a + s.n[0] * out,
    s.O[1] + s.d[1] * a + s.n[1] * out,
  ];
  const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
  const u = ease(0.4);
  const ground = G.doors.filter((d) => !d.floor && d.side.balcony);
  const d0 = ground[0],
    d1 = G.doors.filter((d) => !d.floor)[2];
  const under = wp(d0.side, d0.at + 2.6 * U, 3.4 * U),
    underAt = wp(d0.side, d0.at - 1.2 * U, 0);
  const close = wp(d1.side, d1.at, 4.6 * U),
    closeAt = wp(d1.side, d1.at, 0);
  const b = C3.benches[0].position;
  const k = Math.hypot(G.stand.x - b.x, G.stand.z - b.z);
  const bx = b.x + ((G.stand.x - b.x) / k) * 3.4 * U,
    bz = b.z + ((G.stand.z - b.z) / k) * 3.4 * U;
  return {
    "walk-in": {
      x: G.outside.x + (G.landing.x - G.outside.x) * u,
      z: G.outside.z + (G.landing.z - G.outside.z) * u,
      y: STORY,
      yaw: G.landing.yaw,
      pitch: -2,
    },
    landing: { ...G.landing, y: STORY },
    "landing-around": {
      ...G.landing,
      y: STORY,
      yaw: G.landing.yaw - 55,
      pitch: 2,
    },
    "atrium-forward": { ...G.stand, y: 0 },
    "under-balcony": {
      x: under[0],
      z: under[1],
      y: 0,
      yaw: look(under[0], under[1], underAt[0], underAt[1]),
      pitch: 9,
    },
    stairs: {
      x: G.stand.x,
      z: G.stand.z,
      y: 0,
      yaw: look(G.stand.x, G.stand.z, G.foot[0], G.foot[1]),
      pitch: 5,
    },
    "door-group": {
      x: close[0],
      z: close[1],
      y: 0,
      yaw: look(close[0], close[1], closeAt[0], closeAt[1]),
      pitch: 4,
    },
    balcony: { ...G.bstand, y: STORY },
    "balcony-side": { ...G.bstand, y: STORY, yaw: G.bstand.yaw + 70, pitch: 0 },
    bench: { x: bx, z: bz, y: 0, yaw: look(bx, bz, b.x, b.z), pitch: -14 },
  };
};
const pose = (p, name) =>
  p.evaluate(
    ([name, src]) => {
      const views = new Function(`return (${src})()`)();
      const g = window.__gallery;
      g.cam.anim = null;
      Object.assign(g.cam, views[name]);
      g.cam.yawTarget = g.cam.yaw;
      g.applyCam();
    },
    [name, VIEWS.toString()]
  );
const setMode = async (p, mode) => {
  await p.evaluate((m) => window.__gallery.setLighting(m), mode);
  if (mode === "lit") await lit(p);
  await p.waitForTimeout(350);
};

const pairs = [];
const numbers = {};
for (const size of QUICK ? ["desk"] : ["desk", "phone"]) {
  // the entrance is drawn in the page, the same in both modes
  if (!QUICK) {
    const p = await open(URL_ + "?light=lit", size);
    await p.waitForFunction(() => window.__galleryReady);
    await p.waitForTimeout(1200);
    for (const m of ["drawn", "lit"]) {
      const f = `${OUT}/entrance-${m}-${size}.png`;
      await p.screenshot({ path: f });
    }
    pairs.push(["entrance", size]);
    await p.__ctx.close();
  }
  const p = await open(URL_ + "?light=lit#atrium", size);
  await ready(p);
  await lit(p);
  await p.evaluate(() => window.__gallery.C3.hits.length); // settle
  const names = Object.keys(
    await p.evaluate(
      (src) => new Function(`return (${src})()`)(),
      VIEWS.toString()
    )
  );
  for (const name of names) {
    await pose(p, name);
    for (const m of QUICK ? ["lit"] : ["drawn", "lit"]) {
      await setMode(p, m);
      await p.screenshot({ path: `${OUT}/${name}-${m}-${size}.png` });
    }
    pairs.push([name, size]);
  }
  if (QUICK) {
    await p.__ctx.close();
    continue;
  }
  // the white of a picture, in a lit screenshot: the brightest pixels
  // inside the largest art on screen at the door group
  await pose(p, "door-group");
  await setMode(p, "lit");
  const shot = await p.screenshot();
  numbers[`white ${size}`] = await p.evaluate(async (b64) => {
    const g = window.__gallery,
      T3 = g.C3;
    const img = new Image();
    img.src = "data:image/png;base64," + b64;
    await img.decode();
    const c = document.createElement("canvas");
    c.width = img.width;
    c.height = img.height;
    const x = c.getContext("2d");
    x.drawImage(img, 0, 0);
    const k = img.width / innerWidth;
    const r = T3.canvas.getBoundingClientRect();
    let best = null;
    for (const a of T3.arts) {
      const m = a.mesh;
      if (!m.material.map) continue;
      const pts = [
        [-a.aw / 2, -a.ah / 2],
        [a.aw / 2, a.ah / 2],
      ].map(([px, py]) => {
        const v = m.localToWorld(m.position.clone().set(px, py, 0));
        v.project(T3.camera);
        return [
          r.left + ((v.x + 1) / 2) * r.width,
          r.top + ((1 - v.y) / 2) * r.height,
          v.z,
        ];
      });
      const x0 = Math.min(pts[0][0], pts[1][0]),
        x1 = Math.max(pts[0][0], pts[1][0]),
        y0 = Math.min(pts[0][1], pts[1][1]),
        y1 = Math.max(pts[0][1], pts[1][1]);
      if (
        pts.some((q) => q[2] > 1) ||
        x0 < 0 ||
        y0 < r.top ||
        x1 > innerWidth ||
        y1 > innerHeight
      )
        continue;
      const area = (x1 - x0) * (y1 - y0);
      if (!best || area > best.area) best = { area, x0, y0, x1, y1, id: a.id };
    }
    if (!best) return null;
    const d = x.getImageData(
      Math.round(best.x0 * k) + 4,
      Math.round(best.y0 * k) + 4,
      Math.max(1, Math.round((best.x1 - best.x0) * k) - 8),
      Math.max(1, Math.round((best.y1 - best.y0) * k) - 8)
    ).data;
    let n = 0,
      n250 = 0,
      top = [0, 0, 0];
    for (let i = 0; i < d.length; i += 4) {
      const m = Math.min(d[i], d[i + 1], d[i + 2]);
      n++;
      if (m >= 250) n250++;
      if (m > Math.min(...top)) top = [d[i], d[i + 1], d[i + 2]];
    }
    return { work: best.id, brightest: top, share250: +(n250 / n).toFixed(3) };
  }, shot.toString("base64"));
  // flicker: the same camera, 30 frames rendered back to back, read back
  await pose(p, "atrium-forward");
  numbers[`flicker still ${size}`] = await p.evaluate(() => {
    const { C3 } = window.__gallery;
    const gl = C3.renderer.getContext();
    const w = gl.drawingBufferWidth,
      h = gl.drawingBufferHeight;
    const buf = new Uint8Array(w * h * 4);
    let prev = null,
      worst = 0;
    for (let i = 0; i < 30; i++) {
      C3.renderer.render(C3.scene, C3.camera);
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, buf);
      if (prev)
        for (let k = 0; k < buf.length; k += 4)
          worst = Math.max(worst, Math.abs(buf[k] - prev[k]));
      prev = buf.slice();
    }
    return { frames: 30, maxChannelChange: worst };
  });
  // and over a turn: the middle's brightness frame to frame
  numbers[`flicker turning ${size}`] = await p.evaluate(async () => {
    const g = window.__gallery,
      { C3 } = g;
    const gl = C3.renderer.getContext();
    const w = gl.drawingBufferWidth,
      h = gl.drawingBufferHeight;
    const buf = new Uint8Array(64 * 64 * 4);
    const lum = [];
    const yaw0 = g.cam.yaw;
    for (let i = 0; i <= 90; i++) {
      g.cam.yaw = yaw0 + i * 0.5;
      g.applyCam();
      C3.renderer.render(C3.scene, C3.camera);
      gl.readPixels(
        (w >> 1) - 32,
        (h >> 1) - 32,
        64,
        64,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        buf
      );
      let s = 0;
      for (let k = 0; k < buf.length; k += 4)
        s += buf[k] + buf[k + 1] + buf[k + 2];
      lum.push(s / (64 * 64 * 3));
    }
    let jump = 0;
    for (let i = 1; i < lum.length; i++)
      jump = Math.max(jump, Math.abs(lum[i] - lum[i - 1]));
    return { frames: lum.length, maxMeanStep: +jump.toFixed(2) };
  });
  numbers[`gpu ${size}`] = await p.evaluate(() => {
    const g = window.__gallery,
      { C3, LIT } = g;
    const e = g.gpuEstimate();
    let geo = 0;
    C3.scene.traverse((o) => {
      if (!o.isMesh) return;
      if (!o.userData.drawn && !o.userData.litBack) return;
      for (const a of Object.values(o.geometry.attributes))
        geo += a.array.byteLength;
      if (o.geometry.index && !o.userData.litBack)
        geo += o.geometry.index.array.byteLength;
    });
    const lm = LIT.bake.meta.W * LIT.bake.meta.H * 4;
    return {
      ...e,
      lightmapMB: +(lm / 1048576).toFixed(1),
      litGeometryMB: +(geo / 1048576).toFixed(1),
      sheenMB: +((6 * 32 * 32 * 8) / 1048576).toFixed(2),
    };
  });
  await p.__ctx.close();
  // time to the first lit frame from a cold start, with the shipped bake
  // and baking here
  for (const [name, q] of [
    ["shipped", "?light=lit"],
    ["bake here", "?light=lit&bake=here"],
  ]) {
    const c = await open(URL_ + q + "#atrium", size);
    await ready(c);
    await lit(c);
    await c.waitForTimeout(300);
    numbers[`first lit frame, ${name}, ${size}`] = await c.evaluate(() => {
      const at = (n) =>
        Math.round(performance.getEntriesByName(n)[0]?.startTime ?? -1);
      const s = performance.getEntriesByName("lit-bake-start")[0],
        e = performance.getEntriesByName("lit-bake-end")[0];
      return {
        atriumReadyMs: at("atrium-ready"),
        litFrameMs: at("lit-frame"),
        bakeMs: s && e ? Math.round(e.startTime - s.startTime) : 0,
      };
    });
    await c.__ctx.close();
  }
}

// the contact sheet: each pair side by side
if (!QUICK) {
  const { readFileSync, existsSync } = await import("node:fs");
  // drawn, the lit mode before this round (kept as *-lit-before-*), lit
  const SHEET = ["drawn", "lit-before", "lit"];
  const p = await browser.newPage({ viewport: { width: 1800, height: 600 } });
  const rows = pairs
    .filter(([, s]) => s === "desk")
    .map(
      ([n]) =>
        `<div class="row"><b>${n}</b>${SHEET.filter((m) =>
          existsSync(`${OUT}/${n}-${m}-desk.png`)
        )
          .map(
            (m) =>
              `<img src="data:image/png;base64,${readFileSync(`${OUT}/${n}-${m}-desk.png`).toString("base64")}">`
          )
          .join("")}</div>`
    )
    .join("");
  const phone = pairs
    .filter(([, s]) => s === "phone")
    .map(([n]) =>
      ["drawn", "lit"]
        .map(
          (m) =>
            `<img class="ph" src="data:image/png;base64,${readFileSync(`${OUT}/${n}-${m}-phone.png`).toString("base64")}">`
        )
        .join("")
    )
    .join("");
  await p.setContent(
    `<style>body{margin:0;background:#2b2722;color:#eee;font:14px sans-serif}
    .row{display:grid;grid-template-columns:120px repeat(${SHEET.length},1fr);gap:6px;align-items:center;padding:3px}
    .row img{width:100%}.phones{display:grid;grid-template-columns:repeat(8,1fr);gap:4px;padding:3px}
    .phones img{width:100%}</style>
    <div class="row"><b></b>${SHEET.map((m) => `<b>${m}</b>`).join("")}</div>${rows}<div class="phones">${phone}</div>`
  );
  await p.waitForTimeout(500);
  await p.screenshot({ path: `${OUT}/contact-sheet.png`, fullPage: true });
}
for (const [k, v] of Object.entries(numbers)) console.log(k, JSON.stringify(v));
console.log(errors.length ? errors.join("\n") : "no console errors");
await browser.close();
