/**
 * The built-in role units (`Tone`, `TextStyle`) and themes (`Theme.light`,
 * `Theme.dark`): the defaults of marks and guides refer to roles, and a
 * theme spread into a chart's `scales` states their colors there.
 *
 * Run: `tsx src/tests/roles.test.ts` (wired as `pnpm test:roles`).
 */
import {
  chart,
  spread,
  rect,
  text,
  layer,
  Color,
  Tone,
  TextStyle,
  Theme,
  Serialize,
} from "../lib";
import { check, items, report } from "./testHelpers";
import { createGradientScale } from "../ast/colorSchemes";
import themeColorsFixture from "./fixtures/theme-colors.json";

const rows = [
  { k: "a", v: 10, yes: "y" },
  { k: "b", v: 30, yes: "n" },
];

const bars = (scales?: object) =>
  chart(rows, scales ? { scales } : {})
    .flow(spread({ by: "k", dir: "x" }))
    .mark(rect({ h: "v" }));

const fillsOf = (dl: unknown, kind: string) =>
  items(dl)
    .filter((i) => i.kind === kind)
    .map((i) => i.style?.fill);

async function main() {
  check(
    "Tone and TextStyle are units of levels",
    Tone.name === "tone" &&
      TextStyle.name === "textStyle" &&
      TextStyle("title").datum === "title"
  );
  check(
    "a theme is a plain scales record",
    typeof Theme.light === "object" && Theme.dark.tone.color._tag === "palette"
  );

  // With nothing stated, a render draws as main did.
  const plain = await bars().toDisplayList({ w: 200, h: 100 });
  const plainRects = fillsOf(plain, "rect").filter((f) => f !== "gray");
  check(
    "a rect with no fill draws the light accent, main's first color",
    plainRects.includes("#4190c5"),
    plainRects
  );
  const plainText = fillsOf(plain, "text");
  check(
    "axis text draws the light muted tone, gray",
    plainText.length > 0 && plainText.every((f) => f === "gray"),
    plainText
  );

  // A theme spread into the chart's scales.
  const dark = await bars({ ...Theme.dark }).toDisplayList({ w: 200, h: 100 });
  check(
    "under Theme.dark a rect draws the dark accent",
    fillsOf(dark, "rect").includes("#ffac8a"),
    fillsOf(dark, "rect")
  );
  const darkText = fillsOf(dark, "text");
  check(
    "and the axis text the dark muted tone",
    darkText.length > 0 && darkText.every((f) => f === "#8a8a99"),
    darkText
  );
  check(
    "a role is never a legend",
    !items(dark).some((i) => i.kind === "text" && i.text === "accent")
  );

  // A text mark's fill is ink.
  const label = await chart(rows, { scales: { ...Theme.dark } })
    .flow(spread({ by: "k", dir: "x" }))
    .mark(text({ text: "k" }))
    .toDisplayList({ w: 200, h: 100 });
  check(
    "a text mark with no fill draws ink",
    fillsOf(label, "text").includes("#c9c9d3"),
    fillsOf(label, "text")
  );

  // One panel in the dark theme restyles that panel only.
  const nested = await layer([
    bars(),
    bars({ ...Theme.dark }),
  ]).toDisplayList({ w: 200, h: 100 });
  const nestedRects = fillsOf(nested, "rect");
  check(
    "a theme on a nested chart restyles that chart only",
    nestedRects.includes("#4190c5") && nestedRects.includes("#ffac8a"),
    nestedRects
  );

  // A palette entry that is a role takes the role's color in its scope.
  const highlight = (theme: object) =>
    chart(rows, {
      scales: {
        ...theme,
        yes: {
          color: Color.palette({ y: Tone("accent"), n: Tone("muted") }),
        },
      },
    })
      .flow(spread({ by: "k", dir: "x" }))
      .mark(rect({ h: "v", fill: "yes" }))
      .toDisplayList({ w: 200, h: 100 });
  const hl = fillsOf(await highlight(Theme.light), "rect");
  check(
    "a palette of roles draws the light theme's colors",
    hl.includes("#4190c5") && hl.includes("gray"),
    hl
  );
  const hd = fillsOf(await highlight(Theme.dark), "rect");
  check(
    "and the dark theme's under Theme.dark",
    hd.includes("#ffac8a") && hd.includes("#8a8a99"),
    hd
  );

  // The same chart over the wire, as Python sends it.
  const wired = chart(rows, {
    scales: {
      ...Theme.dark,
      yes: { color: Color.palette({ y: Tone("accent"), n: Tone("muted") }) },
    },
  })
    .flow(spread({ by: "k", dir: "x" }))
    .mark(rect({ h: "v", fill: "yes" }));
  const doc = JSON.parse(JSON.stringify(await wired.toJSON()));
  const rebuilt = fillsOf(
    await Serialize.buildIR(doc).toDisplayList({ w: 200, h: 100 }),
    "rect"
  );
  check(
    "a palette of roles reads back from its IR",
    rebuilt.includes("#ffac8a") && rebuilt.includes("#8a8a99"),
    rebuilt
  );

  // A user's own tones.
  const own = await bars({
    tone: { color: Color.palette({ accent: "#0a0" }) },
  }).toDisplayList({ w: 200, h: 100 });
  check(
    "a tone record states only the roles it names",
    fillsOf(own, "rect").includes("#0a0"),
    fillsOf(own, "rect")
  );

  // A chart whose marks all have fills still takes a theme.
  const painted = await chart(rows, { scales: { ...Theme.dark } })
    .flow(spread({ by: "k", dir: "x" }))
    .mark(rect({ h: "v", fill: "#123" }))
    .toDisplayList({ w: 200, h: 100 });
  check("a theme on a chart with no role-filled mark is read", !!painted);

  // The themes state the default palette: one path for a field's colors.
  const MAIN = ["#4190c5", "#f2cf57", "#a181c8", "#ff9666", "#43b780"];
  const five = MAIN.map((_, i) => ({ k: `k${i}`, v: i + 1 }));
  const byK = (scales?: object) =>
    chart(five, scales ? { scales } : {})
      .flow(spread({ by: "k", dir: "x" }))
      .mark(rect({ h: "v", fill: "k" }))
      .toDisplayList({ w: 200, h: 100, axes: false, legend: false });
  check(
    "both themes state main's categorical colors as `discrete`",
    [Theme.light, Theme.dark].every(
      (t) =>
        t.discrete.color._tag === "palette" &&
        JSON.stringify(t.discrete.color.values).startsWith(
          JSON.stringify(MAIN).slice(0, -1)
        )
    )
  );
  for (const [what, scales] of [
    ["nothing stated", undefined],
    ["Theme.dark", { ...Theme.dark }],
  ] as const) {
    const f = fillsOf(await byK(scales), "rect");
    check(
      `a field of categories with ${what} draws main's colors in order`,
      JSON.stringify(f) === JSON.stringify(MAIN),
      f
    );
  }
  const swapped = fillsOf(
    await byK({
      ...Theme.dark,
      discrete: { color: Color.palette(["red", "blue"]) },
    }),
    "rect"
  );
  check(
    "a discrete palette stated after the theme replaces it",
    swapped[0] === "red" && swapped[1] === "blue",
    swapped
  );
  // A field of numbers with nothing stated draws the theme's gradient, over
  // the field's one domain, which its bars' heights start at 0.
  const numberFills = async (scales?: object) =>
    fillsOf(
      await chart(five, scales ? { scales } : {})
        .flow(spread({ by: "k", dir: "x" }))
        .mark(rect({ h: "v", fill: "v" }))
        .toDisplayList({ w: 200, h: 100, axes: false, legend: false }),
      "rect"
    );
  const expected = (stops: string | string[]) =>
    five.map((d) =>
      createGradientScale({ _tag: "gradient", stops }, [0, 5])(d.v)
    );
  const lightNumbers = await numberFills();
  check(
    "a field of numbers with nothing stated draws the light theme's blues from 0",
    JSON.stringify(lightNumbers) === JSON.stringify(expected("blues")),
    { got: lightNumbers, want: expected("blues") }
  );
  const darkNumbers = await numberFills({ ...Theme.dark });
  const darkStops = Theme.dark.continuous.color.stops;
  check(
    "under Theme.dark it draws the dark theme's gradient, dark to light",
    JSON.stringify(darkNumbers) === JSON.stringify(expected(darkStops)) &&
      darkNumbers[4] === "#f7fbff",
    { got: darkNumbers, want: expected(darkStops) }
  );

  // The colors of both themes, which Python's test_families.py compares
  // with the same fixture, so the two themes cannot drift apart.
  const colorsOf = ({ discrete, continuous, tone }: typeof Theme.light) => ({
    discrete,
    continuous,
    tone,
  });
  const themeColors = {
    light: colorsOf(Theme.light),
    dark: colorsOf(Theme.dark),
  };
  check(
    "the themes' colors are the ones the shared fixture states",
    JSON.stringify(themeColors) === JSON.stringify(themeColorsFixture),
    { got: themeColors, want: themeColorsFixture }
  );

  report();
}

main().catch((e) => {
  console.error(e);
  throw e;
});
