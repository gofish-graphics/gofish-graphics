# Does a shape's stroke count in its size?

This page split one question out of the review of PR \#1426 (four engine fixes ported from the custom layouts prototype). The design is now decided, and nothing here is built yet. It will be built in its own pull request after \#1426 merges. The renders are from the `withbounds-prototype` branch, and the ones marked stand-in draw the decided design with today's engine.

## What is decided <span class="decided">decided 2026-12-07</span>

- **Two names.** A mark's _geometry_ is the shape the author describes, and it sizes, places and aligns the mark. Its _stroked shape_ is the geometry with its stroke, which is what is painted.
- **A closed shape's pen draws inside its edge**, at a constant width in pixels, under every coordinate space. So the stroked shape is the geometry. Nothing closed draws past its box, every gap is between stroke edges, and layout has no rule for strokes at all. This holds for a rect, a circle, an ellipse, a polygon, a petal, an area, a wedge under a coordinate transform, and a closed ring with no fill.
- **An open path's pen stays centered.** A line, a `connect`, an arrow and an open curve have no inside. This is the one special case, and it comes from the domain, not from GoFish: Figma says "Most shapes are set to inside by default, except for lines which are set to center", and Sketch says "For open paths, you can only use Center".
- **No `strokeAlign` option and no `Spacing` toggle, for now.** With the pen inside, the geometry and the stroke edge are one edge, so a spacing has nothing to choose between.
- **A shared border is made by halving the width.** Two abutting marks each draw their pen inside, so the seam is two pens wide, and `strokeWidth: 0.5` gives back today's 1 px seam. A separator in the background color is better written as a spacing or an inset (\#1406) than as a stroke.

## What Josh wrote

To "Where should the pen draw on a closed shape by default?" he chose Inside. <span class="decided">decided 2026-12-07</span>

> I actually really like the inside version, and it's cool that it addresses the limitations of the other two approaches plus has great precedent\! Bingo. Also addresses the weird visual overlapping

To whether abutting marks need a way to share one border, he chose "Wait for a real example that halving cannot handle". <span class="decided">decided 2026-12-07</span>

> I'm fine with halving the width for now b/c I think the cases where this would come up are better handled by spacing or inset than a stroke that happens to match the background color

