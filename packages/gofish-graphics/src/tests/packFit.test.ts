/**
 * The engine fixes from the custom layouts prototype, read off the display
 * list of the built library:
 *
 * - `pack` fits its bounds when its marks draw sizes from data (#967): its
 *   diameter is a claim in the size scale, which the scope solves, and a
 *   pack inside it draws on the same scale.
 * - `enclose`, handed a box, lays its members out in the box less its
 *   padding, so its outline is inside the box.
 * - A circle with a data position and a data size spans the interval from
 *   the position to the position plus the size, as a rect does (#1417).
 *
 * Run: `pnpm build && tsx src/tests/packFit.test.ts` (wired as
 * `pnpm test:pack-fit`).
 */
// @ts-ignore -- dist may not exist at typecheck time; the test script builds first.
import * as GoFish from "../../dist/index.js";
import { packEnclose, packSiblings } from "d3-hierarchy";
import { check, items, report } from "./testHelpers";
// The source, for the checks that count a pack's trial layouts.
import * as Src from "../lib";
import { GoFishNode } from "../ast/_node";

const { chart, circle, ellipse, enclose, pack, rect, layer, ref, v, Shape } =
  GoFish as any;

type Disc = { cx: number; cy: number; r: number };

/** The circles of a display list, in paint order, in the root's frame. */
const discsOf = (dl: any): Disc[] => {
  const out: Disc[] = [];
  const walk = (it: any, dx: number, dy: number) => {
    const [tx, ty] = translateOf(it.transform);
    if (it.kind === "ellipse" || it.kind === "circle")
      out.push({
        cx: dx + tx + it.cx,
        cy: dy + ty + it.cy,
        r: it.rx ?? it.r,
      });
    for (const c of it.children ?? []) walk(c, dx + tx, dy + ty);
  };
  dl.items.forEach((it: any) => walk(it, 0, 0));
  return out;
};

const translateOf = (t: unknown): [number, number] => {
  const m = /translate\(\s*([-\d.e]+)[ ,]+([-\d.e]+)\s*\)/.exec(
    typeof t === "string" ? t : ""
  );
  return m ? [Number(m[1]), Number(m[2])] : [0, 0];
};

/** The smallest circle around the discs. */
const around = (ds: Disc[]) => {
  const c = packEnclose(ds.map((d) => ({ x: d.cx, y: d.cy, r: d.r })))!;
  return { cx: c.x, cy: c.y, d: 2 * c.r };
};

/** The smallest gap between two discs. */
const minGap = (ds: Disc[]) => {
  let m = Infinity;
  for (let i = 0; i < ds.length; i++)
    for (let j = i + 1; j < ds.length; j++) {
      const [a, b] = [ds[i], ds[j]];
      m = Math.min(m, Math.hypot(a.cx - b.cx, a.cy - b.cy) - a.r - b.r);
    }
  return m;
};

const near = (a: number, b: number, tol = 0.05) => Math.abs(a - b) <= tol;

const rows = [
  { g: "a", v: 1 },
  { g: "a", v: 4 },
  { g: "a", v: 9 },
  { g: "b", v: 2 },
  { g: "b", v: 5 },
  { g: "c", v: 3 },
  { g: "c", v: 7 },
  { g: "c", v: 1 },
];

console.log("# pack fits its bounds when its circles draw sizes from data");
{
  const dl = await chart(rows)
    .flow(pack({ spacing: 3 }))
    .mark(circle({ r: "v" }))
    .toDisplayList({ w: 300, h: 200 });
  const ds = discsOf(dl);
  const c = around(ds);
  check(
    "a flat pack of data radii is as tall as the 200 px it is given",
    near(c.d, 200, 0.5),
    c
  );
  check(
    "it is in the middle of the 300 by 200 px it is given",
    near(c.cx, 150, 0.5) && near(c.cy, 100, 0.5),
    c
  );
  check(
    "its radii keep the data's ratios (9 : 1)",
    near(
      Math.max(...ds.map((d) => d.r)) / Math.min(...ds.map((d) => d.r)),
      9,
      1e-6
    ),
    ds.map((d) => d.r)
  );
  check("its gap is 3 px", near(minGap(ds), 3, 0.01), minGap(ds));
}

