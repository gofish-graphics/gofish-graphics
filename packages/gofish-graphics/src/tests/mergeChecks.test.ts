/**
 * The checks that read a table's merges, and a mark that draws them: a
 * stack or a tiling needs `Merge.sum` along the key it divides by, a sum
 * written by hand needs it along each key its rows differ in, a mark over
 * several rows draws the column's merge, and a sum of an undeclared number
 * is noted on the render's list (`View.diagnostics`, the `strict` render
 * option).
 */
// The library first, so its modules initialize in their usual order.
import {
  chart,
  spread,
  stack,
  rect,
  field,
  filter,
  derive,
  tile,
  typed,
  Cell,
  Unit,
  Calendar,
  Merge,
  Trait,
  Domain,
  circle,
} from "../lib";
import { runLayout } from "../ast/gofish";
import { inferPos, inferSize } from "../ast/channels";
import { getValue } from "../ast/data";
import {
  applySchema,
  copyColumnTypes,
  getColumnTypes,
  getTableKeys,
  setColumnTypes,
  typesToWire,
} from "../ast/schema";
import { combine, isDeclaredValue, tableOfData } from "../ast/merge";
import { typedRows } from "../serialize/registry";
import { check, items, report } from "./testHelpers";

const Items = Unit("items", { traits: [Trait.summable()] });
const USD = Unit("USD");

const rows = [
  { warehouse: "North", month: "2026-01", stock: 400, sold: 100, price: 10 },
  { warehouse: "North", month: "2026-02", stock: 300, sold: 300, price: 12 },
  { warehouse: "North", month: "2026-03", stock: 350, sold: 90, price: 11 },
  { warehouse: "South", month: "2026-01", stock: 200, sold: 50, price: 8 },
  { warehouse: "South", month: "2026-02", stock: 250, sold: 50, price: 9 },
  { warehouse: "South", month: "2026-03", stock: 150, sold: 30, price: 8 },
];

const keys = {
  warehouse: {},
  month: Cell([Calendar.year, Calendar.month]),
};

const inventory = () =>
  typed(rows, {
    keys,
    values: {
      sold: Items,
      stock: { unit: Items, merge: { month: Merge.none("overlapping") } },
      price: { unit: USD, per: "sold" },
    },
  });

const highs = () =>
  typed(
    [
      { station: "A", day: 1, high: 10 },
      { station: "A", day: 2, high: 20 },
      { station: "B", day: 1, high: 22 },
      { station: "B", day: 2, high: 12 },
    ],
    {
      keys: { station: {}, day: {} },
      values: {
        high: {
          unit: Unit("°C"),
          merge: { day: Merge.max, station: Merge.mean },
        },
      },
    }
  );

