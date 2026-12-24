/**
 * Tests for the live side of paint (`ast/displayList/paintSVG.ts`): the
 * markup gofish-ir's writer gives becomes elements, and a live channel sets
 * its own attribute, or text, and nothing else. What the markup holds is
 * tested with the writer (gofish-ir's `displayList.test.ts`).
 *
 * Run: `node --conditions browser --import tsx src/tests/paintSVG.test.ts`
 * (wired into `pnpm test` as `test:paint-svg`).
 */
import "./interactionDomSetup";
import { createRoot, createSignal } from "solid-js";
import type { DisplayList } from "gofish-ir";
import { paintSVG } from "../ast/displayList/paintSVG";
import { patchableSVG } from "../ast/displayList/patchSVG";
import { setLiveSlots } from "../interaction/liveSlots";

let passed = 0;
let failed = 0;
function check(name: string, ok: boolean, detail?: unknown): void {
  if (ok) {
    passed++;
    console.log(`  ok  ${name}`);
  } else {
    failed++;
    console.error(`  FAIL ${name} ${JSON.stringify(detail) ?? ""}`);
  }
}

/** `items` painted under a root of their own. */
const paint = (items: DisplayList.DisplayItem[], interactive = false) =>
  createRoot((dispose) => ({ svg: paintSVG(items, interactive), dispose }));

const rect = (more: object = {}): DisplayList.DisplayItem => ({
  kind: "rect",
  x: 1,
  y: 2,
  w: 3,
  h: 4,
  style: { fill: "red", stroke: "blue" },
  ...more,
});

console.log("# elements");
{
  const { svg } = paint([
    rect({ id: "node-1", title: 'a <b> & "c"' }),
    { kind: "text", x: 0, y: 0, text: '<script>alert(1)</script> & "q"' },
    { kind: "image", x: 0, y: 0, w: 1, h: 1, href: 'a"onload="alert(1)' },
  ]);
  check(
    "are in the SVG namespace",
    [svg, ...svg.querySelectorAll("*")].every(
      (el) => el.namespaceURI === "http://www.w3.org/2000/svg"
    ),
    svg.outerHTML
  );
  check(
    "a title reads as it was given",
    svg.querySelector("title")?.textContent === 'a <b> & "c"'
  );
  check(
    "text that is markup stays text",
    svg.querySelector("text")?.textContent ===
      '<script>alert(1)</script> & "q"' && svg.querySelector("script") === null,
    svg.outerHTML
  );
  const image = svg.querySelector("image")!;
  check(
    "a quote in an href ends no attribute",
    image.getAttribute("href") === 'a"onload="alert(1)' &&
      !image.hasAttribute("onload"),
    image.outerHTML
  );
  check("a static chart carries no ids", !/data-gf/.test(svg.outerHTML));
}

console.log("# a live channel");
{
  const [value, set] = createSignal<any>("green");
  const [other, setOther] = createSignal<any>(10);
  const item = rect({ id: "node-1" });
  setLiveSlots(item, { fill: value, w: other });
  const { svg, dispose } = paint([rect(), item, rect()], true);
  const el = svg.children[1];
  const attrs = () =>
    Object.fromEntries([...el.attributes].map((a) => [a.name, a.value]));
  const at = (fill: string | undefined, width: string) =>
    JSON.stringify({
      x: "1",
      y: "2",
      width,
      height: "4",
      ...(fill === undefined ? {} : { fill }),
      stroke: "blue",
      "data-gf-id": "node-1",
    });
  check(
    "shows its value now, not the one it was laid out with",
    JSON.stringify(attrs()) === at("green", "10"),
    attrs()
  );
  check(
    "leaves the items beside it alone",
    svg.children[0].getAttribute("fill") === "red" &&
      svg.children[2].getAttribute("width") === "3"
  );
  check("leaves no tag behind", !svg.outerHTML.includes("data-gf-slot"));
  let sets: string[] = [];
  const setAttribute = el.setAttribute.bind(el);
  el.setAttribute = (name, v) => {
    sets.push(name);
    setAttribute(name, v);
  };
  set("black");
  check(
    "sets its one attribute when it changes",
    sets.join() === "fill" &&
      JSON.stringify(attrs()) === at("black", "10") &&
      svg.children[1] === el,
    [sets, attrs()]
  );
  setOther(20);
  check("a geometry channel too", el.getAttribute("width") === "20");
  set(undefined);
  check("undefined takes the attribute away", !el.hasAttribute("fill"));
  set("pink");
  check("and a value puts it back", el.getAttribute("fill") === "pink");
  sets = [];
  dispose();
  set("orange");
  check("stops when the render is disposed", sets.length === 0, sets);
}

