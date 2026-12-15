# Schema

Declares the types of a chart's columns. Pass a dict of column types as the
`schema` keyword of [`chart`](/python/api/core/chart).

::: gofish example:diverging-likert-chart hidden
:::

```python
from gofish import chart, spread, stack, rect, Unit, Domain, Trait

LEVELS = ["Strongly disagree", "Disagree", "Neutral", "Agree", "Strongly agree"]

chart(
    survey,
    schema={"response": Unit(domain=Domain.discrete(LEVELS), traits=[Trait.diverging()])},
    axes=True,
).flow(
    spread(by="question", dir="y"),
    stack(by="response", dir="x"),
).mark(rect(w="count", fill="response")).render(w=640, h=300)
```

## Signature

```python
Unit(name)                              # a unit
Unit(name, domain=..., traits=[...])    # a unit with a domain and traits
Unit(domain=..., traits=[...])          # a unit with no name: a type of levels
Unit(traits=[Trait.diverging(0)])       # a unit with no name: numbers that diverge from 0
unit(value)                             # a value of the unit that no column supplied: Tone("muted"), USD(1200)

Domain.discrete(levels)                 # the values are `levels`: HasLevels
Domain.extent()                         # a scale's domain is its values' extent, not rounded
Domain.extent().nice()                  # the same, rounded outward to round ticks

Trait.ordered()                         # the levels are ordered, first to last (HasOrder)
Trait.diverging()                       # the order has a midpoint (HasMidpoint), at n / 2; implies Trait.ordered()
Trait.diverging(midpoint)               # the same, at `midpoint`; over numbers, the value they diverge from
Trait.summable()                        # the unit's amounts add up (CanSum)

Unit.time()                             # the unit of instants (a time), read in UTC
Unit.time(zone=zone)                    # the same, read in the time zone `zone`
Unit.duration                           # the unit of a span of time, which adds up

{"name": name, "unit": unit}            # a column record: HasQuantity and the unit's traits
unit                                    # a Unit: the same as {"unit": unit}
"km²"                                   # a unit's name: the same as {"unit": "km²"}
```

A column type is a set of traits. A unit definition separates which values
exist, its `domain`, from everything else about them, its `traits`: an
order, a midpoint, whether they add up.
`Domain` and `Trait` are families: a unit takes one domain and a list of
traits. A `Unit` is declared once and used by every column in it, so its
columns agree on what it can do:

```python
from gofish import Unit, Domain, Trait

Likert = Unit(
    domain=Domain.discrete(["SD", "D", "N", "A", "SA"]),
    traits=[Trait.diverging()],
)
Stars = Unit("stars", domain=Domain.discrete([1, 2, 3, 4, 5]), traits=[Trait.ordered()])
Party = Unit(domain=Domain.discrete(["Dem", "Rep", "Ind"]))
USD = Unit("USD", traits=[Trait.summable()])

chart(
    survey,
    schema={
        "answer": Likert,
        "rating": {"name": "Rating", "unit": Stars},
        "party": Party,
        "cost": USD,
        "area": "km²",
    },
)
```

A column record takes the keys `"name"` and `"unit"`. Any other key raises a
`TypeError`. `"unit"` is a `Unit` or a unit's name.

| Entry                         | Trait                     | Meaning                                                 |
| ----------------------------- | ------------------------- | ------------------------------------------------------- |
| `Domain.discrete(levels)`     | `HasLevels`               | The column's values are `levels`, listed in this order. |
| `Trait.ordered()`             | `HasOrder`                | The levels are ordered, first to last.                  |
| `Trait.diverging(midpoint)`   | `HasOrder`, `HasMidpoint` | The values diverge from a midpoint. See below.          |
| `Unit(name)`, `{"unit": ...}` | `HasUnit`                 | The column's values are amounts in the unit.            |
| `Unit.time()`                 | `HasUnit`                 | The column's values are instants, read on a calendar.   |
| `Unit.duration`               | `HasUnit`, `CanSum`       | The column's values are spans of time.                  |
| `Trait.summable()`            | `CanSum`                  | The unit's amounts add up. See below.                   |
| `{"unit": ...}`, a name       | `HasUnit`                 | The same, with no word on whether the amounts add up.   |
| `{"name": ...}`               | `HasQuantity`             | The column's values are amounts of the quantity `name`. |

## Parameters

