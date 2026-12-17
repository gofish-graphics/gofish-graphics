/**
 * `firstFit([a, b, c])` (choice/firstFit.ts): a choice. A spec with choices
 * stands for the straightline specs that take one alternative for each, in
 * order, the choice written later giving way first; the render draws the
 * first whose layout draws nothing past its size and has no two labels
 * overlapping (choice/score.ts), and when none passes, the least bad, the
 * earlier on a tie.
 */
import {
  compareScores,
  FirstFit,
  firstPassing,
  MAX_RELAYOUTS,
  Straightline,
  straightline,
} from "../ast/choice/firstFit";
import { scoreLabels, type LabelBox } from "../ast/choice/score";
import { labelsAt } from "../ast/choice/labelChoice";
import { runLayout } from "../ast/gofish";
import { GoFishNode } from "../ast/_node";
import {
  chart,
  createMark,
  firstFit,
  group,
  layer,
  line,
  position,
  rect,
  ribbon,
  selectAll,
  spread,
  stack,
} from "../lib";
import * as Serialize from "../serialize";
import { Frontend } from "gofish-ir";
import { check, items, report } from "./testHelpers";

declare const process: { exit(code: number): never };

/** The message `f` throws, or undefined. */
const thrown = async (f: () => unknown) => {
  try {
    await f();
    return undefined;
  } catch (e) {
    return (e as Error).message;
  }
};

/** Every straightline spec of `build`, in the order the engine tries them:
 *  `build` meets its choices through `line`. */
const allOrders = (build: (line: Straightline) => string): string[] => {
  const out: string[] = [];
  let next: Straightline | undefined = new Straightline();
  while (next) {
    out.push(build(next));
    next = next.next();
  }
  return out;
};

