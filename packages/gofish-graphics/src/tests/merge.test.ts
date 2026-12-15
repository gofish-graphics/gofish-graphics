/**
 * Merges on `typed` data (#984): the `Merge` family, a value's `merge` and
 * `per`, the checks `typed` runs on them, `Merge.constant` against the rows,
 * the resolver step 4 reads (`mergeAlong`, `mergesAlongKeys`) on the
 * proposal's inventory, budget and jobs tables, the fold (`combine`), and
 * the merges riding the table reference in both directions.
 *
 * Run: `pnpm build && tsx src/tests/merge.test.ts` (wired as
 * `pnpm test:merge`). The round trip imports from `dist`, as the other
 * rendering tests do.
 */

// @ts-ignore -- dist may not exist at typecheck time; the test script builds first.
import * as GoFish from "../../dist/index.js";
import { Frontend } from "gofish-ir";
import {
  applySchema,
  getColumnTypes,
  typed,
  Cell,
  Unit,
} from "../ast/schema";
import { combine, mergeAlong, mergesAlongKeys } from "../ast/merge";
import * as Merge from "../families/merge";
import * as Calendar from "../families/calendar";
import * as Domain from "../families/domain";
import * as Trait from "../families/trait";
import { typedRows } from "../serialize/registry";

declare const process: { exit(code: number): never };

