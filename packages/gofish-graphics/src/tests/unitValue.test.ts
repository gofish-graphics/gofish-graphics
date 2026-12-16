/**
 * A hand-written value of a unit (`Tone("muted")`, `USD(1200)`): the unit
 * called with a value, which a channel takes where it takes a field.
 *
 * Run: `tsx src/tests/unitValue.test.ts` (wired as `pnpm test:unit-value`).
 */
import {
  chart,
  spread,
  rect,
  layer,
  Color,
  Domain,
  Unit,
  Trait,
  typed,
} from "../lib";
import { unwrapOpts } from "../serialize/fromJSON";
import { check, items, report } from "./testHelpers";

const Mood = Unit("mood", {
  domain: Domain.discrete(["calm", "loud", "quiet"]),
});
const USD = Unit("USD", { traits: [Trait.summable()] });

const rows = [
  { k: "a", v: 10, mood: "calm" },
  { k: "b", v: 30, mood: "loud" },
];

const thrown = async (f: () => unknown): Promise<string> => {
  try {
    await f();
    return "";
  } catch (e) {
    return String((e as Error).message);
  }
};

async function main() {
  // The call form.
  const muted = Mood("quiet");
  check("a unit is still a unit", muted !== undefined && Mood.name === "mood");
  check(
    "a value of a unit records the unit's type and no column",
    muted.fieldType?.HasUnit?.unit === "mood" && muted.field === undefined
  );
  check(
    "a value the unit does not have is an error",
    (await thrown(() => Mood("shrill"))).includes(
      'Unit("mood")("shrill"): the unit\'s values are "calm", "loud", "quiet"'
    )
  );
  check(
    "a unit of amounts takes a number",
    (await thrown(() => USD("lots" as any))).includes("is a number")
  );

  // Looked up in the scale of its unit, by the same walk as a field's.
  const palette = Color.palette({ calm: "#00f", loud: "#f00", quiet: "#999" });
  const dl = await chart(rows, { scales: { mood: { color: palette } } })
    .flow(spread({ by: "k", dir: "x" }))
    .mark(rect({ h: "v", fill: Mood("quiet") }))
    .toDisplayList({ w: 200, h: 100 });
  const fills = items(dl)
    .filter((i) => i.kind === "rect" && i.datum?.[0]?.k !== undefined)
    .map((i) => i.style?.fill);
  check(
    "a unit value takes its color from the scale for its unit",
    fills.length === 2 && fills.every((f) => f === "#999"),
    fills
  );
  check(
    "a scale of only hand-written values draws no legend",
    !items(dl).some((i) => i.kind === "text" && i.text === "quiet"),
    items(dl).filter((i) => i.kind === "text").map((i) => i.text)
  );

  // A palette list is indexed by the declared levels, not by what is seen.
  const listed = await chart(rows, {
    scales: { mood: { color: Color.palette(["#00f", "#f00", "#999"]) } },
  })
    .flow(spread({ by: "k", dir: "x" }))
    .mark(rect({ h: "v", fill: Mood("quiet") }))
    .toDisplayList({ w: 200, h: 100 });
  const listedFill = items(listed).find(
    (i) => i.kind === "rect" && i.datum?.[0]?.k === "a"
  )?.style?.fill;
  check(
    "a unit value's place in a palette list is its place among the levels",
    listedFill === "#999",
    listedFill
  );

  // A column in the unit and a hand-written value share one scale.
  const shared = await layer({ scales: { mood: { color: palette } } }, [
    chart(typed(rows, { values: { mood: Mood } }))
      .flow(spread({ by: "k", dir: "x" }))
      .mark(rect({ h: "v", fill: "mood" })),
    chart(rows)
      .flow(spread({ by: "k", dir: "x" }))
      .mark(rect({ h: 5, w: 5, fill: Mood("quiet") })),
  ]).toDisplayList({ w: 200, h: 100 });
  const sharedFills = items(shared)
    .filter((i) => i.kind === "rect")
    .map((i) => i.style?.fill);
  check(
    "a column in the unit and a unit value are one scale",
    sharedFills.includes("#00f") &&
      sharedFills.includes("#f00") &&
      sharedFills.includes("#999"),
    sharedFills
  );
  check(
    "whose domain came from data, so it draws a legend",
    items(shared).some((i) => i.kind === "text" && i.text === "calm"),
    items(shared).filter((i) => i.kind === "text").map((i) => i.text)
  );

  // A unit of amounts on a size channel joins the unit's columns.
  const money = [
    { k: "a", pay: 600 },
    { k: "b", pay: 1200 },
  ];
  const bars = await layer([
    chart(typed(money, { values: { pay: USD } }))
      .flow(spread({ by: "k", dir: "x" }))
      .mark(rect({ h: "pay", fill: "#111" })),
    chart(money)
      .flow(spread({ by: "k", dir: "x" }))
      .mark(rect({ h: USD(300), w: 5, fill: "#f00" })),
  ]).toDisplayList({ w: 200, h: 100 });
  const tall = (fill: string) =>
    items(bars)
      .filter((i) => i.kind === "rect" && i.style?.fill === fill)
      .map((i) => i.h!);
  const [top] = tall("#111").sort((a, b) => b - a);
  const [three] = tall("#f00");
  check(
    "USD(300) on a size channel is drawn on the USD columns' scale",
    Math.abs(three / top - 300 / 1200) < 1e-6,
    { top, three }
  );

  // The wire form.
  const ir = JSON.parse(JSON.stringify(Mood("calm")));
  check(
    "a unit value serializes as a unitValue node with the unit's type",
    ir.type === "unitValue" &&
      ir.value === "calm" &&
      ir.unit?.HasUnit?.unit === "mood",
    ir
  );
  const back = unwrapOpts(ir);
  check(
      "and reads back as the same value",
      back.fieldType?.HasUnit?.unit === "mood" && back.datum === "calm",
      back
    );

  // A unit of numbered levels with no color stated meets the theme's
  // gradient: a hand-written value is placed among the unit's numbers.
  const Cyl = Unit("cyl", { domain: Domain.discrete([4, 6, 8]) });
  const cylDl = await chart(rows)
    .flow(spread({ by: "k", dir: "x" }))
    .mark(rect({ h: "v", fill: Cyl(8) }))
    .toDisplayList({ w: 200, h: 100 });
  const cylFills = items(cylDl)
    .filter((i) => i.kind === "rect" && i.datum?.[0]?.k !== undefined)
    .map((i) => i.style?.fill);
  check(
    "a numbered unit value under the theme's gradient keeps a fill",
    cylFills.length === 2 &&
      cylFills.every((f) => typeof f === "string" && f !== "none"),
    cylFills
  );

  report();
}

main().catch((e) => {
  console.error(e);
  throw e;
});
