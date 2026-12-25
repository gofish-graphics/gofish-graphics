# Points, ends and loops: the missing traits of a value

**In short.** Three facts about numbers are missing: a value can be a point with no zero, a space can have ends, and its ends can be joined. They are written the way main writes order and sums: the `domain` says which values exist, and the `traits` say how they behave. That adds two traits, `Trait.point()` and `Trait.cyclic()`, and one domain, `Domain.continuous({ min, max })`.

This is Claude’s proposal of 2026-12-24. Josh chose traits over the other two approaches, and the word `point`. Section 9 lists what he decided. `Trait.point()`, `Domain.continuous` and `Trait.cyclic()` are built on a branch. The wrap on a straight axis is not. “Main” below means GoFish before that branch.

## 1. The example: one weather station

A small table needs every missing fact at once, so it is a good test of a spelling. Each row is one day.

| Column     | Example  | Kind             | What main cannot say               |
| ---------- | -------- | ---------------- | ---------------------------------- |
| `temp`     | 10 °C    | point            | that 0 °C is not “none”            |
| `wind`     | 350°     | angle            | that 0° and 360° are one direction |
| `point`    | N, NE, E | levels in a loop | that NW is next to N               |
| `humidity` | 0.42     | size             | that it stops at 1                 |
| `rain`     | 12 mm    | size             | that it cannot be below 0          |

