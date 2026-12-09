---
title: Effect
---

# Effect

The `Effect` family holds the effects GoFish knows. An effect is a value of the
`effect` option of every mark, of [`layer`](/js/api/core/layer) and of
[`chart`](/js/api/core/chart). The option takes one effect or a list of
effects applied in order. The effect applies to the node's whole drawing, as one picture, after layout: no box,
axis or label moves.

::: gofish

```js
gf.layer([
  gf.rect({ x: 0, y: 0, w: 80, h: 80, fill: gf.color.red[3] }),
  gf.rect({
    x: 100,
    y: 0,
    w: 80,
    h: 80,
    fill: gf.color.red[3],
    effect: gf.Effect.shadow,
  }),
  gf.rect({
    x: 200,
    y: 0,
    w: 80,
    h: 80,
    fill: gf.color.red[3],
    effect: [gf.Effect.roughen(), gf.Effect.shadow()],
  }),
]).render(root);
```

:::

## Signature

```ts
Effect.shadow; // or Effect.shadow({ x?, y?, blur?, color? })
Effect.blur(radius);
Effect.roughen; // or Effect.roughen({ amount?, scale?, seed? })
Effect.grain; // or Effect.grain({ amount?, scale?, seed? })
Effect.threshold; // or Effect.threshold({ spread?, level?, jitter? })
Effect.grayscale; // or Effect.grayscale({ amount? })
Effect.luminanceToAlpha;

effect: Effect.shadow;
effect: [Effect.roughen(), Effect.threshold()];
```

A member with no required option is an effect as it is, and calling it sets
options: `Effect.shadow` and `Effect.shadow()` are the same effect.
`Effect.blur` has a required option, so it is a call only. An effect is a plain
object, `{ kind, ...params }`, of type `Effect.Effect`, for example
`{ kind: "shadow", y: 2, blur: 6 }`. The same object is the effect's wire form.
A list of effects crosses as a list of these objects.

Every member is drawn as one SVG `<filter>`. A list is one filter: each effect
reads the result of the one before it. The filter covers the node's box and
what the effects reach past it (a shadow's offset and blur, a wobble). On a
`chart`, the box is the whole figure, its axes, titles, legend and labels
included. The effect of a mark, or of a `layer` inside a chart, does not
filter that chart's labels. A `layer` around a whole chart filters everything
in it, labels included, and a tooltip is never filtered.

The `effect` option takes members of the family only. Any other value, a
string included, is an error.

The family is also a module of its own:

```ts
import { Effect } from "gofish-graphics";
import { shadow } from "gofish-graphics/effect"; // the same value as Effect.shadow
```

## Members

| Member                      | What it draws                                                   |
| --------------------------- | --------------------------------------------------------------- |
| `Effect.shadow()`           | A drop shadow that follows the drawing's shape.                 |
| `Effect.blur(radius)`       | A Gaussian blur.                                                |
| `Effect.roughen()`          | Edges that wobble, as a hand or a photocopier would draw them.  |
| `Effect.grain()`            | Paper grain inside the drawing.                                 |
| `Effect.threshold()`        | The ink spread and cut to black or white, with nothing between. |
| `Effect.grayscale()`        | The drawing in grays.                                           |
| `Effect.luminanceToAlpha()` | Black, with each pixel's alpha set by its luminance.            |

`Effect.roughen` at its defaults keeps 10 pixel text readable. A wobble much
shorter than a letter (a small `scale`) tears it.

`Effect.threshold` reads ink coverage, how dark times how opaque, so a white
bar is paper, not ink. It throws color away, so it belongs on a whole figure.
Gray is half ink: thin gray lines and text sit near the cut, so a figure with
GoFish's gray axes keeps them with a lower `level`. Dots or lines closer than
about 5 pixels run together into a mesh.

A [region compositing](/js/api/operators/region-compositing) operator reads a
child's alpha as its region, so a child with `Effect.luminanceToAlpha` gives
its luminance as its region: white is inside, black is outside. A hidden one
is a luminance mask.

## `Effect.shadow()`

::: gofish-ref Effect.shadow
:::

## `Effect.blur(radius)`

::: gofish-ref Effect.blur
:::

## `Effect.roughen()`

::: gofish-ref Effect.roughen
:::

## `Effect.grain()`

::: gofish-ref Effect.grain
:::

## `Effect.threshold()`

::: gofish-ref Effect.threshold
:::

## `Effect.grayscale()`

::: gofish-ref Effect.grayscale
:::

## `Effect.luminanceToAlpha()`

::: gofish-ref Effect.luminanceToAlpha
:::
