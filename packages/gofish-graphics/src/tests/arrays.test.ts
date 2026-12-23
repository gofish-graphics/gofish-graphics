/**
 * Unit tests for the folds over arrays that grow with the data
 * (`util/arrays.ts`): each reads as the `Math` or `push` call it stands for,
 * and takes an array longer than one call can take as arguments.
 * Run: `tsx src/tests/arrays.test.ts` (wired into `pnpm test` as `test:arrays`).
 */

import { foldFinite } from "../util";
import { maxOf, minOf, pushAll } from "../util/arrays";
import { unionAll } from "../util/bbox";
import { hullExtent, Extent } from "../ast/extent";
import * as Pwl from "../ast/solver/pwl";

let passed = 0;
let failed = 0;
function ok(name: string, cond: boolean, detail?: unknown): void {
  if (cond) {
    passed++;
    console.log(`  ok  ${name}`);
  } else {
    failed++;
    console.error(`  FAIL ${name}${detail === undefined ? "" : ` (${detail})`}`);
  }
}

console.log("# arrays: the values Math.min and Math.max give");
for (const xs of [
  [],
  [3],
  [3, -1, 2],
  [-0, 0],
  [0, -0],
  [1, NaN, 2],
  [1, undefined, 2],
  [1, null, 2],
  [Infinity, -Infinity],
] as number[][]) {
  const at = JSON.stringify(xs);
  ok(`minOf ${at}`, Object.is(minOf(xs), Math.min(...xs)), minOf(xs));
  ok(`maxOf ${at}`, Object.is(maxOf(xs), Math.max(...xs)), maxOf(xs));
  ok(`maxOf ${at} from 0`, Object.is(maxOf(xs, 0), Math.max(0, ...xs)));
}

console.log("# arrays: 300,000 entries");
{
  const n = 300_000;
  const xs = Array.from({ length: n }, (_, i) => (i * 7919) % n);
  let overflowed = false;
  try {
    Math.max(...xs);
  } catch {
    overflowed = true;
  }
  ok("a spread call takes no array this long", overflowed);
  ok("minOf and maxOf", minOf(xs) === 0 && maxOf(xs) === n - 1);
  const out = [-1];
  pushAll(out, xs);
  ok("pushAll", out.length === n + 1 && out[n] === xs[n - 1]);
  ok(
    "foldFinite skips what is not finite",
    foldFinite([undefined, NaN, ...xs], Math.max) === n - 1 &&
      foldFinite([undefined, NaN], Math.min) === 0
  );
  const box = unionAll(
    xs.map((x) => ({ minX: x, maxX: x + 1, minY: -x, maxY: 0 }))
  );
  ok("unionAll", box.minX === 0 && box.maxX === n && box.minY === 1 - n, box);
  const hull = hullExtent(
    xs.map((x) => Extent(Pwl.constant(x), Pwl.constant(1)))
  );
  ok("hullExtent", Pwl.at(hull.ascent, 0) === n - 1);
}

console.log(`\narrays: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
