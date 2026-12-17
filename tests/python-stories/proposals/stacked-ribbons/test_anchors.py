"""Equivalent of Anchors.stories.tsx — Proposals/Stacked Ribbons/Anchors.

Anchors (#47): ``.anchors(...)`` on a mark, ``flow(...).anchor(...)``, and
``anchors()``. Every story is ported but the energy sankey, whose dataset
has no Python copy; it uses the same constructs as the small sankeys.
"""

from gofish import (
    Curve,
    anchors,
    chart,
    circle,
    field,
    flow,
    fr,
    group,
    join,
    layer,
    line,
    rect,
    resolve,
    ribbon,
    select_all,
    spread,
    stack,
)

# ── Data ────────────────────────────────────────────────────────────────────
# The small lossy graph: D takes in 7 and sends out 5.
SMALL_LINKS = [
    {"id": "a-c", "source": "A", "target": "C", "value": 5},
    {"id": "a-d", "source": "A", "target": "D", "value": 3},
    {"id": "b-c", "source": "B", "target": "C", "value": 2},
    {"id": "b-d", "source": "B", "target": "D", "value": 4},
    {"id": "c-e", "source": "C", "target": "E", "value": 4},
    {"id": "c-f", "source": "C", "target": "F", "value": 3},
    {"id": "d-e", "source": "D", "target": "E", "value": 2},
    {"id": "d-f", "source": "D", "target": "F", "value": 3},
]
SMALL_DEPTH = {"A": 0, "B": 0, "C": 1, "D": 1, "E": 2, "F": 2}


def _node_value(name, links):
    return max(
        sum(l["value"] for l in links if l["source"] == name),
        sum(l["value"] for l in links if l["target"] == name),
    )


def _with_orders(nodes, links):
    row, seen = {}, {}
    for n in nodes:
        i = seen.get(n["depth"], 0)
        row[n["name"]] = i
        seen[n["depth"]] = i + 1
    return [
        {**l, "sourceOrder": row[l["source"]], "targetOrder": row[l["target"]]}
        for l in links
    ]


SMALL_NODES = [
    {"name": name, "depth": depth, "value": _node_value(name, SMALL_LINKS)}
    for name, depth in SMALL_DEPTH.items()
]
SMALL = {"nodes": SMALL_NODES, "links": _with_orders(SMALL_NODES, SMALL_LINKS)}


def _sankey(data, alignment, spacing=100):
    al = {} if alignment is None else {"alignment": alignment}
    links = data["links"]
    return (
        chart(data["nodes"])
        .flow(
            spread(by="depth", dir="x", spacing=spacing),
            spread(by="name", dir="y", spacing=10),
        )
        .mark(
            rect(w=12, h="value").anchors(
                in_=flow(
                    join(links, on={"name": "target"}),
                    stack(by=field("id").sort("sourceOrder", "desc"), dir="y"),
                ).anchor(at="x-start", size="value", **al),
                out=flow(
                    join(links, on={"name": "source"}),
                    stack(by=field("id").sort("targetOrder", "desc"), dir="y"),
                ).anchor(at="x-end", size="value", **al),
            )
        )
        .layer(
            chart()  # the nodes from the tier before
            .flow(anchors(), group(by="id"))
            .mark(ribbon(fill="source", opacity=0.45))
        )
    )


SHOW = {"axes": False, "legend": False}


def story_slack_default():
    return _sankey(SMALL, None), {"w": 500, "h": 300, **SHOW}


def story_slack_start():
    return _sankey(SMALL, "start"), {"w": 500, "h": 300, **SHOW}


def story_slack_middle():
    return _sankey(SMALL, "middle"), {"w": 500, "h": 300, **SHOW}


def story_slack_end():
    return _sankey(SMALL, "end"), {"w": 500, "h": 300, **SHOW}


# ── A node with no height ───────────────────────────────────────────────────
# The nodes table has no value column; the rect has no h.
def story_node_no_height():
    links = SMALL["links"]
    return (
        chart([{"name": n["name"], "depth": n["depth"]} for n in SMALL_NODES])
        .flow(
            spread(by="depth", dir="x", spacing=100),
            spread(by="name", dir="y", spacing=10),
        )
        .mark(
            rect(w=12).anchors(
                in_=flow(
                    join(links, on={"name": "target"}),
                    stack(by=field("id").sort("sourceOrder", "desc"), dir="y"),
                ).anchor(at="x-start", size="value", alignment="middle"),
                out=flow(
                    join(links, on={"name": "source"}),
                    stack(by=field("id").sort("targetOrder", "desc"), dir="y"),
                ).anchor(at="x-end", size="value", alignment="middle"),
            )
        )
        .layer(
            chart()
            .flow(anchors(), group(by="id"))
            .mark(ribbon(fill="source", opacity=0.45))
        ),
        {"w": 500, "h": 300, **SHOW},
    )


