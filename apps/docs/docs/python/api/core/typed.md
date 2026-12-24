# typed

Declares the types of a chart's columns. `typed(rows, keys={...}, values={...})`
returns the rows with a dict of column types, to pass to
[`chart`](/python/api/core/chart) or to return from a
[`derive`](/python/api/operators/derive).

::: gofish example:diverging-likert-chart hidden
:::

```python
from gofish import chart, spread, stack, rect, typed, Unit, Domain, Trait

LEVELS = ["Strongly disagree", "Disagree", "Neutral", "Agree", "Strongly agree"]

chart(
    typed(
        survey,
        values={"response": Unit(domain=Domain.discrete(LEVELS), traits=[Trait.diverging()])},
    ),
    axes=True,
).flow(
    spread(by="question", dir="y"),
    stack(by="response", dir="x"),
).mark(rect(w="count", fill="response")).render(w=640, h=300)
```

## Signature

```python
typed(rows, values={...})               # the rows, with the column types in `values`
typed(rows, keys={...}, values={...})   # the same, and the columns in `keys` pick out one row
typed(rows, keys={})                    # no column picks out one row

Unit(name)                              # a unit
Unit(name, domain=..., traits=[...])    # a unit with a domain and traits
Unit(domain=..., traits=[...])          # a unit with no name: a type of levels
Unit(traits=[Trait.diverging(0)])       # a unit with no name: numbers that diverge from 0
unit(value)                             # a value of the unit that no column supplied: Tone("muted"), USD(1200)

Domain.discrete(levels)                 # the values are `levels`: HasLevels
Domain.continuous(min=min, max=max)     # the values are the numbers from `min` to `max`: HasEnds
Domain.continuous(min=min)              # one end alone: the numbers from `min` up
Domain.extent()                         # a scale's domain is its values' extent, not rounded
Domain.extent().nice()                  # the same, rounded outward to round ticks

Trait.ordered()                         # the levels are ordered, first to last (HasOrder)
Trait.diverging()                       # the order has a midpoint (HasMidpoint), at n / 2; implies Trait.ordered()
Trait.diverging(midpoint)               # the same, at `midpoint`; over numbers, the value they diverge from
Trait.summable()                        # the unit's amounts add up (CanSum)
Trait.point()                           # the values are points with no real zero; their differences are in "Δ" and the unit's name
Trait.point(difference=difference)      # the same, with their differences in the Unit `difference`
Trait.cyclic()                          # the two ends of the domain are joined (HasCycle)

Unit.time()                             # the unit of instants (a time), read in UTC
Unit.time(zone=zone)                    # the same, read in the time zone `zone`
Unit.duration                           # the unit of a span of time, which adds up

Cell(bin)                               # a column already binned by `bin`: HasCells

{"name": name, "unit": unit}            # a column record: HasQuantity and the unit's traits
{"unit": unit, "domain": domain}        # the ends of the column's own numbers: HasEnds
{"unit": unit, "merge": merge}          # a value and how it combines along the keys: HasMerge
{"unit": unit, "per": per}              # a ratio whose bottom is the value column `per`: HasPer
unit                                    # a Unit: the same as {"unit": unit}
"km²"                                   # a unit's name: the same as {"unit": "km²"}
{}                                      # in keys: a column with no type
```

A column type is a set of traits. A unit definition separates which values
exist, its `domain`, from everything else about them, its `traits`: an
order, a midpoint, whether they add up, whether they are points with no
real zero, whether the ends of the domain are joined.
`Domain` and `Trait` are families: a unit takes one domain and a list of
traits. A `Unit` is declared once and used by every column in it, so its
columns agree on what it can do:

```python
from gofish import chart, typed, Unit, Domain, Trait

Likert = Unit(
    domain=Domain.discrete(["SD", "D", "N", "A", "SA"]),
    traits=[Trait.diverging()],
)
Stars = Unit("stars", domain=Domain.discrete([1, 2, 3, 4, 5]), traits=[Trait.ordered()])
Party = Unit(domain=Domain.discrete(["Dem", "Rep", "Ind"]))
USD = Unit("USD", traits=[Trait.summable()])

chart(
    typed(
        survey,
        values={
            "answer": Likert,
            "rating": {"name": "Rating", "unit": Stars},
            "party": Party,
            "cost": USD,
            "area": "km²",
        },
    )
)
```

