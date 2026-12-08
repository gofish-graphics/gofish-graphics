# Lengths and their room

## Summary

The hypothesis is half right. Four of the examples (#1434, #1417, #1433, #1449) ask one question about units, namely which scale reads a length whose unit is not the unit of the space around it. The engine already has an answer for a bubble in a scatter, and the faults are the places that answer is not applied, plus one place (a gap under a coordinate transform) where it cannot be applied.

Four other examples (#1451, #1450, #1447, #1446) have no unit mismatch in them. They ask which box a length's room is and where that room starts. The engine answers that question in two places that disagree. #1430 is a third, separate question about the packing algorithm.

I recommend two rules, one per question. For units, a data size whose unit differs from the unit of the data position that places it gets a scale of its own (the existing glyph rule, applied to every node and not only to leaf marks), and a coordinate transform measures its angle in pixels at its outer radius. For room, a child's room is its parent's content box, worked out once as a claim in σ and read by both the claim walk and layout.

## Terms

- **Underlying space** is the space layout works in, between the data and the pixels. Layout happens there, before any coordinate transform bends it.
- **Room** is the size a parent gives a child to lay itself out in.
- **Claim** is the size a node asks for, written as a function of σ.
- **σ** (sigma) is the scale factor a scope solves for, in pixels per unit of its content. A scope solves its root claim at σ equal to its room.
- **Pwl** is the engine's piecewise linear function of σ. Every claim is one, except a claim solved by search.
- **Band** is a node whose room is one share of its scope, so its room is σ itself, not a number known before the solve.
- **Length** is a size or gap written as `percent(n)` or `fr(n)`, or as a plain number (pixels), or as a data value.
- **Unit** is what a length is measured in, such as pixels, a percent of a room, a share, radians, or a data unit such as dollars.
- **Glyph size** is a data size that gets a scale of its own because the mark is placed at a data position in another unit (#972). A bubble in a scatter is the standard glyph.
- **Content box** is a box less its own padding. **Border box** is the box with its padding.

## The examples

Every picture below is a render of current `main` (`1682de2db`), made with `pnpm capture-one` from `packages/gofish-graphics/stories/_proposals/LengthsAndRoom.stories.tsx`. The dashed red line is the canvas. Each picture was looked at, and every number was read from the normalized DOM next to it.

### 1. A data position plus a data size in another unit (#1434)

#1434 says a circle placed by a data position with a data radius in another unit must not span one interval from its position. It blocks the fix for #1417.

```js
chart([
  { gdp: 100, life: 50, pop: 1000 },
  { gdp: 200, life: 60, pop: 10 },
  { gdp: 300, life: 70, pop: 100 },
])
  .flow(group({ by: "gdp" }))
  .mark(circle({ x: "gdp", y: "life", r: "pop" }))
  .render(container, { w: 400, h: 300 });
```

![Three bubbles, two of them thousands of pixels wide past the canvas](img/data-size-other-unit.png)

**What is drawn.** The radii are 1716.8, 17.2 and 171.7 px. That is `pop` times the x axis's σ, 1.717 px per dollar of `gdp`. The engine warns that the graphic draws 3080.6 px past the canvas on x and 3179.5 px on y. Declaring the units (`Unit("USD")`, `Unit("people")`, both summable) gives the same numbers; I checked it in a scratch script against `dist`.

**What should be drawn.** The same as the scatter spelling, which main gets right. There `pop` is a glyph size with a scale of its own, and the largest bubble is 30 px across (radii 15, 1.5 and 0.15 px; the range is the placeholder `GLYPH_ROOM_PX` in `ast/solver/scopes.ts:250`).

```js
chart(rows)
  .flow(scatter({ by: "gdp", x: "gdp", y: "life" }))
  .mark(circle({ r: "pop" }))
  .render(container, { w: 400, h: 300 });
```

![The scatter spelling. The largest bubble is 30 px across](img/scatter-spelling.png)

**Which units meet.** A length in `pop` meets an axis whose σ is in `gdp`. The rule for this exists (`GoFishNode.isGlyph`, `_node.ts:1418`). It does not fire because the circle's x space is only the point at its position (`pointOrMagnitude`, `underlyingSpace.ts:614`), so the node's unit on x is the position's unit, and `foreignPlaced` (`_node.ts:1462-1488`) compares the position's unit with itself. The size's unit is never read.

### 2. A data position plus a data size in the same unit (#1417)

#1417 says a circle with a data position and a data size counts only its position, so it draws past the canvas, where a rect with the same values fits.

```js
layer([circle({ x: v(3), w: v(2) }), circle({ x: v(0), w: v(1) })]).render(
  container,
  { w: 300, h: 300 }
);
```

![Two circles. The blue one draws past the canvas](img/data-size-same-unit.png)

**What is drawn.** Centers at x 400 and 50 with radii 100 and 50, so the blue circle ends 200 px past the canvas. The same values in `rect` fit (x 180, w 120 and x 0, w 60):

![The same values as rects fit](img/data-size-same-unit-rect.png)

**What should be drawn.** The rects' extents. **Which units meet.** A size in the position's own unit, so it is a length of the axis and should span `[x, x + w]`. A rect does span it (`rect.tsx:200-207`), but it takes the position's unit for the whole interval and never checks the size's unit. That unchecked join is why #1440's fix for #1417 stretched #1434's axis.

### 3. A pack of data sizes inside a scatter (#1433)

#1433 says a pack whose circles draw sizes from data needs a size scale of its own when the scope around it places things by data positions in another unit.

```js
chart(places)
  .flow(scatter({ by: "g", x: "lon", y: "lat" }), pack({ spacing: 1 }))
  .mark(circle({ r: "c" }))
  .render(container, { w: 400, h: 300 });
```

![Packs whose circles are sized in pixels per degree of longitude](img/pack-in-scatter.png)

**What is drawn on main.** The pack does not throw here (a pack alone of data sizes does, #967). Each radius is `c` times 5.786 px, which is the x axis's σ in pixels per degree of longitude. The packs draw 35.2 px before and 52.3 px past the canvas on x. On #1426 this spec throws on purpose; I did not build that branch.

**What should be drawn.** Each pack sized as one glyph, as the plain circles in the scatter above are. **Which units meet.** A length in `c` meets a scope whose σ is in degrees. The glyph test runs per leaf against its own parent. The circle's parent is the pack, which places nothing at a data position, so the circle counts as a length of the scatter's axis. The node that is placed at a data position is the pack, and nothing asks the question there.

### 4. A percent inside an enclose (#1451)

#1451 says a percent length inside an `enclose` reads the room outside the enclose's padding.

```js
enclose({ shape: Shape.box(), padding: 12, stroke: "black", fill: "none" }, [
  rect({ w: percent(100), h: 50, fill: "red" }),
]).render(container, { w: 200, h: 100 });
```

![A red rect 200 px wide inside an outline 224 px wide](img/percent-in-enclose.png)

**What is drawn.** The red rect is 200 px at x 12, and the outline is 224 px, so it draws 24 px past the canvas. The engine warns that the rect needs 200 px in a 175 px slot.

**What should be drawn.** A 176 px rect inside a 200 px outline. **Which units meet.** None that differ. A percent meets a room in pixels. The question is which box. `roomFor` (`_node.ts:1988`) passes through the enclose, which hugs its content, and reads the canvas.

The same in a band. Each enclose is a share of a spread:

```js
const padded = () =>
  enclose({ padding: 12, stroke: "black", fill: "none" }, [
    rect({ h: 50, fill: "#ccc" }),
    rect({ w: percent(50), h: 20, fill: "#4c78a8" }),
  ]);
spread({ dir: "x", spacing: 0 }, [padded(), padded()]).render(container, {
  w: 400,
  h: 100,
});
```

![Two enclosures in a band. The gray rect fills 200.5 px, the blue percent reads 87.75 px](img/percent-in-enclose-band.png)

**What is drawn.** The gray rect, which fills its room, is 200.5 px. The blue `percent(50)` is 87.75 px, which is half of σ = 175.5. So two siblings in one enclose read two different rooms, 200.5 px and 175.5 px. The scope solved σ as the room inside each padding (`2σ + 49 = 400`), so the percent is right and the gray rect, laid out in the whole band, is the one that draws past the canvas.

### 5. A percent in a band beside an enclose (#1450)

#1450 says a percent in a band reads a room one padding too small on each side when the band also holds an `enclose`.

```js
const o = { padding: 10, stroke: "black", fill: "none" };
const band = () =>
  layer([
    enclose(o, [rect({ h: 50, fill: "gray" })]),
    rect({ w: percent(100), h: 20, fill: "steelblue" }),
  ]);
spread({ dir: "x", spacing: 0 }, [band(), band()]).render(container, {
  w: 400,
  h: 200,
});
```

![The blue percent rect is 179.5 px; the gray rect beside it is 200.5 px](img/percent-beside-enclose-in-band.png)

**What is drawn.** The blue `percent(100)` is 179.5 px. The gray rect in the enclose beside it fills 200.5 px. With an enclose around both, the blue rect is 158.5 px:

![Nested. The blue percent rect is 158.5 px](img/percent-beside-enclose-nested.png)

**What should be drawn.** 200 px in the first case and 180 px in the second (the issue's numbers; under the content box rule below the second is 180 px less the outer padding's stroke). **Which units meet.** None that differ. The scope solves `2σ + 41 = 400` (two paddings of 10 on each band plus the stroke), so σ = 179.5. `roomFor` returns σ for a band (`_node.ts:2019`). Layout hands the band σ plus what its claim adds, 200.5 px. These are the two answers, and they differ by the padding.

### 6. A percent inside an enclose with `avoiding` (#1447)

#1447 says the same percent reads the whole canvas when the enclose has `avoiding`.

```js
const OB = createName("ob");
const E = (avoiding) =>
  enclose({ padding: 10, stroke: "black", fill: "none", avoiding }, [
    rect({ h: 50, fill: "#ccc" }),
    rect({ w: percent(50), h: 20, fill: "steelblue" }),
  ]);
layer([
  rect({ x: 0, y: 200, w: 5, h: 5, fill: "red" }).name(OB),
  spread({ dir: "x", spacing: 0 }, [E([ref(OB)]), E([ref(OB)])]),
]).render(container, { w: 400, h: 300 });
```

![With avoiding, each blue rect is 200 px](img/percent-in-enclose-avoiding.png)

**What is drawn.** Each blue rect is 200 px with `avoiding`, and 89.75 px without it:

![Without avoiding, each blue rect is 89.75 px](img/percent-in-enclose-not-avoiding.png)

**What should be drawn.** The same width with and without `avoiding`. **Which units meet.** None. This is a plain bug in the room walk. `isBand` (`_node.ts:2028-2038`) answers no as soon as a child is not a `GoFishNode` (line 2034), and an avoided node is a `GoFishRef` child. It needs no design decision beyond the room rule, and it disappears under any rule that reads the room from the members only.

### 7. A pixel length under a polar coordinate (#1449)

#1449 says an enclose's pixel padding under `Coord.polar()` is read in radians, and that `spread`'s pixel `spacing` has the same fault.

```js
const spreadPolar = (spacing) =>
  chart(kv, { coord: Coord.polar() })
    .flow(spread({ by: "k", dir: "x", spacing }))
    .mark(rect({ h: "v", fill: "#4c78a8", stroke: "white" }));
spreadPolar(0).render(container, { w: 200, h: 200 });
spreadPolar(1).render(container, { w: 200, h: 200 });
```

![spacing 0](img/spacing-under-polar0.png) ![spacing 1. The gaps are about one radian](img/spacing-under-polar1.png)

**What is drawn.** With `spacing: 1` each gap is about one radian (57 degrees), not one pixel. I measured this by eye from the picture. It follows from the code: a polar coordinate hands its content an angular budget of 2π (`coord.tsx:388-392`), and a number is a length of that budget.

The padding case on main:

```js
chart(kv, { coord: Coord.polar() })
  .flow(spread({ by: "k", dir: "x" }), enclose({ padding: 2 }))
  .mark(rect({ h: "v" }))
  .render(container, { w: 200, h: 200 });
```

![Polar enclose on main. The wedges fill their bands and the outlines are small flat rectangles](img/padding-under-polar.png)

**What is drawn on main.** The members fill their bands and the outlines are small flat rectangles. Main never subtracts the padding, so the radian fault does not show here. The flat outline is #1342 (an outline is computed unbent under a coordinate transform). The 4 radian collapse the issue reports is #1440's, which subtracts the padding; I did not build #1440.

**What should be drawn.** A gap or padding of about the size written, in pixels. **Which units meet.** A pixel length meets a room in radians. This is the hypothesis's question. It differs from examples 1 to 3 in one way. A data size in another unit can take a scale of its own, but a gap cannot, because a gap only exists in the space it separates.

### 8. A layer that hands each child the whole room (#1446)

#1446 says a `layer` handed a room gives each child the whole room, so a child whose box starts below its origin pushes its siblings past the room.

```js
layer([
  rect({ h: 10, fill: "#999" }),
  enclose({ padding: 12, shape: Shape.box(), stroke: "black", fill: "none" }, [
    rect({ h: 40 }),
  ]),
]).render(container, { w: 200, h: 80 });

layer([
  rect({ h: 10, fill: "#999" }),
  rect({ w: -40, h: 30, fill: "#e45756" }),
]).render(container, { w: 200, h: 80 });
```

![The gray bar and the outline draw past the canvas](img/layer-room-enclose.png) ![The gray bar ends at x 240](img/layer-room-negative-bar.png)

**What is drawn.** In the first, the gray rect is 200 px from x 12 and the outline is 224 px, 24.5 px past the canvas. In the second, the red bar reaches 40 px below the shared origin, the origin moves to x 40, and the gray rect ends at x 240.

**What should be drawn.** Everything inside 200 px. **Which units meet.** None. A child fills its room starting at its origin (its baseline), but the room is measured from the low edge of the layer's box. This is the baseline rule meeting the room, not a unit question.

### 9. Questions this note does not need to answer

- **#1430** asks for a packing arrangement whose diameter changes smoothly with σ. It is about d3's front chain, which picks other neighbors as the ratio of radii to pixel gaps changes. Its claim is curved because a pixel gap sits beside data radii in one pack. That mix is real and stays under every rule below, so #1430 stays a separate question. I could not render it on main, where a pack of data sizes alone throws (#967).
- **#1428** (a stroked shape that fills its room draws its stroke past the room) is settled by #1431. A closed shape's pen draws inside its edge, so layout has no rule for strokes. The fault still shows on main (0.5 px before and 2.5 px past the canvas, `StrokeFillsRoom` story).
- **#1448** asks that the layout warning name an enclose's padding as its own part. It is wording in `layoutWarnings.ts`, with no rule to decide.
- **#1425** and **#967** are #1426's pack work. Their open parts are #1430 and #1433.

## The test of the hypothesis

| Example                               | Unit of the length          | Unit or space of the room | Where the code reads it today                                         | Same question? |
| ------------------------------------- | --------------------------- | ------------------------- | --------------------------------------------------------------------- | -------------- |
| #1434 bubble with own `x`             | data, `pop`                 | x axis σ, `gdp`           | `pointOrMagnitude` drops the size's unit; `isGlyph` never sees it     | units          |
| #1417 circle `x` plus `w`             | data, same unit             | x axis σ, same unit       | same as #1434; a rect joins at `rect.tsx:200-207` without a check     | units          |
| #1433 pack in scatter                 | data, `c`                   | scope σ, degrees          | `isGlyph` per leaf, against the pack, not the scatter                 | units          |
| #1449 spacing and padding under polar | pixels                      | angle budget, radians     | `gapOf` (`_node.ts:1861`), enclose padding; budget at `coord.tsx:388` | units          |
| #1451 percent in enclose              | percent                     | pixels, but which box     | `roomFor` walks past the enclose                                      | room           |
| #1450 percent beside enclose in band  | percent                     | σ, but which box          | `roomFor` returns σ (`_node.ts:2019`); layout hands σ plus padding    | room           |
| #1447 percent with `avoiding`         | percent                     | σ                         | `isBand` stops at a `GoFishRef` (`_node.ts:2034`)                     | room (bug)     |
| #1446 layer room                      | pixels (a filler)           | pixels, but from where    | `layer.tsx:1256` hands every child the whole room from its origin     | room           |
| #1430 smooth pack                     | pixel gap beside data radii | σ                         | d3 `packSiblings`                                                     | separate       |

So the examples are two questions, not one. In the first four rows a length in one unit meets a room in another, as the hypothesis says. In the next four the units agree, and the fault is that the room is computed twice (by `roomFor` for the claim, and by the parent's `layout(size)` call for layout), or from the wrong edge. The hypothesis is right for the first group and wrong for the second.

## How the engine reads a length's room today

All read from code at `1682de2db`.

- A length's own size is `ownLength` (`_node.ts:1839-1851`). It asks the parent's `roomFor`, or the canvas at the root.
- `roomFor` (`_node.ts:1988-2021`) walks up. It stops at a node with a length of its own (its pixels), a node with a pixel size of its own, the canvas, or a band, where it returns σ. It throws for a coordinate space, which "is in its own units (#1238)", and for a room given only at layout.
- A gap is `gapOf` (`_node.ts:1861-1872`). A plain number is a constant, in whatever units the scope's budget is in.
- At layout, each parent hands its children a size of its own choosing. A layer hands every child its whole room, or a chain member its need plus its share of the slack (`layer.tsx:1256-1308`, the call at 1369). On main an enclose hands every member its whole size (`enclose.tsx:209-212`) and draws its outline one padding outside.
- A data size is a glyph (a scale of its own) when its node's unit differs from the unit of the data position that places it (`isGlyph`, `_node.ts:1418`; `foreignPlaced`, 1462-1488). Each glyph unit has one σ, fixed before the claim walk from the glyph range (`fitGlyphs`, `scopes.ts:286`).

The claim walk and layout each compute a room. Nothing makes them agree. That is the second path the rules forbid, and examples 4 to 6 are where the two paths part.

## Precedent

I fetched the pages marked fetched on 2026-12-08. The rest is from memory and marked so.

- **CSS, the containing block (fetched, MDN).** "The `width`, `left`, `right`, `padding`, and `margin` properties compute percentage values from the `width` of the containing block." For an ordinary box the containing block "is formed by the edge of the _content box_ of the nearest ancestor element that is either a block container ... or establishes a formatting context". For an absolutely positioned box it is the padding box. This fits GoFish closely. A percent reads the content box of the nearest node that has a room of its own, and a node that hugs its content passes the question up, which is what `roomFor` already does. What CSS adds is that the box is the content box, inside the padding.
- **CSS `box-sizing` (fetched, MDN).** With `content-box`, width "does not include the padding, border, or margin". With `border-box`, it includes "the content, padding, and border". So CSS lets an author pick which box a _set_ width means, but a child's percent always reads the parent's content box. GoFish's #1440 made an enclose's outer box fit its room, which is the `border-box` choice for the enclose itself, and the content box for its members.
- **CSS `calc()` and transforms (from memory).** `calc(100% - 24px)` mixes units in one length and is resolved at layout, when the containing block is known. A transform is applied after layout and does not change layout, so a pixel length inside a rotated or scaled box is scaled with the box. This is the same order as Josh's rule: layout in underlying space, then the transform.
- **Flutter (fetched).** "Constraints go down. Sizes go up. Parent sets position." Its padding example says "since I want to have 5 pixels of padding, then my children can have at most 290 pixels". So padding deflates what the children get, the content box rule.
- **SwiftUI (from memory; Apple's page did not return text).** `padding` proposes its child the proposed size less the padding, and reports the child's size plus the padding. The same rule as Flutter.
- **Typst (fetched).** A relative length is "a combination of a length with a ratio". A ratio is relative to "the page's inner width (the width minus margins)" at the top, and "relative to the container" when nested. `layout` hands its callback the container's size, and is "mostly useful in combination with measurement". From memory, a block's `inset` is taken off before its content is laid out, so a ratio inside it reads the inside. The `roomFor` doc already cites this rule.
- **TeX glue (from memory).** A glue has a natural size, a stretch and a shrink, each in absolute units or in orders of infinity (`fil`). A box is set to a width, and the glue inside takes up the difference. It is the precedent for `fr` and for one solve per box. TeX has no percent of a parent.
- **R grid units (fetched, `unit` help page).** In "npc" units the viewport "has a width and height of 1 unit". "native" units are "relative to the viewport's `xscale` and `yscale`". Absolute units such as mm and points have fixed ratios. Units can be added and subtracted, as in `unit(1, "npc") - unit(1, "inches")`, and min and max work across units. Every unit is resolved against the viewport it is drawn in. This is the closest precedent for the unit question. A length carries its unit, and the viewport supplies each unit's meaning. A native length reads the viewport's data scale, which is the glyph question turned around: grid never gives a native size a scale of its own, so a size in another data unit needs its own viewport.
- **ggplot2 (from memory; the `coord_polar` page did not say).** Point size and line width are absolute (millimeters) and are not bent by `coord_polar`. A bar's width is a fraction of the band in data units, so it is bent into a wedge. Size by data goes through `scale_size`, a scale of its own whose range is in millimeters. This is the glyph rule, and it matches #972.
- **Vega-Lite (fetched).** A discrete axis is sized per step, "a 20px width per x-field's discrete step", or by `"container"`. From memory, a point's `size` channel is an area in square pixels from a scale of its own, and `arc` marks take `padAngle` in radians, not pixels.
- **D3 (from memory).** Scales are separate functions, so a size scale (`scaleSqrt`) never shares a factor with a position scale unless the author makes it. `d3.pack` with `padding` converts the pixel padding into the data scale by packing twice, so its gaps come out close to, not exactly, the padding.

What fits GoFish is the content box rule (CSS, Flutter, SwiftUI, Typst all agree), and a size in another unit having a scale of its own (ggplot2, Vega-Lite, D3, GoFish's own #972). What does not fit is that grid and CSS resolve each unit late, against the box it is drawn in. GoFish cannot do that for a pixel under a coordinate transform, because the pixel size of an angle depends on a radius that is known only after the transform.

## Candidate rules

The two questions are independent, so I give candidates for each. Every table lists every example. "Same as today" means the rule does not touch it.

### Units

**U1. A foreign unit gets a scale of its own, and a coordinate measures angle in pixels at its outer radius.** A data size whose unit is not the unit of the data position that places its node (by its parent or by its own position) is a glyph size, with one σ per unit. The test runs on every node placed at a data position, so a pack placed by a scatter is one glyph. A coordinate transform's angular budget is the arc length of its outer radius in pixels (2πR, not 2π), so a plain number under it is a pixel at the outer edge.

**U2. A foreign unit is an error.** A data size must be in the unit of the space it sits in. Any other unit throws, naming both units and the spelling that works (`scatter` and a glyph circle). A plain number under a coordinate transform is in the transform's units, and the docs say so. A pixel length there must be written in the coordinate's unit.

**U3. Convert where the length is read.** Each length keeps its unit and is converted at the place it is read, a data size through its own scale, a pixel under polar into radians at the radius it is drawn at. This is what #1449 proposes.

| Example                             | U1                                                                    | U2                                                           | U3                                                       |
| ----------------------------------- | --------------------------------------------------------------------- | ------------------------------------------------------------ | -------------------------------------------------------- |
| #1434 bubble with own `x`           | glyph; the largest bubble is 30 px across, as in the scatter spelling | throws; the author writes `scatter`                          | glyph, as U1                                             |
| #1417 circle `x` plus `w`, one unit | spans `[x, x + w]`, as a rect                                         | spans, as U1                                                 | spans, as U1                                             |
| #1433 pack in scatter               | each pack is one glyph, its diameter fitted to the glyph range        | throws, as #1426 does now, but on units, not on "continuous" | as U1                                                    |
| #1449 `spacing: 1` under polar      | a 1 px gap at the outer edge, narrowing toward the center             | a 1 radian gap, as today, documented                         | a 1 px gap at every radius; the gap is no longer a wedge |
| #1449 `padding: 2` under polar      | 2 px at the outer edge                                                | 2 radians; author writes a smaller number                    | 2 px at every radius                                     |
| #1451, #1450, #1447, #1446          | same as today                                                         | same as today                                                | same as today                                            |
| #1430                               | same as today                                                         | same as today                                                | same as today                                            |

How each is solved:

- **U1** stays one unknown per scope. A glyph unit's σ is fixed before the claim walk, as today (`fitGlyphs`). A pack glyph's bound is the σ at which its diameter equals the glyph range, found by #1426's search on its own claim. The angular budget 2πR is a constant, so claims are unchanged. The cost is that the glyph test moves from leaves to any node, and the pack's claim feeds `fitGlyphs`. Every story that writes a plain number under polar (in radians today) moves, for example the stroke-bounds polar stories that write `w: 1.2`. A user has to know that under a coordinate, a plain number is pixels at the outer edge.
- **U2** changes no solve. The cost is that the most common bubble chart spelling, `circle({ x, y, r })`, throws, and every radian number under polar stays. A user has to know which spelling makes a glyph, and that numbers under a coordinate are in its units.
- **U3** needs the radius where the length is drawn before layout is done, which is after the transform. That is the branch on angle versus pixels that Josh ruled out. A gap that is a fixed pixel width at every radius is also not a wedge, so it is not a length of underlying space at all. I list it because #1449 suggests it, and I do not recommend it.

The unknown unit case is the same under all three. Two columns with no declared unit are unit variables. When one mark has both a data position and a data size on one axis, the rule must say whether they are one unit (a span, as a rect does today) or two (a glyph, as a scatter does today). Main says both, depending on the spelling.

### Room

**R1. The room is the parent's content box, computed once.** A child's room is the box its parent is given, less the parent's own padding. For a band, that box is the band's claim at σ without the children sized by a length (which never size it), less its padding. That is an affine function of σ, such as σ + 20. The claim walk reads this function, and layout hands the child the same function evaluated at the solved σ. In a layer, the room is measured from the shared origin, so each child gets the room less how far its siblings reach below that origin (the rule #1446 suggests).

**R2. The room is the box the parent is given, with its padding.** A percent reads the box outside the parent's padding, as `roomFor` does today. An enclose hands its members its whole room and draws its outline one padding outside (main's enclose). Layout and the claim walk both use this box. In a layer, a child with no size fills the layer's box, not the room from its own origin.

**R3. A percent reads only a room known before the solve.** A percent may read a node with a pixel size of its own, or the canvas, and its content box. A percent inside a band throws and says to use `fr`. The layer question is left to R1's rule.

| Example                               | R1                                                                                 | R2                                                        | R3                    |
| ------------------------------------- | ---------------------------------------------------------------------------------- | --------------------------------------------------------- | --------------------- |
| #1451 percent(100) in enclose, 200 px | 176 px; outline 200 px                                                             | 200 px; outline 224 px, past the canvas                   | 176 px                |
| #1451 band case, percent(50)          | 87.75 px, half of the 175.5 px inside the padding; the gray member is 175.5 px too | 100.25 px, half of the 200.5 px band                      | throws; use `fr`      |
| #1450 percent beside enclose in band  | about 200 px (σ plus the enclose's padding and stroke)                             | about 200 px                                              | throws                |
| #1450 nested                          | about 180 px (the outer enclose's inside)                                          | about 200 px (the band's box)                             | throws                |
| #1447 with `avoiding`                 | same as without, 89.75 px                                                          | same as without                                           | throws (it is a band) |
| #1446 enclose beside a filler         | filler 188 px from the origin; outline 200 px                                      | filler fills 200 px from the left edge; outline 224 px    | as R1                 |
| #1446 negative bar beside a filler    | filler 160 px from the origin                                                      | filler fills 200 px from the left edge, under the red bar | as R1                 |
| #1434, #1417, #1433, #1449, #1430     | same as today                                                                      | same as today                                             | same as today         |

How each is solved:

- **R1** keeps every claim piecewise linear. A band's room is σ plus a constant, so a percent of it is a line in σ. Two branches with different paddings give the max of two lines, which is still piecewise linear. The layer's reach below its origin is read from the children's claims, so it is a Pwl too. One promise is needed. A node's reach below its origin must not depend on its room. An enclose's reach is its padding, a constant. A node that breaks the promise would need a fixed point, and the rule should make it an error instead. The cost is that `roomFor` and every parent's `layout(size)` must read one function. That is a refactor of the room code in `_node.ts` and `layer.tsx`, and `isBand` reads only members. A user has to know that a percent is of the inside of its parent.
- **R2** is close to main and changes few stories. The cost is that an enclose draws past its room again, which undoes #1440's main point and #1428's goal that nothing draws past its room. A filler in a layer stops placing its baseline at the shared origin, which is a special case for nodes with no size. A user has to know that a percent includes the parent's padding.
- **R3** is the smallest change. The cost is that a percent in a share is common (a bar's width as a percent of its band, #1250 asks for percent spacing in `tile`), and it would throw. A user has to know where a percent is allowed.

## Recommendation

**Units: U1.** It is the rule GoFish already wrote down for glyphs (#972, `underlying-space.md`, "Glyph sizes and lengths of the space"), applied where the code missed it. It keeps "units are types". A size in another unit is not converted to the axis's unit. It gets its own scale, as ggplot2's `scale_size` and Vega-Lite's `size` do. It keeps one unknown per scope. For coordinates, it does not branch on angle versus pixels after layout. It changes what the coordinate's underlying unit is, once, at the coordinate, which is the question #1238 left open. The runner-up is U2, which is honest and costs nothing in the solver, but makes the most common bubble chart spelling throw. If Josh wants plain numbers under polar to stay radians (the stroke-bounds stories use them that way), the fallback is U1 for data sizes and U2 for coordinates.

**Room: R1.** Every precedent I checked (CSS, Flutter, SwiftUI, Typst) gives a child the content box. It removes the second path, which is the actual fault in #1450, #1451 and #1447. It stays piecewise linear in σ. Its layer part follows the baseline rule (children are placed baseline to baseline, and the room is what is left past the origin). The runner-up is R3, which is safe and small but forbids a percent in a band. What would change the pick is a real example where a node's reach below its origin can depend on its room (a label that hangs further in a wider room). Then R1's promise breaks and needs a fixed point.

The #1430 question stays open under both. With U1 a pack in a scatter still solves its diameter by search, since pixel gaps beside data radii are not linear in σ.

## Decisions for Josh

1. When one mark has a data position and a data size on one axis and neither unit is declared, are they one unit (a span, as a rect does today) or two (a glyph, as a scatter does today)? I lean to one unit, the rule gradual typing already follows, with the bubble chart written as a scatter or with its units declared.
2. Under a coordinate transform, is a plain number a pixel at the outer edge (U1) or a unit of the coordinate, such as a radian (U2)?
3. Is a child's room its parent's content box (R1), computed once for both the claim walk and layout?

## What is not covered, and what I could not verify

- I did not build #1426 or #1440. Where a number above is said to be from them, it comes from the issue text.
- #1430 and the pack of data sizes alone throw on main (#967), so I could not render them.
- The 1 radian gap in example 7 is read from the code and by eye from the picture, not measured from path coordinates.
- I did not prototype any candidate. The outcome tables are worked out from the rules, not rendered.
- The R1 numbers for the band cases assume σ is solved as today, with the band's claim including its padding.
- Precedent marked "from memory" was not checked. Apple's SwiftUI page and ggplot2's `coord_polar` page did not give the text I needed.
- The note does not cover strokes (#1431 decided them), text that reflows with its room, or the glyph range itself (`GLYPH_ROOM_PX`, a placeholder until chart options set it).
