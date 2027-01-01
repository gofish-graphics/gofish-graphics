"""Tests for AST to IR conversion."""

import pytest
from gofish import (
    first_fit,
    chart,
    layer,
    LayerBuilder,
    spread,
    stack,
    derive,
    compose,
    field,
    chunk,
    filter,
    log,
    ref,
    select_all,
    normalize,
    repeat,
    rect,
    circle,
    line,
    ribbon,
    ellipse,
    petal,
    text,
    image,
    Constraint,
    Domain,
    Trait,
    Unit,
    Calendar,
    Binning,
    datum,
    scatter,
    arrow,
    Color,
    Coord,
    typed,
    Cell,
    Merge,
    Pattern,
    Tone,
)
import base64
import pathlib
import json

from gofish.arrow_utils import arrow_to_records
from gofish.ast import RelatableMark, _RefProxy, answer, ir_payload

from ._ir import _b64, call, ir


class TestOperators:
    """Test operator creation and serialization."""

    def test_spread_operator_missing_dir(self):
        """Test spread operator requires dir."""
        with pytest.raises(ValueError, match="requires 'dir' option"):
            spread(by="field")

    def test_stack_operator_missing_dir(self):
        """Test stack operator requires dir."""
        with pytest.raises(ValueError, match="requires 'dir' option"):
            stack(by="field")

    def test_stack_combinator_form(self):
        """Test stack([marks], dir=...) returns a combinator-form Mark."""
        m = stack([rect(h="a"), rect(h="b")], dir="y")
        d = ir(m)
        assert d["type"] == "stack"
        assert d["__combinator"] is True
        assert d["options"] == {"dir": "y"}
        assert len(d["children"]) == 2
        assert d["children"][0]["type"] == "rect"

    def test_stack_combinator_rejects_by(self):
        """Test combinator-form stack rejects the operator-only `by` kwarg."""
        with pytest.raises(ValueError, match="does not accept"):
            stack([rect(h="a")], by="field", dir="y")

    def test_derive_operator(self):
        """Test derive operator."""
        fn = lambda d: d
        op = derive(fn)
        assert op.op_type == "derive"
        assert op.fn is fn
        assert "lambdaId" in ir(op)
        assert ir(op)["type"] == "derive"

    def test_a_typed_derive_result_carries_its_types(self):
        """A derive callback that returns ``typed(...)`` rows answers with a
        table reference that carries the rows' column types, in the wire
        form of ``typed``'s values."""
        op = derive(
            lambda d: typed(
                d,
                values={
                    "month": Unit(
                        domain=Domain.discrete(["Jan", "Feb"]), traits=[Trait.ordered()]
                    ),
                    "at": Unit.time(zone="America/New_York"),
                },
            )
        )
        expected = {
            "month": {"HasLevels": {"levels": ["Jan", "Feb"]}, "HasOrder": {}},
            "at": {
                "HasUnit": {
                    "unit": "instant",
                    "traits": {},
                    "difference": {"unit": "duration", "traits": {"CanSum": {}}},
                    "zone": "America/New_York",
                },
            },
        }
        _, callbacks = ir_payload(chart([]).flow(op).mark(rect()))
        rows = [{"month": "Jan", "at": "2024-01-01"}]
        reply = answer(callbacks, ir(op)["lambdaId"], _b64(rows), _b64([]))
        assert reply["root"]["type"] == "table"
        assert reply["root"]["values"] == expected
        assert "schema" not in ir(op)
        plain = derive(lambda d: d)
        _, callbacks = ir_payload(chart([]).flow(plain).mark(rect()))
        reply = answer(callbacks, ir(plain)["lambdaId"], _b64(rows), _b64([]))
        assert "values" not in reply["root"]

    def test_derive_operator_unique_ids(self):
        """Test derive operators have unique lambda IDs."""
        fn = lambda d: d
        op1 = derive(fn)
        op2 = derive(fn)
        assert op1.lambda_id != op2.lambda_id

    def test_log_operator_no_prefix(self):
        """Test log operator without prefix."""
        op = log()
        assert op.op_type == "log"
        d = ir(op)
        assert d["type"] == "log"
        assert "prefix" not in d

    def test_filter_field_predicate(self):
        """A field predicate filter serializes as {type: filter, predicate}."""
        op = filter(field("day").between(100, 120, closed="right"))
        assert ir(op) == {
            "type": "filter",
            "predicate": {"field": "day", "between": [100, 120], "closed": "right"},
        }

    def test_filter_field_predicate_default_closed(self):
        """An unset `closed` stays off the wire (JS defaults it to "both")."""
        op = filter(field("day").between(1, 2))
        assert ir(op) == {
            "type": "filter",
            "predicate": {"field": "day", "between": [1, 2]},
        }

    def test_between_rejects_pipeline_ops(self):
        """A predicate is not a value slot: ops on the field are an error."""
        with pytest.raises(ValueError, match="does not apply the expression"):
            field("x").bin(Binning.step(10)).between(0, 1)

    def test_bin_partitions_wire(self):
        """`.bin` takes a Calendar value, Binning.step or Binning.thresholds, and
        writes the partition's wire form (camelCase keys, as JS reads them)."""
        assert field("d").bin(Calendar.month(every=3))["ops"] == [
            {"op": "bin", "partition": {"kind": "month", "every": 3}}
        ]
        assert field("d").bin(Calendar.week(start="sunday"))["ops"] == [
            {"op": "bin", "partition": {"kind": "week", "start": "sunday"}}
        ]
        assert field("x").bin(Binning.step(0.5))["ops"] == [
            {"op": "bin", "partition": {"kind": "step", "size": 0.5}}
        ]
        assert field("x").bin(Binning.thresholds([1, 2, 5]))["ops"] == [
            {"op": "bin", "partition": {"kind": "thresholds", "thresholds": [1, 2, 5]}}
        ]
        assert field("x").bin(Binning.quantiles(10))["ops"] == [
            {"op": "bin", "partition": {"kind": "quantiles", "quantiles": 10}}
        ]
        assert field("x").bin(Binning.quantiles([0.25, 0.75]))["ops"] == [
            {"op": "bin", "partition": {"kind": "quantiles", "quantiles": [0.25, 0.75]}}
        ]
        assert field("x").bin()["ops"] == [{"op": "bin"}]

    def test_median_fold_wire(self):
        """`.median()` is a fold, written as its op, as `.mean()` is."""
        assert field("y").median()["ops"] == [{"op": "median"}]

    def test_kde(self):
        """`kde` makes one row whose column holds the sample as a kernel
        density's data form, keeping the columns that are constant, as JS
        `kde` does."""
        from gofish import kde

        rows = [
            {"month": "Jan", "t": 3.0, "day": 1},
            {"month": "Jan", "t": None, "day": 2},
            {"month": "Jan", "t": 5.0, "day": 3},
        ]
        assert kde("t")(rows) == [
            {
                "month": "Jan",
                "t": {"type": "dist", "family": "kde", "params": {"values": [3.0, 5.0]}},
            }
        ]
        assert kde("t", bandwidth=0.5)(rows)[0]["t"]["params"]["bandwidth"] == 0.5
        assert kde("t")([]) == []
        with pytest.raises(ValueError, match="bandwidth must be a positive number"):
            kde("t", bandwidth=0)

    def test_bin_product_and_chain_wire(self):
        """A product is a list partition on one bin op; a chain is one bin op
        per `.bin`."""
        assert field("d").bin([Calendar.year, Calendar.month])["ops"] == [
            {
                "op": "bin",
                "partition": [
                    {"kind": "year"},
                    {"kind": "month"},
                ],
            }
        ]
        assert field("d").bin(Calendar.year).bin(Calendar.month)["ops"] == [
            {"op": "bin", "partition": {"kind": "year"}},
            {"op": "bin", "partition": {"kind": "month"}},
        ]
        with pytest.raises(TypeError, match="two or more"):
            field("d").bin([Calendar.month])
        with pytest.raises(TypeError, match="two or more"):
            field("d").bin([Calendar.year, Binning.step(1)])

    def test_bin_rejects_other_partitions(self):
        """The untagged forms and the removed kwargs are gone, and a Binning kind
        of two fields names the key that takes it."""
        with pytest.raises(TypeError, match="Calendar value"):
            field("x").bin({"step": 1})
        with pytest.raises(TypeError):
            field("x").bin(step=1)
        with pytest.raises(TypeError, match=r"struct\(x=\.\.\., y=\.\.\.\)\.bin\(Binning\.hex"):
            field("x").bin(Binning.hex(radius=1))
        with pytest.raises(ValueError, match="must be > 0"):
            Binning.step(0)
        with pytest.raises(ValueError, match=">= 1"):
            Binning.thresholds(0)
        with pytest.raises(TypeError):
            Binning.step(size=1)

    def test_filter_callable_is_derive(self):
        """A Python function predicate runs through the derive bridge."""
        op = filter(lambda row: row["day"] > 1)
        assert ir(op)["type"] == "derive"
        assert op.fn([{"day": 1}, {"day": 2}]) == [{"day": 2}]

    def test_spread_by_chunk(self):
        """chunk(size) is a by key that crosses the wire as data."""
        assert chunk(5) == {"type": "chunk", "size": 5}
        d = ir(spread(by=chunk(5), dir="y"))
        assert d["by"] == {"type": "chunk", "size": 5}

    def test_chunk_rejects_a_size_below_one(self):
        with pytest.raises(ValueError, match="chunk"):
            chunk(0)
        with pytest.raises(ValueError, match="chunk"):
            chunk(2.5)  # type: ignore[arg-type]

    def test_filter_rejects_other_values(self):
        with pytest.raises(TypeError, match="filter"):
            filter("day")

    def test_log_operator_with_prefix(self):
        """Test log operator with prefix."""
        op = log("my label")
        d = ir(op)
        assert d["type"] == "log"
        assert d["prefix"] == "my label"


class TestCompose:
    """Test compose() flow fragments."""

    def test_flow_expands_fragment_in_order(self):
        """A fragment in .flow() becomes its operators, left to right."""
        node = (
            chart([{"category": "A"}])
            .flow(compose(spread(by="category", dir="x"), stack(dir="y")))
            .mark(rect(w=1, h=1))
            .to_ir()["root"]
        )
        ops = node["operators"]
        assert [op["type"] for op in ops] == ["spread", "stack"]
        assert ops[0]["by"] == "category"

    def test_nested_fragments_flatten(self):
        """Nested fragments flatten and keep their order."""
        a, b, c = spread(dir="x"), stack(dir="y"), log("c")
        fragment = compose(a, compose(b, compose(c)))
        assert fragment.operators == (a, b, c)
        builder = chart([]).flow(fragment)
        assert builder.operators == [a, b, c]

    def test_empty_compose_is_identity(self):
        """compose() adds no operators."""
        op = spread(dir="x")
        assert chart([]).flow(compose(), op, compose()).operators == [op]

    def test_fragment_keeps_derive_lambdas(self):
        """A derive inside a fragment is still registered with the bridge."""
        d = derive(lambda rows: rows)
        builder = chart([{"a": 1}]).flow(compose(d, spread(dir="x")))
        ops = builder.mark(rect(w=1, h=1)).to_ir()["root"]["operators"]
        assert ops[0] == {"type": "derive", "lambdaId": d.lambda_id}