| Parameter  | Type               | Description                                                                                                                                                                                                                                |
| ---------- | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `name`     | `str`              | `Unit`'s name, e.g. `"USD"` or `"mm"`. Two units are the same when their names are equal. A record's `"name"` is its quantity, e.g. `"Pay"`, which titles the axis in place of the column's name.                                          |
| `domain`   | `Domain`           | Which values the unit has: `Domain.discrete(levels)`. Without it, a named unit's values are amounts (numbers).                                                                                                                             |
| `traits`   | `list[Trait]`      | The traits the unit's values have, as `Trait` values: `Trait.ordered()` declares `HasOrder`, `Trait.diverging()` declares `HasMidpoint` (and `HasOrder` over levels), and `Trait.summable()` declares `CanSum`. Each appears at most once. |
| `levels`   | `list[str \| int]` | Every value the column takes, in the order to lay them out in.                                                                                                                                                                             |
| `midpoint` | `float`            | Over levels, where the midpoint lies along the order, from 0 (before the first level) to `n` (after the last), default `n / 2`. Over numbers, the value they diverge from, required.                                                       |
| `zone`     | `str`              | The IANA time zone the column's instants are read in, e.g. `"America/New_York"`. Default `"UTC"`.                                                                                                                                          |
| `unit`     | `Unit \| str`      | A record's unit: a `Unit`, or a unit's name.                                                                                                                                                                                               |

## Behavior

**`Unit`.**

- A unit needs a name, a domain, or both, except a unit of numbers that
  diverge from a value, which needs neither. A unit with a domain and no name
  types its columns' levels and adds no unit to an axis title. Two such
  units are not compared with each other.
- A named unit with a domain is a unit whose values are its levels, and the
  name keys its scale in a chart's [`scales`](/python/api/core/chart#scales):
  `Unit("stars", domain=Domain.discrete([1, 2, 3]))`,
  `Unit("tone", domain=Domain.discrete(["ink", "muted"]))`.
