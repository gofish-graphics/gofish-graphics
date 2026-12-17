# Point nodes in GoTree

**Summary.** Size decides how a node sits in a coordinate space, not shape. A
size in data units is a length of the space, so the node bends with the map.
A size in pixels is ink: the node is a point in the space, drawn round at the
mapped point. GoTree's node-link pictures are then `circle({ r: 6 })` points
with a gap of one share, `fr(1)`, between them. `fr(1)` exists today. The one
missing piece is that a pixel glyph still claims its pixels in the space,
read as radians on θ.

## Terms

- **Coordinate space (coord)**: a space whose axes are mapped to the screen,
  like `Coord.clock()`. Its axes are θ (an angle) and r (a distance from the
  center).
- **σ (sigma)**: screen units per data unit on an axis. The coord fits it, so
  that the content fills the turn on θ and the radius on r.
- **Length of the space**: a size in data units. It is σ times its value and
  bends with the map. `rect({ w: datum(1) })` in polar is a wedge.
- **Glyph or point**: a mark sized in pixels. Only its center goes through
  the map; it is drawn flat there.
- **Claim**: the room a node asks of its parent on an axis, as a number of σ
  plus pixels. The coord fits σ to the claims.
- **`fr(k)`**: a gap or size of `k` shares of the nearest scope's σ. Inside a
  coord that σ is the coord's own, so `fr(1)` is one data unit.

## The rule

![rule](img/rule.png)

The same layout with three nodes: the parent centered over its children on
θ, one ring per level on r.

```js
const layout = (node, spacing) => ({
  node,
  parentChild: combine({
    x: { kind: "align", alignment: "middle" },
    y: { kind: "distribute", spacing },
  }),
  sibling: combine({
    x: { kind: "distribute", spacing },
    y: { kind: "align", alignment: "start" },
  }),
  coord: Coord.clock(),
});
layout((d) => rect({ w: datum(1), h: datum(1), fill: blue(d) }), 0); // wedges
layout((d) => circle({ r: datum(0.5), fill: blue(d) }), 0); // bent circles
layout((d) => circle({ r: 6, fill: blue(d) }), fr(1)); // points
```

- A data-sized rect is a wedge. A data-sized circle is a circle in (θ, r)
  bent through the map. Both take room by their size, so no gap is needed.
- A pixel circle is a point. It takes no room, so the room comes from the
  gap. With `fr(1)` the coord fits one share per gap, exactly as it fits
  wedge widths.

GoTree decides by shape instead. A rect maps its corners, so it is a wedge. A
circle is always a glyph at the mapped center of its box, sized from the flat
box, so nothing keeps it inside its room. Its pictures overlap where rooms
are narrow:

![GoTree overlap](img/gotree-overlap.png)

So the GoFish spelling of a GoTree circle is a pixel glyph, not a data size.

## Today

![today](img/today-polar.png)

- **`circle({ r: datum(1) })` draws at 0.17 px.** Both sizes are data, so the
  aspect lock in `ellipse.tsx` layout takes `min(w, h)`. It compares 0.17
  radians (θ) with 83 px (r) and keeps 0.17 for both. Every circle is then
  0.17 px on r, and the rings collapse. Even unlocked, the embedded branch
  drew the box's corners, a wedge, not a circle.
- **`circle({ r: 6 })` claims 12 radians on θ.** A pixel size is a claim of
  constant pixels, and on θ the coordinate unit is the radian. The probe
  read the θ claim of 37 dots as 444 with no σ in it, so the coord cannot fit
  it, and each dot is 12 radians from the next. The tree winds around about
  70 times. The old gallery stories dodged this with `Spacing.pitch(2π/9)`,
  which measures center to center, so the dot's size drops out.
- **A gap can be pixels, `percent(n)`, `fr(k)`, or a box or a pitch of
  those.** `em(k)` is rejected as a gap. `datum(1)` is not a gap. `fr(k)` is
  read as `k` times the σ of the nearest scope (`GoFishNode.gapOf`, `lengthIn` in
  `length.ts`), which inside a coord is a data length.