class TestMarkZOrder:
    """`.z_order(value)`: a number, or a function JS calls through the bridge
    once with the inputs of every mark instance a grouping applies it to."""

    def test_number(self):
        assert ir(rect(h="value").z_order(2))["zOrder"] == 2

    def test_function_is_an_accessor(self):
        m = ribbon(opacity=0.7).z_order(lambda d: 1 if d[0]["site"] == "M" else 0)
        lambda_id = ir(m)["zOrder"]["__gofish_lambda"]
        # JS calls it once with every instance's input: the list each mark
        # instance is bound to.
        assert call(m, lambda_id, [[{"site": "M"}], [{"site": "G"}]]) == [1, 0]

    def test_function_reads_refs_with_pluck(self):
        """The input of a mark over refs is a list of refs, which JS sends as
        `BridgeRef`s with their datums beside them; the function gets
        `_InputRef`s."""
        from gofish import pluck
        from gofish.arrow_utils import BridgeRef

        m = ribbon().z_order(lambda d: 1 if pluck(d, "site") == ["M"] else 0)
        lambda_id = ir(m)["zOrder"]["__gofish_lambda"]
        refs = [[{"site": "M"}], [{"site": "M"}]]
        assert call(m, lambda_id, [[BridgeRef(0), BridgeRef(1)]], refs) == [1]


class TestMarkTooltip:
    """`.tooltip(fields=None)`: `True`, or the list of fields, on the mark's IR
    (#1395)."""

    def test_no_fields(self):
        assert ir(rect(w="share").tooltip())["tooltip"] is True

    def test_fields_in_order(self):
        m = rect(w="share").tooltip(["share", "path"])
        assert ir(m)["tooltip"] == ["share", "path"]

    def test_absent_by_default(self):
        assert "tooltip" not in ir(rect(w="share"))

    def test_kept_through_other_modifiers(self):
        m = rect(w="share").tooltip(["n"]).name("bars").z_order(1)
        node = ir(m)
        assert node["tooltip"] == ["n"] and node["name"] == "bars"

    def test_a_bare_string_is_an_error(self):
        # A str is a sequence of letters, not the list of one field.
        with pytest.raises(TypeError, match=r'\["lake"\]'):
            rect(w="share").tooltip("lake")

    def test_translate_in_either_order(self):
        # The IR carries both, whichever comes first; the JS side chains
        # them in one order and `.translate()` keeps the tooltip on the mark.
        a = ir(line(x="year", y="v").translate(y=5).tooltip(["year"]))
        b = ir(line(x="year", y="v").tooltip(["year"]).translate(y=5))
        assert a == b
        assert a["tooltip"] == ["year"] and a["translate"] == {"y": 5}

    def test_in_a_chart(self):
        from gofish import chart, spread

        doc = (
            chart([{"path": "a", "share": 0.1}])
            .flow(spread(by="path", dir="y"))
            .mark(rect(w="share").tooltip())
            .to_ir()
        )
        assert doc["root"]["mark"]["tooltip"] is True

    def test_a_ref_has_no_tooltip(self):
        from gofish import ref

        with pytest.raises(TypeError, match="tooltip"):
            ref("bars").tooltip()


class TestMarkName:
    """Test Mark.name() method."""

    def test_name_returns_new_mark(self):
        """Test .name() returns a new Mark with name set."""
        m = rect(h="value")
        named = m.name("bars")
        assert named is not m
        assert named._name == "bars"
        assert m._name is None

    def test_name_in_to_dict(self):
        """Test name appears in to_dict() output."""
        m = rect(h="value").name("bars")
        d = ir(m)
        assert d["name"] == "bars"
        assert d["type"] == "rect"
        assert d["h"] == "value"

    def test_no_name_not_in_to_dict(self):
        """Test name not present in to_dict() when not set."""
        m = rect(h="value")
        d = ir(m)
        assert "name" not in d


class TestOperatorName:
    """`.name()` on an operator names each group it makes (#802)."""

    def test_name_in_ir(self):
        d = ir(spread(by="site", dir="x").name("sites"))
        assert d["name"] == "sites"
        assert d["type"] == "spread"
        assert d["by"] == "site"

    def test_no_name_not_in_ir(self):
        assert "name" not in ir(spread(by="site", dir="x"))

    def test_name_returns_new_operator(self):
        op = spread(by="site", dir="x")
        named = op.name("sites")
        assert named is not op
        assert op._name is None

    @pytest.mark.parametrize(
        "op",
        [
            spread(by="site", dir="x").name("sites").label("site"),
            spread(by="site", dir="x").label("site").name("sites"),
            spread(by="site", dir="x").name("sites").translate(y=5),
            spread(by="site", dir="x").translate(y=5).name("sites"),
        ],
    )
    def test_name_survives_chained_calls(self, op):
        d = ir(op)
        assert d["name"] == "sites"
        assert "label" in d or "translate" in d

    def test_derive_has_no_name(self):
        with pytest.raises(NotImplementedError):
            derive(lambda rows: rows).name("x")


class TestRefData:
    """Test `ref(...)` / `select_all(...)` used as chart data."""

    def test_select_all_returns_ref_proxy(self):
        """Test select_all() returns a _RefProxy carrying multiplicity='all'."""
        s = select_all("bars")
        assert isinstance(s, _RefProxy)
        assert s.multiplicity == "all"
        assert s._sel() == ["bars"]

    def test_ref_singular_multiplicity(self):
        """Test ref() yields a _RefProxy with no (singular) multiplicity."""
        r = ref("bars")
        assert isinstance(r, _RefProxy)
        assert r.multiplicity is None

    def test_chart_with_ref_data_ir(self):
        """Test chart(ref(...)) serializes data as select spec, mode 'one'."""
        c = chart(ref("bars")).mark(line())
        node = c.to_ir()["root"]
        assert node["data"] == {"type": "select", "layer": "bars", "mode": "one"}

    def test_chart_with_select_all_data_ir(self):
        """Test chart(select_all(...)) serializes with mode 'all'."""
        c = chart(select_all("bars")).mark(line())
        node = c.to_ir()["root"]
        assert node["data"] == {"type": "select", "layer": "bars", "mode": "all"}

    def test_select_all_inline_raises(self):
        """select_all() cannot be used inline in a layout."""
        with pytest.raises(ValueError, match="cannot be used inline"):
            ir(select_all("bars"))

    def test_chart_with_regular_data_ir(self):
        """A chart's own rows are a table it names by id; the rows travel
        beside the IR (`ir_payload`)."""
        c = chart([{"x": 1}]).mark(rect(h="x"))
        node = c.to_ir()["root"]
        assert node["data"] == {"type": "table", "id": "t0"}


class TestColorConfig:
    """Test palette() and gradient() color config."""

    def test_palette_string(self):
        """Test palette() with string name."""
        p = Color.palette("tableau10")
        assert p == {"_tag": "palette", "values": "tableau10"}

    def test_palette_list(self):
        """Test palette() with color list."""
        p = Color.palette(["red", "blue", "green"])
        assert p == {"_tag": "palette", "values": ["red", "blue", "green"]}

    def test_gradient_string(self):
        """Test gradient() with single color."""
        g = Color.gradient("blue")
        assert g == {"_tag": "gradient", "stops": "blue"}

    def test_gradient_list(self):
        """Test gradient() with stop list."""
        g = Color.gradient(["#fff", "#000"])
        assert g == {"_tag": "gradient", "stops": ["#fff", "#000"]}

    def test_palette_in_chart_options(self):
        """Test palette flows through chart options to IR."""
        c = chart([{"x": 1}], scales={"discrete": {"color": Color.palette("tableau10")}}).mark(rect(h="x"))
        node = c.to_ir()["root"]
        assert node["options"]["scales"]["discrete"]["color"] == {"_tag": "palette", "values": "tableau10"}

    def test_diverging_field(self):
        """A field's midpoint is stated on its type, and crosses the wire as
        its column type's HasMidpoint; the gradient takes only its stops."""
        g = Color.gradient(["#00f", "#fff", "#f00"])
        assert g == {"_tag": "gradient", "stops": ["#00f", "#fff", "#f00"]}
        with pytest.raises(TypeError, match=r"Color.gradient takes only its stops"):
            Color.gradient("blues", midpoint=0)
        anomaly = Unit(traits=[Trait.diverging(0)])
        c = chart(
            typed([{"year": "a", "anomaly": -1.2}], values={"anomaly": anomaly}),
            scales={"anomaly": {"color": g}},
        ).mark(rect(w=10, h=10, fill="anomaly"))
        assert c.to_ir()["root"]["data"]["values"]["anomaly"] == {
            "HasMidpoint": {"at": 0}
        }
        assert repr(anomaly) == "Unit(traits=[Trait.diverging(0)])"

    def test_stated_domains_in_chart_options(self):
        """A pair, Domain.extent() and Domain.extent().nice() cross as plain
        values."""
        assert Domain.extent() == {"kind": "extent"}
        assert Domain.extent().nice() == {"kind": "extent", "rounded": True}
        c = chart(
            [{"x": 1, "y": 2}],
            scales={
                "x": {"domain": [0, 100]},
                "y": {"domain": Domain.extent().nice()},
            },
        ).mark(rect(h="x", w="y"))
        scales = c.to_ir()["root"]["options"]["scales"]
        assert scales["x"] == {"domain": [0, 100]}
        assert scales["y"] == {"domain": {"kind": "extent", "rounded": True}}

    def test_size_in_chart_options(self):
        """An entry's size crosses the wire beside its domain and color."""
        c = chart(
            [{"x": 1, "pop": 2}],
            scales={"pop": {"domain": [0, 1e9], "size": 60, "color": Color.gradient("blues")}},
        ).mark(circle(area="pop"))
        entry = c.to_ir()["root"]["options"]["scales"]["pop"]
        assert entry["size"] == 60 and entry["domain"] == [0, 1e9]

    def test_background_record_in_chart_options(self):
        """A background is a paint, or a record of its fill and padding; a
        dict takes the record form by its `fill` and a pattern by its
        `kind`."""
        data = [{"x": 1}]
        bg = lambda b: (
            chart(data, background=b).mark(rect(h="x")).to_ir()["root"]["options"]["background"]
        )
        tone = bg(Tone("background"))
        assert tone["type"] == "unitValue"
        assert bg({"fill": Tone("background"), "padding": 12}) == {
            "fill": tone,
            "padding": 12,
        }
        hatch = Pattern.lines(color="#999")
        assert bg({"fill": hatch, "padding": 4}) == {"fill": hatch, "padding": 4}
        assert bg(hatch) == hatch
        assert bg("#fe0") == "#fe0"
        with pytest.raises(TypeError, match=r"unexpected key 'shape'"):
            bg({"fill": "#fe0", "shape": "box"})
        with pytest.raises(TypeError, match=r"'fill'"):
            bg({"padding": 12})
        node = layer([rect(w=1, h=1)], background={"fill": "#eee", "padding": 5}).to_ir()["root"]
        assert node["options"]["background"] == {"fill": "#eee", "padding": 5}


class TestDataUtilities:
    """Test normalize() and repeat() utilities."""

    def test_normalize(self):
        """Test normalize() sums field to 1."""
        data = [{"v": 1}, {"v": 3}]
        result = normalize(data, "v")
        assert result[0]["v"] == pytest.approx(0.25)
        assert result[1]["v"] == pytest.approx(0.75)

    def test_normalize_preserves_other_fields(self):
        """Test normalize() keeps non-normalized fields."""
        data = [{"cat": "a", "v": 2}, {"cat": "b", "v": 2}]
        result = normalize(data, "v")
        assert result[0]["cat"] == "a"
        assert result[1]["cat"] == "b"

    def test_normalize_zero_total(self):
        """Test normalize() returns data unchanged when total is 0."""
        data = [{"v": 0}, {"v": 0}]
        result = normalize(data, "v")
        assert result == data

    def test_repeat(self):
        """Test repeat() creates N copies of a row."""
        row = {"item": "apple", "count": 3}
        result = repeat(row, "count")
        assert len(result) == 3
        assert all(r == row for r in result)

    def test_repeat_zero(self):
        """Test repeat() with count of 0 returns empty list."""
        row = {"item": "apple", "count": 0}
        result = repeat(row, "count")
        assert result == []


