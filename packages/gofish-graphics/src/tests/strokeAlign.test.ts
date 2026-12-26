/**
 * A closed shape's stroke (#1431): drawn inside its edge, so its drawing is
 * its geometry, or centered on the edge, when layout leaves room for the half
 * past it (#1428). An open path's stroke is always centered.
 */
import {
  circle,
  ellipse,
  enclose,
  fr,
  intersect,
  layer,
  line,
  petal,
  polygon,
  rect,
  region,
  spread,
  table,
  tile,
  chart,
  Constraint,
  Coord,
} from "../lib";
import { DisplayList } from "gofish-ir";
import { check, items, report } from "./testHelpers";

const STROKE = { stroke: "black", fill: "#ccc" };
const ALIGNS = ["inside", "center"] as const;
type Align = (typeof ALIGNS)[number];

/** The boxes `mark` draws, `[x, y, w, h]` each, and its layout warnings. */
async function drawn(mark: any, size: { w?: number; h?: number } = {}) {
  const warned: string[] = [];
  const warn = console.warn;
  console.warn = (...args: unknown[]) => void warned.push(String(args[0]));
  try {
    const dl = await mark.toDisplayList(size);
    return {
      size: [dl.viewport.w, dl.viewport.h],
      boxes: items(dl)
        .filter((i) => i.kind === "rect")
        .map((i) => [i.x!, i.y!, i.w!, i.h!]),
      warned,
    };
  } finally {
    console.warn = warn;
  }
}

const svgOf = async (mark: any): Promise<string> =>
  DisplayList.displayListToSVG(await mark.toDisplayList({}));

const same = (a: unknown, b: unknown) => {
  const rounded = (v: unknown) =>
    JSON.stringify(v, (_, x) =>
      typeof x === "number" ? Math.round(x * 1e6) / 1e6 : x
    );
  return rounded(a) === rounded(b);
};

/** `mark` draws `boxes`, and warns of nothing. */
async function draws(
  name: string,
  mark: any,
  size: { w?: number; h?: number },
  boxes: number[][]
) {
  const got = await drawn(mark, size);
  check(name, same(got.boxes, boxes) && got.warned.length === 0, got);
}

