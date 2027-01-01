/**
 * `firstFit([a, b, c])` (choice/firstFit.ts): a choice. A spec with choices
 * stands for the straightline specs that take one alternative for each, in
 * order, the choice written later giving way first; the render draws the
 * first whose layout draws nothing past its size and has no two labels
 * overlapping (choice/finishedCost.ts), and when none passes, the least bad, the
 * earlier on a tie.
 */
import {
  Choice,
  MAX_TRIES,
  Straightline,
  straightline,
  search,
  takenBy,
} from "../ast/choice/firstFit";
import { compareScores, type Score } from "../ast/choice/cost";
import { overlapOf, type LabelBox } from "../ast/choice/score";
import {
  bestFit,
  chart,
  circle,
  createMark,
  createName,
  derive,
  enclose,
  firstFit,
  group,
  join,
  layer,
  line,
  position,
  rect,
  ref,
  ribbon,
  selectAll,
  spread,
  stack,
} from "../lib";
import { runLayout } from "../ast/gofish";
import { GoFishNode } from "../ast/_node";
import { isInside } from "../ast/_ref";
import { LayerContext, resolveMarkResult } from "../ast/marks/markResult";
import { tickLadder, ticksAtStep } from "../ast/steps";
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
  // As built again, so in the written order from the start.
  let next: Straightline | undefined = new Straightline([], false, true);
  while (next) {
    out.push(build(next));
    next = next.next();
  }
  return out;
};

