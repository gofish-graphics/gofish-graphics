// From tests/, run node --import tsx --test scripts/demonstrate.test.ts.
// Uses the normal output directory and needs Chromium, like demonstrate.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

const tmp = join(import.meta.dirname, "../tmp");
const out = join(tmp, "demonstrate");
const run = (ref: string, path: string) =>
  spawnSync(
    process.execPath,
    ["--import", "tsx", join(import.meta.dirname, "demonstrate.ts"), ref, path],
    { cwd: join(import.meta.dirname, ".."), encoding: "utf8" }
  );

test("an unchanged chart cannot demonstrate a fix, and a bad ref leaves no stale report", (t) => {
  mkdirSync(tmp, { recursive: true });
  const file = join(tmp, `unchanged-${process.pid}.ts`);
  t.after(() => rmSync(file, { force: true }));
  // This module only exists locally. Both revisions must receive it.
  const source = `import { chart, circle, scatter } from "gofish-graphics";
export default async function render(el: HTMLElement) {
  await chart([{x:0,y:0},{x:1,y:1}]).flow(scatter({x:"x",y:"y"}))
    .mark(circle({r:3})).render(el,{w:100,h:100});
}
export function check(el: HTMLElement) {
  return el.querySelectorAll("ellipse").length === 2;
}`;
  writeFileSync(file, source);
  const result = run("HEAD", file);
  assert.equal(result.status, 1, result.stdout + result.stderr);
  const read = (name: string) => readFileSync(join(out, name), "utf8");
  const summary = JSON.parse(read("summary.json"));
  assert.equal(summary.status, "already passed");
  assert.equal(summary.before.check, true);
  assert.equal(summary.after.check, true);
  assert.ok(read("pr.md").includes(source));
  assert.ok(read("report.html").includes("data:image/png;base64,"));
  assert.equal(
    readFileSync(join(out, "comparison.png")).toString("ascii", 1, 4),
    "PNG"
  );
  assert.equal(run("invalid ref", file).status, 2);
  assert.ok(!existsSync(join(out, "summary.json")));
});
