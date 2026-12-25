/**
 * Every example of the proposal, run twice: through main's own layout, and
 * through the prototype checker (`check.ts`) on the chart's serialized form.
 *
 *   cd packages/gofish-graphics && npx tsx ../../proposals/type-rules/examples.ts
 */
import {
  chart,
  circle,
  Coord,
  field,
  line,
  Merge,
  rect,
  scatter,
  selectAll,
  Serialize,
  spread,
  stack,
  Trait,
  typed,
  Unit,
} from "../../packages/gofish-graphics/src/lib";
import { check, type Table } from "./check";

const V: Record<string, number[]> = {
  Mon: [10, 20, 4, 5, 10],
  Tue: [30, 5, 4, 5, 20],
  Wed: [9, 15, 3, 6, 15],
};
const T0 = Date.UTC(2026, 5, 1),
  DAY = 864e5;
const rows = Object.keys(V).flatMap((day, i) =>
  ["tea", "coffee"].map((drink, j) => ({
    day,
    drink,
    i,
    cups: V[day][j],
    price: V[day][2 + j],
    temp: V[day][4],
    opens: new Date(T0 + i * DAY),
    closes: new Date(T0 + (i + 2) * DAY),
    open_for: 2 * DAY,
    wind: [350, 10, 100][i],
    day_cups: V[day][0] + V[day][1],
    log_cups: Math.log10(V[day][j]),
  }))
);

// What the checker is told. Main can be told all of it but the gap and the period.
const table: Table = {
  keys: { day: "line", drink: "names" },
  values: {
    // One total for the whole day, repeated on each of its rows.
    day_cups: { kind: "amount", unit: "cups", merge: { drink: "constant" } },
    // The gap between two logs is a ratio.
    log_cups: { kind: "point", unit: "log₁₀ cups", gap: "ratio" },
    cups: { kind: "amount", unit: "cups" },
    price: { kind: "amount", unit: "USD", merge: { day: "per", drink: "per" } },
    temp: {
      kind: "point",
      unit: "°C",
      gap: "Δ°C",
      merge: { drink: "constant", day: "mean" },
    },
    opens: {
      kind: "point",
      unit: "instant",
      gap: "duration",
      merge: { drink: "constant", day: "none" },
    },
    closes: {
      kind: "point",
      unit: "instant",
      gap: "duration",
      merge: { drink: "constant", day: "none" },
    },
    open_for: {
      kind: "amount",
      unit: "duration",
      merge: { drink: "constant" },
    },
    wind: {
      kind: "loop",
      unit: "°",
      merge: { drink: "constant", day: "mean" },
    },
  },
};
const adds = [Trait.summable()];
const same = { drink: Merge.constant, day: Merge.mean };
const time = Unit.time({ zone: "UTC" });
const cafe = typed(rows, {
  keys: { day: {}, drink: {} },
  values: {
    cups: Unit("cups", { traits: adds }),
    price: { unit: Unit("USD", { traits: adds }), per: "cups" },
    temp: { unit: Unit("°C"), merge: same },
    opens: { unit: time, merge: same },
    closes: { unit: time, merge: same },
    open_for: { unit: Unit.duration, merge: same },
    wind: { unit: Unit("°"), merge: same },
    day_cups: {
      unit: Unit("cups", { traits: adds }),
      merge: { drink: Merge.constant },
    },
    log_cups: Unit("log₁₀ cups"),
  },
} as any);

type Ex = {
  name: string;
  right: boolean;
  make: () => any;
  linked?: { closed?: boolean };
  /** A coordinate system GoFish does not have yet, for the checker only. */
  on?: "log" | "sqrt";
  /** Facts about the keys that differ from `table`. */
  told?: Partial<Table>;
};
const c = (coord?: any) =>
  chart(cafe, {
    axes: false,
    legend: false,
    ...(coord ? { coord } : {}),
  } as any);
const X = "x" as const,
  Y = "y" as const;