console.log("# nested packs share one size scale and fill the bounds");
{
  const dl = await chart(rows)
    .flow(pack({ by: "g", spacing: 6 }), pack({ spacing: 2 }))
    .mark(circle({ r: "v" }))
    .toDisplayList({ w: 240, h: 240 });
  const ds = discsOf(dl);
  // The outer pack packs the inner packs' circles: the circle around each
  // group's discs.
  const groups = ["a", "b", "c"].map((g) => {
    const inner = around(ds.filter((_, i) => rows[i].g === g));
    return { cx: inner.cx, cy: inner.cy, r: inner.d / 2 };
  });
  const c = around(groups);
  const sigmas = ds.map((d, i) => d.r / [1, 4, 9, 2, 5, 3, 7, 1][i]);
  check(
    "every circle is drawn at one scale",
    Math.max(...sigmas) - Math.min(...sigmas) < 1e-6,
    sigmas
  );
  check(
    "the outer pack is as wide as the 240 px it is given",
    near(c.d, 240, 0.5),
    c
  );
  check(
    "the gaps are 2 px inside a group and 6 px between groups",
    near(minGap(ds), 2, 0.01) && near(minGap(groups), 6, 0.05),
    [minGap(ds), minGap(groups)]
  );
}

console.log("# large data values do not lay a child out large");
{
  // At σ = 1 these radii are millions of pixels: a pack that read its
  // claim there would lay each fillet enclosure out that wide.
  const big = rows.map((r) => ({ ...r, v: r.v * 1e6 }));
  const start = performance.now();
  const dl = await chart(big)
    .flow(
      pack({ by: "g", spacing: 6 }),
      enclose({ shape: Shape.fillet({ radius: 8 }), padding: 3 }),
      pack({ spacing: 2 })
    )
    .mark(circle({ r: "v" }))
    .toDisplayList({ w: 240, h: 240 });
  const ms = performance.now() - start;
  const c = around(discsOf(dl));
  // No time bound: a loaded runner is slow with nothing wrong. The trial
  // layouts are counted below instead.
  check("it fits the 240 px it is given", c.d <= 240.5 && c.d > 150, {
    d: c.d,
    ms,
  });
}

console.log("# a box of two data sizes and a ratio claims the box it draws");
{
  // It draws in the 2 x 2 box of ratio 1 inside 10 x 2: a claim of 10
  // would put the search's bound at a σ where the pack is 160 px.
  const dl = await pack({}, [
    ellipse({ w: v(10), h: v(2), aspectRatio: 1 }),
    circle({ r: v(1) }),
  ]).toDisplayList({ w: 400, h: 400 });
  const c = around(discsOf(dl));
  check("it fills the 400 px it is given", c.d <= 400.5 && c.d > 399, c.d);
}

console.log("# a child that fills its room has no size a pack can claim");
{
  let message = "";
  try {
    await chart(rows)
      .flow(pack())
      .mark((d: any) =>
        d[0].v > 5 ? rect({ h: "v" })(d) : circle({ r: "v" })(d)
      )
      .toDisplayList({ w: 240, h: 240 });
  } catch (e) {
    message = String(e);
  }
  check(
    "a pack of data sizes with a rect of no width throws, not draws at σ = 0",
    message.includes("has no size"),
    message
  );
}

console.log("# huge data values are sizes, not a child that fills its room");
{
  // A fixed radius threshold read radii of 1e21 data units as a child that
  // fills its room. Fills its room means its circle changes with the room.
  for (const big of [1e21, 1e30]) {
    let ds: Disc[] = [];
    let message = "";
    try {
      ds = discsOf(
        await pack({ spacing: 2 }, [
          circle({ r: v(big) }),
          circle({ r: v(2 * big) }),
        ]).toDisplayList({ w: 200, h: 200 })
      );
    } catch (e) {
      message = String(e);
    }
    check(
      `a pack of radii ${big} and ${2 * big} fills the 200 px it is given`,
      ds.length === 2 && near(around(ds).d, 200, 0.5),
      message || ds
    );
  }
}

