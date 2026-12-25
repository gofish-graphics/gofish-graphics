---
title: Merge
---

# Merge

The `Merge` family holds the ways a value column's entries from two cells of a
key combine. A Merge is the value of the `merge` option of a value in
[`typed`](/js/api/core/typed): one Merge for every key, or a record of them by
key name.

```ts
const inventory = typed(rows, {
  keys: { warehouse: {}, month: Cell([Calendar.year, Calendar.month]) },
  values: {
    sold: { unit: Items }, // Merge.sum along both keys, the default
    stock: { unit: Items, merge: { month: Merge.none("overlapping") } },
    high: { unit: Celsius, merge: Merge.max },
  },
});
```

## Signature

```ts
Merge.sum;
Merge.max;
Merge.min;
Merge.first;
Merge.last;
Merge.constant;
Merge.mean; // or Merge.mean({ weight?: "<value column>" })
Merge.none; // or Merge.none("overlapping" | "holistic")

({ merge: Merge.max }); // along every key
({ merge: { month: Merge.last } }); // along month; every other key sums
```

A member with no required option is a Merge as it is, and calling it sets
options: `Merge.max` and `Merge.max()` are the same Merge. `Merge.none` takes
its reason as an argument. A Merge is a plain object, `{ kind, ...params }`, of
type `Merge.Merge`, for example `{ kind: "mean", weight: "sold" }`. The same
object is the Merge's wire form, on the value's record of the table reference.

The family is also a module of its own:

```ts
import { Merge } from "gofish-graphics";
import { constant } from "gofish-graphics/merge"; // the same value as Merge.constant
```

## Members

| Member                          | Two cells combine to                  | Needs                                 |
| ------------------------------- | ------------------------------------- | ------------------------------------- |
| `Merge.sum`                     | The sum. The default.                 | A unit whose amounts add up.          |
| `Merge.max`, `Merge.min`        | The larger, the smaller.              | Ordered values.                       |
| `Merge.first`, `Merge.last`     | The entry of the earlier, later cell. | An ordered key.                       |
| `Merge.constant`                | The value both cells hold.            | Rows that agree, checked on the data. |
| `Merge.mean`                    | The mean, each cell counted once.     | Nothing.                              |
| `Merge.mean({ weight })`        | The mean weighted by `weight`.        | `weight` is a value column.           |
| `Merge.none`, `Merge.none(why)` | Nothing: combining is an error.       | Nothing.                              |

`Merge.none("overlapping")` says the same things are in more than one cell.
`Merge.none("holistic")` says combining needs the raw rows, as a median or a
count of distinct values does. The reason changes only the error's text.

Each Merge is checked where `typed` is called:

- A written `Merge.sum` needs a unit with `Trait.summable()`, a unit's name
  alone, or no unit. The default sum along a key is checked where something
  sums the value.
- `Merge.max` and `Merge.min` need numbers or levels with `Trait.ordered()`.
  Numbers with `Trait.cyclic()` have no largest or smallest.
- `Merge.first` and `Merge.last` need an ordered key: a `Cell` of a cutting
  of a line, such as `Cell([Calendar.year, Calendar.month])`, a time, amounts
  in a unit, or levels with `Trait.ordered()`. `Cell(Calendar.month)`, the
  month of the year, is a cycle and has no order, and so is a key with
  `Trait.cyclic()`.
- `Merge.mean` of numbers with `Trait.cyclic()` is their mean direction: 350
  and 10 degrees give 0.
- A `weight` names a value column of the table, other than the value itself.
- `Merge.constant` along a key is checked when a chart reads the rows: rows
  that agree on every other key must agree on the value. Two that do not are
  the `merge-not-constant` error, which names both rows.

Every key counts each of its cells once, so a bare `Merge.mean` is the plain
mean. A stack, a tile, a channel over several rows and `field(x).sum()`
read the merges: see [typed › What reads the merges](/js/api/core/typed#what-reads-the-merges).

## `Merge.sum`

::: gofish-ref Merge.sum
:::

## `Merge.max`

::: gofish-ref Merge.max
:::

## `Merge.min`

::: gofish-ref Merge.min
:::

## `Merge.first`

::: gofish-ref Merge.first
:::

## `Merge.last`

::: gofish-ref Merge.last
:::

## `Merge.constant`

::: gofish-ref Merge.constant
:::

## `Merge.mean()`

::: gofish-ref Merge.mean
:::

## `Merge.none(reason)`

::: gofish-ref Merge.none
:::
