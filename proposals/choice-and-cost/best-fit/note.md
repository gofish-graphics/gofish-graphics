# bestFit: one solver for text, railroads and charts

Working note, 2026-12-23, ninth version. Not signed off. Everything runs with plain `node`.

Read for this: _A Pretty Expressive Printer_ (PEP, Porncharoenwase, Pombrio and Torlak, OOPSLA 2023, arXiv 2310.01530) with its Racket and OCaml code, and _Automatic Layout of Railroad Diagrams_ (Chiplunkar and Pit-Claudel, ECOOP 2026, arXiv 2509.15834) with its Scala code.

`gallery.svg` shows code, a railroad diagram, a justified paragraph, a flex row and charts inside a chart, all from `solver.mjs`.

## The parts

A description is read like text. Each part goes at the end of the row the last one left open.

| Part            | Meaning                                                                                          |
| --------------- | ------------------------------------------------------------------------------------------------ |
| `leaf(w, h)`    | a thing, or a gap                                                                                |
| `br()`          | end the row, start the next one at the left edge                                                 |
| `beside(a, b)`  | a, then b                                                                                        |
| `choose([...])` | any one of these                                                                                 |
| `edge(a)`       | a, with the left edge moved to where it starts                                                   |
| `box(a)`        | a as one thing: what follows goes to its right, on its first row. It can have a size and a scale |

Everything else is written with these six:

- **A wrap** is a row with a choice between a gap and a break at each place.
- **A railroad branch** is a gap, a box with one row over another, and a gap.
- **A paragraph** is a wrap whose gaps are springs, with one more spring at the end.
- **A stack** is parts with breaks between them.
- **Plain boxes and arrows, or today's GoFish**, are the case with no `choose`.

Prices for a choice or a break sit in the description, on a leaf or the break. So "each extra row of a label costs 1" is part of the spec and not of the cost function.

Two things follow from reading like text. If a part is taller than the row so far, the whole row moves down. A wrap leaves off at the end of its last row, so that text can go on from there. Put it in a box to go on to its right instead.

## Lengths and scales

A length is a number of pixels, or a line in the scale of the box it is in. **A box can set its own scale: the largest at which its rows fit in it.** That is one mechanism for:

- the data scale of a chart
- `fr` in a flex row
- the cell size of a waffle
- the largest type that fits
- the height of a part at every width, which is what `measure` would need (the width is the scale)

These nest. A chart can sit in the label of another chart, with neither knowing.

A layout is then a function from where it starts, its room and the scale to its best sizes and costs, and a choice picks between functions. At any one scale the solver keeps the layouts nothing else beats. Sizes are lines, so one layout beats another on a single range of scales, and the comparison is exact.

**Springs** are the short form of the same thing, for a row whose breaks are not known yet. A leaf can say how far it stretches and shrinks. When a row ends, the solver works out how far its springs move to fill the room, tells the cost, and places the parts with it. A flex row written with springs and with a box scale gives the same widths, 1000 of 1000.

## Tidy trees, and how this fits the layouts proposal

The layouts proposal (`proposals/user-space-layouts`, branch `worktree-layout-dsl-proposal`) had already settled much of this. A tidy tree there is minimum gaps between outlines (`Spacing.contour`), a parent at the mean of its first and last child, and a rule for the slack.

- **Walker's rule, which d3 uses, is springs one push at a time.** Place each child as near its left neighbor as the outlines allow. If it then overlaps an earlier sibling, the gaps between those two stretch until the outlines only touch. `tidy-check.mjs` gets d3's tree on 5000 of 5000 random trees with the solver's springs, and the proposal had 331 of 331 with its own code.
- **Springs on all the gaps at once are not d3's rule.** The proposal found them equal on 327 of 331 trees. So the order of the pushes matters, and `springs` alone does not say it.
- **The proposal turned down springs as the general slack rule**, because off a chain they need an optimizer. A row is always a chain, so that objection does not reach rows of text or flex rows. Justified text is an example that needs uneven shares, which the proposal named as the reason to add weights on a chain.
- **Its `measure` is this solver without choices**: a size is a function of the scale. With choices, a node reports a list of such functions. It says the same of wrapped text: "the summary becomes a set of alternatives."

