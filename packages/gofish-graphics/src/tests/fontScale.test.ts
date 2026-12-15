/**
 * The `font` channel and the `Font` family (#1324, #1396): a text's font
 * is a literal, a text style (`TextStyle("title")`) or a field, read
 * through the `font` range stated for its unit, as a color is; the
 * built-in themes state the text styles in `em` from one base size, so
 * one `Font.styles({ base })` rescales every style, the axes' included.
 *
 * Run: `tsx src/tests/fontScale.test.ts` (wired as `pnpm test:font-scale`).
 */
import {
  chart,
  spread,
  rect,
  text,
  layer,
  em,
  fr,
  Font,
  TextStyle,
  Theme,
  Serialize,
} from "../lib";
import { check, items, report } from "./testHelpers";

const rows = [
  { k: "a", v: 10, depth: 0 },
  { k: "b", v: 30, depth: 1 },
  { k: "c", v: 20, depth: 4 },
];

/** Each text item's text and font. */
const fonts = (dl: unknown) =>
  items(dl)
    .filter((i) => i.kind === "text")
    .map((i: any) => ({
      text: i.text,
      size: i.fontSize,
      family: i.fontFamily,
      weight: i.fontWeight,
      style: i.fontStyle,
    }));

const throws = (f: () => unknown, pattern: RegExp): boolean => {
  try {
    f();
    return false;
  } catch (e) {
    return pattern.test(String((e as Error).message));
  }
};

const rejects = async (
  f: () => Promise<unknown>,
  pattern: RegExp
): Promise<boolean> => {
  try {
    await f();
    return false;
  } catch (e) {
    return pattern.test(String((e as Error).message));
  }
};

const bars = (scales?: object) =>
  chart(rows, scales ? { scales } : {})
    .flow(spread({ by: "k", dir: "x" }))
    .mark(rect({ h: "v" }).label("v"));

const one = (opts: object, scales?: object) =>
  chart(rows.slice(0, 1), scales ? { scales } : {})
    .flow(spread({ by: "k", dir: "x" }))
    .mark(text({ text: "k", ...opts }))
    .toDisplayList({ w: 200, h: 100, axes: false });

