"""Equivalent of ParallelSets.stories.tsx — Forward Syntax/Parallel Sets."""

from gofish import (
    Color,
    anchors,
    chart,
    field,
    flow,
    group,
    rect,
    ribbon,
    spread,
    stack,
)

from python_stories.data import TITANIC

# The groups of passengers and crew, { class, sex, fate, count }, in the order
# their ribbons sit in a bar: survivors first, and women first among them.
GROUPS = sorted(
    (
        {**d, "fate": "Survived" if d["survived"] == "Yes" else "Died"}
        for d in TITANIC
    ),
    key=lambda d: (d["fate"] == "Died", d["sex"]),
)

# Each group once per variable: { id, variable, category, fate, count }.
SETS = [
    {
        "id": f"{d['class']} {d['sex']} {d['fate']}",
        "variable": variable,
        "category": d[variable],
        "fate": d["fate"],
        "count": d["count"],
    }
    for variable in ("class", "sex", "fate")
    for d in GROUPS
]


def story_titanic():
    split = flow(stack(by="id", dir="x"))
    fates = Color.palette({"Survived": "#e07a3f", "Died": "#b8bec6"})

    return (
        chart(
            SETS,
            axes={"x": False, "y": {"title": False}},
            legend=False,
            scales={"fate": {"color": fates}},
        )
        .flow(
            spread(by="variable", dir="y", spacing=140, alignment="middle"),
            spread(by="category", dir="x", spacing=24),
        )
        .mark(
            rect(w="count", h=30, fill="#333")
            .anchors(
                in_=split.anchor(at="y-start", size="count"),
                out=split.anchor(at="y-end", size="count"),
            )
            .label(
                "category",
                placement="inset-left",
                font={"size": 13, "weight": 600},
            )
            .label(
                field("count").sum(), placement="inset-right", font={"size": 13}
            )
        )
        .layer(
            chart()
            .flow(anchors(), group(by="id"))
            .mark(ribbon(dir="y", fill="fate", opacity=0.7))
        ),
        {"w": 860, "h": 370},
    )
