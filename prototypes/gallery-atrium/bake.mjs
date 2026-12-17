// Bake the atrium's light for the lit mode, headless and off screen:
//   node prototypes/gallery-atrium/bake.mjs [base-url]
// It opens atrium.html, builds the scene and runs the page's own bake
// (litBake, at full quality, in workers), then writes lightmap.png and
// lightmap.json beside atrium.html. Run it again after plan.py changes the
// plan (build-pub.py refuses a lightmap baked for another plan). Needs the
// prototypes folder served, e.g. python3 -m http.server 8762 from prototypes/.
import { writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../..");
const { chromium } = await import(
  resolve(ROOT, "tests/node_modules/playwright/index.mjs")
);
const URL_ =
  process.argv[2] || "http://127.0.0.1:8762/gallery-atrium/atrium.html";
const browser = await chromium.launch({
  headless: true,
  args: [
    "--headless=new",
    "--enable-gpu",
    "--use-angle=metal",
    "--ignore-gpu-blocklist",
  ],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on("pageerror", (e) => console.error("pageerror", e.message));
await page.goto(URL_ + "?light=drawn#atrium");
await page.waitForFunction(() => window.__atriumReady, null, {
  timeout: 60000,
});
const out = await page.evaluate(async () => {
  const b = await window.__gallery.litBake("full");
  return { meta: b.meta, png: b.canvas.toDataURL("image/png") };
});
const png = Buffer.from(out.png.split(",")[1], "base64");
writeFileSync(resolve(HERE, "lightmap.png"), png);
writeFileSync(
  resolve(HERE, "lightmap.json"),
  JSON.stringify(out.meta, null, 2) + "\n"
);
console.log(
  `baked in ${out.meta.ms} ms: ${out.meta.W} x ${out.meta.H}, ` +
    `${out.meta.texels} texels, ${out.meta.vertices} vertices, ` +
    `${out.meta.probes} probes, ${out.meta.triangles} triangles, ` +
    `${(png.length / 1024).toFixed(0)} KB`
);
await browser.close();
