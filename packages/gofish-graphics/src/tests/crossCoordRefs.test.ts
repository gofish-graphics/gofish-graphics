/**
 * A mark outside a coordinate space reads a mark inside it where the space
 * draws it (`GoFishRef.intrinsicDims` in `_ref.tsx`): a `line` in a layer
 * outside a polar space, over points inside it, runs straight through the
 * points' drawn centers. A reader inside the space is unchanged: it still
 * reads the space's own coordinates, and its path is warped. A constraint
 * across the boundary, and a reader inside a space reading outside it, are
 * errors.
 *
 * Run: `tsx src/tests/crossCoordRefs.test.ts` (wired as
 * `pnpm test:cross-coord`).
 */
import * as GoFish from "../lib";
import { check, items, pointsOf, report, type Pt } from "./testHelpers";

const {
  chart,
  circle,
  Constraint,
  Coord,
  createName,
  Curve,
  enclose,
  fr,
  layer,
  line,
  polygon,
  rect,
  ref,
  scatter,
  selectAll,
  Shape,
  Spacing,
  spread,
} = GoFish as any;

const near = (a: Pt, b: Pt, eps = 0.01) =>
  Math.abs(a[0] - b[0]) <= eps && Math.abs(a[1] - b[1]) <= eps;
const show = (ps: Pt[]) =>
  ps.map(([x, y]) => `(${x.toFixed(2)},${y.toFixed(2)})`).join(" ");

const metrics = ["speed", "power", "range", "armor", "agility", "stealth"];
const A = [8, 6, 9, 4, 7, 5];
const B = [5, 9, 4, 8, 3, 7];
const rows = metrics.map((metric, i) => ({ metric, at: i, value: A[i] }));
const both = [
  ...metrics.map((metric, i) => ({ series: "A", metric, at: i, value: A[i] })),
  ...metrics.map((metric, i) => ({ series: "B", metric, at: i, value: B[i] })),
];
const W = 320;

/** The polar points, named `pts`. */
const points = (data = rows) =>
  chart(data)
    .flow(scatter({ by: "metric", x: "at", y: "value" }))
    .mark(circle({ r: 4, fill: "black" }).name("pts"));

/** The drawn centers of the display list's circles, in paint order. */
const centersOf = (dl: any): Pt[] =>
  items(dl)
    .filter((it) => it.kind === "ellipse")
    .map((it) => [it.cx, it.cy] as Pt);

/** The vertices of each path the display list draws in `stroke` or `fill`. */
const pathsIn = (dl: any, color: string): Pt[][] =>
  items(dl)
    .filter(
      (it) =>
        it.kind === "path" &&
        (it.style?.stroke === color || it.style?.fill === color)
    )
    .map((it) => pointsOf(it.d));

/** Whether `run` is `expected` in order (each within 0.01 px). */
const runs = (run: Pt[], expected: Pt[]) =>
  run.length === expected.length && run.every((p, i) => near(p, expected[i]));

