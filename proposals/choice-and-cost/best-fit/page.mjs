// Writes the first two tabs of ../index.html, between the "bf" comments: `node page.mjs`. Code is formatted by prettier and black.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import * as prettier from "prettier";
import { figures, svg } from "./figures.mjs";
const esc = (s) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const lines = (s, lang) =>
  `<pre class="code"><code data-lang="${lang}">${s
    .trimEnd()
    .split("\n")
    .map((l) => `<span class="ln">${esc(l)}</span>`)
    .join("")}</code></pre>`;
const js = async (s) =>
  lines(
    await prettier.format(s, {
      parser: "babel",
      trailingComma: "es5",
      printWidth: 78,
    }),
    "javascript"
  );
const py = (s) =>
  `<details class="py"><summary>Python</summary>${lines(execFileSync("uvx", ["-q", "black", "-q", "-l", "78", "-"], { input: s }).toString(), "python")}</details>`;
const c = (s) =>
  s
    .replace(/`([^`]+)`/g, (_, x) => `<code>${esc(x)}</code>`)
    .replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>");
const p = (...s) => s.map((x) => `<p>${c(x)}</p>`).join("");
const ul = (...s) => `<ul>${s.map((x) => `<li>${c(x)}</li>`).join("")}</ul>`;
const table = (head, ...rows) =>
  `<div class="tw"><table><thead><tr>${head.map((h) => `<th>${c(h)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((d) => `<td>${c(d)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
const ex = async (id, title, fig, before, code, python, after) =>
  `<article class="ex" id="bf-${id}"><header><h3>${title}</h3></header><div class="caption">${p(...before)}</div><div class="plate bf">${typeof fig === "string" ? figures[fig].map((f) => svg(f, title)).join("") : fig.map(([label, src, w]) => `<figure class="bf-p"><figcaption>${label}</figcaption><img src="${src}" width="${w}" alt="${title}, ${label}"></figure>`).join("")}</div>${await js(code)}${py(python)}${after.length ? `<div class="note">${ul(...after)}</div>` : ""}</article>`;

const syntax = `
<section class="prose-w">
<h2>The syntax</h2>
${p(
  "`bestFit` takes a list of alternatives and picks the best one for the space there is. A row can also wrap, which is a choice between a gap and a new row at every place. Both are proposals, and none of this is built in GoFish. The pictures are drawn by a prototype of the layout solver, in plain JavaScript, unless an example says otherwise."
)}
</section>
<div class="syntax">${await js(`label: bestFit([{ wrap: true }, { angle: -45 }, { angle: -90 }]);
// each bar decides for itself
placement: bestFit(["inset-left", "outset-right"], { by: "species" });
// words on as many rows as they need
spread({ dir: "x", spacing: 6, wrap: true }, words);`)}</div>
<section class="prose-w">
<h3 id="additions">What is new</h3>
</section>
${table(
  ["New", "Where it goes", "What it says"],
  [
    "`bestFit([a, b, c], { by })`",
    "anywhere `firstFit` goes",
    "Pick the alternative with the least cost. `by` picks once for each group.",
  ],
  [
    "`bestFit(values, make)`",
    "the same places, and `firstFit` too",
    "Try `make` on each value, short for `bestFit(values.map(make))`. `Array.from(values, make)` in JavaScript reads the same way.",
  ],
  [
    "`wrap: true` or `{ w }`",
    "`spread`, `text`, an axis `label`",
    "Start a new row where that is best. `w` is the most a row may take.",
  ],
  [
    "`atLeast(6)`",
    "a gap: `spacing`, `Spacing.contour`",
    "A loose gap: 6 or more. `slack` on `spread` says where leftover room goes.",
  ],
  [
    "`cost`",
    "`chart` and `layer`",
    "What is best. A list of terms, and you can write your own.",
  ]
)}
<section class="prose-w">
<h3 id="best">What is best is a cost</h3>
${p("`bestFit` and `wrap` have no rule of their own. They pick the layout with the least cost, and the `chart` or `layer` around them says what the cost is. A cost is a list of terms. A later term only matters when the earlier ones tie.")}
</section>
<div class="syntax">${await js(`chart(fish, { cost: [Cost.overflow(), Cost.largest(), Cost.rows()] });`)}</div>
<section class="prose-w">
${p("Here is one chart, 460 px wide, with its last two terms in either order. With the scale first, the names wrap to give the bars more width. With rows first, the names stay on one row and slant.")}
</section>
<div class="plate bf">${figures.costs.map((f) => svg(f, "One chart under two costs")).join("")}</div>
${table(
  ["Term", "What it charges"],
  ["`Cost.overflow()`", "how far the layout runs past its room"],
  [
    "`Cost.largest()`",
    "less for a larger scale: longer bars, a larger `fr`, a larger cell",
  ],
  ["`Cost.rows()`", "1 for each new row"],
  [
    "`Cost.badness({ ideal })`",
    "Knuth and Plass's charge for tight and loose rows",
  ],
  [
    "`Cost.depth()`",
    "16 for a row one level deeper, 256 for two, as in the railroad paper",
  ],
  ["`Cost.height()`", "the height of the layout"]
)}
<section class="prose-w">
${p("A term is a plain object that charges for a row when it ends, or for a box when it is done. `rows` and `height` are written this way, and yours can be too:")}
</section>
<div class="syntax">${await js(`const rows = { row: ({ last }) => (last ? 0 : 1) };
const height = { box: ({ root, height }) => (root ? height : 0) };`)}</div>
<section class="prose-w">
${ul(
  "**The default is a value too.** A chart that states no cost gets the list in the first example. You could write it out and get the same picture.",
  "**A tie goes to the earlier alternative.** Something has to break a tie, and the order is there.",
  "**`firstFit` is the shortest cost.** Under `[Cost.overflow()]`, one `bestFit` picks the first alternative that fits.",
  "**Not every cost is fast.** The solver drops a layout early when a term promises that a longer row never costs less. A term that promises nothing is still exact, but slower."
)}
<h3 id="rules">Three rules</h3>
${ul(
  "**Each call is one decision.** Written straight into the spec, `bestFit` is called once, so every bar gets the same answer. `by` makes calls with the same key share an answer. Inside a function of the row it is called for each bar, so each bar decides for itself. When a value is needed in several places, put the choice around the whole layout, e.g., `bestFit([180, 110, 70], (width) => tree(root, width))`.",
  "**A spread is always one block.** `wrap` only breaks between the children of the spread that states it. An inner spread can state its own `wrap`, and the solver picks both sets of breaks together. What follows the inner spread goes to the right of its whole block, not after its last word. For that, put the words straight into the outer row.",
  "**A cost goes at the root of a solve, on a `chart` or `layer`.** All the choices inside it are made together with that cost. Outside, only the resulting box is seen. A `chart` or `layer` that states no cost is part of the solve around it, and with no cost anywhere the whole render is one solve."
)}
</section>
<div class="syntax">${await js(`// one for the chart, one per species, one per bar
bestFit(["inset-left", "outset-right"]);
bestFit(["inset-left", "outset-right"], { by: "species" });
(d) => bestFit(["inset-left", "outset-right"]);

// all full names or all short names, then each bar picks its own
bestFit([(d) => d.name, (d) => d.short]);
(d) => bestFit([d.name, d.short]);`)}</div>
<section class="prose-w">
<h3 id="wrap">Wrapping is short for a choice</h3>
${p("`wrap: true` on `[a, b, c]` stands for this, with `row` and `column` short for the two directions of `spread`. The solver finds the same answer without listing every way to break.")}
</section>
<div class="syntax">${await js(`bestFit([row([a, b, c]), column([a, row([b, c])]), column([row([a, b]), c]), column([a, b, c])]);`)}</div>
<section class="prose-w">
<h3 id="spacing">Loose gaps</h3>
${p("A number is an exact gap. A loose gap has its own name, so you can see it. It is a kind of length, so it goes wherever a gap does, whatever the gap is measured between. This replaces `Spacing.atLeast` in Layouts in User Space.")}
</section>
${table(
  ["Gap", "Meaning"],
  ["`spacing: 6`", "exactly 6, as today"],
  ["`spacing: atLeast(6)`", "6 or more"],
  ["`Spacing.pitch(atLeast(40))`", "40 or more from one baseline to the next"],
  [
    "`Spacing.contour(atLeast(12))`",
    "12 or more between outlines, as in a tidy tree",
  ]
)}
<section class="prose-w">
${p(
  "`atLeast` is a hard bound and nothing more. The size a gap would like to be is not a bound. It is a preference, so it goes in the cost, e.g., `Cost.badness({ ideal: 6.6 })`. When a cost states an ideal, a gap gets as near to it as the row allows. Otherwise it is the least it can be. An `atMost` could come later. No example needs it.",
  "`slack` goes on the `spread`. `Slack.start()` is the default and leaves spare room after the last item. `Slack.even()` shares it between the gaps. In a tidy tree one gap can be in several constraints, and sharing evenly there needs more than this."
)}
</section>
<h2 id="examples">Examples</h2>
${await ex(
  "under",
  "Axis labels that wrap, slant or stand",
  "under",
  [
    "Wide, every name is on one row. Narrower, five names wrap. Narrower still, no name fits its bar and they slant.",
  ],
  `chart(fish, {
  axes: { x: { label: bestFit([{ wrap: true }, { angle: -45 }, { angle: -90 }]) } },
}).flow(spread({ by: "species", dir: "x" })).mark(rect({ h: "count" }).label("count"));`,
  `chart(fish, axes={"x": {"label": best_fit([{"wrap": True}, {"angle": -45}, {"angle": -90}])}}).flow(spread(by="species", dir="x")).mark(rect(h="count").label("count"))`,
  [
    '`angle: "auto"` could become this list, with `{ hidden: true }` at the end.',
  ]
)}
${await ex(
  "beside",
  "Labels with space between them",
  "beside",
  [
    "Wrapping the names leaves more room for the bars. In the first picture the names wrap, but each is as close to the next as its own two rows are to each other, so they are hard to read. `spacing` is the least distance between two labels. At 10 px the wrapped names no longer fit in 180 px, and they come back when the chart is taller.",
  ],
  `chart(fish, { axes: { y: { label: { wrap: true, spacing: atLeast(10) } } } })
  .flow(spread({ by: "species", dir: "y" })).mark(rect({ w: "count" }).label("count"));`,
  `chart(fish, axes={"y": {"label": {"wrap": True, "spacing": at_least(10)}}}).flow(spread(by="species", dir="y")).mark(rect(w="count").label("count"))`,
  [
    "The default should be clearly more than the space between two rows of one label. I suggest three quarters of the type size.",
  ]
)}
${await ex(
  "inside",
  "Labels inside the bars or after them",
  "inside",
  [
    "Each bar decides for itself, but they share one scale. At 150 px every label goes after its bar, because one label kept inside would make all the bars too long to fit.",
  ],
  `chart(fish).flow(spread({ by: "species", dir: "y", spacing: 6 })).mark(
  rect({ w: "count" }).label("species", {
    placement: bestFit(["inset-left", "outset-right"], { by: "species" }),
  })
);`,
  `chart(fish).flow(spread(by="species", dir="y", spacing=6)).mark(rect(w="count").label("species", placement=best_fit(["inset-left", "outset-right"], by="species")))`,
  ["Without `by`, all the labels would go inside or all after."]
)}
${await ex(
  "waffle",
  "A waffle with the largest cells",
  "waffle",
  [
    "There is no column count to choose. A cell is one `fr` on each side, and the solver finds the largest `fr` at which the rows fit.",
  ],
  `chart(fish).flow(
  derive((rows) => rows.flatMap((d) => repeat(d, "count"))),
  spread({ dir: "x", spacing: 0, wrap: true })
).mark(rect({ w: fr(1), h: fr(1), fill: "species" }));`,
  `chart(fish).flow(derive(lambda rows: [cell for d in rows for cell in repeat(d, "count")]), spread(dir="x", spacing=0, wrap=True)).mark(rect(w=fr(1), h=fr(1), fill="species"))`,
  [
    "The cells are one flat list, so a species starts right after the last one.",
    "This needs `fr` to mean one length in both directions inside a wrapped row. Today each direction has its own.",
    "It replaces `wrap: { cols: bestFit({ from: 4, to: 24 }, { cost: Cost.waste() }) }` from the December 4 proposal. A fixed `wrap: { cols: 10 }` can stay.",
  ]
)}
${await ex(
  "waffle-axis",
  "A waffle with a number axis",
  [
    ["620 px, 7 in a row", "img/waffle-axis-620.svg", 690],
    ["420 px, 5 in a row", "img/waffle-axis-420.svg", 490],
    ["340 px, 4 in a row", "img/waffle-axis-340.svg", 410],
  ],
  [
    "This one is drawn by GoFish on main, with `firstFit`. Here the y axis comes first and the cells follow from it, as in Observable Plot. When a row holds 5 cells, each cell is 5 counts tall, so a row is one piece of a stacked bar and the axis is the usual one.",
  ],
  `const waffle = (cols) =>
  chart(seafood, { axes: true }).flow(
    spread({ by: "lake", spacing: 12, dir: "x" }),
    derive((rows) => rows.flatMap((d) => repeat(d, "count"))),
    stack({ by: chunk(cols), dir: "y" }), // rows on top of each other
    stack({ dir: "x" }) // cells side by side
  ).mark(rect({ h: datum(cols), aspectRatio: 1, fill: "species" }));

// one choice, of the whole chart
layer([firstFit([12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1], waffle)]);`,
  `def waffle(cols):
    return chart(seafood, axes=True).flow(spread(by="lake", spacing=12, dir="x"), derive(lambda rows: [cell for d in rows for cell in repeat(d, "count")]), stack(by=chunk(cols), dir="y"), stack(dir="x")).mark(rect(h=datum(cols), aspect_ratio=1, fill="species"))

# one choice, of the whole chart
layer([first_fit(range(12, 0, -1), waffle)])`,
  [
    "`firstFit(values, make)` is new. On main it is written `firstFit(values.map(make))`.",
    "The y scale is the same for every number of columns, so the widest rows that fit have the largest cells. That is why `firstFit` is enough.",
    "Each width covers the axes and the bars. The legend is drawn outside it.",
    "The last row is drawn at full height. Lake A has 103 fish, and with 5 in a row its bar reaches 105.",
    "The white lines between the cells and the options that hide the inner axes are left out of the code.",
  ]
)}
${await ex(
  "dots",
  "A quantile dot plot",
  [
    ["420 by 170 px, dots 1.1 minutes wide", "img/quantile-dots-420.svg", 442],
    ["240 by 170 px, 1.4 minutes", "img/quantile-dots-240.svg", 262],
    ["420 by 90 px, half a minute", "img/quantile-dots-short.svg", 442],
  ],
  [
    "Minutes until the bus comes, as 50 equally likely times. This one is also drawn by GoFish on main, with `firstFit`. A dot is as wide as its bin, so wider bins give larger dots and also taller stacks. The best bin is the widest whose stacks fit, which is what ggdist looks for.",
  ],
  `const dots = (width) =>
  chart(buses, { axes: { x: true } }).flow(
    // each time moves to the middle of its bin
    derive((rows) => rows.map((d) => ({ minutes: (Math.floor(d.minutes / width) + 0.5) * width }))),
    scatter({ by: "minutes", x: "minutes", alignment: "end" }),
    spread({ dir: "y", spacing: 0 })
  ).mark(circle({ w: datum(width), fill: "steelblue" }));

// 3, 2.9, ..., 0.2 minutes
const widths = Array.from({ length: 29 }, (_, i) => (30 - i) / 10);
layer([firstFit(widths, dots)]);`,
  `def dots(width):
    # each time moves to the middle of its bin
    bins = derive(lambda rows: [{"minutes": (d["minutes"] // width + 0.5) * width} for d in rows])
    return chart(buses, axes={"x": True}).flow(bins, scatter(by="minutes", x="minutes", alignment="end"), spread(dir="y", spacing=0)).mark(circle(w=datum(width), fill="steelblue"))

# 3, 2.9, ..., 0.2 minutes
widths = [(30 - i) / 10 for i in range(29)]
layer([first_fit(widths, dots)])`,
  [
    "`firstFit(values, make)` is new here too.",
    "It is the waffle with a number axis turned on its side. There a cell is as tall as its row is worth. Here a dot is as wide as its bin.",
    "ggdist halves its way to the bin, which assumes that wider bins never make shorter stacks. That is not always so, since the edges of the bins move. Trying the widths in order does not need it.",
    "ggdist lets a bin start at a data value (Wilkinson's rule). These bins have even edges. Either rule goes in the `derive`.",
  ]
)}
${await ex(
  "type",
  "The largest type that fits",
  "type",
  [
    "The same as the waffle with the largest cells, with words in place of cells.",
  ],
  `text({ text: "Fish caught in six lakes", w: 330, h: 110, font: { size: fr(1) }, wrap: true });`,
  `text(text="Fish caught in six lakes", w=330, h=110, font={"size": fr(1)}, wrap=True)`,
  []
)}
${await ex(
  "flex",
  "A flex row whose text wraps",
  "flex",
  [
    "Shares of 1, 2 and 1. Each text wraps to the width its share gets, and the row is as tall as the tallest.",
  ],
  `spread({ dir: "x", spacing: 8, w: 320 }, [
  text({ text: "Bluegill", w: fr(1), wrap: true }),
  text({ text: "Largemouth bass and rainbow trout", w: fr(2), wrap: true }),
  text({ text: "Northern pike", w: fr(1), wrap: true }),
]);`,
  `spread([text(text="Bluegill", w=fr(1), wrap=True), text(text="Largemouth bass and rainbow trout", w=fr(2), wrap=True), text(text="Northern pike", w=fr(1), wrap=True)], dir="x", spacing=8, w=320)`,
  [
    "`text` would have to take a length such as `fr(1)` for `w`. The backgrounds in the picture are left out of the code.",
  ]
)}
${await ex(
  "paragraph",
  "A justified paragraph",
  "paragraph",
  [
    "Every gap would like to be 6.6 px, can go down to 3.3, and grows as far as it has to. The cost is Knuth and Plass's, which TeX uses. It looks at the whole paragraph, so one row is not filled at the expense of the next.",
  ],
  `layer({ w: 330, cost: [Cost.overflow(), Cost.badness({ ideal: 6.6 })] }, [
  spread(
    { dir: "x", spacing: atLeast(3.3), slack: Slack.even(), wrap: true },
    words.map((word) => text({ text: word }))
  ),
]);`,
  `layer([spread([text(text=word) for word in words], dir="x", spacing=at_least(3.3), slack=Slack.even(), wrap=True)], w=330, cost=[Cost.overflow(), Cost.badness(ideal=6.6)])`,
  [
    "The last row is not stretched.",
    "`Cost.badness()` charges for how far the gaps of a row are from `ideal`. A tight row is measured against the smallest gap. A loose row is measured against half the gap, as in TeX's default fonts.",
  ]
)}
${await ex(
  "code",
  "Code that breaks where it must",
  "code",
  [
    "A call goes on one row, or in a column: its opening, its arguments and its closing. The fewest rows win, so a call breaks only when it has to.",
  ],
  `const word = (s) => text({ text: s, font: { family: "monospace" } });
const row = (items) => spread({ dir: "x", spacing: 0 }, items);
const column = (items) => spread({ dir: "y", spacing: 0, alignment: "start" }, items);
const comma = (items, i) => (i < items.length - 1 ? "," : "");

// everything on one row
const inline = (e) =>
  typeof e === "string" ? e : e.name + "(" + e.args.map(inline).join(", ") + ")";

// \`after\` is what has to follow on the last row, e.g., a comma
const code = (e, after = "") =>
  typeof e === "string" ? word(e + after)
  : bestFit([
      word(inline(e) + after),
      column([
        word(e.name + "("),
        row([blank({ w: 13 }), column(e.args.map((x, i) => code(x, comma(e.args, i))))]),
        word(")" + after),
      ]),
    ]);`,
  `def word(s):
    return text(text=s, font={"family": "monospace"})

def row(items):
    return spread(items, dir="x", spacing=0)

def column(items):
    return spread(items, dir="y", spacing=0, alignment="start")

def inline(e):
    if isinstance(e, str):
        return e
    return e.name + "(" + ", ".join(inline(a) for a in e.args) + ")"

# after is what has to follow on the last row, e.g., a comma
def code(e, after=""):
    if isinstance(e, str):
        return word(e + after)
    last = len(e.args) - 1
    args = [code(a, "," if i < last else "") for i, a in enumerate(e.args)]
    broken = column([word(e.name + "("), row([blank(w=13), column(args)]), word(")" + after)])
    return best_fit([word(inline(e) + after), broken])`,
  [
    "A column is one block, so a comma put after it would land to the right of the whole call. Passing the comma down puts it on the last row.",
  ]
)}
${await ex(
  "rails",
  "A railroad diagram",
  "rails",
  [
    "A sequence wraps, and a branch is a column, so it moves as one thing. The railroad paper would rather break near the outside of a diagram than deep inside it. That is a different rule for what is best, so it is a cost.",
  ],
  `const sequence = (items) => spread({ dir: "x", spacing: 12, wrap: true }, items);

// \`rails\` draws the lines. It is not designed yet.
const branch = (top, bottom) => rails(spread({ dir: "y", spacing: 0 }, [top, bottom]));

layer({ w: 420, cost: [Cost.overflow(), Cost.depth(), Cost.height()] }, [
  sequence([
    token("SELECT"),
    branch(token("DISTINCT"), token("ALL")),
    branch(token("*"), sequence([token("column"), alias])),
    token("FROM"),
  ]),
]);`,
  `def sequence(items):
    return spread(items, dir="x", spacing=12, wrap=True)

# rails draws the lines. It is not designed yet.
def branch(top, bottom):
    return rails(spread([top, bottom], dir="y", spacing=0))

layer([sequence([token("SELECT"), branch(token("DISTINCT"), token("ALL")), branch(token("*"), sequence([token("column"), alias])), token("FROM")])], w=420, cost=[Cost.overflow(), Cost.depth(), Cost.height()])`,
  [
    "The code is the first part of the picture. `token` is a text in a rounded rect.",
    "This is the paper's cost. A row one level deeper counts as 16 rows, and then the shorter diagram wins.",
  ]
)}
${await ex(
  "tidy",
  "A tidy tree with one label width",
  "tidy",
  [
    "The whole tree is laid out once for each width, and the best one is kept. Nothing in the tree has a scale, so the widest labels that fit win. They have the fewest rows. The labels match each other because there is one decision.",
  ],
  `const tree = (t, width) => {
  const label = text({ text: t.name, wrap: { w: width } });
  if (!t.children) return label;
  const kids = spread(
    { dir: "x", spacing: Spacing.contour(atLeast(12)), alignment: "start" },
    t.children.map((child) => tree(child, width))
  );
  // the label is over the middle of its first and last child
  return under(label, kids);
};

// one choice, of the whole tree
bestFit([180, 110, 70], (width) => tree(fishFamilies, width));`,
  `def tree(t, width):
    label = text(text=t.name, wrap={"w": width})
    if not t.children:
        return label
    kids = spread([tree(c, width) for c in t.children], dir="x", spacing=Spacing.contour(at_least(12)), alignment="start")
    # the label is over the middle of its first and last child
    return under(label, kids)

# one choice, of the whole tree
best_fit([180, 110, 70], lambda width: tree(fish_families, width))`,
  [
    '`Spacing.contour` and the constraints inside `under` are sketches from <a href="https://claude.ai/artifact/JDLfHPePJ1GkP6GuVjXDHg">Layouts in User Space</a>. The links are left out.',
    "This picture is not from the solver. A short script places one tree for each width by d3's rule and picks the best.",
  ]
)}
${await ex(
  "panels",
  "Small multiples in a row or a column",
  [
    ["620 by 190 px, a row", "img/panels-620.svg", 642],
    ["480 by 620 px, a column", "img/panels-480.svg", 330],
    ["480 by 620 px, what firstFit picks", "img/panels-480-row.svg", 330],
  ],
  [
    "At 480 by 620 px both a row and a column fit, so `firstFit` stays with the row, and its panels are tall and thin. The default cost would pick the row too, because its bars are longer. What matters here is the shape of a panel, so this chart brings its own term. It charges nothing for a square panel, and more the further a panel is from square.",
  ],
  `const square = {
  box: ({ root, width, height }) => (root ? 0 : Math.abs(Math.log(width / height))),
};

layer({ cost: [Cost.overflow(), square] }, [
  bestFit([
    spread({ dir: "x", spacing: 24 }, lakes.map(panel)),
    spread({ dir: "y", spacing: 24 }, lakes.map(panel)),
  ]),
]);`,
  `def square(box):
    return 0 if box.root else abs(math.log(box.width / box.height))

layer([best_fit([spread([panel(lake) for lake in lakes], dir="x", spacing=24), spread([panel(lake) for lake in lakes], dir="y", spacing=24)])], cost=[Cost.overflow(), {"box": square}])`,
  [
    "GoFish drew each picture, but the choice of the column is worked out by hand. The two larger ones are shown at two thirds of their size. At 480 by 620 px a panel is 144 by 620 in the row, which costs 1.5, and 480 by 191 in the column, which costs 0.9. At 620 by 190 px the row's panels are nearly square and cost nothing.",
    "**Open: how far down a term reaches.** `Cost.rows()` has to count the rows of a label deep inside a panel, but `square` should stop at the panel. Nothing in this example is deeper, so it does not matter here. A term could stop at a scope, a panel could carry its own cost, or a term could pick boxes by name. This waits for an example that needs it.",
  ]
)}
<section class="prose-w">
<h2 id="changes">What this changes in the December 4 proposal</h2>
</section>
${table(
  ["December 4", "Now", "Why"],
  [
    "`bestFit(xs, { cost })`",
    "`bestFit(xs)`, with `cost` on `chart` or `layer`",
    "Choices that share a scale are made together, so two costs among them have no meaning. Decided 2026-12-23.",
  ],
  [
    "With no cost: least overflow, then least unused space",
    "The default is the list `[Cost.overflow(), Cost.largest(), Cost.rows()]`",
    "Empty space says nothing about how long the bars are. For a waffle the two agree.",
  ],
  [
    "`bestFit` ignores the order",
    "The order breaks ties",
    "The first alternative is nearly always the one you would rather have.",
  ],
  [
    "One `Cost`, or `Cost.weighted()` of several",
    "A list of terms, in order",
    "A weight between pixels of overflow and rows has no meaning you could pick. `lines()` is now `rows()`, and `waste()` is gone.",
  ],
  [
    "`wrap: true` fills each row in turn",
    "`wrap: true` finds the best rows",
    "One rule for every choice. For plain text the number of rows is the same.",
  ],
  [
    "A row inside a wrapping row goes on from it",
    "It moves as one block",
    "A row that breaks without saying so would be a surprise. An inner row can state its own `wrap`.",
  ],
  [
    "`Break` or `Cost` for the rule of a wrap",
    "neither, in most cases",
    "Only paragraphs and railroads name a rule.",
  ]
)}
`;

const design = `
<section class="prose-w">
<h2>The design</h2>
${p(
  "One solver lays out text, code, railroad diagrams, flex rows and charts with choices in them. It is about 680 lines of plain JavaScript in `proposals/choice-and-cost/best-fit/solver.mjs`, on the branch `worktree-choice-cost-proposal`. It is a prototype and is not connected to GoFish.",
  "It rests on three ideas."
)}
<ol>
<li>${c("**A layout is described with six parts that read like text.** A choice is one of the parts.")}</li>
<li>${c("**A size is a line in the scale**, e.g., a bar is 46 times the scale. So one search finds the choices and the scale together.")}</li>
<li>${c("**Each part keeps every layout that nothing else beats**, and reports only a few numbers about each. The whole picks at the end.")}</li>
</ol>
<h3 id="parts">The six parts</h3>
</section>
${table(
  ["Part", "Meaning", "In the syntax"],
  ["`leaf(w, h)`", "a thing, or a gap", "a mark, `spacing`"],
  [
    "`br()`",
    "end the row and start the next at the left edge",
    "a new row of a wrap or a column",
  ],
  [
    "`beside(a, b)`",
    "a, then b, from where a leaves off",
    '`spread({ dir: "x" })`',
  ],
  ["`choose([...])`", "any one of these", "`bestFit([...])`"],
  ["`edge(a)`", "a, with the left edge moved to where it starts", "a column"],
  [
    "`box(a)`",
    "a as one thing. It can have a size and its own scale",
    "`chart`, `layer`, a column",
  ]
)}
<section class="prose-w">
${p("Everything else is written with these. For example, `wrap: true` puts this at every gap:")}
</section>
<div class="syntax">${await js(`choose([gap, br()]);`)}</div>
<section class="prose-w">
<h3 id="scale">One kind of scale</h3>
${p("A box can find its own scale: the largest at which its rows fit. The same mechanism gives the length of bars, `fr` in a flex row, the cell of a waffle and the largest type. Boxes nest, so a chart can sit in the label of another chart.")}
${p("With choices, the size a part needs is no longer one line. The width a bar and its label need is one line while the label is after the bar, and drops to another when the label fits inside. You suggested this view, and it replaced a version where the scale and the choices took turns.")}
<h3 id="springs">Springs</h3>
${p("Inside the solver, a loose gap is a spring: it can say how far it may stretch and shrink. When a row ends, the solver works out how far its springs move to fill the row, and tells the cost. A flex row written with springs and one written with a scale came out the same in 1000 of 1000 random cases, so justified text and `fr` are one mechanism.")}
<h3 id="small">What a part reports has to be small</h3>
${p("A part of a paragraph reports where it leaves off. That is one or two numbers, so most layouts can be compared and dropped. A subtree of a tidy tree reports an outline, a pair of numbers for each level. Two outlines are rarely comparable, so almost all are kept.")}
</section>
${table(
  [
    "What a subtree reports",
    "Best layout found, 4400 trees of 4 to 8 nodes",
    "Trees of 15 nodes",
  ],
  ["its width", "4034", "at most 32 layouts kept"],
  ["its outline", "4400", "over 1500 layouts kept on 7 of 10 trees"]
)}
<section class="prose-w">
${p("So a tidy tree has no choices inside it. The choice goes around the whole tree, as in the last example. The tree itself is still springs: d3's rule places each child as near as it can, and stretches the gaps between two children when they overlap. That gave d3's tree on 5000 of 5000 random trees.")}
<h3 id="costs">Costs</h3>
${p("A cost is a list of numbers compared in order. It can charge when a row grows, when a row ends and when a box is done. A part can also carry a cost of its own, which is how new rows and the order of alternatives are counted. These costs all run on the same solver:")}
</section>
${table(
  ["Cost", "Checked against", "Result"],
  [
    "<i>A Pretty Expressive Printer</i>",
    "every layout, listed",
    "best on 3000 of 3000, of which 1213 have to overflow",
  ],
  ["the railroad paper", "its definition", "best on 1500 of 1500"],
  [
    "Knuth and Plass",
    "LuaTeX, 400 paragraphs",
    "same total cost on all 395 that TeX could set",
  ],
  ["Typst", "Typst 0.14.2, 900 paragraphs", "same rows on 896"],
  [
    "charts, labels in or after bars",
    "every combination, listed",
    "best on 1500 of 1500",
  ],
  [
    "random mixes of all six parts",
    "a separate listing",
    "best on 3000 of 3000",
  ]
)}
<section class="prose-w">
${p("The LuaTeX and Typst counts are from before the last rewrite. Since then I have run the first 30 and the first 60 paragraphs again, with the same results. The default rule for what is best is newer than all of these checks. I compared it only on the nine bar charts on the first tab, against the solver's own list of trades between rows and scale. The code example was compared with a version that breaks lines inside running text: 1794 of 1794 random calls that fit came out the same.")}
<h3 id="speed">Speed</h3>
</section>
${table(
  ["Case", "Time"],
  ["a bar chart on the first tab", "0 to 4 ms"],
  ["a justified paragraph", "about 10 ms"],
  ["a railroad diagram with 180 parts", "6 to 71 ms"],
  ["1000 words, evenly filled rows", "71 ms"],
  ["a nested call with 128 arguments", "240 ms"],
  ["a waffle of 73 cells", "200 to 400 ms"]
)}
<section class="prose-w">
${p("Waffles are slow because each cell is its own choice. Equal cells need only the column count, which is a short formula, so GoFish should use that.")}
<h3 id="others">Other solvers under a choice</h3>
${p("`bestFit` needs two things from whatever lays out an alternative: how much space it takes from a given start, and its cost. GoFish's constraints can answer that, and so can an optimizer. The pick is exact as long as nothing outside depends on anything else about the alternative. A constraint that aligns something inside an alternative with something outside breaks this.")}
<h3 id="order">Order to build</h3>
<ol>
<li>${c("**`bestFit` and `cost` on `firstFit`'s loop.** Lay out each combination and keep the one with the least cost. This is a small step from main, works with any layout, and covers slanted labels and code. It is slow with many separate choices.")}</li>
<li>${c("**`wrap` with the solver**, for text, axis labels and labels inside or after bars.")}</li>
<li>${c("**Loose gaps**, for paragraphs.")}</li>
</ol>
<h3 id="left">What is not solved</h3>
${ul(
  "Two scales that depend on each other, e.g., x and y in one chart, and axes rounded to nice numbers.",
  "Overflow inside nested blocks is counted once for each block it is in. This only matters when nothing fits. `wrap` and its long form agreed on 1387 of 1387 random rows that fit, and gave different costs on the 113 that did not.",
  "Labels that overlap across rows. The solver sees rows and boxes only. `firstFit` checks this on the finished layout, and step 1 would too.",
  "How this joins GoFish's own functions of the scale, which have no jumps. A choice makes jumps.",
  "Costs that square a size with a scale in it. The solver refuses them.",
  "Railroad loops that run right to left, and the lines themselves."
)}
</section>`;

const pair = (k, note) =>
  `<div class="plate bf">${[
    ["today", "Today"],
    ["prop", "Proposed"],
  ]
    .map(
      ([v, t]) =>
        `<figure class="bf-p"><figcaption>${t}, ${k.replace("x", " by ")}</figcaption><img src="img/inner-${k}-${v}.png" width="${Math.round((+k.split("x")[0] + 16) * 0.62)}" alt="The poster at ${k.replace("x", " by ")}, ${t.toLowerCase()}"/></figure>`
    )
    .join("")}</div><p class="caption">${c(note)}</p>`;
const inner = `
<section class="prose-w">
<h2>Choices inside choices</h2>
${p(
  "A proposal from December 24. It is not in the PR. The pictures are from a prototype.",
  "The poster example chooses twice. Inside, the title picks its line breaks and the charts pick how many go in a row, so each is as large as it can be. Outside, the title goes above the charts or beside them. The outer choice should pick whichever makes the title and the charts larger, but it cannot. A layer with its own `minimize` hides everything in it, so the outer choice sees only a full box either way. That is why the poster needed a cost of its own, which prefers parts three times as wide as tall."
)}
<h3 id="inner-rules">The proposal: three rules, no new syntax</h3>
<ol>
<li>${c("**A cost counts everything drawn in its box, also what an inner choice settled.** The inner `minimize` still decides the inner choice. It no longer hides the result.")}</li>
<li>${c("**`Cost.shrink()` compares sizes by ratio, not by pixels.** Type 10% larger and charts 10% larger count the same. Today it adds up pixels, so a chart 100 px wide outweighs a title set in 30 px type.")}</li>
<li>${c("**A scale counts once, and not for a box that only holds something with a scale of its own.** The title sits in a box whose height is what the subtitle leaves. How tall that box is says nothing about how large the title is, so only the type counts. The rule is the same for `fr` and for data.")}</li>
</ol>
${p("The poster then needs no cost of its own, and the default one works:")}
</section>
<div class="syntax">${await js(`// today
const wideParts = {
  box: ({ root, width, height }) =>
    root ? 0 : Math.abs(Math.log(width / height / 3)),
};
layer({ minimize: [Cost.overflow(), wideParts] }, [bestFit([above, beside])]);

// proposed
layer([bestFit([above, beside])]);`)}</div>
<section class="prose-w"><h3 id="inner-pictures">What it changes</h3>
${p('I drew the second spec, with the default cost, at ten sizes. In these pictures "today" is that spec under the rules of today, which mostly go by the leftover height the title is given. The pick changed at four sizes: these three, and 480 by 226. It stayed the same at five. The tenth, 420 by 420, crashes under both, which is a separate bug being fixed in the PR.')}
</section>
${pair("300x500", "Today the title and the charts are each squeezed into a narrow column.")}
${pair("540x430", "The charts are 3% smaller than in today's pick and the title is 5% larger, so by ratio the title above wins, narrowly.")}
${pair("900x300", "Both are larger with the title above: the charts by 7%, the title by 1%.")}
<section class="prose-w">
${p("None of the 51 stories for `bestFit` changed, the showcase ones included.")}
<h3 id="inner-why">Why all three rules</h3>
${p("Without the first rule the outer choice has no sizes to compare. The other two decide the pick at 540 by 430. These are the scales in the two layouts:")}
</section>
${table(
  ["Scale, in px", "Title above", "Title beside", "Larger"],
  ["type of the title", "32.2", "30.7", "above"],
  ["one `fr` of a chart", "104", "107.5", "beside"],
  ["the two added", "136.2", "138.2", "beside, by adding pixels"],
  ["the two multiplied, i.e., by ratio", "3349", "3300", "above"],
  [
    "leftover height given to the title",
    "72",
    "333",
    "beside, by far, though the title is smaller",
  ]
)}
<section class="prose-w">
<h3 id="inner-fr">Is an <code>fr</code> still data?</h3>
${p("Mostly. An `fr(2)` and a data value of 2 both claim two units of an unknown scale, and one equation solves for it. Three things differ. I drew each pair of specs on the PR's code, in 300 by 200.")}
</section>
${table(
  ["Spec", "`fr`", "Data", "Why"],
  [
    "three `rect({ w: 1, h: 1 })` in a row",
    "100 by 200",
    "100 by 200",
    "the same",
  ],
  [
    "three `rect({ w: 1, aspectRatio: 1 })` in a row",
    "100 by 100",
    "100 by 100",
    "the same",
  ],
  [
    "rows of 3 and 2, in a column",
    "the 2 fill the row",
    "all 5 are as wide",
    "scope: each row divides its own room, and data is compared across rows",
  ],
  [
    "heights 1 and 2, side by side",
    "both fill the height",
    "one is half the other",
    "scope, as above",
  ],
  [
    "three `rect({ w: 1, h: 1 })` with `wrap`",
    "100 by 100",
    "100 by 200",
    "**new in the PR**: a wrap makes `fr` by `fr` square",
  ],
  [
    "twelve 40 px bars of height 1 with `wrap`",
    "2 rows, 100 tall",
    "12 rows, 17 tall",
    "**new in the PR**: the solver only reads parts sized with `fr`",
  ]
)}
<section class="prose-w">
${p("The two scope rows were like this before the PR. The last two I would remove. `aspectRatio` already says that x and y are one length, for both `fr` and data, so a square cell can say so itself, and `wrap` needs no rule of its own:")}
</section>
<div class="syntax">${await js(`// today, square only because of wrap
rect({ w: fr(1), h: fr(1) });

// proposed, square anywhere, and the same with data
rect({ w: fr(1), aspectRatio: 1 });`)}</div>
<section class="prose-w">
${p("That takes two changes. `layer` needs `aspectRatio`, which only `rect` and `ellipse` have. And the solver has to read any part sized by the scale: today twelve such squares stay in one row at 25 px, with `fr` or data, where four in a row would make them 67 px.")}
<h3 id="inner-law">What it means for <code>minimize</code></h3>
${p(
  "An inner `minimize` would then only say what is best inside. Stating the same cost inside as outside should change nothing when the inner room is fixed, because a sum is least when each part of it is. So you would add an inner `minimize` only to want something different there.",
  "That is not true in practice yet. Without its inner `minimize` options, the poster runs into the limit of 64 layouts, and at several sizes it crashes. Those are limits of the search, not of the rules."
)}
<h3 id="inner-alternatives">What else I considered</h3>
${ul(
  "**A cost for empty paper.** It would need a definition of what counts as empty, e.g., inside a line chart. Larger content already means less empty paper.",
  "**An option to show or hide what is inside.** It is one more thing to learn, and I have no example that wants the inside hidden.",
  "**Passing the inner cost up as a number.** A paragraph's badness and a chart's shrink are in different units, so they cannot be added."
)}
<h3 id="inner-cost">What it would take</h3>
${ul(
  "Rules 1 and 3 are small changes to how a finished layout is charged. The solver has to charge the same way.",
  "Rule 2 is more work in the solver, whose charges are straight lines in the scale, and a ratio is not one. With one scale the pick is the same either way. With several, the settled ones are plain numbers. I think that is enough, but the prototype did not test it: there the outer choice was made by comparing finished layouts.",
  "A cost term you write yourself would see more boxes than before, since the inner ones are no longer hidden."
)}
<h3 id="inner-taste">What it does not fix</h3>
${p("At 640 by 360 it still picks the title on seven lines beside the charts, because the type of the title is 16% larger there and the charts are only 3% smaller. Someone who wants a title on few lines would still have to say so in the cost.")}
</section>
${pair("640x360", "The pick is the same under both.")}`;

const file = new URL("../index.html", import.meta.url),
  START = "<!-- bf:start, written by best-fit/page.mjs -->",
  END = "<!-- bf:end -->";
const page = readFileSync(file, "utf8"),
  [a, b] = [page.indexOf(START), page.indexOf(END)];
if (a < 0 || b < a) throw Error("no bf comments in index.html");
writeFileSync(
  file,
  page.slice(0, a) +
    START +
    `\n<div class="tab" data-tab="syntax">${syntax}</div>\n<div class="tab" data-tab="design">${design}</div>\n<div class="tab" data-tab="inner">${inner}</div>\n` +
    page.slice(b)
);
