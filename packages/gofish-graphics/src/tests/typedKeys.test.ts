/**
 * `typed`'s `keys` and `Cell(c)`, the type of a column of cells: the rows
 * must be unique on the keys (checked where the types are applied, so a key
 * of cells compares by cell), `keys: {}` declares no key and checks nothing,
 * keys left out are not declared, a column may not be both a key and a
 * value, the keys ride the table reference in both directions, and a column
 * typed `Cell(c)` draws as the column `field(x).bin(c)` gives.
 *
 * Run: `pnpm build && tsx src/tests/typedKeys.test.ts` (wired as
 * `pnpm test:typed-keys`). Rendering imports from `dist`, as the other
 * rendering tests do.
 */

// @ts-ignore -- dist may not exist at typecheck time; the test script builds first.
import * as GoFish from "../../dist/index.js";
import {
  applySchema,
  getColumnTypes,
  getTableKeys,
  typed as srcTyped,
  Cell as SrcCell,
  Unit as SrcUnit,
} from "../ast/schema";
import { typedRows } from "../serialize/registry";
import { Frontend } from "gofish-ir";
import * as SrcCalendar from "../families/calendar";
import * as SrcBinning from "../families/binning";

const {
  chart,
  spread,
  partition,
  rect,
  field,
  typed,
  Cell,
  Unit,
  Calendar,
  Serialize,
} = GoFish as any;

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

/** A display list as JSON with its render-global node ids left out. */
const drawn = (dl: any): string =>
  JSON.stringify(dl, (k, v) => (k === "id" ? undefined : v));

const inventory = [
  { warehouse: "North", month: "2026-01", sold: 100 },
  { warehouse: "North", month: "2026-02", sold: 300 },
  { warehouse: "North", month: "2026-03", sold: 90 },
  { warehouse: "South", month: "2026-01", sold: 50 },
  { warehouse: "South", month: "2026-02", sold: 50 },
  { warehouse: "South", month: "2026-03", sold: 30 },
];
const LINE_MONTH = [SrcCalendar.year, SrcCalendar.month];

