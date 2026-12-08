/**
 * `enclose` through the built library, read off the display list: how a
 * member's geometry reaches the outline.
 *
 * Run: `pnpm build && tsx src/tests/encloseRender.test.ts` (wired as
 * `pnpm test:enclose-render`).
 */
// @ts-ignore -- dist may not exist at typecheck time; the test script builds first.
import * as GoFish from "../../dist/index.js";
import { items, seeded } from "./testHelpers";
import { encloseOutline } from "../ast/graphicalOperators/enclose/outline";
import type { Member } from "../ast/graphicalOperators/enclose/prims";
import { pointInRing, segDist } from "../ast/geometry/plane";
import { countryPopulations } from "../data/countryPopulations";
import { gapminderCountries } from "../data/gapminderCountries";

declare const process: { exit(code: number): never };
const {
  chart,
  circle,
  createName,
  enclose,
  ellipse,
  filter,
  fr,
  layer,
  live,
  pack,
  percent,
  project,
  rect,
  ref,
  region,
  scatter,
  selectAll,
  Shape,
  spread,
  text,
  tile,
} = GoFish as any;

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

/** The width and height of a path item's points. */
const pathSize = (path: any): [number, number] => {
  const nums = (path?.d ?? "").match(/-?[\d.]+(e-?\d+)?/g)!.map(Number);
  const xs = nums.filter((_: number, i: number) => i % 2 === 0),
    ys = nums.filter((_: number, i: number) => i % 2 === 1);
  return [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
};
/** The width and height of a display list's first path. */
const firstPathSize = (dl: any) =>
  pathSize(items(dl).find((it) => it.kind === "path"));

/** The centers of a display list's circles. */
const circleCenters = (dl: any): [number, number][] =>
  items(dl)
    .filter((it) => it.kind === "ellipse" || it.kind === "circle")
    .map((it) => [it.cx ?? it.x, it.cy ?? it.y] as [number, number]);

/** The message `run` throws, or "" when it does not. */
const errorOf = async (run: () => Promise<unknown>): Promise<string> => {
  try {
    await run();
    return "";
  } catch (e) {
    return (e as Error).message;
  }
};

console.log("# Shape.oval() around an ellipse member");
{
  const dl = await enclose({ shape: Shape.oval(), padding: 4 }, [
    ellipse({ w: 200, h: 20 }),
  ]).toDisplayList({ w: 300, h: 100 });
  const [w, h] = firstPathSize(dl);
  // The ellipse grown by 4 is blunter than an ellipse at its ends, so the
  // least ellipse around it is about 224 by 29 (not 208 by 28, which leaves
  // the grown ends outside, and not the 208 by 208 circle of its larger
  // radius).
  check(
    "enclose({ shape: Shape.oval(), padding: 4 }, [ellipse({ w: 200, h: 20 })]) is a wide oval",
    w > 208 && w < 230 && h > 28 && h < 31,
    `${w.toFixed(1)} by ${h.toFixed(1)}`
  );
}

console.log("# an option a Shape kind does not have is an error naming it");
for (const [name, make] of [
  ["Shape.box", () => Shape.box({ padding: 10 })],
  ["Shape.oval", () => Shape.oval({ padding: 10 })],
  ["Shape.fillet", () => Shape.fillet({ padding: 10 })],
  ["Shape.blob", () => Shape.blob({ padding: 10 })],
  ["Shape.hull", () => Shape.hull({ padding: 10 })],
  ["Shape.spine", () => Shape.spine({ padding: 10 })],
] as [string, () => unknown][]) {
  const message = await errorOf(() =>
    enclose({ shape: make() }, [ellipse({ w: 20, h: 10 })]).toDisplayList({
      w: 100,
      h: 100,
    })
  );
  check(
    `${name}({ padding: 10 }) is an error naming padding`,
    /padding/.test(message),
    message || "no error"
  );
}

console.log("# a live strokeWidth's outline takes room, as a literal one does");
{
  // A live channel is read at resolve time (`withLiveStatics`), so the
  // node's outline is that number: the canvas holds half of it on each side.
  const viewport = async (strokeWidth: unknown) =>
    (
      await enclose({ strokeWidth, padding: 0 }, [
        rect({ w: 100, h: 50 }),
      ]).toDisplayList()
    ).viewport;
  const literal = await viewport(8);
  const fromLive = await viewport(live(() => 8));
  check(
    "enclose({ strokeWidth: live(() => 8) }) claims its outline",
    literal.w === 108 &&
      literal.h === 58 &&
      fromLive.w === literal.w &&
      fromLive.h === literal.h,
    JSON.stringify([literal, fromLive])
  );
}

console.log(
  "# enclose as a flow step, with padding from a field, and pack spacing"
);
{
  const rows = [
    { g: "a", pad: 2, r: 10 },
    { g: "a", pad: 2, r: 14 },
    { g: "b", pad: 10, r: 10 },
    { g: "b", pad: 10, r: 14 },
  ];
  const circleOf = (d: any[]) => circle({ r: d[0].r, fill: "#888" })(d);
  /** The outlines' paths, in paint order, and every circle. */
  const draw = async (padding: unknown, spacing = 0) => {
    const dl = await chart(rows)
      .flow(
        pack({ by: "g", spacing }),
        enclose({ shape: Shape.fillet({ radius: 12 }), padding, fill: "none" }),
        pack()
      )
      .mark(circleOf)
      .toDisplayList({ w: 400, h: 400 });
    return items(dl);
  };
  const constant = (await draw(4)).filter((it) => it.kind === "path");
  check(
    "a flow-step enclose draws one outline per group",
    constant.length === 2,
    `${constant.length} paths`
  );

  // Each group's outline sits its own `pad` from its circles: group b's is
  // 2 × (10 − 2) = 16 px wider than group a's.
  const fromField = (await draw("pad")).filter((it) => it.kind === "path");
  const [wa] = pathSize(fromField[0]);
  const [wb] = pathSize(fromField[1]);
  check(
    "padding: a field name is read once per group, in pixels",
    fromField.length === 2 && Math.abs(wb - wa - 16) < 0.01,
    `widths ${wa.toFixed(2)}, ${wb.toFixed(2)}`
  );

  let message = await errorOf(() =>
    chart(rows)
      .flow(enclose({ padding: "pad" }), pack())
      .mark(circleOf)
      .toDisplayList({ w: 400, h: 400 })
  );
  check(
    "padding: a field that is not constant within the group is an error",
    /padding/.test(message) && /not constant/.test(message),
    message || "no error"
  );

  message = await errorOf(() => draw("nope"));
  check(
    "padding: a string that names no column is an error naming padding",
    /enclose\(\{ padding \}\)/.test(message),
    message || "no error"
  );

  // Two circles of radius 10 packed with spacing 6 are 26 px apart.
  const centers = async (spacing: number) =>
    circleCenters(
      await pack({ spacing }, [
        circle({ r: 10, fill: "#888" }),
        circle({ r: 10, fill: "#888" }),
      ]).toDisplayList({ w: 200, h: 200 })
    );
  const [p, q] = await centers(6);
  const gap = Math.hypot(p[0] - q[0], p[1] - q[1]);
  check(
    "pack({ spacing: 6 }) keeps sibling circles 6 px apart",
    Math.abs(gap - 26) < 1e-6,
    `centers ${gap} px apart`
  );
}

console.log("# enclose around a pack lowers and hugs the circles");
{
  const dl = await enclose({ shape: Shape.blob(), padding: 4 }, [
    pack({}, [circle({ r: 30 }), circle({ r: 10 })]),
  ]).toDisplayList({ w: 200, h: 200 });
  const kinds = items(dl).map((it) => it.kind);
  check(
    "enclose(opts, [pack(...)]) renders its outline and the circles",
    kinds.filter((k) => k === "path").length === 1 && kinds.length === 3,
    JSON.stringify(kinds)
  );
}

console.log("# enclose lowers any fresh subtree, as layer does");
{
  const tree = [
    { g: "a", v: 3 },
    { g: "a", v: 1 },
    { g: "b", v: 2 },
  ];
  let kinds: string[] = [];
  const message = await errorOf(async () => {
    const dl = await chart(tree)
      .flow(
        spread({ by: "g", dir: "x", spacing: 10 }),
        enclose({ padding: 4 }),
        tile({ size: "v" })
      )
      .mark(rect({ w: 40, h: 40, fill: "#888" }))
      .toDisplayList({ w: 300, h: 100 });
    kinds = items(dl).map((it) => it.kind);
  });
  check(
    "spread → enclose → tile renders each group's outline and cells",
    message === "" && kinds.filter((k) => k === "rect").length === 5,
    message || JSON.stringify(kinds)
  );
}

console.log("# nested pack spacing is between siblings only");
{
  // Two groups of one r=10 circle each, packed with spacing 4 at both
  // levels: the inner packs carry no margin, so the circles are 24 apart.
  const rows = [
    { g: "a", r: 10 },
    { g: "b", r: 10 },
  ];
  const dl = await chart(rows)
    .flow(pack({ by: "g", spacing: 4 }), pack({ spacing: 4 }))
    .mark((d: any[]) => circle({ r: d[0].r, fill: "#888" })(d))
    .toDisplayList({ w: 200, h: 200 });
  const cs = circleCenters(dl);
  const gap = Math.hypot(cs[0][0] - cs[1][0], cs[0][1] - cs[1][1]);
  check(
    "pack({ spacing: 4 }) of packs keeps the circles 4 px apart, not 8",
    cs.length === 2 && Math.abs(gap - 24) < 1e-6,
    `centers ${gap} px apart`
  );
  const one = await pack({ spacing: 6 }, [circle({ r: 10 })]).toDisplayList();
  check(
    "pack({ spacing: 6 }) of one circle is that circle's size",
    one.viewport.w === 20 && one.viewport.h === 20,
    JSON.stringify(one.viewport)
  );
}

console.log("# pack({ spacing }) is checked");
for (const spacing of [-1, NaN, "4"]) {
  const message = await errorOf(() =>
    pack({ spacing }, [circle({ r: 10 })]).toDisplayList()
  );
  check(
    `pack({ spacing: ${JSON.stringify(spacing)} }) is an error naming spacing`,
    /pack\(\{ spacing \}\)/.test(message),
    message || "no error"
  );
}

console.log("# a flow-step enclose keeps its step through its modifiers");
{
  const rows = [
    { g: "a", r: 10 },
    { g: "a", r: 14 },
    { g: "b", r: 12 },
  ];
  const draw = async (step: unknown) => {
    const dl = await chart(rows)
      .flow(pack({ by: "g" }), step, pack())
      .mark((d: any[]) => circle({ r: d[0].r, fill: "#888" })(d))
      .toDisplayList({ w: 300, h: 300 });
    return items(dl);
  };
  const step = () => enclose({ shape: Shape.fillet(), padding: 4 });
  for (const [what, make] of [
    [".name(n)", () => step().name("region")],
    [".zOrder(n)", () => step().zOrder(-1)],
    [".translate(...)", () => step().translate({ x: 5 })],
    [".name(n).label(f)", () => step().name("region").label("g")],
  ] as [string, () => unknown][]) {
    let drawn: any[] = [];
    const message = await errorOf(async () => {
      drawn = await draw(make());
    });
    const paths = drawn.filter((it) => it.kind === "path").length;
    check(
      `enclose(opts)${what} in .flow(...) is still the flow step`,
      message === "" && paths === 2,
      message || `${paths} paths`
    );
  }
  // `.label(field)` labels each group's outline with the group's value.
  const texts = (await draw(step().label("g")))
    .filter((it) => it.kind === "text")
    .map((it) => it.text)
    .sort();
  check(
    "enclose(opts).label(f) in .flow(...) labels each group's outline",
    JSON.stringify(texts) === JSON.stringify(["a", "b"]),
    JSON.stringify(texts)
  );
}

console.log("# a box-shape enclose is packed by the circle around its box");
{
  // Each outline is a 40 by 40 box (a circle of radius 10, padding 10), so
  // pack places them by circles of radius 20√2, not the circles' own 10.
  const dl = await pack({}, [
    enclose({ padding: 10 }, [circle({ r: 10, fill: "#888" })]),
    enclose({ padding: 10 }, [circle({ r: 10, fill: "#888" })]),
  ]).toDisplayList({ w: 300, h: 300 });
  const cs = circleCenters(dl);
  const gap = Math.hypot(cs[0][0] - cs[1][0], cs[0][1] - cs[1][1]);
  check(
    "pack of two box enclosures keeps the boxes' circles apart",
    cs.length === 2 && Math.abs(gap - 40 * Math.SQRT2) < 1e-6,
    `centers ${gap} px apart`
  );
}

console.log("# clearance is a number of pixels at least 0");
for (const clearance of [NaN, -2, "4"]) {
  const message = await errorOf(() =>
    enclose({ clearance, avoiding: [] }, [
      ellipse({ w: 20, h: 10 }),
    ]).toDisplayList({ w: 100, h: 100 })
  );
  check(
    `enclose({ clearance: ${typeof clearance === "number" ? clearance : JSON.stringify(clearance)} }) is an error naming clearance`,
    /enclose\(\{ clearance \}\)/.test(message),
    message || "no error"
  );
}

console.log("# a member that fills its space may be listed in avoiding");
{
  // A listed node that is also a member is ignored, so it avoids nothing:
  // the outline is filled, and nothing is an error.
  const cells = createName("cells");
  const fresh = createName("fresh");
  const message = await errorOf(() =>
    enclose({ padding: 4, avoiding: [ref(cells)] }, [
      region({ fill: "#888" }).name(cells),
    ]).toDisplayList({ w: 100, h: 100 })
  );
  check(
    "enclose({ avoiding: [ref(m)] }, [m]) around a region that fills its space is no error",
    message === "",
    message
  );
  // a node other than the member is still an error there
  const other = await errorOf(() =>
    layer([
      rect({ x: 0, y: 0, w: 5, h: 5 }).name(fresh),
      enclose({ padding: 4, avoiding: [ref(fresh)] }, [
        region({ fill: "#888" }),
      ]),
    ]).toDisplayList({ w: 100, h: 100 })
  );
  check(
    "an avoided node that is not a member, around a member that fills its space, is an error",
    /fills the space it is given/.test(other),
    other || "no error"
  );
}

console.log(
  "# a nudge of 1e-12 to 1e-4 px moves an outline by less than 0.5 px"
);
type Pt = [number, number];
/** A path item's rings, one per subpath. */
const ringsOf = (d: string): Pt[][] =>
  d
    .split("M")
    .filter(Boolean)
    .map((s) => {
      const n = s.match(/-?[\d.]+(e-?\d+)?/g)!.map(Number);
      const r: Pt[] = [];
      for (let i = 0; i + 1 < n.length; i += 2) r.push([n[i], n[i + 1]]);
      return r;
    });
/** The farthest a point of either set of rings is from the other's edges. */
const hausdorff = (A: Pt[][], B: Pt[][]): number => {
  const dTo = (p: Pt, R: Pt[][]) => {
    let d = Infinity;
    for (const r of R)
      r.forEach((a, i) => {
        const b = r[(i + 1) % r.length];
        d = Math.min(d, segDist(p[0], p[1], a[0], a[1], b[0], b[1]));
      });
    return d;
  };
  const far = (X: Pt[][], Y: Pt[][]) => {
    let m = 0;
    for (const r of X) for (const p of r) m = Math.max(m, dTo(p, Y));
    return m;
  };
  if (!A.length || !B.length) return A.length === B.length ? 0 : Infinity;
  return Math.max(far(A, B), far(B, A));
};
/** Each coordinate nudged on its own by up to `by` px, so the ends two
 *  pieces of an outline share are no longer shared. */
const nudge = (members: Member[], rand: () => number, by: number): Member[] => {
  const j = () => (rand() - 0.5) * 2 * by;
  return members.map(
    (m): Member =>
      m.kind === "disc"
        ? { ...m, cx: m.cx + j(), cy: m.cy + j() }
        : m.kind === "segment"
          ? {
              ...m,
              a: [m.a[0] + j(), m.a[1] + j()],
              b: [m.b[0] + j(), m.b[1] + j()],
            }
          : m
  );
};
const steady = (name: string, members: Member[], o: any) => {
  const base = encloseOutline(members, o);
  const rand = seeded(1);
  let worst = 0;
  // from below the closing's tie band (1e-10 px) to well above it
  for (const by of [1e-12, 1e-9, 1e-6, 1e-4])
    worst = Math.max(
      worst,
      hausdorff(base, encloseOutline(nudge(members, rand, by), o))
    );
  check(`${name}: moves ${worst.toFixed(3)} px`, worst < 0.5);
};
{
  // the bubble treemap's continent contours, each over its region contours
  const dl = await chart(countryPopulations)
    .flow(
      pack({ by: "continent", spacing: 4 }),
      enclose({
        shape: Shape.fillet({ radius: 12 }),
        padding: 4,
        stroke: "#333",
      }),
      pack({ by: "region", spacing: 4 }),
      enclose({
        shape: Shape.fillet({ radius: 8 }),
        padding: 4,
        stroke: "#999",
      }),
      pack()
    )
    .mark((d: any[]) => circle({ r: 1.6 * Math.sqrt(d[0].pop) })(d))
    .toDisplayList({ w: 720, h: 600 });
  const paths = items(dl).filter((it) => it.kind === "path");
  const regions = paths
    .filter((it) => it.style.stroke === "#999")
    .map((it) => ringsOf(it.d));
  paths
    .filter((it) => it.style.stroke === "#333")
    .forEach((it, k) => {
      const contour = ringsOf(it.d)[0];
      const members = regions
        .filter((R) => pointInRing(R[0][0], contour))
        .flatMap((R) =>
          R.flatMap((r) =>
            r.map(
              (a, i): Member => ({
                kind: "segment",
                a,
                b: r[(i + 1) % r.length],
                w: 1,
              })
            )
          )
        );
      steady(
        `bubble treemap continent ${k} (${members.length} pieces)`,
        members,
        {
          kind: "fillet",
          radius: 12,
          padding: 4,
          avoiding: [],
        }
      );
    });
}
{
  // ChartAccent's blob around the Sub-Saharan African countries
  const dl = await chart(gapminderCountries, { w: 520, h: 320 })
    .flow(scatter({ x: "FertilityRate", y: "LifeExpectancy" }))
    .mark(circle({ r: 3.5 }).name("countries"))
    .layer(
      chart(selectAll("countries"))
        .flow(filter((c: any) => project(c, "Region") === "Sub-Saharan Africa"))
        .mark(
          enclose({
            shape: Shape.blob({ convexity: 0.1, neck: 0.6 }),
            padding: 6,
          })
        )
    )
    .toDisplayList({ w: 520, h: 320 });
  const members = items(dl)
    .filter(
      (it) =>
        it.kind === "ellipse" && it.datum?.[0]?.Region === "Sub-Saharan Africa"
    )
    .map((it): Member => ({ kind: "disc", cx: it.cx, cy: it.cy, r: it.rx }));
  steady(
    `ChartAccent Sub-Saharan Africa (${members.length} countries)`,
    members,
    {
      kind: "blob",
      convexity: 0.1,
      neck: 0.6,
      padding: 6,
      avoiding: [],
    }
  );
}

console.log("\n# enclose lays its members out inside the box it is handed");
const at = (a: number, b: number) => Math.abs(a - b) < 0.05;
{
  // The InsideItsBox story: three enclosures in a spread keep their gaps.
  const dl = await spread(
    { dir: "x", spacing: 12 },
    [8, 16, 24].map((padding) =>
      enclose({ shape: Shape.box(), padding, fill: "#ddd", stroke: "none" }, [
        rect({ h: 40, fill: "#4c78a8" }),
      ])
    )
  ).toDisplayList({ w: 564, h: 120 });
  const ends = items(dl)
    .filter((it) => it.kind === "rect" && it.style?.fill === "#ddd")
    .map((o) => [o.x!, o.x! + o.w!]);
  check(
    "the outlines span 564 px with 12 px gaps",
    ends.length === 3 &&
      at(ends[0][0], 0) &&
      at(ends[1][0] - ends[0][1], 12) &&
      at(ends[2][0] - ends[1][1], 12) &&
      at(ends[2][1], 564),
    JSON.stringify(ends)
  );
}

{
  // A member reads the box less the padding as its room, however it is
  // sized: it fills its room (the outline drew 220 px in 200 px when the
  // member filled the whole box), a percent of a known room, an fr weight,
  // or a percent of a band (a share of a spread).
  const boxed = (w: any) =>
    enclose({ shape: Shape.box(), padding: 10, stroke: "none", fill: "#ddd" }, [
      rect({ w, h: 50, fill: "red" }),
    ]);
  for (const [name, w] of [
    ["no w", undefined],
    ["percent(100)", percent(100)],
    ["fr(1)", fr(1)],
  ] as const) {
    const dl = await boxed(w).toDisplayList({ w: 200, h: 200 });
    const [outline, member] = items(dl).filter((it) => it.kind === "rect");
    check(
      `a member with ${name} fills the 200 px box less the padding (180 px)`,
      at(outline.x!, 0) &&
        at(outline.w!, 200) &&
        at(member.x!, 10) &&
        at(member.w!, 180),
      JSON.stringify([outline, member])
    );
  }
  // Two enclosures in a spread, each a band (its first member fills its
  // share): the percent(50) member is half of the 200 px band less 20 px.
  const banded = () =>
    enclose({ shape: Shape.box(), padding: 10, stroke: "none", fill: "#ddd" }, [
      rect({ h: 50, fill: "red" }),
      rect({ w: percent(50), h: 20, fill: "blue" }),
    ]);
  const dl = await spread({ dir: "x", spacing: 0 }, [
    banded(),
    banded(),
  ]).toDisplayList({
    w: 400,
    h: 200,
  });
  const blue = items(dl).filter(
    (it) => it.kind === "rect" && it.style?.fill === "blue"
  );
  check(
    "a percent of a band reads the band less the padding",
    blue.length === 2 && blue.every((r) => at(r.w!, 90)),
    JSON.stringify(blue.map((r) => [r.x, r.w]))
  );
  // A band whose share is the room inside an enclose deeper down: its own
  // box is the share plus the insets down to the part that fills it, so a
  // percent still reads the room it is laid out in (180 px, half is 90).
  const o = (padding: number) => ({
    shape: Shape.box(),
    padding,
    stroke: "none",
    fill: "none",
  });
  const pct = () => rect({ w: percent(50), h: 20, fill: "blue" });
  const cases: [string, () => any][] = [
    [
      "a layer band of a filling enclose and a percent's enclose",
      () =>
        layer([
          enclose(o(10), [rect({ h: 50, fill: "red" })]),
          enclose(o(10), [pct()]),
        ]),
    ],
    [
      "an enclose band filled through a deeper enclose",
      () =>
        enclose(o(10), [
          layer([enclose(o(5), [rect({ h: 50, fill: "red" })])]),
          pct(),
        ]),
    ],
  ];
  for (const [name, mk] of cases) {
    const dl = await spread({ dir: "x", spacing: 0 }, [
      mk(),
      mk(),
    ]).toDisplayList({
      w: 400,
      h: 200,
    });
    const blue = items(dl).filter(
      (it) => it.kind === "rect" && it.style?.fill === "blue"
    );
    check(
      `${name}: a percent reads the room it is laid out in`,
      blue.length === 2 && blue.every((r) => at(r.w!, 90)),
      JSON.stringify(blue.map((r) => [r.x, r.w]))
    );
  }
}

{
  // A room narrower than twice the padding leaves a percent member no
  // size, as it leaves a member that fills its room none.
  const dl = await enclose(
    { shape: Shape.box(), padding: 10, fill: "#ddd", stroke: "none" },
    [rect({ w: percent(100), h: 50, fill: "red" })]
  ).toDisplayList({ w: 15, h: 200 });
  const red = items(dl).find(
    (it) => it.kind === "rect" && it.style?.fill === "red"
  )!;
  check(
    "a percent member in a too-narrow room has no size",
    at(red.w!, 0),
    JSON.stringify(red)
  );
}

console.log("\n# an enclose passes its members' origin up unchanged");
{
  const p = 12;
  const o = { shape: Shape.box(), padding: p, fill: "#ddd", stroke: "none" };
  const rectsOf = (dl: any) =>
    items(dl).filter((it) => it.kind === "rect") as any[];
  const byFill = (dl: any, fill: string) =>
    rectsOf(dl).filter((r) => r.style?.fill === fill);

  // A flow-step enclose around data bars: the bars stay on one zero line,
  // and the negative bar points down from it.
  {
    const dl = await chart([
      { k: "a", v: 30 },
      { k: "b", v: -20 },
      { k: "c", v: 10 },
    ])
      .flow(spread({ by: "k", dir: "x", spacing: 10 }), enclose(o))
      .mark(rect({ h: "v", w: 20, fill: "#4c78a8" }))
      .toDisplayList({ w: 300, h: 300 });
    const [a, b, c] = byFill(dl, "#4c78a8").sort((m, n) => m.x - n.x);
    const zero = a.y + a.h;
    check(
      "enclosed bars share one zero line, and a negative bar hangs below it",
      at(c.y + c.h, zero) &&
        at(b.y, zero) &&
        at(a.h / c.h, 3) &&
        at(a.h / b.h, 1.5),
      JSON.stringify([a, b, c])
    );
  }

  // A member whose positions are one level down keeps them: it lines up
  // with the same rect outside the enclose.
  {
    const dl = await layer([
      rect({ x: 100, y: 50, w: 10, h: 10, fill: "#bbb" }),
      enclose(o, [
        layer([
          rect({ x: 100, y: 50, w: 10, h: 10, fill: "#4c78a8" }),
          rect({ x: 150, y: 80, w: 10, h: 10, fill: "#4c78a8" }),
        ]),
      ]),
    ]).toDisplayList({ w: 300, h: 300 });
    const [gray] = byFill(dl, "#bbb");
    const [first] = byFill(dl, "#4c78a8").sort((m, n) => m.x - n.x);
    check(
      "a layer of positioned rects in an enclose keeps its positions",
      at(first.x, gray.x) && at(first.y, gray.y),
      JSON.stringify([gray, first])
    );
  }

  // In a spread aligned by baseline, an enclosed text sits on its
  // siblings' baseline.
  {
    const dl = await spread({ dir: "x", spacing: 10, alignment: "baseline" }, [
      text({ text: "Hello", fontSize: 20 }),
      enclose(o, [text({ text: "World", fontSize: 20 })]),
    ]).toDisplayList({ w: 300, h: 100 });
    const [hello, world] = items(dl).filter(
      (it) => it.kind === "text"
    ) as any[];
    check(
      "an enclosed text shares its siblings' baseline",
      at(hello.y, world.y),
      JSON.stringify([hello, world])
    );
  }

  // A spread places by box, so the outline starts where the rect above it
  // does, and the member sits one padding in.
  {
    const dl = await spread({ dir: "y", spacing: 8, alignment: "start" }, [
      rect({ w: 60, h: 40, fill: "#bbb" }),
      enclose(o, [rect({ w: 60, h: 40, fill: "#4c78a8" })]),
    ]).toDisplayList({ w: 120, h: 140 });
    const [gray] = byFill(dl, "#bbb");
    const [outline] = byFill(dl, "#ddd");
    const [member] = byFill(dl, "#4c78a8");
    check(
      "in a spread with alignment start, the outline lines up with its sibling",
      at(outline.x, gray.x) && at(member.x, outline.x + p),
      JSON.stringify([gray, outline, member])
    );
  }

  // A member with a pixel position of its own keeps it, and its enclosure
  // claims the padded box where it is (96 to 114 px).
  const positioned = await enclose({ padding: 4, stroke: "none" }, [
    rect({ x: 100, y: 50, w: 10, h: 10 }),
  ]);
  positioned.resolveUnderlyingSpace();
  const [claim] = positioned.resolveExtent();
  check(
    "an enclose around a positioned member claims the box where it is",
    at(claim.ascent.intercept, 114) && at(claim.descent.intercept, -96),
    JSON.stringify(claim)
  );
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
