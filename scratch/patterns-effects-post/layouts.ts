// The three arrangements: a card per example, the poster and the collage.
import type { Formatted, Kit } from "./main";
import type { Loupe } from "./examples";
import type { LensStyle } from "./lens";

const el = (tag: string, className = "", text?: string) => {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
};

/** The width of one character and the height of one line of code, for a
 *  code block of this class. */
function codeMetrics(className: string) {
  const pre = el("pre", className);
  const code = el("code", "", "0".repeat(100));
  pre.style.position = "absolute";
  pre.style.visibility = "hidden";
  pre.append(code);
  document.body.append(pre);
  const style = getComputedStyle(pre);
  const span = el("span", "", "0".repeat(100));
  code.replaceChildren(span);
  const cw = span.getBoundingClientRect().width / 100;
  const lh = parseFloat(style.lineHeight);
  const padX = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
  const padY = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);
  pre.remove();
  return { cw, lh, padX, padY };
}

const PANEL_PAD = 28;

/** A card's code cut into `n` columns of about equal height, at lines
 *  that start a statement, an option or a method (indent 4 at most). A
 *  blank line at a cut is dropped. */
function columns(lines: string[], n: number): string[][] {
  const indent = (l: string) => l.match(/^ */)![0].length;
  const ok = (i: number) =>
    lines[i].trim() && indent(lines[i]) <= 4 && !/^\s*[\]})]/.test(lines[i]);
  const cuts = lines.map((_, i) => i).filter((i) => i > 0 && ok(i));
  const height = (a: number, b: number) => {
    let e = b;
    while (e > a && !lines[e - 1].trim()) e--;
    return e - a;
  };
  let best: number[] = [];
  let bestCost = Infinity;
  const tryCuts = (picked: number[]) => {
    const bounds = [0, ...picked, lines.length];
    let cost = 0;
    for (let k = 0; k < bounds.length - 1; k++)
      cost = Math.max(cost, height(bounds[k], bounds[k + 1]));
    cost += picked.reduce((c, i) => c + indent(lines[i]) / 4, 0);
    if (cost < bestCost) [best, bestCost] = [picked, cost];
  };
  if (n === 2) for (const i of cuts) tryCuts([i]);
  else
    for (const i of cuts) for (const j of cuts) if (j > i + 2) tryCuts([i, j]);
  const bounds = [0, ...best, lines.length];
  return bounds.slice(0, -1).map((b, k) => {
    const col = lines.slice(b, bounds[k + 1]);
    while (col.length && !col[col.length - 1].trim()) col.pop();
    return col;
  });
}

type Plan = {
  kind: "side" | "stack" | "columns";
  width: number;
  cols: number;
  tight?: boolean;
  scale: number;
  codeW: number;
};

const LOUPE = 330;