console.log("# a pack of data sizes never draws past its room");
{
  // The pack's diameter has no closed form in σ, and d3 rearranges its
  // circles as σ changes, so it is not even monotone. The scope searches
  // it for a σ that fits. Over 867 packs that can fit, none draws past its
  // room beyond rounding (1e-9 of the room); some draw short of it, where
  // d3's arrangement jumps past the room. The counts are the ones the
  // design measured (#1425): 64 short by more than 1 px, worst 12.7%.
  const sets = [
    [1, 1.3, 2, 5, 8, 0.5, 3],
    Array(12).fill(1),
    [10, 0.1, 0.1, 0.1, 0.1, 0.1],
    Array.from({ length: 16 }, (_, i) => i + 1),
  ];
  const gaps = [0, 1, 2, 5, 10, 30, 60];
  // The pack of the gaps alone: what it draws at σ = 0.
  const gapsAlone = (r: number[], g: number) => {
    const cs = r.map(() => ({ r: g / 2, x: 0, y: 0 }));
    packSiblings(cs);
    return around(cs.map((c) => ({ cx: c.x, cy: c.y, r: 0 }))).d;
  };
  let n = 0;
  let past = 0;
  let short = 0;
  let worst = 0;
  for (const r of sets)
    for (const g of gaps)
      for (let room = 40; room <= 1200; room += 37) {
        if (gapsAlone(r, g) > room) continue;
        n++;
        const d = around(
          discsOf(
            await pack(
              { spacing: g },
              r.map((x) => circle({ r: v(x) }))
            ).toDisplayList({ w: room, h: room })
          )
        ).d;
        if (d > room * (1 + 1e-9)) past++;
        if (room - d > 1) short++;
        worst = Math.max(worst, (room - d) / room);
      }
  check("none of 867 packs draws past its room", n === 867 && past === 0, {
    n,
    past,
  });
  check(
    "at most 64 are short by more than 1 px, by at most 12.7%",
    short <= 64 && worst <= 0.127,
    { short, worst }
  );
}

console.log("# twelve circles with 30 px gaps fit 1076 px");
{
  // Sampled at doubling σs, the claim's chord missed a jump here and drew
  // 79 px past the room.
  const ds = discsOf(
    await pack(
      { spacing: 30 },
      Array.from({ length: 12 }, () => circle({ r: v(1) }))
    ).toDisplayList({ w: 1076, h: 1076 })
  );
  const d = around(ds).d;
  check("they fit, within rounding", d <= 1076 + 1e-6 && d > 1070, d);
}

console.log("# a pack of stroked circles fills its room by their paths");
{
  // A stroked circle's claim reaches past its path by half its stroke on
  // each side, and the pack reads paths: its line below must not.
  for (const room of [200, 3]) {
    const ds = discsOf(
      await pack({}, [
        circle({ r: v(1), stroke: "black", strokeWidth: 4 }),
      ]).toDisplayList({ w: room, h: room })
    );
    check(
      `in ${room} px its circle's path fills the room`,
      Math.abs(2 * ds[0].r - room) < 1e-6,
      ds[0]
    );
  }
}

console.log("# a pack whose gaps alone overflow its room holds its circle");
{
  const ow = console.warn;
  console.warn = () => {};
  // The pack's box, read after its layout.
  let w = 0;
  const layout = GoFishNode.prototype.layout;
  GoFishNode.prototype.layout = function (this: GoFishNode, ...args) {
    const out = layout.apply(this, args);
    if (this.type === "pack") {
      const box = this.geometry().box;
      w = box.max[0] - box.min[0];
    }
    return out;
  } as typeof layout;
  try {
    const ds = discsOf(
      await Src.pack(
        { spacing: 60 },
        Array.from({ length: 12 }, () => Src.circle({ r: Src.v(1) }))
      ).toDisplayList({ w: 100, h: 100 })
    );
    const d = around(ds).d;
    check(
      "its box is as wide as its circle, not the room",
      d > 100 && w >= d - 1e-6,
      { d, w }
    );
  } finally {
    GoFishNode.prototype.layout = layout;
    console.warn = ow;
  }
}

console.log("# with no spacing, a pack fills its room");
{
  const ds = discsOf(
    await pack(
      {},
      Array.from({ length: 12 }, () => circle({ r: v(1) }))
    ).toDisplayList({ w: 500, h: 500 })
  );
  const d = around(ds).d;
  check("twelve equal circles fit 500 px", d <= 500 + 1e-6 && d > 470, d);
}

