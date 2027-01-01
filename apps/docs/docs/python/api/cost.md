---
title: Cost
---

# Cost

The `Cost` family holds the terms of `minimize`, which says what is best for the
[`best_fit`](/python/api/operators/best-fit) choices and the wraps in a chart or
a layer. `minimize` is a list of terms, compared in order: a later term only breaks
the ties of the ones before it.

```python
from gofish import Cost, Slack, at_least, chart, spread, text

chart(words, axes=False, minimize=[Cost.badness(ideal=6)]).flow(
    spread(dir="x", spacing=at_least(4), slack=Slack.even(), wrap=True)
).mark(text(text="word")).render(w=300, h=200)
```

## Signature

```python
chart(data, minimize=[term, ...])
layer([...], minimize=[term, ...])

Cost.overflow  # or Cost.overflow()
Cost.overlap  # or Cost.overlap()
Cost.shrink  # or Cost.shrink()
Cost.rows  # or Cost.rows()
Cost.badness(ideal=...)
Cost.depth  # or Cost.depth()
Cost.height  # or Cost.height()
```

A chart or a layer with no `minimize` is settled with what is around it. A render
with none is settled by
`[Cost.overflow(), Cost.overlap(), Cost.shrink(), Cost.rows()]`.

A cost charges for everything drawn in the chart or layer it is stated on, also for
what a chart or a layer inside it settled by a `minimize` of its own.

A term is a plain dict, `{"kind": ..., **params}`. The family is also a module
of its own:

```python
from gofish import Cost
from gofish.cost import rows  # the same function as Cost.rows
```

## Members

| Member                    | Charges                                                                                                                 |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `Cost.overflow()`         | The pixels each row runs past the width it is given, each box past its height, and what is drawn past the render's size |
| `Cost.overlap()`          | The area, in square pixels, that labels cover each other by, with the least space they ask for between them             |
| `Cost.shrink()`           | More for a smaller scale: shorter bars, a smaller `fr`, smaller cells                                                   |
| `Cost.rows()`             | 1 for each new row                                                                                                      |
| `Cost.badness(ideal=...)` | How far the loose gaps of a row are from `ideal` pixels, as TeX charges for the lines of a paragraph                    |
| `Cost.depth()`            | 16 for a row inside one block, 256 for one inside two, and so on                                                        |
| `Cost.height()`           | The height of the layout                                                                                                |

The labels are those of [`first_fit`](/python/api/operators/first-fit#the-check): the axes'
tick and category labels, and the text of `.label()`.

## `Cost.shrink()`

A scale is the pixels one unit of the data takes, or one `fr`. Each scale is charged
`-log(scale)`, so scales are compared by ratio: type at half its size costs as much as
bars at half their length.

A scale that `x` and `y` share, e.g., of an `fr` with an `aspect_ratio`, is charged
once, and what is inside a part it sizes is not charged again. The same goes for the
scale of the parts of a wrap. Any other scale is charged unless all it sizes are boxes
whose content finds a scale of its own on that axis, e.g., type as large as fits its
box.

## `Cost.badness()`

::: gofish-ref Cost.badness
:::

A tight row is measured against how far its gaps can shrink, down to their
[`at_least(n)`](/python/api/core/lengths#at-least), and a loose row against half
of `ideal`. The last row is free to be short. The numbers are Knuth and Plass's.

A term of your own is [JavaScript only](/js/api/cost#a-term-of-your-own).
Anything else in `minimize` raises `TypeError`.

## See also

- [`best_fit`](/python/api/operators/best-fit)
- [`Slack`](/python/api/slack), where the room a row does not need goes
