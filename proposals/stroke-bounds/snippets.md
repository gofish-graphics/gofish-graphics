# Code blocks for the stroke bounds page

Each block is named by the comment above it. `page.html` places a block with
`{{code:name}}`, and `build.py` formats it. The GoFish blocks are the stories in
`packages/gofish-graphics/stories/_proposals/StrokeBounds.stories.tsx`.

<!-- id: ink -->

```js
// Shared by the renders below. The stroke is 10 px and half
// transparent, so the geometry is where the darker inner half
// meets the lighter outer half.
const ink = {
  fill: "#cfe0f1",
  stroke: "rgba(31, 60, 110, 0.55)",
  strokeWidth: 10,
};
const outline = { padding: 6, fill: "none", stroke: "#e15759" };
```

<!-- id: enclose -->

```js
spread({ dir: "x", spacing: 36, alignment: "middle" }, [
  enclose({ shape: Shape.box(), ...outline }, [rect({ w: 50, h: 50, ...ink })]),
  enclose({ shape: Shape.blob(), ...outline }, [
    rect({ w: 50, h: 50, ...ink }),
  ]),
  enclose({ shape: Shape.box(), ...outline }, [circle({ r: 25, ...ink })]),
  enclose({ shape: Shape.spine(), ...outline }, [circle({ r: 25, ...ink })]),
]).render(container, { w: 420, h: 110 });
```

<!-- id: touching -->

```js
spread({ dir: "x", spacing: 48, alignment: "middle" }, [
  pack({ spacing: 0 }, [
    circle({ r: 30, ...ink }),
    circle({ r: 22, ...ink }),
    circle({ r: 16, ...ink }),
  ]),
  spread({ dir: "x", spacing: 0, alignment: "middle" }, [
    circle({ r: 22, ...ink }),
    circle({ r: 22, ...ink }),
    circle({ r: 22, ...ink }),
  ]),
]).render(container, { w: 420, h: 130 });
```

<!-- id: baseline -->

```js
spread({ dir: "x", spacing: 16, alignment: "end" }, [
  rect({ w: 40, h: 80, fill: "#cfe0f1" }),
  rect({ w: 40, h: 80, ...ink }),
  rect({ w: 40, h: 80, fill: "#cfe0f1" }),
]).render(container, { w: 200, h: 120 });
```

<!-- id: fills -->

```js
// Issue #1428. Three stroked rects that fill a spread.
spread(
  { dir: "x", spacing: 12 },
  [1, 2, 3].map(() => rect({ h: 40, ...ink }))
).render(container, { w: 360, h: 70 });
```

<!-- id: svg -->

```js
// A rect with width 40 and stroke-width 4.
const r = svg.querySelector("rect");
// { width: 40 }, the fill area only
r.getBBox();
// { width: 44 }, SVG 2 only
r.getBBox({ stroke: true });
```

<!-- id: swiftui -->

```swift
// Half the stroke is outside the frame.
Circle().stroke(.blue, lineWidth: 10)
// The whole stroke is inside the frame.
Circle().strokeBorder(.blue, lineWidth: 10)
```

<!-- id: css -->

```css
/* 40 px of room, the border inside it */
.a {
  box-sizing: border-box;
  width: 40px;
  border: 4px solid;
}
/* 40 px of room, the outline takes none */
.b {
  width: 40px;
  outline: 4px solid;
}
```

<!-- id: tikz -->

```text
\node[draw, line width=4pt] (a) {A};
% outer sep is half the line width by default,
% so a.east is on the outer edge of the border,
% and an edge drawn to (a) stops there.
```

<!-- id: approach-d -->

```js
// Approach D. A new option on every closed mark.
chart(sales)
  .flow(spread({ by: "region", dir: "x" }))
  .mark(
    rect({ h: "value", stroke: "black", strokeWidth: 3, strokeAlign: "inside" })
  );
```

<!-- id: approach-d-py -->

```python
# Approach D in Python.
chart(sales).flow(spread(by="region", dir="x")).mark(
    rect(h="value", stroke="black", stroke_width=3, stroke_align="inside")
)
```

<!-- id: histogram -->

```js
// Case 1a, today. A histogram: partition places the bins
// on a continuous rating scale.
chart(ratings, { axes: true })
  .flow(partition({ by: field("rating").bin(Binning.step(1)), dir: "x" }))
  .mark(rect({ h: field("rating").count(), ...ink }))
  .render(container, { w: 240, h: 140 });
```

<!-- id: grouped -->

```js
// Case 1b, today. Grouped bars, the series spread with
// spacing 0 inside each group.
chart(sales)
  .flow(
    spread({ by: "g", dir: "x", spacing: 24 }),
    spread({ by: "s", dir: "x", spacing: 0 })
  )
  .mark(rect({ w: 30, h: "v", ...ink }))
  .render(container, { w: 220, h: 170 });
```

<!-- id: grouped-standin -->

