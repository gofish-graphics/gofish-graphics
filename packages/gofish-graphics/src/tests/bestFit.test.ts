/**
 * bestFit, `by`, cost, wrap and loose gaps (choice/), on whole renders.
 *
 * What is best is settled in two ways: the choice solver, from a description
 * of the layout, and, where there is none, by laying out every straightline
 * spec. The second is the meaning of a cost. So small specs are rendered both
 * ways here, and must cost the same.
 */
import {
  atLeast,
  Baseline,
  bestFit,
  chart,
  circle,
  Coord,
  datum,
  Cost,
  derive,
  domain,
  ellipse,
  firstFit,
  fr,
  image,
  layer,
  line,
  percent,
  rect,
  ribbon,
  scatter,
  Serialize,
  Slack,
  Spacing,
  spread,
  stack,
  text,
} from "../lib";
import { compareCharges } from "../ast/choice/cost";
import { finishedCharge } from "../ast/choice/finishedCost";
import { runLayout } from "../ast/gofish";
import { ScopeRegistry } from "../ast/solver/scopes";
import { TERMINALS } from "../ast/marks/terminals";
import { check, items, report, seeded, type Item } from "./testHelpers";

const near = (a: number, b: number, by = 0.01) => Math.abs(a - b) <= by;

/** What a render of `spec` costs, when the choice solver settles it or when
 *  every straightline spec is laid out. */
const costOf = async (spec: any, w?: number, h?: number, solver = true) => {
  // A render is laid out by its terminal, so one that gives the cost stands in
  // for one of them.
  const terminal = TERMINALS.find((t) => t.name === "toDisplayList")!;
  const { invoke } = terminal;
  terminal.invoke = async (n, _args, options) => {
    const result = await runLayout(options as any, n, { solver });
    const line = result.child.tryGetRenderSession()!.straightline!;
    return finishedCharge(result, line, "");
  };
  try {
    return await spec.toDisplayList({ w, h });
  } finally {
    terminal.invoke = invoke;
  }
};

/** How many layouts `run` makes: each has its scales fit once. */
const layoutsOf = async (run: () => Promise<unknown>): Promise<number> => {
  const { fitGlyphs } = ScopeRegistry.prototype;
  let layouts = 0;
  ScopeRegistry.prototype.fitGlyphs = function (...args) {
    layouts++;
    return fitGlyphs.apply(this, args);
  };
  try {
    await run();
  } finally {
    ScopeRegistry.prototype.fitGlyphs = fitGlyphs;
  }
  return layouts;
};

/** What `spec` draws in a size. */
const draw = async (spec: any, w?: number, h?: number): Promise<Item[]> =>
  items(await spec.toDisplayList({ w, h }));
const rects = (drawn: Item[]) => drawn.filter((d) => d.kind === "rect");
const texts = (drawn: Item[]) => drawn.filter((d) => d.kind === "text");
const said = (drawn: Item[]) => texts(drawn).map((d) => String(d.text));

const errorOf = async (run: () => unknown): Promise<string> => {
  try {
    await run();
    return "";
  } catch (e) {
    return (e as Error).message;
  }
};
const quietly = async <T>(run: () => Promise<T>) => {
  const { warn } = console;
  const warned: string[] = [];
  console.warn = (m: unknown) => void warned.push(String(m));
  try {
    return { value: await run(), warned };
  } finally {
    console.warn = warn;
  }
};

const fish = [
  { species: "Bluegill", count: 46 },
  { species: "Largemouth bass", count: 31 },
  { species: "Channel catfish", count: 24 },
  { species: "Yellow perch", count: 38 },
  { species: "Rainbow trout", count: 17 },
  { species: "Northern pike", count: 9 },
];

const bars = (placement: unknown, data: any[] = fish, options = {}) =>
  chart(data, { axes: false, ...options })
    .flow(spread({ by: "species", dir: "y", spacing: 6 }))
    .mark(rect({ w: "count" }).label("species", { placement } as any));

/** Whether each bar's label is in it, from the top. */
const inBars = (drawn: Item[]): string =>
  texts(drawn)
    .map((t, i) => (t.x! < rects(drawn)[i].w! ? "in" : "out"))
    .join(" ");

console.log("\n# one call is one decision");
{
  const both = ["inset-left", "outset-right"];
  const one = await draw(bars(bestFit(both)), 260, 156);
  check(
    "bestFit in the spec: one for the chart",
    inBars(one) === "out out out out out out",
    inBars(one)
  );
  const by = await draw(bars(bestFit(both, { by: "species" })), 260, 156);
  check(
    "by: one for each species",
    inBars(by) === "in in in in out out",
    inBars(by)
  );
  const per = await draw(
    bars(() => bestFit(both)),
    260,
    156
  );
  check(
    "a function of the row: one for each bar",
    inBars(per) === "in in in in out out",
    inBars(per)
  );
  // The function may give each bar a list of its own.
  const lists = await draw(
    bars((d: any) =>
      (Array.isArray(d) ? d[0] : d).species === "Bluegill"
        ? bestFit(["outset-right"])
        : bestFit(both)
    ),
    320,
    156
  );
  check(
    "each bar with its own list",
    inBars(lists).startsWith("out in"),
    inBars(lists)
  );
  // A function in an alternative: one decision, with a value for each row.
  const inside = await draw(
    bars(
      bestFit([
        () => "inset-left",
        (d: any) =>
          (Array.isArray(d) ? d[0] : d).count > 30
            ? "inset-left"
            : "outset-right",
      ])
    ),
    260,
    156
  );
  check(
    "functions in the alternatives: one for the chart, with data in it",
    inBars(inside) === "in in out in out out",
    inBars(inside)
  );
  // The same key is one decision, whichever marks have it.
  const twice = [
    { id: "a", species: "Bluegill", count: 50 },
    { id: "b", species: "Bluegill", count: 4 },
    { id: "c", species: "Perch", count: 40 },
  ];
  const keyed = (placement: unknown) =>
    chart(twice, { axes: false })
      .flow(spread({ by: "id", dir: "y", spacing: 6 }))
      .mark(rect({ w: "count" }).label("species", { placement } as any));
  const shared = await draw(keyed(bestFit(both, { by: "species" })), 300, 90);
  check(
    "by: marks with one key share an answer",
    inBars(shared) === "out out in",
    inBars(shared)
  );
  const alone = await draw(
    keyed(() => bestFit(both)),
    300,
    90
  );
  check(
    "a function of the row: they do not",
    inBars(alone) === "in out in",
    inBars(alone)
  );
}

{
  // Rows with no value for the key are a group of their own.
  const some = [
    { species: "a", lake: "A", count: 40 },
    { species: "b", lake: null, count: 80 },
  ];
  const drawn = await draw(
    bars(bestFit(["inset-left", "outset-right"], { by: "lake" }), some),
    100,
    60
  );
  check("by: a row with no value there", inBars(drawn) === "in in", drawn);
}

console.log("\n# the same in a mark position");
{
  // A choice for the whole chart is one decision, and each of its texts still
  // breaks where that is best for it.
  const names = ["Bluegill x y", "Yellow perch x y"].map((s) => ({ s }));
  const drawn = await draw(
    chart(names, { axes: false })
      .flow(spread({ by: "s", dir: "y" }))
      .mark(
        bestFit([
          text({ text: "s", wrap: { w: 90 } } as any),
          rect({ w: 300, h: 9 }),
        ])
      ),
    200,
    200
  );
  check(
    "each text of it breaks by itself",
    said(drawn).join("|") === "Bluegill x y|Yellow perch|x y",
    said(drawn)
  );
  // A wide bar for the tall fish does not fit beside the others.
  const drawnAs = async (mark: any) =>
    rects(
      await draw(
        chart(fish.slice(0, 3), { axes: false })
          .flow(spread({ by: "species", dir: "x", spacing: 0 }))
          .mark(mark),
        100,
        60
      )
    )
      .map((r) => r.style.fill)
      .join();
  const bar = (w: number, fill: string, d?: any) =>
    rect({ w, h: d ? datum(d[0].count) : "count", fill });
  check(
    "one for the chart",
    (await drawnAs(bestFit([bar(40, "red"), bar(20, "blue")]))) ===
      "blue,blue,blue"
  );
  check(
    "by: one for each species",
    (await drawnAs(
      bestFit([bar(40, "red"), bar(20, "blue")], { by: "species" })
    )) === "red,red,blue"
  );
  check(
    "a function of the rows: one for each bar",
    (await drawnAs((d: any) =>
      bestFit([bar(40, "red", d), bar(20, "blue", d)])
    )) === "red,red,blue"
  );
}

console.log("\n# a list of values and what to make of each");
{
  const block = (w: number) => rect({ w, h: 10 });
  const widthOf = async (choice: any, w: number) =>
    rects(await draw(layer([choice]), w, 20))[0].w;
  check(
    "bestFit(values, make)",
    near((await widthOf(bestFit([90, 60, 30], block), 70))!, 60)
  );
  check(
    "firstFit(values, make)",
    near((await widthOf(firstFit([90, 60, 30], block), 70))!, 60)
  );
}

console.log("\n# axis labels that wrap, as on the page");
const under = (options = {}) =>
  chart(fish, {
    axes: {
      y: false,
      x: { label: bestFit([{ wrap: true }, { angle: -45 }, { angle: -90 }]) },
    },
    ...options,
  } as any)
    .flow(spread({ by: "species", dir: "x" }))
    .mark(rect({ h: "count" }));
const labels = async (spec: any, w: number, h: number) =>
  texts(await draw(spec, w, h)).filter((t) => t.text !== "species");
{
  const wide = await labels(under(), 690, 190);
  check("690: one row", wide.length === 6 && !wide.some((t) => t.rotate));
  const mid = await labels(under(), 460, 190);
  check("460: two rows", mid.length === 11 && !mid.some((t) => t.rotate));
  const thin = await labels(under(), 270, 190);
  check(
    "270: slanted",
    thin.length === 6 && thin.every((t) => near(Math.abs(t.rotate ?? 0), 45)),
    thin
  );
  const minimize = [
    Cost.overflow(),
    Cost.overlap(),
    Cost.rows(),
    Cost.shrink(),
  ];
  const rowsFirst = await labels(under({ minimize }), 460, 190);
  check(
    "460 with rows first: slanted",
    rowsFirst.length === 6 && rowsFirst.every((t) => t.rotate)
  );
}

