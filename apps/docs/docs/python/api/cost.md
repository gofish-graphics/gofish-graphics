---
title: Cost
---

# Cost

The `Cost` family holds the terms of a `cost`, which says what is best for the
[`best_fit`](/python/api/operators/best-fit) choices and the wraps in a chart or
a layer. A cost is a list of terms, compared in order: a later term only breaks
the ties of the ones before it.

```python
from gofish import Cost, Slack, at_least, chart, spread, text

chart(words, axes=False, cost=[Cost.badness(ideal=6)]).flow(
    spread(dir="x", spacing=at_least(4), slack=Slack.even(), wrap=True)
).mark(text(text="word")).render(w=300, h=200)
```

## Signature

```python
chart(data, cost=[term, ...])
layer([...], cost=[term, ...])

Cost.overflow  # or Cost.overflow()
Cost.largest  # or Cost.largest()
Cost.rows  # or Cost.rows()
Cost.badness(ideal=...)
Cost.depth  # or Cost.depth()
Cost.height  # or Cost.height()
```

A chart or a layer with no `cost` is settled with what is around it. A render
with none is settled by `[Cost.overflow(), Cost.largest(), Cost.rows()]`.

A term is a plain dict, `{"kind": ..., **params}`. The family is also a module
of its own:

```python
from gofish import Cost
from gofish.cost import rows  # the same function as Cost.rows
```

## Members

| Member                    | Charges                                                                                                   |
| ------------------------- | --------------------------------------------------------------------------------------------------------- |
| `Cost.overflow()`         | The pixels each row runs past the width it is given, each box past its height, and labels over each other |
| `Cost.largest()`          | Less for a larger scale: longer bars, a larger `fr`, larger cells                                         |
| `Cost.rows()`             | 1 for each new row                                                                                        |
| `Cost.badness(ideal=...)` | How far the loose gaps of a row are from `ideal` pixels, as TeX charges for the lines of a paragraph      |
| `Cost.depth()`            | 16 for a row inside one block, 256 for one inside two, and so on                                          |
| `Cost.height()`           | The height of the layout                                                                                  |

## `Cost.badness()`

::: gofish-ref Cost.badness
:::

A tight row is measured against how far its gaps can shrink, down to their
[`at_least(n)`](/python/api/core/lengths#at-least), and a loose row against half
of `ideal`. The last row is free to be short. The numbers are Knuth and Plass's.

A term of your own is [JavaScript only](/js/api/cost#a-term-of-your-own).
Anything else in `cost` raises `TypeError`.

## See also

- [`best_fit`](/python/api/operators/best-fit)
- [`Slack`](/python/api/slack), where the room a row does not need goes
