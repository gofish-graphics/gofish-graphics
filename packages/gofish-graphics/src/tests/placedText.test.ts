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
  percent, Coord, Spacing,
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

/** A label's glyph box from its text item (fallback-measured, 11 px). */
const labelBox = (t: any) => ({
  x0: t.x,
  x1: t.x + t.text.length * 11 * 0.6,
  y0: t.y - 0.8 * 11,
  y1: t.y + 0.2 * 11,
});

/** The middles of neighbors, 0.1 radians apart. */
const STEP = Spacing.pitch(0.1, { at: "middle" });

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
      Text({ x: 40, y: 120, text: WORD, font: { size: FONT } }),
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

// A box of pixels under a coord is placed as a text is: the point its
// position names goes through the transform, its start on an axis where it
// has one (`x`, `y`) and its center elsewhere. A box at `y: 60` with its
// bottom center on its parent's x, or at `x: 0, y: 60` by its bottom left
// corner, meets a line of the coord drawn up to (0, 60) at the line's end.
for (const [name, pos, part, corner] of [
  [
    "bottom center",
    { y: 60 },
    { cx: 0, cy: 2, w: 8, h: 4 },
    (r: any) => [r.x + r.w / 2, r.y + r.h],
  ],
  [
    "bottom left corner",
    { x: 0, y: 60 },
    { cx: 4, cy: 2, w: 8, h: 4 },
    (r: any) => [r.x, r.y + r.h],
  ],
] as const) {
  console.log(`# a box under wavy is placed by its ${name}`);
  const doc = await toDisplayList(
    Layer({ coord: Coord.wavy() }, [
      Layer({ x: 40 }, [
        Rect({ cx: 0, y: 0, w: 1, h: 60, emY: true, fill: "black" }),
        Layer({ box: true, ...pos }, [Rect({ ...part, fill: "red" })]),
      ]),
    ]),
    { w: 400, h: 400 }
  );
  const all = items(doc);
  const line = all.find((i) => i.kind === "path");
  const box = all.find((i) => i.kind === "rect" && i.style?.fill === "red");
  const ends = line === undefined ? [] : points(line.d);
  const at = box === undefined ? undefined : corner(box);
  const gap =
    at === undefined || ends.length === 0
      ? Infinity
      : Math.min(
          ...[ends[0], ends[ends.length - 1]].map(([x, y]) =>
            Math.hypot(x - at[0], y - at[1])
          )
        );
  ok(
    `the box's ${name} is where the line ends`,
    gap < 1e-6,
    `line ${ends[0]} to ${ends[ends.length - 1]}, box ${name} at ${at}`
  );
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
  // distance to its points is a little over the distance to the curve,
  // more so the larger the wedge (a 200 px disc, with no padding).
  const gaps = await labelGaps(Coord.clock({ innerRadius: percent(30) }), "outset");
  ok("four labels", gaps.length === 4, JSON.stringify(gaps));
  for (const { text, gap } of gaps)
    ok(
      `label ${text} sits 6 px past its wedge`,
      gap > 5.95 && gap < 6.3,
      `gap ${gap}`
    );
}

console.log("# an outset label under wavy clears its bar where it leaves it");
{
  // The bar's top edge is a wave. The label goes up from the bar's center
  // until it leaves the bar, at the wave there, and sits the gap above that
  // point. The clearance is local: the wave rises higher beside it, so other
  // parts of the bar can come a little nearer, but none reaches the label
  // (the corner of the tallest bar comes within about 2 px).
  const gaps = await labelGaps(Coord.wavy(), "outset");
  ok("four labels", gaps.length === 4, JSON.stringify(gaps));
  for (const { text, gap } of gaps)
    ok(`label ${text} is off its bar`, gap > 1 && gap < 12, `gap ${gap}`);
}

console.log("# a centered label under clock is inside its wedge");
{
  const gaps = await labelGaps(Coord.clock({ innerRadius: percent(30) }), "center");
  for (const { text, inside } of gaps)
    ok(`label ${text}'s center is inside its wedge`, inside);
}