A column record takes the keys `"name"`, `"unit"`, `"domain"`, `"merge"` and
`"per"`. Any other key raises a `TypeError`. `"unit"` is a `Unit` or a unit's
name. `"domain"` is a `Domain.continuous(...)`, the ends of the column's own
numbers. `"merge"` is one [`Merge`](/python/api/merge) or a dict of them by key
name, and `"per"` names a value column.

| Entry                                 | Trait                     | Meaning                                                 |
| ------------------------------------- | ------------------------- | ------------------------------------------------------- |
| `Domain.discrete(levels)`             | `HasLevels`               | The column's values are `levels`, listed in this order. |
| `Domain.continuous(min=..., max=...)` | `HasEnds`                 | The column's values are numbers from `min` to `max`.    |
| `Trait.ordered()`                     | `HasOrder`                | The levels are ordered, first to last.                  |
| `Trait.diverging(midpoint)`           | `HasOrder`, `HasMidpoint` | The values diverge from a midpoint. See below.          |
| `Unit(name)`, `{"unit": ...}`         | `HasUnit`                 | The column's values are amounts in the unit.            |
| `Unit.time()`                         | `HasUnit`                 | The column's values are instants, read on a calendar.   |
| `Unit.duration`                       | `HasUnit`, `CanSum`       | The column's values are spans of time.                  |
| `Trait.summable()`                    | `CanSum`                  | The unit's amounts add up. See below.                   |
| `Trait.point()`                       | `HasUnit`                 | The values are points with no real zero. See below.     |
| `Trait.cyclic()`                      | `HasCycle`                | The two ends of the domain are joined. See below.       |
| `{"unit": ...}`, a name               | `HasUnit`                 | The same, with no word on whether the amounts add up.   |
| `{"name": ...}`                       | `HasQuantity`             | The column's values are amounts of the quantity `name`. |
| `Cell(bin)`                           | `HasCells`                | The column is already binned by `bin`. See below.       |
| `{"merge": ...}`                      | `HasMerge`                | How the value's entries combine along each key.         |
| `{"per": ...}`                        | `HasPer`                  | The value is a ratio whose bottom is the column `per`.  |

## Parameters

| Parameter    | Type                        | Description                                                                                                                                                                                                                                                                                                                              |
| ------------ | --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `rows`       | list, DataFrame             | The rows to type: a list of dicts or a dataframe. `typed` returns them with the types; `rows` itself is left as it is.                                                                                                                                                                                                                   |
| `keys`       | `dict[str, entry]`          | The columns that together pick out one row, keyed by column name, each with its type: what `values` takes, or `{}` for a column with no type. `{}` says no column picks out a row. Default: the keys are not declared.                                                                                                                   |
| `values`     | `dict[str, entry]`          | The column types, keyed by column name: a `Unit`, a unit's name, a `Cell`, or a column record `{"name": ..., "unit": ..., "domain": ..., "merge": ..., "per": ...}`.                                                                                                                                                                     |
| `bin`        | `Calendar \| Binning`       | `Cell`'s cutting, as `field(x).bin` takes it: a `Calendar` value, a list of them (a product), or a `Binning` value.                                                                                                                                                                                                                      |
| `name`       | `str`                       | `Unit`'s name, e.g. `"USD"` or `"mm"`. Two units are the same when their names are equal. A record's `"name"` is its quantity, e.g. `"Pay"`, which titles the axis in place of the column's name.                                                                                                                                        |
| `domain`     | `Domain`                    | Which values the unit has: `Domain.discrete(levels)`, or `Domain.continuous(min=..., max=...)`, numbers with ends. Without it, a named unit's values are amounts (numbers) with no ends. A record's `"domain"` is the ends of the column's own numbers, `Domain.continuous(...)`.                                                        |
| `traits`     | `list[Trait]`               | The traits the unit's values have, as `Trait` values: `Trait.ordered()` declares `HasOrder`, `Trait.diverging()` declares `HasMidpoint` (and `HasOrder` over levels), `Trait.summable()` declares `CanSum`, `Trait.point()` declares the `difference` of `HasUnit`, and `Trait.cyclic()` declares `HasCycle`. Each appears at most once. |
| `levels`     | `list[str \| int]`          | Every value the column takes, in the order to lay them out in.                                                                                                                                                                                                                                                                           |
| `min`, `max` | `float`                     | The ends of `Domain.continuous`, both included: finite numbers, with `min` below `max`. At least one is given. A side left out is open.                                                                                                                                                                                                  |
| `midpoint`   | `float`                     | Over levels, where the midpoint lies along the order, from 0 (before the first level) to `n` (after the last), default `n / 2`. Over numbers, the value they diverge from, required, between the ends of their domain.                                                                                                                   |
| `zone`       | `str`                       | The IANA time zone the column's instants are read in, e.g. `"America/New_York"`. Default `"UTC"`.                                                                                                                                                                                                                                        |
| `unit`       | `Unit \| str`               | A record's unit: a `Unit`, or a unit's name.                                                                                                                                                                                                                                                                                             |
| `merge`      | `Merge \| dict[str, Merge]` | How a value's entries from two cells of a key combine: one [`Merge`](/python/api/merge) for every key, or a dict of them by key name. A key the dict does not name sums. Default: `Merge.sum` along every key.                                                                                                                           |
| `per`        | `str`                       | The value column that is the value's bottom. A value with `"per"` takes no `"merge"`.                                                                                                                                                                                                                                                    |

