/**
 * Time (#1057): `Unit.time()`, Calendar partitions, and the
 * time axis's rows. Covers the calendar math in UTC and across a daylight
 * saving change, steps aligned to the level above, week starts, the parsing
 * of time values, Date inference, the default rows for the three target
 * mocks (daily over 14 months, hourly over 3.5 days, events over 6 years),
 * the rows option, the Temporal polyfill path, and rendered axes (labels and
 * where they sit).
 *
 * Run: `pnpm build && tsx src/tests/time.test.ts` (wired as `pnpm
 * test:time`). The rendering checks import from `dist`, like schema.test.ts.
 */

// @ts-ignore -- dist may not exist at typecheck time; the test script builds first.
import * as GoFish from "../../dist/index.js";
import {
  CalendarPartition,
  calendarPartition,
  loadTemporal,
  tickPartition,
} from "../ast/calendar";
import * as Calendar from "../families/calendar";
import {
  applySchema,
  copyColumnTypes,
  getColumnTypes,
  setColumnTypes,
  toEpochMs,
  Unit as SrcUnit,
  typed as srcTyped,
} from "../ast/schema";
import { rowLabels } from "../ast/axes/timeRows";
import { levelsFromOption } from "../ast/axes/levels";
import {
  CONTINUOUS,
  niceContinuous,
  type CONTINUOUS_TYPE,
} from "../ast/underlyingSpace";
import { interval } from "../util/interval";
import { declaredVar, INSTANT } from "../ast/measure";

/** `space` over instants read on the calendar of `zone`: a time column's
 *  measure. */
const withCalendar = (
  space: CONTINUOUS_TYPE,
  { zone }: { zone: string }
): CONTINUOUS_TYPE => ({
  ...space,
  measure: { unit: declaredVar("t", { ...INSTANT, zone }), titles: ["t"] },
});

const {
  chart,
  scatter,
  spread,
  stack,
  rect,
  field,
  line,
  circle,
  Domain,
  Trait,
  Unit,
  typed,
} = GoFish as any;
const DistCalendar = (GoFish as any).Calendar;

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
const iso = (t: number) => new Date(t).toISOString();
/** `types` without the domains (`HasDomain`) applySchema computes, for a
 *  check about the other traits. */
const withoutDomains = (types: Record<string, any> | undefined) =>
  types === undefined
    ? undefined
    : Object.fromEntries(
        Object.entries(types)
          .map(([k, { HasDomain: _, ...rest }]) => [k, rest])
          .filter(([, rest]) => Object.keys(rest).length > 0)
      );
const same = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);

/** Average character width of the non-DOM text fallback (text.tsx). */
const textWidth = (s: string) => s.length * 6;

