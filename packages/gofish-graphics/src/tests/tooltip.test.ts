/**
 * `.tooltip()` (#1395): the focus behaviors on hand-built frames, the
 * content of the box, the number format, where the box sits, the static
 * `<title>`, and the wire. The interaction (hover, re-runs) is in
 * `tooltipInteraction.test.ts`.
 *
 * Run: `tsx src/tests/tooltip.test.ts` (wired as `pnpm test:tooltip`).
 */
import {
  chart,
  circle,
  Coord,
  fun,
  group,
  line,
  rect,
  scatter,
  spread,
  stack,
  Serialize,
  Unit,
  typed,
} from "../lib";
import { Frontend } from "gofish-ir";
import {
  defaultFocus,
  Focus,
  type Candidate,
  type Frame,
} from "../interaction/focus";
import {
  Candidates,
  Marks,
  pathSegments,
  positionAxes,
  type FocusMark,
} from "../interaction/candidates";
import { TooltipFocus } from "../interaction/tooltipFocus";
import { runLayout } from "../ast/gofish";
import { breadthFirst } from "../ast/_node";
import { InteractionRuntime } from "../interaction/runtime";
import { UNDEFINED } from "../ast/underlyingSpace";
import { formatValue } from "../ast/tooltip/content";
import { tooltipSeat } from "../ast/tooltip/place";
import { rowsKey } from "../ast/tooltip/request";
import { check, items, report } from "./testHelpers";
import { catchLocationsArray, seafood } from "../data/catch";

/* --------------------------------- focus --------------------------------- */

/** A bar drawn from `x0` to `x1` at row `y`, 20 px tall: placed on y only. */
const bar = (key: string, x1: number, y: number): Candidate => {
  const box = { x0: 0, y0: y - 10, x1, y1: y + 10 };
  return {
    key,
    datum: [],
    box,
    position: { y },
    outline: [{ box, round: false }],
  };
};
const bars = [bar("long", 300, 10), bar("short", 40, 40), bar("mid", 150, 70)];
const frame = (
  x: number,
  y: number,
  current?: Candidate,
  candidates = bars
): Frame => ({
  pointer: { x, y },
  near: () => candidates,
  // A point stands for the line it is of.
  current: candidates.find((c) => c.points?.includes(current!)) ?? current,
  currentPoint: current,
  clicked: false,
});
/** The candidates `items` make of `marks`, by the marks' keys. */
const candidatesOf = (
  items: any[],
  marks: { key: string; node: FocusMark["node"]; rows: unknown[] }[]
): Candidate[] =>
  new Candidates(
    items,
    new Marks(
      marks.map(({ node, key, rows }) => ({
        node,
        count: 1,
        rows: () => rows,
        key: () => key,
        hash: () => key.length,
      }))
    ),
    { width: 200, height: 200 }
  )
    .near({ x: 0, y: 0 }, Infinity)
    .map((c) => ({
      ...c,
      key: marks[c.key as number].key,
    }));
const pick = (f: Frame) => defaultFocus(f)?.key;

console.log("# focus: a hit wins");
check("inside the long bar", pick(frame(100, 12)) === "long");
check("inside the short bar", pick(frame(20, 40)) === "short");

console.log("# focus: the row decides, right of a short bar");
// Right of the short bar (it ends at x 40), in its row: its row (y) is the
// nearest position, though the long bar's box is nearer; it is kept while
// the pointer is within 16 px of the short bar, 20 once it is the focus,
// then closed, though the long bar is just above.
check("16 px right of the short bar: it", pick(frame(56, 40)) === "short");
check("17 px right of the short bar: none", pick(frame(57, 40)) === undefined);
check(
  "the short bar the focus, 20 px: it",
  pick(frame(60, 40, bars[1])) === "short"
);
check(
  "the short bar the focus, 21 px: none",
  pick(frame(61, 40, bars[1])) === undefined
);
check("far right of the short bar: none", pick(frame(200, 40)) === undefined);
check(
  "Focus.closest alone ignores x",
  Focus.closest()(frame(250, 69))?.key === "mid"
);

console.log("# focus: stickiness");
// Halfway between two rows, 1 px nearer the long bar: a fresh pointer takes
// the long one, the current (short) one keeps it with its 4 px head start.
check("fresh: the nearer row", pick(frame(20, 24)) === "long");
check("current: the 4 px head start", pick(frame(20, 24, bars[1])) === "short");
// Between the long and short bars, inside neither, both within reach: the
// long bar's row is 12 px off, the short one's 18, more than the 4 px head
// start, so the long bar takes it from the current short one.
check(
  "more than 4 px nearer another row moves it",
  pick(frame(20, 22, bars[1])) === "long"
);

console.log("# focus: the reach to the chosen mark, and its hysteresis");
// The long bar ends at x 300.
check("16 px past the long bar: it", pick(frame(316, 10)) === "long");
check("17 px past it: none", pick(frame(317, 10)) === undefined);
check(
  "it the focus, 20 px: still it",
  pick(frame(320, 10, bars[0])) === "long"
);
check("it the focus, 21 px: none", pick(frame(321, 10, bars[0])) === undefined);
// Reach first, then position: right of the short bar's end, below it, the
// short bar's row is the nearest position but the bar is 60 px off; the
// mid bar, 8 px off, is the only one within reach.
check(
  "past the short bar, 8 px above mid: mid",
  pick(frame(100, 52)) === "mid"
);
check(
  "the short bar the focus there: still mid",
  pick(frame(100, 52, bars[1])) === "mid"
);
// The head start is the current focus's: another focus does not lend it.
check(
  "another the focus, 18 px: none",
  pick(frame(318, 10, bars[1])) === undefined
);
check(
  "no pointer: none",
  defaultFocus({ ...frame(0, 0), pointer: undefined }) === undefined
);

