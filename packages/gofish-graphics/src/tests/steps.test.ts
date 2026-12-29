/**
 * A unit's own tick steps (`HasUnit.steps`, `ticksIn` and `niceIn` in
 * steps.ts): with no steps they are d3's ticks and nice exactly; the degree
 * (`DEGREE`) goes by 1, 2, 5, 10, 15, 30, 45 and 90, and by the decimal
 * steps below 1; a geo space's graticule ticks on it, and so does a plain
 * axis over a column in a unit with steps.
 */
import { ticks as d3Ticks, nice as d3Nice } from "d3-array";
import { ticksIn, niceIn, tickLadder, ticksAtStep } from "../ast/steps";
import { DEGREE } from "../ast/measure";
// @ts-ignore -- dist may not exist at typecheck time; the test script builds first.
import * as GoFish from "../../dist/index.js";
import { check, report, textsOf } from "./testHelpers";

const { chart, polygon, scatter, circle, Coord, typed } = GoFish as any;

const same = (a: readonly number[], b: readonly number[]) =>
  a.length === b.length && a.every((x, i) => x === b[i]);

function decimalIsD3() {
  const cases: [number, number, number][] = [
    [0, 1, 10],
    [-3.7, 41.2, 7],
    [0.001, 0.0093, 5],
    [-180, 180, 10],
    [12, 12, 4],
    [-1e6, 3e7, 8],
  ];
  for (const [lo, hi, n] of cases) {
    check(
      `no steps: ticks over [${lo}, ${hi}] are d3's`,
      same(ticksIn(lo, hi, n), d3Ticks(lo, hi, n))
    );
    check(
      `no steps: nice over [${lo}, ${hi}] is d3's`,
      same(niceIn(lo, hi, n), d3Nice(lo, hi, n))
    );
  }
}

function degrees() {
  const s = DEGREE.steps;
  const stepOf = (lo: number, hi: number, n: number) => {
    const t = ticksIn(lo, hi, n, s);
    return t[1] - t[0];
  };
  check("the whole globe in 10 ticks goes by 30", stepOf(-180, 180, 10) === 30);
  check("150 degrees in 10 ticks goes by 15", stepOf(-180, -30, 10) === 15);
  check("180 degrees in 4 ticks goes by 45", stepOf(-90, 90, 4) === 45);
  check("8 degrees in 4 ticks goes by 2", stepOf(0, 8, 4) === 2);
  check(
    "below a degree the steps are decimal",
    same(ticksIn(0, 2, 10, s), d3Ticks(0, 2, 10))
  );
  check(
    "nice widens to the degree step",
    same(niceIn(-172, 168, 10, s), [-180, 180])
  );
  check(
    "the whole globe in 4 ticks goes by 90, not 100",
    stepOf(-180, 180, 4) === 90 && same(niceIn(-172, 168, 4, s), [-180, 180])
  );
  check("above 90 the steps are 90 times 1, 2, 5", stepOf(0, 3000, 4) === 900);
}

/** The graticule of a geo space ticks on the degree: a lon axis over 150
 *  degrees is labeled every 15. */
async function geoAxis() {
  const dl = await chart(
    [
      {
        ring: [
          [-170, -50],
          [-40, -50],
          [-40, 70],
        ],
      },
    ],
    {
      coord: Coord.geo("equalEarth", { lon: [-180, -30], lat: [-60, 75] }),
      axes: true,
    }
  )
    .mark(polygon({ points: "ring", fill: "#eee" }))
    .toDisplayList({ w: 600, h: 500 });
  const labels = textsOf(dl);
  check(
    "the geo lon axis is labeled every 15 degrees",
    ["-165", "-150", "-135", "-45"].every((t) => labels.includes(t)) &&
      !labels.includes("-160"),
    labels
  );
}

/** A plain axis over a column whose unit has steps ticks on them: the unit
 *  is the measure's, not the coord's. (Only the wire form declares one
 *  today.) */
async function plainAxis() {
  const rows = [
    { lat: -62, v: 1 },
    { lat: 71, v: 2 },
  ];
  const draw = (values?: Record<string, object>, h = 400) =>
    chart(typed(rows, { values }))
      .flow(scatter({ x: "v", y: "lat" }))
      .mark(circle({ r: 3 }))
      .toDisplayList({ w: 300, h });
  const plain = textsOf(await draw());
  const inDegrees = textsOf(await draw({ lat: { HasUnit: DEGREE } }));
  check(
    "a plain axis in no unit ticks on the decimal steps",
    plain.includes("-60") && plain.includes("20") && !plain.includes("15"),
    plain
  );
  check(
    "a plain axis in degrees ticks on the degree's steps",
    inDegrees.includes("-75") &&
      inDegrees.includes("15") &&
      inDegrees.includes("75") &&
      !inDegrees.includes("20"),
    inDegrees
  );
  const short = textsOf(await draw({ lat: { HasUnit: DEGREE } }, 100));
  check(
    "a short degree axis thins its labels to 45 degrees",
    ["-45", "0", "45"].every((t) => short.includes(t)) &&
      !["-75", "-60", "-30", "-15", "15", "30", "60", "75"].some((t) =>
        short.includes(t)
      ),
    short
  );
}

function ladder() {
  check(
    "the degree ladder climbs the unit's steps while two ticks still fit",
    same(tickLadder(-75, 75, 10, DEGREE.steps), [15, 30, 45])
  );
  check(
    "the degree ladder crosses from decimal steps into whole degrees",
    same(tickLadder(0, 3, 10, DEGREE.steps), [0.2, 0.5, 1, 2])
  );
  check(
    "above the last degree step the ladder climbs multiples of 90",
    same(tickLadder(0, 900, 10, DEGREE.steps), [90, 180, 450, 900])
  );
  check(
    "the ladder starts at d3's step and climbs 1, 2, 5",
    same(tickLadder(0, 70, 10), [5, 10, 20, 50])
  );
  check(
    "a step below 1 is a length, not d3's inverse",
    same(tickLadder(0, 1, 10), [0.1, 0.2, 0.5, 1])
  );
  check(
    "the densest step draws d3's ticks",
    same(ticksAtStep(-3, 7, 1), d3Ticks(-3, 7, 10))
  );
  check(
    "a coarser step draws the multiples inside the range",
    same(ticksAtStep(0, 70, 20), [0, 20, 40, 60])
  );
}

async function main() {
  decimalIsD3();
  ladder();
  degrees();
  await geoAxis();
  await plainAxis();
  report();
}

main();