class TestConvenienceMethods:
    """Test ChartBuilder.facet() and .stack() convenience methods."""

    def test_facet_adds_spread_operator(self):
        """Test .facet() adds a spread operator."""
        data = [{"cat": "a", "v": 1}]
        c = chart(data).facet(by="cat", dir="x")
        node = c.mark(rect(h="v")).to_ir()["root"]
        ops = node["operators"]
        assert len(ops) == 1
        assert ops[0]["type"] == "spread"
        assert ops[0]["by"] == "cat"
        assert ops[0]["dir"] == "x"

    def test_stack_shortcut_adds_stack_operator(self):
        """Test .stack() convenience method adds a stack operator."""
        data = [{"grp": "a", "v": 1}]
        c = chart(data).stack(by="grp", dir="y")
        node = c.mark(rect(h="v")).to_ir()["root"]
        ops = node["operators"]
        assert len(ops) == 1
        assert ops[0]["type"] == "stack"
        assert ops[0]["by"] == "grp"
        assert ops[0]["dir"] == "y"

    def test_facet_and_stack_chained(self):
        """Test chaining .facet() and .stack()."""
        data = [{"cat": "a", "grp": "x", "v": 1}]
        c = (
            chart(data)
            .facet(by="cat", dir="x")
            .stack(by="grp", dir="y")
            .mark(rect(h="v"))
        )
        node = c.to_ir()["root"]
        ops = node["operators"]
        assert len(ops) == 2
        assert ops[0]["type"] == "spread"
        assert ops[1]["type"] == "stack"


class TestNewMarks:
    """Test ellipse, petal, text, image marks."""

    def test_ellipse_mark(self):
        """Test ellipse mark creation."""
        m = ellipse(w=10, h=20, fill="blue")
        d = ir(m)
        assert d["type"] == "ellipse"
        assert d["w"] == 10
        assert d["h"] == 20
        assert d["fill"] == "blue"

    def test_petal_mark(self):
        """Test petal mark creation."""
        m = petal(w="size", h="size")
        d = ir(m)
        assert d["type"] == "petal"
        assert d["w"] == "size"
        assert d["h"] == "size"

    def test_text_mark(self):
        """Test text mark creation."""
        m = text(fill="black", text="name")
        d = ir(m)
        assert d["type"] == "text"
        assert d["fill"] == "black"
        assert d["text"] == "name"

    def test_image_mark(self):
        """Test image mark creation."""
        m = image(w=100, h=100, href="url")
        d = ir(m)
        assert d["type"] == "image"
        assert d["w"] == 100
        assert d["href"] == "url"

    def test_rect_dims_escape_hatch(self):
        """`dims` names axes the way the coordinate space does, verbatim."""
        m = rect(dims={"theta": {"size": datum(1)}, "r": "value"}, h=4)
        d = ir(m)
        assert d["dims"] == {
            "theta": {"size": {"type": "datum", "datum": 1}},
            "r": "value",
        }
        assert d["h"] == 4

    def test_top_level_alias_kwargs_are_gone(self):
        """theta/thetaSize/r/rSize are not rect kwargs; they go in `dims`."""
        for kwarg in ["theta", "thetaSize", "r", "rSize"]:
            with pytest.raises(TypeError):
                rect(**{kwarg: 1})

    def test_scatter_dims_and_theta_dir(self):
        """scatter takes `dims`; spread's `dir` passes a coord name through."""
        node = (
            chart([{"b": 1, "d": 2}], coord=Coord.clock())
            .flow(
                scatter(dims={"theta": "b", "r": {"min": "d", "max": "d"}}),
                spread(dir="theta"),
            )
            .mark(circle(r=3))
            .to_ir()["root"]
        )
        assert node["operators"][0]["dims"] == {
            "theta": "b",
            "r": {"min": "d", "max": "d"},
        }
        assert node["operators"][1]["dir"] == "theta"

    def test_marks_support_name(self):
        """Test all marks support .name()."""
        for mark_fn in [
            lambda: ellipse(w=10),
            lambda: petal(w=10),
            lambda: text(fill="red", text="value"),
            lambda: image(w=10, href="url"),
        ]:
            m = mark_fn().name("layer1")
            assert m._name == "layer1"
            assert ir(m)["name"] == "layer1"


class TestClockCoord:
    """Test clock() coordinate transform."""

    def test_clock_returns_dict(self):
        """Test clock() returns the correct sentinel dict."""
        c = Coord.clock()
        assert c == {"type": "clock"}

    def test_clock_in_chart_options_ir(self):
        """Test clock() serializes correctly through chart options."""
        c = chart([{"x": 1}], coord=Coord.clock()).mark(rect(h="x"))
        node = c.to_ir()["root"]
        assert node["options"]["coord"] == {"type": "clock"}

    def test_clock_in_layer_options_ir(self):
        """Test clock() in layer options IR."""
        child = chart([{"x": 1}]).mark(rect(h="x"))
        node = layer([child], coord=Coord.clock()).to_ir()["root"]
        assert node["options"]["coord"] == {"type": "clock"}


class TestLayer:
    """`layer([...])` is the combinator mark over its children, charts or
    marks, at the root as in a mark position (#1181). `chart(...).layer(...)`
    is a `LayerBuilder`, the chain."""

    def test_layer_of_charts_is_the_combinator_mark(self):
        data = [{"x": 1}]
        c1 = chart(data).mark(rect(h="x").name("bars"))
        c2 = chart(ref("bars")).mark(line())
        m = layer([c1, c2], coord="clock")
        assert isinstance(m, RelatableMark)
        node = m.to_ir()["root"]
        assert node["type"] == "layer"
        assert node["__combinator"] is True
        assert node["options"] == {"coord": "clock"}

    def test_layer_child_specs(self):
        """Each chart child is its ChartIR, and names its table."""
        data = [{"x": 1}]
        c1 = chart(data).flow(spread(by="x", dir="x")).mark(rect(h="x").name("bars"))
        c2 = chart(ref("bars")).mark(line())
        node = layer([c1, c2]).to_ir()["root"]

        chart0 = node["children"][0]
        assert chart0["mark"]["type"] == "rect"
        assert chart0["mark"]["name"] == "bars"
        assert chart0["operators"][0]["type"] == "spread"
        assert chart0["data"] == {"type": "table", "id": "t0"}

        chart1 = node["children"][1]
        assert chart1["mark"]["type"] == "line"
        assert chart1["data"] == {"type": "select", "layer": "bars", "mode": "one"}

    def test_render_registers_every_callback(self):
        """The widget gets every callback the IR names, wherever it sits: a
        derive in any chart, an accessor in a combinator child, a mark
        function in a nested chart."""
        data = [{"x": 1}]
        ops = [derive(lambda d: d) for _ in range(3)]
        c1 = chart(data).flow(ops[0]).mark(rect(h="x").name("bars"))
        c2 = chart(ref("bars")).flow(ops[1]).mark(line())
        nested = chart(data).mark(
            chart(data).flow(ops[2]).mark(lambda d: rect(w=1, h=1))
        )
        widget = layer([c1, c2, nested, text(text=lambda d: "t")]).render()
        root = widget.doc["root"]
        named = [op.lambda_id for op in ops] + [
            root["children"][2]["mark"]["mark"]["lambdaId"],
            root["children"][3]["text"]["__gofish_lambda"],
        ]
        assert set(widget.callbacks) == set(named)

    def test_chain_is_a_layer_builder(self):
        c = chart([{"x": 1}]).mark(rect(h="x")).layer(chart().mark(line()))
        assert isinstance(c, LayerBuilder)
        assert len(c.tiers) == 2
        assert len(c.layer(text(text="t")).tiers) == 3

    def test_a_tier_takes_a_mark_function(self):
        """A tier is a mark position, so `.layer(fn)` takes a mark function
        as JS does, on a chart and on a chain."""
        base = chart([{"x": 1}]).mark(rect(h="x"))
        for c in (
            base.layer(lambda d: text(text="t")),
            base.layer(text(text="a")).layer(lambda d: text(text="t")),
        ):
            tier = c.to_ir()["root"]["tiers"][-1]
            assert tier["type"] == "mark-fn"
            assert set(ir_payload(c)[1]) == {tier["lambdaId"]}

    def test_a_chart_with_no_mark_in_a_layer_says_so(self):
        """A `**rest` relate callback walks the layer's names; a chart with
        no mark there gets the chart's own error, not an AttributeError."""
        m = layer([chart([{"x": 1}])]).relate(lambda **rest: [])
        with pytest.raises(ValueError, match="must have a mark"):
            m.to_ir()


class TestChartBuilder:
    """Test ChartBuilder and IR generation."""

    def test_to_ir_requires_mark(self):
        """Test to_ir() requires a mark."""
        data = [{"x": 1, "y": 2}]
        c = chart(data).flow(spread(by="x", dir="x"))
        with pytest.raises(ValueError, match="must have a mark"):
            c.to_ir()["root"]

    def test_to_ir_with_derive(self):
        """Test to_ir() with derive operator."""
        data = [{"x": 1, "y": 2}]
        fn = lambda d: d
        c = chart(data).flow(derive(fn)).mark(rect(h="y"))
        node = c.to_ir()["root"]
        assert len(node["operators"]) == 1
        assert node["operators"][0]["type"] == "derive"
        assert "lambdaId" in node["operators"][0]

    def test_to_ir_full_example(self):
        """Test a full chart spec round-trips to IR correctly."""
        data = [{"cat": "a", "grp": "x", "value": 1}]
        c = (
            chart(data, scales={"discrete": {"color": Color.palette("tableau10")}})
            .facet(by="cat", dir="x")
            .stack(by="grp", dir="y")
            .mark(rect(h="value", fill="grp").name("bars"))
        )
        node = c.to_ir()["root"]

        assert node["data"] == {"type": "table", "id": "t0"}
        assert node["options"]["scales"]["discrete"]["color"] == {"_tag": "palette", "values": "tableau10"}
        assert len(node["operators"]) == 2
        assert node["operators"][0]["type"] == "spread"
        assert node["operators"][1]["type"] == "stack"
        assert node["mark"]["type"] == "rect"
        assert node["mark"]["name"] == "bars"
        assert node["mark"]["h"] == "value"
        assert node["mark"]["fill"] == "grp"

    def test_a_document_is_json_by_one_rule(self):
        """Every document is JSON, by one rule wherever a value sits (an
        option, a channel, a row of a JSON table), as each host ships it: a
        numpy scalar is its Python value and a datetime (a pandas Timestamp
        too) its ISO string, as tables write times."""
        import datetime as dt

        np = pytest.importorskip("numpy")
        pd = pytest.importorskip("pandas")
        when = dt.datetime(2024, 2, 28, 13, 0)
        rows = [{"x": np.int64(2), "t": pd.Timestamp(when)}]
        c = chart(rows).mark(
            rect(w=np.int64(4), h=np.float32(1.5), x=datum(pd.Timestamp(when)))
            .name("bars")
        )
        for doc in (c.to_ir(), ir_payload(c)[0]):
            json.dumps(doc, allow_nan=False)
        mark = c.to_ir()["root"]["mark"]
        assert mark["w"] == 4 and type(mark["w"]) is int
        assert mark["h"] == 1.5
        assert mark["x"] == {"type": "datum", "datum": "2024-02-28T13:00:00"}
        assert c.to_ir()["tables"]["t0"] == [{"x": 2, "t": "2024-02-28T13:00:00"}]
        assert ir_payload(c)[0]["root"]["mark"] == mark

    def test_to_ir_ref_with_line(self):
        """Test ref(...)-as-data chart with line mark."""
        c = chart(ref("bars")).mark(line())
        node = c.to_ir()["root"]
        assert node["data"] == {"type": "select", "layer": "bars", "mode": "one"}
        assert node["mark"]["type"] == "line"