/** Node ids count up across renders, so they are left out. */
const noIds = (k: string, v: unknown) => (k === "id" ? undefined : v);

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
    check("firstFit returns a choice value", firstFit([1]) instanceof Choice);
  }

  console.log("\n# the engine");
  {
    /** The result of `run` over `alternatives`, and how many were tried. */
    const pick = async (
      alternatives: number[],
      passes: (s: Score) => boolean
    ) => {
      const c = firstFit(alternatives);
      let tries = 0;
      const result = await search(
        new Straightline(),
        async (l) => (tries++, straightline<number>(c, l)),
        { score: (r) => [r], passes }
      );
      return { result, tries };
    };
    const passing = await pick([3, 1, 2, 1], (s) => s[0] <= 1);
    check(
      "it draws the first that passes, and stops there",
      passing.result === 1 && passing.tries === 2,
      passing
    );
    const taken: string[] = [];
    const takenOf = (l: Straightline) =>
      takenBy(l.decisions)
        .map(([, i]) => i)
        .join();
    const c = firstFit([3, 1, 2, 1]);
    const none = await search(
      new Straightline(),
      async (l) => {
        const v = straightline<number>(c, l);
        taken.push(takenOf(l));
        return { v, at: takenOf(l) };
      },
      { score: (r) => [r.v], passes: () => false }
    );
    check(
      "none passes: the least score, the earlier on a tie",
      none.v === 1 && none.at === "1" && taken.length === 4,
      none
    );
    let plain = 0;
    const only = await search(
      new Straightline(),
      async () => (plain++, "only"),
      {
        score: () => {
          throw new Error("scored");
        },
        passes: () => false,
      }
    );
    check(
      "a spec with no choice is laid out once and not scored",
      plain === 1 && only === "only"
    );
    check(
      "scores compare in order",
      compareScores([0, 5, 1], [1, 0, 0]) < 0 &&
        compareScores([0, 2], [0, 1]) > 0
    );
  }

  {
    // Seven choices of two are 128 straightline specs. The best is the
    // tenth, inside the limit.
    const cs = Array.from({ length: 7 }, () => firstFit([0, 1]));
    const warned: string[] = [];
    const warn = console.warn;
    console.warn = (m: string) => warned.push(m);
    let runs = 0;
    const result = await search(
      new Straightline(),
      async (l) => {
        cs.forEach((c) => straightline(c, l));
        return ++runs;
      },
      { score: (r) => [Math.abs(r - 10) + 1], passes: (s) => s[0] === 0 }
    ).finally(() => (console.warn = warn));
    check(
      "past the limit it stops, warns, and draws the best so far",
      runs === MAX_TRIES &&
        result === 10 &&
        warned.length === 1 &&
        warned[0].includes(`first ${MAX_TRIES} straightline specs`),
      [runs, result, warned]
    );
  }

  {
    // Five choices of two in each alternative of a sixth, and every
    // straightline spec is as bad. The first is laid out twice, so the limit is
    // met with not all of the second alternative laid out.
    const row = () => Array.from({ length: 5 }, () => firstFit([0, 1]));
    const outer = firstFit([
      { name: "A", row: row() },
      { name: "B", row: row() },
    ]);
    const { warn } = console;
    console.warn = () => {};
    const result = await search(
      new Straightline(),
      async (l) => straightline<any>(outer, l),
      { score: () => [1], passes: () => false }
    ).finally(() => (console.warn = warn));
    check(
      "past the limit, a tie goes to the earlier alternative",
      result.name === "A" && result.row.join() === "0,0,0,0,0",
      result
    );
  }

  {
    // Three solves inside each other. The outer pick changes the room, and with
    // it what is best in the innermost one: the last alternative in the first
    // room and the first in the second. The middle one keeps its pick, and that
    // is best only with the innermost one settled for the new room.
    const [outer, middle, inner] = [2, 2, 3].map((n) =>
      bestFit(Array.from({ length: n }, (_, i) => i))
    );
    const result = await search(
      new Straightline(),
      async (l) => {
        const o = straightline<number>(outer, l);
        return l.solving(() => {
          const m = straightline<number>(middle, l);
          return l.solving(() => ({ o, m, i: straightline<number>(inner, l) }));
        });
      },
      {
        score: () => [0],
        passes: () => true,
        room: ({ o }) => [o],
        charge: ({ o, m, i }, _line, solve) => {
          const isBest = i === (o === 0 ? 2 : 0);
          if (solve === "$1") return [isBest ? 0 : 1];
          if (solve === "$0") return [m === 1 ? (isBest ? 0 : 5) : 3];
          return [-o];
        },
      }
    );
    check(
      "a pick carried into another room is compared with what is in it settled",
      result.o === 1 && result.m === 1 && result.i === 0,
      result
    );
  }

  console.log("\n# the label check");
  {
    const box = (x: number, y: number, rotate = 0, w = 20): LabelBox => ({
      pivot: [x, y],
      rotate,
      rel: { minX: -w / 2, maxX: w / 2, minY: -5, maxY: 5 },
    });
    check("apart: no overlap", overlapOf([box(0, 0), box(30, 0)]) === 0);
    check(
      "overlapping: the area, with the clearance between them",
      Math.abs(overlapOf([box(0, 0), box(10, 0)]) - 12 * 12) < 1e-6
    );
    check(
      "closer than the clearance counts",
      Math.abs(overlapOf([box(0, 0), box(21, 0)]) - 1 * 12) < 1e-6
    );
    check(
      "the space a label asks for counts",
      Math.abs(
        overlapOf([{ ...box(0, 0), spacing: 14 }, box(30, 0)]) - 4 * 24
      ) < 1e-6
    );
    check(
      "parallel slanted labels are compared exactly",
      overlapOf([box(0, 0, 45, 40), box(20, 0, 45, 40)]) === 0
    );
    check(
      "labels of different rows are checked too",
      Math.abs(
        overlapOf([box(0, 0), box(30, 0), box(0, 4), box(30, 4)]) - 2 * 22 * 8
      ) < 1e-6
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
    const err = await thrown(() =>
      node.toDisplayList({
        w: 120,
        h: 200,
        axes: { x: { label: { angle: firstFit([0, 90]) } } },
      } as any)
    );
    check(
      "a firstFit on a node built before the render is an error",
      err?.includes("not rebuildable") === true,
      err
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

  {
    // The check reads what is painted. A hidden mark's label is not, so its
    // overlap does not reject the alternative.
    const rows = ["a", "b", "c", "d"].map((k, i) => ({
      k,
      n: 5 + i,
      caption: i === 1 || i === 2 ? "a long caption" : "",
    }));
    const drawsFirst = async (hidden: boolean) =>
      items(
        await chart(rows, { axes: false })
          .flow(spread({ by: "k", dir: "x" }))
          .mark(
            firstFit([
              rect({ h: "n", fill: "red" }).label("caption").hidden(hidden),
              rect({ h: "n", fill: "blue" }),
            ])
          )
          .toDisplayList({ w: 200, h: 100 })
      ).every((i: any) => i.style?.fill !== "blue");
    check(
      "overlapping labels reject an alternative, hidden ones do not",
      !(await drawsFirst(false)) && (await drawsFirst(true))
    );
  }

  {
    // A chart built before the render is a node, and cannot be laid out again.
    // "auto" draws it upright, as `angle: 0` does. A chart in a combinator is
    // built with the spec that holds it, so its labels turn as they do alone.
    const fruit = ["Strawberries", "Blueberries", "Watermelons", "Pineapples"];
    const bars = () =>
      chart(fruit.map((f, i) => ({ f, n: 10 + i })))
        .flow(spread({ by: "f", dir: "x" }))
        .mark(rect({ h: "n" }));
    const figure = async (angle: unknown, built: boolean) =>
      layer([
        position({ x: 40, y: 20 }, [
          built ? await (bars() as any).resolve() : bars(),
        ]),
      ]).toDisplayList({
        w: 160,
        h: 200,
        axes: { x: { label: { angle } } },
      } as any);
    const draw = async (angle: unknown, built = false) =>
      JSON.stringify(items(await figure(angle, built)), noIds);
    const warned: string[] = [];
    const warn = console.warn;
    console.warn = (m: string) => warned.push(m);
    try {
      const drawn = await draw("auto", true);
      const auto = warned.filter((m) => m.includes('label.angle: "auto"'));
      check(
        "auto over a built chart keeps its labels upright, and says so once",
        drawn === (await draw(0, true)) &&
          drawn.includes("Strawberries") &&
          auto.length === 1 &&
          auto[0].startsWith("[gofish:layout]") &&
          auto[0].includes("built once"),
        auto
      );
      check(
        "a firstFit there is an error",
        (await thrown(() => draw(firstFit([0, 90]), true)))?.includes(
          "built once"
        ) === true
      );
      check(
        "a chart in position turns its labels, by auto and by firstFit",
        (await draw(firstFit([0, 90]))) === (await draw(90)) &&
          (await draw("auto")) !== (await draw(0))
      );
    } finally {
      console.warn = warn;
    }
  }
  {
    const offset = firstFit([2, 4]) as any;
    const bar = rect({ h: "n" });
    const errs = await Promise.all([
      thrown(() => bar.label("n", firstFit([{ placement: "center" }]) as any)),
      thrown(() => bar.label("n", { offset })),
      thrown(() => spread({ by: "k", dir: "x" }).label("k", { offset })),
    ]);
    check(
      "a firstFit in .label() options but the placement is an error at the call",
      errs.every((e) => e?.includes("the options of .label()")),
      errs
    );
  }

  {
    // The fixed bars overflow x at every setting, which no angle mends, so
    // the y labels, which clear upright, stay upright.
    const rows = Array.from({ length: 20 }, (_, i) => ({
      c: `c${i}`,
      r: ["North", "South"][i % 2],
    }));
    const doc = await chart(rows, {
      axes: { x: false, y: { label: { angle: "auto" } } },
    })
      .flow(
        spread({ by: "r", dir: "y", spacing: 10 }),
        spread({ by: "c", dir: "x", spacing: 4 })
      )
      .mark(rect({ w: 30, h: 20 }))
      .toDisplayList({ w: 200, h: 100 });
    const names = items(doc).filter((i: any) => i.text === "North");
    check(
      "overflow that is not the labels' does not turn or hide them",
      names.length === 1 && !(names[0] as any).rotate,
      names
    );
  }
  {
    // A choice's name survives a next tier.
    const named = (a: string, b: string) =>
      chart(visits.slice(0, 5), { axes: false })
        .flow(spread({ by: "day", dir: "x" }))
        .mark(
          firstFit([
            rect({ h: "visitors" }).name(a),
            firstFit([
              rect({ h: "visitors", fill: "red" }).name(b),
              rect({ h: "visitors" }).name(a),
            ]) as any,
          ])
        )
        .layer(chart(selectAll("bars")).mark(circle({ r: 2 })))
        .toDisplayList({ w: 200, h: 60 });
    const dots = items(await named("bars", "bars")).filter(
      (i: any) => i.kind === "ellipse" || i.kind === "circle"
    );
    check("a named choice is found by a later tier", dots.length > 0, dots);
    check(
      "alternatives with different names there are an error",
      (await thrown(() => named("bars", "other")))?.includes(
        "different names"
      ) === true
    );
  }
  check(
    "a cut as an alternative is an error",
    (
      await thrown(() =>
        chart([
          { k: "a", n: 1 },
          { k: "b", n: 2 },
        ])
          .flow(spread({ dir: "x" }))
          .mark(
            firstFit([
              rect({ h: "n" }),
              (rect({ w: 20, h: 40 }) as any).cut({ dir: "x", size: "n" }),
            ])
          )
          .toDisplayList({ w: 200, h: 60 })
      )
    )?.includes("cut(...)") === true
  );
  for (const time of [false, true])
    check(
      `hiding the labels of a ${time ? "time" : "number"} axis is an error`,
      (
        await thrown(() =>
          chart(
            [1, 2, 3].map((i) => ({
              t: time ? new Date(2024, i, 1) : i,
              v: i,
            })),
            { axes: { x: { label: { hidden: true } } } }
          )
            .mark(line({ x: "t", y: "v" }))
            .toDisplayList({ w: 300, h: 100 })
        )
      )?.includes("axes.x.label.hidden") === true
    );
  {
    // Whole numbers near 2^51: a tick is exact and inside the axis.
    const lo = 1700000000004000;
    check(
      "ticks of a coarser step are exact on large values",
      ticksAtStep(lo, lo + 10000, 2000).join() ===
        [0, 2, 4, 6, 8, 10].map((k) => lo + k * 1000).join() &&
        ticksAtStep(0, 1, 0.2).join() === "0,0.2,0.4,0.6,0.8,1" &&
        tickLadder(0, 1, 10).join() === "0.1,0.2,0.5,1",
      [ticksAtStep(lo, lo + 10000, 2000), tickLadder(0, 1, 10)]
    );
  }
  {
    // A node operator in a component thunk is built anew for each try.
    const body = () =>
      position({ x: 0, y: 0 }, [
        firstFit([
          rect({ w: 400, h: 20, fill: "red" }),
          rect({ w: 40, h: 20, fill: "blue" }),
        ]) as any,
      ]);
    const Figure = createMark(() => layer([body() as any]));
    const drawn = items(
      await (Figure({}) as any).toDisplayList({ w: 100, h: 40 })
    );
    check(
      "a choice under position in a component body is made",
      JSON.stringify(drawn).includes("blue"),
      drawn
    );
  }

  console.log("\n# what a try leaves behind");
  {
    /** The tree the render of `spec` draws. */
    const drawnTree = async (spec: any, options: any) => {
      const build = async (at: Straightline) => {
        const node = await resolveMarkResult(
          spec,
          new LayerContext(undefined, undefined, at)
        );
        node.straightline = at;
        return { node, options };
      };
      const { node } = await build(new Straightline());
      node.rebuild = build;
      return (await runLayout(options, node)).child;
    };
    /** Whether `tree` is whole: each child's parent is the node that holds it,
     *  and each ref points into it. */
    const whole = (tree: GoFishNode): boolean => {
      let refs = 0;
      const visit = (n: GoFishNode): boolean =>
        n.children.every((c) => {
          if (c.parent !== n) return false;
          if (c instanceof GoFishNode) return visit(c);
          refs++;
          return isInside(c.targetNode!, tree);
        });
      return visit(tree) && refs > 0;
    };
    const T = createName("target");
    const r = ref(T);
    const wide = (w: number) => rect({ w, h: 20 }).name(T as any);
    const spec = (part: any) => layer([part, spread({ dir: "x" }, [r as any])]);
    check(
      "none passes: the earlier try that is drawn keeps a ref every try places",
      whole(
        await drawnTree(spec(firstFit([wide(300), wide(400)])), {
          w: 100,
          h: 60,
        })
      )
    );
    const names = ["Strawberries", "Blueberries", "Watermelons"];
    const bars = () =>
      chart(names.map((f, i) => ({ f, n: 10 + i })))
        .flow(spread({ by: "f", dir: "x" }))
        .mark(rect({ h: "n" })) as any;
    // Two of them: the second is met after the first stops the build.
    const labels = [
      position({ x: 40, y: 20 }, [await bars().resolve()]),
      position({ x: 40, y: 20 }, [await bars().resolve()]),
    ];
    const warn = console.warn;
    const warned: string[] = [];
    console.warn = (m: string) => warned.push(m);
    try {
      const Outline = createMark(() => enclose({ padding: 4 }, [r as any]));
      check(
        "auto falls back: the first tree keeps its parts and refs",
        whole(
          await drawnTree(layer([wide(20), Outline({}) as any, ...labels]), {
            w: 160,
            h: 200,
            axes: { x: { label: { angle: "auto" } } },
          })
        ) && warned.some((m) => m.includes("built once")),
        warned
      );
    } finally {
      console.warn = warn;
    }
  }
  {
    // The choice written later gives way first, however long the earlier takes
    // to build: 60 and 10 fit, 10 and 60 fit too.
    const part = (fill: string, ms: number) =>
      (async () => {
        await new Promise((done) => setTimeout(done, ms));
        return firstFit([
          rect({ w: 60, h: 10, fill }),
          rect({ w: 10, h: 10, fill }),
        ]);
      }) as any;
    const widths = async (red: number, blue: number) =>
      items(
        await (
          spread({ dir: "x", spacing: 0 }, [
            part("red", red),
            part("blue", blue),
          ]) as any
        ).toDisplayList({ w: 100, h: 20 })
      )
        .filter((i: any) => i.kind === "rect" || i.w !== undefined)
        .map((i: any) => i.w ?? i.width);
    const [slowFirst, slowLast] = [await widths(20, 0), await widths(0, 20)];
    check(
      "choices give way in the written order, not the order they are built",
      slowFirst.join() === "60,10" && slowLast.join() === "60,10",
      [slowFirst, slowLast]
    );
  }

  {
    // The same in a combinator with a node of its own, at any depth: the
    // picks of the tries, in the order they are drawn.
    const tried: string[] = [];
    const part = (name: string) =>
      firstFit(
        [1, 2].map((n) => () => {
          tried.push(name + n);
          return rect({ w: 100, h: 10 });
        }) as any
      ) as any;
    const count = tried.length;
    await layer([
      position({ x: 0 }, [spread({ dir: "x" }, [part("a")])]) as any,
      position({ x: 50 }, [part("b")]) as any,
    ]).toDisplayList({ w: 50, h: 50 });
    const specs = tried.slice(count + 2).join(" ");
    check(
      "choices inside sibling position()s give way in the written order",
      specs === "a1 b1 a1 b2 a2 b1 a2 b2",
      specs
    );
  }

  {
    // A combinator over rows is applied to them, and its node has them.
    const seen: unknown[] = [];
    await chart([
      { k: "a", n: 3 },
      { k: "b", n: 5 },
    ])
      .flow(spread({ by: "k", dir: "x" }))
      .mark(position({ x: 0 }, [rect({ h: "n" })]).name("bars") as any)
      .layer(
        chart(selectAll("bars"))
          .flow(
            derive(
              (d: any) => (seen.push(...d.map((r: any) => r.datum?.[0].n)), d)
            )
          )
          .mark(line({ stroke: "black" }))
      )
      .toDisplayList({ w: 100, h: 100 });
    check(
      "a position() over rows has them as its datum",
      seen.join() === "3,5",
      seen
    );
  }

  console.log("\n# where a choice does not go");
  {
    const no = firstFit([1, 2]) as any;
    const rows = [
      { k: "a", n: 1 },
      { k: "b", n: 2 },
    ];
    const calls: [string, () => unknown][] = [
      ['"h" of rect()', () => rect({ h: no })],
      [
        '"spacing" of spread()',
        () => spread({ by: "k", dir: "x", spacing: no }),
      ],
      ['"spacing" of spread()', () => spread({ dir: "x", spacing: no }, [])],
      ['"padding" of enclose()', () => enclose({ padding: no }, [])],
      [
        '"axes.x.label.angle" of chart()',
        () => chart(rows, { axes: { x: { label: { angle: [no, 0] } } } }),
      ],
      ['"stroke" of line()', () => line({ x: "n", y: "n", stroke: no })],
      ['"x" of position()', () => position({ x: no }, [])],
      ['"w" of chart()', () => chart(rows, { w: no })],
      [
        '"axes.x.side" of chart()',
        () => chart(rows, { axes: { x: { side: no } } }),
      ],
      ["the data of chart()", () => chart(no)],
      [".flow(...)", () => chart(rows).flow(no)],
      [
        '"x" of the render',
        () =>
          chart(rows)
            .mark(line({ x: "n", y: "n" }))
            .toDisplayList({ w: 50, h: 50, axes: { x: no } }),
      ],
    ];
    for (const [where, call] of calls) {
      const message = await thrown(call);
      check(
        `an error that names it: ${where}`,
        message?.includes(where) === true && message.includes("firstFit"),
        message
      );
    }
  }
  {
    // The rows of a join are data, which may refer to themselves.
    const row: any = { k: "a", n: 1 };
    row.self = row;
    check(
      "the data in an operator's options is not searched",
      (await thrown(() => join([row], { on: "k" }))) === undefined
    );
  }
  {
    // Hidden labels on a number axis: the error of the plain option, at every
    // width, wherever in the choice they are.
    const rows = [1, 2, 3].map((i) => ({ t: i, v: i }));
    const message = (options: any, render: any = {}) =>
      thrown(() =>
        chart(rows, options)
          .mark(line({ x: "t", y: "v" }))
          .toDisplayList({ w: 600, h: 300, ...render })
      );
    const hidden = { axes: { x: { label: { hidden: true } } } };
    const plain = await message(hidden);
    const label = firstFit([{ angle: 0 }, { hidden: true }]) as any;
    const all = await Promise.all([
      message({ axes: { x: { label } } }),
      message({}, { axes: { x: { label } } }),
      message(firstFit([{ axes: true }, hidden])),
      message(firstFit([{ axes: false }, hidden])),
      message(firstFit([firstFit([{ axes: true }, hidden]), {}]) as any),
    ]);
    check(
      "a choice that hides a number axis's labels throws at every width",
      plain?.includes("axes.x.label.hidden") === true &&
        all.every((m) => m === plain),
      all
    );
    check(
      "a choice that hides a category axis's labels does not",
      (await thrown(() =>
        chart(visits.slice(0, 5), firstFit([{ axes: false }, hidden]) as any)
          .flow(spread({ by: "day", dir: "x" }))
          .mark(rect({ h: "visitors" }))
          .toDisplayList({ w: 300, h: 100 })
      )) === undefined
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
      // Node ids count up across renders, so they are left out. The solver
      // orders its unknowns by id, so sums can differ in the last bit.
      const geometry = (xs: unknown[]) =>
        JSON.stringify(xs, (k, v) =>
          k === "id"
            ? undefined
            : typeof v === "number"
              ? Math.round(v * 1e6) / 1e6
              : v
        );
      check(
        `${name}: it renders the same read back`,
        geometry(a) === geometry(b)
      );
    }
  }

  console.log("\n# number ticks");
  // Thinning runs once on the finished layout, so it needs no second build.
  const signal = Array.from({ length: 121 }, (_, i) => ({
    t: i / 2,
    v: 50 + 30 * Math.sin(i / 12),
  }));
  /** The number labels drawn, in order. */
  const numbers = (doc: unknown) =>
    items(doc as any)
      .filter((i: any) => i.kind === "text" && /^\d+(\.\d+)?$/.test(i.text))
      .map((i: any) => i.text as string);
  {
    let derived = 0;
    const at = async (h: number) => {
      derived = 0;
      const doc = await chart(visits, { axes: { x: false, y: true } })
        .flow(derive((d: typeof visits) => (derived++, d)))
        .mark(line({ x: "day", y: "visitors" }))
        .toDisplayList({ w: 300, h });
      return { doc, labels: numbers(doc), derived };
    };
    const tall = await at(400);
    const short = await at(100);
    const steps = new Set(
      short.labels.slice(1).map((l, i) => Math.abs(+l - +short.labels[i]))
    );
    check(
      "a short axis draws a coarser 1-2-5 step, on multiples of it",
      short.labels.length < tall.labels.length &&
        steps.size === 1 &&
        [2, 5].includes([...steps][0]) &&
        short.labels.every((l) => +l % [...steps][0] === 0),
      [tall.labels, short.labels]
    );
    check("and the chart is built once", short.derived === 1, short.derived);
    // Tick marks are 5 px dashes; as many are drawn as labels.
    const marks = items(short.doc).filter(
      (i: any) => i.kind === "rect" && i.h === 1 && i.w < 10
    );
    check(
      "a tick mark is drawn for each label drawn, and no other",
      marks.length === short.labels.length,
      `${marks.length} marks, ${short.labels.length} labels`
    );
  }
  {
    // A part built once, before the render, thins like any other.
    const doc = await layer([
      position({ x: 40, y: 50 }, [
        chart(signal, { w: 120, h: 40, axes: { x: false, y: true } }).mark(
          line({ x: "t", y: "v" })
        ),
      ]),
    ]).toDisplayList({ w: 300, h: 200 });
    const n = numbers(doc).length;
    check("a chart under position thins its ticks", n >= 2 && n <= 4, n);
  }
  {
    // Panels over ranges of their own choose their steps apart.
    const doc = await spread({ dir: "x", spacing: 40 }, [
      chart(signal, { w: 300, h: 220, axes: { x: false, y: true } }).mark(
        line({ x: "t", y: "v" })
      ),
      chart(signal, {
        w: 120,
        h: 40,
        scales: "independent",
        axes: { x: false, y: true },
      } as any).mark(line({ x: "t", y: "v" })),
    ]).toDisplayList({ w: 600, h: 360, axes: true });
    const labels = numbers(doc);
    check(
      "a short panel thins its ticks while a tall one keeps its own",
      labels.length > 6 && labels.filter((l) => l === "30").length === 1,
      labels
    );
  }

  report();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
