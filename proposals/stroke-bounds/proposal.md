# Does a shape's stroke count in its size?

This page splits one question out of the review of PR \#1426 (four engine fixes ported from the custom layouts prototype). It is a survey of what other systems do and of the choices GoFish has, with one recommendation. Nothing here is built. The renders are from the `withbounds-prototype` branch, which has the stroke change from \#1426.

## Summary

- Almost every system surveyed keeps two boxes. One is the fill box, which sizes, places and aligns a shape. The other is the stroke box, which adds the stroke and decides what is visible. Each operation reads one of them. Where the stroke sits (inside, centered or outside the fill edge) is a separate setting.
- GoFish already has both boxes. Layout reads the fill edge, and the canvas, labels and some `enclose` shapes read the stroke edge. The problem is that the choice differs by shape, not by operation.
- On 2026-12-07 Josh agreed with the direction, that layout reads the fill edge and a distance kept from something drawn reads the stroke edge. He asked where the line between the two is. Nothing else is decided. <span class="decided">decided</span>
- The line this page recommends is what the option is. A size or a position (`w`, `h`, `x`, the amounts of a `stack`, the bins of a `partition`, a tile's area) reads the mark's geometry, which is the fill edge. A gap (the spacing of `spread`, `pack` and `tile`, `enclose` padding, a label's offset, the canvas margin) is measured between what is painted, which is the stroke edge. It replaces round 2's "the unit decides", which needed an exception and would break with a stroke width from data. It holds in all nine cases. <span class="new">new</span>
- Whether a stroke is embedded is not a second line. GoFish never embeds a stroke in pixels: in a polar space it bends with the edge but keeps its pixel width, so a gap measured in angles can only be between fill edges. The gap rule is about pixels on the screen, so it applies where a gap is in pixels, and a gap in the space's own units reads the fill edge. <span class="new">new</span>
- A way to keep a stroke from taking room can wait for a real example. It would be an option on the spacing, e.g., `Spacing.box(8, { stroke: false })`. For \#1426, take the stroke change out so its other three fixes land, and make the rule uniform in its own change.

## How it came up

PR \#1426 made a circle report its stroke as part of its geometry. So an `enclose` with `padding: 6` around a circle with `r: 9, strokeWidth: 1.5` moved its outline out by 0.75 px. Before, the outline was 6 px from the circle's fill edge. After, it was 6 px from its stroke edge. Then it turned out that the shapes disagree, which the first render below shows. Issue \#1428 is a related bug, where stroked shapes that fill a `spread` are drawn past the canvas.

Josh first decided (2026-12-04) "Yes, geometry is the ink" for circles, then (2026-12-07) picked extending it to rects, and then wrote:

> hmm... I'm curious about the precedent for including the stroke in size or not and whether it depends on how the stroke is being used. eg what does tldraw or excalidraw do? b/c like maybe the stroke shouldn't matter for some computations where the ink inside should be the same but the stroke can differ but maybe not. I'm really unsure. it's possible this issue has a bigger scope than I realize

## Terms

- Geometry  
  A mark's geometry is the shape it describes, before any paint: a rect's four sides, a circle's center and radius, a line's points. It is what `GoFishNode.geometry()` reports, and what SVG 2 calls the "geometric shape". A line's geometry has no width. Round 3's brief called it the body; see [Naming the two edges](#naming).
- Fill edge  
  The fill edge is the outline of a shape's geometry, where its fill ends, e.g., the four sides of a rect that is 40 by 80, or the circle of radius 25. Round 1 of this page called it the path.
- Stroke  
  The stroke is the line drawn along the fill edge. In SVG and in GoFish today it is centered on the fill edge, so half its width is outside the fill edge and half is inside.
- Stroke edge  
  The stroke edge is the outer edge of the stroke, which is the edge of everything the shape draws. A rect whose fill edge is 40 px wide with a 4 px centered stroke has a stroke edge 44 px wide. Round 1 called it the ink.
- Fill box and stroke box  
  The fill box is the smallest box around the fill edge. The stroke box is the smallest box around the stroke edge. These names are proposed, not decided (see [Naming the two edges](#naming)).
- Overhang  
  The overhang is how far the stroke edge reaches past the fill edge, which is half the stroke width for a centered stroke.
- Reported geometry  
  The reported geometry is what a node tells other operations about its shape: its box, its enclosing circle and its outline (`GoFishNode.geometry()`).

## What GoFish does today

Every render below uses a 10 px stroke that is half transparent, so you can see the fill edge where the darker inner half of the stroke meets the lighter outer half. The images are shown at twice their size.

```js
// Shared by the renders below. The stroke is 10 px and half
// transparent, so the fill edge is where the darker inner half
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

_The same `padding: 6` four times. From left to right, `Shape.box()` around a rect, `Shape.blob()` around a rect and `Shape.box()` around a circle all pad from the fill edge, so the red outline is 1 px from the stroke edge. `Shape.spine()` around a circle pads from the stroke edge, so its outline is 11 px from the fill edge._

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

_Both have spacing 0. The `pack` on the left places the circles so that their stroke edges touch. The `spread` on the right places them so that their fill edges touch, so their strokes overlap by 10 px (the darker bands)._

```js
spread({ dir: "x", spacing: 16, alignment: "end" }, [
  rect({ w: 40, h: 80, fill: "#cfe0f1" }),
  rect({ w: 40, h: 80, ...ink }),
  rect({ w: 40, h: 80, fill: "#cfe0f1" }),
]).render(container, { w: 200, h: 120 });
```

![Three bars of height 80, the middle one stroked](img/sb-baseline.png)

_All three fill edges are 80 px tall and end on the same baseline. The stroked bar's stroke edge reaches 5 px below the baseline and 5 px above the value. A thicker stroke does not change the value it shows._

```js
// Issue #1428. Three stroked rects that fill a spread.
spread(
  { dir: "x", spacing: 12 },
  [1, 2, 3].map(() => rect({ h: 40, ...ink }))
).render(container, { w: 360, h: 70 });
```

![Three stroked rects, the last cut off at the canvas edge](img/sb-fills-room.png)

_Issue \#1428. The spread counts the overhang at its two outer ends, then hands each rect a room that includes its overhang. The rect fills that room with its fill edge, so its stroke edge is one stroke wider than the room. The render warns that it draws 5 px before the canvas and 25 px after it._

The table is from reading the code, on main unless the row says otherwise. The pack, enclose and spread rows are also in the renders above. Petal, region and band were read, not rendered.

| Operation                                  | Reads                                                                                                                                                                | Where in the code                                                             |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Layout box, align, axes, other constraints | fill edge                                                                                                                                                            | `geometry().box` is `boxOfDims(intrinsicDims)`, the same object layout places |
| Claims in `spread` and `stack`             | stroke edge at the two outer ends, fill edge between parts                                                                                                           | `claimedOverhang`, `padExtent` (\#1428)                                       |
| `pack`, `Overlap.separate()`               | fill edge on main for every shape; stroke edge for a circle on this branch, and stroke edge for an enclosure's own circle                                            | `enclosingCircle(p.geometry())`                                               |
| `enclose` blob, fillet, spine, oval        | stroke edge around lines and unfilled rings; fill edge around rects, polygons, bands and filled shapes; a circle is fill edge on main and stroke edge on this branch | member outlines, which carry their stroke `width`                             |
| `enclose` `Shape.box()`                    | fill edge                                                                                                                                                            | member `dims`                                                                 |
| Arrows, `connect`                          | fill edge                                                                                                                                                            | endpoint `dims`                                                               |
| Labels avoiding marks                      | stroke edge                                                                                                                                                          | fill area plus stroke bands (`labels/collide.ts`)                             |
| Tooltips                                   | fill edge                                                                                                                                                            | outline points or `dims`                                                      |
| `cut`, Porter-Duff operators               | fill edge                                                                                                                                                            | exact only when the operand has no stroke (\#1297)                            |
| Root canvas size                           | stroke edge                                                                                                                                                          | `strokeOverhang` in `gofish.tsx`                                              |

So GoFish already keeps two boxes. The fill box is the layout box. The stroke edge is carried by each outline's stroke `width`, by `strokeOverhang`, and by an enclosing circle where a shape adds it. The three inconsistencies are these.

1.  `enclose` pads from the stroke edge around some shapes and from the fill edge around others, depending on the shape kind of the member and of the outline.
2.  `pack` keeps circles' stroke edges apart, and `spread` keeps their fill edges apart, at the same spacing.
3.  A `spread` counts the stroke edge at its ends but hands each part a room that a part fills with its fill edge (\#1428).

## What other systems do

Each card says what the system's size means, whether the stroke counts, where the stroke is drawn, and which operations use which box. A card marked "from memory" has a claim I could not load from a source.

#### tldraw

- A shape's `w` and `h` are its fill edge. The rectangle and ellipse fill edges span exactly 0 to `w` and 0 to `h`, and the stroke width does not enter them.
- `getGeometry` is used "for hit testing, selection bounds, snapping, and arrow bindings", so all of these read the fill edge. Hit testing adds a margin instead.
- A bound arrow stops short of its target by a fixed offset plus half the arrow's stroke plus half the target's stroke, so the gap is measured between stroke edges.

Source: [getGeoShapePath.ts](https://github.com/tldraw/tldraw/blob/main/packages/tldraw/src/lib/shapes/geo/getGeoShapePath.ts), [straight-arrow.ts](https://github.com/tldraw/tldraw/blob/main/packages/tldraw/src/lib/shapes/arrow/straight-arrow.ts), [docs](https://tldraw.dev/examples/shape-with-geometry).

#### Excalidraw

- An element's `width` and `height` are its fill edge. `getElementAbsoluteCoords` and `getCommonBounds` have no stroke term, and alignment reads `getCommonBoundingBox`, which is built on them.
- An arrow's binding gap is 5 px plus half the target's stroke. The code says "gaps exclude element strokeWidth", so the gap is from the stroke edge.
- Finding elements in a box takes `includeStroke = true`, "whether elements extend by their stroke, as they render".

Source: [bounds.ts](https://github.com/excalidraw/excalidraw/blob/master/packages/element/src/bounds.ts), [binding.ts](https://github.com/excalidraw/excalidraw/blob/master/packages/element/src/binding.ts), [align.ts](https://github.com/excalidraw/excalidraw/blob/master/packages/element/src/align.ts).

#### Figma

- Two named boxes. `absoluteBoundingBox` "does not include rendered properties like drop shadows or strokes". `absoluteRenderBounds` accounts for "thick strokes, and anything else" outside it.
- `strokeAlign` is `CENTER`, `INSIDE` or `OUTSIDE`. Inside and outside are drawn by doubling the stroke and masking it by the fill.
- Auto layout has `strokesIncludedInLayout`, which "determines whether strokes are included in layout calculations".

Source: [node properties](https://developers.figma.com/docs/plugins/api/node-properties), [strokeAlign](https://developers.figma.com/docs/plugins/api/properties/nodes-strokealign/), [strokesIncludedInLayout](https://developers.figma.com/docs/plugins/api/properties/nodes-strokesincludedinlayout/).

#### SVG

```js
// A rect with width 40 and stroke-width 4.
const r = svg.querySelector("rect");
// { width: 40 }, the fill area only
r.getBBox();
// { width: 44 }, SVG 2 only
r.getBBox({ stroke: true });
```

- SVG 2's `getBBox` takes options whose defaults are `fill = true` and `stroke = false`, so the default box is the fill edge.
- Strokes are centered on the fill edge, with no inside or outside option. `paint-order` only says whether the fill or the stroke is painted first (from memory).

Source: [SVG 2, getBBox](https://www.w3.org/TR/SVG2/types.html).

#### CSS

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

- A border takes layout room. With `content-box` (the default) it is added outside `width`, and with `border-box` it is inside `width`.
- "Outlines don't take up space, so they don't affect the layout of the document in any way." The same holds for `box-shadow`, which is "ink overflow", not layout overflow (from memory).

Source: [box-sizing](https://developer.mozilla.org/en-US/docs/Web/CSS/box-sizing), [outline](https://developer.mozilla.org/en-US/docs/Web/CSS/outline).

#### SwiftUI

```swift
// Half the stroke is outside the frame.
Circle().stroke(.blue, lineWidth: 10)
// The whole stroke is inside the frame.
Circle().strokeBorder(.blue, lineWidth: 10)
```

- `stroke` is centered, so half of it hangs outside the view's frame. `strokeBorder` insets the shape by half the line width and then strokes it, so all of it is inside the frame.
- The frame never grows for a stroke.

Source: [InsettableShape](https://developer.apple.com/documentation/swiftui/insettableshape), [StrokeBorderShapeView](https://developer.apple.com/documentation/swiftui/strokebordershapeview).

#### Illustrator and Inkscape

- Illustrator's "Use Preview Bounds" setting switches the size, the transform box and alignment from the fill edge to the stroke edge. Users who turn it on are told to set the stroke to Inside so that both agree.
- Inkscape has a "Bounding box to use" preference, visual (with the stroke) or geometric (without it).
- Both have stroke alignment: inside, center and outside.

Source: Adobe community answers, e.g., [this thread](https://community.adobe.com/t5/illustrator-discussions/include-stroke-weight-in-measurements/m-p/11837875); the [Inkscape bug tracker](https://bugs.launchpad.net/inkscape/+bug/212768). Neither is official documentation.

#### Charting libraries

- d3, Vega, Vega-Lite, ggplot2, Observable Plot and matplotlib all center the stroke on the fill edge and size the fill edge from the data. A thicker stroke never changes a bar's height (from memory).
- Vega's scene bounds add half the stroke width (more for square caps and miter joins). Vega reads these bounds to lay out axes, legends and titles, and to size the view (the layout use is from memory).
- Observable Plot's `inset` shrinks a rect's fill edge inside its band. It is spacing, not stroke alignment (from memory).

Source: [vega-scenegraph boundStroke.js](https://github.com/vega/vega/blob/main/packages/vega-scenegraph/src/bound/boundStroke.js). The rest is from memory.

#### TikZ and Graphviz

```text
\node[draw, line width=4pt] (a) {A};
% outer sep is half the line width by default,
% so a.east is on the outer edge of the border,
% and an edge drawn to (a) stops there.
```

- TikZ's `outer sep` defaults to half the line width, so "the anchors will lie exactly on the 'outside border' of the path". An edge drawn to a node stops at the stroke edge.
- Graphviz's `penwidth` is "the width of the pen ... used to draw lines and curves". Node size and edge clipping use the node's shape, not the pen (from memory).

Source: [TikZ manual, shapes](https://tikz.dev/tikz-shapes), [penwidth](https://graphviz.org/docs/attrs/penwidth/).

## What the precedent says

1.  Every system keeps the fill edge as the size the author types. A stroke never changes a shape's `w`, `h` or `r` in tldraw, Excalidraw, Figma, SVG, SwiftUI or any charting library.
2.  Most systems keep a second, stroke box, and read it per operation. Figma, SVG 2, Vega and Excalidraw's selection all do. The stroke box decides what is visible and what gets cut off.
3.  Gaps to something drawn are measured from the stroke edge. The arrow gaps in tldraw and Excalidraw and the anchors in TikZ all add half the target's stroke.
4.  Placement, alignment and snapping read the fill edge in tldraw and Excalidraw. The design tools let the author switch this to the stroke edge (Illustrator's preview bounds, Inkscape's visual box, Figma's `strokesIncludedInLayout`), and they add stroke alignment so that the two boxes can agree.
5.  Where the stroke sits is a separate setting from which box an operation reads. Figma, Illustrator, Inkscape and SwiftUI have both settings.

## Does it depend on how the stroke is used?

Yes. Each operation below wants one box, and the reasons fall into two groups. An operation that turns data into a size or a position, or lines parts up, wants the fill edge, because a style change must not move it. An operation that keeps a distance from what is drawn, or decides what is visible, wants the stroke edge.

| Operation                       | Wants       | Why, with a hard example                                                                                                                                                                                                                     |
| ------------------------------- | ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A bar's height and its baseline | fill edge   | A bar of 80 must end at 80. A highlighted bar with a 3 px stroke would otherwise show 77.                                                                                                                                                    |
| `stack` of stroked bars         | fill edge   | Stacked bars with a white 1 px stroke are the common style. With the fill edge the segments meet and the strokes overlap at the seam. With the stroke edge a gap of one stroke opens at every seam and the total no longer matches the axis. |
| `spread` spacing                | fill edge   | Josh's case of a highlighted mark. Giving one bar a thicker stroke must not push every bar after it to the right.                                                                                                                            |
| `pack` with spacing             | fill edge   | The same case in a bubble chart. Packing reads like spacing, and a selected circle with a thick stroke must not move the others.                                                                                                             |
| `Constraint.align`              | fill edge   | Aligning a stroked box and a text by their left edges should line up the edges you set, as a same-size rect and text do.                                                                                                                     |
| `enclose` padding and clearance | stroke edge | Padding is the white space you see between the outline and the member. Around a 10 px stroke, 6 px of padding from the fill edge leaves 1 px of white.                                                                                       |
| A label's offset from a mark    | stroke edge | A label 4 px from a thick-stroked dot should be 4 px from the dot you see. Label placement already does this.                                                                                                                                |
| An arrow's endpoint             | stroke edge | The arrowhead should touch the node's border, not sink half a stroke into it, as in tldraw, Excalidraw and TikZ.                                                                                                                             |
| `cut` and clipping              | fill edge   | The region a shape clips to is its area. A stroke drawn on the result is drawn on that fill edge.                                                                                                                                            |
| Hit area and tooltip            | stroke edge | A pointer on a thick border is on the mark. A margin for thin marks is a separate matter (\#849).                                                                                                                                            |
| Root canvas size                | stroke edge | Anything else cuts the stroke off at the edge, as in \#1428 and \#1335.                                                                                                                                                                      |

Josh's thought that "the ink inside should be the same but the stroke can differ" is the case of small multiples, or one highlighted mark with a thicker stroke. Every operation in the fill edge group keeps that case stable. Every operation in the stroke edge group moves by half the stroke, and only around the highlighted mark, which is the point of those operations.

## Approaches

The sketch shows one stroked bar of value 80 next to an unstroked one under each choice. It is a hand-made sketch, not a render. The dashed red line is the fill edge.

A, C, and D with a centered stroke. The fill edge is on the data, and the stroke edge hangs 5 px past it.

B. The stroke edge is on the data, so the fill edge shrinks by 5 px on each side.

D with `strokeAlign: "inside"`. The same pixels as B, but the fill edge stays on the data and the stroke is drawn inside it.

### A. One box, the fill edge

The stroke is paint only, as a CSS `outline` is. Every operation reads the fill edge, and only the canvas grows to show the stroke edge. Authors write nothing new. Enclosures around strokes and arrows into thick borders move inward by half a stroke compared with today's stroke edge cases. It fails where a distance is meant to be seen. For example, 6 px of padding around a 10 px stroke leaves 1 px of white, as in the first render, and labels would sit on strokes.

### B. One box, the stroke edge

This is the rule \#1426 started. Every operation reads the stroke edge, so a shape's data size is its stroke edge size. Authors write nothing new. Every stroked bar shrinks by one stroke, and its fill edge moves off the data edge by half a stroke. It fails in the bar chart above, where a highlighted bar with a thicker stroke shows a smaller fill edge and pushes its neighbors in a spread. A line has a fill edge of no width, so its stroke box is the whole stroke, and an axis line's position would move with its width.

### C. Two boxes, chosen per operation by a fixed table

Layout and data read the fill edge. Operations that keep a distance from what is drawn read the stroke edge: `enclose` padding and clearance, label offsets, arrow ends, hit areas and the canvas. This is what tldraw, Excalidraw, Figma, SVG 2 and Vega do. Authors write nothing new, and one sentence states the table. What moves is the enclose outlines that pad from the fill edge today (they move out by half the member's stroke), arrow ends (they stop at the stroke edge), and a pack of stroked circles on this branch (strokes overlap at spacing 0, as they do in a spread). It fails for an author who wants a stroked chain to touch at the stroke edge, who adds the stroke width to the spacing.

GoFish already has most of C. The fill box is the layout box, outlines carry their stroke width, and the canvas and labels read the stroke edge. C is finishing that table so that it depends on the operation, not on the shape.

### D. Stroke alignment as an option on the mark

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

The author picks where the stroke sits: `"inside"`, `"center"` or `"outside"`. With inside, the stroke edge is the fill edge, so both boxes agree and the question goes away for that mark. Figma, Illustrator, Inkscape and SwiftUI's `strokeBorder` work this way. It fails in three places.

- A line, an arc and text have no inside, so they keep a centered stroke and the question comes back for them.
- A thin mark loses its fill. A 3 px wide bar with a 2 px inside stroke is all stroke, and a scatter dot of radius 3 with a 3 px stroke has no fill left.
- An inside default would differ from SVG and from every charting library surveyed, so a GoFish chart would not match a d3 or Vega-Lite chart with the same numbers.

### How C and D relate, and what fixes the known bugs

C and D compose. D decides where the stroke edge sits relative to the fill edge, and C decides which of the two boxes an operation reads. With D's inside, the two boxes are equal, so C's table gives the same answer for both groups. Neither replaces the other, so D can be added later without changing C.

C removes all three inconsistencies. Pack and spread both read the fill edge. Enclose padding reads the stroke edge for every member and every outline shape. For \#1428, a spread already claims the stroke edge at its two ends and the fill edge between parts, which is C's rule. The fix is to hand a part that fills its room the room less its overhang, so that its stroke edge, not its fill edge, fills the room. B also removes both, but moves every stroked bar. A removes the enclose inconsistency the other way and leaves \#1428 for the same fix as C. D fixes neither, because the default stays centered.

## Where the line is <span class="new">new</span>

### What Josh wrote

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
- In a grouped bar chart the stroke edges touch, and in a histogram the fill edges touch.
- A highlighted bar takes more room by default, perhaps with a way to turn that off.

On round 2's line, that the unit decides, he wrote this.

> also consider whether data vs pixels is a useful distinction here although I could imagine we add data-driven stroke width at some point so maybe not
>
> but it seems like it could also be related to embedding b/c eg maybe you have a data-driven stroke width but the stroke is not embedded

### Naming the two edges <span class="new">proposed</span>

Josh also wrote this about the names of round 1.

> yeah I'm not convinced that path and ink are good names. path is very ambiguous at least. ink is ok, but I'm not convinced by it yet either

| Pair                 | Precedent                                                                                                                                                                                                                                                               | Already means something in GoFish?                                                                                            | As an option value                                                  |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| path, ink            | "ink" in Pango's ink rectangle and CSS "ink overflow" (from memory). No system names a box "path".                                                                                                                                                                      | `path` is a public export (the path helpers), the SVG `<path>`, and the route an arrow takes                                  | `{ between: "path" }` reads as a route                              |
| fill box, stroke box | CSS `transform-box` and `clip-path` keywords `fill-box` and `stroke-box`. SVG 2 "object bounding box", "the bounding box that contains only an element's geometric shape", and "stroke bounding box", which adds "its stroke shape". SVG 2 `getBBox({ fill, stroke })`. | `fill` and `stroke` are the paint options on every mark, and the boxes are what that paint covers, so the meaning is the same | `{ stroke: false }` or `{ box: "fill" }`                            |
| geometric, visual    | Inkscape's geometric and visual bounding box. Illustrator's `geometricBounds` and `visibleBounds` (from memory). Figma's bounding box and render bounds.                                                                                                                | free in the public API                                                                                                        | `{ box: "visual" }`, but "visual" also takes in shadows and markers |
| shape, paint         | none for boxes                                                                                                                                                                                                                                                          | `Shape` is the family of enclosure outlines                                                                                   | unclear                                                             |
| logical, ink         | Pango's logical and ink rectangles (from memory)                                                                                                                                                                                                                        | free                                                                                                                          | "logical" means a text advance, not a shape's geometry              |

tldraw calls its extent the shape's geometry and Excalidraw its element bounds, with an `includeStroke` flag (from the source read in round 1). I recommend fill box and stroke box, with fill edge and stroke edge for the edges themselves, because two web standards use them for exactly this and they reuse the paint words a GoFish author already writes. The runner-up is geometric and visual, from the design tools. "Path" fails because it already names three other things. The rest of this page uses the recommended names, which are proposed, not decided.

The line below needs one more word, for what a size or a position belongs to. Round 3's brief called it the body. "Body" already names what a `createMark` function returns, so it would mean two things. I recommend **geometry**, defined in the [Terms](#terms). GoFish uses it already (`GoFishNode.geometry()` reports a node's box, enclosing circle and outline), and so do SVG 2 ("geometric shape"), tldraw (a shape's geometry) and Illustrator (`geometricBounds`, from memory). The fill box is the box of a shape's geometry. The brief also said that for a mark that is only a stroke the stroke is the body. Case 9 shows that is not needed: an unfilled rect still has its four sides as its geometry, and a line has geometry with no width, so a gap next to either reads its stroke because the stroke is all that is painted there.

### The line: what the option is

**A size or a position reads the mark's geometry. A gap reads what is painted.**

- A size or a position is `w`, `h`, `r`, `x`, `y`, `cx`, `cy`, the amounts a `stack` adds up, the bins a `partition` places, alignment and baselines, and a tile's area. These read the fill edge, whether they come from data or are typed in pixels.
- A gap is the `spacing` of `spread`, `pack` and `tile`, `enclose` padding and clearance, a label's offset, an arrow's gap, and the canvas margin. A gap is about what a person sees, so it is measured between stroke edges.
- It works per axis, so bars in a spread along x keep their gap between stroke edges on x, and their heights on y read the fill edge.

It replaces round 2's line, "a quantity on a data scale reads the fill edge, a distance in pixels reads the stroke edge". The unit was only a stand-in for what the option is, and it fails three ways.

- It needed an exception for sizes typed in pixels, e.g., `w: 20`, which are pixels and still read the fill edge.
- A stroke width from data would make the stroke data, and the unit would then say nothing about where it goes. Josh named this case.
- A spacing can be in the space's units, e.g., the spacing of 0.2 between wedges in the polar render below, which is an angle. The unit would call it data, but it is still a gap.

In all nine cases below both wordings give the same picture except case 8, where the unit gave two answers and the new line gives one. In case 7 they give the same picture for different reasons.

The engine tells sizes from gaps by the operator, not by looking at the data. A histogram made with `partition` places bins, which are positions, so its fill edges touch. A row of bins made with `spread` keeps a gap, so its stroke edges touch. The stories make histograms both ways, about 13 with `spread` over a binned key (e.g., the Vega-Lite histogram, with `spacing: 1`) and about 13 with `partition`. None of them has a stroke.

| Josh's point                                                 | What the option is                                        |
| ------------------------------------------------------------ | --------------------------------------------------------- |
| `enclose` goes around the stroke edge                        | yes, padding is a gap                                     |
| `stack` ignores the stroke                                   | yes, the amounts are sizes                                |
| `spread` behaves like `pack`                                 | yes, both keep a gap between stroke edges                 |
| grouped bars touch at stroke edge, a histogram at fill edges | yes, a `spread` keeps a gap and a `partition` places bins |
| a highlighted bar takes more room                            | yes, along the spread; nothing moves along the data axis  |

The cases below test the line. Each is a render of today's behavior with its code above it, and where the picture would change, a stand-in. A stand-in is a variant written on today's API that draws what the rule would draw, by adding the stroke width to a spacing or a padding. The renders are on the `withbounds-prototype` branch, where a circle's enclosing circle includes its stroke, so `pack` keeps circles' stroke edges apart and `Shape.spine()` pads from a circle's stroke edge. On `main` both read the fill edge. Every other render is the same on `main`.

| Case                                   | Operation             | What the option is (size, position, or gap)           | Reads                                             | Today                                                      | Changes?                        |
| -------------------------------------- | --------------------- | ----------------------------------------------------- | ------------------------------------------------- | ---------------------------------------------------------- | ------------------------------- |
| 1a. Histogram                          | `partition` over bins | position                                              | fill edge                                         | fill edge                                                  | no                              |
| 1b. Grouped bars, spacing 0            | `spread`              | gap                                                   | stroke edge                                       | fill edge                                                  | yes, the stroke edges touch     |
| 2\. Stacked bars                       | `stack`               | size                                                  | fill edge                                         | fill edge                                                  | no                              |
| 3\. Circles, spacing 0                 | `pack`, `spread`      | gap                                                   | stroke edge                                       | pack stroke edge here, fill edge on main; spread fill edge | yes, the spread                 |
| 4\. Highlighted bar                    | `spread`              | gap on x, size on y                                   | stroke edge on x, fill edge on y                  | fill edge                                                  | yes, the neighbors move on x    |
| 5\. Enclosure                          | `enclose` padding     | gap                                                   | stroke edge                                       | depends on the shape                                       | yes, for rects and box outlines |
| 6\. Scatter                            | positions on a scale  | position                                              | center                                            | center                                                     | no                              |
| 7\. Child that fills its room (\#1428) | room in a `spread`    | gap between parts and at the canvas; the rest is size | stroke edge for the gaps                          | bug, drawn past the canvas                                 | yes, a fix                      |
| 8\. Treemap with spacing               | `tile`                | size (area), gap (spacing)                            | fill edge for area, stroke edge for the gap       | fill edge, drawn past the canvas                           | yes, see below                  |
| 9\. Marks that are only a stroke       | `spread`, `stack`     | gap in the spread, size in the stack                  | stroke edge in the spread, fill edge in the stack | fill edge in both                                          | yes, the spread                 |

### 1\. Histogram and grouped bars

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

_1a. Today, here and on main, and the same under the rule. The bin edges are data, so the fill edges touch at 2, 3 and 4 and the two strokes on each edge lie on one line._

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

_1b. Today, here and on main. The fill edges of x and y touch, so their strokes overlap._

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

### 2\. Stacked bars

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

![Today, here and on main, and the same under the rule. The fill edges meet at 30 and 70 and the top fill edge ends at 90 on the axis.](img/sb-stack-stroked.png)

### 3\. Circles in pack and in spread with spacing 0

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

_Today on this branch. The pack touches at the stroke edge and the spread at the fill edge. On main both touch at the fill edge._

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

### 4\. A highlighted bar

```js
spread({ dir: "x", spacing: 16, alignment: "end" }, [
  rect({ w: 40, h: 80, fill: "#cfe0f1" }),
  rect({ w: 40, h: 80, ...ink }),
  rect({ w: 40, h: 80, fill: "#cfe0f1" }),
]).render(container, { w: 200, h: 120 });
```

![Three bars, the middle stroked, spaced by fill edge](img/sb-baseline.png)

_Today, here and on main. The fill edges are 16 px apart, so the stroked bar's stroke edge comes 5 px closer to each neighbor._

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

### A toggle <span class="new">proposed</span>

Josh suggested where a toggle could live.

> one possibility is that we put this option on the spacing parameter alongside pitch, contour, etc or inside like spacing.box() or something

It fits there, because the `Spacing` family already says between what a spacing is measured. `Spacing.box(gap)` measures between the facing edges of the parts' boxes, and `Spacing.pitch(distance, { at })` measures between the same point on each part. Both exist today. `Spacing.contour`, between outlines, is only proposed (the optical spacing page). Between stroke edges or between fill edges is the same kind of choice, so it belongs on the spacing, not on the mark.

```js
// Proposed, not built. The highlighted bar of case 4 with
// its neighbors kept still: 16 px between fill edges.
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

- A bare number stays sugar for `Spacing.box(n)`, which is `Spacing.box(n, { stroke: true })`, so the box is the stroke box. The name `stroke` is SVG 2's, whose `getBBox({ stroke: true })` adds the stroke to the box. CSS would spell the same choice `{ box: "fill" }`, after its `fill-box` keyword.
- A separate member such as `Spacing.path(8)` would be a preset of `box` with one option fixed, which the preset rule allows, but `path` already names GoFish's path helpers and the SVG path, so the option is the better spelling.
- `pitch` at a part's middle or baseline needs no option, because a centered stroke does not move those points. At a part's start or end it would take the same option as `box`, and so would `atLeast`.
- It reaches `spread` and `Constraint.distribute`, which take a `Spacing`. `pack`'s `spacing` is a plain number today, so it would have to take a `Spacing` first. `tile` does not need it if its cells read the fill edge (case 8). `enclose` padding and clearance and a label's offset are not a `Spacing`, and they do not need a toggle, because Josh's fixed point is that an enclosure goes around the stroke edge.

I recommend the stroke edge as the default now, and adding the option when a real example needs it.

### 5\. enclose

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

![Four enclosures, three padded from the fill edge](img/sb-enclose-padding.png)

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

### 6\. Scatter positions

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

### 7\. A child that fills its room (\#1428)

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

_Stand-in for the rule. Each stroke edge fills its room, so each fill edge is the room less one stroke, and the stroke edges are 12 px apart._

### 8\. tile with spacing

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

_Today, here and on main. The fill edges are 8 px apart, so the strokes overlap by 2 px in each gap. The stroke edge is drawn 5 px past the canvas on every side._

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

_Stand-in for a gap between stroke edges. Every fill edge shrinks by one stroke, so the smallest tile is almost all stroke._

Under round 2's line this case had two answers. Under the new line it has one: a tile's area is a size, so it reads the fill edge, and the spacing is a gap, so it is between stroke edges. The stand-in draws that, and the arithmetic says what it costs. The data shares are 50, 25, 16.7 and 8.3%. Today, with fill edges 8 px apart, the fill areas are 52.9, 25, 15.6 and 6.5% of the total, because d3 takes the gap out of each cell after it splits the canvas by value. With the stroke added to every gap the smallest fill is 3.8%, under half its share. So the fills can sit between gaps measured at the stroke edge, and they carry area as closely as d3 lets them today, which is worse for small cells. Exact areas would need the split to happen after the gaps come out. A row layout can do that, and a squarified one cannot exactly, because a gap removes area in proportion to a cell's other side. The stand-in also still draws 5 px past the canvas, because the canvas margin must move in by half a stroke as in case 7.

Issue \#1406 offers the other reading: `tile` glues its parts into one space, as `stack` does, so its gap is an inset of each cell and the cells read the fill edge, as today. That reading keeps the areas closer and treats a tile's spacing as part of the size, not as a gap. The new line favors the gap, and \#1406 decides what a tile's spacing is.

### 9\. Marks that are only a stroke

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

_Today, here and on main. In the spread (left) the fill edges are 10 px apart, so the 8 and 16 px strokes overlap. In the stack (right) the fill edges meet and the strokes overlap across them._

- Today `spread` and `stack` read the fill edge for an unfilled rect, as for a filled one. Round 1 found that `enclose` reads the stroke edge for lines and unfilled rings, so the same mark is measured two ways today. A line in a spread is the same: rects of height 0 with spacing 10 put their center lines 10 px apart, so a 16 px stroke covers its neighbor.
- Under the new line the spread keeps 10 px between stroke edges, so the gaps there would grow by 5 and 12 px. The stack's amounts are sizes, so the stack is unchanged and the strokes overhang the cut, as in case 2.
- The public API has no stroke width from data today. On every mark, `strokeWidth` is a plain number in pixels (`paint` in `descriptors.ts`), not a channel.
- If it had one, as in Minard's map of the march on Moscow or a flow map, the width would be a size on its own scale (troops), drawn as paint on a path whose positions are on the map. A gap next to such a line would still be measured from what is painted, so the new line covers it, where the unit would have called the width data and read the fill edge.

### Is this the embedding question? <span class="new">new</span>

In GoFish an axis of a mark is **embedded** when its extent is a length of the coordinate space: it takes room on the scale, and under a coordinate transform it bends, so a bar becomes a wedge. An axis that is not embedded is drawn at a point at its pixel size, as a scatter dot is, even when its size comes from data. Users do not set it. The engine derives it (`resolveEmbedding` in `_node.ts`) from relations that must still hold after the transform, e.g., a chain in a `spread` or `stack` fixes both edges of each part.

The candidate is this: an embedded stroke is part of the mark's extent in the space, and a stroke that is not embedded is paint placed on the edge. Josh's example fits it: a stroke width from data need not be embedded, just as a dot's `r` from data is not. The test is a coordinate transform, where a pixel is no longer a fixed amount of the space.

```js
// The embedding test: a 10 px stroke in a polar space.
// Left: wedges stacked along the angle.
chart(
  [
    { k: "a", v: 3 },
    { k: "b", v: 2 },
    { k: "c", v: 1 },
  ],
  { coord: Coord.clock(), w: 180, h: 180 }
)
  .flow(stack({ by: "k", dir: "x" }))
  .mark(rect({ w: "v", ...ink }));

// Right: bars spread apart along the angle. The spread fixes both
// edges of each bar, so a width of 1.2 and a spacing of 0.2 are angles.
layer({ coord: Coord.clock(), w: 180, h: 180 }, [
  spread(
    { dir: "x", spacing: 0.2, alignment: "start" },
    [5, 8, 3, 6].map((h) => rect({ w: 1.2, h: v(h), ...ink }))
  ),
]);
```

![A pie of three wedges and four bars spread around the angle, each with a 10 px stroke that keeps its width and overlaps its neighbors near the center](img/sb-polar-stroke.png)

_Today, here and on main. The stroke follows each wedge's bent edge but keeps a 10 px width everywhere. In the pie the strokes of neighbors lie on one line, as in a histogram. In the spread the 0.2 radian gap between fill edges is about 17 px wide at the rim and 0 at the center, so the strokes cover it near the center._

- The stroke is not embedded today, and a stroke in pixels cannot be. Half a 10 px stroke at radius _r_ is an angle of 5 / _r_, which changes along the edge, so the stroke edge of a wedge is not a wedge. To keep a gap in radians between stroke edges the engine would have to convert pixels to angles at each radius, and no single angle does it. This is the wall, and it shows which framing is basic.
- Embedding decides what a size and a position are, which is the extent of the geometry, the fill edge. A stroke is never part of it, so the embedding question has one answer for strokes, "no", and does not draw the line on its own.
- The gap rule is about pixels on the screen. It applies where a gap is in pixels, between marks drawn flat or on a linear axis, where a pixel is a fixed amount of the space and the overhang can be added to the gap. A gap in the space's own units, such as the spread's 0.2 radians, is embedded, and an embedded gap can only be between embedded edges, which are fill edges.

| Case                              | Stroke embedded?                     | Gap embedded?                | Same as the gap rule?                  |
| --------------------------------- | ------------------------------------ | ---------------------------- | -------------------------------------- |
| 1a, 2. partition, stack           | no, it overhangs                     | no gap                       | yes                                    |
| 1b, 3, 4. spread on a linear axis | no                                   | no, pixels                   | yes, a pixel gap reads the stroke edge |
| 3\. pack                          | no, circles are points               | no, pixels                   | yes                                    |
| 5\. enclose                       | no                                   | no, drawn around the picture | yes                                    |
| 6\. scatter                       | no, a point                          | no gap                       | yes                                    |
| 7, 8. room, tile                  | no                                   | no, pixels                   | yes                                    |
| 9\. stroke only                   | no, a line has no width in the space | no, pixels                   | yes                                    |
| polar spread                      | no                                   | yes, radians                 | the gap rule must give way: fill edges |

So they are two questions, and embedding is the more basic. It says the stroke is always paint and every size, position and embedded gap reads the fill edge. The gap rule adds one thing embedding does not say: a gap in pixels is measured from what is painted. That only makes sense where the gap is in pixels. This partly confirms the guess that the gap rule is what embedding gives on linear axes: embedding allows it there but does not derive it, since embedding alone would put every gap between fill edges. Undecided: whether a stroke width from data should ever be embedded (a Minard band whose width is on the map's own scale is a filled area, not a stroke), and what a spread whose spacing is in pixels does in a polar space, where today a plain number along the angle is an angle.

### What the cases show

- "A size or a position reads the geometry, a gap reads what is painted" holds in all nine cases and matches Josh's expectations for grouped bars, histograms and the highlighted bar. It needs no exception for pixel sizes and does not depend on where a stroke width comes from.
- It is the rule for gaps in pixels. A gap in the space's units, which only an embedded spread has, reads the fill edge, because a stroke in pixels cannot be embedded.
- Its costs are a doubled border where stroked parts of a spread touch, which an author undoes with a negative spacing, the highlighted bar, which moves its neighbors along the spread, and smaller fills in a stroked treemap. About ten existing stories would move by a stroke width per gap.
- The alternative line, that a stroke never moves a sibling (spread and pack read the fill edge, only operations around one mark read the stroke edge), holds too, and keeps the highlighted bar still. It fails Josh's expectation for grouped bars and the highlighted bar. Making `strokeAlign: "inside"` the default instead would remove the question for closed shapes, but not for lines and text, which have no inside. A thin bar or a small dot would be all stroke, and it would change the pixels of about 58 stroked marks in 35 of the 150 story files.

## Recommendation

**C, with the line drawn by what the option is. A size or a position reads the mark's geometry (the fill edge), and a gap in pixels reads what is painted (the stroke edge).** A stroke in pixels is never embedded, so a gap in the space's own units (an angle in a polar spread) reads the fill edge. On 2026-12-07 Josh agreed with the direction (fill edge for layout, stroke edge for kept distances) <span class="decided">decided</span>. He then said that he expects the stroke edges of grouped bars to touch, the fill edges of a histogram to touch, and a highlighted bar to take more room. The rest goes back to him with this section.

- The fill edge side is a mark's size and position, from data or in pixels, `stack`, `partition`, a tile's area, alignment and axes. The stroke edge side is the spacing of `spread`, `pack` and `tile`, `Overlap.separate()`, `enclose` padding and clearance, a label's offset, an arrow's end, a hit area, and the room or canvas that a graphic must fit in.
- An author can state the rule in one sentence and predict every case from it, and it depends on the operator, not on the shape kind. Today's behavior depends on the shape kind, which is a hidden condition an author has to model.
- Every default reads as sugar for something the author can write. A spread with `spacing: 0` of parts with a 10 px stroke places the fill edges 10 px apart, which is the same as today's `spacing: 10`.
- A text with a halo behaves as a same-size rect with a stroke does. The text box is placed, and the halo is part of the stroke edge. Labels already pad by the halo this way.

The runner-up is "a stroke never moves a sibling". It would be the better pick if a highlighted mark should never move its neighbors, which is also Figma's default. A toggle can come later, as `Spacing.box(n, { stroke: false })`, when a real example needs it.

**What this means for \#1426 now.**

- Take the stroke change out of \#1426, so that its other three fixes (pack fits its box, enclose draws inside its box, and a circle with a data position and a data size spans an interval) land on their own.
- Make the table uniform in one follow-up change. In it, the spacing of `spread` and `pack` and `enclose` padding read the stroke edge for every shape kind, arrows end at the stroke edge, and \#1428 is fixed by having a filling part's stroke edge fill its room.

## Questions

1.  Is this the line you want: a size or a position reads the mark's geometry, and a gap in pixels reads what is painted, with a stroke in pixels never embedded, so a gap in the space's units (an angle in polar) reads the fill edge? Recommended: yes.
2.  Should the names be geometry for what sizes and positions read, and fill box and stroke box (fill edge and stroke edge) for the two boxes of a filled shape? Recommended: yes.
3.  In a treemap, is the spacing a gap between stroke edges, with the fills keeping their area as closely as d3 does today (the smallest cell falls from 6.5 to 3.8% in the test), or an inset of each cell that reads the fill edge, as \#1406 suggests? Recommended: a gap, decided together with \#1406.

## Related issues

- \#1426, the PR this came from, with four engine fixes. One of them makes a circle's enclosing circle include its stroke.
- \#1428, a stroked shape that fills its room draws its stroke past the room.
- \#1173, stroke width is not counted in any shape's box. Its option 2, a separate stroke box, is approach C.
- \#1372, the overhang is one number for every side, and partition cells leave their children's strokes out of the root's claim.
- \#1335, the top of the croissant chart is clipped by its stroke.
- \#1297, a painted `intersect` is exact only with no stroke.
- \#1425, replacing the sampled claim behind pack's fitted size.
- \#967, pack fits the size it is given (which \#1426 closes).
- \#849, hover on thin marks needs a hit radius.
- \#1196, visual effects that keep the layout exact, which is stroke edge that is drawn but never laid out.