console.log("# focus: a mark placed on no axis is as near as its outline");
{
  const seg = (key: string, y: number): Candidate => {
    const a = { x: 0, y };
    const b = { x: 100, y };
    const box = { x0: 0, y0: y, x1: 100, y1: y };
    return {
      key,
      datum: [],
      box,
      position: {},
      outline: [{ box, round: false, segment: [a, b] }],
    };
  };
  const lines = [seg("top", 0), seg("bottom", 50)];
  check("nearest line", pick(frame(50, 36, undefined, lines)) === "bottom");
  check(
    "midway, 25 px from both: none",
    pick(frame(50, 25, undefined, lines)) === undefined
  );
  check(
    "pathSegments: M L L",
    JSON.stringify(pathSegments("M0,0L10,0L10,5")) ===
      JSON.stringify([
        [
          { x: 0, y: 0 },
          { x: 10, y: 0 },
        ],
        [
          { x: 10, y: 0 },
          { x: 10, y: 5 },
        ],
      ]),
    pathSegments("M0,0L10,0L10,5")
  );
  check(
    "pathSegments: relative and h/v",
    JSON.stringify(pathSegments("m1 1 h4 v2 z").map(([, b]) => b)) ===
      JSON.stringify([
        { x: 5, y: 1 },
        { x: 5, y: 3 },
        { x: 1, y: 1 },
      ]),
    pathSegments("m1 1 h4 v2 z")
  );
}

console.log("# focus: a line is as near as its drawn path");
{
  /** A polyline through `pts`, drawn across its data: no position. */
  const poly = (key: string, pts: [number, number][]): Candidate => {
    const outline = pts.slice(1).map(([x, y], i) => {
      const a = { x: pts[i][0], y: pts[i][1] };
      const b = { x, y };
      const box = {
        x0: Math.min(a.x, b.x),
        y0: Math.min(a.y, b.y),
        x1: Math.max(a.x, b.x),
        y1: Math.max(a.y, b.y),
      };
      return { box, round: false, segment: [a, b] as const };
    });
    const box = {
      x0: Math.min(...outline.map((p) => p.box.x0)),
      y0: Math.min(...outline.map((p) => p.box.y0)),
      x1: Math.max(...outline.map((p) => p.box.x1)),
      y1: Math.max(...outline.map((p) => p.box.y1)),
    };
    return { key, datum: [], box, position: {}, outline };
  };
  // Two rising lines, `upper` 40 px above `lower` at every x.
  const upper = poly("upper", [
    [0, 60],
    [100, 20],
    [200, 0],
  ]);
  const lower = poly("lower", [
    [0, 100],
    [100, 60],
    [200, 40],
  ]);
  const two = [upper, lower];
  check(
    "between them, nearer the upper",
    pick(frame(50, 45, undefined, two)) === "upper"
  );
  check(
    "between them, nearer the lower",
    pick(frame(50, 75, undefined, two)) === "lower"
  );
  check("on the lower line", pick(frame(150, 50, undefined, two)) === "lower");
  // Their boxes overlap (y 20-60 is in both), so a box measure could not
  // tell them apart there; the path can.
  check(
    "where the boxes overlap: upper",
    pick(frame(150, 25, undefined, two)) === "upper"
  );
  check(
    "where the boxes overlap: lower",
    pick(frame(150, 45, undefined, two)) === "lower"
  );
  // A crossing: `rise` and `fall` meet at (100, 50).
  const rise = poly("rise", [
    [0, 100],
    [200, 0],
  ]);
  const fall = poly("fall", [
    [0, 0],
    [200, 100],
  ]);
  const cross = [rise, fall];
  check(
    "left of the crossing, above: fall",
    pick(frame(40, 25, undefined, cross)) === "fall"
  );
  check(
    "left of the crossing, below: rise",
    pick(frame(40, 75, undefined, cross)) === "rise"
  );
  check(
    "right of the crossing, above: rise",
    pick(frame(160, 25, undefined, cross)) === "rise"
  );
  // 1 px below the crossing both are as near: the current one stays.
  check(
    "by the crossing, current fall stays",
    pick(frame(100, 51, fall, cross)) === "fall"
  );
  check(
    "by the crossing, current rise stays",
    pick(frame(100, 51, rise, cross)) === "rise"
  );
  // One line's box holds the other line: a flat line inside a tall zigzag's
  // box is still picked near it.
  const zig = poly("zig", [
    [0, 0],
    [50, 100],
    [100, 0],
    [150, 100],
    [200, 0],
  ]);
  const flat = poly("flat", [
    [60, 50],
    [90, 50],
  ]);
  check(
    "inside another line's box: the nearer path",
    pick(frame(65, 54, undefined, [zig, flat])) === "flat"
  );
  // A thin line needs no exact aim: 3 px off its stroke is the line.
  check(
    "3 px off the stroke",
    pick(frame(100, 23, undefined, two)) === "upper"
  );
}

