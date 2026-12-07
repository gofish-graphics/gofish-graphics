# Does a shape's stroke count in its size?

This page splits one question out of the review of PR \#1426 (four engine fixes ported from the custom layouts prototype). It is a survey of what other systems do and of the choices GoFish has, with one recommendation. Nothing here is built. The renders are from the `withbounds-prototype` branch, which has the stroke change from \#1426.

## Summary

- Almost every system surveyed keeps two boxes. One is the path box, which sizes, places and aligns a shape. The other is the ink box, which adds the stroke and decides what is visible. Each operation reads one of them. Where the stroke sits (inside, centered or outside the path) is a separate setting.
- GoFish already has both boxes. Layout reads the path, and the canvas, labels and some `enclose` shapes read the ink. The problem is that the choice differs by shape, not by operation.
- The recommendation is one rule. Layout reads the path, and a distance kept from what is drawn (padding, an arrow's gap, a label, the canvas) reads the ink. For \#1426, take the stroke change out so its other three fixes land, and make the rule uniform in its own change.

## How it came up

PR \#1426 made a circle report its stroke as part of its geometry. So an `enclose` with `padding: 6` around a circle with `r: 9, strokeWidth: 1.5` moved its outline out by 0.75 px. Before, the outline was 6 px from the circle's path. After, it was 6 px from its ink. Then it turned out that the shapes disagree, which the first render below shows. Issue \#1428 is a related bug, where stroked shapes that fill a `spread` are drawn past the canvas.

Josh first decided (2026-12-04) "Yes, geometry is the ink" for circles, then (2026-12-07) picked extending it to rects, and then wrote:

> hmm... I'm curious about the precedent for including the stroke in size or not and whether it depends on how the stroke is being used. eg what does tldraw or excalidraw do? b/c like maybe the stroke shouldn't matter for some computations where the ink inside should be the same but the stroke can differ but maybe not. I'm really unsure. it's possible this issue has a bigger scope than I realize

## Terms

- Path  
  The path is the outline of a shape's geometry, e.g., the four sides of a rect that is 40 by 80, or the circle of radius 25.
- Stroke  
  The stroke is the line drawn along the path. In SVG and in GoFish today it is centered on the path, so half its width is outside the path and half is inside.
- Ink  
  The ink is everything drawn, which is the fill plus the stroke. A rect with a 40 px path and a 4 px centered stroke has 44 px of ink.
- Path box and ink box  
  The path box is the smallest box around the path. The ink box is the smallest box around the ink.
- Overhang  
  The overhang is how far the ink reaches past the path, which is half the stroke width for a centered stroke.
- Reported geometry  
  The reported geometry is what a node tells other operations about its shape: its box, its enclosing circle and its outline (`GoFishNode.geometry()`).

## What GoFish does today

Every render below uses a 10 px stroke that is half transparent, so you can see the path where the darker inner half of the stroke meets the lighter outer half. The images are shown at twice their size.

```js
// Shared by the renders below. The stroke is 10 px and half
// transparent, so the path is where the darker inner half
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

_The same `padding: 6` four times. From left to right, `Shape.box()` around a rect, `Shape.blob()` around a rect and `Shape.box()` around a circle all pad from the path, so the red outline is 1 px from the ink. `Shape.spine()` around a circle pads from the ink, so its outline is 11 px from the path._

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

![Packed circles touching at their ink, and spread circles whose strokes overlap](img/sb-touching.png)

_Both have spacing 0. The `pack` on the left places the circles so that their ink touches. The `spread` on the right places them so that their paths touch, so their strokes overlap by 10 px (the darker bands)._

```js
spread({ dir: "x", spacing: 16, alignment: "end" }, [
  rect({ w: 40, h: 80, fill: "#cfe0f1" }),
  rect({ w: 40, h: 80, ...ink }),
  rect({ w: 40, h: 80, fill: "#cfe0f1" }),
]).render(container, { w: 200, h: 120 });
```

![Three bars of height 80, the middle one stroked](img/sb-baseline.png)

_All three paths are 80 px tall and end on the same baseline. The stroked bar's ink reaches 5 px below the baseline and 5 px above the value. A thicker stroke does not change the value it shows._

```js
// Issue #1428. Three stroked rects that fill a spread.
spread(
  { dir: "x", spacing: 12 },
  [1, 2, 3].map(() => rect({ h: 40, ...ink }))
).render(container, { w: 360, h: 70 });
```

![Three stroked rects, the last cut off at the canvas edge](img/sb-fills-room.png)

_Issue \#1428. The spread counts the overhang at its two outer ends, then hands each rect a room that includes its overhang. The rect fills that room with its path, so its ink is one stroke wider than the room. The render warns that it draws 5 px before the canvas and 25 px after it._

The table is from reading the code, on main unless the row says otherwise. The pack, enclose and spread rows are also in the renders above. Petal, region and band were read, not rendered.

| Operation                                  | Reads                                                                                                                                      | Where in the code                                                             |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------- |
| Layout box, align, axes, other constraints | path                                                                                                                                       | `geometry().box` is `boxOfDims(intrinsicDims)`, the same object layout places |
| Claims in `spread` and `stack`             | ink at the two outer ends, path between parts                                                                                              | `claimedOverhang`, `padExtent` (\#1428)                                       |
| `pack`, `Overlap.separate()`               | path on main for every shape; ink for a circle on this branch, and ink for an enclosure's own circle                                       | `enclosingCircle(p.geometry())`                                               |
| `enclose` blob, fillet, spine, oval        | ink around lines and unfilled rings; path around rects, polygons, bands and filled shapes; a circle is path on main and ink on this branch | member outlines, which carry their stroke `width`                             |
| `enclose` `Shape.box()`                    | path                                                                                                                                       | member `dims`                                                                 |
| Arrows, `connect`                          | path                                                                                                                                       | endpoint `dims`                                                               |
| Labels avoiding marks                      | ink                                                                                                                                        | fill area plus stroke bands (`labels/collide.ts`)                             |
| Tooltips                                   | path                                                                                                                                       | outline points or `dims`                                                      |
| `cut`, Porter-Duff operators               | path                                                                                                                                       | exact only when the operand has no stroke (\#1297)                            |
| Root canvas size                           | ink                                                                                                                                        | `strokeOverhang` in `gofish.tsx`                                              |

So GoFish already keeps two boxes. The path box is the layout box. The ink is carried by each outline's stroke `width`, by `strokeOverhang`, and by an enclosing circle where a shape adds it. The three inconsistencies are these.

1.  `enclose` pads from the ink around some shapes and from the path around others, depending on the shape kind of the member and of the outline.
2.  `pack` keeps circles' ink apart, and `spread` keeps their paths apart, at the same spacing.
3.  A `spread` counts ink at its ends but hands each part a room that a part fills with its path (\#1428).

## What other systems do

Each card says what the system's size means, whether the stroke counts, where the stroke is drawn, and which operations use which box. A card marked "from memory" has a claim I could not load from a source.

#### tldraw

- A shape's `w` and `h` are its path. The rectangle and ellipse paths span exactly 0 to `w` and 0 to `h`, and the stroke width does not enter them.
- `getGeometry` is used "for hit testing, selection bounds, snapping, and arrow bindings", so all of these read the path. Hit testing adds a margin instead.
- A bound arrow stops short of its target by a fixed offset plus half the arrow's stroke plus half the target's stroke, so the gap is measured between inks.

Source: [getGeoShapePath.ts](https://github.com/tldraw/tldraw/blob/main/packages/tldraw/src/lib/shapes/geo/getGeoShapePath.ts), [straight-arrow.ts](https://github.com/tldraw/tldraw/blob/main/packages/tldraw/src/lib/shapes/arrow/straight-arrow.ts), [docs](https://tldraw.dev/examples/shape-with-geometry).

#### Excalidraw

- An element's `width` and `height` are its path. `getElementAbsoluteCoords` and `getCommonBounds` have no stroke term, and alignment reads `getCommonBoundingBox`, which is built on them.
- An arrow's binding gap is 5 px plus half the target's stroke. The code says "gaps exclude element strokeWidth", so the gap is from the ink.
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

- SVG 2's `getBBox` takes options whose defaults are `fill = true` and `stroke = false`, so the default box is the path.
- Strokes are centered on the path, with no inside or outside option. `paint-order` only says whether the fill or the stroke is painted first (from memory).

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
- "Outlines don't take up space, so they don't affect the layout of the document in any way." The same holds for `box-shadow`, which is ink overflow, not layout overflow (from memory).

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

- Illustrator's "Use Preview Bounds" setting switches the size, the transform box and alignment from the path to the ink. Users who turn it on are told to set the stroke to Inside so that both agree.
- Inkscape has a "Bounding box to use" preference, visual (with the stroke) or geometric (without it).
- Both have stroke alignment: inside, center and outside.

Source: Adobe community answers, e.g., [this thread](https://community.adobe.com/t5/illustrator-discussions/include-stroke-weight-in-measurements/m-p/11837875); the [Inkscape bug tracker](https://bugs.launchpad.net/inkscape/+bug/212768). Neither is official documentation.

#### Charting libraries

- d3, Vega, Vega-Lite, ggplot2, Observable Plot and matplotlib all center the stroke on the path and size the path from the data. A thicker stroke never changes a bar's height (from memory).
- Vega's scene bounds add half the stroke width (more for square caps and miter joins). Vega reads these bounds to lay out axes, legends and titles, and to size the view (the layout use is from memory).
- Observable Plot's `inset` shrinks a rect's path inside its band. It is spacing, not stroke alignment (from memory).

Source: [vega-scenegraph boundStroke.js](https://github.com/vega/vega/blob/main/packages/vega-scenegraph/src/bound/boundStroke.js). The rest is from memory.

#### TikZ and Graphviz

```text
\node[draw, line width=4pt] (a) {A};
% outer sep is half the line width by default,
% so a.east is on the outer edge of the border,
% and an edge drawn to (a) stops there.
```

- TikZ's `outer sep` defaults to half the line width, so "the anchors will lie exactly on the 'outside border' of the path". An edge drawn to a node stops at the ink.
- Graphviz's `penwidth` is "the width of the pen ... used to draw lines and curves". Node size and edge clipping use the node's shape, not the pen (from memory).

Source: [TikZ manual, shapes](https://tikz.dev/tikz-shapes), [penwidth](https://graphviz.org/docs/attrs/penwidth/).

## What the precedent says

1.  Every system keeps the path as the size the author types. A stroke never changes a shape's `w`, `h` or `r` in tldraw, Excalidraw, Figma, SVG, SwiftUI or any charting library.
2.  Most systems keep a second, ink box, and read it per operation. Figma, SVG 2, Vega and Excalidraw's selection all do. The ink box decides what is visible and what gets cut off.
3.  Gaps to something drawn are measured from the ink. The arrow gaps in tldraw and Excalidraw and the anchors in TikZ all add half the target's stroke.
4.  Placement, alignment and snapping read the path in tldraw and Excalidraw. The design tools let the author switch this to the ink (Illustrator's preview bounds, Inkscape's visual box, Figma's `strokesIncludedInLayout`), and they add stroke alignment so that the two boxes can agree.
5.  Where the stroke sits is a separate setting from which box an operation reads. Figma, Illustrator, Inkscape and SwiftUI have both settings.

## Does it depend on how the stroke is used?

Yes. Each operation below wants one box, and the reasons fall into two groups. An operation that turns data into a size or a position, or lines parts up, wants the path, because a style change must not move it. An operation that keeps a distance from what is drawn, or decides what is visible, wants the ink.

| Operation                       | Wants | Why, with a hard example                                                                                                                                                                                                        |
| ------------------------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A bar's height and its baseline | path  | A bar of 80 must end at 80. A highlighted bar with a 3 px stroke would otherwise show 77.                                                                                                                                       |
| `stack` of stroked bars         | path  | Stacked bars with a white 1 px stroke are the common style. With the path the segments meet and the strokes overlap at the seam. With the ink a gap of one stroke opens at every seam and the total no longer matches the axis. |
| `spread` spacing                | path  | Josh's case of a highlighted mark. Giving one bar a thicker stroke must not push every bar after it to the right.                                                                                                               |
| `pack` with spacing             | path  | The same case in a bubble chart. Packing reads like spacing, and a selected circle with a thick stroke must not move the others.                                                                                                |
| `Constraint.align`              | path  | Aligning a stroked box and a text by their left edges should line up the edges you set, as a same-size rect and text do.                                                                                                        |
| `enclose` padding and clearance | ink   | Padding is the white space you see between the outline and the member. Around a 10 px stroke, 6 px of padding from the path leaves 1 px of white.                                                                               |
| A label's offset from a mark    | ink   | A label 4 px from a thick-stroked dot should be 4 px from the dot you see. Label placement already does this.                                                                                                                   |
| An arrow's endpoint             | ink   | The arrowhead should touch the node's border, not sink half a stroke into it, as in tldraw, Excalidraw and TikZ.                                                                                                                |
| `cut` and clipping              | path  | The region a shape clips to is its area. A stroke drawn on the result is drawn on that path.                                                                                                                                    |
| Hit area and tooltip            | ink   | A pointer on a thick border is on the mark. A margin for thin marks is a separate matter (\#849).                                                                                                                               |
| Root canvas size                | ink   | Anything else cuts the ink off at the edge, as in \#1428 and \#1335.                                                                                                                                                            |

Josh's thought that "the ink inside should be the same but the stroke can differ" is the case of small multiples, or one highlighted mark with a thicker stroke. Every operation in the path group keeps that case stable. Every operation in the ink group moves by half the stroke, and only around the highlighted mark, which is the point of those operations.

## Approaches

The sketch shows one stroked bar of value 80 next to an unstroked one under each choice. It is a hand-made sketch, not a render. The dashed red line is the path.

A, C, and D with a centered stroke. The path is on the data, and the ink hangs 5 px past it.

B. The ink is on the data, so the path shrinks by 5 px on each side.

D with `strokeAlign: "inside"`. The same pixels as B, but the path stays on the data and the stroke is drawn inside it.

### A. One box, the path

The stroke is paint only, as a CSS `outline` is. Every operation reads the path, and only the canvas grows to show the ink. Authors write nothing new. Enclosures around strokes and arrows into thick borders move inward by half a stroke compared with today's ink cases. It fails where a distance is meant to be seen. For example, 6 px of padding around a 10 px stroke leaves 1 px of white, as in the first render, and labels would sit on strokes.

### B. One box, the ink

This is the rule \#1426 started. Every operation reads the ink, so a shape's data size is its ink size. Authors write nothing new. Every stroked bar shrinks by one stroke, and its path moves off the data edge by half a stroke. It fails in the bar chart above, where a highlighted bar with a thicker stroke shows a smaller path and pushes its neighbors in a spread. A line has a path of no width, so its ink box is the whole stroke, and an axis line's position would move with its width.

### C. Two boxes, chosen per operation by a fixed table

Layout and data read the path. Operations that keep a distance from what is drawn read the ink: `enclose` padding and clearance, label offsets, arrow ends, hit areas and the canvas. This is what tldraw, Excalidraw, Figma, SVG 2 and Vega do. Authors write nothing new, and one sentence states the table. What moves is the enclose outlines that pad from the path today (they move out by half the member's stroke), arrow ends (they stop at the ink), and a pack of stroked circles on this branch (strokes overlap at spacing 0, as they do in a spread). It fails for an author who wants a stroked chain to touch at the ink, who adds the stroke width to the spacing.

GoFish already has most of C. The path box is the layout box, outlines carry their stroke width, and the canvas and labels read the ink. C is finishing that table so that it depends on the operation, not on the shape.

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

The author picks where the stroke sits: `"inside"`, `"center"` or `"outside"`. With inside, the ink is the path, so both boxes agree and the question goes away for that mark. Figma, Illustrator, Inkscape and SwiftUI's `strokeBorder` work this way. It fails in three places.

- A line, an arc and text have no inside, so they keep a centered stroke and the question comes back for them.
- A thin mark loses its fill. A 3 px wide bar with a 2 px inside stroke is all stroke, and a scatter dot of radius 3 with a 3 px stroke has no fill left.
- An inside default would differ from SVG and from every charting library surveyed, so a GoFish chart would not match a d3 or Vega-Lite chart with the same numbers.

### How C and D relate, and what fixes the known bugs

C and D compose. D decides where the ink sits relative to the path, and C decides which of the two boxes an operation reads. With D's inside, the two boxes are equal, so C's table gives the same answer for both groups. Neither replaces the other, so D can be added later without changing C.

C removes all three inconsistencies. Pack and spread both read the path. Enclose padding reads the ink for every member and every outline shape. For \#1428, a spread already claims the ink at its two ends and the path between parts, which is C's rule. The fix is to hand a part that fills its room the room less its overhang, so that its ink, not its path, fills the room. B also removes both, but moves every stroked bar. A removes the enclose inconsistency the other way and leaves \#1428 for the same fix as C. D fixes neither, because the default stays centered.

## Recommendation

**C, stated as one rule: layout reads the path, and a distance kept from what is drawn reads the ink.** The runner-up is B.

- An author can state C's rule in one sentence and predict every case from it, and it does not depend on the shape kind. Today's behavior depends on the shape kind, which is a hidden condition an author has to model.
- Every default reads as sugar for something the author can write. An `enclose` with `padding: 6` around a member with a 10 px stroke is the same outline as 11 px of padding from the path.
- A text with a halo behaves as a same-size rect with a stroke does. The text box is placed, and the halo is ink. Labels already pad by the halo this way.
- Josh's case of a highlighted mark stays stable in every layout, and the precedent from both diagram tools he named agrees.

B would be the better pick if GoFish's main use were diagrams where the author thinks in ink, e.g., boxes whose drawn borders must touch exactly. D is worth adding later as an option, with center as its default.

**What this means for \#1426 now.**

- Take the stroke change out of \#1426, so that its other three fixes (pack fits its box, enclose draws inside its box, and a circle with a data position and a data size spans an interval) land on their own. Under C the ellipse's enclosing circle is the path, because `pack` reads it.
- Make the table uniform in one follow-up change. In it, enclose pads from each member's ink for every shape kind, arrows end at the ink, and \#1428 is fixed by handing a filling part its room less its overhang.

## Questions

1.  Under C, a `pack` of stroked circles with spacing 0 overlaps their strokes, as the spread in the second render does. Is that what you want, or do you see `pack` as keeping things apart, as `enclose` does?
2.  Should `Shape.box()` around a stroked rect also pad from the ink? This moves the outlines in the existing enclose stories by half their members' stroke.

## Related issues

- \#1426, the PR this came from, with four engine fixes. One of them makes a circle's enclosing circle include its stroke.
- \#1428, a stroked shape that fills its room draws its stroke past the room.
- \#1173, stroke width is not counted in any shape's box. Its option 2, a separate ink box, is approach C.
- \#1372, the overhang is one number for every side, and partition cells leave their children's strokes out of the root's claim.
- \#1335, the top of the croissant chart is clipped by its stroke.
- \#1297, a painted `intersect` is exact only with no stroke.
- \#1425, replacing the sampled claim behind pack's fitted size.
- \#967, pack fits the size it is given (which \#1426 closes).
- \#849, hover on thin marks needs a hit radius.
- \#1196, visual effects that keep the layout exact, which is ink that is drawn but never laid out.
