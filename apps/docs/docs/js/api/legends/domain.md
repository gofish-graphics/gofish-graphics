---
title: domain
---

# domain

`domain(name)` is chart data read off a scale. Its rows are the values of
the scale that the nearest chart or layer around the chart owns for the
`scales` key `name`, one row per value, each holding the value under
`name`. It is the data source of every [`Legend`](/js/api/legend) member, and
of a legend written by hand.

::: gofish

```js
gf.spread({ dir: "x", spacing: 24, alignment: "start" }, [
  gf
    .chart(seafood, { w: 320, h: 220 })
    .flow(
      gf.spread({ by: "lake", dir: "x" }),
      gf.stack({ by: "species", dir: "y" })
    )
    .mark(gf.rect({ h: "count", fill: "species" })),
  gf
    .chart(gf.domain("species"))
    .flow(gf.spread({ dir: "y", spacing: 6, alignment: "start" }))
    .mark(
      gf.spread({ dir: "x", spacing: 6, alignment: "middle" }, [
        gf.circle({ r: 5, fill: "species" }),
        gf.text({ text: "species", fill: "#555" }),
      ])
    ),
]).render(root, { legend: false });
```

:::

## Signature

```ts
domain(name: string): DomainSource;
domain(name).ticks(count?: number): DomainSource;
domain(name).sample(count: number): DomainSource;
```

Pass the result as the data of a [`chart()`](/js/api/core/chart):
`chart(domain("species"))`.

## Parameters

| Parameter | Type     | Description                                                                                                             |
| --------- | -------- | ----------------------------------------------------------------------------------------------------------------------- |
| `name`    | `string` | A key of `scales`: a declared unit's name, or the name of a column in no declared unit.                                 |
| `count`   | `number` | `.ticks(count)`: about `count` round values inside the domain. `.sample(count)`: `count` values, 2 or more, end to end. |

## Rows

| Scale      | Source                   | Rows                                                                                  |
| ---------- | ------------------------ | ------------------------------------------------------------------------------------- |
| discrete   | `domain(name)`           | one per value, in the order the plot lays them down the screen, else the scale's      |
| continuous | `domain(name)`           | the scale's round ticks, about as many as an axis draws                               |
| continuous | `domain(name).ticks(n)`  | about `n` round values inside the domain                                              |
| continuous | `domain(name).sample(n)` | `n` evenly spaced values from the low end of the domain to the high end, both ends in |

Each row is `{ [name]: value }`, typed as the column the scale read the value
from, so `fill: name` draws a row through the scale. `.ticks()` and
`.sample()` on a discrete scale are an error.

The scale is a color scale the scope draws for `name`, else the domain the
scope holds for `name` on a length, a size or a position. The rows are read
once the render has fixed the scale, and they join no domain, no level order
and no fit: a chart of `domain(name)` placed before the plot leaves the plot's
colors as they are. A chart of `domain(name)` with no scope around it that
has a scale for `name` is an error.

## See also

- [`Legend`](/js/api/legend), the legends made from these rows.
- [`legend(field)`](/js/api/legends/legend), a field's legend as a node.
- [`ref` / `selectAll`](/js/api/selection/ref), chart data read off named
  marks.
