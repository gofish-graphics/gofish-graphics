/**
 * Type whose size is `fr`: the largest that fits, in a font whose measurements
 * do not grow in proportion to its size (shapes/text.tsx, choice/settle.ts).
 *
 * The fake font here is like a system font: large type is set tighter than
 * small, and a font's height is a whole number of pixels.
 */
const perPixel = (size: number) => 0.38 + 0.12 / (1 + size / 12);
const widthOf = (text: string, size: number) =>
  text.length * size * perPixel(size);
const lineOf = (size: number) =>
  Math.round(0.96 * size) + Math.round(0.21 * size);
let measured = 0;
(globalThis as any).document = {
  createElement: () => ({
    getContext: () => {
      const ctx = {
        font: "",
        measureText: (text: string) => {
          measured++;
          const size = Number(/([\d.e-]+)px/.exec(ctx.font)![1]);
          return {
            width: widthOf(text, size),
            fontBoundingBoxAscent: Math.round(0.96 * size),
            fontBoundingBoxDescent: Math.round(0.21 * size),
          };
        },
      };
      return ctx;
    },
  }),
};

const { fr, layer, spread, text } = await import("../lib");
const { largestSize } = await import("../ast/shapes/text");
const { check, items, report, seeded } = await import("./testHelpers");

const fitsIn = (rows: readonly string[], w: number, h: number, size: number) =>
  rows.every((row) => widthOf(row, size) <= w + 1e-6) &&
  rows.length * lineOf(size) <= h + 1e-6;

/** The largest size `rows` fit at, by halving. */
const best = (rows: readonly string[], w: number, h: number) => {
  let [lo, hi] = [0, 1000];
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (fitsIn(rows, w, h, mid)) lo = mid;
    else hi = mid;
  }
  return lo;
};
/** Every way to put `words` in rows. */
const everyWay = (words: readonly string[]): string[][] =>
  Array.from({ length: 2 ** (words.length - 1) }, (_, bits) => {
    const rows = [words[0]];
    words.slice(1).forEach((word, i) => {
      if (bits & (1 << i)) rows.push(word);
      else rows[rows.length - 1] += ` ${word}`;
    });
    return rows;
  });

const type = (words: string, w: number, h: number, options = {}) =>
  text({ text: words, w, h, font: { size: fr(1) }, wrap: true, ...options });
const drawn = async (spec: any, w?: number, h?: number) => {
  const warned: string[] = [];
  const { warn } = console;
  console.warn = (...said) => void warned.push(said.join(" "));
  try {
    const all = items(await spec.toDisplayList({ w, h }));
    return { texts: all.filter((d) => d.kind === "text") as any[], warned };
  } finally {
    console.warn = warn;
  }
};

console.log("\n# the search");
{
  const sizes = (growth: (s: number) => number) => {
    let tries = 0;
    const found = largestSize((s) => (tries++, growth(s)));
    return { ...found, tries };
  };
  const linear = sizes((s) => 40 / s);
  check(
    "a font that grows with its size takes three sizes",
    linear.size === 40 && linear.tries === 3,
    linear
  );
  const kinds: Record<string, (s: number) => number> = {
    "tighter when large": (s) => 200 / (s * perPixel(s) * 10),
    "looser when large": (s) => 200 / (s ** 1.3 * 5),
    "in steps": (s) => 200 / Math.ceil(s * 1.17),
    "in large steps": (s) => 200 / (30 * Math.ceil(s / 30)),
    "much less than the first try": (s) => 0.5 / s,
    "much more": (s) => 5000 / (s * perPixel(s)),
  };
  for (const [name, growth] of Object.entries(kinds)) {
    const { size, tries } = sizes(growth);
    check(
      name,
      growth(size) >= 1 - 1e-9 && growth(size * 1.002) < 1 && tries <= 20,
      { size, tries, left: growth(size) }
    );
  }
}

console.log("\n# the largest type, by listing every way to break");
{
  const random = seeded(7);
  const some = (n: number) => Math.floor(random() * n);
  const wrong: unknown[] = [];
  let most = 0;
  for (let i = 0; i < 40; i++) {
    const words = Array.from({ length: 2 + some(6) }, () =>
      "abcdefghijkl".slice(0, 1 + some(11))
    );
    const [w, h] = [40 + some(400), 20 + some(300)];
    measured = 0;
    const { texts, warned } = await drawn(type(words.join(" "), w, h));
    most = Math.max(most, measured);
    const rows = texts.map((t) => String(t.text));
    const size = texts[0].fontSize;
    const listed = Math.max(...everyWay(words).map((r) => best(r, w, h)));
    if (
      !fitsIn(rows, w, h, size) ||
      warned.length > 0 ||
      // Within a pixel of the box, which is no more than 440 px long.
      listed - size > 0.0015 * listed
    )
      wrong.push({ words, w, h, rows, size, listed, warned });
  }
  check("is found, and stays in its box", wrong.length === 0, wrong);
  check("in a bounded number of measurements", most < 6000, most);
}

console.log("\n# where the box is");
{
  const { texts: one } = await drawn(
    text({ text: "Fish caught", w: 150, h: 100, font: { size: fr(1) } } as any)
  );
  check(
    "a text that does not wrap",
    Math.abs(widthOf("Fish caught", one[0].fontSize) - 150) < 0.5,
    one
  );
  const { texts: half } = await drawn(
    type("Fish caught in six lakes", 150, 150, { font: { size: fr(0.5) } })
  );
  const { texts: whole } = await drawn(
    type("Fish caught in six lakes", 150, 150)
  );
  check(
    "fr(0.5) is half of the largest",
    Math.abs(2 * half[0].fontSize - whole[0].fontSize) < 1e-9
  );
  const long = Array.from({ length: 30 }, (_, i) => "word".repeat(1 + (i % 3)));
  const { texts, warned } = await drawn(type(long.join(" "), 500, 300));
  check("30 words", warned.length === 0 && texts.length > 3, warned);
  const { texts: two, warned: said } = await drawn(
    spread({ dir: "x", spacing: 10 }, [
      layer({ w: 150, h: 150 }, [type("Fish caught in six lakes", 150, 150)]),
      type("Fish caught in four rivers", 90, 200),
    ] as any),
    300,
    200
  );
  const sizes = [...new Set(two.map((t) => t.fontSize))];
  check(
    "two texts each find their own size",
    sizes.length === 2 && sizes[0] === whole[0].fontSize && said.length === 0,
    { sizes, said }
  );
}

report();