{
  // A long word may take room its neighbors do not need, so labels that keep
  // their distance fit for a bestFit where they do for a firstFit.
  const options = [{ wrap: true }, { angle: -45 }, { angle: -90 }];
  const drawnAs = async (pick: any, w: number, first: object) => {
    const [, ...rest] = options;
    const spec = under({
      axes: { y: false, x: { label: pick([first, ...rest]) } },
    });
    const drawn = await labels(spec, w, 190);
    return drawn.map((t) => `${t.text} ${t.x},${t.y},${t.rotate}`).join("|");
  };
  for (const first of [{ wrap: true }, { wrap: true, spacing: 0 }]) {
    const differ: number[] = [];
    let [wraps, slants] = [0, 0];
    for (let w = 260; w <= 700; w += 10) {
      const [a, b] = [
        await drawnAs(firstFit, w, first),
        await drawnAs(bestFit, w, first),
      ];
      if (a !== b) differ.push(w);
      if (a.includes("-45")) slants++;
      else wraps++;
    }
    check(
      `${JSON.stringify(first)}: firstFit and bestFit agree from 260 to 700`,
      differ.length === 0 && wraps > 5 && slants > 5,
      { differ, wraps, slants }
    );
  }
  // Uneven bands and labels on y, where the room is of a label's height.
  const heights: number[] = [];
  for (let h = 40; h <= 200; h += 8) {
    const beside = (pick: any) =>
      chart(fish, {
        axes: {
          x: false,
          y: { label: pick([{ wrap: { w: 62 } }, { angle: 0 }]) },
        },
      } as any)
        .flow(spread({ by: "species", dir: "y" }))
        .mark(rect({ w: "count" }));
    const [a, b] = [
      await labels(beside(firstFit), 200, h),
      await labels(beside(bestFit), 200, h),
    ];
    // A bestFit takes the longer bars, which are the wrapped ones, wherever
    // they fit, and so does a firstFit, which has them first.
    if (a.length !== b.length) heights.push(h);
  }
  check("labels on y as well", heights.length === 0, heights);
}

console.log("\n# past the room, or over each other");
{
  // Six panels in a row: as wide as their labels need, which is past the
  // room, or as wide as the room gives, where the labels cover each other.
  const panel = (i: number, options: object) =>
    chart(
      fish.slice(0, 3).map((d) => ({ ...d, count: d.count + i })),
      options
    )
      .flow(spread({ by: "species", dir: "x", spacing: 4 }))
      .mark(rect({ h: "count" }));
  const panels = (options: object) =>
    spread(
      { dir: "x", spacing: 16 },
      Array.from({ length: 6 }, (_, i) => panel(i, options))
    );
  const picked = async (minimize?: Cost.Cost) => {
    const { value } = await quietly(() =>
      draw(
        layer({ minimize } as any, [
          bestFit([panels({ w: 260, axes: true }), panels({ axes: true })]),
        ]),
        600,
        120
      )
    );
    const right = Math.max(...rects(value).map((r) => r.x! + r.w!));
    return right > 600 ? "past" : "over";
  };
  check(
    "overflow first: the labels cover each other",
    (await picked([Cost.overflow(), Cost.overlap()])) === "over"
  );
  check(
    "overlap first: the panels run past the room",
    (await picked([Cost.overlap(), Cost.overflow()])) === "past"
  );
  check("the default has overflow first", (await picked()) === "over");
}

console.log("\n# the solver costs what laying out every spec costs");
{
  const random = seeded(5);
  const upTo = (n: number) => Math.floor(random() * n);
  const some = <T>(xs: readonly T[]): T => xs[upTo(xs.length)];
  const word = () => "abcdefghijkl".slice(0, 1 + upTo(9));
  const phrase = (n: number) => Array.from({ length: n }, word).join(" ");
  const data = (n: number) =>
    Array.from({ length: n }, (_, i) => ({
      species: `${i}${phrase(1 + upTo(2))}`,
      count: 5 + upTo(60),
    }));
  const costs = [
    undefined,
    [Cost.overflow(), Cost.overlap(), Cost.rows(), Cost.shrink()],
    [Cost.overflow(), Cost.height()],
    [Cost.overflow(), Cost.depth(), Cost.height()],
    [Cost.overflow(), Cost.badness({ ideal: 6 })],
    // A term with no promises.
    [Cost.overflow(), { row: ({ end }: any) => (end - 60) ** 2 }],
  ];
  const wordsOf = (n: number, options: any) =>
    spread(
      { dir: "x", spacing: 4, wrap: true, ...options },
      Array.from({ length: n }, () => text({ text: word() }))
    );
  /** A row of words, with a wrapped block of words among them. */
  const nested = () =>
    spread({ dir: "x", spacing: 5, wrap: true }, [
      text({ text: word() }),
      wordsOf(3, {}),
      text({ text: word() }),
      text({ text: word() }),
    ]);
  const stacked = (choices: number) =>
    spread(
      { dir: "y", spacing: 3, alignment: "start" },
      Array.from({ length: choices }, () =>
        bestFit([
          text({ text: phrase(3) }),
          spread({ dir: "y", spacing: 0, alignment: "start" }, [
            text({ text: phrase(2) }),
            text({ text: word() }),
          ]),
          text({ text: word() }),
        ])
      )
    );
  // Parts of a layout with several scales, each in a box of some pixels.
  const type = (options: object) =>
    text({ text: phrase(2), font: { size: fr(1) }, wrap: true, ...options });
  const cells = (n: number) =>
    spread(
      { dir: "x", spacing: 2, wrap: true },
      Array.from({ length: n }, () => rect({ w: fr(1), aspectRatio: 1 }))
    );
  const size = () => ({ w: 40 + upTo(120), h: 20 + upTo(60) });
  const own = { minimize: [Cost.overflow(), Cost.shrink(), Cost.rows()] };
  const small = () =>
    chart(data(3), { axes: false, scales: "independent", ...size() })
      .flow(spread({ by: "species", dir: "x", spacing: 2 }))
      .mark(rect({ h: "count" }));
  /** A choice of `count` layouts of the parts `make` gives, each other ones. */
  const choiceOf = (count: number, make: () => any[]) =>
    bestFit(
      Array.from({ length: count }, (_, i) =>
        spread(
          { dir: i % 2 ? "x" : "y", spacing: 4, alignment: "start" },
          make()
        )
      )
    );
  const kinds: Record<string, () => { spec: any; w?: number; h?: number }> = {
    "bar labels, each with its own choice": () => ({
      spec: bars(() => bestFit(["inset-left", "outset-right"]), data(5)),
      w: 60 + upTo(300),
      h: 130,
    }),
    "column labels, each with its own choice": () => ({
      spec: chart(data(5), { axes: false })
        .flow(spread({ by: "species", dir: "x", spacing: 6 }))
        .mark(
          rect({ h: "count" }).label("count", {
            placement: () => bestFit(["inset-top", "outset-top-center"]),
          } as any)
        ),
      w: 200,
      h: 30 + upTo(150),
    }),
    "labels on an x axis": () => ({
      spec: chart(data(4), {
        axes: { y: false, x: { label: { wrap: true, spacing: upTo(12) } } },
      } as any)
        .flow(spread({ by: "species", dir: "x" }))
        .mark(rect({ h: "count" }).label("count")),
      w: 120 + upTo(260),
      h: 120,
    }),
    "labels on a y axis": () => ({
      spec: chart(data(4), {
        axes: { x: false, y: { label: { wrap: true } } },
      } as any)
        .flow(spread({ by: "species", dir: "y" }))
        .mark(rect({ w: "count" })),
      w: 160,
      h: 50 + upTo(120),
    }),
    "cells of fr": () => ({
      spec: spread(
        { dir: "x", spacing: some([0, 2]), wrap: true },
        Array.from({ length: 5 + upTo(2) }, () =>
          rect({ w: fr(1), aspectRatio: 1 })
        )
      ),
      w: 40 + upTo(200),
      h: 40 + upTo(200),
    }),
    "type as large as fits": () => ({
      spec: text({
        text: phrase(5),
        w: 60 + upTo(200),
        h: 40 + upTo(100),
        font: { size: fr(1) },
        wrap: true,
      } as any),
    }),
    "words in rows": () => ({
      spec: layer({ w: 60 + upTo(160), minimize: some(costs) } as any, [
        wordsOf(6, some([{}, { slack: Slack.even(), spacing: atLeast(3) }])),
      ]),
    }),
    "rows in rows": () => ({
      spec: layer({ w: 60 + upTo(160), minimize: some(costs) } as any, [
        nested(),
      ]),
    }),
    "blocks under each other": () => ({
      spec: layer({ w: 40 + upTo(160), minimize: some(costs) } as any, [
        stacked(3),
      ]),
    }),
    "a row whose texts wrap": () => ({
      spec: spread({ dir: "x", spacing: 8, w: 120 + upTo(200) }, [
        text({ text: phrase(3), w: fr(1), wrap: true } as any),
        text({ text: phrase(4), w: fr(2), wrap: true } as any),
      ]),
    }),
    "type and cells, each in a box": () => ({
      spec: layer([
        choiceOf(3, () => [type(size()), layer(size(), [cells(2)])]),
      ]),
      w: 260,
      h: 130,
    }),
    "type and cells, each settled by itself": () => ({
      spec: layer([
        choiceOf(5, () => [
          layer({ ...size(), ...own }, [type({ w: fr(1), h: fr(1) })]),
          layer({ ...size(), ...own }, [cells(3)]),
        ]),
      ]),
      w: 260,
      h: 130,
    }),
    "charts and rows of words, settled by themselves": () => ({
      spec: layer([
        choiceOf(5, () => [
          small(),
          layer({ minimize: [Cost.overflow(), Cost.rows()] }, [wordsOf(3, {})]),
          spread({ dir: "y", spacing: 1 }, [text({ text: word() }), small()]),
        ]),
      ]),
      w: 260,
      h: 130,
    }),
    "boxes with scales over a wrap that finds one": () => ({
      spec: layer({ w: 260, h: 160 }, [
        spread({ dir: "y", spacing: 4, alignment: "start" }, [
          choiceOf(3, () => [
            layer({ ...size(), ...own }, [type({ w: fr(1), h: fr(1) })]),
            small(),
          ]),
          cells(4),
        ]),
      ]),
    }),
    "labels on an axis of bars with scales in them": () => ({
      spec: chart(data(4), {
        axes: { y: false, x: { label: { wrap: true, spacing: upTo(12) } } },
      } as any)
        .flow(spread({ by: "species", dir: "x" }))
        .mark(
          layer({ h: "count" }, [
            some([
              spread({ dir: "y", spacing: 0 }, [
                rect({ h: fr(1) }),
                rect({ h: fr(1) }),
              ]),
              chart([{ v: 3 }], { axes: false, scales: "independent" }).mark(
                rect({ w: 10, h: "v" })
              ),
            ]),
          ])
        ),
      w: 120 + upTo(260),
      h: 120,
    }),
  };
  for (const [name, make] of Object.entries(kinds)) {
    const wrong: unknown[] = [];
    for (let i = 0; i < 12; i++) {
      const { spec, w, h } = make();
      const { value } = await quietly(async () => [
        await costOf(spec, w, h),
        await costOf(spec, w, h, false),
      ]);
      if (compareCharges(value[0], value[1]) !== 0)
        wrong.push({ w, h, solved: value[0], listed: value[1] });
    }
    check(name, wrong.length === 0, wrong);
  }
  // The solver settles these, or the comparison above says nothing of it.
  const { spec, w, h } =
    kinds["boxes with scales over a wrap that finds one"]();
  const [solved, listed] = [
    await layoutsOf(() => costOf(spec, w, h)),
    await layoutsOf(() => costOf(spec, w, h, false)),
  ];
  check("several scales take few layouts", solved < listed / 2, {
    solved,
    listed,
  });
}

