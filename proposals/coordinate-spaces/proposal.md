# Coordinate spaces: what a mark claims, gets and draws

This covers #1501, #1502, #1238 and FlowerTree. It is built on #1496, as decided on 12-22. Two decisions changed the draft: a plain number as a gap stays in the axis's own unit, and GoTree's FlowerTree is drawn as well as the oval version. In the text and the pictures, "today" and "before" mean #1496 before this work, and "proposed" is what is built. The first rule was changed once more after the first version was built: the relation that places a mark now decides whether it is a point (see [Why the first rule was dropped](#why-the-first-rule-was-dropped)).

## The proposal in short

Inside a coordinate space, layout works only in the space's own units. The space maps the result to the screen once. Anything measured on the screen is composed after that, outside the space, over `ref`s.

Four rules follow:

1. **The relation that places a mark decides whether it is a point.** Pixels are not a length of an axis that is not in pixels. A relation that reads the mark's middle (a position, an alignment or a pitch at the middle) needs no length, so there the mark is a point: it claims nothing, and it is drawn at its pixel size at the mapped point. A relation that reads its edges (a gap, a stack, a nest, an alignment at an edge) needs one, so there it is an error that names both ways out. On an axis in pixels, edges read a pixel size as the length it is.
2. **A pixel thickness is a length where it can be one.** A mark with one size in the space and one in pixels (an arc 12 px thick) claims its thickness on an axis in pixels, such as polar's r, and nothing on any other axis.
3. **Positions and gaps are in the axis's own unit.** `x: 1.2` in a clock is 1.2 radians, and `spacing: 0.1` on its angle is 0.1 radians. A share is `fr(1)` or `percent(n)`. A mark's plain size is pixels.
4. **Screen relationships go outside.** A line, an oval or a label over projected marks takes `ref`s. `enclose` inside a clock is an error that says so. `offset` always moves pixels on the screen.

A data size is pixels where its unit's scale states a `size`, and a length of the space otherwise. `percent` starts to work on an angle, where it threw. The core has no new option and no new operator. GoTree's `distribute` gets one option, `slot`.

## The pipeline

```
        native units (radians on θ, pixels on r)     |     screen pixels
                                                     |
  1 claim  ->  2 fit  ->  3 place  ->  4 project  ->  5 compose  ->  6 paint
```

| Step       | Receives                                            | Decides                                              | Produces                                                                      | Must not depend on             |
| ---------- | --------------------------------------------------- | ---------------------------------------------------- | ----------------------------------------------------------------------------- | ------------------------------ |
| 1. Claim   | sizes, gaps, data, the relations, each axis's unit  | what each mark **claims**, and whether it is a point | one claim per axis, plus one number: the largest reach of any glyph or stroke | fit, position, projection      |
| 2. Fit     | claims, the budget (2π, the radius less that reach) | the scale of each axis                               | the room each part **gets**                                                   | projection, other axis's scale |
| 3. Place   | rooms, gaps, alignments                             | native positions                                     | (θ, r) boxes; a point's box has size 0                                        | what is drawn                  |
| 4. Project | native boxes, the map                               | nothing                                              | what each mark **draws**: a glyph, an arc or a wedge                          | anything outside the space     |
| 5. Compose | drawn shapes, through `ref`s                        | links, ovals                                         | more screen shapes                                                            | it cannot change steps 1 to 4  |
| 6. Paint   | screen shapes, `offset`                             | paint order                                          | the display list                                                              |                                |

The reach in step 1 already exists for strokes. The space shrinks its disc by the widest stroke inside, so that no stroke is cut off. The same number now also holds half the largest glyph. It is read from the sizes as written, so nothing flows back from the projection.

One loop is on `main` already and stays. A space with axes or outside labels picks its plot size in up to 8 rounds, because the room the labels need depends on the size of the plot. It changes the size of the disc. It never changes how data divides that disc.

## Case 1: change the radius of a radial tree's circles

```js
tree(
  {
    node: () => circle({ r: 6 }), // then r: 20
    parentChild: combine({
      x: "align",
      y: { kind: "distribute", spacing: Spacing.pitch(fr(1)) },
    }),
    sibling: combine({ x: { kind: "distribute", slot: fr(1) }, y: "align" }),
    coord: Coord.clock(),
  },
  data
);
```

