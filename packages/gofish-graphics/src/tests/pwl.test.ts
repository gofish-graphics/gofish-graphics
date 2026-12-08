/**
 * The piecewise-linear value algebra (ast/solver/pwl.ts) that size claims are
 * written in. The arithmetic and envelope cases are ported from the symbolic
 * layout kernel's tests (layout-engine-prototype `test/kernel.test.ts`, #1176).
 * Run: `tsx src/tests/pwl.test.ts` (wired into `pnpm test` as `test:pwl`).
 */
import * as Pwl from "../ast/solver/pwl";

let passed = 0;
let failed = 0;
function ok(name: string, cond: boolean, detail?: string): void {
  if (cond) {
    passed++;
    console.log(`  ok  ${name}`);
  } else {
    failed++;
    console.error(`  FAIL ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

const { affine, at } = Pwl;
/** A piecewise value from its segments' lines and breakpoints. */
const pwl = (
  lines: [slope: number, intercept: number][],
  breaks: number[]
): Pwl.Value =>
  ({
    kind: "piecewise",
    segments: lines.map(([slope, intercept], k) => ({
      from: k === 0 ? 0 : breaks[k - 1],
      to: k < breaks.length ? breaks[k] : Infinity,
      slope,
      intercept,
    })),
  }) as Pwl.Piecewise;

console.log("# pwl: affine arithmetic");
{
  const first = affine(2, 3);
  const second = affine(-1, 7);
  const sum = Pwl.add(first, second);
  ok(
    "the sum of two lines is a line",
    Pwl.isAffine(sum) && sum.slope === 1 && sum.intercept === 10
  );
  const difference = Pwl.add(first, Pwl.negate(second));
  ok(
    "the difference of two lines is a line",
    Pwl.isAffine(difference) &&
      difference.slope === 3 &&
      difference.intercept === -4
  );
  // A value that rises to 10 at σ = 5, then falls.
  const changing = pwl(
    [
      [2, 0],
      [-1, 15],
    ],
    [5]
  );
  const added = Pwl.add(changing, first);
  ok(
    "a sum keeps the breakpoints of its terms",
    [0, 4.9, 5, 5.1, 100].every(
      (x) => at(added, x) === at(changing, x) + at(first, x)
    )
  );
  const scaled = Pwl.scale(-2, changing);
  ok(
    "a negative scale of a piecewise value is exact (not the max of the scaled lines)",
    [0, 2, 5, 9, 100].every((x) => at(scaled, x) === -2 * at(changing, x))
  );
}

console.log("# pwl: envelopes agree with direct evaluation");
{
  let seed = 4271;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
  let worst = 0;
  for (let trial = 0; trial < 80; trial++) {
    const values = Array.from({ length: 2 + (trial % 17) }, () =>
      pwl(
        [
          [Math.floor(random() * 17) - 8, Math.floor(random() * 100) - 50],
          [Math.floor(random() * 17) - 8, Math.floor(random() * 100) - 50],
        ],
        [7]
      )
    );
    // Continuous inputs only arise from claims, but the envelope does not
    // need them: each input is read on its own segments.
    const envelope = Pwl.envelope(values);
    const samples = [0, 0.1, 6.9, 7, 7.1, 30, 1e5];
    if (envelope.kind === "piecewise")
      for (const s of envelope.segments) {
        samples.push(s.from + 1e-5);
        if (s.from > 1e-5) samples.push(s.from - 1e-5);
      }
    for (const x of samples) {
      const expected = Math.max(...values.map((v) => at(v, x)));
      worst = Math.max(worst, Math.abs(at(envelope, x) - expected));
    }
  }
  ok("80 random envelopes of piecewise values", worst < 1e-6, `${worst}`);
}
{
  const lines = [affine(0, 2), affine(0, 1), affine(0, 2), affine(1e-10, 0)];
  const upper = Pwl.envelope(lines);
  ok(
    "parallel, dominated and nearly parallel lines keep the right winner",
    [0, 1, 1e10, 2e10, 4e10].every(
      (x) =>
        at(upper, x) ===
        Math.max(...lines.map((l) => l.slope * x + l.intercept))
    )
  );
  const many = Array.from({ length: 200 }, (_, i) =>
    affine((i * 37) % 23, (i * 53) % 101)
  );
  const hull = Pwl.envelope(many);
  ok(
    "an envelope of many lines keeps only the ones that bound it",
    hull.kind === "piecewise" &&
      hull.segments.length <= 23 &&
      [0, 0.5, 3, 40, 1e4].every(
        (x) =>
          at(hull, x) ===
          Math.max(...many.map((l) => l.slope * x + l.intercept))
      )
  );
  ok(
    "the envelope of one line is that line, and the max ignores zero claims",
    Pwl.envelope([affine(3, 1)]).kind === "affine" &&
      at(Pwl.max(affine(-1, 5), Pwl.ZERO), 10) === -5
  );
}

console.log("# pwl: solving v(σ) = target");
{
  ok("a line solves its one root", Pwl.solve(affine(6, 20), 500) === 80);
  ok(
    "a line flat at the target leaves σ undetermined",
    Pwl.solve(affine(0, 500), 500) === undefined &&
      Pwl.solve(affine(0, 400), 500) === undefined
  );
  // #1179: fixed parts larger than the slot have no σ ≥ 0.
  ok(
    "no σ ≥ 0 reaches a target below the fixed parts (no negative σ)",
    Pwl.solve(affine(6, 1000), 400) === undefined
  );
  // max(2σ, σ + 30): bends at σ = 30.
  const bent = Pwl.envelope([affine(2, 0), affine(1, 30)]);
  ok(
    "a bent envelope solves on the piece that reaches the target",
    Pwl.solve(bent, 40) === 10 &&
      Pwl.solve(bent, 100) === 50 &&
      Pwl.solve(bent, 20) === undefined,
    `${Pwl.solve(bent, 40)}, ${Pwl.solve(bent, 100)}`
  );
  // A hull that dips and rises (the prototype's non-monotone fit): 27.5 at
  // σ = 5 and σ = 15. The rising root is the one a scope takes.
  const dip = Pwl.envelope([affine(-1.5, 35), affine(0.5, 20)]);
  ok(
    "a value that dips then rises solves where it rises through the target",
    Pwl.solve(dip, 27.5) === 15,
    `${Pwl.solve(dip, 27.5)}`
  );
  const flatThenRising = Pwl.envelope([affine(0, 10), affine(1, 0)]);
  ok(
    "a value flat at the target before it rises solves where it starts to rise",
    Pwl.solve(flatThenRising, 10) === 10
  );
  ok(
    "the part that grows is the slope it tends to",
    Pwl.rising(bent)?.slope === 2 &&
      Pwl.rising(Pwl.negate(bent)) === undefined &&
      Pwl.rising(dip)?.slope === 0.5
  );
}

console.log("# pwl: the cancellation rule decides whether a sum depends on σ");
{
  // A one-value domain's ascent and descent, each off by a rounding: their σ
  // parts cancel, so the width does not depend on σ.
  const v = 0.1 + 0.2; // 0.30000000000000004
  const width = Pwl.add(affine(v, 3), affine(-0.3, 3));
  ok(
    "σ parts that cancel to a rounding sum to a constant",
    Pwl.isConstant(width) && Pwl.solve(width, 200) === undefined,
    Pwl.print(width)
  );
  // Epoch milliseconds: a one-millisecond domain far from 0 is a real width.
  const t = 1.7e12;
  const ms = Pwl.add(affine(t + 1, 0), affine(-t, 0));
  ok(
    "a small width summed from large terms is kept when it is above rounding",
    Pwl.isAffine(ms) && ms.slope === 1
  );
  ok(
    "a small slope summed from small terms is kept",
    (Pwl.add(affine(1e-14, 0), affine(1e-14, 0)) as Pwl.Affine).slope === 2e-14
  );
  // The same rule holds segment by segment in a piecewise sum.
  const bent = Pwl.envelope([affine(v, 0), affine(0, 1)]);
  ok(
    "piecewise σ parts that cancel sum to a constant",
    Pwl.isConstant(
      Pwl.add(bent, Pwl.scale(-1, Pwl.envelope([affine(0.3, 0), affine(0, 1)])))
    )
  );
}

console.log("# pwl: fill, the one rule for a claim in its slot");
{
  ok(
    "a claim that reaches its slot solves there",
    Pwl.fill(affine(10, 50), 100) === 5
  );
  ok(
    "fixed parts that fill the slot exactly leave σ = 0",
    Pwl.fill(affine(10, 100), 100) === 0
  );
  // 100.3 px of fixed parts in 100 px: no σ ≥ 0 solves, but they are the
  // slot up to rounding, so nothing is left for what grows (not σ = 10,
  // which the part that grows alone would take, 200.3 px in all).
  ok(
    "fixed parts past the slot by less than rounding leave σ = 0",
    Pwl.fill(affine(10, 100.3), 100) === 0 &&
      Pwl.fill(affine(10, 100.5), 100) === 0,
    `${Pwl.fill(affine(10, 100.3), 100)}`
  );
  ok(
    "fixed parts past the slot by more than rounding: what grows fills it alone",
    Pwl.fill(affine(10, 100.6), 100) === 10 &&
      Pwl.fill(affine(10, 150), 100) === 10
  );
  ok(
    "the tolerance is the overflow test's",
    !Pwl.overflows(100.5, 100) && Pwl.overflows(100.6, 100)
  );
  ok(
    "a claim that does not grow and is shorter than the slot has no σ",
    Pwl.fill(affine(0, 40), 100) === undefined
  );
}

console.log("# pwl: equality and printing");
{
  const a = Pwl.envelope([affine(2, 0), affine(1, 30)]);
  const b = Pwl.envelope([affine(1, 30), affine(2, 0), affine(0, 5)]);
  const c = Pwl.envelope([affine(2, 0), affine(1, 31)]);
  ok(
    "the same envelope built two ways is equal; a shifted one is not",
    Pwl.approxEqual(a, b) && !Pwl.approxEqual(a, c)
  );
  ok(
    "a line and a bent envelope print as equations",
    Pwl.print(affine(40, 16)) === "40σ + 16" &&
      Pwl.print(a) === "max(1σ + 30, 2σ)",
    Pwl.print(a)
  );
}

console.log("# opaque: a function of σ with no closed form, solved by search");
{
  // 2σ + √σ + 3: not a line in σ, and never below 2σ + 3, its line.
  let reads = 0;
  const f = (s: number) => {
    reads++;
    return 2 * s + Math.sqrt(s) + 3;
  };
  const v = Pwl.opaque(f, affine(2, 3), "2σ + √σ + 3");
  ok("it reads its function", at(v, 4) === 13);
  reads = 0;
  const sigma = Pwl.solve(v, 213)!;
  ok(
    "the solve finds the largest σ that fits, to a double's precision",
    f(sigma) <= 213 && Math.abs(sigma - 100) < 1e-9,
    `${sigma}`
  );
  ok(
    "with a line below it, it reads the function SEARCH_STEPS times and three more (σ = 0, one halving, the last)",
    reads <= Pwl.SEARCH_STEPS + 3,
    `${reads}`
  );
  ok(
    "nothing fits a target below its value at 0",
    Pwl.solve(v, 2) === undefined
  );
  ok(
    "with no line, a value that stops growing does not solve a target it never reaches",
    Pwl.solve(
      Pwl.opaque((s) => Math.min(s, 10), undefined, "min(σ, 10)"),
      20
    ) === undefined
  );
  // A value that dips: the search finds a σ that fits, maybe not the largest.
  const dip = Pwl.opaque(
    (s) => (s > 5 && s < 6 ? s - 2 : s),
    affine(0.5, 0),
    "dip"
  );
  const d = Pwl.solve(dip, 5.5)!;
  ok(
    "a value that dips still solves to a σ that fits",
    at(dip, d) <= 5.5,
    `${d}`
  );
  const sum = Pwl.add(v, affine(1, 10));
  ok(
    "a sum with a line is opaque, reads both, and adds their lines below",
    sum.kind === "opaque" &&
      at(sum, 4) === 13 + 14 &&
      Pwl.approxEqual(Pwl.below(sum)!, affine(3, 13))
  );
  const top = Pwl.max(v, affine(0, 20));
  ok(
    "a max with a line is opaque and reads the larger",
    top.kind === "opaque" && at(top, 1) === 20 && at(top, 16) === 39
  );
  ok(
    "a scaling is opaque, and 0 times it is 0",
    at(Pwl.scale(3, v), 4) === 39 &&
      Pwl.approxEqual(Pwl.below(Pwl.scale(3, v))!, affine(6, 9)) &&
      Pwl.below(Pwl.scale(-1, v)) === undefined &&
      Pwl.isZero(Pwl.scale(0, v))
  );
  ok(
    "a shift is opaque, reads shifted, and shifts its line",
    at(Pwl.addConstant(v, -3), 4) === 10 &&
      Pwl.approxEqual(Pwl.below(Pwl.addConstant(v, -3))!, affine(2, 0))
  );
  ok(
    "a piecewise value's line below has its last slope and stays under every segment",
    Pwl.approxEqual(
      Pwl.below(Pwl.envelope([affine(1, 30), affine(2, 0)]))!,
      affine(2, 0)
    ) && Pwl.approxEqual(Pwl.below(affine(3, -1))!, affine(3, -1))
  );
  ok(
    "a sum flattens and cancels however it was built: (v + 0) + v − (v + 0) is v",
    Pwl.add(Pwl.add(v, Pwl.ZERO), v, Pwl.negate(Pwl.add(v, Pwl.ZERO))) === v
  );
  ok(
    "a shift of a sum less the sum is the shift",
    Pwl.approxEqual(
      Pwl.add(
        Pwl.addConstant(Pwl.add(v, affine(1, 0)), 5),
        Pwl.negate(Pwl.add(v, affine(1, 0)))
      ) as Pwl.Pwl,
      Pwl.constant(5)
    )
  );
  ok(
    "numbers that cancel up to rounding cancel: 0.1v + 0.2v − 0.3v is 0",
    Pwl.isZero(
      Pwl.add(
        Pwl.scale(0.1, v),
        Pwl.scale(0.2, v),
        Pwl.negate(Pwl.scale(0.3, v))
      )
    )
  );
  ok(
    "two sums built apart are equal when their forms are",
    Pwl.approxEqual(
      Pwl.addConstant(Pwl.add(v, affine(1, 0)), 5),
      Pwl.add(affine(1, 5), v)
    ) && !Pwl.approxEqual(Pwl.add(v, affine(1, 0)), Pwl.add(v, affine(2, 0)))
  );
  ok(
    "maxes and reads through built apart are equal when their parts are",
    Pwl.approxEqual(
      Pwl.add(Pwl.max(v, affine(0, 10)), affine(1, 0)),
      Pwl.add(affine(1, 0), Pwl.max(affine(0, 10), v))
    ) &&
      Pwl.approxEqual(
        Pwl.through(v, affine(2, 0)),
        Pwl.through(v, affine(2, 0))
      ) &&
      !Pwl.approxEqual(Pwl.max(v, affine(0, 10)), Pwl.max(v, affine(0, 11)))
  );
  ok(
    "leaves pair one to one: two maxes of the same parts do not both match one",
    (() => {
      const other = Pwl.opaque((s) => s, affine(1, 0), "x");
      const a = Pwl.add(Pwl.max(v, affine(0, 10)), Pwl.max(v, affine(0, 10)));
      const b = Pwl.add(Pwl.max(v, affine(0, 10)), other);
      return !Pwl.approxEqual(a, b) && !Pwl.approxEqual(b, a);
    })()
  );
  ok(
    "a difference prints with a minus sign",
    Pwl.print(Pwl.add(affine(0, 5), Pwl.negate(v))) === "-(2σ + √σ + 3) + 5",
    Pwl.print(Pwl.add(affine(0, 5), Pwl.negate(v)))
  );
  ok(
    "a remainder taken away prints with a minus sign",
    Pwl.print(Pwl.addConstant(v, -5)) === "2σ + √σ + 3 - 5",
    Pwl.print(Pwl.addConstant(v, -5))
  );
  ok("a max of parts that agree is the part", Pwl.max(v, v) === v);
  ok(
    "no finite target, no σ",
    Pwl.solve(v, NaN) === undefined && Pwl.solve(v, Infinity) === undefined
  );
  ok(
    "a max keeps lines a rounding apart: the steepest of tiny slopes",
    Pwl.at(
      Pwl.max(v, affine(1e-8, 0), affine(2e-8, 0), affine(3e-8, 0)),
      1e12
    ) >= 3e4 &&
      Pwl.at(Pwl.envelope([affine(1e-8, 0), affine(3e-8, 0)]), 1) === 3e-8
  );
  ok("it is never constant", !Pwl.isConstant(v));
  const grows = Pwl.rising(v)!;
  ok(
    "what grows of it is it less its value at 0, with its line shifted",
    at(grows, 4) === 10 && Math.abs(Pwl.solve(grows, 210)! - 100) < 1e-9
  );
  ok(
    "the fill rule takes it: σ = 0 where its fixed part fills the slot",
    Pwl.fill(v, 3) === 0
  );
  ok(
    "it less itself is 0, as the cancellation rule makes a line less itself",
    Pwl.isZero(Pwl.add(v, Pwl.negate(v))) &&
      Pwl.solve(Pwl.add(v, Pwl.negate(v)), 5) === undefined
  );
  ok(
    "a constant read through it is the constant",
    Pwl.through(Pwl.constant(5), v).kind === "affine"
  );
  let message = "";
  try {
    Pwl.at(
      Pwl.through(
        affine(1, 0),
        Pwl.opaque((s) => Math.min(s, 10), undefined, "min(σ, 10)")
      ),
      20
    );
  } catch (e) {
    message = String(e);
  }
  ok(
    "read through an opaque value that never reaches t, it throws",
    message.includes("never reaches"),
    message
  );
  // σ itself, with a line far below it: target / slope is past the
  // largest double.
  const shallow = Pwl.opaque((s) => s, affine(1e-307, 0), "σ");
  const far = Pwl.solve(shallow, 200)!;
  ok(
    "a line so shallow its bound is past the largest double still solves",
    Math.abs(far - 200) < 1e-9,
    `${far}`
  );
  // σ itself, with a line far below it: the bound is 1e290 times the
  // answer, which 52 halvings of [0, bound] would not reach.
  const loose = Pwl.opaque((s) => s, affine(1e-290, 0), "σ");
  ok(
    "a line far below it still solves to the largest σ that fits",
    Math.abs(Pwl.solve(loose, 200)! - 200) < 1e-9,
    `${Pwl.solve(loose, 200)}`
  );
  // g jumps from 10 to 20 at σ = 10: a t in the gap is reached there.
  const jump = Pwl.max(affine(1, 0), {
    kind: "piecewise",
    segments: [
      { from: 0, to: 10, slope: 0, intercept: 0 },
      { from: 10, to: Infinity, slope: 2, intercept: 0 },
    ],
  } as Pwl.Pwl);
  ok(
    "read through a g that jumps, a t in the jump reads f where g jumps",
    at(Pwl.through(v, jump), 15) === at(v, 10),
    `${at(Pwl.through(v, jump), 15)}`
  );
  ok(
    "a piecewise value's line below counts a jump down",
    (() => {
      const drop: Pwl.Pwl = {
        kind: "piecewise",
        segments: [
          { from: 0, to: 5, slope: 1, intercept: 10 },
          { from: 5, to: Infinity, slope: 1, intercept: 0 },
        ],
      };
      const l = Pwl.below(drop)!;
      return [0, 5, 5.0001, 10].every((x) => at(l, x) <= at(drop, x) + 1e-9);
    })()
  );
  ok(
    "a read that is not a finite number solves to no σ",
    Pwl.solve(
      Pwl.opaque((s) => (s > 1 ? NaN : s), undefined, "nan"),
      5
    ) === undefined
  );
  ok(
    "it equals only itself",
    Pwl.approxEqual(v, v) &&
      !Pwl.approxEqual(v, Pwl.opaque(f, affine(2, 3), "2σ + √σ + 3")) &&
      !Pwl.approxEqual(v, affine(2, 3))
  );
  ok(
    "it prints its label, and what is made of it prints its parts",
    Pwl.print(v) === "2σ + √σ + 3" &&
      Pwl.print(Pwl.add(v, affine(1, 10))) === "2σ + √σ + 3 + 1σ + 10",
    Pwl.print(Pwl.add(v, affine(1, 10)))
  );
  // Read through a line that doubles σ: h(t) = f(t / 2).
  const h = Pwl.through(v, affine(2, 0));
  ok(
    "read through a line, it reads f at the σ the line solves",
    h.kind === "opaque" && Math.abs(at(h, 8) - f(4)) < 1e-12
  );
  // f a line read through an opaque g: h(t) = f(the σ at which g fits t).
  const hg = Pwl.through(affine(1, 0), v);
  ok(
    "a line read through it reads the line at the σ it solves",
    Math.abs(at(hg, 213) - 100) < 1e-9 && at(hg, 2) === 0
  );
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