async function main() {
  console.log("\n# the straightline specs, in order");
  {
    const outer = firstFit(["a", "b"]);
    const inner = firstFit(["x", "y"]);
    const order = allOrders(
      (l) => straightline<string>(outer, l) + straightline<string>(inner, l)
    );
    check(
      "the choice written later gives way first",
      order.join() === "ax,ay,bx,by",
      order
    );
  }
  {
    const c = firstFit([1, 2, 3]);
    const order = allOrders((l) => {
      const v = straightline({ a: c, b: [c, { c }] }, l);
      return JSON.stringify(v);
    });
    check(
      "one firstFit value is one choice wherever it appears",
      order.length === 3 &&
        order[1] === JSON.stringify({ a: 2, b: [2, { c: 2 }] }),
      order
    );
  }
  {
    const order = allOrders((l) => {
      const first = straightline<string>(firstFit(["p", "q"]), l);
      // A choice met only under one alternative of another.
      return first === "q"
        ? first + straightline<string>(firstFit(["1", "2"]), l)
        : first;
    });
    check(
      "a choice met under one alternative only is tried there only",
      order.join() === "p,q1,q2",
      order
    );
  }
  {
    const v = { w: 3, axes: { x: true } };
    check(
      "a value with no choice is returned as is",
      straightline(v, new Straightline()) === v
    );
    check(
      "a choice nested in a choice is replaced too",
      straightline(firstFit([{ a: firstFit([7, 8]) }]), new Straightline())
        .a === 7
    );
    {
      // An alternative may be `undefined`: it is taken as `undefined`, never
      // as the choice itself.
      const c = firstFit([{ w: 900, h: 900 }, undefined]);
      const second = new Straightline();
      straightline(c, second);
      const next = second.next()!;
      check(
        "an undefined alternative is taken as undefined, at the root and in an option",
        straightline(c, next) === undefined &&
          "spacing" in straightline({ spacing: c }, next) &&
          straightline({ spacing: c }, next).spacing === undefined
      );
    }
    check(
      "a choice met outside a render throws",
      (await thrown(() => straightline(firstFit([1]), undefined)))?.includes(
        "firstFit"
      ) === true
    );
    check(
      "an empty list throws",
      (await thrown(() => firstFit([])))?.includes("firstFit") === true
    );
    check("firstFit returns a choice value", firstFit([1]) instanceof FirstFit);
  }

  console.log("\n# the engine");
  {
    const c = firstFit([3, 1, 2, 1]);
    const run = async (l: Straightline) => ({
      result: straightline<number>(c, l),
      line: l,
    });
    const passing = await firstPassing(
      run,
      (r) => [r],
      (s) => s[0] <= 1
    );
    check(
      "it draws the first that passes, and stops there",
      passing.result === 1 && passing.tries === 2,
      passing
    );
    const none = await firstPassing(
      run,
      (r) => [r],
      () => false
    );
    check(
      "none passes: the least score, the earlier on a tie",
      none.result === 1 && none.line.taken.join() === "1" && none.tries === 4,
      none
    );
    const plain = await firstPassing(
      async (l) => ({ result: "only", line: l }),
      () => {
        throw new Error("scored");
      },
      () => false
    );
    check(
      "a spec with no choice is laid out once and not scored",
      plain.tries === 1 && plain.result === "only"
    );
    check(
      "scores compare in order",
      compareScores([0, 5, 1], [1, 0, 0]) < 0 &&
        compareScores([0, 2], [0, 1]) > 0
    );
  }

  console.log("\n# the label check");
  {
    const box = (x: number, y: number, rotate = 0, w = 20): LabelBox => ({
      pivot: [x, y],
      rotate,
      rel: { minX: -w / 2, maxX: w / 2, minY: -5, maxY: 5 },
    });
    check("apart: no overlap", scoreLabels([box(0, 0), box(30, 0)])[1] === 0);
    check(
      "overlapping: one pair, with its area",
      (() => {
        const [area, pairs] = scoreLabels([box(0, 0), box(10, 0)]);
        return pairs === 1 && Math.abs(area - 100) < 1e-6;
      })()
    );
    check(
      "closer than the clearance counts, with no area",
      (() => {
        const [area, pairs] = scoreLabels([box(0, 0), box(21, 0)]);
        return pairs === 1 && area === 0;
      })()
    );
    check(
      "parallel slanted labels are compared exactly",
      scoreLabels([box(0, 0, 45, 40), box(20, 0, 45, 40)])[1] === 0
    );
  }

  console.log("\n# in a render");
  const visits = Array.from({ length: 10 }, (_, day) => ({
    day,
    visitors: 100 + day,
  }));
  const fullOrSparkline = () =>
    chart(
      visits,
      firstFit([{ w: 360, h: 180, axes: true }, { axes: false }])
    ).mark(line({ x: "day", y: "visitors" }));
  {
    const wide = items(
      await fullOrSparkline().toDisplayList({ w: 480, h: 260 })
    );
    const narrow = items(
      await fullOrSparkline().toDisplayList({ w: 200, h: 60 })
    );
    check(
      "chart options: the first where it fits (axes drawn)",
      wide.some((i) => i.kind === "text"),
      wide.map((i) => i.kind)
    );
    check(
      "chart options: the second where it does not (no axes)",
      !narrow.some((i) => i.kind === "text"),
      narrow.map((i) => i.kind)
    );
  }
  {
    const totals = ["A", "B", "C", "D", "E", "F"].map((lake, i) => ({
      lake,
      count: 100 + i,
      caption: `${100 + i} fish caught`,
    }));
    const captions = () =>
      chart(totals, { axes: false })
        .flow(spread({ by: "lake", dir: "x", spacing: 4 }))
        .mark(
          firstFit([
            rect({ h: "count" }).label("caption"),
            rect({ h: "count" }),
          ])
        );
    const texts = async (w: number) =>
      items(await captions().toDisplayList({ w, h: 200 })).filter(
        (i) => i.kind === "text"
      ).length;
    check(
      "marks: captions where they do not overlap",
      (await texts(900)) === 6
    );
    check("marks: none where they would", (await texts(200)) === 0);
  }
  {
    const fruit = [
      "Strawberries",
      "Blueberries",
      "Watermelons",
      "Pineapples",
    ].map((f, i) => ({ f, n: 10 + i }));
    const angled = () =>
      chart(fruit, {
        axes: { x: { label: { angle: firstFit([0, 90]) } }, y: false },
      })
        .flow(spread({ by: "f", dir: "x", spacing: 4 }))
        .mark(rect({ h: "n" }));
    const rotations = async (w: number) =>
      items(await angled().toDisplayList({ w, h: 300 }))
        .filter((i) => i.kind === "text")
        .map((i: any) => i.rotate ?? 0);
    check(
      "label.angle: 0 where the labels fit",
      (await rotations(800)).every((r) => r === 0),
      await rotations(800)
    );
    check(
      "label.angle: 90 where they do not",
      (await rotations(160)).some((r) => r !== 0),
      await rotations(160)
    );
  }
  {
    check(
      "a choice in a chart built outside a render throws",
      (
        await thrown(() =>
          chart(visits, firstFit([{ w: 900, h: 900 }, {}]))
            .mark(line({ x: "day", y: "visitors" }))
            .resolve()
        )
      )?.includes("outside a render") === true
    );
    const crowded = ["Strawberries", "Blueberries", "Watermelons"].map(
      (f, i) => ({ f, n: 10 + i })
    );
    const node = await chart(crowded, {
      axes: { x: { label: { angle: "auto" } } },
    })
      .flow(spread({ by: "f", dir: "x" }))
      .mark(rect({ h: "n" }))
      .resolve();
    const warned: string[] = [];
    const warn = console.warn;
    console.warn = (m: string) => warned.push(m);
    const err = await thrown(() =>
      node.toDisplayList({
        w: 120,
        h: 200,
        axes: { x: { label: { angle: "auto" } } },
      } as any)
    ).finally(() => (console.warn = warn));
    check(
      "a node built before the render keeps its labels' first setting, and says so",
      err === undefined && warned.some((m) => m.includes("not rebuildable")),
      err ?? warned
    );
    const undefinedOptions = items(
      await chart(visits, firstFit([{ w: 900, h: 900, axes: true }, undefined]))
        .mark(line({ x: "day", y: "visitors" }))
        .toDisplayList({ w: 200, h: 60 })
    );
    check(
      "chart options firstFit([{...}, undefined]) renders",
      undefinedOptions.some((i: any) => i.kind === "path")
    );
    const series = [0, 1, 2, 3].map((t) => ({ t, v: 3 + 2 * t }));
    check(
      "a relational mark as an alternative of .mark(firstFit(...)) throws",
      (
        await thrown(() =>
          chart(series)
            .flow(spread({ by: "t", dir: "x" }))
            .mark(firstFit([line({ h: "v" }) as any, rect({ h: "v" })]))
        )
      )?.includes("relational mark") === true
    );
    // Over marks already drawn nothing fuses, so a relational alternative
    // is fine there.
    const twoLakes = [
      { lake: "A", species: "trout", count: 3 },
      { lake: "A", species: "bass", count: 5 },
      { lake: "B", species: "trout", count: 4 },
      { lake: "B", species: "bass", count: 2 },
    ];
    const ribbons = items(
      await (
        layer([
          chart(twoLakes)
            .flow(
              spread({ by: "lake", dir: "x", spacing: 40 }),
              stack({ by: "species", dir: "y" })
            )
            .mark(rect({ w: 10, h: "count", fill: "species" }).name("bars")),
          chart(selectAll("bars"))
            .flow(group({ by: "species" }))
            .mark(
              firstFit([ribbon({ opacity: 0.8 }), ribbon({ opacity: 0.3 })])
            ),
        ]) as any
      ).toDisplayList({ w: 200, h: 120 })
    );
    check(
      "a ribbon choice over drawn marks (chart(selectAll(...))) renders",
      ribbons.filter((i: any) => i.kind === "path").length === 2,
      JSON.stringify(ribbons.map((i: any) => i.kind))
    );
    // A component body is resolved in a boundary of its own, which carries
    // the build's straightline spec, so a choice inside it is met.
    const Card = createMark(() =>
      layer([firstFit([rect({ w: 400, h: 20 }), rect({ w: 40, h: 20 })])])
    );
    const cards = items(
      await chart(series)
        .flow(spread({ by: "t", dir: "x", spacing: 4 }))
        .mark(Card({}))
        .toDisplayList({ w: 200, h: 40 })
    ).filter((i: any) => i.kind === "rect");
    check(
      "a choice inside a createMark body is met in the render",
      cards.length === 4 && cards.every((i: any) => i.w === 40),
      JSON.stringify(cards.map((i: any) => i.w))
    );
  }

  console.log("\n# on the wire");
  {
    const specs: [string, () => any][] = [
      ["chart options", fullOrSparkline],
      [
        "a mark position",
        () =>
          chart(visits, { axes: false })
            .flow(spread({ by: "day", dir: "x" }))
            .mark(
              firstFit([
                rect({ h: "visitors", fill: "red" }),
                rect({ h: "visitors" }),
              ])
            ),
      ],
      [
        "label and label.angle",
        () =>
          chart(visits, {
            axes: {
              x: {
                label: firstFit([
                  { angle: firstFit([0, 90]) },
                  { hidden: true },
                ]),
              },
            },
          })
            .flow(spread({ by: "day", dir: "x" }))
            .mark(rect({ h: "visitors" })),
      ],
    ];
    for (const [name, spec] of specs) {
      const doc = await spec().toJSON();
      const v = Frontend.validate(doc);
      check(
        `${name}: the IR validates`,
        v.valid,
        JSON.stringify(v.errors?.slice(0, 2))
      );
      check(
        `${name}: a choice crosses as { type: "firstFit", alternatives }`,
        JSON.stringify(doc).includes('"type":"firstFit","alternatives"')
      );
      const back = await Serialize.buildIR(doc).toJSON();
      check(
        `${name}: it reads back as the same choice`,
        JSON.stringify(back) === JSON.stringify(doc)
      );
      const a = items(await spec().toDisplayList({ w: 200, h: 60 }));
      const b = items(
        await Serialize.buildIR(doc).toDisplayList({ w: 200, h: 60 })
      );
      // Node ids count up across renders, so they are left out.
      const geometry = (xs: unknown[]) =>
        JSON.stringify(xs, (k, v) => (k === "id" ? undefined : v));
      check(
        `${name}: it renders the same read back`,
        geometry(a) === geometry(b)
      );
    }
  }

  console.log("\n# choices of axis labels");
  {
    const at = (path: (string | number)[], alternatives: unknown[]) =>
      labelsAt(path, alternatives)?.angles.join() ?? "none";
    check(
      "an axis's label.angle is a choice of labels",
      at(["axes", "x", "label", "angle"], [0, 45, 90]) === "0,45,90"
    );
    check(
      "so is its label, when each alternative sets only angle and hidden",
      at(
        ["axes", "y", "label"],
        [{ angle: 0 }, { angle: 90 }, { hidden: true }]
      ) === "0,90,hidden"
    );
    check(
      "a label alternative that sets more is not",
      at(["axes", "x", "label"], [{ angle: 0, align: "start" }, {}]) === "none"
    );
    check(
      "nor is a per-level angle",
      at(["axes", "x", "label", "angle"], [[45, 0], 0]) === "none"
    );
    check("nor a choice anywhere else", at(["w"], [100, 200]) === "none");
  }

  {
    // A choice of labels whose labels fail at every alternative moves on
    // at most MAX_RELAYOUTS times, and says so.
    const warned: string[] = [];
    const warn = console.warn;
    console.warn = (m: string) => warned.push(m);
    const alternatives = Array.from({ length: 20 }, (_, i) => i);
    const { tries } = await firstPassing(
      async (line) => {
        line.pick("row", alternatives, { kind: "angle" });
        return { result: {}, line };
      },
      () => [0, 1, 1],
      (s) => s[1] === 0,
      Straightline.first(),
      () => new Map([["row", { solve: () => 0, failsIn: () => true }]])
    ).finally(() => (console.warn = warn));
    check(
      "a choice of labels that never passes is laid out again at most MAX_RELAYOUTS times",
      // The first layout, the relayouts, and the best laid out again.
      tries === 1 + MAX_RELAYOUTS + 1 &&
        warned.some((m) => m.includes(`after ${MAX_RELAYOUTS} more layouts`)),
      [tries, warned]
    );
  }
  {
    // A chart under position is built once, so it is not laid out again:
    // its ticks keep their first step, drawn once, with a warning.
    const signal = Array.from({ length: 121 }, (_, i) => ({
      t: i / 2,
      v: 50 + 30 * Math.sin(i / 12),
    }));
    const warned: string[] = [];
    const warn = console.warn;
    console.warn = (m: string) => warned.push(m);
    const doc = await layer([
      chart(signal, { w: 300, h: 200 }).mark(line({ x: "t", y: "v" })),
      position({ x: 170, y: 150 }, [
        chart(signal.slice(40, 57), { w: 120, h: 40 }).mark(
          line({ x: "t", y: "v" })
        ),
      ]),
    ])
      .toDisplayList({ w: 600, h: 400 })
      .finally(() => (console.warn = warn));
    const texts = items(doc).filter((i: any) => i.kind === "text");
    check(
      "a chart with a part built once draws its axes once, and says why its labels kept their first setting",
      new Set(
        texts.map((t) =>
          JSON.stringify(t, (k, v) => (k === "id" ? undefined : v))
        )
      ).size === texts.length && warned.some((m) => m.includes("built once")),
      warned
    );
  }

  // The oracle: putting every choice in order (`runLayout(..., "literal")`)
  // draws the same picks as testing the choices of labels apart.
  const picksOf = async (
    spec: () => any,
    w: number,
    h: number,
    order: "labels apart" | "literal"
  ) => {
    const proto = GoFishNode.prototype as any;
    const own = proto.toDisplayList;
    let line: Straightline | undefined;
    proto.toDisplayList = async function (this: GoFishNode, o: any) {
      const data = await runLayout(o, this, order);
      line = data.child.tryGetRenderSession()?.straightline;
    };
    try {
      await spec().toDisplayList({ w, h });
    } finally {
      proto.toDisplayList = own;
    }
    return {
      taken: (line?.taken ?? []).join(),
      keys: (line?.met ?? []).map((m) => String(m.key)).join("|"),
    };
  };
  {
    const lakes = ["Lake A", "Lake B", "Lake C", "Lake D", "Lake E", "Lake F"];
    const totals = lakes.map((lake, i) => ({
      lake,
      count: 300 + 37 * i,
      caption: `${300 + 37 * i} fish`,
    }));
    const fruit = [
      "Strawberries",
      "Blueberries",
      "Watermelons",
      "Pineapples",
      "Raspberries",
      "Clementines",
    ].map((fruit, i) => ({ fruit, boxes: 18 + ((i * 7) % 25) }));
    const regionProduct = [
      "Laptops",
      "Smartphones",
      "Accessories",
      "Wearables",
    ].flatMap((product, i) =>
      ["North", "South", "West"].map((region, j) => ({
        region,
        product,
        sales: 30 + ((i * 17 + j * 11) % 40),
      }))
    );
    const grouped = (axes: any) => () =>
      chart(regionProduct, { axes })
        .flow(
          spread({ by: "region", dir: "x", spacing: 24 }),
          spread({ by: "product", dir: "x", spacing: 0 })
        )
        .mark(rect({ h: "sales", fill: "product" }));
    const auto = {
      x: { label: { angle: "auto" } },
      y: { label: { angle: "auto" } },
    };
    const cases: [string, () => any, number, number][] = [
      ["sparkline, wide", fullOrSparkline, 480, 260],
      ["sparkline, narrow", fullOrSparkline, 200, 60],
      [
        "captions, narrow",
        () =>
          chart(totals, { axes: true })
            .flow(spread({ by: "lake", dir: "x", spacing: 4 }))
            .mark(
              firstFit([
                rect({ h: "count" }).label("caption"),
                rect({ h: "count" }),
              ])
            ),
        260,
        260,
      ],
      [
        "an angle choice",
        () =>
          chart(fruit, {
            axes: { x: { label: { angle: firstFit([0, 45, 90]) } } },
          })
            .flow(spread({ by: "fruit", dir: "x", spacing: 6 }))
            .mark(rect({ h: "boxes" })),
        300,
        260,
      ],
      [
        "a label choice, hidden last",
        () =>
          chart(fruit, {
            axes: {
              x: {
                label: firstFit([
                  { angle: 0 },
                  { angle: 45 },
                  { angle: 90 },
                  { hidden: true },
                ]),
              },
            },
          })
            .flow(spread({ by: "fruit", dir: "x", spacing: 2 }))
            .mark(rect({ h: "boxes" })),
        120,
        200,
      ],
      [
        "a grouped axis",
        grouped({ x: { label: { angle: firstFit([0, 45, 90]) } } }),
        420,
        400,
      ],
      ["auto rows, 420 by 260", grouped(auto), 420, 260],
      ["auto rows, 420 by 160", grouped(auto), 420, 160],
      ["auto rows, 900 by 400", grouped(auto), 900, 400],
      [
        "two choices",
        () =>
          chart(totals, firstFit([{ axes: true }, { axes: false }]))
            .flow(spread({ by: "lake", dir: "x", spacing: 4 }))
            .mark(
              firstFit([
                rect({ h: "count" }).label("caption"),
                rect({ h: "count" }),
              ])
            ),
        275,
        300,
      ],
    ];
    for (const [name, spec, w, h] of cases) {
      const apart = await picksOf(spec, w, h, "labels apart");
      const literal = await picksOf(spec, w, h, "literal");
      check(
        `${name}: the same picks as every choice in order`,
        apart.taken === literal.taken && apart.keys === literal.keys,
        `${apart.taken} vs ${literal.taken} (${apart.keys})`
      );
    }
  }
  {
    // Each numeric axis is its own choice of tick step: the short panel's
    // ticks thin, and the tall one's, over a range of its own, do not.
    const signal = Array.from({ length: 121 }, (_, i) => ({
      t: i / 2,
      v: 50 + 30 * Math.sin(i / 12),
    }));
    const panels = () =>
      spread({ dir: "x", spacing: 40 }, [
        chart(signal, { w: 300, h: 220 }).mark(line({ x: "t", y: "v" })),
        chart(signal.slice(40, 57), {
          w: 120,
          h: 40,
          scales: "independent",
        } as any).mark(line({ x: "t", y: "v" })),
      ]);
    const { keys, taken } = await picksOf(panels, 600, 360, "labels apart");
    const steps = keys.split("|").filter((k) => k.startsWith("ticks "));
    check(
      "each numeric axis has a choice of tick step of its own",
      new Set(steps).size === steps.length && steps.length === 4,
      keys
    );
    check(
      "the short panel thins its ticks while the tall one keeps its own",
      taken.split(",").some((t) => t !== "0") &&
        taken.split(",").some((t) => t === "0"),
      `${keys}: ${taken}`
    );
  }
  {
    // Two panels over one range, the right one's last tick label hanging
    // past the canvas: overhang does not move a tick step, so both draw
    // the same ticks.
    const pts = [1.5, 3, 5, 8.5].map((x, i) => ({ x, y: i }));
    const panel = () =>
      chart(pts, { w: 240, h: 160, scales: "independent" } as any).mark(
        line({ x: "x", y: "y" })
      );
    const warn = console.warn;
    console.warn = () => {};
    const doc = await spread({ dir: "x", spacing: 16 }, [panel(), panel()])
      .toDisplayList({ w: 540, h: 220 })
      .finally(() => (console.warn = warn));
    const xs = items(doc)
      .filter((i: any) => i.kind === "text" && /^\d+(\.\d+)?$/.test(i.text))
      .map((i: any) => i.text);
    const per = xs.filter((t) => t === "8.5" || t === "8").length;
    check(
      "a label past the canvas does not thin one panel's ticks and not its twin's",
      xs.filter((t) => t === "2.5").length !== 1 && per % 2 === 0,
      xs
    );
  }
  {
    const thrownMessage = await thrown(() =>
      chart(visits, { axes: { y: { label: { angle: firstFit([0, 45]) } } } })
        .mark(line({ x: "day", y: "visitors" }))
        .toDisplayList({ w: 300, h: 200 })
    );
    check(
      "a choice of angle on a numeric axis is an error",
      thrownMessage?.includes("draws fewer ticks") === true,
      thrownMessage
    );
    const ticks = async (h: number) =>
      items(
        await chart(visits, { axes: true })
          .mark(line({ x: "day", y: "visitors" }))
          .toDisplayList({ w: 300, h })
      ).filter((i: any) => i.kind === "text" && /^\d+$/.test(i.text)).length;
    check(
      "a numeric axis draws fewer ticks where they would overlap",
      (await ticks(120)) < (await ticks(400)),
      `${await ticks(120)} vs ${await ticks(400)}`
    );
  }

  report();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