class TestNestedChart:
    """A nested chart in a mark position crosses as its own IR, and a layer of
    charts as the `layer` combinator with chart children, inline in the mark
    tree, both as a chart's `.mark(...)` and as a
    combinator child (#1112, #1180). JS binds an empty scope to the rows of
    the partition it sits in, so nothing calls back into Python."""

    ROWS = [{"lake": "A", "species": "Bass", "count": 3}]

    def _flower(self):
        return (
            chart(coord=Coord.polar(), axes=False)
            .flow(stack(by="species", dir="x", h=40))
            .mark(petal(w="count", fill="species"))
        )

    def test_mark_and_combinator_child_share_one_encoding(self):
        direct = chart(self.ROWS).mark(self._flower()).to_ir()["root"]["mark"]
        child = ir(layer([rect(w=4, h="count"), self._flower()]))
        assert direct == child["children"][1]
        assert direct == {
            "type": "chart",
            "data": {"type": "previous-tier"},
            "operators": [
                {"type": "stack", "by": "species", "dir": "x", "h": 40}
            ],
            "mark": {"type": "petal", "w": "count", "fill": "species"},
            "options": direct["options"],
        }

    def test_nested_chart_keeps_its_name(self):
        m = layer([rect(w=4, h="count"), self._flower().name("flower")])
        assert ir(m)["children"][1]["name"] == "flower"

    def test_chart_with_its_own_rows_names_a_table(self):
        """A nested chart with rows of its own names a table by id, as the
        root does (#1088): one rule wherever a chart sits. Both tables are
        in the document (JSON rows; a host ships them as Arrow), and the
        same rows object is one table."""
        own = [{"x": 1}, {"x": 2}]
        root = chart(self.ROWS).mark(
            layer([chart(own).mark(rect(h="x")), chart(own).mark(rect(w="x"))])
        )
        doc = root.to_ir()
        node = doc["root"]
        assert node["data"] == {"type": "table", "id": "t0"}
        children = node["mark"]["children"]
        assert [c["data"] for c in children] == [{"type": "table", "id": "t1"}] * 2
        assert doc["tables"] == {"t0": self.ROWS, "t1": own}
        shipped, _ = ir_payload(root)
        assert shipped["root"] == node
        assert sorted(shipped["tables"]) == ["t0", "t1"]
        assert arrow_to_records(base64.b64decode(shipped["tables"]["t1"])) == own

    def test_layer_of_charts_in_mark_position(self):
        """`layer([chart(...), chart(...)])` is the `layer` combinator mark
        with chart children, like any combinator (#1180 gap 1), at the root
        and in a mark position alike (#1181)."""
        bars_and_area = layer(
            [
                chart()
                .flow(spread(by="year", dir="x"), stack(by="site", dir="y"))
                .mark(rect(h="yield", fill="site").name("bars")),
                chart(select_all("bars"))
                .flow(stack(by="site", dir="x"))
                .mark(rect(h="yield")),
            ]
        )
        assert isinstance(bars_and_area, RelatableMark)
        direct = (
            chart(self.ROWS)
            .flow(spread(by="variety", dir="x"))
            .mark(bars_and_area)
            .to_ir()["root"]["mark"]
        )
        child = ir(layer([rect(w=4, h="count"), bars_and_area]))
        assert direct == child["children"][1]
        assert direct["type"] == "layer"
        assert direct["__combinator"] is True
        assert [t["data"] for t in direct["children"]] == [
            {"type": "previous-tier"},
            {"type": "select", "layer": "bars", "mode": "all"},
        ]

    def test_layer_of_charts_keeps_its_relate(self):
        m = layer(
            [self._flower().name("a"), self._flower().name("b")]
        ).relate(lambda a, b: [Constraint.align([a, b], x="middle")])
        d = chart(self.ROWS).mark(m).to_ir()["root"]["mark"]
        s = d["relate"]["scope"]
        assert d["relate"]["clauses"] == [
            {
                "type": "align",
                "options": {"x": "middle"},
                "refs": [
                    {"type": "ref", "selection": "a", "scope": s},
                    {"type": "ref", "selection": "b", "scope": s},
                ],
            }
        ]

    def _chain(self):
        return (
            chart(axes=False)
            .flow(spread(by="year", dir="x"))
            .mark(rect(h="count"))
            .layer(line(stroke="black"))
        )

    def test_layer_chain_in_mark_position(self):
        """A `chart(...).layer(...)` chain sits in a mark position by the same
        rule as a chart (#1181): its own `layer-chain` IR, whose first tier is
        an empty scope (previous-tier data, the partition's rows)."""
        d = chart(self.ROWS).flow(spread(by="lake", dir="x")).mark(self._chain())
        node = d.to_ir()["root"]["mark"]
        assert node["type"] == "layer-chain"
        assert set(node) == {"type", "tiers"}
        assert node["tiers"][0]["type"] == "chart"
        assert node["tiers"][0]["data"] == {"type": "previous-tier"}
        assert node["tiers"][1] == {"type": "line", "stroke": "black"}

    def test_layer_chain_as_combinator_child(self):
        """A chain as a combinator child has the same encoding as in
        `.mark(...)`."""
        direct = chart(self.ROWS).mark(self._chain()).to_ir()["root"]["mark"]
        child = ir(layer([rect(w=4, h="count"), self._chain()]))
        assert child["children"][1] == direct

    def test_layer_chain_at_the_root(self):
        """At the root a chain is the same `layer-chain`; its first tier's own
        rows name a table."""
        root = chart(self.ROWS).mark(rect(h="count")).layer(chart().mark(line()))
        doc = root.to_ir()
        node = doc["root"]
        assert node["type"] == "layer-chain"
        assert node["tiers"][0]["data"] == {"type": "table", "id": "t0"}
        assert node["tiers"][1]["data"] == {"type": "previous-tier"}
        assert list(doc["tables"]) == ["t0"]

    def test_nested_chart_with_dates_ships_arrow_times(self):
        """A nested chart's own rows cross as an Arrow table, so a date column
        keeps its Arrow type (#1088), as the root's does."""
        import datetime as dt

        import pyarrow as pa
        import pyarrow.ipc as pa_ipc

        own = [
            {"day": dt.date(2024, 1, 1), "v": 2},
            {"day": dt.date(2024, 1, 2), "v": 3},
        ]
        root = chart(self.ROWS).mark(chart(own).mark(rect(h="v")))
        doc, _ = ir_payload(root)
        assert doc["root"]["mark"]["data"] == {"type": "table", "id": "t1"}
        arrow = base64.b64decode(doc["tables"]["t1"])
        schema = pa_ipc.open_stream(pa.BufferReader(arrow)).schema
        assert pa.types.is_date(schema.field("item").type.field("day").type)
        # The document's JSON rows carry the date as its ISO string.
        assert root.to_ir()["tables"]["t1"][0]["day"] == "2024-01-01"

    def test_callable_stays_a_mark_function(self):
        """A callable is arbitrary Python code, so it still calls back."""
        node = chart(self.ROWS).mark(lambda d: chart(d).mark(rect())).to_ir()["root"]
        assert node["mark"]["type"] == "mark-fn"

    def test_child_name_is_visible_to_relate_rest(self):
        seen = {}

        def cb(stem, **rest):
            seen["rest"] = sorted(rest)
            return []

        layer(
            [rect(w=4, h="count").name("stem"), self._flower().name("flower")]
        ).relate(cb)
        assert seen == {"rest": ["flower"]}


class TestRelateCallback:
    """`.relate()` hands the callback one ref per parameter, by name."""

    def test_defaulted_parameter_keeps_its_default(self):
        """The loop idiom `lambda a, b, gap=gap: ...` binds a value, not a
        node: the parameter keeps its default and gets no ref."""
        m = layer(
            [rect(w=10, h=10).name("a"), rect(w=5, h=5).name("b")]
        ).relate(
            lambda a, b, gap=7: [
                Constraint.distribute([a, b], dir="x", spacing=gap)
            ]
        )
        relate = ir(m)["relate"]
        s = relate["scope"]
        assert relate["clauses"] == [
            {
                "type": "distribute",
                "options": {"dir": "x", "spacing": 7},
                "refs": [
                    {"type": "ref", "selection": "a", "scope": s},
                    {"type": "ref", "selection": "b", "scope": s},
                ],
            }
        ]

    def test_rest_gets_the_other_names_inside_the_layer(self):
        """`**rest` receives every name inside the layer that is not a
        declared parameter, including nested names, and never a defaulted
        parameter's name."""
        seen = {}

        def cb(a, gap=3, **rest):
            seen["gap"] = gap
            seen["rest"] = sorted(rest)
            return [Constraint.align([a, rest["c"]], x="middle")]

        layer(
            [
                rect(w=10, h=10).name("a"),
                layer([rect(w=5, h=5).name("c")]).name("gap"),
            ]
        ).relate(cb)
        assert seen == {"gap": 3, "rest": ["c"]}

    def test_drawing_clause_serializes_operands_as_refs(self):
        """A drawing clause is a mark. An operand serializes as a ref with the
        scope id of the `.relate()` call that bound it, the same value as a
        constraint operand and as the JS `RelateOperand`."""
        m = layer(
            [rect(w=10, h=10).name("a"), rect(w=5, h=5).name("b")]
        ).relate(
            lambda a, b: [
                Constraint.distribute([a, b], dir="x", spacing=60),
                arrow([a, b], stroke="red"),
                None,
            ]
        )
        relate = ir(m)["relate"]
        s = relate["scope"]
        operands = [
            {"type": "ref", "selection": "a", "scope": s},
            {"type": "ref", "selection": "b", "scope": s},
        ]
        clauses = relate["clauses"]
        assert clauses[0]["refs"] == operands
        assert clauses[1]["type"] == "arrow"
        assert clauses[1]["children"] == operands
        assert len(clauses) == 2

    def test_nested_relate_keeps_the_outer_scope(self):
        """An outer operand used in a nested layer's clause keeps the outer
        call's scope id, so the nested layer's own `density` cannot capture
        it (#1236)."""
        m = layer([rect(w=40, h=20).name("density")]).relate(
            lambda density: [
                layer(
                    [
                        rect(w=10, h=10).name("density"),
                        rect(w=4, h=4).name("note"),
                    ]
                ).relate(lambda note: [arrow([note, density])])
            ]
        )
        outer = ir(m)["relate"]
        inner = outer["clauses"][0]["relate"]
        assert outer["scope"] != inner["scope"]
        assert inner["clauses"][0]["children"] == [
            {"type": "ref", "selection": "note", "scope": inner["scope"]},
            {"type": "ref", "selection": "density", "scope": outer["scope"]},
        ]


