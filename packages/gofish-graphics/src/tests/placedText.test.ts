/**
 * Text, and a label, inside a coordinate space is placed (#952): the point it
 * sits at goes through the coord's transform, and the text stays upright and
 * keeps its size. A text is placed as a rect of its size with no embedded
 * axis is; an outset label clears its mark by its pixel gap, in the
 * direction "out" takes on the page. Run via `tsx`
 * (`pnpm test:placed-text`).
 *
 * Without a DOM, text is measured by the fallback (0.6 em per character, a
 * 1 em line with 0.8 em above the baseline), which is enough to check
 * geometry.
 */
import { Rect } from "../ast/shapes/rect";
import { Text } from "../ast/shapes/text";
import { layer as Layer } from "../ast/graphicalOperators/layer";
import { toDisplayList } from "../ast/displayList/toDisplayList";
import type { GoFishNode } from "../ast/_node";
import { pointInRing } from "../ast/geometry/plane";
import {
  chart,
  circle,
  Coord,
  createMark,
  rect,
  scatter,
  spread,
} from "../lib";

let passed = 0;
let failed = 0;
function ok(name: string, cond: boolean, detail?: string): void {
  if (cond) {
    passed++;
    console.log(`  ok  ${name}`);
  } else {
    failed++;
    console.error(`  FAIL ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

/** Every leaf item of a display list, groups flattened. */
const items = (doc: { items: any[] }): any[] => {
  const out: any[] = [];
  const walk = (list: any[]) => {
    for (const i of list) {
      if (i.kind === "group") walk(i.children);
      else out.push(i);
    }
  };
  walk(doc.items);
  return out;
};

/** The points a path's `d` passes through. */
const points = (d: string): [number, number][] => {
  const n = (d.match(/-?\d+(\.\d+)?(e-?\d+)?/g) ?? []).map(Number);
  const out: [number, number][] = [];
  for (let i = 0; i + 1 < n.length; i += 2) out.push([n[i], n[i + 1]]);
  return out;
};

const FONT = 12;
const WORD = "placed";

// A text and a rect of the same size, at the same spot: the text's glyphs
// start at the rect's left edge, on the baseline 0.8 em below its top, in
// any space.
for (const [name, coord] of [
  ["polar", Coord.polar()],
  ["clock", Coord.clock()],
  ["wavy", Coord.wavy()],
] as const) {
  console.log(`# a text under ${name} is placed as a same-size rect`);
  const w = WORD.length * FONT * 0.6;
  const doc = await toDisplayList(
    Layer({ coord }, [
      Rect({ x: 40, y: 120, w, h: FONT, fill: "red" }),
      Text({ x: 40, y: 120, text: WORD, fontSize: FONT }),
    ]),
    { w: 400, h: 400 }
  );
  const all = items(doc);
  const box = all.find((i) => i.kind === "rect" && i.style?.fill === "red");
  const t = all.find((i) => i.kind === "text");
  ok(
    `${name}: the text starts at the rect's left edge`,
    box !== undefined && t !== undefined && Math.abs(t.x - box.x) < 1e-6,
    `text ${t?.x}, rect ${box?.x}`
  );
  ok(
    `${name}: the baseline is 0.8 em below the rect's top`,
    box !== undefined &&
      t !== undefined &&
      Math.abs(t.y - (box.y + 0.8 * FONT)) < 1e-6,
    `text ${t?.y}, rect top ${box?.y}`
  );
  ok(`${name}: the text stays upright`, t?.rotate === undefined);
}

const wedges = [
  { k: "a", v: 3 },
  { k: "b", v: 5 },
  { k: "c", v: 2 },
  { k: "d", v: 4 },
];

/** Each label (fallback-measured, 11 px) and the shortest distance from its
 *  box to the outline of the mark it names. */
async function labelGaps(
  coord: any,
  placement: string
): Promise<{ text: string; gap: number; inside: boolean }[]> {
  const node = (await chart(wedges, { coord, w: 200, h: 200 })
    .flow(spread({ by: "k", dir: "x", spacing: 0.1 }))
    .mark(rect({ h: "v", fill: "k" }).label("k", { placement } as any))
    .resolve()) as GoFishNode;
  const all = items(await node.toDisplayList({ w: 200, h: 200 }));
  const marks = all.filter((i) => i.kind === "path" && i.datum);
  // The labels are the texts that are not the legend's: those come after.
  const labels = all.filter((i) => i.kind === "text").slice(0, wedges.length);
  return labels.map((t) => {
    const size = 11;
    const box = {
      x0: t.x,
      x1: t.x + t.text.length * size * 0.6,
      y0: t.y - 0.8 * size,
      y1: t.y + 0.2 * size,
    };
    const mark = marks.find((m) => m.datum?.[0]?.k === t.text);
    const ring = points(mark.d);
    const inside = pointInRing(
      [(box.x0 + box.x1) / 2, (box.y0 + box.y1) / 2],
      ring
    );
    const gap = Math.min(
      ...ring.map(([x, y]) =>
        Math.hypot(
          Math.max(box.x0 - x, 0, x - box.x1),
          Math.max(box.y0 - y, 0, y - box.y1)
        )
      )
    );
    return { text: t.text, gap, inside };
  });
}

console.log("# an outset label under clock clears its wedge by its gap");
{
  // The default gap is 6 px. The wedge's outline is sampled, so the
  // distance to its points is a little over the distance to the curve.
  const gaps = await labelGaps(Coord.clock({ innerRadius: 0.3 }), "outset");
  ok("four labels", gaps.length === 4, JSON.stringify(gaps));
  for (const { text, gap } of gaps)
    ok(
      `label ${text} sits 6 px past its wedge`,
      gap > 5.95 && gap < 6.2,
      `gap ${gap}`
    );
}

console.log("# an outset label under wavy clears its bar");
{
  // The bar's top edge is a wave. The label clears the highest point of the
  // bar along "out" by the gap, so no part of the bar comes nearer than it.
  const gaps = await labelGaps(Coord.wavy(), "outset");
  ok("four labels", gaps.length === 4, JSON.stringify(gaps));
  for (const { text, gap } of gaps)
    ok(
      `label ${text} is off its bar, at least 6 px away`,
      gap > 5.95 && gap < 12,
      `gap ${gap}`
    );
}

console.log("# a centered label under clock is inside its wedge");
{
  const gaps = await labelGaps(Coord.clock({ innerRadius: 0.3 }), "center");
  for (const { text, inside } of gaps)
    ok(`label ${text}'s center is inside its wedge`, inside);
}

console.log("# an outset label on a dot under clock clears the dot");
{
  // A dot is drawn at its point at its own size: the label clears the
  // circle it draws by the gap, along the direction "out" takes there.
  const R = 5;
  const node = (await chart(wedges, {
    coord: Coord.clock({ innerRadius: 0.3 }),
    w: 200,
    h: 200,
  })
    .flow(spread({ by: "k", dir: "x", spacing: 0.1 }))
    .mark(circle({ r: R, fill: "k" }).label("k", { placement: "outset" }))
    .resolve()) as GoFishNode;
  const all = items(await node.toDisplayList({ w: 200, h: 200 }));
  const dots = all.filter((i) => i.kind === "ellipse");
  const labels = all.filter((i) => i.kind === "text").slice(0, wedges.length);
  ok("four dots, four labels", dots.length === 4 && labels.length === 4);
  for (const t of labels) {
    const dot = dots.find((d) => d.datum?.[0]?.k === t.text);
    const box = {
      x0: t.x,
      x1: t.x + t.text.length * 11 * 0.6,
      y0: t.y - 0.8 * 11,
      y1: t.y + 0.2 * 11,
    };
    // The gap from the label's box to the dot's circle. They are 6 px apart
    // along "out", so straight across they are 6 px apart when "out" is
    // along an axis, and further when it is diagonal.
    const gap =
      Math.hypot(
        Math.max(box.x0 - dot.cx, 0, dot.cx - box.x1),
        Math.max(box.y0 - dot.cy, 0, dot.cy - box.y1)
      ) - R;
    ok(
      `label ${t.text} clears its dot by 6 px along "out"`,
      gap > 5.95 && gap < 6 * Math.SQRT2 + R,
      `gap ${gap}`
    );
  }
}

console.log(
  "# a label on a group of dots under clock clears the dot beside it"
);
{
  // Each key's dots are spread out along the radius, so the group spans
  // the space there and sits at one point around the circle (its dots
  // share their angle). Its label is placed from the group's own record
  // of that: past its outermost dot for "outset", and beside its middle
  // dot, by the dot's radius in pixels, for "outset-right".
  const R = 5;
  const rows = wedges.flatMap(({ k }) => [0, 1, 2].map((j) => ({ k, j })));
  for (const [placement, j] of [
    ["outset", 2],
    ["outset-right", 1],
  ] as const) {
    const node = (await chart(rows, {
      coord: Coord.clock({ innerRadius: 0.3 }),
      w: 200,
      h: 200,
    })
      .flow(
        spread({ by: "k", dir: "x", spacing: 0.1 }).label("k", { placement }),
        spread({ by: "j", dir: "y", spacing: 2 })
      )
      .mark(circle({ r: R, fill: "k" }))
      .resolve()) as GoFishNode;
    const all = items(await node.toDisplayList({ w: 200, h: 200 }));
    const dots = all.filter((i) => i.kind === "ellipse");
    const labels = all.filter((i) => i.kind === "text").slice(0, wedges.length);
    ok(`${placement}: four labels`, labels.length === 4);
    for (const t of labels) {
      const dot = dots.find(
        (d) => d.datum?.[0]?.k === t.text && d.datum?.[0]?.j === j
      );
      const box = {
        x0: t.x,
        x1: t.x + t.text.length * 11 * 0.6,
        y0: t.y - 0.8 * 11,
        y1: t.y + 0.2 * 11,
      };
      // The gap from the label's box to the dot's circle.
      const gap =
        Math.hypot(
          Math.max(box.x0 - dot.cx, 0, dot.cx - box.x1),
          Math.max(box.y0 - dot.cy, 0, dot.cy - box.y1)
        ) - R;
      ok(
        `${placement}: label ${t.text} clears its dot by about 6 px`,
        gap > 5.95 && gap < 7,
        `gap ${gap}`
      );
    }
  }
}

/** A label's glyph box from its text item (fallback-measured, 11 px). */
const labelBox = (t: any) => ({
  x0: t.x,
  x1: t.x + t.text.length * 11 * 0.6,
  y0: t.y - 0.8 * 11,
  y1: t.y + 0.2 * 11,
});

console.log("# through the identity, a label lands where the layout seats it");
{
  // A coordinate space whose transform is the identity: a label in it is
  // placed against what its mark drew, and lands where the layout seats
  // the same label with no space, for every position.
  const identity = {
    type: "identity",
    transform: ([x, y]: [number, number]) => [x, y] as [number, number],
    domain: [
      { min: 0, max: 100, size: 100 },
      { min: 0, max: 100, size: 100 },
    ],
  };
  const positions = ["center", "outset", "inset"].concat(
    ...["outset", "inset"].flatMap((side) =>
      ["top", "bottom", "left", "right"].flatMap((edge) =>
        ["", "-start", "-end"].map((align) => `${side}-${edge}${align}`)
      )
    )
  );
  /** The label's box less the mark's, side by side. */
  const offsets = async (placement: string, coord?: any) => {
    const node = (await chart([{ k: "a" }], { coord, w: 300, h: 300 })
      .flow(spread({ by: "k", dir: "x" }))
      .mark(
        rect({ w: 40, h: 30, fill: "red" }).label("k", {
          placement,
        } as any)
      )
      .resolve()) as GoFishNode;
    const all = items(await node.toDisplayList({ w: 300, h: 300 }));
    const mark = all.find((i) => i.kind === "rect" && i.style?.fill === "red");
    const b = labelBox(all.find((i) => i.kind === "text"));
    return [
      b.x0 - mark.x,
      b.x1 - (mark.x + mark.w),
      b.y0 - mark.y,
      b.y1 - (mark.y + mark.h),
    ];
  };
  for (const placement of positions) {
    const plain = await offsets(placement);
    const placed = await offsets(placement, identity);
    ok(
      `${placement}: the same seat`,
      plain.every((v, i) => Math.abs(v - placed[i]) < 1e-9),
      `${plain} vs ${placed}`
    );
  }
}

console.log("# a label on a glyph under clock clears what the glyph drew");
{
  // A glyph of a dot and a square, side by side along the radius: its
  // label clears the outer of the two by the gap.
  const groups = [
    { g: "A", a: 1, r: 6 },
    { g: "B", a: 2, r: 9 },
    { g: "C", a: 3, r: 5 },
  ];
  const Glyph = createMark(() =>
    spread({ dir: "y", spacing: 3 }, [
      circle({ r: 5, fill: "red" }),
      rect({ w: 10, h: 10, fill: "blue" }),
    ])
  );
  const node = (await chart(groups, {
    coord: Coord.clock({ innerRadius: 0.2 }),
    w: 240,
    h: 240,
  })
    .flow(
      scatter({ by: "g", x: "a", y: "r" }).label("g", { placement: "outset" })
    )
    .mark(Glyph())
    .resolve()) as GoFishNode;
  const all = items(await node.toDisplayList({ w: 240, h: 240 }));
  const labels = all.filter((i) => i.kind === "text");
  const squares = all.filter(
    (i) => i.kind === "rect" && i.style?.fill === "blue"
  );
  const dots = all.filter((i) => i.kind === "ellipse");
  ok("three labels", labels.length === 3);
  for (const t of labels) {
    const b = labelBox(t);
    const near = (x: number, y: number) =>
      Math.hypot(
        Math.max(b.x0 - x, 0, x - b.x1),
        Math.max(b.y0 - y, 0, y - b.y1)
      );
    // The nearer of its glyph's two shapes.
    const gapTo = (q: any) =>
      q.kind === "ellipse"
        ? near(q.cx, q.cy) - q.rx
        : Math.hypot(
            Math.max(b.x0 - (q.x + q.w), 0, q.x - b.x1),
            Math.max(b.y0 - (q.y + q.h), 0, q.y - b.y1)
          );
    // The shapes carry no rows; the glyphs draw in the order of the groups.
    const i = groups.findIndex(({ g }) => g === t.text);
    const gap = Math.min(gapTo(squares[i]), gapTo(dots[i]));
    ok(
      `label ${t.text} clears its glyph by about 6 px`,
      gap > 5.95 && gap < 6 * Math.SQRT2 + 5,
      `gap ${gap}`
    );
  }
}

console.log(
  "# an outset label on a bar of pixel width under clock clears its end"
);
{
  // The bar is a length of the radius and 8 px wide: it draws a stroked
  // line out along the radius, and its label sits 6 px past its outer end.
  const node = (await chart(wedges, {
    coord: Coord.clock({ innerRadius: 0.3 }),
    w: 200,
    h: 200,
  })
    .flow(spread({ by: "k", dir: "x", spacing: 0.1 }))
    .mark(rect({ w: 8, h: "v", fill: "k" }).label("k", { placement: "outset" }))
    .resolve()) as GoFishNode;
  const all = items(await node.toDisplayList({ w: 200, h: 200 }));
  const bars = all.filter((i) => i.kind === "path" && i.datum);
  const labels = all.filter((i) => i.kind === "text").slice(0, wedges.length);
  ok("four labels", labels.length === 4);
  for (const t of labels) {
    const bar = bars.find((m) => m.datum?.[0]?.k === t.text);
    const line = points(bar.d);
    const b = labelBox(t);
    const gap = Math.min(
      ...[line[0], line[line.length - 1]].map(([x, y]) =>
        Math.hypot(
          Math.max(b.x0 - x, 0, x - b.x1),
          Math.max(b.y0 - y, 0, y - b.y1)
        )
      )
    );
    ok(
      `label ${t.text} sits about 6 px past its bar's end`,
      gap > 5.95 && gap < 6 * Math.SQRT2 + 4,
      `gap ${gap}`
    );
  }
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
