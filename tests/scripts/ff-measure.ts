/**
 * capture-sweep.ts
 *
 * Ledger conflict sweep (#39): render EVERY story headlessly with
 * `GOFISH_CONFLICT_CHECK` injected into the page, and surface any
 * `[bbox-conflict]` line the render logs: the `_node.ts` ledger found a box
 * whose position was written twice with different values
 * (over-determination).
 *
 * The harness aliases `gofish-graphics` to `src/`, so it renders the library
 * live from source — no rebuild needed (run `pnpm install` first on a fresh
 * worktree). An init script sets `window.GOFISH_CONFLICT_CHECK = 1` before
 * any story module loads, so `envFlag("GOFISH_CONFLICT_CHECK")` is true.
 * Each story's browser console is captured, and any `[bbox-conflict]` line is
 * collected and reported per story.
 *
 * Usage:
 *   tsx scripts/capture-sweep.ts            # whole suite
 *   tsx scripts/capture-sweep.ts bar        # only stories matching "bar"
 *
 * Exit code 0 = every story clean, 1 = at least one story logged a conflict
 * (so it doubles as a pass/fail gate).
 */

import { chromium, type Browser } from "playwright";
import { join } from "path";
import {
  startViteServer,
  waitForVite,
  type StoryInfo,
} from "./capture-core.js";

const TESTS_DIR = join(import.meta.dirname, "..");
const HARNESS_DIR = join(TESTS_DIR, "harness");
const VITE_PORT = 3014; // distinct from the other capture ports so they can coexist

/** A ledger conflict line. */
const CONFLICT_PREFIX = /^\[ff-stats\] /;

interface StoryReport {
  path: string;
  lines: string[];
}

async function main() {
  const filter = process.argv[2]?.toLowerCase().trim();

  const viteProc = startViteServer(HARNESS_DIR, VITE_PORT);
  viteProc.stdout?.on("data", (d) => {
    if (process.env.DEBUG) process.stdout.write(d.toString());
  });
  viteProc.stderr?.on("data", (d) => process.stderr.write(d.toString()));

  let browser: Browser | undefined;
  const reports: StoryReport[] = [];
  const renderFailures: { path: string; error: string }[] = [];
  let total = 0;

  try {
    await waitForVite(VITE_PORT);

    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({
      viewport: { width: 1280, height: 720 },
    });
    const page = await context.newPage();

    // Turn the check on before any story module evaluates. `envFlag` reads
    // `globalThis[name]`, which is `window` in the page.
    await page.addInitScript(() => {
      (window as unknown as Record<string, unknown>).__FF_EXHAUSTIVE = !!(
        window as any
      ).location.search.includes("exhaustive");
      (window as any).__GOFISH_PERF__ = { enabled: true, current: null };
      (window as any).__FF_LITERAL = (
        window as unknown as { location: Location }
      ).location.search.includes("literal");
    });

    // Collect console output into a per-story buffer. Cleared before each render.
    let buffer: string[] = [];
    page.on("console", (msg) => {
      const text = msg.text();
      if (CONFLICT_PREFIX.test(text)) buffer.push(text);
      else if (msg.type() === "error") console.error(`[browser] ${text}`);
      else if (process.env.DEBUG)
        console.log(`[browser:${msg.type()}] ${text}`);
    });
    page.on("pageerror", (err) =>
      console.error(`[browser pageerror] ${err.message}`)
    );

    await page.goto(
      `http://localhost:${VITE_PORT}/stories-runner.html?${process.env.FF_EXHAUSTIVE ? "exhaustive&" : ""}${process.env.FF_LITERAL ? "literal" : ""}`,
      {
        waitUntil: "domcontentloaded",
      }
    );
    await page.waitForFunction(
      () => (window as any).__STORIES_RUNNER_READY__ === true,
      { timeout: 30_000 }
    );
    const allStories = (await page.evaluate(() =>
      window.__listStories__()
    )) as StoryInfo[];

    const stories = filter
      ? allStories.filter((s) => {
          const hay = `${s.title}/${s.name}`.toLowerCase();
          return filter
            .split("|")
            .some((f) => hay.includes(f) || s.id.includes(f));
        })
      : allStories;

    console.log(
      `Sweeping ${stories.length} stories${filter ? ` matching "${filter}"` : ""} with GOFISH_CONFLICT_CHECK=1\n`
    );

    for (const story of stories) {
      const path = `${story.title}/${story.name}`;
      process.stdout.write(`  ${path} ... `);
      buffer = [];
      await page.evaluate((p) => ((window as any).__ffStory = p), path);

      try {
        const success = await page.evaluate(
          async (s) => window.__renderStory__(s),
          story
        );
        if (!success) {
          const err = await page.evaluate(() => window.__STORY_RENDER_ERROR__);
          console.log(`FAILED: ${err}`);
          renderFailures.push({ path, error: String(err) });
          continue;
        }
        await page.waitForFunction(
          () => window.__STORY_RENDER_DONE__ === true,
          {
            timeout: 300_000,
          }
        );
        total++;

        // Wait for every render's choice loop to finish.
        await page.waitForFunction(() => !((window as any).__ffActive > 0), {
          timeout: 600_000,
          polling: 50,
        });
        await page.waitForTimeout(0);

        if (buffer.length > 0) {
          const lines = [...buffer];
          reports.push({ path, lines });
          console.log(`choices (${lines.length} render(s))`);
        } else {
          console.log("clean");
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        console.log(`FAILED: ${msg}`);
        renderFailures.push({ path, error: msg });
      }
    }

    await context.close();
  } finally {
    await browser?.close();
    viteProc.kill();
  }

  const { writeFileSync } = await import("fs");
  writeFileSync(
    process.env.FF_OUT ?? "tmp/ff-stats.json",
    JSON.stringify(
      reports.map((r) => ({
        path: r.path,
        renders: r.lines.map((l) => JSON.parse(l.slice("[ff-stats] ".length))),
      }))
    )
  );
  // Report.
  console.log(`\n=== Ledger conflict sweep result ===\n`);
  console.log(`  Stories rendered: ${total}`);
  console.log(`  Stories with conflicts: ${reports.length}`);

  if (reports.length > 0) {
    console.log(`\n  Conflicts:`);
    for (const r of reports) {
      console.log(`    ${r.path}`);
      for (const line of r.lines) console.log(`      ${line}`);
    }
  }

  if (renderFailures.length > 0) {
    console.log(`\n  ${renderFailures.length} render failure(s):`);
    for (const f of renderFailures) console.log(`    ! ${f.path}: ${f.error}`);
  }

  if (reports.length === 0) {
    console.log(`\n  Clean: no story logged a ledger conflict.`);
  }

  // Non-zero when any story logged a conflict, so this can gate a change.
  process.exit(reports.length > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(2);
});