async function card(app: HTMLElement, kit: Kit, id: string) {
  const page = el("section", "card");
  const source = kit.byId(id);
  page.append(el("h1", "", source.title));
  const body = el("div", "card-body");
  page.append(body);
  app.append(page);

  // Measure the picture once, then pick the arrangement and print width
  // that draw it (with its loupe) largest with all of the code shown.
  const probe = await kit.draw(await kit.format(source));
  const r = probe.getBoundingClientRect();
  const box = { w: r.width, h: r.height };
  probe.parentElement!.remove();
  const one = codeMetrics("code");
  const col = codeMetrics("code col");
  const tight = codeMetrics("code col tight");
  const oneTight = codeMetrics("code tight");
  const W = body.clientWidth;
  const H = body.clientHeight;
  const gap = 36;
  const opts = {
    pad: source.panel ? PANEL_PAD : 0,
    loupe: source.loupe,
    d: LOUPE,
    lens: "glass" as const,
  };
  // The loupe is no wider than the room it has.
  const dIn = (w: number) => Math.min(LOUPE, w - 14);
  const scaleIn = (w: number, h: number) =>
    kit.scaleFor(box, w, h, { ...opts, d: dIn(w) });
  const size = (lines: string[], m = one) => ({
    w: Math.ceil(Math.max(...lines.map((l) => l.length)) * m.cw + m.padX + 4),
    h: Math.ceil(lines.length * m.lh + m.padY),
  });
  const plans: Plan[] = [];
  for (const width of [68, 64, 60, 54, 48, 42, 38, 34]) {
    const { lines } = await kit.format(source, width);
    const c = size(lines);
    for (const t of [false, true]) {
      const cs = t ? size(lines, oneTight) : c;
      if (cs.h <= H && cs.w < W - 220)
        plans.push({
          kind: "side",
          width,
          cols: 1,
          tight: t,
          scale: scaleIn(W - cs.w - gap, H) * (t ? 0.95 : 1),
          codeW: cs.w,
        });
    }
    if (c.h <= H - 200)
      plans.push({
        kind: "stack",
        width,
        cols: 1,
        scale: scaleIn(W, H - c.h - gap),
        codeW: c.w,
      });
    for (const n of [2, 3])
      for (const t of [false, true]) {
        const parts = columns(lines, n).map((p) => size(p, t ? tight : col));
        const w = parts.reduce((s, p) => s + p.w, 0);
        const h = Math.max(...parts.map((p) => p.h));
        if (w <= W && h <= H - 200)
          plans.push({
            kind: "columns",
            width,
            cols: n,
            tight: t,
            // More columns and smaller type read worse: take them only
            // for a clearly larger picture.
            scale:
              scaleIn(W, H - h - gap) *
              (n === 2 ? 0.97 : 0.93) *
              (t ? 0.95 : 1),
            codeW: W,
          });
      }
  }
  if (!plans.length) throw new Error(`${id}: the code does not fit`);
  const plan = plans.reduce((p, q) => (q.scale > p.scale ? q : p));

  const ex = await kit.format(source, plan.width);
  body.classList.add(plan.kind === "side" ? "side" : "stack");
  const slot = el("div", "pic");
  let code: HTMLElement;
  if (plan.kind === "columns") {
    code = el("div", "code-columns");
    for (const part of columns(ex.lines, plan.cols))
      code.append(
        kit.codeBlock(part.join("\n"), `code col ${plan.tight ? "tight" : ""}`)
      );
  } else {
    code = kit.codeBlock(ex.formatted, `code ${plan.tight ? "tight" : ""}`);
  }
  if (plan.kind === "side") {
    code.style.width = `${plan.codeW}px`;
    slot.style.width = `${W - plan.codeW - gap}px`;
  } else {
    slot.style.flex = "1";
  }
  body.append(slot, code);
  await kit.show(ex, slot, { ...opts, d: dIn(slot.clientWidth) });
}

/** The poster's rows: the examples in each and the share of the row each
 *  takes. */
const POSTER: { cols: string; ids: string[] }[] = [
  { cols: "1fr 1fr", ids: ["paper-cutout", "vintage-rose"] },
  { cols: "1fr 1.1fr", ids: ["blueprint", "neon"] },
  { cols: "1fr 1fr", ids: ["actual-projected", "zine"] },
];

/** Poster tiles that get a small loupe. */
const POSTER_LOUPES = new Set(["vintage-rose"]);

