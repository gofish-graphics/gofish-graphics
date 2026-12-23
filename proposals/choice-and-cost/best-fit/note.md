# bestFit: one rule for text and railroad diagrams

Working note, 2026-12-23, second version. Not signed off. The prototypes run with `node --stack-size=50000`.

Read for this version: _A Pretty Expressive Printer_ (PEP, Porncharoenwase, Pombrio and Torlak, OOPSLA 2023, arXiv 2310.01530) with its Racket and OCaml code, and _Automatic Layout of Railroad Diagrams_ (Chiplunkar and Pit-Claudel, ECOOP 2026, arXiv 2509.15834) with its Scala code.

## The rule

A part has a box, an entry and an exit. In a sequence, the entry of the next part goes at the exit of the part before it.

- Text exits at the end of its last line.
- A wrapped railroad sequence exits at the right edge, on its last row.
- A railroad branch exits at the right edge, level with where it was entered.

`bestFit` keeps every layout of a part that no other layout beats, for each column the part can start at. That is PEP's method, with the box and the exit added to what is compared.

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

1. The railroad paper prefers less and shallower wrapping. Here the cost is squared overflow, then height.
2. Loops that run right to left, rows that stretch to the full width, collapsing brackets, and alignment choices.
3. Indenting from an outer left edge. PEP carries that edge as a second input.
4. Data-sized parts, whose width depends on the scale.
5. Nothing is drawn yet.

`boxes.mjs` is from the first version: least height at every width at once, for plain boxes. It is still the shape `measure` would want.