console.log("# packs in a spread share one scale");
{
  const radii = [
    [1, 2, 3],
    [4, 1],
    [2, 2, 2, 2],
  ];
  const ds = discsOf(
    await Src.spread(
      { dir: "x", spacing: 10 },
      radii.map((rs) =>
        Src.pack(
          { spacing: 3 },
          rs.map((x) => Src.circle({ r: Src.v(x) }))
        )
      )
    ).toDisplayList({ w: 600, h: 300 })
  );
  const scales = ds.map((d, i) => d.r / radii.flat()[i]);
  const right = Math.max(...ds.map((d) => d.cx + d.r));
  const left = Math.min(...ds.map((d) => d.cx - d.r));
  check(
    "every circle is drawn at one scale, and the spread fits its 600 px",
    Math.max(...scales) - Math.min(...scales) < 1e-9 &&
      left >= -1e-6 &&
      right <= 600 + 1e-6,
    { scales, left, right }
  );
}

console.log("# the search lays out no child much wider than the room");
{
  // Count the trial layouts of each enclose, the σs they are read at, and
  // the widest one drawn. A child that answers its circle by a trial
  // layout is laid out at each σ the search reads, so the widest must stay
  // near the room even for data of 1e21.
  let layouts = 0;
  let widest = 0;
  const sigmas = new Set<number | undefined>();
  const layout = GoFishNode.prototype.layout;
  GoFishNode.prototype.layout = function (this: GoFishNode, ...args) {
    const out = layout.apply(this, args);
    if (this.type === "enclose") {
      layouts++;
      sigmas.add(args[1]?.[0]?.sigma);
      const box = this.geometry().box;
      widest = Math.max(
        widest,
        box.max[0] - box.min[0],
        box.max[1] - box.min[1]
      );
    }
    return out;
  } as typeof layout;
  try {
    const fillet = (kids: unknown[]) =>
      Src.enclose(
        { shape: Src.Shape.fillet({ radius: 4 }), padding: 3 },
        kids as never
      );
    const cases: [string, any][] = [
      [
        "one level",
        Src.pack(
          { spacing: 4 },
          [1, 2, 3, 4, 5, 6].map((x) => fillet([Src.circle({ r: Src.v(x) })]))
        ),
      ],
      [
        "nested, data of 1e21",
        Src.pack(
          { spacing: 6 },
          [1, 2, 3].map((k) =>
            fillet([
              Src.pack(
                { spacing: 2 },
                [1, 2, 3].map((x) => Src.circle({ r: Src.v(x * k * 1e21) }))
              ),
            ])
          )
        ),
      ],
      // Composed with a bar, the pack's claim is summed and negated on its
      // way to the scope (`d + 0 − (d + 0)`), and it must keep its line.
      [
        "in a layer with a bar",
        Src.layer([
          Src.pack(
            { spacing: 4 },
            [1, 2, 3, 4].map((x) => fillet([Src.circle({ r: Src.v(x) })]))
          ),
          Src.rect({ w: 20, h: 20 }),
        ]),
      ],
      // Middle alignment subtracts a max of the pack's claim
      // (`d/2 − max(0, d/2 − 10)`), which no line bounds below, so the
      // search doubles up from the least σ: many more reads, none past twice
      // one that fits.
      [
        "in a middle-aligned spread",
        Src.spread({ dir: "x", alignment: "middle" }, [
          Src.pack(
            { spacing: 4 },
            [1, 2, 3, 4].map((x) => fillet([Src.circle({ r: Src.v(x) })]))
          ),
          Src.rect({ w: 20, h: 20 }),
        ]),
      ],
    ];
    for (const [label, node] of cases) {
      layouts = 0;
      widest = 0;
      sigmas.clear();
      const bounded = label !== "in a middle-aligned spread";
      const ds = discsOf(await node.toDisplayList({ w: 400, h: 400 }));
      check(
        `${label}: it fits 400 px${bounded ? ", reads about 54 σs with about 2 trial layouts of each child at each," : ""} and lays out nothing wider than 2 rooms`,
        around(ds).d <= 400 + 1e-6 &&
          (!bounded || (sigmas.size <= 60 && layouts <= 3 * 60 * 6)) &&
          widest <= 800,
        { d: around(ds).d, layouts, sigmas: sigmas.size, widest }
      );
    }
  } finally {
    GoFishNode.prototype.layout = layout;
  }
}