async function main() {
  console.log("\n# a mark outside a coordinate space reads marks inside it");

  // An outer line over selected polar points.
  {
    const dl = await layer({ w: W, h: W }, [
      layer({ coord: Coord.clock() }, [points()]),
      chart(selectAll("pts")).mark(
        line({ stroke: "red", strokeWidth: 2, curve: Curve.linear() })
      ),
    ]).toDisplayList();
    const centers = centersOf(dl);
    const [path] = pathsIn(dl, "red");
    check(
      "a line outside polar runs straight through the points' drawn centers",
      centers.length === 6 && path !== undefined && runs(path, centers),
      `centers ${show(centers)}; line ${path && show(path)}`
    );
  }

  // The same through `.relate` refs, the last back to the first.
  {
    const dl = await layer({ w: W, h: W }, [
      layer({ coord: Coord.clock() }, [
        chart(rows)
          .flow(scatter({ by: "metric", x: "at", y: "value" }))
          .mark((d: any[]) => circle({ r: 4 }).name(d[0].metric)),
      ]),
    ])
      .relate((c: any) => [
        line({ stroke: "red", curve: Curve.linear() }, [
          ...metrics.map((m) => c[m]),
          c[metrics[0]],
        ]),
      ])
      .toDisplayList();
    const centers = centersOf(dl);
    const [path] = pathsIn(dl, "red");
    check(
      "a line over .relate refs across polar runs through the drawn centers",
      path !== undefined && runs(path, [...centers, centers[0]]),
      `centers ${show(centers)}; line ${path && show(path)}`
    );
  }

  // A reader inside the space is unchanged: it reads the space's own
  // coordinates and is warped, so its path is resampled into arcs, still
  // through the points.
  {
    const dl = await chart(rows, { coord: Coord.clock(), w: W, h: W })
      .flow(scatter({ by: "metric", x: "at", y: "value" }))
      .mark(circle({ r: 4 }))
      .layer(line({ stroke: "red", curve: Curve.linear() }))
      .toDisplayList();
    const centers = centersOf(dl);
    const [path] = pathsIn(dl, "red");
    const through = centers.every((c) => path?.some((p) => near(p, c, 0.05)));
    check(
      "a line inside polar is still warped (many points, through each center)",
      path !== undefined && path.length > 20 && through,
      path && `${path.length} points`
    );
  }

  // A mark with an extent: a ref across the space reads the bounding box of
  // the warped mark, so its middle is the middle of what is drawn. For a
  // spoke (a radial bar) that is the midpoint of the drawn segment.
  {
    const dl = await layer({ w: W, h: W }, [
      layer({ coord: Coord.clock() }, [
        chart([
          { k: "a", at: 0, v: 10 },
          { k: "b", at: 1, v: 5 },
        ])
          .flow(scatter({ by: "k", x: "at" }))
          .mark(rect({ w: 0, h: "v", stroke: "black" }).name("bars")),
      ]),
      chart(selectAll("bars")).mark(
        line({ stroke: "red", curve: Curve.linear() })
      ),
    ]).toDisplayList();
    const mids = items(dl)
      .filter((it) => it.kind === "path" && it.style?.stroke === "black")
      .map((it) => {
        const ps = pointsOf(it.d);
        const [a, b] = [ps[0], ps[ps.length - 1]];
        return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] as Pt;
      });
    const [path] = pathsIn(dl, "red");
    check(
      "a line over warped bars runs through the middles of their drawn boxes",
      mids.length === 2 && path !== undefined && runs(path, mids),
      `middles ${show(mids)}; line ${path && show(path)}`
    );
  }

  // Placing across the space is not defined by translates alone: an outer
  // layer's constraint over a mark inside a coordinate space is an error,
  // never a silent misplacement.
  for (const [what, constraint] of [
    [
      "align",
      ({ speed, box }: any) =>
        Constraint.align({ x: "middle", y: "middle" }, [box, speed]),
    ],
    [
      "distribute",
      ({ speed, box }: any) =>
        Constraint.distribute({ dir: "x", spacing: 0 }, [speed, box]),
    ],
  ] as const) {
    let message = "";
    try {
      await layer({ w: W, h: W }, [
        layer({ coord: Coord.clock() }, [
          chart(rows.slice(0, 2))
            .flow(scatter({ by: "metric", x: "at", y: "value" }))
            .mark((d: any[]) => circle({ r: 4 }).name(d[0].metric)),
        ]),
        rect({ w: 10, h: 10, fill: "red" }).name("box"),
      ])
        .relate((c: any) => [constraint(c)])
        .toDisplayList();
    } catch (e) {
      message = (e as Error).message;
    }
    check(
      `an outer ${what} against a mark inside a coordinate space is an error`,
      /places "speed", a mark inside a clock coordinate space/.test(message),
      message || "no error"
    );
  }

  // A reader inside one space cannot read a mark outside it.
  {
    let message = "";
    try {
      const a = createName("a");
      const b = createName("b");
      await layer({ w: W, h: W }, [
        rect({ w: 10, h: 10 }).name(a),
        rect({ w: 10, h: 10 }).name(b),
        layer({ coord: Coord.clock() }, [
          line({ stroke: "red" }, [ref(a), ref(b)]),
        ]),
      ]).toDisplayList();
    } catch (e) {
      message = (e as Error).message;
    }
    check(
      "a reader inside a space reading a mark outside it is an error",
      /inverse of the space's transform/.test(message),
      message || "no error"
    );
  }

  // An oval around two pixel circles in polar holds the discs as they are
  // drawn, though each is a point on θ in the space, and moves neither.
  {
    const R = 14;
    const ring = () =>
      layer({ coord: Coord.clock(), w: W, h: W }, [
        spread(
          { dir: "x", spacing: Spacing.pitch(fr(1), { at: "middle" }) },
          ["a", "b", "c", "d", "e"].map((k) =>
            circle({ r: R, y: 90, fill: "black" }).name(k)
          )
        ),
      ]);
    const plain = centersOf(await layer([ring()]).toDisplayList());
    const dl = await layer([ring()])
      .relate(() => [
        enclose({ shape: Shape.oval(), padding: 6, stroke: "red" }, [
          ref("b"),
          ref("c"),
        ]),
      ])
      .toDisplayList();
    const centers = centersOf(dl);
    const [oval] = pathsIn(dl, "red");
    // Every point of a disc's rim is inside the oval's outline.
    const inside = ([x, y]: Pt) =>
      oval.reduce((odd, [x1, y1], i) => {
        const [x2, y2] = oval[(i + 1) % oval.length];
        return y1 > y !== y2 > y && x < x1 + ((y - y1) / (y2 - y1)) * (x2 - x1)
          ? !odd
          : odd;
      }, false);
    const rim = ([cx, cy]: Pt): Pt[] =>
      Array.from({ length: 36 }, (_, i) => {
        const a = (i * Math.PI) / 18;
        return [cx + R * Math.cos(a), cy + R * Math.sin(a)];
      });
    const holds = [1, 2].map((i) => rim(centers[i]).every(inside));
    check(
      "an oval over refs into polar holds the drawn discs",
      oval !== undefined && holds.every(Boolean),
      `${JSON.stringify(holds)} ${oval && show(oval)}`
    );
    const shift = (ps: Pt[]) =>
      ps.map(([x, y]): Pt => [x - ps[0][0], y - ps[0][1]]);
    check(
      "the oval moves no disc",
      runs(shift(centers), shift(plain)),
      `${show(centers)}; without it ${show(plain)}`
    );
  }

  // A space's operand (the shape it reads) is no reader inside it: a space
  // built on a ref to a shape drawn beside it reads that shape.
  {
    const glass = createName("glass");
    let message = "";
    let drawn = 0;
    try {
      const dl = await layer({ w: W, h: W }, [
        polygon({
          points: [
            [0, 0],
            [80, 0],
            [60, 200],
            [20, 200],
          ],
          fill: "white",
          stroke: "black",
        }).name(glass),
        chart([{ part: "wine", amount: 40 }], {
          coord: Coord.envelope(ref(glass)),
          axes: false,
        }).mark(rect({ h: "amount", fill: "red" })),
      ]).toDisplayList();
      drawn = pathsIn(dl, "red").length;
    } catch (e) {
      message = (e as Error).message;
    }
    check(
      "a space built on a ref to a shape outside it reads that shape",
      message === "" && drawn === 1,
      message || `${drawn} red paths`
    );
  }

  report();
}

main().catch((e) => {
  console.error(e);
  (globalThis as any).process.exit(1);
});
