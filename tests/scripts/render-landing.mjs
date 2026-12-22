// Run after building gofish-graphics. Emit only the rendered marks and their
// positions so the front page needs neither a chart engine nor world geometry JS.
//
// Each module in landing/ sets `window.render`, which returns the content of
// the files it makes, keyed by file name: a string as is, anything else as JSON.
// Name modules to render only those: node tests/scripts/render-landing.mjs pillars
import { format } from "prettier";
import { chromium } from "playwright";
import { build } from "vite";
import { writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
const dir = new URL(
  "../../apps/docs/docs/.vitepress/theme/components/landing/hero/",
  import.meta.url
);
const only = process.argv.slice(2);
const browser = await chromium.launch();
try {
  for (const name of only.length
    ? only
    : ["countries", "planets", "sorted", "pillars"]) {
    const bundle = await build({
      configFile: false,
      logLevel: "error",
      build: {
        write: false,
        lib: {
          entry: fileURLToPath(
            new URL("./landing/" + name + ".js", import.meta.url)
          ),
          name: "Demo",
          formats: ["iife"],
        },
      },
    });
    const page = await browser.newPage();
    await page.addScriptTag({ content: bundle[0].output[0].code });
    const files = await page.evaluate(() => window.render());
    for (const [file, content] of Object.entries(files))
      await writeFile(
        new URL(file, dir),
        typeof content === "string"
          ? content
          : await format(JSON.stringify(content, null, 2), { parser: "json" })
      );
    await page.close();
  }
} finally {
  await browser.close();
}