console.log("\n# how many layouts the solver needs");
{
  let calls = 0;
  const many = Array.from({ length: 30 }, (_, i) => ({
    species: `Species number ${i}`,
    count: 3 + ((i * 37) % 50),
  }));
  const spec = chart(many, { axes: false })
    .flow(
      derive((rows: any[]) => {
        calls++;
        return rows;
      }),
      spread({ by: "species", dir: "y", spacing: 2 })
    )
    .mark(
      rect({ w: "count" }).label("species", {
        placement: () => bestFit(["inset-left", "outset-right"]),
      } as any)
    );
  const { value, warned } = await quietly(() => draw(spec, 260, 600));
  check("30 bars take at most 4 layouts", calls <= 4, calls);
  check("and no warning", warned.length === 0, warned);
  check(
    "some labels in, some out",
    inBars(value).includes("in") && inBars(value).includes("out")
  );
}

{
  // Seven parts have 64 ways to break, which are all laid out where there is
  // no description. With more, the best of what was laid out is drawn.
  const pitched = (n: number) =>
    layer({ w: 60 }, [
      spread(
        {
          dir: "x",
          spacing: Spacing.pitch(30, { at: "baseline" }),
          wrap: true,
        },
        Array.from({ length: n }, () => rect({ w: 50, h: 5 }))
      ),
    ]);
  for (const n of [7, 9]) {
    const { value, warned } = await quietly(() => draw(pitched(n)));
    check(
      `${n} parts that are not described: none is past its room`,
      rects(value).every((r) => r.x === 0) &&
        warned.some((m) => m.includes("64")) === n > 7,
      warned
    );
  }
}

console.log("\n# cost");
{
  // Which options are taken is part of the solve, so it has the default cost
  // where they state none.
  const either = await draw(
    chart(
      fish.slice(0, 2),
      firstFit([
        { axes: false, w: 300, minimize: [Cost.overflow()] },
        { axes: false, w: 120 },
      ])
    )
      .flow(spread({ by: "species", dir: "y" }))
      .mark(bestFit([rect({ w: 200, h: 10 }), rect({ w: 100, h: 10 })])),
    150
  );
  check(
    "options with a cost in one alternative only",
    rects(either).every((r) => r.w === 100),
    either
  );
  const wide = () => rect({ w: 80, h: 10, fill: "red" });
  const tall = () => rect({ w: 20, h: 60, fill: "blue" });
  const pick = async (options: any) =>
    rects(await draw(layer(options, [bestFit([wide, tall], (m) => m())])))[0]
      .style.fill;
  check("the default takes the earlier on a tie", (await pick({})) === "red");
  const narrow = { box: ({ root, width }: any) => (root ? width : 0) };
  check("a term of one's own", (await pick({ minimize: [narrow] })) === "blue");
  check(
    "a later term only breaks ties",
    (await pick({ minimize: [Cost.height(), narrow] })) === "red"
  );
  check(
    "a kind without its call",
    (await pick({ minimize: [Cost.height] })) === "red"
  );
  // The inner layer's cost takes the wide one, the outer's the tall one.
  const nested = await draw(
    layer({ minimize: [narrow] } as any, [
      spread({ dir: "x", spacing: 4 }, [
        bestFit([wide(), tall()]),
        layer({ minimize: [Cost.height()] }, [bestFit([tall(), wide()])]),
      ]),
    ])
  );
  check(
    "a layer that states a cost is a solve of its own",
    rects(nested)
      .map((r) => r.style.fill)
      .join() === "blue,red",
    nested
  );
  check(
    "a cost that is not a list",
    (await errorOf(() => pick({ minimize: Cost.rows() }))).includes(
      "list of terms"
    )
  );
  check(
    "a term with nothing in it",
    (await errorOf(() => pick({ minimize: [{}] }))).includes("list of terms")
  );
}

console.log("\n# what a cost charges for");
{
  const minimize = [Cost.overflow(), Cost.shrink(), Cost.rows()];
  /** Which of the alternatives is drawn: each has a dot of its own width. */
  const picked = async (parts: any[], options: object = {}) => {
    const { value } = await quietly(() =>
      draw(
        layer(options, [
          bestFit(
            parts.map((p, i) =>
              layer([p, rect({ w: 1 + i, h: 1, x: 0, y: 0 })])
            )
          ),
        ]),
        400,
        300
      )
    );
    return rects(value).find((r) => r.h === 1)!.w! - 1;
  };
  const cells = (w: number, options: object = {}) =>
    layer({ w, h: 40, ...options }, [
      spread({ dir: "x", spacing: 0 }, [
        rect({ w: fr(1), h: fr(1) }),
        rect({ w: fr(1), h: fr(1) }),
      ]),
    ]);

  // 1. What an inner solve settled counts too.
  check(
    "larger cells in a solve of their own",
    (await picked([cells(100, { minimize }), cells(200, { minimize })])) === 1
  );
  let boxes: any[] = [];
  const see = {
    box: (b: any) => {
      boxes.push(b);
      return 0;
    },
  };
  const seenOf = async (part: any, options: object = {}) => {
    boxes = [];
    await draw(
      layer({ minimize: [see], ...options } as any, [
        bestFit([part, rect({ w: 1, h: 1 })]),
      ]),
      400,
      300
    );
  };
  await seenOf(cells(100, { minimize }));
  check(
    "a term of one's own sees the boxes in it",
    boxes.some((b) => !b.root && b.width === 100 && b.scale === 50),
    boxes
  );

  // 2. Scales are compared by ratio, and not by how many pixels each changes.
  const bar = (w: number) =>
    layer({ w, h: 10 }, [rect({ w: datum(1), h: 10 })]);
  const word = (h: number) =>
    text({ text: "Fish", w: 390, h, font: { size: fr(1) } } as any);
  const both = (w: number, h: number) =>
    spread({ dir: "y", spacing: 0, alignment: "start" }, [bar(w), word(h)]);
  check(
    "type twice as large for a bar 10% shorter",
    (await picked([both(380, 20), both(342, 40)])) === 1
  );
  check(
    "no type 30% larger for a bar half as long",
    (await picked([both(40, 100), both(20, 130)])) === 0
  );

  // 3. How high the room of a text is says nothing of how large the text is.
  const inRoom = (h: number, w: number) =>
    layer({ w, h }, [
      spread({ dir: "y", spacing: 0 }, [
        text({ text: "Fish", w, h: fr(1), font: { size: fr(1) } } as any),
      ]),
    ]);
  check(
    "a high box around smaller type is not better",
    (await picked([inRoom(200, 60), inRoom(80, 90)])) === 1
  );
  check(
    "a high box around larger type is",
    (await picked([inRoom(80, 60), inRoom(80, 90)])) === 1
  );
  // What is in a square cell is as large as the cell, and counts once.
  const square = (n: number, w: number) =>
    layer({ w, h: 100 }, [
      spread(
        { dir: "x", spacing: 0 },
        Array.from({ length: n }, () =>
          layer({ w: fr(1), aspectRatio: 1 }, [
            chart([{ v: 3, k: 2 }], {
              axes: false,
              scales: "independent",
            }).mark(rect({ w: "v", h: "k" })),
          ])
        )
      ),
    ]);
  await seenOf(square(3, 150));
  check(
    "a square cell with bars in it: one scale",
    boxes.filter((b) => b.scale !== undefined).length === 1 &&
      boxes.some((b) => b.scale === 50),
    boxes
  );
  await seenOf(rect({ w: datum(1), h: datum(1) }), { w: 100, h: 100 });
  check(
    "two scales count as two where they come out alike",
    boxes.some((b) => b.scale === 100 * 100),
    boxes
  );
  check(
    "data and an fr alike",
    (await picked([
      bar(100),
      layer({ w: 200, h: 10 }, [
        spread({ dir: "x", spacing: 0 }, [rect({ w: fr(1), h: 10 })]),
      ]),
    ])) === 1
  );
}

