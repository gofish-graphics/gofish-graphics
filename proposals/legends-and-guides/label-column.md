# A column of notes beside a group, each level with its own mark

A scoped API proposal for one piece of the annotations work, asked for by the legends effort ([#1322](https://github.com/gofish-graphics/gofish-graphics/issues/1322), draft PR [#1494](https://github.com/gofish-graphics/gofish-graphics/pull/1494)): notes lined up in one column beside a group of marks, each note level with a part of its own mark, with a thin line from the part to the note. Nothing here is built in the library. The pictures are real renders of prototype stories written in today's API; the story file was removed from the branch and is in its history (commit 10e1fd124, `stories/_proposals/LabelColumn.stories.tsx`).

<div class="summary" markdown="1">

**In three lines.** The picture is plain alignments: each note's middle is level with its ring's top, the notes share one x, and that x is right of the group. Those constraints and the leader line (`line({ source })`) already exist and draw the picture today, when every ring and note is written out by hand. What is missing is a way to state them over the rows of a flow, and that takes two rules about operands, not a new placement strategy.

**Recommendation.** Approach A. The notes are a second chart over `selectAll("ring")`, and its `.relate()` states the alignments. A plural name in an operand list pairs row by row, and a name outside the chart is read where it is, as a fixed reference. Dodging (line-end labels that would overlap) is not an alignment, so it stays in `.label()`'s placement chooser, which already does it. For PR #1494, `Legend.nested()` can draw its column now by expanding into the same alignments, since it knows its rows once the scale is fit.

</div>

## Terms

- **Note.** The text that names a mark or a part of one. A label made by `.label()` is one kind of note.
- **Leader.** A thin line from the thing a note names to the note. It is the drafting and cartography word; ggrepel calls it a segment, ECharts a label line, d3-annotation a connector.
- **Column.** Here only in its everyday sense: notes stacked at one x. GoFish already uses "column" for a column of a table, so no option is named `column`.
- **Part.** A named edge or point of a mark's box: `x-min`, `x-max`, `y-min`, `y-max` (approved for parts in the annotations round). In a constraint the same points are the anchors `start`, `middle`, `end` on each axis: the top of a ring is `y: "end"` in a frame where y grows upward.
- **Row.** One item of a flow: here one value of `domain("Population")`, which draws one ring.
- **Operand.** A name a constraint or a drawing clause takes, from the `.relate()` callback.
- **Dodge.** Sliding notes apart along one axis so none overlaps another, each as near as it can be to where it wants to be.

## The problem

Today each ring carries its own `.label()`, so the notes hang on their rings and collide. The classic size legend (right) puts every note in one column right of the whole group, each level with its own ring's top, with a leader.

<div class="pair" markdown="1">

![Today: the 500M and 1B labels overlap beside the rings](img/label-column/today-labels-collide.png)

![The classic nested size legend, with notes in a column and leaders](img/size-nested.png)

</div>

```js
// Today (story Legends/NestedCircles)
chart(domain("Population").ticks(3), { axes: false })
  .flow(
    derive((rows) => rows.filter((d) => d.Population > 0)),
    group({ alignment: { x: "middle", y: "start" } })
  )
  .mark(
    circle({ area: "Population", fill: "none", stroke: "#555" }).label(
      (d) => compact.format(d[0].Population),
      { placement: "outset-right" }
    )
  );
```

An earlier version (`git show 8936c8912:packages/gofish-graphics/stories/Legends.stories.tsx`) drew the column with three workarounds: a hidden circle of the largest value in every row to find the column's x, an empty `rect` to carry the label so the text did not widen its row, and three hand constraints. It drew no leader.

## Is it just alignments? Yes

The maintainer's reading: "place the labels so they are aligned with the tops of the circles, and then horizontally aligned with each other". Written as it is said, with every ring and note a node of one layer, it renders today:

![The nested size legend with notes in a column and leaders, drawn with plain alignments](img/label-column/nested-column.png)

```js
// PROTOTYPE: each ring and note is written out with a name of its own.
layer([
  layer(
    { alignment: { x: "middle", y: "start" } },
    values.map((p, i) =>
      chart([{ Population: p }], { axes: false })
        .mark(ring())
        .name(`ring${i}`)
    )
  ).name("rings"),
  ...values.map((p, i) => text({ text: compact.format(p) }).name(`note${i}`)),
]).relate((n) => [
  // Each note's middle is level with its own ring's top.
  ...values.map((_, i) =>
    Constraint.align({ y: ["end", "middle"] }, [n[`ring${i}`], n[`note${i}`]])
  ),
  // The notes share one x start ...
  Constraint.align(
    { x: "start" },
    values.map((_, i) => n[`note${i}`])
  ),
  // ... right of the whole group.
  Constraint.distribute({ dir: "x", spacing: 10 }, [n.rings, n.note0]),
  // A leader from each ring's top to its note.
  ...values.map((_, i) =>
    line({ stroke: "#999", strokeWidth: 0.75, source: ["middle", "end"] }, [
      n[`ring${i}`],
      n[`note${i}`],
    ])
  ),
]);
```

The same legend at the plot's own size scale (1 billion is 40 px across), beside the bubbles it reads, and enlarged 3 times:

<div class="pair" markdown="1">

![The bubble chart with the nested legend at the plot's scale](img/label-column/nested-column-beside-plot.png)

![The plot-scale legend enlarged](img/label-column/nested-column-plot-scale-zoom.png)

</div>

The same alignments on the parts of one example mark, the "how to read" glyph of card 9 in [`proposal.md`](proposal.md), also render today, because each part is one named node:

![A box glyph with five notes in a column, each level with its part, with leaders](img/label-column/glyph-callouts.png)

```js
chart(gentoo, {
  axes: false,
  h: 260,
  scales: { g: { domain: "independent" } },
}).mark(
  layer([
    boxGlyph().name("glyph"),
    text({ text: "largest value" }).name("n0"),
    text({ text: "75% of penguins weigh less" }).name("n1"),
    text({ text: "median" }).name("n2"),
    text({ text: "25% of penguins weigh less" }).name("n3"),
    text({ text: "smallest value" }).name("n4"),
  ]).relate(({ glyph, whisker, box, median, n0, n1, n2, n3, n4 }) => [
    Constraint.align({ y: ["end", "middle"] }, [whisker, n0]),
    Constraint.align({ y: ["end", "middle"] }, [box, n1]),
    Constraint.align({ y: ["middle", "middle"] }, [median, n2]),
    Constraint.align({ y: ["start", "middle"] }, [box, n3]),
    Constraint.align({ y: ["start", "middle"] }, [whisker, n4]),
    Constraint.align({ x: "start" }, [n0, n1, n2, n3, n4]),
    Constraint.distribute({ dir: "x", spacing: 24 }, [glyph, n0]),
    line({ ...leader, source: ["middle", "end"] }, [whisker, n0]),
    line({ ...leader, source: ["end", "end"] }, [box, n1]),
    line({ ...leader, source: ["end", "middle"] }, [median, n2]),
    line({ ...leader, source: ["end", "start"] }, [box, n3]),
    line({ ...leader, source: ["middle", "start"] }, [whisker, n4]),
  ])
);
```

The card 9 prototype in `proposal.md` drew each leader as a thin `rect` with a length typed by hand. `line({ source })` replaces that today: with only `source` given, the line runs from that point of the first box and ends where it meets the second box, level, which is Bluefish's `Line` rule (`connect.tsx:478-520`).

So the picture needs no new placement, no part selector and no leader option. Each part of it is already in the core.

### Why it cannot be written over a flow today

The rings of a real legend come from a flow over `domain("Population")`, so there is no `ring0` to name. Three experiments, each the most direct spelling a user would try:

| Spelling                                                                                                                               | What happens                                                                                                                                                                                                                                                           | Where                                                                                                                                                                                                                    |
| -------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Notes as a second chart over `selectAll("ring")`, no constraints (story `FlowAndSelection`)                                            | The notes pile up at the chart's origin. A selection gives each note its ring's data, not its ring's place.                                                                                                                                                            | picture below                                                                                                                                                                                                            |
| The same, with `Constraint.align({ y: ["end", "middle"] }, [ring, note])` on the layer that holds both charts (story `PluralOperands`) | Throws: `the name "ring" is ambiguous: it matched 3 nodes, and a singular reference needs exactly one.` Had it resolved, it would still fail: a note sits inside the notes chart, so the outer layer can only treat it as rigidly attached to that chart, not move it. | `_ref.tsx:590-597` (`one`), `_ref.tsx:820-830` (`resolveConstraints`: a placement operand means one node inside the layer); `constraints/nestedOperand.ts:18-31` (a nested operand is rigidly attached to its container) |
| Ring and note in one row, `layer([ring, note]).relate(...)` (story `NoteInRow`)                                                        | The note widens its row, so the group centers rows, not rings, and no row sees another row's note. Today it is worse: the rings vanish, and a `distribute` in the row reports a NaN conflict.                                                                          | a bug, see below                                                                                                                                                                                                         |

![Today: the notes of a chart over selectAll("ring") pile up at the origin](img/label-column/today-notes-over-selection.png)

Of the five suspects the brief listed, the walls are these:

- **A constraint cannot name nodes across rows.** A name that a flow repeats means several nodes, and a placement operand must mean one (`_ref.tsx:590-597`). There is no "pair them by row" form.
- **Constraints move only the direct children of their layer.** A note inside another chart is rigid there (`nestedOperand.ts:18-31`).
- **A chart has no `.relate()`.** `ChartBuilder` has `.name()` (`chartBuilder.ts:783`) and `.layer()` (`chartBuilder.ts:823`), so the only place a user states constraints is a hand-built `layer`, or one row's mark.
- **A text child widens its row.** That is why the old version carried its label on an empty `rect`.

And these are not walls:

- **"The top of a ring" as an anchor** is the align anchor `end` on y; anchors may differ per operand (`constraints/align.ts:13-21`). On a circle the top of its box is the top of the ring.
- **A line between two anchors** is `line({ source, target })` (`connect.tsx:70-99`, descriptor at `descriptors.ts:2873-2877`). `arrow` cannot serve: it always draws a head (`arrow.tsx:31-35` has no head option, the head is built at `arrow.tsx:122-160`).
- **The enclosing group** can be named when the group is a sibling of the notes, as `rings` is above.

## Precedent

One entry per system. Marked _(memory)_ where I did not look it up in this round.

- **ggplot2 + legendry `guide_circles()`.** `guides(size = guide_circles(text_position = "right", vjust = 0))`. The guide draws the circles of a size scale; `vjust = 0` sits them on one bottom, and the theme's `legend.ticks` draws "tick marks connecting circle to label". The user picks a side; the guide places the notes. ([reference](https://teunbrand.github.io/legendry/reference/guide_circles.html))
- **mapsf `mf_legend(type = "prop", val, inches, symbol = "circle")`** and cartography's `legendCirclesSymbols(style = "c")`. A fixed nested-circles legend with values in a column and leaders _(layout from memory; the arguments are from the [reference](https://riatelab.github.io/mapsf/reference/mf_legend.html))_. The user gives values; the function decides everything else.
- **D3, Harry Stevens' circle legend** _(memory)_: a function of a scale and tick values that draws nested circles, a dashed line from each top to a value at one x. Hand-made d3 code everywhere does the same with `cy = bottom - r`, `x2 = maxR + gap`.
- **Datawrapper and Flourish** _(memory)_: symbol-map and scatter size legends, nested circles with leaders, configured only by position and label format.
- **Vega-Lite and Observable Plot** _(memory)_: Vega-Lite draws a size legend as a row or column of separate symbols, with no nested form. Plot has no radius legend; its bubble-map examples draw one by hand with a `dot` and a `text` mark at a frame anchor.
- **ECharts pie labels.** `label: { position: "outer", alignTo: "edge" | "labelLine" | "none", edgeDistance }`, `labelLine: { length, length2 }`. `alignTo: "edge"` puts every label in a column at the chart's edge and draws a bent label line to it; ECharts moves labels apart on each side. ([test page](https://apache.googlesource.com/echarts/+/refs/tags/5.1.2/test/pie-alignTo.html))
- **Highcharts pie data labels** _(memory)_: `dataLabels: { alignTo: "plotEdges" | "connectors", connectorShape, distance }`, the same model as ECharts.
- **ggrepel** _(memory)_: line-end labels in a column are `geom_text_repel(direction = "y", hjust = 0, nudge_x = ..., xlim = c(end, NA), segment.color = ...)`. The user pins x by `xlim` and `hjust`; ggrepel moves notes along y only and draws a segment when a note moved far enough.
- **directlabels** _(memory)_: `last.qp` places each line's label at its end and dodges them by a quadratic program. GoFish's `Placement.end` uses the same merge (`strategies.ts:553`).
- **d3-annotation.** An annotation is a subject, a connector (`type: "none" | "line" | "elbow" | "curve"`, `end: "none" | "arrow" | "dot"`) and a note (`align: "dynamic" | "middle" | "left" | "right" | "top" | "bottom"`, `orientation: "topBottom" | "leftRight"`), with the note at an offset `dx, dy` from the subject. No column: each note is placed alone. ([site](https://d3-annotation.susielu.com/))
- **CSS anchor positioning.** The closest model for "x from the group, y from my ring": one box, two anchors, one per inset property: `left: anchor(--group right); top: anchor(--ring top)`. MDN: "You can position an element relative to multiple anchors by specifying different `<anchor-name>` values inside the `anchor()` function of different inset properties." ([MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/anchor))
- **TikZ** _(memory)_: `\node at (group.east |- ring.north) {1B};`. The perpendicular coordinate `(a |- b)` takes x from one point and y from another. `pin=right:label` draws a note with a pin line on one node.
- **SwiftUI** _(memory)_: `alignmentGuide` moves a view's alignment point; `anchorPreference` collects the bounds of views anywhere below, and `overlayPreferenceValue` draws over them, which is how a callout reads two views that are not siblings.
- **Typst + pinit** _(memory)_: `#pin(1)` marks a point in text; `#pinit-point-from(1, ...)` and `#pinit-arrow(1, 2)` draw notes and lines between pins. Typst's `place()` puts content without taking room in the flow.
- **Bluefish** _(memory)_: `<Align alignment="centerLeft">` and `<Distribute direction="horizontal" spacing>` over children and `<Ref select="...">`s; `<Line>` and `<Arrow>` between refs. A ref is placed by its owner and only read by the relation that names it. GoFish's `line({ source })` follows Bluefish's `Line`.

What the precedent says. The legend libraries hard-wire the column (legendry, mapsf, Datawrapper). The pie libraries make it a label option (`alignTo: "edge"`) and add dodging. The layout systems (CSS anchors, TikZ, Bluefish) write it as a box placed against two references, one per axis, which is exactly the plain-alignment reading. GoFish's rule is that a legend is an ordinary chart, so the layout-system model fits best, with the label option as sugar for the cases that need dodging.

## Approaches

### A. Plain alignments in a sibling chart over the selection (recommended)

The notes are a second chart over `selectAll("ring")`, one note per ring. That chart's `.relate()` states the alignments. This is where GoFish already puts a relational mark: "a relational mark goes where it can see all its ends" ([Refs and selection](../../apps/docs/docs/js/concepts/refs-and-selection.md)).

```js
const rings = chart(domain("Population").ticks(3), { axes: false })
  .flow(
    derive((rows) => rows.filter((d) => d.Population > 0)),
    group({ alignment: { x: "middle", y: "start" } })
  )
  .mark(
    circle({ area: "Population", fill: "none", stroke: "#555" }).name("ring")
  )
  .name("rings");

const notes = chart(selectAll("ring"))
  .flow(group())
  .mark((d) =>
    text({ text: compact.format(project(d, "Population")) }).name("note")
  )
  .relate(({ rings, ring, note }) => [
    // Row by row: each note's middle is level with its own ring's top.
    Constraint.align({ y: ["end", "middle"] }, [ring, note]),
    // Row by row: each note is right of the whole group, so they share one x.
    Constraint.distribute({ dir: "x", spacing: 10 }, [rings, note]),
    // Row by row: a leader from the ring's top to its note.
    line({ source: ["middle", "end"], stroke: "#999" }, [ring, note]),
  ]);

layer([rings, notes]);
```

```python
rings = (
    chart(domain("Population").ticks(3), axes=False)
    .flow(group(alignment={"x": "middle", "y": "start"}))
    .mark(circle(area="Population", fill="none", stroke="#555").name("ring"))
    .name("rings")
)
notes = (
    chart(select_all("ring"))
    .flow(group())
    .mark(text(text="Population").name("note"))
    .relate(lambda rings, ring, note: [
        Constraint.align([ring, note], y=["end", "middle"]),
        Constraint.distribute([rings, note], dir="x", spacing=10),
        line([ring, note], source=["middle", "end"], stroke="#999"),
    ])
)
layer([rings, notes])
```

The picture is the one above (`nested-column.png`): the prototype writes the same constraints by index.

It needs three changes, each a general rule and none a new word:

1. **A plural name in an operand list pairs row by row.** In `[ring, note]`, `ring` and `note` each mean one node per row, in row order; the clause is made once per row, and a name that means one node (`rings`) repeats in every row. Lists of different lengths are an error that names both. The bare plural, `Constraint.align({ x: "start" }, note)`, keeps meaning all of its nodes at once, so "the notes share one x" can also be written as said. This is broadcasting as polars and NumPy do it: a literal repeats, columns of one length pair up. It is also why the alignments survive Python and `domain()`: the number of rows is not known when the spec is written, so a list comprehension over operands cannot be written there.
2. **A name outside the layer is read where it is.** Today a constraint whose operand is outside its layer throws (`_ref.tsx:812-830`). Instead, the operand is a fixed reference: the clause reads its box and moves only the operands inside. Drawing clauses already may read an outside operand; this extends the same reading to constraints. It is how `.label()` already works inside: a label tier holds a `ref` to each target and the text, and moves only the text (`labels/elaborate.tsx:402-560`).
3. **`.relate()` on a chart** relates the chart's rows, the children of its outermost flow node, as `.relate()` on a `layer` relates its children. Spread and scatter already relate the same rows by slot.

Hard cases:

- **The glyph callouts** need none of the three: they already render (picture above).
- **Line-end labels in a column with leaders** are where A stops. "Level with the line's end" and "no two notes overlap" conflict when ends crowd, and a dodge is not an alignment: it is a small optimization, each note as near as it can be to its wanted y. Written in A, the crowded notes overlap. The label chooser already dodges (`Placement.end`, `strategies.ts:505-600`), with no leader. The prototype on the right dodges by hand in data units and draws each leader as a two-point line (PROTOTYPE: the leaders widen the x axis to 22, and each note is the end label of its leader).

<div class="pair" markdown="1">

![Today: line-end labels already dodge, with no leaders](img/label-column/line-ends-today.png)

![PROTOTYPE: the same notes at one x past the plot, dodged, with leaders](img/label-column/line-end-column.png)

</div>

```js
// Today: Placement.end() dodges crowded end labels.
chart(walks, { w: 360, h: 220 })
  .flow(group({ by: "series" }))
  .mark(
    line({ x: "t", y: "v", stroke: "series" }).label("series", {
      placement: Placement.end(),
    })
  );
```

- **Donut callouts** (not prototyped) are the same as line ends: two columns, one each side by angle, dodged.

**Composes with.** `.label()` is untouched; its placement and hiding stay as they are. Scale scopes: the notes chart reads the rings through refs, so it is in no scale's way, and the rings keep the plot's size scale (the beside-plot picture). Coordinate transforms: an align on a ring inside a polar chart reads the ring's box in the frame the constraint runs in, as `.label()`'s position strings do today; a column of notes is a screen-space thing, so the notes chart should sit outside the transform.

**Desugars into.** Nothing new: `align`, `distribute` and `line` clauses, one per row.

**Overlap check.** `.label({ placement: "outset-right" })` is A with the ring as the x reference and no leader: a small shared case, built the same way. `spread({ dir: "y" })` of the notes would also make a column, but places y by spacing, not by the rings: no overlap.

**New terms.** None.

### B. A label placement that names both references

The notes stay `.label()` labels, and a new member of the `Placement` family places them in a column: x against everything the chart draws, y level with a part of each labeled mark. A `leader` option on `.label()` draws the line.

```js
chart(domain("Population").ticks(3), { axes: false })
  .flow(group({ alignment: { x: "middle", y: "start" } }))
  .mark(
    circle({ area: "Population", fill: "none", stroke: "#555" }).label(
      (d) => compact.format(d[0].Population),
      {
        placement: Placement.aside({ side: "right", part: "y-max" }),
        leader: { stroke: "#999" },
      }
    )
  );
```

```python
.mark(
    circle(area="Population", fill="none", stroke="#555").label(
        "Population",
        placement=Placement.aside(side="right", part="y-max"),
        leader={"stroke": "#999"},
    )
)
```

The picture is again `nested-column.png`, and for line ends `line-end-column.png`.

**Desugars into** A's clauses, in the label tier that `.label()` already builds: per label, `align({ y: [part, "middle"] }, [target, text])` and `line({ source: part }, [target, text])`; once per call, `distribute({ dir: "x" }, [content, ...texts])` against the chart's content (the tier's slot 0, `labels/elaborate.tsx:402-560`). When levels conflict, the chooser dodges along y with the same merge `Placement.end` uses. So the line-end and donut cases work, and the strategy is an exact composition of A's constraints plus the existing dodge.

**Composes with** the chooser: the labels of one call avoid each other, the labeled marks and `avoiding`; a label with no free spot is hidden. A placement strategy is an error in a polar space today, so donut callouts need that lifted first.

**New terms.** A family member (`aside` here; `column` is taken by tables, `margin` by the chart option, `edge` by box edges) and `leader`. `part` reuses the approved part names.

**Against it.** It puts a second route to A's picture in a second place: the hand-written route (A) and the option. API Design allows an operator that is exactly a composition of others, but only one is needed now, and the legend does not need dodging. The glyph callouts cannot use it: their notes are separate texts on parts of one mark, not one `.label()` call over rows, so they stay in A.

### C. Per-row notes anchored to the group

Each row keeps its ring and its note, the CSS anchor-positioning reading: the note's y comes from its own ring and its x from the whole group.

```js
chart(domain("Population").ticks(3), { axes: false })
  .flow(group({ alignment: { x: "middle", y: "start" } }))
  .mark((d) =>
    layer([
      ring().name("ring"),
      text({ text: compact.format(d[0].Population) })
        .ink()
        .name("note"),
    ]).relate(({ ring, note, rings }) => [
      Constraint.align({ y: ["end", "middle"] }, [ring, note]),
      Constraint.distribute({ dir: "x", spacing: 10 }, [rings, note]),
      line({ source: ["middle", "end"], stroke: "#999" }, [ring, note]),
    ])
  )
  .name("rings");
```

It needs a note that takes no room in its row, so the rows stay centered on their rings (spelled `.ink()` here after the internal `inkOn`, `_node.ts:1627-1633`, word open), and A's rule 2 reaching outward: `rings` is the chart the row is in. No pairing rule is needed, since each row has one ring and one note.

**Against it.** The note must take no room in its row but still take room in the chart, or a legend placed beside something else would overlap it. That is a third kind of room, between `inkOn` (no room anywhere) and an ordinary child. A row reading the chart that holds it also reads a box that its own rows make, which is safe only because the note takes no room.

**What would make it the pick.** If "no room in my parent, room in the chart" turns out to be needed elsewhere (tooltips, chrome, `.label()` itself, which uses `inkOn` today with no user spelling), it becomes a user-writable default and C costs one rule instead of two.

## Trade-offs

|                                    | A: sibling chart, row pairing                            | B: `Placement` member + `leader` | C: per-row, anchored to group           |
| ---------------------------------- | -------------------------------------------------------- | -------------------------------- | --------------------------------------- |
| Nested circles                     | yes                                                      | yes                              | yes                                     |
| Glyph callouts (parts of one mark) | yes, today                                               | no, written as A                 | yes, today                              |
| Line ends, donut (need dodging)    | no                                                       | yes                              | no                                      |
| New words                          | none                                                     | a family member, `leader`        | a no-room spelling                      |
| Rule changes                       | row pairing, outside operand is fixed, chart `.relate()` | a strategy in the label tier     | no-room child, outside operand is fixed |
| Python                             | same shape                                               | same shape                       | same shape                              |
| The notes take room                | as ordinary nodes                                        | as labels do                     | needs a new kind of room                |

## Recommendation

Approach A, for these reasons.

- **It is the maintainer's reading, written as said.** The three alignments and the line are already core clauses, and the picture renders today when the nodes are named one by one. Nothing desugars into new core; the change is in how operands are bound ([Principles](../../apps/docs/docs/internals/design/principles.md), "Why keep the core small").
- **The rules are general and add no words.** Row pairing is broadcasting. Reading an outside operand as fixed is the rule drawing clauses and `.label()` already follow. A chart's `.relate()` is the `.relate()` a `layer` has.
- **The notes are ordinary nodes.** They take room like any node, can be named and selected, and can be styled or swapped. No new kind of room (C), no option that hides the constraints (B).
- **One place for a relation over several rows.** A sibling chart over `selectAll` is where lines, ribbons and arrows already go.
- **Same shape in Python**, because row pairing needs no lambda over operands.

Dodging is the line it does not cross. Line-end and donut columns need it, and `.label()`'s chooser already has it, so they get B's `leader` option (and a column member if wanted) with the annotations work, expanding into A's clauses.

**What would change the pick.** If the maintainer wants a size legend and a line chart's end labels to be written the same way, B wins, since only B dodges. If a no-room-in-my-row child gets a spelling for another reason, C becomes as small as A.

**What can ship in PR #1494 now.** `Legend.nested()` can draw the column with leaders without any new public API: a legend is filled after its scale is fit, so it knows its rows, and it can build A's clauses node by node, as the prototype story `AllDirectChildren` does by hand. Its expansion is then something a user can write today (with named rows). The `NestedCircles` story's TODO would point at that. Two bugs found on the way belong there too: `group()` with no options throws `Cannot read properties of undefined (reading 'by')`, and a size-scaled circle inside a per-row `layer` under `group` draws nothing (story `NoteInRow`; a `distribute` in that row reports a NaN conflict).

**What belongs to later work.** The three rules of A (their own issue, or the annotations work), `leader` on `.label()`, and a column member of `Placement` with dodging.

## Forks for the maintainer

1. **Where are the alignments written?** (a) In a sibling chart over `selectAll("ring")`, whose `.relate()` pairs rows (A). (b) In each row, against the whole group, with a note that takes no room in its row (C).
   Recommended: (a).

2. **How does a constraint name "each ring with its own note"?** (a) A plural name in an operand list pairs row by row, and a single name repeats. (b) Plural names are arrays, and the callback maps over them by hand (`ring.map((r, i) => align(..., [r, note[i]]))`), which cannot be written where the rows are not known yet (`domain()`, Python).
   Recommended: (a).

3. **When do dodged columns (line ends, donuts) get a spelling?** (a) Now, in PR #1494, as a `Placement` member and `leader`. (b) With the annotations work, expanding into the same clauses.
   Recommended: (b).

## What exists today and what is missing

| Piece                                                      | Status                                              | Where                                                                                                         |
| ---------------------------------------------------------- | --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Align with a different anchor per operand                  | exists                                              | `src/ast/constraints/align.ts:13-21`                                                                          |
| Distribute along x with a gap                              | exists                                              | `src/ast/constraints/distribute.ts`                                                                           |
| `alignment` on `group` and `layer`                         | exists (this PR)                                    | `src/ast/graphicalOperators/group.ts:26-32`                                                                   |
| A line from one box anchor to another, or level onto a box | exists                                              | `src/ast/graphicalOperators/connect.tsx:70-99`, `:478-520`; `gofish-ir/src/frontend/descriptors.ts:2873-2877` |
| An arrow with no head                                      | missing (always draws one)                          | `src/ast/graphicalOperators/arrow.tsx:31-35`, `:122-160`                                                      |
| Parts of a mark's box, `x-min` to `y-max`, in a placement  | exists for `Placement.along`                        | `src/families/placement.ts:63-66`, `:100-104`                                                                 |
| A part as a constraint operand (`ref(x).part("y-max")`)    | missing; anchors cover the box edges                | annotations proposal                                                                                          |
| Dodging end labels                                         | exists in `.label()`                                | `src/ast/labels/strategies.ts:505-600`, `placeStep.ts:461`                                                    |
| A leader on `.label()`                                     | missing                                             | (would be a `line` in the label tier, `labels/elaborate.tsx:402-560`)                                         |
| A label as a nameable node                                 | missing; labels are texts in the chart's label tier | `src/ast/labels/elaborate.tsx:40-57`                                                                          |
| A child that takes no room                                 | internal only (`inkOn`)                             | `src/ast/_node.ts:1627-1633`; used at `labels/elaborate.tsx:488`                                              |
| A plural name as a constraint operand                      | missing (ambiguity error)                           | `src/ast/_ref.tsx:590-597`                                                                                    |
| A constraint operand outside its layer                     | missing (error); drawing clauses may read one       | `src/ast/_ref.tsx:812-830`                                                                                    |
| Moving a node nested in a child                            | missing (rigid)                                     | `src/ast/constraints/nestedOperand.ts:18-31`                                                                  |
| `.relate()` on a chart                                     | missing                                             | `src/ast/marks/chartBuilder.ts` (`.name()` at 783, `.layer()` at 823)                                         |
| A selection chart seats a mark at its ref                  | missing (notes pile at the origin)                  | story `FlowAndSelection`                                                                                      |

## Pictures and stories

All in `stories/_proposals/LabelColumn.stories.tsx` at commit 10e1fd124 (title `Proposals/Label Column`), rendered with `pnpm capture-one` and cropped into `img/label-column/`:

- `AllDirectChildren` (`nested-column.png`, own scale scope, 1 billion is 120 px across, enlarged 2 times)
- `BesidePlot` (`nested-column-beside-plot.png`, and `nested-column-plot-scale-zoom.png` enlarged 3 times)
- `GlyphCallouts` (`glyph-callouts.png`, enlarged 1.5 times)
- `LineEndsToday` (`line-ends-today.png`) and `LineEndColumn` (`line-end-column.png`, PROTOTYPE)
- `FlowAndSelection` (`today-notes-over-selection.png`), `PluralOperands` (throws), `NoteInRow` (the bug)
- `today-labels-collide.png` is the current `Legends/NestedCircles` render.
