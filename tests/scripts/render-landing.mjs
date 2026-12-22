// Run after building gofish-graphics. Emit only the rendered marks and their
// positions so the front page needs neither a chart engine nor world geometry JS.
import { format } from "prettier";
import { chromium } from "playwright";
import { build } from "vite";
import { writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
const dir = new URL(
  "../../apps/docs/docs/.vitepress/theme/components/landing/hero/",
  import.meta.url
);
const browser = await chromium.launch();
try {
  for (const name of process.argv.includes("--pillars")
    ? ["pillars"]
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
    if (name === "pillars") {
      const [composition, layouts, safety] = await page.evaluate(() =>
        window.pillars()
      );
      await writeFile(new URL("composition.svg", dir), composition);
      await writeFile(
        new URL("layouts.json", dir),
        await format(JSON.stringify(layouts), { parser: "json" })
      );
      await writeFile(
        new URL("safety.json", dir),
        JSON.stringify(safety, null, 2) + "\n"
      );
      await page.close();
      continue;
    }
    if (name === "sorted") {
      const svg = await page.evaluate(() => window.sortedChart());
      await writeFile(new URL("sorted.svg", dir), svg);
      await page.close();
      continue;
    }
    const frames = await page.evaluate(async () => {
      const svg = (await window.buildScenes()).map(
        (s) =>
          new DOMParser().parseFromString(s, "image/svg+xml").documentElement
      );
      const count = svg[2].querySelectorAll("text").length;
      return svg.map((scene, i) => {
        const labels = [...scene.querySelectorAll("text")].slice(-count);
        const shapes = [
          ...scene.querySelectorAll(i ? "image,ellipse" : "rect"),
        ].slice(-count);
        if (shapes.length !== count || !count)
          throw Error("Expected one mark for each label");
        const marks = shapes.map((node, j) => {
          const label = labels[j],
            circle = node.tagName === "ellipse";
          const n = (k) => Number(node.getAttribute(k));
          const w = circle ? 2 * n("rx") : n("width"),
            h = circle ? 2 * n("ry") : n("height");
          node.remove();
          label.remove();
          return {
            name: label.textContent,
            x: circle ? n("cx") - w / 2 : n("x"),
            y: circle ? n("cy") - h / 2 : n("y"),
            w,
            h,
            tx: +label.getAttribute("x"),
            ty: +label.getAttribute("y"),
            fill: node.getAttribute("fill"),
            image: node.getAttribute("href"),
          };
        });
        return {
          marks,
          background: scene.innerHTML.replace(/(\d+\.\d{2})\d+/g, "$1"),
        };
      });
    });
    await writeFile(
      new URL(name + ".json", dir),
      JSON.stringify(frames, null, 2) + "\n"
    );
    await page.close();
  }
} finally {
  await browser.close();
}