const dayX = spread({ by: "day", dir: X });
export const examples: Ex[] = [
  // specs that should draw
  {
    name: "stacked bars",
    right: true,
    make: () =>
      c()
        .flow(dayX, stack({ by: "drink", dir: Y }))
        .mark(rect({ h: "cups" })),
  },
  {
    name: "grouped bars",
    right: true,
    make: () =>
      c()
        .flow(dayX, spread({ by: "drink", dir: X }))
        .mark(rect({ h: "cups" })),
  },
  {
    name: "stack of stacks",
    right: true,
    make: () =>
      c()
        .flow(stack({ by: "day", dir: Y }), stack({ by: "drink", dir: Y }))
        .mark(rect({ h: "cups" })),
  },
  {
    name: "bars of the total",
    right: true,
    make: () =>
      c()
        .flow(dayX)
        .mark(rect({ h: "cups" })),
  },
  {
    name: "price per day (weighted mean)",
    right: true,
    make: () =>
      c()
        .flow(dayX)
        .mark(rect({ h: "price" })),
  },
  {
    name: "dots of temperature by date",
    right: true,
    make: () =>
      c()
        .flow(scatter({ by: "day", x: "opens", y: "temp" }))
        .mark(circle({ r: 3 })),
  },
  {
    name: "Gantt, start and end",
    right: true,
    make: () =>
      c()
        .flow(spread({ by: "day", dir: Y }))
        .mark(rect({ x: "opens", x2: "closes", h: 9 } as any)),
  },
  {
    name: "Gantt, start and length",
    right: true,
    make: () =>
      c()
        .flow(spread({ by: "day", dir: Y }))
        .mark(rect({ x: "opens", w: "open_for", h: 9 } as any)),
  },
  {
    name: "line over days",
    right: true,
    linked: {},
    make: () =>
      c()
        .flow(dayX)
        .mark(rect({ h: "cups", w: 4 }).name("a")),
  },
  {
    name: "pie of cups",
    right: true,
    make: () =>
      c(Coord.clock())
        .flow(stack({ by: "drink", dir: X }))
        .mark(rect({ w: "cups" })),
  },
  {
    name: "rose of cups",
    right: true,
    make: () =>
      c(Coord.clock())
        .flow(spread({ by: "day", dir: X, spacing: 0 }))
        .mark(rect({ h: "cups" })),
  },
  {
    name: "wind on a clock",
    right: true,
    make: () =>
      c(Coord.clock())
        .flow(scatter({ by: "day", x: "wind", y: "cups" }))
        .mark(circle({ r: 3 })),
  },
  {
    name: "mosaic",
    right: true,
    make: () =>
      c()
        .flow(stack({ by: "day", dir: X }), stack({ by: "drink", dir: Y }))
        .mark(rect({ w: "day_cups", h: "cups" })),
  },
  {
    name: "dots on a log axis",
    right: true,
    on: "log",
    make: () =>
      c()
        .flow(scatter({ by: "day", x: "opens", y: "cups" }))
        .mark(circle({ r: 3 })),
  },
  {
    name: "dots of a log column",
    right: true,
    make: () =>
      c()
        .flow(dayX, spread({ by: "drink", dir: X }))
        .mark(circle({ r: 3, cy: "log_cups" } as any)),
  },
  {
    name: "closed line over a cycle's cells",
    right: true,
    linked: { closed: true },
    told: { keys: { day: "loop", drink: "names" } },
    make: () =>
      c(Coord.clock())
        .flow(dayX)
        .mark(rect({ h: "cups" }).name("a")),
  },
  // specs that should not
  {
    name: "bars on a log axis",
    right: false,
    on: "log",
    make: () =>
      c()
        .flow(dayX)
        .mark(rect({ h: "cups" })),
  },
  {
    name: "stacked bars on a sqrt axis",
    right: false,
    on: "sqrt",
    make: () =>
      c()
        .flow(dayX, stack({ by: "drink", dir: Y }))
        .mark(rect({ h: "cups" })),
  },
  {
    name: "bars of a log column",
    right: false,
    make: () =>
      c()
        .flow(dayX, spread({ by: "drink", dir: X }))
        .mark(rect({ h: "log_cups" })),
  },
  {
    name: "stacked logs",
    right: false,
    make: () =>
      c()
        .flow(dayX, stack({ by: "drink", dir: Y }))
        .mark(rect({ h: "log_cups" })),
  },
  {
    name: "stack of fixed sizes",
    right: false,
    make: () =>
      c()
        .flow(stack({ by: "drink", dir: Y }))
        .mark(rect({ w: 40, h: 20 })),
  },
  {
    name: "sums over uneven cells",
    right: false,
    told: { uneven: ["day"] },
    make: () =>
      c()
        .flow(dayX)
        .mark(rect({ h: field("cups").sum() })),
  },
  {
    name: "grouped bars written with stack",
    right: false,
    make: () =>
      c()
        .flow(dayX, stack({ by: "drink", dir: X }))
        .mark(rect({ h: "cups" })),
  },
  {
    name: "stack of spreads",
    right: false,
    make: () =>
      c()
        .flow(stack({ by: "day", dir: Y }), spread({ by: "drink", dir: X }))
        .mark(rect({ h: "cups" })),
  },
  {
    name: "stack of scatters",
    right: false,
    make: () =>
      c()
        .flow(
          stack({ by: "drink", dir: Y }),
          scatter({ by: "day", x: "opens", y: "cups" })
        )
        .mark(circle({ r: 3 })),
  },
  {
    name: "stacked prices",
    right: false,
    make: () =>
      c()
        .flow(dayX, stack({ by: "drink", dir: Y }))
        .mark(rect({ h: "price" })),
  },
  {
    name: "bars of °C",
    right: false,
    make: () =>
      c()
        .flow(dayX)
        .mark(rect({ h: "temp" })),
  },
  {
    name: "bars of °C, mean written out",
    right: false,
    make: () =>
      c()
        .flow(dayX)
        .mark(rect({ h: field("temp").mean() })),
  },
  {
    name: "widths in °C",
    right: false,
    make: () =>
      c()
        .flow(dayX)
        .mark(rect({ h: "cups", w: "temp" })),
  },
  {
    name: "Gantt with the end date as a length",
    right: false,
    make: () =>
      c()
        .flow(spread({ by: "day", dir: Y }))
        .mark(rect({ x: "opens", w: "closes", h: 9 } as any)),
  },
  {
    name: "bars of wind direction",
    right: false,
    make: () =>
      c()
        .flow(dayX)
        .mark(rect({ h: "wind" })),
  },
  {
    name: "line over drinks",
    right: false,
    linked: {},
    make: () =>
      c()
        .flow(spread({ by: "drink", dir: X }))
        .mark(rect({ h: "cups", w: 4 }).name("a")),
  },
  {
    name: "closed line over days on a clock",
    right: false,
    linked: { closed: true },
    make: () =>
      c(Coord.clock())
        .flow(dayX)
        .mark(rect({ h: "cups" }).name("a")),
  },
  {
    name: "bars in Coord.wavy()",
    right: false,
    make: () =>
      c(Coord.wavy())
        .flow(dayX)
        .mark(rect({ h: "cups" })),
  },
  {
    name: "bars around rings",
    right: false,
    make: () =>
      c(Coord.clock())
        .flow(spread({ by: "day", dir: Y }))
        .mark(rect({ w: "cups" })),
  },
];

