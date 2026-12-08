/**
 * Boxes that claim and draw the same room, read off the display list of the
 * built library:
 *
 * - `enclose`, handed a box, lays its members out in the box less its
 *   padding, so its outline is inside the box.
 * - A circle with a data position and a data size spans the interval from
 *   the position to the position plus the size, as a rect does (#1417).
 *
 * Run: `pnpm build && tsx src/tests/boxClaims.test.ts` (wired as
 * `pnpm test:box-claims`).
 */
// @ts-ignore -- dist may not exist at typecheck time; the test script builds first.
import * as GoFish from "../../dist/index.js";
import { check, items, report } from "./testHelpers";

const { ellipse, enclose, layer, rect, spread, v, Shape } = GoFish as any;

type Disc = { cx: number; cy: number; r: number };

const translateOf = (t: unknown): [number, number] => {
  const m = /translate\(\s*([-\d.e]+)[ ,]+([-\d.e]+)\s*\)/.exec(
    typeof t === "string" ? t : ""
  );
  return m ? [Number(m[1]), Number(m[2])] : [0, 0];
};

/** The circles of a display list, in paint order, in the root's frame. */
const discsOf = (dl: any): Disc[] => {
  const out: Disc[] = [];
  const walk = (it: any, dx: number, dy: number) => {
    const [tx, ty] = translateOf(it.transform);
    if (it.kind === "ellipse" || it.kind === "circle")
      out.push({ cx: dx + tx + it.cx, cy: dy + ty + it.cy, r: it.rx ?? it.r });
    for (const c of it.children ?? []) walk(c, dx + tx, dy + ty);
  };
  dl.items.forEach((it: any) => walk(it, 0, 0));
  return out;
};

const near = (a: number, b: number, tol = 0.05) => Math.abs(a - b) <= tol;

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
  // The InsideItsBox story: three enclosures in a spread keep their gaps.
  const dl = await spread(
    { dir: "x", spacing: 12 },
    [8, 16, 24].map((padding) =>
      enclose({ shape: Shape.box(), padding, fill: "#ddd", stroke: "none" }, [
        rect({ h: 40, fill: "#4c78a8" }),
      ])
    )
  ).toDisplayList({ w: 564, h: 120 });
  const outlines = items(dl).filter(
    (it) => it.kind === "rect" && it.style?.fill === "#ddd"
  );
  const ends = outlines.map((o) => [o.x!, o.x! + o.w!]);
  check(
    "the outlines span 564 px with 12 px gaps",
    ends.length === 3 &&
      near(ends[0][0], 0) &&
      near(ends[1][0] - ends[0][1], 12) &&
      near(ends[2][0] - ends[1][1], 12) &&
      near(ends[2][1], 564),
    ends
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
