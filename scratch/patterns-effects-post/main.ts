// The specimen sheet: one view per PNG. `?view=card&id=<id>`, `?view=poster`,
// `?view=collage`, `?view=list` (the ids, for render.mjs) and `?view=all`
// (every card, for looking at in a browser). The page sets `window.__done`
// when it has drawn, or `window.__error` when something failed.
import * as gf from "../../packages/gofish-graphics/src/lib";
import * as prettier from "prettier/standalone";
import babel from "prettier/plugins/babel";
import estree from "prettier/plugins/estree";
import { examples, type Example } from "./examples";
import { data } from "./data";
import { layouts } from "./layouts";
import "./style.css";

declare const hljs: {
  highlight(code: string, opts: { language: string }): { value: string };
};
declare global {
  interface Window {
    __done?: boolean;
    __error?: string;
    __ids?: string[];
  }
}

type Formatted = Example & { formatted: string; lines: string[] };

const byId = (id: string) => {
  const ex = examples.find((e) => e.id === id);
  if (!ex) throw new Error(`no example "${id}"`);
  return ex;
};

async function format(ex: Example, printWidth = 60): Promise<Formatted> {
  const formatted = (
    await prettier.format(ex.code, {
      parser: "babel",
      plugins: [babel, estree],
      printWidth,
    })
  ).trimEnd();
  return { ...ex, formatted, lines: formatted.split("\n") };
}

/** The poster's excerpt: the lines its markers pick. Each run of
 *  neighboring lines is dedented on its own, so a run picked from deep
 *  inside a call starts at the left edge like the others. */
function excerpt(ex: Formatted): string {
  const picked: number[] = [];
  let from = 0;
  for (const marker of ex.excerpt) {
    const i = ex.lines.findIndex((l, j) => j >= from && l.includes(marker));
    if (i < 0)
      throw new Error(`${ex.id}: no line after ${from} has "${marker}"`);
    picked.push(i);
    from = i + 1;
  }
  const runs: string[][] = [];
  picked.forEach((i, n) => {
    if (n === 0 || i !== picked[n - 1] + 1) runs.push([]);
    runs[runs.length - 1].push(ex.lines[i]);
  });
  return runs
    .flatMap((run) => {
      const indent = Math.min(...run.map((l) => l.match(/^ */)![0].length));
      return run.map((l) => l.slice(indent));
    })
    .join("\n");
}

/** Highlighted code, with every `Pattern.x` and `Effect.x` marked. */
function codeBlock(code: string, className = "code"): HTMLElement {
  const pre = document.createElement("pre");
  pre.className = className;
  const el = document.createElement("code");
  el.innerHTML = hljs.highlight(code, { language: "javascript" }).value;
  markKeys(el);
  pre.append(el);
  return pre;
}

