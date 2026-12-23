# bestFit: one rule for text and railroad diagrams

Working note, 2026-12-23, eighth version. Not signed off. The prototypes run with `node --stack-size=50000`.

Read for this version: _A Pretty Expressive Printer_ (PEP, Porncharoenwase, Pombrio and Torlak, OOPSLA 2023, arXiv 2310.01530) with its Racket and OCaml code, and _Automatic Layout of Railroad Diagrams_ (Chiplunkar and Pit-Claudel, ECOOP 2026, arXiv 2509.15834) with its Scala code.

## The rule

A part has a box, an entry and an exit. In a sequence, the entry of the next part goes at the exit of the part before it.

- Text exits at the end of its last line.
- A wrapped railroad sequence exits at the right edge, on its last row.
- A railroad branch exits at the right edge, level with where it was entered.

`bestFit` keeps every layout of a part that no other layout beats, for each column the part can start at. That is PEP's method, with the box and the exit added to what is compared.

## The cost

A generic version of PEP's cost factory. A cost is a list of numbers, added place by place and compared in order, charged at four moments:

| Hook                                                            | Charged when                                    | In PEP                   |
| --------------------------------------------------------------- | ----------------------------------------------- | ------------------------ |
| `extend({ from, to, room })`                                    | a row grows                                     | `text(column, length)`   |
| `row({ end, ...sums, room, height, depth, last, broke, prev })` | a row closes                                    | `nl(indent)`             |
| `option(i)`                                                     | a choice takes alternative `i`                  | (`cost` in the document) |
| `box({ width, height, room, tall, root })`                      | a box is done: every cell, and the whole layout |                          |

A cost names what it wants added up along a row, for example `sums: ["stretch", "shrink"]`. Any item, gap or break can carry those numbers, and rows arrive with their totals. The solver knows none of the names. It knows only `end`, because placing the next part needs it.

`broke` is what the break that closed the row says about itself, such as a hyphen's penalty. `carry(row)` charges nothing: it returns a small summary that the next row gets as `prev`.

PEP's `nl` sees only the indent of the next line. Here `row` also sees how the closed row ended, how tall it was and how deeply it is nested. Railroads need the height and depth, and even paragraphs need the end.

