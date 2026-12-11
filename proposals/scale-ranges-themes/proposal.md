# Scale ranges and themes

API proposal for #1324 (ranges of color and size scales) and the themes part
of #1396 (themes and textures). It replaces the 11-05 Scale Ranges page and
part 3 of the 11-22 Patterns, Effects and Themes page. Nothing here is built.

**Summary.** A scale definition is a record for one field: one `domain` and
one range per channel. A theme is a plain record of scale definitions that the
user spreads into `scales`. A role such as "muted" or "title" is a value of an
ordinary unit, written `Tone("muted")`, and the default options of marks and
guides are fixed references to roles.

**Decided (12-10).** A definition is a record, never a bare range. The field
is outside and the channel inside: `Population: { domain, color, size }`. A
hand-written value of a unit is the unit called: `Tone("muted")`. Every part a
nested definition leaves out is inherited (rule 2 below). There is no `theme`
option: a theme is a record spread into `scales`, and GoFish exports its
built-in themes as `Theme.light` and `Theme.dark`. A field has one domain
in a scope: everything its marks occupy, on any channel (see "What a field's
domain is").

**Open.** The `discrete` and `continuous` keys for a field's kind of values,
and the channel words (see "Still open").

## Terms

- **Unit.** What a column's values are measured in, or the list of values they
  take. GoFish already has it: `Unit("USD")`, `Unit({ domain: Domain.discrete([...]) })`.
- **Scale.** The mapping from the values of one unit to something drawn. Its
  **domain** is the values it maps. Its **range** is where they go: positions,
  colors, glyph sizes, fonts.
- **Scope.** The subtree that shares one scale's values: the root, and any
  chart that says `domain: "independent"` or states a domain.
- **Role.** A value that names a job instead of a look: "title", "muted". The
  context decides the look. SwiftUI's `.headline` and CSS's `large` are roles.
- **Glyph.** A mark placed at a datum, whose own size is in another unit.

## The two rules

Decided 12-10: rule 2. This section and the examples below are the record of
why.

A nested chart writes `scales: { species: { color: Color.palette("tableau10") } }`.
It states a color range and no domain.

- **Rule 1, a definition starts a scope.** Naming the field is enough: the
  chart collects its own `species` values. To use the outer values it writes
  `domain: "inherited"`.
- **Rule 2, every part left out is inherited.** The chart uses the outer
  `species` values with its own colors. To collect its own values it writes
  `domain: "independent"`, or states a domain.

Under both rules, a stated domain (`domain: [0, 100]`) belongs to the chart
that states it, the root inherits its domain from the data and its ranges from
`Theme.light`, and a statement that equals what it would inherit changes nothing.

## Examples that decide it

Every picture is drawn by main today. The code under each is the proposed
spelling, once per rule where the rules differ.

### A. A palette restated in every panel

![](img/palette-shared.png)
Caption: Rule 2. Drawn by main today from panels that each state the palette.

![](img/palette-own.png)
Caption: Rule 1. Drawn by main today with `"independent"` added to each panel.

```js
chart(panelRows)
  .flow(spread({ by: "lake", dir: "x", spacing: 24 }))
  .mark(
    chart({ scales: { species: { color: Color.palette("tableau10") } } })
      .flow(spread({ by: "species", dir: "x" }))
      .mark(rect({ h: "count", fill: "species" }))
  );
```

One piece of code, two pictures. Under rule 1 Bass is blue in Lake A and
orange in Lake C, with no warning. Under rule 2 restating a palette is
harmless. **Rule 2.**

### B. One highlighted panel

![](img/highlight-panel-own.png)
Caption: Drawn by main today. Main needs `"independent"` on every panel to get this, and the slots line up only because every lake lists the species in the same order.

```js
const colors = Color.palette("tableau10");
const grays = Color.palette(["#444", "#777", "#aaa", "#ddd"]);

chart(panelRows)
  .flow(spread({ by: "lake", dir: "x", spacing: 24 }))
  .mark((d) =>
    chart(d, {
      scales: { species: { color: d[0].lake === "Lake B" ? colors : grays } },
    })
      .flow(spread({ by: "species", dir: "x", spacing: 2 }))
      .mark(rect({ h: "count", fill: "species" }))
  );

// rule 1: every panel adds
scales: { species: { domain: "inherited", color: ... } }
```

The panels must agree on which species is which, so the domain has to be the
outer one. On main today the second palette is ignored without a warning: the
first statement to reach a shared scale wins. **Rule 2.**

### C. Two gradients over one field

`ColorScales/PairedPalettes` wants a warm gradient for one group of bars and a
cold one for the other, over the same `value` extent. Main cannot say it, and
the story computes colors by hand in `derive`.

```js
// rule 2, in each group's chart
scales: { value: { color: Color.gradient("oranges") } }
// rule 1
scales: { value: { domain: "inherited", color: Color.gradient("oranges") } }
```

**Rule 2.**

### D. A theme on one panel

![](img/scoped-theme.png)

```js
const lighter = {
  species: {
    color: Color.palette([
      "#5aa9e6",
      "#f4d35e",
      "#b38bdf",
      "#ff9f6e",
      "#5fd3a0",
    ]),
  },
};

layer({ scales: { ...lighter } }, [...]);
```

A theme is a record of scale definitions, spread into the panel's `scales`.
Under rule 1, putting a theme on one panel would split that panel's data from its neighbors for every field the
theme names. Under rule 2 a theme only restyles. **Rule 2.**

### E. Free y: each panel its own axis

![](img/free-y-shared.png)

![](img/free-y-own.png)

```js
// rule 2
chart({ scales: { visitors: { domain: "independent" } } });
// rule 1
chart({ scales: { visitors: {} } });
```

Rule 1 is shorter here, but `{}` says nothing a reader can see. **Rule 1 by
length, rule 2 by reading.**

### F. y shared within a row

![](img/row-shared-y.png)

```js
chart(storeSales)
  .flow(spread({ by: "region", dir: "y", spacing: 30 }))
  .mark(
    chart({ scales: { sales: { domain: "independent" } } }) // the row
      .flow(spread({ by: "store", dir: "x", spacing: 30 }))
      .mark(
        chart()
          .flow(spread({ by: "quarter", dir: "x", spacing: 2 }))
          .mark(rect({ h: "sales" }))
      )
  );
```

The statement goes on the row, where the shared values start. The same under
both rules except for `{}`. **Tie.**

### G. A heatmap per panel, each over its own values

![](img/rain-shared.png)

![](img/rain-own.png)

```js
chart(cityRain, { scales: { rain: { color: Color.gradient("blues") } } })
  .flow(spread({ by: "city", dir: "x", spacing: 24 }))
  .mark(
    chart({ scales: { rain: { domain: "independent" } } }) // rule 1: rain: {}
      .flow(spread({ by: "month", dir: "y", spacing: 2 }))
      .mark(rect({ w: 56, h: 20, fill: "rain" }))
  );
```

The panel inherits the gradient and owns its values. **Tie.**

### H. One field on height and fill

![](img/two-channels.png)

![](img/two-channels-panels-own.png)

```js
chart({ scales: { rain: { domain: "independent" } } }).mark(
  rect({ h: "rain", fill: "rain" })
);
```

One domain for the field, so the panel's y axis and its gradient both become
its own. The domain is everything the field's marks occupy: a bar occupies 0
to its value, so the axis and the gradient both start at 0 (see "What a
field's domain is"). Main today starts the gradient at the smallest value, as
both pictures show. **Tie.**

### I. A zoomed inset

![](img/inset-shared.png)

![](img/inset-zoom.png)

```js
chart(zoomed, {
  w: 120,
  h: 70,
  scales: { t: { domain: [20, 28] }, v: { domain: "independent" } },
});
```

A stated domain belongs to the chart that states it under both rules.
**Tie.**

### J. A domain fixed at the root

![](img/fixed-domain.png)

```js
chart(taskScores, { scales: { pct: { domain: [0, 100] } } });
```

Main has no way to state a domain; this picture uses a hidden bar at 100, as
three stories do today. **Tie.**

### K. A diverging gradient around zero

![](img/diverging.png)
Caption: Main today: white falls at -0.35, the middle of the data.

![](img/diverging-padded.png)
Caption: With a hidden cell at +1.2 to make the extent symmetric.

```js
chart(anomalies, {
  scales: {
    anomaly: {
      color: Color.gradient(["#2166ac", "#f7f7f7", "#b2182b"], { midpoint: 0 }),
    },
  },
});
```

The gradient states its middle. Strength per unit is equal on both sides, and
the legend shows only the domain, so no hidden cell is needed. **Tie.**

### L. A scatterplot with histograms in the margins

![](img/margins.png)

No statement. The three charts share beak length and beak depth because the
root owns every scale. **Tie.**

## The tally

| Example                     | Rule 1: a definition starts a scope | Rule 2: left out is inherited |
| --------------------------- | ----------------------------------- | ----------------------------- |
| A. Palette restated         | wrong picture, silently             | right                         |
| B. Highlighted panel        | needs `domain: "inherited"`         | direct                        |
| C. Two gradients, one field | needs `domain: "inherited"`         | direct                        |
| D. Theme on one panel       | splits the panel's data             | restyles only                 |
| E, F, G, H. Own values      | `{}`                                | `domain: "independent"`       |
| I, J, K, L                  | same                                | same                          |

Rule 1 wins only where a chart wants its own values, and there it saves one
word by writing an empty record. Rule 2 has no example that draws the wrong
picture. It is also one sentence: **a definition changes what it states and
inherits the rest.** And it keeps what main does today (a range on a nested
chart is drawn over the outer values, decided 12-04; restated palettes agree,
#1422).

**Decided (12-10): rule 2.**

## How a mark finds its scale

A mark with `fill: "rain"` walks up the tree and collects the `rain`
definitions it meets. The nearest one that states each part wins:

1. **Domain.** The nearest chart that states a domain for the field (values,
   a strategy, or `"independent"`) owns it. If none does, the root does. The
   domain is everything the field's marks occupy under that chart, on any
   channel (see "What a field's domain is").
2. **Each range.** The nearest definition that states that channel, else the
   definition for the field's kind of values, `discrete` or `continuous`.
3. **Guides.** The chart that owns the values draws the axis. A chart that
   states a color or size range draws the legend for it.

## What a field's domain is

Decided 12-10.

A field has one domain in a scope: everything its marks occupy in that field,
on any channel. A bar occupies 0 to its value, so a field drawn as bars has a
domain from 0, and a fill from the same field starts at 0 too. A field used
only as a fill or a position occupies just its values, so a heatmap is colored
over its own range.

![](img/one-domain-extent.png)
Caption: Main today: axis 0 to 100, gradient 40 to 95.

![](img/one-domain-zero.png)
Caption: Under this rule: both from 0. Drawn on main with a hidden mark.

```js
chart(oneDomain)
  .flow(spread({ by: "k", dir: "x", spacing: 4 }))
  .mark(rect({ h: "v", fill: "v" }));
```

A stated `domain` replaces that for every channel. It takes literal values or
a strategy. The default written out is `domain: Domain.extent().nice()`, where
`Domain.extent()` is what the marks occupy under the chart that states it and
`.nice()` rounds outward when a guide is drawn. `"independent"` is that
default stated at a nested chart.

A diverging gradient states its middle: `Color.gradient([...], { midpoint: 0 })`.
Strength per unit is equal on both sides, and the legend shows only the
domain.

![](img/diverging-bars-extent.png)
Caption: Main today: white at -0.35.

![](img/diverging-bars-symmetric.png)
Caption: With the middle at 0. Drawn on main with a hidden mark; the legend would end at 0.5.

```js
chart(anomalies, {
  scales: {
    a: {
      color: Color.gradient(["#2166ac", "#f7f7f7", "#b2182b"], { midpoint: 0 }),
    },
  },
})
  .flow(spread({ by: "year", dir: "x", spacing: 2 }))
  .mark(rect({ h: "a", fill: "a" }));
```

There is no option for capping a color.

**What other tools do.** Every library surveyed colors over the data's
smallest to largest value by default: Vega-Lite, Observable Plot, ggplot2,
Plotly, Datawrapper. Plot starts radius and opacity at zero. The only gallery
examples found with one field on both a length or size and a sequential color
are matplotlib's "Histograms" and a Python Graph Gallery treemap, and both are
near zero already. Where the rule is noticed is bars far from zero filled by
the same field. There the user states the domain
(`lifeExp: { domain: [70, 82] }`), and the bars still stand on zero, because
that comes from their shape.

## Still open

Two smaller forks, each mine and unsigned.

**A definition for a field's kind of values.** A field with no definition of
its own falls back to a definition for its kind of values. These are two
built-in keys in `scales`, `discrete` and `continuous`, so a theme can set the
default palette and gradient for fields it cannot name.

```js
// part of Theme.light
const light = {
  discrete: { color: Color.palette("tableau10") },
  continuous: { color: Color.gradient("blues"), size: Size.fit() },
  // ... tone, textStyle
};
```

**The channel words.** `color`, `size`, `font`, with `fill` and `stroke` both
reading `color` (recommended), or the option names themselves, `fill` and
`stroke`, so that one field can have two color ranges.

`scales: "independent"` stays as main has it: every field under the chart
collects its own values.

## Themes and text

### 1. Two color scales on one chart

![two color scales](img/two-color.png)

```js
chart(gapminder, {
  scales: {
    Region: { color: Color.palette("tableau10") },
    band: { color: Color.palette({ "70+ years": "#222", "under 70": "#bbb" }) },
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
// part of Theme.light, written with the public API
const Tone = Unit("tone", {
  domain: Domain.discrete(["ink", "muted", "accent", "paper"]),
});
const light = {
  tone: {
    color: Color.palette({
      ink: "black",
      muted: "gray",
      accent: "#4190c5",
      paper: "white",
    }),
  },
  // ... textStyle, discrete, continuous
};
// fixed defaults, not part of any theme: a text's fill is Tone("ink"), a rect's
// fill Tone("accent"), axis text TextStyle("label"), the page Tone("paper")
```

```js
// a user's chart
chart(totals, {
  scales: {
    top: { color: Color.palette({ yes: Tone("accent"), no: Tone("muted") }) },
    tone: {
      color: Color.palette({
        ink: "#222",
        muted: "#c9c9c9",
        accent: "#e4572e",
        paper: "white",
      }),
    },
  },
})
  .flow(spread({ by: "lake", dir: "x" }))
  .mark(rect({ h: "count", fill: "top" }).label("count"));
```

`Tone("muted")` is the new primitive: a value of the unit `tone` that no
column supplied. Today only a column can carry a unit. The four names are a
convention of the built-in themes. The engine does not know them, and a user
who wants a fifth, or a unit of their own, declares it the same way.

The palette for `top` holds two of those values. A palette entry is a paint,
and a value of a unit is a paint that the scope resolves, as a pattern is.

![highlight, dark](img/highlight-dark.png)

```js
// part of Theme.dark
const dark = {
  tone: {
    color: Color.palette({
      ink: "#c9c9d3",
      muted: "#4a4a57",
      accent: "#ffac8a",
      paper: "#16161d",
    }),
  },
};

chart(totals, {
  scales: {
    ...dark,
    top: { color: Color.palette({ yes: Tone("accent"), no: Tone("muted") }) },
  },
});
// the same flow and mark
```

This is the chart above with its own `tone` entry taken out and `...dark`
spread in. One palette changes the bars, the labels and the axes, because the
fixed default options of all of them refer to `tone`.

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

`TextStyle` is declared like `Tone`, as `Unit("textStyle", ...)`, with five
values in order: `caption`, `label`, `body`, `subtitle`, `title`. Its range in
`Theme.light` is a hand-tuned table, written in `em` so that it follows one
base text size:

```js
textStyle: {
  font: Font.styles({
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
filled in field by field: what the mark leaves out (a family, say) comes from
its text style.

![text roles, large](img/type-large.png)

```js
chart(seafood, {
  scales: { textStyle: { font: Font.styles({ base: { size: 15 } }) } },
});
```

`base` is the font the table's `em` sizes are measured from. A size or family given there applies to every style.

The table is in `em`, so one base size rescales every style. Axis text is
`TextStyle("label")`, so the axes follow.

![text roles, print](img/type-print.png)

```js
const print = {
  tone: {
    color: Color.palette({
      ink: "#3b2a1e",
      muted: "#8a7c6d",
      accent: "#c27a54",
      paper: "#f6f1e7",
    }),
  },
  species: {
    color: Color.palette([
      "#5b7a8c",
      "#c9a35a",
      "#8c6d8a",
      "#c27a54",
      "#7d8f5c",
    ]),
  },
  textStyle: { font: Font.styles({ base: { family: "Georgia, serif" } }) },
};

chart(seafood, { scales: { ...print } });
```

A family given once to `Font.styles` applies to every style.

### 4. Because it is a scale, a column can use it

![nested treemap, a heading at every level](img/nested-levels.png)

```js
chart(world, {
  scales: { depth: { font: Font.modular({ size: 20, ratio: 0.8, min: 10 }) } },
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
  scales: { depth: { font: Font.modular({ size: 16, ratio: 0.9, min: 10 }) } },
});
```

![the same scale on an outline](img/nested-outline.png)

The same statement as the first picture, on a different layout of the same
data.

`Font.modular` is to `Font.styles` what `Color.gradient` is to
`Color.palette`: a rule over an ordered or numeric unit instead of a table. No
surveyed system lets data map onto its text roles.

### 5. A theme is a record of scale definitions

![one chart, four themes](img/themes-grid.png)

```js
const cogra = {
  discrete: {
    color: Color.palette([
      "white",
      Pattern.lines(),
      Pattern.lines({ angle: -45 }),
      Pattern.cross(),
      Pattern.dots(),
    ]),
  },
  tone: {
    color: Color.palette({
      ink: "black",
      muted: "black",
      accent: "black",
      paper: "white",
    }),
  },
};

chart(seafood, { scales: { ...cogra } })
  .flow(spread({ by: "lake", dir: "x" }), stack({ by: "species", dir: "y" }))
  .mark(
    rect({ h: "count", fill: "species", stroke: Tone("ink"), strokeWidth: 1 })
  );
```

A theme is a plain record, spread into `scales`. A spread is shallow: naming
`tone` after `...dark` replaces dark's whole `tone` entry. GoFish exports its
built-in themes as plain records, `Theme.light` and `Theme.dark`. A serialized
chart keeps the merged definitions, not the theme's name.

`discrete` is the definition for every field of discrete values, here the
pattern palette (see "Still open").

Each mark's and guide's default options are fixed references to roles: a
text's fill is `Tone("ink")`, axis text is `TextStyle("label")`, a rect's
default fill is `Tone("accent")`, the page is `Tone("paper")`. A theme does not
set them. A user who wants a different default wraps the mark in a function,
or writes the option on the mark, as the `stroke` here. Finer control of axes
and legends means more roles, not per-part options.

### 6. A pattern's color from another field

![pattern by sex, color by species](img/color-and-pattern.png)

```js
chart(penguins, {
  scales: {
    sex: {
      color: Color.palette({
        Female: Pattern.solid({ color: "species" }),
        Male: Pattern.lines({ color: "species" }),
      }),
    },
  },
})
  .flow(spread({ by: "species", dir: "x" }), spread({ by: "sex", dir: "x" }))
  .mark(rect({ h: field("body mass").mean(), fill: "sex" }));
```

`fill: "sex"` is replaced by the entry for `sex`, and the `color: "species"`
inside it goes through the `species` scale. This is the same rule as example
2: a palette entry may hold a value that another scale resolves. A loop is an
error. Today the story writes this with a function mark and a ternary.

### 7. Glyph sizes

![Size.fit](img/size-fit.png) ![Size.max(60)](img/size-max.png)

```js
chart(gapminder, { scales: { Population: { size: Size.max(60) } } })
  .flow(scatter({ by: "Country", x: "FertilityRate", y: "LifeExpectancy" }))
  .mark(circle({ area: "Population", fill: "Region", opacity: 0.7 }));
```

`Size.fit()` is the default and names what main does today (the largest glyph
fills its room, 30 px at a point). `Size.max(n)` gives the largest value a box
of `n`. `Size.at(value, n)` gives a chosen value a box of `n`, so sizes
compare across charts. All three start at zero, so area stays in proportion to
the value.

## The model: one table

Every channel value that is not a plain literal goes through a scale. A scale
is a domain and one range per channel, found by walking up from the mark.

| Value written on the mark                                                         | Domain                                                                                                     | Range                                                                                          |
| --------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| A column: `fill: "species"`                                                       | What the field's marks occupy, on any channel, under the nearest chart that states a domain, else the root | The nearest definition that states the channel, else the `discrete` or `continuous` definition |
| A hand-written value of a unit: `fill: Tone("muted")`, `font: TextStyle("title")` | Declared on the unit, so there is nothing to collect or share                                              | The same lookup                                                                                |
| A relative length: `fr(1)`, `percent(50)`, `em(1.2)`                              | None                                                                                                       | The scope's room, or its base text size                                                        |

A semantic font size is the second row: a discrete scale whose domain was
declared instead of collected. `fr()` is the third row: a claim on the one unknown a scope solves for, the pixels in one unit.

## Words for a hand-written value of a unit

A hand-written value of a unit is the unit called with the value,
`Tone("muted")` (decided 12-10), and the same works for any unit: `USD(1200)`,
or `Celsius(0)` for a reference line.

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

**Two halves, brought together.** Design systems have roles that resolve by
context: CSS `var(--accent)`, SwiftUI `.headline`, the tokens of Material,
Tailwind and the W3C format. Visualization tools have scales from data to
colors and sizes. Every system surveyed that has both writes them as two
features. Here a role is a value of a unit, a theme is a scale for it, and
data can be mapped onto roles. This was not found in about eighteen systems
surveyed, which is not the same as not existing. It is the second time this
has happened in GoFish: `fr()` and data-driven sizes are also one mechanism,
both a claim on the one unknown a scope solves for, the pixels in one unit.

The domain rule ("What a field's domain is") comes from keeping the
specification consistent with itself and was tested on the examples on this
page. Where it departs from other tools' defaults it is a judgment call.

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
  roles, and resolves the roles last. Here the per-kind defaults are fixed
  references to roles, and a theme sets only the roles' ranges.
- Vega's named ranges are the closest to "a role is a value in a domain that
  the context maps". No system lets data map onto its roles.
- ggplot2 4.0's `ink`, `paper`, `accent` are fixed arguments of its theme
  constructors. Here the same four names are a convention of the built-in
  themes, declared with `Unit`.
- Sharing is written apart from a range in every system surveyed (Vega-Lite
  `resolve` beside `scale.range`, ggplot2 `facet_wrap(scales =)` beside
  `scale_*`), and never in a theme. Here sharing is the `domain` entry of the
  same record that holds the ranges, and a theme is that record.
- Every library surveyed colors over the data's smallest to largest value by
  default (see "What a field's domain is"). Coloring bars from 0 departs from
  that.

## What this changes in the API

- `scales` on `chart` and `layer` takes one record per field, with the field
  outside and the channel inside:
  `rain: { domain: [0, 800], color: Color.gradient("blues") }`
  (decided 12-10). `color`, `size` and `font` take a member of `Color`,
  `Size` or `Font`. There is no list form.
- `domain` takes literal values or a strategy. The default written out is
  `Domain.extent().nice()`: what the field's marks occupy, on any channel,
  rounded outward when a guide is drawn. `"independent"` is that default
  stated at a nested chart.
- Main's string values under a field key change: `rain: "independent"`
  becomes `rain: { domain: "independent" }`, and `"shared"` goes, because a
  record that states only a range already uses the outer values.
  `scales: "independent"` for the whole chart stays.
- A part a definition leaves out is inherited (decided 12-10). Different
  ranges in nested charts over shared values are drawn as stated; today the
  first statement to reach a shared scale wins.
- Bars filled by their own value are colored from 0, because the field's
  domain starts where the bars do. This is the one visible change to charts
  main draws today.
- `Color.gradient` takes `midpoint`.
- The chart's `color` option goes: `color: { X: P }` becomes
  `scales: { X: { color: P } }`.
- There is no `theme` option. A theme is a record spread into `scales`;
  GoFish exports `Theme.light` and `Theme.dark`.
- A unit can be called with a value: `Tone("muted")` (decided 12-10).
- New families: `Size` (`fit`, `max`, `at`) and `Font` (`styles`, `modular`).
  New exported units: `Tone` and `TextStyle`. New length: `em`.
- `text` and `.label()`: `font` replaces `fontSize`, `fontFamily`,
  `fontWeight`, `fontStyle`.
- Not in this round: new axis and legend options (tick side, a baseline on an
  ordinal axis), and per-channel sharing. Axes and legends follow `tone` and
  `textStyle`; finer control comes as more roles, with legends (#1322).

## Smaller choices, made

Each is decided as stated unless Josh says otherwise.

- Decided 12-10 by Josh: a definition is a record, field outside and channel
  inside; a hand-written value of a unit is the unit called,
  `Tone("muted")`; every part a nested definition leaves out is inherited;
  a theme is a record spread into `scales`, with no `theme` option; a field
  has one domain in a scope, everything its marks occupy.
- The names `ink`, `muted`, `accent`, `paper` and `caption`, `label`, `body`,
  `subtitle`, `title` are the built-in themes' convention (Josh, 12-10: an
  accepted set of names that people customize, not built in).
- The default options of marks and guides are fixed references to roles. A
  theme does not set them.
- `Size.max` takes numbers only. There is no minimum visible size. A `size`
  range for a field that runs along an axis is an error that points to `h` or
  `w`.
- There is no option for capping a color.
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
