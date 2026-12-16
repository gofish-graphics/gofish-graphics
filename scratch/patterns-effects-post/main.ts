// The specimen sheet: one view per PNG. `?view=card&id=<id>`, `?view=poster`,
// `?view=collage`, `?view=cover`, `?view=cover-zoom`, `?view=poster-features`, `?view=list` (the ids, for render.mjs) and `?view=all`
// (every card, for looking at in a browser). The page sets `window.__done`
// when it has drawn, or `window.__error` when something failed.
import * as gf from "../../packages/gofish-graphics/src/lib";
import * as prettier from "prettier/standalone";
import babel from "prettier/plugins/babel";
import estree from "prettier/plugins/estree";
import { examples, type Example, type Loupe } from "./examples";
import { dressLens, type LensStyle } from "./lens";
import { data } from "./data";
import { layouts, POSTER_CODE_VARIANTS, POSTER_PAIR_VIEWS } from "./layouts";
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

/** `vars` are extra names the code can use besides the datasets, such as
 *  the `size` the poster picks for a picture. */
export type Formatted = Example & {
  formatted: string;
  lines: string[];
  vars?: Record<string, unknown>;
};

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
  const scope: Record<string, unknown> = { ...data, ...ex.vars };
  const names = Object.keys(scope);
  const run = new Function("gf", "root", ...names, ex.formatted);
  run(gf, root, ...names.map((n) => scope[n]));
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

type Box = { w: number; h: number };
type Opts = { pad?: number; loupe?: Loupe; d?: number; lens?: LensStyle };

/** Where the picture (with its panel's padding) and the loupe sit at a
 *  scale, relative to the top left of the area they cover together. */
function arrange(box: Box, s: number, { pad = 0, loupe, d = 320, lens }: Opts) {
  const pw = box.w * s + 2 * pad;
  const ph = box.h * s + 2 * pad;
  let [x0, y0, x1, y1] = [0, 0, pw, ph];
  let center: [number, number] | undefined;
  if (loupe) {
    // Inside 0 to 1, a fraction of the picture's box; past either end,
    // just outside that edge of the picture.
    const place = (f: number, len: number, outer: number) =>
      f > 1 ? outer + 16 + d / 2 : f < 0 ? -16 - d / 2 : pad + f * len * s;
    center = [place(loupe.at[0], box.w, pw), place(loupe.at[1], box.h, ph)];
    // A dressed lens has a rim past d/2.
    const r = d / 2 + (lens ? 7 : 2);
    x0 = Math.min(x0, center[0] - r);
    y0 = Math.min(y0, center[1] - r);
    x1 = Math.max(x1, center[0] + r);
    y1 = Math.max(y1, center[1] + r);
  }
  return { w: x1 - x0, h: y1 - y0, picX: -x0, picY: -y0, center, pw, ph };
}

/** The largest scale at which the picture and its loupe fit in w by h. */
function scaleFor(box: Box, w: number, h: number, opts: Opts = {}) {
  let [lo, hi] = [0, 20];
  for (let i = 0; i < 40; i++) {
    const m = (lo + hi) / 2;
    const a = arrange(box, m, opts);
    if (a.w <= w && a.h <= h) lo = m;
    else hi = m;
  }
  return lo;
}

/** Draw an example into a slot, scaled to fit and centered, on its panel
 *  if it has one, with its loupe if `opts.loupe` is given: a circle that
 *  shows a second drawing of the same code magnified, a ring on the
 *  picture around the part it shows, and a line between the two. */