console.log("# focus: on a line drawn through rows, the nearest row");
{
  /** A line through rows at `pts`: its path, and a point per row. */
  const through = (key: string, pts: [number, number][]): Candidate => {
    const outline = pts.slice(1).map(([x, y], i) => {
      const a = { x: pts[i][0], y: pts[i][1] };
      const b = { x, y };
      const box = {
        x0: Math.min(a.x, b.x),
        y0: Math.min(a.y, b.y),
        x1: Math.max(a.x, b.x),
        y1: Math.max(a.y, b.y),
      };
      return { box, round: false, segment: [a, b] as const };
    });
    const box = {
      x0: Math.min(...pts.map((p) => p[0])),
      y0: Math.min(...pts.map((p) => p[1])),
      x1: Math.max(...pts.map((p) => p[0])),
      y1: Math.max(...pts.map((p) => p[1])),
    };
    const points = pts.map(([x, y], i): Candidate => {
      const b = { x0: x, y0: y, x1: x, y1: y };
      return {
        key: `${key}#${i}`,
        datum: [{ i }],
        box: b,
        position: { x, y },
        outline: [{ box: b, round: true }],
      };
    });
    return { key, datum: [], box, position: {}, outline, points };
  };
  // Five rows 100 px apart; `low` runs 60 px under `high`.
  const xs = [0, 100, 200, 300, 400];
  const high = through(
    "high",
    xs.map((x) => [x, 40] as [number, number])
  );
  const low = through(
    "low",
    xs.map((x) => [x, 100] as [number, number])
  );
  const lines = [high, low];
  const at = (x: number, y: number, current?: Candidate) =>
    defaultFocus(frame(x, y, current, lines))?.key;
  const pointOf = (key: string | undefined) =>
    lines.flatMap((l) => l.points!).find((p) => p.key === key);
  check("on a row's point: that row", at(100, 40) === "high#1");
  check("between two rows, nearer the second", at(160, 42) === "high#2");
  check("between two rows, nearer the first", at(140, 42) === "high#1");
  check("past the last row: the last row", at(405, 40) === "high#4");
  check("before the first row: the first row", at(-5, 40) === "high#0");
  check("nearer the low line: its row", at(210, 90) === "low#2");
  // The current point keeps a 4 px head start over its neighbor.
  check(
    "by the middle, the current row stays",
    at(152, 40, pointOf("high#1")) === "high#1"
  );
  check(
    "past the head start, the next row",
    at(155, 40, pointOf("high#1")) === "high#2"
  );
  // Midway between the lines, 30 px from each, is past the reach of both,
  // the current one's too.
  check(
    "midway between lines 60 px apart: none",
    at(100, 71, pointOf("high#1")) === undefined &&
      at(100, 71, pointOf("low#1")) === undefined &&
      at(100, 70) === undefined
  );
  // The current point counts as its line when the lines are chosen: between
  // lines 30 px apart, near the middle, the current line stays.
  {
    const mid = through(
      "mid",
      xs.map((x) => [x, 70] as [number, number])
    );
    const near = [high, mid];
    const atNear = (x: number, y: number, current?: string) =>
      defaultFocus(
        frame(
          x,
          y,
          near.flatMap((l) => l.points!).find((p) => p.key === current),
          near
        )
      )?.key;
    check(
      "between lines 30 px apart, the current line stays",
      atNear(100, 56, "high#1") === "high#1" &&
        atNear(100, 54, "mid#1") === "mid#1" &&
        atNear(100, 56) === "mid#1"
    );
  }
  // The reach is to the line's path, not to its row's point: 12 px off the
  // line, midway between two rows 100 px apart, is still the line.
  check("12 px off the line, between rows: its row", at(148, 52) === "high#1");
  check("17 px off the line: none", at(148, 57) === undefined);
  // The current row counts as its line before the reach is taken, so the
  // line, not the row's point, keeps the 20 px hysteresis: with a row the
  // focus, 18 px off a lone line it stays, 21 px off it does not.
  {
    const lone = through("lone", [
      [0, 40],
      [100, 40],
      [200, 40],
    ]);
    const row1 = lone.points![1];
    const atLone = (x: number, y: number) =>
      defaultFocus(frame(x, y, row1, [lone]))?.key;
    check(
      "a row the focus, 18 px off its line: kept",
      atLone(100, 58) === "lone#1"
    );
    check(
      "a row the focus, 21 px off its line: none",
      atLone(100, 61) === undefined
    );
  }
  // A sweep along a line: the focus changes exactly when the nearest row
  // does, once per row.
  let current: Candidate | undefined;
  let changes = 0;
  for (let x = 0; x <= 400; x += 5) {
    const choice = defaultFocus(frame(x, 41, current, lines));
    if (choice?.key !== current?.key) changes++;
    current = choice;
  }
  check(
    `a sweep along five rows: five changes of focus (${changes})`,
    changes === 5,
    changes
  );
  check("far from the lines: none", at(200, 300) === undefined);
}

console.log("# focus: a part with NaN coordinates");
{
  // A line with one good segment and one with NaN coordinates: the NaN part
  // is skipped, so the pointer on the good part is on the line.
  const a = { x: 0, y: 40 };
  const b = { x: 100, y: 40 };
  const box = { x0: 0, y0: 40, x1: 100, y1: 40 };
  const nan = { x: NaN, y: NaN };
  const broken: Candidate = {
    key: "broken",
    datum: [],
    box,
    position: {},
    outline: [
      {
        box: { x0: NaN, y0: NaN, x1: NaN, y1: NaN },
        round: false,
        segment: [nan, b],
      },
      { box, round: false, segment: [a, b] },
      { box: { x0: NaN, y0: NaN, x1: NaN, y1: NaN }, round: false },
    ],
  };
  check(
    "on its good part: the mark",
    pick(frame(50, 40, undefined, [broken])) === "broken"
  );
  check(
    "near its good part: the mark",
    pick(frame(50, 50, undefined, [broken])) === "broken"
  );
  check(
    "far from it: none",
    pick(frame(50, 80, undefined, [broken])) === undefined
  );
}