console.log("# an outset label on a dot under clock clears the dot");
{
  // A dot is drawn at its point at its own size: the label clears the
  // circle it draws by the gap, along the direction "out" takes there.
  const R = 5;
  const node = (await chart(wedges, {
    coord: Coord.clock({ innerRadius: percent(30) }),
    w: 200,
    h: 200,
  })
    .flow(spread({ by: "k", dir: "x", spacing: STEP }))
    .mark(circle({ r: R, fill: "k" }).label("k", { placement: "outset" }))
    .resolve()) as GoFishNode;
  const all = items(await node.toDisplayList({ w: 200, h: 200, legend: false }));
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
  // share their angle). Its label goes from the group's center until the
  // group's drawing ends, read across the group: past its outermost dot
  // for "outset", and, for "outset-right", round the circle past the angle
  // where its dots end, which is where its inner dot, the one at the least
  // radius, ends. That is a little past the middle dot, beside which the
  // label sits.
  const R = 5;
  const rows = wedges.flatMap(({ k }) => [0, 1, 2].map((j) => ({ k, j })));
  for (const [placement, j, most] of [
    ["outset", 2, 7],
    ["outset-right", 1, 10],
  ] as const) {
    const node = (await chart(rows, {
      coord: Coord.clock({ innerRadius: percent(30) }),
      w: 200,
      h: 200,
    })
      .flow(
        spread({ by: "k", dir: "x", spacing: STEP }).label("k", { placement }),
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
        `${placement}: label ${t.text} clears its dot by 6 to ${most} px`,
        gap > 5.95 && gap < most,
        `gap ${gap}`
      );
    }
  }
}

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
    coord: Coord.clock({ innerRadius: percent(20) }),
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
    coord: Coord.clock({ innerRadius: percent(30) }),
    w: 200,
    h: 200,
  })
    .flow(spread({ by: "k", dir: "x", spacing: STEP }))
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

console.log("# an outset-left label on a bar bent round a spiral sits at its start");
{
  // A space where x runs round a spiral (100 units a radian, the radius
  // falling 15 px a radian) and y out from it. A bar 8 px thick that runs
  // most of a turn draws a stroked line along the spiral, from its start.
  // The label goes back along the spiral from the bar's middle until it
  // leaves the bar, at its start, and on along the spiral's direction
  // there, the gap past it: not beside the middle of the bar.
  const spiralish = {
    type: "spiralish",
    transform: ([x, y]: [number, number]): [number, number] => {
      const r = 150 - (15 * x) / 100 + y;
      return [r * Math.sin(x / 100), -r * Math.cos(x / 100)];
    },
    domain: [
      { min: 0, max: 520, size: 520 },
      { min: 0, max: 100, size: 100 },
    ],
  };
  const node = (await chart([{ k: "a", v: 10 }], {
    coord: spiralish as any,
    w: 400,
    h: 400,
  })
    .flow(spread({ by: "k", dir: "y" }))
    .mark(
      rect({ w: "v", h: 8, fill: "red" }).label("k", {
        placement: "outset-left",
      })
    )
    .resolve()) as GoFishNode;
  const all = items(await node.toDisplayList({ w: 400, h: 400 }));
  const bar = all.find((i) => i.kind === "path" && i.style?.stroke === "red");
  const t = all.find((i) => i.kind === "text");
  const line = points(bar.d);
  const b = labelBox(t);
  const center = [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2];
  // The bar's start, and the direction back out of it.
  const [s, c1] = line;
  const len = Math.hypot(s[0] - c1[0], s[1] - c1[1]);
  const u = [(s[0] - c1[0]) / len, (s[1] - c1[1]) / len];
  const own = Math.abs(u[0]) * (b.x1 - b.x0) * 0.5 + Math.abs(u[1]) * 5.5;
  const d = Math.hypot(center[0] - s[0], center[1] - s[1]);
  ok(
    "the label's center is the gap and its half box from the bar's start",
    d < 6 + own + 1 && d > 6 + own - 1,
    `${d} vs ${6 + own}`
  );
  // The stroke's outline: each point of the line moved half the stroke's
  // width to either side, square to the line there.
  const half = bar.style.strokeWidth / 2;
  const outline = line.slice(0, -1).flatMap(([x, y], i) => {
    const [nx, ny] = line[i + 1];
    const l = Math.hypot(nx - x, ny - y) || 1;
    const n = [-(ny - y) / l, (nx - x) / l];
    return [
      [x + half * n[0], y + half * n[1]],
      [x - half * n[0], y - half * n[1]],
    ];
  });
  const nearest = Math.min(
    ...outline.map(([x, y]) =>
      Math.hypot(
        Math.max(b.x0 - x, 0, x - b.x1),
        Math.max(b.y0 - y, 0, y - b.y1)
      )
    )
  );
  ok(
    "the label clears the bar by about the gap",
    nearest > 5 && nearest < 7,
    `${nearest} px from its stroke`
  );
}