```js
// Case 1b, stand-in: the spacing of 0 is kept between
// stroke edges.
chart(sales)
  .flow(
    spread({ by: "g", dir: "x", spacing: 24 }),
    spread({ by: "s", dir: "x", spacing: 10 })
  )
  .mark(rect({ w: 30, h: "v", ...ink }))
  .render(container, { w: 220, h: 170 });
```

<!-- id: toggle -->

```js
// Proposed, not built. The highlighted bar of case 4 with
// its neighbors kept still: 16 px between geometries.
spread(
  { dir: "x", spacing: Spacing.box(16, { stroke: false }), alignment: "end" },
  [
    rect({ w: 40, h: 80, fill: "#cfe0f1" }),
    rect({ w: 40, h: 80, ...ink }),
    rect({ w: 40, h: 80, fill: "#cfe0f1" }),
  ]
);
// The default, 16 px between stroke edges. All three
// are the same.
spread({ dir: "x", spacing: 16 }, bars);
spread({ dir: "x", spacing: Spacing.box(16) }, bars);
spread({ dir: "x", spacing: Spacing.box(16, { stroke: true }) }, bars);
```

<!-- id: toggle-py -->

```python
# Proposed, not built.
spread(bars, dir="x", spacing=Spacing.box(16, stroke=False), alignment="end")
```

<!-- id: stack -->

```js
// Case 2, today. A stack of stroked bars.
chart(
  [
    { k: "a", v: 30 },
    { k: "b", v: 40 },
    { k: "c", v: 20 },
  ],
  { axes: true }
)
  .flow(stack({ by: "k", dir: "y" }))
  .mark(rect({ w: 40, h: "v", ...ink }))
  .render(container, { w: 120, h: 180 });
```

<!-- id: touching-standin -->

```js
// Case 3, stand-in: the spread's circles touch at their
// stroke edges,
// as the packed circles do on this branch.
spread({ dir: "x", spacing: 48, alignment: "middle" }, [
  pack({ spacing: 0 }, [
    circle({ r: 30, ...ink }),
    circle({ r: 22, ...ink }),
    circle({ r: 16, ...ink }),
  ]),
  spread({ dir: "x", spacing: 10, alignment: "middle" }, [
    circle({ r: 22, ...ink }),
    circle({ r: 22, ...ink }),
    circle({ r: 22, ...ink }),
  ]),
]).render(container, { w: 420, h: 130 });
```

<!-- id: highlight-standin -->

```js
// Case 4, stand-in: the spacing of 16 is kept
// between stroke edges, so the highlighted bar takes 10 px
// more room.
spread({ dir: "x", spacing: 21, alignment: "end" }, [
  rect({ w: 40, h: 80, fill: "#cfe0f1" }),
  rect({ w: 40, h: 80, ...ink }),
  rect({ w: 40, h: 80, fill: "#cfe0f1" }),
]).render(container, { w: 200, h: 120 });
```

<!-- id: enclose-standin -->

```js
// Case 5, stand-in: every outline is 6 px from the
// stroke edge.
// 11 = 6 + half the 10 px stroke.
spread({ dir: "x", spacing: 36, alignment: "middle" }, [
  enclose({ shape: Shape.box(), ...outline, padding: 11 }, [
    rect({ w: 50, h: 50, ...ink }),
  ]),
  enclose({ shape: Shape.blob(), ...outline, padding: 11 }, [
    rect({ w: 50, h: 50, ...ink }),
  ]),
  enclose({ shape: Shape.box(), ...outline, padding: 11 }, [
    circle({ r: 25, ...ink }),
  ]),
  enclose({ shape: Shape.spine(), ...outline }, [circle({ r: 25, ...ink })]),
]).render(container, { w: 440, h: 120 });
```

<!-- id: scatter -->

```js
// Case 6, today. Stroked dots at positions on a scale.
chart(
  [
    { id: "a", x: 10, y: 10 },
    { id: "b", x: 20, y: 30 },
    { id: "c", x: 30, y: 20 },
  ],
  { axes: true }
)
  .flow(scatter({ by: "id", x: "x", y: "y" }))
  .mark(circle({ r: 14, ...ink }))
  .render(container, { w: 260, h: 180 });
```

<!-- id: fills-standin -->

```js
// Case 7, stand-in for the rule: each stroke edge fills
// its room, and the 12 px are between stroke edges.
spread(
  { dir: "x", spacing: 22 },
  [1, 2, 3].map(() => rect({ w: 102, h: 40, ...ink }))
).render(container, { w: 360, h: 70 });
```

<!-- id: tile-today -->

```js
// Case 8, today. A treemap with spacing 8.
chart([
  { k: "a", v: 6 },
  { k: "b", v: 3 },
  { k: "c", v: 2 },
  { k: "d", v: 1 },
])
  .flow(
    tile({
      by: "k",
      size: "v",
      tiling: Tiling.squarify(),
      spacing: 8,
      round: false,
    })
  )
  .mark(rect({ ...ink }))
  .render(container, { w: 240, h: 150 });
```

<!-- id: tile-standin -->