console.log("# focus: the box pre-test does not change the choice");
{
  // A reference `within` that walks every outline, with no box test:
  // `Focus.closest({ to: "outline", radius })` on one candidate is that
  // candidate exactly when its outline is within `radius`.
  const inner = Focus.first([Focus.hit(), Focus.closest({ stickiness: 4 })]);
  const reference = Focus.from((f) => {
    const p = f.pointer;
    if (!p) return undefined;
    const candidates = f.near(20).filter(
      (c) =>
        Focus.closest({
          to: "outline",
          radius: c.key === f.current?.key ? 20 : 16,
        })({ ...f, near: () => [c], current: undefined }) !== undefined
    );
    return candidates.length === 0
      ? undefined
      : inner({ ...f, near: () => candidates });
  }).snap(4);
  // A seeded generator, so a failure reproduces.
  let seed = 1395;
  const rand = () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;
  const r = (lo: number, hi: number) => lo + rand() * (hi - lo);
  type Part = Candidate["outline"][number];
  const boxOf = (parts: Part[]) => ({
    x0: Math.min(...parts.map((q) => q.box.x0)),
    y0: Math.min(...parts.map((q) => q.box.y0)),
    x1: Math.max(...parts.map((q) => q.box.x1)),
    y1: Math.max(...parts.map((q) => q.box.y1)),
  });
  const segBox = (
    a: { x: number; y: number },
    b: { x: number; y: number }
  ) => ({
    x0: Math.min(a.x, b.x),
    y0: Math.min(a.y, b.y),
    x1: Math.max(a.x, b.x),
    y1: Math.max(a.y, b.y),
  });
  /** One random mark of each kind: a box, a circle, a line through rows,
   *  a filled polygon (a region), or a mark of several kinds of part. */
  const randomMark = (key: string): Candidate => {
    const kind = Math.floor(r(0, 5));
    const rectPart = (): Part => {
      const x = r(0, 300);
      const y = r(0, 300);
      return {
        box: { x0: x, y0: y, x1: x + r(1, 60), y1: y + r(1, 60) },
        round: false,
      };
    };
    const circlePart = (): Part => {
      const x = r(0, 300);
      const y = r(0, 300);
      const rad = r(1, 20);
      return {
        box: { x0: x - rad, y0: y - rad, x1: x + rad, y1: y + rad },
        round: true,
      };
    };
    const regionPart = (): Part => {
      const cx = r(20, 280);
      const cy = r(20, 280);
      const n = 3 + Math.floor(r(0, 6));
      const pts = Array.from({ length: n }, () => ({
        x: cx + r(-40, 40),
        y: cy + r(-40, 40),
      }));
      const region = pts.map((q, i) => [q, pts[(i + 1) % n]] as const);
      return {
        box: boxOf(pts.map((q) => ({ box: segBox(q, q), round: false }))),
        round: false,
        region,
      };
    };
    if (kind === 0) {
      const part = rectPart();
      return {
        key,
        datum: [],
        box: part.box,
        position: { y: (part.box.y0 + part.box.y1) / 2 },
        outline: [part],
      };
    }
    if (kind === 1) {
      const part = circlePart();
      const c = {
        x: (part.box.x0 + part.box.x1) / 2,
        y: (part.box.y0 + part.box.y1) / 2,
      };
      return { key, datum: [], box: part.box, position: c, outline: [part] };
    }
    if (kind === 2) {
      const n = 2 + Math.floor(r(0, 6));
      const pts = Array.from({ length: n }, (_, i) => ({
        x: i * 50 + r(-10, 10),
        y: r(0, 300),
      }));
      const outline = pts
        .slice(1)
        .map(
          (q, i): Part => ({
            box: segBox(pts[i], q),
            round: false,
            segment: [pts[i], q],
          })
        );
      const points = pts.map((q, i): Candidate => {
        const b = segBox(q, q);
        return {
          key: `${key}#${i}`,
          datum: [],
          box: b,
          position: q,
          outline: [{ box: b, round: true }],
        };
      });
      return {
        key,
        datum: [],
        box: boxOf(outline),
        position: {},
        outline,
        points,
      };
    }
    if (kind === 3) {
      const part = regionPart();
      return { key, datum: [], box: part.box, position: {}, outline: [part] };
    }
    const outline = [rectPart(), circlePart(), regionPart()];
    return { key, datum: [], box: boxOf(outline), position: {}, outline };
  };
  let same = 0;
  let chosen = 0;
  const frames = 400;
  const mismatches: unknown[] = [];
  for (let i = 0; i < frames; i++) {
    const marks = Array.from({ length: 1 + Math.floor(r(0, 8)) }, (_, j) =>
      randomMark(`m${j}`)
    );
    const all = marks.flatMap((m) => [m, ...(m.points ?? [])]);
    const current =
      rand() < 0.5 ? all[Math.floor(r(0, all.length))] : undefined;
    const f = frame(r(-20, 320), r(-20, 320), current, marks);
    const got = defaultFocus(f)?.key;
    const want = reference(f)?.key;
    if (got === want) same++;
    else mismatches.push({ i, got, want });
    if (got !== undefined) chosen++;
  }
  check(
    `${frames} random frames: the same choice with and without the box test (${chosen} chose a mark)`,
    same === frames && chosen > frames / 5 && chosen < frames,
    mismatches.slice(0, 5)
  );
}

console.log("# candidates: long paths and many marks");
{
  /** A stand-in for a mark's node: its uid, no children, no parent, no
   *  data extent on either axis. */
  const fakeNode = (uid: string) =>
    ({
      uid,
      children: [],
      parent: undefined,
      yFrame: { direction: 1, inCoord: false },
      resolveUnderlyingSpace: () => [UNDEFINED, UNDEFINED],
    }) as unknown as FocusMark["node"];
  // One line of 150,000 segments: more parts than a call takes arguments.
  const n = 150_000;
  let d = "M0 0";
  for (let i = 1; i <= n; i++) d += ` L${i / 100} ${i % 2}`;
  const long = { kind: "path", id: "long", d, style: { fill: "none" } } as any;
  let threw: unknown;
  let got: ReturnType<typeof candidatesOf> = [];
  try {
    got = candidatesOf(
      [long],
      [{ key: "k", node: fakeNode("long"), rows: [] }]
    );
  } catch (e) {
    threw = e;
  }
  check(
    "150,000 segments: no stack overflow",
    threw === undefined,
    String(threw)
  );
  check(
    "150,000 segments: one candidate, its box",
    got.length === 1 &&
      got[0].outline.length === n &&
      got[0].box.x1 === n / 100 &&
      got[0].box.y1 === 1,
    got[0]?.box
  );
  // 5,000 marks with one key: one candidate, its box the union, in time
  // linear in the marks.
  const k = 5_000;
  const items = Array.from({ length: k }, (_, i) => ({
    kind: "rect",
    id: `m${i}`,
    x: i,
    y: 0,
    w: 1,
    h: 1 + (i % 3),
  })) as any[];
  const marks = items.map((it) => ({
    key: "same",
    node: fakeNode(it.id),
    rows: [{ i: it.x }],
  }));
  const t0 = performance.now();
  const one = candidatesOf(items, marks);
  const ms = performance.now() - t0;
  check(
    "5,000 marks, one key: one candidate, the union box",
    one.length === 1 &&
      one[0].outline.length === k &&
      JSON.stringify(one[0].box) ===
        JSON.stringify({ x0: 0, y0: 0, x1: k, y1: 3 }) &&
      one[0].datum.length === k,
    one[0]?.box
  );
  check(`5,000 marks, one key: fast (${ms.toFixed(0)} ms)`, ms < 200, ms);
}