console.log("# the channels that are not plain attributes");
{
  const [mode, setMode] = createSignal<any>("multiply");
  const blended = rect();
  setLiveSlots(blended, { mixBlendMode: mode });
  const [words, setWords] = createSignal("one");
  const text = (more: object): DisplayList.DisplayItem => ({
    kind: "text",
    x: 0,
    y: 0,
    text: "at rest",
    ...more,
  });
  const titled = text({ title: "tip" });
  const empty = text({ text: "", title: "tip" });
  setLiveSlots(titled, { text: words });
  setLiveSlots(empty, { text: words });
  // A live channel its kind does not draw: an `rx` on text.
  let read = 0;
  setLiveSlots(titled, { rx: () => read++ });
  const pattern: DisplayList.PatternPaint = {
    kind: "pattern",
    unit: [rect()],
    w: 5,
    h: 5,
    origin: [0, 0],
  };
  const [tiled, setTiled] = createSignal<any>(pattern);
  const filled = rect({ style: { fill: pattern } });
  setLiveSlots(filled, { fill: tiled });
  // An item in a composite is painted in a def, and is live there.
  const part = rect();
  setLiveSlots(part, { fill: words });
  const { svg } = paint([
    blended,
    titled,
    empty,
    filled,
    {
      kind: "composite",
      operator: "union",
      bbox: { x: 0, y: 0, w: 1, h: 1 },
      operands: [{ paint: [part] }],
    },
  ]);
  const [box, a, b] = [
    svg.querySelector("[style*=multiply]")!,
    ...svg.querySelectorAll("text"),
  ];
  check(
    "a blend mode is a style",
    box.getAttribute("style") === "mix-blend-mode: multiply;"
  );
  setMode("screen");
  check(
    "which changes",
    box.getAttribute("style") === "mix-blend-mode: screen;"
  );
  setMode(undefined);
  check("and goes", !box.hasAttribute("style"));
  const shown = (el: Element) =>
    [...el.childNodes].map((n) => `${n.nodeName}:${n.textContent}`).join();
  check(
    "text shows its value now, after its title",
    [a, b].every((el) => shown(el) === "title:tip,#text:one"),
    [a, b].map(shown)
  );
  setWords("two & <three>");
  check(
    "and then the next, as text",
    [a, b].every((el) => shown(el) === "title:tip,#text:two & <three>"),
    [a, b].map(shown)
  );
  check("a channel the kind does not draw is not read", read === 0, read);
  const def = svg.querySelector("pattern")!.id;
  const tile = svg.querySelector(`[fill="url(#${def})"]`);
  check("a pattern paint refers to its def", tile !== null, svg.outerHTML);
  setTiled("red");
  check("and changes to a color", tile?.getAttribute("fill") === "red");
  setTiled(pattern);
  check("and back", tile?.getAttribute("fill") === `url(#${def})`);
  check(
    "a composite's part is live",
    svg.querySelector('g[id^="gf-comp"] rect')?.getAttribute("fill") ===
      "two & <three>",
    svg.outerHTML
  );
}