async function main() {
  // With nothing stated, the sizes and families main drew.
  const plain = fonts(await bars().toDisplayList({ w: 200, h: 100 }));
  const tick = plain.find((f) => f.text === "a")!;
  const dataLabel = plain.find((f) => f.text === "30")!;
  check(
    "a tick label is the caption style: 10 px, system-ui",
    tick.size === 10 && tick.family === "system-ui, sans-serif",
    tick
  );
  check(
    "a data label is the dataLabel style: 11 px, source-sans-pro",
    dataLabel.size === 11 &&
      dataLabel.family === "source-sans-pro, sans-serif" &&
      dataLabel.weight === undefined,
    dataLabel
  );
  const body = fonts(await one({}))[0];
  check(
    "a bare text mark is the body style: 12 px, system-ui",
    body.size === 12 && body.family === "system-ui, sans-serif",
    body
  );

  // A literal font, filled in from the body style.
  const literal = fonts(
    await one({ font: { size: 14, weight: 600, style: "italic" } })
  )[0];
  check(
    "a literal font states its own fields and takes the family from body",
    literal.size === 14 &&
      literal.weight === 600 &&
      literal.style === "italic" &&
      literal.family === "system-ui, sans-serif",
    literal
  );

  // A text style.
  const title = fonts(await one({ font: TextStyle("title") }))[0];
  check(
    "TextStyle('title') is 18 px at weight 600 in the default theme",
    title.size === 18 && title.weight === 600,
    title
  );

  // A field through Font.modular: the ratio, and its floor.
  const nested = fonts(
    await chart(rows, {
      scales: { depth: { font: Font.modular({ size: 20, ratio: 0.8, min: 10 }) } },
    })
      .flow(spread({ by: "k", dir: "x" }))
      .mark(text({ text: "k", font: "depth" }))
      .toDisplayList({ w: 300, h: 100, axes: false })
  );
  const size = (t: string) => nested.find((f) => f.text === t)?.size;
  check(
    "Font.modular: depth 0 at size, depth 1 at size times ratio",
    size("a") === 20 && Math.abs(size("b")! - 16) < 1e-9,
    nested
  );
  check(
    "Font.modular: a depth past the floor is drawn at min",
    size("c") === 10,
    nested
  );
  check(
    "a field's font takes the family its range leaves out from body",
    nested.every((f) => f.family === "system-ui, sans-serif"),
    nested
  );

  // Font.styles with only a base: every style rescales, the axes too.
  const large = fonts(
    await bars({
      textStyle: { font: Font.styles({ base: { size: 15 } }) },
    }).toDisplayList({ w: 200, h: 100 })
  );
  const largeTick = large.find((f) => f.text === "a")!;
  const largeLabel = large.find((f) => f.text === "30")!;
  check(
    "a base of 15 draws tick labels at 15 · 10/12 = 12.5",
    largeTick.size === 12.5 && largeTick.family === "system-ui, sans-serif",
    largeTick
  );
  check(
    "and data labels at 15 · 11/12, in their own family",
    Math.abs(largeLabel.size - 13.75) < 1e-9 &&
      largeLabel.family === "source-sans-pro, sans-serif",
    largeLabel
  );
  const largeBody = fonts(
    await one({}, { textStyle: { font: Font.styles({ base: { size: 15 } }) } })
  )[0];
  check("and a text mark at 15", largeBody.size === 15, largeBody);

  // A family given once applies to every style that states none.
  const serif = fonts(
    await bars({
      textStyle: { font: Font.styles({ base: { family: "Georgia, serif" } }) },
    }).toDisplayList({ w: 200, h: 100 })
  );
  check(
    "a base family restyles the tick labels and keeps their size",
    serif.find((f) => f.text === "a")?.family === "Georgia, serif" &&
      serif.find((f) => f.text === "a")?.size === 10,
    serif
  );

  // A nested definition states one style; the rest come from around it.
  const outer = Font.styles({ base: { size: 20 } });
  const inner = Font.styles({ title: { size: em(2) } });
  const panels = fonts(
    await layer({ scales: { textStyle: { font: outer } } }, [
      chart(rows.slice(0, 1), { scales: { textStyle: { font: inner } } })
        .flow(spread({ by: "k", dir: "x" }))
        .mark(text({ text: "inner", font: TextStyle("title") })),
      chart(rows.slice(0, 1))
        .flow(spread({ by: "k", dir: "x" }))
        .mark(text({ text: "outer", font: TextStyle("title") })),
    ]).toDisplayList({ w: 300, h: 100, axes: false })
  );
  const innerTitle = panels.find((f) => f.text === "inner")!;
  const outerTitle = panels.find((f) => f.text === "outer")!;
  check(
    "a nested Font.styles measures its em from the base around it",
    innerTitle.size === 40 && innerTitle.weight === 600,
    innerTitle
  );
  check(
    "and a chart beside it keeps the outer table",
    outerTitle.size === 30 && outerTitle.weight === 600,
    outerTitle
  );

  // Each removed option is an error with the new spelling.
  for (const [old, key] of [
    ["fontSize", "size"],
    ["fontFamily", "family"],
    ["fontWeight", "weight"],
    ["fontStyle", "style"],
  ] as const) {
    check(
      `text: ${old} is an error naming font.${key}`,
      await rejects(
        () => one({ [old]: old === "fontSize" ? 14 : "x" }),
        new RegExp(`${old} is gone.*font: \\{ ${key}:`)
      )
    );
    check(
      `.label(): ${old} is an error naming font.${key}`,
      throws(
        () => rect({ h: "v" }).label("v", { [old]: 1 } as any),
        new RegExp(`${old} is gone.*font: \\{ ${key}:`)
      )
    );
  }

  // em outside a font scale.
  check(
    "em on a mark's literal font is an error",
    await rejects(() => one({ font: { size: em(2) } }), /em size is measured/)
  );
  check(
    "em as a gap is an error",
    await rejects(
      () =>
        chart(rows)
          .flow(spread({ by: "k", dir: "x", spacing: em(1) as any }))
          .mark(rect({ h: "v" }))
          .toDisplayList({ w: 200, h: 100 }),
      /em length is a font size/
    )
  );
  check(
    "em is a length beside fr",
    JSON.stringify(em(1.5)) === JSON.stringify({ type: "length", em: 1.5 }) &&
      JSON.stringify(fr(1)) === JSON.stringify({ type: "length", fr: 1 })
  );

  // A label's font.
  const bold = fonts(
    await chart(rows)
      .flow(spread({ by: "k", dir: "x" }))
      .mark(rect({ h: "v" }).label("v", { font: { weight: 600 } }))
      .toDisplayList({ w: 200, h: 100 })
  ).find((f) => f.text === "30")!;
  check(
    "a label's literal font is filled in from the dataLabel style",
    bold.weight === 600 &&
      bold.size === 11 &&
      bold.family === "source-sans-pro, sans-serif",
    bold
  );

  // The themes state the same text styles.
  check(
    "Theme.dark states the light theme's text styles",
    JSON.stringify(Theme.dark.textStyle) ===
      JSON.stringify(Theme.light.textStyle)
  );

  // Over the wire.
  const wired = chart(rows, {
    scales: {
      depth: { font: Font.modular({ size: 20, ratio: 0.8, min: 10 }) },
      textStyle: { font: Font.styles({ base: { size: 15 } }) },
    },
  })
    .flow(spread({ by: "k", dir: "x" }))
    .mark(text({ text: "k", font: "depth" }));
  const doc = JSON.parse(JSON.stringify(await wired.toJSON()));
  const rebuilt = fonts(
    await Serialize.buildIR(doc).toDisplayList({ w: 300, h: 100 })
  );
  check(
    "a field's font and a rescaled theme read back from their IR",
    rebuilt.find((f) => f.text === "a")?.size === 20 &&
      rebuilt.some((f) => f.size === 12.5),
    rebuilt
  );

  report();
}

main().catch((e) => {
  console.error(e);
  throw e;
});
