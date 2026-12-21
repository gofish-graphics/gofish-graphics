/**
 * Polar's angular baseline: the number 0 on θ sits at `baselineAngle`, for
 * every polar coord, full circle or partial arc. A stack centered on 0 (a
 * diverging schema) is centered on the baseline angle; a range that starts at
 * 0 starts there, as before. σ still fits the whole θ range to the sweep.
 *
 * Run: `pnpm build && tsx src/tests/polarBaseline.test.ts` (wired as
 * `pnpm test:polar-baseline`). Imports from `dist` for the same lodash-ESM
 * reason as `baseline.test.ts`.
 */

// @ts-ignore -- dist may not exist at typecheck time; the test script builds first.
import * as GoFish from "../../dist/index.js";
import { check, items, report, pointsOf, type Pt } from "./testHelpers";

const { chart, stack, rect, Unit, Domain, Trait, Coord, typed } = GoFish as any;

const key = ([x, y]: Pt) => `${x.toFixed(3)},${y.toFixed(3)}`;

/** Each wedge's angular span [from, to] in radians, counter-clockwise from
 *  3 o'clock (the plane is y-up, the display list y-down), in stack order.
 *  The center is the one point every wedge shares (its r = 0 corners). */
async function wedgeSpans(builder: any): Promise<[number, number][]> {
  const dl = await builder.toDisplayList({ w: 200, h: 200 });
  const paths = items(dl)
    .filter((it) => it.kind === "path")
    .map((it: any) => pointsOf(it.d));
  const shared = paths
    .map((ps: Pt[]) => new Set(ps.map(key)))
    .reduce(
      (a: Set<string>, b: Set<string>) =>
        new Set([...a].filter((k) => b.has(k)))
    );
  const [cx, cy] = [...shared][0].split(",").map(Number);
  return paths.map((ps: Pt[]) => {
    const rim = ps.filter(([x, y]) => Math.hypot(x - cx, y - cy) > 1);
    // The wedge is the arc that covers its rim points: the circle minus the
    // largest gap between neighboring angles. This does not depend on the
    // order the path visits the points, so a path that goes out and back
    // through the center (a jump of exactly π) cannot flip a wedge's sides.
    const TAU = 2 * Math.PI;
    const angles = rim
      .map(([x, y]) => (Math.atan2(-(y - cy), x - cx) + TAU) % TAU)
      .sort((a, b) => a - b);
    let gapEnd = angles[0];
    let gap = angles[0] + TAU - angles[angles.length - 1];
    for (let i = 1; i < angles.length; i++) {
      if (angles[i] - angles[i - 1] > gap) {
        gap = angles[i] - angles[i - 1];
        gapEnd = angles[i];
      }
    }
    return [gapEnd, gapEnd + TAU - gap];
  });
}