## Behavior

**`typed`.**

- `typed` returns the rows with the column types. The rows are not copied,
  and `rows` itself carries no types.
- Typing rows that are already typed keeps their types for the columns
  `values` does not name.
- Each entry is checked when `typed` is called: an entry that is not a
  `Unit`, a unit's name, a `Cell` or a column record raises an error that
  names the column.
- The values are converted when a chart reads the rows: a `Unit.time()`
  column's values become epoch milliseconds then.
- A `derive` whose function returns `typed(...)` rows gives its result those
  types. They win over the types the result keeps from its input.

**`keys`.**

- A column is a key or a value. A column in both `keys` and `values`
  raises a `TypeError`, and so does a value over a column the rows already
  declare a key.
- With one key or more, the rows must be unique on the keys: no two rows
  have the same value in every key column. Two rows that do are the
  `keys-not-unique` error, raised when the chart renders. It names up to two
  repeated keys and the number of rows of each, and a column that tells the
  repeated rows apart.
- A key typed `Cell(bin)` compares cells: two values in the same cell are
  the same key.
- A key that no row holds is an error.
- `keys={}` declares that no column picks out a row, and checks nothing.
  Without `keys`, the keys are not declared, and nothing is checked.
- Typing rows that already declare keys keeps them, unless `keys` is given.
  An operator that only splits or filters the rows (`spread`, `stack`,
  `filter`, ...) hands the keys on with them. A `derive` makes a new table:
  it declares the keys its function's `typed(...)` rows declare, and none
  otherwise.

**`merge` and `per`.**

- A value's `"merge"` is stored as written. One Merge holds along every key,
  the keys declared later included. A dict of them names keys, so it needs
  `keys`, and a key it does not name sums. `Merge.sum` is the default along
  every key.
- `"per"` is stored as written, not as the merges it gives. Along each key
  the value combines as its bottom, the column `"per"` names, does:

  | The bottom combines by       | The value combines by       |
  | ---------------------------- | --------------------------- |
  | `Merge.sum`, or `Merge.mean` | `Merge.mean(weight=bottom)` |
  | `Merge.constant`             | `Merge.sum`                 |
  | anything else                | `Merge.none`                |

- A `"merge"` that is not a Merge or a dict, and a `"per"` that is not text,
  raise a `TypeError` from `typed`. The rest is checked when the chart
  renders, each error naming the column: a name in a `"merge"` dict that is
  not a key; a `"merge"` dict with no `keys`; a `"per"` or a `weight` that
  names a key, the value itself, or no column of the table; `"per"` and
  `"merge"` on one value; a chain of `"per"` that comes back to a column; a
  key with `"merge"` or `"per"`. The Merges' own needs, an order, a sum, are
  on the [`Merge`](/python/api/merge) page.
- A unit that is a ratio of two units, whose bottom `"per"` must be in, is
  not supported yet, so `"per"` is not checked against the value's unit.
- `Merge.constant` along a key: rows that agree on every other key must
  agree on the value (`merge-not-constant`).