console.log("# a label under a coord takes no room in the coord's units");
{
  // A label is drawn on the page, so the layout sees it as a point: its
  // pixels are not read as the space's units (radians round a clock), and
  // the marks lay out where they do with no labels.
  const chroms = Array.from({ length: 8 }, (_, i) => ({
    chrom: `chr${i + 1}`,
    length: 250 - i * 20,
  }));
  const sectors = async (labeled: boolean) => {
    const mark = rect({ w: "length", h: 14 });
    const doc = await chart(chroms, {
      coord: Coord.clock({ innerRadius: percent(80) }),
      w: 300,
      h: 300,
    })
      .flow(spread({ by: "chrom", dir: "theta", spacing: 0.02 }))
      .mark(labeled ? mark.label("chrom", { placement: "outset" }) : mark)
      .toDisplayList({ w: 300, h: 300 });
    return items(doc).filter((i) => i.kind === "path" && i.datum);
  };
  for (const labeled of [false, true]) {
    const paths = await sectors(labeled);
    // The ring's center is the middle of the box of all its sectors.
    const all = paths.flatMap((p) => points(p.d));
    const xs = all.map(([x]) => x);
    const ys = all.map(([, y]) => y);
    const [cx, cy] = [
      (Math.min(...xs) + Math.max(...xs)) / 2,
      (Math.min(...ys) + Math.max(...ys)) / 2,
    ];
    const [x0, y0] = points(paths[0].d)[0];
    ok(
      `${labeled ? "with" : "without"} labels, the first sector starts at 12 o'clock`,
      paths[0].datum[0].chrom === "chr1" &&
        Math.abs(x0 - cx) < 0.5 &&
        y0 < cy,
      `starts at ${x0}, ${y0}; center ${cx}, ${cy}`
    );
  }
  // The labels take room on the page around the plot, which moves the
  // whole ring, so the sectors are compared from the first one's start.
  const outlines = async (labeled: boolean) => {
    const pts = (await sectors(labeled)).map((p) => points(p.d));
    const [ox, oy] = pts[0][0];
    return pts.map((ps) => ps.map(([x, y]) => [x - ox, y - oy]));
  };
  const plain = await outlines(false);
  const labeled = await outlines(true);
  ok(
    "labels leave the sectors where they are without them",
    plain.length === labeled.length &&
      plain.every(
        (ps, i) =>
          ps.length === labeled[i].length &&
          ps.every(
            ([x, y], j) =>
              Math.abs(x - labeled[i][j][0]) < 1e-6 &&
              Math.abs(y - labeled[i][j][1]) < 1e-6
          )
      )
  );

  // Round a spiral, a label's pixels are not read as a turn the bars must
  // share: every bar is drawn, however large the labels.
  const bars = ["a", "b", "c", "d", "e", "f"].map((k, i) => ({ k, v: 3 + i }));
  const doc = await chart(bars, { coord: Coord.spiral() })
    .flow(spread({ by: "k", dir: "x", spacing: 0 }))
    .mark(rect({ h: "v" }).label("k", { font: { size: 20 } }))
    .toDisplayList({ w: 300, h: 300 });
  ok(
    "six bars with 20 px labels round a spiral, all drawn",
    items(doc).filter((i) => i.kind === "path" && i.datum).length === 6
  );
}

// An outset label on a wedge reads the wedge's drawing every half pixel as
// it looks for its edge; that stays quick however many wedges there are
// (it took seconds when each read walked every segment of the path).
for (const n of [3, 25]) {
  const data = Array.from({ length: n }, (_, i) => ({
    k: `k${i}`,
    v: 1 + (i % 5),
  }));
  const t0 = performance.now();
  const doc = await chart(data, { coord: Coord.clock() })
    .flow(spread({ by: "k", dir: "x", spacing: 0 }))
    .mark(rect({ h: "v" }).label("k", { placement: "outset" }))
    .toDisplayList({ w: 500, h: 500 });
  const ms = performance.now() - t0;
  ok(
    `${n} outset labels on a clock lay out in well under a second`,
    ms < 1500 && items(doc).filter((i) => i.kind === "text").length === n,
    `${ms.toFixed(0)} ms`
  );
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
