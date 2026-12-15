/**
 * Polygon clipping (`geometry/clip.ts`) and the painted `intersect` it backs:
 * the exact path, the mask fill, and the loud error for a stroke with no
 * exact outline.
 *
 * Run: `pnpm build && tsx src/tests/clip.test.ts` (wired as `pnpm test:clip`).
 */
import {
  clipToConvex,
  insetConvex,
  intersectRings,
  isConvex,
} from "../ast/geometry/clip";
// @ts-ignore -- dist may not exist at typecheck time; the test script builds first.
import * as GoFish from "../../dist/index.js";
import { check, items, report } from "./testHelpers";

const {
  Binning,
  chart,
  circle,
  field,
  image,
  intersect,
  layer,
  partition,
  rect,
  region,
  ribbon,
  scatter,
  spread,
  text,
} = GoFish as any;

type Pt = [number, number];

const area = (ring: readonly Pt[]): number => {
  let a = 0;
  for (let i = 0; i < ring.length; i++) {
    const [x0, y0] = ring[i];
    const [x1, y1] = ring[(i + 1) % ring.length];
    a += x0 * y1 - x1 * y0;
  }
  return Math.abs(a) / 2;
};

const box = (x0: number, y0: number, x1: number, y1: number): Pt[] => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1],
];

const near = (a: number, b: number, eps = 1e-9) => Math.abs(a - b) <= eps;

console.log("# clipToConvex and intersectRings");
{
  const r = clipToConvex(box(0, 0, 10, 10), box(5, 5, 15, 15));
  check(
    "two overlapping squares meet in a 5 by 5 square",
    near(area(r), 25),
    r
  );
}
{
  // An L shape (not convex) clipped by a square over its corner.
  const l: Pt[] = [
    [0, 0],
    [10, 0],
    [10, 4],
    [4, 4],
    [4, 10],
    [0, 10],
  ];
  check("the L shape is not convex", !isConvex(l));
  const r = intersectRings(l, box(2, 2, 8, 8));
  // The square's 36 less the 4 by 4 corner the L does not cover.
  check(
    "a non-convex ring meets a convex one exactly",
    r !== undefined && near(area(r), 36 - 16),
    r
  );
  check(
    "the argument order does not matter",
    near(area(intersectRings(box(2, 2, 8, 8), l)!), 20)
  );
}
{
  const r = clipToConvex(box(0, 0, 1, 1), box(5, 5, 6, 6));
  check("disjoint rings meet in nothing", r.length === 0, r);
}
{
  const r = clipToConvex(box(2, 2, 3, 3), box(0, 0, 10, 10));
  check("a ring inside the other is kept whole", near(area(r), 1), r);
  const s = clipToConvex(box(0, 0, 10, 10), box(2, 2, 3, 3));
  check("a ring around the other is cut to it", near(area(s), 1), s);
}
{
  // Clockwise winding works as well as counterclockwise.
  const cw = [...box(5, 5, 15, 15)].reverse() as Pt[];
  check(
    "a clockwise clip ring clips the same",
    near(area(clipToConvex(box(0, 0, 10, 10), cw)), 25)
  );
}
{
  const l: Pt[] = [
    [0, 0],
    [10, 0],
    [10, 4],
    [4, 4],
    [4, 10],
    [0, 10],
  ];
  check(
    "two non-convex rings have no exact intersection (#1201)",
    intersectRings(l, l) === undefined
  );
}

console.log("# insetConvex");
{
  const r = insetConvex(box(0, 0, 10, 6), 1);
  check("a 10 by 6 box drawn in by 1 is 8 by 4", near(area(r), 32), r);
  check(
    "a box thinner than twice the inset draws nothing",
    insetConvex(box(0, 0, 10, 1), 1).length === 0
  );
}

