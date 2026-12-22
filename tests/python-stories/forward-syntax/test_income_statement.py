"""Equivalent of IncomeStatement.stories.tsx — Forward Syntax/Income Statement."""

from gofish import (
    Color,
    chart,
    flow,
    group,
    join,
    rect,
    ribbon,
    select_all,
    spread,
    stack,
)

from python_stories.data import INCOME_LINKS, INCOME_NODES

# Lines of the statement, { name, depth, kind, value, amount }, and the flows
# between them, { id, source, target, kind, value }. `amount` is label text.
NODES = [{**d, "amount": f"${d['value'] / 1000:.1f}B"} for d in INCOME_NODES]

KINDS = Color.palette(
    {"revenue": "#8c96a3", "profit": "#3f9b6c", "cost": "#d1605e"}
)


def story_apple():
    return (
        chart(
            NODES,
            axes=False,
            legend=False,
            scales={"kind": {"color": KINDS}},
        )
        .flow(
            spread(by="depth", dir="x", spacing=170, alignment="middle"),
            spread(by="name", dir="y", spacing=44),
        )
        .mark(
            rect(w=14, h="value", fill="kind")
            .anchors(
                in_=flow(
                    join(INCOME_LINKS, on={"name": "target"}),
                    stack(by="id", dir="y", reverse=True),
                ).anchor(at="x-start", size="value"),
                out=flow(
                    join(INCOME_LINKS, on={"name": "source"}),
                    stack(by="id", dir="y", reverse=True),
                ).anchor(at="x-end", size="value"),
            )
            .label(
                "name",
                placement="outset-top",
                offset=19,
                font={"size": 13, "weight": 600},
                color="#333",
            )
            .label(
                "amount",
                placement="outset-top",
                offset=4,
                font={"size": 12},
                color="#333",
            )
            .name("nodes")
        )
        .layer(
            chart([select_all("nodes").out, select_all("nodes").path("in")])
            .flow(group(by="id"))
            .mark(ribbon(fill="kind", opacity=0.4))
        ),
        {"w": 1040, "h": 560},
    )
