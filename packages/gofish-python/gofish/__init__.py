"""
GoFish Graphics in Python
"""

from .ast import (
    chart,
    ChartBuilder,
    mark,
    create_name,
    Token,
    LayerBuilder,
    layer,
    enclose,
    position,
    Constraint,
    Unit,
    Cell,
    typed,
    ref,
    arrow,
    union,
    intersect,
    subtract,
    exclude,
    atop,
    best_fit,
    first_fit,
    cut,
    offset,
    spread,
    stack,
    derive,
    compose,
    resolve,
    join,
    filter,
    group,
    scatter,
    tile,
    pack,
    partition,
    table,
    log,
    flow,
    AnchorSink,
    select_all,
    assign_gradient_color,
    normalize,
    repeat,
    kde,
    rect,
    circle,
    line,
    ribbon,
    blank,
    anchor,
    attach,
    region,
    ellipse,
    petal,
    text,
    image,
    polygon,
    datum,
    percent,
    em,
    at_least,
    fr,
    LengthValue,
    field,
    fun,
    struct,
    chunk,
)
from .datum_projection import pluck, project
from .charts import bar_chart

# Strategy families (#1013): one module per family, with a lowercase file
# name, bound here under its capitalized name. `Curve.monotone` and
# `from gofish.curve import monotone` are the same function.
from . import baseline as Baseline
from . import binning as Binning
from . import calendar as Calendar
from . import color as Color
from . import coord as Coord
from . import cost as Cost
from . import curve as Curve
from . import dist as Dist
from . import domain as Domain
from . import effect as Effect
from . import font as Font
from . import legend as Legend
from . import merge as Merge
from . import overlap as Overlap
from . import pattern as Pattern
from . import placement as Placement
from . import shape as Shape
from . import slack as Slack
from . import spacing as Spacing
from . import tiling as Tiling
from . import trait as Trait
from . import theme as Theme
from .roles import Tone, TextStyle

# Two functions share a name with a family's module. They are bound after the
# modules, so `gofish.legend` is the function, `gofish.Legend` the family, and
# `from gofish.legend import swatches` still reads the module.
from .ast import domain, legend

__all__ = [
    "chart",
    "ChartBuilder",
    "mark",
    "create_name",
    "Token",
    "LayerBuilder",
    "layer",
    "enclose",
    "position",
    "Constraint",
    "Unit",
    "Cell",
    "typed",
    "Domain",
    "domain",
    "Legend",
    "legend",
    "Trait",
    "Merge",
    "Tone",
    "TextStyle",
    "Theme",
    "Calendar",
    "ref",
    "arrow",
    "union",
    "intersect",
    "subtract",
    "exclude",
    "atop",
    "best_fit",
    "first_fit",
    "cut",
    "offset",
    "spread",
    "stack",
    "derive",
    "compose",
    "resolve",
    "join",
    "filter",
    "group",
    "scatter",
    "tile",
    "pack",
    "partition",
    "table",
    "log",
    "flow",
    "AnchorSink",
    "select_all",
    "assign_gradient_color",
    "normalize",
    "repeat",
    "kde",
    "rect",
    "circle",
    "line",
    "ribbon",
    "blank",
    "anchor",
    "attach",
    "region",
    "ellipse",
    "petal",
    "text",
    "image",
    "polygon",
    "datum",
    "percent",
    "em",
    "at_least",
    "fr",
    "LengthValue",
    "field",
    "fun",
    "struct",
    "chunk",
    "pluck",
    "project",
    "bar_chart",
    "Baseline",
    "Binning",
    "Color",
    "Coord",
    "Cost",
    "Curve",
    "Dist",
    "Effect",
    "Font",
    "Overlap",
    "Pattern",
    "Placement",
    "Shape",
    "Slack",
    "Spacing",
    "Tiling",
]

__version__ = "0.1.0"