async function main() {
  console.log("\n# every closed mark's stroke is inside, unless centered");
  {
    const points: [number, number][] = [
      [0, 0],
      [20, 0],
      [10, 20],
    ];
    const paint = { ...STROKE, strokeWidth: 4 };
    const marks: Record<string, (o: object) => any> = {
      rect: (o) => rect({ w: 20, h: 20, ...paint, ...o }),
      circle: (o) => circle({ r: 10, ...paint, ...o }),
      ellipse: (o) => ellipse({ w: 20, h: 10, ...paint, ...o }),
      petal: (o) =>
        chart([{ k: "a" }, { k: "b" }], { coord: Coord.polar(), axes: false })
          .flow(spread({ by: "k", dir: "x", h: 40 }))
          .mark(petal({ ...paint, ...o })),
      polygon: (o) => polygon({ points, ...paint, ...o }),
      region: (o) => layer({ w: 20, h: 20 }, [region({ ...paint, ...o })]),
      enclose: (o) => enclose({ ...paint, ...o }, [rect({ w: 9, h: 9 })]),
      intersect: (o) =>
        intersect({ ...paint, ...o }, [
          rect({ w: 20, h: 20 }),
          circle({ r: 10 }),
        ]),
    };
    for (const [name, mark] of Object.entries(marks)) {
      const widths = [];
      for (const o of [
        {},
        { strokeAlign: "inside" },
        { strokeAlign: "center" },
      ]) {
        const svg = await svgOf(mark(o));
        widths.push([
          svg.includes('stroke-width="8"') && svg.includes("clip-path="),
          svg.includes('stroke-width="4"'),
        ]);
      }
      check(
        name,
        same(widths, [
          [true, false],
          [true, false],
          [false, true],
        ]),
        widths
      );
    }
    const open = await svgOf(
      layer([
        circle({ r: 2, cx: 5, cy: 5 }).name("a"),
        circle({ r: 2, cx: 50, cy: 5 }).name("b"),
      ]).relate(({ a, b }: any) => [line({ strokeWidth: 4 }, [a, b])])
    );
    check(
      "a line's stroke stays centered",
      open.includes('stroke-width="4"') && !open.includes("clip-path=")
    );
  }

  console.log("\n# an inside stroke is clipped to the shape's own outline");
  {
    const svg = DisplayList.displayListToSVG({
      ir: "gofish-display-list",
      irVersion: 0,
      viewport: { w: 40, h: 40 },
      items: [
        {
          kind: "rect",
          x: 1,
          y: 2,
          w: 30,
          h: 20,
          rx: 3,
          style: { stroke: "red", strokeWidth: 5, strokeAlign: "inside" },
        },
        {
          kind: "rect",
          x: 1,
          y: 2,
          w: 30,
          h: 20,
          style: { stroke: "none", strokeWidth: 5, strokeAlign: "inside" },
        },
      ],
    } as DisplayList.DisplayListDocument);
    const id =
      /<clipPath id="([^"]+)"><rect x="1" y="2" width="30" height="20" rx="3"\/><\/clipPath>/.exec(
        svg
      )?.[1];
    check(
      "the clip is the bare rect, and the stroke is twice as wide",
      id !== undefined &&
        svg.includes(`clip-path="url(#${id})"`) &&
        svg.includes('stroke-width="10"'),
      svg
    );
    const dot = DisplayList.displayListToSVG({
      ir: "gofish-display-list",
      irVersion: 0,
      viewport: { w: 40, h: 40 },
      items: [
        {
          kind: "ellipse",
          cx: 9,
          cy: 9,
          rx: 6,
          ry: 4,
          style: { stroke: "red", strokeWidth: 14, strokeAlign: "inside" },
        },
      ],
    } as DisplayList.DisplayListDocument);
    check(
      "a pen wider than the shape is as wide as fills it",
      dot.includes('stroke-width="8"'),
      dot
    );
    check(
      "a shape with no pen has no clip",
      svg.split("<clipPath").length === 2
    );
  }

  console.log("\n# an inside stroke never changes a layout");
  {
    const bars = (strokeWidth: number) =>
      spread(
        { dir: "x", spacing: 3 },
        [20, 40].map((h) => rect({ ...STROKE, h, strokeWidth }))
      );
    const [bare, thick] = [
      await drawn(bars(0), { w: 100, h: 60 }),
      await drawn(bars(30), { w: 100, h: 60 }),
    ];
    check("bars with a 30 px pen", same(bare, thick), { bare, thick });
  }

  console.log("\n# a box that fills its room leaves room for its ink (#1428)");
  {
    const box = (strokeWidth: number, strokeAlign: Align, o: object = {}) =>
      rect({ ...STROKE, strokeWidth, strokeAlign, ...o });
    const row = (n: number, one: () => any) =>
      spread({ dir: "x", spacing: 0 }, Array.from({ length: n }, one));

    const four = (a: Align) => row(4, () => box(8, a, { h: 40 }));
    await draws(
      "four bars with an 8 px stroke take 320 px (inside)",
      four("inside"),
      { w: 320, h: 48 },
      [0, 80, 160, 240].map((x) => [x, 0, 80, 40])
    );
    await draws(
      "four bars with an 8 px stroke take 320 px (center)",
      four("center"),
      { w: 320, h: 48 },
      [4, 82, 160, 238].map((x) => [x, 4, 78, 40])
    );
    await draws(
      "three fr boxes with a centered 3 px stroke in 93 px are 30 px each",
      row(3, () => box(3, "center", { h: 20, w: fr(1) })),
      { w: 93, h: 23 },
      [1.5, 31.5, 61.5].map((x) => [x, 1.5, 30, 20])
    );
    for (const size of [{}, { w: fr(1), h: fr(1) }])
      await draws(
        `two rows of two in 103 × 63 are 50 × 30 each (${"w" in size ? "fr" : "no size"})`,
        spread(
          { dir: "y", spacing: 0 },
          [0, 1].map(() => row(2, () => box(3, "center", size)))
        ),
        { w: 103, h: 63 },
        [
          [1.5, 1.5, 50, 30],
          [51.5, 1.5, 50, 30],
          [1.5, 31.5, 50, 30],
          [51.5, 31.5, 50, 30],
        ]
      );
    await draws(
      "one rect over the whole canvas",
      box(8, "center"),
      { w: 100, h: 60 },
      [[4, 4, 92, 52]]
    );
    await draws(
      "the same rect in a layer",
      layer([box(8, "center")]),
      { w: 100, h: 60 },
      [[4, 4, 92, 52]]
    );
    const nest = () =>
      layer([
        box(3, "center").name("outer"),
        rect({ w: 96, h: 22 }).name("inner"),
      ]).relate(({ outer, inner }: any) => [
        Constraint.nest({ x: 10, y: 10 }, [outer, inner]),
      ]);
    for (const [name, mark] of [
      ["a nest's box is its inner's with the padding", nest()],
      ["also inside another layer", layer([nest()])],
    ] as const)
      await draws(name, mark, {}, [
        [1.5, 1.5, 116, 42],
        [11.5, 11.5, 96, 22],
      ]);
    await draws(
      "a table's cell is its track, and its stroke overhangs it",
      table({ numCols: 2, spacing: 0 }, [
        rect({ w: 40, h: 20 }),
        rect({ w: 30, h: 20 }),
        box(3, "center", { h: 20 }),
        box(3, "center", { h: 20 }),
      ]),
      {},
      [
        [1.5, 0, 40, 20],
        [41.5, 0, 30, 20],
        [1.5, 20, 40, 20],
        [41.5, 20, 30, 20],
      ]
    );
  }

  console.log("\n# an enclosure's padding is measured from its members' ink");
  {
    const around = (strokeAlign: Align) =>
      enclose({ padding: 6, strokeWidth: 0 }, [
        rect({ w: 50, h: 50, ...STROKE, strokeWidth: 10, strokeAlign }),
      ]);
    for (const [align, w] of [
      ["inside", 62],
      ["center", 72],
    ] as const) {
      const got = await drawn(around(align));
      check(`a ${align} stroke: ${w} px`, same(got.size, [w, w]), got);
    }
    const filled = (strokeAlign: Align) =>
      enclose({ padding: 6, strokeWidth: 4, strokeAlign }, [
        rect({ ...STROKE, strokeWidth: 10, strokeAlign }),
      ]);
    await draws(
      "a member that fills it (inside)",
      filled("inside"),
      { w: 100, h: 60 },
      [
        [0, 0, 100, 60],
        [6, 6, 88, 48],
      ]
    );
    await draws(
      "a member that fills it (center)",
      filled("center"),
      { w: 100, h: 60 },
      [
        [2, 2, 96, 56],
        [13, 13, 74, 34],
      ]
    );
  }

  console.log("\n# a tile's cells keep their size");
  await draws(
    "two cells with an inside stroke",
    tile({}, [
      rect({ ...STROKE, strokeWidth: 8 }),
      rect({ ...STROKE, strokeWidth: 8 }),
    ]),
    { w: 200, h: 100 },
    [
      [0, 0, 100, 100],
      [100, 0, 100, 100],
    ]
  );

  report();
}
main();