```js
// Case 8, stand-in for a gap between stroke edges: the same
// treemap with spacing 18, so 8 px are between stroke edges.
tile({
  by: "k",
  size: "v",
  tiling: Tiling.squarify(),
  spacing: 18,
  round: false,
});
```

<!-- id: stroke-only -->

```js
// Case 9: marks that are only a stroke, 2, 8 and 16 px wide.
const only = (strokeWidth) => ({
  fill: "none",
  stroke: "rgba(31, 60, 110, 0.55)",
  strokeWidth,
});
const widths = [2, 8, 16];
spread({ dir: "x", spacing: 40, alignment: "end" }, [
  spread(
    { dir: "x", spacing: 10, alignment: "end" },
    widths.map((s) => rect({ w: 40, h: 60, ...only(s) }))
  ),
  stack(
    { dir: "y" },
    widths.map((s) => rect({ w: 40, h: v(30), ...only(s) }))
  ),
]);
```

<!-- id: fork-shared -->

```js
const heights = [5, 8, 3, 6];

// B, today: a painted stroke, drawn in pixels after the transform.
const painted = (w, spacing, strokeWidth) =>
  spread(
    { dir: "x", spacing, alignment: "start" },
    heights.map((h) => rect({ w, h: v(h), ...ink, strokeWidth }))
  );

// Stand-in for A: the border is geometry. A back row of bars of the stroke
// color, `side` wider on each side and `top` taller, with the spacing
// between them, and a front row of fills inset by `side` (empty rects of
// height 0) at the same spacing. Every edge is a length of underlying space.
const embedded = (w, spacing, side, top) => {
  const gap = (g) => rect({ w: g, h: v(0), fill: "none" });
  return layer([
    spread(
      { dir: "x", spacing, alignment: "start" },
      heights.map((h) =>
        rect({ w: w + 2 * side, h: v(h + top), fill: ink.stroke })
      )
    ),
    spread(
      { dir: "x", spacing, alignment: "start" },
      heights.map((h) =>
        spread({ dir: "x", spacing: 0, alignment: "start" }, [
          gap(side),
          rect({ w, h: v(h), fill: ink.fill }),
          gap(side),
        ])
      )
    ),
  ]);
};
```

<!-- id: fork-polar -->

```js
const polar = (node) => layer({ coord: Coord.clock(), w: 180, h: 180 }, [node]);

// Width 1.2 and spacing 0.2 are lengths of underlying space (radians here).
polar(painted(1.2, 0.2, 10)); // B, today: a centered 10 px pen
polar(embedded(1.2, 0.2, 0.06, 0.4)); // A, stand-in: a border of 0.06 a side
inside(polar(painted(1.2, 0.2, 10))); // C, stand-in: a 10 px pen inside
```

<!-- id: fork-thin -->

```js
polar(painted(1.2, 0.2, 1)); // B
polar(embedded(1.2, 0.2, 0.012, 0.06)); // A, stand-in
inside(polar(painted(1.2, 0.2, 1))); // C, stand-in
```

<!-- id: inside -->

```js
// Stand-in for C. GoFish draws centered strokes, so after the render this
// doubles each closed shape's stroke width and clips the shape to its own
// outline (Figma draws inside strokes the same way). Open paths keep their
// centered stroke.
const inside = (render) => (container) => {
  render(container);
  for (const el of container.querySelectorAll("rect, circle, ellipse, path")) {
    const width = Number(el.getAttribute("stroke-width") ?? 0);
    if (!(width > 0) || isOpenPath(el)) continue;
    el.setAttribute("stroke-width", width * 2);
    el.setAttribute("clip-path", `url(#${clipPathOf(el)})`);
  }
};
```

<!-- id: inside-straight -->

```js
// Grouped bars (inner spacing 0) and the highlighted bar, today and under C.
grouped(0);
inside(grouped(0));
highlight;
inside(highlight);
```

<!-- id: abut -->

```js
// A stack, a histogram and a pie, each today and then under C, with the
// thick stroke and with the white 1 px separator the stories use.
const white = { fill: "#4c78a8", stroke: "white", strokeWidth: 1 };
const stackOf = (paint) =>
  chart(parts)
    .flow(stack({ by: "k", dir: "y" }))
    .mark(rect({ w: 40, h: "v", ...paint }));
const histogramOf = (paint) =>
  chart(ratings)
    .flow(partition({ by: field("rating").bin(Binning.step(1)), dir: "x" }))
    .mark(rect({ h: field("rating").count(), ...paint }));
const pieOf = (paint) =>
  chart(parts, { coord: Coord.clock() })
    .flow(stack({ by: "k", dir: "x" }))
    .mark(rect({ w: "v", ...paint }));
// Rendered as stackOf(ink), inside(stackOf(ink)), and so on, then the same
// with white.
```

<!-- id: dots -->

```js
// Dots of r 3 with a 2 px stroke, today and under C.
chart(dots)
  .flow(scatter({ by: "id", x: "x", y: "y" }))
  .mark(circle({ r: 3, fill: "#4c78a8", stroke: "#1f3c6e", strokeWidth: 2 }));
```
