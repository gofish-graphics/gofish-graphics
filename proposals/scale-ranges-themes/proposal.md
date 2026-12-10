# Scale ranges and themes

API proposal for #1324 (ranges of color and size scales) and the themes part
of #1396 (themes and textures). It replaces the 11-05 Scale Ranges page and
part 3 of the 11-22 Patterns, Effects and Themes page. Nothing here is built.

**Summary.** A theme is not a new mechanism. It is a set of scale ranges, and a
"role" such as a title size or a muted color is a value of an ordinary unit
that the user writes by hand instead of reading from a column. One new
primitive is needed: a hand-written value that carries a unit.

**Recommendation.** One record, `scales`, holds everything a chart or layer
says about a unit's scales: who shares its values, and where they go. A range
is a member of a family that already says what it is for (`Color`, `Size`,
`Font`), so no `color:` or `size:` key is needed. `theme` holds `scales` plus
default options for each kind of mark. This reverses the 11-05 choice of
`color: { Region: ... }`; "The fork" below compares four ways to organize it.

## Terms

- **Unit.** What a column's values are measured in, or the list of values they
  take. GoFish already has it: `Unit("USD")`, `Unit({ domain: Domain.discrete([...]) })`.
- **Scale.** The mapping from the values of one unit to something drawn. Its
  **domain** is the values it maps. Its **range** is where they go: positions,
  colors, glyph sizes, fonts.