console.log("# a long path");
{
  const d = "M0,0" + " L12.5,7.25".repeat(10000);
  const long = (id: string): DisplayList.DisplayItem => ({
    kind: "path",
    id,
    d,
    style: { stroke: "red" },
  });
  const [opacity, setOpacity] = createSignal(0.5);
  const live = long("b");
  setLiveSlots(live, { opacity });
  const { svg } = paint([
    long("a"),
    { kind: "group", transform: {}, children: [live] },
    { kind: "path", id: "c", d: "M0,0 L1,1" },
  ]);
  const paths = [...svg.querySelectorAll("path")];
  check(
    "every path has its own data, whole",
    paths.map((p) => p.getAttribute("d")).join("|") ===
      [d, d, "M0,0 L1,1"].join("|")
  );
  check(
    "in the place it is written in",
    paths[0].attributes[0].name === "d" &&
      !svg.outerHTML.includes("data-gf-slot"),
    [...paths[0].attributes].map((a) => a.name)
  );
  check("a long live path is live", paths[1].getAttribute("opacity") === "0.5");
  setOpacity(1);
  check("and changes", paths[1].getAttribute("opacity") === "1");
}

console.log("# a group's style");
{
  const [opacity, setOpacity] = createSignal(0);
  const group: DisplayList.DisplayItem = {
    kind: "group",
    transform: {},
    style: { opacity: 0 },
    children: [rect()],
  };
  setLiveSlots(group, { opacity });
  const { svg } = paint([group]);
  const g = svg.querySelector("g")!;
  check("is written", g.getAttribute("opacity") === "0", svg.outerHTML);
  setOpacity(1);
  check("and is live", g.getAttribute("opacity") === "1", svg.outerHTML);
}

console.log("# two charts on a page");
{
  const tiled = (): DisplayList.DisplayItem =>
    rect({
      style: {
        fill: { kind: "pattern", unit: [rect()], w: 5, h: 5, origin: [0, 0] },
      },
    });
  const ids = [paint([tiled()]), paint([tiled()])].map(
    ({ svg }) => svg.querySelector("pattern")!.id
  );
  check("never share a def id", ids[0] !== ids[1], ids);
}

console.log("# patchableSVG: an item that stays keeps its element");
{
  const [a, b, c, d, e] = ["a", "b", "c", "d", "e"].map((id) => rect({ id }));
  const { svg, patch, dispose } = createRoot((dispose) => ({
    ...patchableSVG([a, b, c], true),
    dispose,
  }));
  const byId = () =>
    new Map([...svg.children].map((el) => [el.getAttribute("data-gf-id"), el]));
  const order = () => [...byId().keys()].join("");
  const first = byId();
  const kept = (ids: string) =>
    [...ids].every((id) => byId().get(id) === first.get(id));
  patch([a, b, c, d]);
  check("one after the rest", order() === "abcd" && kept("abc"), order());
  patch([a, b, c, e]);
  check("in place of it", order() === "abce" && kept("abc"), order());
  patch([a, d, c]);
  check("in the middle", order() === "adc" && kept("ac"), order());
  patch([d, a, e, c, b]);
  check(
    "on both sides of one that stays",
    order() === "daecb" && kept("ac"),
    order()
  );
  patch([]);
  check("none", svg.children.length === 0, svg.outerHTML);

  // One with a def and a live channel: both come and go with it.
  const [fill, setFill] = createSignal("red");
  let reads = 0;
  const live = rect({
    style: {
      stroke: { kind: "pattern", unit: [rect()], w: 5, h: 5, origin: [0, 0] },
    },
  });
  setLiveSlots(live, { fill: () => (reads++, fill()) });
  patch([a, live, b]);
  const el = svg.children[2];
  setFill("green");
  check(
    "a live channel is live",
    svg.children.length === 4 && el.getAttribute("fill") === "green",
    svg.outerHTML
  );
  patch([a, b]);
  const last = reads;
  setFill("blue");
  check(
    "and stops with its element",
    svg.children.length === 2 && reads === last,
    [svg.outerHTML, reads, last]
  );
  patch([a, live, b]);
  const again = reads;
  dispose();
  setFill("red");
  check("and with the owner", reads === again, [reads, again]);
}