async function show(ex: Formatted, slot: HTMLElement, opts: Opts = {}) {
  const { pad = 0, loupe, d = 320, lens: lensStyle } = opts;
  const drawing = await draw(ex);
  const r0 = drawing.getBoundingClientRect();
  const box = { w: r0.width, h: r0.height };
  const s0 = slot.getBoundingClientRect();
  const s = scaleFor(box, s0.width, s0.height, opts);
  const a = arrange(box, s, opts);

  const stage = document.createElement("div");
  stage.className = "stage";
  stage.style.width = `${a.w}px`;
  stage.style.height = `${a.h}px`;
  const pic = document.createElement("div");
  pic.className = `stage-pic ${ex.panel ? `panel panel-${ex.panel}` : ""}`;
  Object.assign(pic.style, {
    left: `${a.picX}px`,
    top: `${a.picY}px`,
    width: `${a.pw}px`,
    height: `${a.ph}px`,
    padding: `${pad}px`,
  });
  drawing.style.zoom = String(s);
  pic.append(drawing);
  stage.append(pic);
  slot.append(stage);

  if (loupe && a.center) {
    const z = s * loupe.zoom;
    const fx = a.picX + pad + loupe.x * box.w * s;
    const fy = a.picY + pad + loupe.y * box.h * s;
    const cx = a.picX + a.center[0];
    const cy = a.picY + a.center[1];
    const ring = d / 2 / loupe.zoom;

    const NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("class", "loupe-marks");
    svg.setAttribute("width", String(a.w));
    svg.setAttribute("height", String(a.h));
    const dist = Math.hypot(cx - fx, cy - fy);
    const [ux, uy] = [(cx - fx) / dist, (cy - fy) / dist];
    const line = document.createElementNS(NS, "line");
    line.setAttribute("x1", String(fx + ux * ring));
    line.setAttribute("y1", String(fy + uy * ring));
    const setEnd = (reach: number) => {
      line.setAttribute("x2", String(cx - ux * (d / 2 + reach)));
      line.setAttribute("y2", String(cy - uy * (d / 2 + reach)));
    };
    setEnd(0);
    const mark = document.createElementNS(NS, "circle");
    mark.setAttribute("cx", String(fx));
    mark.setAttribute("cy", String(fy));
    mark.setAttribute("r", String(ring));
    svg.append(line, mark);
    stage.append(svg);

    const lens = document.createElement("div");
    lens.className = `loupe ${ex.panel ? `panel-${ex.panel}` : ""}`;
    Object.assign(lens.style, {
      left: `${cx - d / 2}px`,
      top: `${cy - d / 2}px`,
      width: `${d}px`,
      height: `${d}px`,
    });
    // A second drawing of the same code, so its patterns and filters are
    // its own and it is drawn at the magnified size, not upscaled.
    const detail = await draw(ex);
    detail.style.zoom = String(z);
    const hold = document.createElement("div");
    hold.className = "loupe-hold";
    hold.style.left = `${d / 2 - loupe.x * box.w * z}px`;
    hold.style.top = `${d / 2 - loupe.y * box.h * z}px`;
    hold.append(detail);
    lens.append(hold);
    stage.append(lens);
    if (lensStyle) setEnd(dressLens(lensStyle, lens, hold, stage, cx, cy, d));
  }
  return s;
}

export type Kit = {
  format: typeof format;
  excerpt: typeof excerpt;
  codeBlock: typeof codeBlock;
  draw: typeof draw;
  show: typeof show;
  scaleFor: typeof scaleFor;
  byId: typeof byId;
};

async function main() {
  const params = new URLSearchParams(location.search);
  const view = params.get("view") ?? "all";
  if (view === "list") {
    window.__ids = examples.filter((e) => !e.cardless).map((e) => e.id);
    return;
  }
  await document.fonts.ready;
  const kit: Kit = { format, excerpt, codeBlock, draw, show, scaleFor, byId };
  const app = document.getElementById("app")!;
  if (view === "card") await layouts.card(app, kit, params.get("id")!);
  else if (view === "poster") await layouts.poster(app, kit);
  else if (view === "collage") await layouts.collage(app, kit);
  else if (view === "cover") await layouts.cover(app, kit);
  else if (view === "cover-zoom") await layouts.coverZoom(app, kit);
  else if (view === "cover-final") await layouts.coverZoom(app, kit, "glass");
  else if (view.startsWith("cover-zoom-"))
    await layouts.coverZoom(app, kit, view.slice(11) as LensStyle);
  else if (view === "poster-features") await layouts.posterFeatures(app, kit);
  // Runs the code in ?code= into the page, to reproduce a library warning.
  else if (view === "repro")
    new Function("gf", "root", params.get("code")!)(gf, app);
  else if (POSTER_PAIR_VIEWS.includes(view))
    await layouts.posterPair(app, kit, view);
  else if (view in POSTER_CODE_VARIANTS)
    await layouts.posterCode(app, kit, POSTER_CODE_VARIANTS[view]);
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