console.log("\n# a solve inside another with the same terms");
{
  const random = seeded(23);
  const upTo = (n: number) => Math.floor(random() * n);
  const minimize = [
    Cost.overflow(),
    Cost.overlap(),
    Cost.shrink(),
    Cost.rows(),
  ];
  const word = () => "abcdefghijkl".slice(0, 1 + upTo(9));
  const wrong: unknown[] = [];
  const n = 40;
  for (let i = 0; i < n; i++) {
    const [w, h] = [60 + upTo(140), 40 + upTo(80)];
    const words = Array.from({ length: 3 }, word);
    const inside = [
      () =>
        text({
          text: words.join(" "),
          w: fr(1),
          h: fr(1),
          font: { size: fr(1) },
          wrap: true,
        } as any),
      () =>
        spread(
          { dir: "x", spacing: 2, wrap: true },
          words.map((t) => rect({ w: fr(t.length), aspectRatio: 1 }))
        ),
      () =>
        bestFit([
          spread(
            { dir: "x", spacing: 2 },
            words.map(() => rect({ w: fr(1), aspectRatio: 1 }))
          ),
          spread(
            { dir: "y", spacing: 2 },
            words.map(() => rect({ w: fr(1), aspectRatio: 1 }))
          ),
        ]),
    ];
    const [a, b] = [inside[upTo(3)], inside[upTo(3)]];
    const drawn = async (options: object) =>
      (
        await draw(
          layer({ minimize } as any, [
            bestFit(
              (["x", "y"] as const).map((dir) =>
                spread({ dir, spacing: 6, alignment: "start" }, [
                  layer({ w, h, ...options }, [a()]),
                  layer({ w: h, h: w / 2, ...options }, [b()]),
                ])
              )
            ),
          ]),
          300,
          200
        )
      )
        .map(({ kind, x, y, w, h }) =>
          [kind, ...[x, y, w, h].map((v) => v?.toFixed(3))].join()
        )
        .join(" ");
    const { value } = await quietly(async () => [
      await drawn({ minimize }),
      await drawn({}),
    ]);
    if (value[0] !== value[1]) wrong.push({ i, w, h, words });
  }
  check(`picks what it does without, ${n} times`, wrong.length === 0, wrong);
}

console.log("\n# wrap");
{
  const block = (w: number) => rect({ w, h: 10 });
  const placed = (drawn: Item[]) =>
    rects(drawn)
      .map((r) => `${Math.round(r.x!)},${Math.round(r.y!)}`)
      .join(" ");
  const wrapped = (options: any, ws = [30, 30, 30, 30]) =>
    spread({ dir: "x", spacing: 5, ...options }, ws.map(block));
  check(
    "true: rows as wide as the render",
    placed(await draw(wrapped({ wrap: true }), 70)) === "0,0 35,0 0,10 35,10"
  );
  check(
    "{ w }: the most a row takes",
    placed(await draw(wrapped({ wrap: { w: 100 } }))) === "0,0 35,0 70,0 0,10"
  );
  // 23 square cells of fr, five in a row, drawn as they are counted.
  const cells = (options = {}) =>
    spread(
      { dir: "x", spacing: 0, wrap: true },
      Array.from({ length: 23 }, () =>
        rect({ w: fr(1), aspectRatio: 1, ...options })
      )
    );
  const perRow = (drawn: Item[]) => {
    const rows = new Map<number, number>();
    for (const { y } of rects(drawn))
      rows.set(Math.round(y!), (rows.get(Math.round(y!)) ?? 0) + 1);
    return [...rows].sort(([a], [b]) => a - b).map(([, n]) => n);
  };
  const plain = await draw(cells(), 100, 100);
  check(
    "of rows that cost the same, the first are full",
    [perRow(plain).join() === "5,5,5,5,3", near(rects(plain)[0].w!, 20)].every(
      Boolean
    ),
    perRow(plain)
  );
  {
    const outlined = { stroke: "white", strokeWidth: 2 };
    const { value, warned } = await quietly(() =>
      draw(cells(outlined), 102, 102)
    );
    check(
      "the outline of the cells takes room",
      perRow(value).join() === "5,5,5,5,3" &&
        near(rects(value)[0].w!, 20) &&
        warned.length === 0,
      warned
    );
  }
  {
    const boxed = (options = {}) => layer({ w: 100, h: 100 }, [cells(options)]);
    const { value, warned } = await quietly(() =>
      draw(spread({ dir: "x", spacing: 10 }, [boxed(), boxed()]), 300, 200)
    );
    check(
      "each box with a size finds its own scale",
      perRow(value).join() === "10,10,10,10,6" && warned.length === 0,
      warned
    );
  }
  check(
    "{ cols }: so many in a row",
    placed(await draw(wrapped({ wrap: { cols: 3 } }))) === "0,0 35,0 70,0 0,10"
  );
  check(
    "reverse: the last child first",
    rects(
      await draw(wrapped({ wrap: { cols: 2 }, reverse: true }, [10, 20, 30]))
    )
      .sort((a, b) => a.y! - b.y! || a.x! - b.x!)
      .map((r) => r.w)
      .join() === "30,20,10"
  );
  check(
    "a text: words on more rows",
    said(
      await draw(text({ text: "one two three four", w: 60, wrap: true } as any))
    ).length > 1
  );
  check(
    "each size stays with its child when reversed",
    rects(
      await draw(
        wrapped(
          { wrap: { cols: 3 }, reverse: true, size: [10, 20, 30] },
          [1, 2, 3]
        )
      )
    )
      .map((r) => `${r.w}@${Math.round(r.x!)}`)
      .join() === "3@0,2@35,1@60"
  );
  {
    const beside = [text({ text: "", wrap: true } as any), "one two three"].map(
      (t) => (typeof t === "string" ? text({ text: t, wrap: true } as any) : t)
    );
    check(
      "an empty text is one empty row",
      said(await draw(spread({ dir: "y" }, beside), 40)).length === 4
    );
  }
  {
    // On an axis where its box has no size, a text places itself.
    const at = async (wrap: boolean) =>
      texts(
        await draw(
          layer([
            rect({ x: 0, y: 0, w: 300, h: 100 }),
            text({ text: "Fish", x: 10, cy: 50, w: 60, wrap } as any),
          ])
        )
      )
        .map((t) => `${t.x},${t.y}`)
        .join();
    check(
      "a text of one row is where it is without wrap",
      (await at(true)) === (await at(false)),
      [await at(true), await at(false)]
    );
  }
  {
    const rows = [1, 2, 3, 4].map((n) => ({ s: `s${n}`, n }));
    const inside = await draw(
      layer([
        chart(rows, { axes: false, legend: false })
          .flow(spread({ by: "s", dir: "x" }))
          .mark(rect({ h: "n", fill: "s" })),
        chart(domain("s"), { axes: false })
          .flow(spread({ by: "s", dir: "x", spacing: 1, wrap: { cols: 2 } }))
          .mark(rect({ w: 9, h: 9 })),
      ]),
      200,
      100
    );
    const cells = rects(inside).filter((r) => r.w === 9);
    check(
      "a chart over a domain wraps",
      new Set(cells.map((r) => r.y)).size === 2 && cells.length === 4,
      cells
    );
  }
  check(
    "a baseline is of one row",
    (
      await errorOf(() =>
        draw(wrapped({ wrap: true, baseline: Baseline.at(1, "start") }))
      )
    ).includes("one row")
  );
  check(
    "stack does not wrap",
    (
      await errorOf(() =>
        draw(stack({ dir: "x", wrap: true } as any, [block(3), block(4)]))
      )
    ).includes("does not wrap")
  );
  check(
    "a column does not wrap",
    (
      await errorOf(() => draw(wrapped({ dir: "y", wrap: true }, [3, 4])))
    ).includes('dir: "x"')
  );
  check(
    "a wrap that is not one",
    (await errorOf(() => draw(wrapped({ wrap: { cols: 0 } })))).includes("cols")
  );
  check(
    "a label that wraps has no angle",
    (
      await errorOf(() =>
        draw(
          chart(fish, {
            axes: { x: { label: { wrap: true, angle: -45 } } },
          } as any)
            .flow(spread({ by: "species", dir: "x" }))
            .mark(rect({ h: "count" })),
          300,
          200
        )
      )
    ).includes("wrap")
  );
}

console.log("\n# axis labels are settled by their chart's own minimize");
{
  const three = [
    { s: "Largemouth bass", count: 31 },
    { s: "Channel catfish", count: 24 },
    { s: "Yellow perch", count: 38 },
  ];
  const spec = (minimize?: Cost.Cost) =>
    chart(three, {
      minimize,
      axes: { y: false, x: { title: false, label: { wrap: true } } },
    } as any)
      .flow(spread({ by: "s", dir: "x" }))
      .mark(rect({ h: "count" }));
  const names = "Largemouth bass,Channel catfish,Yellow perch";
  const rowsOnly = said(await draw(spec([Cost.rows()]), 180, 150));
  check("one row for each label", rowsOnly.join() === names, rowsOnly);
  check(
    "two with the default",
    said(await draw(spec(), 180, 150)).length === 6
  );
  const inLayer = said(
    await draw(layer([spec([Cost.rows()])] as any), 180, 150)
  );
  check("in a layer that states none", inLayer.join() === names, inLayer);
}

