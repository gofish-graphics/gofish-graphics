/**
 * Column types (#984): `typed(rows, { values })` with a unit's `domain`
 * (`Domain.discrete`: HasLevels), `Trait.ordered()` (HasOrder) and
 * `Trait.diverging()` (HasMidpoint, implying HasOrder). Covers the unit definition's checks,
 * nominal levels beside ordered ones, the midpoint of an
 * order (the default for odd and even orders, a set midpoint on a boundary,
 * inside a level, and at either end, a missing level), the midpoint's range
 * check, the centered stack's extent fold, the stray-level and signed-part
 * errors (checked where the order is used, so a `filter` in the flow can drop
 * a stray), the HasOrder prerequisite of HasMidpoint, the one-unit rule, the
 * levels-fit rule, a spread of centered stacks lining up on their midpoints,
 * and the schema keeping the column types (a column's quantity and unit)
 * its data carries.
 *
 * The rendering checks import from `dist` for the same lodash-ESM reason as
 * `axisDims.test.ts`.
 *
 * The repo's test files are not typechecked, so this file checks the runtime
 * counterparts of the builder's type-level rules (schema.ts), on records as
 * they would arrive from the wire.
 */

// @ts-ignore -- dist may not exist at typecheck time; the test script builds first.
import * as GoFish from "../../dist/index.js";
import {
  applySchema,
  columnTypeOf,
  getColumnTypes,
  orderByLevels,
  setColumnTypes,
  stackBaseline,
  Unit as SrcUnit,
  type ColumnType,
  typed as srcTyped,
} from "../ast/schema";
import { interval } from "../util/interval";
import schemaWireFixture from "./fixtures/schema-wire.json";
import { textsOf } from "./testHelpers";
import { inferPos } from "../ast/channels";
import { field as srcField } from "../ast/data";
import { applyWindowMaps } from "../ast/fieldExpr";
import { cycleOf } from "../cycle";
import {
  distributeSpaceFold,
  type StackBaseline,
} from "../ast/constraints/distribute";
import {
  continuousInterval,
  type CONTINUOUS_TYPE,
  CONTINUOUS,
} from "../ast/underlyingSpace";