console.log("# patchableSVG: an item of the first paint takes what is its own");
{
  const pattern = (w: number) =>
    ({ kind: "pattern", unit: [rect()], w, h: 5, origin: [0, 0] }) as const;
  const group = (std: number): DisplayList.DisplayItem => ({
    kind: "group",
    transform: {},
    filter: {
      primitives: [{ tag: "feGaussianBlur", attrs: { stdDeviation: std } }],
      region: { x: 0, y: 0, w: 9, h: 9 },
    },
    children: [moving],
  });
  const [fill, setFill] = createSignal("red");
  let reads = 0;
  const moving = rect();
  setLiveSlots(moving, { fill: () => (reads++, fill()) });
  const [a, b, c] = [
    rect({ id: "a", style: { fill: pattern(5) } }),
    rect({ id: "b", style: { fill: pattern(5) } }),
    rect({ id: "c", style: { fill: pattern(7) } }),
  ];
  const rows: DisplayList.RowsItem = {
    kind: "rows",
    shape: "ellipse",
    x: Float64Array.of(1, 2, 3),
    y: Float64Array.of(1, 2, 3),
    w: Float64Array.of(1, 1, 1),
    h: Float64Array.of(1, 1, 1),
    styles: [{ fill: "red" }],
    styleOf: new Uint32Array(3),
    rows: Uint32Array.of(0, 1, 2),
    id: "r",
    datum: () => undefined,
  };
  const moves = group(2);
  const plain = rect({ id: "d" });
  const { svg, patch } = createRoot(() =>
    patchableSVG([a, moves, rows, b, c], true)
  );
  const count = (s: string) => svg.querySelectorAll(s).length;
  /** Whether the svg is what `items` painted from the start are, but for its
   *  def ids and which `<defs>` each def is in. */
  const same = (items: DisplayList.PaintItem[]) => {
    const inOrder = (el: SVGSVGElement) => {
      const ids = new Map<string, string>();
      for (const d of el.querySelectorAll("filter, pattern"))
        ids.set(d.id, d.outerHTML.replace(d.id, ""));
      return [...el.children]
        .filter((e) => e.localName !== "defs")
        .map((e) =>
          e.outerHTML.replace(/gf-[a-z]+-\d+/g, (id) => ids.get(id) ?? "none")
        )
        .join("");
    };
    const whole = createRoot(() => paintSVG(items, true));
    const defsOf = (el: SVGSVGElement) =>
      el.querySelectorAll("filter, pattern").length;
    return inOrder(svg) === inOrder(whole) && defsOf(svg) === defsOf(whole);
  };
  check(
    "a def per pattern and filter",
    count("pattern") === 2 && count("filter") === 1
  );
  const last = svg.lastChild;
  patch([a, plain, rows, b, c]);
  const was = reads;
  setFill("blue");
  check(
    "a group in the middle: its filter and the live channel in it",
    count("filter") === 0 && reads === was && same([a, plain, rows, b, c]),
    svg.outerHTML
  );
  check("the rest is not painted again", svg.lastChild === last);
  patch([plain, rows, b, c]);
  check(
    "not a pattern another item is drawn in",
    count("pattern") === 2 && same([plain, rows, b, c])
  );
  patch([plain, rows, c]);
  check(
    "a pattern no other is",
    count("pattern") === 1 && same([plain, rows, c]),
    svg.outerHTML
  );
  patch([plain, c]);
  check(
    "a mark's rows go together",
    count("ellipse") === 0 && same([plain, c])
  );
  patch([a, rows, plain, moves, c, b]);
  setFill("green");
  check(
    "they come back",
    same([a, rows, plain, moves, c, b]) && count('g [fill="green"]') === 1,
    svg.outerHTML
  );
  const labels: DisplayList.LabelsItem = {
    kind: "labels",
    x: Float64Array.of(1, 2),
    y: Float64Array.of(1, 2),
    text: ["one", "two"],
    font: { size: 9, family: "serif" },
    styles: [{ fill: "red" }],
    styleOf: new Uint32Array(2),
    rows: Uint32Array.of(0, 4),
    id: "l",
    datum: () => undefined,
  };
  patch([plain, labels, rows, c]);
  const kept = [...svg.querySelectorAll("text")];
  patch([rows, labels]);
  check(
    "a mark's labels keep their elements, and go together",
    kept.length === 2 &&
      svg.lastChild === kept[1] &&
      kept[1].previousSibling === kept[0] &&
      same([rows, labels]),
    svg.outerHTML
  );
  patch([plain]);
  check(
    "no defs are left",
    count("defs") === 0 && same([plain]),
    svg.outerHTML
  );
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