function markKeys(el: HTMLElement) {
  const text = el.textContent ?? "";
  const ranges = [...text.matchAll(/(?:Pattern|Effect)\.[A-Za-z]+/g)].map(
    (m) => [m.index!, m.index! + m[0].length] as const
  );
  if (!ranges.length) return;
  const nodes: { node: Text; start: number }[] = [];
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  let offset = 0;
  while (walk.nextNode()) {
    const node = walk.currentNode as Text;
    nodes.push({ node, start: offset });
    offset += node.length;
  }
  // Wrap from the end so earlier offsets stay valid.
  for (const [a, b] of ranges.reverse()) {
    for (const { node, start } of [...nodes].reverse()) {
      const s = Math.max(a, start);
      const e = Math.min(b, start + node.length);
      if (s >= e) continue;
      const range = document.createRange();
      range.setStart(node, s - start);
      range.setEnd(node, e - start);
      const mark = document.createElement("mark");
      range.surroundContents(mark);
    }
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const frames = () =>
  new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

/** Run an example's code into a new element and wait until it has drawn. */
async function draw(ex: Formatted): Promise<HTMLElement> {
  const root = document.createElement("div");
  root.className = "drawing";
  const holder = document.createElement("div");
  holder.className = "offstage";
  holder.append(root);
  document.body.append(holder);
  const names = Object.keys(data);
  const run = new Function("gf", "root", ...names, ex.formatted);
  run(gf, root, ...names.map((n) => data[n]));
  for (let t = 0; !root.querySelector("svg"); t += 20) {
    if (t > 15000) throw new Error(`${ex.id}: nothing drawn`);
    await sleep(20);
  }
  await frames();
  await sleep(150);
  return crop(root);
}

const INK = "path, rect, circle, ellipse, line, polyline, polygon, text, image";
const HIDDEN = "defs, pattern, clipPath, mask, filter, marker, symbol";

/** Wrap a drawing in a box cut to its ink, plus a margin for what effects
 *  reach past it, so a picture with empty room in its box fills its slot. */
function crop(root: HTMLElement, margin = 24): HTMLElement {
  const origin = root.getBoundingClientRect();
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const e of root.querySelectorAll(INK)) {
    if (e.closest(HIDDEN)) continue;
    const r = e.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) continue;
    x0 = Math.min(x0, r.left);
    y0 = Math.min(y0, r.top);
    x1 = Math.max(x1, r.right);
    y1 = Math.max(y1, r.bottom);
  }
  if (!isFinite(x0)) throw new Error("the drawing has no ink");
  const box = document.createElement("div");
  box.className = "crop";
  box.style.width = `${x1 - x0 + 2 * margin}px`;
  box.style.height = `${y1 - y0 + 2 * margin}px`;
  root.style.marginLeft = `${origin.left - x0 + margin}px`;
  root.style.marginTop = `${origin.top - y0 + margin}px`;
  root.parentElement!.append(box);
  box.append(root);
  return box;
}

/** Put a drawing in a slot, scaled to fit and centered. */
function fit(drawing: HTMLElement, slot: HTMLElement, pad = 0) {
  drawing.style.zoom = "1";
  const box = drawing.getBoundingClientRect();
  const s = slot.getBoundingClientRect();
  const scale = Math.min(
    (s.width - 2 * pad) / box.width,
    (s.height - 2 * pad) / box.height
  );
  drawing.style.zoom = String(scale);
  slot.append(drawing);
  // A panel hugs its picture.
  if (slot.classList.contains("panel")) {
    slot.style.flex = "none";
    slot.style.alignSelf = "center";
    slot.style.margin = "auto";
    slot.style.width = `${box.width * scale + 2 * pad}px`;
    slot.style.height = `${box.height * scale + 2 * pad}px`;
  }
  return scale;
}

export type Kit = {
  format: typeof format;
  excerpt: typeof excerpt;
  codeBlock: typeof codeBlock;
  draw: typeof draw;
  fit: typeof fit;
  byId: typeof byId;
};

async function main() {
  const params = new URLSearchParams(location.search);
  const view = params.get("view") ?? "all";
  if (view === "list") {
    window.__ids = examples.map((e) => e.id);
    return;
  }
  await document.fonts.ready;
  const kit: Kit = { format, excerpt, codeBlock, draw, fit, byId };
  const app = document.getElementById("app")!;
  if (view === "card") await layouts.card(app, kit, params.get("id")!);
  else if (view === "poster") await layouts.poster(app, kit);
  else if (view === "collage") await layouts.collage(app, kit);
  else
    for (const ex of examples) {
      const wrap = document.createElement("div");
      app.append(wrap);
      await layouts.card(wrap, kit, ex.id);
    }
  document.querySelectorAll(".offstage").forEach((e) => e.remove());
  // Fail on any code block whose text does not fit it.
  for (const pre of document.querySelectorAll<HTMLElement>("pre.code"))
    if (
      pre.scrollWidth > pre.clientWidth + 1 ||
      pre.scrollHeight > pre.clientHeight + 1
    )
      throw new Error(
        `code overflows its block (${pre.scrollWidth}x${pre.scrollHeight} in ${pre.clientWidth}x${pre.clientHeight}): ${pre.textContent!.split("\n")[0]}`
      );
  await frames();
  await sleep(300);
  window.__done = true;
}

main().catch((e) => {
  console.error(e);
  window.__error = String(e?.stack ?? e);
});