class TestSchema:
    """`Unit(name, domain=..., traits=[...])` builds the column-type record
    JS reads as is (#984, #1197)."""

    def test_domains_are_levels(self):
        assert Unit(domain=Domain.discrete(["a", "b"]), traits=[Trait.ordered()]).type == {
            "HasLevels": {"levels": ["a", "b"]},
            "HasOrder": {},
        }
        # Domain.discrete is nominal: levels, no order.
        party = Unit(domain=Domain.discrete(["Dem", "Rep", "Ind"]))
        assert party.type == {"HasLevels": {"levels": ["Dem", "Rep", "Ind"]}}
        assert party.name is None
        assert repr(party) == "Unit(domain=Domain.discrete(['Dem', 'Rep', 'Ind']))"
        stars = Unit("stars", domain=Domain.discrete([1, 2, 3, 4, 5]), traits=[Trait.ordered()])
        assert stars.type == {
            "HasUnit": {"unit": "stars", "symbol": "stars", "traits": {}},
            "HasLevels": {"levels": [1, 2, 3, 4, 5]},
            "HasOrder": {},
        }
        assert repr(stars) == "Unit('stars', domain=Domain.discrete([1, 2, 3, 4, 5]), traits=[Trait.ordered()])"

    def test_unit_called_with_a_value(self):
        # A unit called with a value is a value of the unit that no column
        # supplied: JS `unitValue`, the same wire node.
        mood = Unit("mood", domain=Domain.discrete(["calm", "quiet"]))
        node = (
            chart([{"k": "a", "v": 1}])
            .flow(spread(by="k", dir="x"))
            .mark(rect(h="v", fill=mood("quiet")))
            .to_ir()["root"]["mark"]
        )
        assert node["fill"] == {
            "type": "unitValue",
            "unit": mood.type,
            "value": "quiet",
        }
        with pytest.raises(ValueError, match=r'the unit\'s values are "calm", "quiet"'):
            mood("loud")
        assert Unit("USD")(1200)["value"] == 1200
        with pytest.raises(ValueError, match=r"a value of the unit is a number"):
            Unit("USD")("lots")

    def test_roles_and_themes(self):
        # The built-in role units and a theme spread into `scales`: the
        # palette's roles cross the wire as unit values (JS roles.test.ts).
        from gofish import Tone, TextStyle, Theme, Color

        assert Tone.name == "tone" and TextStyle.name == "textStyle"
        ir = (
            chart(
                [{"k": "a", "v": 1, "yes": "y"}],
                scales={
                    **Theme.dark,
                    "yes": {"color": Color.palette({"y": Tone("accent")})},
                },
            )
            .flow(spread(by="k", dir="x"))
            .mark(rect(h="v", fill="yes"))
            .to_ir()["root"]
        )
        scales = ir["options"]["scales"]
        assert scales["tone"]["color"]["values"]["accent"] == "#ffac8a"
        assert scales["yes"]["color"]["values"]["y"] == {
            "type": "unitValue",
            "unit": Tone.type,
            "value": "accent",
        }

    def test_unit_is_a_definition(self):
        usd = Unit("USD")
        assert usd.name == "USD" and repr(usd) == "Unit('USD')"
        summable = Unit("USD", traits=[Trait.summable()])
        assert summable != usd
        assert repr(summable) == "Unit('USD', traits=[Trait.summable()])"
        likert = Unit(domain=Domain.discrete(["a", "b"]), traits=[Trait.diverging()])
        assert (
            repr(likert)
            == "Unit(domain=Domain.discrete(['a', 'b']), traits=[Trait.diverging()])"
        )
        # Immutable, and `.type` is a copy.
        with pytest.raises(AttributeError):
            usd.name = "EUR"  # type: ignore[misc]
        usd.type["HasUnit"]["unit"] = "EUR"
        assert usd.name == "USD"
        with pytest.raises(TypeError, match=r"^Unit: the name must be a string"):
            Unit(3)  # type: ignore[arg-type]
        # Equal units hash the same, so a set or dict keeps one of them.
        assert Unit(
            domain=Domain.discrete([1, 2, 3]), traits=[Trait.diverging(2)]
        ) == Unit(domain=Domain.discrete([1.0, 2.0, 3.0]), traits=[Trait.diverging(2.0)])
        assert hash(
            Unit(domain=Domain.discrete([1, 2, 3]), traits=[Trait.diverging(2)])
        ) == hash(
            Unit(domain=Domain.discrete([1.0, 2.0, 3.0]), traits=[Trait.diverging(2.0)])
        )

    # The same messages as `errors` in the JS schema.test.ts, with code
    # spelled in Python.
    @pytest.mark.parametrize(
        "make, message",
        [
            (
                lambda: Unit(traits=[Trait.ordered()]),
                'Unit needs a name, a domain, or both: Unit("USD"), '
                'Unit(domain=Domain.discrete(["low", "high"])).',
            ),
            (
                lambda: Unit("pp", traits=[Trait.summable(), Trait.diverging()]),
                'Unit("pp"): Trait.diverging() on a unit of numbers needs the value '
                "they diverge from: Trait.diverging(0). Only an order of levels has "
                "a middle of its own.",
            ),
            (
                lambda: Unit(traits=[Trait.diverging(float("inf"))]),
                "diverging: midpoint must be a finite number, the value the unit's "
                "numbers diverge from.",
            ),
            (
                lambda: Unit("pts", traits=[Trait.ordered()]),
                'Unit("pts"): Trait.ordered() needs a domain of levels to order: '
                'Unit("pts", domain=Domain.discrete(levels), traits=[Trait.ordered()]). '
                "A unit of numbers is already ordered, so it takes no "
                "Trait.ordered().",
            ),
            (
                lambda: Unit(
                    domain=Domain.continuous(min=0, max=1), traits=[Trait.ordered()]
                ),
                "Unit: Trait.ordered() needs a domain of levels to order: "
                "Unit(domain=Domain.discrete(levels), traits=[Trait.ordered()]). "
                "A unit of numbers is already ordered, so it takes no "
                "Trait.ordered().",
            ),
            (
                lambda: Domain.continuous(),
                "Domain.continuous: give at least one end, e.g. "
                "Domain.continuous(min=0). A unit of numbers with no ends needs "
                "no domain.",
            ),
            (
                lambda: Domain.continuous(min=1, max=0),
                "Domain.continuous: min must be below max, got min 1 and max 0.",
            ),
            (
                lambda: Domain.continuous(min=0, max=float("inf")),
                "Domain.continuous: max must be a finite number, got inf. Leave "
                "it out when there is no end on that side.",
            ),
            (
                lambda: Unit(
                    "share",
                    domain=Domain.continuous(min=0, max=1),
                    traits=[Trait.diverging(2)],
                ),
                "diverging: midpoint 2 is outside the domain it diverges in, whose "
                "numbers are from 0 to 1.",
            ),
            (
                lambda: Unit("m", domain=Domain.continuous(min=0))(-1),
                'Unit("m")(-1): the unit\'s values are at least 0.',
            ),
            (
                lambda: Unit("m", domain=Domain.continuous(max=1))(float("inf")),
                'Unit("m")(inf): the unit\'s values are at most 1.',
            ),
            (
                lambda: Unit("m", domain=Domain.continuous(min=0, max=1e15))(-500),
                'Unit("m")(-500): the unit\'s values are from 0 to '
                "1000000000000000.",
            ),
            (
                lambda: Unit(
                    domain=Domain.discrete(["SD", "D", "N", "A", "SA"]),
                    traits=[Trait.ordered(), Trait.ordered()],
                ),
                "Unit lists Trait.ordered() twice.",
            ),
            (
                lambda: Unit(domain={"kind": "ordered", "levels": ["a", "b"]}),
                "Unit: domain must be a Domain: Domain.discrete(levels) or "
                "Domain.continuous(min=..., max=...), got "
                "{'kind': 'ordered', 'levels': ['a', 'b']}.",
            ),
            (
                lambda: Unit(domain=Domain.discrete([1, 2]), traits=[Trait.summable()]),
                "Unit: Trait.summable() needs a name. Whether amounts add up "
                "belongs to their unit, which is known by its name: "
                'Unit("USD", traits=[Trait.summable()]).',
            ),
            (
                lambda: Unit("USD", traits=[Trait.summable(), Trait.summable()]),
                'Unit("USD") lists Trait.summable() twice.',
            ),
            (
                lambda: Unit(
                    domain=Domain.discrete(["SD", "D", "N", "A", "SA"]),
                    traits=[Trait.diverging(1), Trait.diverging(2)],
                ),
                "Unit lists Trait.diverging() twice.",
            ),
            (
                lambda: Unit("pp", domain=[1, 2]),  # type: ignore[arg-type]
                'Unit("pp"): domain must be a Domain: Domain.discrete(levels) or '
                "Domain.continuous(min=..., max=...), got [1, 2].",
            ),
            (
                lambda: Unit("pp", domain={"lo": 0, "hi": 1}),
                'Unit("pp"): domain must be a Domain: Domain.discrete(levels) or '
                "Domain.continuous(min=..., max=...), got {'lo': 0, 'hi': 1}.",
            ),
            (
                lambda: Unit("USD", traits=["summable"]),  # type: ignore[list-item]
                'Unit("USD") has the trait \'summable\'. A unit\'s traits are '
                "Trait.ordered(), Trait.diverging(), Trait.summable(), "
                "Trait.point() and Trait.cyclic().",
            ),
            (
                lambda: Unit(traits=[Trait.point(), Trait.diverging(0)]),
                "Unit: Trait.point() needs a name. The unit of the differences "
                "of its points is named after it: "
                'Unit("°C", traits=[Trait.point()]).',
            ),
            (
                lambda: Unit("°C", traits=[Trait.point(), Trait.summable()]),
                'Unit("°C") has both Trait.point() and Trait.summable(). Two '
                "points do not add up (two dates, two temperatures); only their "
                "differences do. Keep Trait.summable() for amounts, which have a "
                "real zero.",
            ),
            (
                lambda: Unit(
                    "grade", domain=Domain.discrete([1, 2]), traits=[Trait.point()]
                ),
                'Unit("grade"): Trait.point() is for a unit of numbers, but its '
                "domain is a list of levels, and two levels have no difference.",
            ),
            (
                lambda: Unit("°", traits=[Trait.cyclic()]),
                'Unit("°"): Trait.cyclic() joins the two ends of a domain, so '
                "it needs Domain.discrete(levels), or "
                "Domain.continuous(min=..., max=...) with both ends.",
            ),
            (
                lambda: Unit(
                    "°", domain=Domain.continuous(min=0), traits=[Trait.cyclic()]
                ),
                'Unit("°"): Trait.cyclic() joins the two ends of a domain, so '
                "it needs Domain.discrete(levels), or "
                "Domain.continuous(min=..., max=...) with both ends.",
            ),
            (
                lambda: Unit(
                    domain=Domain.discrete(["N", "S"]),
                    traits=[Trait.ordered(), Trait.cyclic()],
                ),
                "Unit has both Trait.cyclic() and Trait.ordered(). A loop has "
                "neighbors but no first or last. Its levels are laid out in "
                "the order of the domain without Trait.ordered().",
            ),
            (
                lambda: Unit(
                    domain=Domain.discrete(["N", "S"]),
                    traits=[Trait.diverging(), Trait.cyclic()],
                ),
                "Unit has both Trait.cyclic() and Trait.diverging(). A loop "
                "has no two sides, so it has no midpoint to diverge from.",
            ),
            (
                lambda: Unit(
                    "°",
                    domain=Domain.continuous(min=0, max=360),
                    traits=[Trait.summable(), Trait.cyclic()],
                ),
                'Unit("°") has both Trait.cyclic() and Trait.summable(). Two '
                "places on a loop do not add up (two directions, two hours of "
                "the day); only their differences do.",
            ),
            (
                lambda: Unit(
                    domain=Domain.continuous(min=0, max=360),
                    traits=[Trait.cyclic()],
                ),
                "Unit: Trait.cyclic() over numbers needs a unit with a name. "
                "The unit of a turn, a difference of two of its values, is "
                'named after it: Unit("°", domain=Domain.continuous(min=0, '
                "max=360), traits=[Trait.cyclic()]).",
            ),
            (
                lambda: Unit("°C", traits=[Trait.point(difference=Unit("K"))]),
                'Unit("°C"): Trait.point()\'s difference must be a Unit whose '
                "amounts add up, since the differences of points do: "
                'Unit("Δ°C", traits=[Trait.summable()]).',
            ),
            (
                lambda: Domain.discrete(["a", "b", "a"]),
                'Domain.discrete: the level "a" is listed twice. Each level is '
                "listed once, in its place.",
            ),
            (
                lambda: Unit(domain={"kind": "discrete", "levels": [1, 2, 1]}),
                "Domain.discrete: the level 1 is listed twice. Each level is "
                "listed once, in its place.",
            ),
            (
                lambda: Domain.discrete([]),
                "Domain.discrete: levels must list at least one level, e.g. "
                'Domain.discrete(["low", "mid", "high"]).',
            ),
            (
                lambda: Unit(42),  # type: ignore[arg-type]
                "Unit: the name must be a string, got 42",
            ),
        ],
    )
    def test_unit_definition_errors(self, make, message):
        with pytest.raises((TypeError, ValueError)) as error:
            make()
        assert str(error.value) == message

    def test_a_unit_of_points_names_the_unit_of_its_differences(self):
        celsius = Unit("°C", traits=[Trait.point()])
        assert celsius.type["HasUnit"]["difference"] == {
            "unit": "Δ°C",
            "symbol": "Δ°C",
            "traits": {"CanSum": {}},
        }
        assert repr(celsius) == "Unit('°C', traits=[Trait.point()])"
        assert celsius != Unit("°C")
        kelvin = Unit("K", traits=[Trait.summable()])
        named = Unit("°C", traits=[Trait.point(difference=kelvin)])
        assert named.type["HasUnit"]["difference"] == kelvin.type["HasUnit"]
        assert repr(named) == (
            "Unit('°C', traits=[Trait.point("
            "difference=Unit('K', traits=[Trait.summable()]))])"
        )
        # Points may diverge from a value.
        about = Unit("°C", traits=[Trait.point(), Trait.diverging(20)])
        assert about.type["HasMidpoint"] == {"at": 20}

    def test_a_cyclic_unit_joins_the_ends_of_its_domain(self):
        degrees = Unit(
            "°",
            domain=Domain.continuous(min=-180, max=180),
            traits=[Trait.cyclic()],
        )
        # One turn is the domain, and numbers on a loop are points.
        assert degrees.type["HasCycle"] == {}
        assert degrees.type["HasUnit"]["difference"]["unit"] == "Δ°"
        assert repr(degrees) == (
            "Unit('°', domain=Domain.continuous(min=-180, max=180), "
            "traits=[Trait.cyclic()])"
        )
        assert degrees == Unit(
            "°",
            domain=Domain.continuous(min=-180, max=180),
            traits=[Trait.point(), Trait.cyclic()],
        )
        # A value is read in one turn, its high end excluded.
        assert [degrees(v)["value"] for v in (190, 180, -180, 10, -190)] == [
            -170,
            -180,
            -180,
            10,
            170,
        ]
        compass = Unit(
            domain=Domain.discrete(["N", "E", "S", "W"]), traits=[Trait.cyclic()]
        )
        assert compass.type == {
            "HasLevels": {"levels": ["N", "E", "S", "W"]},
            "HasCycle": {},
        }
        with pytest.raises(TypeError) as error:
            typed(
                [],
                values={"v": {"unit": degrees, "domain": Domain.continuous(min=0)}},
            )
        assert str(error.value) == (
            'typed: column "v" has a domain of its own, but its unit has '
            "Trait.cyclic(), and the unit's domain is the loop. For a loop cut "
            "at another place, define another unit."
        )

    def test_a_continuous_domain_is_its_ends(self):
        longitude = Unit(
            "longitude",
            domain=Domain.continuous(min=-180, max=180),
            traits=[Trait.point(), Trait.diverging(0)],
        )
        assert longitude.type["HasEnds"] == {"min": -180, "max": 180}
        assert longitude.type["HasMidpoint"] == {"at": 0}
        assert "HasOrder" not in longitude.type
        assert repr(longitude) == (
            "Unit('longitude', domain=Domain.continuous(min=-180, max=180), "
            "traits=[Trait.diverging(0), Trait.point()])"
        )
        # An end left out is not written.
        assert Unit(domain=Domain.continuous(min=0)).type == {"HasEnds": {"min": 0}}
        assert longitude(0)["value"] == 0

    def test_a_column_has_ends_of_its_own(self):
        share = Unit("share", domain=Domain.continuous(min=0, max=1))
        ends = lambda entry: typed([], values={"v": entry}).values["v"]["HasEnds"]
        # Its unit's ends and its own both hold.
        assert ends(
            {"unit": share, "domain": Domain.continuous(min=-1, max=0.5)}
        ) == {"min": 0, "max": 0.5}
        assert ends({"domain": Domain.continuous(min=0)}) == {"min": 0}
        assert ends({"unit": share}) == {"min": 0, "max": 1}
        for entry, message in [
            (
                {"unit": share, "domain": Domain.continuous(min=2)},
                'typed: column "v" has a domain of numbers at least 2, but its '
                "unit's numbers are from 0 to 1, so no two values are in both.",
            ),
            (
                {"domain": Domain.discrete([1, 2])},
                'typed: column "v" has a domain of levels. Levels are its '
                'unit\'s: {"unit": Unit(domain=Domain.discrete(levels))}. A '
                "column's own domain is the ends of its numbers, "
                "Domain.continuous(min=..., max=...).",
            ),
            (
                {
                    "unit": Unit(domain=Domain.discrete([1, 2])),
                    "domain": Domain.continuous(min=0),
                },
                'typed: column "v" has both levels and ends. Its values are a '
                "list of levels, Domain.discrete(levels), or numbers between two "
                "ends, Domain.continuous(min=..., max=...).",
            ),
        ]:
            with pytest.raises((TypeError, ValueError)) as error:
                typed([], values={"v": entry})
            assert str(error.value) == message

    def test_typed_entries_write_the_wire_form(self):
        usd = Unit("USD", traits=[Trait.summable()])
        values_of = lambda **values: ir(chart(typed([], values=values)).mark(rect()))[
            "data"
        ]["values"]
        # A Unit is `{ unit }` with the unit's traits, a name alone is a
        # unit whose traits are unknown (no `traits`), and a record adds
        # the quantity.
        summable_usd = {"unit": "USD", "symbol": "USD", "traits": {"CanSum": {}}}
        assert values_of(revenue=usd) == {"revenue": {"HasUnit": summable_usd}}
        assert values_of(area="km²") == {
            "area": {"HasUnit": {"unit": "km²", "symbol": "km²"}}
        }
        assert values_of(temp={"name": "Temperature", "unit": Unit("°C")}) == {
            "temp": {
                "HasQuantity": {"name": "Temperature"},
                "HasUnit": {"unit": "°C", "symbol": "°C", "traits": {}},
            }
        }
        assert values_of(q1={"name": "Pay"}) == {"q1": {"HasQuantity": {"name": "Pay"}}}

    def test_typed_values_match_the_js_wire_fixture(self):
        # The same values JS's schema.test.ts serializes: both compare with
        # one fixture, so the two languages write the same wire form.
        fixture = pathlib.Path(__file__).parents[2] / (
            "gofish-graphics/src/tests/fixtures/schema-wire.json"
        )
        USD = Unit("USD", traits=[Trait.summable()])
        Celsius = Unit("°C")
        Stars = Unit("stars", domain=Domain.discrete([1, 2, 3, 4, 5]), traits=[Trait.ordered()])
        values = ir(
            chart(
                typed(
                    [{"balance": 1}],
                    values={
                        "balance": {"name": "Balance", "unit": USD},
                        "revenue": USD,
                        "area": "km²",
                        "temp": {"unit": Celsius},
                        "noon": Unit("°C at noon", traits=[Trait.point()]),
                        "humidity": Unit(
                            "share", domain=Domain.continuous(min=0, max=1)
                        ),
                        "sales": {
                            "unit": USD,
                            "domain": Domain.continuous(min=0),
                        },
                        "region": Unit(
                            domain=Domain.discrete(["n", "s"]),
                            traits=[Trait.diverging()],
                        ),
                        "party": Unit(domain=Domain.discrete(["Dem", "Rep", "Ind"])),
                        "heading": Unit(
                            "°",
                            domain=Domain.continuous(min=0, max=360),
                            traits=[Trait.cyclic()],
                        ),
                        "compass": Unit(
                            domain=Domain.discrete(["N", "E", "S", "W"]),
                            traits=[Trait.cyclic()],
                        ),
                        "rating": {"name": "Rating", "unit": Stars},
                        "day": Unit.time(zone="UTC"),
                        "sold": {
                            "name": "Sold",
                            "unit": Unit.time(zone="America/New_York"),
                        },
                        "wait": Unit.duration,
                    },
                )
            ).mark(rect())
        )["data"]["values"]
        assert values == json.loads(fixture.read_text(encoding="utf-8"))

    def test_a_column_record_rejects_unknown_keys(self):
        with pytest.raises(TypeError) as error:
            chart(typed([], values={"pay": {"name": "Pay", "entity": "grade"}}))
        assert str(error.value) == (
            'typed: column "pay" has the unknown key "entity". A column '
            'record takes name, unit, domain, merge and per: {"name": "Pay", "unit": Unit("USD")}.'
        )
        with pytest.raises(TypeError, match=r"which is neither a Unit nor"):
            chart(typed([], values={"pay": {"unit": 3}}))
        with pytest.raises(TypeError, match=r"which is not text"):
            chart(typed([], values={"pay": {"name": 3}}))
        with pytest.raises(TypeError) as error:
            chart(typed([], values={"pay": 3}))
        assert str(error.value) == (
            'typed: column "pay" has the entry 3. A column\'s entry is a Unit, '
            'a unit\'s name, a Cell, or a column record {"name": ..., "unit": ...}.'
        )

    def test_old_spellings_are_gone(self):
        import gofish

        for name in ("Schema", "ColumnSchema"):
            assert not hasattr(gofish, name)
        for method in ("unit", "quantity", "summable", "diverging"):
            assert not hasattr(Unit(domain=Domain.discrete([1]), traits=[Trait.ordered()]), method)
        assert not hasattr(Domain, "ordered")

    def test_field_takes_no_unit(self):
        # A column's unit lives in its typed entry, not on a channel.
        assert field("x") == {"type": "field", "name": "x"}
        with pytest.raises(TypeError):
            field("x", "plane")  # type: ignore[call-arg]

    def test_diverging_defaults_the_midpoint_to_half_the_levels(self):
        assert Unit(domain=Domain.discrete(["a", "b"]), traits=[Trait.diverging()]).type == {
            "HasLevels": {"levels": ["a", "b"]},
            "HasOrder": {},
            "HasMidpoint": {"at": 1},
        }
        # Trait.diverging() implies Trait.ordered(): listing both is the same
        # unit, written in the short form.
        both = Unit(domain=Domain.discrete(["a", "b"]), traits=[Trait.ordered(), Trait.diverging()])
        assert both == Unit(domain=Domain.discrete(["a", "b"]), traits=[Trait.diverging()])
        assert repr(both) == "Unit(domain=Domain.discrete(['a', 'b']), traits=[Trait.diverging()])"
        assert Unit(
            domain=Domain.discrete(["a", "b", "c"]), traits=[Trait.diverging()]
        ).type["HasMidpoint"] == {"at": 1.5}

    def test_diverging_midpoint(self):
        levels = ["SD", "D", "N", "A", "SA"]
        midpoint = lambda m: Unit(  # noqa: E731
            domain=Domain.discrete(levels), traits=[Trait.diverging(m)]
        ).type["HasMidpoint"]
        assert midpoint(2) == {"at": 2}
        assert midpoint(2.25) == {"at": 2.25}
        assert midpoint(0) == {"at": 0}
        assert midpoint(5) == {"at": 5}

    # The same literals as the JS schema.test.ts: the two languages raise the
    # same messages, word for word.
    ORDER = 'the edges of the order ["SD", "D", "N", "A", "SA"]'
    NOT_A_NUMBER = (
        f"diverging: midpoint must be a finite number from 0 to 5, {ORDER}."
    )

    @pytest.mark.parametrize(
        "midpoint, message",
        [
            (-0.5, f"diverging: midpoint -0.5 is outside 0..5, {ORDER}."),
            (5.5, f"diverging: midpoint 5.5 is outside 0..5, {ORDER}."),
            (6, f"diverging: midpoint 6 is outside 0..5, {ORDER}."),
            (6.0, f"diverging: midpoint 6 is outside 0..5, {ORDER}."),
            (float("nan"), NOT_A_NUMBER),
            (float("inf"), NOT_A_NUMBER),
            ("2", NOT_A_NUMBER),
            (True, NOT_A_NUMBER),
        ],
    )
    def test_diverging_midpoint_off_the_order(self, midpoint, message):
        with pytest.raises(ValueError) as error:
            Unit(domain=Domain.discrete(["SD", "D", "N", "A", "SA"]), traits=[Trait.diverging(midpoint)])
        assert str(error.value) == message

    def test_typed_values_ride_the_table_reference(self):
        node = (
            chart(
                typed(
                    [{"r": "a"}],
                    values={
                        "r": Unit(
                            domain=Domain.discrete(["a"]), traits=[Trait.diverging()]
                        )
                    },
                )
            )
            .mark(rect(w=1))
            .to_ir()["root"]
        )
        assert node["data"]["values"]["r"]["HasMidpoint"] == {"at": 0.5}