console.log("\n# a wrap of cells, at any depth");
{
  const one = { w: fr(1), h: fr(1) };
  const square = { w: fr(1), aspectRatio: 1 };
  const cell = () => rect(square);
  const inside = () => layer(square, [cell()]);
  const cells = (n: number, make: () => any) =>
    spread(
      { dir: "x", spacing: 0, wrap: true },
      Array.from({ length: n }, make)
    );
  const parts: Record<string, () => any> = {
    "a rect": cell,
    "a layer": inside,
    "a layer in a layer": () => layer(square, [inside()]),
    "a layer with a text": () => layer(square, [cell(), text({ text: "3" })]),
  };
  const around: Record<string, (x: any) => any> = {
    nothing: (x) => x,
    "a layer": (x) => layer([x]),
    "a layer of fr": (x) => layer(one, [x]),
    "two layers of fr": (x) => layer(one, [layer(one, [x])]),
    "a layer of fr in a layer": (x) => layer([layer(one, [x])]),
    "a column": (x) => spread({ dir: "y", spacing: 0 }, [x]),
    "a box with a size": (x) => layer({ w: 300, h: 180 }, [x]),
  };
  const shape = (drawn: Item[]) =>
    [
      ...new Set(
        rects(drawn).map((r) => `${Math.round(r.w!)}x${Math.round(r.h!)}`)
      ),
      new Set(rects(drawn).map((r) => Math.round(r.y!))).size,
    ].join();
  for (const [part, make] of Object.entries(parts)) {
    const wrong: unknown[] = [];
    for (const [where, put] of Object.entries(around)) {
      // Six are few enough to lay out every way, and 24 are not.
      for (const [n, want] of [
        [6, "90x90,2"],
        [24, "50x50,4"],
      ] as const) {
        const size = n === 6 ? [300, 180] : [300, 200];
        if (n === 24 && where === "a box with a size") continue;
        const { value, warned } = await quietly(() =>
          draw(put(cells(n, make)), size[0], size[1])
        );
        if (shape(value) !== want || warned.length > 0)
          wrong.push({ where, n, got: shape(value), warned });
      }
    }
    check(`cells of ${part} are as wide as high`, wrong.length === 0, wrong);
  }
  const beside = await draw(
    spread({ dir: "y", spacing: 0 }, [rect({ w: 300, h: 20 }), cells(6, cell)]),
    300,
    200
  );
  check(
    "a wider thing in the column does not stretch them",
    shape(beside.filter((r) => r.h !== 20)) === "90x90,2",
    beside
  );
  // A render with no size on an axis gives an fr no room there.
  const pair = (wrap: boolean) =>
    layer(one, [
      spread({ dir: "x", spacing: 0, wrap } as any, [cell(), cell()]),
    ]);
  for (const [w, h] of [[100], [undefined, 100], []] as (
    | number
    | undefined
  )[][])
    check(
      `a render of ${w} by ${h}`,
      rects(await draw(pair(true), w, h)).every((r) => r.w! > 0 && r.h! > 0)
    );
}

console.log("\n# an fr and a data size lay out alike");
{
  type Size = (k: number) => any;
  const units: Record<string, Size> = { fr, data: (k) => datum(k) };
  const parts = (n: number, make: (i: number) => any) =>
    Array.from({ length: n }, (_, i) => make(i));
  const spreadOf = (children: any[], wrap?: any) =>
    spread(
      { dir: "x", spacing: 0, alignment: "middle", wrap } as any,
      children
    );
  const square = (u: Size, k = 1) => rect({ w: u(k), aspectRatio: 1 });
  /** Each box, the first at the top left: a graphic of data sits at the bottom
   *  of a room it does not fill. */
  const boxesOf = (drawn: Item[]) => {
    const all = drawn
      .filter((d) => ["rect", "ellipse", "image"].includes(d.kind))
      .map((d: any) =>
        d.kind === "ellipse"
          ? { x: d.cx - d.rx, y: d.cy - d.ry, w: 2 * d.rx, h: 2 * d.ry }
          : { x: d.x, y: d.y, w: d.w, h: d.h }
      );
    const [left, top] = (["x", "y"] as const).map((k) =>
      Math.min(...all.map((b) => b[k]))
    );
    return all.map((b) =>
      [b.x - left, b.y - top, b.w, b.h].map((v) => Math.round(v * 100) / 100)
    );
  };
  const lay = async (spec: any, w = 300, h = 200) => {
    const { value, warned } = await quietly(() => draw(spec, w, h));
    return { boxes: boxesOf(value), warned };
  };
  /** How many boxes are in each row, and how large the first is. */
  const inShort = (boxes: number[][]) => {
    const rows = new Map<number, number>();
    for (const [, y, , h] of boxes)
      rows.set(y + h / 2, (rows.get(y + h / 2) ?? 0) + 1);
    const [w, h] = boxes[0].slice(2).map(Math.round);
    return `${w}x${h}, ${[...rows.values()].join()}`;
  };

  const layers = (u: Size) =>
    layer({ w: u(1), aspectRatio: 1 }, [
      layer({ w: u(1), aspectRatio: 1 }, [rect({})]),
    ]);
  const mixed = (i: number) => 1 + (i % 3);
  const href =
    "data:image/svg+xml," +
    encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg"></svg>');
  const same: Record<string, [(u: Size) => any, string]> = {
    "a square": [(u) => square(u), "200x200, 1"],
    "a row": [(u) => spreadOf(parts(3, () => square(u))), "100x100, 3"],
    "a row with a weight of 2": [
      (u) => spreadOf(parts(3, () => square(u, 2))),
      "100x100, 3",
    ],
    "a row of mixed weights": [
      (u) => spreadOf(parts(3, (i) => square(u, mixed(i)))),
      "50x50, 3",
    ],
    "a row, given the height": [
      (u) => spreadOf(parts(3, () => rect({ h: u(1), aspectRatio: 0.5 }))),
      "100x200, 3",
    ],
    "a wrap": [
      (u) =>
        spreadOf(
          parts(12, () => square(u)),
          true
        ),
      "67x67, 4,4,4",
    ],
    "a wrap, given the height": [
      (u) =>
        spreadOf(
          parts(12, () => rect({ h: u(1), aspectRatio: 1 })),
          true
        ),
      "67x67, 4,4,4",
    ],
    "a wrap with a weight of 2": [
      (u) =>
        spreadOf(
          parts(12, () => square(u, 2)),
          true
        ),
      "67x67, 4,4,4",
    ],
    "a wrap of mixed weights": [
      (u) =>
        spreadOf(
          parts(12, (i) => square(u, mixed(i))),
          true
        ),
      "25x25, 6,6",
    ],
    "a wrap of layers": [
      (u) =>
        spreadOf(
          parts(12, () => layers(u)),
          true
        ),
      "67x67, 4,4,4",
    ],
    "a wrap of ellipses": [
      (u) =>
        spreadOf(
          parts(12, () => ellipse({ w: u(1), aspectRatio: 1 })),
          true
        ),
      "67x67, 4,4,4",
    ],
    "a wrap of images": [
      (u) =>
        spreadOf(
          parts(12, () => image({ href, w: u(1), aspectRatio: 2 })),
          true
        ),
      "100x50, 3,3,3,3",
    ],
    "a length on each axis, not a square": [
      (u) =>
        spreadOf(
          parts(6, () => rect({ w: u(1), h: u(1) })),
          true
        ),
      "50x200, 6",
    ],
    // What is in a cell has scales of its own.
    "a wrap of layers with charts": [
      (u) =>
        spreadOf(
          parts(12, () =>
            layer({ w: u(1), aspectRatio: 1 }, [
              chart([{ at: 1, v: 3 }], { axes: false, scales: "independent" })
                .flow(spread({ by: "at", dir: "x" }))
                .mark(rect({ w: 10, h: "v" })),
            ])
          ),
          true
        ),
      "10x67, 4,4,4",
    ],
    "a row of layers wider than what is in them": [
      (u) =>
        spreadOf(
          parts(3, () => layer({ w: u(1), h: 60 }, [rect({ w: 10, h: 10 })]))
        ),
      "10x10, 3",
    ],
    "a wrap in columns": [
      (u) =>
        spreadOf(
          parts(12, () => square(u)),
          { cols: 6 }
        ),
      "50x50, 6,6",
    ],
    "a last row that is not full": [
      (u) =>
        spreadOf(
          parts(23, () => square(u)),
          true
        ),
      "50x50, 6,6,6,5",
    ],
    "a last row in columns that is not full": [
      (u) =>
        spreadOf(
          parts(12, () => square(u)),
          { cols: 5 }
        ),
      "60x60, 5,5,2",
    ],
    "a last row of another shape that is not full": [
      (u) =>
        spreadOf(
          parts(23, () => rect({ w: u(1), aspectRatio: 1 / 0.6 })),
          true
        ),
      "60x36, 5,5,5,5,3",
    ],
    "a size on each axis, in columns": [
      (u) =>
        spreadOf(
          parts(23, () => rect({ w: u(1), h: u(0.6) })),
          { cols: 5 }
        ),
      "60x40, 5,5,5,5,3",
    ],
    "pixels wide, as high as fits": [
      (u) =>
        spreadOf(
          parts(12, () => rect({ w: 40, h: u(1) })),
          true
        ),
      "40x100, 7,5",
    ],
    "pixels high, as wide as fits": [
      (u) =>
        spreadOf(
          parts(12, () => rect({ w: u(1), h: 40 })),
          true
        ),
      "100x40, 3,3,3,3",
    ],
    "pixels high, of mixed weights": [
      (u) =>
        spreadOf(
          parts(12, (i) => rect({ w: u(mixed(i)), h: 40 })),
          true
        ),
      "50x40, 3,3,3,3",
    ],
    many: [
      (u) =>
        spreadOf(
          parts(200, () => square(u)),
          true
        ),
      `17x17, ${Array(11).fill(18)},2`,
    ],
    "in a layer with a size": [
      (u) =>
        layer({ w: 100, h: 60 }, [
          spreadOf(
            parts(12, () => square(u)),
            true
          ),
        ]),
      "20x20, 5,5,2",
    ],
  };
  for (const [name, [make, want]] of Object.entries(same)) {
    const [ofFr, ofData] = await Promise.all(
      Object.values(units).map((u) => make(u))
    );
    const a = await lay(ofFr);
    const b = await lay(ofData);
    check(
      `${name}: ${want}`,
      inShort(a.boxes) === want &&
        a.boxes.join(" ") === b.boxes.join(" ") &&
        a.warned.length + b.warned.length === 0,
      { fr: inShort(a.boxes), data: inShort(b.boxes), a, b }
    );
  }
  // A ratio is held on a layer as on a rect, whichever size is in pixels.
  const sizes = Object.values(units).flatMap((u) => [
    { w: 50, h: u(1), aspectRatio: 1 },
    { w: u(1), h: 50, aspectRatio: 1 },
  ]);
  const held = async (make: (size: object) => any) =>
    (await Promise.all(sizes.map((size) => lay(layer([make(size)])))))
      .map(({ boxes }) => boxes[0].slice(2).join("x"))
      .join(" ");
  const ofLayers = await held((size) => layer(size, [rect({})]));
  check(
    "a layer of pixels by a scale holds its ratio, as a rect does",
    ofLayers.startsWith("50x50 50x50") && ofLayers === (await held(rect)),
    ofLayers
  );
  // Radians and pixels do not compare, so neither size follows the other.
  const wedge = async (options: object) => {
    const mark = rect({ x: 0, y: 0, emX: true, emY: true, ...options } as any);
    const drawn = await draw(layer({ coord: Coord.polar() }, [mark]), 200, 200);
    return drawn.map((d) => d.d).join();
  };
  for (const size of [{ w: 1, h: 50 }, { h: 50 }, { w: percent(25) }])
    check(
      `in polar, a ratio leaves ${JSON.stringify(size)} as it is`,
      (await wedge({ ...size, aspectRatio: 1 })) === (await wedge(size))
    );
  // With data in a unit beside it, the scale of an fr is on x alone, so it has
  // no room on an axis with no size.
  const beside = await quietly(() =>
    draw(
      chart([{ v: 3 }]).mark(((d: any) =>
        spread({ dir: "x", spacing: 0 }, [
          rect({ w: "v", h: 10 }),
          rect({ w: fr(1), aspectRatio: 1 }),
        ])) as any),
      300
    )
  );
  check(
    "a scale with a unit in it gives an fr no height",
    rects(beside.value).every((r) => r.h! < 30),
    beside.value
  );
  const legend = await lay(
    layer([
      spreadOf(
        parts(9, () =>
          spread({ dir: "x", spacing: 0 }, [
            image({ href, w: 30, h: 10 }),
            rect({ w: 40, h: 20 }),
          ])
        ),
        true
      ),
    ])
  );
  check(
    "an image takes the pixels it is given",
    legend.warned.length === 0 &&
      Math.max(...legend.boxes.map((b) => b[1])) < 60,
    legend
  );
  const circles = await lay(
    spreadOf(
      parts(12, () => circle({ r: datum(1) })),
      true
    )
  );
  check(
    "circles of one value are as large as fits",
    inShort(circles.boxes) === "67x67, 4,4,4" && circles.warned.length === 0,
    circles
  );

  // Their scopes differ in two ways: each row divides its own room among its
  // parts of `fr`, and across a row each fills it. A data size is in the scale
  // of the whole graphic.
  const differ: Record<string, [(u: Size) => any, string, string]> = {
    "a column of two rows": [
      (u) =>
        spread({ dir: "y", spacing: 0 }, [
          spreadOf(parts(2, () => rect({ w: u(1), h: 20 }))),
          spreadOf(parts(3, () => rect({ w: u(1), h: 20 }))),
        ]),
      "150,150,100,100,100",
      "100,100,100,100,100",
    ],
    "two weights across a row": [
      (u) => spreadOf(parts(2, (i) => rect({ w: 40, h: u(1 + i) }))),
      "200,200",
      "100,200",
    ],
  };
  for (const [name, [make, ofFr, ofData]] of Object.entries(differ)) {
    const at = name.startsWith("two") ? 3 : 2;
    const got = [];
    for (const u of Object.values(units))
      got.push((await lay(make(u))).boxes.map((b) => Math.round(b[at])).join());
    check(
      `not in ${name}: ${ofFr} of fr, ${ofData} of data`,
      got[0] === ofFr && got[1] === ofData,
      got
    );
  }
}