const {
  chart,
  spread,
  stack,
  scatter,
  layer,
  rect,
  circle,
  filter,
  derive,
  chunk,
  Unit,
  Domain,
  Trait,
  Serialize,
  Color,
  typed,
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

/** The message of the error `fn` throws (or rejects with), or undefined. */
async function errorOf(fn: () => unknown): Promise<string | undefined> {
  try {
    await fn();
    return undefined;
  } catch (e) {
    return (e as Error).message;
  }
}

type Box = { x: number; y: number; w: number; h: number };
const rectsOf = (dl: any): Box[] => {
  const out: Box[] = [];
  const walk = (it: any) => {
    if (it.kind === "rect") out.push(it);
    for (const c of it.children ?? []) walk(c);
  };
  dl.items.forEach(walk);
  return out;
};

/** A display list as JSON with its render-global node ids left out, so two
 *  renders compare by what they draw. */
const drawn = (dl: any): string =>
  JSON.stringify(dl, (k, v) => (k === "id" ? undefined : v));

const LEVELS5 = ["SD", "D", "N", "A", "SA"];
const LEVELS4 = ["SD", "D", "A", "SA"];
const centered = (levels: string[], at = levels.length / 2): ColumnType => ({
  HasLevels: { levels },
  HasOrder: {},
  HasMidpoint: { at },
});

async function main() {
  console.log("\n# the midpoint of an order");
  {
    const origin = (
      levels: string[],
      keys: string[],
      reverse = false,
      at?: number
    ) =>
      JSON.stringify(
        stackBaseline("r", centered(levels, at), levels, keys, reverse)
      );
    const is = (part: number, fraction: number) =>
      JSON.stringify({ kind: "at", part, point: fraction });
    check(
      "odd: the middle of the middle level",
      origin(LEVELS5, LEVELS5) === is(2, 0.5)
    );
    check(
      "even: the boundary between the two middle levels",
      origin(LEVELS4, LEVELS4) === is(2, 0)
    );
    check(
      "a missing first level does not move the center",
      origin(LEVELS5, ["D", "N", "A", "SA"]) === is(1, 0.5)
    );
    check(
      "a missing middle level leaves the center on its boundary",
      origin(LEVELS5, ["SD", "D", "A", "SA"]) === is(2, 0)
    );
    check(
      "parts all before the center: the last part's head",
      origin(LEVELS5, ["SD", "D"]) === is(1, 1)
    );
    check(
      "a reversed stack keeps the center on the same level",
      origin(LEVELS4, LEVELS4, true) === is(1, 0)
    );
    check(
      "midpoint 2 of 5: the boundary after the second level",
      origin(LEVELS5, LEVELS5, false, 2) === is(2, 0)
    );
    check(
      "midpoint 2.25 of 5: a quarter of the way through the third level",
      origin(LEVELS5, LEVELS5, false, 2.25) === is(2, 0.25)
    );
    check(
      "midpoint 0: the first level's tail",
      origin(LEVELS5, LEVELS5, false, 0) === is(0, 0)
    );
    check(
      "midpoint n: the last level's head",
      origin(LEVELS5, LEVELS5, false, 5) === is(4, 1)
    );
    check(
      "a midpoint inside a missing level: the tail of the next present part",
      origin(LEVELS5, ["SD", "D", "A", "SA"], false, 2.25) === is(2, 0)
    );
    check(
      "a midpoint inside a missing last level: the last present part's head",
      origin(LEVELS5, ["SD", "D", "N"], false, 4.5) === is(2, 1)
    );
    check(
      "reversed, midpoint 2.25 of 5: three quarters through the third level",
      origin(LEVELS5, LEVELS5, true, 2.25) === is(2, 0.75)
    );
    check(
      "reversed, midpoint 2 of 5: the tail of the second level",
      origin(LEVELS5, LEVELS5, true, 2) === is(1, 0)
    );
    check(
      "reversed, midpoint 0: the head of the first level, laid out last",
      origin(LEVELS5, LEVELS5, true, 0) === is(0, 1)
    );
    check(
      "no HasMidpoint: the default origin",
      stackBaseline(
        "r",
        { HasLevels: { levels: LEVELS5 }, HasOrder: {} },
        LEVELS5,
        LEVELS5
      ) === undefined
    );
    const shuffled = await errorOf(() =>
      stackBaseline(
        "r",
        centered(LEVELS5),
        ["A", "SD", "N", "D", "SA"],
        ["A", "SD", "N"]
      )
    );
    check(
      "parts out of order are an error",
      shuffled !== undefined && shuffled.includes("HasMidpoint"),
      shuffled
    );
  }

  console.log("\n# a centered stack's extent fold");
  {
    const at = (part: number, point: number): StackBaseline<number> => ({
      kind: "at",
      part,
      point,
    });
    const fold = (
      values: number[],
      baseline: StackBaseline<number> = { kind: "start" },
      hasMidpoint = baseline.kind === "at"
    ) =>
      distributeSpaceFold(
        values.map((v) =>
          CONTINUOUS(interval(Math.min(0, v), Math.max(0, v)), "free")
        ),
        values.map((_, i) => `k${i}`),
        {
          axis: 1,
          glue: true,
          measure: "r",
          baseline,
          hasMidpoint,
        }
      ) as CONTINUOUS_TYPE;
    const odd = fold([5, 10, 20, 40, 25], at(2, 0.5));
    check(
      "odd: the parts before the center and half the middle lie below 0",
      JSON.stringify(continuousInterval(odd)) ===
        JSON.stringify({ min: -25, max: 75 }),
      JSON.stringify(continuousInterval(odd))
    );
    check("a centered stack's space is mirrored", odd.mirrored === true);
    const even = fold([10, 20, 30, 40], at(2, 0));
    check(
      "even: the two middle levels meet at 0",
      JSON.stringify(continuousInterval(even)) ===
        JSON.stringify({ min: -30, max: 70 })
    );
    const plain = fold([10, 20]);
    check(
      "the default origin is the first part's tail",
      JSON.stringify(continuousInterval(plain)) ===
        JSON.stringify({ min: 0, max: 30 })
    );
    // The flag is read from the parts, not from the origin: a stack of
    // nonnegative amounts holds amounts on both sides of its 0, whatever
    // its origin.
    check(
      "a plain stack of nonnegative parts is mirrored",
      plain.mirrored === true
    );
    const negative = fold([10, -5, 20]);
    check(
      "a stack with a negative part is not mirrored",
      negative.mirrored === undefined &&
        JSON.stringify(continuousInterval(negative)) ===
          JSON.stringify({ min: 0, max: 25 }),
      JSON.stringify(negative)
    );
    check(
      "a negative part is no error without HasMidpoint",
      fold([10, -5, 20], at(1, 0.5), false).mirrored === undefined
    );
    const signed = await errorOf(() => fold([10, -5, 20], at(1, 0.5)));
    check(
      "a negative part in a centered stack is an error naming HasMidpoint",
      signed !== undefined &&
        signed.includes("HasMidpoint") &&
        signed.includes(`"k1"`),
      signed
    );
    const rendered = await errorOf(() =>
      chart(
        typed(
          [
            { r: "SD", n: 10 },
            { r: "N", n: -5 },
            { r: "A", n: 20 },
          ],
          {
            values: {
              r: Unit({
                domain: Domain.discrete(LEVELS5),
                traits: [Trait.diverging()],
              }),
            },
          }
        )
      )
        .flow(stack({ by: "r", dir: "x" }))
        .mark(rect({ w: "n" }))
        .toDisplayList({ w: 100, h: 100 })
    );
    check(
      "a chart stacking a negative count on a centered column fails loudly",
      rendered !== undefined &&
        rendered.includes("HasMidpoint") &&
        rendered.includes(`"N"`),
      rendered
    );
  }

  console.log("\n# levels outside the order");
  {
    const rows = [
      { r: "SD" },
      { r: "Don't know" },
      { r: "A" },
      { r: "Refused" },
    ];
    // Checked where the order is used (a split, a color scale), not when the
    // chart types its data.
    const message = await errorOf(() =>
      orderByLevels(
        "r",
        { levels: LEVELS5 },
        rows.map((row) => row.r)
      )
    );
    check(
      "a stray level is an error naming the column and the levels",
      message !== undefined &&
        message.includes(`"r"`) &&
        message.includes(`"Don't know"`) &&
        message.includes(`"Refused"`),
      message
    );
    const rendered = await errorOf(() =>
      chart(
        typed(
          rows.map((row) => ({ ...row, n: 1 })),
          {
            values: {
              r: Unit({
                domain: Domain.discrete(LEVELS5),
                traits: [Trait.ordered()],
              }),
            },
          }
        )
      )
        .flow(stack({ by: "r", dir: "x" }))
        .mark(rect({ w: "n" }))
        .toDisplayList({ w: 100, h: 100 })
    );
    check(
      "a chart with a stray level fails loudly",
      rendered !== undefined && rendered.includes("Don't know"),
      rendered
    );
    // A derive that renames levels keeps the order (its values are still
    // text), so the error names the annotation that fixes it.
    const renamed = await errorOf(() =>
      chart(
        typed(
          LEVELS5.map((r) => ({ r, n: 1 })),
          {
            values: {
              r: Unit({
                domain: Domain.discrete(LEVELS5),
                traits: [Trait.ordered()],
              }),
            },
          }
        )
      )
        .flow(
          derive((d: any[]) => d.map((row) => ({ ...row, r: `${row.r}!` }))),
          stack({ by: "r", dir: "x" })
        )
        .mark(rect({ w: "n" }))
        .toDisplayList({ w: 100, h: 100 })
    );
    check(
      "the stray-level error names a typed derive result as a fix",
      renamed !== undefined &&
        renamed.includes("filter those rows out") &&
        renamed.includes("derive((rows) => typed(..., { values }))"),
      renamed
    );
  }

  console.log("\n# a column's domain is computed, never declared");
  {
    // The wire form of a column type is a record, so nothing but this check
    // stops one from carrying the interval its values span. What a column
    // declares is the ends of its domain, HasEnds.
    const declared = await errorOf(() =>
      applySchema(
        srcTyped([{ v: 1 }, { v: 2 }], {
          values: {
            v: { HasDomain: { lo: 0, hi: 10 } },
          } as any,
        })
      )
    );
    check(
      "a typed record with HasDomain is a loud error",
      declared?.includes('typed: column "v" declares HasDomain') === true &&
        declared.includes("Domain.continuous({ min, max })"),
      declared
    );
  }

  console.log("\n# HasMidpoint needs HasOrder and a midpoint on the order");
  {
    check("the Schema namespace is gone", !("Schema" in GoFish));
    check(
      "Trait.diverging() implies the order, its midpoint n / 2",
      JSON.stringify(
        Unit({
          domain: Domain.discrete(["a", "b", "c"]),
          traits: [Trait.diverging()],
        }).type
      ) ===
        JSON.stringify({
          HasLevels: { levels: ["a", "b", "c"] },
          HasOrder: {},
          HasMidpoint: { at: 1.5 },
        })
    );
    check(
      "Trait.diverging(midpoint) writes the midpoint",
      JSON.stringify(
        Unit({ domain: Domain.discrete(LEVELS5), traits: [Trait.diverging(2)] })
          .type
      ) ===
        JSON.stringify({
          HasLevels: { levels: LEVELS5 },
          HasOrder: {},
          HasMidpoint: { at: 2 },
        })
    );
    check(
      "Trait.ordered() beside Trait.diverging() writes the same record",
      JSON.stringify(
        Unit({
          domain: Domain.discrete(LEVELS5),
          traits: [Trait.ordered(), Trait.diverging()],
        }).type
      ) ===
        JSON.stringify(
          Unit({
            domain: Domain.discrete(LEVELS5),
            traits: [Trait.diverging()],
          }).type
        )
    );
    check(
      "Trait.ordered() over levels writes HasLevels and HasOrder",
      JSON.stringify(
        Unit({ domain: Domain.discrete(["a", "b"]), traits: [Trait.ordered()] })
          .type
      ) === JSON.stringify({ HasLevels: { levels: ["a", "b"] }, HasOrder: {} })
    );
    // The same literals as `TestSchema` in gofish-python/tests/test_ast.py:
    // the two languages raise the same messages, word for word.
    const order = `the edges of the order ["SD", "D", "N", "A", "SA"]`;
    const offMessages: [unknown, string][] = [
      [-0.5, `diverging: midpoint -0.5 is outside 0..5, ${order}.`],
      [5.5, `diverging: midpoint 5.5 is outside 0..5, ${order}.`],
      [6, `diverging: midpoint 6 is outside 0..5, ${order}.`],
    ];
    for (const at of [NaN, Infinity, "2", true]) {
      offMessages.push([
        at,
        `diverging: midpoint must be a finite number from 0 to 5, ${order}.`,
      ]);
    }
    for (const [at, expected] of offMessages) {
      const eager = await errorOf(() =>
        Unit({
          domain: Domain.discrete(LEVELS5),
          traits: [Trait.diverging(at)],
        })
      );
      check(
        `Trait.diverging(${String(at)}) throws at once`,
        eager === expected,
        eager
      );
      const wire = await errorOf(() =>
        columnTypeOf("r", {
          HasLevels: { levels: LEVELS5 },
          HasOrder: {},
          HasMidpoint: { at },
        } as any)
      );
      check(
        `a wire record with midpoint ${String(at)} throws the same message`,
        wire === expected,
        wire
      );
    }
    const charted = await errorOf(() =>
      chart(typed([{ r: "SD", n: 1 }], { values: { r: centered(LEVELS5, 6) } }))
        .flow(stack({ by: "r", dir: "x" }))
        .mark(rect({ w: "n" }))
        .toDisplayList({ w: 100, h: 100 })
    );
    check(
      "chart checks a wire record's midpoint",
      charted === `diverging: midpoint 6 is outside 0..5, ${order}.`,
      charted
    );
    const message = await errorOf(() =>
      columnTypeOf("r", {
        HasLevels: { levels: LEVELS5 },
        HasMidpoint: { at: 1 },
      })
    );
    check(
      "a HasMidpoint record without HasOrder is an error",
      message !== undefined &&
        message.includes("HasOrder") &&
        message.includes("Trait.diverging()"),
      message
    );
    const noLevels = await errorOf(() => columnTypeOf("r", { HasOrder: {} }));
    check(
      "a HasOrder record without HasLevels is an error",
      noLevels ===
        `typed: column "r" has HasOrder but no HasLevels. An order is an ` +
          `order of levels; declare them with a unit's domain: ` +
          `Unit({ domain: Domain.discrete(levels), traits: [Trait.ordered()] }).`,
      noLevels
    );
    // A time is a column in a unit read on a calendar: Unit.time() writes
    // the instant, its zone, and its difference unit, a duration.
    check(
      "Unit.time({ zone }) is the instant in that zone, differing by durations",
      JSON.stringify(
        columnTypeOf("t", SrcUnit.time({ zone: "Asia/Tokyo" }))
      ) ===
        JSON.stringify({
          HasUnit: {
            unit: "instant",
            traits: {},
            difference: { unit: "duration", traits: { CanSum: {} } },
            zone: "Asia/Tokyo",
          },
        })
    );
    check(
      "a column record names a time column",
      JSON.stringify(
        columnTypeOf("t", { name: "Sold", unit: SrcUnit.time() })
      ) ===
        JSON.stringify({
          HasQuantity: { name: "Sold" },
          ...SrcUnit.time().type,
        })
    );
    check(
      "Unit.duration adds up",
      SrcUnit.duration.type.HasUnit?.traits?.CanSum !== undefined &&
        SrcUnit.duration.name === "duration"
    );
    // In a named unit of levels the levels are the unit's values, so text
    // levels take a name (`Unit("tone", { domain })`, #1324).
    check(
      "a record with text levels and a unit names the levels",
      columnTypeOf("r", {
        HasLevels: { levels: LEVELS5 },
        HasUnit: { unit: "pts" },
      }).HasUnit?.unit === "pts"
    );
    check(
      "numeric levels take a unit",
      columnTypeOf("likert", {
        HasLevels: { levels: [1, 2, 3, 4, 5] },
        HasUnit: { unit: "pts" },
      }).HasUnit?.unit === "pts"
    );
  }

  console.log("\n# a unit's domain and traits");
  {
    const Stars = SrcUnit("stars", {
      domain: Domain.discrete([1, 2, 3, 4, 5]),
      traits: [Trait.ordered()],
    });
    check(
      "a named unit with a domain is a unit with levels",
      JSON.stringify(Stars.type) ===
        JSON.stringify({
          HasUnit: { unit: "stars", symbol: "stars", traits: {} },
          HasLevels: { levels: [1, 2, 3, 4, 5] },
          HasOrder: {},
        }) && Stars.name === "stars",
      JSON.stringify(Stars.type)
    );
    check(
      "a column record names a column in it",
      JSON.stringify(
        columnTypeOf("rating", { name: "Rating", unit: Stars })
      ) === JSON.stringify({ HasQuantity: { name: "Rating" }, ...Stars.type })
    );
    const Party = Unit({ domain: Domain.discrete(["Dem", "Rep", "Ind"]) });
    check(
      "Domain.discrete is nominal: levels and no order",
      JSON.stringify(Party.type) ===
        JSON.stringify({ HasLevels: { levels: ["Dem", "Rep", "Ind"] } }) &&
        Party.name === undefined,
      JSON.stringify(Party.type)
    );
    check(
      "Unit(name, { traits: [Trait.summable()] }) has CanSum",
      JSON.stringify(Unit("USD", { traits: [Trait.summable()] }).type) ===
        JSON.stringify({
          HasUnit: { unit: "USD", symbol: "USD", traits: { CanSum: {} } },
        })
    );
    check(
      "a Unit is immutable",
      Object.isFrozen(Stars) &&
        Object.isFrozen(Stars.type) &&
        Object.isFrozen(Stars.type.HasLevels!.levels)
    );
    check(
      "Trait.point() makes the unit of the differences, which adds up",
      JSON.stringify(Unit("°C", { traits: [Trait.point()] }).type) ===
        JSON.stringify({
          HasUnit: {
            unit: "°C",
            symbol: "°C",
            traits: {},
            difference: {
              unit: "Δ°C",
              symbol: "Δ°C",
              traits: { CanSum: {} },
            },
          },
        })
    );
    check(
      "an interval is HasEnds, beside the unit's other traits",
      JSON.stringify(
        Unit("longitude", {
          domain: Domain.continuous({ min: -180, max: 180 }),
          traits: [Trait.point(), Trait.diverging(0)],
        }).type
      ).endsWith('"HasEnds":{"min":-180,"max":180},"HasMidpoint":{"at":0}}')
    );
    check(
      "an end left out is not written",
      JSON.stringify(Unit({ domain: Domain.continuous({ min: 0 }) }).type) ===
        '{"HasEnds":{"min":0}}'
    );
    const Kelvin = Unit("K", { traits: [Trait.summable()] });
    check(
      "Trait.point({ difference }) uses the Unit it is given",
      JSON.stringify(
        Unit("°C", { traits: [Trait.point({ difference: Kelvin })] }).type
          .HasUnit!.difference
      ) === JSON.stringify(Kelvin.type.HasUnit)
    );
    check(
      "points may diverge from a value",
      Unit("°C", { traits: [Trait.point(), Trait.diverging(20)] }).type
        .HasMidpoint?.at === 20
    );
    // The same literals as `test_unit_definition_errors` in
    // gofish-python/tests/test_ast.py.
    const errors: [string, () => unknown, string][] = [
      [
        "a unit with neither a name nor a domain",
        () => Unit({ traits: [Trait.ordered()] } as any),
        `Unit needs a name, a domain, or both: Unit("USD"), ` +
          `Unit({ domain: Domain.discrete(["low", "high"]) }).`,
      ],
      [
        "a diverging unit of amounts with no midpoint",
        () => Unit("pp", { traits: [Trait.summable(), Trait.diverging()] }),
        `Unit("pp"): Trait.diverging() on a unit of numbers needs the value ` +
          `they diverge from: Trait.diverging(0). Only an order of levels has ` +
          `a middle of its own.`,
      ],
      [
        "a diverging unit of amounts with a midpoint that is no number",
        () => Unit({ traits: [Trait.diverging(Infinity)] }),
        `diverging: midpoint must be a finite number, the value the unit's ` +
          `numbers diverge from.`,
      ],
      [
        "an order on a unit's amounts",
        () => Unit("pts", { traits: [Trait.ordered()] }),
        `Unit("pts"): Trait.ordered() needs a domain of levels to order: ` +
          `Unit("pts", { domain: Domain.discrete(levels), traits: [Trait.ordered()] }). ` +
          `A unit of numbers is already ordered, so it takes no ` +
          `Trait.ordered().`,
      ],
      [
        "an order on an interval",
        () =>
          Unit({
            domain: Domain.continuous({ min: 0, max: 1 }),
            traits: [Trait.ordered()],
          }),
        `Unit: Trait.ordered() needs a domain of levels to order: ` +
          `Unit({ domain: Domain.discrete(levels), traits: [Trait.ordered()] }). ` +
          `A unit of numbers is already ordered, so it takes no ` +
          `Trait.ordered().`,
      ],
      [
        "an interval with no ends",
        () => Domain.continuous({}),
        `Domain.continuous: give at least one end, e.g. ` +
          `Domain.continuous({ min: 0 }). A unit of numbers with no ends ` +
          `needs no domain.`,
      ],
      [
        "an interval with its ends the wrong way round",
        () => Domain.continuous({ min: 1, max: 0 }),
        `Domain.continuous: min must be below max, got min 1 and max 0.`,
      ],
      [
        "an interval with equal ends",
        () => Domain.continuous({ min: 1, max: 1 }),
        `Domain.continuous: min must be below max, got min 1 and max 1.`,
      ],
      [
        "an end that is not finite",
        () => Domain.continuous({ min: 0, max: Infinity }),
        `Domain.continuous: max must be a finite number, got Infinity. ` +
          `Leave it out when there is no end on that side.`,
      ],
      [
        "an interval written as a pair",
        () => Domain.continuous([0, 1] as any),
        `Domain.continuous: takes { min, max }, e.g. ` +
          `Domain.continuous({ min: 0, max: 1 }), got [0,1].`,
      ],
      [
        "a midpoint outside the ends",
        () =>
          Unit("share", {
            domain: Domain.continuous({ min: 0, max: 1 }),
            traits: [Trait.diverging(2)],
          }),
        `diverging: midpoint 2 is outside the domain it diverges in, whose ` +
          `numbers are from 0 to 1.`,
      ],
      [
        "a value of a unit outside its ends",
        () => Unit("m", { domain: Domain.continuous({ min: 0 }) })(-1),
        `Unit("m")(-1): the unit's values are at least 0.`,
      ],
      [
        "Trait.ordered() listed twice",
        () =>
          Unit({
            domain: Domain.discrete(LEVELS5),
            traits: [Trait.ordered(), Trait.ordered()],
          }),
        `Unit lists Trait.ordered() twice.`,
      ],
      [
        "a domain record of the removed kind ordered",
        () => Unit({ domain: { kind: "ordered", levels: ["a", "b"] } } as any),
        `Unit: domain must be a Domain: Domain.discrete(levels) or ` +
          `Domain.continuous({ min, max }), got ` +
          `{"kind":"ordered","levels":["a","b"]}.`,
      ],
      [
        "a summable unit without a name",
        () =>
          Unit({ domain: Domain.discrete([1, 2]), traits: [Trait.summable()] }),
        `Unit: Trait.summable() needs a name. Whether amounts add up ` +
          `belongs to their unit, which is known by its name: ` +
          `Unit("USD", { traits: [Trait.summable()] }).`,
      ],
      [
        "a trait listed twice",
        () => Unit("USD", { traits: [Trait.summable(), Trait.summable()] }),
        `Unit("USD") lists Trait.summable() twice.`,
      ],
      [
        "two midpoints",
        () =>
          Unit({
            domain: Domain.discrete(LEVELS5),
            traits: [Trait.diverging(1), Trait.diverging(2)],
          }),
        `Unit lists Trait.diverging() twice.`,
      ],
      [
        "a bare list as a domain",
        () => Unit("pp", { domain: [1, 2] } as any),
        `Unit("pp"): domain must be a Domain: Domain.discrete(levels) or ` +
          `Domain.continuous({ min, max }), got [1,2].`,
      ],
      [
        "an interval written as a bare record",
        () => Unit("pp", { domain: { lo: 0, hi: 1 } } as any),
        `Unit("pp"): domain must be a Domain: Domain.discrete(levels) or ` +
          `Domain.continuous({ min, max }), got {"lo":0,"hi":1}.`,
      ],
      [
        "a trait that is not one",
        () => Unit("USD", { traits: ["summable"] } as any),
        `Unit("USD") has the trait "summable". A unit's traits are ` +
          `Trait.ordered(), Trait.diverging(), Trait.summable(), ` +
          `Trait.point() and Trait.cyclic().`,
      ],
      [
        "points without a name",
        () => Unit({ traits: [Trait.point(), Trait.diverging(0)] }),
        `Unit: Trait.point() needs a name. The unit of the differences of ` +
          `its points is named after it: ` +
          `Unit("°C", { traits: [Trait.point()] }).`,
      ],
      [
        "points that add up",
        () => Unit("°C", { traits: [Trait.point(), Trait.summable()] }),
        `Unit("°C") has both Trait.point() and Trait.summable(). Two points ` +
          `do not add up (two dates, two temperatures); only their ` +
          `differences do. Keep Trait.summable() for amounts, which have a ` +
          `real zero.`,
      ],
      [
        "points among levels",
        () =>
          Unit("grade", {
            domain: Domain.discrete([1, 2]),
            traits: [Trait.point()],
          }),
        `Unit("grade"): Trait.point() is for a unit of numbers, but its ` +
          `domain is a list of levels, and two levels have no difference.`,
      ],
      [
        "a loop with no domain",
        () => Unit("°", { traits: [Trait.cyclic()] }),
        `Unit("°"): Trait.cyclic() joins the two ends of a domain, so it needs ` +
          `Domain.discrete(levels), or Domain.continuous({ min, max }) with ` +
          `both ends.`,
      ],
      [
        "a loop with one end",
        () =>
          Unit("°", {
            domain: Domain.continuous({ min: 0 }),
            traits: [Trait.cyclic()],
          }),
        `Unit("°"): Trait.cyclic() joins the two ends of a domain, so it needs ` +
          `Domain.discrete(levels), or Domain.continuous({ min, max }) with ` +
          `both ends.`,
      ],
      [
        "a loop with a first and a last",
        () =>
          Unit({
            domain: Domain.discrete(["N", "S"]),
            traits: [Trait.ordered(), Trait.cyclic()],
          }),
        `Unit has both Trait.cyclic() and Trait.ordered(). A loop has ` +
          `neighbors but no first or last. Its levels are laid out in the ` +
          `order of the domain without Trait.ordered().`,
      ],
      [
        "a loop with a midpoint",
        () =>
          Unit({
            domain: Domain.discrete(["N", "S"]),
            traits: [Trait.diverging(), Trait.cyclic()],
          }),
        `Unit has both Trait.cyclic() and Trait.diverging(). A loop has no two ` +
          `sides, so it has no midpoint to diverge from.`,
      ],
      [
        "a loop whose values add up",
        () =>
          Unit("°", {
            domain: Domain.continuous({ min: 0, max: 360 }),
            traits: [Trait.summable(), Trait.cyclic()],
          }),
        `Unit("°") has both Trait.cyclic() and Trait.summable(). Two places on ` +
          `a loop do not add up (two directions, two hours of the day); only ` +
          `their differences do.`,
      ],
      [
        "a loop of numbers with no name",
        () =>
          Unit({
            domain: Domain.continuous({ min: 0, max: 360 }),
            traits: [Trait.cyclic()],
          }),
        `Unit: Trait.cyclic() over numbers needs a unit with a name. The unit ` +
          `of a turn, a difference of two of its values, is named after it: ` +
          `Unit("°", { domain: Domain.continuous({ min: 0, max: 360 }), ` +
          `traits: [Trait.cyclic()] }).`,
      ],
      [
        "a difference that does not add up",
        () =>
          Unit("°C", {
            traits: [Trait.point({ difference: Unit("K") })],
          }),
        `Unit("°C"): Trait.point()'s difference must be a Unit whose ` +
          `amounts add up, since the differences of points do: ` +
          `Unit("Δ°C", { traits: [Trait.summable()] }).`,
      ],
      [
        "an unknown option",
        () => Unit("USD", { levels: [1] } as any),
        `Unit("USD") has the unknown option "levels". A unit takes domain ` +
          `and traits.`,
      ],
      [
        "a level listed twice",
        () => Domain.discrete(["a", "b", "a"]),
        `Domain.discrete: the level "a" is listed twice. Each level is ` +
          `listed once, in its place.`,
      ],
      [
        "a level listed twice in a domain written as a record",
        () => Unit({ domain: { kind: "discrete", levels: [1, 2, 1] } } as any),
        `Domain.discrete: the level 1 is listed twice. Each level is ` +
          `listed once, in its place.`,
      ],
      [
        "a domain with no levels",
        () => Domain.discrete([]),
        `Domain.discrete: levels must list at least one level, e.g. ` +
          `Domain.discrete(["low", "mid", "high"]).`,
      ],
      [
        "a name that is not a string",
        () => Unit(42 as any),
        `Unit: the name must be a string, got 42`,
      ],
      [
        "an undefined name",
        () => Unit(undefined as any),
        `Unit: the name must be a string, got undefined`,
      ],
    ];
    for (const [name, fn, expected] of errors) {
      const got = await errorOf(fn);
      check(`${name} throws at once`, got === expected, got);
    }

    // Nominal levels lay groups out in the list's order and check strays,
    // like ordered ones; only the order (an ordinal axis's alignment, a
    // midpoint) differs.
    const votes = [
      { party: "Ind", n: 1 },
      { party: "Rep", n: 2 },
      { party: "Dem", n: 3 },
    ];
    const bars = (unit: unknown) =>
      chart(typed(votes, { values: { party: unit } }), { axes: true })
        .flow(spread({ by: "party", dir: "x" }))
        .mark(rect({ h: "n", w: 10 }))
        .toDisplayList({ w: 120, h: 100 });
    const nominal = textsOf(await bars(Party)).filter((t) =>
      ["Dem", "Rep", "Ind"].includes(t)
    );
    check(
      "a nominal domain lays its groups out in the list's order",
      nominal.join() === "Dem,Rep,Ind",
      nominal.join()
    );
    const strays = await errorOf(() =>
      bars(Unit({ domain: Domain.discrete(["Dem", "Rep"]) }))
    );
    check(
      "a value outside a nominal domain is an error",
      strays !== undefined &&
        strays.includes('"Ind"') &&
        strays.includes("HasLevels"),
      strays
    );
  }

  console.log("\n# a spread of centered stacks lines up on the midpoint");
  {
    // Row "q2" has no "SD" responses; its center must not move.
    const counts: [string, number[]][] = [
      ["q1", [5, 10, 20, 40, 25]],
      ["q2", [0, 30, 10, 20, 40]],
      ["q3", [25, 25, 30, 10, 10]],
    ];
    const rows = counts.flatMap(([q, cs]) =>
      cs.flatMap((n, i) => (n === 0 ? [] : [{ q, r: LEVELS5[i], n }]))
    );
    // Shuffle so the order comes from the schema, not from the data.
    rows.reverse();
    const dl = await chart(
      typed(rows, {
        values: {
          r: Unit({
            domain: Domain.discrete(LEVELS5),
            traits: [Trait.diverging()],
          }),
        },
      })
    )
      .flow(spread({ by: "q", dir: "y" }), stack({ by: "r", dir: "x" }))
      .mark(rect({ w: "n" }))
      .toDisplayList({ w: 300, h: 200 });
    const boxes = rectsOf(dl);
    // The rows come in data order (q3, q2, q1, reversed); within a row the
    // parts follow the schema's order, so each row's Neutral is its third
    // part, or its second when SD is missing.
    const byRow = [boxes.slice(0, 5), boxes.slice(5, 9), boxes.slice(9, 14)];
    const neutral = [byRow[0][2], byRow[1][1], byRow[2][2]];
    const centers = neutral.map((b) => b.x + b.w / 2);
    check(
      "every row's Neutral middle sits on one x",
      centers.every((c) => Math.abs(c - centers[0]) < 1e-6),
      JSON.stringify(centers)
    );
    check(
      "parts follow the schema order within a row",
      byRow.every((row) => row.every((b, i) => i === 0 || b.x > row[i - 1].x))
    );
  }

  console.log("\n# a schema keeps what the data array already carries");
  {
    const edge = { HasQuantity: { name: "x" } };
    const binned = setColumnTypes(
      [
        { start: 0, end: 5, count: 2 },
        { start: 5, end: 10, count: 1 },
      ],
      { start: edge, end: edge, count: { HasUnit: { unit: "count" } } }
    );
    const typedRows = await applySchema(
      srcTyped(binned, {
        values: {
          count: SrcUnit({
            domain: Domain.discrete([0, 1, 2]),
            traits: [Trait.ordered()],
          }),
        },
      })
    );
    check(
      "a column's quantity survives a schema for another column",
      getColumnTypes(typedRows)?.start?.HasQuantity?.name === "x",
      JSON.stringify(getColumnTypes(typedRows))
    );
    check(
      "a typed entry is the column's whole type, with its domain",
      JSON.stringify(getColumnTypes(typedRows)?.count) ===
        JSON.stringify({
          HasLevels: { levels: [0, 1, 2] },
          HasOrder: {},
          HasDomain: { lo: 1, hi: 2 },
        }),
      JSON.stringify(getColumnTypes(typedRows)?.count)
    );
    check(
      "applySchema does not tag the caller's array",
      getColumnTypes(binned)?.count?.HasLevels === undefined
    );
  }

  console.log("\n# a value outside the order fails where the order is used");
  {
    const rows = [
      { r: "SD", n: 1, q: "q0" },
      { r: "Refused", n: 1, q: "q1" },
      { r: "A", n: 1, q: "q2" },
    ];
    const filtered = await errorOf(() =>
      chart(
        typed(rows, {
          values: {
            r: Unit({
              domain: Domain.discrete(LEVELS5),
              traits: [Trait.ordered()],
            }),
          },
        })
      )
        .flow(
          filter((row: any) => row.r !== "Refused"),
          stack({ by: "r", dir: "x" })
        )
        .mark(rect({ w: "n" }))
        .toDisplayList({ w: 100, h: 100 })
    );
    check(
      "a filter in the flow can drop a stray level",
      filtered === undefined,
      filtered
    );
    const kept = await errorOf(() =>
      chart(
        typed(rows, {
          values: {
            r: Unit({
              domain: Domain.discrete(LEVELS5),
              traits: [Trait.ordered()],
            }),
          },
        })
      )
        .flow(
          filter((row: any) => row.n > 0),
          stack({ by: "r", dir: "x" })
        )
        .mark(rect({ w: "n" }))
        .toDisplayList({ w: 100, h: 100 })
    );
    check(
      "a filter that keeps a stray level keeps the order, so the error fires",
      kept !== undefined && kept.includes(`"Refused"`),
      kept
    );
    const colored = await errorOf(() =>
      chart(
        typed(rows, {
          values: {
            r: Unit({
              domain: Domain.discrete(LEVELS5),
              traits: [Trait.ordered()],
            }),
          },
        }),
        {
          scales: {
            discrete: {
              color: Color.palette(["red", "green", "blue", "cyan", "magenta"]),
            },
          },
        }
      )
        .flow(spread({ by: "q", dir: "x" }))
        .mark(rect({ h: "n", fill: "r" }))
        .toDisplayList({ w: 100, h: 100 })
    );
    check(
      "a stray level a color scale reads is an error",
      colored !== undefined && colored.includes(`"Refused"`),
      colored
    );
  }

  console.log("\n# a legend over two columns with equal levels (#1197)");
  {
    // Two columns, each in its own unit with the same levels (as two columns
    // read from the wire are: each has its own copy of the levels). The
    // legend follows the levels, not the order the values are first seen.
    const rows = [
      { g1: "high", g2: "mid", a: 1, b: 3 },
      { g1: "low", g2: "high", a: 2, b: 1 },
    ];
    const grade = () =>
      Unit({
        domain: Domain.discrete(["low", "mid", "high"]),
        traits: [Trait.ordered()],
      });
    const dl = await chart(
      typed(rows, { values: { g1: grade(), g2: grade() } }),
      {
        scales: {
          discrete: { color: Color.palette(["red", "green", "blue"]) },
        },
      }
    )
      .flow(scatter({ x: "a", y: "b" }))
      .mark(layer([circle({ r: 3, fill: "g1" }), circle({ r: 2, fill: "g2" })]))
      .toDisplayList({ w: 100, h: 100 });
    const legend = textsOf(dl).filter((t) =>
      ["low", "mid", "high"].includes(t)
    );
    check(
      "two columns whose levels are equal lists order the legend by the levels",
      legend.join() === "low,mid,high",
      legend.join()
    );
  }

  console.log("\n# a split with no `by` is a split by row identity (#998)");
  {
    const grades = [
      { grade: "high", a: 1, b: 3 },
      { grade: "low", a: 2, b: 1 },
      { grade: "mid", a: 3, b: 2 },
    ];
    const dots = (by?: unknown) =>
      chart(
        typed(grades, {
          values: {
            grade: Unit({
              domain: Domain.discrete(["low", "mid", "high"]),
              traits: [Trait.ordered()],
            }),
          },
        }),
        {
          scales: {
            discrete: { color: Color.palette(["red", "green", "blue"]) },
          },
        }
      )
        .flow(scatter({ ...(by === undefined ? {} : { by }), x: "a", y: "b" }))
        .mark(circle({ r: 3, fill: "grade" }))
        .toDisplayList({ w: 100, h: 100 });
    const legend = textsOf(await dots()).filter((t) =>
      ["low", "mid", "high"].includes(t)
    );
    check(
      "a mark under a scatter with no `by` keeps the column's order: the legend reads low, mid, high",
      legend.join() === "low,mid,high",
      legend.join()
    );
    // No `by` is `chunk(1)`, a position key. (A key function returning the
    // row's position is not the same thing: its keys are values, which
    // label an axis when axes are on.)
    const noBy = drawn(await dots());
    check(
      "no `by` renders exactly as `by: chunk(1)`",
      noBy === drawn(await dots(chunk(1)))
    );

    const units = Array.from({ length: 7 }, (_, i) => ({
      i,
      k: i % 2 ? "x" : "y",
    }));
    const grid = (by: unknown) =>
      chart(units, {
        scales: { discrete: { color: Color.palette(["red", "blue"]) } },
        axes: false,
      })
        .flow(
          spread({ by, dir: "y", spacing: 1 }),
          spread({ dir: "x", spacing: 1 })
        )
        .mark(rect({ w: 4, h: 4, fill: "k" }))
        .toDisplayList({ w: 100, h: 100 });
    const chunked = await grid(chunk(3));
    check(
      "with no axes, `by: chunk(3)` renders exactly as `by` row position over 3",
      drawn(chunked) ===
        drawn(await grid((_r: unknown, i: number) => Math.floor(i / 3)))
    );
    // The marks: the legend's swatches carry their rows of the scale too.
    const cells = rectsOf(chunked).filter(
      (r: any) => r.datum?.[0]?.i !== undefined
    );
    const ys = [...new Set(cells.map((r) => r.y))];
    check(
      "`chunk(3)` over 7 rows makes 3 rows of rects",
      ys.length === 3 && cells.length === 7,
      JSON.stringify(ys)
    );
    check(
      "`chunk(3)` keys name no field, so they draw no axis labels",
      textsOf(chunked).every((t) => !["0", "1", "2"].includes(t)),
      textsOf(chunked).join()
    );
    // Only a position key (no `by`, or `chunk(n)`) is synthetic. A key
    // function's keys are values like a field's: they label a category
    // axis, which has no title, since no field names it.
    const eras = textsOf(
      await chart(
        [
          { year: 1990, v: 1 },
          { year: 2010, v: 3 },
          { year: 2020, v: 2 },
        ],
        { axes: true }
      )
        .flow(
          spread({
            by: (d: { year: number }) => (d.year > 2000 ? "new" : "old"),
            dir: "x",
          })
        )
        .mark(rect({ w: 10, h: 10 }))
        .toDisplayList({ w: 100, h: 100 })
    );
    check(
      "a key function's category axis is labeled by its keys, with no title",
      eras.join() === "old,new",
      eras.join()
    );
    const chunkAxes = textsOf(
      await chart(units, { axes: true })
        .flow(spread({ by: chunk(3), dir: "x" }))
        .mark(rect({ w: 4, h: 4 }))
        .toDisplayList({ w: 100, h: 100 })
    );
    check(
      "a `chunk(n)` key draws no axis even when axes are on",
      chunkAxes.length === 0,
      chunkAxes.join()
    );

    // An empty scope rendered on its own has no data: its mark gets none,
    // and the schema has nothing to type.
    const alone = await chart({ w: 100, h: 100 })
      .mark(rect({ x: 0, y: 0, w: 10, h: 10 }))
      .toDisplayList({ w: 100, h: 100 })
      .then(
        (dl: any) => rectsOf(dl).length,
        (e: Error) => e.message
      );
    check("an empty `chart()` renders on its own", alone === 1, String(alone));

    const seen: unknown[] = [];
    await chart(grades)
      .flow(spread({ dir: "x" }))
      .mark(
        rect({ w: 4, h: 4 }).label((d: unknown) => {
          seen.push(d);
          return "";
        })
      )
      .toDisplayList({ w: 100, h: 100 });
    check(
      "a mark under a split with no `by` gets `[row]`",
      seen.length === 3 &&
        seen.every((d) => Array.isArray(d) && d.length === 1),
      JSON.stringify(seen)
    );

    const nested = [[{ v: 1 }, { v: 2 }], [{ v: 3 }]];
    const items: unknown[] = [];
    await chart(nested)
      .flow(spread({ dir: "x" }))
      .mark(
        rect({ w: 4, h: 4 }).label((d: unknown) => {
          items.push(d);
          return "";
        })
      )
      .toDisplayList({ w: 100, h: 100 });
    check(
      "a split never looks inside an item: an array item is one item, `[item]`",
      JSON.stringify(items) === JSON.stringify(nested.map((x) => [x])),
      JSON.stringify(items)
    );
  }

  console.log("\n# typed writes the types on a copy of the rows");
  {
    const rows = [{ a: 1, b: "x" }];
    const once = srcTyped(rows, { values: { a: "USD" } });
    const twice = srcTyped(once, {
      values: { b: SrcUnit({ domain: Domain.discrete(["x"]) }) },
    });
    check(
      "the caller's array is left untyped, and the rows are shared",
      getColumnTypes(rows) === undefined && once !== rows && once[0] === rows[0]
    );
    check(
      "typing typed rows keeps the types they carry",
      getColumnTypes(twice)?.a?.HasUnit?.unit === "USD" &&
        getColumnTypes(twice)?.b?.HasLevels !== undefined &&
        getColumnTypes(once)?.b === undefined
    );
    const keys = await errorOf(() => srcTyped(rows, { schema: {} } as any));
    check(
      "an option other than keys and values is an error",
      keys?.includes('typed has the unknown option "schema"') === true,
      keys
    );
    const bad = await errorOf(() =>
      srcTyped(rows, { values: { a: 3 as any } })
    );
    check(
      "an entry is checked where it is written",
      bad?.includes('typed: column "a" has the entry 3') === true,
      bad
    );
  }

  console.log("\n# units and column records cross the wire as traits");
  {
    // The same values, spelled in Python, write the same wire form: Python's
    // test_ast.py compares its `to_ir()` against this one fixture.
    const USD = Unit("USD", { traits: [Trait.summable()] });
    const Celsius = Unit("°C");
    const Stars = Unit("stars", {
      domain: Domain.discrete([1, 2, 3, 4, 5]),
      traits: [Trait.ordered()],
    });
    const doc = await Serialize.toJSON(
      chart(
        typed([{ balance: 1 }], {
          values: {
            balance: { name: "Balance", unit: USD },
            revenue: USD,
            area: "km²",
            temp: { unit: Celsius },
            noon: Unit("°C at noon", { traits: [Trait.point()] }),
            humidity: Unit("share", {
              domain: Domain.continuous({ min: 0, max: 1 }),
            }),
            sales: { unit: USD, domain: Domain.continuous({ min: 0 }) },
            region: Unit({
              domain: Domain.discrete(["n", "s"]),
              traits: [Trait.diverging()],
            }),
            party: Unit({ domain: Domain.discrete(["Dem", "Rep", "Ind"]) }),
            heading: Unit("°", {
              domain: Domain.continuous({ min: 0, max: 360 }),
              traits: [Trait.cyclic()],
            }),
            compass: Unit({
              domain: Domain.discrete(["N", "E", "S", "W"]),
              traits: [Trait.cyclic()],
            }),
            rating: { name: "Rating", unit: Stars },
            day: Unit.time({ zone: "UTC" }),
            sold: {
              name: "Sold",
              unit: Unit.time({ zone: "America/New_York" }),
            },
            wait: Unit.duration,
          },
        })
      ).mark(rect({}))
    );
    const sorted = (v: unknown): unknown =>
      Array.isArray(v)
        ? v.map(sorted)
        : v !== null && typeof v === "object"
          ? Object.fromEntries(
              Object.entries(v)
                .sort(([a], [b]) => a.localeCompare(b))
                .map(([k, x]) => [k, sorted(x)])
            )
          : v;
    const wire = JSON.stringify(sorted((doc.root.data as any)?.values));
    const fixture = JSON.stringify(sorted(schemaWireFixture));
    check(
      "typed values of Units, names and records serialize to the shared fixture",
      wire === fixture,
      wire
    );
    // A record of the wire form is read back to the same column types.
    const back = await applySchema(
      srcTyped([{ balance: 1 }], { values: schemaWireFixture as any })
    );
    check(
      "and the wire form reads back with the area's unit name alone",
      getColumnTypes(back)?.area?.HasUnit?.traits === undefined &&
        getColumnTypes(back)?.revenue?.HasUnit?.traits?.CanSum !== undefined
    );
  }

  console.log("\n# a loop: Trait.cyclic()");
  {
    const Degrees = SrcUnit("°", {
      domain: Domain.continuous({ min: -180, max: 180 }),
      traits: [Trait.cyclic()],
    });
    check(
      "one turn is the domain, and its numbers are points",
      cycleOf(Degrees.type)?.period === 360 &&
        Degrees.type.HasUnit?.difference?.unit === "Δ°"
    );
    check(
      "naming Trait.point() too is the same unit",
      JSON.stringify(
        SrcUnit("°", {
          domain: Domain.continuous({ min: -180, max: 180 }),
          traits: [Trait.point(), Trait.cyclic()],
        }).type
      ) === JSON.stringify(Degrees.type)
    );
    const values = (...vs: number[]) =>
      vs.map((v) => (Degrees(v) as any).datum).join(",");
    check(
      "a value is read in one turn, its high end excluded",
      values(190, 180, -180, 10, -190) === "-170,-180,-180,10,170",
      values(190, 180, -180, 10, -190)
    );
    const rows = [{ dir: 190 }, { dir: 10 }, { dir: null }, { dir: 180 }];
    const turned = (await applySchema(
      srcTyped(rows, { values: { dir: Degrees } })
    )) as any[];
    check(
      "a column's values are too, on copies of the rows",
      turned.map((r) => r.dir).join(",") === "-170,10,,-180" &&
        rows[0].dir === 190,
      JSON.stringify(turned)
    );
    const own = await errorOf(() =>
      columnTypeOf("v", {
        unit: Degrees,
        domain: Domain.continuous({ min: 0 }),
      } as any)
    );
    check(
      "a column in a cyclic unit has no domain of its own",
      own ===
        `typed: column "v" has a domain of its own, but its unit has ` +
          `Trait.cyclic(), and the unit's domain is the loop. For a loop cut ` +
          `at another place, define another unit.`,
      own
    );
    const byName = await errorOf(() =>
      applySchema(
        srcTyped([{ a: 10, v: 20 }], {
          values: {
            a: Degrees,
            v: { unit: "°", domain: Domain.continuous({ min: 0, max: 90 }) },
          },
        })
      )
    );
    check(
      "nor when it names the unit another column defines",
      byName === own,
      byName
    );
    // What a map computes is in the unit the map names, not the column's.
    const wind = (await applySchema(
      srcTyped([{ dir: 0 }, { dir: 90 }], { values: { dir: Degrees } })
    )) as any[];
    const at = (accessor: any): any => inferPos(accessor, wind);
    for (const options of [undefined, { unit: "km" }]) {
      const mean = at(srcField("dir").map((d) => 4 * d, options)).datum;
      check(
        "a mapped value off the loop has a plain mean" +
          (options === undefined ? ", with no unit too" : ""),
        mean === 180,
        mean
      );
    }
    // A unit a map names gives its ends and its loop too.
    const back = at(srcField("dir").map((d) => d + 170, { unit: Degrees }));
    check(
      "a mapped value on a loop is read in one turn, and its mean is a direction",
      Math.abs(back.datum - -145) < 1e-9 &&
        back.quantity.cycle?.origin === -180 &&
        back.quantity.ends?.max === 180,
      back
    );
    const fold = at(srcField("dir").reduce(() => 190, { unit: Degrees }));
    check("and so is what a reduce gives", fold.datum === -170, fold);
    // A name alone is the unit the chart's columns define by it.
    for (const [name, by] of [
      ["a mapped", srcField("dir").map((d) => d + 170, { unit: "°" })],
      ["a reduced", srcField("dir").reduce(() => 215, { unit: "°" })],
    ] as const) {
      const named = at(by);
      check(
        `${name} value in a unit by name is in the chart's unit of that name`,
        Math.abs(named.datum - -145) < 1e-9 &&
          named.quantity.unit.difference?.unit === "Δ°" &&
          named.quantity.cycle?.period === 360,
        named
      );
    }
    const other = at(srcField("dir").map((d) => d + 170, { unit: "km" }));
    check("and a name no column defines is a new unit", other.datum === 215);
    const windowed = applyWindowMaps(
      [10, 350] as any,
      [{ op: "map", fn: (d: number) => d + 180, unit: "°" }],
      "dir",
      wind
    ) as any[];
    check(
      "and so for a map over an operator's entries",
      windowed[0].datum === -170 && windowed[1].datum === 170,
      JSON.stringify(windowed)
    );
  }

  console.log("\n# ends hold up to rounding error");
  {
    const Share = SrcUnit("share", {
      domain: Domain.continuous({ min: 0, max: 1 }),
    });
    const read = (v: number) =>
      errorOf(async () => {
        const rows = await applySchema(
          srcTyped([{ v: 0.5 }, { v }], { values: { v: Share } })
        );
        return inferPos("v" as any, rows);
      });
    for (const v of [1.0000000000000002, 1 - 0.9 - 0.1])
      check(`${v} is a share`, (await read(v)) === undefined, await read(v));
    for (const v of [1.0001, -0.0001, Infinity, -Infinity])
      check(`${v} is no share`, (await read(v)) !== undefined);
    check(
      "Infinity is no value of the unit",
      !!(await errorOf(() => Share(Infinity)))
    );
    // Another value of the column excuses none, however large.
    for (const ends of [{ min: 0 }, { min: 0, max: 1e15 }]) {
      const Amount = SrcUnit("n", { domain: Domain.continuous(ends) });
      const e = await errorOf(async () =>
        inferPos(
          "v" as any,
          (await applySchema(
            srcTyped([{ v: 1e15 }, { v: -500 }], { values: { v: Amount } })
          )) as any[]
        )
      );
      check(
        `-500 beside 1e15 is not ${JSON.stringify(ends)}`,
        e?.includes("outside its ends: -500.") === true,
        e
      );
    }
    // What a map or a reduce computes is checked as a column is.
    const rows = [{ v: 1 }, { v: 2 }];
    const doubled = (options: any) =>
      srcField("v").map((x: number) => x * 2, options);
    for (const [by, how, value] of [
      [doubled({ unit: Share }), "map(...)", "values", "2, 4"],
      [
        srcField("v").reduce(() => 1.5, { unit: Share }),
        "reduce(...)",
        "a value",
        "1.5",
      ],
      [
        (srcField("v").reduce(() => ({ hi: 3 }), { unit: Share }) as any).hi(),
        "reduce(...).hi()",
        "a value",
        "3",
      ],
    ].map(([by, how, one, v]) => [
      by,
      how,
      `${one} outside the ends of its unit: ${v}.`,
    ])) {
      const e = await errorOf(() => inferPos(by as any, rows));
      check(
        `${how} past its unit's ends throws`,
        e?.startsWith(`field("v").${how} gives ${value} `) === true &&
          e.includes("every value is from 0 to 1"),
        e
      );
    }
    const inside = inferPos(
      srcField("v").map((x: number) => x / 2, { unit: Share }) as any,
      rows
    ) as any;
    check("and one within them does not", inside.datum === 0.75);
  }

  console.log("\n# a column's own domain");
  {
    const Share = SrcUnit("share", {
      domain: Domain.continuous({ min: 0, max: 1 }),
    });
    const ends = (entry: any) => columnTypeOf("v", entry).HasEnds;
    check(
      "a column's ends and its unit's both hold",
      JSON.stringify(
        ends({ unit: Share, domain: Domain.continuous({ min: -1, max: 0.5 }) })
      ) === '{"min":0,"max":0.5}'
    );
    check(
      "a column may have ends and no unit",
      JSON.stringify(ends({ domain: Domain.continuous({ min: 0 }) })) ===
        '{"min":0}'
    );
    const bad: [string, any, string][] = [
      [
        "ends the unit has none of",
        { unit: Share, domain: Domain.continuous({ min: 2 }) },
        `typed: column "v" has a domain of numbers at least 2, but its ` +
          `unit's numbers are from 0 to 1, so no two values are in both.`,
      ],
      [
        "levels as a column's own domain",
        { domain: Domain.discrete([1, 2]) },
        `typed: column "v" has a domain of levels. Levels are its unit's: ` +
          `{ unit: Unit({ domain: Domain.discrete(levels) }) }. A column's ` +
          `own domain is the ends of its numbers, ` +
          `Domain.continuous({ min, max }).`,
      ],
      [
        "ends on a column of levels",
        {
          unit: SrcUnit({ domain: Domain.discrete([1, 2]) }),
          domain: Domain.continuous({ min: 0 }),
        },
        `typed: column "v" has both levels and ends. Its values are a list ` +
          `of levels, Domain.discrete(levels), or numbers between two ends, ` +
          `Domain.continuous({ min, max }).`,
      ],
      [
        "a wire end that is no number",
        { HasEnds: { min: "0" } },
        `Domain.continuous: min must be a finite number, got 0. Leave it ` +
          `out when there is no end on that side.`,
      ],
    ];
    for (const [name, entry, message] of bad) {
      const got = await errorOf(() => columnTypeOf("v", entry));
      check(`${name} throws`, got === message, got);
    }
  }

  console.log("\n# a wire HasUnit has only its own keys");
  {
    const bad = {
      "the old key classes": { unit: "USD", classes: { CanSum: {} } },
      "a list of Trait values": { unit: "USD", traits: [Trait.summable()] },
      "an unknown unit trait": { unit: "USD", traits: { CanMultiply: {} } },
    };
    for (const [name, HasUnit] of Object.entries(bad)) {
      const got = await errorOf(() => columnTypeOf("usd", { HasUnit } as any));
      check(
        `${name} throws`,
        got?.includes("HasUnit") === true &&
          got.includes('Unit("USD", { traits: [Trait.summable()] })'),
        got
      );
    }
    check(
      "a well-formed record passes",
      columnTypeOf("usd", { HasUnit: { unit: "USD", traits: { CanSum: {} } } })
        .HasUnit?.traits?.CanSum !== undefined
    );
    const midpoint = await errorOf(() =>
      columnTypeOf("rating", {
        HasLevels: { levels: [1, 2] },
        HasOrder: {},
        HasMidpoint: { at_: 1 },
      } as any)
    );
    check(
      "a misspelled key in another trait throws, naming it",
      midpoint?.includes('"HasMidpoint.at_"') === true &&
        midpoint.includes("HasMidpoint is a record { at }"),
      midpoint
    );
    const wire = await errorOf(() =>
      srcTyped([], {
        values: {
          usd: { HasUnit: { unit: "USD", classes: { CanSum: {} } } } as any,
        },
      })
    );
    check(
      "typed checks a wire record too",
      wire?.includes('"HasUnit.classes"') === true,
      wire
    );
    check(
      "the engine's own units pass (instant with a zone, its difference)",
      columnTypeOf("t", SrcUnit.time({ zone: "UTC" }).type as any).HasUnit
        ?.difference?.unit === "duration",
      undefined
    );
  }

  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