class TestKeys:
    """`typed`'s `keys` and `Cell(...)`, mirroring JS typedKeys.test.ts."""

    def test_keys_and_values_ride_the_table_reference(self):
        rows = typed(
            [{"warehouse": "North", "month": "2026-01", "sold": 1}],
            keys={"warehouse": {}, "month": Cell([Calendar.year, Calendar.month])},
            values={"sold": "items"},
        )
        data = ir(chart(rows).mark(rect(h="sold")))["data"]
        assert data["keys"] == {
            "warehouse": {},
            "month": {
                "HasCells": {"bin": [{"kind": "year"}, {"kind": "month"}]},
                "HasUnit": {
                    "unit": "instant",
                    "traits": {},
                    "difference": {"unit": "duration", "traits": {"CanSum": {}}},
                    "zone": "UTC",
                },
            },
        }
        assert data["values"] == {"sold": {"HasUnit": {"unit": "items", "symbol": "items"}}}

    def test_keys_left_out_and_keys_empty(self):
        assert "keys" not in ir(chart(typed([], values={"a": "x"})).mark(rect()))["data"]
        data = ir(chart(typed([], keys={})).mark(rect()))["data"]
        assert data["keys"] == {} and "values" not in data

    def test_retyping_keeps_the_keys(self):
        once = typed([], keys={"a": {}})
        twice = typed(once, values={"b": "x"})
        assert twice.keys == {"a": {}} and twice.values == {"b": {"HasUnit": {"unit": "x", "symbol": "x"}}}
        # New keys replace the old: the old key's type stays, as a value.
        moved = typed(typed([], keys={"a": "u"}), keys={"b": {}})
        assert moved.keys == {"b": {}} and "a" in moved.values

    def test_an_entry_replaces_an_earlier_type(self):
        """A declared entry, ``{}`` included, replaces what an earlier
        ``typed`` declared for its column, as in JS."""
        once = typed(
            [{"a": "x", "month": 1}], keys={"a": {}}, values={"month": {"merge": Merge.max}}
        )
        twice = typed(once, keys={"a": {}, "month": {}})
        assert twice.keys == {"a": {}, "month": {}} and twice.values == {}
        dropped = typed(typed(once, values={"month": "items"}), values={"month": {}})
        assert dropped.values == {"month": {}}

    def test_an_empty_key_leaves_the_decode_type_to_js(self):
        """A key typed ``{}`` crosses as ``{}``, over a column whose Arrow
        type is a time: JS keeps the type its decode attaches
        (``typedRows``)."""
        pd = pytest.importorskip("pandas")
        import pyarrow as pa

        from gofish.arrow_utils import data_to_arrow_bytes

        df = pd.DataFrame({"t": pd.to_datetime(["2024-02-28", "2024-02-29"]), "n": [1, 2]})
        data = ir(chart(typed(df, keys={"t": {}})).mark(rect(w=1)))["data"]
        assert data["keys"] == {"t": {}}
        schema = pa.ipc.open_stream(data_to_arrow_bytes(df)).read_all().schema
        assert pa.types.is_timestamp(schema.field("item").type.field("t").type)

    def test_a_datetime_column_not_in_values_is_undeclared(self):
        """A datetime column that ``values`` does not name crosses as its
        Arrow time only, never under ``values``: JS declares exactly the
        columns ``values`` names, so a mark over several rows draws its
        mean, not a sum (``isDeclaredValue``). One ``values`` names, ``{}``
        included, crosses under ``values`` and is declared."""
        pd = pytest.importorskip("pandas")
        df = pd.DataFrame(
            {
                "region": ["N", "S"],
                "task": ["a", "a"],
                "start": pd.to_datetime(["2024-02-28", "2024-02-29"]),
                "n": [1, 2],
            }
        )
        data = ir(
            chart(typed(df, keys={"region": {}, "task": {}}))
            .flow(spread(by="task", dir="y"))
            .mark(rect(x="start", w=10))
        )["data"]
        assert data["keys"] == {"region": {}, "task": {}} and "values" not in data
        named = ir(
            chart(typed(df, keys={"region": {}, "task": {}}, values={"n": {}})).mark(
                rect()
            )
        )["data"]
        assert named["values"] == {"n": {}}

    def test_a_column_is_a_key_or_a_value(self):
        with pytest.raises(TypeError) as error:
            typed([], keys={"m": {}}, values={"m": "x"})
        assert str(error.value) == (
            'typed: "m" is in both keys and values. A key picks out a row and '
            "a value says something about it, so a column is one or the other."
        )
        with pytest.raises(TypeError, match="in both keys and values"):
            typed(typed([], keys={"m": {}}), values={"m": "x"})
        with pytest.raises(TypeError, match="keys must be a dict"):
            typed([], keys=["m"])

    def test_cell(self):
        assert Cell(Calendar.month).type == {
            "HasCells": {"bin": {"kind": "month"}},
            "HasUnit": {
                "unit": "instant",
                "traits": {},
                "difference": {"unit": "duration", "traits": {"CanSum": {}}},
                "zone": "UTC",
            },
        }
        assert Cell(Binning.step(10)).type == {
            "HasCells": {"bin": {"kind": "step", "size": 10}}
        }
        with pytest.raises(TypeError, match="Cell: expected a Calendar value"):
            Cell("month")
        with pytest.raises(TypeError, match="two or more"):
            Cell([Calendar.month])


