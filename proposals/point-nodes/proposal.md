# Point nodes in GoTree: room, ink and links

**Summary.** A tree node drawn as a circle needs two things: room, the part of
the layout it claims, and ink, the round shape that is drawn. Today the two are
one box, so in polar a `circle({ r: datum(1) })` is fitted in radians on one
axis and pixels on the other and shrinks to a fraction of a pixel. Splitting
them, with the ink drawn round at the center of the room as drawn and the
links drawn on screen, writes seven polar hard examples in the grammar with
no hand-computed positions. FlowerTree stays a wall.

**Recommendation.** A circle's box is its room. Its ink is a screen circle at
the centroid of the room as drawn. `r: datum(n)` is a glyph size: one scale
for every such circle in the picture, the largest at which each circle fits
its room (the rule #1323 already uses for circles in cells). `r` given beside
`w`/`h` is a dot of that radius in a room of that size. `tree()` draws its
links outside the coordinate space, in screen space. The runner-up is (b): the
ink radius on the radial scale alone, which is simpler but overlaps.

## Terms

- **Room**: the box a node claims in layout, in the coordinate space's units
  (radians on θ, pixels or data units on r). Siblings are placed by their rooms.
- **Ink**: what is drawn. For a circle, a round shape on screen.
- **σ (sigma)**: pixels per data unit on an axis, solved by the layout. In
  polar, σ on θ is radians per unit and σ on r is pixels per unit.
- **Room as drawn**: the room mapped through the coordinate transform. In
  polar a room is a wedge (an annular sector) on screen.
- **Glyph size**: a size on a scale of its own, not warped by the coordinate
  transform (`underlying-space.md`, "Glyph sizes and lengths of the space").
- **Length of the space**: a size on the axis's own scale, warped by the
  coordinate transform. A bar in a polar spread is one.
- **nest / align / distribute**: GoTree's per-axis relations between a parent
  and its children, or between siblings: contain, line up, place in a row.

## Today

![today](img/today-blank-polar.png)

```js
tree(
  {
    node: (d) => circle({ r: datum(1), fill: blue(d) }),
    parentChild: combine({
      x: { kind: "align", alignment: "middle" },
      y: { kind: "distribute", spacing: 40 },
    }),
    sibling: combine({
      x: { kind: "distribute", spacing: 0 },
      y: { kind: "align", alignment: "start" },
    }),
    coord: Coord.clock(),
  },
  flareVis
);
```

The polar render is not empty. The whole tree is drawn about 160 px across in
the top-left corner, and every circle is about 0.17 px wide, so only the links
show. The cause, traced with probes:

1. `circle({ r: datum(1) })` gives the circle a data size of 2 on both axes.
2. The coordinate space fits its claims: 74 units on θ to 2π, so σθ = 0.085
   rad per unit; r gets σr = 41.5 px per unit.
3. A circle is an `Ellipse` with `aspectRatio: 1`. The aspect lock in
   `ellipse.tsx` layout (lines 103 to 114 on main) takes
   `containedW = min(w, h * aspectRatio)` in coordinate units. It compares
   0.17 radians with 83 px and keeps 0.17 for both axes.
4. So each circle's room on r is 0.17 px, and the rings collapse.
5. Both axes are embedded, so each circle draws as a warped wedge of 0.17 rad
   by 0.17 px.

No step is illegal, so there is no error. The shared-σ check
(`ScopeRegistry.equalizeMeasure`, #582: one σ for x and y when they share a
unit) never runs, because θ and r do not share a unit. The lock compares
numbers in two units.

Two more facts about today:

- **Links across a coordinate space are broken on main.** A link outside the
  coord reads the circle's interior coordinates as pixels and collapses into a
  sliver. Links inside the coord bow into arcs (the "today" panel above). The
  fix exists on `origin/withbounds-prototype` (01b3c983d, "Refs across a
  coordinate space") and is ported here.
- **Nest on one axis already grows circles in cartesian.** A circle with no
  size takes the smaller of its two rooms: the nested span on x and the room
  on y, which is the canvas height. Mid-level parents wrap their children.
  Only the root, whose span is wider than the canvas is tall, is capped. In
  polar the same circle is locked in mixed units and shrinks to 0.17 px.

## Precedent

| System                                  | Room                                                                        | Ink                                                                         | Links                                                                           |
| --------------------------------------- | --------------------------------------------------------------------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| GoTree                                  | A box per node; polar maps only the box center                              | `min(w, h) / 2` of the flat box, or a static size; the radius is not mapped | Drawn on screen between centers; the root is special-cased to the pole          |
| d3-hierarchy `tree`/`cluster`           | `nodeSize` or `size`, and `separation(a, b)` (often `1 / depth` for radial) | Any `r` in pixels, drawn after layout                                       | `d3.linkRadial` on screen                                                       |
| ggraph (`layout_tree(circular = TRUE)`) | Positions only                                                              | `geom_node_point(size)` in millimeters                                      | `geom_edge_elbow` and `geom_edge_diagonal` follow the circle (arc plus ray)     |
| Vega `tree` transform                   | `size` or `nodeSize`, `separation`                                          | Symbol `size` in square pixels                                              | `linkpath` with `orient: "radial"`; its `orthogonal` shape is an arc plus a ray |
| Observable Plot `tree`                  | d3 layout                                                                   | `dot` with `r` in pixels                                                    | `link` on screen; no polar                                                      |
| Bluefish                                | The bounding box is the ink                                                 | `Circle r` in pixels                                                        | `Line`/`Arrow` between refs on screen                                           |

Every system keeps room and ink apart: the layout decides positions, and the
node's size is a separate pixel or glyph size. GoTree is the only one that
ties ink to room, and it gets equal circles because it measures the flat box,
not the box as drawn. Polar orthogonal links mean two things: an arc plus a
ray (Vega, ggraph) or a screen-axis elbow (GoTree's OrthogonalGridEmbedding).

## Related issues

- #461: the GoTree package and gallery port; most polar point-node trees were
  hand-computed there.
- #618, #620, #622: polar coordinate spaces, `theta`/`r` aliases, and the coord
  fitting σ to 2π. Wedge trees fit; point trees did not.
- #627 (open): point-node angular fit for RadialTree. It proposes computing
  positions in data and placing circles by them, as GoTree does. This
  proposal does it in the grammar instead.
- #676 (closed): z-order inside a coord. #677 (open): a ref before its target
  silently draws nothing. #678 (open): a positioned point in polar is placed
  by its min edge, so its center lands at θ + w/2 radians. The ink rule here
  places by the room's centroid, which removes #678's offset for circles.
- #637: links shaped by one `curve` key (`Curve.orthogonal`, `Curve.linear`).
- #972, #1323: `circle({ area })` and glyph sizes. "A circle in a cell is
  bounded by its cell, so the largest circle compared with its cell fills it."
  Polar was left open there. Option (c) below is that rule applied to tree
  rooms.
- #1087: aspect-locked data-sized marks overflowed the cross axis; fixed by
  `elaborateOwnDims` (one aspect lock for rect and ellipse).
- #582: one σ for x and y when they share a unit.
- #1292 and the "lengths and their room" note: a mark with no size takes its
  room, and that rule has no spelling. Question 2 hits the same gap.

## Question 1: what `r: datum(n)` means

![ink rules](img/q1-ink-rules.png)

All panels use the same layout: the parent is centered over its children on
θ, one ring per level on r. Only the node changes. In the prototype, every
circle draws its ink round, at the centroid of its room as drawn.

|     | Code                                        | What you get                                                                                                                      |
| --- | ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| (a) | `circle({ w: datum(2), h: datum(2) })`      | GoTree's rule: the largest circle in the room as drawn. Outer rooms are wider on screen, so leaves are bigger than parents.       |
| (b) | `circle({ r: datum(1) })`, ink `1 * σr`     | The radius on the radial scale alone. Equal circles, but r has only a few units of claim, so σr is 41 px and the circles overlap. |
| (c) | `circle({ r: datum(1) })`, ink `1 * σglyph` | One glyph scale for all circles: the largest at which every circle fits its room. Equal circles that never overlap.               |

Read the (c) panel and the one after it together. In (c) the root's room is a
thin wedge at the pole, so it is the most cramped room, and every circle
shrinks to fit it. Give the root the whole disc as its room (the root nests
its children on θ), and (c) gives the last panel, which matches GoTree:

```js
tree(
  {
    node: (d) =>
      d.depth === 0
        ? circle({ r: datum(1), h: datum(2), fill: blue(d) })
        : circle({ r: datum(1), fill: blue(d) }),
    parentChild: perDepth((depth) =>
      combine({
        x: depth === 0 ? "nest" : { kind: "align", alignment: "middle" },
        y: { kind: "distribute", spacing: 40 },
      })
    ),
    sibling: combine({
      x: { kind: "distribute", spacing: 0 },
      y: { kind: "align", alignment: "start" },
    }),
    coord: Coord.clock(),
  },
  flareVis
);
```

The root at the pole falls out of the rule: the centroid of a full disc is its
center. GoTree needs a special case for this (its root gets its own update in
`app.js`); here it is the same rule as every other node.

In a flat space nothing changes. The room as drawn is the room, and `r:
datum(1)` is `1 * min(σx, σy)`, the same as today's aspect lock.

## Question 2: circles that grow around their children

![flower tree](img/flower-tree.png)

![jewelry](img/jewelry.png)

```js
// Jewelry: parents have no size; nest gives the room on x, align on y.
node: (d) => d.height === 0
  ? circle({ r: datum(Math.sqrt(d.data.value / 1000)), fill: "#2171b5" })
  : circle({ fill: d.depth === 0 ? "#deebf7" : "#84aed8" }),
parentChild: combine({ x: { kind: "nest", pad: 0.2 }, y: { kind: "align", alignment: "middle" } }),
sibling: combine({ x: { kind: "distribute", spacing: 0 }, y: { kind: "align", alignment: "middle" } }),
```

Cartesian works today and in the prototype alike. The ink is the largest
circle in the room, and the room on y is the canvas, so only the root is
capped. GoTree draws its root huge for the same reason: its "fill" rule is
`min(w, h) / 2`.

Polar is a wall. The same spec under `Coord.clock()` draws the leaves and
nothing else: every parent's ink is 0.17 px. A circle with no size is still
aspect-locked, so its room on r is copied from its room on θ, in radians read
as pixels. The prototype does not fix this, on purpose. The right rule is
"the nested axis sets the diameter and the other axis follows on screen":
the circle claims on r the arc length its θ span covers. That arc length
depends on the circle's own radius position, which the layout has not placed
yet. It is a claim that reads another axis's σ and its own position. #1323
lists "claims that can read another axis's σ" as the proper fix for a related
glyph case, and #1292 hit the same gap for a mark with no size. Doing it here
first would be a patch around that design.

What does work in polar: a parent circle with an explicit room, or a leaf with
`r: datum(n)`, like the ring in the prototype panel.

## Question 3: a dot of fixed size in a room by tree shape

![orthogonal grid](img/orthogonal-grid.png)

![spiral](img/spiral.png)

```js
// A dot of 6 px ink in a room of one unit by one unit.
node: (d) => circle({ r: 6, w: datum(1), h: datum(1), fill: blue(d) }),
```

```python
circle(r=6, w=datum(1), h=datum(1), fill=blue(d))
```

The approaches compared:

| Approach                                       | Spelling                                                                         | Result                                                                                                                                                             |
| ---------------------------------------------- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A. Invisible box plus a dot at its center      | `layer([blank({ w: datum(1), h: datum(1) }), circle({ r: 6 })])`, aligned middle | Fails in polar. The dot claims 12 units on θ, read as radians, and dominates the one-unit box. Every node then claims the dot, and the room by tree shape is lost. |
| B. A room beside `r`                           | `circle({ r: 6, w: datum(1), h: datum(1) })`                                     | Works. The box is the room, `r` is the ink. Prototyped above.                                                                                                      |
| C. Spacing strategies                          | `Spacing.box(gap)`, `Spacing.pitch(...)`                                         | A gap is pixels, a `Length` or a percent. There is no data-valued gap, so room in tree-shape units has no spelling.                                                |
| D. `dims` or `scatter` with computed positions | Positions from a data pass                                                       | This is #627's plan and today's hand-computed stories. It works, but it leaves the grammar.                                                                        |

B is the smallest change: today `circle` refuses `r` with `w`/`h` ("pass one
of r, area, w, or h"). It reads as "a circle of radius 6 in a box of this
size", the same way `rect({ w, h, rx })` puts round corners in a box.

## Question 4: links

The prototype `tree()` returns
`layer([layer({ coord }, [nodes])]).relate(() => links)`: the nodes inside the
coordinate space, the links outside it, between refs that read each node
where it is drawn (its ink center). So a `Curve.linear()` link is a straight
chord and a `Curve.orthogonal()` link is a screen-axis elbow, as in GoTree's
OrthogonalGridEmbedding panel above.

The other meaning of a polar orthogonal link (Vega and ggraph: an arc plus a
ray) is a link inside the coord. That is what `tree()` does today, and the
grammar can keep it as an explicit choice. The default should be screen,
because that is what GoTree draws for every polar example in the gallery.

Step and orthogonal links need a bend direction. The growth direction
`tree()` passes today is a coordinate axis (θ or r), which means nothing on
screen; `links.ts` already falls back to `Curve.orthogonal({ bend: "auto" })`
in polar. OakTreeVis shows the limit: GoTree bends each link along the trunk,
and `bend: "auto"` does not know where the trunk is.

![oak](img/oak.png)

The Oak spec here is an approximation, not a port of its DSL: the original's
vertical trunk is not reproduced.

## Question 5: the hand-computed radial stories

![radial tree](img/radial-tree.png)

![radial deep](img/radial-deep.png)

```js
// radial-deep: parents nest their children on θ; rings on r; links thin with depth.
node: (d) => circle({ r: 7, w: datum(1), h: datum(1), fill: blue(d) }),
link: (s) => ({ curve: Curve.linear(), stroke: "#5f6b7a", strokeWidth: 6 - 2 * s.depth }),
parentChild: combine({ x: "nest", y: { kind: "distribute", spacing: 0 } }),
sibling: combine({ x: { kind: "distribute", spacing: 0 }, y: { kind: "align", alignment: "start" } }),
coord: Coord.clock(),
```

![radial phylogenetic](img/radial-phylogenetic.png)

```js
// RadialPhylogeneticTree: the same layout with hidden nodes.
node: () => circle({ r: 0, w: datum(1), h: datum(1) }),
```

![radial incline](img/radial-incline.png)

```js
// RadialTreeIncline: below the root a parent sits beside its children on θ.
node: (d) => circle({ r: 6, ...(d.depth === 0 ? {} : { w: datum(1) }), h: datum(1), fill: blue(d) }),
parentChild: perDepth((depth) => combine({
  x: depth === 0 ? "nest" : { kind: "distribute", spacing: 0 },
  y: { kind: "distribute", spacing: 0 },
})),
```

| Story                    | In the grammar?                                                                                                   |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------- |
| RadialTree               | Yes, above.                                                                                                       |
| radial-deep              | Yes. Curved links and GoTree's staggered leaf rings are not reproduced.                                           |
| RadialPhylogeneticTree   | Yes.                                                                                                              |
| RadialTreeIncline        | Yes.                                                                                                              |
| RotationTree             | Not tried. Its arc links bend around the pole; that is a link-shape question, not a node question.                |
| MultilevelSilhouetteTree | Not tried. Its parents are wedges and its leaves are dots, so it mixes the two kinds; each half is covered above. |

## Trade-offs

- **(c) one glyph scale** gives equal, non-overlapping circles, matches
  GoTree, and reuses #1323's glyph rule. Its cost: one cramped room shrinks
  every circle, as the root wedge does in the (c) panel. That is honest (the
  circle does not fit), but surprising. A `[gofish:layout]` note naming the
  cramped node would help.
- **(b) radial scale** is one line and needs no fitting. Sizes are equal, but
  nothing keeps circles inside their rooms, so they overlap whenever the tree
  is wider than deep.
- **(a) inscribed** is GoTree's rule with no special case, but on the room as
  drawn the outer rings get bigger circles. GoTree avoids this only because
  it measures the flat box, which in GoFish would be a second, unwarped
  geometry.
- **Room beside `r`** adds one option combination to `circle`, not a new
  option. A composition (`blank` plus a dot) would add nothing, but it fails
  in polar for a reason users cannot see.
- **Links outside the coord** need refs across a coordinate space
  (01b3c983d), which is not on main yet.

## Recommendation

1. A circle's box is its room; its ink is a screen circle at the centroid of
   the room as drawn. This holds in every space and needs no root case.
2. `r: datum(n)` is a glyph size: one σ for the picture, the largest at which
   every circle fits its room, as #1323 does for cells.
3. `r` beside `w`/`h` is allowed: a dot of that radius in that room.
4. `tree()` draws links outside the coord by default; links inside it are the
   arc-and-ray choice.
5. A circle with no size in polar waits for "claims that read another axis's
   σ" (question 2).

Runner-up: (b), the radial scale alone. Choose it if the fitting in (c) costs
too much in the solver or reads as magic.

## Decisions

1. Should `r: datum(n)` be a glyph size fitted to the rooms (c), or the radius
   on the radial scale (b)?
2. Should `circle` accept `r` together with `w`/`h`, meaning ink in a room?
3. Should a polar circle that grows around its children wait for claims that
   read another axis's σ, or should FlowerTree keep pixel radii until then?

## Prototype

Branch `point-nodes-proposal`. The library changes are one commit, marked
"prototype, not for merge":

- `ellipse.tsx`: the room unlocks when `ink` is given with value sizes; in
  lowering the ink is drawn at the room's centroid as drawn. The glyph σ of
  (c) is a running minimum over the circles of one space, applied in lowering.
  That is a shortcut: the real version belongs in the scope solve, beside
  `glyphSigma` from #1323. `__pointInkRule` switches to (b) for one panel.
- `chart.ts`: `circle` accepts `r` with `w`/`h`.
- `_ref.tsx`, `_node.ts`, `coord.tsx`, `coordUtils.ts`: refs across a
  coordinate space, from 01b3c983d, plus `imageCentroid` so a ref reads a
  circle at its ink center.
- `gofish-gotree/src/tree.tsx`: links outside the coord.

Stories: `packages/gofish-gotree/stories/proposals/PointNodes.stories.tsx`,
all on flare-vis. The gallery stories for FlowerTree, SpiralLayout,
OakTreeVis, OrthogonalGridEmbedding and Jewelry draw `sampleTree`, so their
"today" panels show a different tree.
