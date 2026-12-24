/**
 * Tests for a chart drawn as layers of SVG and canvas
 * (`ast/displayList/paintLayers.ts`): which items go on a canvas, in what
 * order the layers are, what a pointer over them hits, and that a disposed
 * chart lets go. This DOM draws nothing on a canvas, so a context that only
 * keeps the current path stands in. Pixels, and hits as the browser finds
 * them, are checked in Chromium by `pnpm --filter @gofish/tests canvas-live`.
 *
 * Run: `pnpm build && node --conditions browser --import tsx
 * src/tests/paintLayers.test.ts` (wired as `pnpm test:paint-layers`).
 */
import { settle } from "./interactionDomSetup";
import { createRoot } from "solid-js";
import { DisplayList } from "gofish-ir";
// @ts-ignore -- dist may not exist at typecheck time; the test script builds first.
import * as GoFish from "../../dist/index.js";
import { canvasDrawing } from "../ast/displayList/canvasInk";
import { canvasScale } from "../ast/displayList/paintCanvas";
import { paintLayers, type Renderer } from "../ast/displayList/paintLayers";
import { canvasHits } from "../interaction/canvasHits";
import { InteractionRuntime } from "../interaction/runtime";
import type { KeptFrame } from "../ast/keptFrame";
import { setLiveSlots } from "../interaction/liveSlots";
import { check, report, seeded } from "./testHelpers";

type Item = DisplayList.PaintItem;

/* ------------------------------- the canvas ------------------------------ */

/** A path as straight segments, or a box, which is all these tests draw. */
type Path =
  | { box: [number, number, number, number]; round: boolean }
  | { points: [number, number][] };

/** The distance from a point to a segment. */
const distance = (
  [px, py]: [number, number],
  [ax, ay]: [number, number],
  [bx, by]: [number, number]
) => {
  const [dx, dy] = [bx - ax, by - ay];
  const length = dx * dx + dy * dy;
  const t = length && ((px - ax) * dx + (py - ay) * dy) / length;
  const at = Math.min(1, Math.max(0, t));
  return Math.hypot(px - ax - at * dx, py - ay - at * dy);
};

const inBox = (path: Path, x: number, y: number, grow = 0): boolean => {
  if (!("box" in path)) return false;
  const [cx, cy, rx, ry] = path.box;
  const [u, v] = [(x - cx) / (rx + grow), (y - cy) / (ry + grow)];
  return path.round
    ? Math.hypot(u, v) <= 1
    : Math.max(Math.abs(u), Math.abs(v)) <= 1;
};

