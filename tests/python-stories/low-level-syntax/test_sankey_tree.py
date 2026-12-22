"""Equivalent of lowlevel/SankeyTree.stories.tsx — Low Level Syntax/Sankey Tree.

The Titanic cohort flowing class → sex → survival. Each bar has an anchor set
per split it belongs to, and a ribbon joins the two ends of each part.
"""

from gofish import (
    Color,
    anchors,
    chart,
    flow,
    fr,
    group,
    layer,
    rect,
    ribbon,
    select_all,
    spread,
    stack,
)
from python_stories.data import TITANIC, COLORS

_C6 = COLORS["color6"]
_GRAY = COLORS["gray"]
_NEUTRAL = COLORS["neutral"]
_CLASS_COLOR = {"First": _C6[0], "Second": _C6[1], "Third": _C6[2], "Crew": _C6[3]}
_SEX_COLOR = {"Female": _C6[4], "Male": _C6[5]}


def story_default():
    def from_(by):
        return flow(stack(by=by, dir="y")).anchor(at="x-end", size="count")

    to = flow().anchor(at="x-start", size=fr(1))

    tiers = {"dir": "x", "spacing": 64, "alignment": "middle"}

    def branches(by, spacing):
        return spread(by=by, dir="y", spacing=spacing, reverse=True)

    bar = {"w": 40, "h": "count"}

    def fate(d):
        return _GRAY if d["survived"] == "No" else _SEX_COLOR[d["sex"]]

    total = (
        rect(**bar, fill=_NEUTRAL)
        .anchors(**{"class": from_("class")})
        .name("bars")
    )
    cls = (
        rect(**bar, fill="class")
        .anchors(**{"class": to, "sex": from_("sex")})
        .name("bars")
    )
    sex = (
        rect(**bar, fill="sex")
        .anchors(sex=to, survived=from_("survived"))
        .name("bars")
    )
    survived = rect(**bar, fill=fate).anchors(survived=to).name("bars")

    sexes = (
        chart(axes=False)
        .flow(branches("sex", 4))
        .mark(
            spread(
                [
                    sex,
                    chart(axes=False).flow(branches("survived", 8)).mark(survived),
                ],
                **tiers,
            )
        )
    )
    classes = (
        chart(axes=False)
        .flow(branches("class", 2))
        .mark(spread([cls, sexes], **tiers))
    )

    band = {"opacity": 0.7, "blend_mode": "multiply"}
    bars = select_all("bars")

    return (
        layer(
            [
                chart(TITANIC).mark(spread([total, classes], **tiers)),
                chart(bars)
                .flow(anchors("class"), group(by="class"))
                .mark(ribbon(**band, fill="class")),
                chart(bars)
                .flow(anchors("sex"), group(by="class"), group(by="sex"))
                .mark(ribbon(**band, fill="sex")),
                chart(bars)
                .flow(
                    anchors("survived"),
                    group(by="class"),
                    group(by="sex"),
                    group(by="survived"),
                )
                .mark(ribbon(**band, fill=fate)),
            ],
            scales={
                "class": {"color": Color.palette(_CLASS_COLOR)},
                "sex": {"color": Color.palette(_SEX_COLOR)},
            },
        ),
        {"h": 306.1, "axes": False, "legend": False},
    )
