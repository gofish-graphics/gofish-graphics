---
order: 95
---

# anchor

A hidden mark that connectors end on. It draws nothing. It has a length along
the direction of the operator that lays it out (a spread or a stack), and none
across it.

An anchor is most often made by
[`flow(...).anchor(...)`](/python/api/core/flow#anchor) inside
[`mark.anchors(...)`](/python/api/core/mark#anchors), which names each set. It
can also be used as a mark of its own:

```python
from gofish import anchor, attach, flow, rect, stack

attach(
    [
        rect(w=12, h="value"),
        flow(stack(by="id", dir="y")).mark(anchor(size="value").name("ends")),
    ],
    at="x-end",
)
```

## Signature

```python
anchor(*, size=None) -> Mark
```

## Parameters

::: gofish-ref anchor
:::