const mid = ([a, b]: [number, number]) => (a + b) / 2;
/** Equal as angles (mod 2π). */
const sameAngle = (a: number, b: number) => {
  const d =
    ((((a - b) % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI)) - Math.PI;
  return Math.abs(d) < 1e-3;
};

const LEVELS = ["a", "b", "c"];
const rows = [
  { r: "a", n: 1 },
  { r: "b", n: 2 },
  { r: "c", n: 1 },
];
const centered = (coord: any) =>
  chart(
    typed(rows, {
      values: {
        // b is the middle level: midpoint 1.5 is the middle of its cell.
        r: Unit({
          domain: Domain.discrete(LEVELS),
          traits: [Trait.diverging(1.5)],
        }),
      },
    }),
    { coord, axes: false }
  )
    .flow(stack({ by: "r", dir: "x", h: 50 }))
    .mark(rect({ w: "n" }));

async function main() {
  console.log("\n# a centered stack is centered on the baseline angle");
  for (const [label, coord, baseline] of [
    ["polar()", Coord.polar(), 0],
    [
      "polar({ baselineAngle: -π/2 })",
      Coord.polar({ baselineAngle: -Math.PI / 2 }),
      -Math.PI / 2,
    ],
    ["clock()", Coord.clock(), Math.PI / 2],
    [
      "polar({ centralAngle: π }) (a partial arc)",
      Coord.polar({ centralAngle: Math.PI }),
      0,
    ],
  ] as const) {
    const spans = await wedgeSpans(centered(coord));
    const b = spans[1];
    check(
      `${label}: the middle level is centered on the baseline angle`,
      sameAngle(mid(b), baseline),
      JSON.stringify(spans)
    );
  }

  console.log("\n# σ fits the whole range to the sweep");
  {
    // n = 1, 2, 1 over a full circle: b is half the circle, a and c a
    // quarter each.
    const spans = await wedgeSpans(centered(Coord.polar()));
    const widths = spans.map(([a, b]) => b - a);
    check(
      "full circle: the wedges are π/2, π, π/2",
      Math.abs(widths[0] - Math.PI / 2) < 1e-3 &&
        Math.abs(widths[1] - Math.PI) < 1e-3 &&
        Math.abs(widths[2] - Math.PI / 2) < 1e-3,
      JSON.stringify(widths)
    );
  }

  console.log("\n# a range that starts at 0 starts at the baseline angle");
  for (const [label, coord, baseline] of [
    ["polar()", Coord.polar(), 0],
    ["clock()", Coord.clock(), Math.PI / 2],
  ] as const) {
    const spans = await wedgeSpans(
      chart(rows, { coord, axes: false })
        .flow(stack({ by: "r", dir: "x", h: 50 }))
        .mark(rect({ w: "n" }))
    );
    // polar turns counter-clockwise, so the first wedge starts at its low
    // angle; clock turns clockwise, so it starts at its high angle.
    const start = label === "polar()" ? spans[0][0] : spans[0][1];
    check(
      `${label}: the first wedge starts at the baseline angle`,
      sameAngle(start, baseline),
      JSON.stringify(spans)
    );
  }

  for (const [label, coord, sweep] of [
    ["clock", Coord.clock(), 2 * Math.PI],
    ["polar", Coord.polar(), 2 * Math.PI],
    ["half turn", Coord.polar({ centralAngle: Math.PI }), Math.PI],
  ] as const) {
    for (const n of [3, 6]) {
      const spans = await wedgeSpans(
        chart(
          Array.from({ length: n }, (_, lake) => ({ lake, n: 1 })),
          { coord, axes: false }
        )
          .flow(
            GoFish.spread({ by: "lake", dir: "theta", spacing: GoFish.fr(3) })
          )
          .mark(rect({ h: "n" }))
      );
      const closed = sweep === 2 * Math.PI;
      const unit = sweep / (n + 3 * (closed ? n : n - 1));
      const centers = spans.map(mid).sort((a, b) => a - b);
      check(
        `${label}: ${n} bands each take one share, with three per gap`,
        spans.length === n &&
          spans.every(([a, b]) => Math.abs(b - a - unit) < 1e-3),
        JSON.stringify(spans)
      );
      if (closed)
        check(
          `${label}: equal pitch including the seam for ${n} bands`,
          centers.every((c, i) =>
            sameAngle(c + 4 * unit, centers[(i + 1) % n])
          ),
          JSON.stringify(centers)
        );
    }
  }

  // A box gap reserves the seam. A pitch already fixes the distance
  // between starts, leaving the remainder of the turn for the last bar.
  for (const [label, spacing, width] of [
    ["fixed gap", Math.PI / 6, Math.PI / 2],
    ["pitch", GoFish.Spacing.pitch((3 * Math.PI) / 4), Math.PI / 2],
  ] as const) {
    const spans = await wedgeSpans(
      chart(rows, { coord: Coord.clock(), axes: false })
        .flow(GoFish.spread({ by: "r", dir: "x", spacing }))
        .mark(rect({ h: "n" }))
    );
    check(
      `clock: ${label} gives the expected bar width`,
      spans.length === 3 &&
        spans.every(([a, b]) => Math.abs(b - a - width) < 1e-3),
      JSON.stringify(spans)
    );
  }

  // The two bars within each sector form an open row. Only the three
  // sectors share a closing gap: 3 × (bar + gap + bar + gap).
  const nested = await wedgeSpans(
    chart(
      rows.flatMap(({ r }) => [0, 1].map((k) => ({ r, k, n: 1 }))),
      { coord: Coord.clock(), axes: false }
    )
      .flow(
        GoFish.spread({ by: "r", dir: "x", spacing: GoFish.fr(1) }),
        GoFish.spread({ by: "k", dir: "x", spacing: GoFish.fr(1) })
      )
      .mark(rect({ h: "n" }))
  );
  check(
    "a nested spread uses only the gaps inside its sector",
    nested.length === 6 &&
      nested.every(([a, b]) => Math.abs(b - a - Math.PI / 6) < 1e-3),
    JSON.stringify(nested)
  );

  for (const preset of ["polar", "clock"]) {
    const paths = async (innerRadius: unknown, h: number) => {
      const doc = await centered(Coord[preset]({ innerRadius })).toDisplayList({ w: 400, h });
      return items(doc).filter(it => it.kind === "path").map((it: any) => it.d).join("");
    };
    const fixed = await paths(20, 200);
    check(preset + " measures percent against the smaller half-dimension",
      fixed.length > 0 && fixed === await paths(GoFish.percent(20), 200) && fixed !== await paths(0, 200));
    check(preset + " recomputes percent and adds pixel offsets on resize",
      await paths(45, 400) === await paths(GoFish.percent(20).offset(5), 400));
    for (const invalid of [GoFish.fr(1), -1, GoFish.percent(100)]) {
      let rejected = false;
      try { await paths(invalid, 200); } catch (error) { rejected = String(error).includes("innerRadius"); }
      check(preset + " rejects " + JSON.stringify(invalid), rejected);
    }
  }
  report();
}

main();