console.log("# intersect with paint");
{
  const dl = await intersect(
    { fill: "#D1E4F6", stroke: "#467DA8", strokeWidth: 2 },
    [
      rect({ x: 0, y: 0, w: 100, h: 100 }),
      rect({ x: 50, y: 50, w: 100, h: 100 }),
    ]
  ).toDisplayList({ w: 200, h: 200 });
  const drawn = items(dl);
  const paths = drawn.filter((it) => it.kind === "path");
  check(
    "two rects intersect to one stroked path, with no mask",
    paths.length === 1 &&
      paths[0].style?.stroke === "#467DA8" &&
      paths[0].style?.fill === "#D1E4F6" &&
      !drawn.some((it) => it.kind === "composite"),
    drawn.map((it) => it.kind)
  );
}
{
  // The stroke is drawn centered on the result's outline, so half of it is
  // past the 50 px lens on each side: the canvas holds it (#1372).
  const warned: string[] = [];
  const warn = console.warn;
  console.warn = (...args: unknown[]) => void warned.push(String(args[0]));
  const stroked = (size?: { w: number; h: number }) =>
    intersect({ fill: "#D1E4F6", stroke: "#467DA8", strokeWidth: 2 }, [
      rect({ x: 0, y: 0, w: 100, h: 100 }),
      rect({ x: 50, y: 50, w: 100, h: 100 }),
    ]).toDisplayList(size);
  const unsized = (await stroked()).viewport;
  const fitted = await stroked({ w: 100, h: 100 });
  console.warn = warn;
  check(
    "a painted intersect's stroke takes room: 50 px lens, 52 px canvas",
    unsized.w === 52 && unsized.h === 52,
    unsized
  );
  check(
    "a painted intersect's stroke is not drawn past a given canvas",
    warned.length === 0,
    warned
  );
  const lens = items(fitted).find((it) => it.kind === "path");
  check(
    "the lens sits 1 px in from the canvas edge",
    lens !== undefined && /^M\s*1[ ,]/.test(lens.d ?? ""),
    lens?.d
  );
}
{
  const dl = await intersect({ fill: "#467DA8" }, [
    image({ href: "x.png", x: 0, y: 0, w: 100, h: 100 }),
    rect({ x: 50, y: 0, w: 100, h: 100 }),
  ]).toDisplayList({ w: 200, h: 200 });
  const composites = items(dl).filter((it) => it.kind === "composite");
  check(
    "an image operand fills through its alpha: a filled composite",
    composites.length === 1 &&
      composites[0].operator === "intersect" &&
      composites[0].fill?.[0]?.style?.fill === "#467DA8",
    composites
  );
}
{
  let message = "";
  try {
    await intersect({ fill: "#eee", stroke: "black" }, [
      text({ text: "GoFish", x: 0, y: 0, font: { size: 40 } }),
      circle({ cx: 40, cy: 20, r: 30 }),
    ]).toDisplayList({ w: 200, h: 100 });
  } catch (e) {
    message = e instanceof Error ? e.message : String(e);
  }
  check(
    "a stroke over an operand with no exact outline is a loud error",
    /intersect/.test(message) && /stroke/.test(message),
    message
  );
}
{
  // A rect's outline is what it draws: its box drawn in by its inset, with
  // its corners rounded, so a stroke over either one has an exact path.
  for (const [what, drawnRect] of [
    ["an inset rect", rect({ x: 50, w: 100, inset: 10 })],
    ["a rounded rect", rect({ x: 50, y: 50, w: 100, h: 100, rx: 20 })],
  ] as const) {
    let message = "";
    let paths: unknown[] = [];
    try {
      const dl = await intersect({ fill: "#eee", stroke: "black" }, [
        rect({ x: 0, y: 0, w: 100, h: 100 }),
        drawnRect,
      ]).toDisplayList({ w: 200, h: 200 });
      paths = items(dl).filter((it) => it.kind === "path");
    } catch (e) {
      message = e instanceof Error ? e.message : String(e);
    }
    check(
      `a stroke over ${what} is one exact path`,
      message === "" && paths.length === 1,
      message || paths
    );
  }
}
{
  // Unpainted, a composite draws as before: its operands under a mask.
  const dl = await intersect([
    rect({ x: 0, y: 0, w: 100, h: 100, fill: "red" }),
    rect({ x: 50, y: 50, w: 100, h: 100, fill: "blue" }),
  ]).toDisplayList({ w: 200, h: 200 });
  check(
    "an unpainted intersect draws no path of its own",
    !items(dl).some((it) => it.kind === "path"),
    items(dl).map((it) => it.kind)
  );
}
{
  // An operand whose exact outline is empty (a cell 10 pixels wide, which
  // an inset of 6 leaves nothing of) makes the intersection exactly empty:
  // nothing is drawn, and a stroke is no error.
  let message = "";
  let drawn: unknown[] = ["not drawn"];
  try {
    const dl = await chart([{ v: 5 }, { v: 15 }, { v: 25 }], { axes: false })
      .flow(partition({ by: field("v").bin(Binning.step(10)), dir: "x" }))
      .mark(
        intersect({ fill: "#eee", stroke: "black" }, [
          rect({ x: 0, y: 0, w: 1000, h: 50 }),
          region({ inset: 6 }),
        ])
      )
      .toDisplayList({ w: 30, h: 50 });
    drawn = items(dl).filter((it) => it.kind === "path" || it.kind === "mask");
  } catch (e) {
    message = e instanceof Error ? e.message : String(e);
  }
  check(
    "an exactly empty operand draws nothing, with no error",
    message === "" && drawn.length === 0,
    message || drawn
  );
}
{
  // The croissant spec narrow enough that the inset empties some cells:
  // the standard normal's curve, cut at its deciles.
  const normPdf = (x: number) =>
    Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);
  const grid = Array.from({ length: 401 }, (_, i) => {
    const x = -4 + (8 * i) / 400;
    return { x, pdf: normPdf(x) };
  });
  let message = "";
  try {
    await layer([
      chart(grid)
        .flow(scatter({ x: "x" }))
        .mark(ribbon({ h: "pdf", fill: "none" }).name("density")),
    ])
      .relate(({ density }: any) => [
        chart(grid)
          .flow(
            partition({
              by: field("x").bin(
                Binning.thresholds([
                  -1.2816, -0.8416, -0.5244, -0.2533, 0, 0.2533, 0.5244, 0.8416,
                  1.2816,
                ])
              ),
              dir: "x",
            })
          )
          .mark(
            intersect({ fill: "#eee", stroke: "black", strokeWidth: 2 }, [
              density,
              region({ inset: 3 }),
            ])
          ),
      ])
      .toDisplayList({ w: 150, h: 100, axes: { x: true, y: false } });
  } catch (e) {
    message = e instanceof Error ? e.message : String(e);
  }
  check("a croissant 150 pixels wide renders", message === "", message);
}

