# Empty keys

This page splits one question out of [Scale Scopes](https://claude.ai/artifact/ATwLwN4SibWUXt6orQEfNr), where grouped bars with missing keys came up. It builds on the [type system proposal](https://claude.ai/artifact/AofV4dWnFyeZiFunfxKjKs), which is not signed off. Nothing here is built.

## Summary

- A key with no rows in a group still gets a slot, and the slot's child is the author's mark called with no rows. This is what main already does for an empty bin, so it needs no second mechanism and no change to `spread`.
- The mark over no rows gives the size an author wants in every case tried, because a size summed over no rows is 0. The one bad case is a string channel that turns into literal text with no rows, which is a bug in the channel.
- For an author who wants a placeholder in the empty slot, there is a mark method, `.ifEmpty(mark)`. It is sugar for the mark function that checks for no rows, and that function stays as the other way to write it. All three points were decided on 2026-12-04, and none is built.

## What Josh wrote

> another example I'd like you to consider is a grouped bar chart where some of the bars are missing keys and others aren't

> this sounds good b/c it increases internal consistency

> for Q3 I think it would be great if that behavior falls out naturally rather than special-casing

> does it make sense to have key scale? would it be more natural to specify the key's domain elsewhere? (eg in the type idk)

> I don't think we should change how spread's layout works. Is it possible to desugar into the full spread by adding blank marks for empty keys?

> this seems pretty good\! how does this approach generalize to unevenly sized marks instead of equally sized as we have here? dropEmpty seems fine but I'm not sure what size the empty things should be and if that's a default we should be able to override or what

> We're getting sidetracked again. This is a cool issue but also deserves its own artifact. I would also be curious about a modifier for the empty case

> the .empty thing reminds me of nullish behavior in rust (though I'm not super familiar with it) and similar things with like haskell maybe

## Terms

- Level  
  A level is one possible value of a key column, e.g., a, b, c and d for the column `key`.
- Key  
  A key is the column a split groups its rows by, e.g., `spread({ by: "key" })`.
- Slot  
  A slot is the place a split gives one level, which holds the child drawn for that level's rows.
- Empty slot  
  An empty slot is the slot of a level that has no rows in this group, e.g., c in South.
- Dense group  
  A dense group lists only the levels its own rows have, so it has no empty slots.

## The problem in pictures

There are four groups and four keys, a to d. South has no c, and West has only b and c.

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

```js
// Main today. Each group lists only the keys its own rows have.
chart(sales, {
  w: 420,
  h: 220,
  color: Color.palette("tableau10"),
})
  .flow(
    spread({ by: "group", dir: "x", spacing: 24 }),
    spread({ by: "key", dir: "x", spacing: 0 })
  )
  .mark(rect({ h: "value", fill: "key" }));
```

![Grouped bars with no gaps](img/gb-today.png)

_Render of main. Each group is dense, so West is narrower and a key sits at a different place in each group._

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
chart(filled, {
  w: 420,
  h: 220,
  color: Color.palette("tableau10"),
})
  .flow(
    spread({ by: "group", dir: "x", spacing: 24 }),
    spread({ by: "key", dir: "x", spacing: 0 })
  )
  .mark(rect({ h: "value", fill: "key" }));
```

![Grouped bars with gaps](img/gb-filled-rows.png)

_Render of main with a 0 filled in for each missing row. This is the picture the decided default draws._

```js
// Main today. The key is the same column as a number, 0 to 3,
// binned. A binned key's cells come from the column's type, so
// every group has every cell, and the empty ones leave gaps.
chart(salesN, {
  w: 420,
  h: 220,
  color: Color.palette("tableau10"),
})
  .flow(
    spread({ by: "group", dir: "x", spacing: 24 }),
    spread({
      by: field("k").bin(Binning.step(1)),
      dir: "x",
      spacing: 0,
    })
  )
  .mark(rect({ h: "value", fill: "key" }));
```

![Grouped bars over a binned key, with gaps](img/dt-binned-key-gaps.png)

_Render of main. A binned key already leaves gaps, with nothing written._

## What is decided

<span class="decided">Decided 2026-12-04</span>

- Grouped bars with missing keys leave gaps by default, with a slot for every key.
- A key's list of levels lives on its column's type. Dense groups are written `by: field("key").dropEmpty()` on the split.
- The layout of `spread` does not change.

```js
// Decided. The key's levels are on its column's type, so every
// group's split lists a to d, and a missing key leaves a gap.
const Key = Unit({
  domain: Domain.discrete(["a", "b", "c", "d"]),
});
chart(sales, { w: 420, h: 220, schema: { key: Key } })
  .flow(
    spread({ by: "group", dir: "x", spacing: 24 }),
    spread({ by: "key", dir: "x", spacing: 0 })
  )
  .mark(rect({ h: "value", fill: "key" }));

// Decided. Dense groups: the split drops the levels its rows lack.
spread({
  by: field("key").dropEmpty(),
  dir: "x",
  spacing: 0,
});
```

```python
Key = Unit(domain=Domain.discrete(["a", "b", "c", "d"]))
chart(sales, w=420, h=220, schema={"key": Key}).flow(
    spread(by="group", dir="x", spacing=24),
    spread(by="key", dir="x", spacing=0),
).mark(rect(h="value", fill="key"))

spread(by=field("key").drop_empty(), dir="x", spacing=0)
```

The gaps come from one rule. **A split's groups are its key's levels, and the levels are on the column's type, declared or inferred where the data is typed.** A binned key follows this rule today, so its gaps are not special code. A plain key breaks it in these places, which the scale scopes page cites in full.

1.  A text column gets no inferred levels. Only a column of numbers gets a domain when the data is typed (`columnDomains`, `schema.ts:991`).
2.  The split lists only the keys its rows have (`Map.groupBy`, `datumProjection.ts:757`). Declared levels only reorder those keys. A binned key lists every cell (`binEntries`, `datumProjection.ts:571`).
3.  A palette counts only the keys it has seen in the render, so a level with no rows moves every later color (`_node.ts:1430`).

Changing these three is the whole change for one chart. A spread's ordinal space is over its children's keys, so it needs no change once the empty groups are among the children.

## The empty slot's child

A level with no rows still gets a group, so it still gets a child, and `spread` lays out the full list as it does today. What is left is what that child is and what size it has. Every picture in this section is a real render of today's API. Placeholder rows stand in for the empty groups, and a small function draws a chosen child for a group with no real rows.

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

The three candidates are these.

- **E1.** `blank()` with no size. Its `w` and `h` default to 0.
- **E2.** The author's mark called with no rows. A size from the data is 0, and a size in pixels or from the slot stays as written.
- **E3.** `blank()` with a size, here `w: 20`, or `h: 20` in a stack.

### Main's precedent, the empty bin

A binned key keeps its empty cells on main. An empty cell is a group with no rows, and the split calls the author's mark with that empty list. So main's rule is E2.

```js
// Main today, with no placeholder rows. The key is binned, so
// every group has every cell, and an empty cell calls the mark
// with no rows. Each chart in the picture uses one mark.
chart(salesN, { w: 420, h: 120, color })
  .flow(
    spread({ by: "group", dir: "x", spacing: 24 }),
    spread({
      by: field("k").bin(Binning.step(1)),
      dir: "x",
      spacing: 0,
    })
  )
  .mark(rect({ h: "value", fill: "key" }));
// The others: rect({ w: 20, ... }), rect({ w: "n", ... }),
// text({ text: "label", fill: "key" }), circle({ r: "value", ... }),
// and stack({ by: field("k").bin(Binning.step(1)), dir: "y" }).
```

![Six charts over a binned key, each with empty cells](img/ek-binned.png)

_Render of main, the story EmptyBinned._

### Each candidate on each case

```js
// (i) Bars that fill their slot.
chart(full, { w: 420, h: 120, color })
  .flow(
    spread({ by: "group", dir: "x", spacing: 24 }),
    spread({ by: "key", dir: "x", spacing: 0 })
  )
  .mark(orEmpty(rect({ h: "value", fill: "key" }), EMPTY));
```

![E1 no gaps; E2 and E3 gaps](img/ek-fill.png)

_(i) Render, the story EmptyFill._

```js
// (ii) Bars with a pixel width.
chart(full, { w: 420, h: 120, color })
  .flow(
    spread({ by: "group", dir: "x", spacing: 24 }),
    spread({ by: "key", dir: "x", spacing: 0 })
  )
  .mark(orEmpty(rect({ w: 20, h: "value", fill: "key" }), EMPTY));
```

![E2 and E3 leave 20 px gaps](img/ek-pixel-width.png)

_(ii) Render, the story EmptyPixelWidth._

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

![E1 and E2 leave no room](img/ek-data-width.png)

_(iii) Render, the story EmptyDataWidth._

```js
// (v) The inner spread has spacing 8.
chart(full, { w: 420, h: 120, color })
  .flow(
    spread({ by: "group", dir: "x", spacing: 24 }),
    spread({ by: "key", dir: "x", spacing: 8 })
  )
  .mark(orEmpty(rect({ h: "value", fill: "key" }), EMPTY));
```

![E1 leaves two spacings](img/ek-spacing.png)

_(v) Render, the story EmptySpacing._

```js
// (iv) Text labels: apple, fig, banana and kiwi for a to d.
chart(full, { w: 560, h: 40, color })
  .flow(
    spread({ by: "group", dir: "x", spacing: 24 }),
    spread({ by: "key", dir: "x", spacing: 4 })
  )
  .mark(orEmpty(text({ text: "label", fill: "key" }), EMPTY));
```

![E2 draws the word label](img/ek-text.png)

_(iv) Render, the story EmptyText. E2 draws the word "label"._

```js
// (iv) E2 with the columns named by field(...). With no rows,
// field("label") has no value, so nothing is drawn.
const label = text({
  text: field("label"),
  fill: field("key"),
});
chart(full, { w: 560, h: 40, color })
  .flow(
    spread({ by: "group", dir: "x", spacing: 24 }),
    spread({ by: "key", dir: "x", spacing: 4 })
  )
  .mark(orEmpty(label, label));
```

![Nothing drawn for a missing key](img/ek-text-field.png)

_(iv) Render, the story EmptyTextField._

```js
// (iv) Circles with a radius from the data.
chart(full, { w: 420, h: 60, color })
  .flow(
    spread({ by: "group", dir: "x", spacing: 24 }),
    spread({ by: "key", dir: "x", spacing: 2 })
  )
  .mark(orEmpty(circle({ r: "value", fill: "key" }), EMPTY));
```

![E1 and E2 leave no room](img/ek-circles.png)

_(iv) Render, the story EmptyCircles._

```js
// (vi) Inside a stack. E3 is blank({ h: 20 }).
chart(full, { w: 300, h: 120, color })
  .flow(
    spread({ by: "group", dir: "x", spacing: 24 }),
    stack({ by: "key", dir: "y" })
  )
  .mark(orEmpty(rect({ h: "value", fill: "key" }), EMPTY));
```

![E1 and E3 throw in a stack](img/ek-stack.png)

_(vi) Render, the story EmptyStack. E1 and E3 throw._

| Case                   | What an author most likely wants | E1, `blank()`               | E2, the mark over no rows                                          | E3, `blank({ w: 20 })`          |
| ---------------------- | -------------------------------- | --------------------------- | ------------------------------------------------------------------ | ------------------------------- |
| (i) bars fill the slot | A gap of one bar width           | No gap                      | Yes                                                                | A 20 px gap, near but not equal |
| (ii) `w: 20`           | A 20 px gap                      | No gap                      | Yes                                                                | Yes, with 20 written twice      |
| (iii) `w: "n"`         | No room                          | Yes                         | Yes                                                                | 20 px for nothing               |
| (iv) text              | Nothing drawn, no room           | Yes                         | Draws "label" with a string channel, a bug. Yes with `field(...)`. | 20 px for nothing               |
| (iv) circles           | Nothing drawn, no room           | Yes                         | Yes                                                                | 20 px for nothing               |
| (v) spacing            | One slot, every key in place     | Two spacings around nothing | Yes                                                                | Near, as in (i)                 |
| (vi) stack             | Adds nothing                     | Throws                      | Yes                                                                | Throws                          |

### The recommended rule

**An empty level's child is the author's mark called with no rows.** The child's size is whatever the mark's own options give it with no data. A size from the slot stays the slot, a size in pixels stays in pixels, and a size from the data is 0.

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

The rule has these failure cases.

- A string channel turns into literal text with no rows, so `text({ text: "label" })` draws "label" in every empty slot. A string names a column only when the first row has that column (`firstRowValue`, `channels.ts:409`). The fix is in the channel. A string should name a column when the rows' column type has that column, and an empty group would carry the column types. Until then, `field("label")` works. This bug is on main today for empty bins, and no issue tracks it yet.
- A mark with a constant part draws it in every empty slot, e.g., a bar with a stroke.
- A mark function that reads `rows[0]` throws on an empty group, as it does on an empty bin today.
- A mark whose size comes from its own data, such as a circle, leaves two spacings around nothing.

## A modifier for the empty case

The rule above gives the right size with nothing written. An author may still want to draw something in the empty slot, e.g., a grey stub or the words "no c". Today the author writes the mark as a function that checks for no rows. This section asks whether a modifier should say it more plainly.

### How GoFish marks take modifiers today

A mark takes modifiers as chained methods, listed under "Mark modifiers" in `apps/docs/docs/js/api/core/mark.md` and typed as `NameableMark` in `withGoFish.ts:376`.

| Method                         | What it does                                           | Argument                             |
| ------------------------------ | ------------------------------------------------------ | ------------------------------------ |
| `.name(n)`                     | Registers the mark's nodes for `ref` and `selectAll`.  | A string or a token                  |
| `.label(accessor, opts?)`      | Adds a label next to the mark.                         | A field or a function                |
| `.hidden(value?)`              | Lays the mark out and paints nothing.                  | A boolean or a function of the datum |
| `.zOrder(value)`               | Sets the paint order.                                  | A number or a function of the datum  |
| `.transition({ enter, exit })` | Says how the mark looks in each phase of an animation. | One slot per phase                   |
| `.tooltip(fields?)`            | Shows a box that describes the mark under the pointer. | A list of fields                     |
| `.translate({ x, y })`         | Moves the mark by a number of pixels.                  | Two numbers                          |

The naming rules in `api-design.md` say that a method may read the state of the thing it is called on, and that a method which sets a field of the node has no function twin. They also say to prefer an existing word. GoFish already uses "empty" for this case in `dropEmpty()`. `.hidden(fn)` is near but different. It keeps the slot and paints nothing, so it cannot draw a placeholder.

### Precedent outside GoFish

Entries marked "docs" were checked against the official documentation on 2026-12-04. The others are from memory.

| System        | Spelling                                                        | What it does                                                                                                                             | Source |
| ------------- | --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| Kotlin        | `list.ifEmpty { default }`                                      | Returns the collection if it is not empty, and otherwise the result of the function. This is the closest match for a collection of rows. | docs   |
| Kotlin        | `list.orEmpty()`                                                | Turns a null list into an empty list. It goes the other way, so a name like `orEmpty` would mislead here.                                | memory |
| Solid         | `<For each={items} fallback={...}>`                             | Draws the fallback when the list is empty.                                                                                               | memory |
| Svelte        | `{#each items as x}...{:else}...{/each}`                        | Draws the else branch when the list is empty.                                                                                            | memory |
| Django, Jinja | `{% for %}...{% empty %}`, Jinja `{% else %}`                   | Draws the empty branch of a loop over no items.                                                                                          | memory |
| SwiftUI       | `.overlay { if items.isEmpty { ContentUnavailableView(...) } }` | A view for "nothing here", which the author places with an ordinary condition.                                                           | memory |
| CSS           | `:empty`                                                        | Selects an element with no children, so a rule can style it.                                                                             | memory |
| D3            | `selection.join(enter, update, exit)`                           | Separate functions for data that gains or loses an element. It has no case for a group with no rows.                                     | memory |
| ggplot2       | `scale_x_discrete(drop = FALSE)`                                | Keeps the levels with no rows on the axis. It draws nothing there, which is E2 for a bar.                                                | memory |
| pandas, tidyr | `fillna(value)`, `complete(..., fill = list(...))`              | Fills in made-up values or made-up rows in the data, before any drawing.                                                                 | memory |

### The Rust and Haskell lens

Josh's note points at how Rust and Haskell handle a value that may be missing. In both, a type says "a value, or nothing", and a small set of functions gives a fallback for the nothing case. Rust's type is `Option`, with the cases `Some(x)` and `None`. Haskell's is `Maybe`, with `Just x` and `Nothing`.

| Spelling                                                           | What it does                                                                         | Source |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------------ | ------ |
| Rust `opt.unwrap_or(d)`                                            | The value inside, or the plain fallback `d`.                                         | docs   |
| Rust `opt.unwrap_or_else(f)`                                       | The same, with the fallback computed by `f` only when needed.                        | docs   |
| Rust `opt.unwrap_or_default()`                                     | The value inside, or the type's default value, e.g., 0.                              | docs   |
| Rust `opt.or(other)`, `opt.or_else(f)`                             | This option if it has a value, and otherwise another option of the same kind.        | docs   |
| Rust `opt.map_or(d, f)`                                            | `d` for nothing, and `f` applied to the value otherwise.                             | docs   |
| Rust `iter.max()`, `iter.reduce(f)`, `iter.next()`                 | Return an `Option`, which is `None` for no items. `iter.sum()` of no items is 0.     | memory |
| Haskell `fromMaybe d m`                                            | The value inside `m`, or `d`.                                                        | docs   |
| Haskell `maybe d f m`                                              | `d` for nothing, and `f` applied to the value otherwise.                             | docs   |
| Haskell `a <\|> b`                                                 | The first that is not empty. For lists, `[] <\|> xs` is `xs`.                        | memory |
| Haskell `foldr f z []`, `mempty`                                   | A fold over an empty list gives its starting value `z`. A sum's starting value is 0. | memory |
| Haskell `Data.List.NonEmpty`                                       | A list type that can never be empty.                                                 | memory |
| JS `a ?? b`, Python `a or b`, SQL `COALESCE(a, b)`, Swift `a ?? b` | The first value that is present, one line each in their languages.                   | memory |

In Rust's names, `or` means "another value of the same kind", `unwrap_or` means "a plain fallback", and the suffix `_else` means the fallback is computed by a function only when it is needed. The lens says three things about GoFish.

1.  **A modifier is a fallback.** A mark is a function from a group's rows to a picture, and a group with no rows is the "nothing here" case. A modifier says "this mark, or that one when there are no rows", which is what `unwrap_or`, `fromMaybe` and `<|>` say. So a name from the "or" family, e.g., `.orElse(mark)`, fits as well as one from the "empty" family, e.g., `.ifEmpty(mark)`. The "empty" family wins on two counts. Kotlin's `ifEmpty` is the exact case of a collection with a fallback, and GoFish already says "empty" in `dropEmpty()`. An "or" name also says nothing about which case is the missing one.
2.  **The recommended rule is a fold.** A fold over no items gives its starting value. A sum over no rows is 0, so a bar's height is 0, a width from the data is 0, and a stack adds nothing. That is why E2 gave the wanted size in every case. Some channels have no starting value, and the string bug is one of them. Those are the cases where an explicit fallback is needed.
3.  **A value or a function.** Rust splits `unwrap_or(d)` from `unwrap_or_else(f)` because computing `d` may cost something. GoFish needs no split. A mark is already a function of its rows and its key, so a fallback that names the missing key is a mark function, e.g., ``(rows, key) => text({ text: `no ${key}` })``. The render below shows the key arrives.

| Channel or summary                               | Its value over no rows                                 | What the empty slot draws                                                            |
| ------------------------------------------------ | ------------------------------------------------------ | ------------------------------------------------------------------------------------ |
| A size from a column, summed, e.g., `h: "value"` | 0                                                      | A bar of height 0 in a full slot                                                     |
| A count                                          | 0                                                      | Nothing, of size 0                                                                   |
| A width from a column, `w: "n"`                  | 0                                                      | No room                                                                              |
| A size in pixels, `w: 20`                        | 20, which reads no rows                                | A 20 px slot                                                                         |
| No size, so the slot                             | The slot                                               | One slot                                                                             |
| A mean, a minimum or a maximum                   | No value                                               | Should be nothing. Not checked on main.                                              |
| Text from a column, `text: "label"`              | No value                                               | The literal word "label" today, a bug. Nothing with `field("label")`.                |
| A color from a column, `fill: "key"`             | No value from the rows, though the group knows its key | The literal string "key" today, the same bug. It does not show on a bar of height 0. |

### Three candidate spellings

Each is shown on the same three cases: bars with `w: 20`, text labels, and a stack. All three draw the same picture, because all three mean the same function, written once below.

```js
// What M1 and M2 mean. Both are this function, written once.
mark.ifEmpty(fallback) ===
  ((rows, key, ...rest) =>
    (rows.length === 0 ? fallback : mark)(rows, key, ...rest));
```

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

![Grey stubs in empty bar slots, no c labels, and a stack that throws](img/ek-modifier.png)

_Render of today's API, the story EmptyModifier, written with the mark function form. It draws what each spelling below would draw. The labels' fallback names the missing key, so the key arrives. In the stack, a 3 px stub throws, because a stack adds data amounts and a size in pixels has none._

#### M1. A method on the mark, `.ifEmpty(mark)`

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

```python
bars = rect(w=20, h="value", fill="key").if_empty(
    rect(w=20, h=3, fill="#bbb")
)
labels = text(text="label", fill="key").if_empty(
    lambda rows, key: text(text=f"no {key}", fill="#999")
)
parts = rect(h="value", fill="key").if_empty(
    rect(h=3, fill="#bbb")
)

chart(sales, schema={"key": Key}).flow(
    spread(by="group", dir="x", spacing=24),
    spread(by="key", dir="x", spacing=0),
).mark(bars)
```

It sits on the mark, which is where "what to draw for no rows" belongs, because the mark is already the function of the rows. It works with anything that calls a mark, so it works in a spread, a stack, a binned key and a nested chart alike. It crosses to Python as data, a mark inside a mark, so the engine never calls back into Python. It also sidesteps the string bug, because the main mark is never called with no rows. Other names in the same place are `.empty`, `.whenEmpty`, `.orElse` and `.placeholder`. `.empty()` reads like a question, "is it empty?".

#### M2. On the split, beside `dropEmpty()`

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
stack({
  by: "key",
  dir: "y",
  empty: rect({ h: 3, fill: "#bbb" }),
}); // throws, as in M1

// M2, the data form. A made-up row for each empty group, as
// tidyr's complete(fill = ...) does. The mark is drawn over it.
spread({
  by: field("key").fillEmpty({ value: 0 }),
  dir: "x",
  spacing: 0,
});
```

```python
spread(
    by="key",
    dir="x",
    spacing=0,
    empty=rect(w=20, h=3, fill="#bbb"),
)
spread(
    by="key",
    dir="x",
    spacing=4,
    empty=lambda rows, key: text(
        text=f"no {key}", fill="#999"
    ),
)
stack(by="key", dir="y", empty=rect(h=3, fill="#bbb"))

spread(
    by=field("key").fill_empty({"value": 0}),
    dir="x",
    spacing=0,
)
```

An `empty` option on the operator puts a mark on the split, so every operator that splits needs the option, and a nested chart under the split has no single mark to replace. The data form, `fillEmpty(...)`, mirrors `dropEmpty()` and `dropNulls()` in name, and it is tidyr's `complete`. It is a different thing, because it makes up a row. A made-up row enters counts, means, tooltips and labels, so a count of an empty group would be 1.

#### M3. Nothing new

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

```python
# The lambda runs in Python. The engine calls back into Python
# for every group, which a plain mark does not need.
bars = lambda rows, key: (
    rect(w=20, h=3, fill="#bbb")
    if len(rows) == 0
    else rect(w=20, h="value", fill="key")(rows, key)
)
```

It needs no new name, and it is what M1 desugars to. In Python it is a lambda, which the engine calls back into Python to run, once per group. An author must also remember to pass the key on to the main mark.

### Overlap check

- M1 is an exact composition of what exists, a mark function with one condition, so it is defined by that rewrite.
- M1 and `.hidden(fn)` share a small degenerate case. `.ifEmpty(blank())` with a size and a hidden mark both leave a slot that paints nothing.
- M2's option overlaps M1 in full, in a second place, so having both would be two ways to say one thing.
- M2's data form overlaps `derive`, which can already add rows.

### Recommendation

**M1, spelled `.ifEmpty(mark)`.** The fallback is a fact about the mark, the word "empty" is already in GoFish, Kotlin uses the same name for the same case, and it serializes in Python with no callback. The runner-up is M3, adding nothing, which is the right pick if placeholders in empty slots turn out to be rare in the gallery.

## What is left

One case does not get the gaps. The levels are not declared, and the panels are separate `chart(...)` calls, each given its own rows, so each works out its own list of levels.

```js
// What is left. Separate chart(...) calls, each given its own
// rows, each work out their own levels. Station C has no Q1.
const panel = (s) =>
  chart(at(s), { w: 120, h: 140 })
    .flow(spread({ by: "quarter", dir: "x", spacing: 2 }))
    .mark(rect({ h: "rain", fill: "quarter" }));
spread({ dir: "x", spacing: 40 }, [panel("C"), panel("A"), panel("B")]);
```

![Three panels; C has three bars where A and B have four](img/range-same-palette.png)

_Render of main, the story RangeSamePalette. C has no Q1 slot, and its Q2 takes the first color._

The answer is to declare the levels, or to give one chart all the rows. Both give C an empty Q1 under the proposed rule, with no engine change. A lint could warn when separate charts in one render list different levels of one column, e.g., "Panels list different levels of quarter. C has no Q1. Declare the levels, or chart all the rows together." It is not built.

```js
// Fix 1. Declare the levels.
const Quarter = Unit({
  domain: Domain.discrete(["Q1", "Q2", "Q3", "Q4"]),
});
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

## Decisions

All three were decided by Josh on 2026-12-04. Nothing is open.

1.  An empty level's child is the author's mark called with no rows, as for an empty bin on main.
2.  GoFish adds a modifier for the empty case, spelled `.ifEmpty(mark)` on the mark. It is sugar. The mark function that checks for no rows stays, and an author may write either.
3.  The string channel that turns into literal text with no rows is filed as issue \#1423.

> yeah I really like this being just sugar since it seems to capture a common idiom but shouldn't be the only way kinda like for vs while

Nothing on this page is built.

## Related issues

- **\#1147** (open). Categorical levels are part of the schema, so every group keeps every level. This is the decided gaps default.
- **\#1056** (open). Whether the chart is the only root of a continuous space. Its question 4 asks whether the rule applies to ordinal spaces.
- **\#763** (closed). `bin()` must emit empty bins, which made main's empty bin the precedent here.
- **\#1260** (open). Labels drop aggregate text for empty groups, a near case of what a channel shows over no rows.
- **\#997** (open). A color scale's order comes from the schema, which point 3 of the rule needs.
- **\#1001** (open). Schema types are the default scale domains.
- **\#1126** (merged PR). Quantity axis titles. The scale scopes page cites it for a rule an author would have to work out case by case.
- **\#742** (merged PR). Where `dropNulls()` got its name, from polars.