console.log("# a filled path is a region");
{
  const fakeNode = (uid: string) =>
    ({
      uid,
      children: [],
      parent: undefined,
      yFrame: { direction: 1, inCoord: false },
      resolveUnderlyingSpace: () => [UNDEFINED, UNDEFINED],
    }) as unknown as FocusMark["node"];
  /** The closed polyline through `pts`. */
  const closedPath = (pts: [number, number][]) =>
    pts.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x} ${y}`).join(" ") + " Z";
  /** The points of an arc around (100, 100) of radius `r`, from angle `a0`
   *  to `a1` (radians, 0 at 3 o'clock, y down), in 16 steps. */
  const arc = (r: number, a0: number, a1: number): [number, number][] =>
    Array.from({ length: 17 }, (_, i) => {
      const a = a0 + ((a1 - a0) * i) / 16;
      return [100 + r * Math.cos(a), 100 + r * Math.sin(a)];
    });
  const q = Math.PI / 2;
  // A pie wedge, the quarter from 3 to 6 o'clock.
  const wedge = closedPath([[100, 100], ...arc(80, 0, q)]);
  // A donut wedge, the quarter from 6 to 9 o'clock, radii 40 to 80.
  const donut = closedPath([...arc(80, q, 2 * q), ...arc(40, 2 * q, q)]);
  // An area under a top line from (0, 50) to (200, 20), down to y 190.
  const areaD = closedPath([
    [0, 50],
    [100, 30],
    [200, 20],
    [200, 190],
    [0, 190],
  ]);
  // The same top line, stroked only: a line.
  const lineD = "M0 50 L100 30 L200 20";
  const path = (id: string, d: string, fill: string) =>
    ({ kind: "path", id, d, style: { fill } }) as any;
  const regions = candidatesOf(
    [path("wedge", wedge, "#4190c5"), path("donut", donut, "#f2cf57")],
    [
      { key: "wedge", node: fakeNode("wedge"), rows: [] },
      { key: "donut", node: fakeNode("donut"), rows: [] },
    ]
  );
  const [area] = candidatesOf(
    [path("area", areaD, "#4190c5")],
    [{ key: "area", node: fakeNode("area"), rows: [] }]
  );
  const [stroked] = candidatesOf(
    [path("line", lineD, "none")],
    [{ key: "line", node: fakeNode("line"), rows: [] }]
  );
  const hit = (x: number, y: number, cs: Candidate[]) =>
    Focus.hit()(frame(x, y, undefined, cs))?.key;
  check("inside the wedge, by its center", hit(140, 140, regions) === "wedge");
  check("inside the wedge, near its tip", hit(105, 104, regions) === "wedge");
  check(
    "outside the wedge, past its arc",
    hit(165, 165, regions) === undefined
  );
  check("inside the donut wedge", hit(60, 140, regions) === "donut");
  check(
    "in the donut's hole: not the donut wedge",
    hit(80, 110, regions) === undefined
  );
  check("outside the donut wedge", hit(30, 175, regions) === undefined);
  check(
    "inside the area, under its top line",
    hit(100, 100, [area]) === "area"
  );
  check(
    "inside the area, just under its top line",
    hit(150, 28, [area]) === "area"
  );
  check(
    "above the area's top line: outside",
    hit(100, 20, [area]) === undefined
  );
  check("below the area: outside", hit(100, 195, [area]) === undefined);
  check(
    "a region is one part, its edge",
    area.outline.length === 1 && area.outline[0].region !== undefined
  );
  check(
    "a stroked path is its segments",
    stroked.outline.every((p) => p.segment !== undefined)
  );
  check(
    "under a stroked line: not on it",
    hit(100, 100, [stroked]) === undefined
  );
  // A wedge in a coordinate space ends on its start with no `Z`: SVG fills
  // it all the same.
  const [open] = candidatesOf(
    [path("open", wedge.replace(/ Z$/, ` L100 100`), "#4190c5")],
    [{ key: "open", node: fakeNode("open"), rows: [] }]
  );
  check("a filled path with no Z: a region", hit(140, 140, [open]) === "open");
}

console.log("# focus: a donut's hole is dead");
{
  const fakeNode = (uid: string) =>
    ({
      uid,
      children: [],
      parent: undefined,
      yFrame: { direction: 1, inCoord: false },
      resolveUnderlyingSpace: () => [UNDEFINED, UNDEFINED],
    }) as unknown as FocusMark["node"];
  /** The points of an arc around (100, 100) of radius `r`, from angle `a0`
   *  to `a1` (radians, 0 at 3 o'clock, y down), in 32 steps. */
  const arc = (r: number, a0: number, a1: number): [number, number][] =>
    Array.from({ length: 33 }, (_, i) => {
      const a = a0 + ((a1 - a0) * i) / 32;
      return [100 + r * Math.cos(a), 100 + r * Math.sin(a)];
    });
  // Four quarter wedges, radii 40 to 80. In a coordinate space a wedge is
  // placed at its drawn center (`positionAxes`).
  const q = Math.PI / 2;
  const ring = [0, 1, 2, 3].map((k) => {
    const pts = [
      ...arc(80, k * q, (k + 1) * q),
      ...arc(40, (k + 1) * q, k * q),
    ];
    const d =
      pts.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x} ${y}`).join(" ") +
      " Z";
    return { kind: "path", id: `w${k}`, d, style: { fill: "#4190c5" } } as any;
  });
  const wedges = candidatesOf(
    ring,
    ring.map((it) => ({ key: it.id, node: fakeNode(it.id), rows: [] }))
  ).map((c) => ({
    ...c,
    position: { x: (c.box.x0 + c.box.x1) / 2, y: (c.box.y0 + c.box.y1) / 2 },
  }));
  /** The focus at radius `r` along 45 degrees, into the first wedge. */
  const atR = (r: number, current?: Candidate) =>
    pick(
      frame(100 + r * Math.SQRT1_2, 100 + r * Math.SQRT1_2, current, wedges)
    );
  check(
    "the center of the hole: none",
    atR(0) === undefined &&
      pick(frame(100, 100, wedges[0], wedges)) === undefined
  );
  check(
    "23 px from the center, 17 px from the inner edge: none",
    atR(23) === undefined
  );
  check(
    "25 px from the center, 15 px from the inner edge: the wedge",
    atR(25) === "w0"
  );
  check("inside the wedge: it", atR(60) === "w0");
  check("15 px past the outer edge: the wedge", atR(95) === "w0");
  check("17 px past the outer edge: none", atR(97) === undefined);
  check(
    "it the focus, 19 px past the outer edge: still it",
    atR(99, wedges[0]) === "w0"
  );
  check("it the focus, 21 px past: none", atR(101, wedges[0]) === undefined);
}

