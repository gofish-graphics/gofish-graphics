# Code blocks for the GoTree and polar coordinates page

Each block is named by the comment above it. `page.html` places a block with `{{code:name}}`, and `build.py` builds `index.html` and `proposal.md` from the two. Blocks are formatted with prettier (JS and TS) and black (Python).

<!-- id: r2-rose-old -->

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

<!-- id: r2-rose-new -->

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

<!-- id: r2-tornado-box -->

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

<!-- id: r2-wedge -->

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

<!-- id: r2-balloon -->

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

<!-- id: r2-wedge-datum -->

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

<!-- id: r2-nodelink-sunburst -->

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

<!-- id: r2-nodelink-rewrite -->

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

<!-- id: r2-pies -->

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

<!-- id: r2-clock-error -->

```text
Coord.clock({ baselineAngle: 0 })

[gofish] Coord.clock({ baselineAngle }): Coord.clock is Coord.polar with
baselineAngle 1.5707963267948966 and direction -1, and takes only the
options it does not fix. For another baselineAngle, write the kind:
Coord.polar({ baselineAngle: 0, direction: -1 }).

On the wire, Coord.clock() is
{"type":"polar","baselineAngle":1.5707963267948966,"direction":-1}
```

<!-- id: r2-radar-outside-open -->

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

<!-- id: r2-radar-inside -->

```ts
// Proposals / Radar Outline / InsideCoord: the line inside the space
chart(rows, { coord: Coord.clock(), w: 320, h: 320 })
  .flow(scatter({ by: "metric", x: "metric", y: "value" }))
  .mark(circle({ r: 4, fill: INK }))
  .layer(line({ stroke: INK, strokeWidth: 2 }));
```

<!-- id: gt-sunburst-old -->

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

<!-- id: gt-sunburst-new -->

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

<!-- id: gt-hsc-old -->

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

<!-- id: gt-hsc-new -->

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

<!-- id: gt-tyre-old -->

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

<!-- id: gt-tyre-new -->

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

<!-- id: gt-clock-old -->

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

<!-- id: gt-clock-new -->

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

<!-- id: gt-ctwl-old -->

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

<!-- id: gt-ctwl-new -->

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

<!-- id: gt-sector-old -->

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

<!-- id: gt-sector-new -->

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

<!-- id: gt-sector2-old -->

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

<!-- id: gt-sector2-new -->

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

<!-- id: gt-tornado-old -->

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

<!-- id: gt-tornado-new -->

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

<!-- id: gt-violin-old -->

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

<!-- id: gt-violin-new -->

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

<!-- id: gt-ends-old -->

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

<!-- id: gt-ends-new -->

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

<!-- id: gt-nl-old -->

```ts
// GoTree / Node-Link / Sunburst and NestedPietree, before.
const leafTheta = (2 * Math.PI) / deepLeafCount;
rect({ w: d.width * leafTheta, h: bandHeight, emX: true /* ... */ });
// NestedPietree leaves, sized by hand to fit 2π with the pads and gaps
const NPT_LEAF_W = Math.PI / 2 - 0.27;
rect({ w: NPT_LEAF_W, h: 36 /* ... */ });
```

<!-- id: gt-nl-new -->

```ts
// After. Weights, which the coord fits to the turn and the radius.
rect({ w: datum(d.width), h: bandHeight /* ... */ });
rect({ w: datum(1), h: datum(1) /* ... */ }); // NestedPietree leaves
```

<!-- id: gt2-icicle-old -->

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

<!-- id: gt2-icicle-new -->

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

<!-- id: gt2-icicle-bug -->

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

<!-- id: gt2-npt-old -->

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

<!-- id: gt2-npt-new -->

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

<!-- id: gt2-deep-old -->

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

<!-- id: gt2-deep-new -->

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

<!-- layout protocol prototype: begin -->