- A key of [`scales`](/python/api/core/chart#scales) is a unit's name. A
  column in a named unit is keyed by the unit's name and not its own:
  `schema={"price": "usd", "cost": "usd"}` takes `scales={"usd": ...}`,
  which covers both columns, and `scales={"price": ...}` is an error. A
  column in no named unit is its own unit, keyed by its name. A column with
  the name of a unit it is not in, such as `tone`, is an error when a scale
  maps it: give it a unit of its own, `schema={"tone": Unit("mood")}`.
- A unit is also a function. Called with a value, it gives a value of the
  unit that no column supplied: `Tone("muted")`, `USD(1200)`. A channel
  takes it where it takes a field (`fill=Tone("muted")`,
  `h=USD(1200)`). It is drawn through the scale of its unit, found the way
  a field's scale is, so a color comes from the unit's `scales` entry and a
  length shares the unit's scale with its columns. It adds nothing to the
  scale's domain: a unit of levels declares its values. A scale that only
  such values reach draws no legend. A value the unit does not have (not one
  of its levels, or not a number in a unit of amounts) raises `ValueError`.
- `domain` takes a `Domain` value. A bare list, or an interval, is an error.
  A domain that is an interval of numbers is not supported yet.
- `Domain.extent()` is not a unit's domain: it is the `"domain"` of an entry
  in a chart's [`scales`](/python/api/core/chart#scales), where a pair of
  numbers states an interval.
- Over levels, `Trait.diverging()` implies `Trait.ordered()`. Listing both
  is the same unit.
- A trait listed twice is an error. `Trait.ordered()` needs a domain,
  `Trait.diverging()` needs a domain or a midpoint, and `Trait.summable()`
  needs a name.
  Each is checked when the `Unit` is made, with the same messages as in JS,
  with code spelled in Python.

**`HasLevels`.**

- Every `by` split over the column (`spread`, `stack`, `group`, `scatter`, ...)
  lays its groups out in the order of `levels`, not in order of first
  appearance. A `field(...).sort(...)` or `.reverse()` on the `by` reorders
  from there.
- A categorical color scale whose values all come from the column lists its
  legend in the same order.
- A value that is not in `levels` is an error that names the column and the
  value. Add it to the levels, filter those rows out, or, if a `derive`
  changed the values, give the column its type with `derive(fn, schema={...})`.

**`HasOrder`.**

- The groups of a split over the column are ordered. An outer level of an
  ordinal axis over them starts each label at its run. Over levels without
  `Trait.ordered()`, which are not ordered, it centers each label.
- Only an ordered column of levels can have a midpoint along its order.

**`HasMidpoint`.**

- Over a unit of numbers (no domain), `midpoint` is the value they diverge
  from, and must be given. A [`Color.gradient`](/python/api/color/gradient) over a column in the unit
  puts its middle stop at the midpoint, with the same change of color per
  unit of data on both sides. Its colorbar shows the data's domain only.
  Nothing else reads it yet: a stack, a spread and an axis over the column
  lay it out as any column of numbers.

  ```python
  chart(
      anomalies,
      schema={"anomaly": Unit(traits=[Trait.diverging(0)])},
      scales={"anomaly": {"color": Color.gradient(["#2166ac", "#ffffff", "#b2182b"])}},
  )
  ```

- Over levels, `midpoint` counts levels from the start of the order. Level `i` (counting
  from 0) spans `i` to `i + 1`, so 0 is the start of the first level, `n` is
  the end of the last, and 2.25 is a quarter of the way into the third level.
- The default, `n / 2`, is the middle of the middle level when the number of
  levels is odd, and the boundary between the two middle levels when it is
  even.
- A `midpoint` that is not a finite number, or that is below 0 or above `n`,
  is an error from `Unit`. The message names the midpoint, the range `0..n`,
  and the levels. `chart` checks a column-type record passed as is
  (the wire form) the same way, with the same message.
- A [`stack`](/python/api/operators/stack) whose `by` column has `HasMidpoint` puts its 0 at
  the midpoint instead of at its first part's start. A stack laid out in the
  reverse of the order keeps the same levels on each side.
- The midpoint comes from the order, not from the data: a stack with no part
  for some level keeps the same midpoint. When the midpoint falls inside a
  level that a stack has no part for, the 0 is the boundary between that
  stack's parts on either side. So the stacks of a `spread` line up on their
  midpoints.
- The parts of a centered stack must be nonnegative. A negative value is an
  error.
- An axis over a centered stack labels each tick with its distance from the
  midpoint (`60 40 20 0 20 40 60`).
- The parts must follow the column's order, or its reverse. Reordering them
  some other way is an error.

**`Unit.time()`.**

- Each value becomes epoch milliseconds (UTC) when the chart applies its
  schema. A value may be an ISO 8601 string, a datetime, or epoch
  milliseconds.
- A date alone (`"2024-03-05"`) is the start of that day in `zone`. A
  date-time with an offset (`"2024-03-05T14:30:00Z"`) is that instant. A
  date-time without one (`"2024-03-05T14:30"`) is that wall-clock time in
  `zone`. Any other value is an error that names the column and the value.
- A pandas, polars or pyarrow datetime column is a time column without a
  schema entry. A tz-aware datetime is an instant, read in its own time
  zone. A naive datetime or a date is a wall-clock time, like a string
  without an offset: it is read in the `zone` of the column's
  `Unit.time()` entry, or in UTC without one. Strings and numbers are
  never taken as times.
- An instant has no zero.
- An axis over the column is a time axis. Its ticks and labels are
  calendar cells in rows: by default the level that gives about 10 ticks,
  and below it that level's parent. Its domain is rounded outward to the
  cells of its first row. See [`Calendar`](/python/api/core/calendar) for the rows.
- An unknown `zone` is an error. Two time columns on one axis must have the
  same zone.
- Every time column is in one unit, the instant, whatever its zone, so two
  time columns (a start and an end) share an axis. The zone is a parameter
  of the unit.
- A time column is named with a column record, as any column of amounts:
  `{"name": "Sold", "unit": Unit.time()}`.
- The difference of two instants is in `Unit.duration`, which adds up.

**`HasUnit`.**

- Columns in the same unit share an axis and its scale. Two columns in
  different units on one axis are an error that names the axis, both units,
  and the columns in each.
- A column with no declared unit has an unknown unit. It shares an axis with
  any column. When it meets a column in a declared unit, it takes that unit
  for the whole chart, so meeting another unit anywhere else is an error.
- A column's unit is the same everywhere in a chart: columns with the same
  name have the same unit.
- A `Unit` and a unit's name are the same unit when their names are equal.
- When x and y have the same unit, they get one scale: one data unit is the
  same length on both axes.
- An axis title shows a declared unit after its quantities, in
  parentheses: `"Production Budget (USD)"`. The rule does not read the
  names, so a column named `"Flipper Length (mm)"` in `"mm"` titles
  `"Flipper Length (mm) (mm)"`. Declare its quantity
  (`{"name": "Flipper Length", "unit": Unit("mm")}`) or set the axis `title`
  for `"Flipper Length (mm)"`.
- `.count()` and `.distinct()` are in the unit `"count"`. The cells of
  `field(x).bin(...)` are amounts of `x`: a `partition` over them titles its
  axis as `x` does and shares its unit. Counts, `.normalize()` shares, and
  times add no unit to an axis title.

**`CanSum`.**

- A `size` channel (`w`, `h`, ...), a [`stack`](/python/api/operators/stack), a
  [`tile`](/python/api/operators/tile) `size`, `field(x).sum()` and
  `field(x).normalize()` add up their values. Adding up values in a declared
  unit needs `CanSum`: without it, it is an error that names the column and
  the unit, and says to declare the unit with `Unit(name, traits=[Trait.summable()])`, or,
  for a unit whose differences add up (a time), to subtract a reference
  first.
- A time column never has `CanSum`: two instants do not add up. Its
  difference does (`end - start` is a duration), and a mark with two
  positions (`x="start", x2="end"`) adds nothing.
- A column with no declared unit adds up without `Trait.summable()`, and so does
  a column whose unit is a name alone (`"km²"`), since that says nothing
  about whether the amounts add up.
- A size channel adds up its rows whenever it reads a column, even when a
  group has one row. A pipeline op that folds the rows first
  (`field(x).mean()`, `.count()`) adds nothing.
- `.count()`, `.distinct()` and `.normalize()` shares add up.
- The difference of two amounts is in their unit (USD − USD is USD, °C − °C
  is °C), except the difference of two times, which is a duration
  (`Unit.duration`). A size
  read from a time column is a duration too, never a time.
- `CanSum` is the unit's, not the column's. A unit is its name, so two
  `Unit`s of one name in one chart's schema, or in the columns two charts
  of one figure draw, must agree on `Trait.summable()`: a disagreement is an
  error that names both columns. A column whose unit is a name alone takes the `CanSum` of a
  `Unit` of that name in the same chart; a stack of it also takes the
  `CanSum` of a `Unit` of that name in another chart of the figure.
- A stack checks only the columns it adds, so a `start` column in days may
  share an axis with a stacked width in days.

**`HasQuantity`.**

- An axis is titled by the quantities of its columns, joined with commas, in
  the order they meet. A column's quantity is its `HasQuantity` name, or else
  the column's name.
- Columns of the same quantity have the same unit, like columns with the
  same name.
- `.sum()` and `.mean()` keep the column's quantity. `.count()` is the
  quantity `"count"`.
- An `axes` option's `title` replaces the inferred title.

## Example

A population pyramid is a two-level diverging order, with positive counts on
both sides:

::: gofish example:population-pyramid hidden
:::

```python
chart(
    population,
    schema={"sex": Unit(domain=Domain.discrete(["Women", "Men"]), traits=[Trait.diverging()])},
).flow(
    spread(by=field("age").reverse(), dir="y", spacing=1),
    stack(by="sex", dir="x"),
).mark(rect(w="people", fill="sex"))
```

Two columns in the same unit share one scale on x and y, so a circle in the
data stays a circle:

::: gofish example:sunflower-equal-scale hidden
:::

```python
chart(
    sunflower,
    schema={"x": "plane", "y": "plane"},
).flow(scatter(x="x", y="y")).mark(circle(r=4, fill="i"))
```

A column of date strings is a time in `Unit.time()`:

::: gofish example:daily-price-line hidden
:::

```python
chart(prices, schema={"date": Unit.time()}, axes=True).mark(
    line(x="date", y="price", stroke="steelblue", stroke_width=2)
)
```

Five summary columns of one quantity title their axis once:

```python
pay = {"name": "Pay", "unit": Unit("USD")}

chart(
    boxes,
    schema={"lo": pay, "q1": pay, "q3": pay, "hi": pay},
    axes=True,
).flow(spread(by="grade", dir="x")).mark(
    layer(
        [
            rect(w=1, y="lo", y2="hi"),
            rect(w=16, y="q1", y2="q3"),
        ]
    )
)  # y axis: "Pay (USD)"
```