**A choice inside a tidy tree does not belong in this solver.** `tree-labels.mjs` gives each node a label that can take 1 to 3 rows and asks for the fewest rows that fit a width:

| What a subtree reports | Best layout found, 4400 trees of 4 to 8 nodes | Most layouts kept, 15 nodes | 30 nodes                 |
| ---------------------- | --------------------------------------------- | --------------------------- | ------------------------ |
| its width              | 4034                                          | 32                          | 79                       |
| its outline            | 4400                                          | over 1500 on 7 of 10 trees  | over the limit on all 10 |

An outline is one pair of numbers per level, so two layouts are rarely comparable and almost all are kept. Text stays fast because a part reports one or two numbers. So:

- **What a part reports must be small.** This is the test for what belongs under a choice.
- A tidy tree is a layout with no choices inside, written with constraints as in the proposal. The choice goes around it: one label width for the whole tree, one tree per width, keep the best. That is exact, costs one tree per width, and gives labels that match each other.

## The cost

A cost is a list of numbers, added place by place and compared in order.

| Hook                                                          | Charged when                     | In PEP                 |
| ------------------------------------------------------------- | -------------------------------- | ---------------------- |
| `extend({ from, to, room })`                                  | a row grows                      | `text(column, length)` |
| `row({ end, ...sums, room, fill, depth, last, broke, prev })` | a row ends                       | `nl(indent)`           |
| `box({ width, height, room, tall, scale, root })`             | a box is done, and the whole one |                        |

`fill` is how far the row's springs moved. `broke` is the break that ended it. `carry(row)` charges nothing: what it returns is `prev` for the next row. `sums` names more numbers to add up along a row.

| Objective      | `extend`                                                      | `row`                              | `box`                         |
| -------------- | ------------------------------------------------------------- | ---------------------------------- | ----------------------------- |
| PEP            | squared overflow                                              | 1                                  |                               |
| Railroads      | squared overflow                                              | 16 ^ depth                         | height of the whole           |
| Even paragraph | squared overflow                                              | squared empty room, 0 for the last |                               |
| Knuth-Plass    | overflow past what can shrink, squared                        | demerits                           |                               |
| Typst          | 1 when a row can no longer shrink enough, no growing after it | its cost                           |                               |
| Charts         | overflow                                                      |                                    | overflow in height, the scale |

For charts, the prices in the description come first and then the largest scale. `chart({ worth })` weighs the scale against the prices instead, which is better in practice: with prices first, a label on one row can win with bars of almost no length.

The proposed default is now the largest scale first, then the fewest new rows, then the earlier alternative (`worth: (s) => times(-1, s)`, with rows and order in the later places of the cost). It needs no prices. It is checked against the list of trades on the nine bar charts in `figures.mjs`. A percent price was tried before it and dropped: its unit was hidden, and none of the nine charts changed without it.

Code needs no `br` from the user. A broken call is a column, with whatever follows it passed down to its last row. That gave the same text as `br` on 1794 of 1794 random calls that fit. On 206 that overflow, 106 differ; overflow is charged again for each nested box. The same shows in `wrap` against its long form (every way to break, listed): with each row in a box, 1387 of 1387 that fit agree and 0 of 113 that overflow; with rows as plain text, all 1500 agree.

The syntax for a loose gap is `atLeast(n)`, a bound and nothing more. The size a gap would like to be is in the cost, `Cost.badness({ ideal })`. `badnessFrom` in `costs.mjs` is that term: the solver is told only the least size of each gap. The paragraph breaks into the same rows at 97 of 97 widths from 120 to 600 px (`cost-terms.mjs`).

What is best is a list of terms (`inOrder` in `costs.mjs`), with no rule outside it but the order of the alternatives on a tie. `cost-terms.mjs` draws the 22 solver pictures of the page with the lists and with the costs they replace: all 22 are the same.

A cost may promise two things, which only make the search faster:

- `monotone`: growing never costs less further right, and a smaller row or box never costs more. PEP asks for the first.
- `nonneg`: the first number is never negative. The solver then looks for a layout with none of it first, and allows more only if there is none. The answer is still the best. This does the work of PEP's width limit without giving up on overflow.

## Speed

