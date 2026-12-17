"""Anchors (#47): ``Mark.anchors``, ``flow(...).anchor(...)``, ``anchors()``,
``attach``, and ``join``'s one-pair ``on``."""

import pytest

from gofish import (
    anchor,
    anchors,
    attach,
    chart,
    create_name,
    flow,
    join,
    rect,
    resolve,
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
            .mark(anchor(size="value").name(create_name("in"))),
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
    assert sink["options"] == {"axes": False}
    assert sink["mark"]["type"] == "anchor"
    assert sink["mark"]["name"]["__tag"] == "in"


def test_anchors_needs_a_sink():
    with pytest.raises(TypeError):
        rect().anchors(in_=flow(stack(by="id", dir="y")))


def test_anchors_operator_and_resolve_from():
    assert ir(anchors()) == {"type": "anchors"}
    assert ir(anchors("out")) == {"type": "anchors", "name": "out"}
    op = ir(resolve(["from"], from_=anchors("out"), key="key"))
    assert op["from"] == {"type": "anchors", "name": "out"}
    assert ir(resolve(["from"], from_=anchors()))["from"] == {"type": "anchors"}


def test_join_on_pair():
    assert ir(join(LINKS, on={"name": "source"}))["on"] == {"name": "source"}
    assert ir(join(LINKS, on="id"))["on"] == "id"
    with pytest.raises(ValueError):
        join(LINKS, on={"a": "b", "c": "d"})