console.log("# intersect: a ribbon operand gives its exact outline");
{
  // A ribbon lowers through `connect`; its default blend, "normal", is no
  // blend, so its outline is still its region.
  const dl = await layer([
    rect({ x: 0, y: 0, w: 1, h: 10 }).name("a"),
    rect({ x: 100, y: 0, w: 1, h: 50 }).name("b"),
  ])
    .relate(({ a, b }: any) => [
      intersect({ fill: "#D1E4F6", stroke: "#467DA8" }, [
        ribbon({ fill: "#000" }, [a, b]),
        rect({ x: 0, y: 0, w: 60, h: 100 }),
      ]),
    ])
    .toDisplayList({ w: 200, h: 100 });
  const drawn = items(dl);
  check(
    "a stroked intersect of a ribbon and a rect is one exact path",
    drawn.filter((it) => it.kind === "path" && it.style?.stroke === "#467DA8")
      .length === 1 && !drawn.some((it) => it.kind === "composite"),
    drawn.map((it) => it.kind)
  );
}

console.log("# intersect paint from data");
{
  const rows = [
    { k: "a", v: 1 },
    { k: "b", v: 2 },
  ];
  const shapes = () => [
    rect({ x: 0, y: 0, w: 40, h: 40 }),
    rect({ x: 20, y: 20, w: 40, h: 40 }),
  ];
  const fills = async (fill: unknown) => {
    const dl = await chart(rows)
      .flow(spread({ by: "k", dir: "x" }))
      .mark(intersect({ fill }, shapes()))
      .toDisplayList({ w: 200, h: 100 });
    return items(dl)
      .filter((it) => it.kind === "path")
      .map((it) => it.style?.fill);
  };
  for (const [what, fill] of [
    ["a field name", "k"],
    ["an accessor", (d: any) => d.k],
  ] as const) {
    const drawn = await fills(fill);
    check(
      `fill as ${what} reads a color off each copy's rows`,
      drawn.length === 2 &&
        drawn.every((f) => typeof f === "string" && f !== "k") &&
        drawn[0] !== drawn[1],
      drawn
    );
  }
  // With no rows, an accessor has nothing to read, and the composite keeps
  // its default, as a connector does: no function reaches the node.
  const noRows = items(
    await intersect({ fill: (d: any) => d.k }, shapes()).toDisplayList({
      w: 100,
      h: 100,
    })
  );
  check(
    "an accessor fill with no rows to read leaves the composite unpainted",
    noRows.some((it) => it.kind === "composite") &&
      !noRows.some((it) => typeof it.style?.fill === "function"),
    noRows.map((it) => it.kind)
  );
}

