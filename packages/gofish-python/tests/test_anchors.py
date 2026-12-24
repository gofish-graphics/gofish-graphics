"""Anchors (#47): ``Mark.anchors``, ``flow(...).anchor(...)``, paths on
``select_all(...)``, ``attach``, and ``join``'s one-pair ``on``."""

import pytest

from gofish import (
    anchor,
    attach,
    blank,
    chart,
    create_name,
    first_fit,
    flow,
    join,
    line,
    rect,
    resolve,
    select_all,
    stack,
)
from tests._ir import ir

LINKS = [{"id": "a-b", "source": "A", "target": "B", "value": 2}]


def _strip_token_ids(d):
    if isinstance(d, dict):
        return {
            k: _strip_token_ids(v) for k, v in d.items() if k != "__gofish_token"
        }
    if isinstance(d, list):
        return [_strip_token_ids(v) for v in d]
    return d


def _data(data):
    return chart(data).mark(line()).to_ir()["root"]["data"]


def test_anchors_is_attach_written_out():
    sugared = rect(w=12, h="value").anchors(
        in_=flow(join(LINKS, on={"name": "target"}), stack(by="id", dir="y")).anchor(
            at="x-start", size="value", alignment="middle"
        )
    )
    written = attach(
        [
            rect(w=12, h="value"),
            chart(axes=False)
            .flow(join(LINKS, on={"name": "target"}), stack(by="id", dir="y"))
            .mark(blank(h="value").name(create_name("in"))),
        ],
        at="x-start",
        alignment="middle",
    )
    written._is_scope = True
    assert _strip_token_ids(ir(sugared)) == _strip_token_ids(ir(written))


def test_anchors_ir():
    root = ir(
        rect(w=12).anchors(
            in_=flow(stack(by="id", dir="y")).anchor(at="x-start", size="value"),
            out=flow(stack(by="id", dir="y")).anchor(at="x-end", size="value"),
        )
    )
    # One attach per set, each wrapping the one before; the outer one seals.
    assert root["type"] == "attach" and root["__combinator"]
    assert root["options"] == {"at": "x-end"} and root["__scope"] is True
    inner = root["children"][0]
    assert inner["type"] == "attach" and inner["options"] == {"at": "x-start"}
    assert "__scope" not in inner
    sink = inner["children"][1]
    assert sink["mark"]["h"] == "value"
    assert sink["options"] == {"axes": False}
    assert sink["mark"]["type"] == "blank"
    assert sink["mark"]["name"]["__tag"] == "in"


def test_bare_anchor_is_an_empty_flow():
    bare = rect(w=12).anchors(o=anchor(at="x-start", size=4))
    flowed = rect(w=12).anchors(o=flow().anchor(at="x-start", size=4))
    assert _strip_token_ids(ir(bare)) == _strip_token_ids(ir(flowed))


def test_anchors_needs_a_sink():
    with pytest.raises(TypeError):
        rect().anchors(in_=flow(stack(by="id", dir="y")))


def test_anchor_size_runs_along_the_edge():
    root = ir(
        rect(h=6).anchors(
            down=flow(stack(by="id", dir="x")).anchor(at="y-start", size="value")
        )
    )
    mark = root["children"][1]["mark"]
    assert mark["w"] == "value" and "h" not in mark


def test_select_all_path():
    boxes = {"type": "select", "layer": "boxes", "mode": "all"}
    assert _data(select_all("boxes")) == boxes
    assert _data(select_all("boxes").out) == {**boxes, "path": ["out"]}
    # A name that is a Python keyword needs `.path(...)`.
    assert _data(select_all("boxes").path("in")) == {**boxes, "path": ["in"]}
    assert _data(select_all("boxes").rows[0].tip) == {
        **boxes,
        "path": ["rows", 0, "tip"],
    }
    named = create_name("boxes")
    assert _data(select_all(named).out)["layer"] == named.to_dict()


def test_select_all_list():
    both = _data([select_all("days").down, select_all("moods").up])
    assert [(d["layer"], d["path"]) for d in both] == [
        ("days", ["down"]),
        ("moods", ["up"]),
    ]
    with pytest.raises(TypeError):
        _data([select_all("days"), {"id": 1}])


def test_resolve_from_a_path():
    op = ir(resolve(["from"], from_=select_all("boxes").out, key="key"))
    assert op["from"] == {
        "type": "select",
        "layer": "boxes",
        "path": ["out"],
        "mode": "all",
    }


def test_join_on_pair():
    assert ir(join(LINKS, on={"name": "source"}))["on"] == {"name": "source"}
    assert ir(join(LINKS, on="id"))["on"] == "id"
    with pytest.raises(ValueError):
        join(LINKS, on={"a": "b", "c": "d"})


def test_anchors_tooltip_in_any_order():
    # The tooltip is on the whole mark's IR whatever is chained around it; the
    # JS reads it as the tooltip of the mark inside (anchors.test.ts).
    def bars():
        return rect(w="value", h=6).anchors(o=anchor(at="x-end"))

    first = ir(bars().tooltip(["value"]).label("name").name("bars"))
    last = ir(bars().label("name").name("bars").tooltip(["value"]))
    assert _strip_token_ids(first) == _strip_token_ids(last)
    assert first["type"] == "attach"
    assert first["tooltip"] == ["value"] and first["name"] == "bars"


def test_anchors_inside_a_first_fit():
    def node(w):
        return rect(w=w, h="value").anchors(
            out=flow(stack(by="id", dir="y")).anchor(at="x-end", size="value")
        )

    def mark_ir(mark):
        return _strip_token_ids(chart(LINKS).mark(mark).to_ir()["root"]["mark"])

    assert mark_ir(first_fit([node(200), node(12)])) == {
        "type": "firstFit",
        "alternatives": [mark_ir(node(200)), mark_ir(node(12))],
    }
