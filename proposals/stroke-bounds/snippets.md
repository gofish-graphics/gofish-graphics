# Code blocks for the stroke bounds page

Each block is named by the comment above it. `page.html` places a block with
`{{code:name}}`, and `build.py` formats it. The GoFish blocks are the stories in
`packages/gofish-graphics/stories/_proposals/StrokeBounds.stories.tsx`.

<!-- id: ink -->

```js
// Shared by the renders below. The stroke is 10 px and half
// transparent, so the path is where the darker inner half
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