console.log("# focus: bars far apart, a dead gap");
{
  // Bars 20 px wide, 60 px apart (x 0-20, 80-100, 160-180), 100 px tall
  // from a baseline at y 100: placed on x only.
  const col = (key: string, x0: number): Candidate => {
    const box = { x0, y0: 0, x1: x0 + 20, y1: 100 };
    return {
      key,
      datum: [],
      box,
      position: { x: x0 + 10 },
      outline: [{ box, round: false }],
    };
  };
  const cols = [col("a", 0), col("b", 80), col("c", 160)];
  const at = (x: number, current?: Candidate) =>
    pick(frame(x, 50, current, cols));
  check("on a bar: it", at(10) === "a");
  check("16 px right of a: a", at(36) === "a");
  check("17 px right of a: none", at(37) === undefined);
  check(
    "midway in the gap: none",
    at(50) === undefined && at(50, cols[0]) === undefined
  );
  check("16 px left of b: b", at(64) === "b");
  check("a the focus, 20 px right of it: a", at(40, cols[0]) === "a");
  // Crossing from a to b: a, then none, then b.
  const seen: string[] = [];
  let current: Candidate | undefined;
  for (let x = 10; x <= 90; x += 1) {
    const choice = defaultFocus(frame(x, 50, current, cols));
    const k = choice?.key ?? "none";
    if (seen[seen.length - 1] !== k) seen.push(k as string);
    current = choice;
  }
  check(
    `crossing a to b: a, none, b (${seen.join(", ")})`,
    seen.join() === "a,none,b",
    seen
  );
}

console.log("# positions in a coordinate space");
{
  /** The marks of a rose (bars of `count` per species, around a circle),
   *  or of the same bars, laid out. */
  const wedges = async (coord: boolean) => {
    const node = await chart(seafood, {
      w: 200,
      h: 200,
      ...(coord ? { coord: Coord.polar() } : {}),
    })
      .flow(spread({ by: "species", dir: "x" }))
      .mark(rect({ h: "count", fill: "species" }))
      .resolve();
    // The marks, not the legend's swatches the layout adds.
    const marks = [...breadthFirst(node)].filter((n) => n.type === "rect");
    await runLayout({ w: 200, h: 200, axes: false }, node);
    return marks;
  };
  const rose = await wedges(true);
  check(
    "a rose's wedges: positioned on both screen axes",
    rose.length === 5 &&
      rose.every((n) => positionAxes({ node: n }).join() === "true,true"),
    [rose.length, rose.map((n) => positionAxes({ node: n }))]
  );
  const bars = await wedges(false);
  check(
    "the same bars: positioned along the spread only",
    bars.length === 5 &&
      bars.every((n) => positionAxes({ node: n }).join() === "true,false"),
    [bars.length, bars.map((n) => positionAxes({ node: n }))]
  );
}

console.log("# a disposed chart's focus lets go");
{
  const runtime = new InteractionRuntime();
  const focus = new TooltipFocus();
  runtime.registerInput(focus);
  runtime.publishFrame({
    items: [],
    tooltips: () => [
      {
        node: { uid: "a", children: [] } as any,
        count: 1,
        rows: () => [],
        key: () => "k",
        hash: () => 0,
      },
    ],
  });
  focus.mark = { key: "k", hash: 0 };
  const held = focus.focused() !== undefined;
  runtime.dispose();
  focus.mark = { key: "k", hash: 0 };
  check("dispose: no marks", held && focus.focused() === undefined);
}

/* -------------------------------- format --------------------------------- */

console.log("# format");
check("grouping", formatValue(11902) === "11,902", formatValue(11902));
check(
  "four digits: no separator",
  formatValue(2018) === "2018",
  formatValue(2018)
);
check(
  "four digits and a fraction",
  formatValue(9811.25) === "9811.25",
  formatValue(9811.25)
);
check(
  "a negative four-digit number",
  formatValue(-4120) === "-4120",
  formatValue(-4120)
);
check(
  "seven digits",
  formatValue(1234567) === "1,234,567",
  formatValue(1234567)
);
check(
  "two fraction digits",
  formatValue(0.1300001) === "0.13",
  formatValue(0.1300001)
);
check("an integer stays bare", formatValue(5) === "5");
check(
  "a small number keeps three significant digits",
  formatValue(0.0119056) === "0.0119",
  formatValue(0.0119056)
);
check("zero", formatValue(0) === "0", formatValue(0));
check(
  "a negative small number",
  formatValue(-0.004567) === "-0.00457",
  formatValue(-0.004567)
);
check("a string", formatValue("VO→VO") === "VO→VO");
check(
  "a date",
  formatValue(new Date(Date.UTC(2024, 0, 15))) === "Jan 15, 2024",
  formatValue(new Date(Date.UTC(2024, 0, 15)))
);
{
  // 2024-01-15 03:00 UTC is still the 14th in New York, as its axis reads it.
  const t = Date.UTC(2024, 0, 15, 3);
  const ny = "America/New_York";
  check(
    "a date in a zone: that zone's day and time",
    formatValue(new Date(t), ny) === "Jan 14, 2024, 10:00 PM",
    formatValue(new Date(t), ny)
  );
  check(
    "midnight in the zone: its day alone",
    formatValue(new Date(Date.UTC(2024, 0, 15, 5)), ny) === "Jan 15, 2024",
    formatValue(new Date(Date.UTC(2024, 0, 15, 5)), ny)
  );
  check(
    "epoch ms in a column with a zone: an instant",
    formatValue(t, ny) === "Jan 14, 2024, 10:00 PM",
    formatValue(t, ny)
  );
  // Through a chart: the column's Unit.time({ zone }) decides the zone.
  const dl = await chart(
    typed([{ day: t, n: 1 }], { values: { day: Unit.time({ zone: ny }) } }),
    { w: 100, h: 100 }
  )
    .flow(spread({ by: "day", dir: "x" }))
    .mark(rect({ h: "n" }).tooltip(["day", "n"]))
    .toDisplayList({});
  check(
    "a chart's time column in New York: the tooltip reads New York's day",
    items(dl).some((i: any) => i.title === "day: Jan 14, 2024, 10:00 PM\nn: 1"),
    items(dl)
      .map((i: any) => i.title)
      .filter(Boolean)
  );
}

/* --------------------------------- seat ---------------------------------- */

