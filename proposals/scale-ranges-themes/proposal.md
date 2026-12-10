# Scale ranges and themes

API proposal for #1324 (ranges of color and size scales) and the themes part
of #1396 (themes and textures). It replaces the 11-05 Scale Ranges page and
part 3 of the 11-22 Patterns, Effects and Themes page. Nothing here is built.

**Summary.** A theme is not a new mechanism. It is a set of scale ranges, and a
"role" such as a title size or a muted color is a value of an ordinary unit
that the user writes by hand instead of reading from a column. One new
primitive is needed: a hand-written value that carries a unit. `scales` stays a
separate option, because it speaks about a scale's domain and a range speaks
about where the domain goes.

**Recommendation.** `color`, `size` and `font` on a chart or layer give ranges,
keyed by unit. `theme` is an object that holds the same three keys plus default
options for each kind of mark. The nearest statement around a mark wins. There
are no special role names: `ink` and `title` are levels of units that the
default theme declares with the public API.

## Terms

- **Unit.** What a column's values are measured in, or the list of levels they
  take. GoFish already has it: `Unit("USD")`, `Unit({ domain: Domain.discrete([...]) })`.
- **Scale.** The mapping from the values of one unit to something drawn. Its
  **domain** is the values it maps. Its **range** is where they go: positions,
  colors, glyph sizes, fonts.
