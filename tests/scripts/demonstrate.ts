/** Run one self-contained GoFish example against two library revisions. */
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright";
import {
  captureStory,
  HARNESS_DIR,
  withBaseRefHarness,
  withHarness,
} from "./capture-core.js";
import { diffSnapshot, readSnapshot, escapeHtml } from "./diff-utils.js";

import { storyToPath } from "./path-mapping.js";

const out = join(import.meta.dirname, "../tmp/demonstrate");
const story = {
  title: "Demo",
  name: "Example",
  id: "demo",
  moduleKey: "demo",
  hasLoaders: false,
};

async function capture(
  harness: string,
  side: "before" | "after",
  source: string
) {
  // Vite resolves the same bare gofish-graphics import to each checkout's src.
  const dir = join(harness, "../tmp");
  mkdirSync(dir, { recursive: true });
  const file = join(dir, `demo-${crypto.randomUUID()}.ts`);
  writeFileSync(file, source, { flag: "wx" });
  try {
    return await withHarness(
      harness,
      side === "before" ? 3017 : 3018,
      async (open) => {
        const runner = await open(({ text }) => console.log(text));
        const { page } = runner;
        const url =
          "/@fs/" +
          encodeURI(file.replaceAll("\\", "/"))
            .replaceAll("#", "%23")
            .replaceAll("?", "%3F");
        const errors: string[] = [];
        page.on("pageerror", (e) => errors.push(e.message));
        await page.evaluate(
          async ({ url, story }) => {
            const example = await import(url);
            document.getElementById("stories-root")!.style.width =
              "max-content";
            window.__registerStoryModule__(story.moduleKey, {
              [story.name]: {
                async render() {
                  const el = document.createElement("div");
                  await example.default(el);
                  return el;
                },
              },
            });
          },
          { url, story }
        );
        const result = await captureStory(
          runner,
          story,
          join(out, side),
          true,
          ({ text }) => console.log(text)
        );
        if (result.kind !== "ok" || !result.written.png)
          throw new Error(
            `${side}: ${result.kind === "failed" ? result.error : "no capture"}`
          );
        const check = await page.evaluate(async (url) => {
          const { check } = await import(url);
          if (check === undefined) return null;
          const result = check(
            document.getElementById("stories-root")!.firstElementChild
          );
          if (typeof result !== "boolean")
            throw new Error("check(el) must return a boolean");
          return result;
        }, url);
        if (errors.length) throw new Error(`${side}: ${errors.join("\n")}`);
        const png = readFileSync(result.written.png);
        await runner.context.close();
        return { check, warnings: runner.warnings, png };
      }
    );
  } finally {
    rmSync(file, { force: true });
  }
}

async function main() {
  const [ref, path, extra] = process.argv.slice(2);
  if (!ref || !path || extra)
    throw new Error("Usage: pnpm demonstrate <base-ref> <file.ts>");
  const input = resolve(process.env.INIT_CWD || process.cwd(), path);
  // Only replace generated artifacts. Keep any user-written repro in this folder.
  mkdirSync(out, { recursive: true });
  for (const name of [
    "comparison.png",
    "report.html",
    "pr.md",
    "summary.json",
  ]) {
    rmSync(join(out, name), { force: true });
  }
  const source = readFileSync(input, "utf8");
  const sha = execFileSync(
    "git",
    ["rev-parse", "--verify", "--end-of-options", ref + "^{commit}"],
    { encoding: "utf8" }
  ).trim();

  const before = await withBaseRefHarness(sha, (h) =>
    capture(h, "before", source)
  );
  const after = await capture(HARNESS_DIR, "after", source);
  const snapshot = storyToPath(story.title, story.name) + ".html";
  const { change } = diffSnapshot(
    snapshot,
    readSnapshot(join(out, "before"), snapshot),
    readSnapshot(join(out, "after"), snapshot)
  );
  const status =
    after.check === null
      ? "unchecked"
      : !after.check
        ? "failed"
        : before.check
          ? "already passed"
          : "fixed";
  const summary = {
    base: sha,
    status,
    change,
    pngChanged: !before.png.equals(after.png),
    before: { check: before.check, warnings: before.warnings },
    after: { check: after.check, warnings: after.warnings },
  };
  const json = JSON.stringify(summary, null, 2);
  const changes = {
    both: "DOM and warnings changed",
    dom: "DOM changed",
    warnings: "warnings changed",
  };
  const caption = `Base ${sha.slice(0, 9)} → working tree · ${status} · ${change ? changes[change] : "no DOM or warning changes"}`;
  const fence = "`".repeat(
    Math.max(3, ...Array.from(source.matchAll(/`+/g), (m) => m[0].length + 1))
  );
  const markdown = `![Base and working tree side by side](comparison.png)\n\n${fence}ts\n${source.trim()}\n${fence}\n\n${caption}\n`;
  await writeReport(before, after, sha, source, json);
  writeFileSync(join(out, "summary.json"), json + "\n");
  writeFileSync(join(out, "pr.md"), markdown);
  console.log(caption, out);
  if (status === "failed" || status === "already passed") process.exitCode = 1;
}

type Capture = Awaited<ReturnType<typeof capture>>;

async function writeReport(
  before: Capture,
  after: Capture,
  sha: string,
  source: string,
  json: string
) {
  const panels = [before, after]
    .map(
      ({ png, check }, i) =>
        `<section><header>${i ? "After · working tree" : "Before · " + sha.slice(0, 9)}${check === null ? "" : check ? " · PASS" : " · FAIL"}</header><img src="data:image/png;base64,${png.toString("base64")}"></section>`
    )
    .join("");
  const html = `<!doctype html><meta charset="utf-8"><title>GoFish comparison</title>
 <style>
 body { margin:0; color:#173346; font:15px system-ui }
 main { display:inline-grid; grid-template-columns:1fr 1fr; gap:12px; padding:16px; background:#edf3f6 }
 section { min-width:210px; background:white; padding:0 12px 12px }
 header { padding:12px 0; margin-bottom:12px; font-weight:600; border-bottom:1px solid #dde7ed }
 img { display:block; margin:auto }
 pre,details {margin:16px; white-space:pre-wrap}
 </style><main>${panels}</main>
 <pre>${escapeHtml(source)}</pre><details open><summary>Checks and warnings</summary><pre>${escapeHtml(json)}</pre></details>`;
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.setContent(html);
    await page
      .locator("main")
      .screenshot({ path: join(out, "comparison.png") });
  } finally {
    await browser.close();
  }
  writeFileSync(join(out, "report.html"), html);
}
main()
  .then(() => process.exit(process.exitCode ?? 0))
  .catch((e) => {
    console.error(e);
    process.exit(2);
  });