async function poster(app: HTMLElement, kit: Kit) {
  const page = el("section", "poster");
  app.append(page);

  const head = el("header", "poster-head");
  const titleSlot = el("div", "pic poster-title");
  head.append(titleSlot);
  head.append(
    el(
      "p",
      "deck",
      "New in GoFish: pattern fills for any mark, and effects for any mark or whole visualization."
    )
  );
  page.append(head);

  const rows = el("div", "poster-rows");
  page.append(rows);
  const todo: [HTMLElement, string][] = [];
  for (const row of POSTER) {
    const r = el("div", "poster-row");
    r.style.gridTemplateColumns = row.cols;
    rows.append(r);
    for (const id of row.ids) {
      const ex = await kit.format(kit.byId(id));
      const cell = el("div", "poster-cell");
      cell.append(el("h2", "", ex.title));
      const slot = el("div", "pic");
      cell.append(slot, kit.codeBlock(kit.excerpt(ex), "code small"));
      r.append(cell);
      todo.push([slot, id]);
    }
  }
  const foot = el("footer", "poster-foot");
  foot.append(
    el("code", "", "npm install gofish-graphics"),
    el("code", "", "pip install gofish-graphics"),
    el("span", "url", "gofish.graphics")
  );
  page.append(foot);

  // Draw once the layout has settled, so each slot has its final size.
  await kit.show(await kit.format(kit.byId("title")), titleSlot);
  for (const [slot, id] of todo) {
    const ex = await kit.format(kit.byId(id));
    await kit.show(ex, slot, {
      pad: ex.panel ? 14 : 0,
      loupe: POSTER_LOUPES.has(id) ? ex.loupe : undefined,
      d: 150,
      lens: "glass",
    });
  }
}

/** Pictures only, each in a named grid area of `className` (see
 *  style.css). */
async function tiles(page: HTMLElement, kit: Kit, ids: string[]) {
  const slots = ids.map((id, i) => {
    const ex = kit.byId(id);
    const tile = el("div", `tile ${ex.panel ? `panel-${ex.panel}` : ""}`);
    tile.style.gridArea = "abcdefgh"[i];
    const slot = el("div", "pic");
    tile.append(slot);
    page.append(tile);
    return slot;
  });
  for (const [i, id] of ids.entries())
    await kit.show(await kit.format(kit.byId(id)), slots[i], { pad: 14 });
}

async function collage(app: HTMLElement, kit: Kit) {
  const page = el("section", "collage");
  app.append(page);
  await tiles(page, kit, [
    "paper-cutout",
    "vintage-rose",
    "blueprint",
    "neon",
    "zine",
    "actual-projected",
  ]);
}

/** The post's first image: the title art over a few pictures. */
async function cover(app: HTMLElement, kit: Kit) {
  const page = el("section", "cover");
  app.append(page);
  const titleSlot = el("div", "pic cover-title");
  page.append(titleSlot);
  const grid = el("div", "cover-grid");
  page.append(grid);
  await kit.show(await kit.format(kit.byId("title")), titleSlot);
  await tiles(grid, kit, [
    "neon",
    "riso",
    "paper-cutout",
    "actual-projected",
    "blueprint",
  ]);
}

/** The poster where each example shows one feature, named by its
 *  heading. `area` is its place in the grid (see style.css), `excerpt` the
 *  markers that pick its snippet, `loupe` and `d` its loupe if it has one. */
const FEATURES: {
  area: string;
  heading: string;
  id: string;
  excerpt: string[];
  loupe?: Loupe;
  d?: number;
}[] = [
  {
    area: "a",
    heading: "A pattern as a fill",
    id: "actual-projected",
    excerpt: ["actual:", "projected:", "color:", "gap:", "width:", "}),"],
  },
  {
    area: "s",
    heading: "A pattern made of marks",
    id: "strata",
    excerpt: [
      "const bar",
      "gf.rect({ x, y",
      "const bricks",
      "bar(0, 0, 16",
      "bar(0, 0, 0.8",
      "bar(0, 5",
      "bar(8, 5",
      "]);",
      "limestone:",
    ],
    loupe: { x: 0.25, y: 0.68, zoom: 3.5, at: [2, 0.5] },
    d: 230,
  },
  {
    area: "r",
    heading: "Effects on a mark, applied in order",
    id: "vintage-rose",
    excerpt: ["effect: [", "gf.Effect.roughen()", "gf.Effect.grain(", "],"],
    loupe: { x: 0.31, y: 0.45, zoom: 4, at: [1.2, 0.62] },
    d: 150,
  },
  {
    area: "z",
    heading: "An effect on the whole visualization",
    id: "zine",
    excerpt: [
      "gf.chart(jobs, {",
      "w: 560,",
      "effect: [",
      "gf.Effect.roughen(",
      "gf.Effect.threshold(",
      "],",
      "})",
    ],
  },
  {
    area: "p",
    heading: "Patterns and effects together",
    id: "riso",
    excerpt: [
      "gf.Pattern.dots({ color: blue",
      "effect: [",
      "gf.Effect.roughen(",
      "gf.Effect.grain(",
      "],",
    ],
  },
];

