/**
 * A coordinate of a space says what it is measured in (`Coordinate.unit`,
 * coord.tsx), pixels when it says nothing. A pixel size is a length only on a
 * coordinate measured in pixels. In a space with any other, a mark sized
 * only in pixels is a point (`GoFishNode.pointSize`): it claims nothing on
 * either axis, and is drawn at its pixel size at the mapped point. What is
 * measured on the screen is composed outside the space, over refs. A box's
 * aspect lock holds only between sizes in one unit (`lockAspect` in dims.ts).
 *
 * Run: `tsx src/tests/coordUnits.test.ts` (wired as `pnpm test:coord-units`).
 */
import * as GoFish from "../lib";
import { coordinatesOf } from "../ast/coordinateTransforms/coord";
import { lockAspect } from "../ast/dims";
import { DEGREE, PIXEL, RADIAN } from "../ast/measure";
import { check, items, pointsOf, report, type Pt } from "./testHelpers";

const {
  circle,
  Binning,
  chart,
  Coord,
  Curve,
  datum,
  Effect,
  enclose,
  field,
  fr,
  layer,
  line,
  offset,
  partition,
  percent,
  petal,
  polygon,
  rect,
  ref,
  scatter,
  Shape,
  spread,
  value,
} = GoFish as any;

const N = 6;
const TURN = 2 * Math.PI;

/** The clock angle of `p` about the center of a 300 x 300 canvas: 0 at
 *  12 o'clock, clockwise. */
const clockAngle = ([x, y]: Pt): number =>
  (Math.atan2(x - 150, 150 - y) + TURN) % TURN;

/** Whether `angles` step by a turn / N from 0: `N` points and `N` equal gaps
 *  fill the turn, one gap closing it. */
const evenSteps = (angles: number[]): boolean =>
  angles.every(
    (a, i) =>
      Math.abs(((a - (i * TURN) / angles.length + TURN + 1e-9) % TURN) - 1e-9) <
      1e-6
  );

/** `N` marks made by `mark`, a share apart around a clock. */
const around = (mark: (i: number) => unknown) =>
  layer({ coord: Coord.clock(), w: 300, h: 300 }, [
    spread(
      { dir: "x", spacing: fr(1) },
      Array.from({ length: N }, (_, i) => mark(i))
    ),
  ]).toDisplayList();

const near = (a: number, b: number): boolean => Math.abs(a - b) < 1e-6;

const inClock = (children: unknown[]) =>
  layer({ coord: Coord.clock(), w: 300, h: 300 }, children).toDisplayList();

/** The centers of the circles drawn, in order. */
const circles = (dl: any): Pt[] =>
  items(dl)
    .filter((it) => it.kind === "ellipse")
    .map((it) => [it.cx, it.cy] as Pt);

/** The groups of a display list, outermost first. */
const groupsOf = (list: any[]): any[] =>
  list.flatMap((it) =>
    it.kind === "group" ? [it, ...groupsOf(it.children)] : []
  );

/** What laying `b` out warns about. */
const warned = async (b: any): Promise<string[]> => {
  const seen: string[] = [];
  const warn = console.warn;
  console.warn = (...args: unknown[]) => void seen.push(args.join(" "));
  try {
    await b.toDisplayList();
  } finally {
    console.warn = warn;
  }
  return seen;
};