- **Scope.** The subtree that shares one scale's domain. The render root is a
  scope, and so is a chart or layer that says `"independent"` for a unit
  (decided in #1445).
- **Role.** A value that names a job instead of a look: "title", "muted". The
  context decides the look. SwiftUI's `.headline` and CSS's `large` are roles.
- **Glyph.** A mark placed at a datum, whose own size is in another unit.

## The model: one table

Every channel value that is not a plain literal goes through a scale. A scale
has a domain and a range, and both are found by walking up from the mark.

| Value written on the mark                                                         | Domain                                                                                                  | Range                                                |
| --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| A column: `fill: "species"`                                                       | Collected from the data, inside the nearest chart that says `"independent"` for the unit, else the root | The nearest statement for the unit, else the default |
| A hand-written value of a unit: `fill: Tone("muted")`, `font: TextStyle("title")` | Declared on the unit, so there is nothing to collect or share                                           | The same lookup                                      |
| A relative length: `fr(1)`, `percent(50)`, `em(1.2)`                              | None                                                                                                    | The scope's room, or its base text size              |

A semantic font size is the second row: a discrete scale whose domain was
declared instead of collected. `fr()` is the third row: a number in a unit
whose pixel size the scope sets.

## Examples

### 1. Two color scales on one chart

![two color scales](img/two-color.png)

```js
chart(gapminder, {
  scales: {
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
// what GoFish's default theme declares, with the public API
const Tone = Unit("tone", {
  domain: Domain.discrete(["ink", "muted", "accent", "paper"]),
});
const defaultTheme = {
  scales: {
    tone: Color.palette({
      ink: "black",
      muted: "gray",
      accent: "#4190c5",
      paper: "white",
    }),
  },
  text: { fill: Tone("ink") },
  rect: { fill: Tone("accent") },
  // ... axes and legends use Tone("muted"), a label's halo Tone("paper")
};
```

```js
// a user's chart
chart(totals, {
  scales: {
    top: Color.palette({ yes: Tone("accent"), no: Tone("muted") }),
    tone: Color.palette({
      ink: "#222",
      muted: "#c9c9c9",
      accent: "#e4572e",
      paper: "white",
    }),
  },
})
  .flow(spread({ by: "lake", dir: "x" }))
  .mark(rect({ h: "count", fill: "top" }).label("count"));
```

`Tone("muted")` is the new primitive: a value of the unit `tone` that no
column supplied. Today only a column can carry a unit. The four names are a
convention of the default theme. The engine does not know them, and a user who
wants a fifth, or a unit of their own, declares it the same way.

The palette for `top` holds two of those values. A palette entry is a paint,
and a value of a unit is a paint that the scope resolves, as a pattern is.

![highlight, dark](img/highlight-dark.png)

```js
const dark = {
  scales: {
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
  scales: { top: Color.palette({ yes: Tone("accent"), no: Tone("muted") }) },
});
// the same flow and mark
```

This is the chart above with its own `tone` entry taken out and the theme put
in. One palette changes the bars, the labels and the axes, because the default
options of all of them refer to `tone`.

### 3. Text styles are a scale with ordered values

![text roles, default](img/type-default.png)

```js
spread({ dir: "y", spacing: 6, alignment: "start" }, [
  text({ text: "Seafood catch by lake", font: TextStyle("title") }),
  text({
    text: "Fish counted in six lakes, by species",
    font: TextStyle("subtitle"),
    fill: Tone("muted"),
  }),
  chart(seafood)
    .flow(
      spread({ by: "lake", dir: "x" }).label(field("count").sum()),
      stack({ by: "species", dir: "y" })
    )
    .mark(rect({ h: "count", fill: "species" })),
  text({
    text: "Source: example data",
    font: TextStyle("caption"),
    fill: Tone("muted"),
  }),
]);
```

`TextStyle` is declared like `Tone`, as `Unit("textStyle", ...)`, with five values in order: `caption`,
`label`, `body`, `subtitle`, `title`. Its default range is a hand-tuned table,
written in `em` so that it follows the scope's base text size:

```js
scales: {
  textStyle: Font.styles({
    caption: { size: em(0.83) }, // 10 px: tick and legend labels today
    label: { size: em(0.92) }, // 11 px: axis titles and data labels today
    body: { size: em(1) }, // 12 px: a text mark today
    subtitle: { size: em(1.17) }, // 14 px
    title: { size: em(1.5), weight: 600 }, // 18 px
  }),
}
```

No picture moves. The `font` option replaces `fontSize`, `fontFamily`,
`fontWeight` and `fontStyle` on `text` and on `.label()`. It takes a value of
a unit, a column, or a literal `{ size, family, weight, style }`. A font is
filled in field by field: what the mark or its text style leaves out (a
family, say) comes from the scope's `text` default.

![text roles, large](img/type-large.png)

```js
chart(seafood, { theme: { text: { font: { size: 15 } } } });
```

The base text size is the `text` mark's default size, so one statement
rescales every text in the figure, the axes included.

![text roles, print](img/type-print.png)

```js
const print = {
  scales: {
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
  text: { font: { family: "Georgia, serif" } },
  rect: { stroke: Tone("paper"), strokeWidth: 1 },
};
```

### 4. Because it is a scale, a column can use it

![nested treemap, a heading at every level](img/nested-levels.png)

```js
chart(world, {
  scales: { depth: Font.modular({ size: 20, ratio: 0.8, min: 10 }) },
})
  // ... a treemap nested by continent, region and country ...
  .mark(text({ text: "name", font: "depth" }));
// depth 0: 20 px, depth 1: 16 px, depth 2: 12.8 px, depth 3: 10.2 px, then 10 px
```

The graphic is nested to a depth the author does not know in advance, so no
table of named styles can cover it. The label reads its font from the `depth`
column, and one statement gives the rule for every depth.

![the same treemap, a flatter scale](img/nested-levels-tight.png)

```js
chart(world, {
  scales: { depth: Font.modular({ size: 16, ratio: 0.9, min: 10 }) },
});
```

![the same scale on an outline](img/nested-outline.png)

The same statement as the first picture, on a different layout of the same
data.

`Font.modular` is to `Font.styles` what `Color.gradient` is to
`Color.palette`: a rule over an ordered or numeric unit instead of a table. No
surveyed system lets data map onto its text roles.

### 5. A theme is `scales` plus default options

![one chart, four themes](img/themes-grid.png)

```js
const cogra = {
  scales: [
    // a statement with no unit: every unit it fits
    Color.palette([
      "white",
      Pattern.lines(),
      Pattern.lines({ angle: -45 }),
      Pattern.cross(),
      Pattern.dots(),
    ]),
    {
      tone: Color.palette({
        ink: "black",
        muted: "black",
        accent: "black",
        paper: "white",
      }),
    },
  ],
  rect: { stroke: Tone("ink"), strokeWidth: 1 },
};

chart(seafood, { theme: cogra })
  .flow(spread({ by: "lake", dir: "x" }), stack({ by: "species", dir: "y" }))
  .mark(rect({ h: "count", fill: "species" }));
```

A theme has two kinds of keys.

- `scales`: the chart option of the same name. `chart(d, { scales: X })` means
  `chart(d, { theme: { scales: X } })`.
- A mark's or chrome part's name (`rect`, `text`, `axis`, `legend`, `label`):
  default options for every one of that kind in scope, written with that
  thing's own options. An option written on the mark always wins.

The exported `defaultTheme` is the whole list of style defaults, written only
with values a user can write.

### 6. A theme on part of a figure

![three panels, the middle one dark](img/scoped-theme.png)

```js
spread({ dir: "x", spacing: 36 }, [
  panel("Lake A"),
  layer({ theme: [dark, { scales: Color.palette(lighter) }] }, [
    panel("Lake B"),
  ]),
  panel("Lake C"),
]);
```

The nearest statement wins. The middle panel's `tone` palette comes from its
layer, and the layer paints its `paper`. The theme is a list: example 2's
`dark`, then a lighter palette for the panel. The domain of `species` is still
shared, so each species keeps its place in the palette and the three panels
agree on which bar is which.

### 7. Sharing and a range in one record

![rain, shared](img/rain-shared.png)

```js
chart(cityRain, { scales: { rain: Color.gradient(["#eef4fa", "#08306b"]) } })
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

The outer chart says where rain values go. Each inner chart says it collects
its own rain values. A chart that says both writes a list:
`scales: { rain: ["independent", Color.gradient("blues")] }`.

### 8. A pattern's color from another field

![pattern by sex, color by species](img/color-and-pattern.png)

```js
chart(penguins, {
  scales: {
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
chart(gapminder, { scales: { Population: Size.max(60) } })
  .flow(scatter({ by: "Country", x: "FertilityRate", y: "LifeExpectancy" }))
  .mark(circle({ area: "Population", fill: "Region", opacity: 0.7 }));
```

`Size.fit()` is the default and names what main does today (the largest glyph
fills its room, 30 px at a point). `Size.max(n)` gives the largest value a box
of `n`. `Size.at(value, n)` gives a chosen value a box of `n`, so sizes
compare across charts. All three start at zero, so area stays in proportion to
the value.

## How a mark finds its scale

A mark with `fill: "rain"` asks two questions, and answers both by walking up
the tree.

1. **Whose values?** The nearest chart or layer whose `scales` says
   `"independent"` for `rain`, else the root. That chart's rain values are the
   domain.
2. **Which colors?** The nearest `Color` statement that names `rain`. If none
   names it, the nearest `Color` statement with no unit that fits. If none,
   the default theme's.

A statement that names the unit beats one that does not, however far away it
is. That is why a bare palette on a chart never repaints `tone`.

The two answers are independent. A range never starts a scope, and a scope
keeps the range it inherits (decided 12-04).

## The fork: how a chart organizes what it says about scales

What a scope can say forms a small table: one row per unit, and for each kind
of channel (position, color, size, font) who shares the values and what the
range is. The options differ in how that table is nested into records. Each is
written out on the same six cases. `P` is a palette, `G` a gradient, `S` a
size range.

| Case                                          | A. By channel, sharing apart                          | B. By unit (recommended)                          | C. By channel, sharing inside         | D. On the type                                    |
| --------------------------------------------- | ----------------------------------------------------- | ------------------------------------------------- | ------------------------------------- | ------------------------------------------------- |
| One palette                                   | `color: { species: P }`                               | `scales: { species: P }`                          | `color: { species: P }`               | `schema: { species: Unit({ color: P }) }`         |
| Color and size                                | `color: { Region: P }, size: { Population: S }`       | `scales: { Region: P, Population: S }`            | as A                                  | two schema entries                                |
| Own values and a range                        | `scales: { rain: "independent" }, color: { rain: G }` | `scales: { rain: ["independent", G] }`            | `color: { rain: ["independent", G] }` | `scales: { rain: "independent" }` plus the schema |
| One column on `y` and `fill`, own colors only | cannot say it                                         | `scales: { rain: { color: ["independent", G] } }` | `color: { rain: ["independent", G] }` | cannot say it                                     |
| A range for every unit                        | `color: P`                                            | `scales: P`                                       | `color: P`                            | none                                              |
| A theme's ranges                              | `{ color: {...}, size: {...}, font: {...} }`          | `{ scales: {...} }`                               | as A                                  | a theme cannot reach a unit                       |

**A. By channel, sharing apart.** This is the page's earlier recommendation and
the 11-05 and 12-08 decisions. It keeps today's `color:`. Its costs: the key
repeats the family (`color: { x: Color.* }`, `size: { x: Size.* }`,
`font: { x: Font.* }`), two records can name the same unit, and `scales` frees
a unit on every channel at once.

**B. By unit.** One record answers "what does this chart say about `rain`".
The family name says the channel, so there is no repeated key. A bare
statement means every unit, as `scales: "independent"` already does. A
hand-set domain (#1301) fits the same list: `rain: [Domain.continuous(0, 800), G]`.
Its costs: today's `color: Color.palette(...)` becomes `scales: Color.palette(...)`,
which reads less plainly for the simplest chart, and the rare per-channel case
needs a channel word inside the entry.

**C. By channel, sharing inside.** This is Vega-Lite's shape
(`resolve: { scale: { color: "independent" } }`) and Observable Plot's
(`color: { scheme }`). Per-channel sharing is its natural case. Its costs:
the `scales` option that just merged goes away, position needs a channel key of
its own (`position: { rain: "independent" }`), and "free this unit everywhere"
is written once per channel. Channels identify scales in those systems. In
GoFish units do: two color columns are two scales.

**D. On the type.** The range is part of the unit's declaration. It fails the
scoped theme (example 6): a dark panel would have to redeclare `tone`, and a
theme could not restyle a unit someone else declared. A unit says what values
are, and `schema` stays the place for that.

**Why B.** With `font` there are three range families, and under A each gets a
record whose key says nothing the family does not. Sharing and ranges are
found by the same walk up the tree, so there is no rule that separates them,
only a habit. And a theme is then one key, which is the smallest thing a theme
can be. Runner-up: A, if `chart(data, { color: Color.palette(...) })` on the
first page of the tutorial matters more than the rest.

## Words for a hand-written value of a unit

| Spelling                      | Reads as                 | Note                                                                                       |
| ----------------------------- | ------------------------ | ------------------------------------------------------------------------------------------ |
| `Tone("muted")` (recommended) | the tone "muted"         | Works for any unit: `USD(1200)`, `Celsius(0)` for a reference line                         |
| `datum("muted", Tone)`        | a datum in the unit tone | The long form; `datum(x)` exists today with no unit                                        |
| `Tone.values.muted`           | one of tone's values     | Only for a unit with a declared list                                                       |
| `Tone.levels.muted`           | one of tone's levels     | "Levels" is R's word for a factor's values; the code uses it inside, users have not met it |

Calling the unit needs no word at all, and it is the same act for a role and
for a number: put this value in this unit.

## Is a ratio type scale good practice?

![hand-tuned and ratio, side by side](img/text-levels-ladder.png)

For a fixed handful of roles, no. Every system checked ships a hand-tuned
table: Bringhurst's classical sizes, CSS, Apple, Material, Tailwind, Vega, the
Urban Institute's chart theme. The tuning always goes the same way, with small
steps below the body size and larger ones above it. CSS tried a single ratio
twice and gave it up: 1.5 "proved to be too large", and 1.2 "still created
issues for the small sizes" (CSS Fonts 4). Refactoring UI argues for a
hand-picked scale for the same reason, and its own scale is Tailwind's (12,
14, 16, 18, 20, 24, 30, 36, 48 ...). The picture shows it: a 1.2 ratio from a
12 px body puts the caption at 8.3 px. Hochuli's Detail in Typography is about
letter, word and line spacing and does not take a side. (The Refactoring UI
wording is from a summary of the book, and the Hochuli point is from the
book's contents list, not a reading of it.)

Chart practice uses three to five text levels within about 20% of the base
(ggplot2: 0.8, 1, 1.2; Vega: 10, 11, 12, 13) and leans on weight and gray for
the rest. Butterick: "use the smallest increment necessary to make a visible
difference."

So the default `TextStyle` range is a table, `Font.styles`, in `em`. A ratio
earns its place where a table cannot reach: depth that is not known in advance
(example 4). There it needs a floor, because sizes that keep shrinking become
unreadable. LaTeX stops shrinking at the third heading level and the old HTML
rule stopped at 0.67 em. `Font.modular({ size, ratio, min })` has the floor
built in. Below it, levels have to differ by weight, color or indent.

## What `fr()` has to do with it

`fr(1)` is a length in a unit whose pixel size the scope solves. A data length
(`h: "count"`) is the same: a number in a unit, and the scope decides how many
pixels one of it is. `em(1.2)` is the text version: 1.2 times the scope's base
text size, which is the `text` mark's default size. Typst and CSS have exactly
this (`1em`), ggplot2 has `rel()`, and SwiftUI has `@ScaledMetric`. Refactoring
UI warns that nested `em` sizes compound; here `em` always measures from the
scope's base, never from the parent's computed size, so they do not.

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

- Every system with both layers writes the per-kind defaults in terms of
  roles, and resolves the roles last. The theme here has the same two layers.
- Vega's named ranges are the closest to "a role is a value in a domain that
  the context maps". No system lets data map onto its roles.
- ggplot2 4.0's `ink`, `paper`, `accent` are fixed arguments of its theme
  constructors. Here the same four names are a convention of the default
  theme, declared with `Unit`.
- Sharing is written apart from a range in every system surveyed (Vega-Lite
  `resolve` beside `scale.range`, ggplot2 `facet_wrap(scales =)` beside
  `scale_*`), and never in a theme. B departs from that,
  for the reasons in "The fork".

## What this changes in the API

- `scales` on `chart` and `layer` also takes ranges: a member of `Color`,
  `Size` or `Font`, a record keyed by unit, or a list of these. An entry may
  be a list, as in `rain: ["independent", Color.gradient("blues")]`.
- The chart's `color` option goes; `color: X` becomes `scales: X`.
- `theme` on `chart` and `layer`: `scales` plus default options per kind of
  mark or chrome part; one theme or a list, later entries win (decided 11-22).
- A unit can be called with a value: `Tone("muted")`.
- New families: `Size` (`fit`, `max`, `at`) and `Font` (`styles`, `modular`).
  New exported units: `Tone` and `TextStyle`. New length: `em`.
- `text` and `.label()`: `font` replaces `fontSize`, `fontFamily`,
  `fontWeight`, `fontStyle`.
- A nested chart's statement wins over an outer one for the marks inside it.
  Today the first statement to reach a shared scale wins, which is the outer
  one.
- Not in this round: new axis and legend options (tick side, a baseline on an
  ordinal axis), and per-channel sharing. Axes and legends follow `tone` and
  `textStyle`; their own options come with legends (#1322).

## Smaller choices, made

Each is decided as stated unless Josh says otherwise.

- The names `ink`, `muted`, `accent`, `paper` and `caption`, `label`, `body`,
  `subtitle`, `title` are the default theme's convention (Josh, 12-10: an
  accepted set of names that people customize, not built in).
- `Size.max` takes numbers only. There is no minimum visible size. A `Size`
  statement for a unit that runs along an axis is an error that points to `h`
  or `w`.
- `Color.by` (one unit, two ranges split by a group) is dropped.
- A legend is drawn for a scale whose domain came from data. A role scale gets
  no legend.
- A scope whose `tone` palette sets `paper` paints it behind its own box.
- A key matches the way a `scales` key does today: a column, a quantity, or a
  declared unit name. An unknown key is an error.
- User-written range members (a custom `Font` or `Size` strategy) wait for
  #1101.

## What the prototypes showed

- A column of a title, a chart and a caption is a `spread`, not a `stack`;
  `stack` rejects children with no data size.
- `tile` has one padding for every edge and level, so a nested treemap cannot
  leave a header strip whose height depends on depth. Example 4's layout is
  computed with d3-hierarchy.
- A text mark has no "show only if it fits"; example 4 drops a heading that
  does not fit ("Southern Europe").
- Axes and legends take no font or color option, so every themed picture
  restyles them after rendering.
- Nothing can paint a background behind a figure of unknown size; `paper` was
  CSS on the container.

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