console.log("\n# solves beside each other");
{
  const random = seeded(11);
  const upTo = (n: number) => Math.floor(random() * n);
  /** How many times `spec` is laid out: a chart in it counts its builds. */
  const counted = async (parts: any[], w: number, h: number) => {
    let layouts = 0;
    const counter = chart([{ a: 1 }], { axes: false, w: 1, h: 1 })
      .flow(derive((rows: any[]) => (layouts++, rows)))
      .mark(rect({ w: 1, h: 1 }));
    const { value, warned } = await quietly(() =>
      draw(spread({ dir: "y", spacing: 0 }, [counter, ...parts]), w, h)
    );
    return { layouts, warned, drawn: texts(value) };
  };
  const minimize = [Cost.overflow(), Cost.shrink()];
  const films = Array.from({ length: 40 }, (_, i) => ({
    // One to eight words: some have too few ways to break to need the solver.
    words: Array.from({ length: 1 + (i % 8) }, () =>
      "abcdefghijkl".slice(0, 1 + upTo(10))
    ).join(" "),
    w: 40 + upTo(200),
    h: 20 + upTo(120),
  }));
  const title = ({ words, w, h }: (typeof films)[number]) =>
    layer({ w, h, minimize } as any, [
      text({
        text: words,
        w: fr(1),
        h: fr(1),
        font: { size: fr(1) },
        wrap: true,
      } as any),
    ]);
  const shown = (drawn: Item[]) =>
    drawn.map((t) => `${t.text}@${t.fontSize.toFixed(6)}`);
  const alone: string[] = [];
  for (const film of films)
    alone.push(...shown((await counted([title(film)], 300, 9000)).drawn));
  for (const n of [12, 15, 40]) {
    const { layouts, warned, drawn } = await counted(
      films.slice(0, n).map(title),
      300,
      9000
    );
    check(
      `${n} titles: each is as it is by itself`,
      shown(drawn).join("|") === alone.slice(0, drawn.length).join("|") &&
        (n < 40 || drawn.length === alone.length),
      { got: shown(drawn), alone }
    );
    check(
      `${n} titles: a few layouts, however many there are`,
      layouts <= 5 && warned.length === 0,
      { layouts, warned }
    );
  }

  // Solves the solver has no description of are listed side by side.
  const pitched = (n: number) =>
    layer({ w: 60, minimize: [Cost.overflow(), Cost.rows()] } as any, [
      spread(
        {
          dir: "x",
          spacing: Spacing.pitch(30, { at: "baseline" }),
          wrap: true,
        },
        Array.from({ length: n }, () => text({ text: "a" }))
      ),
    ]);
  const rowsOf = (drawn: Item[]) =>
    new Set(drawn.map((t) => Math.round(t.y!))).size;
  const [one, ten] = [
    await counted([pitched(6)], 300, 900),
    await counted(
      Array.from({ length: 10 }, () => pitched(6)),
      300,
      900
    ),
  ];
  check(
    "ten that are listed take the layouts of one, and one more at most",
    ten.layouts <= one.layouts + 1 &&
      ten.warned.length === 0 &&
      rowsOf(ten.drawn) === 10 * rowsOf(one.drawn),
    [one, ten]
  );

  // The rows of the text take room from the title above it.
  const seeEachOther = async (h: number) => {
    const type = (options: any) =>
      layer({ w: fr(1), minimize, ...options } as any, [
        text({ w: fr(1), wrap: true, ...options } as any),
      ]);
    const { value, warned } = await quietly(() =>
      draw(
        spread({ dir: "y", spacing: 0 }, [
          type({
            text: "one two three four five six",
            h: fr(1),
            font: { size: fr(1) },
          }),
          type({ text: "a row of small type below it", font: { size: 10 } }),
        ]),
        100,
        h
      )
    );
    const all = texts(value);
    const large = all.filter((t) => t.fontSize !== 10);
    const small = all.length - large.length;
    const { drawn } = await counted(
      [
        title({
          words: "one two three four five six",
          w: 100,
          h: h - small * 10,
        }),
      ],
      100,
      900
    );
    return (
      warned.length === 0 &&
      small > 1 &&
      shown(large).join() === shown(drawn).join()
    );
  };
  for (const h of [80, 120, 160])
    check(`one that takes room from another, ${h}`, await seeEachOther(h));

  // A chart's labels are charged to the chart they are in.
  const chartOf = (data: any[]) =>
    bars(() => bestFit(["inset-left", "outset-right"]), data, {
      w: 120,
      h: 120,
      minimize: [Cost.overflow(), Cost.shrink()],
    });
  const several = [fish, fish.slice(0, 4), [...fish].reverse()];
  const labelsOf = (drawn: Item[]) =>
    drawn.map((t) => `${t.text}@${Math.round(t.x! * 100)}`).join("|");
  const each: string[] = [];
  for (const data of several)
    each.push(labelsOf((await counted([chartOf(data)], 300, 900)).drawn));
  const all = await counted(several.map(chartOf), 300, 900);
  check(
    "charts: each is as it is by itself",
    labelsOf(all.drawn) === each.join("|") && all.warned.length === 0,
    { all: labelsOf(all.drawn), each, warned: all.warned }
  );
}

console.log("\n# a mark with no room");
{
  const rows = [0, 1, 2, 3].map((x) => ({ x, y: 1 + x * x }));
  const marks = {
    ribbon: ribbon({ x: "x", h: "y" }),
    line: line({ x: "x", y: "y" }),
  };
  for (const [name, mark] of Object.entries(marks)) {
    const small = () => chart(rows, { axes: false }).mark(mark as any);
    for (const [w, h] of [
      [0, 50],
      [50, 0],
      [0, 0],
    ])
      check(
        `a ${name} in ${w} by ${h}`,
        (await errorOf(() => draw(small(), w, h))) === ""
      );
    // On one row the gaps take all of the room, so the charts of that try have
    // none.
    const drawn = await draw(
      layer({ w: 100, h: 100 }, [
        spread(
          { dir: "x", spacing: 20, wrap: true },
          Array.from({ length: 6 }, () =>
            layer({ w: fr(1), h: fr(1) }, [
              spread({ dir: "y", spacing: 2 }, [rect({ w: 3, h: 3 }), small()]),
            ])
          )
        ),
      ])
    );
    const paths = drawn.filter((d) => d.kind === "path");
    check(
      `a try with no room for its ${name}s loses`,
      paths.length === 6 && paths.every((d) => String(d.d).length > 0),
      drawn
    );
    // A label as wide as the room but for rounding leaves the mark under it the
    // whole of it.
    const under = await draw(
      layer({ w: 80, h: 100 }, [
        spread({ dir: "y", spacing: 2, alignment: "start" }, [
          rect({ w: 80.2, h: 10 }),
          small(),
        ]),
      ])
    );
    check(
      `a ${name} under a label that fills the room`,
      /[ ,L]80\.\d+,/.test(String(under[1].d)),
      under
    );
  }
}