async function main() {
  console.log("\n# a coordinate not in pixels says what it is measured in");

  {
    const units = (t: any) =>
      coordinatesOf(t).map((c) => (c.unit ?? PIXEL).unit);
    const shape = rect({ w: 100, h: 100 });
    const declared: [string, string[]][] = [
      ["polar", units(Coord.polar())],
      ["clock", units(Coord.clock())],
      ["wavy", units(Coord.wavy())],
      ["spiral", units(Coord.spiral())],
      ["along", units(Coord.along(shape))],
      ["envelope", units(Coord.envelope(shape))],
      ["geo", units(Coord.geo("equalEarth"))],
      ["ternary", units(Coord.ternary())],
    ];
    const expected: Record<string, string[]> = {
      polar: ["radian", "pixel"],
      clock: ["radian", "pixel"],
      wavy: ["pixel", "pixel"],
      spiral: ["radian", "pixel"],
      along: ["pixel", "pixel"],
      envelope: ["share of a span", "pixel"],
      geo: ["degree", "degree"],
      ternary: ["percent", "percent", "percent"],
    };
    check(
      "every space's coordinates are in the right units",
      declared.every(
        ([name, u]) => JSON.stringify(u) === JSON.stringify(expected[name])
      ),
      JSON.stringify(declared)
    );
  }

  console.log("\n# a mark sized only in pixels is a point of the space");

  // On θ (radians) a mark sized in pixels claims nothing, so with a gap of
  // one share between neighbors the coord fits N shares to the turn: the
  // marks are a turn / N apart, whatever their size. The rule is the
  // node's, so a circle and a rect both keep it.
  {
    const dl = await around((i) =>
      circle({ r: 4 + 3 * i, y: 60, fill: "black" })
    );
    const centers = items(dl)
      .filter((it) => it.kind === "ellipse")
      .map((it) => [it.cx, it.cy] as Pt);
    const radii = items(dl)
      .filter((it) => it.kind === "ellipse")
      .map((it) => it.rx);
    check(
      "pixel circles a share apart in polar are a turn / N apart",
      centers.length === N && evenSteps(centers.map(clockAngle)),
      JSON.stringify(centers.map(clockAngle))
    );
    check(
      "a point is drawn at its pixel size",
      radii.every((r, i) => r === 4 + 3 * i),
      JSON.stringify(radii)
    );
  }
  {
    const dl = await around((i) =>
      rect({ w: 6 + 4 * i, h: 10, y: 60, fill: "black" })
    );
    const rects = items(dl).filter(
      (it) => it.kind === "rect" || it.kind === "path"
    );
    const centers = rects.map((it) =>
      it.kind === "rect"
        ? ([it.x! + it.w! / 2, it.y! + it.h! / 2] as Pt)
        : ([NaN, NaN] as Pt)
    );
    check(
      "pixel rects a share apart in polar are a turn / N apart",
      centers.length === N && evenSteps(centers.map(clockAngle)),
      JSON.stringify(centers.map(clockAngle))
    );
  }
  // On r too, though r is in pixels: rings of circles a share apart start at
  // the center and step evenly, whatever the circles' sizes, and the disc
  // keeps room at its rim for the largest one.
  for (const radii of [
    [6, 6, 6],
    [10, 20, 30],
  ]) {
    const dl = await layer({ coord: Coord.clock() }, [
      spread(
        { dir: "y", spacing: fr(1) },
        radii.map((r) => circle({ r, fill: "black" }))
      ),
    ]).toDisplayList({ w: 300, h: 300 });
    const largest = Math.max(...radii);
    check(
      `circles of ${radii} spread on r step evenly from the center to the rim`,
      circles(dl).length === 3 &&
        circles(dl).every(([, y], i) =>
          near(y, 150 - (i * (150 - largest)) / 2)
        ),
      JSON.stringify(circles(dl))
    );
  }
  // A size in pixels beside one in the space is a length on r: a ring 12 px
  // thick takes 12 px.
  {
    const ring = (thickness: number) =>
      inClock([
        spread({ dir: "y", spacing: 0 }, [
          rect({ w: datum(1), h: thickness, fill: "black" }).name("ring"),
          rect({ w: datum(1), h: 10, fill: "red" }),
        ]),
      ]);
    const outer = (dl: any) => {
      const top = items(dl).find(
        (it) => it.style?.fill === "red" || it.style?.stroke === "red"
      ) as any;
      const [, x, y] = /M(-?[\d.]+)[, ](-?[\d.]+)/.exec(top.d)!;
      return Math.hypot(+x - 150, +y - 150);
    };
    const [thin, thick] = [outer(await ring(12)), outer(await ring(32))];
    check(
      "a pixel thickness beside a size in the space takes its room on r",
      near(thick - thin, 20),
      JSON.stringify([thin, thick])
    );
  }
  // A position of its own is where the point is, in the space's units.
  {
    const cs = circles(await inClock([circle({ r: 8, x: 0.8, y: 40 })]));
    check(
      "a circle's x and y are where its center is",
      near(clockAngle(cs[0]), 0.8) &&
        near(Math.hypot(cs[0][0] - 150, cs[0][1] - 150), 40),
      JSON.stringify(cs)
    );
  }

  console.log("\n# gaps are in the axis's own unit, or a share of its room");

  const ringOf = (spacing: unknown, coord = Coord.clock()) =>
    layer({ coord, w: 300, h: 300 }, [
      spread(
        { dir: "x", spacing, y: 90 },
        [1, 2, 3, 4, 5].map(() => circle({ r: 8 }))
      ),
    ]);
  {
    // Neighbors `step` apart at r = 90 are a chord apart, wherever the
    // space's box puts its center.
    const steps = async (b: any, step: number): Promise<boolean> => {
      const cs = circles(await b.toDisplayList());
      const chord = 2 * 90 * Math.sin(step / 2);
      return (
        cs.length === 5 &&
        cs
          .slice(1)
          .every(([x, y], i) =>
            near(Math.hypot(x - cs[i][0], y - cs[i][1]), chord)
          )
      );
    };
    check(
      "a number as a gap on an angle is radians",
      await steps(ringOf(0.5), 0.5)
    );
    check(
      "a percent as a gap on an angle is a share of the turn",
      await steps(ringOf(percent(10)), TURN / 10)
    );
    check(
      "a percent in a half turn is a share of the half",
      await steps(
        ringOf(percent(10), Coord.clock({ centralAngle: Math.PI })),
        TURN / 20
      )
    );
  }
  {
    const tooMuch = await warned(ringOf(10));
    check(
      "gaps past the end of the turn warn once, in radians",
      tooMuch.length === 1 &&
        tooMuch[0].includes("need 50 radians") &&
        tooMuch[0].includes("a full turn is 6.28 radians") &&
        tooMuch[0].includes("spacing 10 × 5 = 50 radians") &&
        tooMuch[0].includes("fr(1)") &&
        tooMuch[0].includes("percent(n)"),
      JSON.stringify(tooMuch)
    );
    check(
      "percents past the end of the turn warn once",
      (await warned(ringOf(percent(30)))).length === 1
    );
    const fits = await warned(
      layer({ coord: Coord.clock(), w: 300, h: 300 }, [
        spread(
          { dir: "x", spacing: fr(1), y: 60 },
          [1, 2, 3].map(() => circle({ r: 40 }))
        ),
      ])
    );
    check(
      "a mark's pixel size never counts against the turn",
      fits.length === 0,
      JSON.stringify(fits)
    );
  }

  console.log("\n# what is measured on the screen is drawn outside the space");

  // Anywhere on the ring, 10 px is 10 px.
  for (const [x, y] of [
    [0.8, 40],
    [3, 90],
  ]) {
    const at = async (by: object) =>
      circles(await inClock([offset(by, [circle({ r: 8, x, y })])]))[0];
    const [from, right, down] = [
      await at({}),
      await at({ x: 10 }),
      await at({ y: 10 }),
    ];
    check(
      `offset moves a mark 10 px on the screen, at ${x} rad and ${y} px`,
      near(right[0] - from[0], 10) &&
        near(right[1], from[1]) &&
        near(down[1] - from[1], 10) &&
        near(down[0], from[0]),
      JSON.stringify([from, right, down])
    );
  }
  {
    const inside = (coord: unknown) =>
      layer({ coord, w: 300, h: 300 }, [
        enclose({ padding: 4 }, [circle({ r: 8, x: 1, y: 40 })]),
      ]).toDisplayList();
    let message = "";
    await inside(Coord.clock()).catch((e: Error) => (message = e.message));
    check(
      "enclose inside a clock is an error that points outside",
      message.includes("radians") && message.includes("outside the space"),
      message
    );
    check(
      "enclose inside a space in pixels draws",
      items(await inside(Coord.wavy())).length > 1
    );
  }
  // An oval over refs contains the discs as drawn, and moves none of them.
  {
    const discs = () =>
      layer({ coord: Coord.clock(), w: 300, h: 300 }, [
        spread(
          { dir: "x", spacing: fr(1) },
          ["a", "b", "c", "d"].map((n) =>
            circle({ r: 12, y: 90, fill: "black" }).name(n)
          )
        ),
      ]);
    const dots = (dl: any) =>
      items(dl)
        .filter((it) => it.kind === "ellipse" && it.rx === 12)
        .map((it) => [it.cx, it.cy] as Pt);
    const alone = await layer({ w: 300, h: 300 }, [discs()]).toDisplayList();
    const held = await layer({ w: 300, h: 300 }, [discs()])
      .relate(() => [
        enclose({ shape: Shape.box(), padding: 5, fill: "red" }, [
          ref("a"),
          ref("b"),
        ]),
      ])
      .toDisplayList();
    check(
      "a shape drawn outside moves nothing inside",
      dots(alone).length === 4 &&
        JSON.stringify(dots(alone)) === JSON.stringify(dots(held))
    );
    const [a, b] = dots(held);
    const box = items(held).find((it) => it.style?.fill === "red") as any;
    check(
      "it holds the discs as they are drawn",
      near(box.x, a[0] - 17) &&
        near(box.y, a[1] - 17) &&
        near(box.x + box.w, b[0] + 17) &&
        near(box.y + box.h, b[1] + 17),
      JSON.stringify([a, b, box])
    );
  }

  // A group's box is around the points of its marks, so a reader outside
  // the space, and the region of an effect, take in what they draw.
  {
    const dl = await layer({ w: 300, h: 300 }, [
      layer({ coord: Coord.clock(), w: 300, h: 300 }, [
        layer([circle({ r: 20, x: 0.5, y: 80 })]).name("group"),
      ]),
    ])
      .relate(() => [
        enclose({ shape: Shape.box(), padding: 2, fill: "red" }, [
          ref("group"),
        ]),
      ])
      .toDisplayList();
    const box = items(dl).find((it) => it.style?.fill === "red") as any;
    check(
      "a box around a group of points holds them as drawn",
      near(box.w, 44) && near(box.h, 44),
      JSON.stringify(box)
    );
  }
  {
    const dl = await inClock([
      layer({ effect: Effect.blur(1) }, [
        spread(
          { dir: "x", spacing: fr(1), y: 80 },
          [1, 2, 3, 4].map(() => circle({ r: 20 }))
        ),
      ]),
    ]);
    const { region } = groupsOf(dl.items as any[]).find((g) => g.filter).filter;
    check(
      "an effect on a group of points holds them as drawn",
      region.x <= 50 &&
        region.y <= 50 &&
        region.x + region.w >= 250 &&
        region.y + region.h >= 250,
      JSON.stringify(region)
    );
  }
  // offset moves a mark however it is drawn: a petal, a nested space.
  for (const [name, mark] of [
    ["a petal", () => petal({ w: datum(1), h: 60, fill: "black" })],
    [
      "a nested space",
      () =>
        layer({ coord: Coord.clock(), w: 40, h: 40, x: 1, y: 60 }, [
          rect({ w: datum(1), h: 20, fill: "black" }),
        ]),
    ],
  ] as const) {
    const d = async (by: object) =>
      (items(await inClock([offset(by, [mark()])])) as any[])
        .filter((it) => it.d)
        .map((it) => /M(-?[\d.]+)[, ](-?[\d.]+)/.exec(it.d)!.slice(1).map(Number));
    const [from, to] = [await d({}), await d({ x: 50 })];
    check(
      `offset moves ${name}`,
      from.length > 0 &&
        from.every(
          ([x, y], i) =>
            Math.abs(to[i][0] - x - 50) < 1e-3 && Math.abs(to[i][1] - y) < 1e-3
        ),
      JSON.stringify([from, to])
    );
  }

  console.log("\n# a point has the size it is laid out at");

  // A bubble in a cell claims nothing, and is drawn at its size.
  {
    const rows = [1, 2, 7, 8, 9, 14].map((t) => ({ t, n: t }));
    const dl = await chart(rows, { coord: Coord.clock(), axes: false })
      .flow(partition({ by: field("t").bin(Binning.step(6)), dir: "y" }))
      .mark(circle({ r: field("n").sum() }))
      .toDisplayList({ w: 300, h: 300 });
    const rs = items(dl)
      .filter((it) => it.kind === "ellipse")
      .map((it) => [it.rx, it.ry] as [number, number]);
    check(
      "bubbles in the cells of a ring are round",
      rs.length === 3 && rs.every(([rx, ry]) => rx > 0 && near(rx, ry)),
      JSON.stringify(rs)
    );
  }
  // A polygon's points are places in the space, so it has its lengths.
  {
    const wedge = () =>
      polygon({
        points: [
          [0, 0],
          [1, 0],
          [1, 100],
          [0, 100],
        ],
        fill: "black",
      });
    const dl = await inClock([
      spread({ dir: "x", spacing: 0.1 }, [wedge(), wedge(), wedge()]),
    ]);
    const ends = (items(dl) as any[])
      .filter((it) => it.d)
      .map((it) =>
        Math.max(
          ...pointsOf(it.d)
            .filter(([x, y]) => Math.hypot(x - 150, y - 150) > 50)
            .map(clockAngle)
        )
      );
    check(
      "polygons side by side on an angle do not overlap",
      ends.length === 3 &&
        ends.every((a, i) => Math.abs(a - (1 + 1.1 * i)) < 1e-3),
      JSON.stringify(ends)
    );
  }

  // The rounding a fit allows is small in a turn of 6.28, so a warning's
  // parts add up to its total.
  {
    const said = await warned(
      layer({ coord: Coord.clock(), w: 300, h: 300 }, [
      spread(
        { dir: "x", spacing: 1.4 },
        [1, 2, 3, 4, 5].map(() => rect({ w: 0.08, h: 20, emX: true }))
      ),
    ]));
    check(
      "a warning names every part that is more than rounding",
      said.length === 1 && said[0].includes("0.4 radians"),
      said.join("\n")
    );
  }

  // A layer with a size of its own in a clock is so many radians wide, and
  // its room is checked as that: 2.4 radians in 2 is no rounding.
  {
    const said = await warned(
      layer({ coord: Coord.clock(), w: 300, h: 300 }, [
        layer({ w: 2, h: 50 }, [
          spread(
            { dir: "x", spacing: 1.2 },
            [1, 2, 3].map(() => rect({ w: datum(1), h: 20 }))
          ),
        ]),
      ])
    );
    check(
      "a sized layer inside a clock has its room checked in radians",
      said.length === 1 &&
        said[0].includes("on theta") &&
        said[0].includes("need 2.4 radians, but its slot has 2 radians") &&
        !said[0].includes("px"),
      said.join("\n")
    );
  }

  console.log("\n# a line runs along one axis");

  const pathsOf = async (node: any) =>
    (items(await node.toDisplayList({ w: 300, h: 200 })) as any[])
      .filter((it) => it.d)
      .map((it) => it.d as string);
  {
    const rows = [
      [0, 0],
      [1, 10],
      [2, 11],
      [3, 0],
    ].map(([a, b], id) => ({ id, a, b }));
    const [d] = await pathsOf(
      chart(rows, { axes: false })
        .flow(scatter({ by: "id", x: "a", y: "b" }))
        .mark(line({ curve: Curve.bezier() }))
    );
    const p = pointsOf(d);
    // Each inner point lies between its two control points on one line.
    const smooth = [3, 6].every((i) => {
      const [a, b, c] = [p[i - 1], p[i], p[i + 1]];
      return (
        Math.abs(
          (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])
        ) < 1e-6
      );
    });
    check("a bezier line has no corners at its points", smooth, d);
  }
  {
    // A run is as long as its data: no call takes an argument per point.
    const [d] = await pathsOf(
      line(
        { curve: Curve.linear() },
        Array.from({ length: 70000 }, (_, i) => circle({ r: 1, x: i, y: 0 }))
      )
    );
    check("a line runs through 70000 points", d.length > 70000);
  }
  {
    // Radians and pixels do not compare, so a radius does not turn the link.
    const link = async (r: number) => {
      const [a, b] = [circle({ r: 1, x: 0, y: 80 }), circle({ r: 1, x: 1.5, y: r })];
      return pathsOf(
        layer({ coord: Coord.clock(), w: 300, h: 300 }, [
          line({ curve: Curve.bezier() }, [a, b]),
        ])
      );
    };
    const ends = [await link(80.5), await link(84)].map(([d]) => pointsOf(d));
    check(
      "a link inside a clock does not turn with a small change of radius",
      ends[0].length === ends[1].length &&
        ends[0].every(([x, y], i) => Math.hypot(x - ends[1][i][0], y - ends[1][i][1]) < 6),
      JSON.stringify(ends)
    );
  }

  console.log("\n# the aspect lock holds between sizes in one unit");

  const units = (w: unknown, h: unknown) => (axis: 0 | 1) =>
    [w, h][axis] as any;
  const data = { size: value(1), embedded: true };
  const ink = { size: 10, embedded: false };
  check(
    "two data sizes in pixels are contained in the ratio",
    JSON.stringify(lockAspect([40, 20], 1, [data, data], units(PIXEL, PIXEL))) ===
      "[20,20]"
  );
  check(
    "two data sizes in one data unit are contained in the ratio",
    JSON.stringify(lockAspect([40, 20], 1, [data, data], units(DEGREE, DEGREE))) ===
      "[20,20]"
  );
  check(
    "a data size in radians and one in pixels are each kept",
    JSON.stringify(lockAspect([0.3, 20], 1, [data, data], units(RADIAN, PIXEL))) ===
      "[0.3,20]"
  );
  check(
    "a data size in radians does not set a size in pixels",
    JSON.stringify(
      lockAspect([0.3, 20], 1, [data, { embedded: true }], units(RADIAN, PIXEL))
    ) === "[0.3,20]"
  );
  check(
    "ink is pixels on any axis, so two inks are held",
    JSON.stringify(lockAspect([40, 20], 1, [ink, ink], units(RADIAN, PIXEL))) ===
      "[20,20]"
  );

  report();
}

main().catch((e) => {
  console.error(e);
  (globalThis as any).process.exit(1);
});
