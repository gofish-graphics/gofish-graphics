# bestFit: every node answers "what does it cost in this much room?"

Working note, 2026-12-23. Not signed off. Two small prototypes sit beside it: `boxes.mjs` and `text-flow.mjs` (run with `node`; the second needs `--stack-size=60000`).

## The idea

A node's answer is a function from the room it is given to the least it costs there. Composition works on those functions:

- `stack` adds the answers of its parts, each given the same room.
- `bestFit` takes the smaller answer at each room.
- `spread` shares the room between its parts.

There are two ways to share room, and they are different relations:

1. **Boxes.** Each part gets its own width, and the row is as tall as its tallest part. A box's answer is a staircase: the least height at each width. This is height for width, which `measure` also needs. Shape functions in chip floorplanning (Stockmeyer, 1983) are the same object, from memory; check before citing.
2. **Text flow.** The next part starts where the last line of the one before it ends. A part is solved together with what follows it, so the cost of the rest of the line is already known. Yelland's rfmt works in a similar way, with piecewise linear costs over the starting column, also from memory.

`wrap` is a `bestFit` at every gap: stay on this row, or start a new one at the left edge.

## Overflow

Cost is compared in order: total squared overflow first, then height or line breaks. The functions are defined for every room, including rooms that are too small, so overflow needs no fallback. A Pretty Expressive Printer (PEP) stops comparing alternatives past its computation limit.

## What was measured

- Boxes: 3000 random documents, compared with listing every layout. The staircase was exact at every width for all 3000.
- Text flow: 4000 random documents. Exact for all 4000, of which 1691 must overflow.
- A PEP-style solver written for this test, from memory of the paper, with its limit at 1.2 times the width: exact on all 2309 documents that fit, and on 774 of the 1691 that must overflow.
- Wrapping boxes, answering every width at once: 100 items 0.1 s, 200 items 1 s, 400 items 10 s. This is the simplest version.
- Text flow on nested calls with four choices each: 32 leaves 0.1 s, 128 leaves 14 s (11 million steps, where the PEP-style solver took 79 thousand). Too slow as written.

## Open

1. Text flow needs to be much faster. Too many (node, rest of line, room) triples are visited.
2. Flow with parts of different heights, where a tall part sits on a line that continues. Railroad diagrams need this. Neither prototype covers it.
3. Indenting from an outer left edge, and not from where the box starts, needs that edge as a second input.
4. Data-sized parts: their width depends on the scale, which is solved over the same room.
5. Costs must add up along a stack. The largest overflow, or balance across rows, does not.