async function errorOf(fn: () => unknown): Promise<string | undefined> {
  try {
    await fn();
    return undefined;
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
}

const has = (message: string | undefined, ...parts: string[]) =>
  message !== undefined && parts.every((p) => message.includes(p));

/** The heights of the rects `c` draws, in pixels, in draw order. */
const heights = async (c: any): Promise<number[]> =>
  items(await c.toDisplayList({ w: 400, h: 300, axes: false }))
    .filter((i) => i.kind === "rect")
    .map((i) => i.h!);

/** The value each rect's `h` channel was given, through the layout's tree:
 *  the data heights, read from the drawn heights by their ratio to the
 *  first. */
const ratios = (hs: number[]) => hs.map((h) => h / hs[0]);

const close = (a: number, b: number, eps = 1e-6) => Math.abs(a - b) <= eps;

/** Run `c`'s layout and return what its render found. */
const layoutOf = async (c: any, strict?: boolean) =>
  runLayout({ w: 400, h: 300, strict }, c.resolve());

async function main() {
  console.log("\n# a stack needs Merge.sum along its key");
  {
    const sold = await errorOf(() =>
      layoutOf(
        chart(inventory())
          .flow(
            spread({ by: "warehouse", dir: "x" }),
            stack({ by: "month", dir: "y" })
          )
          .mark(rect({ h: "sold" }))
      )
    );
    check("sold stacked by month draws", sold === undefined, sold);

    const stock = await errorOf(() =>
      layoutOf(
        chart(inventory())
          .flow(
            spread({ by: "warehouse", dir: "x" }),
            stack({ by: "month", dir: "y" })
          )
          .mark(rect({ h: "stock" }))
      )
    );
    check(
      "stock stacked by month is refused",
      has(
        stock,
        `error[cannot-sum] at stack({ by: "month" })`,
        "can't stack `stock` by month: stacking adds lengths",
        "the same items are in more than one month",
        `stock: items; along warehouse: Merge.sum; along month: Merge.none("overlapping")`,
        "declared at values.stock.merge.month"
      ),
      stock
    );

    const byWarehouse = await errorOf(() =>
      layoutOf(
        chart(inventory())
          .flow(
            spread({ by: "month", dir: "x" }),
            stack({ by: "warehouse", dir: "y" })
          )
          .mark(rect({ h: "stock" }))
      )
    );
    check(
      "stock stacked by warehouse draws",
      byWarehouse === undefined,
      byWarehouse
    );

    // A `by` that is not a key: its parts combine rows along every key.
    const notKey = await errorOf(() =>
      layoutOf(
        chart(
          typed(
            rows.map((r) => ({ ...r, region: r.warehouse })),
            {
              keys,
              values: {
                stock: {
                  unit: Items,
                  merge: { month: Merge.none("overlapping") },
                },
              },
            }
          )
        )
          .flow(stack({ by: "region", dir: "y" }))
          .mark(rect({ h: field("stock").mean() }))
      )
    );
    check(
      "a stack by a column that is no key needs a sum along every key",
      has(notKey, "error[cannot-sum]", "region is not a key"),
      notKey
    );
  }

  console.log("\n# a tiling needs Merge.sum along its key");
  {
    const stock = await errorOf(() =>
      layoutOf(
        chart(
          typed(
            rows.filter((r) => r.month === "2026-01"),
            {
              keys,
              values: {
                stock: {
                  unit: Items,
                  merge: { warehouse: Merge.none("overlapping") },
                },
              },
            }
          )
        )
          .flow(tile({ by: "warehouse", size: "stock" }))
          .mark(rect())
      )
    );
    check(
      "a tiling by a key the size does not sum along is refused",
      has(
        stock,
        `error[cannot-sum] at tile({ by: "warehouse" })`,
        "can't tile `stock` by warehouse: tiling adds areas"
      ),
      stock
    );
    const sold = await errorOf(() =>
      layoutOf(
        chart(inventory())
          .flow(tile({ by: "warehouse", size: "sold" }))
          .mark(rect())
      )
    );
    check("a tiling of sold by warehouse draws", sold === undefined, sold);
  }

  console.log("\n# a sum written by hand needs Merge.sum along each key");
  {
    const price = await errorOf(() =>
      heights(
        chart(inventory())
          .flow(spread({ by: "month", dir: "x" }))
          .mark(rect({ h: field("price").sum() }))
      )
    );
    check(
      "price summed by hand over the warehouses is refused",
      has(
        price,
        `error[cannot-sum] at field("price").sum()`,
        "each mark sums `price` along warehouse, but `price` is per sold, " +
          "so along warehouse it combines by the mean weighted by sold: " +
          "10 + 8 = 18 is no price.",
        "declared at values.price.per",
        `fix: name the column alone, "price", which draws its merge: 9.33 USD`
      ),
      price
    );
    const sold = await errorOf(() =>
      heights(
        chart(inventory())
          .flow(spread({ by: "month", dir: "x" }))
          .mark(rect({ h: field("sold").sum() }))
      )
    );
    check("sold summed by hand draws", sold === undefined, sold);
    const one = await errorOf(() =>
      heights(
        chart(inventory())
          .flow(
            spread({ by: "month", dir: "x" }),
            spread({ by: "warehouse", dir: "x" })
          )
          .mark(rect({ h: field("stock").sum() }))
      )
    );
    check(
      "a sum over one row adds nothing along a key",
      one === undefined,
      one
    );
  }

  console.log("\n# a mark over several rows draws the column's merge");
  {
    // price per month: the mean weighted by sold. January: 9.33 USD.
    const hs = await heights(
      chart(inventory())
        .flow(spread({ by: "month", dir: "x" }))
        .mark(rect({ h: "price" }))
    );
    const jan = (100 * 10 + 50 * 8) / 150;
    const feb = (300 * 12 + 50 * 9) / 350;
    const mar = (90 * 11 + 30 * 8) / 120;
    check(
      "price per month is the mean weighted by sold",
      hs.length === 3 &&
        close(ratios(hs)[1], feb / jan) &&
        close(ratios(hs)[2], mar / jan),
      hs
    );

    // stock with Merge.last along month: March.
    const last = typed(rows, {
      keys,
      values: { stock: { unit: Items, merge: { month: Merge.last } } },
    });
    const stock = await heights(
      chart(last)
        .flow(spread({ by: "warehouse", dir: "x" }))
        .mark(rect({ h: "stock" }))
    );
    check(
      "stock with Merge.last over the quarter draws March",
      stock.length === 2 && close(stock[1] / stock[0], 150 / 350),
      stock
    );

    // Merge.none along a key the rows differ in.
    const none = await errorOf(() =>
      heights(
        chart(inventory())
          .flow(spread({ by: "warehouse", dir: "x" }))
          .mark(rect({ h: "stock" }))
      )
    );
    check(
      "a mark over a key the column does not combine along is refused",
      has(
        none,
        `error[cannot-combine] at rect({ h: "stock" })`,
        "each mark combines `stock` along month, but `stock` does not combine along month",
        `fix: keep one month, or write the fold you mean, such as field("stock").mean()`
      ),
      none
    );

    // A written fold is never replaced.
    const mean = await heights(
      chart(inventory())
        .flow(spread({ by: "month", dir: "x" }))
        .mark(rect({ h: field("price").mean() }))
    );
    check(
      "a written mean is the plain mean",
      close(mean[1] / mean[0], (12 + 9) / (10 + 8)),
      mean
    );

    // Daily highs: one bar per station draws the max along day.
    const station = await heights(
      chart(highs())
        .flow(spread({ by: "station", dir: "x" }))
        .mark(rect({ h: "high" }))
    );
    check(
      "one bar per station draws the max along day",
      station.length === 2 && close(station[1] / station[0], 22 / 20),
      station
    );
    const all = await errorOf(() =>
      heights(chart(highs()).mark(rect({ h: "high" })))
    );
    check(
      "one bar over every row is refused with merge-order",
      has(
        all,
        `error[merge-order] at rect({ h: "high" })`,
        "each mark combines `high` along station and along day, and the answer depends on which comes first.",
        "high: °C; along station: Merge.mean; along day: Merge.max",
        "fix: split by station or by day in the flow"
      ),
      all
    );
  }

  console.log("\n# two keys: sums, and a per column");
  {
    // A size channel over all six rows of the inventory.
    const sold = getValue(inferSize("sold", inventory()) as any);
    check("sold over both keys is the sum of every row", sold === 620, sold);
    const revenue = rows.reduce((a, r) => a + r.price * r.sold, 0);
    const price = getValue(inferSize("price", inventory()) as any);
    check(
      "price over both keys is the mean weighted by sold",
      close(price, revenue / 620),
      price
    );
    const jan = getValue(
      inferPos(
        "price",
        typed(
          rows.filter((r) => r.month === "2026-01"),
          { keys, values: { sold: Items, price: { unit: USD, per: "sold" } } }
        )
      ) as any
    );
    check("January's price is 9.33", close(jan, 1400 / 150), jan);
  }

  console.log("\n# keys reach the rows an operator only splits or filters");
  {
    const filtered = await errorOf(() =>
      heights(
        chart(inventory())
          .flow(
            filter((r: any) => r.sold > 0),
            spread({ by: "month", dir: "x" })
          )
          .mark(rect({ h: field("price").sum() }))
      )
    );
    check(
      "a filtered table keeps its keys",
      has(filtered, "error[cannot-sum]"),
      filtered
    );
    const derived = await errorOf(() =>
      heights(
        chart(inventory())
          .flow(
            derive((d: any[]) => d.map((r) => ({ ...r }))),
            spread({ by: "warehouse", dir: "x" })
          )
          .mark(rect({ h: field("stock").sum() }))
      )
    );
    check(
      "a derived table declares no keys of its own",
      derived === undefined,
      derived
    );
    const leafKeys = getTableKeys(inventory());
    check(
      "typed tags the keys",
      JSON.stringify(leafKeys) === `["warehouse","month"]`,
      leafKeys
    );
  }

  console.log("\n# an undeclared number sums, with a note");
  {
    const plain = [
      { k: "a", v: 1 },
      { k: "a", v: 2 },
      { k: "b", v: 3 },
    ];
    const data = await layoutOf(
      chart(plain)
        .flow(spread({ by: "k", dir: "x" }))
        .mark(rect({ h: "v" }))
    );
    check(
      "a sum over several rows of plain data records assumed-sum",
      data.diagnostics.length === 1 &&
        data.diagnostics[0].code === "assumed-sum" &&
        data.diagnostics[0].severity === "note" &&
        data.diagnostics[0].site === `rect({ h: "v" })` &&
        has(
          data.diagnostics[0].message,
          `note[assumed-sum] at rect({ h: "v" })`,
          "the data declares no keys, so `v` was assumed to sum."
        ),
      data.diagnostics
    );
    const oneRow = await layoutOf(
      chart(plain.slice(1))
        .flow(spread({ by: "k", dir: "x" }))
        .mark(rect({ h: "v" }))
    );
    check(
      "a mark over one row sums nothing",
      oneRow.diagnostics.length === 0,
      oneRow.diagnostics
    );
    const written = await layoutOf(
      chart(plain)
        .flow(spread({ by: "k", dir: "x" }))
        .mark(rect({ h: field("v").sum() }))
    );
    check(
      "a written sum assumes nothing",
      written.diagnostics.length === 0,
      written.diagnostics
    );
    const stacked = await layoutOf(
      chart(typed(rows, { keys, values: { sold: Items } }))
        .flow(
          spread({ by: "warehouse", dir: "x" }),
          stack({ by: "month", dir: "y" })
        )
        .mark(rect({ h: "stock" }))
    );
    check(
      "a stack of a column not in values records assumed-sum",
      stacked.diagnostics.length === 1 &&
        has(
          stacked.diagnostics[0].message,
          `note[assumed-sum] at stack({ by: "month" })`,
          "`stock` is not in values, so it was assumed to sum along month.",
          `stock: { unit: ... } if it sums, or stock: { unit: ..., merge: { month: Merge.none("overlapping") } } if not`
        ),
      stacked.diagnostics
    );
    const strict = await errorOf(() =>
      layoutOf(
        chart(plain)
          .flow(spread({ by: "k", dir: "x" }))
          .mark(rect({ h: "v" })),
        true
      )
    );
    check(
      "strict turns the note into an error",
      has(strict, `error[assumed-sum] at rect({ h: "v" })`),
      strict
    );
  }

  console.log("\n# a default sum is checked where something sums it");
  {
    const temps = typed(
      [
        { station: "A", day: 1, t: 3 },
        { station: "A", day: 2, t: 5 },
      ],
      {
        keys: { station: {}, day: {} },
        values: {
          t: { unit: Unit("°C"), merge: { station: Merge.mean } },
        },
      }
    );
    const summed = await errorOf(() =>
      heights(chart(temps).mark(rect({ h: "t" })))
    );
    check(
      "a mark summing a unit that does not add along its default is refused",
      has(summed, `sums the column "t"`, `"°C"`),
      summed
    );
  }

  console.log("\n# fixes from the review of #1480");
  {
    // Two rows in one month of a key of cells differ in their values but
    // not in their cell, so the mark combines along warehouse only.
    const oneMonth = typed(
      [
        { warehouse: "A", month: "2026-01-05", stock: 4 },
        { warehouse: "B", month: "2026-01-20", stock: 6 },
      ],
      {
        keys: { warehouse: {}, month: Cell(Calendar.month) },
        values: {
          stock: { unit: Items, merge: { month: Merge.none("overlapping") } },
        },
      }
    );
    const monthBar = await errorOf(() =>
      heights(
        chart(oneMonth)
          .flow(spread({ by: "month", dir: "x" }))
          .mark(rect({ h: "stock" }))
      )
    );
    check(
      "rows in one cell of a key do not differ along it",
      monthBar === undefined,
      monthBar
    );

    // A tiling's note reaches the render's list, and strict throws it.
    const perWarehouse = typed(
      [
        { warehouse: "A", stock: 4 },
        { warehouse: "B", stock: 6 },
      ],
      { keys: { warehouse: {} } }
    );
    const tiled = () =>
      chart(perWarehouse)
        .flow(tile({ by: "warehouse", size: "stock" }))
        .mark(rect());
    const tileNotes = await layoutOf(tiled());
    check(
      "a tiling's assumed-sum note is on the render's list",
      tileNotes.diagnostics.some(
        (d: any) =>
          d.code === "assumed-sum" && d.site === `tile({ by: "warehouse" })`
      ),
      tileNotes.diagnostics
    );
    const tileStrict = await errorOf(() => layoutOf(tiled(), true));
    check(
      "strict throws a tiling's note",
      has(tileStrict, `error[assumed-sum] at tile({ by: "warehouse" })`),
      tileStrict
    );

    check(
      "a mean whose weights add to 0 has no value",
      combine(Merge.mean({ weight: "w" }), [5, 7], [0, 0]) === undefined
    );

    // A table reference's entry with no traits keeps the type a host's
    // decode attached to the rows, and a host's HasInteger declares nothing.
    const time = Unit.time().type;
    const decoded = setColumnTypes(
      [
        { k: "a", t: 0, n: 1 },
        { k: "b", t: 1, n: 2 },
      ],
      { k: { HasInteger: {} }, t: time, n: { HasInteger: {} } }
    );
    const kept = getColumnTypes(
      typedRows(decoded, {
        type: "table",
        id: "t0",
        keys: { k: {}, t: {} },
        values: { n: { HasUnit: { unit: "items" } } },
      })
    );
    check(
      "a reference's key typed {} keeps the type its decode attached",
      JSON.stringify(kept?.k) === `{"HasInteger":{}}` &&
        JSON.stringify(kept?.t) === JSON.stringify(time),
      kept
    );
    check(
      "a reference's typed entry replaces the decode's type",
      JSON.stringify(kept?.n) === `{"HasUnit":{"unit":"items"}}`,
      kept
    );

    // In typed itself, every entry replaces what an earlier typed declared,
    // {} included.
    const once = typed(
      [
        { a: "x", month: 1 },
        { a: "y", month: 2 },
      ],
      { keys: { a: {} }, values: { month: { merge: Merge.max } } }
    );
    const retyped = await errorOf(() =>
      typed(once, { keys: { a: {}, month: {} } })
    );
    check(
      "a value retyped as a key with {} drops its merge",
      retyped === undefined &&
        JSON.stringify(
          getColumnTypes(typed(once, { keys: { a: {}, month: {} } }))?.month
        ) === "{}",
      retyped
    );
    const unitDropped = getColumnTypes(
      typed(typed(once, { values: { month: Items } }), {
        values: { month: {} },
      })
    )?.month;
    check(
      "a value retyped {} drops its earlier unit",
      JSON.stringify(unitDropped) === "{}",
      unitDropped
    );

    // Merge.max and Merge.min are Math.max and Math.min.
    check(
      "Merge.max compares numeric text as numbers",
      combine(Merge.max, ["10", "9"] as any) === 10 &&
        combine(Merge.min, ["10", "9"] as any) === 9
    );
    check(
      "Merge.max and Merge.min are NaN when any entry is",
      [
        [NaN, 1],
        [1, NaN],
      ].every(
        (v) =>
          Number.isNaN(combine(Merge.max, v)) &&
          Number.isNaN(combine(Merge.min, v))
      )
    );
    check(
      "Merge.max of a long list does not spread it",
      combine(
        Merge.max,
        Array.from({ length: 200_000 }, (_, i) => i)
      ) === 199_999
    );

    // A position over a value draws its merge, as a size does; an
    // undeclared number takes the mean.
    const northSold = rows.filter((r) => r.warehouse === "North").slice(0, 2);
    const soldY = getValue(
      inferPos(
        "sold",
        typed(northSold, { keys, values: { sold: Items } })
      ) as any
    );
    check("y over two months of a sum is their sum", soldY === 400, soldY);
    const highY = getValue(
      inferPos(
        "high",
        typed(
          highs().filter((r: any) => r.station === "A"),
          {
            keys: { station: {}, day: {} },
            values: { high: { merge: Merge.max } },
          }
        )
      ) as any
    );
    check("y over two days of a Merge.max is their max", highY === 20, highY);
    const plainY = getValue(inferPos("sold", northSold) as any);
    check("y over an undeclared number is the mean", plainY === 200, plainY);
    check(
      "a column typed only by a decode is undeclared",
      !isDeclaredValue(
        { keys: ["k"], values: [], types: getColumnTypes(decoded)! },
        "n"
      )
    );
  }

  console.log("\n# a declared value is one typed's values names");
  {
    // A Date column gets a time by inference, and is not named in values:
    // a mark over several rows draws its mean, as for an undeclared number.
    const day = (d: number) => new Date(Date.UTC(2026, 0, d));
    const taskRows = [
      { region: "N", task: "a", start: day(1) },
      { region: "S", task: "a", start: day(3) },
      { region: "N", task: "b", start: day(5) },
      { region: "S", task: "b", start: day(9) },
    ];
    const tasks = typed(taskRows, { keys: { region: {}, task: {} } });
    const startsOf = async (data: unknown[]) => {
      const c = chart(data)
        .flow(spread({ by: "task", dir: "y" }))
        .mark(rect({ x: "start", w: 10 }));
      const error = await errorOf(() => layoutOf(c));
      if (error !== undefined) return error;
      return items(await c.toDisplayList({ w: 400, h: 300, axes: false }))
        .filter((i) => i.kind === "rect")
        .map((i) => i.x!);
    };
    const inferred = await startsOf(tasks);
    const plain = await startsOf(
      taskRows.map((r) => ({ ...r, start: r.start.getTime() }))
    );
    check(
      "an inferred time is undeclared, and a position draws its mean",
      Array.isArray(inferred) &&
        JSON.stringify(inferred) === JSON.stringify(plain),
      { inferred, plain }
    );
    const meanX = getValue(
      inferPos(
        "start",
        await applySchema(
          typed(taskRows.slice(0, 2), { keys: { region: {}, task: {} } })
        )
      ) as any
    );
    check(
      "x over an inferred time is the mean",
      meanX === Date.UTC(2026, 0, 2),
      meanX
    );
    // The same column from a host: its decode types it a time, and the
    // reference names only the keys.
    const fromHost = typedRows(
      setColumnTypes(
        taskRows.map((r) => ({ ...r, start: r.start.getTime() })),
        { start: Unit.time().type }
      ),
      { type: "table", id: "t0", keys: { region: {}, task: {} } }
    );
    check(
      "a decoded time is undeclared",
      !isDeclaredValue(tableOfData(fromHost), "start")
    );
    const hostStarts = await startsOf(fromHost);
    check(
      "a position over a decoded time draws its mean",
      JSON.stringify(hostStarts) === JSON.stringify(plain),
      { hostStarts, plain }
    );

    // A value named with {} is declared, and sums by default.
    const named = typed(
      rows.filter((r) => r.warehouse === "North").slice(0, 2),
      {
        keys: { warehouse: {}, month: {} },
        values: { sold: {} },
      }
    );
    check(
      "values: { sold: {} } declares sold",
      isDeclaredValue(tableOfData(named), "sold") &&
        isDeclaredValue(tableOfData(await applySchema(named)), "sold")
    );
    const namedY = getValue(inferPos("sold", await applySchema(named)) as any);
    check("y over a {} value draws its sum", namedY === 400, namedY);
    // Retyping keeps the declared values, and a key left out by new keys
    // stays declared, its type kept, as Python's typed keeps it.
    const rekeyed = typed(named, { keys: { warehouse: {}, region: {} } });
    check(
      "new keys keep the values and declare a key they leave out",
      isDeclaredValue(tableOfData(rekeyed), "sold") &&
        isDeclaredValue(tableOfData(rekeyed), "month")
    );
    // A split leaf keeps the declared values.
    const leaf = copyColumnTypes([named[0], named[1]], named);
    check(
      "a split leaf keeps the declared values",
      isDeclaredValue(tableOfData(leaf), "sold")
    );

    // The wire writes only the declared values, so a round trip keeps
    // declared and undeclared apart.
    const wire = typesToWire(tasks);
    check(
      "an inferred time is not written under values",
      wire.values === undefined &&
        JSON.stringify(wire.keys) === `{"region":{},"task":{}}`,
      wire
    );
    const hostWire = typesToWire(fromHost);
    check(
      "a decoded time is not written under values",
      hostWire.values === undefined,
      hostWire
    );
    const mixed = typed(taskRows, {
      keys: { region: {}, task: {} },
      values: { n: {}, u: Items },
    });
    const mixedWire = typesToWire(mixed);
    const back = typedRows(
      taskRows.map((r) => ({ ...r })),
      { type: "table", id: "t0", ...mixedWire }
    );
    check(
      "a round trip keeps the named values declared and no other",
      JSON.stringify(Object.keys(mixedWire.values ?? {})) === `["n","u"]` &&
        isDeclaredValue(tableOfData(back), "n") &&
        isDeclaredValue(tableOfData(back), "u") &&
        !isDeclaredValue(tableOfData(back), "start"),
      mixedWire
    );
  }

  console.log("\n# a map's values are undeclared");
  {
    // stock is Merge.none along month: the bare column is refused. A map's
    // values are in no declared unit, so they add only by assumption, which
    // a column with a declared unit does not leave room for.
    const sized = (h: any) =>
      chart(inventory())
        .flow(spread({ by: "warehouse", dir: "x" }))
        .mark(rect({ h }));
    const bare = await errorOf(() => layoutOf(sized("stock")));
    check(
      "a size over bare stock is refused",
      has(bare, "error[cannot-combine]"),
      bare
    );
    const twice = (v: number) => v * 2;
    const heightOf = (values: any, h: any) =>
      errorOf(() =>
        layoutOf(
          chart(typed([{ v: 20 }, { v: 70 }], { values })).mark(rect({ h }))
        )
      );
    for (const [name, unit] of [
      ["does not add", Unit("%", { traits: [] })],
      ["is points", Unit("°C", { traits: [Trait.point()] })],
      ["adds", Items],
    ]) {
      const implicit = await heightOf({ v: unit }, field("v").map(twice));
      const written = await heightOf({ v: unit }, field("v").map(twice).sum());
      check(
        `a size over a map of a column whose unit ${name} is refused, as .sum() is`,
        has(implicit, "whose unit is not declared, so they cannot be summed") &&
          implicit.split(" sums ")[1] === written?.split(" sums ")[1],
        [implicit, written]
      );
      const declared = await heightOf(
        { v: unit },
        field("v").map(twice, { unit: Items })
      );
      check(
        "unless the map declares one that adds",
        declared === undefined,
        declared
      );
    }
    const plainMap = await heightOf({}, field("v").map(twice));
    check(
      "a map of a column with no unit sums",
      plainMap === undefined,
      plainMap
    );
    // The same table, its stock declared in no unit.
    const unitless = () => typed(inventory(), { values: { stock: {} } });
    const sizedMap = () =>
      chart(unitless())
        .flow(spread({ by: "warehouse", dir: "x" }))
        .mark(rect({ h: field("stock").map(twice) }));
    const mappedHs = await heights(sizedMap());
    check(
      "a size over a map of stock draws the sum",
      mappedHs.length === 2 && close(mappedHs[1] / mappedHs[0], 1200 / 2100),
      mappedHs
    );
    const notes = (await layoutOf(sizedMap())).diagnostics;
    check(
      "it records one assumed-sum note that names the map",
      notes.length === 1 &&
        notes[0].code === "assumed-sum" &&
        has(
          String(notes[0].message),
          '`field("stock").map(...)` computes new values'
        ),
      notes
    );
    const strict = await errorOf(() => layoutOf(sizedMap(), true));
    check(
      "strict makes the note an error",
      has(strict, "error[assumed-sum]"),
      strict
    );
  }

  console.log("\n# a column on a loop (Trait.cyclic())");
  {
    const Degrees = Unit("°", {
      domain: Domain.continuous({ min: 0, max: 360 }),
      traits: [Trait.cyclic()],
    });
    const Compass = Unit({
      domain: Domain.discrete(["N", "E", "S", "W"]),
      traits: [Trait.cyclic()],
    });
    const wind = [
      { site: "A", hour: 1, at: "N", from: 350, speed: 1 },
      { site: "A", hour: 2, at: "E", from: 10, speed: 3 },
      { site: "B", hour: 1, at: "N", from: 80, speed: 2 },
      { site: "B", hour: 2, at: "E", from: 100, speed: 5 },
    ];
    const merged = (merge: any, extra: any = {}) =>
      typed(wind, {
        keys: { site: {}, hour: {} },
        values: { from: { unit: Degrees, merge }, at: Compass, ...extra },
      });
    /** The y pixel of each site's dot at its `y`. */
    const dots = async (data: any, y: any) =>
      items(
        await chart(data)
          .flow(spread({ by: "site", dir: "x" }))
          .mark(circle({ y, r: 3 }))
          .toDisplayList({ w: 400, h: 360, axes: false })
      )
        .filter((i) => i.kind === "ellipse")
        .map((i) => i.cy as number);
    /** The value at site A, from where its dot is: the column's domain, 0 to
     *  360, and site B's 90 say how many pixels a degree is. */
    const means: Record<string, () => Promise<number[]>> = {
      "Merge.mean": () => dots(merged(Merge.mean), "from"),
      "field().mean()": () =>
        dots(typed(wind, { values: { from: Degrees } }), field("from").mean()),
    };
    for (const [name, draw] of Object.entries(means)) {
      const [a, b] = await draw();
      check(
        `${name} of 350 and 10 is 0, a quarter of the axis from 90`,
        close((a - b) / 360, 0.25, 0.02),
        [a, b]
      );
    }
    const cancel = await errorOf(() =>
      dots(
        typed(
          [
            { site: "A", from: 0 },
            { site: "A", from: 180 },
          ],
          { values: { from: Degrees } }
        ),
        field("from").mean()
      )
    );
    check(
      "directions that cancel have no mean",
      has(cancel, '"from"', "has no mean here", "0, 180 cancel out"),
      cancel
    );
    const refused: Record<string, [() => unknown, string]> = {
      "Merge.max": [() => dots(merged(Merge.max), "from"), "no largest"],
      "Merge.min": [() => dots(merged(Merge.min), "from"), "no largest"],
      "Merge.sum": [() => dots(merged(Merge.sum), "from"), "Merge.sum"],
      "field().median()": [
        () => dots(merged(Merge.mean), field("from").median()),
        "Use .mean(), the mean direction.",
      ],
      "field().sum()": [
        () =>
          dots(typed(wind, { values: { from: Degrees } }), field("from").sum()),
        "do not add up",
      ],
    };
    for (const [name, [draw, says]] of Object.entries(refused)) {
      const message = await errorOf(draw);
      check(`${name} is refused`, has(message, says), message);
    }
    const last = await errorOf(() =>
      chart(
        typed(wind, {
          keys: { site: {}, at: Compass },
          values: { speed: { merge: { at: Merge.last, site: Merge.mean } } },
        })
      )
        .flow(spread({ by: "site", dir: "x" }))
        .mark(rect({ h: "speed" }))
        .toDisplayList({ w: 400, h: 300 })
    );
    check(
      "Merge.last along a loop has no last",
      has(last, "is a loop (Trait.cyclic()), which has no first or last."),
      last
    );
    const along = await errorOf(() =>
      chart(
        typed(wind.slice(0, 2), {
          keys: { at: Compass },
          values: { speed: Unit("m/s") },
        })
      )
        .flow(spread({ by: "at", dir: "x" }))
        .mark(circle({ y: "speed", r: 3 }))
        .toDisplayList({ w: 400, h: 300 })
    );
    check("marks spread along a cyclic key draw", along === undefined, along);
    // A unit's name beside its definition is in that unit, loop and all.
    const named = (merge: any) =>
      errorOf(() =>
        typed(
          wind.map((d) => ({ ...d, gust: d.from })),
          {
            keys: { site: {}, hour: {} },
            values: { from: Degrees, gust: { unit: "°", merge } },
          }
        )
      );
    for (const merge of [Merge.max, Merge.min]) {
      const e = await named(merge);
      check(
        `Merge.${merge.kind} of a column in a loop's unit by name is refused`,
        has(e, "has no largest or smallest"),
        e
      );
    }
    const byName = await errorOf(() =>
      typed(wind, {
        keys: { site: {}, hour: "°" },
        values: { from: Degrees, speed: { merge: { hour: Merge.last } } },
      })
    );
    check(
      "and so is Merge.last along such a key",
      has(byName, "is a loop (Trait.cyclic()), which has no first or last."),
      byName
    );
  }

  report();
}

main();