/** The poster's frame: the title art and the intro line on top, the
 *  install lines at the foot, and `body` between them. */
function posterFrame(
  app: HTMLElement,
  body: HTMLElement,
  className = "",
  deck = "New in GoFish: pattern fills for any mark, and effects for any mark or whole visualization."
) {
  const page = el("section", `poster ${className}`);
  app.append(page);
  const head = el("header", "poster-head");
  const titleSlot = el("div", "pic poster-title");
  head.append(titleSlot, el("p", "deck", deck));
  page.append(head, body);
  const foot = el("footer", "poster-foot");
  foot.append(
    el("code", "", "npm install gofish-graphics"),
    el("code", "", "pip install gofish-graphics"),
    el("span", "url", "gofish.graphics")
  );
  page.append(foot);
  return titleSlot;
}

async function posterFeatures(app: HTMLElement, kit: Kit) {
  const grid = el("div", "features");
  const titleSlot = posterFrame(app, grid);
  const todo: [HTMLElement, (typeof FEATURES)[number]][] = [];
  for (const f of FEATURES) {
    const ex = await kit.format(kit.byId(f.id));
    const cell = el("div", "poster-cell");
    cell.style.gridArea = f.area;
    cell.append(el("h2", "", f.heading));
    const slot = el("div", "pic");
    cell.append(
      slot,
      kit.codeBlock(kit.excerpt({ ...ex, excerpt: f.excerpt }), "code small")
    );
    grid.append(cell);
    todo.push([slot, f]);
  }
  await kit.show(await kit.format(kit.byId("title")), titleSlot);
  for (const [slot, f] of todo) {
    const ex = await kit.format(kit.byId(f.id));
    await kit.show(ex, slot, {
      pad: ex.panel ? 14 : 0,
      loupe: f.loupe,
      d: f.d,
      lens: "glass",
    });
  }
}

/** The cover with magnified details: each picture with a large loupe,
 *  placed for this page rather than as on its card. */
const COVER_ZOOM: { id: string; loupe: Loupe; d: number }[] = [
  {
    id: "riso",
    loupe: { x: 0.2, y: 0.55, zoom: 3.5, at: [1.0, 0.92] },
    d: 250,
  },
  {
    id: "neon",
    loupe: { x: 0.88, y: 0.37, zoom: 3, at: [0.32, 0.14] },
    d: 200,
  },
  {
    id: "vintage-rose",
    loupe: { x: 0.31, y: 0.45, zoom: 4, at: [0.85, 0.75] },
    d: 250,
  },
  {
    id: "blueprint",
    loupe: { x: 0.39, y: 0.71, zoom: 4, at: [1.02, 0.8] },
    d: 250,
  },
];

/** The lens variants draw a thicker rim, so their loupes sit a little
 *  higher, clear of the bottom of their tiles. */
const LENS_AT: Record<string, [number, number]> = {
  riso: [1.0, 0.86],
  "vintage-rose": [0.85, 0.71],
  blueprint: [1.02, 0.76],
};

