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
  `<article class="ex" id="bf-${id}"><header><h3>${title}</h3></header><div class="caption">${p(...before)}</div><div class="plate bf">${figures[fig].map((f) => svg(f, title)).join("")}</div>${await js(code)}${py(python)}${after.length ? `<div class="note">${ul(...after)}</div>` : ""}</article>`;

const syntax = `
<section class="prose-w">
<h2>The syntax</h2>
${p(
  "`bestFit` takes a list of alternatives and picks the best one for the space there is. A row can also wrap, which is a choice between a gap and a new row at every place. Both are proposals, and none of this is built in GoFish. The pictures are drawn by a prototype of the layout solver, in plain JavaScript."
)}
</section>
<div class="syntax">${await js(`// the next one is taken when it makes the bars about 10% longer
label: bestFit([{ wrap: true }, { angle: -45 }, { angle: -90 }], { price: 10 });
// each bar decides for itself
placement: bestFit(["inset-left", "outset-right"], { by: "species", price: 1 });
// words on as many rows as they need
spread({ dir: "x", spacing: 6, wrap: true }, words);`)}</div>
<section class="prose-w">
<h3 id="additions">What is new</h3>
</section>
${table(
  ["New", "Where it goes", "What it says"],
  [
    "`bestFit([a, b, c], { price, by })`",
    "anywhere `firstFit` goes",
    "Pick the alternative with the lowest cost.",
  ],
  [
    "`wrap: true` or `{ price, w }`",
    "`spread`, `text`, an axis `label`",
    "Start a new row where that is best. `w` is the most a row may take.",
  ],
  [
    "`br()` and `indent`",
    "a child of a row, an option of a row",
    "Always start a new row here. Later rows start `indent` further in.",
  ],
  [
    "`stretch` and `shrink`",
    "`Spacing.box(6, { stretch, shrink })`",
    "This gap may grow or shrink to fill the row.",
  ],
  [
    "`cost`",
    "`chart` and `layer`",
    "Replace the default cost. Only justified text needs it below.",
  ]
)}
<section class="prose-w">
<h3 id="price">What a price means</h3>
${p("The default cost has two steps, compared in order.")}
<ol><li>${c("The least overflow. A layout that fits always beats one that does not.")}</li><li>${c("The lowest total price, where **a price of 1 is worth 1 percent of scale**. The scale is whatever the chart is free to choose: the length of its bars, an `fr`, the size of a cell.")}</li></ol>
${p(
  'So `{ price: 10 }` reads as "take the next alternative if it makes the bars about 10 percent longer or more". The first alternative is free, the second costs 10 and the third 20. A list gives each its own price, e.g., `price: [0, 5, 30]`. With no price they are all free, and the earlier one wins a tie. A new row costs 1.',
  "Where nothing has a scale, as in code, only the prices are left. The fewest rows then win.",
  "Percent is what makes one number work everywhere. My first version weighed prices against pixels per fish, and that number had to change with the data. Exactly, the second step is the sum of prices minus 100 times the natural logarithm of the scale."
)}
<h3 id="rules">Three rules</h3>
${ul(
  '**One call is one decision.** This is `firstFit`\'s rule today. A choice used for every bar picks the same alternative for every bar, and one passed to every label of a tree picks one width for the tree. `by` makes one decision for each group instead, e.g., `by: "species"`.',
  "**A row inside a row reads like text.** It goes on from the end of the last row, so a bold phrase can break in the middle. Anything else, e.g., a `layer` or a column, moves as one thing.",
  "**A cost covers everything inside the `chart` or `layer` that states it.** The choices in it are made together. Outside, only the resulting box is seen."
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
  axes: { x: { label: bestFit([{ wrap: true }, { angle: -45 }, { angle: -90 }], { price: 10 }) } },
}).flow(spread({ by: "species", dir: "x" })).mark(rect({ h: "count" }).label("count"));`,
  `chart(fish, axes={"x": {"label": best_fit([{"wrap": True}, {"angle": -45}, {"angle": -90}], price=10)}}).flow(spread(by="species", dir="x")).mark(rect(h="count").label("count"))`,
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
  `chart(fish, { axes: { y: { label: { wrap: true, spacing: 10 } } } })
  .flow(spread({ by: "species", dir: "y" })).mark(rect({ w: "count" }).label("count"));`,
  `chart(fish, axes={"y": {"label": {"wrap": True, "spacing": 10}}}).flow(spread(by="species", dir="y")).mark(rect(w="count").label("count"))`,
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
    placement: bestFit(["inset-left", "outset-right"], { by: "species", price: 1 }),
  })
);`,
  `chart(fish).flow(spread(by="species", dir="y", spacing=6)).mark(rect(w="count").label("species", placement=best_fit(["inset-left", "outset-right"], by="species", price=1)))`,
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
  spread({ by: "species", dir: "x", spacing: 0, wrap: { price: 0 } }),
  derive((d) => repeat(d, "count")),
  spread({ dir: "x", spacing: 0 })
).mark(rect({ w: fr(1), h: fr(1), fill: "species" }));`,
  `chart(fish).flow(spread(by="species", dir="x", spacing=0, wrap={"price": 0}), derive(lambda d: repeat(d, "count")), spread(dir="x", spacing=0)).mark(rect(w=fr(1), h=fr(1), fill="species"))`,
  [
    "The inner row goes on from the outer one, so a species starts where the last one ended.",
    "This needs `fr` to mean one length in both directions inside a wrapped row. Today each direction has its own.",
    "It replaces `wrap: { cols: bestFit({ from: 4, to: 24 }, { cost: Cost.waste() }) }` from the December 4 proposal. A fixed `wrap: { cols: 10 }` can stay.",
  ]
)}
${await ex(
  "type",
  "The largest type that fits",
  "type",
  ["The same as the waffle, with words in place of cells."],
  `text({ text: "Fish caught in six lakes", w: 330, h: 110, font: { size: fr(1) }, wrap: { price: 0 } });`,
  `text(text="Fish caught in six lakes", w=330, h=110, font={"size": fr(1)}, wrap={"price": 0})`,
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
    "Every gap is a spring, and the cost is Knuth and Plass's, which TeX uses. It looks at the whole paragraph, so one row is not filled at the expense of the next.",
  ],
  `layer({ w: 330, cost: Cost.badness() }, [
  spread(
    { dir: "x", spacing: Spacing.box(6.6, { stretch: 6.6, shrink: 3.3 }), wrap: true },
    words.map((word) => text({ text: word }))
  ),
]);`,
  `layer([spread([text(text=word) for word in words], dir="x", spacing=Spacing.box(6.6, stretch=6.6, shrink=3.3), wrap=True)], w=330, cost=Cost.badness())`,
  [
    "Overflow always comes first, so a cost never has to say it.",
    "The last row is not stretched.",
  ]
)}
${await ex(
  "code",
  "Code that breaks where it must",
  "code",
  [
    "A call goes on one row, or puts each argument on its own row. No cost is needed, because each new row costs 1.",
  ],
  `const word = (s) => text({ text: s, font: { family: "monospace" } });
const row = (items, options) => spread({ dir: "x", spacing: 0, ...options }, items);
const join = (items, between) =>
  items.flatMap((x, i) => (i < items.length - 1 ? [x, word(","), between()] : [x]));

// everything on one row
const inline = (e) =>
  typeof e === "string" ? word(e)
  : row([word(e.name + "("), ...join(e.args.map(inline), () => word(" ")), word(")")]);

const code = (e) =>
  typeof e === "string" ? word(e)
  : bestFit([
      inline(e),
      row([
        word(e.name + "("),
        row([br(), ...join(e.args.map(code), br)], { indent: 13 }),
        br(),
        word(")"),
      ]),
    ]);`,
  `def word(s):
    return text(text=s, font={"family": "monospace"})

def row(items, **options):
    return spread(items, dir="x", spacing=0, **options)

def join(items, between):
    out = []
    for x in items[:-1]:
        out += [x, word(","), between()]
    return out + items[-1:]

def inline(e):
    if isinstance(e, str):
        return word(e)
    args = [inline(a) for a in e.args]
    return row([word(e.name + "("), *join(args, lambda: word(" ")), word(")")])

def code(e):
    if isinstance(e, str):
        return word(e)
    args = [code(a) for a in e.args]
    broken = row([word(e.name + "("), row([br(), *join(args, br)], indent=13), br(), word(")")])
    return best_fit([inline(e), broken])`,
  [
    "The comma after `rect(…)` has to follow its closing parenthesis, on the last row. This is the example that needs a row inside a row to read like text.",
  ]
)}
${await ex(
  "rails",
  "A railroad diagram",
  "rails",
  [
    "A sequence wraps, and a branch is a column, so it moves as one thing. A new row deep in the diagram costs more than one near the outside, which is the rule in the railroad paper. The grammar function says so with a price.",
  ],
  `const sequence = (items, depth = 0) =>
  spread({ dir: "x", spacing: 12, wrap: { price: 16 ** depth } }, items);

// \`rails\` draws the lines. It is not designed yet.
const branch = (top, bottom) => rails(spread({ dir: "y", spacing: 0 }, [top, bottom]));

sequence([
  token("SELECT"),
  branch(token("DISTINCT"), token("ALL")),
  branch(token("*"), sequence([token("column"), alias], 1)),
  token("FROM"),
]);`,
  `def sequence(items, depth=0):
    return spread(items, dir="x", spacing=12, wrap={"price": 16**depth})

# rails draws the lines. It is not designed yet.
def branch(top, bottom):
    return rails(spread([top, bottom], dir="y", spacing=0))

sequence([token("SELECT"), branch(token("DISTINCT"), token("ALL")), branch(token("*"), sequence([token("column"), alias], 1)), token("FROM")])`,
  [
    "The code is the first part of the picture. `token` is a text in a rounded rect.",
    "The paper also prefers the shorter of two diagrams that tie. That would be `cost: Cost.height()`.",
  ]
)}
${await ex(
  "tidy",
  "A tidy tree with one label width",
  "tidy",
  [
    "The whole tree is laid out once for each width, and the best one is kept. The labels match each other because there is one decision.",
  ],
  `const width = bestFit([180, 110, 70], { price: 5 });

const tree = (t) => {
  const label = text({ text: t.name, wrap: { w: width } });
  if (!t.children) return label;
  const kids = spread(
    { dir: "x", spacing: Spacing.contour(12), alignment: "start" },
    t.children.map(tree)
  );
  // the label is over the middle of its first and last child
  return under(label, kids);
};`,
  `width = best_fit([180, 110, 70], price=5)

def tree(t):
    label = text(text=t.name, wrap={"w": width})
    if not t.children:
        return label
    kids = spread([tree(c) for c in t.children], dir="x", spacing=Spacing.contour(12), alignment="start")
    # the label is over the middle of its first and last child
    return under(label, kids)`,
  [
    '`Spacing.contour` and the constraints inside `under` are sketches from <a href="https://claude.ai/artifact/JDLfHPePJ1GkP6GuVjXDHg">Layouts in User Space</a>. The links are left out.',
    "This picture is not from the solver. A short script places one tree for each width by d3's rule and picks the best.",
  ]
)}
<section class="prose-w">
<h2 id="with-firstfit">With <code>firstFit</code></h2>
${p("`firstFit` is on main and does not change. It takes the first alternative that fits, whatever that does to the scale. `bestFit` may pass over one that fits when a later one gives longer bars. Use `firstFit` when the order is all that matters, e.g., a full chart or a sparkline.")}
<h2 id="changes">What this changes in the December 4 proposal</h2>
</section>
${table(
  ["December 4", "Now", "Why"],
  [
    "`bestFit(xs, { cost })`",
    "`price` on the choice, `cost` on `chart` or `layer`",
    "Choices that share a scale are made together, so two costs among them have no meaning. This changes a decision of yours.",
  ],
  [
    "With no cost: least overflow, then least unused space",
    "Least overflow, then price against scale",
    "Empty space says nothing about how long the bars are. For a waffle the two agree.",
  ],
  [
    "`bestFit` ignores the order",
    "The order breaks ties and `price` counts along it",
    "The first alternative is nearly always the one you would rather have.",
  ],
  [
    "`Cost.overflow()`, `lines()`, `waste()`, `weighted()`",
    "gone",
    "The default cost covers them. `Cost.badness()` and `Cost.height()` are left.",
  ],
  [
    "`wrap: true` fills each row in turn",
    "`wrap: true` finds the best rows",
    "One rule for every choice. For plain text with a price of 1 a row, the number of rows is the same.",
  ],
  [
    "A child with its own `wrap` moves as one thing",
    "Every row inside a row reads on",
    "Only the kind of child decides.",
  ],
  [
    "`Break` or `Cost` for the rule of a wrap",
    "neither, in most cases",
    "Only the justified paragraph names a rule.",
  ]
)}
<section class="prose-w">
<h2 id="forks">Three things to settle</h2>
<ol>
<li>${c("**Where the cost goes.** On `chart` and `layer`, as here, or on `bestFit`, as you decided on December 4. I recommend `chart` and `layer`, the same places that take `coord`.")}</li>
<li>${c("**What a price is.** A percent of scale, as here, or a strict order in which any lower price beats any longer bar. I recommend the percent. With the strict order, a label on one row can win with bars of almost no length.")}</li>
<li>${c("**Whether rows read like text.** It is needed for code, a waffle by species and a bold phrase in a paragraph. Without it, `br()`, `indent` and those three examples wait, and the rest works. I recommend keeping it, since it is one rule.")}</li>
</ol>
</section>`;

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
  ["`br()`", "end the row and start the next at the left edge", "`br()`"],
  [
    "`beside(a, b)`",
    "a, then b, from where a leaves off",
    '`spread({ dir: "x" })`',
  ],
  ["`choose([...])`", "any one of these", "`bestFit([...])`"],
  ["`edge(a)`", "a, with the left edge moved to where it starts", "`indent`"],
  [
    "`box(a)`",
    "a as one thing. It can have a size and its own scale",
    "`chart`, `layer`, a column",
  ]
)}
<section class="prose-w">
${p("Everything else is written with these. For example, `wrap: true` puts this at every gap:")}
</section>
<div class="syntax">${await js(`choose([gap, br({ price: 1 })]);`)}</div>
<section class="prose-w">
<h3 id="scale">One kind of scale</h3>
${p("A box can find its own scale: the largest at which its rows fit. The same mechanism gives the length of bars, `fr` in a flex row, the cell of a waffle and the largest type. Boxes nest, so a chart can sit in the label of another chart.")}
${p("With choices, the size a part needs is no longer one line. The width a bar and its label need is one line while the label is after the bar, and drops to another when the label fits inside. You suggested this view, and it replaced a version where the scale and the choices took turns.")}
<h3 id="springs">Springs</h3>
${p("A leaf can say how far it may stretch and shrink. When a row ends, the solver works out how far its springs move to fill the row, and tells the cost. A flex row written with springs and one written with a scale came out the same in 1000 of 1000 random cases, so justified text and `fr` are one mechanism.")}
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
${p("A cost is a list of numbers compared in order. It can charge when a row grows, when a row ends and when a box is done. Prices are part of the description and not of the cost. These costs all run on the same solver:")}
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
${p("The LuaTeX and Typst counts are from before the last rewrite. Since then I have run the first 30 and the first 60 paragraphs again, with the same results. The percent price is newer than all of these checks. I compared it only on the nine bar charts on the first tab, against the solver's own list of trades between price and scale.")}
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
<li>${c("**`bestFit` on `firstFit`'s loop.** Lay out each combination and keep the one with the lowest cost. This is a small step from main, works with any layout, and covers slanted labels. It is slow with many separate choices.")}</li>
<li>${c("**`wrap` with the solver**, for text, axis labels and labels inside or after bars.")}</li>
<li>${c("**Rows that read like text, springs and `cost`**, for code, railroads and paragraphs.")}</li>
</ol>
<h3 id="left">What is not solved</h3>
${ul(
  "Two scales that depend on each other, e.g., x and y in one chart, and axes rounded to nice numbers.",
  "Labels that overlap across rows. The solver sees rows and boxes only. `firstFit` checks this on the finished layout, and step 1 would too.",
  "How this joins GoFish's own functions of the scale, which have no jumps. A choice makes jumps.",
  "Costs that square a size with a scale in it. The solver refuses them.",
  "Railroad loops that run right to left, and the lines themselves."
)}
</section>`;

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
    `\n<div class="tab" data-tab="syntax">${syntax}</div>\n<div class="tab" data-tab="design">${design}</div>\n` +
    page.slice(b)
);