- **Scope.** The subtree that shares one scale. The render root is a scope, and
  so is a chart or layer that names a unit in `scales` (decided in #1445).
- **Role.** A value that names a job instead of a look: "title", "muted". The
  context decides the look. SwiftUI's `.headline` and CSS's `large` are roles.
- **Glyph.** A mark placed at a datum, whose own size is in another unit.

## The model: one table

Every channel value that is not a plain literal goes through a scale. A scale
has a domain and a range, and both are settled inside a scope.

| Value written on the mark                                    | Domain                  | Who shares the domain                       | Range                                           |
| ------------------------------------------------------------ | ----------------------- | ------------------------------------------- | ----------------------------------------------- |
| A column: `fill: "species"`                                  | Collected from the data | `scales` (default: everyone under the root) | `color`, `size`, `font`, keyed by unit          |
| A hand-written value of a unit: `fill: muted`, `font: title` | Declared on the unit    | Nothing to share: the list is fixed         | The same `color`, `size`, `font`, keyed by unit |
| A relative length: `fr(1)`, `percent(50)`, `em(1.2)`         | None                    | None                                        | The scope's room, or its body text size         |

This is the answer to "how does this overlap with `scales`". They do not
overlap. `scales` is the domain column of this table, and it only has
something to say about the first row. Ranges and themes are the range column,
and they apply to the first two rows in the same way.

It is also the answer to the semantic font sizes. A title size is the second
row: a discrete scale whose domain was declared instead of collected. `fr()` is
the third row: a number in a unit whose pixel size the scope sets.

## Examples

### 1. Two color scales on one chart (decided 11-05)

![two color scales](img/two-color.png)

```js
chart(gapminder, {
  color: {
    Region: Color.palette("tableau10"),
    band: Color.palette({ "70+ years": "#222", "under 70": "#bbb" }),
  },
})
  .flow(scatter({ by: "Country", x: "FertilityRate", y: "LifeExpectancy" }))
  .mark(
    circle({
      area: "Population",
      fill: "Region",
      stroke: "band",
      strokeWidth: 2,
    })
  );
```

Today a chart has one color statement for every color scale, so this picture
needs colors computed by hand.

### 2. A role is a value of a unit

![highlight, light](img/highlight-light.png)

```js
const Tone = Unit("tone", {
  domain: Domain.discrete(["ink", "muted", "accent", "paper"]),
});
const { muted, accent } = Tone.levels;

chart(totals, {
  color: { top: Color.palette({ yes: accent, no: muted }) },
})
  .flow(spread({ by: "lake", dir: "x" }))
  .mark(rect({ h: "count", fill: "top" }).label("count"));
```

`Tone` is declared with today's `Unit`. `Tone.levels.muted` is the new
primitive: a value of the unit `tone` that no column supplied. It is short for
`datum("muted", Tone)`. Today `datum(x)` cannot carry a unit.

The palette for `top` holds two of those values. A palette entry is a paint,
and a value of a unit is a paint that the scope resolves, as a pattern is.

![highlight, dark](img/highlight-dark.png)

```js
const dark = {
  color: {
    tone: Color.palette({
      ink: "#c9c9d3",
      muted: "#4a4a57",
      accent: "#ffac8a",
      paper: "#16161d",
    }),
  },
};

chart(totals, {
  theme: dark,
  color: { top: Color.palette({ yes: accent, no: muted }) },
});
// the same flow and mark
```

The range of `tone` is set with the same unit-keyed `color` as example 1. The
chart code does not change.

GoFish ships `Tone` and declares it this way. The default theme refers to its
levels (text is `ink`, axes and legends are `muted`, a label's halo is `paper`),
so a dark theme sets one palette and the axes follow. `ink` is not a name the
engine knows. A user who wants a fifth level, or a second unit of their own
roles, declares it the same way.

### 3. Text styles are a scale with ordered levels

![text roles, default](img/type-default.png)

```js
const { title, subtitle, caption } = TextStyle.levels;
const { muted } = Tone.levels;

spread({ dir: "y", spacing: 6, alignment: "start" }, [
  text({ text: "Seafood catch by lake", font: title }),
  text({
    text: "Fish counted in six lakes, by species",
    font: subtitle,
    fill: muted,
  }),
  chart(seafood)
    .flow(
      spread({ by: "lake", dir: "x" }).label(field("count").sum()),
      stack({ by: "species", dir: "y" })
    )
    .mark(rect({ h: "count", fill: "species" })),
  text({ text: "Source: example data", font: caption, fill: muted }),
]);
```

`TextStyle` is a unit GoFish declares,
`Unit("textStyle", { domain: Domain.discrete(["caption", "label", "body", "subtitle", "title"]) })`,
with its five levels in order. The default range gives today's sizes: tick and
legend labels are `caption` (10 px), axis titles and data labels are `label`
(11 px), a text mark is `body` (12 px). No picture moves. The two new levels
are `subtitle` (14 px) and `title` (18 px, weight 600).

The `font` option replaces `fontSize`, `fontFamily`, `fontWeight` and
`fontStyle` on `text` and on `.label()`. It takes a value of a text unit, or a
literal `{ size, family, weight, style }`.

![text roles, large](img/type-large.png)

```js
chart(seafood, { font: { textStyle: Font.modular({ body: 15, ratio: 1.2 }) } });
```

One statement rescales every text in the figure, the axes included.
`Font.modular` places level `n` steps above `body` at `body * ratio^n`, the
way matplotlib's `small`, `large`, `x-large` work (exactly 1.2 per step).

![text roles, print](img/type-print.png)

```js
const print = {
  color: {
    tone: Color.palette({
      ink: "#3b2a1e",
      muted: "#8a7c6d",
      accent: "#c27a54",
      paper: "#f6f1e7",
    }),
    species: Color.palette([
      "#5b7a8c",
      "#c9a35a",
      "#8c6d8a",
      "#c27a54",
      "#7d8f5c",
    ]),
  },
  font: {
    textStyle: Font.styles({
      title: { size: 18, weight: 600, family: "Georgia, serif" },
      subtitle: { size: 14, family: "Georgia, serif" },
      body: { size: 12, family: "Georgia, serif" },
      label: { size: 11, family: "Georgia, serif" },
      caption: { size: 10, family: "Georgia, serif" },
    }),
  },
  rect: { stroke: Tone.levels.paper, strokeWidth: 1 },
};
```

`Font.styles` is the hand-tuned table (SwiftUI and Material tune each role by
hand). `Font.modular` and `Font.styles` are the two members of a `Font`
family, the way `Color.gradient` and `Color.palette` are for colors.

### 4. Because it is a scale, a column can use it

```js
// an outline: the depth column picks the text style
chart(outline, { schema: { depth: TextStyle } })
  .flow(spread({ by: "id", dir: "y" }))
  .mark(text({ text: "name", font: "depth" }));
```

No surveyed system lets data map onto its text roles or color roles. Here it
needs nothing extra, because a role scale is a scale. `stories/bluefish/OhmParseTree`
keeps `BIG_FONT`, `LABEL_FONT` and `NOTE_FONT` constants for this today. (No
picture yet.)

### 5. A theme is ranges plus default options

![one chart, four themes](img/themes-grid.png)

```js
const cogra = {
  color: {
    tone: Color.palette({
      ink: "black",
      muted: "black",
      accent: "black",
      paper: "white",
    }),
  },
  rect: { stroke: Tone.levels.ink, strokeWidth: 1 },
};

chart(seafood, {
  theme: cogra,
  color: Color.palette([
    "white",
    Pattern.lines(),
    Pattern.lines({ angle: -45 }),
    Pattern.cross(),
    Pattern.dots(),
  ]),
})
  .flow(spread({ by: "lake", dir: "x" }), stack({ by: "species", dir: "y" }))
  .mark(rect({ h: "count", fill: "species" }));
```

A theme has two kinds of keys.

- `color`, `size`, `font`: ranges. They are the chart options of the same
  name. `chart(d, { color: X })` means `chart(d, { theme: { color: X } })`.
- A mark's or chrome part's name (`rect`, `text`, `axis`, `legend`, `label`):
  default options for every one of that kind in scope, written with that
  thing's own options. An option written on the mark always wins.

The exported `defaultTheme` is the whole list of style defaults, written only
with values a user can write. This picture is from the 11-22 page; the axis
lines and inside ticks of the "cogra" panel were edited into the SVG by hand,
because an axis has no style options today.

### 6. A theme on part of a figure

![three panels, the middle one dark](img/scoped-theme.png)

```js
spread({ dir: "x", spacing: 36 }, [
  panel("Lake A"),
  layer({ theme: [dark, { color: Color.palette(lighter) }] }, [
    panel("Lake B"),
  ]),
  panel("Lake C"),
]);
```

The nearest statement wins. The middle panel's `tone` palette comes from its
layer, and the layer paints its `paper`. The theme is a list: example 2's
`dark`, then a lighter default palette for the panel, which is why its species
colors are lighter. The domain of
`species` is still shared, so each species keeps its place in the palette and
the three panels agree on which bar is which.

### 7. A range and `scales` on the same chart

![rain, shared](img/rain-shared.png)

```js
chart(cityRain, { color: { rain: Color.gradient(["#eef4fa", "#08306b"]) } })
  .flow(spread({ by: "city", dir: "x", spacing: 24 }))
  .mark(
    chart()
      .flow(spread({ by: "month", dir: "y", spacing: 2 }))
      .mark(rect({ w: 56, h: 20, fill: "rain" }))
  );
```

![rain, each city its own](img/rain-own.png)

```js
  .mark(
    chart({ scales: { rain: "independent" } })
      // the same flow and mark
  );
```

Both pictures are drawn by main today, with the range written unkeyed
(`color: Color.gradient(...)`).

`color` says where the values go. `scales` says whose values count. Each is
written once and neither implies the other (decided 12-04: a range written on
a nested chart is drawn over the shared values).

### 8. A pattern's color from another field

![pattern by sex, color by species](img/color-and-pattern.png)

```js
chart(penguins, {
  color: {
    sex: Color.palette({
      Female: Pattern.solid({ color: "species" }),
      Male: Pattern.lines({ color: "species" }),
    }),
  },
})
  .flow(spread({ by: "species", dir: "x" }), spread({ by: "sex", dir: "x" }))
  .mark(rect({ h: field("body mass").mean(), fill: "sex" }));
```

`fill: "sex"` is replaced by the entry for `sex`, and the `color: "species"`
inside it goes through the `species` scale. This is the same rule as example
2: a palette entry may hold a value that another scale resolves. A loop is an
error. Today the story writes this with a function mark and a ternary.

### 9. Glyph sizes

![Size.fit](img/size-fit.png) ![Size.max(60)](img/size-max.png)

```js
chart(gapminder, { size: { Population: Size.max(60) } })
  .flow(scatter({ by: "Country", x: "FertilityRate", y: "LifeExpectancy" }))
  .mark(circle({ area: "Population", fill: "Region", opacity: 0.7 }));
```

Unchanged from the 11-05 page. `Size.fit()` is the default and names what main
does today (the largest glyph fills its room, 30 px at a point). `Size.max(n)`
gives the largest value a box of `n`. `Size.at(value, n)` gives a chosen value
a box of `n`, so sizes compare across charts. All three start at zero, so area
stays in proportion to the value.

## Rules

1. A range statement is `color`, `size` or `font` on a chart or layer, or the
   same key inside a `theme`. Its value is a scale (`Color.palette(...)`: the
   default for every unit it fits), a record keyed by unit, or a list of
   these.
2. The nearest statement that names a unit wins, then the nearest unkeyed one
   that fits, then `defaultTheme`. A palette fits a discrete unit and a
   gradient fits a continuous one, as today.
3. A range never starts a scope. Only `scales` splits a domain. A role unit
   has a declared domain, so `scales` has nothing to split there.
4. A key matches the way a `scales` key does: a column, a quantity, or a
   declared unit name. An unknown key is an error.
5. `theme` takes one theme or a list; later entries win (decided 11-22).
6. A value of a unit may stand wherever a literal of its range may: in a
   channel, in a palette entry, in a theme's default options.

## The fork: where a unit's range is written

Recommended, and what the examples use:

```js
chart(rain, {
  scales: { rain: "independent" },
  color: { rain: Color.gradient("blues") },
});
```

Runner-up: one record per unit holds everything about its scale.

```js
chart(rain, {
  scales: { rain: { share: "independent", color: Color.gradient("blues") } },
});
```

The runner-up has one place per unit, and a hand-set domain (#1301) would sit
there too. I recommend the first for three reasons. A range inherits (the
nearest one wins) and sharing does not, so one record would hold two kinds of
statement with different rules. A theme is made of ranges and never of
sharing, so `theme.color` and `chart.color` can be one thing only if ranges
have their own key. And every system surveyed keeps sharing apart from ranges
and from themes (Vega-Lite `resolve` beside `scale.range` and `config`;
ggplot2 `facet_wrap(scales =)` beside `scale_*` and `theme()`).

## What `fr()` has to do with it

`fr(1)` is a length in a unit whose pixel size the scope solves. A data length
(`h: "count"`) is the same: a number in a unit, and the scope decides how many
pixels one of it is. `em(1.2)` would be the text version: 1.2 times the scope's
`body` size, so `font: { size: em(1.2) }` follows the theme where
`{ size: 14 }` does not. Typst and CSS have exactly this (`1em`), ggplot2 has
`rel()`, and SwiftUI has `@ScaledMetric`. It is the continuous companion of the
named levels: `title` is a named point, `em(k)` is any point. I recommend
adding `em` with the `font` option and nothing more in this round.

## Precedent

| System      | Role as a value the element holds                  | Defaults per kind of element                 | Who resolves                  | Can a user add roles                         |
| ----------- | -------------------------------------------------- | -------------------------------------------- | ----------------------------- | -------------------------------------------- |
| SwiftUI     | `.font(.headline)`, `.foregroundStyle(.secondary)` | views read the environment                   | the environment, per subtree  | no new text styles; new environment keys yes |
| CSS         | `font-size: large`, `var(--x)`, `Canvas`, `1.2em`  | selectors                                    | the cascade, per subtree      | custom properties yes                        |
| Typst       | `1.5em`                                            | `set text(...)`, `show heading`              | the enclosing block           | through `set` and `show`                     |
| Material 3  | system tokens (`md.sys.typescale.title-large`)     | component tokens that point at system tokens | CSS custom properties         | yes                                          |
| ggplot2 4.0 | `rel(1.2)`; `ink`, `paper`, `accent`               | the theme's element tree                     | the plot's theme, not a panel | no                                           |
| matplotlib  | `'large'`, `'x-small'` (1.2 per step)              | rcParams                                     | a `with` block                | no                                           |
| Vega        | `"range": "category"`, `"style": "guide-title"`    | `config.axis`, `config.title`                | top-level config only         | yes: new named ranges and styles             |

Three things to take from it.

- Every system with both layers writes the per-kind defaults in terms of
  roles, and resolves the roles last. The theme here has the same two layers.
- Vega's named ranges are the closest to "a role is a value in a domain that
  the context maps". No system goes further and lets data map onto its roles.
- ggplot2 4.0's `ink`, `paper`, `accent` are fixed arguments of the theme
  constructors. That is the closed list the 11-22 page copied, and what this
  proposal replaces with a declared unit.

Type scales are hand-tuned tables in SwiftUI, Material and Tailwind, and an
exact ratio only in matplotlib. So both `Font.styles` and `Font.modular` have
precedent.

## What this changes in the API

- `chart` and `layer` take `color`, `size`, `font` and `theme`. Today `layer`
  takes no `color`.
- `color` also takes a record keyed by unit, and a list.
- `Unit(...).levels` gives the values of a unit with declared levels;
  `datum(x, unit)` is the long form.
- New families: `Size` (`fit`, `max`, `at`) and `Font` (`styles`, `modular`).
  New exported units: `Tone` and `TextStyle`. New length: `em`.
- `text` and `.label()`: `font` replaces `fontSize`, `fontFamily`,
  `fontWeight`, `fontStyle`.
- A nested chart's statement wins over an outer one for the marks inside it.
  Today the first statement to reach a shared scale wins, which is the outer
  one.
- Not in this round: new axis and legend options (tick side, a baseline on an
  ordinal axis). Axes and legends follow `tone` and `textStyle`; their own
  options come with legends (#1322).

## Smaller choices, made

Each is decided as stated unless Josh says otherwise.

- The names of the levels (`ink`, `muted`, `accent`, `paper`; `caption`,
  `label`, `body`, `subtitle`, `title`) are the default theme's, not the
  engine's. They are the easiest thing here to rename.
- `Size.max` takes numbers only. There is no minimum visible size. `size:` for
  a unit that runs along an axis is an error that points to `h` or `w`.
- `Color.by` (one unit, two ranges split by a group) is dropped.
- A legend is drawn for a scale whose domain came from data. A role scale gets
  no legend.
- A scope that sets `paper` in `tone` paints it behind its own box.
- User-written range members (a custom `Font` or `Size` strategy) wait for
  #1101.

## Related issues

- #1324 scale ranges, keyed by data type. #1396 themes and textures (Arnav's
  ask). #222 theming. #380 theming and scales.
- #1056 and PR #1445: scale scopes and the `scales` option.
- #1322 legends. #1279 open interfaces for axes and legends.
- #641 emphasis, which example 2 covers. #1216 label colors assume a white
  page, which `paper` fixes.
- #1464 two color columns in one chart get the same palette colors. #1441 a
  stroke on another field than the fill never reaches the color scale.
- #1301 hand-set domains. #1101 user-written strategies.