async function coverZoom(app: HTMLElement, kit: Kit, lens?: LensStyle) {
  const page = el("section", "cover");
  app.append(page);
  const titleSlot = el("div", "pic cover-title");
  page.append(titleSlot);
  const grid = el("div", "cover-zoom-grid");
  page.append(grid);
  const slots = COVER_ZOOM.map(({ id }) => {
    const ex = kit.byId(id);
    const tile = el("div", `tile ${ex.panel ? `panel-${ex.panel}` : ""}`);
    const slot = el("div", "pic");
    tile.append(slot);
    grid.append(tile);
    return slot;
  });
  await kit.show(await kit.format(kit.byId("title")), titleSlot);
  for (const [i, t] of COVER_ZOOM.entries())
    await kit.show(await kit.format(kit.byId(t.id)), slots[i], {
      pad: 14,
      loupe:
        lens && LENS_AT[t.id] ? { ...t.loupe, at: LENS_AT[t.id] } : t.loupe,
      d: t.d,
      lens,
    });
}

/** The poster where every example shows its complete code: two columns,
 *  read down the left one and then the right. */
/** The two columns, read down the left one and then the right, paired
 *  so the columns' code is about as long. The "og" variant uses the
 *  Paper Cutout Streamgraph for the mark effect. */
const POSTER_CODE: string[][] = [
  ["pc-fill", "pc-zine"],
  ["pc-shadow", "pc-custom"],
];
const POSTER_CODE_PAPER: string[][] = [
  ["pc-fill", "pc-zine"],
  ["pc-shadow-paper", "pc-custom"],
];
/** How much of its column's picture height each picture gets, where not
 *  an equal share: the legendless streamgraph reads well short and wide. */
const PICTURE_SHARE: Record<string, number> = { "pc-shadow-paper": 0.7 };

const POSTER_CODE_OG: string[][] = [
  ["pc-fill", "pc-shadow-og"],
  ["pc-zine", "pc-custom"],
];
const POSTER_CODE_WIDTH = 54;

async function posterCode(
  app: HTMLElement,
  kit: Kit,
  columns: string[][] = POSTER_CODE
) {
  const body = el("div", "pcode");
  const titleSlot = posterFrame(app, body, "poster-code");
  const todo: [HTMLElement, string][] = [];
  for (const ids of columns) {
    const col = el("div", "pcode-col");
    col.style.gridTemplateRows = ids
      .map((id) => `auto minmax(0, ${PICTURE_SHARE[id] ?? 1}fr) auto`)
      .join(" ");
    body.append(col);
    for (const id of ids) {
      const ex = await kit.format(kit.byId(id), POSTER_CODE_WIDTH);
      const cell = el("div", "poster-cell");
      cell.append(el("h2", "", ex.title));
      const slot = el("div", "pic");
      cell.append(slot, kit.codeBlock(ex.formatted, "code small"));
      col.append(cell);
      todo.push([slot, id]);
    }
  }
  await kit.show(await kit.format(kit.byId("title")), titleSlot);
  for (const [slot, id] of todo) {
    // Draw each picture for its own box. The axes and legend sit outside
    // the size given, so draw a few times, each time growing or shrinking
    // the size in proportion to how far the drawing missed the box.
    const ex = await kit.format(kit.byId(id), POSTER_CODE_WIDTH);
    const [W, H] = [slot.clientWidth, slot.clientHeight];
    let size = { w: Math.round(W * 0.7), h: Math.round(H * 0.7) };
    for (let i = 0; i < 4; i++) {
      const probe = await kit.draw({ ...ex, vars: { size } });
      const r = probe.getBoundingClientRect();
      size = {
        w: Math.round(size.w * Math.min(1.5, W / r.width)),
        h: Math.round(size.h * Math.min(1.5, H / r.height)),
      };
    }
    await kit.show({ ...ex, vars: { size } }, slot);
  }
}

/** Draw `ex` (whose code ends in `.render(root, size)`) at the size whose
 *  drawing, axes and legend included, fills W by H. Those sit outside the
 *  size given, so draw a few times, each time scaling the size by how far
 *  the drawing missed the box. */