console.log("\n# a chart with its own size and axes");
{
  const panel = (w: number, h: number, axes: boolean, fill: string) =>
    chart(
      ["Bass", "Perch", "Trout"].map((species, i) => ({
        species,
        count: 9 + i,
      })),
      { w, h, axes }
    )
      .flow(spread({ by: "species", dir: "x" }))
      .mark(rect({ h: "count", fill }));
  const pick = async (tall: number) => {
    const { value } = await quietly(() =>
      draw(
        layer([
          bestFit([
            panel(200, tall, true, "red"),
            panel(60, 30, false, "blue"),
          ]),
        ]),
        300,
        200
      )
    );
    return rects(value).some((r) => r.style.fill === "red") ? "large" : "small";
  };
  check("fits with its axes", (await pick(100)) === "large");
  check("does not fit with its axes", (await pick(190)) === "small");
}

console.log("\n# a text in a box, by its anchor");
{
  const words = "Fish caught in six lakes";
  const width = { start: 0, middle: 0.5, end: 1 } as const;
  const xs = async (spec: any, w?: number) =>
    [...new Set(texts(await draw(spec, w, 100)).map((t) => t.x!))].map(
      (x) => Math.round(x * 100) / 100
    );
  for (const textAnchor of ["start", "middle", "end"] as const) {
    const type = (options: any) =>
      text({ text: words, w: 100, textAnchor, ...options } as any);
    // The rect keeps x: 0 at the left of the drawing.
    const placed = (options: any) =>
      xs(
        layer([
          rect({ x: 0, y: 90, w: 300, h: 5 }),
          type({ y: 0, wrap: true, ...options }),
        ])
      );
    const large = { font: { size: fr(1) }, h: 60 };
    const at = 100 * width[textAnchor];
    const got = {
      x: await placed({ x: 120 }),
      cx: await placed({ cx: 120 }),
      "x, type of fr": await placed({ x: 120, ...large }),
      "x, type of fr on one row": await placed({
        x: 120,
        ...large,
        wrap: false,
      }),
      "in a row": await xs(
        spread({ dir: "x", spacing: 10 }, [
          rect({ w: 20, h: 20 }),
          type({ wrap: true }),
          rect({ w: 20, h: 20 }),
        ])
      ),
    };
    const want = {
      x: [120],
      cx: [70 + at],
      "x, type of fr": [120],
      "x, type of fr on one row": [120],
      "in a row": [30 + at],
    };
    check(
      `${textAnchor}: x is the anchor, and the rows align on it`,
      JSON.stringify(got) === JSON.stringify(want),
      { got, want }
    );
  }
}

console.log("\n# loose gaps and slack");
{
  const three = (options: any) =>
    spread(
      { dir: "x", spacing: atLeast(6), w: 100, ...options },
      [10, 20, 30].map((w) => rect({ w, h: 10 }))
    );
  const starts = async (options: any) =>
    rects(await draw(three(options)))
      .map((r) => Math.round(r.x! * 10) / 10)
      .join();
  check("start: gaps at their least", (await starts({})) === "0,16,42");
  check(
    "even: they share what is left",
    (await starts({ slack: Slack.even() })) === "0,30,70",
    await starts({ slack: Slack.even() })
  );
  check(
    "center",
    (await starts({ slack: Slack.center() })) === "14,30,56",
    await starts({ slack: Slack.center() })
  );
  check("end", (await starts({ slack: Slack.end() })) === "28,44,70");
  check(
    "a pitch can be loose",
    (await starts({
      spacing: Spacing.pitch(atLeast(25), { at: "start" }),
      slack: Slack.even(),
    })) === "0,35,70",
    await starts({
      spacing: Spacing.pitch(atLeast(25), { at: "start" }),
      slack: Slack.even(),
    })
  );
  {
    // 44 px of a row that needs 72 px: no room is left, so no slack moves it.
    const all = [Slack.start(), Slack.even(), Slack.center(), Slack.end()];
    const { value } = await quietly(() =>
      Promise.all(all.map((slack) => starts({ w: 44, slack })))
    );
    check(
      "a row too wide for its room has no slack",
      value.every((s) => s === "0,16,42"),
      value
    );
  }
  for (const slack of [
    Slack.start(),
    Slack.even(),
    Slack.center(),
    Slack.end(),
  ]) {
    // One block is wider than the room. The solver and the list of all the
    // layouts charge its 4 px once, in a height that fits the rows or not.
    const spec = () =>
      layer({ w: 100 }, [
        spread(
          { dir: "x", spacing: atLeast(4), slack, wrap: true },
          [40, 40, 104, 40, 40, 40].map((w) => rect({ w, h: 20 }))
        ),
      ]);
    for (const [h, over] of [
      [200, 4],
      [20, 64],
    ]) {
      const { value, warned } = await quietly(async () => [
        await costOf(spec(), 100, h),
        await costOf(spec(), 100, h, false),
      ]);
      const layouts = await quietly(() =>
        layoutsOf(() => draw(spec(), 100, h))
      );
      check(
        `${slack.kind}: a row past its room in ${h} px is settled by the solver`,
        near(value[0][0], over) &&
          compareCharges(value[0], value[1]) === 0 &&
          layouts.value <= 4,
        [value, layouts.value, warned]
      );
    }
  }
  {
    // More blocks than are listed, so the solver settles them or it warns.
    const { warned } = await quietly(() =>
      draw(
        spread(
          { dir: "x", spacing: atLeast(4), slack: Slack.even(), wrap: true },
          Array.from({ length: 30 }, (_, i) =>
            rect({ w: i === 9 ? 104 : 40, h: 20 })
          )
        ),
        100,
        40
      )
    );
    check(
      "30 blocks too tall and one too wide are not listed",
      !warned.some((m) => m.includes("straightline specs")),
      warned
    );
  }
  const down = async (slack: Slack.Slack) =>
    rects(await draw(three({ dir: "y", w: undefined, h: 100, slack })))
      .map((r) => Math.round(r.y!))
      .join();
  check(
    "along y as well",
    (await down(Slack.center())) === "29,45,61" &&
      (await down(Slack.end())) === "58,74,90",
    [await down(Slack.center()), await down(Slack.end())]
  );
  {
    // The second child's start is where the other row starts.
    const { value } = await quietly(() =>
      draw(
        spread({ dir: "y", spacing: 5, alignment: "baseline" }, [
          rect({ w: 5, h: 5 }),
          three({ slack: Slack.end(), baseline: Baseline.at(1, "start") }),
        ])
      )
    );
    const [mark, , second] = rects(value).map((r) => r.x);
    check(
      "a baseline is of the row, not of the blanks",
      mark === second,
      value
    );
  }
  const justified = await draw(
    spread(
      { dir: "x", spacing: atLeast(4), slack: Slack.even(), wrap: true },
      [40, 40, 40, 20].map((w) => rect({ w, h: 10 }))
    ),
    100
  );
  check(
    "even in a wrap: every row but the last is as wide as its room",
    rects(justified)
      .map((r) => Math.round(r.x!))
      .join() === "0,60,0,44",
    rects(justified)
  );
  check(
    "a size is not a loose gap",
    (await errorOf(() => draw(rect({ w: atLeast(4), h: 4 } as any)))).includes(
      "loose gap"
    )
  );
}

console.log("\n# a text of fr(1)");
{
  const type = (options: any) =>
    text({ text: "Fish caught", font: { size: fr(1) }, ...options } as any);
  const at = async (options: any) => texts(await draw(type(options)));
  const [one] = await at({ w: 100, h: 200 });
  const [two] = await at({ w: 200, h: 200 });
  check(
    "is as large as its width allows",
    near(two.fontSize, 2 * one.fontSize)
  );
  const [low] = await at({ w: 1000, h: 30 });
  check("and as its height allows", low.fontSize <= 30 && low.fontSize > 20);
  const [half] = await at({ w: 100, h: 200, font: { size: fr(0.5) } });
  check("fr(k) is k of it", near(half.fontSize, one.fontSize / 2));
  const down = await draw(
    spread({ dir: "y" }, [type({ w: 100 }), rect({ w: 5, h: 5 })])
  );
  check(
    "a room that is not given is no limit",
    near(texts(down)[0].fontSize, one.fontSize),
    down
  );
  check(
    "it needs a box",
    (await errorOf(() => at({}))).includes("needs a w or an h")
  );
}