console.log("# where the box sits");
{
  const frameSpans: any = [
    { min: 0, max: 400 },
    { min: 0, max: 200 },
  ];
  const at = (x0: number, x1: number, y0: number, y1: number) =>
    tooltipSeat(
      [
        { min: x0, max: x1 },
        { min: y0, max: y1 },
      ] as any,
      frameSpans,
      [100, 40],
      8
    );
  check(
    "right of a short bar, centered",
    JSON.stringify(at(0, 50, 0, 20)) === JSON.stringify([58, 0]),
    at(0, 50, 0, 20)
  );
  check(
    "left when the right is full",
    JSON.stringify(at(300, 390, 80, 100)) === JSON.stringify([192, 70]),
    at(300, 390, 80, 100)
  );
  check(
    "under a full-width bar, at its tip",
    JSON.stringify(at(0, 400, 0, 20)) === JSON.stringify([300, 28]),
    at(0, 400, 0, 20)
  );
  check(
    "above a full-width bar at the bottom",
    JSON.stringify(at(0, 400, 180, 200)) === JSON.stringify([300, 132]),
    at(0, 400, 180, 200)
  );
}

/* -------------------------------- content -------------------------------- */

const titles = (dl: any) =>
  items(dl)
    .filter((i: any) => i.title !== undefined)
    .map((i: any) => i.title);
const paths = [
  { path: "VO→VO", n: 11902, share: 0.1300001 },
  { path: "INF→INF", n: 9811, share: 0.107 },
];
const barChart = (m: any) =>
  chart(paths)
    .flow(spread({ by: "path", dir: "y", spacing: 4 }))
    .mark(m);

console.log("# content: one row per field with one value");
{
  const dl = await barChart(rect({ w: "share" }).tooltip()).toDisplayList({});
  check(
    "every field, formatted",
    JSON.stringify(titles(dl)) ===
      JSON.stringify([
        "path: VO→VO\nn: 11,902\nshare: 0.13",
        "path: INF→INF\nn: 9811\nshare: 0.107",
      ]),
    titles(dl)
  );
}

console.log("# content: an aggregated mark shows the value it draws");
{
  const catches = [
    { lake: "L1", species: "s1", count: 3, note: "a" },
    { lake: "L1", species: "s1", count: 4, note: "b" },
    { lake: "L1", species: "s2", count: 4, note: "c" },
  ];
  const dl = await chart(catches)
    .flow(spread({ by: "lake", dir: "x" }), stack({ by: "species", dir: "y" }))
    .mark(rect({ h: "count", fill: "species" }).tooltip())
    .toDisplayList({});
  check(
    "a summed count; a field with two values is left out",
    JSON.stringify(titles(dl)) ===
      JSON.stringify([
        "lake: L1\nspecies: s1\ncount: 7",
        "lake: L1\nspecies: s2\ncount: 4\nnote: c",
      ]),
    titles(dl)
  );
}

console.log("# content: a field list, in order");
{
  const dl = await barChart(
    rect({ w: "share" }).tooltip(["share", "path"])
  ).toDisplayList({});
  check(
    "exactly those fields",
    JSON.stringify(titles(dl)) ===
      JSON.stringify([
        "share: 0.13\npath: VO→VO",
        "share: 0.107\npath: INF→INF",
      ]),
    titles(dl)
  );
}

console.log("# content: a field list on a line drawn through rows");
{
  const budget = [2018, 2019, 2020].flatMap((year, i) => [
    { series: "Revenue", year, value: 1.6 + i * 0.3 },
    { series: "Cost", year, value: 1.2 + i * 0.2 },
  ]);
  const lines = (fields: string[]) =>
    chart(budget, { w: 400, h: 260 })
      .flow(group({ by: "series" }))
      .mark(line({ x: "year", y: "value", stroke: "series" }).tooltip(fields));
  // The title describes the whole line: of the listed fields, those with
  // one value on it.
  const yv = await lines(["year", "value"]).toDisplayList({});
  check(
    "[year, value]: no title, since both vary along the line",
    titles(yv).length === 0,
    titles(yv)
  );
  const sv = await lines(["series", "value"]).toDisplayList({});
  check(
    "[series, value]: the title is the series",
    JSON.stringify(titles(sv)) ===
      JSON.stringify(["series: Revenue", "series: Cost"]),
    titles(sv)
  );
  let message = "";
  try {
    await lines(["year", "price"]).toDisplayList({});
  } catch (e) {
    message = (e as Error).message;
  }
  check(
    "an unknown field: the error names it and the rows' fields",
    message.includes('"price" is not a field') &&
      message.includes('"series", "year", "value"'),
    message
  );
  // A line drawn from a function has no rows to show one of: the mark-level
  // rule holds there.
  const wave = fun((t: number) => 1 + Math.sin(t), { domain: [0, 3] });
  let fnMessage = "";
  try {
    await chart([
      { name: "w", k: 1 },
      { name: "w", k: 2 },
    ])
      .mark(line({ x: wave.domain(), y: wave }).tooltip(["k"]))
      .toDisplayList({});
  } catch (e) {
    fnMessage = (e as Error).message;
  }
  check(
    "a line from a function: a field with more than one value is an error",
    fnMessage.includes('"k" has more than one value'),
    fnMessage
  );
}

console.log("# a bare string for the fields is an error");
{
  // As in Python: a string is a list of its letters, not the list of one
  // field, so it is a TypeError that shows the list, at the call.
  let error: unknown;
  try {
    (rect({ w: "share" }) as any).tooltip("path");
  } catch (e) {
    error = e;
  }
  check(
    "a TypeError that shows the list of one",
    error instanceof TypeError && error.message.includes('["path"]'),
    String(error)
  );
}

console.log("# content: an unknown field is an error");
{
  let message = "";
  try {
    await barChart(rect({ w: "share" }).tooltip(["count"])).toDisplayList({});
  } catch (e) {
    message = (e as Error).message;
  }
  check(
    "names the field and the fields there are",
    message.includes('"count"') && message.includes('"path", "n", "share"'),
    message
  );
}

