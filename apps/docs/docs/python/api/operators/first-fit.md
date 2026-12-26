---
order: 85
---

# first_fit

A choice among alternatives, tried in order. A spec with `first_fit` values
stands for the specs you get by replacing each `first_fit(...)` with one of
its alternatives, its straightline specs. The render draws the first
straightline spec whose layout passes the check.

```python
import math
from gofish import chart, first_fit, line

visits = [
    {"day": day, "visitors": round(120 + 40 * math.sin(day / 3))}
    for day in range(28)
]

chart(
    visits, first_fit([dict(w=360, h=180, axes=True), dict(axes=False)])
).mark(line(x="day", y="visitors")).render(w=200, h=60)
```

At 200 by 60 pixels the chart with axes does not fit, so the chart without
axes is drawn.

## Signature

```python
first_fit([alternative, ...], *, by=None) -> Choice
first_fit(values, make, *, by=None) -> Choice
```

`first_fit(values, make)` is `first_fit([make(v) for v in values])`. `by` names
a field: marks with the same value of it share a decision.

`first_fit` returns a value. It goes where one of its alternatives would go:

| Where                            | Example                                                              |
| -------------------------------- | -------------------------------------------------------------------- |
| A chart's options                | `chart(data, first_fit([dict(axes=True), dict(axes=False)]))`        |
| A mark position                  | `.mark(first_fit([rect(h="n").label("caption"), rect(h="n")]))`      |
| `axes[<axis>]["label"]`          | `axes={"x": {"label": first_fit([{"angle": 0}, {"hidden": True}])}}` |
| `axes[<axis>]["label"]["angle"]` | `axes={"x": {"label": {"angle": first_fit([0, 45, 90])}}}`           |
| A label's `placement`            | `.label("name", placement=first_fit(["center", "outset-top"]))`      |

A chart's options are passed as the second argument, a `first_fit` of dicts
of `chart` keywords, in place of keyword options. A mark position is a
chart's `.mark(...)`, a child of a combinator such as
[`layer`](/python/api/operators/layer), or a tier of `.layer(...)`. A list
with no alternatives raises `ValueError`.

In any other option, such as a mark's `h` or a spread's `spacing`, a `first_fit`
raises `TypeError`. Hiding the labels of a number axis is an error,
so a choice with such an alternative is one at every size.

A relational mark that connects a chart's items (a `line` or a `ribbon`
that a chart fuses with its items) cannot be an alternative of
`.mark(first_fit([...]))`: it is an error. A choice between whole charts can hold
one: `layer([first_fit([chart(...), chart(...)])])`. The same holds for a `cut`
mark, which draws several nodes. When a chart has a `.layer(...)` after
`.mark(first_fit([...]))`, its alternatives must all have the same `.name(...)`
or none.

## The check

A straightline spec passes when its laid-out result:

- draws nothing past the size it is given, and
- has no two labels that overlap. Labels are the axes' tick and category
  labels and the text of `.label()`. Two labels overlap when they come closer
  than 2 pixels, or than their `spacing`.

Both are what [`Cost.overflow()` and `Cost.overlap()`](/python/api/cost#members)
charge for, so the check is that both are 0.

## Order

With one choice, its alternatives are tried in order. With several, the
choice written later gives way first: for `first_fit([a, b])` followed by
`first_fit([x, y])`, the straightline specs are tried as `a x`, `a y`, `b x`,
`b y`. A chart's options are written before its flow and its mark. A choice
inside an alternative of another is tried only with that alternative.

Each call to `first_fit` is one decision. With `by`, there is one for each value
of the field, and a mark function that returns a `first_fit` makes one for each
mark. [`best_fit`](/python/api/operators/best-fit#one-decision-per-call) shows
the forms side by side.

When no straightline spec passes, the one that draws the fewest pixels past
its size is drawn; among those, the one with the least label overlap; and
among those, the earlier.

## Notes

- **Layouts.** Each straightline spec tried is built and laid out on its own,
  so a spec with choices costs one layout for each one tried. A spec with
  several choices whose first straightline spec does not pass costs one more.
  At most 64 are laid out. Past that the best of the 64 is drawn, with a
  warning.
- **One value, two places.** In Python a `first_fit` value used in two places
  is two choices, one per place ([#1485](https://github.com/gofish-graphics/gofish-graphics/issues/1485)).
- **`label.angle: "auto"`.** On an axis with `"angle": "auto"`, the
  category labels nearest the plot are one choice, among 0, -45 and -90
  degrees and hidden. With no `first_fit` in the spec, only label overlap is
  checked, since a turned label cannot mend a graphic that draws past its
  size (see [chart](/python/api/core/chart#axes)).

## See also

- [`best_fit`](/python/api/operators/best-fit), which compares all the
  alternatives by what `minimize` lists
