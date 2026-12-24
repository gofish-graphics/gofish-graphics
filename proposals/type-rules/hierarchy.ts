/**
 * Derives which questions each kind of value can answer. A kind is given only by
 * the changes that do not matter to it (how else the same facts could have been
 * written down). A question means something when its answer survives them all.
 *
 *   cd packages/gofish-graphics && npx tsx ../../proposals/type-rules/hierarchy.ts
 */
type Change = (v: number) => number;
const near = (a: number, b: number) => Math.abs(a - b) < 1e-9;
const turn = (v: number) => ((v % 360) + 360) % 360;
/** The short way around from b to a, in degrees. */
const around = (a: number, b: number) => ((a - b + 540) % 360) - 180;

// Shuffle and stretch unevenly act on the sample values below.
const shuffle: Change = (v) => (v * 7919) % 1009;
const uneven: Change = (v) => Math.sign(v) * v * v + 3 * v;
const shift: Change = (v) => v + 32;
const stretch: Change = (v) => v * 1.8;
const rotate: Change = (v) => turn(v + 90);

const kinds: Record<string, { free: Change[]; sample: number[] }> = {
  name: { free: [shuffle, uneven, shift, stretch], sample: [3, 5, 11] },
  level: { free: [uneven, shift, stretch], sample: [3, 5, 11] },
  position: { free: [shift, stretch], sample: [-4, 5, 11] },
  size: { free: [stretch], sample: [3, 5, 11] },
  vector: { free: [stretch], sample: [-4, 5, 11] },
  angle: { free: [rotate], sample: [350, 10, 100] },
};

/** Each question takes three values and answers with a number. */
const questions: Record<
  string,
  (a: number, b: number, c: number, loop: boolean) => number
> = {
  "are two the same": (a, b) => Number(a === b),
  "which is more": (a, b, c) => Number(a < b) + 2 * Number(b < c),
  "how do two gaps compare": (a, b, c, loop) =>
    loop ? around(b, a) / around(c, b) : (b - a) / (c - b),
  "how many times as much": (a, b) => b / a,
  "what share of the total": (a, b, c) => c / (a + b + c),
};

for (const [kind, { free, sample }] of Object.entries(kinds)) {
  const [a, b, c] = sample as [number, number, number];
  const loop = kind === "angle";
  const answers = Object.entries(questions).map(([name, ask]) => {
    const before = ask(a, b, c, loop);
    const kept = free.every((g) => near(ask(g(a), g(b), g(c), loop), before));
    return `${name}: ${kept ? "yes" : "no"}`;
  });
  console.log(`${kind.padEnd(9)}| ${answers.join(" | ")}`);
}

// A log takes sizes to positions, and factors to vectors.
const sizes = [10, 100, 1000];
const logs = (k: number) => sizes.map((v) => Math.log10(v * k));
console.log(
  `log of a size, in cents instead of dollars: ${logs(1).map((v) => v.toFixed(2))} -> ${logs(100).map((v) => v.toFixed(2))} (a shift, so a position)`
);
const factors = sizes.slice(1).map((v, i) => Math.log10(v / sizes[i]!));
const factorsInCents = sizes
  .slice(1)
  .map((v, i) => Math.log10((v * 100) / (sizes[i]! * 100)));
console.log(
  `log of a factor: ${factors} -> ${factorsInCents} (no change, and 0 means "the same", so a vector)`
);