class TestMerge:
    """The `Merge` family and a value's `merge` and `per`, mirroring JS
    merge.test.ts. The checks that need the whole table run on the JS side,
    where the types arrive."""

    def test_members(self):
        assert Merge.sum == {"kind": "sum"} and Merge.sum() == Merge.sum
        assert Merge.max == Merge.max() == {"kind": "max"}
        assert Merge.mean(weight="sold") == {"kind": "mean", "weight": "sold"}
        assert Merge.none == {"kind": "none"}
        assert Merge.none("overlapping") == {"kind": "none", "reason": "overlapping"}
        assert Merge.none("holistic") == {"kind": "none", "reason": "holistic"}
        with pytest.raises(ValueError, match="overlapping"):
            Merge.none("never")
        from gofish.merge import constant

        assert constant is Merge.constant

    def test_merge_and_per_ride_the_value_record(self):
        rows = typed(
            [{"warehouse": "North", "month": "2026-01", "sold": 1, "stock": 4, "price": 10}],
            keys={"warehouse": {}, "month": Cell([Calendar.year, Calendar.month])},
            values={
                "sold": {"unit": "items"},
                "stock": {"unit": "items", "merge": {"month": Merge.none("overlapping")}},
                "price": {"per": "sold"},
                "high": {"merge": Merge.max},
            },
        )
        values = ir(chart(rows).mark(rect(h="sold")))["data"]["values"]
        assert values["stock"] == {
            "HasUnit": {"unit": "items", "symbol": "items"},
            "HasMerge": {"merge": {"month": {"kind": "none", "reason": "overlapping"}}},
        }
        assert values["price"] == {"HasPer": {"per": "sold"}}
        # A bare kind is written as its plain dict.
        assert values["high"] == {"HasMerge": {"merge": {"kind": "max"}}}
        assert type(values["high"]["HasMerge"]["merge"]) is dict

    def test_record_errors(self):
        with pytest.raises(TypeError, match="merge is one Merge"):
            typed([], values={"a": {"merge": "sum"}})
        with pytest.raises(TypeError, match="per names the value column"):
            typed([], values={"a": {"per": 3}})
        with pytest.raises(TypeError, match="takes name, unit, domain, merge and per"):
            typed([], values={"a": {"along": {}}})


