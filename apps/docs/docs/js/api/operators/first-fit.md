---
order: 85
---

# firstFit

A choice among alternatives, tried in order. A spec with `firstFit` values
stands for the specs you get by replacing each `firstFit(...)` with one of its
alternatives, its straightline specs. The render draws the first straightline
spec whose layout passes the check.

::: gofish

```js
const visits = Array.from({ length: 28 }, (_, day) => ({
  day,
  visitors: Math.round(120 + 40 * Math.sin(day / 3)),
}));

gf.chart(visits, gf.firstFit([{ w: 360, h: 180, axes: true }, { axes: false }]))
  .mark(gf.line({ x: "day", y: "visitors" }))
  .render(root, { w: 200, h: 60 });
```

:::

At 200 by 60 pixels the chart with axes does not fit, so the chart without
axes is drawn.

::: gofish example:wrapped-axis-labels
:::

At 460 by 190 pixels the names wrap. At 690 pixels each is on one row, and at
270 pixels a wrapped name does not fit, so they slant.

## Signature

```ts
firstFit([alternative, ...], { by? });
firstFit(values, (value, i) => alternative, { by? });
```

`firstFit(values, make)` is `firstFit(values.map(make))`. `by` names a field:
marks with the same value of it share a decision.

`firstFit` returns a value. It goes where one of its alternatives would go:

| Where                     | Example                                                                  |
| ------------------------- | ------------------------------------------------------------------------ |
| A chart's options         | `chart(data, firstFit([{ axes: true }, { axes: false }]))`               |
| A mark position           | `.mark(firstFit([rect({ h: "n" }).label("caption"), rect({ h: "n" })]))` |
| `axes.<axis>.label`       | `{ axes: { x: { label: firstFit([{ angle: 0 }, { hidden: true }]) } } }` |
| `axes.<axis>.label.angle` | `{ axes: { x: { label: { angle: firstFit([0, 45, 90]) } } } }`           |
| A label's `placement`     | `.label("name", { placement: firstFit(["center", "outset-top"]) })`      |

A mark position is a chart's `.mark(...)`, a child of a combinator such as
[`layer`](/js/api/operators/layer), or a tier of `.layer(...)`. A list with no
alternatives is an error.

In any other option, such as a mark's `h` or a spread's `spacing`, a `firstFit`
is an error. Hiding the labels of a number axis is an error,
so a choice with such an alternative is one at every size.

A relational mark that connects a chart's items (a `line` or a `ribbon`
that a chart fuses with its items) cannot be an alternative of
`.mark(firstFit([...]))`: it is an error. A choice between whole charts can hold
one: `layer([firstFit([chart(...), chart(...)])])`. The same holds for a `cut`
mark, which draws several nodes. When a chart has a `.layer(...)` after
`.mark(firstFit([...]))`, its alternatives must all have the same `.name(...)`
or none.

## The check

A straightline spec passes when its laid-out result:

- draws nothing past the size it is given, and
- has no two labels that overlap. Labels are the axes' tick and category
  labels and the text of `.label()`. Two labels overlap when they come closer
  than 2 pixels, or than their `spacing`.

Both are what [`Cost.overflow()` and `Cost.overlap()`](/js/api/cost#members)
charge for, so the check is that both are 0.

## Order

With one choice, its alternatives are tried in order. With several, the
choice written later gives way first: for `firstFit([a, b])` followed by
`firstFit([x, y])`, the straightline specs are tried as `a x`, `a y`, `b x`,
`b y`. A chart's options are written before its flow and its mark. One
`firstFit` value is one choice wherever it appears. A choice inside an
alternative of another is tried only with that alternative.

Each call to `firstFit` is one decision. With `by`, there is one for each value
of the field, and a function of a mark's rows that returns a `firstFit`, such as
`placement: (d) => firstFit([...])`, makes one for each mark it is called for.
[`bestFit`](/js/api/operators/best-fit#one-decision-per-call) shows the forms
side by side.

When no straightline spec passes, the one that draws the fewest pixels past
its size is drawn; among those, the one with the least label overlap; and
among those, the earlier.

## Notes

- **Layouts.** Each straightline spec tried is built and laid out on its own,
  so a spec with choices costs one layout for each one tried. A spec with
  several choices whose first straightline spec does not pass costs one more.
  At most 64 are laid out. Past that the best of the 64 is drawn, with a
  warning.
- **Rendering.** A spec with choices is built again for each straightline spec
  it tries, so it must be rendered from a chart, a mark, or a component thunk
  passed to [`gofish()`](/js/api/core/render), not from a node built before the
  render.
- **`label.angle: "auto"`.** On an axis with `label.angle: "auto"`, the
  category labels nearest the plot are one choice, among 0, -45 and -90
  degrees and hidden. With no `firstFit` in the spec, only label overlap is
  checked, since a turned label cannot mend a graphic that draws past its
  size (see [chart](/js/api/core/chart#axes)).
- **Serialization.** A `firstFit` crosses to the IR as
  `{ type: "firstFit", alternatives, by? }`. The IR form has no identity, so one `firstFit` value used
  in two places reads back as two choices ([#1485](https://github.com/gofish-graphics/gofish-graphics/issues/1485)).

## See also

- [`bestFit`](/js/api/operators/best-fit), which compares all the alternatives
  by what `minimize` lists
