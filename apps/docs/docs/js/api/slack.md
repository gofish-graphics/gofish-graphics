---
title: Slack
---

# Slack

The `Slack` family holds the places the room a
[`spread`](/js/api/operators/spread) does not need can go. A slack is the value
of spread's `slack` option.

::: gofish

```js
gf.spread(
  { dir: "x", w: 300, spacing: gf.atLeast(10), slack: gf.Slack.even() },
  [60, 40, 50].map((w) => gf.rect({ w, h: 30, fill: "steelblue" }))
).render(root, { w: 300, h: 40 });
```

:::

## Signature

```ts
Slack.start; // or Slack.start()
Slack.center; // or Slack.center()
Slack.end; // or Slack.end()
Slack.even; // or Slack.even()
```

A slack is a plain object, `{ kind }`, of type `Slack.Slack`. The same object is
its wire form. The family is also a module of its own:

```ts
import { Slack } from "gofish-graphics";
import { even } from "gofish-graphics/slack"; // the same value as Slack.even
```

## Members

| Member           | Where the room goes                                                                   |
| ---------------- | ------------------------------------------------------------------------------------- |
| `Slack.start()`  | After the last child. The default.                                                    |
| `Slack.center()` | Half before the first child and half after the last                                   |
| `Slack.end()`    | Before the first child                                                                |
| `Slack.even()`   | Shared among the [loose gaps](/js/api/core/lengths#at-least), the same amount in each |

With `wrap`, each row has its own slack. `Slack.even()` leaves the gaps of the
last row at their least, as a justified paragraph does.

A row too wide for its room has none left, so every slack draws it the same.

`Slack.center()`, `Slack.end()` and `Slack.even()` share the room with the children
that have no size or an `fr`, so those children get smaller.

## See also

- [`spread`](/js/api/operators/spread)
- [`Cost`](/js/api/cost)
