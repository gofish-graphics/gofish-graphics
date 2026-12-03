# GoTree and polar coordinates

This page holds the coordinate-space fixes and GoTree gallery ports that were split out of [Layouts in user space](https://claude.ai/artifact/JDLfHPePJ1GkP6GuVjXDHg). The cards are unchanged from that page.

### GoTree polar stories against the GoTree gallery

Each card puts one GoTree story beside the picture in the GoTree gallery that it ports (BIT-VIS/gotree, `gallery/<Name>/tree.png`). Changed stories show three panels: the reference, the branch before this round (38a79eac3), and the branch now. The cause of each difference is one of four kinds. **(a)** The port's spec was wrong. **(b)** The engine has a bug. **(c)** GoFish cannot write it yet. **(d)** Cosmetic, such as different data. The first round found no engine bug. The second round, on the coordinate systems, found one, shown on the icicle card.

Each gallery story now uses the coordinate system its reference uses. A port never turns a cartesian picture into a polar one or a polar picture into a cartesian one. This is the maintainer's rule: "in general yeah we shouldn't convert between cartesian and polar with the gallery examples." The table checks every gallery story against its picture. The picture decides, not the `dsl.json`, because the icicle and deep tree folders hold a copy of the sunburst's polar `dsl.json` under cartesian pictures. Three stories broke the rule. Their cards show the reference, the branch before this round (11ecb7c9d), and the branch now.

| Story                                                                                                                                                                                                                                                                                                                   | Reference | Port                                        | Verdict              |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- | ------------------------------------------- | -------------------- |
| arc-tree, barcodetree, BeamTree, cartesian-deep-tree, CascadedTreemap, cheops, dendrogram, ElasticHierarchy, GardenLayout, HTreeLayout, HVDrawing, IndentedTree, iptp, Jewelry, NodeLinkTree, OrthogonalTree, ReadableTreeLayout, StairTree, Treemap, TreemapOval, treemap-slice, WeaveTree                             | cartesian | cartesian                                   | same                 |
| ClockTree, ClockTreeWithLink, FlowerTree, HierarchicalSectorChart, MultilevelSilhouetteTree, OakTreeVis, OrthogonalGridEmbedding, outside-in-tree, radial-deep, RadialTree, RadialTreeIncline, RotationTree, SectorTree, SectorTree2, SideTree, SpiralLayout, sunburst, TornadoTree, TornadoTree2, TyreTree, ViolinTree | polar     | polar                                       | same                 |
| RadialPhylogeneticTree                                                                                                                                                                                                                                                                                                  | polar     | polar, projected to the screen by the story | same picture         |
| icicleplot                                                                                                                                                                                                                                                                                                              | cartesian | polar                                       | fixed, now cartesian |
| deep-tree                                                                                                                                                                                                                                                                                                               | cartesian | polar                                       | fixed, now cartesian |
| NestedPieTree                                                                                                                                                                                                                                                                                                           | polar     | cartesian                                   | fixed, now polar     |

#### Sunburst (fixed)

![Sunburst: reference, before, after](img/gt-sunburst.png)

_The rings now touch, as in the reference._

**(a)** The port put a whole ring's thickness of space between a parent and its children, which drew the white rings. The dsl's margin is zero. The reference also uses real, uneven data (d), and the port keeps its balanced tree.

**Old code**

```ts
// GoTree / Gallery / sunburst, before. Each ring is bandHeight px thick.
mount({
  parentChild: combine({
    x: { kind: "nest", pad: 0 },
    y: { kind: "distribute", spacing: bandHeight }, // a ring's thickness of gap
  }),
  sibling: combine({
    x: { kind: "distribute", spacing: 0 },
    y: { kind: "align", alignment: "middle" },
  }),
});
```

**New code**

```ts
// After. Rings touch (the dsl's Margin is "0rr"), and siblings start on
// the same ring.
mount({
  parentChild: combine({
    x: { kind: "nest", pad: 0 },
    y: { kind: "distribute", spacing: 0 },
  }),
  sibling: combine({
    x: { kind: "distribute", spacing: 0 },
    y: { kind: "align", alignment: "start" },
  }),
});
```

#### Icicle plot (fixed, now cartesian)

![Icicle plot: reference, before, after](img/gt2-icicleplot.png)

_The story now draws the cartesian icicle in the reference. Before, it drew a polar icicle, the same picture as the sunburst._

**(a)** The reference is a cartesian icicle, and its `dsl.json` is a byte copy of the sunburst's, so the story had followed the copy. The story is now cartesian. The root is one band across the top, its 19 children sit in the band below, and their leaves in the band below that. Each leaf is as wide as its value, read off the reference. The file is renamed from `IciclePlotPolar.stories.tsx` to `IciclePlot.stories.tsx`, and its gallery title from "GoTree: Polar Icicle" to "GoTree: Icicle Plot". Nothing referred to the old id. The node-link IciclePlot story is not a gallery story and stays as it is.

**(b)** The bands are pixels, not `h: datum(1)`. With a data height, a parent at depth 1 is drawn below its own children while the root stays above its children. The four-node repro is below the new code.

**Old code**

```ts
// GoTree / Gallery / icicleplot, before (IciclePlotPolar.stories.tsx).
// A polar picture: the same layout as the sunburst story.
const node = (d: any) =>
  d.height === 0
    ? rect({ w: datum(1), h: bandHeight, fill: byDepth(icicleBlues)(d) })
    : rect({ h: bandHeight, fill: byDepth(icicleBlues)(d) });
tree(
  {
    node,
    link: "none",
    parentChild: combine({
      x: { kind: "nest", pad: 0 },
      y: { kind: "distribute", spacing: 0 },
    }),
    sibling: combine({
      x: { kind: "distribute", spacing: 0 },
      y: { kind: "align", alignment: "start" },
    }),
    coord: Coord.clock(),
  },
  sampleTree
).render(container);
```

**New code**

```ts
// After (IciclePlot.stories.tsx). A cartesian icicle, as in the picture.
// The root's 19 children, read off the reference: a number is a leaf with
// that value, a list is a child whose leaves have those values.
const branches = [
  10,
  [7, 5],
  [5, 5],
  16,
  3,
  [5, 9],
  [12, 1],
  4,
  7,
  3,
  [4, 3, 4],
  [5, 13, 2, 2],
  4,
  [8, 1, 3, 3],
  7,
  [5, 4, 6, 9],
  8,
  7,
  [2, 6, 6, 10],
];
const bandHeight = 120; // one depth band
const node = (d: any) =>
  d.height === 0
    ? rect({
        w: datum(d.data.value),
        h: bandHeight,
        fill: byDepth(icicleBlues)(d),
      })
    : rect({ h: bandHeight, fill: byDepth(icicleBlues)(d) });
tree(
  {
    node,
    link: "none",
    parentChild: combine({
      x: { kind: "nest", pad: 0 },
      y: { kind: "distribute", spacing: 0 },
    }),
    sibling: combine({
      x: { kind: "distribute", spacing: 0 },
      y: { kind: "align", alignment: "start" },
    }),
  },
  icicleData
).render(container, { w: 640 });
```

**Engine bug repro**

```ts
// The engine bug in four nodes. With h: datum(1), the parent A is drawn
// below its own child a1, while the root stays above A and B. With h: 100,
// every parent is above its children.
const data = {
  name: "root",
  children: [{ name: "A", children: [{ name: "a1" }] }, { name: "B" }],
};
tree(
  {
    node: (d) =>
      rect({ w: d.height === 0 ? datum(1) : undefined, h: datum(1) }),
    link: "none",
    parentChild: combine({
      x: { kind: "nest", pad: 0 },
      y: { kind: "distribute", spacing: 0 },
    }),
    sibling: combine({
      x: { kind: "distribute", spacing: 0 },
      y: { kind: "align", alignment: "start" },
    }),
  },
  data
).render(container, { w: 200, h: 300 });
// Drawn: root y=0, A y=200, a1 y=100.
// Expected (and drawn with h: 100): root y=0, A y=100, a1 y=200.
```

#### Nested pie tree (fixed, now polar)

![Nested pie tree: reference, before, after](img/gt2-nested-pie-tree.png)

_The story now draws a polar nested pie. Before, it drew nested rectangles._

**(a)** The reference is polar, and the story was a cartesian treemap. The story now alternates the two GoTree templates by depth under `Coord.clock()`. The root's children split the angle by value, and their children split the radius by value. A node is sized only along the axis its parent splits, so a wedge with no children runs from the hub to the rim. Nothing is sized in radians. The data is read off the reference: 19 wedges, ten of them split into two to four bands.

**(c)** Two things still differ. First, GoTree fills every wedge to the rim and splits it by value inside. Here the bands of all wedges share one radial scale, so a wedge whose bands add up to less stops short of the rim. Second, the reference has gaps between siblings measured in data units. A gap inside a coord can only be pixels or `fr`, which warns beside data weights, and a percent is \#1238. So the wedges touch, and a white stroke parts them. The story stays in the gallery. It is clearly the reference's kind of picture, and its gallery description now says polar.

**Old code**

```ts
// GoTree / Gallery / NestedPieTree, before. A cartesian picture.
const node = (d: any) =>
  d.height === 0
    ? rect({
        w: 92,
        h: (d.data.value ?? d.width ?? 1) * 37,
        fill: byDepth()(d),
      })
    : rect({ fill: byDepth()(d), stroke: "#08306b", strokeWidth: 1 });
const dice = combine({
  x: { kind: "align", alignment: "middle" },
  y: { kind: "distribute", spacing: 18 },
});
const slice = combine({
  x: { kind: "distribute", spacing: 18 },
  y: { kind: "align", alignment: "middle" },
});
tree(
  {
    node,
    link: "none",
    parentChild: combine({
      x: { kind: "nest", pad: 14 },
      y: { kind: "nest", pad: 14 },
    }),
    sibling: alternate([slice, dice]),
  },
  sampleTree
).render(container);
```

**New code**

```ts
// After. A polar picture. A node is sized by its value only along the axis
// its parent splits (a slice splits the angle, a dice the radius), and it
// fills its parent on the other axis.
const wedges = [
  [3, 2, 2, 1],
  4,
  5,
  [3, 2, 1, 1],
  3,
  [3, 2, 2, 1],
  1.5,
  [4, 2, 2],
  [2, 2],
  1,
  2,
  3,
  [3, 2],
  [4, 3],
  1.5,
  5,
  [3, 2],
  [3, 2],
  4,
];
const node = (d: any) => {
  const style = {
    fill: byDepth(pieBlues)(d),
    stroke: "white",
    strokeWidth: 1.5,
  };
  if (d.depth === 0) return rect(style);
  const value = datum(total(d.data)); // a leaf's value, or its leaves' sum
  return d.depth % 2 === 1
    ? rect({ w: value, ...style })
    : rect({ h: value, ...style });
};
const slice = combine({
  x: { kind: "distribute", spacing: 0 },
  y: { kind: "align", alignment: "start" },
});
const dice = combine({
  x: { kind: "align", alignment: "middle" },
  y: { kind: "distribute", spacing: 4 },
});
tree(
  {
    node,
    link: "none",
    parentChild: combine({
      x: { kind: "nest", pad: 0 },
      y: { kind: "nest", pad: 4 },
    }),
    sibling: alternate([slice, dice]),
    coord: Coord.clock(),
  },
  pieData
).render(container, { w: 520, h: 520 });
```

#### Deep tree (fixed, now cartesian)

![Deep tree: reference, before, after](img/gt2-deep-tree.png)

_The story now draws the cartesian tree in the reference._

**(a)** Like the icicle, the reference is cartesian and its `dsl.json` is a copy of the sunburst's. The story had drawn a polar binary tree with hand-set pitches in radians. It is now a top-down tree with the reference's 19 children and their leaves, bezier links, and thicker links out of the root (the dsl's LinkWidth by depth). It is not a gallery story.

**Old code**

```ts
// GoTree / Gallery / deep-tree, before. A polar picture.
mount(
  {
    node: (d) =>
      circle({ r: 6, fill: byDepth()(d), stroke: "#08306b", strokeWidth: 1 }),
    link: { curve: Curve.linear(), stroke: "#5f6b7a", strokeWidth: 1.5 },
    parentChild: combine({
      x: { kind: "nest", pad: 0 },
      y: {
        kind: "distribute",
        spacing: Spacing.pitch(151, { at: "middle" }),
      },
    }),
    sibling: combine({
      x: {
        kind: "distribute",
        spacing: Spacing.pitch((2 * Math.PI) / 10, { at: "middle" }),
      },
      y: { kind: "align", alignment: "middle" },
    }),
    coord: Coord.clock(),
  },
  {},
  deepTree // a balanced binary tree, 4 levels
);
```

**New code**

```ts
// After. A cartesian picture with the reference's 19 children.
const leafCounts = [0, 2, 2, 0, 0, 2, 2, 0, 0, 0, 3, 4, 0, 4, 0, 4, 0, 0, 4];
const linkWidths = [9, 6]; // LinkWidth=depth
mount(
  {
    node: (d) =>
      circle({
        r: 8,
        fill: byDepth(deepBlues)(d),
        stroke: "white",
        strokeWidth: 2,
      }),
    link: (source) => ({
      curve: Curve.bezier(),
      stroke: "#606060",
      strokeWidth: linkWidths[source.depth],
    }),
    parentChild: combine({
      x: { kind: "nest", pad: 0 },
      y: { kind: "distribute", spacing: 180 },
    }),
    sibling: combine({
      x: { kind: "distribute", spacing: 4 },
      y: { kind: "align", alignment: "start" },
    }),
  },
  {},
  deepTree
);
```

#### Hierarchical sector chart (fixed)

![Hierarchical sector chart: reference, before, after](img/gt-hierarchical-sector-chart.png)

_The root disc is now twice a ring's thickness._

**(a)** Every ring had the same thickness in pixels, and siblings were centered. In GoTree a parent is as thick as its child group, so the root is two rings thick here. The reference's tree also has some leaves at depth 1 (d).

**Old code**

```ts
// GoTree / Gallery / HierarchicalSectorChart, before.
const bandHeight = 90; // radial thickness of one ring
rect({ w: datum(1), h: bandHeight /* ... */ }); // leaves
rect({ h: bandHeight /* ... */ }); // internal nodes
mount({
  sibling: combine({
    x: { kind: "distribute", spacing: 0 },
    y: { kind: "align", alignment: "middle" },
  }),
});
tree(spec, data).render(container);
```

**New code**

```ts
// After. GoTree sizes a parent like its child group, so a node of height h
// is 2^(h-1) rings thick and a leaf one ring.
const rings = (d: any) => (d.height === 0 ? 1 : 2 ** (d.height - 1));
rect({ w: datum(1), h: datum(rings(d)) /* ... */ }); // leaves
rect({ h: datum(rings(d)) /* ... */ }); // internal nodes
mount({
  sibling: combine({
    x: { kind: "distribute", spacing: 0 },
    y: { kind: "align", alignment: "start" },
  }),
});
tree(spec, data).render(container, { w: 540, h: 540 });
```

#### Tyre tree (fixed)

![Tyre tree: reference, before, after](img/gt-tyre-tree.png)

_The root now shows at the rim and around the hub, and nothing is clipped._

**(a)** The port aligned each child group at the parent's inner edge, so the root showed only at the rim. GoTree's "within" centers it. The bands were also pixels that needed 224 px of room in a canvas with 187.5 px. They are weights now, so they fit.

**Old code**

```ts
// GoTree / Gallery / TyreTree, before. Bands in pixels: 224 px of radial
// room in a canvas that has 187.5 px.
const band = 56;
rect({ h: (d.height + 1) * band /* ... */ });
mount({
  parentChild: combine({
    x: { kind: "nest", pad: 0 },
    y: { kind: "align", alignment: "start" },
  }),
  sibling: combine({
    x: { kind: "distribute", spacing: 0 },
    y: { kind: "align", alignment: "start" },
  }),
});
```

**New code**

```ts
// After. A band is as thick as its reverse depth (RootHeight: rdepth), and
// the child group sits centered within its parent's band ("within").
const LEVELS = 4;
const rdepth = (d: any) => LEVELS - d.depth;
rect({ h: datum(rdepth(d)) /* ... */ });
mount({
  parentChild: combine({
    x: { kind: "nest", pad: 0 },
    y: { kind: "align", alignment: "middle" },
  }),
  sibling: combine({
    x: { kind: "distribute", spacing: 0 },
    y: { kind: "align", alignment: "middle" },
  }),
});
```

#### Clock tree (fixed)

![Clock tree: reference, before, after](img/gt-clock-tree.png)

_Wedges hang from the rim, and the root is just before 12._

**(a)** Three rules were off. Bottom-up layout puts a parent after its children, a wedge's length is its reverse depth, not its height, and the dsl aligns every wedge at the rim, not at the middle of the band.

**Old code**

```ts
// GoTree / Gallery / ClockTree, before.
rect({ w: datum(1), h: datum(d.height + 1) /* ... */ });
mount({
  parentChild: combine({
    x: { kind: "distribute", spacing: 0 },
    y: { kind: "align", alignment: "middle" },
  }),
  sibling: combine({
    x: { kind: "distribute", spacing: 0 },
    y: { kind: "align", alignment: "middle" },
  }),
});
```

**New code**

```ts
// After. Bottom-up puts a parent after its children; RootHeight: rdepth
// sizes by depth; Y align "bottom" hangs every wedge from the rim.
const LEVELS = 4;
rect({ w: datum(1), h: datum(LEVELS - d.depth) /* ... */ });
mount({
  parentChild: combine({
    x: { kind: "distribute", spacing: 0, order: "reverse" },
    y: { kind: "align", alignment: "end" },
  }),
  sibling: combine({
    x: { kind: "distribute", spacing: 0 },
    y: { kind: "align", alignment: "end" },
  }),
});
```

#### Clock tree with link (wedges fixed, links differ)

![Clock tree with link: reference, before, after](img/gt-clock-tree-with-link.png)

_The wedges follow the clock tree's rule. The links do not match._

The wedges were **(a)**, the same three rules as the clock tree. The links are **(c)**. The reference draws straight step links across the hollow center in screen space. A link inside a coord is drawn in the coord's space, so it bends with the circle.

> To match, a link needs a route that is drawn in screen space while its ends stay on marks placed in the polar space.

**Old code**

```ts
// GoTree / Gallery / ClockTreeWithLink, before.
const bandHeight = 60;
rect({ w: datum(1), h: bandHeight /* ... */ });
mount({
  parentChild: combine({
    x: { kind: "distribute", spacing: 0 },
    y: { kind: "align", alignment: "middle" },
  }),
  sibling: combine({
    x: { kind: "distribute", spacing: 0 },
    y: { kind: "align", alignment: "middle" },
  }),
});
```

**New code**

```ts
// After. The same rule as ClockTree. The links are unchanged.
const LEVELS = 3;
rect({ w: datum(1), h: datum(LEVELS - d.depth) /* ... */ });
mount({
  parentChild: combine({
    x: { kind: "distribute", spacing: 0, order: "reverse" },
    y: { kind: "align", alignment: "end" },
  }),
  sibling: combine({
    x: { kind: "distribute", spacing: 0 },
    y: { kind: "align", alignment: "end" },
  }),
});
```

#### Sector tree (fixed)

![Sector tree: reference, before, after](img/gt-sector-tree.png)

_Arcs centered on 6 o'clock, the root the outer circle._

**(a)** The dsl sets `PolarAxis: x-axis`, which puts the layout's X on the radius and its Y on the angle. The port drew a sunburst instead. GoFish's polar always reads x as θ, but the swap is still easy to write: the X relations go on `y` and the Y relations on `x`. The reference has more nodes (d).

**Old code**

```ts
// GoTree / Gallery / SectorTree, before: one ring per depth.
rect({ w: datum(1), h: 8 /* ... */ }); // leaves; internal nodes have no w
mount({
  parentChild: combine({
    x: { kind: "nest", pad: 0 },
    y: { kind: "distribute", spacing: 35 },
  }),
  sibling: combine({
    x: { kind: "distribute", spacing: 0 },
    y: { kind: "align", alignment: "middle" },
  }),
});
```

**New code**

```ts
// After. PolarAxis: x-axis puts the dsl's X on r and its Y on θ, so the X
// relations go on `y` and the Y relations on `x`.
const LEVELS = 3;
rect({ w: datum(LEVELS - d.depth), h: datum(1) /* ... */ });
mount({
  parentChild: combine({
    x: { kind: "align", alignment: "middle" }, // Y Root: within
    y: { kind: "distribute", spacing: 0, order: "reverse" }, // X Root: juxtapose
  }),
  sibling: combine({
    x: { kind: "align", alignment: "middle" }, // Y Subtree: align
    y: { kind: "distribute", spacing: 0 }, // X Subtree: flatten
  }),
});
```

#### Sector tree 2 (fixed)

![Sector tree 2: reference, before, after](img/gt-sector-tree2.png)

_The root is the left half, and the leaves split the radius._

**(a)** The same axis swap as the sector tree. The levels run around the angle and the leaves along the radius. The reference's tree is three levels deep with uneven fan-out, and the port keeps a balanced tree four levels deep, so it has one more angular slot (d).

**Old code**

```ts
// GoTree / Gallery / SectorTree2, before: a sunburst with gaps.
rect({ w: datum(1), h: 42 /* ... */ }); // leaves; internal nodes have no w
mount({
  parentChild: combine({
    x: { kind: "nest", pad: 0 },
    y: { kind: "distribute", spacing: 42 },
  }),
  sibling: combine({
    x: { kind: "distribute", spacing: 0 },
    y: { kind: "align", alignment: "middle" },
  }),
  coord: Coord.clock(),
});
```

**New code**

```ts
// After. PolarAxis: x-axis, so the X relations go on `y` (r) and the Y
// relations on `x` (θ). A node of height h takes 2^(h-1) angular slots.
const slots = (d: any) => (d.height === 0 ? 1 : 2 ** (d.height - 1));
rect({ w: datum(slots(d)), h: datum(1) /* ... */ }); // leaves
rect({ w: datum(slots(d)) /* ... */ }); // internal nodes
mount({
  parentChild: combine({
    x: { kind: "distribute", spacing: 0 }, // Y Root: juxtapose
    y: { kind: "nest", pad: 0 }, // X Root: include
  }),
  sibling: combine({
    x: { kind: "align", alignment: "start" }, // Y Subtree: align
    y: { kind: "distribute", spacing: 0 }, // X Subtree: flatten
  }),
  coord: Coord.polar({ baselineAngle: Math.PI / 2 }), // counter-clockwise from 12
});
```

#### Tornado trees (still differ)

![Tornado tree: reference, before, after](img/gt-tornado-tree.png)

_Tornado tree. The root is the outer circle._

![Tornado tree 2: reference, before, after](img/gt-tornado-tree2.png)

_Tornado tree 2. The root is the dot at the center._

The axes were **(a)**. Both use `PolarAxis: x-axis`, which the port had ignored, and placed nodes by hand-set pitches with the `emX` flag. The rewrite uses the swap and has no flags or hand numbers. What is left is **(c)**. The dsl overlaps each sibling with the one before it by 46% of its length (`Margin -0.46`), which winds the spiral tighter.

> To match, a gap needs to be writable as a negative share of the children's own size. A box gap today is pixels, a percent of the room, or a non-negative `fr`.

**Old code**

```ts
// GoTree / Gallery / TornadoTree, before. TornadoTree2 was the same with
// other numbers.
rect({ w: 0.13, h: 59, emX: true /* ... */ }); // leaves
rect({ w: 0.13, emX: true /* ... */ }); // internal nodes
mount({
  parentChild: combine({
    x: { kind: "distribute", spacing: Spacing.pitch(0.55, { at: "middle" }) },
    y: { kind: "nest", pad: 44 },
  }),
  sibling: combine({
    x: { kind: "distribute", spacing: Spacing.pitch(0.42, { at: "middle" }) },
    y: { kind: "distribute", spacing: Spacing.pitch(44, { at: "middle" }) },
  }),
});
```

**New code**

```ts
// After. PolarAxis: x-axis, so the X relations go on `y` (r) and the Y
// relations on `x` (θ). No flags and no hand numbers.
rect({ w: datum(1), h: datum(1) /* ... */ }); // leaves
rect({ h: datum(1) /* ... */ }); // internal nodes
mount({
  parentChild: combine({
    x: { kind: "nest", pad: 0 }, // Y Root: include
    // X Root: juxtapose, bottom-up. TornadoTree2 (PolarCenter: left) leaves
    // out `order: "reverse"`, so its root is at the center.
    y: { kind: "distribute", spacing: 4, order: "reverse" },
  }),
  sibling: combine({
    x: { kind: "distribute", spacing: 0 }, // Y Subtree: flatten
    y: { kind: "distribute", spacing: 4 }, // X Subtree: flatten
  }),
});
```

#### Violin tree (still differs)

![Violin tree: reference, before, after](img/gt-violin-tree.png)

_The root wedge reaches from the center to the rim just after 12, and the rest spiral inward._

The order was **(a)**. The port placed nodes by pitches with `emX`, and its parents were centered over their children instead of after them. The rewrite gives each node its own slot, parent after children, counter-clockwise from 12. The steps are wider than the reference's for the same reason as the tornado trees, **(c)**, and the port's tree is smaller (d).

> To match, the same negative gap as the tornado trees.

**Old code**

```ts
// GoTree / Gallery / ViolinTree, before.
const LEAF_THETA = (2 * Math.PI) / 9;
rect({ w: LEAF_THETA, h: d.data.value * 42, emX: true /* ... */ }); // leaves
rect({ w: LEAF_THETA, emX: true /* ... */ }); // internal nodes
mount({
  parentChild: combine({
    x: { kind: "distribute", spacing: Spacing.pitch(0, { at: "middle" }) },
    y: { kind: "nest", pad: 18 },
  }),
  sibling: combine({
    x: {
      kind: "distribute",
      spacing: Spacing.pitch(LEAF_THETA, { at: "middle" }),
    },
    y: { kind: "distribute", spacing: Spacing.pitch(0, { at: "middle" }) },
  }),
  coord: Coord.clock(),
});
```

**New code**

```ts
// After. Each node takes its own angular slot, parent after children.
rect({ w: datum(1), h: datum(1) /* ... */ }); // leaves
rect({ w: datum(1) /* ... */ }); // internal nodes
mount({
  parentChild: combine({
    x: { kind: "distribute", spacing: 0, order: "reverse" }, // X Root: juxtapose
    y: { kind: "nest", pad: 0 }, // Y Root: include
  }),
  sibling: combine({
    x: { kind: "distribute", spacing: 0 }, // X Subtree: flatten
    // Y Subtree: flatten. PolarCenter: bottom puts the layout's top at the rim.
    y: { kind: "distribute", spacing: 0, order: "reverse" },
  }),
  coord: Coord.polar({ baselineAngle: Math.PI / 2 }), // counter-clockwise from 12
});
```

#### Side tree and spiral layout (still differ)

![Side tree: reference, before, after](img/gt-side-tree.png)

_Side tree._

![Spiral layout: reference, before, after](img/gt-spiral-layout.png)

_Spiral layout._

In both references the first branch starts at the start angle, so the root's chain now writes `ends: [0, 1]`. That is the only change. The rest is **(a)** and **(c)**. These stories place circles by hand-set pitches in radians, and their links bend with the circle, while the references draw straight links. A circle node gets no angular room from the tree, which is the gap GALLERY.md lists first.

> To match, point nodes need angular room by leaf count, and links need a straight route in screen space.

**Old code**

```ts
// GoTree / Gallery / SideTree and SpiralLayout, before: the root's chain
// around the turn took the default ends, half a gap at each end.
mount({
  parentChild: combine({
    x: { kind: "distribute", spacing: Spacing.pitch(0.5, { at: "middle" }) },
    // ...
  }),
});
```

**New code**

```ts
// After. GoTree puts the first branch at the start angle, so no room
// before it and a whole gap after the last.
mount({
  parentChild: combine({
    x: {
      kind: "distribute",
      spacing: Spacing.pitch(0.5, { at: "middle", ends: [0, 1] }),
    },
    // ...
  }),
});
```

#### Node-link sunburst and nested pie tree (cleaned up)

![Node-link sunburst: reference, before, after](img/gt-nl-sunburst.png)

_Sunburst. The normalized DOM is unchanged._

![Nested pie tree: reference, before, after](img/gt-nl-nested-pietree.png)

_Nested pie tree. The ring now closes and fills the canvas._

Both stories sized wedges by hand in radians, and the sunburst also set `emX`. They now give weights, which the coord fits. The sunburst draws the same picture. The nested pie tree's hand sizes added up to more than a full turn, so it had a seam at 12; now it closes. Neither is a port of one gallery picture: the gallery's NestedPieTree has many more leaves and alternates slice and dice by depth (d).

**Old code**

```ts
// GoTree / Node-Link / Sunburst and NestedPietree, before.
const leafTheta = (2 * Math.PI) / deepLeafCount;
rect({ w: d.width * leafTheta, h: bandHeight, emX: true /* ... */ });
// NestedPietree leaves, sized by hand to fit 2π with the pads and gaps
const NPT_LEAF_W = Math.PI / 2 - 0.27;
rect({ w: NPT_LEAF_W, h: 36 /* ... */ });
```

**New code**

```ts
// After. Weights, which the coord fits to the turn and the radius.
rect({ w: datum(d.width), h: bandHeight /* ... */ });
rect({ w: datum(1), h: datum(1) /* ... */ }); // NestedPietree leaves
```

#### Stories not changed in this round

The reference beside the branch, with the main difference in each caption.

![Outside-in tree](img/gt-outside-in-tree.png)

_Outside-in tree. Matches; the data differs (d)._

![Multilevel silhouette tree](img/gt-multilevel-silhouette-tree.png)

_Multilevel silhouette tree. Close. A gap runs between the root disc and the first ring, and the links bend (c)._

![Radial tree](img/gt-radial-tree.png)

_Radial tree. Close; the links bend (c)._

![Radial tree incline](img/gt-radial-tree-incline.png)

_Radial tree incline. Close; the links bend (c)._

![Radial deep](img/gt-radial-deep.png)

_Radial deep. Close; curved links are drawn straight (c)._

![Radial phylogenetic tree](img/gt-radial-phylogenetic-tree.png)

_Radial phylogenetic tree. Close._

![Rotation tree](img/gt-rotation-tree.png)

_Rotation tree. Close; the arc links are approximated (c)._

![Node-link radial nodes](img/gt-nl-radial-nodes.png)

_Node-link radial nodes. Does not match. Every level uses the same pitch, a third of a turn, so the fans wrap around (a)._

![Flower tree](img/gt-flower-tree.png)

_Flower tree. Does not match. Circles nest on one axis, which a circle cannot do (c)._

![Oak tree](img/gt-oak-tree-vis.png)

_Oak tree. Does not match. It needs the axis swap and straight step links (a, c)._

![Orthogonal grid embedding](img/gt-orthogonal-grid-embedding.png)

_Orthogonal grid embedding. Does not match; orthogonal links are drawn straight (c)._

### Coordinate-space fixes

#### 3\. Embedding, and the last `emX` and `emY` flags (today)

A mark's size along an axis can be read in two ways. It can be **embedded**, a quantity of the space, so a bar's width in a polar space is an angle and the bar is drawn as a wedge. Or it can be **ink**, pixels drawn where the mark sits, so the bar stays a straight bar of that many pixels.

The branch has one rule. A relation embeds a mark's extent on an axis only when it fixes both of the mark's edges there. Box spacing, a minimum gap in a chain, an align by span, and an align at both start and end all do. A pitch, or an align at one anchor, pins one point, and the extent stays ink. No rule reads sizes or units. In the maintainer's words, "a spread embeds its children b/c otherwise its spatial relationships aren't properly preserved. it has nothing to do with absolute sizes".

#### The model case: the rose

![Rose on main](img/rev2-rose-main.png)

_Main, with the old code. Each bar states its angle, **w: (Math.PI \* 2) / 12**._

![Rose on the branch](img/rev2-rose-branch.png)

_The branch, with no width on the bar. The normalized DOM is byte-identical to main._

![Rose with the old code on the branch](img/rev2-rose-old-code-on-branch.png)

_The old code on the branch. The spread already fixes both edges, so a stated width is now read as ink, and each bar is a thin line._

**Old code**

```ts
// Forward Syntax / Pie / Rose, on main: the bar states its angular width.
chart(nightingale, { coord: Coord.clock(), axes: true, padding: 40 /* ... */ })
  .flow(
    spread({ by: "Month", dir: "x", spacing: 0, axes: { x: false, y: true } }),
    stack({ by: "Type", dir: "y" }),
    derive((d) => d.map((d) => ({ ...d, Death: Math.sqrt(d.Death) })))
  )
  .mark(rect({ w: (Math.PI * 2) / 12, h: "Death", fill: "Type" }));
```

**New code**

```ts
// On the branch: the same, with no width on the bar.
chart(nightingale, { coord: Coord.clock(), axes: true, padding: 40 /* ... */ })
  .flow(
    spread({ by: "Month", dir: "x", spacing: 0, axes: { x: false, y: true } }),
    stack({ by: "Type", dir: "y" }),
    derive((d) => d.map((d) => ({ ...d, Death: Math.sqrt(d.Death) })))
  )
  .mark(rect({ h: "Death", fill: "Type" }));
```

When this question was written, seven stories set a flag. Each pair below is the branch with its flag, then the same story with the flag removed, rendered in a throwaway copy of the branch. Since then the GoTree rework above removed the flag from the tornado trees, the violin tree and the node-link sunburst, and the balloon chart dropped its flag too. The multilevel silhouette tree and the outside-in tree still set one.

#### (i) Widths placed by a pitch

The tornado trees and the violin tree place nodes by pitches between centers. A pitch pins one point, so without the flag every node is a sliver.

![Tornado, flag pair](img/rev2-flag-tornado-tree.png)

_Tornado tree._

![Tornado 2, flag pair](img/rev2-flag-tornado-tree2.png)

_Tornado tree 2._

![Violin, flag pair](img/rev2-flag-violin-tree.png)

_Violin tree._

Rewriting the tornado with box gaps fixes both edges. It ran, and it does embed the nodes as wedges, but the picture is not the same. The fan spreads wider. So the rewrite below is a sketch of the direction, not a replacement yet.

![Tornado rewritten with box gaps](img/rev2-tornado-box-attempt.png)

_The rewrite, run in a throwaway copy. Not identical to the branch._

**Sketch**

```ts
// Run in a throwaway copy of the branch, not proposed: no emX, and box
// gaps (pitch less the 0.13 rad node width) instead of the two pitches.
const node = (d: any) =>
  d.height === 0
    ? rect({ w: TH, h: 59, fill: byDepth()(d) /* ... */ })
    : rect({ w: TH, fill: byDepth()(d) /* ... */ });

mount({
  node,
  link: "none",
  parentChild: combine({
    x: { kind: "distribute", spacing: Spacing.box(0.42) },
    y: { kind: "nest", pad: 44 },
  }),
  sibling: combine({
    x: { kind: "distribute", spacing: Spacing.box(0.29) },
    y: { kind: "distribute", spacing: Spacing.pitch(44, { at: "middle" }) },
  }),
  coord: Coord.clock(),
});
```

#### (ii) Wedges placed by hand with literal numbers

The multilevel silhouette tree and the outside-in tree compute angles in story code and write them as literal `x` and `w`. The balloon chart's strings are literal heights in a wavy space. No relation places these marks, so nothing embeds them.

![Multilevel silhouette, flag pair](img/rev2-flag-multilevel-silhouette-tree.png)

_Multilevel silhouette tree. Without the flag the wedges and the disc become lines._

![Outside-in, flag pair](img/rev2-flag-outside-in-tree.png)

_Outside-in tree. Without the flag it is four tick lines._

![Balloon chart, flag pair](img/rev2-flag-balloon-chart.png)

_Balloon chart. Without **emY** the strings are straight._

```ts
// GoTree / Gallery / MultilevelSilhouetteTree (OutsideInTree is alike):
// angles and radii computed in story code and written as literal x, w,
// y and h. No relation places the wedge.
const wedgeMark = (
  w: Wedge,
  rInner: number,
  rOuter: number,
  strokeWidth: number
) =>
  rect({
    x: w.theta0,
    w: w.theta1 - w.theta0,
    y: rInner,
    h: rOuter - rInner,
    emX: true,
    fill: w.fill,
    stroke: w.stroke,
    strokeWidth,
  });
```

**The balloon's string**

```ts
// Low Level Syntax / Balloon Chart: each string is a rect in a wavy
// space, inside a layer placed at the data's x. No relation fixes its
// height.
layer(
  { coord: Coord.wavy(), x: 0, y: 0 },
  scatterData.map((data, i) =>
    layer({ x: data.x }, [
      rect({ x: 0, y: 0, w: 1, h: data.y, emY: true, fill: color.black }),
      Balloon({ scale: 1, x: 0, y: data.y /* ... */ }),
    ])
  )
);
```

> **Fork: a literal written in the space.** (a) A literal `x` or `w` on a mark with no relation counts as a quantity of the space, so these stories embed with no flag. (b) The story writes its literals as data with `datum(...)`, so they embed through the data scale. (c) Keep an override, which is today's flag. This one is the maintainer's call, and there is no recommendation.

```ts
// Option (b) for this group, a sketch, not run: the literal angles as
// data values, so a data width embeds by the data size, with no flag.
rect({
  x: datum(w.theta0),
  w: datum(w.theta1 - w.theta0),
  y: rInner,
  h: rOuter - rInner,
  fill: w.fill,
});
```

#### (iii) The node-link sunburst, placed by a center align

The GoTree node-link sunburst aligns each parent to its children at their middle. That pins one point, so without the flag only the leaf ring keeps its shape. Aligning at start and end instead fixes both edges. That rewrite ran, and its normalized DOM is byte-identical to the branch's render.

![Node-link sunburst, flag pair](img/rev2-flag-nodelink-sunburst.png)

_The flag kept, then removed._

![Node-link sunburst rewritten without the flag](img/rev2-nodelink-sunburst-rewrite.png)

_The flag kept, then removed with the parent aligned at both edges. Identical._

**Code today**

```ts
// GoTree / Node-Link / Sunburst, as on the branch
const sunburstNode = (d: any) =>
  rect({
    w: d.width * leafTheta,
    h: bandHeight,
    emX: true,
    fill: polarGreens[Math.min(d.depth, polarGreens.length - 1)],
    stroke: "white",
    strokeWidth: 2,
  });

tree(
  {
    node: sunburstNode,
    link: "none",
    parentChild: distribute({ dir: "y", spacing: 0, alignment: "middle" }),
    sibling: distribute({ dir: "x", spacing: 0, alignment: "middle" }),
    coord: Coord.clock(),
  },
  deepBalancedTree
);
```

**Rewrite, run**

```ts
// Run in a throwaway copy of the branch: no emX on sunburstNode, and the
// parent aligned to its children's group at both edges instead of the
// middle. The normalized DOM is byte-identical to the branch's render.
const parentChild = (children: any[]) => {
  const named = children.map((c, i) => layer([c]).name(`pc-${i}`));
  const refs = (c: any) => named.map((_, i) => c[`pc-${i}`]);
  return layer(named).relate((c: any) => [
    Constraint.distribute({ dir: "y", spacing: 0 }, refs(c)),
    Constraint.align({ x: "start" }, refs(c)),
    Constraint.align({ x: "end" }, refs(c)),
  ]);
};
```

Recommended for (i) and (iii): rewrite each to relations that fix both edges, story by story. That is now done. The tornado and violin trees were rewritten from their GoTree specs, with the axis swap and weights in place of pitches, and the node-link sunburst gives its wedges weights.

`emX` and `emY` cannot be deleted from the API yet, since the multilevel silhouette tree and the outside-in tree still use them. The `embed()` that `connect` uses inside the library stays either way.

#### Embedding from relations that fix both edges (decided)

The rule is the one in open question 3. A mark embedded on one axis only is drawn as a filled band, not a stroked line. These pairs show the change in the commit that made the rule.

![Chord, before and now](img/rev2-embed-chord.png)

_Chord arcs. The notches at the sub-arc joins are gone._

![Pixel bars apart, before and now](img/rev2-embed-pixel-bars-apart.png)

_Bars with pixel widths in a spread. Box spacing fixes both edges, so they are now wedges._

![Pixel bar alone, before and now](img/rev2-embed-pixel-bar-alone.png)

_A lone bar with a pixel width. No relation, so it stays ink. Same picture._

![GoTree sunburst, before and now](img/rev2-embed-gotree-sunburst-radial-band.png)

_GoTree sunburst with its **emY** flag, then with the flag dropped. Both are rendered with the branch's code today. Same picture._

#### Every story the branch changed, main beside branch

Sixteen stories changed from embedding alone. The expected kinds of change are an arc that now ends on the mark's edges, a stroke that is now an outline, a flag dropped with the same picture, or a root node that now shows where main drew nothing. Captions marked **Flag** show something else.

Seven stories below now show a root node that main did not draw. In each one the spec gives the root a size and a fill. In six of them the GoTree reference image also shows a root, and for the node-link sunburst no reference was checked. Main hid the root because a ring that spans the full circle collapsed to a point. On the branch a mark that spans a full turn has no seam, so no white line runs from the center to 12 o'clock.

![Nested pie tree](img/rev2-main-vs-branch-nested-pietree.png)

_Nested pie tree. Same picture._

![Clock tree with link](img/rev2-main-vs-branch-clock-tree-with-link.png)

_Clock tree with link. Same picture._

![Multilevel silhouette tree](img/rev2-main-vs-branch-multilevel-silhouette-tree.png)

_Multilevel silhouette tree. Same picture as main._

![Outside-in tree](img/rev2-main-vs-branch-outside-in-tree.png)

_Outside-in tree. Same picture._

![Violin tree](img/rev2-main-vs-branch-violin-tree.png)

_Violin tree. Same picture. Since rewritten; see the GoTree cards above._

![Balloon chart](img/rev2-main-vs-branch-balloon-chart.png)

_Balloon chart. Same picture._

![Hierarchical sector chart](img/rev2-main-vs-branch-hierarchical-sector-chart.png)

_Hierarchical sector chart. The root now shows as a red-orange disc at the center, as in the GoTree reference image._

![Icicle plot](img/rev2-main-vs-branch-icicleplot.png)

_Icicle plot in polar. The root now shows as a disc at the center. Its reference is a cartesian icicle, whose top band is the root. The rings around the root sit at uneven radii, as they do on main. Since rewritten as the cartesian icicle of its reference; see the GoTree cards above._

![Sector tree 2](img/rev2-main-vs-branch-sector-tree2.png)

_Sector tree 2. The root now shows as a dark disc at the center. The reference's root is the left half-disc; the GoTree cards above show the story rewritten to match._

![GoTree sunburst](img/rev2-main-vs-branch-gotree-sunburst.png)

_GoTree sunburst. The root now shows as a dark disc at the center, as in the GoTree reference image._

![Node-link sunburst](img/rev2-main-vs-branch-nodelink-sunburst.png)

_Node-link sunburst. The root now shows as a disc at the center. The spec declares the root the same way as the other sunbursts. No reference image was checked._

![Sector tree](img/rev2-main-vs-branch-sector-tree.png)

_Sector tree. The root now shows as an 8 px circle at the center. The GoTree reference draws the root as the outer circle, because its rings run the other way. The GoTree cards above show the story rewritten to match._

![Tyre tree](img/rev2-main-vs-branch-tyre-tree.png)

**\*Flag.** Tyre tree. The root now shows as the dark outer rim, as in the GoTree reference image. The layout did not change, and every ring has the same radii on main and on the branch. The two sides are scaled to the same height, so the rings look smaller on the branch. The picture is clipped by 15 px on the right and the bottom, and it was clipped on main too, with the same warning that it draws past the canvas. The story's four bands are sized by hand in pixels and need 224 px of radial room, and the canvas gives 187.5 px. That was a problem in the story's spec. It is fixed in the GoTree cards above.\*

![Spread under a wavy space](img/rev2-main-vs-branch-spread-end-under-coord.png)

**\*Flag.** A spread in a wavy space. The bars now bend on both axes, and their outlines follow the wave.\*

![Tornado tree](img/rev2-main-vs-branch-tornado-tree.png)

_Tornado tree. Turned by the end spacing default, open question 2. Since rewritten; see the GoTree cards above._

![Tornado tree 2](img/rev2-main-vs-branch-tornado-tree2.png)

_Tornado tree 2. Turned by the end spacing default, open question 2. Since rewritten; see the GoTree cards above._

#### `Coord.clock` is a preset of `Coord.polar` (decided)

`Coord.clock()` is `Coord.polar` with 0 at 12 o'clock and turning clockwise. It is sent over the wire as polar, and it takes only the options it does not fix. Any other start is written on `Coord.polar`.

![Pie in polar](img/rev2-pie-polar.png)

**\*Coord.polar()**. 0 at 3 o'clock, counterclockwise.\*

![Pie in clock](img/rev2-pie-clock.png)

**\*Coord.clock()**. 0 at 12 o'clock, clockwise.\*

![Pie in polar, clockwise](img/rev2-pie-polar-clockwise.png)

**\*Coord.polar({ baselineAngle: 0, direction: -1 })**. 0 at 3 o'clock, clockwise.\*

```ts
// Proposals / Review Examples / PiePolar, PieClock, PiePolarClockwise
const pie = (coord: any) =>
  chart(slices, { coord, w: 200, h: 200, color: palette })
    .flow(spread({ by: "name", dir: "x", spacing: 0.06 }))
    .mark(rect({ w: "value", fill: "name" }));

pie(Coord.polar()); // 0 at 3 o'clock, counter-clockwise
pie(Coord.clock()); // 0 at 12 o'clock, clockwise
pie(Coord.polar({ baselineAngle: 0, direction: -1 })); // 3 o'clock, clockwise
```

```text
Coord.clock({ baselineAngle: 0 })

[gofish] Coord.clock({ baselineAngle }): Coord.clock is Coord.polar with
baselineAngle 1.5707963267948966 and direction -1, and takes only the
options it does not fix. For another baselineAngle, write the kind:
Coord.polar({ baselineAngle: 0, direction: -1 }).

On the wire, Coord.clock() is
{"type":"polar","baselineAngle":1.5707963267948966,"direction":-1}
```

#### Refs across a coordinate space, and a polygon over marks (decided)

A mark outside a polar layer can refer to marks inside it, and it reads them where the space draws them. A `polygon` or `line` over a selection runs through those points.

![Outside, open](img/rev2-radar-outside-open.png)

_A line outside the space, through the points inside it._

![Inside the space](img/rev2-radar-inside-coord.png)

_The line inside the space, so it bends with the angle._

```ts
// Proposals / Radar Outline / OutsideOpen: a line outside the space,
// through the points where the space draws them
layer({ w: 320, h: 320 }, [
  layer({ coord: Coord.clock() }, [
    chart(rows)
      .flow(scatter({ by: "metric", x: "metric", y: "value" }))
      .mark(circle({ r: 4, fill: INK }).name("pts")),
  ]),
  chart(selectAll("pts")).mark(
    line({ stroke: RED, strokeWidth: 2, curve: Curve.linear() })
  ),
]);
```

**Inside the space**

```ts
// Proposals / Radar Outline / InsideCoord: the line inside the space
chart(rows, { coord: Coord.clock(), w: 320, h: 320 })
  .flow(scatter({ by: "metric", x: "metric", y: "value" }))
  .mark(circle({ r: 4, fill: INK }))
  .layer(line({ stroke: INK, strokeWidth: 2 }));
```
