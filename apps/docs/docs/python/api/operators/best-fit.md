---
order: 86
---

# best_fit

A choice among alternatives that are all compared. The render draws the
alternative whose layout costs the least, by the
[`minimize`](/python/api/cost) of the chart or layer around it.

```python
from gofish import best_fit, circle, datum, layer, spread

circles = [circle(r=datum(n), fill="steelblue") for n in [46, 31, 24]]

layer([
    best_fit([
        spread(circles, dir="x", spacing=8),
        spread(circles, dir="y", spacing=8),
    ])
]).render(w=140, h=400)
```

At 140 by 400 pixels the circles are largest in a column. At 400 by 140 pixels
they are largest in a row. [`first_fit`](/python/api/operators/first-fit) draws
the row at both sizes, since a row of circles can shrink until it fits. In the
tall one the largest circle then has a radius of 28 pixels, not 70.

## Signature

```python
best_fit([alternative, ...], *, by=None) -> Choice
best_fit(values, make, *, by=None) -> Choice
```

`best_fit` returns a value. It goes where one of its alternatives would go, in
the same places as [`first_fit`](/python/api/operators/first-fit): a chart's
options, a mark position, an axis's `"label"` or its `"angle"`, and a label's
`placement`. Anywhere else it raises `TypeError`.

`best_fit(values, make)` is `best_fit([make(v) for v in values])`.

`by` names a field, as in
[`spread`](/python/api/operators/spread#path-aware-by). Marks with the same
value of the field share a decision. It is not a function in Python.

## Which alternative is best

`minimize` is a list of terms. The first term is compared first, and a later term
only breaks the ties of the ones before it. When every term is a tie, the
earlier alternative is drawn. The default is
`[Cost.overflow(), Cost.overlap(), Cost.shrink(), Cost.rows()]`: nothing past its
room, then no label over another, then the largest scale, then the fewest rows.

With the rows ahead of the scale, category labels slant where they would
otherwise wrap onto a second row and leave the bars longer:

```python
label = best_fit([{"wrap": True}, {"angle": -45}, {"angle": -90}])
chart(
    fish,
    minimize=[Cost.overflow(), Cost.overlap(), Cost.rows(), Cost.shrink()],
    axes={"x": {"label": label}},
)
```

A [`chart`](/python/api/core/chart) or a
[`layer`](/python/api/operators/layer) that states `minimize` settles the choices
and wraps inside it by its own terms. What is around it cannot change them, and is
charged for what is drawn there. One that states none is settled together with what is
around it.

## One decision per call {#one-decision-per-call}

Each call to `best_fit`, or to `first_fit`, is one decision. Where the call is
written says how many there are:

| Written                                              | Decisions                                                |
| ---------------------------------------------------- | -------------------------------------------------------- |
| `placement=best_fit(["inset-left", "outset-right"])` | one for the chart                                        |
| `placement=best_fit([...], by="species")`            | one for each species                                     |
| `.mark(best_fit([...]))`                             | one for the chart                                        |
| `.mark(best_fit([...], by="species"))`               | one for each species                                     |
| `.mark(lambda d: best_fit([...]))`                   | one for each mark, since the function is called for each |

A label's options are read while the chart is laid out, which does not wait for
Python, so they take no function: `placement=lambda d: ...` raises `TypeError`.
Use `by`.

## Notes

- **Wraps.** The `wrap` of a spread, a text and an axis `"label"` is a
  `best_fit` over every way to break the row, and is decided together with the
  other choices around it.
- **Many choices.** Rows, columns, labels beside bars and axis labels are
  settled together without laying out each combination. Where a choice cannot
  be settled that way, e.g., under a coordinate transform, the alternatives are
  laid out and compared, at most 64 of them for one
  `minimize`. Past that the best of the ones laid
  out is drawn, with a warning.
- **One value, two places.** In Python a `best_fit` value used in two places
  is two choices, one per place ([#1485](https://github.com/gofish-graphics/gofish-graphics/issues/1485)).
