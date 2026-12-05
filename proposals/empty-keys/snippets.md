# Code blocks for the empty keys proposal

Each block is named by the comment above it. `page.html` places a block with
`{{code:name}}`, and `build.py` formats it.

<!-- id: data -->

```js
// Four groups, keys a to d. South has no c, and West has only b and c.
const sales = [
  { group: "North", key: "a", value: 5 },
  { group: "North", key: "b", value: 8 },
  { group: "North", key: "c", value: 6 },
  { group: "North", key: "d", value: 3 },
  { group: "South", key: "a", value: 7 },
  { group: "South", key: "b", value: 4 },
  { group: "South", key: "d", value: 6 },
  { group: "East", key: "a", value: 3 },
  { group: "East", key: "b", value: 6 },
  { group: "East", key: "c", value: 9 },
  { group: "East", key: "d", value: 5 },
  { group: "West", key: "b", value: 7 },
  { group: "West", key: "c", value: 4 },
];
```

<!-- id: today -->

```js
// Main today. Each group lists only the keys its own rows have.
chart(sales, { w: 420, h: 220, color: Color.palette("tableau10") })
  .flow(
    spread({ by: "group", dir: "x", spacing: 24 }),
    spread({ by: "key", dir: "x", spacing: 0 })
  )
  .mark(rect({ h: "value", fill: "key" }));
```

<!-- id: filled -->

```js
// Main today, with a 0 filled in for every missing key. This
// draws the gaps the proposal makes the default.
const filled = GROUPS.flatMap((group) =>
  KEYS.map(
    (key) =>
      sales.find((r) => r.group === group && r.key === key) ?? {
        group,
        key,
        value: 0,
      }
  )
);
chart(filled, { w: 420, h: 220, color: Color.palette("tableau10") })
  .flow(
    spread({ by: "group", dir: "x", spacing: 24 }),
    spread({ by: "key", dir: "x", spacing: 0 })
  )
  .mark(rect({ h: "value", fill: "key" }));
```

<!-- id: binned -->

```js
// Main today. The key is the same column as a number, 0 to 3,
// binned. A binned key's cells come from the column's type, so
// every group has every cell, and the empty ones leave gaps.
chart(salesN, { w: 420, h: 220, color: Color.palette("tableau10") })
  .flow(
    spread({ by: "group", dir: "x", spacing: 24 }),
    spread({ by: field("k").bin(Binning.step(1)), dir: "x", spacing: 0 })
  )
  .mark(rect({ h: "value", fill: "key" }));
```

<!-- id: decided -->

```js
// Decided. The key's levels are on its column's type, so every
// group's split lists a to d, and a missing key leaves a gap.
const Key = Unit({ domain: Domain.discrete(["a", "b", "c", "d"]) });
chart(sales, { w: 420, h: 220, schema: { key: Key } })
  .flow(
    spread({ by: "group", dir: "x", spacing: 24 }),
    spread({ by: "key", dir: "x", spacing: 0 })
  )
  .mark(rect({ h: "value", fill: "key" }));

// Decided. Dense groups: the split drops the levels its rows lack.
spread({ by: field("key").dropEmpty(), dir: "x", spacing: 0 });
```

<!-- id: decided-py -->

```python
Key = Unit(domain=Domain.discrete(["a", "b", "c", "d"]))
chart(sales, w=420, h=220, schema={"key": Key}).flow(
    spread(by="group", dir="x", spacing=24),
    spread(by="key", dir="x", spacing=0),
).mark(rect(h="value", fill="key"))

spread(by=field("key").drop_empty(), dir="x", spacing=0)
```

<!-- id: desugar -->

```js
// How every picture in the next section is drawn in today's API.
// Every group gets a row for every key, and a missing key's row
// is a placeholder. orEmpty calls the mark with a group's real
// rows, and calls EMPTY for a group with none.
const full = GROUPS.flatMap((group) =>
  KEYS.map(
    (key) =>
      sales.find((r) => r.group === group && r.key === key) ?? {
        group,
        key,
        value: 0,
        empty: true,
      }
  )
);
const orEmpty =
  (mark, empty) =>
  (rows, ...rest) => {
    const real = rows.filter((r) => !r.empty);
    return (real.length ? mark : empty)(real, ...rest);
  };
// The three candidates for EMPTY.
blank(); // E1. No size: w and h default to 0.
rect({ h: "value", fill: "key" }); // E2. The author's mark, called with [].
blank({ w: 20 }); // E3. A blank with a size.
```

<!-- id: case-i -->

```js
// (i) Bars that fill their slot.
chart(full, { w: 420, h: 120, color })
  .flow(
    spread({ by: "group", dir: "x", spacing: 24 }),
    spread({ by: "key", dir: "x", spacing: 0 })
  )
  .mark(orEmpty(rect({ h: "value", fill: "key" }), EMPTY));
```

<!-- id: case-ii -->

```js
// (ii) Bars with a pixel width.
chart(full, { w: 420, h: 120, color })
  .flow(
    spread({ by: "group", dir: "x", spacing: 24 }),
    spread({ by: "key", dir: "x", spacing: 0 })
  )
  .mark(orEmpty(rect({ w: 20, h: "value", fill: "key" }), EMPTY));
```

