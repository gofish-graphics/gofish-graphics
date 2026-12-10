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
import { chart, circle, Coord, rect, spread } from "../lib";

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
  // The bar's top edge is a wave, so parts of it beside the label's anchor
  // come a little nearer than the gap; none reaches the label.
  const gaps = await labelGaps(Coord.wavy(), "outset");
  ok("four labels", gaps.length === 4, JSON.stringify(gaps));
  for (const { text, gap } of gaps)
    ok(
      `label ${text} is off its bar, about 6 px away`,
      gap > 3 && gap < 6.2,
      `gap ${gap}`
    );
}

console.log("# a centered label under clock is inside its wedge");
{
  const gaps = await labelGaps(Coord.clock({ innerRadius: 0.3 }), "center");
  for (const { text, inside } of gaps)
    ok(`label ${text}'s center is inside its wedge`, inside);
}

console.log("# an outset label on a dot under clock clears the dot's box");
{
  // A dot is drawn at its point at its own size, so the label's anchor is
  // its center and the dot's half box is in pixels, measured along the
  // direction "out" takes there.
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
    // The gap from the label's box to the dot's box. The boxes are 6 px
    // apart along "out", so straight across they are 6 px apart when "out"
    // is along an axis and up to 6√2 px apart when it is diagonal.
    const gap = Math.hypot(
      Math.max(box.x0 - (dot.cx + R), 0, dot.cx - R - box.x1),
      Math.max(box.y0 - (dot.cy + R), 0, dot.cy - R - box.y1)
    );
    ok(
      `label ${t.text} clears its dot's box by 6 px along "out"`,
      gap > 5.95 && gap < 6 * Math.SQRT2 + 0.05,
      `gap ${gap}`
    );
  }
}

console.log("# a label on a group of dots under clock clears the dot beside it");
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

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