Terms used below. A **point** has gaps but no zero. A **size** has a zero at its end. A **vector** has a zero inside, so it can be negative. The Hierarchy tab of the [GoFish Type System page](https://claude.ai/artifact/AofV4dWnFyeZiFunfxKjKs) shows how they fit together.

## 2. The recommendation

```js
const Celsius = Unit("°C", { traits: [Trait.point()] });

const Degrees = Unit("°", {
  domain: Domain.continuous({ min: 0, max: 360 }),
  traits: [Trait.cyclic()],
});
const Compass = Unit({
  domain: Domain.discrete(["N", "NE", "E", "SE", "S", "SW", "W", "NW"]),
  traits: [Trait.cyclic()],
});

const Humidity = Unit("share", {
  domain: Domain.continuous({ min: 0, max: 1 }),
});
const Millimeters = Unit("mm", {
  domain: Domain.continuous({ min: 0 }),
  traits: [Trait.summable()],
});
```

```python
Celsius = Unit("°C", traits=[Trait.point()])

Degrees = Unit(
    "°",
    domain=Domain.continuous(min=0, max=360),
    traits=[Trait.cyclic()],
)
Compass = Unit(
    domain=Domain.discrete(["N", "NE", "E", "SE", "S", "SW", "W", "NW"]),
    traits=[Trait.cyclic()],
)

Humidity = Unit("share", domain=Domain.continuous(min=0, max=1))
Millimeters = Unit(
    "mm",
    domain=Domain.continuous(min=0),
    traits=[Trait.summable()],
)
```

- **`Trait.point()`** says the values have no zero. Their gaps are in a unit of their own, `Δ°C`, which adds up. GoFish makes that unit, as Pint does. To name it yourself, write `Trait.point({ difference: CelsiusChange })`.
- **`Trait.cyclic()`** says the two ends of the domain are joined. It is one trait for numbers and for levels. The period is the length of the domain, so nobody writes it twice.
- **`Domain.continuous({ min, max })`** gives the ends. Leave one out if there is no end on that side.

A plain number needs none of this. It keeps a real zero, as Josh decided in [#1051](https://github.com/gofish-graphics/gofish-graphics/issues/1051) (“a plain number has HasZero by default”).

### Ends that belong to one column

Revenue and profit are both in USD, and only revenue stops at 0. So the ends may also go beside `unit` in the column’s record, where `merge` already is:

```js
typed(shops, {
  values: {
    revenue: { unit: USD, domain: Domain.continuous({ min: 0 }) },
    profit: { unit: USD },
  },
});
```

```python
typed(
    shops,
    values={
        "revenue": {"unit": USD, "domain": Domain.continuous(min=0)},
        "profit": {"unit": USD},
    },
)
```

Most tables can skip this.

## 3. What each fact changes

### A point has no bar from zero, and can have a bar between two points

**A bar from 0 °C** (would be refused). Tuesday looks twice as warm as Monday, and in °F it does not. Main draws it when the column has no unit, and when the bars are means.

![A bar from 0 °C](bars-celsius.png)

```js
chart(typed(noon, { values: { celsius: Celsius } }))
  .flow(spread({ by: "day", dir: "x" }))
  .mark(rect({ h: "celsius" }));
```

```python
(
    chart(typed(noon, values={"celsius": Celsius}))
    .flow(spread(by="day", dir="x"))
    .mark(rect(h="celsius"))
)
```

**A bar from the low to the high** (draws). The length is a gap between two points, in Δ°C. It draws today and would still draw.

![A bar from the low to the high](temp-ranges.png)

```js
chart(typed(ranges, { values: { low: Celsius, high: Celsius } }))
  .flow(spread({ by: "day", dir: "x" }))
  .mark(rect({ y: "low", y2: "high" }));
```

```python
(
    chart(typed(ranges, values={"low": Celsius, "high": Celsius}))
    .flow(spread(by="day", dir="x"))
    .mark(rect(y="low", y2="high"))
)
```

The message would be: `rect needs a length for h, but “celsius” is a point in °C, so a bar from 0 means nothing. Draw a dot at it (y: "celsius"), or a bar between two points (y, y2).`

### A loop closes, on numbers and on names

**Wind on a clock, on main** (wrong on main). The data runs from 10° to 350°, and that range fills the turn. So 350° and 10° land on one point.

![Wind on a clock, on main](wind-on-clock.png)

```js
chart(typed(wind, { values: { degrees: Unit("°") } }), {
  coord: Coord.clock(),
})
  .flow(scatter({ by: "hour", x: "degrees", y: "one" }))
  .mark(circle({ r: 7, fill: "hour" }));
```

```python
(
    chart(typed(wind, values={"degrees": Unit("°")}), coord=Coord.clock())
    .flow(scatter(by="hour", x="degrees", y="one"))
    .mark(circle(r=7, fill="hour"))
)
```

**With Trait.cyclic()** (built since). The domain fills the turn. I made this picture by adding hidden rows. A chart can also set the range by hand today.

![With Trait.cyclic()](wind-on-clock-with-period.png)

```js
chart(typed(wind, { values: { degrees: Degrees } }), {
  coord: Coord.clock(),
})
  .flow(scatter({ by: "hour", x: "degrees", y: "one" }))
  .mark(circle({ r: 7, fill: "hour" }));
```

```python
(
    chart(typed(wind, values={"degrees": Degrees}), coord=Coord.clock())
    .flow(scatter(by="hour", x="degrees", y="one"))
    .mark(circle(r=7, fill="hour"))
)
```

**Hours of wind by compass point, open** (what an ordered key gives). The line stops at NW, though N is next to it.

![Hours of wind by compass point, open](rose-open.png)

```js
chart(typed(rose, { keys: { point: Ordered } }), {
  coord: Coord.clock(),
}).mark(line({ x: "point", y: "hours" }));
```

```python
(
    chart(typed(rose, keys={"point": Ordered}), coord=Coord.clock())
    .mark(line(x="point", y="hours"))
)
```

**The same, closed** (built since). A line over a cyclic key joins its last point to its first. I made both pictures from a column of angles, and this one by repeating N.

![The same, closed](rose-closed.png)

```js
chart(typed(rose, { keys: { point: Compass } }), {
  coord: Coord.clock(),
}).mark(line({ x: "point", y: "hours" }));
```

```python
(
    chart(typed(rose, keys={"point": Compass}), coord=Coord.clock())
    .mark(line(x="point", y="hours"))
)
```

### The same loop on a straight axis

This is the case in [#1427](https://github.com/gofish-graphics/gofish-graphics/issues/1427) (loops in data space). A ship sails east across the date line, where 180° and −180° are one place.

**The ship today** (wrong on main). The line joins the points from left to right, so it crosses the whole world.

![The ship today](ship-jumps.png)

```js
chart(typed(ship, { values: { lon: Unit("°") } })).mark(
  line({ x: "lon", y: "lat" })
);
```

```python
(
    chart(typed(ship, values={"lon": Unit("°")}))
    .mark(line(x="lon", y="lat"))
)
```

**With a cyclic longitude** (proposed). It leaves on the right and comes back on the left. I cut the line by hand here. `Domain.continuous({ min: -180, max: 180 })` says where the cut goes.

![With a cyclic longitude](ship-wraps.png)

```js
chart(typed(ship, { values: { lon: Longitude } })).mark(
  line({ x: "lon", y: "lat" })
);
```

```python
(
    chart(typed(ship, values={"lon": Longitude}))
    .mark(line(x="lon", y="lat"))
)
```

This is the hard example for the spelling. A period of 360 alone does not say whether the map runs from 0 to 360 or from −180 to 180. A domain does.

### Ends give the axis its range

**Humidity today** (draws). The axis stops near the wettest day, 0.61.

![Humidity today](humidity-to-data.png)

```js
chart(typed(days, { values: { humidity: Unit("share") } }))
  .flow(spread({ by: "day", dir: "x" }))
  .mark(rect({ h: field("humidity").mean() }));
```

```python
(
    chart(typed(days, values={"humidity": Unit("share")}))
    .flow(spread(by="day", dir="x"))
    .mark(rect(h=field("humidity").mean()))
)
```

**With both ends** (built since). The axis runs from 0 to 1, so a bar shows how full the air is.

![With both ends](humidity-to-full.png)

```js
chart(typed(days, { values: { humidity: Humidity } }))
  .flow(spread({ by: "day", dir: "x" }))
  .mark(rect({ h: field("humidity").mean() }));
```

```python
(
    chart(typed(days, values={"humidity": Humidity}))
    .flow(spread(by="day", dir="x"))
    .mark(rect(h=field("humidity").mean()))
)
```

One rule covers this and the wind clock: **when both ends are known, the axis runs between them.** Levels already work this way, since a level with no rows keeps its place. [#1001](https://github.com/gofish-graphics/gofish-graphics/issues/1001) proposes the same for numbers. A chart can still zoom with `scales`. One end alone moves nothing. It only refuses a value past it.

On an axis that has ends of its own, the column must fit: a share of a ternary space cannot be negative. A radius has no ends of its own. It is fitted to the data, so for profits from -10 to 20 the center is -10 and 0 is a ring. Left open: a space where the center stands for 0, so that a point at -r lands on the opposite side and a size cannot cross the center.

## 4. What others do

| System                                                                                                         | What you write                                                                                                                                                 | What it teaches                                                                                 |
| -------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| [Pint](https://pint.readthedocs.io/en/0.17/_sources/nonmult.rst.txt)                                           | `Q_(25.4, ureg.degC) - Q_(10., ureg.degC)` gives `delta_degree_Celsius`. Adding two °C is an error.                                                            | The unit of a gap can be made for you. This is why `difference` is optional here.               |
| [uom](https://docs.rs/crate/uom/0.38.0/source/src/si/temperature_interval.rs) (Rust)                           | two types, `ThermodynamicTemperature` and `TemperatureInterval`. The sum of the two is a temperature.                                                          | point + vector = point, as a type rule                                                          |
| [CF conventions](https://cfconventions.org/cf-conventions/conformance.html) (climate data)                     | `units_metadata = "temperature: on_scale"` or `"temperature: difference"`                                                                                      | °C alone is ambiguous even to experts, so they state it beside the unit                         |
| Lean’s mathlib                                                                                                 | `AddTorsor` for points, and [`AddCircle p`](https://leanprover-community.github.io/mathlib_docs/topology/instances/add_circle) for a line with its ends joined | a loop is a different space, made from the line and a length                                    |
| [ggperiodic](https://www.stats.bris.ac.uk/R/web/packages/ggperiodic/vignettes/wraping-around-ggplot2.html) (R) | `periodic(Z, x = c(0, 360))`                                                                                                                                   | the closest match: it states a loop by its two ends, on the data, and ggplot2 then wraps around |
| [JSON Schema](https://json-schema.org/understanding-json-schema/reference/numeric)                             | `minimum` and `maximum`, each on its own                                                                                                                       | an open side is left out, not written as infinity                                               |
| Flint                                                                                                          | flags such as `zeroBaseline: arbitrary` and `domainShape: cyclic`                                                                                              | the same facts, but the loop has no length in it. Our own Flint notes call that its weak part.  |
| [Vega-Lite](https://vega.github.io/vega-lite/docs/scale.html)                                                  | `scale: { zero: false }` on one channel                                                                                                                        | a workaround. It turns zero off in one chart, and says nothing about the data.                  |

Typed systems state the fact once, on the data. Chart libraries mostly fix the axis in each chart.

## 5. The other two approaches

Both can draw every picture above. They differ in where a fact goes.

### B. Each fact gets its own key on the unit

```js
Unit("°C", { difference: CelsiusChange });
Unit("°", { period: 360 });
Unit("share", { domain: Domain.continuous({ min: 0, max: 1 }) });
```

```python
Unit("°C", difference=CelsiusChange)
Unit("°", period=360)
Unit("share", domain=Domain.continuous(min=0, max=1))
```

- It is the shortest, and it is what the Traits tab and my last card recommended.
- But order, a midpoint and sums are already in `traits`, so a unit would say half its facts in one place and half in another. The API design page says “a unit is a domain plus traits”.
- `period` has no answer for a list of levels, and does not say where to cut a longitude.
- You must define `CelsiusChange` before you can write °C.

### C. Name the kind

```js
Unit("°C", { kind: Kind.point() });
Unit("°", { kind: Kind.angle({ period: 360 }) });
Unit("share", { kind: Kind.size({ max: 1 }) });
Unit("USD", { kind: Kind.vector() });
```

```python
Unit("°C", kind=Kind.point())
Unit("°", kind=Kind.angle(period=360))
Unit("share", kind=Kind.size(max=1))
Unit("USD", kind=Kind.vector())
```

- It teaches the hierarchy directly, and there is one word per column.
- But revenue is a size and profit is a vector, and both are in USD. Main allows one definition per unit, so the two would clash.
- A price is a size that does not add, so `Kind.size()` still needs a second fact.
- It lists the kinds where the traits compose them. A new combination would need a new kind.

|                                       | A. Domain and traits            | B. Own keys                          | C. Named kinds           |
| ------------------------------------- | ------------------------------- | ------------------------------------ | ------------------------ |
| New words                             | `point`, `cyclic`, `continuous` | `difference`, `period`, `continuous` | `Kind` and six members   |
| Fits what is merged                   | yes                             | partly                               | no, it replaces `traits` |
| A loop of numbers and a loop of names | one trait                       | two spellings                        | two spellings            |
| Where a longitude is cut              | the domain                      | not said                             | not said                 |
| Revenue and profit in one unit        | yes                             | yes                                  | no                       |

C would win if users find “which kind is it?” much easier to answer than “which facts hold?”. The Hierarchy picture can teach that without a new API.

## 6. Adding stays declared

My last card offered a bare `Unit("USD")` that adds by default. I no longer recommend it. Main reads a bare `Unit("°C")` as “does not add”, and stories and tests rely on that to refuse stacked temperatures. Prices and ratings also have a zero and do not add. So the zero does not settle it, and forgetting `Trait.summable()` gives an error you can read, where the other default gives a wrong chart.

Two new errors follow from the hierarchy, when the unit is made: `Trait.summable()` with `Trait.point()`, and with `Trait.cyclic()`. Two dates do not add, and neither do two directions.

## 7. How it fits the rest

| Part                                    | What happens                                                                                                                                                                                                                                                                                          |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Time                                    | `Unit.time()` becomes an ordinary unit with `Trait.point({ difference: Unit.duration })`. Today that is special to the engine.                                                                                                                                                                        |
| Merges                                  | a mean of a cyclic column is the circular mean, so 350° and 10° give 0°. `Merge.max` on it is refused.                                                                                                                                                                                                |
| Color                                   | a cyclic column asks for a palette that comes back around. That can come later.                                                                                                                                                                                                                       |
| Diverging                               | unchanged. `Trait.diverging(0)` still says where the middle is.                                                                                                                                                                                                                                       |
| Calendar cycles                         | unchanged. `Cell(Calendar.month({ of: Calendar.year }))` already says it, and sets the same fact.                                                                                                                                                                                                     |
| `Trait.ordered()` with `Trait.cyclic()` | an error. A loop has neighbors, and no first or last.                                                                                                                                                                                                                                                 |
| Saved charts and Python                 | the new facts are plain records: `HasDifference`, `HasEnds` and `HasCycle`. A record can leave out an open end, so nothing needs infinity.                                                                                                                                                            |
| Left for later                          | units that convert ([#1142](https://github.com/gofish-graphics/gofish-graphics/issues/1142)), columns that multiply ([#1326](https://github.com/gofish-graphics/gofish-graphics/issues/1326)) and a way to override a check ([#1326](https://github.com/gofish-graphics/gofish-graphics/issues/1326)) |

One thing stays fuzzy on purpose: whether `Unit("°C")` alone should ever refuse a bar. It has a zero until someone says `Trait.point()`, so an undeclared temperature still draws.

## 8. The order to build it in

1. `Trait.point()` and the check on lengths ([#1051](https://github.com/gofish-graphics/gofish-graphics/issues/1051), a real zero).
2. `Domain.continuous`, the check that a column fits its axis, and the axis range from two ends ([#1001](https://github.com/gofish-graphics/gofish-graphics/issues/1001)).
3. `Trait.cyclic()` on the clock, then on a line over names ([#1052](https://github.com/gofish-graphics/gofish-graphics/issues/1052), cyclic columns).
4. The wrap on a straight axis ([#1427](https://github.com/gofish-graphics/gofish-graphics/issues/1427)). It needs a line that can be cut, so it is its own step.

The first three are built, as one PR. `time.sequence` had a `cyclic` option that said the same fact about its field. It is gone, and the sequence reads the trait.

## 9. What Josh decided

- **Traits**, over separate keys or named kinds (2026-12-24).
- **`Trait.point()`**, not `Trait.position()`, because “position” suggests how something is drawn (2026-12-24).
- **Declared ends set the axis by default**, on a loop or not (2026-12-24). A chart replaces them with `scales: { share: { domain: Domain.extent().nice() } }`, or with a pair of its own.
