---
title: legend
---

# legend

In JavaScript, `legend(field, member?)` is the legend a field's scale would
draw, as a node to place by hand
([JavaScript reference](/js/api/legends/legend)).

It has no Python spelling yet. `gofish.legend` is the module of the
[`Legend`](/python/api/legend) family, so a function of the same name cannot
also be bound there
([#1322](https://github.com/gofish-graphics/gofish-graphics/issues/1322)).
A field's legend is stated in its `scales` entry instead, as a member of the
`Legend` family, and the chart's `legend` option places the block.