console.log("# intersect: alpha is shape");
{
  // An operand's region is its alpha as drawn: its opacity, its stroke and
  // a fill of "none" all change the shape it gives.
  const dl = await intersect({ fill: "#467DA8" }, [
    image({ href: "x.png", x: 0, y: 0, w: 100, h: 100, opacity: 0.3 }),
    rect({
      x: 50,
      y: 0,
      w: 100,
      h: 100,
      fill: "none",
      stroke: "red",
      strokeWidth: 4,
      opacity: 0.2,
    }),
  ]).toDisplayList({ w: 200, h: 200 });
  const shapes = items(dl)
    .filter((it) => it.kind === "composite")
    .flatMap((it) => it.operands.flatMap((o: any) => o.shape ?? o.paint));
  const maskRect = shapes.find((m) => m.kind === "rect");
  const maskImage = shapes.find((m) => m.kind === "image");
  check(
    "a shape operand masks as drawn: its stroke, its fill none, its opacity",
    maskRect?.style?.fill === "none" &&
      maskRect.style.stroke === "red" &&
      maskRect.style.opacity === 0.2,
    maskRect
  );
  check(
    "an image operand masks by its own alpha, as drawn",
    maskImage?.style?.opacity === 0.3,
    maskImage
  );
}

console.log("# intersect opacity");
{
  const two = () => [
    rect({ x: 0, y: 0, w: 100, h: 100, fill: "red" }),
    rect({ x: 50, y: 50, w: 100, h: 100, fill: "blue" }),
  ];
  const unpainted = items(
    await intersect({ opacity: 0.5 }, two()).toDisplayList({ w: 200, h: 200 })
  ).filter((it) => it.kind === "composite");
  check(
    "opacity alone fades the composited operands",
    unpainted.length === 1 && unpainted[0].style?.opacity === 0.5,
    unpainted
  );
  const painted = items(
    await intersect({ fill: "#eee", opacity: 0.5 }, two()).toDisplayList({
      w: 200,
      h: 200,
    })
  ).filter((it) => it.kind === "path");
  check(
    "opacity fades the painted overlap",
    painted.length === 1 && painted[0].style?.opacity === 0.5,
    painted
  );
  const widthOnly = items(
    await intersect({ fill: "#eee", strokeWidth: 3 }, two()).toDisplayList({
      w: 200,
      h: 200,
    })
  ).filter((it) => it.kind === "path");
  check(
    "strokeWidth without stroke draws no stroke",
    widthOnly.length === 1 &&
      (widthOnly[0].style?.stroke === undefined ||
        widthOnly[0].style.stroke === "none"),
    widthOnly
  );
}

console.log("# intersect under a partition");
{
  // Operands at literal positions: each cell's copy is centered in its
  // cell, as a layer's would be, not stacked at the origin.
  const dl = await chart([{ v: 5 }, { v: 15 }, { v: 25 }], { axes: false })
    .flow(partition({ by: field("v").bin(Binning.step(10)), dir: "x" }))
    .mark(
      intersect([
        rect({ x: 0, y: 0, w: 90, h: 40, fill: "red" }),
        rect({ x: 30, y: 20, w: 90, h: 40, fill: "blue" }),
      ])
    )
    .toDisplayList({ w: 480, h: 120 });
  const xs = items(dl)
    .filter((it) => it.kind === "composite")
    .map((it) => Math.round(it.bbox.x));
  check(
    "each cell's composite sits in its own cell",
    xs.length === 3 && new Set(xs).size === 3,
    xs
  );
}

console.log("# intersect: a ref operand claims no room");
{
  // The density is laid out by its own chart and read through a ref, so it
  // claims nothing in each cell, and the overlap is the cell region's: on a
  // domain far from 0, as well as on one around it (#1267). The cells are
  // the curve's quartiles.
  const gauss = (x: number) => Math.exp(-0.5 * ((x - 4500) / 500) ** 2);
  const grid = Array.from({ length: 121 }, (_, i) => {
    const x = 2200 + (4600 * i) / 120;
    return { x, pdf: gauss(x) };
  });
  let message = "";
  let paths = 0;
  try {
    const dl = await layer([
      chart(grid)
        .flow(scatter({ x: "x" }))
        .mark(ribbon({ h: "pdf" }).name("density").hidden()),
    ])
      .relate(({ density }: any) => [
        chart(grid)
          .flow(
            partition({
              by: field("x").bin(Binning.thresholds([4162.8, 4500, 4837.2])),
              dir: "x",
            })
          )
          .mark(intersect({ fill: "#ddd" }, [density, region({ inset: 2 })])),
      ])
      .toDisplayList({ w: 400, h: 200 });
    paths = items(dl).filter((it) => it.kind === "path").length;
  } catch (e) {
    message = e instanceof Error ? e.message : String(e);
  }
  check(
    "a croissant on a domain away from 0 draws its four cells",
    message === "" && paths === 4,
    message || paths
  );
}

report();
