# bestFit: one rule for text and railroad diagrams

Working note, 2026-12-23, third version. Not signed off. The prototypes run with `node --stack-size=50000`.

Read for this version: _A Pretty Expressive Printer_ (PEP, Porncharoenwase, Pombrio and Torlak, OOPSLA 2023, arXiv 2310.01530) with its Racket and OCaml code, and _Automatic Layout of Railroad Diagrams_ (Chiplunkar and Pit-Claudel, ECOOP 2026, arXiv 2509.15834) with its Scala code.

## The rule

A part has a box, an entry and an exit. In a sequence, the entry of the next part goes at the exit of the part before it.

- Text exits at the end of its last line.
- A wrapped railroad sequence exits at the right edge, on its last row.
- A railroad branch exits at the right edge, level with where it was entered.

`bestFit` keeps every layout of a part that no other layout beats, for each column the part can start at. That is PEP's method, with the box and the exit added to what is compared.

## The cost

A generic version of PEP's cost factory. A cost is a list of numbers, added place by place and compared in order, charged at three moments:

| Hook                                      | Charged when                   | In PEP                   |
| ----------------------------------------- | ------------------------------ | ------------------------ |
| `extend({ from, to, room })`              | a row grows                    | `text(column, length)`   |
| `row({ end, room, height, depth, last })` | a row closes                   | `nl(indent)`             |
| `option(i)`                               | a choice takes alternative `i` | (`cost` in the document) |

PEP's `nl` sees only the indent of the next line. Here `row` also sees how the closed row ended, how tall it was and how deeply it is nested. Railroads need the height and depth, and even paragraphs need the end.

| Objective                            | `extend`         | `row`                                                     |
| ------------------------------------ | ---------------- | --------------------------------------------------------- |
| PEP                                  | squared overflow | 1                                                         |
| Railroads (the paper's wrap penalty) | squared overflow | 16 ^ depth, then height                                   |
| Even paragraph                       | squared overflow | squared empty room, 0 for the last row                    |
| Waffle                               | none             | none: each grid carries its own cost, minus the cell size |
| `firstFit`                           | overflow         | none, with `option: i => [i]` second                      |

**What the solver keeps.** Two layouts of a part are compared only on what something later reads: the exit, then the right edge if a wrap or branch is present, then heights if the cost reads them. For text under PEP's cost only the exit is left, which is PEP's own rule. On the 128-leaf call it keeps at most 5 layouts of a part.

**What a cost may promise.** `monotone` says that growing never costs less further right, and that closing a shorter row never costs more. PEP requires the first of these. A cost that does not promise it, such as the even paragraph, is still solved exactly, but slowly.

## Checks

`generic-cost.mjs`, about 20 s:

- PEP's cost: best on 3000 of 3000 random texts, 1443 of which must overflow.
- Railroad cost: best on 1500 of 1500 small diagrams, against listing every wrap and scoring it by the paper's definition of the wrap penalty.
- Even paragraph: equal to the textbook method on 300 of 300.
- 3000 random costs, half without the promise: pruning never lost the best layout.
- Speed: a 128-leaf call takes about 80 ms. Railroads of 100 parts took 2 to 21 ms. Of three with 180 parts, one took 23 ms, one 1 s, and one was stopped at 2 s. A 100-word even paragraph took 9 s, which a method made for paragraphs does in milliseconds.

Not matched in the railroad paper: its preference for wider content, and its order between the three goals, which it leaves open. Its shipped local score reads how wide a part would be with no wrapping at all, and that is an estimate this solver does not need.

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
- **A shared scale.** The size of a data-sized part depends on the scale, and the scale on every part. The scale has to be an input, like the start column.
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
3. Data-sized parts, whose width depends on the scale.
4. Nothing is drawn yet.

`boxes.mjs` is from the first version: least height at every width at once, for plain boxes. It is still the shape `measure` would want.
