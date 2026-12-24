"""Equivalent of NodeLink.stories.tsx — Forward Syntax/NodeLink."""

from gofish import chart, circle, line, resolve, scatter, select_all

NODES = [
    {"id": "a", "grp": 0, "row": 0},
    {"id": "b", "grp": 1, "row": 1},
    {"id": "c", "grp": 1, "row": 2},
    {"id": "d", "grp": 2, "row": 3},
    {"id": "e", "grp": 2, "row": 4},
]

EDGES = [
    {"source": "a", "target": "b"},
    {"source": "a", "target": "c"},
    {"source": "b", "target": "d"},
    {"source": "c", "target": "d"},
    {"source": "c", "target": "e"},
]


def story_basic():
    return (
        chart(NODES, axes=False, w=400, h=400)
        .flow(scatter(by="id", x="grp", y="row"))
        .mark(circle(r=14, fill="#4e79a7").name("nodes"))
        .layer(
            chart(EDGES)
            .flow(resolve(["source", "target"], from_=select_all("nodes")))
            .mark(line(from_="source", to="target", stroke="#888", stroke_width=1.5))
        ),
        {},
    )