Earlier, he agreed that on straight axes a size or a position reads the geometry and a gap is between stroke edges, that layout and embedding happen in underlying space, before the coordinate transform, and to the names geometry and the stroked shape. His earlier notes are in [How we got here](#history).

## Terms

- Geometry  
  A mark's geometry is the shape the author describes, e.g., a rect that is 40 by 80, a circle of radius 25, or a line's center line. A line's geometry has no width. Its edge is where a fill ends. The box, the enclosing circle and the outline that a node reports to other operations (`GoFishNode.geometry()`) are all read from it. Round 1 called its edge the path, and round 2 called its box the fill box.
- Stroke  
  The stroke is the line drawn along the geometry's edge. In SVG and in GoFish today it is centered on that edge, so half its width is outside and half is inside.
- Stroked shape and stroke edge  
  The stroked shape is the geometry widened by half the stroke on each side, which is everything the mark draws. Its edge is the stroke edge. A rect whose geometry is 40 px wide with a 4 px centered stroke has a stroked shape 44 px wide. Round 1 called it the ink.
- Overhang  
  The overhang is how far the stroke edge reaches past the geometry's edge, which is half the stroke width for a centered stroke.
- Underlying space  
  Underlying space is the space between the data and the pixels, where GoFish does its layout and decides embedding, before the coordinate transform. A width of 1.2 and a spacing of 0.2 are lengths of underlying space under any coordinate space. Under the identity transform one unit of it is one pixel, and under `Coord.clock()` one unit along the angle is one radian.
- Embedded  
  An axis of a mark is embedded when its extent is a length of underlying space, so it takes room there and bends with the coordinate transform: a bar in polar becomes a wedge. An axis that is not embedded is drawn at a point, at its size in pixels, as a scatter dot is. The engine derives it from relations that must still hold after the transform (`resolveEmbedding` in `_node.ts`). Users do not set it.

## The decided design, drawn

The renders use today's engine, so the decided design is drawn by a stand-in: each closed shape's stroke is doubled and clipped to the shape's own outline, which is how Figma draws an inside stroke. In the three-way polar render, B is today's centered pen and A is the embedded border of round 4, also a stand-in. Inside is C.

### In polar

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
        rect({
          w: w + 2 * side,
          h: v(h + top),
          fill: ink.stroke,
        })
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

```js
const polar = (node) => layer({ coord: Coord.clock(), w: 180, h: 180 }, [node]);

// Width 1.2 and spacing 0.2 are lengths of underlying space (radians here).
polar(painted(1.2, 0.2, 10)); // B, today: a centered 10 px pen
polar(embedded(1.2, 0.2, 0.06, 0.4)); // A, stand-in: a border of 0.06 a side
inside(polar(painted(1.2, 0.2, 10))); // C, stand-in: a 10 px pen inside
```

![Three polar spreads of wedges: B with centered strokes overlapping near the center, A with wedge-shaped borders, C with a constant pen inside each wedge](img/sb-polar-three.png)

_Left, B: the centered pen covers the gap near the center. Middle, A (stand-in): the border is a wedge, thin at the center. Right, C (stand-in): a constant 10 px pen inside each wedge, the 0.2 gap between stroke edges, and the smallest wedge almost all stroke._

```js
polar(painted(1.2, 0.2, 1)); // B
polar(embedded(1.2, 0.2, 0.012, 0.06)); // A, stand-in
inside(polar(painted(1.2, 0.2, 1))); // C, stand-in
```

![The same three at 1 px: B and C both show an even hairline, A's border fades toward the center](img/sb-polar-three-thin.png)

_At 1 px, B and C both draw an even hairline, and A's fades toward the center._

### Straight axes and abutting marks

```js
// Grouped bars (inner spacing 0) and the highlighted bar, today and under C.
grouped(0);
inside(grouped(0));
highlight;
inside(highlight);
```

![Grouped bars and the highlighted bar, today and under C](img/sb-inside-straight.png)

_Grouped bars today, then under C: each bar's top is exactly its value, and where the bars touch the border is two pens wide. The highlighted bar today, then under C: nothing moves and nothing draws past the bar._

```js
// A stack, a histogram and a pie, each today and then under C, with the
// thick stroke and with the white 1 px separator the stories use.
const white = {
  fill: "#4c78a8",
  stroke: "white",
  strokeWidth: 1,
};
const stackOf = (paint) =>
  chart(parts)
    .flow(stack({ by: "k", dir: "y" }))
    .mark(rect({ w: 40, h: "v", ...paint }));
const histogramOf = (paint) =>
  chart(ratings)
    .flow(
      partition({
        by: field("rating").bin(Binning.step(1)),
        dir: "x",
      })
    )
    .mark(rect({ h: field("rating").count(), ...paint }));
const pieOf = (paint) =>
  chart(parts, { coord: Coord.clock() })
    .flow(stack({ by: "k", dir: "x" }))
    .mark(rect({ w: "v", ...paint }));
// Rendered as stackOf(ink), inside(stackOf(ink)), and so on, then the same
// with white.
```

![Stack, histogram and pie with a 10 px stroke, each today and under C](img/sb-abut-thick.png)

_Thick stroke, each pair today then C. Under C the seams are 20 px, two pens, and the narrow bins are mostly stroke, but the stack ends exactly at 90._

![Stack, histogram and pie with a 1 px white separator, each today and under C](img/sb-abut-white.png)

_The white 1 px separator, each pair today then C. Under C the seams are 2 px and the outer edge loses half a pixel. It is visible side by side, and `strokeWidth: 0.5` gives back today's seam._

A scan of the stories and docs found 12 stroked marks on abutting layouts (stack, partition, tile, or spacing 0) in 11 files. Five are white separators of 1 or 2 px (the mosaic stories and the `spread` and `tile` docs), four are colored hairlines of 1 px (a treemap, a circle treemap, a 2D histogram, the Titanic dots), and three are thick, 3 px of dark gray (`Cut/RectFlushStack` and two in the planets story). No pie has a stroke.

### Thin marks

```js
// Dots of r 3 with a 2 px stroke, today and under C.
chart(dots)
  .flow(scatter({ by: "id", x: "x", y: "y" }))
  .mark(
    circle({
      r: 3,
      fill: "#4c78a8",
      stroke: "#1f3c6e",
      strokeWidth: 2,
    })
  );
```

![Dots of radius 3 with a 2 px stroke, today and under C, the C dots visibly smaller](img/sb-dots.png)

_Today the dot reaches radius 4 with a fill of radius 2. Under C it reaches radius 3, exactly `r`, with a fill of radius 1, so its visible area drops by 44%._

A mark thinner than two pens is all stroke under C, e.g., a bar 1 px tall with a 1 px stroke, which today shows as 2 px. For area reading C is the more honest one, since a dot's visible disc is exactly its `r`, but a small dot with a thick stroke loses its fill.

## Where other systems put the pen

Each cell is fetched (with its source) or marked from memory. Sites that refused an automated fetch are marked so.

| System                                              | Alignments                                                                                   | Default for a closed shape                                                                                                                                                                 | Stroke takes room in layout?                                                                                | Source                                                                                                                                                                                                     |
| --------------------------------------------------- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Figma                                               | inside, center, outside                                                                      | inside: "Most shapes are set to inside by default, except for lines which are set to center"                                                                                               | only with `strokesIncludedInLayout`: "When true, auto-layout frames behave like css box-sizing: border-box" | fetched, help.figma.com 360049283914 and the plugin docs (`strokeAlign`, `strokesIncludedInLayout`)                                                                                                        |
| Sketch                                              | inside, center, outside                                                                      | not stated; "For open paths, you can only use Center"                                                                                                                                      | from memory, no                                                                                             | fetched, sketch.com/docs/designing/styling/borders                                                                                                                                                         |
| Illustrator                                         | center, inside, outside (closed paths only)                                                  | center                                                                                                                                                                                     | no                                                                                                          | from memory (helpx.adobe.com refused)                                                                                                                                                                      |
| Adobe XD                                            | inside, center, outside                                                                      | inside                                                                                                                                                                                     | no                                                                                                          | from memory                                                                                                                                                                                                |
| Affinity Designer                                   | center, inside, outside                                                                      | center                                                                                                                                                                                     | no                                                                                                          | from memory (affinity.help refused)                                                                                                                                                                        |
| Inkscape                                            | center only                                                                                  | center                                                                                                                                                                                     | no                                                                                                          | from memory (manual page not found)                                                                                                                                                                        |
| SVG 2                                               | center only                                                                                  | center: stroke edges "at a distance of stroke-width / 2 to the left and to the right"; "SVG 2 shall include a way to specify stroke position"                                              | no layout                                                                                                   | fetched, w3.org/TR/SVG2/painting.html                                                                                                                                                                      |
| SVG Strokes, CSS Fill and Stroke 3 (drafts)         | `stroke-alignment: center \| inner \| outer`; `stroke-align: center \| inset \| outset`      | center (initial value of both)                                                                                                                                                             | no layout                                                                                                   | fetched: svgwg.org/specs/strokes, an Editor's Draft of 14 September 2025, "an early draft"; w3.org/TR/fill-stroke-3, a First Public Working Draft of 13 April 2017. No browser ships either (from memory). |
| CSS `border`, `outline`                             | border inside the border box; outline outside it                                             | border outside the width by default (`content-box`: a 350 px box with a 10 px border "renders a box that is 370px wide"); with `border-box` "padding and border will be inside of the box" | border yes; outline no: "outlines don't take up space, so they don't affect the layout"                     | fetched, MDN box-sizing and outline                                                                                                                                                                        |
| Canvas 2D                                           | center only                                                                                  | "the area that's drawn extends to half the line width on either side of the path"                                                                                                          | no layout                                                                                                   | fetched, MDN canvas tutorial                                                                                                                                                                               |
| Flutter                                             | `BorderSide.strokeAlign`, a number: inside -1, center 0, outside 1, "Values are not bounded" | inside (`strokeAlignInside`)                                                                                                                                                               | yes, a border is part of the box                                                                            | fetched, api.flutter.dev BorderSide.strokeAlign                                                                                                                                                            |
| Qt `QPainter`                                       | center only                                                                                  | center: "A stroked ellipse has a size of rectangle.size() plus the pen width"                                                                                                              | no layout                                                                                                   | fetched, doc.qt.io/qt-6/qpainter.html                                                                                                                                                                      |
| SwiftUI                                             | `stroke` (center), `strokeBorder` (inside)                                                   | whichever is called                                                                                                                                                                        | no, a shape fills its frame either way                                                                      | from memory (developer.apple.com did not render)                                                                                                                                                           |
| Jetpack Compose, Android                            | `Modifier.border`: "add border ... and clip it"; `Paint.Style.STROKE`, placement not stated  | border inside, canvas strokes centered (from memory)                                                                                                                                       | no                                                                                                          | fetched, developer.android.com, partly                                                                                                                                                                     |
| tldraw, Excalidraw, TikZ                            | center only                                                                                  | center                                                                                                                                                                                     | no; TikZ anchors sit on the outside of the line                                                             | round 1, from their sources and manual                                                                                                                                                                     |
| D3, Vega-Lite, Observable Plot, ggplot2, matplotlib | center only, from the SVG, Canvas or Cairo stroke underneath                                 | center                                                                                                                                                                                     | no                                                                                                          | from memory; the ggplot2 `geom_bar` page gives `linejoin = "mitre"` and nothing on placement                                                                                                               |

Of the first eight systems, four are fetched (Figma, Sketch, SVG, CSS) and four are from memory because their sites refused the fetch (Illustrator, XD, Affinity, Inkscape). Figma's default is inside, as expected; the SwiftUI split (`stroke` centered, `strokeBorder` inside) is from memory only.

The pattern: systems that lay out boxes default to inside, so that a border never draws past its box (Figma's shapes, Flutter, CSS with `border-box`, SwiftUI's `strokeBorder`, Compose's `border`). Systems that draw paths center the pen on the path (SVG, Canvas, Qt, Illustrator, Inkscape, TikZ, every chart library), and every system centers it on an open path. GoFish draws with SVG paths but lays out boxes, so it sits between the two, and its layout argues for inside.

## Across browsers <span class="new">new</span>

Josh asked this.

> can you ensure that this approach to strokes works across browsers? I seem to remember that at least chrome and firefox put strokes in different places

And then added this.

> oh maybe I was thinking about bbox measurements differing between browsers in terms of whether or not they incorporate the stroke, but that might not be so relevant to us. it was either that or whether the stroke was centered or on the inside/outside by default

### What he may be remembering

- **Bounding boxes, measured below.** Firefox's `getBoundingClientRect()` includes the stroke, and Chromium's and WebKit's do not. The spec does not say which box it is: w3c/svgwg\#339, "SVGElement.getBoundingClientRect(): which bounding box?", is still open, and Mozilla closed reports against its behavior as invalid (bugs 654145 and 1065023).
- **Not where the pen sits.** Every browser centers an SVG stroke, because SVG 2 leaves no choice: the stroke's edges are "at a distance of stroke-width / 2 to the left and to the right" of the path. The alignment property is only in drafts that no browser ships (from memory; see the precedent table). The test below measures it: today's pen lands half outside to within 0.03 px in all three. Inside and outside by default is CSS `border` against `outline`, and design tools such as Figma, not browsers.
- **Pixel snapping.** `shape-rendering: crispEdges` is a hint that "might adjust line positions and line widths to align edges with device pixels" (SVG 2), so engines snap differently: WebKit puts a 1 px crisp pen on a whole-pixel edge one pixel higher than the others (below). GoFish never sets it. Older Firefox did not snap the outer `<svg>` to pixels (Mozilla bug 608812, fixed in 2019); today an svg at a fractional page offset still lands one device pixel apart in Chromium and WebKit at scale 2, but that moves fills and strokes alike.

### The test

A standalone page draws 39 cases, each centered as today and inside by five methods: the stroke doubled and clipped to the shape's own outline (the stand-in), the same with a mask, the path inset by half the pen with the fill on it, the fill on the whole shape and then a stroke on the inset path, and two fills (the outer shape in the stroke color, the inset shape in the fill color). The cases are rects at whole and half pixels with pens of 0.5 to 10 px, a circle, a rounded rect, wedges with 40° and 9° tips, a ring, abutting rects and a pie, a stroke at 50% opacity, group transforms (translate, flip, scale, rotate), `crispEdges`, an svg at a fractional page offset, and four GoFish stories (the polar wedges and the white-seam stack, histogram and pie, from their rendered SVG). Each was screenshotted with Playwright in Chromium 156, Firefox 157 and WebKit 27.2 at device scales 1, 2 and 4.

Fill is blue, stroke red and the page white, so every pixel splits into stroke, fill and background. "In" is the stroke inside the geometry and "out" is paint outside it, both in CSS px per unit of edge, measured at scale 4 against the geometry drawn alone in the same browser. Theory for a rect is a little under the pen inside, since corners count once. "bg" is the most background showing inside the shape, 1 meaning a hole. The worst difference is the number of pixels at scale 1 that differ by more than 32 of 255 between any two browsers, and the largest difference.

| Case                                   | Method                          | Chromium 156               | Firefox 157                | WebKit 27.2                | Worst difference |
| -------------------------------------- | ------------------------------- | -------------------------- | -------------------------- | -------------------------- | ---------------- |
| rect at whole pixels, 1 px             | today, centered                 | 0.49 in, 0.51 out          | 0.49 in, 0.51 out          | 0.49 in, 0.51 out          | 8 px, max 64     |
| rect at whole pixels, 1 px             | inside: doubled and clipped     | 0.97 in, 0.00 out          | 0.97 in, 0.00 out          | 0.97 in, 0.00 out          | none             |
| rect at whole pixels, 1 px             | inside: fill, then inset stroke | 0.97 in, 0.00 out          | 0.97 in, 0.00 out          | 0.97 in, 0.00 out          | none             |
| rect at half pixels, 0.5 px            | today, centered                 | 0.25 in, 0.25 out          | 0.25 in, 0.25 out          | 0.25 in, 0.25 out          | 2 px, max 66     |
| rect at half pixels, 0.5 px            | inside: doubled and clipped     | 0.49 in, 0.00 out          | 0.49 in, 0.00 out          | 0.49 in, 0.00 out          | none             |
| rect at half pixels, 0.5 px            | inside: fill, then inset stroke | 0.49 in, 0.00 out          | 0.49 in, 0.00 out          | 0.49 in, 0.00 out          | 62 px, max 40    |
| circle, 1 px                           | today, centered                 | 0.48 in, 0.53 out          | 0.48 in, 0.54 out          | 0.49 in, 0.51 out          | 128 px, max 128  |
| circle, 1 px                           | inside: doubled and clipped     | 0.95 in, 0.02 out          | 0.94 in, 0.02 out          | 0.97 in, 0.02 out          | 18 px, max 56    |
| circle, 1 px                           | inside: fill, then inset stroke | 0.94 in, 0.05 out          | 0.94 in, 0.05 out          | 0.97 in, 0.04 out          | 120 px, max 112  |
| circle, 1 px                           | inside: two fills               | 0.97 in, 0.00 out          | 0.97 in, 0.00 out          | 0.97 in, 0.00 out          | 25 px, max 55    |
| circle, 1 px                           | inside: doubled and masked      | 0.95 in, 0.00 out          | 0.94 in, 0.00 out          | 0.97 in, 0.02 out          | 65 px, max 56    |
| wedge with a 40° tip, 3 px             | today, centered                 | 1.44 in, 1.56 out          | 1.46 in, 1.56 out          | 1.45 in, 1.55 out          | 6 px, max 37     |
| wedge with a 40° tip, 3 px             | inside: doubled and clipped     | 2.78 in, 0.02 out          | 2.78 in, 0.02 out          | 2.79 in, 0.02 out          | 15 px, max 60    |
| wedge with a 40° tip, 3 px             | inside: fill, then inset stroke | 2.78 in, 0.05 out          | 2.79 in, 0.04 out          | 2.79 in, 0.04 out          | 4 px, max 60     |
| wedge with a 9° tip, 3 px              | today, centered                 | 1.30 in, 1.53 out          | 1.30 in, 1.54 out          | 1.30 in, 1.53 out          | 4 px, max 55     |
| wedge with a 9° tip, 3 px              | inside: doubled and clipped     | 2.19 in, 0.03 out          | 2.20 in, 0.02 out          | 2.20 in, 0.02 out          | 3 px, max 54     |
| wedge with a 9° tip, 3 px              | inside: inset path, filled      | 2.02 in, 0.00 out, bg 1.00 | 2.03 in, 0.00 out, bg 1.00 | 2.02 in, 0.00 out, bg 1.00 | 4 px, max 61     |
| wedge with a 9° tip, 3 px              | inside: fill, then inset stroke | 2.02 in, 0.03 out          | 2.03 in, 0.03 out          | 2.02 in, 0.03 out          | 8 px, max 52     |
| pie seams, no stroke                   | today, centered                 | 0.00 in, 0.01 out, bg 0.26 | 0.00 in, 0.00 out, bg 0.27 | 0.00 in, 0.00 out, bg 0.25 | 31 px, max 89    |
| pie seams, 1 px                        | today, centered                 | 0.49 in, 0.27 out          | 0.50 in, 0.26 out          | 0.50 in, 0.26 out          | 239 px, max 116  |
| pie seams, 1 px                        | inside: doubled and clipped     | 0.96 in, 0.02 out, bg 0.15 | 0.97 in, 0.01 out, bg 0.15 | 0.97 in, 0.01 out, bg 0.14 | 66 px, max 96    |
| pie seams, 1 px                        | inside: fill, then inset stroke | 0.96 in, 0.03 out, bg 0.07 | 0.96 in, 0.02 out, bg 0.07 | 0.97 in, 0.02 out, bg 0.06 | 183 px, max 108  |
| pie seams, 1 px                        | inside: two fills               | 0.96 in, 0.01 out, bg 0.26 | 0.97 in, 0.01 out, bg 0.27 | 0.97 in, 0.00 out, bg 0.25 | 83 px, max 89    |
| rect, 3 px at 50% opacity              | inside: doubled and clipped     | 1.36 in, 0.00 out          | 1.36 in, 0.00 out          | 1.36 in, 0.00 out          | none             |
| rect, 3 px at 50% opacity              | inside: inset path, filled      | 1.36 in, 0.00 out, bg 0.50 | 1.36 in, 0.00 out, bg 0.50 | 1.36 in, 0.00 out, bg 0.50 | none             |
| rect, 3 px at 50% opacity              | inside: fill, then inset stroke | 1.36 in, 0.00 out          | 1.36 in, 0.00 out          | 1.36 in, 0.00 out          | none             |
| rect, 3 px at 50% opacity              | inside: two fills               | 1.36 in, 0.00 out, bg 0.50 | 1.36 in, 0.00 out, bg 0.50 | 1.36 in, 0.00 out, bg 0.50 | none             |
| rect under translate(32.3, 32.3), 2 px | today, centered                 | 0.96 in, 1.04 out          | 0.96 in, 1.04 out          | 0.96 in, 1.04 out          | none             |
| rect under translate(32.3, 32.3), 2 px | inside: doubled and clipped     | 1.83 in, 0.02 out          | 1.78 in, 0.00 out          | 1.83 in, 0.02 out          | 95 px, max 92    |
| rect under translate(32.3, 32.3), 2 px | inside: fill, then inset stroke | 1.83 in, 0.04 out          | 1.83 in, 0.04 out          | 1.83 in, 0.04 out          | none             |
| rect under translate(32.3, 32.3), 2 px | inside: doubled and masked      | 1.83 in, 0.00 out          | 1.83 in, 0.00 out          | 1.79 in, 0.00 out          | 95 px, max 65    |
| rect under rotate(30), 2 px            | today, centered                 | 0.96 in, 1.05 out          | 0.96 in, 1.04 out          | 0.96 in, 1.04 out          | 0 px, max 12     |
| rect under rotate(30), 2 px            | inside: doubled and clipped     | 1.82 in, 0.02 out          | 1.76 in, 0.00 out          | 1.83 in, 0.02 out          | 80 px, max 114   |
| rect under rotate(30), 2 px            | inside: fill, then inset stroke | 1.81 in, 0.04 out          | 1.81 in, 0.04 out          | 1.83 in, 0.04 out          | 11 px, max 39    |
| rect at whole pixels, crispEdges, 1 px | today, centered                 | 0.49 in, 0.51 out          | 0.49 in, 0.51 out          | 0.49 in, 0.51 out          | 128 px, max 255  |
| rect at whole pixels, crispEdges, 1 px | inside: doubled and clipped     | 0.97 in, 0.00 out          | 0.97 in, 0.00 out          | 0.97 in, 0.00 out          | none             |
| GoFish: the polar wedges story         | today, centered                 | 1076.4 px² out             | 1076.3 px² out             | 1076.5 px² out             | 0 px, max 21     |
| GoFish: the polar wedges story         | inside: doubled and clipped     | 0.0 px² out                | 0.0 px² out                | 0.0 px² out                | 0 px, max 28     |
| GoFish: the white-seam stack story     | today, centered                 | 0.0 px² out                | 0.0 px² out                | 0.6 px² out                | 181 px, max 123  |
| GoFish: the white-seam stack story     | inside: doubled and clipped     | 0.0 px² out                | 0.0 px² out                | 0.6 px² out                | 177 px, max 123  |
| GoFish: the white-seam pie story       | today, centered                 | 0.0 px² out                | 0.0 px² out                | 0.0 px² out                | 10 px, max 58    |
| GoFish: the white-seam pie story       | inside: doubled and clipped     | 0.0 px² out                | 0.0 px² out                | 0.0 px² out                | 4 px, max 51     |

Over all 32 synthetic cases, today's centered pen differs in 649 pixels across browsers, all on curves and diagonals. The clipped inside pen differs in 276 without transforms; the mask in 1168. In the GoFish stories the differences are the axis labels' text, the same today and inside.

- **Doubled and clipped**: no paint past the geometry (at most 0.03 px, antialiasing), the pen where theory puts it in all three browsers, correct at 50% opacity, and immune to the miter limit, since the join is clipped away. Its one defect: under a group transform with a fractional translate or a rotation, Firefox's clip edge covers about 0.05 px less, which is 80 to 95 pixels on a small rect.
- **Inset, filled**: wrong at 50% opacity (the fill stops at the inset path, so the outer half of the pen is over the page), and at a 9° tip the miter turns into a bevel and leaves a hole at the tip.
- **Fill, then inset stroke**: right at 50% opacity and the best seams, but the fill's own edge shows 0.03 to 0.05 px past the pen on curves, and it differs more across browsers at sub-pixel pens.
- **Two fills**: the most consistent, but wrong at 50% opacity and it needs an exact inset of every shape.
- **Masked**: the least consistent of all.
- **Seams**: no inside method makes a new one. Today's pie with no stroke already shows 0.26 of background at its seams, because each wedge is antialiased alone; the clipped pen shows 0.15.

![A rect corner under a fractional translate, centered and clipped, in three browsers; Firefox's clipped edge row is lighter](img/sb-xb-transform.png)

_The largest difference in the inside pen: under a fractional translate, Firefox's clipped edge is lighter. Scale 4, zoomed 10x._

![A 1 px crispEdges pen in three browsers; WebKit's top pen is one pixel higher](img/sb-xb-crisp.png)

_The largest difference overall, with `crispEdges`, which GoFish does not use. Scale 1, zoomed 30x._

![The edge of a 1 px circle in three browsers, centered and clipped](img/sb-xb-circle.png)

_A circle's edge: today's centered pen differs more across browsers (128 pixels) than the clipped one (18). Scale 1, zoomed 30x._

### Bounding boxes

A rect of 40 by 40 with a 10 px pen, and the clipped stand-in for a 10 px inside pen (a 20 px stroke clipped to the 40 by 40 rect). Each cell is the width reported.

| Call                                                                                          | Chromium 156       | Firefox 157          | WebKit 27.2        |
| --------------------------------------------------------------------------------------------- | ------------------ | -------------------- | ------------------ |
| `getBBox()`, rect, circle, path, group                                                        | geometry           | geometry             | geometry           |
| `getBBox({ stroke: true })`, rect                                                             | 40, option ignored | 50                   | 40, option ignored |
| `getBoundingClientRect()`, rect                                                               | 40                 | 50                   | 40                 |
| `getBoundingClientRect()`, triangle path                                                      | 40                 | 80 (miters, loosely) | 40                 |
| `getBoundingClientRect()`, clipped stand-in                                                   | 40                 | 60, the clip ignored | 40                 |
| `getBBox({ stroke: true, clipped: true })`, clipped stand-in, on the element and on its group | 40, 40             | 40, 60               | 40, 40             |
| `getBoundingClientRect()`, the svg, overflow visible                                          | its box            | its box              | its box            |

So in Firefox the clipped inside pen reports a box a whole pen past the shape, where today's centered pen reports half a pen. Nothing in GoFish reads a stroked shape's box: the library reads only the root svg's `getBoundingClientRect()`, to map the pointer when `getScreenCTM` is missing. In the test harness, the docs image capture reads the svg's `getBBox()`, which is geometry in every browser; the live story runner and the tooltip and interaction scripts read element boxes, and they run only in Chromium. Text is measured with a canvas, not the DOM.

### What the painter should do

- Draw every closed shape's inside pen one way: double the stroke and clip it to the shape's own outline. It is exact, needs no offset geometry, is right at any opacity and any miter, and is at least as consistent across browsers as today's centered pen.
- Keep stroked marks out of transformed groups, as today: GoFish writes closed marks in pixel coordinates, and in the 117 captured stories the only transform is the rotation of axis titles, which are text. If a group transform ever wraps marks, bake it into the coordinates, which avoids Firefox's clip edge.
- Do not set `crispEdges`.

The CI visual tests run only in Chromium (`tests/playwright.config.ts` and the `setup-playwright` action). Pixel baselines in three browsers would mostly track text and antialiasing, so they are not worth it. A small check is: the test page above, run in all three browsers in the build's pull request, asserting the numbers (nothing past the geometry by more than 0.05 px, the pen within 0.05 px of theory, and the browsers within 0.05 px of each other).

Not verified: Safari itself rather than Playwright's WebKit build, Windows and Linux rasterizers and GPU rendering, and browser zoom.

## What building it means

This is from reading the code on this branch. Nothing has been changed.

### Where strokes are drawn

Every mark lowers to a display list, and one painter, `displayList/paintSVG.tsx`, writes each item as an SVG `<rect>`, `<ellipse>` or `<path>` with its stroke as a style. The closed marks that feed it are the rect (`rect.tsx`, a path under a coordinate transform, which is how a wedge is drawn), the circle and the ellipse (`ellipse.tsx`), the polygon, the petal, the area and band (`region.tsx`, `band.tsx`), a painted `intersect` or other region operator (`porterDuff.tsx`), and the outline `enclose` draws. An image takes no stroke. Each of these marks passes `strokeOverhang: outlineOverhang(stroke, strokeWidth)`, half the width, from `_node.ts`.

### How the inside pen is drawn

- In general, at the painter: draw the stroke twice as wide and clip it to the item's own path, with one `clipPath` per stroked item. It is exact for any closed path, including a transformed wedge, rounded corners and dashes, and it is the way Figma draws an inside stroke. The stand-in renders on this page do the same.
- Where it is exact and cheaper, inset the path by half the pen instead: a smaller rect for a rect on straight axes, a smaller radius for a circle. A wedge cannot be inset in underlying space, because the pen is in pixels, so it is clipped.
- The painter needs to know which items are closed. The stand-in guesses from a fill or a closing `z`; the build should have each mark say so on its display item.

### What is deleted, and what stays

- For closed shapes the overhang becomes 0, and with it go the readers that exist only for it: `claimedOverhang` in the spread and stack claims (`solver/plan.ts`, `layer.tsx`, `nestPlan.ts`), the largest outline a coordinate transform fits inside its box (`coord.tsx`), the root canvas overhang (`drawnOverflow` in `gofish.tsx`), the stroke an ellipse adds to its own enclosing circle, and in `enclose/members.ts` the half width an ellipse adds and the unfilled closed loop read as pieces as wide as the stroke.
- The same readers stay for open paths (`connect`, arrows, lines), whose pen is centered, and for text. So `strokeOverhang` stays as a field, and only open paths and text set it.
- Text has no inside to draw in, so a text stroke and a label's halo stay centered on the glyphs, as today, and text keeps its overhang.
- The outline `enclose` draws is closed, so by the rule its pen draws inside it, and it no longer needs its own overhang. That moves the outline half a pen inward against its padding; see the open points.

### Export and Python

No change is expected. The inside pen is plain SVG (a clip path or a smaller shape), so SVG and PNG export work as they do. No option is added, so the IR, the descriptor table and the Python bindings do not change, and Python renders follow the JS painter.

### The stories that change

- 87 stroked closed marks in fewer than 50 story and docs files draw half their pen smaller: 17 at 1 px by half a pixel, and 70 thicker by 0.6 to 1.5 px on each side. Nothing changes position, because layout reads the geometry today too.
- 12 marks on abutting layouts in 11 files get seams of two pens. Five are white separators, four are colored 1 px hairlines, and three are 3 px of dark gray. `Cut/RectFlushStack` is the most visible. Halving the width gives back today's look where that is wanted.
- The CI visual baselines change for these stories, so they need a reviewed update, made on CI and not on a Mac.

### Issues it closes or touches

- \#1428 is fixed: a closed shape that fills its room no longer draws past it.
- \#1173 (stroke width is not counted in any shape's box) is answered for closed shapes, whose stroked shape is the geometry, and stays open for open paths.
- \#1372 (one overhang for every side, and partition cells left out of the root's claim) shrinks to open paths and text.
- \#1335 (the top of the croissant clipped by its stroke) is likely fixed, if its shapes are closed areas, which the build should confirm.
- \#732 (span-to-span connectors as a ribbon with stroked sides) is touched: the stroked sides are open paths, so their pen stays centered.

### Open points

- A closed mark under a group transform with a fractional translate or a rotation: Firefox's clip edge is about 0.05 px thinner there (see [Across browsers](#browsers)), so the painter should keep such marks out of transformed groups or bake the transform in.
- In Firefox, `getBoundingClientRect()` of a clipped inside pen reports the whole doubled stroke, a pen past the shape. Nothing in GoFish reads it today; anything added later that reads a mark's box should use `getBBox()`.
- A thick line in a polar spread: its pen is centered paint, so the gap reads its geometry and the pen can cover the gap.
- An unfilled closed ring: by the rule its pen is inside (a ring of `r: 9` with a 2 px stroke is drawn from radius 7 to 9), so `enclose` has to read it as a disc, not as pieces.
- A mark thinner than twice its pen is all stroke, e.g., a bar 1 px tall with a 1 px stroke, and a small dot with a thick stroke loses its fill.
- Whether the outline `enclose` draws is itself inside, which moves it half a pen in from where it is drawn today.

## Questions

Nothing is open on the design. Whether and when to build it was the one open item, and it is decided: issue \#1431 now, and the build in its own pull request after \#1426 merges. <span class="decided">decided 2026-12-07</span>

## How we got here

Rounds 1 to 5, kept for the record and shortened. They led from a question about one shape's stroke to the decided rule. The approaches named A to D in the first rounds, and the toggle and `strokeAlign` proposed along the way, are superseded by what is decided above.

Show rounds 1 to 5

### How it came up

PR \#1426 made a circle report its stroke as part of its geometry. So an `enclose` with `padding: 6` around a circle with `r: 9, strokeWidth: 1.5` moved its outline out by 0.75 px. Before, the outline was 6 px from the circle's geometry. After, it was 6 px from its stroke edge. Then it turned out that the shapes disagree, which the first render below shows. Issue \#1428 is a related bug, where stroked shapes that fill a `spread` are drawn past the canvas.

Josh first decided (2026-12-04) "Yes, geometry is the ink" for circles, then (2026-12-07) picked extending it to rects, and then wrote:

> hmm... I'm curious about the precedent for including the stroke in size or not and whether it depends on how the stroke is being used. eg what does tldraw or excalidraw do? b/c like maybe the stroke shouldn't matter for some computations where the ink inside should be the same but the stroke can differ but maybe not. I'm really unsure. it's possible this issue has a bigger scope than I realize

### What GoFish does today

Every render below uses a 10 px stroke that is half transparent, so you can see the geometry where the darker inner half of the stroke meets the lighter outer half. The images are shown at twice their size.

```js
// Shared by the renders below. The stroke is 10 px and half
// transparent, so the geometry is where the darker inner half
// meets the lighter outer half.
const ink = {
  fill: "#cfe0f1",
  stroke: "rgba(31, 60, 110, 0.55)",
  strokeWidth: 10,
};
const outline = {
  padding: 6,
  fill: "none",
  stroke: "#e15759",
};
```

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

![Four enclosures with padding 6 around stroked shapes](img/sb-enclose-padding.png)

_The same `padding: 6` four times. From left to right, `Shape.box()` around a rect, `Shape.blob()` around a rect and `Shape.box()` around a circle all pad from the geometry, so the red outline is 1 px from the stroke edge. `Shape.spine()` around a circle pads from the stroke edge, so its outline is 11 px from the geometry._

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

![Packed circles touching at their stroke edge, and spread circles whose strokes overlap](img/sb-touching.png)

_Both have spacing 0. The `pack` on the left places the circles so that their stroke edges touch. The `spread` on the right places them so that their geometries touch, so their strokes overlap by 10 px (the darker bands)._

```js
spread({ dir: "x", spacing: 16, alignment: "end" }, [
  rect({ w: 40, h: 80, fill: "#cfe0f1" }),
  rect({ w: 40, h: 80, ...ink }),
  rect({ w: 40, h: 80, fill: "#cfe0f1" }),
]).render(container, { w: 200, h: 120 });
```

![Three bars of height 80, the middle one stroked](img/sb-baseline.png)

_All three geometries are 80 px tall and end on the same baseline. The stroked bar's stroke edge reaches 5 px below the baseline and 5 px above the value. A thicker stroke does not change the value it shows._

```js
// Issue #1428. Three stroked rects that fill a spread.
spread(
  { dir: "x", spacing: 12 },
  [1, 2, 3].map(() => rect({ h: 40, ...ink }))
).render(container, { w: 360, h: 70 });
```

![Three stroked rects, the last cut off at the canvas edge](img/sb-fills-room.png)

_Issue \#1428. The spread counts the overhang at its two outer ends, then hands each rect a room that includes its overhang. The rect fills that room with its geometry, so its stroke edge is one stroke wider than the room. The render warns that it draws 5 px before the canvas and 25 px after it._

The table is from reading the code, on main unless the row says otherwise. The pack, enclose and spread rows are also in the renders above. Petal, region and band were read, not rendered.

| Operation                                  | Reads                                                                                                                                                              | Where in the code                                                             |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------- |
| Layout box, align, axes, other constraints | geometry                                                                                                                                                           | `geometry().box` is `boxOfDims(intrinsicDims)`, the same object layout places |
| Claims in `spread` and `stack`             | stroke edge at the two outer ends, geometry between parts                                                                                                          | `claimedOverhang`, `padExtent` (\#1428)                                       |
| `pack`, `Overlap.separate()`               | geometry on main for every shape; stroke edge for a circle on this branch, and stroke edge for an enclosure's own circle                                           | `enclosingCircle(p.geometry())`                                               |
| `enclose` blob, fillet, spine, oval        | stroke edge around lines and unfilled rings; geometry around rects, polygons, bands and filled shapes; a circle is geometry on main and stroke edge on this branch | member outlines, which carry their stroke `width`                             |
| `enclose` `Shape.box()`                    | geometry                                                                                                                                                           | member `dims`                                                                 |
| Arrows, `connect`                          | geometry                                                                                                                                                           | endpoint `dims`                                                               |
| Labels avoiding marks                      | stroke edge                                                                                                                                                        | fill area plus stroke bands (`labels/collide.ts`)                             |
| Tooltips                                   | geometry                                                                                                                                                           | outline points or `dims`                                                      |
| `cut`, Porter-Duff operators               | geometry                                                                                                                                                           | exact only when the operand has no stroke (\#1297)                            |
| Root canvas size                           | stroke edge                                                                                                                                                        | `strokeOverhang` in `gofish.tsx`                                              |

So GoFish already reads two shapes. The geometry is the layout box. The stroke edge is carried by each outline's stroke `width`, by `strokeOverhang`, and by an enclosing circle where a shape adds it. The three inconsistencies are these.

1.  `enclose` pads from the stroke edge around some shapes and from the geometry around others, depending on the shape kind of the member and of the outline.
2.  `pack` keeps circles' stroke edges apart, and `spread` keeps their geometries apart, at the same spacing.
3.  A `spread` counts the stroke edge at its ends but hands each part a room that a part fills with its geometry (\#1428).

### Does it depend on how the stroke is used?

Yes. Each operation below wants one box, and the reasons fall into two groups. An operation that turns data into a size or a position, or lines parts up, wants the geometry, because a style change must not move it. An operation that keeps a distance from what is drawn, or decides what is visible, wants the stroke edge.

| Operation                       | Wants       | Why, with a hard example                                                                                                                                                                                                                    |
| ------------------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A bar's height and its baseline | geometry    | A bar of 80 must end at 80. A highlighted bar with a 3 px stroke would otherwise show 77.                                                                                                                                                   |
| `stack` of stroked bars         | geometry    | Stacked bars with a white 1 px stroke are the common style. With the geometry the segments meet and the strokes overlap at the seam. With the stroke edge a gap of one stroke opens at every seam and the total no longer matches the axis. |
| `spread` spacing                | geometry    | Josh's case of a highlighted mark. Giving one bar a thicker stroke must not push every bar after it to the right.                                                                                                                           |
| `pack` with spacing             | geometry    | The same case in a bubble chart. Packing reads like spacing, and a selected circle with a thick stroke must not move the others.                                                                                                            |
| `Constraint.align`              | geometry    | Aligning a stroked box and a text by their left edges should line up the edges you set, as a same-size rect and text do.                                                                                                                    |
| `enclose` padding and clearance | stroke edge | Padding is the white space you see between the outline and the member. Around a 10 px stroke, 6 px of padding from the geometry leaves 1 px of white.                                                                                       |
| A label's offset from a mark    | stroke edge | A label 4 px from a thick-stroked dot should be 4 px from the dot you see. Label placement already does this.                                                                                                                               |
| An arrow's endpoint             | stroke edge | The arrowhead should touch the node's border, not sink half a stroke into it, as in tldraw, Excalidraw and TikZ.                                                                                                                            |
| `cut` and clipping              | geometry    | The region a shape clips to is its area. A stroke drawn on the result is drawn on that geometry.                                                                                                                                            |
| Hit area and tooltip            | stroke edge | A pointer on a thick border is on the mark. A margin for thin marks is a separate matter (\#849).                                                                                                                                           |
| Root canvas size                | stroke edge | Anything else cuts the stroke off at the edge, as in \#1428 and \#1335.                                                                                                                                                                     |

Josh's thought that "the ink inside should be the same but the stroke can differ" is the case of small multiples, or one highlighted mark with a thicker stroke. Every operation in the geometry group keeps that case stable. Every operation in the stroke edge group moves by half the stroke, and only around the highlighted mark, which is the point of those operations.

### Approaches

The sketch shows one stroked bar of value 80 next to an unstroked one under each choice. It is a hand-made sketch, not a render. The dashed red line is the geometry.

A, C, and D with a centered stroke. The geometry is on the data, and the stroke edge hangs 5 px past it.

B. The stroke edge is on the data, so the geometry shrinks by 5 px on each side.

D with `strokeAlign: "inside"`. The same pixels as B, but the geometry stays on the data and the stroke is drawn inside it.

#### A. One box, the geometry

The stroke is paint only, as a CSS `outline` is. Every operation reads the geometry, and only the canvas grows to show the stroke edge. Authors write nothing new. Enclosures around strokes and arrows into thick borders move inward by half a stroke compared with today's stroke edge cases. It fails where a distance is meant to be seen. For example, 6 px of padding around a 10 px stroke leaves 1 px of white, as in the first render, and labels would sit on strokes.

#### B. One box, the stroke edge

This is the rule \#1426 started. Every operation reads the stroke edge, so a shape's data size is its stroke edge size. Authors write nothing new. Every stroked bar shrinks by one stroke, and its geometry moves off the data edge by half a stroke. It fails in the bar chart above, where a highlighted bar with a thicker stroke shows a smaller geometry and pushes its neighbors in a spread. A line has a geometry of no width, so its stroked shape is the whole stroke, and an axis line's position would move with its width.

#### C. Two boxes, chosen per operation by a fixed table

Layout and data read the geometry. Operations that keep a distance from what is drawn read the stroke edge: `enclose` padding and clearance, label offsets, arrow ends, hit areas and the canvas. This is what tldraw, Excalidraw, Figma, SVG 2 and Vega do. Authors write nothing new, and one sentence states the table. What moves is the enclose outlines that pad from the geometry today (they move out by half the member's stroke), arrow ends (they stop at the stroke edge), and a pack of stroked circles on this branch (strokes overlap at spacing 0, as they do in a spread). It fails for an author who wants a stroked chain to touch at the stroke edge, who adds the stroke width to the spacing.

GoFish already has most of C. The geometry is the layout box, outlines carry their stroke width, and the canvas and labels read the stroke edge. C is finishing that table so that it depends on the operation, not on the shape.

#### D. Stroke alignment as an option on the mark

```js
// Approach D. A new option on every closed mark.
chart(sales)
  .flow(spread({ by: "region", dir: "x" }))
  .mark(
    rect({
      h: "value",
      stroke: "black",
      strokeWidth: 3,
      strokeAlign: "inside",
    })
  );
```

```python
# Approach D in Python.
chart(sales).flow(spread(by="region", dir="x")).mark(
    rect(
        h="value",
        stroke="black",
        stroke_width=3,
        stroke_align="inside",
    )
)
```

The author picks where the stroke sits: `"inside"`, `"center"` or `"outside"`. With inside, the stroke edge is the geometry's edge, so both shapes agree and the question goes away for that mark. Figma, Illustrator, Inkscape and SwiftUI's `strokeBorder` work this way. It fails in three places.

- A line, an arc and text have no inside, so they keep a centered stroke and the question comes back for them.
- A thin mark loses its fill. A 3 px wide bar with a 2 px inside stroke is all stroke, and a scatter dot of radius 3 with a 3 px stroke has no fill left.
- An inside default would differ from SVG and from every charting library surveyed, so a GoFish chart would not match a d3 or Vega-Lite chart with the same numbers.

#### How C and D relate, and what fixes the known bugs

C and D compose. D decides where the stroke edge sits relative to the geometry, and C decides which of the two shapes an operation reads. With D's inside, the two shapes are equal, so C's table gives the same answer for both groups. Neither replaces the other, so D can be added later without changing C.

C removes all three inconsistencies. Pack and spread both read the geometry. Enclose padding reads the stroke edge for every member and every outline shape. For \#1428, a spread already claims the stroke edge at its two ends and the geometry between parts, which is C's rule. The fix is to hand a part that fills its room the room less its overhang, so that its stroke edge, not its geometry, fills the room. B also removes both, but moves every stroked bar. A removes the enclose inconsistency the other way and leaves \#1428 for the same fix as C. D fixes neither, because the default stays centered.

### Where the line is (rounds 2 to 5)

#### What Josh wrote

To "Do you agree with the rule, that layout reads the path and any distance kept from something drawn reads the ink?" he answered Yes, with this note.

> that sounds good especially given precedent but I'm not sure how we distinguish between a layout and "any distance kept from something drawn"? Like enclosure does some layout but to maintain its invariants we need to enclosure around the ink not just the path right? Stack should ignore stroke b/c it doesn't add to the data, but is the same true for spread? spread should be consistent with packing etc behavior

To the question whether `pack` reads paths or ink, he wrote "see above".

Then, on the worries about shared borders, a highlighted bar and Figma, he wrote this.

> histogram does not use spread so I would expect that for a grouped bar that the ink would touch and for histogram the paths would probably end up touching
>
> highlighted bar is what I would expect although it's arguable whether we want that behavior all the time. maybe it points towards some kind of toggle
>
> interesting point re: figma auto layout. idk

So the wording "layout" against "a distance kept" does not draw a line he can apply. His notes fix these points.

- `enclose` goes around the stroke edge.
- `stack` ignores the stroke, because a stroke adds no data.
- `spread` behaves the same way as `pack`.
- In a grouped bar chart the stroke edges touch, and in a histogram the geometries touch.
- A highlighted bar takes more room by default, perhaps with a way to turn that off.

On round 2's line, that the unit decides, he wrote this.

> also consider whether data vs pixels is a useful distinction here although I could imagine we add data-driven stroke width at some point so maybe not
>
> but it seems like it could also be related to embedding b/c eg maybe you have a data-driven stroke width but the stroke is not embedded

On round 3's line, which said a gap in angles reads the geometry, he answered "Yes for straight axes, and I want to think more about polar", with this note.

> I believe the problem here (which has come up in previous work we've done as well) is that we need to agree on there being a space between data and pixels, which I have called underlying space in the codebase currently. And this space is where layout happens (before coordinate transformation\!) and also where embedding happens. Angle and pixels is the wrong question b/c they are the same in underlying space and different in pixel/coordinate space (but not in a way that we should be able to logically branch on b/c it's after layout\!)

On the names, he wrote this.

> how are fill and stroke boxes different from geometry? what does geometry mean?

On the treemap, he wrote this.

> I think there is a legit question here that we have not considered which is that when we want to be able to read the sizes in a hierarchy precisely then we need no gaps ie stack or partition behavior but there are also times where we like gaps b/c it makes the levels easier to distinguish but it makes the composite area readings much harder

On round 4's fork he answered "Yes" to the names, and on embedded against paint he wrote this.

> wow this is really subtle\! seems to exacerbate the issues with embedding and predictability and control of the output... I think often we think of a "stroke" as like a stroke width of a pen drawing an outline so "morally" it would have constant width, but idk how that intersects with the other heuristics or principles I've mentioned. This is pretty complex

#### Naming the two shapes <span class="decided">decided</span>

Round 1 called them path and ink, which Josh did not like ("path is very ambiguous at least"). Round 3 used geometry, fill box and fill edge, which is three words for one thing, as he pointed out. The fill box is only the box of the geometry. So this page now has two terms, defined in the [Terms](#terms).

- **Geometry** is the shape the author describes. Its box, its enclosing circle and its outline are all read from it. GoFish uses the word already (`GoFishNode.geometry()`), and so do SVG 2 ("geometric shape"), tldraw (a shape's geometry) and Illustrator (`geometricBounds`, from memory).
- **The stroked shape** is the geometry widened by half the stroke on each side, and its edge is the stroke edge. SVG 2 calls the same thing the "stroke shape".

| Other pairs          | Why not                                                                                                  |
| -------------------- | -------------------------------------------------------------------------------------------------------- |
| path, ink            | `path` already names the path helpers, the SVG `<path>` and an arrow's route                             |
| fill box, stroke box | CSS's `fill-box` and `stroke-box`; boxes only, and a circle or an outline is read from the same geometry |
| geometric, visual    | Inkscape's and Illustrator's bounds; "visual" also takes in shadows and markers                          |

"Body", from round 3's brief, already names what a `createMark` function returns. A mark that is only a stroke needs no third term: an unfilled rect still has its four sides as its geometry, and a line has geometry with no width.

#### The line on straight axes

**A size or a position reads the mark's geometry. A gap reads what is painted.** On 2026-12-07 Josh agreed to this for straight axes. <span class="decided">decided</span> Polar is the subject of [Where the pen draws](#embedding) below.

- A size or a position is `w`, `h`, `r`, `x`, `y`, `cx`, `cy`, the amounts a `stack` adds up, the bins a `partition` places, alignment and baselines, and a tile's area. These read the geometry, whether they come from data or are typed in pixels.
- A gap is the `spacing` of `spread`, `pack` and `tile`, `enclose` padding and clearance, a label's offset, an arrow's gap, and the canvas margin. A gap is about what a person sees, so it is measured between stroke edges.
- It works per axis, so bars in a spread along x keep their gap between stroke edges on x, and their heights on y read the geometry.

It replaces round 2's line, "a quantity on a data scale reads the geometry, a distance in pixels reads the stroke edge". The unit was only a stand-in for what the option is, and it fails two ways.

- It needed an exception for sizes typed in pixels, e.g., `w: 20`, which are pixels and still read the geometry.
- A stroke width from data would make the stroke data, and the unit would then say nothing about where it goes. Josh named this case.

In the nine cases below both wordings give the same picture except case 8, where the unit gave two answers. In case 7 they give the same picture for different reasons.

The engine tells sizes from gaps by the operator, not by looking at the data. A histogram made with `partition` places bins, which are positions, so its geometries touch. A row of bins made with `spread` keeps a gap, so its stroke edges touch. The stories make histograms both ways, about 13 with `spread` over a binned key (e.g., the Vega-Lite histogram, with `spacing: 1`) and about 13 with `partition`. None of them has a stroke.

| Josh's point                                                 | What the option is                                        |
| ------------------------------------------------------------ | --------------------------------------------------------- |
| `enclose` goes around the stroke edge                        | yes, padding is a gap                                     |
| `stack` ignores the stroke                                   | yes, the amounts are sizes                                |
| `spread` behaves like `pack`                                 | yes, both keep a gap between stroke edges                 |
| grouped bars touch at stroke edge, a histogram at geometries | yes, a `spread` keeps a gap and a `partition` places bins |
| a highlighted bar takes more room                            | yes, along the spread; nothing moves along the data axis  |

The cases below test the line. Each is a render of today's behavior with its code above it, and where the picture would change, a stand-in. A stand-in is a variant written on today's API that draws what the rule would draw, by adding the stroke width to a spacing or a padding. The renders are on the `withbounds-prototype` branch, where a circle's enclosing circle includes its stroke, so `pack` keeps circles' stroke edges apart and `Shape.spine()` pads from a circle's stroke edge. On `main` both read the geometry. Every other render is the same on `main`.

| Case                                   | Operation             | What the option is (size, position, or gap)           | Reads                                            | Today                                                    | Changes?                        |
| -------------------------------------- | --------------------- | ----------------------------------------------------- | ------------------------------------------------ | -------------------------------------------------------- | ------------------------------- |
| 1a. Histogram                          | `partition` over bins | position                                              | geometry                                         | geometry                                                 | no                              |
| 1b. Grouped bars, spacing 0            | `spread`              | gap                                                   | stroke edge                                      | geometry                                                 | yes, the stroke edges touch     |
| 2\. Stacked bars                       | `stack`               | size                                                  | geometry                                         | geometry                                                 | no                              |
| 3\. Circles, spacing 0                 | `pack`, `spread`      | gap                                                   | stroke edge                                      | pack stroke edge here, geometry on main; spread geometry | yes, the spread                 |
| 4\. Highlighted bar                    | `spread`              | gap on x, size on y                                   | stroke edge on x, geometry on y                  | geometry                                                 | yes, the neighbors move on x    |
| 5\. Enclosure                          | `enclose` padding     | gap                                                   | stroke edge                                      | depends on the shape                                     | yes, for rects and box outlines |
| 6\. Scatter                            | positions on a scale  | position                                              | center                                           | center                                                   | no                              |
| 7\. Child that fills its room (\#1428) | room in a `spread`    | gap between parts and at the canvas; the rest is size | stroke edge for the gaps                         | bug, drawn past the canvas                               | yes, a fix                      |
| 8\. Treemap with spacing               | `tile`                | size (area); spacing or inset, see \#1406             | geometry for area; the spacing is open           | geometry, drawn past the canvas                          | not decided here                |
| 9\. Marks that are only a stroke       | `spread`, `stack`     | gap in the spread, size in the stack                  | stroke edge in the spread, geometry in the stack | geometry in both                                         | yes, the spread                 |

#### 1\. Histogram and grouped bars

```js
// Case 1a, today. A histogram: partition places the bins
// on a continuous rating scale.
chart(ratings, { axes: true })
  .flow(
    partition({
      by: field("rating").bin(Binning.step(1)),
      dir: "x",
    })
  )
  .mark(rect({ h: field("rating").count(), ...ink }))
  .render(container, { w: 240, h: 140 });
```

![A histogram whose neighboring bars share one stroke](img/sb-histogram-today.png)

_1a. Today, here and on main, and the same under the rule. The bin edges are data, so the geometries touch at 2, 3 and 4 and the two strokes on each edge lie on one line._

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

![Grouped bars whose strokes overlap inside each group](img/sb-grouped-today.png)

_1b. Today, here and on main. The geometries of x and y touch, so their strokes overlap._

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

![Grouped bars whose stroke edges touch inside each group](img/sb-grouped-stand-in.png)

_1b. Stand-in for the rule. The stroke edges touch, so the border between x and y is 20 px, twice the outer border._

An author who wants one shared border in a spread writes `spacing: -10`, the stroke width with its sign flipped, or uses `partition` when the bars are bins of a continuous field. The white borders in the mosaic stories are in a `stack`, so they do not change. A scan of the stories and docs found 19 `spread` calls whose parts have a stroke. All 19 spread categories, and none spreads bins. Six stroke lines and three use a pitch, which is measured from center to center, so those nine do not move. One has spacing 0 (`Cut/RectFlushStack`, whose point is one continuous border, so it would need `spacing: -3`). The other nine have spacings from 8 to 75 px and strokes of 1 to 3 px, e.g., the circles in the basics tutorial, and their parts would move by one stroke width per gap.

#### 2\. Stacked bars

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

![Today, here and on main, and the same under the rule. The geometries meet at 30 and 70 and the top of the geometry ends at 90 on the axis.](img/sb-stack-stroked.png)

#### 3\. Circles in pack and in spread with spacing 0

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

![Packed circles touching at stroke edge, spread circles overlapping strokes](img/sb-touching.png)

_Today on this branch. The pack touches at the stroke edge and the spread at the geometry. On main both touch at the geometry._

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

![Packed and spread circles both touching at their stroke edge](img/sb-touching-stand-in.png)

_Stand-in for the rule. Both touch at the stroke edge._

#### 4\. A highlighted bar

```js
spread({ dir: "x", spacing: 16, alignment: "end" }, [
  rect({ w: 40, h: 80, fill: "#cfe0f1" }),
  rect({ w: 40, h: 80, ...ink }),
  rect({ w: 40, h: 80, fill: "#cfe0f1" }),
]).render(container, { w: 200, h: 120 });
```

![Three bars, the middle stroked, spaced by geometry](img/sb-baseline.png)

_Today, here and on main. The geometries are 16 px apart, so the stroked bar's stroke edge comes 5 px closer to each neighbor._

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

![Three bars, the neighbors 5 px further out](img/sb-highlight-stand-in.png)

_Stand-in for the rule. The stroke edges are 16 px apart, so each neighbor moves 5 px away. Along y nothing moves._

Josh expects this picture. The precedent against it as a default is Figma. Its auto layout setting `strokesIncludedInLayout` "determines whether strokes are included in layout calculations", and when it is on, the frame behaves like CSS `box-sizing: border-box`. The plugin docs do not give its default, but in the editor it is off for a new frame (from memory).

#### A toggle

Josh suggested where a toggle could live.

> one possibility is that we put this option on the spacing parameter alongside pitch, contour, etc or inside like spacing.box() or something

It fits there, because the `Spacing` family already says between what a spacing is measured. `Spacing.box(gap)` measures between the facing edges of the parts' boxes, and `Spacing.pitch(distance, { at })` measures between the same point on each part. Both exist today. `Spacing.contour`, between outlines, is only proposed (the optical spacing page). Between stroke edges or between geometries is the same kind of choice, so it belongs on the spacing, not on the mark.

```js
// Proposed, not built. The highlighted bar of case 4 with
// its neighbors kept still: 16 px between geometries.
spread(
  {
    dir: "x",
    spacing: Spacing.box(16, { stroke: false }),
    alignment: "end",
  },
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

```python
# Proposed, not built.
spread(
    bars,
    dir="x",
    spacing=Spacing.box(16, stroke=False),
    alignment="end",
)
```

- A bare number stays sugar for `Spacing.box(n)`, which is `Spacing.box(n, { stroke: true })`, so the box is the stroked shape. The name `stroke` is SVG 2's, whose `getBBox({ stroke: true })` adds the stroke to the box. CSS would spell the same choice `{ box: "fill" }`, after its `fill-box` keyword.
- A separate member such as `Spacing.path(8)` would be a preset of `box` with one option fixed, which the preset rule allows, but `path` already names GoFish's path helpers and the SVG path, so the option is the better spelling.
- `pitch` at a part's middle or baseline needs no option, because a centered stroke does not move those points. At a part's start or end it would take the same option as `box`, and so would `atLeast`.
- It reaches `spread` and `Constraint.distribute`, which take a `Spacing`. `pack`'s `spacing` is a plain number today, so it would have to take a `Spacing` first. `tile` does not need it if its cells read the geometry (case 8). `enclose` padding and clearance and a label's offset are not a `Spacing`, and they do not need a toggle, because Josh's fixed point is that an enclosure goes around the stroke edge.

Under C, recommended in [Where the pen draws](#embedding), this toggle is not needed: a closed shape's stroke edge is its geometry's edge, and the override moves to the mark as `strokeAlign`.

#### 5\. enclose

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

![Four enclosures, three padded from the geometry](img/sb-enclose-padding.png)

_Today on this branch. Three outlines are 1 px from the stroke edge and the spine is 6 px from it. On main the spine is also 1 px from the stroke edge._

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

![Four enclosures, all 6 px from the stroke edge](img/sb-enclose-padding-stand-in.png)

_Stand-in for the rule. Every outline is 6 px from the stroke edge._

#### 6\. Scatter positions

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

![Three stroked dots centered on their data positions](img/sb-scatter-centers.png)

_Today, here and on main, and the same under the rule. Each dot's center is on its data position._

#### 7\. A child that fills its room (\#1428)

```js
// Issue #1428. Three stroked rects that fill a spread.
spread(
  { dir: "x", spacing: 12 },
  [1, 2, 3].map(() => rect({ h: 40, ...ink }))
).render(container, { w: 360, h: 70 });
```

![Three stroked rects, the last cut off](img/sb-fills-room.png)

_Today, here and on main. The stroke edge is drawn 5 px before the canvas and 25 px after it._

```js
// Case 7, stand-in for the rule: each stroke edge fills
// its room, and the 12 px are between stroke edges.
spread(
  { dir: "x", spacing: 22 },
  [1, 2, 3].map(() => rect({ w: 102, h: 40, ...ink }))
).render(container, { w: 360, h: 70 });
```

![Three stroked rects 12 px apart by stroke edge, inside the canvas](img/sb-fills-room-stand-in.png)

_Stand-in for the rule. Each stroke edge fills its room, so each geometry is the room less one stroke, and the stroke edges are 12 px apart._

#### 8\. tile with spacing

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

![A treemap whose strokes overlap across 8 px gaps](img/sb-tile-today.png)

_Today, here and on main. The geometries are 8 px apart, so the strokes overlap by 2 px in each gap. The stroke edge is drawn 5 px past the canvas on every side._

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

![The same treemap with 8 px between stroke edges, the smallest tile almost all stroke](img/sb-tile-stand-in.png)

_Stand-in for a gap between stroke edges. Every geometry shrinks by one stroke, so the smallest tile is almost all stroke._

Josh raised a question this page does not decide. To read sizes in a hierarchy exactly, the cells need no gaps, as in `stack` or `partition`. Gaps help tell the levels apart, but they make the areas of the groups hard to read. With strokes the cost grows: today the fills cover 52.9, 25, 15.6 and 6.5% of the total for data shares of 50, 25, 16.7 and 8.3%, and with the gap measured between stroke edges the smallest is 3.8%. Whether a tile's spacing is a gap between separate spaces or an inset of cells glued into one space is the question of \#1406 (spacing versus inset), so it is decided there. The two renders above are evidence for it.

#### 9\. Marks that are only a stroke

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

![Unfilled rects with strokes 2, 8 and 16 px wide, in a spread and in a stack, their strokes overlapping](img/sb-stroke-only.png)

_Today, here and on main. In the spread (left) the geometries are 10 px apart, so the 8 and 16 px strokes overlap. In the stack (right) the geometries meet and the strokes overlap across them._

- Today `spread` and `stack` read the geometry for an unfilled rect, as for a filled one. Round 1 found that `enclose` reads the stroke edge for lines and unfilled rings, so the same mark is measured two ways today. A line in a spread is the same: rects of height 0 with spacing 10 put their center lines 10 px apart, so a 16 px stroke covers its neighbor.
- Under the new line the spread keeps 10 px between stroke edges, so the gaps there would grow by 5 and 12 px. The stack's amounts are sizes, so the stack is unchanged and the strokes overhang the cut, as in case 2.
- The public API has no stroke width from data today. On every mark, `strokeWidth` is a plain number in pixels (`paint` in `descriptors.ts`), not a channel.
- If it had one, as in Minard's map of the march on Moscow or a flow map, the width would be a size on its own scale (troops), drawn as paint on a path whose positions are on the map. A gap next to such a line would still be measured from what is painted, so the new line covers it, where the unit would have called the width data and read the geometry.

#### Where the pen draws (rounds 4 and 5)

Layout happens in underlying space, before the coordinate transform, so it sees only what has an extent there (see [Terms](#terms)). Round 4 found two ways to keep a gap between stroke edges, and Josh found both lacking. A third one came from his note that a stroke is "morally" a pen of constant width.

- **A. The stroke is embedded**, a band of underlying space around the geometry. Gaps are between stroke edges everywhere, but in polar the band along the angle widens with the radius, and whether a stroke is embedded depends on its relations, which is hard to predict.
- **B. The stroke is centered paint**, as today. Layout reads the geometry and cannot see the half of the stroke outside it, so on straight axes the gap is between geometries, which undoes what Josh agreed to.
- **C. The pen draws inside the edge.** A stroke on a closed shape is a pen of constant pixel width drawn on the inside of the geometry's edge. The stroked shape is then the geometry itself, under every coordinate space, so layout reads the geometry and every gap is between stroke edges, with nothing embedded and no branch on the coordinate space. An open path (a line, a `connect`, an arrow) has no inside, so its pen stays centered.

|                                          | A. embedded                    | B. centered paint (today)  | C. pen inside                              |
| ---------------------------------------- | ------------------------------ | -------------------------- | ------------------------------------------ |
| Pen width constant in polar?             | no, widens with the radius     | yes                        | yes                                        |
| Gap between stroke edges?                | yes                            | no, between geometries     | yes, they are the same edge                |
| Layout branches on the coordinate space? | no                             | no                         | no                                         |
| Draws past its box?                      | no                             | yes, half the pen (\#1428) | no, except open paths                      |
| A highlighted bar moves its neighbors?   | yes                            | no                         | no                                         |
| Shared border in a stack                 | one pen, overlapping           | one pen, overlapping       | two pens side by side                      |
| Pictures that move                       | every stroked part of a spread | none                       | every stroked closed mark, by half its pen |

#### What the cases show

- On straight axes "a size or a position reads the geometry, a gap reads what is painted" holds in the nine cases. C gives it for free on closed shapes, since the stroke edge is the geometry's edge, and the gap is the stated spacing.
- C keeps the pen constant in polar and needs no embedding. A widens the pen with the radius, and B gives up the straight-axis rule.
- C costs doubled seams where stroked marks abut, smaller dots and thin marks that are all stroke, and half a pen on every stroked closed mark. A centered override restores the shared border.
- Under C the highlighted bar does not move its neighbors, which reverses what Josh expected in round 2. The thicker pen eats into the bar instead.

## Related issues

- \#1431, the issue for building the decided design, in its own pull request after \#1426 merges.
- \#1426, the PR this came from, with four engine fixes. One of them makes a circle's enclosing circle include its stroke.
- \#1428, a stroked shape that fills its room draws its stroke past the room.
- \#1173, stroke width is not counted in any shape's box. Its option 2, a separate box for the stroked shape, is approach C.
- \#1372, the overhang is one number for every side, and partition cells leave their children's strokes out of the root's claim.
- \#1335, the top of the croissant chart is clipped by its stroke.
- \#1297, a painted `intersect` is exact only with no stroke.
- \#1425, replacing the sampled claim behind pack's fitted size.
- \#967, pack fits the size it is given (which \#1426 closes).
- \#849, hover on thin marks needs a hit radius.
- \#1196, visual effects that keep the layout exact, which is stroke edge that is drawn but never laid out.
