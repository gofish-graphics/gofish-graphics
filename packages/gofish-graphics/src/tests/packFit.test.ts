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
import { packEnclose } from "d3-hierarchy";
import { check, items, report } from "./testHelpers";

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
  check(
    "it fits the 240 px it is given, in under 5 s",
    c.d <= 240.5 && c.d > 150 && ms < 5000,
    { d: c.d, ms }
  );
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