async function main() {
  console.log("\n# the rows must be unique on the keys");
  {
    const ok = await errorOf(() =>
      applySchema(
        srcTyped(inventory, {
          keys: { warehouse: {}, month: SrcCell(LINE_MONTH) },
          values: { sold: SrcUnit("items") },
        })
      )
    );
    check("unique rows pass", ok === undefined, ok);

    const passengers = [
      { name: "Kelly, Mr. James", ticket: "330911" },
      { name: "Kelly, Mr. James", ticket: "363592" },
      { name: "Connolly, Miss. Kate", ticket: "330972" },
      { name: "Connolly, Miss. Kate", ticket: "370373" },
      { name: "Wilkes, Mrs. James", ticket: "363272" },
    ];
    const message = await errorOf(() =>
      applySchema(srcTyped(passengers, { keys: { name: {} } }))
    );
    check(
      "repeated keys are the keys-not-unique error, naming the keys, the " +
        "rows of each, and a column that tells them apart",
      message ===
        "error[keys-not-unique] at typed(rows, { keys })\n" +
          "  the rows are not unique on keys (name):\n" +
          '  "Kelly, Mr. James" is on 2 rows; "Connolly, Miss. Kate" is on 2 rows.\n' +
          "  declared at keys\n" +
          "  fix: add the column that tells them apart, such as ticket",
      message
    );

    const tuple = await errorOf(() =>
      applySchema(
        srcTyped([...inventory, { warehouse: "North", month: "2026-02" }], {
          keys: { warehouse: {}, month: {} },
        })
      )
    );
    check(
      "a key of two columns names the tuple",
      tuple?.includes('("North", "2026-02") is on 2 rows') === true &&
        tuple.includes("such as sold"),
      tuple
    );

    const sameCell = await errorOf(() =>
      applySchema(
        srcTyped(
          [
            { month: "2026-01-05", n: 1 },
            { month: "2026-01-20", n: 2 },
          ],
          { keys: { month: SrcCell(LINE_MONTH) } }
        )
      )
    );
    check(
      "a key of cells compares by cell: two days of January are one month",
      sameCell?.includes('"2026-01-05" is on 2 rows') === true,
      sameCell
    );

    const repeats = await errorOf(() =>
      applySchema(srcTyped([{ a: 1 }, { a: 1 }], { keys: { a: {} } }))
    );
    check(
      "rows that repeat in every column say so",
      repeats?.includes("no other column tells them apart") === true,
      repeats
    );

    const absent = await errorOf(() =>
      applySchema(srcTyped(inventory, { keys: { warehose: {} } }))
    );
    check(
      "a key no row holds is an error",
      absent === 'typed: keys names "warehose", which no row holds.',
      absent
    );

    const derived = await errorOf(() =>
      chart(inventory)
        .flow(
          GoFish.derive((d: any[]) =>
            typed([...d, d[0]], { keys: { warehouse: {}, month: {} } })
          ),
          spread({ by: "warehouse", dir: "x" })
        )
        .mark(rect({ w: 10, h: "sold" }))
        .toDisplayList({ w: 100, h: 100 })
    );
    check(
      "a derive that returns typed rows is checked too",
      derived?.startsWith("error[keys-not-unique]") === true,
      derived
    );
  }

  console.log("\n# keys: {} and keys left out");
  {
    const dup = [{ a: 1 }, { a: 1 }];
    const none = srcTyped(dup, { keys: {} });
    check(
      "keys: {} declares no key column",
      JSON.stringify(getTableKeys(none)) === "[]"
    );
    const applied = await applySchema(none);
    check(
      "keys: {} checks nothing, and the applied rows keep it",
      JSON.stringify(getTableKeys(applied)) === "[]"
    );
    const left = srcTyped(dup, { values: { a: "pts" } });
    check("keys left out are not declared", getTableKeys(left) === undefined);
    check(
      "keys left out check nothing",
      (await errorOf(() => applySchema(left))) === undefined
    );
    const kept = srcTyped(srcTyped(inventory, { keys: { warehouse: {}, month: {} } }), {
      values: { sold: "items" },
    });
    check(
      "typing typed rows without keys keeps their keys",
      JSON.stringify(getTableKeys(kept)) === '["warehouse","month"]'
    );
  }

  console.log("\n# a column is a key or a value");
  {
    const both = await errorOf(() =>
      srcTyped(inventory, {
        keys: { warehouse: {}, month: {} },
        values: { month: "x" },
      })
    );
    check(
      "a column in both groups is an error",
      both?.startsWith('typed: "month" is in both keys and values.') === true,
      both
    );
    const later = await errorOf(() =>
      srcTyped(srcTyped(inventory, { keys: { month: {} } }), {
        values: { month: "x" },
      })
    );
    check(
      "a value over a key the rows already declare is an error too",
      later?.includes("in both keys and values") === true,
      later
    );
    const unknown = await errorOf(() =>
      srcTyped(inventory, { key: { month: {} } } as any)
    );
    check(
      "typed takes keys and values only",
      unknown?.includes('unknown option "key"') === true,
      unknown
    );
  }

  console.log("\n# Cell(c)");
  {
    const t = SrcCell(SrcCalendar.month).type;
    check(
      "a calendar Cell is cells of the cutting, and a time",
      (t.HasCells?.bin as any).unit === "month" && t.HasUnit?.zone === "UTC"
    );
    check(
      "a numeric Cell is cells and no unit",
      SrcCell(SrcBinning.step(10)).type.HasUnit === undefined
    );
    const bad = await errorOf(() => SrcCell("month" as any));
    check(
      "Cell checks its cutting as .bin does",
      bad?.includes("Cell: expected object") === true,
      bad
    );
    check(
      "Cell prints as written",
      String(SrcCell(LINE_MONTH)) === "Cell([Calendar.year, Calendar.month])",
      String(SrcCell(LINE_MONTH))
    );
    const noTime = await errorOf(() =>
      srcTyped([], {
        values: { m: { HasCells: { bin: { kind: "month" } } } as any },
      })
    );
    check(
      "a wire record of calendar cells needs its time unit",
      noTime?.includes("no time unit") === true,
      noTime
    );
  }

  console.log("\n# the keys ride the table reference");
  {
    const rows = typed(inventory, {
      keys: { warehouse: {}, month: Cell([Calendar.year, Calendar.month]) },
      values: { sold: Unit("items", { traits: [GoFish.Trait.summable()] }) },
    });
    const doc = await chart(rows)
      .flow(spread({ by: "warehouse", dir: "x" }))
      .mark(rect({ w: 10, h: "sold" }))
      .toJSON();
    const ref = (doc.root as any).data as Frontend.TableRef;
    check(
      "toJSON writes keys and values on the reference, cells as wire",
      JSON.stringify(ref.keys) ===
        JSON.stringify({
          warehouse: {},
          month: {
            HasCells: {
              bin: [
                { kind: "year", every: 1 },
                { kind: "month", every: 1 },
              ],
            },
            HasUnit: {
              unit: "instant",
              traits: {},
              difference: { unit: "duration", traits: { CanSum: {} } },
              zone: "UTC",
            },
          },
        }) && Object.keys(ref.values ?? {}).join() === "sold",
      JSON.stringify(ref)
    );
    check(
      "the document validates",
      Frontend.validate(doc).valid,
      JSON.stringify(Frontend.validate(doc).errors)
    );
    const back = typedRows(doc.tables![ref.id], ref);
    check(
      "typedRows reads the keys back",
      JSON.stringify(getTableKeys(back)) === '["warehouse","month"]' &&
        Object.keys(getColumnTypes(back)!).sort().join() ===
          "month,sold,warehouse"
    );
    const again = await chart(back)
      .flow(spread({ by: "warehouse", dir: "x" }))
      .mark(rect({ w: 10, h: "sold" }))
      .toJSON();
    check(
      "a second round trip writes the same reference",
      JSON.stringify((again.root as any).data) === JSON.stringify(ref)
    );
    const empty = await chart(typed(inventory, { keys: {} }))
      .mark(rect({ w: 10, h: "sold" }))
      .toJSON();
    check(
      "keys: {} rides the wire as {}",
      JSON.stringify((empty.root as any).data.keys) === "{}"
    );
    const none = await chart(inventory).mark(rect({ w: 10, h: "sold" })).toJSON();
    check(
      "untyped rows carry no keys",
      !("keys" in (none.root as any).data)
    );
    const built = Serialize.buildIR(doc);
    const original = chart(rows)
      .flow(spread({ by: "warehouse", dir: "x" }))
      .mark(rect({ w: 10, h: "sold" }));
    check(
      "the rebuilt chart draws as the original",
      drawn(await built.toDisplayList({ w: 200, h: 100 })) ===
        drawn(await original.toDisplayList({ w: 200, h: 100 }))
    );
  }

  console.log("\n# a column typed Cell(c) draws as field(x).bin(c)");
  {
    const monthly = [
      { month: "2026-01", sales: 120 },
      { month: "2026-02", sales: 95 },
      { month: "2026-04", sales: 140 },
    ];
    const LINE = [Calendar.year, Calendar.month];
    const yearly = [
      { month: "2024", sales: 10 },
      { month: "2026", sales: 30 },
    ];
    const byCell = (op: any, cutting: any, rows = monthly) =>
      chart(typed(rows, { keys: { month: Cell(cutting) } }), {
        axes: true,
      })
        .flow(op({ by: "month", dir: "x" }))
        .mark(rect({ h: "sales" }))
        .toDisplayList({ w: 300, h: 150 });
    const byBin = (op: any, cutting: any, rows = monthly) =>
      chart(typed(rows, { values: { month: Unit.time() } }), { axes: true })
        .flow(op({ by: field("month").bin(cutting), dir: "x" }))
        .mark(rect({ h: "sales" }))
        .toDisplayList({ w: 300, h: 150 });
    for (const [name, op, cutting, rows] of [
      ["spread, months of the line", spread, LINE, monthly],
      ["spread, months of the year", spread, Calendar.month, monthly],
      ["partition, months of the line", partition, LINE, monthly],
      ["partition, years written as years", partition, Calendar.year, yearly],
    ] as const) {
      const a = drawn(await byCell(op, cutting, rows));
      const b = drawn(await byBin(op, cutting, rows));
      check(`${name}: the same drawing`, a === b, `${a.slice(0, 300)}\n${b.slice(0, 300)}`);
    }
    const years = await errorOf(() => byCell(spread, Calendar.year));
    check(
      "a key of years over three months of one year is not unique",
      years?.includes('"2026-01" is on 3 rows') === true,
      years
    );
    const march = drawn(await byCell(spread, LINE));
    check(
      "the empty March is a cell, labeled, as for .bin",
      march.includes('"Mar 2026"'),
      march.slice(0, 300)
    );
    const cycle = await errorOf(() => byCell(partition, Calendar.month));
    check(
      "a partition over parts of a cycle names the binned key",
      cycle?.includes('field("month").bin(Calendar.month) bins into the parts of a year') === true,
      cycle
    );
    const numbers = [
      { bucket: 0, n: 3 },
      { bucket: 20, n: 5 },
    ];
    const a = drawn(
      await chart(typed(numbers, { keys: { bucket: Cell(GoFish.Binning.step(10)) } }), {
        axes: true,
      })
        .flow(spread({ by: "bucket", dir: "x" }))
        .mark(rect({ h: "n" }))
        .toDisplayList({ w: 300, h: 150 })
    );
    const b = drawn(
      await chart(numbers, { axes: true })
        .flow(spread({ by: field("bucket").bin(GoFish.Binning.step(10)), dir: "x" }))
        .mark(rect({ h: "n" }))
        .toDisplayList({ w: 300, h: 150 })
    );
    check("Cell(Binning.step(10)) draws as .bin(Binning.step(10))", a === b, `${a.slice(0, 300)}\n${b.slice(0, 300)}`);
  }

  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