![radius](img/case1-radius.png)

**Expected: neither axis's layout changes.** Angles stay the same, and rings stay evenly spaced from the center. The disc shrinks by 14 px so that the larger circles fit.

|                              | θ     | r                                  | Root                                                        |
| ---------------------------- | ----- | ---------------------------------- | ----------------------------------------------------------- |
| Per axis (#1496)             | stays | circle diameters use up the radius | sits its own radius below the center: 20 px off for `r: 20` |
| Point on both axes (first)   | stays | stays, inside a smaller disc       | at the center                                               |
| The relation decides (built) | stays | stays, inside a smaller disc       | at the center                                               |

The two last rows agree here because the spec asks for it: a pitch and a slot read middles. With a gap between edges on r instead, the circles' diameters use up the radius, as the spec then says. A scatter has no gap to ask. Its positions read a point of each mark, so its dots are points. That is the `ClockPoints` story, whose dots bunch up on `main`.

GoTree lays each leaf out in the middle of a cell. `slot: fr(1)` says that: each child sits in the middle of an empty box that long. A subtree is wider than one slot, so it keeps the slots of its own leaves, and nothing has to ask which nodes are leaves.

Taking the rule all the way, so that pixels never claim room in polar, breaks Circos. Its rings are 10 and 12 px thick, and they lose their room and collide with the bars. That is why rule 2 exists.

![rings](img/rejected-all-points.png)

**In a Cartesian spread nothing changes.** Four circles 10 px apart have centers 22 px apart at `r: 6` and 50 px apart at `r: 20`. Both axes are pixels there, so a circle has a real box. The same holds in `Coord.along` and `Coord.wavy`.

The left picture also shows a bug in #1496: 9 leaves, but 8 circles. The first and last leaf land on the same spot. #1504 fixed this for `spread` and not for trees, whose gaps come from `Constraint.distribute`. It is fixed by letting #1504's rule read any `distribute` along the angle, and a pitch that is a share as well as a gap.

## Case 2: gaps and nudges in a clock

```js
layer({ coord: Coord.clock() }, [
  spread({ dir: "x", spacing: Spacing.pitch(10, { at: "middle" }) }, circles),
]);
```

![gaps](img/case2-gaps.png)

Each step is 10 radians, since a gap is in the axis's own unit. Ten radians is more than a turn, so the marks wrap around it in the wrong order. The space now warns:

> the fixed gaps and sizes on theta need 50 radians, but a full turn is 6.28 radians, so the marks run past its end. Fixed parts: spread(dir: "x"): spacing 10 × 5 = 50 radians. A plain number as a gap on theta is in radians. For a share of the room, write fr(1) or percent(n).

The draft made the bare number an error. It is kept because positions are native too, so one rule covers both, and because specs already write small gaps in radians.

**A layout gap does not need a 10 px arc.** Its angle would depend on the ring, so the θ layout would have to wait for the r layout. No story in the repository asks for it. A white stroke gives an even separation on screen without any layout.

The nudge has a clear meaning already, since `offset` moves only the drawing. Proposed: 10 px to the right, on any ring.

![offset](img/case2-offset.png)

**GoTree's implicit gaps.** `tree()` defaults to 32 px and 16 px, which a clock reads as radians. Under a coord the defaults become a slot of `fr(1)` for each leaf on the angle and a pitch of `fr(1)` for each ring, and a flat tree keeps its pixels. This is one line where `tree()` fills in its defaults.

![tree default](img/case2-tree-default.png)

## Case 3: an oval around projected discs

```js
// before: inside, in radians
layer({ coord: Coord.clock() }, [enclose({ shape: Shape.oval() }, [b, c]), ...])

// after: outside, on the screen
layer([layer({ coord: Coord.clock() }, discs)]).relate(() => [
  enclose({ shape: Shape.oval(), padding: 6 }, [ref("b"), ref("c")]),
])
```

![oval](img/case3-oval.png)

**Adding the oval moves nothing.** The six centers are identical with and without it. The version inside reads its padding as radians and pushes the discs off the canvas.

Drawing an outline and reserving padded room are not the same operation, and `enclose` already separates them. Over `ref`s it only draws. Over fresh children it also reserves room, which makes sense only where the padding and the axis share a unit. So inside a clock it is an error, and it points to the form above. For #1501, a reader outside the space now gets the disc as it is drawn, not the point, so the oval holds both circles.

**Two kinds of overflow stay separate:**

- _Too much for the budget._ Five gaps of `percent(30)` ask for more than one turn, and the space warns about it, in radians. #1238 left this warning off because pixels were compared with radians, which gave 35 false lines in 26 stories. With pixels out of the angle, no story gives one. The draft counted two more lines, PolarText and Balloon. Both were false: a text with a position was not read as a point, and Balloon's axis is in pixels, where the box grows and nothing is limited.
- _Ink past the canvas._ This stays the existing "draws past the canvas" warning, measured after projection.

## Case 4: two flower trees

GoTree lays the tree out flat. Then it draws each circle round, with half the smaller side of its flat box as the radius, centered at the mapped point. Each leaf is in the middle of a slot, so a pixel circle is a point at that place. Its radius is its leaf count, and the scale of that unit says how large the counts are drawn:

```js
const Leaves = Unit("leaves");

layer({ scales: { leaves: { size: 84 } } }, [
  tree(
    {
      node: (d) =>
        d.depth === 0
          ? rect({ fill })
          : circle({ r: Leaves(d.width), fill, stroke: "white" }),
      link: "none",
      parentChild: combine({ x: "align", y: "align" }),
      sibling: combine({ x: { kind: "distribute", slot: fr(1) }, y: "align" }),
      coord: Coord.polar({ baselineAngle: Math.PI / 2 }),
    },
    data
  ),
]);
```

`size: 84` is how wide the top of the unit's domain is drawn, here a parent of 4 leaves. It makes pixels of the counts, so the circles stay round. Without it a count is a length of the space, and each circle bends with it. The root is a wedge of a full turn and not a circle, because a circle of the disc's own radius would make the disc keep room for it at the rim. A wedge of a full turn has no line where the turn starts and ends.

The other flower is a composition, and it is its own story, PetalTree. Leaves are a pitch apart around the clock, from middle to middle, and each parent is an oval over its projected children:

```js
layer([layer({ coord: Coord.clock() }, leaves)]).relate(() =>
  petals.map((names) =>
    enclose(
      { shape: Shape.oval(), padding: 5, fill },
      names.map((n) => ref(n))
    ).zOrder(-1)
  )
);
```

![flower](img/case4-flower.png)

## Four models compared

|                                                             | Implementation                                        | To describe                    | To reason about                                                       | To adapt a chart                     |
| ----------------------------------------------------------- | ----------------------------------------------------- | ------------------------------ | --------------------------------------------------------------------- | ------------------------------------ |
| **Explicit units** everywhere, `px(10)`, `rad(0.1)`         | A unit on every number, in JS, Python and the IR      | Easy but wordy                 | Very clear                                                            | Every number in every spec changes   |
| **Convert by context**: 10 px becomes an angle at this ring | θ needs r, and r needs θ: a loop                      | "10 is always 10 px" is simple | Hard: the same gap differs per ring, and moving a ring changes angles | Nothing to change                    |
| **Layout and drawn shapes kept apart**                      | Mostly there after #1496: `ref`s read the drawn shape | One sentence                   | Clear: later steps cannot move earlier ones                           | Move screen relationships outside    |
| **Reject mixed units**                                      | About ten lines, where a gap is read                  | The message is the description | Clear                                                                 | Replace each bare number on an angle |

The third is built. Of the fourth, only the error on `enclose` is: it catches a program that draws on the screen from inside a space. A bare gap has a meaning in the axis's unit, so it is not rejected, and the warning catches one that cannot fit.

**A nearby edit.** Take a flat dot plot with `spacing: 10` and add `coord: Coord.clock()`. It is an error, since the gap is between edges that the dots do not have there, and the message names the two replacements. Change the circles to `rect({ w: datum(1) })` and they become wedges that take room, because now they have a size in the space.

**A mistake to diagnose.** An author puts `enclose` inside the clock and sees a sliver of an oval and no discs. Nothing on screen points to units. Now:

> enclose draws on the screen, but it is inside a coordinate space whose theta is in radians. Name the members and enclose refs to them outside the space.

## Why the first rule was dropped

The first version said that a mark sized only in pixels is a point in such a space, always. This read well for a scatter and badly for a spread:

```js
spread({ dir: "theta", spacing: fr(1) }, circles);
```

A gap is a distance between facing edges. The circles have none on the angle, so the rule read the gap as one between middles and said nothing. The same call then meant one thing on a line and another around a turn. The spec did not say it was asking for points, and a reader who knew `spread` expected the circles to take room.

Now the call is an error, and the spec says which of the two it means:

```js
spread(
  { dir: "theta", spacing: Spacing.pitch(fr(1), { at: "middle" }) },
  circles
);
```

The rule also became smaller. It no longer asks about both axes of a mark together. Each axis reads its nearest relation, and an axis in pixels keeps the meaning it has everywhere else.

**A baseline reads neither.** It is the mark's own 0, and says nothing of how far the mark reaches from it, so the relations further out decide. Read as a point, it would have flattened the wedges that default siblings align at their baselines.

**A size with data stays with the scale.** The relation cannot tell a wedge around a centered label from a circle in a slot, since both are aligned at the middle. The first must bend and the second must not. The scale entry's `size` already means pixels, so it decides.

## What was dropped

- The rule that every mark sized in pixels is a point, as above.
- A flag for "drawn flat" beside the size. One stored size says both.
- An automatic embedding of a pixel thickness whose edges are read. It would remove `emY` from the wedges of a sunburst, but it also makes bars and lines taper in `Coord.along`, where they should not.
- The requirement that every space declares a unit. No unit means pixels, so only polar, geo, ternary and envelope say anything.
- Screen-aware `enclose` inside a space (#1501), pixel arcs (#1502), and sizes that read the other axis.
- The error on a bare gap number, and the changes to stories, tests and the tutorial that it needed.

## Limits

- **A pixel thickness on an angle claims nothing**, so `rect({ w: 0.1 })` in a clock is a hairline and not a wedge. There is no warning.
- **Points can overlap** on a crowded ring. Layout does not see their size.
- **A mark that is a point on one axis is drawn flat as a whole.** A pixel bar whose edges are read on r takes its room there and does not bend.
- **A small bare gap that was meant as pixels draws without a warning**, if it fits in the turn. `spacing: 1` on an angle is 1 radian.
- **Percent works on an angle, not on a radius.** The radius is not known until the disc is sized. Use pixels or `fr` there.
- **The disc shrinks by the largest glyph anywhere**, even one at the center.
- **A ref reads through one space**, not two nested ones. A mark inside a space cannot read one outside.

## Regression tests

1. Changing `r` of every pixel circle in a clock keeps all angles and the ratios between ring radii, and the root stays at the center.
2. N points a share apart on a full turn sit at N different angles, from `spread` and from `tree()`. Slots keep that with subtrees of different sizes.
3. A gap between edges of pixel circles on an angle throws, and the message names the pitch and a size in the space. A group of one behaves as a group of two.
4. A 12 px ring takes 12 px of radius. A Cartesian spread of circles is unchanged.
5. No glyph in an unsized clock is drawn past the canvas.
6. `enclose` inside a clock throws, and the message names the fix. In `wavy` it draws. `spacing: 0.5` on an angle is 0.5 radians, and `percent(10)` is a tenth of the sweep.
7. `offset({ x: 10 })` moves a mark 10 px right at any angle and any ring.
8. Adding an oval, a line or a label outside a space leaves every mark inside it byte for byte the same, and the oval contains the drawn discs.
9. Gaps that need more than one turn (`spacing: 10`, or five of `percent(30)`) warn once, in radians, and name `fr(1)` and `percent(n)`. Pixel sizes never cause that warning.

They are in `packages/gofish-graphics/src/tests/coordUnits.test.ts`, `polarBaseline.test.ts` and `packages/gofish-gotree/tests/linksOnScreen.test.ts`.
