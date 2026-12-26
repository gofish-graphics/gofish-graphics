---
title: Slack
---

# Slack

The `Slack` family holds the places the room a
[`spread`](/python/api/operators/spread) does not need can go. A slack is the
value of spread's `slack` option.

```python
from gofish import Slack, at_least, rect, spread

spread(
    [rect(w=w, h=30, fill="steelblue") for w in (60, 40, 50)],
    dir="x",
    w=300,
    spacing=at_least(10),
    slack=Slack.even(),
).render(w=300, h=40)
```

## Signature

```python
Slack.start  # or Slack.start()
Slack.center  # or Slack.center()
Slack.end  # or Slack.end()
Slack.even  # or Slack.even()
```

A slack is a plain dict, `{"kind": ...}`. The family is also a module of its
own:

```python
from gofish import Slack
from gofish.slack import even  # the same function as Slack.even
```

## Members

| Member           | Where the room goes                                                                       |
| ---------------- | ----------------------------------------------------------------------------------------- |
| `Slack.start()`  | After the last child. The default.                                                        |
| `Slack.center()` | Half before the first child and half after the last                                       |
| `Slack.end()`    | Before the first child                                                                    |
| `Slack.even()`   | Shared among the [loose gaps](/python/api/core/lengths#at-least), the same amount in each |

With `wrap`, each row has its own slack. `Slack.even()` leaves the gaps of the
last row at their least, as a justified paragraph does.

A row too wide for its room has none left, so every slack draws it the same.

`Slack.center()`, `Slack.end()` and `Slack.even()` share the room with the children
that have no size or an `fr`, so those children get smaller.

## See also

- [`spread`](/python/api/operators/spread)
- [`Cost`](/python/api/cost)