async function fit(kit: Kit, ex: Formatted, W: number, H: number) {
  let size = { w: Math.round(W * 0.7), h: Math.round(H * 0.7) };
  for (let i = 0; i < 5; i++) {
    const probe = await kit.draw({ ...ex, vars: { size } });
    const r = probe.getBoundingClientRect();
    probe.parentElement!.remove();
    size = {
      w: Math.round(size.w * Math.min(1.5, W / r.width)),
      h: Math.round(size.h * Math.min(1.5, H / r.height)),
    };
  }
  return { ...ex, vars: { size } };
}

/** The two pages that split poster-code.png: two examples each, stacked,
 *  with full-width code and a loupe beside each picture. */
const POSTER_PAIR: Record<
  string,
  {
    deck: string;
    /** Each picture is as tall as the page allows and `aspect` times as
     *  wide, plus `legend` px for a legend beside the plot. */
    examples: { id: string; aspect: number; legend: number; loupe: Loupe }[];
  }
> = {
  "poster-patterns": {
    deck: "A pattern is a paint: fill and stroke take one beside a color, and a palette may hold one.",
    examples: [
      {
        id: "pc-fill",
        aspect: 1.8,
        legend: 90,
        loupe: { x: 0.565, y: 0.3, zoom: 3, at: [2, 0.5] },
      },
      {
        id: "pc-custom",
        aspect: 1.8,
        legend: 80,
        loupe: { x: 0.24, y: 0.52, zoom: 3.5, at: [2, 0.5] },
      },
    ],
  },
  "poster-effects": {
    deck: "The effect option of a mark, or of a whole visualization, takes an effect or a list of them.",
    examples: [
      {
        id: "pp-paper",
        aspect: 1.25,
        legend: 180,
        loupe: { x: 0.47, y: 0.68, zoom: 3, at: [2, 0.5] },
      },
      {
        id: "pc-zine",
        aspect: 1.9,
        legend: 0,
        loupe: { x: 0.12, y: 0.72, zoom: 3, at: [2, 0.5] },
      },
    ],
  },
};
const PAIR_LOUPE = 330;

async function posterPair(app: HTMLElement, kit: Kit, view: string) {
  const { deck, examples } = POSTER_PAIR[view];
  const body = el("div", "pair");
  const titleSlot = posterFrame(app, body, "poster-pair", deck);
  const m = codeMetrics("code pair");
  const width = Math.floor((body.clientWidth - m.padX - 4) / m.cw);
  const todo: [HTMLElement, Formatted, (H: number) => number, Loupe][] = [];
  const H0 = (aspect: number, legend: number) => (H: number) =>
    H * aspect + legend;
  for (const { id, aspect, legend, loupe } of examples) {
    const ex = await kit.format(kit.byId(id), width);
    const slot = el("div", "pic");
    body.append(
      el("h2", "", ex.title),
      slot,
      kit.codeBlock(ex.formatted, "code pair")
    );
    todo.push([slot, ex, H0(aspect, legend), loupe]);
  }
  await kit.show(
    await kit.format(kit.byId(view.replace("poster-", "title-"))),
    titleSlot
  );
  for (const [slot, ex, widthFor, loupe] of todo) {
    const d = Math.min(PAIR_LOUPE, slot.clientHeight - 16);
    // The loupe sits just right of the picture: 16 px gap, its rim 7 px.
    const H = slot.clientHeight - 8;
    const W = Math.min(slot.clientWidth - (d + 16 + 7) - 24, widthFor(H));
    await kit.show(await fit(kit, ex, W, H), slot, {
      loupe,
      d,
      lens: "glass",
    });
  }
}

export const POSTER_PAIR_VIEWS = Object.keys(POSTER_PAIR);

export const POSTER_CODE_VARIANTS: Record<string, string[][]> = {
  "poster-code": POSTER_CODE,
  "poster-code-og": POSTER_CODE_OG,
  "poster-code-paper": POSTER_CODE_PAPER,
};

export const layouts = {
  card,
  poster,
  posterFeatures,
  posterCode,
  collage,
  cover,
  coverZoom,
  posterPair,
};