console.log("# a pack whose data sizes are all 0 draws them at 0 px");
{
  // 0 is 0 px at every σ, so the pack needs none; it used to throw "has no
  // size".
  let error = "";
  let ds: Disc[] = [];
  try {
    ds = discsOf(
      await pack({ spacing: 2 }, [
        circle({ r: v(0) }),
        circle({ r: v(0) }),
      ]).toDisplayList({ w: 100, h: 100 })
    );
  } catch (e) {
    error = String(e);
  }
  check(
    "it draws two circles of radius 0",
    error === "" && ds.length === 2 && ds.every((d) => d.r === 0),
    error || ds
  );
}

console.log("# a ref in a pack of data sizes has no size before layout");
{
  let message = "";
  try {
    await layer([circle({ r: 10 }).name("a")])
      .relate(() => [pack({ spacing: 2 }, [ref("a"), circle({ r: v(3) })])])
      .toDisplayList({ w: 200, h: 200 });
  } catch (e) {
    message = String(e);
  }
  check(
    "it throws an error that names #1429",
    message.includes("#1429"),
    message
  );
}
{
  // A ref inside a child with no closed-form circle: a trial layout would
  // lay the ref out before its target is placed.
  let message = "";
  try {
    await layer([circle({ r: 10 }).name("a")])
      .relate(() => [
        pack({ spacing: 2 }, [
          enclose({ padding: 3 }, [ref("a"), circle({ r: v(2) })]),
          circle({ r: v(3) }),
        ]),
      ])
      .toDisplayList({ w: 200, h: 200 });
  } catch (e) {
    message = String(e);
  }
  check(
    "a ref inside a child throws the same error",
    message.includes("#1429"),
    message
  );
}

console.log("# a node rendered twice draws as a fresh one does");
{
  // The pack's claim is worked out once per node; a second render, at
  // another size, reads it again and must draw as a fresh build does.
  const build = () =>
    pack({ spacing: 6 }, [
      enclose({ shape: Shape.fillet({ radius: 8 }), padding: 3 }, [
        pack({ spacing: 2 }, [circle({ r: v(1) }), circle({ r: v(4) })]),
      ]),
      enclose({ shape: Shape.fillet({ radius: 8 }), padding: 3 }, [
        pack({ spacing: 2 }, [circle({ r: v(9) }), circle({ r: v(2) })]),
      ]),
    ]);
  const node = build();
  for (const s of [200, 400]) {
    const again = discsOf(await node.toDisplayList({ w: s, h: s }));
    const fresh = discsOf(await build().toDisplayList({ w: s, h: s }));
    check(
      `at ${s} px, a second render of one node is the fresh render`,
      JSON.stringify(again) === JSON.stringify(fresh),
      { again, fresh }
    );
  }
}

console.log("# a pack of pixel sizes keeps them");
{
  const dl = await chart(rows)
    .flow(pack({ spacing: 2 }))
    .mark(circle({ r: 10 }))
    .toDisplayList({ w: 400, h: 400 });
  const ds = discsOf(dl);
  check(
    "every circle has its 10 px radius",
    ds.every((d) => near(d.r, 10, 1e-9)),
    ds.map((d) => d.r)
  );
}
{
  // A child with a pixel size of its own is a pixel size, whatever σ is
  // inside it (here a spread's band σ for rects with no width).
  let layouts = 0;
  const layout = GoFishNode.prototype.layout;
  GoFishNode.prototype.layout = function (this: GoFishNode, ...args) {
    layouts++;
    return layout.apply(this, args);
  } as typeof layout;
  try {
    await Src.pack(
      { spacing: 2 },
      [1, 2, 3].map(() =>
        Src.spread({ dir: "x", w: 50, h: 50 }, [
          Src.rect({ h: 30 }),
          Src.rect({ h: 50 }),
        ])
      )
    ).toDisplayList({ w: 400, h: 400 });
  } finally {
    GoFishNode.prototype.layout = layout;
  }
  check(
    "children of a fixed size with a σ inside them are laid out once, not searched",
    layouts < 100,
    layouts
  );
}

