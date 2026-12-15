// The three arrangements: a card per example, the poster and the collage.
import type { Kit } from "./main";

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

/** A card's code cut into two columns of about equal height, at a line
 *  that starts a statement, an option or a method (indent 4 at most). A
 *  blank line at the cut is dropped. */
function columns(lines: string[]): [string[], string[]] {
  const indent = (l: string) => l.match(/^ */)![0].length;
  let best = 1;
  let bestCost = Infinity;
  for (let i = 1; i < lines.length; i++) {
    const l = lines[i];
    if (!l.trim() || indent(l) > 4 || /^\s*[\]})]/.test(l)) continue;
    const blankBefore = !lines[i - 1].trim();
    const cost =
      Math.max(i - (blankBefore ? 1 : 0), lines.length - i) +
      indent(l) / 4 -
      (blankBefore ? 1 : 0);
    if (cost < bestCost) [best, bestCost] = [i, cost];
  }
  const head = lines.slice(0, best);
  while (head.length && !head[head.length - 1].trim()) head.pop();
  return [head, lines.slice(best)];
}

type Plan = {
  kind: "side" | "stack" | "columns";
  width: number;
  scale: number;
  codeW: number;
  codeH: number;
};

async function card(app: HTMLElement, kit: Kit, id: string) {
  const page = el("section", "card");
  const source = kit.byId(id);
  page.append(el("h1", "", source.title));
  const body = el("div", "card-body");
  page.append(body);
  app.append(page);

  // Measure the picture once, then pick the arrangement and print width
  // that draw it largest with all of the code shown.
  const probe = await kit.draw(await kit.format(source));
  const box = probe.getBoundingClientRect();
  probe.parentElement!.remove();
  const { cw, lh, padX, padY } = codeMetrics("code");
  const col = codeMetrics("code col");
  const W = body.clientWidth;
  const H = body.clientHeight;
  const gap = 36;
  const pad = source.panel ? PANEL_PAD : 0;
  const scaleIn = (w: number, h: number) =>
    Math.min((w - 2 * pad) / box.width, (h - 2 * pad) / box.height);
  const size = (lines: string[], m = { cw, lh, padX, padY }) => ({
    w: Math.ceil(Math.max(...lines.map((l) => l.length)) * m.cw + m.padX + 4),
    h: Math.ceil(lines.length * m.lh + m.padY),
  });
  const plans: Plan[] = [];
  for (const width of [68, 64, 60, 54, 48, 42, 38]) {
    const { lines } = await kit.format(source, width);
    const one = size(lines);
    if (one.h <= H && one.w < W - 220)
      plans.push({
        kind: "side",
        width,
        scale: scaleIn(W - one.w - gap, H),
        codeW: one.w,
        codeH: one.h,
      });
    if (one.h <= H - 200)
      plans.push({
        kind: "stack",
        width,
        scale: scaleIn(W, H - one.h - gap),
        codeW: one.w,
        codeH: one.h,
      });
    const [first, second] = columns(lines);
    const a = size(first, col);
    const b = size(second, col);
    const colH = Math.max(a.h, b.h);
    if (a.w + b.w <= W && colH <= H - 200)
      plans.push({
        kind: "columns",
        width,
        // Two columns read worse than one: take them only for a clearly
        // larger picture.
        scale: scaleIn(W, H - colH - gap) * 0.97,
        codeW: W,
        codeH: colH,
      });
  }
  if (!plans.length) throw new Error(`${id}: the code does not fit`);
  const plan = plans.reduce((p, q) => (q.scale > p.scale ? q : p));

  const ex = await kit.format(source, plan.width);
  const drawing = await kit.draw(ex);
  body.classList.add(plan.kind === "side" ? "side" : "stack");
  const slot = el("div", `pic ${ex.panel ? `panel panel-${ex.panel}` : ""}`);
  let code: HTMLElement;
  if (plan.kind === "columns") {
    const [first, second] = columns(ex.lines);
    code = el("div", "code-columns");
    code.append(
      kit.codeBlock(first.join("\n"), "code col"),
      kit.codeBlock(second.join("\n"), "code col")
    );
  } else {
    code = kit.codeBlock(ex.formatted);
  }
  if (plan.kind === "side") {
    code.style.width = `${plan.codeW}px`;
    slot.style.width = `${W - plan.codeW - gap}px`;
  } else {
    slot.style.flex = "1";
  }
  body.append(slot, code);
  kit.fit(drawing, slot, pad);
}

/** The poster's rows: the examples in each and the share of the row each
 *  takes. */
const POSTER: { cols: string; ids: string[] }[] = [
  { cols: "1fr 1fr", ids: ["paper-cutout", "vintage-rose"] },
  { cols: "1fr 1.1fr", ids: ["blueprint", "neon"] },
  { cols: "1fr 1fr", ids: ["fish-pictogram", "zine"] },
];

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
  const todo: [HTMLElement, string, number][] = [];
  for (const row of POSTER) {
    const r = el("div", "poster-row");
    r.style.gridTemplateColumns = row.cols;
    rows.append(r);
    for (const id of row.ids) {
      const ex = await kit.format(kit.byId(id));
      const cell = el("div", "poster-cell");
      cell.append(el("h2", "", ex.title));
      const slot = el(
        "div",
        `pic ${ex.panel ? `panel panel-${ex.panel}` : ""}`
      );
      cell.append(slot, kit.codeBlock(kit.excerpt(ex), "code small"));
      r.append(cell);
      todo.push([slot, id, ex.panel ? 14 : 0]);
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
  const title = await kit.format(kit.byId("title"));
  kit.fit(await kit.draw(title), titleSlot);
  for (const [slot, id, pad] of todo)
    kit.fit(await kit.draw(await kit.format(kit.byId(id))), slot, pad);
}

/** The collage's pictures, each in a named grid area (see style.css). */
const COLLAGE = [
  "paper-cutout",
  "vintage-rose",
  "blueprint",
  "neon",
  "zine",
  "riso",
];

async function collage(app: HTMLElement, kit: Kit) {
  const page = el("section", "collage");
  app.append(page);
  const slots = COLLAGE.map((id) => {
    const ex = kit.byId(id);
    const tile = el(
      "div",
      `tile tile-${id} ${ex.panel ? `panel-${ex.panel}` : ""}`
    );
    const slot = el("div", "pic");
    tile.append(slot);
    page.append(tile);
    return slot;
  });
  for (const [i, id] of COLLAGE.entries())
    kit.fit(await kit.draw(await kit.format(kit.byId(id))), slots[i], 14);
}

export const layouts = { card, poster, collage };