- **Two layouts are compared only on what something later reads.** For text that is where they leave off. Heights count only if a cost or a box reads them.
- **The last part of a box ends its row**, so where it leaves off is forgotten. This made Knuth-Plass about 10 times faster.
- **A part is remembered only where two ways to it can meet**, which is after another part.
- **Long text is solved from the inside out**, so it needs no larger stack.

| Case                                    | Time            |
| --------------------------------------- | --------------- |
| the bar charts in `bars.svg`            | 0 to 4 ms       |
| Knuth-Plass, a hyphenated paragraph     | 10 ms           |
| even paragraph, 100 / 1000 / 5000 words | 6 / 71 / 484 ms |
| railroad, 180 parts                     | 6 to 71 ms      |
| nested call, 128 leaves                 | 240 ms          |
| waffle, 73 cells, the largest cell      | 0.2 to 0.4 s    |
| largest type that fits, 10 to 50 words  | 60 ms           |

Waffles and wide nested calls are the slow cases.

## Checks

`checks.mjs` and `scale-check.mjs`:

- PEP's cost: best on 3000 of 3000 random texts, 1213 of which must overflow.
- Railroads: best on 1500 of 1500, against the paper's definition, and 500 of 500 for its three goals in each of three orders.
- 3000 random mixes of all six parts with random costs, against a listing of every layout that shares no code with the solver: all best.
- 1000 random mixes with data-sized parts and boxes with their own scale. At 7 scales each, the function agreed with the same description with its sizes fixed at that scale.
- Labels inside or after bars: 1500 of 1500, as a function and as a box with its own scale. Labels that wrap or turn: 1500 of 1500.
- Even paragraph 300 of 300, height at every width 300 of 300, waffles 5 of 5, largest type 40 of 40.

The random numbers in earlier versions repeated after about ten thousand, so those checks tried far fewer different cases than they said. With a better generator, three small faults showed up and were fixed.

## Knuth-Plass, against TeX

`knuthPlass()` in `costs.mjs` is TeX's cost: badness from how far the glue stretches or shrinks, in TeX's integer arithmetic, the line and hyphen penalties, and the extra demerits for two hyphenated lines in a row, a hyphen before the last line, and a tight line next to a loose one. A paragraph is a row of words with TeX's glue and hyphens as choices between them, and a spring at the end, which is what makes the last line free.

LuaTeX measured and broke 400 paragraphs of these docs at 90 to 430 pt, hyphenated by TeX, with its first pass (no hyphens) turned off:

|                      | tolerance 200 | tolerance 10000 |
| -------------------- | ------------- | --------------- |
| TeX could set it     | 185           | 395             |
| same total demerits  | 185           | 395             |
| same lines           | 183           | 393             |
| TeX could not set it | 215           | 5               |
| overflow, TeX        | 11328 pt      | 92.3 pt         |
| overflow, here       | 89.1 pt       | 89.1 pt         |

- The two that differ in lines have equal demerits.
- When one candidate is left to end a paragraph, TeX adds nothing for the last line (13 of the 185 at tolerance 200). The comparison allows for it. It cannot change the lines.
- At tolerance 200 TeX prefers an overfull line to one looser than the tolerance. Here overflow is counted first and looseness second, so the two want different things there. Tolerance 10000 is the fair comparison.
- About 10 ms a paragraph, 40 ms at most.

This table is from the version before the rewrite into six parts. `knuth-plass.mjs` runs the first 30 paragraphs, and those give the same result now (42 of 42 that TeX could set). To make the data again, run `luatex -interaction=batchmode knuth-plass.tex`, then `read-tex.py`.

Not covered: TeX's `looseness`, lines of different lengths, emergency stretch, and breaking pages.

## Typst's cost, against Typst

`typst()` in `costs.mjs` is the cost in Typst's source. Beside stretch and shrink it asks for two sums: the number of spaces (to share out stretching past the limit), and the number of places the row could have broken (a last row without any is a lone word).

Typst 0.14.2 broke 900 paragraphs of these docs at 40 to 380 pt, a quarter of them without hyphenation. Kerning, ligatures and hanging punctuation were off, so that a word is as wide as its letters.