console.log("# a scatter and a line");
{
  const pts = [
    { x: 1, y: 2, name: "a" },
    { x: 3, y: 1, name: "b" },
  ];
  const dl = await chart(pts)
    .flow(scatter({ by: "name", x: "x", y: "y" }))
    .mark(circle({ r: 4 }).tooltip(["name", "x"]))
    .toDisplayList({});
  check(
    "one title per dot",
    JSON.stringify(titles(dl)) ===
      JSON.stringify(["name: a\nx: 1", "name: b\nx: 3"]),
    titles(dl)
  );
  const series = [
    { t: 1, v: 2, s: "A" },
    { t: 2, v: 3, s: "A" },
  ];
  const lineDl = await chart(series)
    .flow(scatter({ by: "t", x: "t", y: "v" }))
    .mark(circle({ r: 0 }).name("pts"))
    .layer(chart(series).mark(line({ x: "t", y: "v" }).tooltip(["s"])))
    .toDisplayList({});
  check(
    "the line's own title",
    titles(lineDl).includes("s: A"),
    titles(lineDl)
  );
  const grouped = await chart([
    ...series,
    { t: 1, v: 1, s: "B" },
    { t: 2, v: 4, s: "B" },
  ])
    .flow(group({ by: "s" }))
    .mark(line({ x: "t", y: "v", stroke: "s" }).tooltip())
    .toDisplayList({});
  check(
    "a line's x and y read each row: not averaged into its box",
    JSON.stringify(titles(grouped)) === JSON.stringify(["s: A", "s: B"]),
    titles(grouped)
  );
}

/* ---------------------------- static rendering ---------------------------- */

console.log("# with no focus, nothing but the titles changes");
{
  // Requirement 8: a chart with `.tooltip()` and no focus draws exactly the
  // chart without it, apart from the marks' `title`s. An item's `id` is its
  // node's uid, minted fresh by each build, so it differs between any two
  // builds and is left out.
  const strip = (dl: any) =>
    JSON.stringify(dl, (k, v) => (k === "title" || k === "id" ? undefined : v));
  const tip = (m: any, on: boolean, fields?: string[]) =>
    on ? m.tooltip(fields) : m;
  const budget = [2018, 2019, 2020].flatMap((year, i) => [
    { series: "Revenue", year, value: 1.6 + i * 0.3 },
    { series: "Cost", year, value: 1.2 + i * 0.2 },
  ]);
  const specs: [string, (on: boolean) => any][] = [
    [
      "the bar chart story",
      (on) =>
        chart(paths, { w: 520, h: 400 })
          .flow(spread({ by: "path", dir: "y", spacing: 4 }))
          .mark(tip(rect({ w: "share", fill: "#4c78a8" }), on)),
    ],
    [
      "the stacked bars story, with a legend",
      (on) =>
        chart(seafood, { w: 400, h: 300 })
          .flow(
            spread({ by: "lake", dir: "x", spacing: 8 }),
            stack({ by: "species", dir: "y" })
          )
          .mark(tip(rect({ h: "count", fill: "species" }), on)),
    ],
    [
      "the scatter story",
      (on) =>
        chart(catchLocationsArray, { w: 400, h: 400 })
          .flow(scatter({ by: "lake", x: "x", y: "y" }))
          .mark(tip(circle({ r: 6, fill: "#4c78a8" }), on, ["lake", "x", "y"])),
    ],
    [
      "the line chart story",
      (on) =>
        chart(budget, { w: 400, h: 260 })
          .flow(group({ by: "series" }))
          .mark(
            tip(
              line({ x: "year", y: "value", stroke: "series", strokeWidth: 2 }),
              on
            )
          ),
    ],
    [
      "the line chart story, [series, value]",
      (on) =>
        chart(budget, { w: 400, h: 260 })
          .flow(group({ by: "series" }))
          .mark(
            tip(
              line({ x: "year", y: "value", stroke: "series", strokeWidth: 2 }),
              on,
              ["series", "value"]
            )
          ),
    ],
    [
      "labeled bars",
      (on) =>
        chart(paths, { w: 300, h: 200 })
          .flow(spread({ by: "path", dir: "y", spacing: 4 }))
          .mark(tip(rect({ w: "share" }).label("n"), on)),
    ],
    [
      "a chart nested per group, with labels and a legend",
      (on) =>
        chart(seafood, { w: 500, h: 300 })
          .flow(spread({ by: "lake", dir: "x", spacing: 12 }))
          .mark((rows: any[]) =>
            chart(rows)
              .flow(stack({ by: "species", dir: "y" }))
              .mark(
                tip(rect({ h: "count", fill: "species" }).label("count"), on)
              )
          ),
    ],
  ];
  for (const [name, spec] of specs) {
    const plain = await spec(false).toDisplayList({});
    const tipped = await spec(true).toDisplayList({});
    const [a, b] = [strip(plain), strip(tipped)];
    let at = 0;
    while (at < a.length && a[at] === b[at]) at++;
    check(
      `${name}: the same display list`,
      a === b && titles(tipped).length > 0,
      a === b
        ? "no titles"
        : [a.slice(at - 80, at + 80), b.slice(at - 80, at + 80)]
    );
  }
}

/* --------------------------------- keys ---------------------------------- */

console.log("# keys");
check("equal rows, equal keys", rowsKey([{ a: 1 }]) === rowsKey([{ a: 1 }]));
check("other rows, other keys", rowsKey([{ a: 1 }]) !== rowsKey([{ a: 2 }]));
check(
  "a date by its instant",
  rowsKey([{ d: new Date(0) }]) !== rowsKey([{ d: new Date(1) }])
);
{
  const row: any = { a: 1 };
  row.self = row;
  check("a cycle does not throw", typeof rowsKey([row]) === "string");
}

/* --------------------------------- wire ---------------------------------- */

console.log("# the wire");
{
  const all = await Serialize.toJSON(barChart(rect({ w: "share" }).tooltip()));
  const some = await Serialize.toJSON(
    barChart(rect({ w: "share" }).tooltip(["n"]))
  );
  check(
    "tooltip: true",
    (all.root as any).mark.tooltip === true,
    (all.root as any).mark
  );
  check(
    "tooltip: a list",
    JSON.stringify((some.root as any).mark.tooltip) === '["n"]'
  );
  check("validates", Frontend.validate(some).valid, Frontend.validate(some));
  const rebuilt = await Serialize.buildIR(some).toDisplayList({});
  check(
    "rebuilt, it writes the same titles",
    JSON.stringify(titles(rebuilt)) ===
      JSON.stringify(["n: 11,902", "n: 9811"]),
    titles(rebuilt)
  );
  const bad = {
    ...some,
    root: {
      ...(some.root as any),
      mark: { ...(some.root as any).mark, tooltip: 3 },
    },
  };
  check("a number is not a tooltip", !Frontend.validate(bad).valid);
}

report();