- **Defaults.** Core `spread` and `distribute` default to an 8 px box gap
  (`constraints/distribute.ts`). The tree grammar defaults to 32 px between
  parent and children and 16 px between siblings (`recursion.ts`). Nothing
  fills a container by default.

## The missing piece: a glyph claims nothing in the space

Inside a coord, a pixel size that does not embed is ink only. The mark is a
point there. It claims nothing on either axis, it lays out at size 0, and it
is drawn round at the mapped point at its pixel size. The prototype sets this
in `resolveEmbedding` (`_node.ts`), next to the existing rule that a glyph
does not embed, and reads it in `ellipse.tsx`. With that, `fr(1)` works as the
data gap with no other change.

Two other prototype fixes follow the rule:

- **What "aspect 1" means for an embedded ellipse.** When both sizes are data
  (as `r` sets them), the ratio already holds in data units. Each axis maps
  its own size, and the lock compares nothing. Where the two axes share a
  unit they share σ (#582), so the circle is round; where the space bends,
  the circle bends.
- **An embedded ellipse bends its outline,** not its box. It is sampled as an
  ellipse in the space's coordinates and mapped.

Box gap or pitch: use the box gap. Between zero-size points the two are the
same. Between subtrees, a box gap of `fr(1)` keeps one share between subtree
edges, so each subtree's room is in proportion to its leaves and the parent
sits over its children. A pitch fixes the distance between subtree centers,
so wide subtrees overlap (seen in a probe).

The ring gap must be `fr(1)` too. With a pixel ring gap, r has no σ to fit,
so the tree stays as small as its pixels.

## Fill the parent evenly, or a gap across the tree

![fill vs gap](img/fill-vs-gap.png)

|                | Children fill their parent's slot evenly                                                                                                                                                         | `fr(1)` gap across the tree                                                  |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------- |
| What it needs  | Each node needs a slot. A point has none, so each node carries one as data (the root's is 1, a child's is its parent's divided by its number of children) and the dot sits at the slot's middle. | Nothing more. The gap is one unit, and the coord fits all units to the turn. |
| Leaves         | Uneven. A parent with 7 children packs them into the same angle as a parent with 2.                                                                                                              | Even. Every leaf is one share from the next.                                 |
| Matches GoTree | No. GoTree's `SubtreeWidth: "adaptive"` sizes a subtree by its leaf count.                                                                                                                       | Yes.                                                                         |

The `fr(1)` gap is already "fill the container evenly". The container is the
coord's whole turn, and the share is one gap. Per-level fill is a different
layout (equal angles per level, as a sunburst with equal slices would make).
It is not simpler: it needs a slot per node, and a point has no slot.

## The hard examples

All use `flareVis`. "Today" panels are the current gallery stories, which
are hand-computed or draw `sampleTree`.

### RadialTree

![radial tree](img/radial-tree.png)

```js
tree(
  {
    node: (d) => circle({ r: 6, fill: blue(d) }),
    link: { curve: Curve.linear() },
    parentChild: combine({
      x: { kind: "align", alignment: "middle" },
      y: { kind: "distribute", spacing: fr(1) },
    }),
    sibling: combine({
      x: { kind: "distribute", spacing: fr(1) },
      y: { kind: "align", alignment: "start" },
    }),
    coord: Coord.clock(),
  },
  flareVis
);
```

GoTree is JS only, so there is no Python spelling to show.

### RadialTreeIncline

![incline](img/radial-incline.png)

```js
parentChild: combine({ x: { kind: "distribute", spacing: fr(1) }, y: { kind: "distribute", spacing: fr(1) } }),
```

### radial-deep and RadialPhylogeneticTree

![radial deep](img/radial-deep.png)

![phylogenetic](img/radial-phylogenetic.png)

```js
// The parent nests its children on θ; rings on r. Phylogenetic: circle({ r: 0 }).
node: (d) => circle({ r: 7, fill: blue(d) }),
link: (s) => ({ curve: Curve.linear(), strokeWidth: 6 - 2 * s.depth }),
parentChild: combine({ x: "nest", y: { kind: "distribute", spacing: fr(1) } }),
```

radial-deep is now centered, with no crossing links. Its curved links are not
reproduced.

### SpiralLayout

![spiral](img/spiral.png)

```js
// Every relation steps one share around and one share out.
parentChild: combine({
  x: { kind: "distribute", spacing: fr(1), order: "reverse" },
  y: { kind: "distribute", spacing: fr(1) },
}),
```

The earlier draft wound the wrong way. `order: "reverse"` on θ fixes it; that
was a story mistake.

### OrthogonalGridEmbedding

![orthogonal grid](img/orthogonal-grid.png)

The layout matches. The links do not share a bus line. GoTree bends each link
at the parent's end (step-before), so a parent's links share one line.
`Curve.orthogonal` bends at the midpoint, and its only option picks the bend
axis. This is a real gap in link shapes, not in the node rule.

### OakTreeVis

![oak](img/oak.png)

Not close. GoTree's Oak has its root at the bottom and a straight trunk.
`x: align start, y: nest` with points does not reproduce it, and its
step-before links have the same gap as the grid's.

### FlowerTree

![flower](img/flower-tree.png)

Still a wall. In GoTree every circle is a glyph sized from its flat box, so a
parent's size follows its leaves. In GoFish the honest spellings are:

- A pixel glyph per parent (the panel). Its size is fixed before layout, so
  it cannot follow the fitted gap between its leaves.
- A data-sized parent. It follows its leaves, but it bends with the map, like
  the bent circles above, so it is not round.

A round parent that fits its leaves needs a pixel size read from the fitted
σ. That is a claim that reads σ, the same gap #1323 named for glyphs in cells
and #1292 hit for marks with no size. Jewelry, the flat version, works today.

## Links

`tree()` draws its links outside the coord, between refs that read each node
where it is drawn. Straight links are screen chords, as in every GoTree polar
picture. This uses "Refs across a coordinate space" from 01b3c983d on
`origin/withbounds-prototype`, which is not on main; on main a link outside a
coord collapses into a sliver.

## Decisions

1. Inside a coord, should a pixel-sized mark claim nothing, so that it is a
   point and its room comes only from gaps? The cost: a dot at the rim
   overhangs the canvas by its radius (the prototype warns by about 1 px).
2. Should the tree grammar's default gap be `fr(1)` instead of 32 px and
   16 px, so a tree fills its coord with no spacing written?

## Related issues

- #627 (open): point-node angular fit for RadialTree. It proposed computing
  positions in data. The `fr(1)` gap does it in the grammar.
- #678 (open): a positioned point in polar is placed by its min edge, so its
  center lands half its size off. A point of size 0 has no offset.
- #1323 and #972: glyph sizes for circles in cells. The rule "a glyph is not
  warped" is theirs; this adds "and claims nothing in a coord".
- #582: one σ for x and y when they share a unit. It keeps embedded data
  circles round in flat spaces.
- #1292: a mark with no size takes its room, and that rule has no spelling.
  FlowerTree hits it.

## Prototype

Branch `point-nodes-proposal`, commits marked "prototype, not for merge":

- `_node.ts` `resolveEmbedding`: a non-embedding pixel size inside a coord is
  a `point`.
- `ellipse.tsx`: a point claims and lays out at size 0 and draws at its
  pixel size; both-data sizes skip the lock; an embedded ellipse bends its
  outline. Only `ellipse` reads `point`; `rect`, `text` and `image` would
  follow the same rule.
- `_ref.tsx`, `_node.ts`, `coord.tsx`, `coordUtils.ts`: refs across a
  coordinate space, from 01b3c983d.
- `gofish-gotree/src/tree.tsx`: links outside the coord.

Stories: `packages/gofish-gotree/stories/proposals/PointNodes.stories.tsx`.