async function main() {
  console.log("\n# the polyfill loads when Temporal is missing");
  {
    const g = globalThis as { Temporal?: unknown };
    const native = g.Temporal;
    delete g.Temporal;
    const T = await loadTemporal();
    check("loadTemporal falls back to temporal-polyfill", T !== undefined);
    check(
      "the polyfill does calendar math",
      T.PlainDate.from("2024-02-28").add({ days: 1 }).toString() ===
        "2024-02-29"
    );
    if (native !== undefined) g.Temporal = native;
  }

  console.log("\n# calendar cells in UTC");
  {
    const lo = Date.UTC(2023, 10, 15);
    const hi = Date.UTC(2024, 1, 10);
    const months = Calendar.month.cells(lo, hi, "UTC");
    check(
      "month cells meet the domain, the first starting before it",
      same(
        months.map((c) => iso(c.start).slice(0, 10)),
        ["2023-11-01", "2023-12-01", "2024-01-01", "2024-02-01"]
      )
    );
    check(
      "a cell ends where the next starts",
      months.every((c, i) => i === 0 || months[i - 1].end === c.start)
    );
    const q = Calendar.month({ every: 3 }).cells(
      lo,
      Date.UTC(2024, 11, 31),
      "UTC"
    );
    check(
      "month({ every: 3 }) starts in Jan, Apr, Jul, Oct",
      same(
        q.map((c) => c.month),
        [10, 1, 4, 7, 10]
      )
    );
    const d2 = Calendar.day({ every: 2 }).cells(
      Date.UTC(2024, 0, 29),
      Date.UTC(2024, 1, 3),
      "UTC"
    );
    check(
      "day({ every: 2 }) restarts on the 1st (a 31st is a one-day cell)",
      same(
        d2.map((c) => c.day),
        [29, 31, 1, 3]
      ) && d2[1].end - d2[1].start === 864e5
    );
    const h6 = Calendar.hour({ every: 6 }).cells(
      Date.UTC(2024, 1, 28, 1),
      Date.UTC(2024, 1, 29, 1),
      "UTC"
    );
    check(
      "hour({ every: 6 }) starts at 0, 6, 12, 18",
      same(
        h6.map((c) => c.hour),
        [0, 6, 12, 18, 0]
      )
    );
    const y5 = Calendar.year({ every: 5 }).cells(
      Date.UTC(2018, 2),
      Date.UTC(2031, 0),
      "UTC"
    );
    check(
      "year({ every: 5 }) starts on years divisible by 5",
      same(
        y5.map((c) => c.year),
        [2015, 2020, 2025, 2030]
      )
    );
    const [leap] = Calendar.hour.cells(
      Date.UTC(2024, 1, 29, 13, 30),
      Date.UTC(2024, 1, 29, 13, 30),
      "UTC"
    );
    check(
      "a cell carries its start's calendar fields as plain numbers",
      same(
        [
          leap.year,
          leap.quarter,
          leap.month,
          leap.week,
          leap.day,
          leap.hour,
          leap.minute,
          leap.second,
        ],
        [2024, 1, 2, 9, 29, 13, 0, 0]
      ) && !("zoned" in leap)
    );
    const wk = Calendar.week.cells(
      Date.UTC(2024, 0, 3),
      Date.UTC(2024, 0, 10),
      "UTC"
    );
    check(
      "weeks start on Monday by default",
      wk.every((c) => new Date(c.start).getUTCDay() === 1)
    );
    const sun = Calendar.week({ start: "sunday" }).cells(
      Date.UTC(2024, 0, 3),
      Date.UTC(2024, 0, 10),
      "UTC"
    );
    check(
      'Calendar.week({ start: "sunday" }) starts on Sunday',
      sun.every((c) => new Date(c.start).getUTCDay() === 0)
    );
    check(
      "Calendar.week is a Calendar value and a function",
      Calendar.week instanceof CalendarPartition &&
        typeof Calendar.week === "function" &&
        same(Calendar.week, { kind: "week", every: 1, start: "monday" })
    );
    check(
      "Calendar values write their wire form",
      same(Calendar.hour({ every: 6 }), { kind: "hour", every: 6 })
    );
    check(
      "the wire form reads back",
      same(
        calendarPartition({ kind: "month", every: 3 }, "x"),
        Calendar.month({ every: 3 })
      )
    );
    check(
      "a step below 1 is an error",
      (await errorOf(() => Calendar.month({ every: 0 })))?.includes("every") ===
        true
    );
  }

  console.log("\n# calendar cells in a zone with daylight saving");
  {
    const zone = "America/New_York";
    // 2024-03-10 is 23 hours long in New York; 2024-11-03 is 25.
    const days = Calendar.day.cells(
      Date.UTC(2024, 2, 9, 12),
      Date.UTC(2024, 2, 11, 12),
      zone
    );
    check(
      "a day starts at local midnight",
      days.every((c) => c.hour === 0 && c.minute === 0)
    );
    check(
      "the spring-forward day lasts 23 hours",
      (days[1].end - days[1].start) / 36e5 === 23
    );
    const fall = Calendar.day.cells(
      Date.UTC(2024, 10, 3, 12),
      Date.UTC(2024, 10, 3, 13),
      zone
    );
    check(
      "the fall-back day lasts 25 hours",
      (fall[0].end - fall[0].start) / 36e5 === 25
    );
    check(
      "labels read in the zone",
      Calendar.hour.label(days[1], zone) === "12 AM" &&
        Calendar.day.label(days[1], zone) === "Mar 10"
    );
  }

  console.log("\n# time values");
  {
    await loadTemporal();
    check(
      "a date alone is the start of that day in the zone",
      toEpochMs("2024-03-05", "UTC", "d") === Date.UTC(2024, 2, 5) &&
        toEpochMs("2024-03-05", "America/New_York", "d") ===
          Date.UTC(2024, 2, 5, 5)
    );
    check(
      "a date-time with an offset is that instant",
      toEpochMs("2024-03-05T14:30:00Z", "America/New_York", "d") ===
        Date.UTC(2024, 2, 5, 14, 30) &&
        toEpochMs("2024-03-05T14:30:00+02:00", "UTC", "d") ===
          Date.UTC(2024, 2, 5, 12, 30)
    );
    check(
      "a date-time without an offset is wall-clock time in the zone",
      toEpochMs("2024-07-01T09:00", "America/New_York", "d") ===
        Date.UTC(2024, 6, 1, 13)
    );
    check(
      "Dates and numbers pass as their epoch ms; null stays",
      toEpochMs(new Date(5), "UTC", "d") === 5 &&
        toEpochMs(7, "UTC", "d") === 7 &&
        toEpochMs(null, "UTC", "d") === null
    );
    const bad = await errorOf(() => toEpochMs("March 5", "UTC", "when"));
    check(
      "a value that is no time is a loud error naming the column",
      bad?.includes('column "when"') === true && bad.includes("ISO 8601"),
      bad
    );
  }

  console.log("\n# typing data");
  {
    const rows = [
      { when: new Date(Date.UTC(2024, 0, 1)), n: "2024-01-01", k: 1 },
    ];
    const typedRows = await applySchema(rows);
    check(
      "a Date column is inferred as a UTC time",
      same(getColumnTypes(typedRows), {
        when: {
          ...SrcUnit.time().type,
          HasDomain: { lo: Date.UTC(2024, 0, 1), hi: Date.UTC(2024, 0, 1) },
        },
        k: { HasDomain: { lo: 1, hi: 1 } },
      }),
      JSON.stringify(getColumnTypes(typedRows))
    );
    check(
      "its values become epoch ms, in copied rows",
      (typedRows[0] as any).when === Date.UTC(2024, 0, 1) &&
        rows[0].when instanceof Date
    );
    check(
      "strings and numbers are never inferred",
      typeof (typedRows[0] as any).n === "string" &&
        (typedRows[0] as any).k === 1
    );
    const declared = await applySchema(
      srcTyped(rows, {
        values: {
          n: SrcUnit.time({ zone: "Asia/Tokyo" }),
        },
      })
    );
    check(
      "a declared string column parses in its zone",
      (declared[0] as any).n === Date.UTC(2023, 11, 31, 15)
    );
    const untyped = [{ a: "x" }];
    const copied = await applySchema(untyped);
    check(
      "data with no types keeps its rows, in a copy",
      copied !== untyped &&
        copied[0] === untyped[0] &&
        getColumnTypes(copied) === undefined
    );
    const numbers = [{ a: 3, b: 1 }, { a: -2, b: "x" }, { a: null }, {}];
    const ranged = await applySchema(numbers);
    check(
      "a column of finite numbers gets its domain, missing values aside",
      same(getColumnTypes(ranged)?.a, { HasDomain: { lo: -2, hi: 3 } }),
      JSON.stringify(getColumnTypes(ranged))
    );
    check(
      "a column with another value has no domain",
      getColumnTypes(ranged)?.b === undefined &&
        getColumnTypes(numbers) === undefined
    );
    const infinite = await applySchema([{ a: 1 }, { a: Infinity }]);
    check(
      "a column with an infinite value has no domain",
      getColumnTypes(infinite)?.a === undefined
    );
    const leaf = copyColumnTypes([ranged[0]], ranged);
    check(
      "a split leaf keeps its column's domain, the same record",
      getColumnTypes(leaf)?.a?.HasDomain ===
        getColumnTypes(ranged)?.a?.HasDomain
    );
    const retyped = await applySchema(
      [{ a: 10 }, { a: 20 }],
      getColumnTypes(ranged)
    );
    check(
      "typing new rows computes their own domain, never the input's",
      same(getColumnTypes(retyped)?.a, { HasDomain: { lo: 10, hi: 20 } }),
      JSON.stringify(getColumnTypes(retyped))
    );
    const zoneErr = await errorOf(() =>
      applySchema(
        srcTyped([{ t: 1 }], {
          values: { t: SrcUnit.time({ zone: "Mars/Olympus" }) },
        })
      )
    );
    check(
      "an unknown zone is a loud error",
      zoneErr?.includes("IANA") === true,
      zoneErr
    );
  }

  console.log("\n# derive results are typed like chart data");
  {
    const input = await applySchema(
      srcTyped([{ day: "2024-01-01", n: 1 }], {
        values: {
          day: SrcUnit.time(),
        },
      })
    );
    // Run a derive operator on `data` (default `input`) and return the rows
    // its mark gets.
    const derived = async (fn: (rows: any[]) => any[], data: any = input) => {
      let seen: any;
      const mark = await GoFish.derive(fn)(async (d: any) => {
        seen = d;
        return undefined;
      });
      await mark(data);
      return seen;
    };
    const at = Date.UTC(2024, 0, 2);
    const fromJs = await derived((rows) =>
      rows.map((r) => ({ ...r, at: new Date(at) }))
    );
    check(
      "a derive's Date column is a time, in epoch ms",
      fromJs[0].at === at &&
        same(withoutDomains(getColumnTypes(fromJs)), {
          day: SrcUnit.time().type,
          at: SrcUnit.time().type,
        }),
      JSON.stringify([fromJs[0], getColumnTypes(fromJs)])
    );
    check(
      "the input's time column keeps its type and its epoch ms",
      fromJs[0].day === Date.UTC(2024, 0, 1)
    );
    // What the widget's decode hands back for a Python callback that
    // returns a tz-aware datetime column: Dates, typed with the zone.
    const fromPython = await derived((rows) =>
      setColumnTypes(
        rows.map((r) => ({ ...r, at: new Date(at) })),
        { at: SrcUnit.time({ zone: "America/New_York" }).type }
      )
    );
    const rewritten = await derived((rows) =>
      rows.map((r) => ({ ...r, day: "Mar" }))
    );
    check(
      "a derive that rewrites a date to text makes it plain text",
      rewritten[0].day === "Mar" &&
        getColumnTypes(rewritten)?.day === undefined,
      JSON.stringify([rewritten[0], getColumnTypes(rewritten)])
    );
    const annotated = await derived((rows) =>
      typed(
        rows.map((r) => ({ ...r, at: "2024-03-05" })),
        { values: { at: Unit.time({ zone: "America/New_York" }) } }
      )
    );
    check(
      "a derive that returns typed rows converts ISO strings to instants in " +
        "its zone",
      annotated[0].at === Date.UTC(2024, 2, 5, 5) &&
        getColumnTypes(annotated)?.at?.HasUnit?.zone === "America/New_York",
      JSON.stringify([annotated[0], getColumnTypes(annotated)])
    );
    const months = await applySchema(
      srcTyped(
        [
          { m: "Jan", n: 1 },
          { m: "Feb", n: 2 },
        ],
        {
          values: {
            m: SrcUnit({
              domain: Domain.discrete(["Jan", "Feb", "Mar"]),
              traits: [Trait.ordered()],
            }),
          },
        }
      )
    );
    const kept = await derived((rows) => rows.slice(1), months);
    const quarters = await derived(
      (rows) => rows.map((r) => ({ ...r, m: "Q1" })),
      months
    );
    const reordered = await derived(
      (rows) =>
        typed(
          rows.map((r) => ({ ...r, m: "Q1" })),
          {
            values: {
              m: Unit({ domain: Domain.discrete(["Q1", "Q2"]), traits: [Trait.ordered()] }),
            },
          }
        ),
      months
    );
    const flags = await derived(
      (rows) => rows.map((r) => ({ ...r, m: true })),
      months
    );
    check(
      "an ordered column keeps its order while its values are text or " +
        "numbers, even outside the levels, and loses it otherwise",
      same(getColumnTypes(kept)?.m?.HasLevels?.levels, ["Jan", "Feb", "Mar"]) &&
        same(getColumnTypes(quarters)?.m?.HasLevels?.levels, [
          "Jan",
          "Feb",
          "Mar",
        ]) &&
        getColumnTypes(flags)?.m === undefined &&
        same(getColumnTypes(reordered)?.m?.HasLevels?.levels, ["Q1", "Q2"])
    );
    const filtered = await (async () => {
      let seen: any;
      const mark = await GoFish.filter((r: any) => r.n > 0)(async (d: any) => {
        seen = d;
        return undefined;
      });
      await mark(input);
      return seen;
    })();
    check(
      "filter keeps its input's types",
      filtered[0].day === Date.UTC(2024, 0, 1) &&
        getColumnTypes(filtered)?.day?.HasUnit?.zone === "UTC"
    );
    check(
      "a typed derive result keeps its own type for its columns",
      fromPython[0].at === at &&
        getColumnTypes(fromPython)?.at?.HasUnit?.zone === "America/New_York" &&
        getColumnTypes(fromPython)?.day?.HasUnit?.zone === "UTC"
    );

    // A Date is an instant: a derive that turns a New York time's epoch ms
    // into Dates keeps the column's type, zone included.
    const ny = await applySchema(
      srcTyped([{ t: "2024-03-05T09:00", n: 1 }], {
        values: {
          t: SrcUnit.time({ zone: "America/New_York" }),
        },
      })
    );
    const nyAt = Date.UTC(2024, 2, 5, 14);
    const asDates = await derived(
      (rows) => rows.map((r) => ({ ...r, t: new Date(r.t) })),
      ny
    );
    check(
      "a derive returning Dates keeps the inherited zone, in epoch ms",
      asDates[0].t === nyAt &&
        getColumnTypes(asDates)?.t?.HasUnit?.zone === "America/New_York",
      JSON.stringify([asDates[0], getColumnTypes(asDates)])
    );
    // A missing value fits every trait, a time's included: a derive whose
    // result has a null time keeps the column's type, as Python's does.
    const withNull = await derived(
      (rows) => [
        ...rows.map((r) => ({ ...r, t: new Date(r.t) })),
        { t: null, n: 2 },
      ],
      ny
    );
    const nullFresh = await derived((rows) => [
      ...rows.map((r) => ({ ...r, at: new Date(at) })),
      { at: null },
    ]);
    check(
      "a derive result with a null time keeps the time type",
      withNull[1].t === null &&
        getColumnTypes(withNull)?.t?.HasUnit?.zone === "America/New_York" &&
        getColumnTypes(nullFresh)?.at?.HasUnit?.zone === "UTC",
      JSON.stringify([withNull, getColumnTypes(withNull), nullFresh])
    );
    const asStrings = await derived(
      (rows) => rows.map((r) => ({ ...r, t: "2024-03-05T09:00" })),
      ny
    );
    check(
      "a derive returning ISO strings does not fit the inherited time",
      asStrings[0].t === "2024-03-05T09:00" &&
        getColumnTypes(asStrings)?.t === undefined,
      JSON.stringify([asStrings[0], getColumnTypes(asStrings)])
    );
    // A derive that changes its input's rows in place and returns them is
    // typed like any other result.
    const inPlace = await derived(
      (rows) => {
        for (const r of rows) r.at = new Date(at);
        return rows;
      },
      await applySchema([{ n: 1 }])
    );
    check(
      "a derive that mutates and returns its input is typed",
      inPlace[0].at === at &&
        getColumnTypes(inPlace)?.at?.HasUnit?.zone === "UTC",
      JSON.stringify([inPlace[0], getColumnTypes(inPlace)])
    );
    // filter's rows are its input's, so it carries the input's types as
    // they are, with no fit check (a derive would drop this one).
    const unfit = setColumnTypes([{ day: "not a time", n: 1 }], {
      day: SrcUnit.time().type,
    });
    let filteredUnfit: any;
    await (
      await GoFish.filter((r: any) => r.n > 0)(async (d: any) => {
        filteredUnfit = d;
        return undefined;
      })
    )(unfit);
    check(
      "filter carries its input's types over without checking values",
      filteredUnfit !== unfit &&
        getColumnTypes(filteredUnfit) === getColumnTypes(unfit)
    );
  }

  console.log("\n# default rows and nicing");
  {
    // A time axis's default rows: the partition its domain picks, and that
    // partition's parent level.
    const rowsOf = (lo: number, hi: number) => {
      const inner = tickPartition(lo, hi, 10);
      return [inner, ...(inner.parent ? [inner.parent] : [])].map((r) =>
        r.toString()
      );
    };
    check(
      "daily over 14 months: month, year",
      same(rowsOf(Date.UTC(2023, 10, 1), Date.UTC(2024, 11, 31)), [
        "Calendar.month",
        "Calendar.year",
      ])
    );
    check(
      "hourly over 3.5 days: hours in steps of 6, day",
      same(rowsOf(Date.UTC(2024, 1, 28), Date.UTC(2024, 2, 2, 12)), [
        "Calendar.hour({ every: 6 })",
        "Calendar.day",
      ])
    );
    check(
      "events over 6 years: one year row",
      same(rowsOf(Date.UTC(2018, 2, 12), Date.UTC(2024, 5, 24)), [
        "Calendar.year",
      ])
    );
    const timeSpace = (lo: number, hi: number, zone = "UTC") =>
      withCalendar(CONTINUOUS(interval(lo, hi), "pinned"), { zone });
    const nicedIso = (sp: any, ticks?: any) => {
      const iv = (niceContinuous(sp, ticks) as any).dataInterval;
      return [iso(iv.min), iso(iv.max)];
    };
    check(
      "a time domain nices outward to its inner row's cells",
      same(nicedIso(timeSpace(Date.UTC(2018, 2, 12), Date.UTC(2024, 5, 24))), [
        "2018-01-01T00:00:00.000Z",
        "2025-01-01T00:00:00.000Z",
      ])
    );
    check(
      "an end already on a cell start stays",
      same(nicedIso(timeSpace(Date.UTC(2023, 10, 1), Date.UTC(2025, 0, 1))), [
        "2023-11-01T00:00:00.000Z",
        "2025-01-01T00:00:00.000Z",
      ])
    );
    check(
      "an explicit inner row sets the nicing",
      same(
        nicedIso(timeSpace(Date.UTC(2024, 0, 24), Date.UTC(2024, 2, 31)), {
          count: 10,
          rows: [Calendar.week],
        }),
        ["2024-01-22T00:00:00.000Z", "2024-04-01T00:00:00.000Z"]
      )
    );
    check(
      "a time domain nices in its zone",
      same(
        nicedIso(
          timeSpace(
            Date.UTC(2024, 2, 9, 7),
            Date.UTC(2024, 2, 11, 20),
            "America/New_York"
          )
        ),
        ["2024-03-09T05:00:00.000Z", "2024-03-11T22:00:00.000Z"]
      )
    );
    check(
      "a numeric domain still nices to round numbers",
      same(
        (niceContinuous(CONTINUOUS(interval(3, 97), "pinned")) as any)
          .dataInterval,
        { min: 0, max: 100 }
      )
    );
    const labels = rowLabels(
      Calendar.year,
      Date.UTC(2023, 10, 1),
      Date.UTC(2025, 0, 1),
      "UTC"
    );
    check(
      "an outer cell that starts before the domain is labeled at its first " +
        "tick, and the last tick is labeled",
      same(
        labels.map((l) => [l.text, iso(l.at).slice(0, 10)]),
        [
          ["2023", "2023-11-01"],
          ["2024", "2024-01-01"],
          ["2025", "2025-01-01"],
        ]
      )
    );
  }

  console.log("\n# the levels option");
  {
    const fmt = (c: any) => `Q${c.quarter}`;
    const levels = levelsFromOption(
      [
        Calendar.week,
        { kind: "month" } as any,
        false,
        true,
        Calendar.quarter.format(fmt),
      ],
      "x"
    );
    check(
      "levels read Calendar values, wire forms, booleans, and formatted partitions",
      levels.length === 5 &&
        (levels[0] as any).unit === "week" &&
        (levels[1] as any).unit === "month" &&
        levels[2] === false &&
        levels[3] === true &&
        (levels[4] as any).formatCell === fmt
    );
    const bad = await errorOf(() => levelsFromOption(["month"] as any, "x"));
    check(
      "an entry that is not a boolean or a Calendar value is a loud error",
      bad?.includes("axes.x.levels[0]") === true,
      bad
    );
    const old = await errorOf(() =>
      levelsFromOption([{ unit: Calendar.month, format: fmt }] as any, "x")
    );
    check(
      "the { unit, format } object form is gone: a loud error",
      old?.includes("axes.x.levels[0]") === true,
      old
    );
  }

  console.log("\n# .format(fn) on a partition");
  {
    const lo = Date.UTC(2024, 0, 1);
    const hi = Date.UTC(2024, 11, 31);
    const fmt = (c: any) => `${c.month}/${c.year % 100}`;
    const stepped = Calendar.month({ every: 3 }).format(fmt);
    check(
      "format on a stepped partition keeps the step and labels its cells",
      stepped.step === 3 &&
        stepped.toString() === "Calendar.month({ every: 3 }).format(...)" &&
        same(
          rowLabels(stepped, lo, hi, "UTC").map((l) => l.text),
          ["1/24", "4/24", "7/24", "10/24"]
        )
    );
    check(
      "format keeps the options of a called kind",
      Calendar.week({ start: "sunday" }).format(fmt).start === "sunday" &&
        Calendar.week({ start: "sunday" }).format(fmt).formatCell === fmt
    );
    const every = await errorOf(() => Calendar.month.format(fmt).every(3));
    check(
      ".every(n) is removed: a loud error naming the every option",
      every?.includes("Calendar.month({ every: 3 })") === true,
      every
    );
    check(
      "a bare partition still uses the default labels",
      Calendar.month.formatCell === undefined &&
        same(
          rowLabels(Calendar.month({ every: 3 }), lo, hi, "UTC").map(
            (l) => l.text
          ),
          ["Jan", "Apr", "Jul", "Oct"]
        ) &&
        same(
          rowLabels(Calendar.quarter, lo, hi, "UTC").map((l) => l.text),
          ["Q1", "Q2", "Q3", "Q4"]
        )
    );
    const notFn = await errorOf(() => Calendar.month.format("MMM" as any));
    check(
      "format takes only a function",
      notFn?.includes("Calendar.month.format") === true,
      notFn
    );
    const wire = await errorOf(() =>
      JSON.stringify({ levels: [Calendar.year, stepped] })
    );
    check(
      "a partition with a format has no wire form: serializing it is a loud " +
        "error naming the row",
      wire?.includes("[1]: Calendar.month({ every: 3 }).format(...)") ===
        true && wire.includes("has no wire form"),
      wire
    );
    check(
      "a bare partition still serializes",
      JSON.stringify(Calendar.month({ every: 3 })) ===
        JSON.stringify({ kind: "month", every: 3 })
    );
  }

  console.log("\n# a row that is not a Calendar value");
  {
    const message = await errorOf(() =>
      calendarPartition(
        { unit: Calendar.quarter.format((c) => `Q${c.quarter}`) } as any,
        "levels[0]"
      )
    );
    check(
      "the error describes the value without calling its toJSON",
      message !== undefined &&
        message.includes("levels[0].kind: unknown kind") &&
        !message.includes("no wire form"),
      message
    );
  }

  console.log("\n# week starts are checked in the wire form");
  {
    const bad = await errorOf(() =>
      calendarPartition({ kind: "week", start: "tuesday" } as any, "levels[0]")
    );
    check(
      'a week start that is not "monday" or "sunday" is a loud error',
      bad?.includes('levels[0].start: expected one of "monday", "sunday"') ===
        true,
      bad
    );
    const old = await errorOf(() =>
      calendarPartition({ unit: "month", step: 1 } as any, "levels[0]")
    );
    check(
      "the old untagged { unit } form is a loud error",
      old?.includes("levels[0].kind: unknown kind") === true,
      old
    );
    const monthStart = await errorOf(() =>
      calendarPartition({ kind: "month", start: "sunday" } as any, "w")
    );
    check(
      "only a week takes a start",
      monthStart?.includes("w.start") === true,
      monthStart
    );
    check(
      "a weekday takes a start on the wire",
      calendarPartition({ kind: "weekday", start: "sunday" }, "w").start ===
        "sunday" &&
        calendarPartition({ kind: "weekday" }, "w").start === "monday"
    );
    check(
      "a valid wire week start is read",
      calendarPartition({ kind: "week", every: 1, start: "sunday" }, "w")
        .start === "sunday"
    );
  }

  console.log("\n# Date inference reads the first non-null value");
  {
    const at = Date.UTC(2024, 0, 2);
    const rows = await applySchema([
      { d: null, n: null },
      { d: new Date(at), n: 1 },
    ]);
    check(
      "a column whose first value is null is still inferred from its Dates",
      rows[1].d === at &&
        same(withoutDomains(getColumnTypes(rows)), {
          d: SrcUnit.time().type,
        }),
      JSON.stringify([rows, getColumnTypes(rows)])
    );
  }

  console.log("\n# naive wall-clock values read in the typed zone");
  {
    // What the widget's Arrow decode hands a chart for a naive timestamp, a
    // date, and a tz-aware timestamp (arrowDecode.ts): wall-clock strings
    // and epoch ms, all typed Unit.time().
    const decoded = setColumnTypes(
      [
        {
          naive: "2024-02-28T13:00:00",
          day: "2024-02-28",
          aware: Date.UTC(2024, 1, 28, 13),
        },
      ],
      {
        naive: SrcUnit.time().type,
        day: SrcUnit.time().type,
        aware: SrcUnit.time().type,
      }
    );
    const ny = SrcUnit.time({ zone: "America/New_York" });
    const rows = await applySchema(
      srcTyped(decoded, {
        values: {
          naive: ny,
          day: ny,
          aware: ny,
        },
      })
    );
    check(
      "a naive date-time is that wall-clock time in New York",
      rows[0].naive === Date.UTC(2024, 1, 28, 18),
      iso(rows[0].naive)
    );
    check(
      "a date is midnight Feb 28 in New York, not Feb 27",
      rows[0].day === Date.UTC(2024, 1, 28, 5),
      iso(rows[0].day)
    );
    check(
      "a tz-aware instant is unchanged by the zone",
      rows[0].aware === Date.UTC(2024, 1, 28, 13)
    );
    const utc = await applySchema(decoded);
    check(
      "with no typed zone a wall-clock value reads in UTC",
      utc[0].naive === Date.UTC(2024, 1, 28, 13) &&
        utc[0].day === Date.UTC(2024, 1, 28)
    );
  }

  console.log("\n# a time column with no values");
  {
    const empty = await errorOf(() =>
      chart(
        typed(
          [
            { t: null, v: 1 },
            { t: null, v: 2 },
          ],
          { values: { t: Unit.time() } }
        ),
        { axes: true }
      )
        .flow(scatter({ x: "t", y: "v" }))
        .mark(circle({ r: 2 }))
        .toDisplayList({ w: 200, h: 100 })
    );
    check(
      "a time column of all nulls renders without throwing",
      empty === undefined,
      empty
    );
    const nan = withCalendar(CONTINUOUS(interval(NaN, NaN), "pinned"), {
      zone: "UTC",
    });
    check(
      "a non-finite time domain is not niced",
      Number.isNaN((niceContinuous(nan) as any).dataInterval.min)
    );
    const [hi, lo] = [Date.UTC(2024, 1, 2, 7), Date.UTC(2024, 1, 1, 7)];
    const backwards = withCalendar(CONTINUOUS({ min: hi, max: lo }, "pinned"), {
      zone: "UTC",
    });
    const kept = (niceContinuous(backwards) as any).dataInterval;
    check(
      "an empty time domain (min > max) is not niced",
      kept.min === hi && kept.max === lo,
      JSON.stringify(kept)
    );
  }

  console.log("\n# one instant");
  {
    const one = withCalendar(
      CONTINUOUS(
        interval(Date.UTC(2024, 1, 28, 15), Date.UTC(2024, 1, 28, 15)),
        "pinned"
      ),
      { zone: "UTC" }
    );
    const iv = (niceContinuous(one) as any).dataInterval;
    check(
      "a one-instant domain nices out to the day that holds it",
      iso(iv.min) === "2024-02-28T00:00:00.000Z" &&
        iso(iv.max) === "2024-02-29T00:00:00.000Z",
      `${iso(iv.min)} ${iso(iv.max)}`
    );
    const midnight = withCalendar(
      CONTINUOUS(
        interval(Date.UTC(2024, 1, 28), Date.UTC(2024, 1, 28)),
        "pinned"
      ),
      { zone: "UTC" }
    );
    const iv2 = (niceContinuous(midnight) as any).dataInterval;
    check(
      "an instant on a cell start still spans its cell",
      iv2.max - iv2.min === 864e5
    );
  }

  console.log("\n# labels are en-US whatever the runtime locale");
  {
    // Simulate a runtime whose default locale is de-DE: a formatter built
    // with no locale formats in German. (A zone no earlier check used, so
    // the label formatters are built after the swap.)
    const Native = Intl.DateTimeFormat;
    (Intl as any).DateTimeFormat = function (
      locale?: string | string[],
      opts?: Intl.DateTimeFormatOptions
    ) {
      return new Native(locale ?? "de-DE", opts);
    };
    try {
      const german = new Intl.DateTimeFormat(undefined, {
        month: "short",
        timeZone: "UTC",
      }).format(Date.UTC(2024, 2, 1));
      const zone = "Europe/Berlin";
      const lo = Date.UTC(2024, 2, 1);
      const labelOf = (p: CalendarPartition) =>
        p.label(p.cells(lo, lo, zone)[0], zone);
      check(
        "the simulated runtime locale is German",
        german.startsWith("Mär"),
        german
      );
      check(
        "month and day labels stay English",
        labelOf(Calendar.month) === "Mar" && labelOf(Calendar.day) === "Mar 1",
        `${labelOf(Calendar.month)} ${labelOf(Calendar.day)}`
      );
    } finally {
      (Intl as any).DateTimeFormat = Native;
    }
  }

  console.log("\n# rendered time axes");
  {
    const textsOf = (dl: any): { text: string; x: number; y: number }[] => {
      const out: any[] = [];
      const walk = (it: any) => {
        if (it.kind === "text") out.push(it);
        for (const c of it.children ?? []) walk(c);
      };
      dl.items.forEach(walk);
      return out;
    };
    const prices = Array.from({ length: 427 }, (_, i) => ({
      date: new Date(Date.UTC(2023, 10, 1) + i * 864e5)
        .toISOString()
        .slice(0, 10),
      price: 100 + Math.sin(i / 20),
    }));
    const dl = await chart(typed(prices, { values: { date: Unit.time() } }), {
      axes: { x: { title: false }, y: false },
    })
      .flow(scatter({ by: "date", x: "date", y: "price" }))
      .mark(line())
      .toDisplayList({ w: 560, h: 200 });
    const weekDl = await chart(
      typed(prices.slice(0, 10), { values: { date: Unit.time() } }),
      {
        axes: { x: { title: false, levels: [DistCalendar.weekday] }, y: false },
      }
    )
      .flow(scatter({ by: "date", x: "date", y: "price" }))
      .mark(line())
      .toDisplayList({ w: 560, h: 200 });
    const weekWords = textsOf(weekDl).map((t) => t.text);
    check(
      "a weekday level labels each day of a time axis by its weekday, " +
        "with its week below",
      // 2023-11-01 was a Wednesday; its week starts on Monday, Oct 30.
      same(weekWords.slice(0, 3), ["Wed", "Thu", "Fri"]) &&
        weekWords.includes("Oct 30") &&
        weekWords.includes("Nov 6"),
      weekWords.join(" ")
    );
    // A count over a time column is a count, not an instant: a stack of
    // `field("date").count()` bars keeps a numeric axis.
    const counts = textsOf(
      await chart(
        typed(
          prices.map((p, i) => ({ ...p, month: p.date.slice(0, 7), k: i % 2 })),
          { values: { date: Unit.time() } }
        ),
        { axes: true }
      )
        .flow(spread({ by: "month", dir: "x" }), stack({ by: "k", dir: "y" }))
        .mark(rect({ h: field("date").count() }))
        .toDisplayList({ w: 560, h: 200 })
    ).map((t) => t.text);
    check(
      "a stacked count over a time column has a numeric axis",
      !counts.some((w) => /AM|PM/.test(w)) && counts.includes("0"),
      counts.join(" ")
    );

    const texts = textsOf(dl);
    const words = texts.map((t) => t.text);
    check(
      "the daily axis labels months and years",
      ["Nov", "Dec", "Jan", "Feb", "2023", "2024"].every((w) =>
        words.includes(w)
      ),
      words.join(" ")
    );
    const at = (w: string) => texts.find((t) => t.text === w)!;
    check(
      "the year row sits past the month row",
      at("2023").y > at("Nov").y,
      `${at("2023").y} vs ${at("Nov").y}`
    );
    // A label's center along x (`textWidth` is the non-DOM fallback's).
    const mid = (w: string) => at(w).x + textWidth(w) / 2;
    check(
      'labels are centered on their ticks: "2024" under "Jan", and "2023" ' +
        'under "Nov" at the first tick',
      Math.abs(mid("2024") - mid("Jan")) < 0.5 &&
        Math.abs(mid("2023") - mid("Nov")) < 0.5,
      JSON.stringify([mid("2024"), mid("Jan"), mid("2023"), mid("Nov")])
    );
    check(
      "no tick label is a number of milliseconds",
      !words.some((w) => /^\d{9,}$/.test(w.replace(/,/g, "")))
    );

    const rowsDl = await chart(
      typed(prices, { values: { date: Unit.time() } }),
      {
        axes: {
          x: {
            title: false,
            levels: [
              DistCalendar.quarter.format(
                (c: any) =>
                  `Q${c.quarter} '${String(c.year % 100).padStart(2, "0")}`
              ),
              false,
            ],
          },
          y: false,
        },
      }
    )
      .flow(scatter({ by: "date", x: "date", y: "price" }))
      .mark(line())
      .toDisplayList({ w: 560, h: 200 });
    check(
      "a one-row axis uses its format function",
      same(
        textsOf(rowsDl).map((t) => t.text),
        ["Q4 '23", "Q1 '24", "Q2 '24", "Q3 '24", "Q4 '24", "Q1 '25"]
      ),
      textsOf(rowsDl)
        .map((t) => t.text)
        .join(" ")
    );

    const notTime = await errorOf(() =>
      chart([{ a: 1, b: 2 }], {
        axes: { x: { levels: [DistCalendar.month] } },
      })
        .flow(scatter({ by: "a", x: "a", y: "b" }))
        .mark(circle({ r: 2 }))
        .toDisplayList({ w: 100, h: 100 })
    );
    check(
      "a Calendar level on a numeric axis is a loud error listing its levels",
      notTime?.includes("axes.x.levels[0]") === true &&
        notTime.includes("numeric axis") &&
        notTime.includes("[0] the numeric ticks"),
      notTime
    );

    // A faceted chart: the facets' ordinal x axis shares the dim with the
    // time axis in each facet. The time axes' rows are the first two levels
    // of x, and the facets' level is the third.
    const cities = ["A", "B"].flatMap((city) =>
      ["2024-01-15", "2024-03-10", "2024-05-20"].map((date, i) => ({
        city,
        date,
        v: i,
      }))
    );
    const facetWords = textsOf(
      await chart(typed(cities, { values: { date: Unit.time() } }), {
        axes: { x: { levels: [DistCalendar.month, false, true] }, y: false },
      })
        .flow(
          spread({ by: "city", dir: "x" }),
          scatter({ by: "date", x: "date", y: "v", axes: { x: true } })
        )
        .mark(circle({ r: 2 }))
        .toDisplayList({ w: 400, h: 200 })
    ).map((t) => t.text);
    check(
      "a faceted chart's levels: the time axes' rows, then the facets'",
      facetWords.filter((w) => w === "Jan").length === 2 &&
        !facetWords.includes("2024") &&
        facetWords.includes("A"),
      facetWords.join(" ")
    );

    // One date: the axis spans its day and shows the date, not seconds.
    const oneWords = textsOf(
      await chart(
        typed([{ date: "2024-02-28", v: 1 }], {
          values: { date: Unit.time() },
        }),
        { axes: { x: { title: false }, y: false } }
      )
        .flow(scatter({ by: "date", x: "date", y: "v" }))
        .mark(circle({ r: 2 }))
        .toDisplayList({ w: 300, h: 100 })
    ).map((t) => t.text);
    check(
      "a one-date chart labels the date",
      oneWords.includes("Feb 28") && !oneWords.some((w) => /:\d\d:/.test(w)),
      oneWords.join(" ")
    );
  }

  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