console.log("# a pack of a negative data size throws, not draws at 0 px");
{
  let message = "";
  try {
    await pack({ spacing: 2 }, [
      circle({ r: v(-3) }),
      circle({ r: v(2) }),
    ]).toDisplayList({ w: 200, h: 200 });
  } catch (e) {
    message = String(e);
  }
  check("it throws an error", message.includes("[gofish] pack"), message);
}

console.log("# a pack of data sizes in a scatter throws (#1433)");
{
  let message = "";
  try {
    await chart([
      { g: "a", lon: 0, lat: 0, c: 4000 },
      { g: "b", lon: 1, lat: 1, c: 2000 },
    ])
      .flow(
        GoFish.scatter({ by: "g", x: "lon", y: "lat" }),
        pack({ spacing: 1 })
      )
      .mark(circle({ r: "c" }))
      .toDisplayList({ w: 400, h: 300 });
  } catch (e) {
    message = String(e);
  }
  check(
    "it throws an error that names #1433, as main threw for every pack of data sizes",
    message.includes("#1433"),
    message
  );
}

console.log("# a pack spaces stroked circles by their paths");
{
  const dl = await pack({ spacing: 4 }, [
    circle({ r: 10, stroke: "black", strokeWidth: 4, fill: "white" }),
    circle({ r: 10, stroke: "black", strokeWidth: 4, fill: "white" }),
  ]).toDisplayList({ w: 200, h: 200 });
  const ds = discsOf(dl);
  check(
    "a pack's spacing of 4 px is between the circles' paths",
    near(minGap(ds), 4, 1e-6),
    minGap(ds)
  );
}

console.log("# enclose lays its members out inside the box it is handed");
{
  // A member that fills its room across: before the fix it filled the
  // whole 200 px and the outline drew 220 px, past the canvas.
  const dl = await enclose(
    { shape: Shape.box(), padding: 10, stroke: "black", fill: "none" },
    [rect({ h: 50, fill: "red" })]
  ).toDisplayList({ w: 200, h: 200 });
  const [outline, member] = items(dl).filter((it) => it.kind === "rect");
  check(
    "the outline is the 200 px it is handed",
    near(outline.x!, 0) && near(outline.w!, 200),
    outline
  );
  check(
    "the member fills the box less the padding (180 px)",
    near(member.x!, 10) && near(member.w!, 180),
    member
  );
}
{
  const dl = await chart(rows, { w: 200, h: 200 })
    .flow(
      enclose({ shape: Shape.box(), padding: 10, stroke: "black" }),
      pack({ spacing: 2 })
    )
    .mark(circle({ r: "v" }))
    .toDisplayList();
  const ds = discsOf(dl);
  const c = around(ds);
  check(
    "the pack fills the box less the padding (180 px)",
    near(c.d, 180, 0.5),
    c
  );
  const outline = items(dl).find((it) => it.kind === "rect")!;
  check(
    "its outline is the 200 px box it is handed",
    near(outline.w!, 200, 0.05) && near(outline.h!, 200, 0.05),
    outline
  );
}

console.log("# a circle with a data position and a data size (#1417)");
{
  // The repro from #1417: a circle at x = 3 two units wide, and one at
  // x = 0 one unit wide, in 300 px. Each spans [x, x + w], as a rect does.
  const draw = (mark: any) =>
    layer([
      mark({ x: v(3), w: v(2), h: 20 }),
      mark({ x: v(0), w: v(1), h: 20 }),
    ]).toDisplayList({ w: 300, h: 100 });
  const ds = discsOf(await draw(ellipse));
  const spans = ds.map((d) => [d.cx - d.r, d.cx + d.r]);
  check(
    "the circles span [180, 300] and [0, 60], as rects do",
    near(spans[0][0], 180) &&
      near(spans[0][1], 300) &&
      near(spans[1][0], 0) &&
      near(spans[1][1], 60),
    spans
  );
  const rects = items(await draw(rect)).filter((it) => it.kind === "rect");
  check(
    "the rects of the same spec span the same intervals",
    rects.length === 2 &&
      near(rects[0].x!, 180) &&
      near(rects[0].w!, 120) &&
      near(rects[1].x!, 0),
    rects.map((r) => [r.x, r.w])
  );
}

report();
