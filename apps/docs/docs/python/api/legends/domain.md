---
title: domain
---

# domain

`domain(field)` is chart data read off a scale. Its rows are the values of
the scale that the nearest chart or layer around the chart owns for the
`scales` key `field`, one row per value, each holding the value under
`field`. It is the data source of every [`Legend`](/python/api/legend) member, and
of a legend written by hand.

```python
from gofish import chart, circle, domain, rect, spread, stack, text

spread(
    [
        chart(seafood, w=320, h=220)
        .flow(spread(by="lake", dir="x"), stack(by="species", dir="y"))
        .mark(rect(h="count", fill="species")),
        chart(domain("species"))
        .flow(spread(dir="y", spacing=6, alignment="start"))
        .mark(
            spread(
                [circle(r=5, fill="species"), text(text="species", fill="#555")],
                dir="x",
                spacing=6,
                alignment="middle",
            )
        ),
    ],
    dir="x",
    spacing=24,
    alignment="start",
).render(legend=False)
```

## Signature

```python
domain(field) -> DomainSource
domain(field).ticks(count=10) -> DomainSource
domain(field).sample(count) -> DomainSource
```

Pass the result as the data of a [`chart()`](/python/api/core/chart):
`chart(domain("species"))`. `from gofish import domain` is this function, and
`gofish.Domain` is the [`Domain`](/python/api/core/chart#scales) family.

## Parameters

| Parameter | Type  | Description                                                                                                             |
| --------- | ----- | ----------------------------------------------------------------------------------------------------------------------- |
| `field`   | `str` | A key of `scales`: a declared unit's name, or the name of a column in no declared unit.                                 |
| `count`   | `int` | `.ticks(count)`: about `count` round values inside the domain. `.sample(count)`: `count` values, 2 or more, end to end. |

## Rows

| Scale      | Source                    | Rows                                                                                  |
| ---------- | ------------------------- | ------------------------------------------------------------------------------------- |
| discrete   | `domain(field)`           | one per value, in the order the plot lays them down the screen, else the scale's      |
| continuous | `domain(field)`           | the scale's round ticks, about as many as an axis draws                               |
| continuous | `domain(field).ticks(n)`  | about `n` round values inside the domain                                              |
| continuous | `domain(field).sample(n)` | `n` evenly spaced values from the low end of the domain to the high end, both ends in |

Each row is `{field: value}`, typed as the column the scale read the value
from, so `fill=field` draws a row through the scale. `.ticks()` and
`.sample()` on a discrete scale are an error.

The scale is a color scale the scope draws for `field`, else the domain the
scope holds for `field` on a length, a size or a position. The rows are read
once the render has fixed the scale, and they join no domain, no level order
and no fit: a chart of `domain(field)` placed before the plot leaves the plot's
colors as they are. A chart of `domain(field)` with no scope around it that
has a scale for `field` is an error.

## See also

- [`Legend`](/python/api/legend), the legends made from these rows.
- [`legend(field)`](/python/api/legends/legend), a field's legend as a node.
- [`ref` / `select_all`](/python/api/selection/ref), chart data read off named
  marks.