class Context {
  path: Path = { points: [] };
  lineWidth = 1;
  fillStyle = "";
  calls: string[] = [];
  constructor(readonly canvas: HTMLCanvasElement) {}
  beginPath() {
    this.path = { points: [] };
  }
  moveTo(x: number, y: number) {
    this.path = { points: [[x, y]] };
  }
  lineTo(x: number, y: number) {
    if ("points" in this.path) this.path.points.push([x, y]);
  }
  closePath() {}
  arc(x: number, y: number, r: number) {
    this.path = { box: [x, y, r, r], round: true };
  }
  ellipse(x: number, y: number, rx: number, ry: number) {
    this.path = { box: [x, y, rx, ry], round: true };
  }
  rect(x: number, y: number, w: number, h: number) {
    this.path = { box: [x + w / 2, y + h / 2, w / 2, h / 2], round: false };
  }
  setLineDash() {}
  measureText(s: string) {
    return {
      width: 6 * s.length,
      fontBoundingBoxAscent: 8,
      fontBoundingBoxDescent: 2,
    };
  }
  scale() {}
  /** Where the last `translate` and `rotate` put a text, `""` with none. */
  turned = "";
  save() {}
  restore() {
    this.turned = "";
  }
  translate(x: number, y: number) {
    this.turned = `at ${x},${y} `;
  }
  rotate(by: number) {
    this.turned += `by ${Math.round((by * 180) / Math.PI)} `;
  }
  globalAlpha = 1;
  strokeStyle = "";
  #font = "10px sans-serif";
  get font() {
    return this.#font;
  }
  /** As a browser does, a font it cannot read is not taken. */
  set font(font: string) {
    if (/^\S.*px [a-z"]/i.test(font) && !font.includes("var("))
      this.#font = font;
  }
  fillText(s: string, x: number, y: number) {
    this.calls.push(
      `${this.turned}fill ${s} ${x},${y} ${this.fillStyle} ${this.globalAlpha}`
    );
  }
  strokeText(s: string, x: number, y: number) {
    this.calls.push(
      `${this.turned}stroke ${s} ${x},${y} ${this.strokeStyle} ${this.lineWidth}`
    );
  }
  fill() {
    this.calls.push("fill");
  }
  stroke() {
    this.calls.push("stroke");
  }
  isPointInPath(x: number, y: number) {
    return inBox(this.path, x, y);
  }
  isPointInStroke(x: number, y: number) {
    const { path } = this;
    const by = this.lineWidth / 2;
    if ("points" in path)
      return path.points
        .slice(1)
        .some((p, i) => distance([x, y], path.points[i], p) <= by);
    return inBox(path, x, y, by) && !inBox(path, x, y, -by);
  }
}

const contexts = new WeakMap<object, Context>();
const Canvas = Object.getPrototypeOf(document.createElement("canvas"));
Canvas.getContext = function (this: HTMLCanvasElement) {
  if (!contexts.has(this)) contexts.set(this, new Context(this));
  return contexts.get(this);
};

/* --------------------------------- items --------------------------------- */

const random = seeded(3);
/** A mark of `n` rows, in a random paint order. */
const rows = (
  n: number,
  more: Partial<DisplayList.RowsItem> = {}
): DisplayList.RowsItem => {
  const each = (f: () => number) => Float64Array.from({ length: n }, f);
  return {
    kind: "rows",
    shape: "ellipse",
    x: each(() => random() * 400),
    y: each(() => random() * 200),
    w: each(() => 2 + random() * 9),
    h: each(() => 2 + random() * 9),
    styles: [{ fill: "red" }],
    styleOf: new Uint32Array(n),
    rows: Uint32Array.from({ length: n }, (_, i) => n - 1 - i),
    id: "dots",
    datum: (row) => row,
    ...more,
  };
};
/** The labels of `n` rows, in a random paint order. */
const labels = (
  n: number,
  more: Partial<DisplayList.LabelsItem> = {}
): DisplayList.LabelsItem => {
  const each = (f: () => number) => Float64Array.from({ length: n }, f);
  return {
    kind: "labels",
    x: each(() => random() * 400),
    y: each(() => random() * 200),
    text: Array.from({ length: n }, (_, i) => `label ${i}`),
    font: { size: 10, family: "sans-serif" },
    styles: [{ fill: "red" }],
    styleOf: new Uint32Array(n),
    rows: Uint32Array.from({ length: n }, (_, i) => 2 * (n - 1 - i)),
    id: "labels",
    role: "node",
    datum: (row) => ({ row }),
    ...more,
  };
};
const halo = {
  fill: "red",
  stroke: "white",
  strokeWidth: 3,
  paintOrder: "stroke",
  strokeLinejoin: "round",
};
const line = (n: number, style: object = {}): DisplayList.PolylineItem => ({
  kind: "polyline",
  points: Float64Array.from({ length: 2 * n }, () => random() * 200),
  style: { fill: "none", stroke: "blue", strokeWidth: 3, ...style },
  id: "line",
  datum: new Array(n).fill(0),
});
const path = (n: number): DisplayList.PathItem => ({
  kind: "path",
  d: `M0,0 ${"C1,1 2,2 3,3 ".repeat(n - 1)}`,
  style: { fill: "none", stroke: "blue" },
  datum: new Array(n).fill(0),
});
const text: Item = { kind: "text", x: 1, y: 1, text: "a" };
const rect = (style: object = {}, more: object = {}): DisplayList.RectItem => ({
  kind: "rect",
  x: 10,
  y: 10,
  w: 30,
  h: 20,
  style: { fill: "red", ...style },
  ...more,
});

(globalThis as any).Path2D = class {
  constructor(readonly d: string) {}
};

const size = { size: [400, 200] as const };
const paint = (
  items: Item[],
  renderer?: Renderer,
  more: { interactive?: boolean } = {}
) =>
  createRoot(() =>
    paintLayers(items, { ...size, interactive: false, renderer, ...more })
  );
/** The layers of a paint, `"svg"` for a chart that is one `<svg>`. */
const layersOf = (...of: Parameters<typeof paint>): string => {
  const { root } = paint(...of);
  return root.localName === "svg"
    ? "svg"
    : [...root.children].map((l) => l.localName).join(" ");
};

/* --------------------------------- tests --------------------------------- */

console.log("# by default a mark goes on a canvas from 5,000 rows on");
for (const [name, of] of Object.entries({ rows, labels, line, path })) {
  check(`4,999 of ${name}: one svg`, layersOf([of(4999)]) === "svg");
  check(`5,000 of ${name}: a canvas`, layersOf([of(5000)]) === "svg canvas");
}

check(
  "a curve of many segments through a few rows: one svg",
  layersOf([{ ...path(5000), datum: [1, 2] }]) === "svg"
);
check(
  "a cell of many rows with a few corners: one svg",
  layersOf([{ ...path(6), datum: new Array(5000).fill(0) }]) === "svg"
);

console.log("# the renderer option");
check("svg: at any size", layersOf([rows(5000), line(5000)], "svg") === "svg");
check("canvas: at any size", layersOf([rows(1)], "canvas") === "svg canvas");
check(
  "canvas: labels at any size",
  layersOf([labels(1)], "canvas") === "svg canvas"
);
check("svg: labels at any size", layersOf([labels(5000)], "svg") === "svg");
check(
  "canvas: labels, which carry no data of their own",
  layersOf([labels(1, { role: "overlay" })], "canvas") === "svg canvas" &&
    layersOf([labels(5000, { role: "overlay" })]) === "svg canvas"
);
check(
  "canvas: a mark of one shape",
  layersOf([rect()], "canvas") === "svg canvas"
);
check(
  "canvas: an axis stays svg",
  layersOf([rect({}, { role: "overlay" })], "canvas") === "svg"
);

console.log("# the layers follow the paint order");
{
  const order = [rect(), rows(5000), line(5000), text, rows(5000), text];
  check(
    "a layer per run",
    layersOf(order) === "svg canvas svg canvas svg",
    layersOf(order)
  );
  const { root, svg, canvases, wholeSVG } = paint(order);
  const [first, , middle, , last] = root.children;
  check(
    "each svg holds its own items",
    [first, middle, last].map((l) => l.children[0]?.localName).join() ===
      "rect,text,text"
  );
  check("the lowest is the chart's", svg === first);
  check(
    "each canvas draws its own items",
    [...canvases.values()].map((d) => d.length).join() === "2,1"
  );
  check(
    "all lie over one another, at the chart's size",
    [...root.children].every((l) =>
      /position: absolute; left: 0(px)?; top: 0(px)?/.test(
        l.getAttribute("style") ?? ""
      )
    ) && (root as HTMLElement).style.width === "400px",
    root.children[1].getAttribute("style")
  );
  check(
    "as one svg it is the svg renderer's",
    wholeSVG().outerHTML === paint(order, "svg").root.outerHTML
  );
}

console.log("# what is under a blend mode is svg");
{
  const mixing = line(50, { mixBlendMode: "multiply" });
  const within = (item: Item): Item => ({
    kind: "group",
    transform: {},
    children: [item as DisplayList.DisplayItem],
  });
  check("dots under it", layersOf([rows(5000), mixing]) === "svg");
  check("in a group too", layersOf([rows(5000), within(mixing)]) === "svg");
  check(
    "not the dots over it",
    layersOf([rows(5000), mixing, rows(5000)]) === "svg canvas"
  );
  check(
    "with the canvas renderer",
    layersOf([rect(), mixing, rect()], "canvas") === "svg canvas"
  );
  const dots = rows(5000);
  const p = paint([dots]);
  p.show([dots, mixing]);
  check(
    "one added over a canvas",
    p.root.localName === "svg" && p.canvases.size === 0
  );
}

console.log("# show: another list of items over the painted chart");
{
  const seen = (p: ReturnType<typeof paint>) =>
    // A canvas as the numbers of what it draws: this DOM draws none.
    (p.root.localName === "svg" ? [p.root] : [...p.root.children]).map((el) =>
      el.localName === "canvas"
        ? p.canvases.get(el)!.map((d) => ids.get(d.item))
        : el.outerHTML
    );
  const ids = new Map<Item, number>();
  const box = () => rect({ pointerEvents: "none" });
  const [axis, dots, more, title, wave] = [
    rect(),
    rows(5000),
    rows(5000),
    text,
    line(5000),
  ];
  [axis, dots, more, title, wave].forEach((item, i) => ids.set(item, i));
  const drawnOn = (el: Element) => contexts.get(el)!.calls.length;
  /** Paint `from`, show `to`, and compare with `to` painted from the start.
   *  Gives the layers before and after. */
  const step = (name: string, from: Item[], to: Item[]) => {
    const p = paint(from);
    // In a page, where the root has a parent.
    const page = document.createElement("div");
    page.append(p.root);
    const list = () =>
      p.root.localName === "svg" ? [p.root] : [...p.root.children];
    const was = list();
    const calls = new Map(
      was.filter((l) => l.localName === "canvas").map((l) => [l, drawnOn(l)])
    );
    p.show(to);
    const scratch = paint(to);
    check(
      `${name}: as painted from the start`,
      JSON.stringify(seen(p)) === JSON.stringify(seen(scratch)) &&
        page.children.length === 1 &&
        page.firstChild === p.root &&
        p.root.getAttribute("style") === scratch.root.getAttribute("style") &&
        p.wholeSVG().outerHTML === scratch.wholeSVG().outerHTML,
      [seen(p).map((s) => String(s).slice(0, 200)), page.children.length]
    );
    const now = list();
    check(
      `${name}: a canvas that stays is not drawn again`,
      now.every((l) => !calls.has(l) || calls.get(l) === drawnOn(l))
    );
    check(
      `${name}: every canvas on the page can be hit, and no other`,
      [...p.canvases.keys()].every((c) => now.includes(c as never)) &&
        p.canvases.size === now.filter((l) => l.localName === "canvas").length
    );
    return { p, was, now };
  };
  /** Which layers are the ones there were, as their places then. */
  const kept = ({ was, now }: ReturnType<typeof step>) =>
    now.map((l) => was.indexOf(l)).join();

  const over = step("a box over a canvas", [axis, dots], [axis, dots, box()]);
  check(
    "it is on a new svg, and the rest stays",
    kept(over) === "0,1,-1",
    kept(over)
  );
  const element = over.now[2].firstChild;
  over.p.show([axis, dots, box()]);
  check(
    "a box in its place takes its svg",
    over.p.root.children[2] === over.now[2] &&
      over.now[2].firstChild !== element
  );
  over.p.show([axis, dots]);
  check("and its layer goes with it", over.p.root.children.length === 2);

  const on = step(
    "a box over an svg",
    [axis, dots, title],
    [axis, dots, title, box()]
  );
  check("it is on that svg", kept(on) === "0,1,2", kept(on));
  const one = step(
    "a box on a chart that is one svg",
    [axis, title],
    [axis, title, box()]
  );
  check("it stays one", kept(one) === "0", kept(one));

  const all = [axis, dots, title, wave, axis2()];
  function axis2() {
    return rect({}, { x: 70 });
  }
  const mid = rect({}, { x: 90 });
  check(
    "an item between two canvases is replaced: only its svg changes",
    kept(step("middle", all, [axis, dots, mid, wave, all[4]])) === "0,1,2,3,4"
  );
  const other = step("a canvas's item", all, [axis, more, title, wave, all[4]]);
  check("only that canvas is drawn", kept(other) === "0,-1,2,3,4", kept(other));
  const gone = step("a canvas goes", all, [axis, title, wave, all[4]]);
  check("the layers past it stay", kept(gone) === "0,3,4", kept(gone));
  const come = step("a canvas comes, under all", all, [more, ...all]);
  check(
    "the ones there were stay",
    /1,(2|-1),3,4$/.test(kept(come)),
    kept(come)
  );
  step("a one-svg chart gets a canvas", [axis, title], [axis, dots, title]);
  step("and loses it", [axis, dots, title], [axis, title]);
  step("nothing", all, []);
  step("from nothing", [], all);
  step("two on one canvas", [axis, dots, wave], [axis, wave, dots, title]);

  // What a layer listens to stops when it goes.
  const heard = new Set<() => void>();
  const page = globalThis as any;
  page.matchMedia = () => ({
    addEventListener: (_: string, f: () => void) => void heard.add(f),
    removeEventListener: (_: string, f: () => void) => void heard.delete(f),
  });
  const { p, dispose } = createRoot((dispose) => ({
    p: paintLayers([axis, dots, title, wave], {
      ...size,
      interactive: true,
      renderer: undefined,
    }),
    dispose,
  }));
  const before = heard.size;
  p.show([axis, wave]);
  check(
    "a canvas that goes stops listening",
    before === 2 && heard.size === 1,
    [before, heard.size]
  );
  p.show([axis, dots]);
  dispose();
  check("the chart's end stops them all", heard.size === 0, heard.size);
  delete page.matchMedia;
}

console.log("# labels on a canvas");
const drawnAlign = (item: Item): string => {
  const [canvas] = paint([item], "canvas").canvases.keys();
  return (contexts.get(canvas) as any).textAlign;
};
{
  const drawn = (item: Item) => {
    const { canvases } = paint([item], "canvas");
    const [canvas] = canvases.keys();
    const ctx = contexts.get(canvas)!;
    return { calls: ctx.calls.join("; "), ctx };
  };
  const two = {
    x: Float64Array.of(1, 5),
    y: Float64Array.of(2, 6),
    text: ["a", " b \n c "],
  };
  const plain = drawn(
    labels(2, {
      ...two,
      font: { size: 9, family: '"A b", serif', style: "italic", weight: 700 },
      styles: [{ fill: "red", fillOpacity: 0.5, opacity: 0.5 }],
    })
  );
  check(
    "each at its start, its white space as SVG shows it",
    plain.calls === "fill a 1,2 red 0.25; fill b c 5,6 red 0.25",
    plain.calls
  );
  check(
    "in the item's font",
    plain.ctx.font === 'italic 700 9px "A b", serif',
    plain.ctx.font
  );
  const styled = drawn(
    labels(2, {
      ...two,
      styles: [{ fill: "red" }, halo],
      styleOf: Uint32Array.of(1, 0),
      rotate: Float64Array.of(0, -90),
    })
  );
  check(
    "a halo under its text, and a text turned about its start",
    styled.calls ===
      "stroke a 1,2 white 3; fill a 1,2 red 1; at 5,6 by -90 fill b c 0,0 red 1",
    styled.calls
  );
}

{
  /** What a pointer is on around `abcde`, 30 px wide, at 100, 50. */
  const hits = (textAnchor: "start" | "middle" | "end") => {
    const one = labels(1, {
      x: Float64Array.of(100),
      y: Float64Array.of(50),
      text: ["abcde"],
      textAnchor,
    });
    const on = canvasHits([canvasDrawing(one)!], 200, 100);
    return [60, 72, 90, 110, 128].map((x) => (on(x, 45) ? 1 : 0)).join("");
  };
  const aligned = (textAnchor: "start" | "middle" | "end") =>
    drawnAlign(labels(1, { textAnchor }));
  for (const [anchor, align, want] of [
    ["start", "start", "00011"],
    ["middle", "center", "00110"],
    ["end", "end", "01100"],
  ] as const) {
    check(`at its ${anchor}`, aligned(anchor) === align, aligned(anchor));
    check(`a pointer on it there`, hits(anchor) === want, hits(anchor));
  }
}

console.log("# a font that loads draws the labels again");
{
  const heard = new Set<() => void>();
  // A font is on its way when the chart is drawn, and a second one follows.
  let loaded = () => {};
  const load = () => {
    fonts.status = "loading";
    fonts.ready = new Promise<void>((r) => (loaded = r));
  };
  const fonts = {
    status: "loading",
    ready: Promise.resolve(),
    addEventListener: (_: string, f: () => void) => void heard.add(f),
    removeEventListener: (_: string, f: () => void) => void heard.delete(f),
  };
  load();
  (document as any).fonts = fonts;
  const [dots, names] = [rows(5000), labels(5000)];
  const { p, dispose } = createRoot((dispose) => ({
    p: paintLayers([dots, text, names], {
      ...size,
      interactive: true,
      renderer: undefined,
    }),
    dispose,
  }));
  check("only a canvas with labels listens", heard.size === 1, heard.size);
  const finish = async () => {
    fonts.status = "loaded";
    loaded();
    await fonts.ready;
  };
  for (const which of ["the font on its way", "a later one"]) {
    const was = [...p.root.children];
    for (const f of [...heard]) f();
    await Promise.resolve();
    check(
      `nothing is drawn again before ${which} is there`,
      [...p.root.children].every((l, i) => l === was[i])
    );
    await finish();
    const now = [...p.root.children];
    check(
      `only that canvas is a new one with ${which}`,
      now.map((l) => was.indexOf(l)).join() === "0,1,2,-1" &&
        now[3].localName === "canvas" &&
        p.canvases.has(now[3]) &&
        !p.canvases.has(was[3]) &&
        heard.size === 1,
      [now.map((l) => was.indexOf(l)), heard.size]
    );
    load();
  }
  for (const f of [...heard]) f();
  const last = p.root.children[3];
  dispose();
  await finish();
  check(
    "not once the chart is gone",
    heard.size === 0 && p.root.children[3] === last
  );
  delete (document as any).fonts;
}

console.log("# what a canvas cannot draw the same way stays svg");
{
  const live = rect();
  setLiveSlots(live, { fill: () => "red" } as never);
  const pattern = { w: 1, h: 1, unit: [], origin: [0, 0] };
  const stay: Record<string, Item> = {
    "a text": text,
    "a pattern": rect({ fill: pattern }),
    "a blend mode": rect({ mixBlendMode: "multiply" }),
    "a paint order of more": rect({ paintOrder: "markers" }),
    "a faded label with a halo": labels(2, {
      styles: [{ ...halo, opacity: 0.5 }],
    }),
    "labels in a font of the page": labels(2, {
      font: { size: 9, family: "var(--font)" },
    }),
    "a live channel": live,
    "a group": { kind: "group", transform: {}, children: [rect()] },
    "a color of the page": rect({ fill: "currentColor" }),
    "a <title>": rect({}, { title: "a" }),
    "a faded path with a fill and a stroke": line(3, {
      fill: "red",
      opacity: 0.5,
    }),
    "a faded box with a dashed stroke": rect({
      stroke: "#000",
      strokeDasharray: "2 1",
      opacity: 0.5,
    }),
  };
  for (const [name, item] of Object.entries(stay))
    check(
      name,
      layersOf([item], "canvas") === "svg",
      layersOf([item], "canvas")
    );
  check(
    "a live chart has no <title>, so that mark is drawn",
    layersOf([rect({}, { title: "a" })], "canvas", { interactive: true }) ===
      "svg canvas"
  );
}

console.log("# a canvas is no larger than every browser draws");
check("the screen's resolution", canvasScale(400, 300, 2) === 2);
check("a long side", canvasScale(20_000, 100, 2) === 0.8);
check("many pixels", canvasScale(8000, 8000, 2) === 0.5);

console.log("# a hit is the topmost item there, as a walk over all finds it");
{
  const styles = [
    { fill: "red" },
    { fill: "none", stroke: "#000", strokeWidth: 2 },
    { fill: "red", stroke: "#000", strokeWidth: 3 },
    { fill: "red", pointerEvents: "none" },
  ];
  const styleOf = (n: number) =>
    Uint32Array.from({ length: n }, () => Math.floor(random() * 4));
  const items: Item[] = [
    rows(900, { styles, styleOf: styleOf(900) }),
    line(40),
    rows(300, { shape: "rect", styles, styleOf: styleOf(300), id: "rects" }),
    rect({}, { id: "big", x: -50, w: 120, h: 90, style: { fill: "blue" } }),
    line(12, { stroke: "green" }),
    rows(60, { styles, styleOf: styleOf(60) }),
  ];
  const at = canvasHits(
    items.map((i) => canvasDrawing(i)!),
    400,
    200
  );
  /** Whether a point is on box `[x, y, w, h]` (as its item holds it). */
  const onBox = (
    shape: "rect" | "ellipse",
    [x, y, w, h]: number[],
    style: (typeof styles)[number],
    px: number,
    py: number
  ) => {
    if (style.pointerEvents === "none") return false;
    const path: Path =
      shape === "ellipse"
        ? { box: [x, y, w, h], round: true }
        : { box: [x + w / 2, y + h / 2, w / 2, h / 2], round: false };
    const by = style.stroke === undefined ? 0 : style.strokeWidth! / 2;
    return style.fill === "none"
      ? inBox(path, px, py, by) && !inBox(path, px, py, -by)
      : inBox(path, px, py, by);
  };
  const walk = (px: number, py: number): string | undefined => {
    for (let k = items.length - 1; k >= 0; k--) {
      const item = items[k];
      if (item.kind === "rows") {
        for (let i = item.rows.length - 1; i >= 0; i--) {
          const box = [item.x[i], item.y[i], item.w[i], item.h[i]];
          if (onBox(item.shape, box, styles[item.styleOf[i]], px, py))
            return `${k}/${i}`;
        }
      } else if (item.kind === "polyline") {
        const p = (i: number): [number, number] => [
          item.points[2 * i],
          item.points[2 * i + 1],
        ];
        for (let i = 1; i < item.points.length / 2; i++)
          if (distance([px, py], p(i - 1), p(i)) <= 1.5) return `${k}`;
      } else if (item.kind === "rect") {
        if (onBox("rect", [item.x, item.y, item.w, item.h], styles[0], px, py))
          return `${k}`;
      }
    }
    return undefined;
  };
  let wrong = 0;
  const found = new Set<string>();
  for (let n = 0; n < 6000; n++) {
    const [x, y] = [random() * 420 - 10, random() * 220 - 10];
    const inside = x >= 0 && y >= 0 && x <= 400 && y <= 200;
    const want = inside ? walk(x, y) : undefined;
    const hit = at(x, y);
    const k = hit && items.indexOf(hit.item);
    const got =
      hit && (hit.item.kind === "rows" ? `${k}/${hit.index}` : `${k}`);
    if (want !== undefined) found.add(want.split("/")[0]);
    if (got !== want) wrong++;
  }
  check("at 6,000 places", wrong === 0, wrong);
  check("which hit every item", found.size === items.length, [...found]);
}

console.log("# a pointer on labels, through the runtime");
{
  // 6 px a letter, 8 px over the baseline and 2 px under it: the canvas above.
  const names = labels(4, {
    x: Float64Array.of(50, 50, 200, 300),
    y: Float64Array.of(50, 55, 100, 100),
    text: ["abcde", "abc", "abcde", "abcde"],
    rotate: Float64Array.of(0, 0, 90, 0),
    styles: [halo, { fill: "red", pointerEvents: "none" }],
    styleOf: Uint32Array.of(0, 0, 0, 1),
    rows: Uint32Array.of(7, 9, 3, 5),
  });
  const runtime = new InteractionRuntime();
  let hit: { id: string; item: any; datum: unknown } | undefined;
  runtime.registerInput({
    specReaders: [],
    events: ["pointermove"],
    needsFrame: true,
    onEvent: (_type, _event, h) => void (hit = h),
  });
  const host = document.createElement("div");
  document.body.append(host);
  const painted = paint([names], "canvas", { interactive: true });
  host.append(painted.root);
  runtime.publishFrame({ items: [names] });
  runtime.attachFrame({ painted, retire() {} } as unknown as KeptFrame);
  runtime.attachHost(host);
  const [, canvas] = painted.root.children;
  (document as any).elementsFromPoint = () => [canvas];
  const at = (clientX: number, clientY: number) => {
    canvas.dispatchEvent(
      new PointerEvent("pointermove", { clientX, clientY, bubbles: true })
    );
    return hit?.id;
  };
  const places: [string, number, number, number | undefined][] = [
    ["on one", 70, 45, 7],
    ["on the end of its line", 80, 45, 7],
    ["past it", 80.5, 45, undefined],
    ["a pixel before it", 49, 45, 7],
    ["further", 48.9, 45, undefined],
    ["on the halo only", 60, 40.5, undefined],
    ["on two: the later", 60, 50, 9],
    ["on one that is turned", 205, 125, 3],
    ["where it would be if it were not", 220, 98, undefined],
    ["on one that takes no pointer", 310, 98, undefined],
  ];
  for (const [name, x, y, row] of places) {
    const want = row && `labels/${row}`;
    check(name, at(x, y) === want, [at(x, y), want]);
  }
  at(205, 125);
  check(
    "the hit is the label's text item, with its row's datum",
    hit?.item.kind === "text" &&
      hit.item.text === "abcde" &&
      hit.item.rotate === 90 &&
      JSON.stringify(hit.datum) === '{"row":3}',
    hit?.item
  );
  check("a label has no box", runtime.nodeBox("labels/3") === undefined);
  runtime.dispose();
}

/* ----------------------------- in a live chart ---------------------------- */

const {
  chart,
  scatter,
  circle,
  layer,
  text: label,
  pointer,
  rect: bar,
} = GoFish as any;
const data = (n: number) => {
  const next = seeded(5);
  return Array.from({ length: n }, (_, i) => ({ i, x: next(), y: next() }));
};
const dots = (n: number) =>
  chart(data(n))
    .flow(scatter({ x: "x", y: "y" }))
    .mark(circle({ r: 2 }));
const mount = async (spec: any, options: object = {}) => {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const view = await spec.render(container, { w: 400, h: 200, ...options });
  await settle();
  const names = [...container.querySelectorAll("svg, canvas")].map(
    (l) => l.localName
  );
  return { container, view, layers: names.join(" ") };
};

console.log("# render");
check("4,999 dots", (await mount(dots(4999))).layers === "svg");
check("5,000 dots", /^svg canvas/.test((await mount(dots(5000))).layers));
check(
  '5,000 dots, renderer: "svg"',
  (await mount(dots(5000), { renderer: "svg" })).layers === "svg"
);
check(
  '9 dots, renderer: "canvas"',
  /^svg canvas/.test((await mount(dots(9), { renderer: "canvas" })).layers)
);
{
  const wrong = (e: Error) => e.message;
  const bad = await mount(dots(9), { renderer: "webgl" }).then(
    () => "no error",
    wrong
  );
  check(
    "another renderer is an error",
    bad.includes('renderer must be "svg" or "canvas", got "webgl"'),
    bad
  );
}
{
  const ids = (s: string) => s.replace(/gf-[a-z]+-\d+/g, "id");
  const spec = layer([
    dots(5000),
    chart([{ a: 1 }]).mark(label({ text: "a" })),
  ]);
  const svg = ids(await spec.toSVG({ w: 400, h: 200 }));
  check("an export is svg", svg.split("<ellipse").length === 5001, svg.length);
}

console.log("# the labels of a mark");
{
  const labeled = (n: number, options: object, coord?: object) =>
    chart(
      data(n).map((d) => ({ ...d, name: `n${d.i}` })),
      { coord }
    )
      .flow(scatter({ x: "x", y: "y" }))
      .mark(circle({ r: 2 }).label("name", options));
  /** How many labels are drawn on a canvas, and how many are elements. */
  const drawn = async (spec: any, options: object = {}) => {
    const { container, view } = await mount(spec, options);
    const { painted } = (container as any).__gofishState;
    const items = [...painted.canvases.values()]
      .flat()
      .map((d: any) => d.item)
      .filter((item: Item) => item.kind === "labels");
    const found = {
      items,
      canvas: items.reduce((n, item) => n + item.rows.length, 0),
      svg: [...container.querySelectorAll("text")].filter((t) =>
        /^n\d+$/.test(t.textContent!)
      ).length,
    };
    view.unmount();
    return found;
  };
  const top = { placement: "outset-top" };
  const counts = async (name: string, want: number[], ...of: [any, any?]) => {
    const { canvas, svg } = await drawn(...of);
    check(name, canvas === want[0] && svg === want[1], [canvas, svg]);
  };
  await counts("4,999 are svg", [0, 4999], labeled(4999, top));
  await counts("5,000 are on a canvas", [5000, 0], labeled(5000, top));
  await counts('5,000, renderer: "svg"', [0, 5000], labeled(5000, top), {
    renderer: "svg",
  });
  const canvas = { renderer: "canvas" };
  await counts('9, renderer: "canvas"', [9, 0], labeled(9, top), canvas);
  await counts(
    "with a background: svg",
    [0, 9],
    labeled(9, { ...top, background: { fill: "white" } }),
    canvas
  );
  await counts(
    "in a coordinate space: svg",
    [0, 9],
    labeled(9, top, GoFish.Coord.polar()),
    canvas
  );
  const { items: flat } = await drawn(labeled(9, top), canvas);
  const { items: turned } = await drawn(
    labeled(9, { ...top, rotate: 30 }),
    canvas
  );
  check(
    "one item for all, with angles when one is turned",
    flat.length === 1 &&
      flat[0].rotate === undefined &&
      turned.length === 1 &&
      turned[0].rotate.every((a: number) => a === turned[0].rotate[0]) &&
      turned[0].rotate[0] !== 0,
    [flat, turned]
  );
}

console.log("# a pointer over a chart of layers");
{
  // This DOM has no layout: the layers are under every point, the last on top.
  const p = pointer();
  const spec = layer([
    // A chart that reads an input is live.
    chart([{ a: 1 }]).mark(
      bar({
        x: 0,
        y: 0,
        w: 1,
        h: 1,
        fill: (GoFish as any).live(() => (p.pos(), "red")),
      })
    ),
    dots(5000),
    chart([{ i: "text", x: 0.5, y: 0.5 }])
      .flow(scatter({ x: "x", y: "y" }))
      .mark(label({ text: "i" })),
  ]);
  const { container, view, layers } = await mount(spec);
  check("svg over canvas over svg", layers === "svg canvas svg", layers);
  const stack = [...container.querySelectorAll("svg, canvas")];
  (document as any).elementsFromPoint = () => [
    ...[...stack].reverse(),
    stack[0].parentElement,
    container,
  ];
  // The place of a row is read off the same chart as SVG.
  const { container: drawn } = await mount(spec, { renderer: "svg" });
  const places = [...drawn.querySelectorAll("ellipse")].map((e) => ({
    x: Number(e.getAttribute("cx")),
    y: Number(e.getAttribute("cy")),
    id: e.getAttribute("data-gf-id")!.split("/")[1],
  }));
  const topmost = (x: number, y: number) =>
    places.filter((q) => Math.hypot(q.x - x, q.y - y) <= 2).at(-1)?.id;
  /** The `i` of the row the pointer is on. */
  const under = () => {
    const datum = p.datum();
    return (Array.isArray(datum) ? datum[0] : datum)?.i;
  };
  let wrong = 0;
  for (const { x, y } of places.slice(0, 300)) {
    stack[2].dispatchEvent(
      new PointerEvent("pointermove", { clientX: x, clientY: y, bubbles: true })
    );
    if (String(under()) !== topmost(x, y)) wrong++;
  }
  check(
    "a dot under the blank of an svg",
    places.length === 5000 && wrong === 0,
    wrong
  );
  const drawnText = [...stack[2].querySelectorAll("text")].find(
    (t) => t.textContent === "text"
  )!;
  (document as any).elementsFromPoint = () => [drawnText, ...stack];
  drawnText.dispatchEvent(
    new PointerEvent("pointermove", { clientX: 9, clientY: 9, bubbles: true })
  );
  check("a text over them wins", under() === "text", under());
  view.unmount();
  check("unmounting takes the layers", container.children.length === 0);
}

console.log("# the screen's resolution");
{
  const heard = new Set<() => void>();
  const page = globalThis as any;
  page.matchMedia = () => ({
    addEventListener: (_: string, f: () => void) => void heard.add(f),
    removeEventListener: (_: string, f: () => void) => void heard.delete(f),
  });
  const zoom = (ratio: number) => {
    page.devicePixelRatio = ratio;
    const all = [...heard];
    heard.clear();
    for (const f of all) f();
  };
  page.devicePixelRatio = 1;
  const { container, view } = await mount(dots(5000));
  const canvas = container.querySelector("canvas")!;
  const drawn = () => contexts.get(canvas)!.calls.length;
  check(
    "the canvas is the chart's size",
    canvas.width === 400 && drawn() === 5000
  );
  zoom(2);
  check("a change draws it again", canvas.width === 800 && drawn() === 10_000);
  zoom(1.5);
  check("and the next one", canvas.width === 600 && drawn() === 15_000);
  view.unmount();
  check("an unmounted chart does not listen", heard.size === 0);
}

report();
process.exit(0);