- 896 have the same lines, 21 of which have a row that runs over. One more has the same cost.
- 3 differ, and there the lines found here cost less by this reading of Typst's cost. Replaying Typst's two passes from its source gives the lines found here and not Typst's, so something in Typst is not understood yet.
- Typst charges the same for any row that runs over. By that cost alone, one row holding the whole paragraph is the cheapest. Typst avoids it in its search, which drops a row at the first break after it runs over. Here that rule is part of the cost.

These counts are also from before the rewrite. `typst.mjs` runs the first 60 paragraphs, and all 60 have the same lines now. `read-typst.py` makes the data.

## Space between labels

A wrapped label is hard to read when the next label is as close as its own second row. The space between two things should be clearly larger than the space inside either.

This needs no new cost. The bars share the height in equal bands, and the spec says how far apart labels must be. A label that would come closer does not fit its band, so the wrap is not a candidate. In `bars-sideways.svg`, at 180 px tall, five labels wrap when labels may be 2 px apart, and none when they must be 10 px apart. At 240 px tall there is room for both, and the wrapped layouts come back.

A softer version is a price that grows as the space shrinks, like glue. It allows a tight label when the longer bars are worth it.

## A choice layer over other solvers

`bestFit` needs two answers from whatever lays out an alternative:

1. **Given this start and this much room, what do you take up?** A size, an exit, and a cost.
2. **What of yours can the outside see?** Everything seen has to be in that answer.

The solver of an alternative can then be anything:

| Solver                         | Finds                                     | Under a choice                       |
| ------------------------------ | ----------------------------------------- | ------------------------------------ |
| GoFish's boxes and constraints | the one layout the constraints fix        | its box is the answer                |
| Numerical (Penrose, L-BFGS)    | a low-energy layout, maybe not the lowest | its box, with its energy as the cost |
| `bestFit`                      | the cheapest combination of alternatives  | its kept layouts are the answer      |

`checks.mjs` has a small case of the second row: labels pushed apart by gradient descent, on one row or two, with `bestFit` picking by energy.

The choice is exact when a part affects the rest only through its answer. Three things break that:

- **A constraint that crosses the choice**, such as aligning something inside an alternative with something outside. The aligned position has to join the answer, and the kept lists grow with each one.
- **A shared scale.** Handled by choosing between functions of the scale, as above.
- **A numerical solver outside the choice.** It needs smooth changes and a choice jumps. Choosing first and polishing after works, but is not exact.

## Overflow, measured again

`pep-compare.mjs` ports PEP's resolver. "Best" means equal to the best cost found by listing every layout. The limit is PEP's default, 1.2 times the room.

| Documents that must overflow | paper's rule | real code | no limit |
| ---------------------------- | ------------ | --------- | -------- |
| random, 1938                 | 752          | 1691      | 1938     |
| nested calls, 549            | 98           | 380       | 549      |

All 3013 documents that fit were best with the limit too. With no limit, a narrow 128-leaf call took 35 thousand steps in place of 5 thousand, 13 ms in all. The paper reports 0.06 s to 0.9 s on RandOver1k and 0.4 s to 16.6 s on RandOver10k when the limit goes from 100 to 1000.

## Not done

1. **Choices inside layouts that pack by outline**, on purpose. See the section on tidy trees.
2. **Costs in a data-sized row must be made of lines.** A squared cost is refused with an error.
3. **Two scales that depend on each other**, such as x and y in one chart, and rounding an axis to nice numbers. A box has one scale.
4. **GoFish itself.** Its functions of the scale (`solver/pwl.ts`) are made for sums and maxes, which have no jumps. A choice has them.
5. Railroad loops that run right to left, rows that stretch to the full width, collapsing brackets, and alignment choices.
6. **Syntax** is proposed on the first tab of `../index.html` and is not signed off. `page.mjs` writes that page and `figures.mjs` draws its pictures.

## Wraps inside wraps

`nested-check.mjs` nests wrapping rows, each a block, under one cost, and compares with a listing of every way to break that shares no code with the solver. All 2000 random cases (words one row tall, no scale) have the fewest rows that fit. Settling each inner wrap by itself first is worse, or does not fit, in 138 of them, so the joint choice matters.

The solver can also let an inner row read on, as PEP's concatenation does: what follows goes after its last word, and its new rows start under its first word. The syntax has no way to say this. It is not the same as one flat list, where new rows start at the left edge (1257 of 2000 had the same cost).
