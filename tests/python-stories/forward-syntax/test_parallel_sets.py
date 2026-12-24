"""Equivalent of ParallelSets.stories.tsx — Forward Syntax/Parallel Sets."""

from gofish import (
    Color,
    chart,
    field,
    flow,
    rect,
    resolve,
    ribbon,
    select_all,
    spread,
    stack,
)

from python_stories.data import TITANIC



def _group(d):
    fate = "Survived" if d["survived"] == "Yes" else "Died"
    return {**d, "id": f"{d['class']} {d['sex']} {fate}", "fate": fate}


# The groups of passengers and crew, { id, class, sex, fate, count }, in the
# order they sit in a bar: survivors first, and women first among them.
GROUPS = sorted(
    map(_group, TITANIC), key=lambda d: (d["fate"] == "Died", d["sex"])
)

# Each group once per variable: { key, variable, category, count }.
SETS = [
    {
        "key": f"{d['id']} {variable}",
        "variable": variable,
        "category": d[variable],
        "count": d["count"],
    }
    for variable in ("class", "sex", "fate")
    for d in GROUPS
]

# Each group's two steps, class to sex and sex to fate: { from, to, fate }.
# Later rows are drawn on top, so the survivors come last.
STEPS = [
    {"from": f"{d['id']} {a}", "to": f"{d['id']} {b}", "fate": d["fate"]}
    for d in reversed(GROUPS)
    for a, b in (("class", "sex"), ("sex", "fate"))
]


def story_titanic():
    split = flow(stack(by="key", dir="x"))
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
            .name("bars")
        )
        .layer(
            chart(STEPS)
            .flow(
                resolve(["from"], from_=select_all("bars").out),
                resolve(["to"], from_=select_all("bars").path("in")),
            )
            .mark(
                ribbon(from_="from", to="to", dir="y", fill="fate", opacity=0.7)
            )
        ),
        {"w": 860, "h": 370},
    )
