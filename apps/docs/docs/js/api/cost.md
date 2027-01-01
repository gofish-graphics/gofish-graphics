---
title: Cost
---

# Cost

The `Cost` family holds the terms of `minimize`, which says what is best for the
[`bestFit`](/js/api/operators/best-fit) choices and the wraps in a chart or a
layer. `minimize` is a list of terms, compared in order: a later term only breaks
the ties of the ones before it.

::: gofish example:justified-paragraph
:::

## Signature

```ts
chart(data, { minimize: [term, ...] });
layer({ minimize: [term, ...] }, [...]);

Cost.overflow; // or Cost.overflow()
Cost.overlap; // or Cost.overlap()
Cost.shrink; // or Cost.shrink()
Cost.rows; // or Cost.rows()
Cost.badness({ ideal });
Cost.depth; // or Cost.depth()
Cost.height; // or Cost.height()
```

A chart or a layer with no `minimize` is settled with what is around it. A render
with none is settled by
`[Cost.overflow(), Cost.overlap(), Cost.shrink(), Cost.rows()]`.

A cost charges for everything drawn in the chart or layer it is stated on, also for
what a chart or a layer inside it settled by a `minimize` of its own.

A term of the family is a plain object, `{ kind, ...params }`, which is also its
wire form. The family is also a module of its own:

```ts
import { Cost } from "gofish-graphics";
import { rows } from "gofish-graphics/cost"; // the same value as Cost.rows
```

## Members

| Member                    | Charges                                                                                                                 |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `Cost.overflow()`         | The pixels each row runs past the width it is given, each box past its height, and what is drawn past the render's size |
| `Cost.overlap()`          | The area, in square pixels, that labels cover each other by, with the least space they ask for between them             |
| `Cost.shrink()`           | More for a smaller scale: shorter bars, a smaller `fr`, smaller cells                                                   |
| `Cost.rows()`             | 1 for each new row                                                                                                      |
| `Cost.badness({ ideal })` | How far the loose gaps of a row are from `ideal` pixels, as TeX charges for the lines of a paragraph                    |
| `Cost.depth()`            | 16 for a row inside one block, 256 for one inside two, and so on                                                        |
| `Cost.height()`           | The height of the layout                                                                                                |

The labels are those of [`firstFit`](/js/api/operators/first-fit#the-check): the axes'
tick and category labels, and the text of `.label()`.

## `Cost.shrink()`

A scale is the pixels one unit of the data takes, or one `fr`. Each scale is charged
`-log(scale)`, so scales are compared by ratio: type at half its size costs as much as
bars at half their length.

A scale that `x` and `y` share, e.g., of an `fr` with an `aspectRatio`, is charged
once, and what is inside a part it sizes is not charged again. The same goes for the
scale of the parts of a wrap. Any other scale is charged unless all it sizes are boxes
whose content finds a scale of its own on that axis, e.g., type as large as fits its
box.

## `Cost.badness()`

::: gofish-ref Cost.badness
:::

A tight row is measured against how far its gaps can shrink, down to their
[`atLeast(n)`](/js/api/core/lengths#at-least), and a loose row against half of
`ideal`. The last row is free to be short. The numbers are Knuth and Plass's.

## A term of your own

A term is an object with a `row` function, a `box` function, or both. `row` is
called when a row ends, `box` when a box is done, and each returns a number,
less for better. The charges of all the rows and boxes are added up.

```ts
// Nothing for a square panel, and more the further a panel is from square.
const square = {
  box: ({ root, width, height }) =>
    root ? 0 : Math.abs(Math.log(width / height)),
};

layer({ minimize: [Cost.overflow(), Cost.overlap(), square] }, [
  bestFit([
    spread({ dir: "x", spacing: 24 }, lakes.map(panel)),
    spread({ dir: "y", spacing: 24 }, lakes.map(panel)),
  ]),
]);
```

A row is a row of a wrapped spread or text, or a child of a spread along y:

| Field   | What it is                                                                 |
| ------- | -------------------------------------------------------------------------- |
| `end`   | Where the row ends, from the left edge of the box it is in, in pixels      |
| `room`  | The width of that box, `Infinity` where nothing gives it one               |
| `gaps`  | How many of its gaps are loose                                             |
| `least` | The least sizes of its loose gaps, added up                                |
| `depth` | How many blocks it is inside                                               |
| `last`  | Whether it is the last row of its block                                    |
| `prev`  | What the term's `carry(row)` returned for the row before it, if it has one |

A box is the whole layout, a chart, a layer, or anything that finds a scale of
its own. `box` is also called for the boxes inside a chart or a layer with a
`minimize` of its own, and `row` for the rows there:

| Field             | What it is                                                                                                                  |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `width`, `height` | How large what is in it is, in pixels                                                                                       |
| `room`, `tall`    | The width and the height it is given, `undefined` where it is given none                                                    |
| `scale`           | Pixels for one unit of its data or for `fr(1)`, `undefined` if it has none that [`Cost.shrink()`](#cost-shrink) charges for |
| `root`            | Whether it is the box `minimize` is stated on, or the whole render                                                          |
| `past`            | The pixels drawn past the render's size that none of the sizes above says                                                   |
| `overlap`         | The area its labels cover each other by, in square pixels                                                                   |

A term with functions has no IR form, so it is JS only.

## See also

- [`bestFit`](/js/api/operators/best-fit)
- [`Slack`](/js/api/slack), where the room a row does not need goes