- What reads the merges is below, in
  [What reads the merges](#what-reads-the-merges).

**`Cell`.**

- `field(x).bin(bin)` yields a key of type `Cell(bin)`. A column typed
  `Cell(bin)` is that key already: `by="month"` over it splits, orders,
  labels and sizes its groups as `by=field("month").bin(bin)` does, and a
  [`partition`](/python/api/operators/partition) takes it. A further
  `field("month").bin(next)` splits each of its cells, as a chain does.
- Each value names the cell that holds it. For a `Calendar` cutting, a value
  is any instant in the cell: an ISO 8601 string (`"2026-01"`,
  `"2026-01-15"`), a datetime, or epoch milliseconds. For a `Binning`
  cutting, it is any number in the cell.
- A column typed with a `Calendar` cutting is a time in UTC, as
  `Unit.time()`. A `Cell` has no zone of its own.
- `Cell(Calendar.month)` is the month of the year, as
  `field(x).bin(Calendar.month)` is: every January is one cell. The months
  of the time line are `Cell([Calendar.year, Calendar.month])`.
- A `bin` that `field(x).bin` does not take raises a `TypeError` from `Cell`.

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
  `typed(rows, values={"price": "usd", "cost": "usd"})` takes
  `scales={"usd": ...}`, which covers both columns, and
  `scales={"price": ...}` is an error. A column in no named unit is its own
  unit, keyed by its name. A column with the name of a unit it is not in,
  such as `tone`, is an error when a scale maps it: give it a unit of its
  own, `values={"tone": Unit("mood")}`.
- A unit is also a function. Called with a value, it gives a value of the
  unit that no column supplied: `Tone("muted")`, `USD(1200)`. A channel
  takes it where it takes a field (`fill=Tone("muted")`,
  `h=USD(1200)`). It is drawn through the scale of its unit, found the way
  a field's scale is, so a color comes from the unit's `scales` entry and a
  length shares the unit's scale with its columns. It adds nothing to the
  scale's domain: a unit of levels declares its values. A scale that only
  such values reach draws no legend. A value the unit does not have (not one
  of its levels, not a number in a unit of amounts, or a number outside its
  ends) raises `ValueError`.
- `domain` takes a `Domain` value. A bare list, or a bare pair of numbers, is
  an error.
- `Domain.extent()` is not a unit's domain: it is the `"domain"` of an entry
  in a chart's [`scales`](/python/api/core/chart#scales), where a pair of
  numbers states an interval.
- Over levels, `Trait.diverging()` implies `Trait.ordered()`, and over
  numbers `Trait.cyclic()` implies `Trait.point()`. Listing both is the same
  unit.
- A trait listed twice is an error. `Trait.ordered()` needs a domain,
  `Trait.diverging()` needs a domain or a midpoint, and `Trait.summable()`
  and `Trait.point()` need a name. `Trait.point()` takes no domain of
  levels, and is an error beside `Trait.summable()`, since two points do not
  add up. Its `difference` must be a `Unit` with `Trait.summable()`.
  `Trait.cyclic()` needs a domain with both ends or a list of levels, and
  over numbers a name. It is an error beside `Trait.ordered()`,
  `Trait.diverging()` or `Trait.summable()`.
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
  changed the values, type its result:
  `derive(lambda rows: typed(..., values={...}))`.

**`HasEnds`.**

- `Domain.continuous` says the column's values are the numbers from `min` to
  `max`, both included. It goes with every trait except `Trait.ordered()`,
  which is an error: numbers are already ordered.
- With both ends, the domain of the unit's scale runs from one to the other
  by default, on every channel: position, size, and a gradient. An axis over
  the column starts and stops at the ends, and is not rounded. One end alone
  changes no axis.
- A chart's [`scales`](/python/api/core/chart#scales) entry with a pair or
  `Domain.extent()` replaces the ends as the domain. `"independent"` keeps
  them.
- What a mark draws outside the ends joins the domain. A bar is drawn from 0,
  so bars over values from 6 to 9 have an axis from 0 to 9.
- A value outside the ends is an error that names the column, the value and
  the ends, raised when a channel or a `by` reads the column. Fix the value or
  the ends, filter those rows out, or, if a `derive` changed the values, type
  its result.
- The ends are of single values. A mean, a median, a smallest or a largest
  value of the column has them too. A sum of two values or more does not: a
  `size` channel's sum, `field(x).sum()`, a merge that sums, and a
  [`stack`](/python/api/operators/stack) of two parts or more have an axis
  with no ends. So does a difference of two values.
- A column record's `"domain"` gives ends to one column. The unit may be
  shared with a column that has others:

  ```python
  typed(
      shops,
      values={
          "revenue": {"unit": USD, "domain": Domain.continuous(min=0)},
          "profit": {"unit": USD},
      },
  )
  ```

  When its unit has ends too, both hold: the column's ends are where the two
  overlap. No overlap raises a `ValueError`, and a record's `"domain"` of
  levels a `TypeError`.

- Columns of one unit that share an axis join their ends: the axis runs from
  the least `min` to the greatest `max`. A column with no end on a side leaves
  that side open for all of them.
- An axis of a coordinate space may have ends of its own. A size or a share
  outside them is an error: see [polar](/python/api/coords/polar#units) and
  [ternary](/python/api/coords/ternary#shares-of-a-whole).

**`HasOrder`.**

- The groups of a split over the column are ordered. An outer level of an
  ordinal axis over them starts each label at its run. Over levels without
  `Trait.ordered()`, which are not ordered, it centers each label.
- Only an ordered column of levels can have a midpoint along its order.

**`HasMidpoint`.**

- Over a unit of numbers, `midpoint` is the value they diverge
  from, and must be given. A [`Color.gradient`](/python/api/color/gradient) over a column in the unit
  puts its middle stop at the midpoint, with the same change of color per
  unit of data on both sides. Its colorbar shows the data's domain only.
  Nothing else reads it yet: a stack, a spread and an axis over the column
  lay it out as any column of numbers.

  ```python
  chart(
      typed(anomalies, values={"anomaly": Unit(traits=[Trait.diverging(0)])}),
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
  and the levels. `typed` checks a column-type record passed as is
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

- Each value becomes epoch milliseconds (UTC) when the chart reads the
  rows. A value may be an ISO 8601 string, a datetime, or epoch
  milliseconds.
- A year (`"2024"`) or a year and month (`"2024-03"`) is the start of that
  year or month in `zone`. A date alone (`"2024-03-05"`) is the start of that day in `zone`. A
  date-time with an offset (`"2024-03-05T14:30:00Z"`) is that instant. A
  date-time without one (`"2024-03-05T14:30"`) is that wall-clock time in
  `zone`. Any other value is an error that names the column and the value.
- A pandas, polars or pyarrow datetime column is a time column without a
  `typed` entry. A tz-aware datetime is an instant, read in its own time
  zone. A naive datetime or a date is a wall-clock time, like a string
  without an offset: it is read in the `zone` of the column's
  `Unit.time()` entry, or in UTC without one. Strings and numbers are
  never taken as times.
- An instant is a point: it has no zero, so a size channel refuses a time
  column (see `Trait.point` below).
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

**`Trait.point`.**

- `Trait.point()` says the unit's values are points: they have no real zero.
  0 °C is a place on the scale, not no temperature. A unit may have both
  `Trait.point()` and `Trait.diverging(midpoint)`.
- A channel that draws a size draws it from 0, so it refuses a column of
  points: `w`, `h`, `r`, `area`, a `ribbon`'s `h`, and the `size` of a
  [`stack`](/python/api/operators/stack), a [`tile`](/python/api/operators/tile)
  or a cut. It is an error for one row, for a mean of rows, and for a value
  of the unit written by hand. The error names the mark, the column and the
  unit. A time column is a column of points too.
- A position (`x`, `y`, `cy`, ...) takes a point, and so does a mark between
  two points (`y="low", y2="high"`). A count of points is a size like any
  other.
- The difference of two points is an amount in a unit of its own, which adds
  up. `Unit("°C", traits=[Trait.point()])` makes that unit and names it
  `"Δ°C"`. `Trait.point(difference=...)` uses a unit of your own.
- A column in °C with no `Trait.point()` keeps its zero.

**`HasCycle`.**

- `Trait.cyclic()` says the two ends of the unit's domain are joined. The
  domain is one turn, and its length is the period: 360 for degrees, 8 for
  eight compass points.

  ```python
  Compass = Unit(
      domain=Domain.discrete(["N", "NE", "E", "SE", "S", "SW", "W", "NW"]),
      traits=[Trait.cyclic()],
  )
  Degrees = Unit(
      "°",
      domain=Domain.continuous(min=0, max=360),
      traits=[Trait.cyclic()],
  )
  ```

- Its domain is a list of levels, or numbers with both ends.
- The domain also says where the loop is cut on a straight axis: 0 to 360, or
  -180 to 180. A column record with a `"domain"` of its own is an error in a cyclic
  unit.
- Numbers are read in one turn, from `min` up to but not including `max`. In
  degrees, 370 is 10, and 360 is 0.
- Levels are laid out in the order of the domain. The last level is next to
  the first, and neither is first or last.
- On the angle of [`polar`](/python/api/coords/polar) and
  [`clock`](/python/api/coords/clock), the domain fills the full turn.
- A [`line`](/python/api/marks/line) or a [`ribbon`](/python/api/marks/ribbon) along
  a cyclic column or key closes where its axis is a full turn and shows one
  period. On a straight axis, or on part of a turn, it stays open. A line in
  the order of another field stays open too.
- Over numbers, the unit's values are points, as with `Trait.point()`: a
  channel that draws a size refuses them. The difference of two is an amount
  in a unit of its own, `"Δ°"`.
- A mean of numbers is their mean direction: the mean of 350 and 10 is 0.
  Directions that cancel, such as 0 and 180, have no mean, which is an error.
  `.sum()`, `.median()`, `Merge.sum`, `Merge.max` and `Merge.min` of the
  column are errors.
- `Merge.first` and `Merge.last` along a cyclic key are errors.

**`CanSum`.**

- A `size` channel (`w`, `h`, ...), a [`stack`](/python/api/operators/stack), a
  [`tile`](/python/api/operators/tile) `size`, `field(x).sum()` and
  `field(x).normalize()` add up their values. Adding up values in a declared
  unit needs `CanSum`: without it, it is an error that names the column and
  the unit, and says to declare the unit with `Unit(name, traits=[Trait.summable()])`, or,
  for a unit of points (a time, a °C with `Trait.point()`), to subtract a
  reference first.
- A time column never has `CanSum`: two instants do not add up. Its
  difference does (`end - start` is a duration), and a mark with two
  positions (`x="start", x2="end"`) adds nothing.
- A column with no declared unit adds up without `Trait.summable()`, and so does
  a column whose unit is a name alone (`"km²"`), since that says nothing
  about whether the amounts add up.
- A size channel adds up its rows whenever it reads a column, even when a
  group has one row. A value of rows with keys combines by its merges
  instead (see [What reads the merges](#what-reads-the-merges)). A pipeline op that folds the rows first
  (`field(x).mean()`, `.count()`) adds nothing.
- `.count()`, `.distinct()` and `.normalize()` shares add up.
- The difference of two amounts is in their unit (USD − USD is USD). The
  difference of two points is in the unit of their differences: two times
  differ by a duration (`Unit.duration`).
- `CanSum` is the unit's, not the column's. A unit is its name, so two `Unit`s
  of one name in one chart's `typed` data, or in the columns two charts of one
  figure draw, must agree on `Trait.summable()` and `Trait.point()`: a
  disagreement is an error that names both columns. A column whose unit is a
  name alone takes the `CanSum` of a `Unit` of that name in the same chart; a
  stack of it also takes the `CanSum` of a `Unit` of that name in another
  chart of the figure.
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

## What reads the merges

Every visualization that combines a value's rows reads its merges. A value
is a column `values` names, `{}` included, or a key that a later `typed`'s
`keys` leaves out. Any other column of the table, and every column of rows
with no keys, is an undeclared number, even when it has a type that was not
declared, such as the time a datetime column gets.

- A [`stack`](/python/api/operators/stack) and a
  [`tile`](/python/api/operators/tile) show the sum of their parts, so the value
  they add needs `Merge.sum` along their `by` when it is a key, and along
  every key when it is not. A value that combines otherwise is the
  `cannot-sum` error. A stack is checked when the chart is laid out, a tile
  when it is built. A stack in [`Coord.polar()`](/python/api/coords/polar), a
  pie, is a stack.
- A channel given a column name alone (`h="price"` or `field("price")`)
  over rows that differ in one or more keys draws the value's merge, in
  place of the sum a size takes and the mean a position takes:

  | The rows differ in | The channel draws                                                                                                                                                                                   |
  | ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
  | no key             | the sum or the mean, as for an undeclared number                                                                                                                                                    |
  | one key            | the merge along it; `Merge.none` is the `cannot-combine` error                                                                                                                                      |
  | two keys or more   | the merge, when it is `Merge.sum` along each, or the value has `per` (the sum, or `Σ value · bottom / Σ bottom`, the bottom combined along the same keys); any other mix is the `merge-order` error |

- A position channel draws the merge as a size does. `y="price"` over rows of
  a `Merge.sum` value draws their sum, and over rows of a `Merge.max`
  value their largest, not their mean. A position over an undeclared
  number, which includes every column of rows with no keys, draws the mean.
- A fold written in the channel (`field(x).sum()`, `.mean()`, `.median()`)
  is used as written. `field(x).sum()` over rows that differ in a key needs
  `Merge.sum` along it, or it is the `cannot-sum` error.
- A sum of a value checks its unit where it is taken (see `CanSum`). A
  written `Merge.sum` is also checked when `typed` is called.
- A sum of an undeclared number goes ahead and records the note
  `assumed-sum` on the render's `widget.diagnostics` (see
  [render › Diagnostics](/python/api/core/render#diagnostics)). Notes are not
  printed. `render(strict=True)` makes the note an error. A mark over
  one row, and a fold written in the channel, sum nothing to note.
- A map computes new values, so `field("stock").map(lambda v: v * 2)` is an
  undeclared number even when `stock` is a declared value, and it does not
  read `stock`'s merges. When `stock` has no declared unit, a size over its
  rows sums the new values and records the note. When it has one, the size is
  an error, as `.sum()` after the map is, unless the map's `unit=` is a unit
  that adds up.

```text
error[cannot-sum] at stack({ by: "month" })
  can't stack `stock` by month: stacking adds lengths, and `stock` does not combine along month: the same items are in more than one month.
  stock: items; along warehouse: Merge.sum; along month: Merge.none("overlapping")
  declared at values.stock.merge.month
  fix: keep one month, or write the fold you mean, such as field("stock").mean()
```

```python
inventory = typed(
    rows,
    keys={"warehouse": {}, "month": Cell([Calendar.year, Calendar.month])},
    values={
        "sold": Unit("items", traits=[Trait.summable()]),
        "stock": {"unit": "items", "merge": {"month": Merge.none("overlapping")}},
        "price": {"unit": Unit("USD"), "per": "sold"},
    },
)

# One bar per month over both warehouses: the mean of price weighted by sold.
chart(inventory).flow(spread(by="month", dir="x")).mark(rect(h="price"))

# Refused: stock does not combine along month.
chart(inventory).flow(
    spread(by="warehouse", dir="x"), stack(by="month", dir="y")
).mark(rect(h="stock"))
```

## Example

A population pyramid is a two-level diverging order, with positive counts on
both sides:

::: gofish example:population-pyramid hidden
:::

```python
chart(
    typed(
        population,
        values={"sex": Unit(domain=Domain.discrete(["Women", "Men"]), traits=[Trait.diverging()])},
    )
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
    typed(sunflower, values={"x": "plane", "y": "plane"}),
).flow(scatter(x="x", y="y")).mark(circle(r=4, fill="i"))
```

A column of date strings is a time in `Unit.time()`:

::: gofish example:daily-price-line hidden
:::

```python
chart(typed(prices, values={"date": Unit.time()}), axes=True).mark(
    line(x="date", y="price", stroke="steelblue", stroke_width=2)
)
```

A month column already binned is a key typed `Cell`. With the warehouse, it
picks out one row:

```python
chart(
    typed(
        shipped,
        keys={"warehouse": {}, "month": Cell([Calendar.year, Calendar.month])},
        values={"units": Unit("units", traits=[Trait.summable()])},
    )
).flow(
    partition(by="month", dir="x"),
    stack(by="warehouse", dir="y"),
).mark(rect(h="units", fill="warehouse"))
```

A value says how it combines along each key. Cans on the shelf do not add up
over months, and a price combines as the mean weighted by the cans sold:

```python
Items = Unit("items", traits=[Trait.summable()])

typed(
    inventory,
    keys={"warehouse": {}, "month": Cell([Calendar.year, Calendar.month])},
    values={
        "sold": {"unit": Items},  # Merge.sum along both keys
        "stock": {"unit": Items, "merge": {"month": Merge.none("overlapping")}},
        "price": {"unit": "USD/item", "per": "sold"},  # Merge.mean(weight="sold")
    },
)
```

Five summary columns of one quantity title their axis once:

```python
pay = {"name": "Pay", "unit": Unit("USD")}

chart(
    typed(boxes, values={"lo": pay, "q1": pay, "q3": pay, "hi": pay}),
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
