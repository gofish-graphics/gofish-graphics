---
order: 86
---

# best_fit

A choice among alternatives that are all compared. The render draws the
alternative whose layout costs the least, by the
[`cost`](/python/api/cost) of the chart or layer around it.

```python
from gofish import best_fit, chart, rect, spread

chart(catch, axes={"x": True, "y": False}).flow(
    spread(by="species", dir="y", spacing=6)
).mark(
    rect(w="count").label(
        "species",
        placement=best_fit(["inset-left", "outset-right"], by="species"),
    )
).render(w=260, h=156)
```

A name is inside its bar where it fits there, and after the bar otherwise.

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

A cost is a list of terms. The first term is compared first, and a later term
only breaks the ties of the ones before it. When every term is a tie, the
earlier alternative is drawn. The default cost is
`[Cost.overflow(), Cost.largest(), Cost.rows()]`: nothing past its room, then
the largest scale, then the fewest rows.

A [`chart`](/python/api/core/chart) or a
[`layer`](/python/api/operators/layer) that states a `cost` settles the choices
and wraps inside it by that cost, and what is around it sees only the box that
results. One that states none is settled together with what is around it.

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
  laid out and compared, at most 64 of them. Past that the best of the ones laid
  out is drawn, with a warning.
- **One value, two places.** In Python a `best_fit` value used in two places
  is two choices, one per place ([#1485](https://github.com/gofish-graphics/gofish-graphics/issues/1485)).