let hit = 0,
  wrong = 0;
const table2: string[] = [];
for (const ex of examples) {
  const spec = ex.make();
  const root = ((await Serialize.toJSON(spec)) as any).root;
  const r = check(
    {
      operators: root.operators ?? [],
      mark: root.mark,
      coord: ex.on ?? root.options?.coord?.type,
      linked: ex.linked,
    },
    { ...table, ...ex.told }
  );
  const chartToDraw = ex.linked
    ? spec.layer(chart(selectAll("a")).mark(line()))
    : spec;
  let main = "draws";
  if (ex.on) main = "cannot say it";
  else
    try {
      await chartToDraw.toDisplayList({ w: 300, h: 300 });
    } catch (e: any) {
      main = "refuses";
      if (process.argv.includes("-v"))
        main += `: ${e.message.split("\n")[0].slice(0, 160)}`;
    }
  const errors = r.found.filter((f) => f.level === "error");
  const verdict = errors.length
    ? "refuses"
    : r.found.some((f) => ["coord", "uneven"].includes(f.rule))
      ? "draws, with a note"
      : "draws";
  if (!ex.right && verdict !== "draws") hit++;
  if (ex.right && verdict !== "draws") wrong++;
  table2.push(
    `${ex.right ? "ok " : "bad"} | ${ex.name} | main ${main} | rules: ${verdict}`
  );
  console.log(`\n# ${ex.name}`);
  r.trace.forEach((l) => console.log("  " + l));
  r.found.forEach((f) => console.log(`  ${f.level}[${f.rule}] ${f.text}`));
}
console.log("\n" + table2.join("\n"));
const bad = examples.filter((e) => !e.right).length;
console.log(
  `\n${hit} of ${bad} wrong specs caught, ${wrong} of ${examples.length - bad} right specs flagged`
);
