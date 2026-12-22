"""Equivalent of lowlevel/SankeyTree.stories.tsx — Low Level Syntax/Sankey Tree.

The Titanic cohort flowing class → sex → survival. A bar's anchor sets are named
by the split they belong to: ``by_sex`` is where a class bar splits by sex, and
the left side of each sex bar.
"""

from gofish import (
    Color,
    anchor,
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
    def split_by(by):
        return flow(stack(by=by, dir="y")).anchor(at="x-end", size="count")

    whole_side = anchor(at="x-start", size=fr(1))

    tiers = {"dir": "x", "spacing": 64, "alignment": "middle"}

    def branches(by, spacing):
        return spread(by=by, dir="y", spacing=spacing, reverse=True)

    bar = {"w": 40, "h": "count"}

    def fate(d):
        return _GRAY if d["survived"] == "No" else _SEX_COLOR[d["sex"]]

    total = (
        rect(**bar, fill=_NEUTRAL)
        .anchors(by_class=split_by("class"))
        .name("bars")
    )
    cls = (
        rect(**bar, fill="class")
        .anchors(by_class=whole_side, by_sex=split_by("sex"))
        .name("bars")
    )
    sex = (
        rect(**bar, fill="sex")
        .anchors(by_sex=whole_side, by_survived=split_by("survived"))
        .name("bars")
    )
    survived = rect(**bar, fill=fate).anchors(by_survived=whole_side).name("bars")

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
                chart(bars.by_class)
                .flow(group(by="class"))
                .mark(ribbon(**band, fill="class")),
                chart(bars.by_sex)
                .flow(group(by="class"), group(by="sex"))
                .mark(ribbon(**band, fill="sex")),
                chart(bars.by_survived)
                .flow(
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