<!-- id: case-iii -->

```js
// (iii) Bars with a width from the data. n is 2, 5, 3 and 1 for
// a to d. A missing key has no n.
chart(full, { w: 420, h: 120, color })
  .flow(
    spread({ by: "group", dir: "x", spacing: 24 }),
    spread({ by: "key", dir: "x", spacing: 0 })
  )
  .mark(orEmpty(rect({ w: "n", h: "value", fill: "key" }), EMPTY));
```

<!-- id: case-text -->

```js
// (iv) Text labels: apple, fig, banana and kiwi for a to d.
chart(full, { w: 560, h: 40, color })
  .flow(
    spread({ by: "group", dir: "x", spacing: 24 }),
    spread({ by: "key", dir: "x", spacing: 4 })
  )
  .mark(orEmpty(text({ text: "label", fill: "key" }), EMPTY));
```

<!-- id: case-text-field -->

```js
// (iv) E2 with the columns named by field(...). With no rows,
// field("label") has no value, so nothing is drawn.
const label = text({ text: field("label"), fill: field("key") });
chart(full, { w: 560, h: 40, color })
  .flow(
    spread({ by: "group", dir: "x", spacing: 24 }),
    spread({ by: "key", dir: "x", spacing: 4 })
  )
  .mark(orEmpty(label, label));
```

<!-- id: case-circles -->

```js
// (iv) Circles with a radius from the data.
chart(full, { w: 420, h: 60, color })
  .flow(
    spread({ by: "group", dir: "x", spacing: 24 }),
    spread({ by: "key", dir: "x", spacing: 2 })
  )
  .mark(orEmpty(circle({ r: "value", fill: "key" }), EMPTY));
```

<!-- id: case-spacing -->

```js
// (v) The inner spread has spacing 8.
chart(full, { w: 420, h: 120, color })
  .flow(
    spread({ by: "group", dir: "x", spacing: 24 }),
    spread({ by: "key", dir: "x", spacing: 8 })
  )
  .mark(orEmpty(rect({ h: "value", fill: "key" }), EMPTY));
```

<!-- id: case-stack -->

```js
// (vi) Inside a stack. E3 is blank({ h: 20 }).
chart(full, { w: 300, h: 120, color })
  .flow(
    spread({ by: "group", dir: "x", spacing: 24 }),
    stack({ by: "key", dir: "y" })
  )
  .mark(orEmpty(rect({ h: "value", fill: "key" }), EMPTY));
```

<!-- id: case-binned -->

```js
// Main today, with no placeholder rows. The key is binned, so
// every group has every cell, and an empty cell calls the mark
// with no rows. Each chart in the picture uses one mark.
chart(salesN, { w: 420, h: 120, color })
  .flow(
    spread({ by: "group", dir: "x", spacing: 24 }),
    spread({ by: field("k").bin(Binning.step(1)), dir: "x", spacing: 0 })
  )
  .mark(rect({ h: "value", fill: "key" }));
// The others: rect({ w: 20, ... }), rect({ w: "n", ... }),
// text({ text: "label", fill: "key" }), circle({ r: "value", ... }),
// and stack({ by: field("k").bin(Binning.step(1)), dir: "y" }).
```

<!-- id: rule -->

```js
// What the author writes. The key's type lists a to d.
chart(sales, { schema: { key: Key } })
  .flow(
    spread({ by: "group", dir: "x", spacing: 24 }),
    spread({ by: "key", dir: "x", spacing: 0 })
  )
  .mark(rect({ h: "value", fill: "key" }));

// What it means for South, which has no c. The split makes one
// group for every level, and South's c calls the mark with [].
spread({ dir: "x", spacing: 0 }, [
  rect({ h: "value", fill: "key" })(rowsOf("South", "a")),
  rect({ h: "value", fill: "key" })(rowsOf("South", "b")),
  rect({ h: "value", fill: "key" })([]),
  rect({ h: "value", fill: "key" })(rowsOf("South", "d")),
]);
```

<!-- id: m1 -->

```js
// M1. A method on the mark. The argument is a mark, so it may be
// a mark function, which gets the group's key.
const bars = rect({ w: 20, h: "value", fill: "key" }).ifEmpty(
  rect({ w: 20, h: 3, fill: "#bbb" })
);
const labels = text({ text: "label", fill: "key" }).ifEmpty((rows, key) =>
  text({ text: `no ${key}`, fill: "#999" })
);
// In a stack the fallback must be a data amount. A size in
// pixels throws, as in the render below.
const parts = rect({ h: "value", fill: "key" }).ifEmpty(
  rect({ h: 3, fill: "#bbb" })
);

chart(sales, { schema: { key: Key } })
  .flow(
    spread({ by: "group", dir: "x", spacing: 24 }),
    spread({ by: "key", dir: "x", spacing: 0 })
  )
  .mark(bars);
```

<!-- id: m1-py -->