| Objective                            | `extend`                                                            | `row`                                                                    |
| ------------------------------------ | ------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| PEP                                  | squared overflow                                                    | 1                                                                        |
| Railroads (the paper's wrap penalty) | squared overflow                                                    | 16 ^ depth, then height                                                  |
| Even paragraph                       | squared overflow                                                    | squared empty room, 0 for the last row                                   |
| Knuth-Plass                          | overflow past what can shrink, squared                              | demerits, from stretch, shrink, `broke` and `prev`                       |
| Typst                                | 1 when a row can no longer shrink enough, and no growing after that | its cost, from `stretch`, `shrink`, `spaces`, `gaps`, `broke` and `prev` |
| Waffle                               | none                                                                | none: each grid carries its own cost, minus the cell size                |
| `firstFit`                           | overflow                                                            | none, with `option: i => [i]` second                                     |

**What the solver keeps.** Two layouts of a part are compared only on what something later reads: the exit, then the right edge if a wrap or branch is present, then heights if the cost reads them. For text under PEP's cost only the exit is left, which is PEP's own rule. On the 128-leaf call it keeps at most 5 layouts of a part. Layouts whose `carry` differs are kept apart.

**What a cost may promise.** Both promises only make the search faster.

- `monotone`: growing never costs less further right, and closing a shorter row never costs more. PEP requires the first of these. Even paragraphs and Knuth-Plass do not promise it.
- `nonneg`: the first number charged is never negative. The solver then looks for a layout with no overflow first, and allows more only if there is none. Every layout it refused costs more than the one it returns, so the answer is still the best. This does the work of PEP's width limit without giving up on overflow.

## Knuth-Plass, against TeX

`knuthPlass()` in `solver.mjs` is TeX's cost: badness from how far the glue stretches or shrinks, in TeX's integer arithmetic, the line and hyphen penalties, and the extra demerits for two hyphenated lines in a row, a hyphen before the last line, and a tight line next to a loose one. A paragraph is a `wrap` with TeX's glue and hyphens in its gaps.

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
- About 5 ms a paragraph, 43 ms at most.

`knuth-plass.mjs` runs the first 30 paragraphs. To make the data again, run `luatex -interaction=batchmode knuth-plass.tex`, then `read-tex.py`.

Not covered: TeX's `looseness`, lines of different lengths, emergency stretch, and breaking pages.

## Typst's cost, against Typst

`typst()` in `solver.mjs` is the cost in Typst's source. It asks for four sums: stretch, shrink, the number of spaces (to share out stretching past the limit), and the number of places the row could have broken (a last row without any is a lone word).

Typst 0.14.2 broke 900 paragraphs of these docs at 40 to 380 pt, a quarter of them without hyphenation. Kerning, ligatures and hanging punctuation were off, so that a word is as wide as its letters.

- 896 have the same lines, 21 of which have a row that runs over. One more has the same cost.
- 3 differ, and there the lines found here cost less by this reading of Typst's cost. Replaying Typst's two passes from its source gives the lines found here and not Typst's, so something in Typst is not understood yet.
- Typst charges the same for any row that runs over. By that cost alone, one row holding the whole paragraph is the cheapest. Typst avoids it in its search, which drops a row at the first break after it runs over. Here that rule is part of the cost.

`typst.mjs` runs the first 60 paragraphs. `read-typst.py` makes the data.

## Checks

`generic-cost.mjs`:

- PEP's cost: best on 3000 of 3000 random texts, 1443 of which must overflow.
- Railroad cost: best on 1500 of 1500 small diagrams, against listing every wrap and scoring it by the paper's definition of the wrap penalty.
- The railroad paper's three goals (fewer and shallower wraps, wider content, lower height), in three different orders: best on 500 of 500 each.
- Even paragraph: equal to the textbook method on 300 of 300.
- 3000 random costs, half without the promise: pruning never lost the best layout.
- Speed: a 128-leaf call takes about 90 ms. Railroads of 180 parts took 3 to 67 ms; before `nonneg`, one of three was stopped at 2 s. An even paragraph of 100 words went from 9 s to 2 ms.

The railroad paper also ships a local score, which guesses from how wide a part would be with no wrapping. It is a way of searching and not a goal, so it is not here.

## One scale for the whole chart

In a chart, sizes depend on the data scale, and the scale on the room that is left. So a layout is not one size. **It is a function from where it starts, its room and the scale to its best sizes and costs, and `bestFit` chooses between functions.** Text is the case with no data-sized part. Today's GoFish is the case with no choices.

`solver.mjs` is one solver for all of it: text that flows, paragraphs, railroads, boxes and charts. A length is a number, or a line in the scale. A layout holds on a range of scales. Two rules do the work:

- **At any one scale, keep the layouts worth having.** Sizes are lines, so one layout beats another on a single range of scales, and the comparison is exact.
- **Where a `max` changes sides, the range is cut.** This includes "does it fit". A label that needs 90 in a bar of 24 per unit fits from scale 3.75 up.

A cost is written once, with `plus`, `minus`, `times` and `max`, and the solver finds the pieces. With no data-sized part these are plain arithmetic, so the costs of TeX and Typst did not change.

`scale-check.mjs`:

- 500 random descriptions that mix flowing text, railroads, wraps, boxes and choices, with data-sized parts and random costs. At 7 scales each, the function agreed with the same description with its sizes fixed at that scale, for all 500. Something fits at 1708 of those 3500 scales.
- Labels inside or after their bars: the same as trying every combination on 1500 of 1500 random charts, and the same least cost at all 35400 scales tried.
- Labels that wrap or turn, and a label column that takes room from the bars: 1500 of 1500.
- Waffles with the cell size as the scale: the largest cell at all 5 sizes, 0.2 s each. The largest type that fits a box: 40 of 40, about 130 ms each.

The older checks (PEP, railroads, TeX, Typst, random costs) give the same results as before the merge, somewhat slower.

Not done yet:

- **Costs in a data-sized row must be made of lines.** A squared cost is refused with an error.
- **Two data scales at once**, and rounding the axis to nice numbers.
- **Jumps in GoFish.** Its functions (`solver/pwl.ts`) are made for sums and maxes, which have no jumps. A choice has them.

## Space between labels

A wrapped label is hard to read when the next label is as close as its own second row. The space between two things should be clearly larger than the space inside either.

This needs no new cost. The bars share the height in equal bands, and the spec says how far apart labels must be. A label that would come closer does not fit its band, so the wrap is not a candidate. In `bars-sideways.svg`, at 180 px tall, five labels wrap when labels may be 2 px apart, and none when they must be 10 px apart. At 240 px tall there is room for both, and the wrapped layouts come back.

A softer version is a price that grows as the space shrinks, like glue. It allows a tight label when the longer bars are worth it.

## Glue, fr and tidy trees

A line of text is a scope with a scale of its own. Each gap is a length in that scale: natural size plus stretch times the scale. The line's scale is the one that makes the sum equal the room. That is what `fr` does in a row, and what the data scale does in a chart. Knuth-Plass adds two things: gaps shrink at a different rate than they stretch, which is a function with a bend at 0, and the cost is read from the line's scale.

A tidy tree does it too. When two subtrees touch and are pushed apart, the siblings between them share the extra space equally: gaps of 1, stretched to fill. This matched d3's tree on 1000 of 1000 random trees with one contact, 704 of which were pushed (`tidy-check.mjs`). What differs is where the room comes from. In text it is given. In a tree it is where the outlines of the two subtrees touch, which needs an outline and not only a width.

So there may be one kind of length: pixels, plus so much of the row's scale, plus so much of the chart's. In `solver.mjs` stretch and shrink are still numbers that only the cost reads, and nothing is placed with them.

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

`generic-cost.mjs` has a small case of the second row: labels pushed apart by gradient descent, on one row or two, with `bestFit` picking by energy.

The choice is exact when a part affects the rest only through its answer. Three things break that:

- **A constraint that crosses the choice**, such as aligning something inside an alternative with something outside. The aligned position has to join the answer, and the kept lists grow with each one.
- **A shared scale.** Handled by choosing between functions of the scale, as above.
- **A numerical solver outside the choice.** It needs smooth changes and a choice jumps. Choosing first and polishing after works, but is not exact.

## What was wrong in the first version

- **Speed.** It solved a part again for every different thing that could follow it, and nesting multiplies those. PEP describes the same blowup in Yelland's printer (its Figure 19). PEP sums a part up once per starting column, without looking at what follows. On nested calls with 128 leaves that is 140 thousand steps against 11 million.
- **Overflow.** The comparison was unfair to PEP. The first test always took the left alternative past the limit, as the paper's rules do. The real code takes the alternative with more line breaks (paper, Appendix C.5).

## Overflow, measured again

`pep-compare.mjs` ports PEP's resolver. "Best" means equal to the best cost found by listing every layout. The limit is PEP's default, 1.2 times the room.

| Documents that must overflow | paper's rule | real code | no limit |
| ---------------------------- | ------------ | --------- | -------- |
| random, 1938                 | 752          | 1691      | 1938     |
| nested calls, 549            | 98           | 380       | 549      |

All 3013 documents that fit were best with the limit too. With no limit, a narrow 128-leaf call took 35 thousand steps in place of 5 thousand, 13 ms in all. The paper reports 0.06 s to 0.9 s on RandOver1k and 0.4 s to 16.6 s on RandOver10k when the limit goes from 100 to 1000.

## Text and railroads together

`tips.mjs` mixes text parts, branches, wrapped sequences and choices, with parts of different heights. It matched listing every layout on 4000 of 4000 random mixes, 1341 of which must overflow. The listing uses the same placement rules, so this checks the search and not the drawing.

Made-up grammar diagrams of about 150 parts took 31 to 86 ms. The kept lists reached 1200 layouts there, so much larger diagrams may be slow.

The railroad paper's code tries every combination for a whole diagram, or picks each sequence's wrap with a local score. It names pretty printing as future work: "whether railroad layout can subsume pretty-printing".

## Not covered yet

1. Loops that run right to left, rows that stretch to the full width, collapsing brackets, and alignment choices.
2. Indenting from an outer left edge. PEP carries that edge as a second input.
3. Railroads and code are not drawn yet.

`boxes.mjs` is from the first version: least height at every width at once, for plain boxes. It is still the shape `measure` would want.