console.log(
  "\n# a text in a box at a data value is where a rect of its size is"
);
{
  const words = "Fish caught in six lakes";
  const largest = { font: { size: fr(1) } };
  // The render's axes are drawn too, so equal guides are an equal domain.
  const guided = async (spec: any, w: number, h: number) =>
    items(await spec.toDisplayList({ w, h, axes: true }));
  const others = (drawn: Item[], isMark: (d: Item) => boolean) =>
    JSON.stringify(
      drawn
        .filter((d) => !isMark(d))
        .map(({ kind, text, x, y, w, h }) => [
          kind,
          text,
          ...[x, y, w, h].map((n) => n && Math.round(100 * n)),
        ])
    );
  const isRow = (d: Item) =>
    d.kind === "text" && words.includes(String(d.text));
  const isBox = (d: Item) => d.style?.fill === "red";
  /** The rect a `box` draws and the rows of a text in it, over `behind`. */
  const pair = async (
    behind: any,
    box: any,
    type: any,
    canvas = [300, 300]
  ) => {
    const [w, h] = canvas;
    const boxed = await guided(
      layer([behind, rect({ ...box, fill: "red" })]),
      w,
      h
    );
    const typed = await guided(
      layer([behind, text({ ...box, ...type, text: words })]),
      w,
      h
    );
    const rows = typed.filter(isRow);
    return {
      box: boxed.find(isBox)!,
      rows,
      same: others(boxed, isBox) === others(typed, isRow),
      whole: rows.map((d) => d.text).join(" ") === words,
    };
  };
  const wide = rect({ x: datum(0), w: datum(10), y: 0, h: 20, fill: "#eee" });
  const tall = rect({ y: datum(0), h: datum(10), x: 0, w: 20, fill: "#eee" });

  // Across: at the middle and at the ends of the domain, where the box widens
  // what the scale has to fit.
  const sizes = { "100 px": 100, "30%": percent(30), "fr(1)": fr(1) };
  for (const [size, w] of Object.entries(sizes))
    for (const type of [{ wrap: true }, largest])
      for (const at of [0, 5, 10, 12])
        for (const by of ["x", "cx"]) {
          const box = { [by]: datum(at), w, y: 0, h: 24 };
          const { h: _h, ...open } = box;
          const wraps = "wrap" in type;
          const d = await pair(wide, box, wraps ? { ...type, h: 24 } : type);
          check(
            `${by}: datum(${at}), w: ${size}, ${wraps ? "wrap" : "largest"}`,
            d.same &&
              d.whole &&
              d.rows.length === (wraps && size !== "fr(1)" ? 2 : 1) &&
              d.rows.every((r) => near(r.x!, d.box.x!)),
            [d.box, d.rows, d.same]
          );
          if (!wraps) continue;
          const { rows } = await pair(wide, open, type);
          check(
            `${by}: datum(${at}), w: ${size}, no h`,
            rows.length === d.rows.length &&
              rows.every((r) => near(r.x!, d.box.x!)),
            rows
          );
        }

  // Down: the rows are as far into the box as in one at a pixel.
  for (const type of [{ wrap: true }, largest]) {
    const still = await pair(tall, { x: 0, w: 100, y: 0, h: 40 }, type);
    const into = still.rows[0].y! - still.box.y!;
    for (const at of [0, 5, 10])
      for (const by of ["y", "cy"]) {
        const box = { x: 0, w: 100, [by]: datum(at), h: 40 };
        const d = await pair(tall, box, type);
        check(
          `${by}: datum(${at}), h: 40, ${"wrap" in type ? "wrap" : "largest"}`,
          d.same && d.whole && near(d.rows[0].y! - d.box.y!, into),
          [d.box, d.rows, into]
        );
      }
  }

  // The point of the box that `textAnchor` names is at the datum. A box that
  // ends at a datum is the mirror image of one that starts there.
  const plain = async (mark: any) => {
    const drawn = await draw(layer([wide, mark]), 300, 100);
    return { back: rects(drawn)[0], rest: drawn.slice(1) };
  };
  for (const at of [0, 5, 10]) {
    const typed = (textAnchor: any) =>
      plain(
        text({
          x: datum(at),
          y: 0,
          w: 100,
          wrap: true,
          text: words,
          textAnchor,
        })
      );
    const boxed = (box: any) => plain(rect({ y: 0, w: 100, h: 24, ...box }));
    const [start, middle, end] = [
      await typed("start"),
      await typed("middle"),
      await typed("end"),
    ];
    const [low, mid, high] = [
      await boxed({ x: datum(at) }),
      await boxed({ cx: datum(at) }),
      await boxed({ x: datum(10 - at) }),
    ];
    const mirrored = 300 - high.rest[0].x!;
    const anchored = (
      name: string,
      d: typeof start,
      x: number,
      back: { x?: number; w?: number }
    ) =>
      check(
        `textAnchor ${name} at datum(${at})`,
        d.rest.length === 2 &&
          d.rest.every((r) => near(r.x!, x)) &&
          near(d.back.x!, back.x!) &&
          near(d.back.w!, back.w!),
        [d, x, back]
      );
    anchored("start", start, low.rest[0].x!, low.back);
    anchored("middle", middle, mid.rest[0].x! + 50, mid.back);
    anchored("end", end, mirrored, {
      x: 300 - high.back.x! - high.back.w!,
      w: high.back.w,
    });
  }

  // In a scatter, whose axis is over the marks' data.
  const lakes = [
    { depth: 1, catch: 2 },
    { depth: 3, catch: 9 },
  ];
  for (const type of [{ wrap: true }, largest]) {
    const dots = (mark: any) =>
      guided(
        chart(lakes)
          .flow(scatter({ x: "depth", y: "catch" }))
          .mark(mark),
        300,
        200
      );
    const box = { w: 100, h: 24 };
    const boxed = await dots(rect({ ...box, fill: "red" }));
    const typed = await dots(
      text({ ...box, ...type, text: "Fish caught in" } as any)
    );
    const xs = new Set(typed.filter(isRow).map((r) => Math.round(r.x!)));
    check(
      `in a scatter, ${"wrap" in type ? "wrap" : "largest"}`,
      others(boxed, isBox) === others(typed, isRow) &&
        [...xs].join() ===
          boxed
            .filter(isBox)
            .map((b) => Math.round(b.x!))
            .join(),
      [boxed.filter(isBox), typed.filter(isRow)]
    );
  }

  // A layer is placed by a datum as the text's box is, whatever it holds.
  const inner = [rect({ y: 0, h: 9, w: 50, fill: "red" })];
  const held = await draw(
    layer([wide, layer({ cx: datum(5) }, inner)]),
    300,
    100
  );
  check(
    "a layer with no size is about its datum",
    near(rects(held)[1].x!, 125)
  );
  const filled = layer([wide, layer({ x: datum(5) }, [rect({ y: 0, h: 9 })])]);
  check(
    "and one that fills its room starts at it",
    near(rects(await draw(filled, 300, 100))[1].x!, 150)
  );
}

console.log("\n# a paragraph too long for its height");
{
  const words = Array.from({ length: 30 }, (_, i) =>
    text({ text: "word".slice(0, 1 + ((i * 7) % 4)) })
  );
  const drawn = async (h?: number) => {
    const spec = layer(
      { w: 120, h, minimize: [Cost.overflow(), Cost.badness({ ideal: 6 })] },
      [
        spread(
          { dir: "x", spacing: atLeast(3), slack: Slack.even(), wrap: true },
          words
        ),
      ]
    );
    const { value, warned } = await quietly(() => draw(spec, 120, h ?? 400));
    const rows = new Set(value.map((t) => Math.round(t.y!))).size;
    return { rows, listed: warned.some((m) => m.includes("compared")) };
  };
  const [free, low] = [await drawn(), await drawn(20)];
  check(
    "it takes no more rows than with no height",
    low.rows > 1 && low.rows <= free.rows,
    [low.rows, free.rows]
  );
  check("its breaks are found, not listed", !low.listed);
}

console.log("\n# the wire");
{
  const specs: Record<string, any> = {
    "a chart": chart(fish, {
      minimize: [Cost.overflow, Cost.badness({ ideal: 5 }), Cost.rows()],
      axes: {
        x: { label: bestFit([{ wrap: true, spacing: 4 }, { angle: -45 }]) },
      },
    } as any)
      .flow(
        spread({
          by: "species",
          dir: "x",
          spacing: atLeast(4),
          slack: Slack.even(),
          wrap: { cols: 3 },
        })
      )
      .mark(
        rect({ w: 20, h: "count" }).label("species", {
          placement: bestFit(["inset-top", "outset-top"], { by: "species" }),
        } as any)
      ),
    "a layer of texts": layer({ w: 90, minimize: [Cost.height()] }, [
      text({ text: "one two three", w: fr(1), wrap: { w: 40 } } as any),
      text({ text: "four", h: 30, font: { size: fr(1) } } as any),
    ]),
  };
  for (const [name, spec] of Object.entries(specs)) {
    const doc = await Serialize.toJSON(spec);
    const back = Serialize.buildIR(JSON.parse(JSON.stringify(doc))) as any;
    check(
      `${name}: the same document again`,
      JSON.stringify(await Serialize.toJSON(back)) === JSON.stringify(doc)
    );
    const drawn = async (s: any) =>
      (await draw(s, 300, 200)).map(({ id: _id, ...item }) => item);
    const { value } = await quietly(async () => [
      await drawn(spec),
      await drawn(back),
    ]);
    const [a, b] = value;
    check(`${name}: the same drawing`, JSON.stringify(a) === JSON.stringify(b));
  }
  const own = layer({ minimize: [{ row: () => 1 }] } as any, [
    rect({ w: 1, h: 1 }),
  ]);
  check(
    "a term of one's own has no wire form",
    (await errorOf(() => Serialize.toJSON(own))).includes("no IR form")
  );
  const by = rect({ w: 1, h: 1 }).label("species", {
    placement: bestFit(["center"], { by: (d: any) => d.species }),
  } as any);
  check(
    "nor has a by that is a function",
    (await errorOf(() => Serialize.toJSON(chart(fish).mark(by)))).includes(
      "no IR form"
    )
  );
}

// ---- data in boxes of a fixed size

{
  console.log("\n# data in boxes of a fixed size");
  const dot = (cy: any) => circle({ cx: 5, cy, r: 3 });
  const row = (cy: any) =>
    layer([
      spread(
        { dir: "x", wrap: true, spacing: atLeast(5) },
        Array.from({ length: 12 }, () => layer({ w: 22, h: 33 }, [dot(cy)]))
      ),
    ]);
  const { value, warned } = await quietly(() => draw(row(datum(2)), 150, 400));
  check("the scale inside them is no scale of the rows", warned.length === 0);
  const rows = new Set(value.map((i: any) => Math.round(i.cy)));
  check("12 boxes are in 3 rows", rows.size === 3);

  // The scale of a box still counts where data places what is in it.
  const inside: Record<string, () => any[]> = {
    dots: () => [0, 4].map((v) => dot(datum(v))),
    layers: () =>
      [0, 4].map((v) =>
        layer({ x: 0, w: 5, cy: datum(v), h: 6 } as any, [rect({ w: 5, h: 6 })])
      ),
  };
  for (const [name, parts] of Object.entries(inside)) {
    const best = layer({ minimize: [Cost.overflow(), Cost.shrink()] }, [
      bestFit([40, 60, 80], (h: number) => layer({ w: 20, h }, parts())) as any,
    ]);
    const items = (await draw(best, 150, 400)) as any[];
    const ys = items.map((i) => i.cy ?? i.y + i.h / 2);
    check(
      `${name} placed by data are as far apart as they can be`,
      Math.abs(ys[0] - ys[1]) > 70
    );
  }
}

report();