class TestTime:
    """`Unit.time()`, `Calendar` partitions, and datetime columns crossing
    the bridge (#1057)."""

    def test_unit_time_record(self):
        # A time's unit is the instant, the same INSTANT as JS measure.ts,
        # in its zone, and its difference is a duration.
        def values_of(entry):
            return ir(chart(typed([], values={"t": entry})).mark(rect()))["data"][
                "values"
            ]["t"]

        assert values_of(Unit.time()) == {
            "HasUnit": {
                "unit": "instant",
                "traits": {},
                "difference": {"unit": "duration", "traits": {"CanSum": {}}},
                "zone": "UTC",
            }
        }
        assert values_of(Unit.time(zone="America/New_York")) == {
            "HasUnit": {
                "unit": "instant",
                "traits": {},
                "difference": {"unit": "duration", "traits": {"CanSum": {}}},
                "zone": "America/New_York",
            }
        }
        assert values_of({"name": "Sold", "unit": Unit.time()})["HasQuantity"] == {
            "name": "Sold"
        }
        assert values_of(Unit.duration) == {
            "HasUnit": {"unit": "duration", "traits": {"CanSum": {}}}
        }
        assert Unit.duration.name == "duration"
        assert repr(Unit.time(zone="Asia/Tokyo")) == "Unit.time(zone='Asia/Tokyo')"
        assert repr(Unit.duration) == "Unit.duration"
        with pytest.raises(TypeError, match="Unit.time: zone must be"):
            Unit.time(zone=3)

    def test_calendar_wire_form(self):
        assert Calendar.month == {"kind": "month"}
        assert Calendar.hour(every=6) == {"kind": "hour", "every": 6}
        assert Calendar.week == {"kind": "week"}
        assert Calendar.week(every=2, start="sunday") == {
            "kind": "week",
            "every": 2,
            "start": "sunday",
        }

    def test_calendar_bare_is_called(self):
        """A Calendar kind used bare is its call with no arguments (#1133):
        equal, the same JSON, and the same wire form at an option."""
        import json

        for kind in ("second", "minute", "hour", "day", "weekday", "week",
                     "month", "quarter", "year"):
            bare = getattr(Calendar, kind)
            assert bare == bare()
            assert json.dumps(bare) == json.dumps(bare())
            assert field("d").bin(bare)["ops"] == field("d").bin(bare())["ops"]
        assert field("d").bin([Calendar.year, Calendar.month])["ops"] == field(
            "d"
        ).bin([Calendar.year(), Calendar.month()])["ops"]

    def test_calendar_every_is_an_option(self):
        """The step is the kind's `every` option; the old `.every(n)` method
        and a `step` key are loud errors naming `every`."""
        with pytest.raises(AttributeError, match=r"Calendar\.month\(every=\.\.\.\)"):
            Calendar.month.every(3)
        with pytest.raises(TypeError, match=r"step.*every=\.\.\."):
            Calendar.month(step=3)
        with pytest.raises(TypeError, match="whole number"):
            Calendar.month(every=1.5)
        with pytest.raises(TypeError, match="every"):
            Calendar.weekday(every=2)

    def test_calendar_weekday_wire_form(self):
        assert Calendar.weekday == {"kind": "weekday"}
        assert Calendar.weekday(start="sunday") == {
            "kind": "weekday",
            "start": "sunday",
        }
        assert field("d").bin(Calendar.weekday)["ops"] == [
            {"op": "bin", "partition": {"kind": "weekday"}}
        ]
        assert field("d").bin([Calendar.week, Calendar.weekday])["ops"][0][
            "partition"
        ] == [
            {"kind": "week"},
            {"kind": "weekday"},
        ]
        with pytest.raises(ValueError, match="monday"):
            Calendar.weekday(start="friday")

    def test_calendar_old_unit_form_is_rejected(self):
        with pytest.raises(TypeError, match="expected a Calendar value"):
            field("d").bin({"unit": "month", "step": 1})

    def test_calendar_rejects_bad_steps_and_starts(self):
        with pytest.raises(ValueError, match=">= 1"):
            Calendar.month(every=0)
        with pytest.raises(ValueError, match="monday"):
            Calendar.week(start="friday")

    def test_levels_ride_axes(self):
        node = (
            chart(
                typed([{"t": "2024-01-01", "v": 1}], values={"t": Unit.time()}),
                axes={"x": {"levels": [Calendar.month, False, True]}},
            )
            .flow(scatter(by="t", x="t", y="v"))
            .mark(line())
            .to_ir()["root"]
        )
        assert node["options"]["axes"]["x"]["levels"] == [
            {"kind": "month"},
            False,
            True,
        ]

    def test_rows_is_gone(self):
        with pytest.raises(TypeError, match="levels"):
            chart(
                [{"t": "2024-01-01", "v": 1}],
                axes={"x": {"rows": [Calendar.month]}},
            ).flow(scatter(by="t", x="t", y="v")).mark(line()).to_ir()["root"]

    def test_datetime_columns_cross_as_arrow_times(self):
        """A datetime column is not marked in the IR: its Arrow type crosses
        unchanged, zone included, and JS reads it as a time."""
        pd = pytest.importorskip("pandas")
        import pyarrow as pa

        from gofish.arrow_utils import data_to_arrow_bytes

        df = pd.DataFrame(
            {
                "naive": pd.to_datetime(["2024-02-28", "2024-02-29"]),
                "ny": pd.to_datetime(["2024-02-28", "2024-02-29"]).tz_localize(
                    "America/New_York"
                ),
                "n": [1, 2],
            }
        )
        node = chart(df).flow(scatter(by="naive", x="naive", y="n")).mark(line()).to_ir()["root"]
        assert "values" not in node["data"]
        schema = (
            pa.ipc.open_stream(data_to_arrow_bytes(df))
            .read_all()
            .schema.field("item")
            .type
        )
        assert pa.types.is_timestamp(schema.field("naive").type)
        assert schema.field("naive").type.tz is None
        assert schema.field("ny").type.tz == "America/New_York"

    def test_a_typed_zone_wins(self):
        pd = pytest.importorskip("pandas")
        df = pd.DataFrame({"t": pd.to_datetime(["2024-02-28"]), "n": [1]})
        node = (
            chart(typed(df, values={"t": Unit.time(zone="Asia/Tokyo")}))
            .mark(rect(w=1))
            .to_ir()["root"]
        )
        assert node["data"]["values"] == {
            "t": {"HasUnit": {
                "unit": "instant",
                "traits": {},
                "difference": {"unit": "duration", "traits": {"CanSum": {}}},
                "zone": "Asia/Tokyo",
            }}
        }

    def test_strings_are_never_inferred(self):
        node = chart([{"t": "2024-01-01", "n": 1}]).mark(rect(w=1)).to_ir()["root"]
        assert "values" not in node["data"]

    def test_times_cross_as_arrow_times(self):
        import datetime

        import pyarrow as pa

        from gofish.arrow_utils import arrow_table_to_bytes

        table = pa.table(
            {
                "t": pa.array(
                    [datetime.datetime(2024, 2, 29, 12, tzinfo=datetime.timezone.utc)],
                    type=pa.timestamp("ns", tz="UTC"),
                ),
                "d": pa.array([datetime.date(2024, 3, 1)], type=pa.date32()),
            }
        )
        back = pa.ipc.open_stream(arrow_table_to_bytes(table)).read_all()
        assert back.schema.field("t").type == pa.timestamp("ns", tz="UTC")
        assert back.schema.field("d").type == pa.date32()
        assert back.column("t").to_pylist() == table.column("t").to_pylist()
        assert back.column("d").to_pylist() == [datetime.date(2024, 3, 1)]


class TestAppliedMark:
    """`mark(d, key)` applies a mark to its input, as JS `mark(d, key)` does:
    the IR carries the input as `__datum` (and the key as `__key`)."""

    ROWS = [{"species": "a", "count": 4}, {"species": "b", "count": 9}]

    def test_leaf_mark_applied_to_rows(self):
        node = ir(circle(r=3, fill="species")(self.ROWS))
        assert node == {
            "type": "circle",
            "r": 3,
            "fill": "species",
            "__datum": self.ROWS,
        }

    def test_combinator_applied_with_a_key(self):
        node = ir(layer([rect(w=4)])({"gross": 2}, "drama"))
        assert node["__combinator"] is True
        assert node["__datum"] == {"gross": 2}
        assert node["__key"] == "drama"

    def test_applying_keeps_the_mark_unchanged(self):
        mark = circle(r=3)
        mark(self.ROWS)
        assert "__datum" not in ir(mark)

    def test_mark_function_applies_to_its_rows(self):
        root = chart(self.ROWS).mark(
            lambda d: circle(r=d[0]["count"], fill="species")(d)
        )
        _, callbacks = ir_payload(root)
        (lambda_id,) = callbacks
        reply_root, _ = callbacks[lambda_id](self.ROWS, "s")
        assert reply_root == {
            "type": "circle",
            "r": 4,
            "fill": "species",
            "__datum": self.ROWS,
        }

    def test_a_mark_in_a_mark_position_stays_a_mark(self):
        """A mark is callable, but it is a mark, not a callback: it stays a
        mark position rather than becoming a mark function."""
        node = ir(layer([circle(r=3)]))
        assert node["children"] == [{"type": "circle", "r": 3}]
        assert ir(chart(self.ROWS).mark(circle(r=3)))["mark"]["type"] == "circle"

    def test_input_holding_a_node_raises(self):
        with pytest.raises(TypeError, match="node, not data"):
            circle(r=3)([rect(w=1)])

    def test_ref_is_not_applied(self):
        with pytest.raises(TypeError, match="cannot be applied"):
            ref("a")(self.ROWS)


class TestEncloseFlowStep:
    """``enclose(...)`` in ``.flow(...)`` is a step, and stays one through
    the mark's modifiers: each is written into the step's IR."""

    ROWS = [{"g": "a", "r": 10}, {"g": "b", "r": 12}]

    def test_modifiers_keep_the_step(self):
        from gofish import Shape, enclose, pack

        step = (
            enclose(shape=Shape.fillet(), padding=4)
            .name("region")
            .label("g")
            .z_order(-1)
            .translate(x=5)
        )
        doc = chart(self.ROWS).flow(pack(by="g"), step, pack()).mark(circle(r=4))
        op = doc.to_ir()["root"]["operators"][1]
        assert op["type"] == "enclose"
        assert op["padding"] == 4
        assert op["name"] == "region"
        assert op["zOrder"] == -1
        assert op["translate"] == {"x": 5}
        assert op["label"][0]["accessor"] == "g"

    def test_in_compose(self):
        from gofish import enclose, pack

        frag = compose(pack(by="g"), enclose(padding=2).name("region"))
        doc = chart(self.ROWS).flow(frag, pack()).mark(circle(r=4)).to_ir()
        assert doc["root"]["operators"][1]["name"] == "region"

    def test_other_marks_are_not_steps(self):
        from gofish import enclose, pack, rect

        with pytest.raises(TypeError, match=r"rect\(\.\.\.\) is a mark"):
            chart(self.ROWS).flow(pack(by="g"), rect(w=4))
        with pytest.raises(TypeError, match=r"rect\(\.\.\.\) is a mark"):
            compose(rect(w=4).name("bars"))
        # a combinator-form enclose is a mark too
        with pytest.raises(TypeError, match=r"enclose\(\.\.\.\) is a mark"):
            chart(self.ROWS).flow(enclose([circle(r=4)]))


def test_label_options_take_no_first_fit():
    choice = first_fit(["outset-top", "inset-top"])
    with pytest.raises(TypeError, match="does not take a first_fit"):
        rect(h="n").label("n", placement=choice)
    with pytest.raises(TypeError, match="does not take a first_fit"):
        spread(by="k", dir="x").label("k", placement=choice)


NO_CHOICE = "does not take a first_fit"


@pytest.mark.parametrize(
    "build",
    [
        lambda c: rect(h=c),
        lambda c: rect(rx=c),
        lambda c: spread(by="k", dir="x", spacing=c),
        lambda c: chart([], w=c),
        lambda c: chart([], padding=c),
        lambda c: chart([], axes={"x": {"side": c}}),
        lambda c: chart([], first_fit([dict(w=c)])),
        lambda c: spread(by="k", dir="x", axes={"x": {"label": {"angle": c}}}),
        lambda c: layer([rect()], axes={"x": {"label": c}}),
        lambda c: chart([]).flow(c),
        lambda c: chart([]).mark(rect()).render(axes={"x": c}),
    ],
)
def test_first_fit_where_no_choice_goes(build):
    with pytest.raises(TypeError, match=NO_CHOICE):
        build(first_fit([1, 2]))


def test_first_fit_in_options_and_nested():
    choice = first_fit([dict(axes=True), first_fit([dict(axes=False), dict(w=40)])])
    options = chart([], choice).mark(rect()).to_ir()["root"]["options"]
    assert options == {
        "type": "firstFit",
        "alternatives": [
            {"axes": True},
            {"type": "firstFit", "alternatives": [{"axes": False}, {"w": 40}]},
        ],
    }


def test_first_fit_in_render_options():
    # `.render(axes=...)` reaches the widget beside the document, in the same
    # wire form as `chart(axes=...)`.
    axes = {"x": {"label": first_fit([{"angle": first_fit([0, 90])}, {"hidden": True}])}}
    wire = {
        "x": {
            "label": {
                "type": "firstFit",
                "alternatives": [
                    {"angle": {"type": "firstFit", "alternatives": [0, 90]}},
                    {"hidden": True},
                ],
            }
        }
    }
    assert chart([]).mark(rect()).render(axes=axes).axes == wire
    options = chart([], axes=axes).mark(rect()).to_ir()["root"]["options"]
    assert options["axes"] == wire