# ── School days: the nodes are drawn from the link rows ─────────────────────
DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri"]
EMOTIONS = ["happy", "calm", "bored", "anxious"]
COUNTS = [
    [5, 3, 2, 4],
    [6, 4, 3, 2],
    [3, 5, 4, 3],
    [4, 2, 5, 2],
    [8, 4, 1, 1],
]
FEELINGS = [
    {"id": f"{day}-{emotion}", "day": day, "emotion": emotion, "count": COUNTS[i][j]}
    for i, day in enumerate(DAYS)
    for j, emotion in enumerate(EMOTIONS)
]


def story_school_days():
    day = (
        rect(w="count", h=6)
        .anchors(
            down=flow(stack(by="emotion", dir="x")).anchor(
                at="y-start", size="count", alignment="middle"
            )
        )
        .name("bars")
    )
    emotion = (
        rect(w="count", h=6)
        .anchors(
            up=flow(stack(by="day", dir="x")).anchor(
                at="y-end", size="count", alignment="middle"
            )
        )
        .name("bars")
    )
    return (
        layer(
            [
                spread(
                    [
                        chart(FEELINGS)
                        .flow(spread(by="day", dir="x", spacing=16))
                        .mark(day),
                        chart(FEELINGS)
                        .flow(spread(by="emotion", dir="x", spacing=16))
                        .mark(emotion),
                    ],
                    dir="y",
                    spacing=140,
                ),
                chart(select_all("bars"))
                .flow(anchors(), group(by="id"))
                .mark(ribbon(dir="y", fill="emotion", opacity=0.6)),
            ]
        ),
        {"w": 560, "h": 320, **SHOW},
    )


# ── Named ports ─────────────────────────────────────────────────────────────
BOXES = [
    {"id": "seed", "col": 0},
    {"id": "read", "col": 0},
    {"id": "mix", "col": 1},
    {"id": "scale", "col": 1},
    {"id": "sum", "col": 2},
]


def _port(id, p):
    return {"id": id, "port": p, "key": f"{id}.{p}"}


IN_PORTS = [
    _port("mix", "a"),
    _port("mix", "b"),
    _port("scale", "x"),
    _port("scale", "k"),
    _port("sum", "a"),
    _port("sum", "b"),
]
OUT_PORTS = [
    _port("seed", "out"),
    _port("read", "out"),
    _port("mix", "out"),
    _port("mix", "carry"),
    _port("scale", "out"),
    _port("sum", "out"),
]
# edges: {from, to} hold port keys such as "mix.a"
EDGES = [
    {"from": "seed.out", "to": "mix.a"},
    {"from": "read.out", "to": "mix.b"},
    {"from": "mix.out", "to": "scale.x"},
    {"from": "mix.carry", "to": "sum.b"},
    {"from": "scale.out", "to": "sum.b"},
    {"from": "read.out", "to": "sum.a"},
]


def story_ports():
    return (
        chart(BOXES)
        .flow(
            spread(by="col", dir="x", spacing=130),
            spread(by="id", dir="y", spacing=40),
        )
        .mark(
            rect(w=100, h=90)
            .anchors(
                in_=flow(
                    join(IN_PORTS, on="id"),
                    spread(by="port", dir="y", spacing=0),
                ).anchor(at="x-start", size=fr(1)),
                out=flow(
                    join(OUT_PORTS, on="id"),
                    spread(by="port", dir="y", spacing=0),
                ).anchor(at="x-end", size=fr(1)),
            )
            .name("boxes")
        )
        .layer(
            chart(EDGES)
            .flow(
                resolve(["from"], from_=anchors("out"), key="key"),
                resolve(["to"], from_=anchors("in"), key="key"),
            )
            .mark(line(from_="from", to="to", curve=Curve.bezier()))
        )
        # The dots read the boxes by name. Today this draws one circle at the
        # origin, not one per anchor (#1493).
        .layer(chart(select_all("boxes")).flow(anchors()).mark(circle(r=3))),
        {"w": 800, "h": 420, **SHOW},
    )


# ── Two sankeys in one layer: the anchors do not leak ──────────────────────
SMALL2_LINKS = [
    {"id": "a-c", "source": "A", "target": "C", "value": 2},
    {"id": "a-d", "source": "A", "target": "D", "value": 6},
    {"id": "b-c", "source": "B", "target": "C", "value": 5},
    {"id": "b-d", "source": "B", "target": "D", "value": 1},
    {"id": "c-e", "source": "C", "target": "E", "value": 3},
    {"id": "c-f", "source": "C", "target": "F", "value": 4},
    {"id": "d-e", "source": "D", "target": "E", "value": 5},
    {"id": "d-f", "source": "D", "target": "F", "value": 2},
]
SMALL2_NODES = [
    {"name": name, "depth": depth, "value": _node_value(name, SMALL2_LINKS)}
    for name, depth in SMALL_DEPTH.items()
]
SMALL2 = {"nodes": SMALL2_NODES, "links": _with_orders(SMALL2_NODES, SMALL2_LINKS)}


def story_two_sankeys():
    return (
        spread(
            [_sankey(SMALL, "middle", 80), _sankey(SMALL2, "middle", 80)],
            dir="x",
            spacing=80,
        ),
        {"w": 900, "h": 300, **SHOW},
    )