let passed = 0;
let failed = 0;
function check(name: string, ok: boolean, detail?: string): void {
  if (ok) {
    passed += 1;
    console.log(`  ok  ${name}`);
  } else {
    failed += 1;
    console.error(`  FAIL ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

async function errorOf(fn: () => unknown): Promise<string | undefined> {
  try {
    await fn();
    return undefined;
  } catch (e) {
    return (e as Error).message;
  }
}

/** Check that `fn` throws a message holding every part of `parts`. */
async function throws(
  name: string,
  fn: () => unknown,
  ...parts: string[]
): Promise<void> {
  const message = await errorOf(fn);
  check(
    name,
    message !== undefined && parts.every((p) => message.includes(p)),
    message ?? "did not throw"
  );
}

const same = (a: unknown, b: unknown): boolean =>
  JSON.stringify(a) === JSON.stringify(b);

const Items = Unit("items", { traits: [Trait.summable()] });
const USD = Unit("USD", { traits: [Trait.summable()] });
const People = Unit("people", { traits: [Trait.summable()] });
const Celsius = Unit("°C");
const Warehouse = Unit({
  domain: Domain.discrete(["North", "South", "East"]),
});

const inventoryRows = [
  { warehouse: "North", month: "2026-01", stock: 400, sold: 100, price: 10 },
  { warehouse: "North", month: "2026-02", stock: 300, sold: 300, price: 12 },
  { warehouse: "North", month: "2026-03", stock: 350, sold: 90, price: 11 },
  { warehouse: "South", month: "2026-01", stock: 200, sold: 50, price: 8 },
  { warehouse: "South", month: "2026-02", stock: 250, sold: 50, price: 9 },
  { warehouse: "South", month: "2026-03", stock: 150, sold: 30, price: 8 },
];

const inventory = typed(inventoryRows, {
  keys: { warehouse: Warehouse, month: Cell([Calendar.year, Calendar.month]) },
  values: {
    sold: { unit: Items },
    stock: { unit: Items, merge: { month: Merge.none("overlapping") } },
    price: { unit: "USD/items", per: "sold" },
  },
});

const budgetRows = [
  { department: "Parks", item: "staff", amount: 600, dept_total: 1000, share: 60 },
  { department: "Parks", item: "supplies", amount: 400, dept_total: 1000, share: 40 },
  { department: "Roads", item: "staff", amount: 900, dept_total: 3000, share: 30 },
  { department: "Roads", item: "supplies", amount: 2100, dept_total: 3000, share: 70 },
];

const budget = typed(budgetRows, {
  keys: { department: {}, item: {} },
  values: {
    amount: { unit: USD },
    dept_total: { unit: USD, merge: { item: Merge.constant } },
    share: { unit: "percent", per: "dept_total" },
  },
});

const jobsRows = [
  { industry: "A", month: "2026-01", unemployed: 6, labor_force: 160, rate: 3.75 },
  { industry: "A", month: "2026-02", unemployed: 7, labor_force: 164, rate: 4.27 },
];

const jobs = typed(jobsRows, {
  keys: { industry: {}, month: Cell([Calendar.year, Calendar.month]) },
  values: {
    unemployed: { unit: People, merge: { month: Merge.mean } },
    labor_force: { unit: People, merge: { month: Merge.mean } },
    rate: { unit: "people/people", per: "labor_force" },
  },
});

async function main(): Promise<void> {
  console.log("\n# the Merge family");
  check("Merge.sum is a value", same(Merge.sum, { kind: "sum" }));
  check("Merge.max is Merge.max()", same(Merge.max, Merge.max()));
  check(
    "Merge.mean({ weight }) sets its weight",
    same(Merge.mean({ weight: "sold" }), { kind: "mean", weight: "sold" })
  );
  check("a bare Merge.mean has no weight", same(Merge.mean, { kind: "mean" }));
  check("Merge.none is a value", same(Merge.none, { kind: "none" }));
  check(
    'Merge.none("overlapping") takes its reason as an argument',
    same(Merge.none("overlapping"), { kind: "none", reason: "overlapping" })
  );
  check(
    'Merge.none("holistic")',
    same(Merge.none("holistic"), { kind: "none", reason: "holistic" })
  );
  check(
    "every member is a Merge of the family's table",
    [
      Merge.sum,
      Merge.max,
      Merge.min,
      Merge.first,
      Merge.last,
      Merge.constant,
      Merge.mean(),
      Merge.mean({ weight: "w" }),
      Merge.none(),
      Merge.none("overlapping"),
    ].every((m) => {
      try {
        Frontend.checkStrategy("Merge", { ...m }, "m");
        return true;
      } catch {
        return false;
      }
    })
  );

  console.log("\n# merge and per are stored as written");
  {
    const t = getColumnTypes(inventory)!;
    check(
      "a bare kind is stored as its value",
      same(t.stock.HasMerge, {
        merge: { month: { kind: "none", reason: "overlapping" } },
      }) && typeof (t.stock.HasMerge!.merge as any).month === "object"
    );
    check("per is stored as written", same(t.price.HasPer, { per: "sold" }));
    const one = typed(budgetRows, {
      keys: { department: {}, item: {} },
      values: { amount: { unit: USD, merge: Merge.max } },
    });
    check(
      "one Merge is stored as one, not spread over the keys",
      same(getColumnTypes(one)!.amount.HasMerge, { merge: { kind: "max" } })
    );
  }

  console.log("\n# the resolver: inventory");
  check(
    "sold sums along both keys (the default)",
    same(mergesAlongKeys(inventory, "sold"), {
      warehouse: { kind: "sum" },
      month: { kind: "sum" },
    })
  );
  check(
    "stock sums along warehouse, none along month",
    same(mergesAlongKeys(inventory, "stock"), {
      warehouse: { kind: "sum" },
      month: { kind: "none", reason: "overlapping" },
    })
  );
  check(
    "price per sold: the mean weighted by sold along both keys",
    same(mergesAlongKeys(inventory, "price"), {
      warehouse: { kind: "mean", weight: "sold" },
      month: { kind: "mean", weight: "sold" },
    })
  );
  check(
    "mergeAlong gives one key's",
    same(mergeAlong(inventory, "stock", "month"), {
      kind: "none",
      reason: "overlapping",
    })
  );
  {
    // January's price across warehouses: (100·10 + 50·8) / 150 ≈ 9.33.
    const jan = combine(
      mergeAlong(inventory, "price", "warehouse"),
      [10, 8],
      [100, 50]
    ) as number;
    check(
      "January's price is 9.33, not 9.00",
      Math.abs(jan - 1400 / 150) < 1e-12,
      String(jan)
    );
  }

  console.log("\n# the resolver: budget");
  check(
    "share per dept_total: weighted mean along department, sum along item",
    same(mergesAlongKeys(budget, "share"), {
      department: { kind: "mean", weight: "dept_total" },
      item: { kind: "sum" },
    })
  );
  check(
    "Parks's shares add to 100 along item",
    combine(mergeAlong(budget, "share", "item"), [60, 40]) === 100
  );
  check(
    "staff's share along department is 37.5, not 45",
    combine(
      mergeAlong(budget, "share", "department"),
      [60, 30],
      [1000, 3000]
    ) === 37.5
  );
  check(
    "dept_total is constant along item and sums along department",
    same(mergesAlongKeys(budget, "dept_total"), {
      department: { kind: "sum" },
      item: { kind: "constant" },
    })
  );

  console.log("\n# the resolver: jobs (unemployment)");
  check(
    "rate per labor_force: the mean weighted by labor_force along both keys",
    same(mergesAlongKeys(jobs, "rate"), {
      industry: { kind: "mean", weight: "labor_force" },
      month: { kind: "mean", weight: "labor_force" },
    })
  );
  {
    const both = combine(
      mergeAlong(jobs, "rate", "month"),
      [6 / 160, 7 / 164],
      [160, 164]
    ) as number;
    check(
      "the two months' rate is 6.5 / 162",
      Math.abs(both - 6.5 / 162) < 1e-12,
      String(both)
    );
  }

  console.log("\n# per: a bottom that is neither a sum, a mean nor constant");
  {
    const t = typed(budgetRows, {
      keys: { department: {}, item: {} },
      values: {
        amount: { unit: USD, merge: { item: Merge.max } },
        share: { per: "amount" },
      },
    });
    check(
      "its ratio has no merge there",
      same(mergeAlong(t, "share", "item"), { kind: "none" }) &&
        same(mergeAlong(t, "share", "department"), {
          kind: "mean",
          weight: "amount",
        })
    );
  }

  console.log("\n# the resolver's errors");
  await throws(
    "a key that is not a key",
    () => mergeAlong(inventory, "sold", "day"),
    `"day" is not a key`
  );
  await throws(
    "a key is not combined",
    () => mergeAlong(inventory, "month", "warehouse"),
    `"month" is a key`
  );
  await throws(
    "data without keys",
    () => mergeAlong(typed(inventoryRows, {}), "sold", "month"),
    "declares no keys"
  );

  console.log("\n# combine");
  check("sum", combine(Merge.sum, [1, 2, null, 3]) === 6);
  check("sum of nothing is 0", combine(Merge.sum, []) === 0);
  check("max", combine(Merge.max, [1, 5, 3]) === 5);
  check("min", combine(Merge.min, [4, 2, 3]) === 2);
  check("first, in the key's order", combine(Merge.first, [null, 7, 8]) === 7);
  check("last, in the key's order", combine(Merge.last, [7, 8, null]) === 8);
  check("constant", combine(Merge.constant, [4, 4]) === 4);
  check("a bare mean is the plain mean", combine(Merge.mean, [10, 20]) === 15);
  check(
    "a weighted mean leaves out an entry with no weight",
    combine(Merge.mean({ weight: "w" }), [10, 20], [1, null]) === 10
  );
  check("a mean of nothing", combine(Merge.mean, []) === undefined);
  await throws(
    "none refuses, with its reason",
    () => combine(Merge.none("overlapping"), [1, 2]),
    "more than one cell"
  );
  await throws(
    "constant over entries that differ",
    () => combine(Merge.constant, [1, 2]),
    "differ"
  );
  await throws(
    "a weighted mean needs its weights",
    () => combine(Merge.mean({ weight: "w" }), [1, 2]),
    "weight"
  );

  console.log("\n# typed checks merge and per");
  const keys = { department: {}, item: {} };
  await throws(
    "merge names a key",
    () =>
      typed(budgetRows, {
        keys,
        values: { dept_total: { merge: { itme: Merge.constant } } },
      }),
    `typed: column "dept_total" has a merge along "itme", which is not a key`
  );
  await throws(
    "merge by key needs keys",
    () =>
      typed(budgetRows, {
        values: { dept_total: { merge: { item: Merge.constant } } },
      }),
    "declares no keys"
  );
  await throws(
    "per names a value column",
    () => typed(budgetRows, { keys, values: { share: { per: "dept" } } }),
    `per "dept", which is not a column`
  );
  await throws(
    "per does not name a key",
    () => typed(budgetRows, { keys, values: { share: { per: "item" } } }),
    `per "item", which is a key`
  );
  await throws(
    "a weight names a value column",
    () =>
      typed(budgetRows, {
        keys,
        values: { share: { merge: Merge.mean({ weight: "costs" }) } },
      }),
    `the weight "costs", which is not a column`
  );
  await throws(
    "per and merge on one value",
    () =>
      typed(budgetRows, {
        keys,
        values: { share: { per: "amount", merge: Merge.max } },
      }),
    "both per and merge"
  );
  await throws(
    "a per chain that loops",
    () =>
      typed(budgetRows, {
        keys,
        values: { share: { per: "amount" }, amount: { per: "share" } },
      }),
    "which loops"
  );
  await throws(
    "a column is not its own per",
    () => typed(budgetRows, { keys, values: { share: { per: "share" } } }),
    "which loops"
  );
  await throws(
    "a key takes no merge",
    () =>
      typed(budgetRows, {
        keys: { department: {}, item: { merge: Merge.max } as any },
      }),
    `column "item" is a key, and has merge`
  );
  await throws(
    "Merge.first needs an ordered key",
    () =>
      typed(budgetRows, {
        keys,
        values: { amount: { unit: USD, merge: { item: Merge.first } } },
      }),
    `is Merge.first along "item", and "item" has no order`
  );
  await throws(
    "Merge.last along the parts of a cycle",
    () =>
      typed(inventoryRows, {
        keys: { warehouse: {}, month: Cell(Calendar.month) },
        values: { stock: { unit: Items, merge: { month: Merge.last } } },
      }),
    `"month" has no order`
  );
  check(
    "Merge.last along months of the time line, a time, amounts, ordered levels",
    (await errorOf(() => {
      typed(inventoryRows, {
        keys: { warehouse: {}, month: Cell([Calendar.year, Calendar.month]) },
        values: { stock: { unit: Items, merge: { month: Merge.last } } },
      });
      typed(inventoryRows, {
        keys: { warehouse: {}, month: Unit.time() },
        values: { stock: { unit: Items, merge: { month: Merge.last } } },
      });
      typed([{ year: 2025, v: 1 }], {
        keys: { year: Unit("year") },
        values: { v: { merge: Merge.first } },
      });
      typed([{ size: "S", v: 1 }], {
        keys: {
          size: Unit({
            domain: Domain.discrete(["S", "M"]),
            traits: [Trait.ordered()],
          }),
        },
        values: { v: { merge: Merge.first } },
      });
    })) === undefined
  );
  check(
    "one Merge.first with no keys declared checks no key yet",
    (await errorOf(() =>
      typed(budgetRows, { values: { amount: { merge: Merge.first } } })
    )) === undefined
  );
  await throws(
    "Merge.max needs ordered values",
    () =>
      typed([{ k: "a", grade: "low" }], {
        keys: { k: {} },
        values: {
          grade: {
            unit: Unit({ domain: Domain.discrete(["low", "high"]) }),
            merge: Merge.max,
          },
        },
      }),
    "its levels have no order"
  );
  check(
    "Merge.max over numbers and over ordered levels",
    (await errorOf(() => {
      typed([{ k: "a", t: 3 }], {
        keys: { k: {} },
        values: { t: { unit: Celsius, merge: Merge.max } },
      });
      typed([{ k: "a", grade: "low" }], {
        keys: { k: {} },
        values: {
          grade: {
            unit: Unit({
              domain: Domain.discrete(["low", "high"]),
              traits: [Trait.ordered()],
            }),
            merge: Merge.max,
          },
        },
      });
    })) === undefined
  );
  // A default sum is checked where something sums the value
  // (mergeChecks.test.ts), not at typed().
  check(
    "the default sum along a key is not checked at typed()",
    (await errorOf(() =>
      typed([{ station: "A", day: 1, t: 3 }], {
        keys: { station: {}, day: {} },
        values: { t: { unit: Celsius, merge: { day: Merge.max } } },
      })
    )) === undefined
  );
  await throws(
    "a written Merge.sum too, with no keys declared",
    () =>
      typed([{ t: 3 }], { values: { t: { unit: Celsius, merge: Merge.sum } } }),
    `is Merge.sum`,
    `does not add up`
  );
  check(
    "a time is typed, though it does not sum",
    (await errorOf(() =>
      typed([{ k: "a", at: "2026-01-01" }], {
        keys: { k: {} },
        values: { at: Unit.time() },
      })
    )) === undefined
  );
  check(
    "a non-sum merge along every key needs no sum",
    (await errorOf(() =>
      typed([{ station: "A", day: 1, t: 3 }], {
        keys: { station: {}, day: {} },
        values: {
          t: {
            unit: Celsius,
            merge: { day: Merge.max, station: Merge.mean },
          },
        },
      })
    )) === undefined
  );
  check(
    "a unit's name alone sums (what it can do is unknown), and so does no unit",
    (await errorOf(() =>
      typed([{ k: "a", v: 1, w: 2 }], {
        keys: { k: {} },
        values: { v: "USD", w: {} },
      })
    )) === undefined
  );
  await throws(
    "a unit's name alone reads the table's definition of it",
    () =>
      typed([{ k: "a", v: 1, w: 2 }], {
        keys: { k: {} },
        values: { v: { unit: "°C", merge: Merge.sum }, w: Celsius },
      }),
    `column "v" is Merge.sum`,
    `"°C" does not add up`
  );
  check(
    "keys left undeclared check no default",
    (await errorOf(() =>
      typed([{ t: 3 }], { values: { t: Celsius } })
    )) === undefined
  );
  await throws(
    "a merge that is not a Merge",
    () => typed(budgetRows, { keys, values: { amount: { merge: "sum" as any } } }),
    `has the merge sum`
  );
  await throws(
    "a Merge with a bad option",
    () =>
      typed(budgetRows, {
        keys,
        values: { amount: { merge: Merge.none("never" as any) } },
      }),
    "merge"
  );
  await throws(
    "a per that is not text",
    () => typed(budgetRows, { keys, values: { share: { per: 3 as any } } }),
    "per names the value column"
  );

  console.log("\n# Merge.constant against the rows");
  check(
    "the budget's dept_total is constant along item",
    (await errorOf(() => applySchema(budget))) === undefined
  );
  {
    const bad = budgetRows.map((r, i) =>
      i === 1 ? { ...r, dept_total: 900 } : r
    );
    await throws(
      "rows that agree on department differ in dept_total",
      () =>
        applySchema(
          typed(bad, {
            keys,
            values: { dept_total: { merge: { item: Merge.constant } } },
          })
        ),
      "error[merge-not-constant]",
      `"dept_total" is Merge.constant along item, but rows that agree on department differ in it`,
      `("Parks", "staff") has 1000 and ("Parks", "supplies") has 900`,
      "declared at values.dept_total.merge.item"
    );
  }
  {
    // A key of cells compares by cell: two days of one month are one cell.
    const lake = [
      { lake: "Erie", species: "perch", area: 25700 },
      { lake: "Erie", species: "walleye", area: 25700 },
      { lake: "Huron", species: "perch", area: 59600 },
    ];
    check(
      "one Merge.constant holds along every key",
      (await errorOf(() =>
        applySchema(
          typed(lake, {
            keys: { lake: {}, species: {} },
            values: { area: { merge: { species: Merge.constant } } },
          })
        )
      )) === undefined
    );
    await throws(
      "one Merge.constant along both keys: rows on one species differ",
      () =>
        applySchema(
          typed(lake, {
            keys: { lake: {}, species: {} },
            values: { area: { merge: Merge.constant } },
          })
        ),
      "Merge.constant along lake",
      "declared at values.area.merge\n"
    );
  }

  console.log("\n# merges ride the table reference, both ways");
  {
    const { chart, spread, rect } = GoFish as any;
    const rows = GoFish.typed(inventoryRows, {
      keys: {
        warehouse: {},
        month: GoFish.Cell([GoFish.Calendar.year, GoFish.Calendar.month]),
      },
      values: {
        sold: { unit: GoFish.Unit("items", { traits: [GoFish.Trait.summable()] }) },
        stock: {
          unit: "items",
          merge: { month: GoFish.Merge.none("overlapping") },
        },
        price: { per: "sold" },
      },
    });
    const doc = await chart(rows)
      .flow(spread({ by: "warehouse", dir: "x" }))
      .mark(rect({ w: 10, h: "sold" }))
      .toJSON();
    const ref = (doc.root as any).data as Frontend.TableRef;
    check(
      "toJSON writes merge and per on the value's record",
      same(ref.values?.stock?.HasMerge, {
        merge: { month: { kind: "none", reason: "overlapping" } },
      }) && same(ref.values?.price, { HasPer: { per: "sold" } }),
      JSON.stringify(ref.values)
    );
    check(
      "the document validates",
      Frontend.validate(doc).valid,
      JSON.stringify(Frontend.validate(doc).errors)
    );
    const back = typedRows(doc.tables![ref.id], ref);
    check(
      "typedRows reads them back, and the resolver reads the same merges",
      same(mergesAlongKeys(back, "stock"), mergesAlongKeys(rows, "stock")) &&
        same(mergesAlongKeys(back, "price"), mergesAlongKeys(rows, "price"))
    );
    const bad = {
      ...doc,
      root: {
        ...(doc.root as any),
        data: {
          ...ref,
          values: { stock: { HasMerge: { merge: { month: { kind: "nope" } } } } },
        },
      },
    };
    check(
      "the validator checks a merge on the wire",
      !Frontend.validate(bad).valid
    );
    await throws(
      "a wire record with a misspelled merge key",
      () =>
        typed(inventoryRows, {
          values: { stock: { HasMerge: { merges: {} } } as any },
        }),
      `"HasMerge.merges"`
    );
  }

  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