```python
bars = rect(w=20, h="value", fill="key").if_empty(
    rect(w=20, h=3, fill="#bbb")
)
labels = text(text="label", fill="key").if_empty(
    lambda rows, key: text(text=f"no {key}", fill="#999")
)
parts = rect(h="value", fill="key").if_empty(rect(h=3, fill="#bbb"))

chart(sales, schema={"key": Key}).flow(
    spread(by="group", dir="x", spacing=24),
    spread(by="key", dir="x", spacing=0),
).mark(bars)
```

<!-- id: m2 -->

```js
// M2. An option on the operator that splits, beside dropEmpty().
spread({
  by: "key",
  dir: "x",
  spacing: 0,
  empty: rect({ w: 20, h: 3, fill: "#bbb" }),
});
spread({
  by: "key",
  dir: "x",
  spacing: 4,
  empty: (rows, key) => text({ text: `no ${key}`, fill: "#999" }),
});
stack({ by: "key", dir: "y", empty: rect({ h: 3, fill: "#bbb" }) }); // throws, as in M1

// M2, the data form. A made-up row for each empty group, as
// tidyr's complete(fill = ...) does. The mark is drawn over it.
spread({ by: field("key").fillEmpty({ value: 0 }), dir: "x", spacing: 0 });
```

<!-- id: m2-py -->

```python
spread(by="key", dir="x", spacing=0, empty=rect(w=20, h=3, fill="#bbb"))
spread(
    by="key",
    dir="x",
    spacing=4,
    empty=lambda rows, key: text(text=f"no {key}", fill="#999"),
)
stack(by="key", dir="y", empty=rect(h=3, fill="#bbb"))

spread(by=field("key").fill_empty({"value": 0}), dir="x", spacing=0)
```

<!-- id: m3 -->

```js
// M3. Nothing new. The mark is already a function of its
// group's rows and key, so the author checks for no rows.
const bars = (rows, key) =>
  rows.length === 0
    ? rect({ w: 20, h: 3, fill: "#bbb" })
    : rect({ w: 20, h: "value", fill: "key" })(rows, key);
const labels = (rows, key) =>
  rows.length === 0
    ? text({ text: `no ${key}`, fill: "#999" })
    : text({ text: "label", fill: "key" })(rows, key);
```

<!-- id: m3-py -->

```python
# The lambda runs in Python. The engine calls back into Python
# for every group, which a plain mark does not need.
bars = lambda rows, key: (
    rect(w=20, h=3, fill="#bbb")
    if len(rows) == 0
    else rect(w=20, h="value", fill="key")(rows, key)
)
```

<!-- id: m-desugar -->

```js
// What M1 and M2 mean. Both are this function, written once.
mark.ifEmpty(fallback) ===
  ((rows, key, ...rest) =>
    (rows.length === 0 ? fallback : mark)(rows, key, ...rest));
```

<!-- id: m-render -->

```js
// The render below, in today's API (the story EmptyModifier).
// full and orEmpty are from "The empty slot's child".
chart(full, { w: 420, h: 120, color })
  .flow(
    spread({ by: "group", dir: "x", spacing: 24 }),
    spread({ by: "key", dir: "x", spacing: 0 })
  )
  .mark(
    orEmpty(
      rect({ w: 20, h: "value", fill: "key" }),
      rect({ w: 20, h: 3, fill: "#bbb" })
    )
  );

chart(full, { w: 560, h: 40, color })
  .flow(
    spread({ by: "group", dir: "x", spacing: 24 }),
    spread({ by: "key", dir: "x", spacing: 4 })
  )
  .mark(
    orEmpty(text({ text: field("label"), fill: field("key") }), (rows, key) =>
      text({ text: `no ${key}`, fill: "#999" })
    )
  );

chart(full, { w: 300, h: 120, color })
  .flow(
    spread({ by: "group", dir: "x", spacing: 24 }),
    stack({ by: "key", dir: "y" })
  )
  .mark(
    orEmpty(rect({ h: "value", fill: "key" }), rect({ h: 3, fill: "#bbb" }))
  );
```

<!-- id: wall -->

```js
// What is left. Separate chart(...) calls, each given its own
// rows, each work out their own levels. Station C has no Q1.
const panel = (s) =>
  chart(at(s), { w: 120, h: 140 })
    .flow(spread({ by: "quarter", dir: "x", spacing: 2 }))
    .mark(rect({ h: "rain", fill: "quarter" }));
spread({ dir: "x", spacing: 40 }, [panel("C"), panel("A"), panel("B")]);
```

<!-- id: wall-fix -->

```js
// Fix 1. Declare the levels.
const Quarter = Unit({ domain: Domain.discrete(["Q1", "Q2", "Q3", "Q4"]) });
const panel = (s) =>
  chart(at(s), { schema: { quarter: Quarter } })
    .flow(spread({ by: "quarter", dir: "x", spacing: 2 }))
    .mark(rect({ h: "rain", fill: "quarter" }));

// Fix 2. Give one chart all the rows.
chart(rain)
  .flow(spread({ by: "station", dir: "x", spacing: 40 }))
  .mark(
    chart()
      .flow(spread({ by: "quarter", dir: "x", spacing: 2 }))
      .mark(rect({ h: "rain", fill: "quarter" }))
  );
```
