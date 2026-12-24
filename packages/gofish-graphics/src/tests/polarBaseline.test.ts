/**
 * Polar's angular baseline: the number 0 on θ sits at `baselineAngle`, for
 * every polar coord, full circle or partial arc. A stack centered on 0 (a
 * diverging schema) is centered on the baseline angle; a range that starts at
 * 0 starts there, as before. σ still fits the whole θ range to the sweep.
 *
 * Imports from `dist` for the same lodash-ESM reason as `baseline.test.ts`.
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

/** The clock angle of `p` about the center of a 300 x 300 canvas: 0
 *  at 12 o'clock, clockwise. */
const clockAngle = ([x, y]: Pt): number =>
  ((Math.atan2(x - 150, 150 - y) + 2 * Math.PI + 1e-9) % (2 * Math.PI)) - 1e-9;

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

  // A sweep summed from its parts is a full turn, up to rounding.
  const summed = Array(12)
    .fill(Math.PI / 6)
    .reduce((a, b) => a + b, 0);
  const summedSpans = await wedgeSpans(
    chart(rows, { coord: Coord.clock({ centralAngle: summed }), axes: false })
      .flow(GoFish.spread({ by: "r", dir: "x", spacing: GoFish.fr(1) }))
      .mark(rect({ h: "n" }))
  );
  check(
    "a full turn is read up to rounding",
    summed !== 2 * Math.PI &&
      summedSpans.every(([a, b]) => Math.abs(b - a - Math.PI / 3) < 1e-3),
    JSON.stringify(summedSpans)
  );

  // Points a share apart are as many equal steps as there are points, whoever
  // makes the chain: the `spread` operator, or a layer with a `distribute`,
  // as GoTree's `combine` makes. The last is not back on the first.
  {
    const N = 9;
    const step = GoFish.Spacing.pitch(GoFish.fr(1), { at: "middle" });
    const dots = () =>
      Array.from({ length: N }, (_, i) =>
        GoFish.circle({ r: 4, y: 60, fill: "black" }).name(`d${i}`)
      );
    const chained = (order?: "reverse") =>
      GoFish.layer({ coord: Coord.clock(), w: 300, h: 300 }, [
        GoFish.layer(dots()).relate((d: any) => [
          GoFish.Constraint.distribute(
            { dir: "x", spacing: step, order },
            Array.from({ length: N }, (_, i) => d[`d${i}`])
          ),
        ]),
      ]);
    const spreadOut = GoFish.layer({ coord: Coord.clock(), w: 300, h: 300 }, [
      GoFish.spread({ dir: "x", spacing: step }, dots()),
    ]);
    for (const [label, builder] of [
      ["a spread", spreadOut],
      ["a distribute", chained()],
      ["a distribute in reverse", chained("reverse")],
    ] as const) {
      const angles = items(await builder.toDisplayList())
        .filter((it) => it.kind === "ellipse")
        .map((it) => clockAngle([it.cx!, it.cy!]))
        .sort((a, b) => a - b);
      check(
        `${label} puts ${N} points at ${N} even angles around a turn`,
        angles.length === N &&
          angles.every((a, i) => Math.abs(a - (i * 2 * Math.PI) / N) < 1e-6),
        JSON.stringify(angles)
      );
    }
  }

  // A spread placed at a datum on θ lies in part of the turn, so it has no
  // seam: the last glyph ends where the turn does, on the start of the first.
  {
    const dl = await chart(
      [1, 2, 3].flatMap((t) => ["a", "b"].map((k) => ({ t, k }))),
      { coord: Coord.clock(), axes: false }
    )
      .flow(
        GoFish.scatter({ by: "t", x: "t" }),
        GoFish.spread({
          by: "k",
          dir: "theta",
          spacing: GoFish.Spacing.pitch(0.2, { at: "middle" }),
          y: 60,
        })
      )
      .mark(GoFish.circle({ r: 20 }))
      .toDisplayList({ w: 200, h: 200 });
    const at = items(dl)
      .filter((it) => it.kind === "ellipse")
      .map((it) => [it.cx!, it.cy!] as Pt);
    const apart = (i: number, j: number) =>
      Math.hypot(at[i][0] - at[j][0], at[i][1] - at[j][1]);
    check(
      "a spread placed at a datum on θ reserves no closing gap",
      at.length === 6 && apart(0, 5) < 1e-6 && apart(0, 1) > 1,
      JSON.stringify(at)
    );
  }

  // A ring put at a pixel position still runs around the whole turn, so it
  // keeps its seam: four bands and four gaps.
  {
    const ring = GoFish.spread(
      { dir: "theta", spacing: 0.1 },
      Array.from({ length: 4 }, () => rect({ h: 20 }))
    ).name("ring");
    const dl = await GoFish.layer({ coord: Coord.polar(), w: 200, h: 200 }, [
      GoFish.layer([ring]).relate(({ ring }: any) => [
        GoFish.Constraint.position({ x: 0, y: 50 }, [ring]),
      ]),
    ]).toDisplayList({ w: 200, h: 200 });
    // The first band starts at 3 o'clock; the last ends one gap before it.
    const ends = items(dl)
      .filter((it) => it.kind === "path")
      .map((it: any) => {
        const angles = pointsOf(it.d).map(
          ([x, y]) =>
            (Math.atan2(-(y - 100), x - 100) + 2 * Math.PI + 1e-6) %
            (2 * Math.PI)
        );
        return Math.max(...angles);
      });
    check(
      "a ring at a pixel position keeps its closing gap",
      ends.length === 4 &&
        Math.abs(Math.max(...ends) - (2 * Math.PI - 0.1)) < 1e-3,
      JSON.stringify(ends)
    );
  }

  console.log("\n# innerRadius takes pixels or a percent of the outer radius");
  /** The drawn paths and the layout warnings of `builder`. */
  const drawn = async (builder: any, size: { w: number; h: number }) => {
    const warnings: string[] = [];
    const warn = console.warn;
    console.warn = (m: unknown) => void warnings.push(String(m));
    try {
      const paths = items(await builder.toDisplayList(size))
        .filter((it) => it.kind === "path")
        .map((it: any) => it.d as string);
      return { d: paths.join(""), warnings };
    } finally {
      console.warn = warn;
    }
  };
  for (const preset of ["polar", "clock"]) {
    const paths = async (innerRadius: unknown, h: number) =>
      (await drawn(centered(Coord[preset]({ innerRadius })), { w: 400, h })).d;
    const fixed = await paths(20, 200);
    check(
      `${preset} measures percent against the smaller half-dimension`,
      fixed.length > 0 && fixed === (await paths(GoFish.percent(20), 200))
    );
    check(`${preset} draws a pixel hole`, fixed !== (await paths(0, 200)));
    check(
      `${preset} recomputes percent and adds pixel offsets on resize`,
      (await paths(45, 400)) ===
        (await paths(GoFish.percent(20).offset(5), 400))
    );
    for (const invalid of [GoFish.fr(1), -1, NaN, GoFish.percent(100)]) {
      const error = await paths(invalid, 200).then(() => "", String);
      check(
        `${preset} rejects ${JSON.stringify(invalid)}`,
        error.includes("innerRadius"),
        error
      );
    }
  }
  {
    // Long names shrink the plot by trial: a trial plot smaller than the
    // hole is not an error.
    const named = (innerRadius: unknown, length = 22) =>
      chart(
        ["a", "b", "c", "d"].map((c) => ({ c: c.repeat(length), n: 1 })),
        { coord: Coord.clock({ innerRadius }), axes: true }
      )
        .flow(GoFish.spread({ by: "c", dir: "theta", spacing: 0.1 }))
        .mark(rect({ h: "n" }));
    const size = { w: 200, h: 200 };
    check(
      "a pixel hole draws beside long names",
      (await drawn(named(30), size)).d.length > 0
    );
    // Names that leave no room for a ring say so.
    check(
      "names that leave a pixel hole no ring give a warning",
      (await drawn(named(60, 35), size)).warnings.some((w) =>
        w.includes("no room for its marks")
      )
    );
    // With no size to fit, a pixel hole is still its pixels.
    const unsized = async (innerRadius: unknown) =>
      (
        await GoFish.layer({ coord: Coord.clock({ innerRadius }) }, [
          GoFish.spread(
            { dir: "theta", spacing: 0.2 },
            [1, 2, 3].map(() => rect({ h: 20 }))
          ),
        ]).toDisplayList({})
      ).viewport.h;
    const [disc, donut] = [await unsized(0), await unsized(40)];
    check(
      "a pixel hole holds in a render with no size",
      donut > disc + 40,
      JSON.stringify({ disc, donut })
    );
    const { d, warnings } = await drawn(
      centered(Coord.clock({ innerRadius: 150 })),
      size
    );
    check(
      "a hole larger than the plot draws and warns",
      d.length > 0 && warnings.some((w) => w.includes("innerRadius is 150 px")),
      warnings.join("\n")
    );
    // Padding can leave the plot no outer radius at all.
    const padded = GoFish.layer(
      {
        coord: Coord.clock({ innerRadius: GoFish.percent(50) }),
        padding: 20,
        w: 30,
        h: 30,
      },
      [GoFish.spread({ dir: "theta", spacing: 0 }, [rect({}), rect({})])]
    );
    const small = await drawn(padded, { w: 30, h: 30 }).then(() => "", String);
    check(
      "a percent hole in a plot with no room does not throw",
      small === "",
      small
    );
    // A glyph with no hole claims its own size, however the 0 is written.
    const pies = (innerRadius: unknown) =>
      chart([{ a: 1 }, { a: 2 }], { axes: false })
        .flow(GoFish.scatter({ by: "a", x: "a", y: "a" }))
        .mark(() =>
          chart(rows, { coord: Coord.clock({ innerRadius }), axes: false })
            .flow(GoFish.spread({ by: "r", dir: "theta", spacing: 0 }))
            .mark(rect({ h: 20 }))
        );
    check(
      "percent(0) is no hole",
      (await drawn(pies(0), size)).d ===
        (await drawn(pies(GoFish.percent(0)), size)).d
    );
  }
  console.log("\n# the radius ends at the center (HasEnds)");
  {
    const { ribbon, Curve } = GoFish as any;
    const size = { w: 300, h: 300 };
    const shops = [
      { shop: "A", usd: 20, low: 5 },
      { shop: "B", usd: -10, low: -12 },
      { shop: "C", usd: 15, low: 4 },
    ];
    const up = shops.map((d) => ({ ...d, usd: Math.abs(d.usd) }));
    const errorOf = async (chart: any) => {
      try {
        await chart.toDisplayList(size);
        return undefined;
      } catch (e) {
        return (e as Error).message;
      }
    };
    const wedges = (rows: any, mark: any, options: any = {}) =>
      chart(rows, { coord: Coord.clock(), axes: false, ...options })
        .flow(GoFish.spread({ by: "shop", dir: "x", spacing: 0 }))
        .mark(mark);
    const message =
      `The column "usd" has the value -10 on the r axis of a clock space, ` +
      `which is outside the ends of the axis: its values are at least 0. ` +
      `A size is drawn from 0, and the axis has nothing past its ends: ` +
      `place a mark at the value instead of sizing it, or draw the chart on ` +
      `a straight axis.`;
    const refused: Record<string, any> = {
      "a negative size": wedges(shops, rect({ h: "usd" })),
      "with axes": wedges(shops, rect({ h: "usd" }), { axes: true }),
      "around a hole": wedges(shops, rect({ h: "usd" }), {
        coord: Coord.clock({ innerRadius: 40 }),
      }),
      "with a domain that holds it": wedges(shops, rect({ h: "usd" }), {
        scales: { usd: { domain: [-20, 20] } },
      }),
      "in a layer": wedges(shops, GoFish.layer({}, [rect({ h: "usd" })])),
      "past the center in a stack": chart(
        [
          { shop: "A", usd: 5 },
          { shop: "B", usd: -10 },
        ],
        { coord: Coord.clock(), axes: false }
      )
        .flow(stack({ by: "shop", dir: "r" }))
        .mark(rect({ h: "usd" })),
    };
    for (const [name, c] of Object.entries(refused)) {
      const e = await errorOf(c);
      check(`${name} on a radius throws`, e === message, e);
    }
    const low = await errorOf(
      chart(
        [5, -10, 8].map((usd, t) => ({ t, usd })),
        { coord: Coord.clock(), axes: false }
      ).mark(ribbon({ x: "t", h: "usd", curve: Curve.smooth() }))
    );
    check("a row of a ribbon below 0 throws", low === message, low);
    // Neither a large value beside it nor its own size excuses one below 0.
    for (const usd of [-500, -1e-19, -Infinity]) {
      const beside = usd === -500 ? 1e15 : 0;
      const e = await errorOf(
        wedges(
          [
            { shop: "A", usd: beside },
            { shop: "B", usd },
          ],
          rect({ h: "usd" })
        )
      );
      check(
        `${usd} beside ${beside} throws`,
        e?.includes(`has the value ${usd} on the r axis`) === true,
        e
      );
    }
    const drawn: Record<string, any> = {
      "a size from 0 up": wedges(up, rect({ h: "usd" })),
      "a negative position": wedges(shops, rect({ cy: "usd", h: 4 })),
      "a bar between two negative positions": wedges(
        shops,
        rect({ y: "low", y2: "usd" })
      ),
      // It reaches below the 0 of the stack, but no part of it is below 0.
      "a stack centered on its middle": chart(up, {
        coord: Coord.clock(),
        axes: false,
      })
        .flow(
          GoFish.spread({
            by: "low",
            dir: "x",
            spacing: 0,
            alignment: "middle",
          }),
          stack({ by: "shop", dir: "y" })
        )
        .mark(rect({ h: "usd" })),
      // Its rows are above 0, though the curve swings below it between them.
      "a smooth ribbon whose curve overshoots": chart(
        [0, 40, 0, 0, 40, 0].map((usd, t) => ({ t, usd })),
        { coord: Coord.clock(), axes: false }
      ).mark(ribbon({ x: "t", h: "usd", curve: Curve.smooth() })),
      "a monotone ribbon": chart(
        [0.1, 0, 0.3, 0.7, 0].map((usd, t) => ({ t: t * 0.1, usd })),
        { coord: Coord.clock(), axes: false }
      ).mark(ribbon({ x: "t", h: "usd", curve: Curve.monotone() })),
      "a size below 0 by rounding": wedges(
        [...up, { shop: "D", usd: 1 - 0.9 - 0.1 }],
        rect({ h: "usd" })
      ),
      "a negative size on a straight axis": wedges(shops, rect({ h: "usd" }), {
        coord: undefined,
      }),
      // The angle turns either way from its 0, so it has no end.
      "a negative size on the angle": chart(shops, {
        coord: Coord.clock(),
        axes: false,
      })
        .flow(GoFish.spread({ by: "shop", dir: "r" }))
        .mark(rect({ w: "usd" })),
    };
    for (const [name, c] of Object.entries(drawn)) {
      const e = await errorOf(c);
      check(`${name} draws`, e === undefined, e);
    }
  }
  report();
}

main();
