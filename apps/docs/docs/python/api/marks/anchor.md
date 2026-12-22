---
order: 95
---

# anchor

A hidden mark that connectors end on. It draws nothing. A size it is not
given is 0, so with neither it is a point.

An anchor is most often made by
[`flow(...).anchor(...)`](/python/api/core/flow#anchor) inside
[`mark.anchors(...)`](/python/api/core/mark#anchors), which names each set. It
can also be used as a mark of its own:

```python
from gofish import anchor, attach, flow, rect, stack

attach(
    [
        rect(w=12, h="value"),
        flow(stack(by="id", dir="y")).mark(anchor(h="value").name("ends")),
    ],
    at="x-end",
)
```

## Signature

```python
anchor(*, w=None, h=None) -> Mark
```

## Parameters

::: gofish-ref anchor
:::
