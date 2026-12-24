"""AST classes for building GoFish chart specifications."""

from typing import Any, Callable, Dict, List, Optional, Tuple, TypeVar, Union
import copy
import datetime
import decimal
import hashlib
import inspect
import json
import math
import re
import sys
import uuid

from . import _nonfinite
from .dist import DistAccessor
from ._nonfinite import KEEP, encode_number
from ._strategy import StrategyKind

T = TypeVar("T")


class Operator:
    """Base class for chart operators."""

    def __init__(self, op_type: str, **kwargs):
        self.op_type = op_type
        # A callable in a channel option was wrapped as an accessor by the
        # factory (`_channel`); one anywhere else has no meaning on the wire.
        self._accessors = _scan_options(op_type, kwargs)
        self.kwargs = kwargs
        self._translate: Optional[dict] = None
        # One entry per `.label(accessor, options?)` call, in call order —
        # repeated calls append rather than overwrite. Mirrors JS
        # createOperator.ts's `groupModifiers` list.
        self._labels: List[dict] = []
        # The layer name each group the operator makes is filed under
        # (``.name()``), or None.
        self._name: Optional[str] = None

    def _copy(self) -> "Operator":
        """A copy of this operator with the calls chained on it (its name,
        labels and translate)."""
        new_op = type(self)(self.op_type, **self.kwargs)
        new_op._labels = list(self._labels)
        new_op._translate = self._translate
        new_op._name = self._name
        return new_op

    def name(self, name: str) -> "Operator":
        """Name each group this operator makes (traversal form).

        Mirrors JS ``spread({ by: "site", dir: "x" }).name("sites")``: every
        node a split leaf produces is filed under ``name``, so
        ``chart(select_all("sites"))`` gets one ref per group, and a ref's
        ``datum`` is that group's rows.

        Returns:
            New Operator (same subclass as self) with the name set.
        """
        new_op = self._copy()
        new_op._name = name
        return new_op

    def translate(
        self,
        *,
        x: Optional[float] = None,
        y: Optional[float] = None,
    ) -> "Operator":
        """Translate the operator's arranged output by literal pixels.

        Mirrors JS ``scatter({...}).translate({ y: 50 })``. This is structural:
        it offsets the arranged result without merging ``x`` / ``y`` into the
        operator's own channel grammar.
        """
        new_op = self._copy()
        new_op._translate = {
            k: v for k, v in {"x": x, "y": y}.items() if v is not None
        }
        return new_op

    def label(
        self, accessor: Union[str, "FieldAccessor"], **options: Any
    ) -> "Operator":
        """Attach a per-group label to this operator (traversal form).

        Mirrors JS ``stack({by, dir}).label(accessor, options?)``: at
        execution time, every node a split leaf produces gets stamped with
        the leaf's own subdata and a deferred label. Calling ``.label()``
        more than once appends — each call adds its own label.

        `accessor` is either:

        - a plain field name (``str``) — must be constant across every row
          in the group (true by construction for a ``by`` field); raises
          loudly at render time otherwise.
        - a ``field(...)`` aggregate (``field("count").sum()`` /
          ``.mean()`` / ``.count()`` / ``.distinct()``), folding the
          group's rows to one value — use this for a group total/mean.

        Python has no function-accessor form; use one of the above.

        `options` are the label options (``placement``, ``font_size``,
        ``color``, ...), the same as on :meth:`Mark.label`; see the generated
        ``_label_opts`` or the docs options table.

        Returns:
            New Operator (same subclass as self) with the label appended.
        """
        new_op = self._copy()
        new_op._labels = [*self._labels, _label_spec(accessor, options)]
        return new_op

    def to_dict(self, payload: "_Payload") -> dict:
        """The operator's IR. ``payload`` records the callbacks its options
        name (see ``_Payload``)."""
        d = {
            "type": self.op_type,
            **_wire_options(self.kwargs, self._accessors, payload),
        }
        if self._translate:
            d["translate"] = self._translate
        if self._name is not None:
            d["name"] = self._name
        if self._labels:
            # A mark a label avoids (`avoiding=select_all(...)`) is its IR.
            d["label"] = [_marks_in_options(s, payload) for s in self._labels]
        return d


class DeriveOperator(Operator):
    """Operator for deriving new data via Python function."""

    def __init__(self, fn: Callable):
        super().__init__("derive")
        self.fn = fn
        self.lambda_id = str(uuid.uuid4())

    def translate(
        self,
        *,
        x: Optional[float] = None,
        y: Optional[float] = None,
    ) -> "DeriveOperator":
        """Translate a derived operator while preserving its lambda handle."""
        new_op = DeriveOperator(self.fn)
        new_op.lambda_id = self.lambda_id
        new_op._labels = list(self._labels)
        new_op._translate = {
            k: v for k, v in {"x": x, "y": y}.items() if v is not None
        }
        return new_op

    def label(self, *args, **kwargs) -> "DeriveOperator":
        """`derive(fn)` has no JS-side `.label()` — it isn't built via
        `createOperator`'s dual-mode traversal form, so there's no per-leaf
        split to stamp a label onto. Raise rather than silently no-op.
        """
        raise NotImplementedError(
            "derive(fn) does not support .label() — it's a data transform, "
            "not a layout operator with per-group leaves to label. Chain "
            ".label() on the layout operator (stack/spread/group/scatter/"
            "table/tile) instead."
        )

    def name(self, *args, **kwargs) -> "DeriveOperator":
        """`derive(fn)` makes no groups to name (see :meth:`label`)."""
        raise NotImplementedError(
            "derive(fn) does not support .name() — it's a data transform "
            "that makes no groups. Name the layout operator "
            "(stack/spread/group/scatter/table/tile), or the mark."
        )

    def to_dict(self, payload: "_Payload") -> dict:
        """The lambda id. ``payload`` records the callback, which answers
        with the rows ``fn`` returns (typed, if it returns ``typed(...)``)."""
        out = {
            "type": "derive",
            "lambdaId": payload.callback(self.lambda_id, _table_reply(self.fn)),
        }
        if self._translate:
            out["translate"] = self._translate
        return out


class Composed:
    """A reusable flow fragment: a left-to-right sequence of operators.

    Built by :func:`compose`. It holds its operators already flattened, and
    ``ChartBuilder.flow()`` expands it into them, so the IR carries the
    constituent operators and has no compose node. Mirrors JS
    ``compose(...ops)`` (ast/marks/compose.ts).
    """

    def __init__(self, operators: List[Operator]):
        self.operators: tuple = tuple(operators)


def _expand_composed(op: Union[Operator, Composed, "_FlowStepMark"]) -> tuple:
    """The operators a ``.flow(...)`` argument stands for: a fragment's own
    operators, or the argument itself (an operator, or a mark that is also a
    flow step, ``enclose(...)``: see ``_FlowStepMark``). Mirrors JS
    ``expandComposedOperator`` (ast/marks/compose.ts). Any other mark is an
    error: it belongs in ``.mark(...)``."""
    if isinstance(op, FirstFit):
        raise _no_choice("a .flow(...) step")
    if isinstance(op, Mark) and not isinstance(op, _FlowStepMark):
        raise TypeError(
            f"{op.mark_type}(...) is a mark, not a flow step: pass it to "
            f".mark(...), not .flow(...) or compose(...)"
        )
    return op.operators if isinstance(op, Composed) else (op,)


def compose(*ops: Union[Operator, Composed]) -> Composed:
    """Package a left-to-right sequence of operators as one flow fragment.

    Nested fragments are flattened, and ``compose()`` with no arguments is
    the identity fragment. Pass the result to ``.flow()`` like an operator;
    it expands into its constituent operators.

    Example::

        grid = compose(spread(dir="y"), spread(dir="x"))
        chart(data).flow(spread(by="lake", dir="x"), grid).mark(rect(w=8, h=8))
    """
    return Composed([o for op in ops for o in _expand_composed(op)])


class _MarkFn:
    """Sentinel wrapping a Python callable used as a *whole* mark.

    `ChartBuilder.mark(lambda data: chart(data[0]["collection"]).flow(...).mark(...))`
    — the lambda receives the per-group data slice and returns a mark, a
    chart or a layer for that slice. JS storybook calls this
    "mark-as-function" (see `Scatter.stories.tsx::WithPieGlyphs`).

    The wire shape is `{type: "mark-fn", lambdaId: <uuid>}`. JS builds a
    Mark whose body calls the bridge per invocation and gets back a document
    whose root is the mark-position IR of what the callback returned, which
    JS rebuilds like any other mark position.
    """

    def __init__(self, fn: Callable):
        self.fn = fn
        self.lambda_id = str(uuid.uuid4())

    def children(self) -> List[Any]:
        """What it draws is built per call, so it holds no mark positions."""
        return []

    def to_dict(self, payload: "_Payload") -> dict:
        return {
            "type": "mark-fn",
            "lambdaId": payload.callback(self.lambda_id, _mark_fn_reply(self.fn)),
        }


def _as_mark(mark: Any) -> Any:
    """What a mark position holds: the chart's `.mark(...)` and each child of
    a combinator (`layer([...])`, `spread([...])`, ...). A `Mark`, a nested
    `ChartBuilder` and a `LayerBuilder` stay as they are: each serializes as
    its own IR (`to_dict()`), and JS rebuilds the same object a JS author
    writes there. A callable `(data) -> mark | chart` is arbitrary Python
    code, so it becomes a `_MarkFn` that JS calls back per partition.
    """
    if _is_function(mark):
        return _MarkFn(mark)
    return mark


class _PendingAccessor:
    """Sentinel wrapping a Python callable used as an accessor in a mark or
    operator option (top-level, or nested as in `dims={"r": {"size": fn}}`).

    JS's `createMark` accepts a callable for encoding channels like
    `text({text: (d) => `${d.amount}%`})`. A host can't ship a Python
    callable to JS, so the factory wraps it here with a fresh `lambda_id`
    (same UUID shape as `DeriveOperator`). `_wire_options` writes it as
    `{"__gofish_lambda": id}` and records its callback in the payload; JS
    swaps the sentinel for an accessor that calls the bridge once with all
    of its rows.
    """

    def __init__(self, fn: Callable):
        self.fn = fn
        self.lambda_id = str(uuid.uuid4())

    def reply(self) -> "_Reply":
        """The callback the payload records for it: one value per row."""
        return _accessor_reply(self.fn)


class _PendingGroupStep(_PendingAccessor):
    """A Python ``map`` or ``reduce`` in a ``field(...)`` pipeline. JS calls
    it once with every group's values (a list of lists), and it answers one
    result per group: the group's new values for a map, its result for a
    reduce (``resolveGroupSteps`` in fieldExpr.ts)."""

    def reply(self) -> "_Reply":
        return _table_reply(self.fn)


def _group_steps(field: Any) -> List[_PendingAccessor]:
    """The Python maps and reduces of a ``field(...)`` pipeline."""
    wire = field._wire if isinstance(field, _LiftedField) else field
    return [
        op["fn"]
        for op in wire.get("ops", [])
        if isinstance(op.get("fn"), _PendingAccessor)
    ]


def _wire_field(field: Any, payload: "_Payload") -> "FieldAccessor":
    """A ``field(...)`` pipeline as the wire carries it: each Python map or
    reduce becomes its ``{"__gofish_lambda": id}`` sentinel, and ``payload``
    records its callback."""
    wire = field._wire if isinstance(field, _LiftedField) else field
    if not _group_steps(wire):
        return wire
    out = FieldAccessor(wire)
    out["ops"] = [
        {
            **op,
            "fn": {
                "__gofish_lambda": payload.callback(
                    op["fn"].lambda_id, op["fn"].reply()
                )
            },
        }
        if isinstance(op.get("fn"), _PendingAccessor)
        else op
        for op in wire["ops"]
    ]
    return out


def _is_function(v: Any) -> bool:
    """A Python function the user wrote: callable, and not a GoFish value. A
    mark is callable too (``mark(d)`` applies it, as in JS), but it is a mark,
    not a function to call back, and so is a strategy kind used bare
    (``Pattern.lines``, which calling sets options on)."""
    return callable(v) and not isinstance(v, (_Root, StrategyKind))


def _holds_node(v: Any) -> bool:
    """Whether ``v`` (a mark's input, ``mark(d)``) is or holds, at any depth
    of its lists and dicts, a mark, a ref or a chart: a node, not data."""
    if isinstance(v, _Root):
        return True
    if isinstance(v, dict):
        return any(_holds_node(x) for x in v.values())
    if isinstance(v, (list, tuple)):
        return any(_holds_node(x) for x in v)
    return False


def _is_tagged(v: Any) -> bool:
    """A `field(...)` or `datum(...)` value: a dict subclass that already holds
    wire data, so the option walks treat it as a leaf."""
    return isinstance(v, (FieldAccessor, _LiftedField, DatumValue))


def _channel(v: Any) -> Any:
    """Wrap every callable in a channel option's value in `_PendingAccessor`.

    A channel value is a literal, a field name, a tagged value (`datum()`,
    `field(...)`), or a plain dict/list/tuple of those
    (`dims={"r": {"size": ...}}`). A callable `(row) -> value` may sit at any
    depth, so this wraps each one; the `Mark` or `Operator` built from the
    options records the accessors (`_scan_options`). The generated factories
    call it only on options the descriptor declares as channels. A value with
    no callable comes back as the same object.
    """
    return _nonfinite.walk(
        v,
        lambda x: x
        if _is_tagged(x)
        else _PendingAccessor(x)
        if _is_function(x)
        else KEEP,
    )


def _no_choice(where: str) -> TypeError:
    """The error of a ``first_fit`` where the IR takes no choice."""
    return TypeError(
        f"{where} does not take a first_fit. A first_fit goes in a chart's "
        f"options, a mark position, or an axis's label or label angle. Choose "
        f"between whole marks instead: first_fit([rect(...), rect(...)])."
    )


def _scan_options(
    construct: str, options: Dict[str, Any], choices: bool = False
) -> Dict[str, List["_PendingAccessor"]]:
    """The accessors in a construct's options, by option key, in one walk.

    A Python callable crosses to JS only as a channel accessor, which the
    generated factories wrap with `_channel` for the options the descriptor
    declares as channels. A raw callable anywhere else (a `by`, a `dir`, ...)
    would reach JS as an RPC handle it never resolves, so it fails loudly
    here. The `Mark` / `Operator` keeps the result, so serializing and
    registering its accessors never walks large options (`join`'s rows) again.

    A ``first_fit`` fails here too. Only a chart's options hold ``choices``,
    in the fields whose type takes one (``_to_wire`` wrote those): an operator
    or a layer shares the type of ``axes``, but reads no choice in it.
    """
    found: Dict[str, List[_PendingAccessor]] = {}
    for key, value in options.items():
        accessors: List[_PendingAccessor] = []

        def visit(x: Any, key: str = key, accessors: list = accessors) -> Any:
            if isinstance(x, FirstFit) or (not choices and isinstance(x, _Choice)):
                raise _no_choice(f"{construct}: {key}")
            if isinstance(x, _PendingAccessor):
                accessors.append(x)
                return x
            if isinstance(x, (FieldAccessor, _LiftedField)):
                accessors.extend(_group_steps(x))
                return x
            if _is_tagged(x):
                return x
            if _is_function(x):
                raise TypeError(
                    f"{construct}: {key} holds a function, but only channel "
                    f"options take a function. Pass a field name or a "
                    f"field(...) accessor."
                )
            return KEEP

        _nonfinite.walk(value, visit)
        if accessors:
            found[key] = accessors
    return found


def _wire_accessors(value: Any, payload: "_Payload") -> Any:
    """``value`` as the wire carries it: each `_PendingAccessor` becomes its
    `{"__gofish_lambda": id}` sentinel, at any depth, and ``payload`` records
    its callback (``_accessor_reply``). The JS deserializer turns each
    sentinel back into an accessor that calls into Python."""
    return _nonfinite.walk(
        value,
        lambda x: {"__gofish_lambda": payload.callback(x.lambda_id, x.reply())}
        if isinstance(x, _PendingAccessor)
        else _wire_field(x, payload)
        if isinstance(x, (FieldAccessor, _LiftedField))
        else x
        if _is_tagged(x)
        else KEEP,
    )


def _wire_options(
    options: Dict[str, Any], accessors: Dict[str, list], payload: "_Payload"
) -> Dict[str, Any]:
    """The options as the wire carries them (``_wire_accessors``). Only the
    options `_scan_options` found accessors in are walked; the rest are the
    same objects."""
    return {
        k: _wire_accessors(v, payload) if k in accessors else v
        for k, v in options.items()
    }


def _select_ref(proxy: "_RefProxy") -> Dict[str, Any]:
    """A ref by a layer name (`ref(name)`, `select_all(name)`) as its wire
    form, `SelectRefIR`: `{"type": "select", "layer": name, "mode": "one" |
    "all"}`, "one" for a singular `ref(name)`, "all" for `select_all(name)`,
    whose path, if it has one, is `path`.
    Chart data takes it, and so does an option that names nodes."""
    layer, *path = proxy._sel()
    if proxy.multiplicity != "all" and (path or isinstance(layer, Token)):
        raise ValueError(
            "a ref used as a layer selection must be a flat single-name "
            "selection (e.g. `ref(\"bars\")` / `select_all(\"bars\")`); "
            "token/path refs cannot serialize as one"
        )
    return {
        "type": "select",
        "layer": layer.to_dict() if isinstance(layer, Token) else layer,
        **({"path": path} if path else {}),
        "mode": proxy.multiplicity or "one",
    }


def _is_select_all(value: Any) -> bool:
    return isinstance(value, _RefProxy) and value.multiplicity == "all"


def _mark_in_option(m: "_Root", payload: "_Payload") -> Any:
    """A mark or a chart named inside an option (`enclose`'s `avoiding`,
    `Coord.along`'s path), as the wire names
    it (`NodeSelectionIR`): `select_all(name)` is every node of the layer, the
    `SelectRefIR` chart data takes; any other mark (a `ref(...)`, a
    `.relate()` operand) is its IR, and ``payload`` collects what ships
    beside it."""
    if _is_select_all(m):
        return _select_ref(m)
    return m.to_dict(payload)


def _marks_in_options(
    options: Dict[str, Any], payload: "_Payload"
) -> Dict[str, Any]:
    """The options with every mark in them, at any depth, written as its IR
    (`_mark_in_option`). Options without one are the same objects."""
    return {
        k: _nonfinite.walk(
            v,
            lambda x: _mark_in_option(x, payload)
            if isinstance(x, _Root)
            else x
            if _is_tagged(x)
            else KEEP,
        )
        for k, v in options.items()
    }


class Token:
    """Hygienic name for a sub-mark inside a `@mark` component.

    Mirrors JS `createName(tag) -> Token`
    (`packages/gofish-graphics/src/ast/createName.ts`). Each Token carries
    an opaque UUID `id` so two `create_name("box")` calls in different
    components don't collide, plus a `tag` string used as the scope-map
    path segment for both `.relate(lambda box: ...)` callbacks and
    outer `ref(t).box` navigation.
    """

    def __init__(self, tag: str):
        self.tag = tag
        self.id = str(uuid.uuid4())

    def to_dict(self) -> dict:
        return {"__gofish_token": self.id, "__tag": self.tag}


def create_name(tag: str) -> Token:
    """Mint a hygienic token. See `Token`."""
    return Token(tag)


def mark(fn: Callable) -> Callable:
    """Decorator that promotes a `(**props) -> Mark` function into a
    reusable component factory.

    Calling the decorated function eagerly runs `fn(**props)` to produce
    a Mark tree, then flags the result as a scope boundary. Internal names
    declared via `create_name(...)` therefore don't leak to outer scope.

    Mirrors JS `createMark(shapeFn)`
    (`packages/gofish-graphics/src/ast/withGoFish.ts:525`). Channel
    annotations (the `(shapeFn, channels)` overload) are out of scope
    here — Python components take plain kwargs and produce IR eagerly.
    """

    def wrapped(**props):
        result = fn(**props)
        if not isinstance(result, Mark):
            raise TypeError(
                f"@mark function `{fn.__name__}` must return a Mark"
            )
        result._is_scope = True
        return result

    wrapped.__name__ = getattr(fn, "__name__", "mark_component")
    wrapped.__doc__ = fn.__doc__
    return wrapped


class _Root:
    """What can be a root: a mark, a chart, or a ``.layer(...)`` chain. A
    root holds anything a mark position does, so all three have one IR
    entry point, ``to_ir()``."""

    def to_ir(self) -> dict:
        """The frontend-IR document whose root is this: the same envelope JS
        ``toJSON`` writes (``irVersion``, ``ir``, ``root``, and ``tables``,
        the rows of every chart in it that has rows of its own, as JSON rows
        by the id its data names). A host ships the same document with its
        tables as Arrow instead (``ir_payload``)."""
        root, payload = _walk(self)
        return _document(root, payload.json_tables())


class Mark(_Root):
    """Base class for chart marks."""

    _not_applicable: Optional[str] = None
    """Set on a mark position that is not a mark, so it has no input to
    apply to (a ref, a cut, an offset): why ``mark(d)`` raises."""

    def __init__(
        self,
        mark_type: str,
        _children: Optional[List["Mark"]] = None,
        **kwargs,
    ):
        self.mark_type = mark_type
        # As on Operator: only channel options may hold a callable.
        self._accessors = _scan_options(mark_type, kwargs)
        self.kwargs = kwargs
        self._name: Optional[Union[str, "Token"]] = None
        # One entry per `.label(accessor, options?)` call, in call order —
        # repeated calls append rather than overwrite. Mirrors JS
        # createOperator.ts's mark-side `labelModifier` accumulation.
        self._labels: List[dict] = []
        # When set, this Mark is the combinator form of a layout operator
        # (e.g. `spread([rect, rect], dir="x")`) and `to_dict()` will emit a
        # `__combinator: true` payload the harness/widget reconstructs by
        # calling the JS-side combinator overload.
        # A child may be anything a mark position holds (see `_as_mark`),
        # including a nested chart or layer.
        self._children: Optional[List[Any]] = (
            None if _children is None else [_as_mark(c) for c in _children]
        )
        # When True, the harness wraps the resulting JS Mark in a
        # `node.scope()` post-pass so that internal names declared via
        # `create_name(...)` don't leak to outer scope. Set by the
        # `@mark` decorator.
        self._is_scope: bool = False
        # When set, this mark is applied to this input and key, as the JS
        # `rect({...})(d, key)` is: the mark position holds the node it
        # builds from `d`. Set by calling the mark, `mark(d, key)`.
        self._datum: Any = None
        self._datum_set: bool = False
        self._key: Optional[str] = None
        # Default z-order hint (sorted within siblings inside `layer`'s
        # render). Mirrors JS `node._zOrder` (`.zOrder(n)`).
        self._z_order: Optional[float] = None
        # Set by `.hidden()`: laid out, paints nothing. Mirrors JS
        # `node._hidden` (`.hidden(value)`).
        self._hidden: Any = None
        # Set by `.tooltip()`: True, or the list of fields the box shows.
        self._tooltip: Union[None, bool, List[str]] = None
        self._translate: Optional[dict] = None

    def _write_meta(self, d: dict, payload: "_Payload") -> dict:
        """Write the modifiers every mark IR carries into ``d``: its
        ``name``, ``zOrder`` and ``hidden`` (a function crosses as an
        accessor), ``tooltip`` and ``translate``. The JS side applies them after building the mark
        (``withMarkMeta`` in fromJSON.ts). Parallel to ``_copy_meta``."""
        if self._name is not None:
            d["name"] = (
                self._name.to_dict() if isinstance(self._name, Token) else self._name
            )
        if self._z_order is not None:
            d["zOrder"] = _wire_accessors(self._z_order, payload)
        if self._hidden is not None:
            d["hidden"] = _wire_accessors(self._hidden, payload)
        if self._tooltip is not None:
            d["tooltip"] = self._tooltip
        if self._translate:
            d["translate"] = self._translate
        return d

    def _copy_meta(self, target: "Mark") -> "Mark":
        target._name = self._name
        target._labels = list(self._labels)
        target._children = self._children
        target._is_scope = self._is_scope
        target._datum = self._datum
        target._datum_set = self._datum_set
        target._key = self._key
        target._z_order = self._z_order
        target._hidden = self._hidden
        target._tooltip = self._tooltip
        target._translate = self._translate
        return target

    def __call__(self, d: Any, key: Optional[Union[str, int]] = None) -> "Mark":
        """Apply this mark to its input ``d`` (and ``key``), as a JS mark is
        applied: ``circle({...})(d, key)``. The result is a mark whose
        position holds the node this mark builds from ``d``, whatever rows
        the position offers. A mark function applies the mark it builds to
        its own rows, ``lambda d: circle(r=..., fill="species")(d)``, so its
        channels read ``d`` (a field name binds its scale); a combinator child
        can be a mark applied to a row of its own,
        ``rect(fill=datum(genre))({"gross": gross}, genre)``.

        ``d`` is data: rows, a row, or any value JSON holds. A mark or a ref
        (one a relational mark function was handed) is a node, not data, so
        it raises.
        """
        if self._not_applicable is not None:
            raise TypeError(self._not_applicable)
        if _holds_node(d):
            raise TypeError(
                f"{self.mark_type}(...)(d): d holds a mark or a ref, which is a "
                "node, not data. Apply a mark to rows; place a node as a "
                "combinator child instead."
            )
        new_mark = type(self)(
            self.mark_type, _children=self._children, **self.kwargs
        )
        self._copy_meta(new_mark)
        new_mark._datum = d
        new_mark._datum_set = True
        new_mark._key = key
        return new_mark

    def name(self, name_or_token: Union[str, "Token"]) -> "Mark":
        """
        Set a layer name on this mark for cross-chart referencing via
        `ref(...)` / `select_all(...)` as chart data (string form) or
        hygienic in-component naming (`create_name(...)` token form).

        Args:
            name_or_token: A bare string for flat naming, or a `Token`
                returned by `create_name()` for hygienic scoping inside a
                `@mark`-decorated component.

        Returns:
            New Mark (same subclass as self) with name set
        """
        new_mark = type(self)(
            self.mark_type, _children=self._children, **self.kwargs
        )
        self._copy_meta(new_mark)
        new_mark._name = name_or_token
        return new_mark

    def z_order(self, value: Union[float, Callable[[Any], float]]) -> "Mark":
        """Set the default z-order hint for this mark.

        Within a single layer's render, marks are sorted by `(z_order, index)`
        before painting. Lower values paint first (further back). Mirrors
        JS `mark.zOrder(value)`.

        ``value`` is a number, or a function of the input a mark instance is
        bound to, which returns the number. A function makes the paint order
        data-driven; JS calls it through the bridge once for all of a
        grouping's instances. The input of a mark over refs (a chart over
        ``select_all(...)``) is a list of refs, which ``project`` reads::

            ribbon(opacity=0.7).z_order(
                lambda d: 1 if project(d, "site") in emphasized else 0
            )

        For *relational* paint order ("this above that"), use
        `Constraint.z_above(a, b)` / `Constraint.z_below(a, b)` inside the
        enclosing layer's `.relate(...)` instead.

        Returns:
            New Mark (same subclass as self) with the z-order set.
        """
        new_mark = type(self)(
            self.mark_type, _children=self._children, **self.kwargs
        )
        self._copy_meta(new_mark)
        new_mark._z_order = _PendingAccessor(value) if _is_function(value) else value
        return new_mark

    def hidden(self, value: Union[bool, Callable[[Any], bool]] = True) -> "Mark":
        """Lay this mark out and paint nothing. Mirrors JS ``mark.hidden(value)``.

        A hidden mark still feeds scales, axes, legends and refs, and a
        compositing operator still reads its shape. ``value`` is a bool, or a
        function of the input a mark instance is bound to, which returns one.
        An ancestor's ``hidden()`` wins over a descendant's ``hidden(False)``::

            circle(r=3).hidden(lambda d: d["year"] != year)

        Returns:
            New Mark (same subclass as self) with the flag set.
        """
        new_mark = type(self)(
            self.mark_type, _children=self._children, **self.kwargs
        )
        self._copy_meta(new_mark)
        new_mark._hidden = _PendingAccessor(value) if _is_function(value) else value
        return new_mark

    def tooltip(self, fields: Optional[List[str]] = None) -> "Mark":
        """Show a box that describes the mark under the pointer. Mirrors JS
        ``mark.tooltip(fields)``.

        With no ``fields``, the box shows every field with one value on the
        mark, and a size or position channel's field with the value it
        draws. With ``fields``, it shows exactly those, in order::

            rect(w="share").tooltip(["path", "n", "share"])

        Returns:
            New Mark (same subclass as self) with the tooltip set.

        Raises:
            TypeError: ``fields`` is a ``str``, which would read as a list of
                its letters; one field is a list of one, ``["lake"]``.
        """
        if isinstance(fields, str):
            raise TypeError(
                f".tooltip() takes a list of field names, not a str: "
                f'write .tooltip(["{fields}"]) for one field.'
            )
        new_mark = type(self)(
            self.mark_type, _children=self._children, **self.kwargs
        )
        self._copy_meta(new_mark)
        new_mark._tooltip = True if fields is None else list(fields)
        return new_mark

    def translate(
        self,
        *,
        x: Optional[float] = None,
        y: Optional[float] = None,
    ) -> "Mark":
        """Translate this mark by literal pixels without consuming channels."""
        new_mark = type(self)(
            self.mark_type, _children=self._children, **self.kwargs
        )
        self._copy_meta(new_mark)
        new_mark._translate = {
            k: v for k, v in {"x": x, "y": y}.items() if v is not None
        }
        return new_mark

    def cut(
        self,
        *,
        dir: str,
        size: Optional[Union[str, List[Any]]] = None,
        inset: Optional[float] = None,
    ) -> "CutMark":
        """Slice this mark into N clipped sub-shapes along `dir` — the
        expand-mark form. Mirrors JS `image(...).cut({ dir, size, inset })`.

        Returns a `CutMark` (the `{type:"cut"}` IR node) with `self` as the
        source. See the module-level `cut(...)` for the `size` semantics.
        """
        return CutMark("cut", source=self, dir=dir, size=size, inset=inset)

    def label(
        self, accessor: Union[str, "FieldAccessor"], **options: Any
    ) -> "Mark":
        """
        Attach a label to this mark. Calling `.label()` more than once
        appends — each call adds its own label (e.g. a value centered
        inside a bar plus a category name above it).

        Args:
            accessor: Field name to use as label text (must be constant
                across the datum's rows when the datum is a group of rows —
                true by construction for a `by` field; raises otherwise), or
                a `field(...)` aggregate (`field("count").sum()`, etc.)
                folding the group's rows to one value.
            **options: Label options (``placement``, ``font_size``, ``color``,
                ...): see the generated ``_label_opts`` or the docs options
                table. An unknown option raises TypeError.

        Returns:
            New Mark (same subclass as self) with the label appended
        """
        new_mark = type(self)(
            self.mark_type, _children=self._children, **self.kwargs
        )
        self._copy_meta(new_mark)
        new_mark._labels = [*self._labels, _label_spec(accessor, options)]
        return new_mark

    def anchors(self, **sets: "AnchorSink") -> "Mark":
        """Hang named sets of anchors off this mark. Each keyword is a set's
        name, and its value an ``anchor(at=..., size=...)`` or a
        ``flow(...).anchor(at=..., size=...)`` over the
        mark's own rows. A trailing underscore is dropped from a name, so
        ``in_=`` names the set ``"in"``. Mirrors JS
        ``mark.anchors({ in: ..., out: ... })``.

        It is short for an ``attach`` per set, each wrapping the one before,
        of the mark so far and the set's chart,
        ``flow.mark(blank(h=size).name(create_name(name)))`` (``w`` on a y
        edge), made a component as ``@mark`` makes one, so the sets' names
        are its own.

        Returns:
            The component Mark.
        """
        result: Mark = self
        for key, sink in sets.items():
            if not isinstance(sink, AnchorSink):
                raise TypeError(
                    f".anchors({key}=...): each value is an "
                    "anchor(at=..., size=...) or a "
                    "flow(...).anchor(at=..., size=...)."
                )
            name = key[:-1] if key.endswith("_") else key
            # The sink's size runs along the edge: an x edge runs along y.
            along = "h" if str(sink.at).startswith("x") else "w"
            size = {} if sink.size is None else {along: sink.size}
            hung = sink.flow.mark(blank(**size).name(create_name(name)))
            result = attach([result, hung], at=sink.at, alignment=sink.alignment)
        result._is_scope = True
        return result

    def children(self) -> List[Any]:
        """The mark positions this mark holds: a combinator's children."""
        return self._children or []

    def to_dict(self, payload: "_Payload") -> dict:
        """The mark's IR, wherever it sits: the root, a mark position, a
        tier of a ``.layer(...)`` chain. ``payload`` collects what ships beside
        the IR (see ``_Payload``)."""
        # Each `_PendingAccessor` (at any depth) becomes its lambda-id
        # sentinel, and the payload records its callback.
        # A mark named inside an option (`enclose`'s `avoiding`) is its IR.
        serialized_kwargs = _marks_in_options(
            _wire_options(self.kwargs, self._accessors, payload), payload
        )
        if self._children is not None:
            # Combinator form: emit a nested payload the JS side reconstructs
            # via the operator's `(opts, marks)` overload.
            d: dict = {
                "type": self.mark_type,
                "__combinator": True,
                "options": serialized_kwargs,
                "children": [child.to_dict(payload) for child in self._children],
            }
        else:
            d = {"type": self.mark_type, **serialized_kwargs}
        if self._labels:
            # A mark a label avoids (`avoiding=select_all(...)`) is its IR.
            d["label"] = [_marks_in_options(s, payload) for s in self._labels]
        # Only RelatableMark carries _relate, but reading via getattr keeps
        # the base class oblivious to the subclass extension.
        relate = getattr(self, "_relate", None)
        if relate is not None:
            scope, clauses = relate
            d["relate"] = {
                "scope": scope,
                "clauses": [c.to_dict(payload) for c in clauses],
            }
        # `@mark`-decorated components flag their output Mark as a
        # scope boundary so the harness wraps the resolved node in
        # `node.scope()` — matches JS createMark's behavior.
        if self._is_scope:
            d["__scope"] = True
        # `mark(d, key)`: the mark applied to its input (see `__call__`).
        if self._datum_set:
            d["__datum"] = self._datum
            if self._key is not None:
                d["__key"] = self._key
        return self._write_meta(d, payload)

    def render(
        self,
        w: int = 800,
        h: int = 600,
        axes: Optional[Any] = None,
        legend: Optional[Any] = None,
        debug: bool = False,
        strict: bool = False,
    ):
        """
        Render this Mark directly (no Chart wrapper) — mirrors the JS storybook
        pattern `spread({...}, [marks]).render(container, {w, h})`.

        The options are the JS ``.render(container, options)`` options
        (``w``, ``h``, ``axes``, ``legend``, ``debug``, ``strict``); one left
        unset (``None``) takes its default.

        Returns a GoFishChartWidget; in a notebook this auto-displays.
        """
        return _render_widget(
            self, w=w, h=h, axes=axes, legend=legend, debug=debug, strict=strict
        )

    def save(
        self,
        path,
        w: int = 800,
        h: int = 600,
        axes: Optional[Any] = None,
        legend: Optional[Any] = None,
        debug: bool = False,
        strict: bool = False,
    ):
        """Save this mark's render to ``path`` (see ``ChartBuilder.save``)."""
        widget = self.render(
            w=w, h=h, axes=axes, legend=legend, debug=debug, strict=strict
        )
        widget.save(path)
        return widget

    def _repr_mimebundle_(self, include=None, exclude=None):
        """Auto-display in notebooks (see ChartBuilder._repr_mimebundle_)."""
        return self.render()._repr_mimebundle_(include=include, exclude=exclude)


# A ref is a node another mark drew, and a JS `GoFishRef` has no `.zOrder()`,
# so neither does a Python ref (`ref(...)`, a ref a mark function is handed).
_REF_HAS_NO_Z_ORDER = (
    "A ref names a node that another mark drew, so it has no z_order, as a "
    "JS ref has no .zOrder(). Set the paint order on the mark that draws the "
    "node, or order the two in the enclosing layer's .relate(...) with "
    "Constraint.z_above / Constraint.z_below."
)

# Nor does a ref hide: it reads a node another mark drew, and only the value
# you hold can change its paint (JS `GoFishRef` has no `.hidden()`).
_REF_HAS_NO_HIDDEN = (
    "A ref names a node that another mark drew, so it cannot hide it: call "
    ".hidden() on the mark that draws the node."
)
_REF_HAS_NO_TOOLTIP = (
    "A ref names a node that another mark drew: call .tooltip() on the mark "
    "that draws the node."
)


class _InputRef(Mark):
    """A `GoFishRef` handed into a mark-fn lambda, reconstructed Python-side
    (issue #591).

    JS's `.flow(group(...)).mark((refs) => ...)` invokes the callback with an
    array of live `GoFishRef`s (one per group) — e.g. `d[0]` in
    `BarWithLabels.stories.tsx`'s label mark-fn, whose `.datum` is the group's
    row bag. A `GoFishRef` can't cross the derive RPC as-is (it's a class
    instance over the render's layer registry, not JSON), so the JS side
    (`encodeInputRefs` in `registry.ts`) sends each ref, at any depth of the
    input, as a `BridgeRef` (its index), and its datum once, in the call's
    refs; `answer` makes every index one of these (`_decode_input_refs`)
    before calling the user's function, so `d[0].datum` reads exactly like
    the JS story. A reply hands one back by its index too: in a table, as a
    `BridgeRef` (`_encode_input_refs`), and in the marks a mark function
    draws, as below.

    `to_dict()` emits `{"type": "ref", "__inputRef": i}` — no `datum`, since
    the datum already made the trip once and the JS side resolves the index
    back to the *original* live ref object rather than reconstructing one
    from the (re-serialized) datum. This lets a mark-fn embed the ref
    directly in its returned layout (mirrors JS
    `spread({...}, [d[0], text(...)])`).

    `.name(...)` (issue #556 — a named ref surviving a mark-fn round trip, so
    an enclosing `.layer([...]).relate(...)` can target it by name, e.g.
    `Cut.stories.tsx::ImageCutWithLabels`'s `d.name("slice")`) is overridden
    rather than inherited from `Mark`: JS `GoFishRef.name()` MUTATES the ref
    in place and returns `this` (not a fresh copy — the ref's identity, not
    just its `_name`, is what the rest of the tree shares), so this mirrors
    that instead of `Mark.name()`'s clone-a-new-instance pattern (which would
    also fail here: `type(self)(self.mark_type, ...)` doesn't match
    `_InputRef.__init__`'s `(index, datum)` signature).
    """

    _not_applicable = (
        "A ref a mark function is handed is a node, not a mark, so it cannot "
        "be applied to rows. Place it as a combinator child."
    )

    def __init__(self, index: int, datum: Any):
        super().__init__("ref")
        self.index = index
        self.datum = datum

    def name(self, name_or_token: Union[str, "Token"]) -> "_InputRef":
        self._name = name_or_token
        return self

    def z_order(self, value: Any) -> "Mark":
        raise TypeError(_REF_HAS_NO_Z_ORDER)

    def hidden(self, value: Any = True) -> "Mark":
        raise TypeError(_REF_HAS_NO_HIDDEN)

    def tooltip(self, fields: Any = None) -> "Mark":
        raise TypeError(_REF_HAS_NO_TOOLTIP)

    def to_dict(self, payload: "_Payload") -> dict:
        d: dict = {"type": "ref", "__inputRef": self.index}
        if self._name is not None:
            d["name"] = (
                self._name.to_dict()
                if isinstance(self._name, Token)
                else self._name
            )
        return d


# The generated factory layer (packages/gofish-python/gofish/_generated.py)
# imports `Mark` / `_channel` from this module, so it can only be imported
# here AFTER both are defined (circular import, resolved by Python's partial
# module semantics: `gofish._generated` reads these two names off the
# already-executing `gofish.ast` module object). See
# apps/docs/docs/internals/design/python-wrapper-codegen.md.
from ._generated import (  # noqa: E402
    rect,
    circle,
    ellipse,
    petal,
    text,
    image,
    polygon,
    blank,
    region,
    union,
    intersect,
    subtract,
    exclude,
    atop,
    position,
    arrow,
    attach,
    _spread_opts,
    _stack_opts,
    _scatter_opts,
    _group_opts,
    _table_opts,
    _tile_opts,
    _tile_combinator_opts,
    _spread_combinator_opts,
    _stack_combinator_opts,
    _pack_opts,
    _partition_opts,
    _line_opts,
    _ribbon_opts,
    _enclose_opts,
    _layer_opts,
    _chart_opts,
    _label_opts,
    _align_constraint_opts,
    _distribute_constraint_opts,
    _position_constraint_opts,
    _nest_constraint_opts,
)


def _label_spec(accessor: Union[str, "FieldAccessor"], options: Dict[str, Any]) -> dict:
    """One `.label(accessor, **options)` call's wire entry, shared by
    `Mark.label` and `Operator.label`."""
    for key, value in options.items():
        if isinstance(value, FirstFit):
            raise _no_choice(f".label({key}=...)")
    return {
        "accessor": dict(accessor) if isinstance(accessor, FieldAccessor) else accessor,
        **_label_opts(**options),
    }


# Low-level constraint surface — mirrors JS `Constraint.align` / `Constraint.distribute`
# from packages/gofish-graphics/src/ast/constraints/index.ts. Used only by the
# low-level `layer([marks]).relate(...)` combinator. The Python user authors
# constraints by name; the IR carries the names; the harness/widget rebuilds
# the JS-side ref objects from those names.


class RefSentinel(Mark):
    """Opaque handle for a named node inside a layer, passed to a `.relate()`
    callback.

    `layer([rect(...).name("a")]).relate(lambda a, b: [...])` receives one of
    these per callback parameter, carrying the parameter's name and the scope
    id of the `.relate()` call that bound it. It serializes, as a constraint
    operand and as a child of a drawing clause (`arrow([a, b])`) alike, as
    `{"type": "ref", "selection": "a", "scope": ...}`, the same value as the
    JS `RelateOperand`. JS resolves the name at layout, from the layer that
    call ran on, so an inner layer's node of the same name cannot capture it.
    """

    _not_applicable = (
        "A .relate() operand names a node, not a mark, so it cannot be "
        "applied to rows."
    )

    def __init__(self, ref_name: str, scope: str):
        super().__init__("ref", selection=ref_name, scope=scope)

    @property
    def ref_name(self) -> str:
        """The name this operand stands for."""
        return self.kwargs["selection"]

    @property
    def scope(self) -> str:
        """The id of the `.relate()` call that bound this operand."""
        return self.kwargs["scope"]


def _refs_ir(refs: List[RefSentinel], payload: "_Payload") -> List[dict]:
    """A constraint's operands as its `refs` entries: each serialized as the
    ref mark it is."""
    return [r.to_dict(payload) for r in refs]


def _subtree_names(children: List[Any]) -> List[str]:
    """Every string name (or token tag) inside `children`, at any depth: each
    node's mark positions (`children()`: a combinator's children, a nested
    chart's mark, a chain's tiers), not descending into `@mark` components (a
    component's own name still counts). The JS `visibleNodes` walk, over the
    Python tree."""
    out: List[str] = []
    for child in children:
        n = getattr(child, "_name", None)
        if n is not None:
            out.append(n.tag if isinstance(n, Token) else n)
        if not getattr(child, "_is_scope", False):
            out.extend(_subtree_names(child.children()))
    return out


def _callback_refs(
    callback: Callable[..., Any],
    children: List[Any],
    operand: Callable[[str], "RefSentinel"],
) -> Dict[str, RefSentinel]:
    """The keyword arguments a `.relate()` callback receives: one
    `RefSentinel` per parameter it declares without a default, named after
    the parameter (`operand(name)`, which carries the call's scope id). A
    parameter with a default keeps it and gets no
    `RefSentinel`: that is the loop idiom `lambda a, b, gap=gap: [...]`,
    which binds a loop variable, not a node. A callback with a `**rest`
    catch-all also receives every other name inside the layer
    (`_subtree_names`), the same set the JS `relateEnv` holds, so it can
    look names up dynamically (`rest[key]`). JS resolves every name at
    layout, and a name that matches no node inside the layer is an error
    there."""
    params = list(inspect.signature(callback).parameters.values())
    named = (
        inspect.Parameter.POSITIONAL_OR_KEYWORD,
        inspect.Parameter.KEYWORD_ONLY,
    )
    declared = {p.name for p in params if p.kind in named}
    names = [
        p.name for p in params if p.kind in named and p.default is p.empty
    ]
    if any(p.kind == inspect.Parameter.VAR_KEYWORD for p in params):
        names += [n for n in _subtree_names(children) if n not in declared]
    return {name: operand(name) for name in names}


class AlignConstraint:
    """IR carrier for `Constraint.align(refs, x=..., y=...)`."""

    def __init__(self, refs: List[RefSentinel], options: Dict[str, Any]):
        self.refs = refs
        self.options = options

    def to_dict(self, payload: "_Payload") -> dict:
        return {
            "type": "align",
            "options": self.options,
            "refs": _refs_ir(self.refs, payload),
        }


class DistributeConstraint:
    """IR carrier for `Constraint.distribute(refs, dir=..., spacing=..., ...)`."""

    def __init__(self, refs: List[RefSentinel], options: Dict[str, Any]):
        self.refs = refs
        self.options = options

    def to_dict(self, payload: "_Payload") -> dict:
        return {
            "type": "distribute",
            "options": self.options,
            "refs": _refs_ir(self.refs, payload),
        }


class PositionConstraint:
    """IR carrier for `Constraint.position(refs, x=..., y=..., anchor=...)`.

    Unlike align/distribute (relative to siblings), `position` places the ref at
    an x/y coordinate — a literal pixel or a `datum(...)`. A datum is mapped to a
    pixel by the layer's position scale, which the layer derives from the datum
    coordinates of these constraints (its POSITION underlying space).
    """

    def __init__(self, refs: List[RefSentinel], options: Dict[str, Any]):
        self.refs = refs
        self.options = options

    def to_dict(self, payload: "_Payload") -> dict:
        return {
            "type": "position",
            "options": self.options,
            "refs": _refs_ir(self.refs, payload),
        }


class NestConstraint:
    """IR carrier for `Constraint.nest([outer, inner], x=..., y=...)`.

    A size-setting constraint: `outer = inner + 2*padding` holds per constrained
    axis (`outer = refs[0]`, `inner = refs[1]`), and `inner` is centered in
    `outer`. Which side is *derived* is resolved engine-side from which side
    carries the size — inside-out (`outer = inner + 2p`) when the inner is sized,
    outside-in / CSS padding (`inner = outer - 2p`) when the outer is sized — so
    the IR carries only the padding (`x` / `y`, in pixels).
    """

    def __init__(self, refs: List[RefSentinel], options: Dict[str, Any]):
        self.refs = refs
        self.options = options

    def to_dict(self, payload: "_Payload") -> dict:
        return {
            "type": "nest",
            "options": self.options,
            "refs": _refs_ir(self.refs, payload),
        }


class ZOrderConstraint:
    """IR carrier for `Constraint.zAbove(a, b)` / `Constraint.zBelow(a, b)`.

    Z-order constraints declare a partial-order relation between two named
    children of a layer. They do not affect position; the JS engine
    topologically sorts the layer's children to resolve the total paint
    order at render time.
    """

    def __init__(self, ctype: str, refs: List[RefSentinel]):
        # `ctype` is "zAbove" or "zBelow"; preserved as-is on the wire so the
        # JS widget dispatches to the matching `Constraint.zAbove/zBelow`.
        self.ctype = ctype
        self.refs = refs

    def to_dict(self, payload: "_Payload") -> dict:
        return {
            "type": self.ctype,
            "refs": _refs_ir(self.refs, payload),
        }


class Constraint:
    """Namespace for low-level constraint factories.

    Mirrors JS `Constraint.align` / `Constraint.distribute` /
    `Constraint.zAbove` / `Constraint.zBelow`. Method names are
    snake-cased Python-side (`z_above`, `z_below`); the wire-format
    discriminator (`"zAbove"` / `"zBelow"`) preserves the JS spelling.
    """

    @staticmethod
    def align(
        refs: List[RefSentinel],
        *,
        x: Optional[Union[str, List[str]]] = None,
        y: Optional[Union[str, List[str]]] = None,
    ) -> AlignConstraint:
        """Align the given refs on one or both axes.

        Args:
            refs: List of RefSentinels (typically the kwargs given to the
                relate callback).
            x: Optional `"start" | "middle" | "end" | "baseline"` — alignment
                on the x-axis. Also accepts the interval-statistic values
                `"span"` (the target adopts the source's position AND size)
                and `"size"` (the target adopts only the source's length,
                without moving) — see the docs page for the unbound-target
                scope these require. Pass a list of the same length as
                `refs` to assign one point anchor per child positionally
                (e.g. `["middle", "start"]` aligns the first child's center
                to the second child's start) — `"span"`/`"size"` cannot
                appear inside a list.
            y: Optional alignment on the y-axis. Same shape as `x`.

        At least one of `x` or `y` must be provided.
        """
        return AlignConstraint(refs, _align_constraint_opts(x=x, y=y))

    @staticmethod
    def distribute(
        refs: List[RefSentinel],
        *,
        dir: str,
        spacing: Optional[Union[float, "LengthValue", Dict[str, Any]]] = None,
        order: Optional[str] = None,
        glue: Optional[bool] = None,
    ) -> DistributeConstraint:
        """Distribute the given refs along an axis.

        Args:
            refs: List of RefSentinels.
            dir: "x" or "y" — required.
            spacing: How far apart successive refs are, a `Spacing` strategy:
                `Spacing.box(gap)`, a gap between facing edges, or
                `Spacing.pitch(distance, at=...)`, a fixed distance between
                the same point on each ref (`at[i+1] = at[i] + distance`).
                A bare amount (pixels, `percent(n)`, `fr(k)`) is
                `Spacing.box(amount)`. Default 8.
            order: "forward" (default) or "reverse" — distribute in reverse order.
            glue: Stack semantics — glue the refs together (their sizes sum
                into a position at the layer) instead of slicing a budget.
                Forces `spacing` to 0. Mirrors spread's `glue`.
        """
        return DistributeConstraint(
            refs,
            _distribute_constraint_opts(
                dir=dir, spacing=spacing, order=order, glue=glue
            ),
        )

    @staticmethod
    def position(
        refs: List[RefSentinel],
        *,
        x: Optional[Any] = None,
        y: Optional[Any] = None,
        anchor: Optional[str] = None,
    ) -> PositionConstraint:
        """Place the given refs at an x and/or y coordinate.

        Mirrors positioning a shape (or the `position` operator): each of `x` /
        `y` is either a **literal** pixel coordinate or a **datum** (`datum(n)`)
        — a literal is placed as-is; a datum is mapped through the layer's
        position scale (which the layer infers from the datum coordinates of its
        `position` constraints). At least one of `x` / `y` is required.

        Args:
            refs: List of RefSentinels (typically one).
            x: Literal pixel or `datum(...)` coordinate on the x axis.
            y: Literal pixel or `datum(...)` coordinate on the y axis.
            anchor: "start" | "middle" | "end" — which anchor of the ref lands
                on the coordinate. Defaults to "middle" (the ref's center).
        """
        return PositionConstraint(
            refs, _position_constraint_opts(x=x, y=y, anchor=anchor)
        )

    @staticmethod
    def nest(
        refs: List[RefSentinel],
        *,
        x: Optional[float] = None,
        y: Optional[float] = None,
    ) -> NestConstraint:
        """Nest `inner` inside `outer` with per-axis padding.

        `refs` is exactly `[outer, inner]`. On each constrained axis the relation
        `outer = inner + 2*padding` holds and `inner` is centered in `outer`.
        Which side is *derived* is resolved engine-side from which side carries
        the size: inside-out (`outer = inner + 2p`, a box that shrink-wraps its
        content) when the inner is sized, outside-in (`inner = outer - 2p`, CSS
        padding) when the outer carries the size. An unspecified axis is left
        unconstrained.

        Args:
            refs: Exactly `[outer, inner]` — outer nests inner.
            x: Per-axis padding in pixels on the x axis (omit to leave x
                unconstrained).
            y: Per-axis padding in pixels on the y axis.

        At least one of `x` / `y` must be provided, and `refs` must have exactly
        two entries.
        """
        if len(refs) != 2:
            raise ValueError(
                "Constraint.nest requires exactly 2 refs [outer, inner], "
                f"got {len(refs)}"
            )
        return NestConstraint(refs, _nest_constraint_opts(x=x, y=y))

    @staticmethod
    def z_above(a: RefSentinel, b: RefSentinel) -> ZOrderConstraint:
        """`a` paints in front of `b` (on top in z).

        Declares a partial-order relation for paint order only — does not
        affect position. `z_below(a, b)` is equivalent to `z_above(b, a)`;
        both spellings are provided so the spec reads naturally either way.
        """
        return ZOrderConstraint("zAbove", [a, b])

    @staticmethod
    def z_below(a: RefSentinel, b: RefSentinel) -> ZOrderConstraint:
        """`a` paints behind `b` (under in z). See `Constraint.z_above`."""
        return ZOrderConstraint("zBelow", [a, b])


def _relate_clauses(result: Any) -> List[Any]:
    """Flatten a `.relate()` callback's result into its clauses, dropping
    `None` / `False` entries (so `cond and clause` works), as the JS side
    does. A clause is a constraint (`Constraint.align(...)`, ...) or a mark
    that draws (`arrow([a, b])`, `enclose([a, b])`, ...)."""
    if not isinstance(result, (list, tuple)):
        raise TypeError(
            ".relate(): the callback must return a list of clauses, got "
            f"{type(result).__name__}"
        )
    out: List[Any] = []

    def visit(c: Any) -> None:
        if isinstance(c, (list, tuple)):
            for x in c:
                visit(x)
        elif c is None or c is False:
            return
        elif isinstance(c, RefSentinel):
            raise TypeError(
                f'.relate(): a clause is a bare reference ("{c.ref_name}"). '
                "A reference draws nothing and places nothing on its own; use "
                "it as an operand of a constraint or as a child of a drawing "
                "clause, e.g. arrow([a, b])."
            )
        else:
            out.append(c)

    visit(result)
    return out


class RelatableMark(Mark):
    """A combinator-form Mark returned by `layer(...)`.

    Adds a `.relate(callback)` method that the spread combinator lacks.
    The callback receives one `RefSentinel` per named child as a kwarg and
    returns a list of clauses: constraints (`Constraint.align(...)` /
    `.distribute(...)`) and marks that draw (`arrow([a, b])`).
    """

    def __init__(
        self,
        mark_type: str,
        _children: Optional[List["Mark"]] = None,
        **kwargs,
    ):
        super().__init__(mark_type, _children=_children, **kwargs)
        # The `.relate()` call: its scope id and its clauses.
        self._relate: Optional[Tuple[str, List[Any]]] = None

    def _copy_meta(self, target: "Mark") -> "Mark":
        super()._copy_meta(target)
        if isinstance(target, RelatableMark):
            target._relate = self._relate
        return target

    def relate(self, callback: Callable[..., List[Any]]) -> "RelatableMark":
        """Relate named nodes inside this layer.

        The callback receives one `RefSentinel` per parameter it declares
        without a default, named after the parameter (a parameter with a
        default, such as `gap=gap` in a loop, keeps its default; a `**rest`
        catch-all also receives every other name inside the layer), and must
        return a list of clauses. A clause is a constraint, which places its
        operands, or a mark that draws over them:

            layer([rect(...).name("a"), rect(...).name("b")]).relate(
                lambda a, b: [
                    Constraint.distribute([a, b], dir="x", spacing=60),
                    arrow([a, b], stroke="#1a5683"),
                ]
            )

        A drawing clause is laid out after the constraints that place the
        nodes it reads, so the arrow above runs between the final positions.

        Names are bound on the JS side, when the layer's `.relate()` runs,
        by the same lookup `ref("name")` uses: from this layer, the closest
        nodes with the name, never crossing a `@mark` boundary. So a
        parameter can name a node nested anywhere inside the layer, and a
        direct child beats a deeper node with the same name. A name that
        matches no node inside the layer, or two nodes at the same smallest
        distance where one is needed, is an error at render time. Mirrors
        `GoFishNode.relate` and the JS `relateEnv` in
        `packages/gofish-graphics/src/ast/constraints/index.ts`.

        Each call is a binding form with a fresh scope id, which every
        operand it hands out carries, and the operand is the node the name
        meant when that call ran. So an operand used inside a nested
        layer's `.relate()` (an arrow from a callout to the outer curve)
        still names this layer's node, even when the nested layer has a node
        with the same name.
        """
        if self._children is None:
            raise ValueError(
                ".relate() requires combinator children — use "
                "`layer([...]).relate(...)`"
            )
        return self._relate_env(
            lambda operand: callback(
                **_callback_refs(callback, self._children, operand)
            )
        )

    def _relate_env(
        self, build: Callable[[Callable[[str], RefSentinel]], List[Any]]
    ) -> "RelatableMark":
        """`.relate()` with the environment as a function: `build` receives
        `operand(name)`, which returns this call's operand for `name`, and
        returns the clauses. For a library helper that relates names it gave
        its own children (gotree's combiners), so it need not ask for every
        name in the subtree with `**rest`."""
        scope = f"relate-{uuid.uuid4()}"
        clauses = _relate_clauses(build(lambda name: RefSentinel(name, scope)))
        new_mark = type(self)(
            self.mark_type, _children=self._children, **self.kwargs
        )
        self._copy_meta(new_mark)
        new_mark._relate = (scope, clauses)
        return new_mark


# Sentinel chart-data for an empty `chart()` scope: its rows are the enclosing
# scope's. It crosses as `{"type": "previous-tier"}` (see
# `ChartBuilder.to_dict`), and JS binds it: in a `.layer(...)` chain to the
# previous tier's marks, in a mark position to the rows of the partition the
# chart sits in.
_PREVIOUS_LAYER_MARKS = object()


class ChartBuilder(_Root):
    """Builder class for creating GoFish charts."""

    def __init__(
        self,
        data: Any,
        options: Optional[dict] = None,
        operators: Optional[List[Operator]] = None,
        z_order: Optional[float] = None,
        hidden: Optional[bool] = None,
    ):
        """
        Initialize a ChartBuilder.

        Args:
            data: Input data, or a `_RefProxy` (`ref(name)` /
                `select_all(name)`) for cross-chart references
            options: Chart options (w, h, coord, scales, etc.)
            operators: List of operators to apply
        """
        self.data = data
        self.options = options or {}
        self.operators: List[Operator] = operators or []
        self._mark: Optional[Mark] = None
        self._z_order = z_order
        self._hidden = hidden
        self._name: Optional[Union[str, "Token"]] = None

    def _with(self, **changes: Any) -> "ChartBuilder":
        """A copy of this builder with `changes` set (attribute names, such
        as ``_mark``). Every builder method returns one, so a builder is
        never changed in place."""
        new_builder = copy.copy(self)
        for field, value in changes.items():
            setattr(new_builder, field, value)
        return new_builder

    def flow(self, *ops: Union[Operator, Composed]) -> "ChartBuilder":
        """
        Add operators to the flow pipeline.

        Args:
            *ops: One or more operators (spread, stack, derive, etc.) or
                ``compose(...)`` fragments, which expand into their operators

        Returns:
            New ChartBuilder with operators added
        """
        return self._with(
            operators=[
                *self.operators,
                *(o for op in ops for o in _expand_composed(op)),
            ],
            _mark=None,
            _name=None,
        )

    def mark(self, mark) -> "ChartBuilder":
        """
        Set the mark for the chart.

        Args:
            mark: A mark, a chart or a layer: a `Mark` (rect/circle/line/...,
                or a ``layer([...])`` of marks and charts), a nested
                `ChartBuilder`, or a ``chart(...).layer(...)`` chain (a
                `LayerBuilder`). An empty-scope chart (``chart()`` /
                ``chart(coord=...)``), or a chain whose first tier is one,
                binds the rows of the partition it sits in, wherever it sits.
                A callable `(data) -> mark | chart` receives the per-group
                data slice and returns what to draw for it, calling back into
                Python.

        Returns:
            New ChartBuilder with mark set
        """
        return self._with(_mark=_as_mark(mark), _name=None)

    def layer(self, child: Any) -> "LayerBuilder":
        """Stack another tier over this one. A tier is a mark position: it
        holds a ``chart(...)`` pipeline, a chain, a mark, or a mark function
        ``(data) -> mark | chart``, which gets the previous tier's marks.
        ``child`` is often its own ``chart(...)``
        pipeline; an empty ``chart()`` scope (no data) inherits *this* tier's
        marks (so ``.layer(chart().flow(group(by=...)).mark(ribbon()))`` connects
        what you just drew), while ``chart(table)`` drives the tier from another
        dataset (resolve back into the chart with
        ``resolve(..., from_=select_all(...))``). Returns a ``LayerBuilder`` so
        tiers keep chaining: ``.layer(a).layer(b)``. Mirrors the JS ``.layer()``.

        The auto-naming/``selectAll`` wiring for an empty-scope ``child`` is
        NOT resolved here — each tier is emitted as authored (see
        ``_PREVIOUS_LAYER_MARKS``) and JS's real ``LayerBuilder`` derives it,
        the same as a native ``chart(...).layer(...)`` chain.
        """
        return LayerBuilder([self, child])

    def anchor(
        self,
        *,
        at: str,
        size: Optional[Any] = None,
        alignment: Optional[str] = None,
    ) -> "AnchorSink":
        """End this flow in anchors, for a mark's ``.anchors(...)``:
        ``flow(...).anchor(at=..., size=..., alignment=...)`` is
        ``chart(axes=False).flow(...).mark(blank(h=size))`` (``w`` on a y
        edge), with the edge of the mark the anchors are laid out along (``at``) and where they
        sit in its length (``alignment``), as ``attach`` takes them. The
        chart draws no axes. It is not a chart on its own. Mirrors JS
        ``.anchor({ at, size, alignment })``.
        """
        return AnchorSink(
            flow=self._with(options={**self.options, "axes": False}),
            at=at,
            size=size,
            alignment=alignment,
        )

    def _uses_previous_marks(self) -> bool:
        """True for an empty ``chart()`` scope (data defers to the prev tier)."""
        return self.data is _PREVIOUS_LAYER_MARKS

    def name(self, name_or_token: Union[str, "Token"]) -> "ChartBuilder":
        """Tag this chart with a name so a `layer([...]).relate(...)` callback
        can reference it (mirrors JS `chart.resolve().name(...)`).

        Args:
            name_or_token: A flat string name, or a `Token` from `create_name(...)`.

        Returns:
            New ChartBuilder carrying the name.
        """
        return self._with(_name=name_or_token)

    def z_order(self, value: float) -> "ChartBuilder":
        """Set z-order for this chart when rendered inside a Layer. Mirrors
        JS ``chart(...).zOrder(n)``."""
        return self._with(_z_order=value)

    def hidden(self, value: bool = True) -> "ChartBuilder":
        """Lay the whole chart out, axes and legend included, and paint none
        of it. Its marks can still be read by name. Mirrors JS
        ``chart(...).hidden()``."""
        return self._with(_hidden=value)

    def facet(self, *, by: str, **kwargs: Any) -> "ChartBuilder":
        """
        Convenience method: spread data by `by` (shortcut for .flow(spread(by=..., ...))).

        Args:
            by: Field name to facet by
            **kwargs: Options passed to spread() (must include dir)

        Returns:
            New ChartBuilder with spread operator added
        """
        return self.flow(spread(by=by, **kwargs))

    def stack(self, *, by: str, **kwargs: Any) -> "ChartBuilder":
        """
        Convenience method: stack data by `by` (shortcut for .flow(stack(by=..., ...))).

        Args:
            by: Field name to stack by
            **kwargs: Options passed to stack() (must include dir)

        Returns:
            New ChartBuilder with stack operator added
        """
        return self.flow(stack(by=by, **kwargs))

    def children(self) -> List[Any]:
        """The mark position this chart holds: its mark, once it has one."""
        return [] if self._mark is None else [self._mark]

    def to_dict(self, payload: "_Payload") -> dict:
        """The chart's ``ChartIR``, wherever it sits: the root, a mark
        position (``.mark(chart(...))``, a ``layer([...])`` child), a tier of
        a ``.layer(...)`` chain. Its data is one of three: an empty
        ``chart()`` scope crosses as ``previous-tier`` data, which JS binds to
        the rows of the enclosing scope; a ``ref`` / ``select_all`` as a
        selection; and rows of its own as a table, ``{"type": "table", "id"}``,
        whose rows ``payload`` collects to ship beside the IR, as it does the
        callbacks the chart names."""
        if self._mark is None:
            raise ValueError("Chart must have a mark before converting to IR")

        # Serialize data: a `_RefProxy` used as chart data (`ref(name)` or
        # `select_all(name)`) becomes a select spec; an empty `chart()` scope
        # becomes `{"type": "previous-tier"}` (inside a `.layer(...)` chain,
        # JS's `LayerBuilder.wireTiers()` derives the auto-name/selectAll
        # wiring from this marker — see `_PREVIOUS_LAYER_MARKS`); anything
        # else is rows, a table. The select wire shape is `SelectRefIR`
        # (`_select_ref`).
        if self._uses_previous_marks():
            data_ir: Any = {"type": "previous-tier"}
        elif isinstance(self.data, _RefProxy):
            data_ir = _select_ref(self.data)
        elif isinstance(self.data, DomainSource):
            data_ir = self.data.to_dict()
        elif isinstance(self.data, list) and any(map(_is_select_all, self.data)):
            # A list of `select_all(...)`s: their nodes, one after another.
            if not all(map(_is_select_all, self.data)):
                raise TypeError(
                    "chart data that lists a select_all(...) lists only those"
                )
            data_ir = [_select_ref(item) for item in self.data]
        else:
            data_ir = payload.table(self.data)

        mark_ir = self._mark.to_dict(payload)

        # Build the IR conditionally: omit optional fields that are unset
        # so the canonical schema's `zOrder: number` (no null) matches
        # what we emit, and consumers don't see spurious `null`s.
        result: dict = {
            "type": "chart",
            "data": data_ir,
            "operators": [op.to_dict(payload) for op in self.operators],
            "mark": mark_ir,
            # A palette may hold a `Pattern.repeat`, whose unit is a mark.
            "options": _marks_in_options(self.options, payload),
        }
        if self._z_order is not None:
            result["zOrder"] = self._z_order
        if self._hidden is not None:
            result["hidden"] = self._hidden
        # `.name(...)` lets a `layer([...]).relate(...)` callback refer to
        # this chart; JS names the resolved tier with it.
        if self._name is not None:
            result["name"] = (
                self._name.to_dict()
                if isinstance(self._name, Token)
                else self._name
            )
        return result

    def render(
        self,
        w: int = 800,
        h: int = 600,
        axes: Optional[Any] = None,
        legend: Optional[Any] = None,
        debug: bool = False,
        strict: bool = False,
    ):
        """
        Render the chart as an anywidget for Jupyter notebooks.

        The options are the JS ``.render(container, options)`` options.

        Args:
            w: Width of the whole graphic in pixels, axes and legend included
            h: Height of the whole graphic in pixels, axes and legend included
            axes: Draw axes (the JS render option ``axes``). Leave unset to
                use the chart's own ``axes`` option.
            legend: The legend block (the JS render option ``legend``):
                ``True``, ``False``, or a dict such as
                ``{"side": "top", "title": "Catch"}``.
                Leave unset for the default; a ``chart()`` ``legend`` option
                wins over this one.
            debug: Whether to enable debug mode
            strict: Whether a note the checks find (``widget.diagnostics``),
                such as a sum of a number whose merge is not declared, is
                an error instead (the JS render option ``strict``)

        Returns:
            GoFishChartWidget instance that will display in Jupyter

        Note:
            ``axes`` can be given to ``chart(data, ...)`` or here, as in
            JS. See ``chart`` for the full ``axes`` shape.

        Example:
            >>> data = [{"x": 1, "y": 2}]
            >>> chart(data, axes=True).mark(rect(h="y")).render()
            >>> chart(data).mark(rect(h="y")).render(w=500, h=300)
        """
        if self._mark is None:
            raise ValueError("Chart must have a mark before rendering")
        return _render_widget(
            self, w=w, h=h, axes=axes, legend=legend, debug=debug, strict=strict
        )

    def save(
        self,
        path,
        w: int = 800,
        h: int = 600,
        axes: Optional[Any] = None,
        legend: Optional[Any] = None,
        debug: bool = False,
        strict: bool = False,
    ):
        """Save the rendered chart to ``path`` (format inferred from the
        extension — ``.svg`` today; PNG/HTML tracked in #578).

        The SVG is produced by the notebook front-end, so this returns a widget
        that writes the file *once it renders*. Make it the last expression in a
        cell (or otherwise display it) so the render — and the write — happen.
        Truly synchronous, headless export is tracked in #577.

        Example:
            >>> chart(data).mark(rect(h="y")).save("chart.svg")
        """
        widget = self.render(
            w=w, h=h, axes=axes, legend=legend, debug=debug, strict=strict
        )
        widget.save(path)
        return widget

    def _repr_mimebundle_(self, include=None, exclude=None):
        """Auto-display in notebooks.

        When a ChartBuilder is the last expression in a Jupyter / marimo
        cell, the runtime calls this and inlines the widget's mimebundle.
        Use ``.render(w=..., h=...)`` for explicit sizing.
        """
        if self._mark is None:
            raise ValueError("Chart must have a mark before display")
        return self.render()._repr_mimebundle_(include=include, exclude=exclude)


# Operator factory functions


def spread(
    children: Optional[List["Mark"]] = None,
    *,
    by: Optional[Union[str, "FieldAccessor"]] = None,
    **options: Any,
) -> Union[Operator, "Mark"]:
    """
    Spread — polymorphic.

    Operator form (no positional arg): partitions data by `by` (or iterates
    per-item when omitted) and lays children out along an axis. Used inside
    `.flow(...)`.

        spread(by="category", dir="x", spacing=24)

    Combinator form (positional list of marks): returns a low-level Mark
    that lays the given child marks out along an axis. Used inside `.mark()`
    when you want explicit nested marks instead of repeating a single mark
    across data.

        spread([rect(h="A"), rect(h="B")], dir="x", spacing=0)

    Args:
        children: When provided, switches to combinator form. List of child
            Marks to lay out side-by-side.
        by: Field name to partition by (operator form only), or a
            ``field(...)`` accessor carrying domain ops
            (``field("site").sort("yield")``). Omit for per-item spread.
        **options: The generated ``_spread_opts`` core's options (the
            combinator form's: ``_spread_combinator_opts``); see the docs
            options table. ``dir`` is required. ``size=field("count").normalize()``
            makes the stack axis a space-filling spine (the mosaic/marimekko
            conditional axis).

    Returns:
        Operator (no children) or Mark (with children).
    """
    if "dir" not in options:
        raise ValueError(
            "spread() requires 'dir' option ('x', 'y', or an axis name the "
            "enclosing coordinate space declares)"
        )
    if children is not None:
        if by is not None:
            raise ValueError(
                "spread() combinator form (with children) does not accept "
                "`by` — the layout is over the explicit child list, not data."
            )
        return Mark(
            "spread",
            _children=list(children),
            **_spread_combinator_opts(**options),
        )
    if by is not None:
        options["by"] = by
    return Operator("spread", **_spread_opts(**options))


def layer(
    children: List[Any],
    **options: Any,
) -> "RelatableMark":
    """Layer marks or charts: the ``layer`` combinator mark over its children.

    A child is anything a mark position holds: a mark, a nested
    ``chart(...)``, a ``.layer(...)`` chain, or another ``layer([...])``. The
    layer renders directly (``.render(...)``) or sits in a mark position, and
    ``.relate(...)`` adds clauses that relate the names inside it::

        layer([
            rect(w=80, h=40).name("a"),
            rect(w=120, h=60).name("b"),
        ]).relate(lambda a, b: [Constraint.align([a, b], x="end")])

    The options are the JS ``layer(options, children)`` options (box dims,
    ``alignment``, ``coord``, ``axes``, ``transform``, ``box``, ``key``), as keyword
    arguments: ``layer([chart1, chart2], coord=Coord.clock())``. Render
    options such as ``legend`` go to ``.render(...)``, as in JS.

    Mirrors the JS ``layer([...])`` combinator, which is likewise universal
    over charts and marks.
    """
    return RelatableMark(
        "layer", _children=list(children), **_layer_opts(**options)
    )


# Attribute names reserved on `_RefProxy` so they pass through normal
# Python lookup (Mark fields + methods) rather than being treated as
# selection-path segments. Hits `__getattr__` ONLY when normal lookup
# fails, so this is mostly defensive — but explicit guards make the
# failure mode loud if a child happens to be named e.g. "kwargs".
_REF_PROXY_RESERVED = frozenset({
    "mark_type", "kwargs", "_name", "_labels", "_children", "_is_scope",
    "name", "label", "to_dict", "to_ir", "render", "_copy_meta",
    "_repr_mimebundle_", "relate", "multiplicity",
})


class _RefProxy(Mark):
    """Chainable reference. Property access (`.foo`, `[2]`) extends the
    selection path; `.path(*segs)` is the variadic-segments escape hatch.

    Mirrors JS `RefProxy` (`packages/gofish-graphics/src/ast/shapes/ref.tsx:60`):
    `ref(token).variables[i].value` accumulates a selection array that
    the harness/widget reconstructs by calling JS `ref([token, "variables", i, "value"])`.
    """

    _not_applicable = (
        "ref(...) names a node, not a mark, as in JS, so it cannot be applied "
        "to rows."
    )

    def __init__(self, selection: list, multiplicity: Optional[str] = None):
        super().__init__("ref", selection=list(selection))
        # None means singular (`ref(name)`); "all" means the plural
        # `select_all(name)` — one ref per matching node. Only meaningful when
        # the proxy is used as chart data; a ref in a mark position is one
        # node.
        self.multiplicity = multiplicity

    def _sel(self) -> list:
        return self.kwargs["selection"]

    def __getattr__(self, name: str):
        # `__getattr__` only fires when normal lookup fails — Mark's own
        # fields/methods take precedence. Guard against private dunders
        # and the explicit reserved set so we don't shadow internals.
        if name.startswith("_") or name in _REF_PROXY_RESERVED:
            raise AttributeError(name)
        if name == "path":
            return self._extend
        return self._extend(name)

    def __getitem__(self, idx):
        return self._extend(idx)

    def _extend(self, *segs: Any) -> "_RefProxy":
        return _RefProxy(self._sel() + list(segs), multiplicity=self.multiplicity)

    def translate(self, x: Optional[float] = None, y: Optional[float] = None) -> "_RefProxy":
        translated = _RefProxy(self._sel(), multiplicity=self.multiplicity)
        self._copy_meta(translated)
        translated._translate = {k: v for k, v in {"x": x, "y": y}.items() if v is not None}
        return translated

    def name(self, name_or_token: Union[str, "Token"]) -> "_RefProxy":
        # Override Mark.name(): the base implementation reconstructs via
        # `type(self)(mark_type, _children=..., **kwargs)`, which assumes
        # the standard Mark constructor shape — `_RefProxy.__init__` takes
        # `(selection, multiplicity=None)` instead, so that reconstruction
        # raises. Mirrors the `translate()` override immediately above and
        # JS `RefProxy`'s inherited `Node.name()` (`_node.ts`), which just
        # sets `_name` and returns `this`. Lets `ref(token).name("a")`
        # re-expose a node from outside a layer as a named constraint
        # operand of that layer (e.g. the tick/label helpers in
        # `tests/python-stories/bluefish/test_dfscq_file_system.py`).
        named = _RefProxy(self._sel(), multiplicity=self.multiplicity)
        self._copy_meta(named)
        named._name = name_or_token
        return named

    def z_order(self, value: Any) -> "Mark":
        raise TypeError(_REF_HAS_NO_Z_ORDER)

    def hidden(self, value: Any = True) -> "Mark":
        raise TypeError(_REF_HAS_NO_HIDDEN)

    def tooltip(self, fields: Any = None) -> "Mark":
        raise TypeError(_REF_HAS_NO_TOOLTIP)

    def to_dict(self, payload: "_Payload") -> dict:
        # `select_all(...)` is a plural chart-data selector, so it has no
        # meaning in a mark position. As chart data it is written by
        # `ChartBuilder.to_dict`, not here.
        if self.multiplicity == "all":
            raise ValueError(
                "select_all(...) cannot be used inline in a layout; pass it "
                'as chart data: chart(select_all("name"))'
            )
        # Serialize each selection segment: tokens become sentinel dicts;
        # primitives pass through unchanged.
        serialized = [
            seg.to_dict() if isinstance(seg, Token) else seg
            for seg in self._sel()
        ]
        # Single-string selection stays in the "scalar" shape the JS
        # `ref(stringName)` path expects — preserves byte-parity for
        # existing flat-name callsites (e.g. the Planets stories).
        if len(serialized) == 1 and isinstance(serialized[0], str):
            d = {"type": "ref", "selection": serialized[0]}
        else:
            d = {"type": "ref", "selection": serialized}
        # A named ref stand-in (`ref(token).name("a")`) must carry its
        # name on the wire so the reconstructed GoFishRef answers to it as
        # a constraint operand of the enclosing layer (RefMarkIR
        # declares `name`; same emission shape as Mark.to_dict above).
        if self._name is not None:
            d["name"] = (
                self._name.to_dict()
                if isinstance(self._name, Token)
                else self._name
            )
        if self._translate:
            d["translate"] = self._translate
        return d


def ref(target: Union[str, Token]) -> _RefProxy:
    """
    Reference a previously-named node by selection.

    - `ref("name")` — flat string selection.
    - `ref(token)` — Token returned by `create_name(...)`. Subsequent
      `.attr` / `[i]` / `.path(...)` calls extend the selection.

    Two roles, both spelled `ref(...)`:

    - **Inline in a layout**: as a child of a combinator
      (spread/layer/arrow) to insert an already-named-and-resolved node.
    - **As chart data**: `chart(ref("bars"))` borrows the single node named
      "bars" from a sibling chart (requires exactly one match). The plural
      counterpart is `select_all("bars")`.

    Mirrors JS `ref(...)` (`packages/gofish-graphics/src/ast/shapes/ref.tsx:86`).
    """
    return _RefProxy([target])


# `arrow` and the region-compositing operators (union/intersect/subtract/
# exclude/atop) are generated (packages/gofish-python/gofish/_generated.py)
# — pure kwargs-collection, imported above. Each one's wire `type` is its
# name (FACTORIES in packages/gofish-graphics/src/serialize/registry.ts).


def stack(
    children: Optional[List["Mark"]] = None,
    *,
    by: Optional[Union[str, "FieldAccessor"]] = None,
    **options: Any,
) -> Union[Operator, "Mark"]:
    """
    Stack — polymorphic. Adds the children's data amounts along an axis:
    each part starts where the one before it ends. Every part needs a data
    size along ``dir``; parts that only touch are
    ``spread(..., spacing=0)``.

    Operator form (no positional arg): partitions data by `by` (or iterates
    per-item when omitted) and stacks children along an axis. Used inside
    `.flow(...)`.

        stack(by="category", dir="y")

    Combinator form (positional list of marks): returns a low-level Mark
    that stacks the given child marks along an axis. Used inside `.mark()`
    when you want explicit nested marks instead of repeating a single mark
    across data. Mirrors the JS `stackX`/`stackY` operators.

        stack([rect(h="A"), rect(h="B")], dir="y")

    Args:
        children: When provided, switches to combinator form. List of child
            Marks to stack.
        by: Field name to partition by (operator form only), or a
            ``field(...)`` accessor carrying domain ops
            (``field("site").sort("yield")``). Omit for per-item stack.
        **options: The generated ``_stack_opts`` core's options (the
            combinator form's: ``_stack_combinator_opts``); see the docs
            options table. ``dir`` is required. ``size=field("count").normalize()``
            makes the stack axis a space-filling spine (the mosaic/marimekko
            conditional axis).

    Returns:
        Operator (no children) or Mark (with children).
    """
    if "dir" not in options:
        raise ValueError(
            "stack() requires 'dir' option ('x', 'y', or an axis name the "
            "enclosing coordinate space declares)"
        )
    if children is not None:
        if by is not None:
            raise ValueError(
                "stack() combinator form (with children) does not accept "
                "`by` — the layout is over the explicit child list, not data."
            )
        return Mark(
            "stack",
            _children=list(children),
            **_stack_combinator_opts(**options),
        )
    if by is not None:
        options["by"] = by
    return Operator("stack", **_stack_opts(**options))


def derive(fn: Callable) -> DeriveOperator:
    """
    Derive operator - apply a Python function to transform data.

    Args:
        fn: Function that takes the list of rows and returns the new list of
            rows (a list of dicts, ``None``, or a dataframe). It returns a
            list even for one row: ``lambda d: [d[0]]``, not ``d[0]``. A
            result column keeps the type it had in the input while its
            values still fit it, a datetime column is a time, and any other
            column has no type. To type the result's columns, return
            ``typed(rows, values={...})``: its entries override those and
            convert the column's values, as a chart's are.

    Returns:
        DeriveOperator object
    """
    return DeriveOperator(fn)


def group(
    *, by: Optional[Union[str, "FieldAccessor"]] = None, **options: Any
) -> Operator:
    """
    Group operator — partition data by `by` and draw the groups in one
    layer, which overlays them.

    Args:
        by: Field name to group by, or a ``field(...)`` accessor carrying
            domain ops (``field("site").sort("yield")``). Omitted, each row
            is its own group.
        **options: ``alignment``, the groups' anchor on each axis
            (``alignment={"x": "middle", "y": "start"}``), and the layer's
            box, as spread's: ``x``, ``y``, ``w``, ``h`` (``w`` and ``h`` may
            be a field name, sizing it from data).

    Returns:
        Operator object
    """
    return Operator("group", **_group_opts(by=by, **options))


def partition(
    *,
    by: Union[
        str,
        "FieldAccessor",
        Dict[str, Union[str, "FieldAccessor"]],
        "StructAccessor",
        DistAccessor,
    ],
    dir: Optional[str] = None,
    **options: Any,
) -> Union[Operator, Composed]:
    """
    Partition operator: divide the space into the cells of a binned key, one
    group per cell, and give each group its cell. Each cell sits at its true
    place on one continuous scale, so a cell's width follows its width in data
    (a 29-day February is narrower than a 31-day March), and an empty cell
    keeps its place. A mark with no size of its own fills its cell, and a mark
    with a size of its own is centered in it.

        chart(typed(daily, values={"date": Unit.time()})).flow(
            partition(by=field("date").bin(Calendar.month), dir="x")
        ).mark(rect(h=field("value").sum()))

    With one binned key per axis it divides both axes into rectangles. This is
    the partition on x, then the partition on y, and it returns those two
    partitions as one flow fragment (``compose``):

        chart(movies).flow(
            partition(by={
                "x": field("IMDB Rating").bin(Binning.step(0.5)),
                "y": field("Rotten Tomatoes Rating").bin(Binning.step(5)),
            })
        ).mark(region(fill=field("IMDB Rating").count()))

    With two fields binned together, ``struct(x=..., y=...).bin(...)``, it
    divides the plane into the polygon cells of a ``Binning`` call, hexagons or
    Voronoi cells:

        chart(airports).flow(
            partition(by=struct(x="longitude", y="latitude").bin(Binning.hex(radius=1)))
        ).mark(region(fill=field("longitude").count()))

    Args:
        by: A key that has a region: a binned field, ``field(x).bin(...)``,
            the name of a column typed ``Cell(...)`` (already binned), a dict
            of one per axis, ``{"x": ..., "y": ...}``, or a binned struct,
            ``struct(x=..., y=...).bin(...)``. A field that is neither
            binned nor typed ``Cell(...)``, or a struct with no bin, has no
            region and is an error.
        dir: The axis to divide: ``"x"``, ``"y"``, or an axis name the
            enclosing coordinate space declares. Required with a single key,
            and not allowed with a key per axis.
        **options: The generated ``_partition_opts`` core's options; see
            the docs options table.

    Returns:
        Operator object, or for a key per axis the fragment of two
    """

    def check_key(key: Any) -> None:
        # A field is a key with a region when it is binned or its column is
        # typed Cell(...). The column's type is on the data, which a
        # partition does not see, so the render checks it.
        if not isinstance(key, (str, FieldAccessor)):
            raise ValueError(
                f"partition: `by` must be a key that has a region, such as "
                f'field("date").bin(Calendar.month), got {key!r}.'
            )

    if isinstance(by, DistAccessor):
        if [op.get("op") for op in by.get("ops", [])] != ["bin"]:
            raise ValueError(
                f"partition: `by` must be a key that has a region: bin the "
                f"distribution, Dist.{by['family']}(...).bin(Binning.quantiles(5)), "
                f"so each group is placed in its cell."
            )
        if dir is None:
            raise ValueError(
                'partition: `dir` names the axis to divide, e.g. '
                'partition(by=d.bin(Binning.quantiles(5)), dir="x").'
            )
    elif isinstance(by, StructAccessor):
        if not by.get("ops"):
            fields = by["fields"]
            raise ValueError(
                f"partition: `by` must be a key that has a region, and "
                f'struct(x="{fields["x"]}", y="{fields["y"]}") has none until '
                f"it is binned: add .bin(Binning.hex(radius=...)) or "
                f".bin(Binning.voronoi(seeds=...)), so each group is placed in its "
                f"cell."
            )
        if dir is not None or "alignment" in options:
            raise ValueError(
                "partition: a struct key divides both axes at once, so `dir` "
                "and `alignment` do not apply. Each child is placed in its "
                "cell."
            )
    elif isinstance(by, dict) and not isinstance(by, FieldAccessor):
        if sorted(by) != ["x", "y"]:
            raise ValueError(
                f"partition: a `by` keyed by axis takes exactly the keys x "
                f"and y, got {', '.join(by) or 'none'}. To divide one axis, "
                f"pass partition(by=field(f).bin(...), dir=...)."
            )
        if dir is not None or "alignment" in options:
            raise ValueError(
                "partition: a `by` keyed by axis divides both axes, so `dir` "
                "and `alignment` do not apply. Each child is placed in its "
                "cell."
            )
        check_key(by["x"])
        check_key(by["y"])
        return compose(
            partition(by=by["x"], dir="x", **options),
            partition(by=by["y"], dir="y", **options),
        )
    else:
        check_key(by)
        if dir is None:
            raise ValueError(
                'partition: `dir` names the axis to divide, e.g. '
                'partition(by=..., dir="x"). To divide both axes, key `by` '
                'by axis: partition(by={"x": ..., "y": ...}).'
            )
    options["by"] = by
    if dir is not None:
        options["dir"] = dir
    return Operator("partition", **_partition_opts(**options))


def resolve(
    cols: List[str],
    *,
    from_: Any,
    key: Optional[str] = None,
) -> Operator:
    """Resolve reference columns into the drawn nodes they name.

    For each row, the values in ``cols`` are matched against the keyed nodes of
    ``from_`` (a ``select_all(layer_name)``) and replaced in place with the
    matching node ref — a many-to-one dereference (no fan-out, grain preserved).
    Backs node-link edges and label anchoring; pair with ``.layer(chart(table))``
    and ``line(from_=..., to=...)``.

    Args:
        cols: Column names holding references to resolve in place.
        from_: ``select_all(layer_name)`` (or a layer-name string) whose nodes the
            columns are matched against. It may have a path:
            ``select_all("boxes").out`` is the nodes named ``out`` in each box.
        key: Optional match field; defaults to the field those nodes were grouped
            by (e.g. ``scatter(by="id")`` ⇒ match on ``id``).

    Returns:
        Operator object — IR ``{type: "resolve", cols, from, key?}``.
    """
    if isinstance(from_, str):
        from_ = select_all(from_)
    if not _is_select_all(from_):
        raise TypeError(
            "resolve(from_=...) expects select_all(name) or a layer-name string"
        )
    op_kwargs: Dict[str, Any] = {"cols": list(cols), "from": _select_ref(from_)}
    if key is not None:
        op_kwargs["key"] = key
    return Operator("resolve", **op_kwargs)


def join(right: Any, *, on: Union[str, Dict[str, str]]) -> Operator:
    """One-to-many equi-join of the incoming rows against another table.

    For each incoming (left) row, every ``right`` row whose ``on`` value matches
    contributes one merged output row (``{**left, **right}``); incoming rows with
    no match drop out. This is the relational join of two data tables — SQL
    ``JOIN ... USING (on)``, pandas/polars ``left.merge(right, on=...)``, dplyr
    ``left_join(right, by = on)``.

    Unlike :func:`resolve` (which dereferences columns into drawn nodes of a
    prior layer), ``join`` relates two plain tables, so ``right`` is inlined into
    the IR as JSON rows and round-trips without a bridge.

    Pairs with a nested chart that inherits its parent partition::

        chart(catch_locations).flow(scatter(by="lake", x="x", y="y")).mark(
            lambda data: chart(data, coord=Coord.clock())
            .flow(join(SEAFOOD, on="lake"), stack(by="species", dir="x", h=20))
            .mark(rect(w="count", fill="species"))
        )

    Args:
        right: The right-hand table — a list of row dicts, or any dataframe
            narwhals supports (pandas, polars, pyarrow, DuckDB relation, etc.).
        on: The key the rows are matched on: a field both the incoming rows
            and ``right`` have, or one ``{left: right}`` pair, the incoming
            rows' field and the ``right`` table's
            (``on={"name": "source"}``).

    Returns:
        Operator object — IR ``{type: "join", on, right}``.
    """
    from .arrow_utils import to_records

    if isinstance(on, dict) and (
        len(on) != 1 or not all(isinstance(v, str) for v in on.values())
    ):
        raise ValueError(
            f'join(on=...): on is a field name, or one {{left: "right"}} pair; got {on!r}'
        )

    right_rows: List[Any] = to_records(right)
    return Operator("join", on=on, right=right_rows)


def scatter(
    *,
    by: Optional[Union[str, "FieldAccessor"]] = None,
    **options: Any,
) -> Operator:
    """
    Scatter operator — position children at per-group means (when `by` is
    given) or per-item (when omitted).

    Args:
        by: Field name to group by, or a ``field(...)`` accessor carrying
            domain ops (``field("site").sort("yield")``). Omit for per-item
            scatter.
        **options: The generated ``_scatter_opts`` core's options; see the
            docs options table. Give at least one of ``x``, ``y``,
            ``x_min``/``x_max``, ``y_min``/``y_max``, or ``dims`` (placement
            by axis name, e.g. ``dims={"theta": "bearing", "r": "distance"}``
            in polar).

    Returns:
        Operator object
    """
    if by is not None:
        options["by"] = by
    return Operator("scatter", **_scatter_opts(**options))


def tile(
    children: Optional[List["Mark"]] = None,
    *,
    by: Optional[Union[str, "FieldAccessor"]] = None,
    **options: Any,
) -> Union[Operator, "Mark"]:
    """
    Tile — polymorphic. Lays out children in weight-proportional rectangles.

    Operator form (no positional arg): partitions data by `by` (or iterates
    per-item when omitted). Used inside `.flow(...)`.

        tile(by="genre", size="gross")

    Combinator form (positional list of marks): returns a low-level Mark that
    lays out the given pre-data-bound child marks (typically
    `rect(...)(d, key)`) by the per-leaf weight given as `size`, one
    value per child, in child order.

        tile(
            [rect(fill=datum(genre))({"worldwideGross": gross}, genre)
             for genre, gross in groups],
            size=[gross for genre, gross in groups],
            spacing=2,
        ).render(w=700, h=420)

    Args:
        children: When provided, switches to combinator form. List of child
            Marks to lay out.
        by: Field name to partition rows by (operator form only, like
            ``spread``/``group``), or a ``field(...)`` accessor carrying domain
            ops (``field("site").sort("yield")``, ``field("genre").drop_nulls()``).
            Without ``by``, one leaf is emitted per row.
        **options: The generated ``_tile_opts`` core's options (the
            combinator form's: ``_tile_combinator_opts``); see the docs
            options table. ``size`` sizes each leaf's tile area, one value
            per split entry. ``tiling`` takes a strategy from the ``Tiling``
            family: ``Tiling.squarify()`` (the default), ``Tiling.slice()``,
            ``Tiling.dice()``, ``Tiling.binary()``, or ``Tiling.voronoi()``.

    The largest tile (under the default sort) lands at the top left.

    Mirrors JS ``tile({ by, size, tiling, sort, spacing, ... })`` in
    ``.flow()`` and ``tile({ size, ... }, marks)`` as a combinator.

    Returns:
        Operator (no children) or Mark (with children).
    """
    if children is not None:
        if by is not None:
            raise ValueError(
                "tile() combinator form (with children) does not accept "
                "`by` — the layout is over the explicit child list, not data."
            )
        return Mark(
            "tile",
            _children=list(children),
            **_tile_combinator_opts(**options),
        )
    if by is not None:
        options["by"] = by
    return Operator("tile", **_tile_opts(**options))


def pack(
    children: Optional[List["Mark"]] = None,
    *,
    by: Optional[Union[str, "FieldAccessor"]] = None,
    **options: Any,
) -> Union[Operator, "Mark"]:
    """
    Pack — polymorphic. Places children so their enclosing circles touch
    without overlapping.

    Operator form (no positional arg): packs each group (or row, without
    ``by``). Used inside `.flow(...)`.

        chart(seafood).flow(pack(by="lake", spacing=4), pack()).mark(circle(r=12))

    Combinator form (positional list of marks): returns a low-level Mark that
    packs the given child marks. A pack nested in a pack is packed by the
    circle around its own children.

        pack([circle(r=60), ellipse(w=90, h=44), pack([circle(r=26), circle(r=18)])])

    Children keep their pixel size, and the pack does not yet fit itself to
    the available space (#967).

    Args:
        children: When provided, switches to combinator form. List of child
            Marks to pack.
        by: Field name to group by, or a ``field(...)`` accessor (operator
            form only). Omit for one child per row.
        **options: The generated ``_pack_opts`` core's options; see the docs
            options table.

    Returns:
        Operator (no children) or Mark (with children).
    """
    if children is not None:
        if by is not None:
            raise ValueError(
                "pack() combinator form (with children) does not accept "
                "`by` — the layout is over the explicit child list, not data."
            )
        return Mark("pack", _children=list(children), **_pack_opts(**options))
    if by is not None:
        options["by"] = by
    return Operator("pack", **_pack_opts(**options))


def table(
    *,
    by: Optional[Dict[str, Union[str, "FieldAccessor"]]] = None,
    **options: Any,
) -> Operator:
    """
    Table operator — cross-product over two keys, lay out as a 2D grid.

    Args:
        by: Dict with `x` (the column key) and `y` (the row key). Each
            takes what ``spread``'s ``by`` takes: a field name or a
            ``field(...)`` key, e.g. ``table(by={"x": "model", "y": "year"})``
            or ``table(by={"x": field("date").bin(Calendar.week),
            "y": field("date").bin(Calendar.weekday)})``.
        **options: The generated ``_table_opts`` core's options; see the
            docs options table.

    Returns:
        Operator object
    """
    if by is not None:
        options["by"] = by
    return Operator("table", **_table_opts(**options))


class AnchorSink:
    """Anchors to hang on an edge, made by ``anchor(at=..., size=...)`` or
    ``flow(...).anchor(at=..., size=...)``: the value of one keyword of a
    mark's ``.anchors(...)``. Mirrors the JS ``AnchorSink``."""

    def __init__(
        self,
        *,
        flow: "ChartBuilder",
        at: str,
        size: Optional[Any] = None,
        alignment: Optional[str] = None,
    ):
        self.flow = flow
        self.at = at
        self.size = size
        self.alignment = alignment


def flow(*ops: Union[Operator, Composed]) -> ChartBuilder:
    """``flow(*ops)`` is ``chart().flow(*ops)``: a chart with no data of its
    own, which takes the rows of the place it sits in. Mirrors JS
    ``flow(...ops)``."""
    return chart().flow(*ops)


def anchor(
    *, at: str, size: Optional[Any] = None, alignment: Optional[str] = None
) -> AnchorSink:
    """``anchor(at=..., size=..., alignment=...)`` is ``flow().anchor(...)``:
    one anchor for the whole mark, a value of a mark's ``.anchors(...)``.
    Mirrors JS ``anchor({ at, size, alignment })``."""
    return flow().anchor(at=at, size=size, alignment=alignment)


def log(prefix: Optional[str] = None) -> Operator:
    """
    Log operator - logs data to the console for debugging.

    Args:
        prefix: Optional prefix to prepend to the log output

    Returns:
        Operator object
    """
    kwargs: Dict[str, Any] = {}
    if prefix is not None:
        kwargs["prefix"] = prefix
    return Operator("log", **kwargs)


# Column types


def _require_str(value: Any, what: str) -> str:
    """``value``, checked to be a string; ``what`` names it in the message."""
    if not isinstance(value, str):
        raise TypeError(f"{what} must be a string, got {value!r}")
    return value


# The unit of a difference of two instants, ``Unit.duration``: JS
# ``DURATION`` in measure.ts. Durations add up.
_DURATION = {"unit": "duration", "traits": {"CanSum": {}}}

# The unit of a time column without its zone, which ``Unit.time(zone=...)``
# adds: JS ``INSTANT`` in measure.ts. Its traits are known: it has none,
# since two instants do not add up. Its difference is a duration.
_INSTANT = {"unit": "instant", "traits": {}, "difference": _DURATION}


def _is_number(v: Any) -> bool:
    return isinstance(v, (int, float)) and not isinstance(v, bool)


def _accepts_amount(v: Any, unit: Dict[str, Any]) -> bool:
    """Whether ``v`` is an amount in ``unit``: a number, or, in a unit read
    on a calendar (one with a ``zone``), an instant: finite epoch
    milliseconds or a datetime. JS ``ACCEPTS.HasUnit`` in schema.ts."""
    if v is None:
        return True
    if "zone" in unit:
        return (_is_number(v) and math.isfinite(v)) or isinstance(v, datetime.date)
    return _is_number(v)


# Which values each trait accepts, given the trait's own record: JS
# ``ACCEPTS`` in schema.ts.
_ACCEPTS: Dict[str, Callable[[Any, Any], bool]] = {
    "HasLevels": lambda v, c: v is None or isinstance(v, str) or _is_number(v),
    "HasEnds": lambda v, c: v is None or _is_number(v),
    "HasOrder": lambda v, c: True,
    "HasMidpoint": lambda v, c: True,
    "HasCycle": lambda v, c: True,
    "HasUnit": _accepts_amount,
    "HasQuantity": lambda v, c: True,
}


def _check_levels_fit(who: str, column_type: Dict[str, Any]) -> None:
    """Raise when one of a column's levels is not a value one of the
    column's traits accepts, with the message of JS ``checkLevelsFit`` in
    schema.ts, which explains the rule."""
    for level in column_type.get("HasLevels", {}).get("levels", []):
        for cls, accepts in _ACCEPTS.items():
            # In a named unit of levels the levels are the unit's values, so
            # its HasUnit accepts what the levels do (JS ``rejectingTrait``).
            if cls == "HasUnit":
                continue
            if cls in column_type and not accepts(level, column_type[cls]):
                raise TypeError(
                    f"{who} has the level {_show_level(level)}, which is not "
                    f"a value {cls} accepts."
                )


def _show_level(level: Any) -> str:
    """``level`` as JS ``showLevel`` in schema.ts writes it."""
    if isinstance(level, str):
        return json.dumps(level, ensure_ascii=False)
    return _js_number(level) if _is_number(level) else repr(level)


def _js_number(x: Union[int, float]) -> str:
    """``x`` as JS ``String(x)`` writes it (6.0 is "6", 1e-05 is "0.00001"),
    so an error message reads the same in both languages."""
    if isinstance(x, int):
        return str(x)
    if x.is_integer() and abs(x) < 1e21:
        return str(int(x))
    if 1e-7 <= abs(x) < 1e21:
        return format(decimal.Decimal(repr(x)), "f")
    return re.sub(r"e([+-])0*(\d)", r"e\1\2", repr(x))


def _check_midpoint_on_order(levels: List[Any], at: Any) -> None:
    """Raise when ``at`` is not a midpoint on the order ``levels``: JS
    ``checkMidpointOnOrder`` in schema.ts, with the same two messages (they
    hold no code to spell in Python)."""
    n = len(levels)
    order = (
        "the edges of the order ["
        + ", ".join(_show_level(level) for level in levels)
        + "]"
    )
    if isinstance(at, bool) or not isinstance(at, (int, float)) or not math.isfinite(at):
        raise ValueError(
            f"diverging: midpoint must be a finite number from 0 to {n}, {order}."
        )
    if not 0 <= at <= n:
        raise ValueError(
            f"diverging: midpoint {_js_number(at)} is outside 0..{n}, {order}."
        )


_TRAIT_KINDS = ("ordered", "diverging", "summable", "point", "cyclic")


def _in_ends(ends: Dict[str, Any], v: Union[int, float]) -> bool:
    """Whether ``v`` is within ``ends``, its ends included, up to rounding:
    past an end by at most 1e-12 of that end, or a few units in the last place
    of the larger end. JS ``inEnds`` in ends.ts."""
    largest = max(abs(end) for end in ends.values())

    def slack(end: Union[int, float]) -> float:
        return max(1e-12 * abs(end), 4 * sys.float_info.epsilon * largest)

    lo, hi = ends.get("min"), ends.get("max")
    return (lo is None or v >= lo - slack(lo)) and (hi is None or v <= hi + slack(hi))


def _ends_text(ends: Dict[str, Any]) -> str:
    """``ends`` in a message: JS ``endsText`` in ends.ts."""
    if "min" not in ends:
        return f"at most {_js_number(ends['max'])}"
    if "max" not in ends:
        return f"at least {_js_number(ends['min'])}"
    return f"from {_js_number(ends['min'])} to {_js_number(ends['max'])}"


def _domain_type(who: str, domain: Any) -> Dict[str, Any]:
    """The trait ``domain`` declares: ``HasLevels`` for a list of levels,
    ``HasEnds`` for an interval, neither for no domain. A domain written as a
    dict, not with ``Domain``, gets the same checks. JS ``domainType`` in
    schema.ts."""
    from .domain import continuous, discrete

    if domain is None:
        return {}
    if isinstance(domain, dict):
        kind = domain.get("kind")
        if kind == "discrete" and isinstance(domain.get("levels"), list):
            return {"HasLevels": {"levels": discrete(domain["levels"])["levels"]}}
        if kind == "continuous":
            ends = continuous(**{k: v for k, v in domain.items() if k != "kind"})
            del ends["kind"]
            return {"HasEnds": ends}
    raise TypeError(
        f"{who}: domain must be a Domain: Domain.discrete(levels) or "
        f"Domain.continuous(min=..., max=...), got {domain!r}."
    )


def _meet_ends(
    who: str, unit: Optional[Dict[str, Any]], own: Optional[Dict[str, Any]]
) -> Optional[Dict[str, Any]]:
    """The ends of a column in a unit: on each side, the end that leaves less
    room of the unit's and the column's own. JS ``meetEnds`` in schema.ts."""
    if unit is None or own is None:
        return own if unit is None else unit
    ends: Dict[str, Any] = {}
    for side, pick in (("min", max), ("max", min)):
        both = [e[side] for e in (unit, own) if side in e]
        if both:
            ends[side] = pick(both)
    if len(ends) == 2 and not ends["min"] < ends["max"]:
        raise ValueError(
            f"{who} has a domain of numbers {_ends_text(own)}, but its unit's "
            f"numbers are {_ends_text(unit)}, so no two values are in both."
        )
    return ends


def _check_midpoint_value(at: Any, ends: Optional[Dict[str, Any]]) -> None:
    """The midpoint of a unit of numbers must be one of them, a finite number
    within the unit's ends: JS ``checkMidpointValue`` in schema.ts, with the
    same messages."""
    if (
        isinstance(at, bool)
        or not isinstance(at, (int, float))
        or not math.isfinite(at)
    ):
        raise ValueError(
            "diverging: midpoint must be a finite number, the value the "
            "unit's numbers diverge from."
        )
    if ends is not None and not _in_ends(ends, at):
        raise ValueError(
            f"diverging: midpoint {_js_number(at)} is outside the domain it "
            f"diverges in, whose numbers are {_ends_text(ends)}."
        )


def _default_difference(name: str) -> Dict[str, Any]:
    """The unit of the differences of the points of unit ``name``, when its
    definition names none: JS ``defaultDifference`` in measure.ts."""
    return {"unit": f"Δ{name}", "symbol": f"Δ{name}", "traits": {"CanSum": {}}}


def _check_point(
    who: str, name: Optional[str], levels: Any, summable: bool, difference: Any
) -> None:
    """The rules on a unit with ``Trait.point()``: JS ``checkPoint`` in
    schema.ts, with the same messages, code spelled in Python."""
    if name is None:
        raise TypeError(
            "Unit: Trait.point() needs a name. The unit of the differences of "
            'its points is named after it: Unit("°C", traits=[Trait.point()]).'
        )
    if levels is not None:
        raise TypeError(
            f"{who}: Trait.point() is for a unit of numbers, but its domain is "
            "a list of levels, and two levels have no difference."
        )
    if summable:
        raise TypeError(
            f"{who} has both Trait.point() and Trait.summable(). Two points do "
            "not add up (two dates, two temperatures); only their differences "
            "do. Keep Trait.summable() for amounts, which have a real zero."
        )
    if difference is not None and not (
        isinstance(difference, Unit)
        and "CanSum" in (difference._type.get("HasUnit", {}).get("traits") or {})
    ):
        raise TypeError(
            f"{who}: Trait.point()'s difference must be a Unit whose amounts "
            "add up, since the differences of points do: "
            f'Unit("Δ{name}", traits=[Trait.summable()]).'
        )


def _check_cycle(who: str, type_: Dict[str, Any]) -> None:
    """The rules on a unit with ``Trait.cyclic()``: JS ``checkCycle`` in
    schema.ts, with the same messages, code spelled in Python."""
    levels = type_.get("HasLevels")
    ends = type_.get("HasEnds", {})
    if levels is None and not ("min" in ends and "max" in ends):
        raise TypeError(
            f"{who}: Trait.cyclic() joins the two ends of a domain, so it needs "
            "Domain.discrete(levels), or Domain.continuous(min=..., max=...) "
            "with both ends."
        )
    if "HasMidpoint" in type_:
        raise TypeError(
            f"{who} has both Trait.cyclic() and Trait.diverging(). A loop has no "
            "two sides, so it has no midpoint to diverge from."
        )
    if "HasOrder" in type_:
        raise TypeError(
            f"{who} has both Trait.cyclic() and Trait.ordered(). A loop has "
            "neighbors but no first or last. Its levels are laid out in the "
            "order of the domain without Trait.ordered()."
        )
    unit = type_.get("HasUnit", {})
    if "CanSum" in unit.get("traits", {}):
        raise TypeError(
            f"{who} has both Trait.cyclic() and Trait.summable(). Two places on "
            "a loop do not add up (two directions, two hours of the day); only "
            "their differences do."
        )
    if levels is None and "difference" not in unit:
        raise TypeError(
            f"{who}: Trait.cyclic() over numbers needs a unit with a name. The "
            "unit of a turn, a difference of two of its values, is named after "
            'it: Unit("°", domain=Domain.continuous(min=0, max=360), '
            "traits=[Trait.cyclic()])."
        )


def _fold_into(ends: Dict[str, Any], value: Any) -> Any:
    """The number of one turn, ``min`` up to but not including ``max``, that
    names ``value``: JS ``foldInto`` in cycle.ts."""
    low, high = ends["min"], ends["max"]
    return value if low <= value < high else low + (value - low) % (high - low)


def _unit_type_of(name: Optional[str], domain: Any, traits: Any) -> Dict[str, Any]:
    """The traits of the unit ``name`` with ``domain`` and ``traits``,
    checked: JS ``unitTypeOf`` in schema.ts, with the same messages, code
    spelled in Python."""
    who = "Unit" if name is None else f"Unit({json.dumps(name, ensure_ascii=False)})"
    domain_type = _domain_type(who, domain)
    levels = domain_type.get("HasLevels", {}).get("levels")
    ends = domain_type.get("HasEnds")
    if traits is None:
        traits = []
    if not isinstance(traits, (list, tuple)):
        raise TypeError(f"{who}: traits must be a list of Trait values.")
    kinds: List[str] = []
    midpoint = None
    difference = None
    for trait in traits:
        kind = trait.get("kind") if isinstance(trait, dict) else None
        if kind not in _TRAIT_KINDS:
            raise TypeError(
                f"{who} has the trait {trait!r}. A unit's traits are "
                "Trait.ordered(), Trait.diverging(), Trait.summable(), "
                "Trait.point() and Trait.cyclic()."
            )
        if kind in kinds:
            raise TypeError(f"{who} lists Trait.{kind}() twice.")
        kinds.append(kind)
        if kind == "diverging":
            midpoint = trait.get("midpoint")
        if kind == "point":
            difference = trait.get("difference")
    # A unit of numbers that diverge from a value needs neither a name nor
    # levels: the midpoint is what it says.
    if name is None and domain is None and "diverging" not in kinds:
        raise TypeError(
            'Unit needs a name, a domain, or both: Unit("USD"), '
            'Unit(domain=Domain.discrete(["low", "high"])).'
        )
    # Over levels, Trait.diverging() implies Trait.ordered(): a midpoint is a
    # point along an order. Listing both is allowed. Over numbers, which are
    # already ordered, the midpoint is a value.
    ordered = "ordered" in kinds or ("diverging" in kinds and levels is not None)
    if "ordered" in kinds and levels is None:
        named = "" if name is None else '"' + name + '", '
        raise TypeError(
            f"{who}: Trait.ordered() needs a domain of levels to order: "
            f"Unit({named}domain=Domain.discrete(levels), traits=[Trait.ordered()]). "
            "A unit of numbers is already ordered, so it takes no "
            "Trait.ordered()."
        )
    if "diverging" in kinds and levels is None and midpoint is None:
        raise TypeError(
            f"{who}: Trait.diverging() on a unit of numbers needs the value "
            "they diverge from: Trait.diverging(0). Only an order of levels has "
            "a middle of its own."
        )
    if "summable" in kinds and name is None:
        raise TypeError(
            "Unit: Trait.summable() needs a name. Whether amounts add up "
            "belongs to their unit, which is known by its name: "
            'Unit("USD", traits=[Trait.summable()]).'
        )
    if "point" in kinds:
        _check_point(who, name, levels, "summable" in kinds, difference)
    type_: Dict[str, Any] = {}
    if name is not None:
        type_["HasUnit"] = {
            "unit": name,
            "symbol": name,
            "traits": {"CanSum": {}} if "summable" in kinds else {},
        }
        # Over numbers, Trait.cyclic() implies Trait.point(): a line whose ends
        # are joined has no zero. Listing both is allowed.
        if "point" in kinds or ("cyclic" in kinds and levels is None):
            type_["HasUnit"]["difference"] = (
                _default_difference(name)
                if difference is None
                else difference.type["HasUnit"]
            )
    type_.update(domain_type)
    if ordered:
        type_["HasOrder"] = {}
    if "diverging" in kinds:
        if levels is None:
            _check_midpoint_value(midpoint, ends)
            at = midpoint
        else:
            at = len(levels) / 2 if midpoint is None else midpoint
            _check_midpoint_on_order(levels, at)
        type_["HasMidpoint"] = {"at": at}
    if "cyclic" in kinds:
        _check_cycle(who, type_)
        type_["HasCycle"] = {}
    _check_levels_fit(who, type_)
    return type_



class UnitValue(dict):
    """A value of a unit written by hand, ``Tone("muted")``: the
    ``{type: "unitValue", unit, value}`` wire shape, where ``unit`` is the
    unit's type. A dict subclass, so it crosses the IR bridge unchanged and
    an option's key renaming passes it through as a channel value."""


class Unit:
    """A unit: ``Unit(name, domain=..., traits=[...])``, or
    ``Unit(domain=..., traits=[...])`` with no name. Mirrors JS ``Unit``::

        USD = Unit("USD", traits=[Trait.summable()])
        Likert = Unit(domain=Domain.discrete(LEVELS), traits=[Trait.diverging()])
        chart(typed(ledger, values={"balance": {"name": "Balance", "unit": USD}}))

    Its name is its identity: two units are the same when their names are
    equal. Its ``domain`` (``Domain.discrete(levels)``, or
    ``Domain.continuous(min=..., max=...)`` for the ends of its numbers) is
    which values it has, and its ``traits`` (the ``Trait`` family) the traits
    they have. It is immutable.
    Declare a unit once and use it for every column in it. The built-in
    units are ``Unit.time(zone=...)``, for instants, and ``Unit.duration``,
    for spans of time.
    """

    __slots__ = ("_type",)

    # The traits every column in the unit has: JS ``UnitDefinition.type``.
    _type: Dict[str, Any]

    # ``Unit.duration``, set below the class.
    duration: "Unit"

    def __init__(
        self,
        name: Optional[str] = None,
        *,
        domain: Optional[Dict[str, Any]] = None,
        traits: Optional[List[Dict[str, Any]]] = None,
    ):
        if name is not None:
            _require_str(name, "Unit: the name")
        object.__setattr__(self, "_type", _unit_type_of(name, domain, traits))

    @classmethod
    def _of(cls, type_: Dict[str, Any]) -> "Unit":
        """The definition whose traits are ``type_``."""
        unit = object.__new__(cls)
        object.__setattr__(unit, "_type", copy.deepcopy(type_))
        return unit

    @property
    def name(self) -> Optional[str]:
        """The unit's name, if it has one: two units are the same when their
        names are equal."""
        return self._type.get("HasUnit", {}).get("unit")

    @property
    def type(self) -> Dict[str, Any]:
        """The traits every column in the unit has, as the wire writes
        them: JS ``UnitDefinition.type``."""
        return copy.deepcopy(self._type)

    def __setattr__(self, key: str, value: Any) -> None:
        raise AttributeError("Unit is immutable.")

    def __call__(self, value: Union[str, int, float]) -> "UnitValue":
        """A value of the unit that no column supplied, written by hand:
        ``Tone("muted")``, ``USD(1200)``. A channel takes it where it takes
        a field, and it maps through the scale of its unit. Mirrors JS
        ``unitValue`` in schema.ts, and raises its messages."""
        name = self.name
        who = "Unit" if name is None else f"Unit({json.dumps(name)})"
        levels = self._type.get("HasLevels", {}).get("levels")
        if levels is not None and value not in levels:
            shown = ", ".join(_show_level(v) for v in levels)
            raise ValueError(
                f"{who}({_show_level(value)}): the unit's values are {shown}."
            )
        if levels is None and not _is_number(value):
            raise ValueError(
                f"{who}({_show_level(value)}): a value of the unit is a number."
            )
        ends = self._type.get("HasEnds")
        if "HasCycle" in self._type and ends is not None:
            value = _fold_into(ends, value)
        if ends is not None and not _in_ends(ends, value):
            raise ValueError(
                f"{who}({_show_level(value)}): the unit's values are "
                f"{_ends_text(ends)}."
            )
        return UnitValue(type="unitValue", unit=self.type, value=value)

    @staticmethod
    def time(zone: str = "UTC") -> "Unit":
        """The unit of instants read on the calendar of ``zone``, an IANA
        time zone (``"UTC"`` by default). A column in it is a time.

        A value may be an ISO 8601 string (``"2024-03-05"`` is the start of
        that day in ``zone``; a string without an offset is a wall-clock time
        in ``zone``), a datetime, or epoch milliseconds. A pandas or polars
        datetime column is a time without a ``typed`` entry. An axis over the
        column labels its ticks with calendar cells (see ``Calendar``).
        Instants do not add up; a difference of two is a ``Unit.duration``.
        """
        if not isinstance(zone, str):
            raise TypeError(
                f"Unit.time: zone must be an IANA time zone name, got {zone!r}"
            )
        return Unit._of({"HasUnit": {**_INSTANT, "zone": zone}})

    def __eq__(self, other: object) -> bool:
        return isinstance(other, Unit) and other._type == self._type

    def __hash__(self) -> int:
        # Hash what ``__eq__`` compares, by value: equal units (a midpoint of
        # 2 or 2.0, levels [1, 2] or [1.0, 2.0]) hash the same.
        def frozen(value: Any) -> Any:
            if isinstance(value, dict):
                return frozenset((k, frozen(v)) for k, v in value.items())
            if isinstance(value, list):
                return tuple(frozen(v) for v in value)
            return value

        return hash(frozen(self._type))

    def __repr__(self) -> str:
        unit = self._type.get("HasUnit")
        if unit is not None and unit.get("zone") is not None:
            return f"Unit.time(zone={unit['zone']!r})"
        if unit == _DURATION:
            return "Unit.duration"
        args = [] if unit is None else [repr(unit["unit"])]
        levels = self._type.get("HasLevels")
        if levels is not None:
            args.append(f"domain=Domain.discrete({levels['levels']!r})")
        ends = self._type.get("HasEnds")
        if ends is not None:
            named = ", ".join(f"{k}={v!r}" for k, v in ends.items())
            args.append(f"domain=Domain.continuous({named})")
        traits = []
        midpoint = self._type.get("HasMidpoint")
        # Trait.diverging() implies Trait.ordered(), so it is written alone.
        if midpoint is not None:
            default = len(levels["levels"]) / 2 if levels is not None else None
            at = "" if midpoint["at"] == default else repr(midpoint["at"])
            traits.append(f"Trait.diverging({at})")
        elif "HasOrder" in self._type:
            traits.append("Trait.ordered()")
        if unit is not None and "CanSum" in (unit.get("traits") or {}):
            traits.append("Trait.summable()")
        difference = None if unit is None else unit.get("difference")
        cyclic = "HasCycle" in self._type
        made = unit is not None and difference == _default_difference(unit["unit"])
        # Trait.cyclic() implies Trait.point(), so it is written alone.
        if difference is not None and not (cyclic and made):
            of = "" if made else f"difference={Unit._of({'HasUnit': difference})!r}"
            traits.append(f"Trait.point({of})")
        if cyclic:
            traits.append("Trait.cyclic()")
        if traits:
            args.append(f"traits=[{', '.join(traits)}]")
        return f"Unit({', '.join(args)})"


Unit.duration = Unit._of({"HasUnit": _DURATION})


# The trait names of a column type, the keys of its wire record: JS
# ``ColumnType`` in schema.ts.
_TRAIT_NAMES = (
    "HasLevels",
    "HasEnds",
    "HasOrder",
    "HasMidpoint",
    "HasCycle",
    "HasUnit",
    "HasQuantity",
    "HasDomain",
    "HasInteger",
    "HasCells",
    "HasMerge",
    "HasPer",
)

# The keys a column record takes: JS ``ColumnRecord`` in schema.ts.
_RECORD_KEYS = ("name", "unit", "domain", "merge", "per")


def _unit_type(unit: Union[Unit, str]) -> Dict[str, Any]:
    """The traits of a column in ``unit``: a definition's, or a name alone,
    whose traits are unknown (no ``traits``). JS ``unitType`` in
    schema.ts."""
    if isinstance(unit, str):
        return {"HasUnit": {"unit": unit, "symbol": unit}}
    return copy.deepcopy(unit._type)


class Cell:
    """The type of a column of cells: a column already binned by the cutting
    ``bin``, a Calendar value, a product of them (a list), or a ``Binning``
    call, as ``field(x).bin`` takes it. ``field(x).bin(c)`` yields a key of
    type ``Cell(c)``, so a column typed ``Cell(c)`` splits, labels and
    orders as ``field(x).bin(c)`` does::

        typed(sales, keys={"month": Cell([Calendar.year, Calendar.month])})

    Each value names the cell that holds it: any instant in the cell for a
    calendar cutting (``"2026-01"``, ``"2026-01-15"``, a datetime), any
    number in it for a ``Binning``. A calendar ``Cell`` is a time in UTC.
    Mirrors JS ``Cell(bin)`` in schema.ts."""

    __slots__ = ("_type", "_spelling")

    def __init__(self, bin: Any):
        wire = _bin_step_wire(bin, "Cell")
        from ._generated import _OPTION_TYPES

        calendar = isinstance(wire, list) or wire.get("kind") in _OPTION_TYPES[
            "Calendar"
        ][2]
        object.__setattr__(
            self,
            "_type",
            {
                "HasCells": {"bin": wire},
                **(Unit.time().type if calendar else {}),
            },
        )
        object.__setattr__(self, "_spelling", repr(bin))

    @property
    def type(self) -> Dict[str, Any]:
        """The traits of a column of these cells, as the wire writes them:
        JS ``CellDefinition.type``."""
        return copy.deepcopy(self._type)

    def __setattr__(self, key: str, value: Any) -> None:
        raise AttributeError("Cell is immutable.")

    def __repr__(self) -> str:
        return f"Cell({self._spelling})"


def _column_type_of(column: str, entry: Any) -> Dict[str, Any]:
    """The record of traits a ``keys`` or ``values`` entry stands for, the
    wire form: a unit's, a cell's, a column record's, or a wire record as is
    (``{}`` for a key with no type). JS ``traitsOf`` in schema.ts, with the
    same messages, code spelled in Python."""
    who = f'typed: column "{column}"'
    if isinstance(entry, (Unit, str)):
        return _unit_type(entry)
    if isinstance(entry, Cell):
        return entry.type
    if not isinstance(entry, dict):
        raise TypeError(
            f"{who} has the entry {entry!r}. A column's entry is a Unit, a "
            "unit's name, a Cell, or a column record "
            "{\"name\": ..., \"unit\": ...}."
        )
    if all(k in _TRAIT_NAMES for k in entry):
        return dict(entry)
    unknown = [k for k in entry if k not in _RECORD_KEYS]
    if unknown:
        keys = ", ".join(json.dumps(k, ensure_ascii=False) for k in unknown)
        raise TypeError(
            f"{who} has the unknown {'key' if len(unknown) == 1 else 'keys'} "
            f"{keys}. A column record takes name, unit, domain, merge and per: "
            '{"name": "Pay", "unit": Unit("USD")}.'
        )
    name = entry.get("name")
    unit = entry.get("unit")
    merge = entry.get("merge")
    per = entry.get("per")
    if name is not None and not isinstance(name, str):
        raise TypeError(f"{who} has the name {name!r}, which is not text.")
    if unit is not None and not isinstance(unit, (Unit, str)):
        raise TypeError(
            f"{who} has the unit {unit!r}, which is neither a Unit nor a "
            "unit's name."
        )
    own = _domain_type(who, entry.get("domain"))
    if "HasLevels" in own:
        raise TypeError(
            f"{who} has a domain of levels. Levels are its unit's: "
            '{"unit": Unit(domain=Domain.discrete(levels))}. A column\'s own '
            "domain is the ends of its numbers, "
            "Domain.continuous(min=..., max=...)."
        )
    of_unit = _unit_type(unit) if unit is not None else {}
    if "HasEnds" in own and "HasCycle" in of_unit:
        raise TypeError(
            f"{who} has a domain of its own, but its unit has Trait.cyclic(), "
            "and the unit's domain is the loop. For a loop cut at another "
            "place, define another unit."
        )
    ends = _meet_ends(who, of_unit.get("HasEnds"), own.get("HasEnds"))
    if ends is not None and "HasLevels" in of_unit:
        raise TypeError(
            f"{who} has both levels and ends. Its values are a list of levels, "
            "Domain.discrete(levels), or numbers between two ends, "
            "Domain.continuous(min=..., max=...)."
        )
    if merge is not None and not isinstance(merge, dict):
        raise TypeError(
            f"{who} has the merge {merge!r}. A value's merge is one Merge for "
            'every key, "merge": Merge.max, or a dict of them by key name, '
            '"merge": {"month": Merge.none("overlapping")}.'
        )
    if per is not None and not isinstance(per, str):
        raise TypeError(
            f"{who} has the per {per!r}. per names the value column that is "
            'its bottom: "per": "sold".'
        )
    return {
        **({"HasQuantity": {"name": name}} if name is not None else {}),
        **of_unit,
        **({"HasEnds": ends} if ends is not None else {}),
        # A Merge is a dict already in its wire form (a bare kind too), and
        # the JS side checks the merges against the whole table.
        **({"HasMerge": {"merge": _merge_wire(merge)}} if merge is not None else {}),
        **({"HasPer": {"per": per}} if per is not None else {}),
    }


def _merge_wire(merge: Dict[str, Any]) -> Dict[str, Any]:
    """A value's ``merge`` as the wire writes it: one Merge, or a dict of
    them by key name, each a plain dict (a bare kind is a dict subclass)."""
    if isinstance(merge.get("kind"), str):
        return dict(merge)
    return {k: dict(m) if isinstance(m, dict) else m for k, m in merge.items()}


class Typed:
    """Rows with the types of their columns, what ``typed`` returns: the
    rows as they were given (a list, a dataframe, ...), ``keys``, the
    records of the columns that together pick out one row (``None`` when
    the keys are not declared, ``{}`` when no column does), and ``values``,
    the records of the other typed columns, each as the wire carries it.
    ``chart`` and a ``derive``'s result send them together: the table of the
    rows, and the types on the reference to it. Mirrors the typed copy JS
    ``typed`` returns."""

    __slots__ = ("rows", "keys", "values")

    def __init__(
        self,
        rows: Any,
        values: Dict[str, Dict[str, Any]],
        keys: Optional[Dict[str, Dict[str, Any]]] = None,
    ):
        self.rows = rows
        self.keys = keys
        self.values = values

    def __repr__(self) -> str:
        keys = "" if self.keys is None else f", keys={self.keys!r}"
        return f"typed({self.rows!r}{keys}, values={self.values!r})"


def _entries_of(group: str, given: Any) -> Dict[str, Any]:
    if given is None:
        return {}
    if not isinstance(given, dict):
        raise TypeError(
            f"typed: {group} must be a dict of column types, keyed by column "
            f"name, got {given!r}"
        )
    return given


def typed(
    rows: Any,
    *,
    keys: Optional[Dict[str, Any]] = None,
    values: Optional[Dict[str, Any]] = None,
) -> Typed:
    """``rows``, typed: the types of their columns, written on the data.
    Mirrors JS ``typed(rows, { keys, values })``::

        chart(typed(rows, values={"date": Unit.time()}))
        chart(typed(survey, values={"response": Likert}))
        chart(typed(stock, keys={"warehouse": {}, "month": Cell(Calendar.month)}))
        derive(lambda d: typed(summarize(d), values={"day": Unit.time()}))

    Args:
        rows: The rows: a list of dicts, a dataframe, or rows already typed,
            whose types the new ones are written over, and whose keys they
            keep unless ``keys`` is given.
        keys: The columns that together pick out one row, keyed by column
            name, each with its type: what a ``values`` entry takes, a
            ``Cell(...)`` for a column of cells, or ``{}`` for no type. With
            one key or more, the rows must be unique on the keys. ``{}``
            says no column picks out a row. Left out, the keys are not
            declared and nothing is checked.
        values: The types of the columns that hold the rows' values, keyed by
            column name: a ``Unit`` (``Unit.time(zone=...)`` for a time), a
            unit's name (``"km²"``), a ``Cell(...)``, or a column record
            ``{"name": ..., "unit": ..., "domain": ..., "merge": ...,
            "per": ...}``. ``domain`` is the ends of the column's own numbers,
            ``Domain.continuous(min=0)``, when they are not its unit's.
            ``merge`` is how the value's entries from two cells of a key
            combine: one ``Merge`` for every key, or a dict of them by key
            name, where a key it does not name sums. ``per`` names the value
            column that is the value's bottom, and takes no ``merge``. A
            column is a key or a value, not both.

    Returns:
        The rows with their column types, which ``chart`` takes as data and
        a ``derive`` function may return.
    """
    key_entries = _entries_of("keys", keys)
    value_entries = _entries_of("values", values)
    inherited = (
        {**(rows.keys or {}), **rows.values} if isinstance(rows, Typed) else {}
    )
    key_names = (
        list(key_entries)
        if keys is not None
        else list(rows.keys)
        if isinstance(rows, Typed) and rows.keys is not None
        else None
    )
    both = [c for c in value_entries if key_names is not None and c in key_names]
    if both:
        names = ", ".join(f'"{c}"' for c in both)
        raise TypeError(
            f"typed: {names} {'is' if len(both) == 1 else 'are'} in both keys "
            "and values. A key picks out a row and a value says something "
            "about it, so a column is one or the other."
        )
    types = {
        **inherited,
        **{c: _column_type_of(c, e) for c, e in key_entries.items()},
        **{c: _column_type_of(c, e) for c, e in value_entries.items()},
    }
    base = rows.rows if isinstance(rows, Typed) else rows
    if key_names is None:
        return Typed(base, types)
    return Typed(
        base,
        {c: t for c, t in types.items() if c not in key_names},
        {c: types.get(c, {}) for c in key_names},
    )


# Color helpers (the scales themselves are the `Color` family, color.py)


# Named gradient schemes, mirrored from packages/gofish-graphics/src/ast/colorSchemes.ts.
# Only the gradient-type schemes are needed here; assign_gradient_color() is the
# Python-side counterpart of assignGradientColor() for use inside a derive()
# callback, where the interpolated hex must be byte-identical to the JS one.
_GRADIENT_SCHEMES: Dict[str, List[str]] = {
    "viridis": ["#440154", "#31688e", "#35b779", "#fde725"],
    "blues": ["#f7fbff", "#deebf7", "#9ecae1", "#3182bd", "#08306b"],
    "reds": ["#fff5f0", "#fc9272", "#de2d26", "#67000d"],
}

# The color a gradient returns for a missing (NaN) position, as in colorSchemes.ts.
_MISSING_COLOR = "#cccccc"

# sRGB <-> CIE Lab (D65 white point) conversion as defined by CSS Color 4,
# transcribed from culori's `lab65` mode (culori/src/lrgb, xyz65, lab65) with
# the same constants and the same order of operations, so both sides compute
# the same IEEE-754 doubles.
_D65_X = 0.3127 / 0.329
_D65_Y = 1.0
_D65_Z = (1 - 0.3127 - 0.329) / 0.329
_LAB_K = 29.0**3 / 3.0**3
_LAB_E = 6.0**3 / 29.0**3

# JS `Math.cbrt`. `math.cbrt` only exists from Python 3.11; on 3.10 the `** (1/3)`
# fallback can differ from it in the last bit, which changes a hex channel only
# when a value lands within about 1e-13 of a rounding boundary.
_cbrt = getattr(math, "cbrt", lambda v: v ** (1.0 / 3.0))


def _hex_to_rgb(hex_color: str) -> tuple[float, float, float]:
    """Parse a `#rgb` / `#rrggbb` hex string into sRGB components in [0, 1]."""
    s = hex_color.lstrip("#")
    if len(s) == 3:
        s = "".join(ch * 2 for ch in s)
    return (int(s[0:2], 16) / 255, int(s[2:4], 16) / 255, int(s[4:6], 16) / 255)


def _srgb_to_linear(c: float) -> float:
    a = abs(c)
    if a <= 0.04045:
        return c / 12.92
    return (1.0 if c >= 0 else -1.0) * ((a + 0.055) / 1.055) ** 2.4


def _linear_to_srgb(c: float) -> float:
    a = abs(c)
    if a > 0.0031308:
        return (1.0 if c >= 0 else -1.0) * (1.055 * a ** (1 / 2.4) - 0.055)
    return c * 12.92


def _lab_f(v: float) -> float:
    return _cbrt(v) if v > _LAB_E else (_LAB_K * v + 16) / 116


def _lab_f_inv(v: float) -> float:
    return v**3 if v**3 > _LAB_E else (116 * v - 16) / _LAB_K


def _rgb_to_lab(r: float, g: float, b: float) -> tuple[float, float, float]:
    lr, lg, lb = _srgb_to_linear(r), _srgb_to_linear(g), _srgb_to_linear(b)
    x = 0.4123907992659593 * lr + 0.357584339383878 * lg + 0.1804807884018343 * lb
    y = 0.2126390058715102 * lr + 0.715168678767756 * lg + 0.0721923153607337 * lb
    z = 0.0193308187155918 * lr + 0.119194779794626 * lg + 0.9505321522496607 * lb
    f0 = _lab_f(x / _D65_X)
    f1 = _lab_f(y / _D65_Y)
    f2 = _lab_f(z / _D65_Z)
    lab_l = 116 * f1 - 16
    lab_a = 500 * (f0 - f1)
    lab_b = 200 * (f1 - f2)
    # A gray has no chroma; zero out the floating-point residue (as culori does).
    if r == b and b == g:
        lab_a = lab_b = 0.0
    return (lab_l, lab_a, lab_b)


def _lab_to_rgb(lab_l: float, lab_a: float, lab_b: float) -> tuple[float, float, float]:
    fy = (lab_l + 16) / 116
    fx = lab_a / 500 + fy
    fz = fy - lab_b / 200
    x = _lab_f_inv(fx) * _D65_X
    y = _lab_f_inv(fy) * _D65_Y
    z = _lab_f_inv(fz) * _D65_Z
    r = x * 3.2409699419045226 - y * 1.5373831775700939 - 0.4986107602930034 * z
    g = x * -0.9692436362808796 + y * 1.8759675015077204 + 0.0415550574071756 * z
    b = x * 0.0556300796969936 - y * 0.2039769588889765 + 1.0569715142428784 * z
    return (_linear_to_srgb(r), _linear_to_srgb(g), _linear_to_srgb(b))


def _to_8bit(v: float) -> int:
    """Clip an sRGB channel to [0, 1] and round it to 8 bits like JS `Math.round`."""
    v = 0.0 if v != v else max(0.0, min(1.0, v))
    scaled = v * 255
    floor = math.floor(scaled)
    return int(floor) + (1 if scaled - floor >= 0.5 else 0)


def _rgb_to_hex(r: float, g: float, b: float) -> str:
    return f"#{_to_8bit(r):02x}{_to_8bit(g):02x}{_to_8bit(b):02x}"


def _lab_mix_hex(hex1: str, hex2: str, t: float) -> str:
    """Mix two colors linearly in CIE Lab (D65) at `t` and return `#rrggbb`."""
    l0, a0, b0 = _rgb_to_lab(*_hex_to_rgb(hex1))
    l1, a1, b1 = _rgb_to_lab(*_hex_to_rgb(hex2))
    lab_l = l0 + t * (l1 - l0)
    lab_a = a0 + t * (a1 - a0)
    lab_b = b0 + t * (b1 - b0)
    return _rgb_to_hex(*_lab_to_rgb(lab_l, lab_a, lab_b))


def assign_gradient_color(gradient_config: dict, t: float) -> str:
    """
    Assign a gradient color by interpolating at position t in [0, 1].

    Python-side counterpart of `assignGradientColor` (colorSchemes.ts). Meant for
    use inside a `derive()` callback that needs to precompute a literal hex fill
    (a raw `fill` channel) rather than going through a gradient in the chart's
    `scales` option. Gives the same hex as the JS function: evenly
    spaced stops mixed linearly in CIE Lab (D65 white point, CSS Color 4
    conversions), clipped to the sRGB gamut and rounded to 8 bits per channel.

    Args:
        gradient_config: A `Color.gradient(...)` config dict (`{"_tag": "gradient",
            "stops": ...}`). Stops are hex colors.
        t: Interpolation position in [0, 1] (values outside are clamped; NaN
            gives `#cccccc`).

    Returns:
        A lowercase `#rrggbb` hex color string.
    """
    stops = gradient_config["stops"]
    if isinstance(stops, str):
        scheme = _GRADIENT_SCHEMES.get(stops)
        if scheme is None:
            return stops
        colors = scheme
    else:
        colors = list(stops)

    if t != t:
        return _MISSING_COLOR

    if len(colors) == 1:
        colors = [colors[0], colors[0]]

    n = len(colors) - 1
    tt = max(0.0, min(1.0, t))

    for i in range(n):
        p0 = i / n
        p1 = (i + 1) / n
        if tt <= p0:
            return _rgb_to_hex(*_hex_to_rgb(colors[i]))
        if tt < p1:
            local_t = (tt - p0) / (p1 - p0)
            return _lab_mix_hex(colors[i], colors[i + 1], local_t)
    return _rgb_to_hex(*_hex_to_rgb(colors[n]))


# Layer selection


def select_all(layer_name: Union[str, Token]) -> _RefProxy:
    """
    Select all named nodes from a sibling chart — one ref per matching node.

    The plural counterpart of passing `ref(name)` as chart data (which
    requires exactly one match). Used as the `chart(...)` data argument:
    `chart(select_all("bars"))`.

    A path after it steps into each of those nodes, as a `ref`'s path steps
    into one: `select_all("boxes").out` is every node named "out" inside a
    box. `.path("in")` is the same for a name Python cannot write as an
    attribute. A list of selections is their nodes, one selection after
    another: `chart([select_all("days").down, select_all("moods").up])`.

    Args:
        layer_name: Name of the layer to select (set via mark.name()), a
            string or a `create_name(...)` token

    Returns:
        `_RefProxy` carrying `multiplicity="all"`.
    """
    return _RefProxy([layer_name], multiplicity="all")


# Literal-value wrapper


class DatumValue(dict):
    """
    The `{type: "datum", ...}` wire shape, as a dict subclass so a datum
    supports pixel-offset arithmetic: `datum(v) + px` / `datum(v) - px`
    yield a new datum whose `offset` field carries the accumulated pixels.
    The JS side applies `offset` AFTER mapping the datum through its
    scale — "this data position, plus pixels" (e.g. an axis line seated a
    fixed standoff outside the plot edge). Mirrors `datum(v).offset(px)`
    in JS. Serializes like a plain dict (it is one), so it crosses the IR
    bridge unchanged.
    """

    def _with_offset(self, px):
        if isinstance(px, bool) or not isinstance(px, (int, float)):
            return NotImplemented
        out = DatumValue(self)
        out["offset"] = self.get("offset", 0) + px
        return out

    def __add__(self, px):  # datum(v) + 6
        return self._with_offset(px)

    def __radd__(self, px):  # 6 + datum(v)
        return self._with_offset(px)

    def __sub__(self, px):  # datum(v) - 6
        if isinstance(px, bool) or not isinstance(px, (int, float)):
            return NotImplemented
        return self._with_offset(-px)

    def offset(self, px):
        """Method form, for parity with JS ``datum(v).offset(px)``."""
        return self._with_offset(px)

    def _with_color_op(self, op, amount):
        if isinstance(amount, bool) or not isinstance(amount, (int, float)):
            raise TypeError("lighten/darken amount must be a number in 0..1")
        out = DatumValue(self)
        out["colorOps"] = list(self.get("colorOps", [])) + [
            {"op": op, "amount": amount}
        ]
        return out

    def lighten(self, amount):
        """A new datum whose resolved color is lightened by ``amount`` (0–1)
        toward white, applied AFTER the color scale maps the datum — the color
        analog of ``offset``. Mirrors JS ``datum(v).lighten(t)``. Chains with
        ``darken``."""
        return self._with_color_op("lighten", amount)

    def darken(self, amount):
        """A new datum whose resolved color is darkened by ``amount`` (0–1)
        toward black, applied AFTER the color scale maps the datum. Mirrors JS
        ``datum(v).darken(t)``. Chains with ``lighten``."""
        return self._with_color_op("darken", amount)


def datum(value: Any) -> DatumValue:
    """
    Wrap a value as an embedded data-space value (the per-row,
    scale-aware form). Mirrors the JS `datum(...)` constructor in
    `packages/gofish-graphics/src/ast/data.ts`.

    - `rect(fill=datum("Worldwide Gross"))` — use the row's
      `Worldwide Gross` column value as the literal fill color, skipping
      categorical-color encoding.
    - `image(h=datum(100))` — declare height 100 as an *embedded* size
      in data space. `inferEmbedded` (see `data.ts`) flips the
      interval's `embedded` flag, which changes how the layout system
      places the mark vs. a plain `h=100` (literal pixel value).
    - `datum(0) - 6` — a pixel offset from the data position: the value
      maps through its scale, then shifts 6px (see `DatumValue`).

    Emits the canonical `{type: "datum", datum: value}` shape directly;
    the widget consumes it without any unwrap step.

    Args:
        value: A field name string, a literal number, or any value to
            wrap.
    """
    return DatumValue({"type": "datum", "datum": value})


class LengthValue(dict):
    """
    The `{type: "length", ...}` wire shape of a length, as a dict subclass
    so a percent supports pixel arithmetic: `percent(30) + 10` /
    `percent(30) - 10` yield a new length whose `px` field carries the
    pixels (CSS `calc(30% + 10px)`). Mirrors `percent(n).offset(px)` in
    JS. An `fr` weight takes no pixels. Serializes like a plain dict (it is
    one), so it crosses the IR bridge unchanged.
    """

    def _with_px(self, px):
        if not _is_number(px):
            return NotImplemented
        if "fr" in self:
            raise TypeError(f"fr({self['fr']}) + px: an fr weight takes no offset")
        if "em" in self:
            raise TypeError(f"em({self['em']}) + px: an em size takes no offset")
        if not math.isfinite(px):
            raise TypeError(f"percent(...) + px: px must be a finite number, got {px!r}")
        px = self.get("px", 0) + px
        out = LengthValue({"type": "length", "percent": self["percent"]})
        if px != 0:
            out["px"] = px
        return out

    def __add__(self, px):  # percent(30) + 10
        return self._with_px(px)

    def __radd__(self, px):  # 10 + percent(30)
        return self._with_px(px)

    def __sub__(self, px):  # percent(30) - 10
        if not _is_number(px):
            return NotImplemented
        return self._with_px(-px)

    def offset(self, px):
        """Method form, for parity with JS ``percent(n).offset(px)``."""
        return self._with_px(px)


def percent(n: float) -> LengthValue:
    """
    `n` percent of the room a size or gap is laid out in: its parent's
    room for a node's own `w`/`h`, the operator's own room for its
    `spacing`, and the rect's own box for `inset`. `percent(30) + 10`
    adds pixels. Mirrors JS `percent(n)` in
    `packages/gofish-graphics/src/ast/length.ts`.

    Args:
        n: The percent, a finite number.
    """
    if not _is_number(n) or not math.isfinite(n):
        raise TypeError(f"percent(n): n must be a finite number, got {n!r}")
    return LengthValue({"type": "length", "percent": n})


def fr(n: float) -> LengthValue:
    """
    A weight of `n` shares of the room the nearest scope divides: a
    category band is `fr(1)`. Mirrors JS `fr(n)`.

    Args:
        n: The weight, a finite number, 0 or more.
    """
    if not _is_number(n) or not (0 <= n < float("inf")):
        raise TypeError(f"fr(n): n must be a finite number, 0 or more, got {n!r}")
    return LengthValue({"type": "length", "fr": n})


def em(k: float) -> LengthValue:
    """
    A font size of `k` times the base size of the ``Font.styles`` table it
    is stated in: ``Font.styles({"title": {"size": em(1.5)}})``. It is a
    length only in a font scale; anywhere else it is an error. Mirrors JS
    `em(k)`.

    Args:
        k: The factor, a finite number above 0.
    """
    if not _is_number(k) or not (0 < k < float("inf")):
        raise TypeError(f"em(k): k must be a finite number above 0, got {k!r}")
    return LengthValue({"type": "length", "em": k})


class FieldAccessor(dict):
    """
    The `{type: "field", name, ops?}` wire shape, as a dict
    subclass so `field(name)` supports the same chainable pipeline syntax as
    JS's `FieldExpr` (`ast/fieldExpr.ts`) — a Polars-column-expression-style
    builder where each method returns a NEW accessor with one more op
    appended (immutable, own dict so it survives `dict(self)` copies), and
    the wire form omits `ops` entirely when the pipeline is empty (matching
    JS `toJSON` byte-for-byte for parity). Order matters: `.bin().sort()`
    bins first, then sorts the resulting bins.

    Two disjoint slots consume the pipeline (see the JS module's docstring
    for the full contract — this class is a thin wire builder and does no
    evaluation-time validation; the JS side is the single evaluator, so an
    invalid op for a slot throws there, not here):

    - DOMAIN ops (`sort`/`reverse`/`bin`/`drop_nulls`) apply to a `by`
      grouping key, e.g. `spread(by=field("site").sort("yield"))`.
    - AGGREGATE ops (`sum`/`mean`/`median`/`count`/`distinct`) fold a value channel's
      rows to a single value, e.g. `rect(h=field("price").mean())`.
    - `normalize()` is valid only on an operator's (`spread`/`stack`)
      entry-flagged `size` channel — `size=field("count").normalize()` turns
      the stack axis into a space-filling spine (the mosaic/marimekko case).
    """

    def _with_op(self, op: dict) -> "FieldAccessor":
        out = FieldAccessor(self)
        out["ops"] = list(self.get("ops", [])) + [op]
        return out

    def sort(
        self,
        by: Optional[Union[str, List[Union[str, float]]]] = None,
        order: Optional[str] = None,
    ) -> "FieldAccessor":
        """Order groups by the SUM of `by` over each group's rows (ascending
        unless `order="desc"`), or by the group key itself when `by` is
        omitted. Valid only in a `by` (domain) slot.

        Pass a list instead of a field name for an explicit group order
        (#735), e.g. `field("weather").sort(["sun", "fog", "drizzle",
        "rain", "snow"])` — a domain-specific order that no aggregate
        expresses. Groups whose key isn't in the list are appended after,
        in natural sort order. Mutually exclusive with `order`.
        """
        if isinstance(by, list):
            return self._with_op({"op": "sort", "values": by})
        op: dict = {"op": "sort"}
        if by is not None:
            op["by"] = by
        if order is not None:
            op["order"] = order
        return self._with_op(op)

    def reverse(self) -> "FieldAccessor":
        """Reverse the group order. Valid only in a `by` (domain) slot."""
        return self._with_op({"op": "reverse"})

    def bin(
        self,
        partition: Optional[
            Union[Dict[str, Any], List[Dict[str, Any]]]
        ] = None,
    ) -> "FieldAccessor":
        """Map each value to its CELL. ``partition`` is:

        - a Calendar value. A level that is a part of a larger one gives its
          parts: ``field("date").bin(Calendar.month)`` is the month of the
          year, so all Junes are one cell, and every month is a cell. A level
          that is a part of nothing (``Calendar.year``, ``Calendar.week``)
          gives cells of the time line.
        - a product of Calendar values, a list:
          ``.bin([Calendar.year, Calendar.month])``, one cell where one cell
          of each level meet, each level a part of the one before it (the
          June of 2015, labeled "Jun 2015").
        - cells of one width (``.bin(Binning.step(0.5))``),
          ``Binning.thresholds(...)``, a cell count or a list of edges
          (``.bin(Binning.thresholds(20))``), or ``Binning.quantiles(...)``, a cell
          count or a list of probabilities (``.bin(Binning.quantiles(10))``).
          About 10 cells when none is given.

        A second ``.bin(...)`` splits each cell of the first, a chain:
        ``.bin(Calendar.year).bin(Calendar.month)`` gives the months of each
        year, and an axis over it shows a month level and a year level. The
        groups are the cells, in order, over the column's whole domain in the
        chart's data, so every group of a split sees the same cells, and
        empty cells are kept. Valid only in a `by` (domain) slot. Emits the
        wire op ``{"op": "bin", "partition": ...}``, one per ``.bin``."""
        op: dict = {"op": "bin"}
        if partition is not None:
            op["partition"] = _bin_step_wire(partition, "field(...).bin")
        return self._with_op(op)

    def drop_nulls(self) -> "FieldAccessor":
        """Drop rows whose value at this field is `None`, BEFORE grouping —
        named after polars' `drop_nulls` (pandas `dropna`, tidyr
        `drop_na`). Valid only in a `by` (domain) slot. Emits the wire op
        `{"op": "dropNulls"}`."""
        return self._with_op({"op": "dropNulls"})

    def normalize(self) -> "FieldAccessor":
        """Space-filling normalization on an operator's (`spread`/`stack`)
        `size` channel: replaces each split entry's size with its SHARE of
        the window. Valid only there."""
        return self._with_op({"op": "normalize"})

    def sum(self) -> "FieldAccessor":
        """Fold the group's rows to the sum of this field. Valid only in a
        value (size/pos) slot."""
        return self._with_op({"op": "sum"})

    def mean(self) -> "FieldAccessor":
        """Fold the group's rows to the mean of this field. Valid only in a
        value (size/pos) slot."""
        return self._with_op({"op": "mean"})

    def median(self) -> "FieldAccessor":
        """Fold the group's rows to the median of this field (the type-7
        quantile at 0.5: the mean of the two middle values when there is an
        even number). Valid only in a value (size/pos) slot."""
        return self._with_op({"op": "median"})

    def count(self) -> "FieldAccessor":
        """Fold the group's rows to the row count (ignores the field's own
        values). Valid only in a value (size/pos) slot."""
        return self._with_op({"op": "count"})

    def distinct(self) -> "FieldAccessor":
        """Fold the group's rows to the number of distinct values of this
        field. Valid only in a value (size/pos) slot."""
        return self._with_op({"op": "distinct"})

    def map(
        self, fn: Callable[..., Any], *, unit: Any = None
    ) -> "FieldAccessor":
        """Map each value of the group to a new one, ``fn(x, i, xs)``, with
        ``xs`` all the values. ``fn`` may take fewer arguments
        (``lambda x: x * 2``), as in JS. ``unit`` is the new values' unit;
        without one their unit is unknown, and they cannot be summed or
        stacked. Mirrors JS ``field(name).map(fn, { unit })``.

        JS calls ``fn`` across the bridge once per spec, with every group's
        values."""
        where = f'field("{self["name"]}").map(...)'
        call = _positional_call(fn, where)

        def all_groups(groups: List[List[Any]]) -> List[List[Any]]:
            return [
                [_check_step_value(call(x, i, xs), where) for i, x in enumerate(xs)]
                for xs in groups
            ]

        return self._with_op(_step_op("map", all_groups, unit, where))

    def reduce(self, fn: Callable[[List[Any]], Any], *, unit: Any = None) -> Any:
        """Fold the group's values into one result, ``fn(xs)``, once per
        group. The result is lifted by its shape: a number is one value, and
        a dict an object with one method per key, read with ``s.lo()``. A
        list is an error, and nothing chains after a value. ``unit`` is one
        unit for every number of the result, or a dict that mirrors its
        shape; a number whose unit is not declared cannot be summed or
        stacked. Mirrors JS ``field(name).reduce(fn, { unit })``.

        A Python reduce cannot return a function of t (``fun``): layout
        reads a function synchronously, and the bridge is asynchronous."""
        where = f'field("{self["name"]}").reduce(...)'

        def all_groups(groups: List[List[Any]]) -> List[Any]:
            return [_check_step_value(fn(xs), where) for xs in groups]

        return _LiftedField(self._with_op(_step_op("reduce", all_groups, unit, where)))

    def _dist_member(self, name: str, args: Optional[List[Any]] = None) -> "FieldAccessor":
        """The member ``name`` of the distribution the column holds."""
        op: dict = {"op": "member", "name": name}
        if args:
            op["args"] = list(args)
        return self._with_op(op)

    def density(self) -> "FieldAccessor":
        """The density of the distribution the column holds: for a kernel
        density (``derive(kde("x"))``), the values' count per unit of the
        column, so the densities of several groups add up. Valid only in a
        channel of ``ribbon`` or ``line``, and only on a column that holds a
        distribution. Mirrors JS ``field(name).density()``."""
        return self._dist_member("density")

    def domain(self) -> "FieldAccessor":
        """``t`` over the interval :meth:`density` is drawn over: the
        position channel that reads the density at the mark's parameter. In
        the column's unit. Only on a column that holds a distribution."""
        return self._dist_member("domain")

    def cdf(self) -> "FieldAccessor":
        """The share of the distribution's mass at or below t, the integral
        of its density over its mass. A ratio. Valid only in a channel of
        ``ribbon`` or ``line``, and only on a column that holds a
        distribution."""
        return self._dist_member("cdf")

    def quantile(self, p: float) -> "FieldAccessor":
        """The value with the share ``p`` of the distribution's mass at or
        below it, the inverse of its cdf: ``quantile(0.5)`` is ``median()``.
        In the column's unit. Only on a column that holds a distribution."""
        if isinstance(p, bool) or not isinstance(p, (int, float)) or not 0 <= p <= 1:
            raise ValueError(
                f'field("{self["name"]}").quantile(p): p must be a number in '
                f"[0, 1], got {p!r}."
            )
        return self._dist_member("quantile", [p])

    def between(
        self, lo: float, hi: float, *, closed: Optional[str] = None
    ) -> "FieldPredicate":
        """A row predicate for :func:`filter`: is this field's value in
        ``[lo, hi]``? ``closed`` picks which ends are inclusive (``"both"``,
        the default, ``"left"``, ``"right"`` or ``"none"``), as in polars'
        ``is_between``.

        Not a pipeline op. Mirrors JS ``field(name).between(lo, hi,
        { closed })``, which returns a predicate rather than appending to
        ``ops``, so it raises when the expression already carries ops: the
        predicate would test the raw field and silently drop them.
        """
        ops = self.get("ops", [])
        if ops:
            names = ", ".join(op["op"] for op in ops)
            raise ValueError(
                f'field("{self["name"]}").between(...) does not apply the '
                f"expression pipeline ({names}): a predicate is not a value "
                "slot. Filter on the raw field, or derive the binned/sorted "
                "column first."
            )
        pred = FieldPredicate(field=self["name"], between=[lo, hi])
        if closed is not None:
            pred["closed"] = closed
        return pred


def _positional_call(fn: Callable[..., Any], where: str) -> Callable[..., Any]:
    """``fn`` called with as many of its arguments as it takes. JS calls a
    function with every argument and drops the ones it does not take;
    Python raises, so a ``lambda x: ...`` is called with ``x`` alone."""
    try:
        params = inspect.signature(fn).parameters.values()
    except (TypeError, ValueError):
        return fn
    if any(p.kind == p.VAR_POSITIONAL for p in params):
        return fn
    n = sum(
        1 for p in params if p.kind in (p.POSITIONAL_ONLY, p.POSITIONAL_OR_KEYWORD)
    )
    if n == 0:
        raise TypeError(f"{where}: the function takes no arguments; it takes x.")
    return lambda *args: fn(*args[:n])


def _check_step_value(value: Any, where: str) -> Any:
    """A map's or a reduce's result, checked as it crosses to JS: a
    function cannot cross (see ``fun``), and a list is not one result."""
    if callable(value):
        raise TypeError(
            f"{where} returned a function. A function of t is read during "
            "layout, which is synchronous, but a Python function can only be "
            "called across the bridge, which is asynchronous, so a Python "
            "reduce cannot give one yet. Return its values at sample points "
            "as rows instead, or write the reduce in JS."
        )
    if isinstance(value, (list, tuple)):
        raise TypeError(
            f"{where} returned a list. A reduce returns a number or a dict "
            "of them; for several values, return a dict ({'lo': ..., 'hi': "
            "...}) and read its members (s.lo())."
        )
    if isinstance(value, dict):
        for v in value.values():
            _check_step_value(v, where)
    return value


def _unit_spec(unit: Any, where: str) -> Any:
    """The ``unit`` option of ``map`` or ``reduce`` as the wire writes it:
    a unit's traits, a unit's name, or a dict that mirrors the result."""
    if isinstance(unit, Unit):
        return copy.deepcopy(unit._type)
    if isinstance(unit, str):
        return unit
    if isinstance(unit, dict):
        return {k: _unit_spec(v, f"{where}[{k!r}]") for k, v in unit.items()}
    raise TypeError(
        f"{where}: unit must be a Unit, a unit's name, or a dict of them, "
        f"got {unit!r}."
    )


def _step_op(kind: str, fn: Callable, unit: Any, where: str) -> dict:
    """The wire op of a Python ``map`` or ``reduce``."""
    op: dict = {"op": kind, "fn": _PendingGroupStep(fn)}
    if unit is not None:
        op["unit"] = _unit_spec(unit, f"{where} unit")
    return op


class _LiftedField:
    """What ``field(name).reduce(fn)`` gives: the expression, whose every
    attribute is a member of the reduce's result, a method that reads it
    (``s.lo()``). The shape of the result is known only when the reduce
    runs in JS, so a member is checked there: a member of a number is an
    error. Mirrors the proxy ``lifted`` in JS ``fieldExpr.ts``."""

    __slots__ = ("_wire",)

    def __init__(self, wire: "FieldAccessor"):
        object.__setattr__(self, "_wire", wire)

    def __getattr__(self, name: str) -> Callable[..., "_LiftedField"]:
        if name.startswith("_"):
            raise AttributeError(name)

        def member(*args: Any) -> "_LiftedField":
            op: dict = {"op": "member", "name": name}
            if args:
                op["args"] = list(args)
            return _LiftedField(self._wire._with_op(op))

        return member

    def __setattr__(self, key: str, value: Any) -> None:
        raise AttributeError("a reduce's result is immutable.")

    def __repr__(self) -> str:
        return f"<field({self._wire['name']!r}).reduce(...)>"


class FieldPredicate(dict):
    """The ``{field, between: [lo, hi], closed?}`` wire shape of a field
    predicate, built by ``field(name).between(lo, hi, closed=...)`` and
    consumed by :func:`filter`. It is data, so a filter over it crosses to JS
    with no callback."""


def filter(
    predicate: Union[FieldPredicate, Callable[[dict], bool]],
) -> Operator:
    """Keep the rows a predicate accepts, and drop the rest.

    Mirrors JS ``filter(pred)``. A field predicate,
    ``field("day").between(100, 120, closed="right")``, goes on the wire as
    ``{type: "filter", predicate}``. A plain Python function of one row is a
    callback, so that filter is a :func:`derive` and runs in Python, like
    JS's ``filter`` over a hand-written predicate.

    Returns:
        Operator object for use inside ``.flow()``.
    """
    if isinstance(predicate, FieldPredicate):
        return Operator("filter", predicate=dict(predicate))
    if _is_function(predicate):
        # Data always flows as a list, so the filter keeps a sublist.
        return derive(lambda rows: [row for row in rows if predicate(row)])
    raise TypeError(
        "filter(...) expects field(name).between(lo, hi) or a function of one "
        f"row, got {type(predicate).__name__}"
    )


def field(name: str) -> FieldAccessor:
    """
    Explicit field-accessor wrapper. Mirrors the JS `field(...)` constructor
    in `packages/gofish-graphics/src/ast/data.ts` (the field/datum/literal
    trichotomy). Equivalent to passing a bare field-name string. Use it when
    a field name could be read as a literal, or to chain a pipeline.

    A column's unit is declared on the data with ``typed``
    (``typed(rows, values={"col": Unit("USD")})``), not here. A column with no declared unit may
    share an axis with any other.

    The returned `FieldAccessor` is chainable, mirroring JS's
    `field(...)` pipeline syntax — `field("site").sort("yield")` as an
    operator's `by`, or `field("count").normalize()` as a `spread`/`stack`
    `size` channel (see `FieldAccessor` for the full method list).

    Emits the canonical `{type: "field", name, ops?}` wire shape.

    Args:
        name: The field name to read from each row.
    """
    return FieldAccessor({"type": "field", "name": name})


def fun(at: Any, *, domain: Any, knots: Any = None) -> Any:
    """
    A function value: a function of t over ``domain``, ``(min, max)``,
    which the shape form of ``ribbon`` and ``line`` reads at one parameter t.
    Mirrors JS ``fun(at, { domain })`` (``src/ast/groupExpr.ts``).

    Not supported from Python yet: it always raises.

    Raises:
        NotImplementedError: always.
    """
    # TODO(#1369): a Python function value needs the bridge to read
    # it at t. Layout and drawing read a function value synchronously, many
    # times (to find its extent, and to draw it to half a pixel), but the
    # bridge to the Python kernel is asynchronous, so there is no call that
    # can answer `at(t)` in the middle of layout. A function built in JS
    # (`field(...).reduce` returning `fun(...)` in a JS spec) works.
    raise NotImplementedError(
        "fun(at, domain=...): a function value is read at t during layout, "
        "which is synchronous, but a Python function can only be called "
        "across the bridge, which is asynchronous. Python cannot give a "
        "function value yet; give the function's values at sample points as "
        "rows instead: ribbon(x='t', h='value')."
    )


class ChunkKey(dict):
    """The ``{type: "chunk", size}`` wire shape of a ``chunk(size)`` grouping
    key. It is data, so a ``by=chunk(size)`` crosses to JS with no
    callback."""


def chunk(size: int) -> ChunkKey:
    """
    A ``by`` key that groups consecutive rows: row ``i`` goes to group
    ``i // size``. It is a bin of width ``size`` over row position, so
    ``spread(by=chunk(5), dir="y")`` lays the rows out five to a group (the
    rows of a waffle chart). Like ``itertools.batched``, lodash ``_.chunk``
    and Rust ``chunks(n)``. The key names no field, so its groups draw no
    axis or labels. Mirrors the JS ``chunk(size)`` in
    ``packages/gofish-graphics/src/ast/data.ts``.

    Args:
        size: How many consecutive rows go in each group (a positive integer).
    """
    if isinstance(size, bool) or not isinstance(size, int) or size < 1:
        raise ValueError(f"chunk(size): size must be a positive integer, got {size!r}")
    return ChunkKey({"type": "chunk", "size": size})


def _bin_step_wire(partition: Any, where: str) -> Any:
    """The wire form of the cutting a field is binned by: a Calendar value,
    a ``Binning`` call, or a product of two or more Calendar values (a
    list), as ``field(x).bin`` and ``Cell`` take it. JS ``checkBinStep``
    in cells.ts."""
    from ._generated import _OPTION_TYPES, _to_wire

    if isinstance(partition, (list, tuple)):
        calendar = _OPTION_TYPES["Calendar"]
        if len(partition) < 2 or not all(
            isinstance(p, dict) and p.get("kind") in calendar[2]
            for p in partition
        ):
            raise TypeError(
                f"{where}: a product of bins is a list of two or more "
                "Calendar values, e.g. [Calendar.year, Calendar.month]; got "
                f"{partition!r}."
            )
        return [
            _to_wire(calendar, p, f"{where}[{i}]") for i, p in enumerate(partition)
        ]
    return _check_bin("field", partition, where)


def _check_bin(key: str, value: Any, where: str) -> Dict[str, Any]:
    """The cells a key is binned into, in their wire form, on the key that
    takes them: ``"field"`` for ``field(x).bin(...)``, which takes a Calendar
    value, ``Binning.step``, ``Binning.thresholds`` and ``Binning.quantiles``, and
    ``"struct"`` for
    ``struct(x=..., y=...).bin(...)``, which takes ``Binning.hex`` and
    ``Binning.voronoi``. A kind of the other key is a TypeError naming the key
    that takes it. The kinds of each key are the ``Partition`` and
    ``StructBinning`` option types, each one tagged union (gofish-ir
    ``BINNING_KINDS``). Mirrors JS ``Frontend.checkPartition`` and
    ``Frontend.checkStructBinning``."""
    from ._generated import _OPTION_TYPES, _to_wire

    own, other = ("Partition", "StructBinning") if key == "field" else ("StructBinning", "Partition")
    kind = value.get("kind") if isinstance(value, dict) else None
    # A Calendar value bins one field only: on a struct it is no other
    # key's kind, just not one of the struct's.
    if kind in _OPTION_TYPES[other][2] and kind not in _OPTION_TYPES["Calendar"][2]:
        if key == "field":
            raise TypeError(
                f"{where}: Binning.{kind} bins two fields together into cells of "
                f"the plane. Bin them with struct(x=..., y=...).bin(Binning.{kind}(...)); "
                "field(x).bin takes Binning.step(size), Binning.thresholds(count_or_edges), "
                "Binning.quantiles(count_or_probabilities), or a Calendar value."
            )
        raise TypeError(
            f"{where}: Binning.{kind} bins one field. Bin each field with "
            f"field(x).bin(Binning.{kind}(...)); struct(x=..., y=...).bin takes "
            "Binning.hex(radius=...) or Binning.voronoi(seeds=...)."
        )
    if kind not in _OPTION_TYPES[own][2]:
        expected = (
            "a Calendar value (Calendar.month, ...), Binning.step(size), "
            "Binning.thresholds(count_or_edges), or "
            "Binning.quantiles(count_or_probabilities)"
            if key == "field"
            else "a call in the Binning family, Binning.hex(radius=...) or "
            "Binning.voronoi(seeds=...)"
        )
        raise TypeError(f"{where}: expected {expected}, got {value!r}")
    return _to_wire(_OPTION_TYPES[own], value, where)


class StructAccessor(dict):
    """
    The ``{type: "struct", fields: {x, y}, ops?}`` wire shape: a key that
    reads two fields at once, built by :func:`struct`. Mirrors JS's
    ``StructExpr`` (``ast/structExpr.ts``). Its one op is ``bin``, which takes
    a call in the ``Binning`` family; the JS side bins the rows.
    """

    def bin(self, cells: Dict[str, Any]) -> "StructAccessor":
        """Map each row's point ``(x, y)`` to its cell in ``cells``, a call
        in the ``Binning`` family: ``Binning.hex(radius=...)`` or
        ``Binning.voronoi(seeds=...)``. The groups are the cells over the two
        columns' domain in the chart's data, so every group of a split sees
        the same cells, and empty cells are kept. Emits the wire op
        ``{"op": "bin", "partition": ...}``."""
        if self.get("ops"):
            raise ValueError(
                "struct(...).bin(...) is already binned: a struct takes one bin."
            )
        wire = _check_bin("struct", cells, "struct(...).bin")
        if wire.get("kind") == "voronoi" and isinstance(wire.get("seeds"), list):
            # A seed is read only at the struct's two fields, so the wire
            # carries those and not every column of the seed rows.
            fields = self["fields"]
            wire = {
                **wire,
                "seeds": [
                    {f: row.get(f) for f in (fields["x"], fields["y"])}
                    if isinstance(row, dict)
                    else row
                    for row in wire["seeds"]
                ],
            }
        out = StructAccessor(self)
        out["ops"] = [{"op": "bin", "partition": wire}]
        return out


def struct(*, x: str, y: str) -> StructAccessor:
    """
    A key that reads two fields at once, named after polars' ``pl.struct``:
    ``struct(x="lon", y="lat")``. ``x`` and ``y`` name the column read on each
    axis. Bin it with ``.bin(...)``, a call in the ``Binning`` family, to give
    each group its cell of the plane:

        chart(airports).flow(
            partition(by=struct(x="longitude", y="latitude").bin(Binning.hex(radius=1)))
        ).mark(region(fill=field("longitude").count()))

    Mirrors JS ``struct({ x, y })``. A struct is a key only once it is binned.

    Args:
        x: The column read on the x axis.
        y: The column read on the y axis.
    """
    if not isinstance(x, str) or not isinstance(y, str):
        raise TypeError(
            f"struct(x=..., y=...): each is a field name, got x={x!r}, y={y!r}"
        )
    return StructAccessor({"type": "struct", "fields": {"x": x, "y": y}})


# Data utilities (for use inside derive() callbacks)


def normalize(data: List[dict], field: str) -> List[dict]:
    """
    Normalize a numeric field so values sum to 1.

    Args:
        data: List of row dicts
        field: Field name to normalize

    Returns:
        New list of dicts with field normalized
    """
    total = sum(row[field] for row in data)
    if total == 0:
        return data
    return [{**row, field: row[field] / total} for row in data]


def repeat(row: dict, field: str) -> List[dict]:
    """
    Repeat a row N times based on a numeric field value.

    Args:
        row: A single data row dict
        field: Field name containing the repeat count

    Returns:
        List of copies of the row, length = row[field]
    """
    n = int(row[field])
    return [row] * n


def kde(
    column: str, *, bandwidth: Optional[float] = None
) -> Callable[[List[dict]], List[dict]]:
    """
    A derive helper, ``derive(kde("x"))``: the rows going in are a sample of
    the column ``column``, and the one row coming out holds, in that column,
    the sample smoothed by a normal kernel, a distribution. ``field(column)``'s
    members read it: ``density()``, ``domain()``, ``cdf()``, ``quantile(p)``,
    ``median()``, ``mean()``, and ``.bin(Binning.quantiles(n))`` cuts it at its
    own quantiles. Mirrors JS ``kde(column, { bandwidth })``.

    The row also holds every other column whose value is the same in all the
    rows (a group's species, after a split by it), and nothing else. In a
    flow after a split, ``derive`` runs once per group, so each group's column
    holds its own distribution. No rows give no row. Missing values are left
    out of the sample.

    The distribution is data, ``{"type": "dist", "family": "kde", "params":
    {"values": [...], "bandwidth": ...}}``, and JS computes it.

    Args:
        column: The column of the sample's values.
        bandwidth: The standard deviation of each value's kernel, in the
            column's unit. Silverman's rule (R's ``bw.nrd0``) when omitted.
    """
    if bandwidth is not None and (
        isinstance(bandwidth, bool)
        or not isinstance(bandwidth, (int, float))
        or not math.isfinite(bandwidth)
        or not bandwidth > 0
    ):
        raise ValueError(f"kde: bandwidth must be a positive number, got {bandwidth!r}.")

    def smooth(rows: List[dict]) -> List[dict]:
        if not rows:
            return []
        first = rows[0]
        same = {
            k: v
            for k, v in first.items()
            if k != column and all(k in r and r[k] == v for r in rows)
        }
        params: Dict[str, Any] = {
            "values": [r.get(column) for r in rows if r.get(column) is not None]
        }
        if bandwidth is not None:
            params["bandwidth"] = bandwidth
        return [{**same, column: {"type": "dist", "family": "kde", "params": params}}]

    return smooth


# Mark factory functions
#
# rect / circle / ellipse / petal / text / image / polygon / blank are
# generated (packages/gofish-python/gofish/_generated.py) — pure
# kwargs-collection + wire rename, imported above. `rect()`'s generated
# signature drops the phantom `rs=`/`ts=` kwargs (they existed nowhere in JS)
# and takes one `dims={...}` escape-hatch kwarg for axis names a coordinate
# space declares (`dims={"theta": {"size": 1}}` in polar); `text()`
# drops a phantom `fontWeight=` (also nowhere in JS).


def line(children: Optional[List["Mark"]] = None, **options: Any) -> Mark:
    """Line mark: a path.

    Given ``x`` and ``y``, the shape form: ``line(x="date", y="price")``
    draws one path per group through its rows, sorted by ``x``.

    Without them, a center-mode connector (the path between mark centers),
    in three forms:
      - combinator form ``line([ref(a), ref(b)], dir="x")`` — the low-level
        connector over explicitly listed children (the drop-in for the removed
        ``connect``). ``source``/``target`` pin each endpoint to a normalized
        anchor on its bbox (Bluefish-style ``Line``) instead of the center.
      - bag form ``line(...)`` fused over the chart's own flow (in ``.mark()``
        position, or ``.layer()`` over the previous tier's marks): the split
        is inferred from the flow, or pinned with ``along="year"`` (names a
        flow tier by its ``by`` field — that tier becomes the path, every
        other grouping tier splits). A refs bag spells an explicit split
        structurally instead: ``chart(select_all(...)).flow(group(by="species"
        )).mark(line())``.
      - pairwise form ``line(from_=..., to=...)`` over rows whose ``from``/``to``
        columns hold refs (one segment per row, after :func:`resolve`).

    ``stroke_dasharray`` (e.g. ``"12"``) draws a dashed line, matching
    ``enclose``'s option of the same name.

    ``em_x``/``em_y``/``w``/``h`` are blank-fusion anchor keys: placed directly
    in ``.mark(...)`` position, ``line(...)`` elaborates to an invisible
    anchor tier (a ``blank()`` carrying just these four keys) plus this
    connector. ``line`` itself ignores them.

    The options are the generated ``_line_opts`` core's (see the docs options
    table); an unknown option raises TypeError.
    """
    kwargs = _line_opts(**options)
    if children is not None:
        return Mark("line", _children=list(children), **kwargs)
    return Mark("line", **kwargs)


def ribbon(children: Optional[List["Mark"]] = None, **options: Any) -> Mark:
    """Ribbon mark: a filled band.

    Given ``x`` (with ``h``) or ``y`` (with ``w``), the shape form:
    ``ribbon(x="date", h="count")`` draws one band per group from 0 to ``h``
    at each row's ``x``, sorted by ``x``.

    Without them, an edge-mode connector: a filled band between the facing
    edges of consecutive marks (streamgraphs, sankey ribbons), in three forms
    like :func:`line`: combinator form
    ``ribbon([ref(a), ref(b)], dir="x")`` (the low-level connector over listed
    children — drop-in for the removed ``connect``), bag form fused over the
    chart's own flow (split inferred, or pinned with ``along="year"`` — see
    :func:`line`), and pairwise form ``ribbon(from_=..., to=...)`` (one band
    per row, after :func:`resolve`).

    ``em_x``/``em_y``/``w``/``h`` are blank-fusion anchor keys: placed directly
    in ``.mark(...)`` position, ``ribbon(...)`` elaborates to an invisible
    anchor tier (a ``blank()`` carrying just these four keys) plus this
    connector. ``ribbon`` itself ignores them.

    The options are the generated ``_ribbon_opts`` core's (see the docs
    options table); an unknown option raises TypeError.
    """
    kwargs = _ribbon_opts(**options)
    if children is not None:
        return Mark("ribbon", _children=list(children), **kwargs)
    return Mark("ribbon", **kwargs)


def enclose(children: Optional[List["Mark"]] = None, **options: Any) -> Mark:
    """Enclose mark: an outline drawn around nodes, under them. The outline is
    a ``shape`` from the ``Shape`` family: the padded bounding box
    (``Shape.box(rx=..., ry=...)``, the default), the smallest ellipse around
    the members (``Shape.oval()``), the padded members with arc corners
    (``Shape.fillet(radius=...)``), or a smooth region (``Shape.blob(...)``,
    ``Shape.hull(...)``, ``Shape.spine(...)``). ``avoiding`` keeps every
    shape out of the nodes it names, ``clearance`` away.

    Three forms: combinator form ``enclose([a, c], ...)`` (fresh children are
    laid out in the box it is handed less ``padding`` on each side, with
    their baselines at its origin, which it passes up unchanged;
    ``ref(...)`` children and
    ``.relate()`` operands are enclosed where they are); bag form
    ``chart(select_all("points")).flow(group(by="species"))
    .mark(enclose(...))``, one outline per group; and flow-step form
    ``.flow(pack(by="region"), enclose(...), pack())``, an outline around
    each group's subtree, laid out with it. ``padding`` may be a field name,
    read once per group.

    The options are the generated ``_enclose_opts`` core's (see the docs
    options table); an unknown option raises TypeError.
    """
    kwargs = _enclose_opts(**options)
    if children is not None:
        return Mark("enclose", _children=list(children), **kwargs)
    return _FlowStepMark("enclose", **kwargs)


class _FlowStepMark(Mark):
    """A mark that is also a ``.flow(...)`` step: ``enclose(...)``, the bag
    form in ``.mark(...)`` and, in ``.flow(...)`` (or ``compose(...)``), a
    step around each group's subtree. Its IR is the same in both places, the
    mark's: in ``operators`` it carries the mark's modifiers (``name``,
    ``label``, ``zOrder``, ``translate``), which each group's outline takes.
    Every modifier returns a mark of the same class (``type(self)``), so a
    chain keeps the step. Mirrors JS ``withFlowStep`` (ast/marks/compose.ts).
    """


# ─── cut: slice a source shape into N clipped sub-shapes ────────────────────
# Mirrors JS `cut` from
# `packages/gofish-graphics/src/ast/graphicalOperators/cut.tsx`. The Python
# wrapper only emits the `{type:"cut", source, dir, size?, inset?}` IR node;
# extent resolution (the flexbox-style number/datum split) lives entirely on
# the JS side — see the harness/serializer. The SAME IR node serves both
# surfaces:
#   - As a chart `.mark(...)` spec → the expand-mark form (`cutMark`); a
#     field-name string `size` resolves per-row.
#   - As a combinator CHILD (a value dropped into a `Spread`/`Stack` children
#     list) → flat-expanded in place into its N slice nodes via the pure
#     `cut(source, opts)`.


class CutMark(Mark):
    """The `{type:"cut", ...}` IR node — a sliced source shape.

    Stored params live in `kwargs` (`source` is a `Mark`, `dir`/`size`/`inset`
    are plain values) so the inherited `.name()` / `.z_order()` clone path works;
    `to_dict()` serializes the source mark and drops `None` options.
    """

    _not_applicable = (
        "cut(...) cannot be applied to rows: as a combinator child it is its "
        "slices, which are nodes, not a mark."
    )

    def children(self) -> List[Any]:
        """The mark position a cut holds: its source."""
        return [self.kwargs["source"]]

    def to_dict(self, payload: "_Payload") -> dict:
        source = self.kwargs["source"]
        d: dict = {
            "type": "cut",
            "source": source.to_dict(payload),
            "dir": self.kwargs["dir"],
        }
        size = self.kwargs.get("size")
        if size is not None:
            # A field-name string passes through; a list of numbers / `datum()`
            # values passes through too — `DatumValue` IS the `{type:"datum"}`
            # wire dict, so no per-entry wiring is needed.
            d["size"] = size
        inset = self.kwargs.get("inset")
        if inset is not None:
            d["inset"] = inset
        return self._write_meta(d, payload)


def cut(
    source: "Mark",
    *,
    dir: str,
    size: Optional[Union[str, List[Union[int, float, "DatumValue"]]]] = None,
    inset: Optional[float] = None,
) -> CutMark:
    """Pure slice primitive — slice `source` into N clipped sub-shapes along
    `dir`. Mirrors JS `cut(source, { dir, size, inset? })`.

    The returned node is usable as a child (or list position) in a `Spread` /
    `Stack` combinator's children list; the JS side flat-expands it into its N
    slice nodes in place. Used inside `.mark(...)`, the same node is the
    expand-mark form.

    Args:
        source: The shape to slice (`image(...)` / `rect(...)`). Must carry an
            explicit `w` and `h`.
        dir: `"x"` or `"y"` — the axis to slice along.
        size: Slice extents along `dir`, resolved JS-side with CSS-flexbox
            semantics:
              - a field-name **string** (expand-mark form only) → per-row datum
                weights;
              - a **list** mixing raw numbers (ABSOLUTE source pixels, fixed
                "flex-basis" items) and `datum(n)` values (RELATIVE weights that
                split the remainder after the fixed items);
              - omitted → equal slices (N taken from the data length).
        inset: Pixels removed from each slice's source region (split half on each
            side along `dir`), creating a gap on every slice. Default 0.
    """
    return CutMark("cut", source=source, dir=dir, size=size, inset=inset)


# ─── offset: shift a single child by (x, y) render-pixels ───────────────────
# Mirrors the public JS `offset` operator
# (`packages/gofish-graphics/src/ast/graphicalOperators/offset.tsx`). Emits the
# `{type:"offset", x?, y?, children:[node]}` IR node the harness maps to it.


class OffsetMark(Mark):
    """The `{type:"offset", ...}` IR node — a child shifted by (x, y) pixels."""

    _not_applicable = (
        "offset(...) is a node, not a mark, as in JS, so it cannot be applied "
        "to rows. Apply its child instead: offset(rect(...)(d), x=...)."
    )

    def children(self) -> List[Any]:
        """The mark position an offset holds: its child."""
        return [self.kwargs["child"]]

    def to_dict(self, payload: "_Payload") -> dict:
        child = self.kwargs["child"]
        d: dict = {"type": "offset", "children": [child.to_dict(payload)]}
        if self.kwargs.get("x") is not None:
            d["x"] = self.kwargs["x"]
        if self.kwargs.get("y") is not None:
            d["y"] = self.kwargs["y"]
        return self._write_meta(d, payload)


def offset(
    child: "Mark",
    *,
    x: Optional[float] = None,
    y: Optional[float] = None,
) -> OffsetMark:
    """Shift a single `child` mark by `(x, y)` render-pixels without affecting
    sibling layout. Mirrors JS `offset({ x, y }, [child])`.

    Args:
        child: The mark to shift.
        x: Horizontal shift in render pixels.
        y: Vertical shift in render pixels.
    """
    return OffsetMark("offset", child=child, x=x, y=y)


class DomainSource:
    """Chart data read off a scale, made by :func:`domain`. Mirrors JS
    ``DomainSource``."""

    def __init__(self, field: str, **reading: int):
        self._field = field
        self._reading = reading

    def ticks(self, count: int = 10) -> "DomainSource":
        """About ``count`` round values inside a continuous domain."""
        return DomainSource(self._field, ticks=count)

    def sample(self, count: int) -> "DomainSource":
        """``count`` evenly spaced values of a continuous domain, 2 or more,
        both ends included."""
        return DomainSource(self._field, sample=count)

    def to_dict(self) -> Dict[str, Any]:
        return {"type": "domain", "field": self._field, **self._reading}


def domain(field: str) -> DomainSource:
    """
    Chart data read off a scale: one row per value of the scale the scope
    around the chart has for ``field``, each value under ``field``.

        chart(domain("species")).flow(spread(dir="y")).mark(...)
        chart(domain("count").ticks(3))

    Args:
        field: A key of ``scales``: a declared unit's name, or the name of a
            column in no declared unit.
    """
    return DomainSource(field)


def legend(field: str, legend: Optional[Dict[str, Any]] = None) -> Mark:
    """
    The legend of a color field, as a node to place by hand. The chart's own
    legend block does not draw it again.

        layer([plot.name("plot"), legend("species").name("key")]).relate(...)

    Args:
        field: A key of ``scales``: a declared unit's name, or the name of a
            column in no declared unit.
        legend: A member of the ``Legend`` family (``Legend.swatches(dir="x")``).
            Omitted, the one the field's ``scales`` entry states, else
            ``Legend.ramp`` for a gradient and ``Legend.swatches`` for a palette.
    """
    from ._generated import _to_wire

    if legend is None:
        return Mark("legend", field=field)
    return Mark("legend", field=field, legend=_to_wire(("ref", "Legend"), legend, "legend"))


class _Choice(dict):
    """The wire form of a ``FirstFit``."""


class FirstFit:
    """A ``first_fit([a, b, c])`` choice: the alternatives, in order. Mirrors
    JS ``firstFit`` (``packages/gofish-graphics/src/ast/choice/firstFit.ts``).

    A spec with choices stands for the straightline specs that take one
    alternative for each choice. The render draws the first whose layout
    draws nothing past its size and has no two labels overlapping; with
    several choices, the one written later gives way first. It is a value:
    it sits where its alternatives would, in a mark position, as a chart's
    options (``chart(data, first_fit([...]))``), and in the option fields
    that take one (``axes.x.label``, ``axes.x.label.angle``).
    """

    _name = None

    def __init__(self, alternatives: List[Any]) -> None:
        if len(alternatives) == 0:
            raise ValueError("first_fit: give at least one alternative")
        self.alternatives = list(alternatives)

    def children(self) -> List[Any]:
        """The mark positions a choice of marks holds: its alternatives."""
        return [a for a in self.alternatives if hasattr(a, "children")]

    def to_wire(self, write: Callable[[Any], Any]) -> dict:
        """The choice's wire form, each alternative written by ``write``."""
        return _Choice(
            type="firstFit", alternatives=[write(a) for a in self.alternatives]
        )

    def to_dict(self, payload: "_Payload") -> dict:
        """A choice in a mark position: the choice of its marks' IR."""
        return self.to_wire(lambda alt: _as_mark(alt).to_dict(payload))


def first_fit(alternatives: List[Any]) -> FirstFit:
    """A choice among ``alternatives``, tried in order: the render draws the
    first straightline spec whose layout fits its size with no two labels
    overlapping, and, when none does, the least bad, the earlier on a tie.

        chart(visits, first_fit([dict(w=360, h=180, axes=True), dict(axes=False)]))
        .mark(first_fit([rect(h="count").label("caption"), rect(h="count")]))
        chart(data, axes={"x": {"label": {"angle": first_fit([0, 45, 90])}}})

    Args:
        alternatives: The alternatives, in the order they are tried: marks,
            chart options (dicts of ``chart`` keywords), or values of an
            option field that takes a choice.
    """
    return FirstFit(list(alternatives))


def chart(
    data: Any = _PREVIOUS_LAYER_MARKS,
    choice: Optional[FirstFit] = None,
    /,
    **options: Any,
) -> ChartBuilder:
    """
    Create a new chart builder.

    Chart-level options are keyword arguments (the JS options object
    ``chart(data, { axes, coord, ... })`` becomes kwargs):

        chart(data, scales={"discrete": {"color": Color.palette("tableau10")}})
        chart(data, scales={"continuous": {"color": Color.gradient("blues")}}, coord=Coord.clock())

    Axes are a chart option (``.render(axes=...)`` can also set them, as in
    JS). ``axes`` accepts:

        axes=True                      # show both axes, titles inferred
        axes=False                     # no axes
        axes={"x": True, "y": False}   # per-dimension on/off
        axes={"x": {"title": "Year"}}  # custom title (title=False suppresses it)
        axes={"x": {"label": {"angle": 45}}}  # rotate x labels (also "side")
        axes={"x": {"label": {"align": ["center", "start"]}}}  # per-level label alignment

        chart(data, axes=True)
        chart(data, axes={"x": {"title": "Year"}, "y": True})
        chart(data, coord=Coord.clock(), axes=True)   # polar chart

    Per-operator overrides use the same shape on spread()/scatter():

        spread(by="species", dir="x", axes={"x": True, "y": False})

    The data's column types are written on the data with ``typed`` (see
    ``Unit``, ``Domain`` and ``Trait``):

        Likert = Unit(domain=Domain.discrete(LEVELS), traits=[Trait.diverging()])
        chart(typed(survey, values={"response": Likert}))
        chart(typed(ledger, values={"balance": {"name": "Balance", "unit": USD}}))

    Keys inside the per-axis dict are snake_case like every kwarg; an
    unknown key (such as the old flat ``"label_angle"``) raises TypeError
    naming the keys it takes.

    Args:
        data: Input data (rows, or rows with their column types,
            ``typed(...)``), or `ref(name)` / `select_all(name)` (or a list of
            ``select_all``s) for cross-chart layer references
        **options: Chart options as keywords — ``w``, ``h``, ``coord``,
            ``axes``, ``legend``, ``padding``, ``background``, ``scales``,
            ``effect``. Any other keyword raises TypeError.

    Returns:
        ChartBuilder instance
    """
    if choice is not None:
        if not isinstance(choice, FirstFit) or options:
            raise TypeError(
                "chart(data, choice): the second argument is a first_fit([...]) "
                "of option dicts, given instead of keyword options"
            )
        return ChartBuilder(data, _chart_options(choice))
    return ChartBuilder(data, _chart_options(options) or None)


def _chart_options(options: Union[Dict[str, Any], FirstFit]) -> Dict[str, Any]:
    """A chart's options in wire form, or those of each alternative of a
    choice of them."""
    if isinstance(options, FirstFit):
        return options.to_wire(_chart_options)
    opts = _chart_opts(**options)
    _scan_options("chart", opts, choices=True)
    return opts


# A callback, as a payload records it: the rows JS calls it with and the
# call's scope (see `_Payload`), to the reply's root and the payload the reply
# ships (see `_Payload.callback`).
_Reply = Callable[[List[Any], str], Tuple[dict, "_Payload"]]


class _Payload:
    """What one IR walk collects to ship beside the IR, wherever in the IR
    it sits (the root, a mark position, a tier of a ``.layer(...)`` chain, a
    ``.relate(...)`` clause):

    - ``tables``: the rows of each chart that has rows of its own. The
      chart's data names its table by id (``{"type": "table", "id": "t0"}``),
      and the rows travel beside the IR, keyed by that id. Ids are minted in
      walk order, and the same data object, used by two charts, is one table;
    - ``callbacks``: every Python callable the IR names by lambda id (a
      ``derive`` operator, an accessor, a mark function), recorded as the
      walk writes its id. A host registers them and answers JS's calls with
      ``answer``. A call's reply is a payload of its own, so a mark
      function's reply carries the callbacks of what it drew.

    A reply's payload has the call's ``scope`` (see ``answer``), and names
    each callback it records by the scope and its walk order rather than by
    its lambda id, which the callback's code mints afresh on every call. So
    the same call (the same partition, drawn again by a second view of the
    widget) names the same callbacks, and registering them replaces the
    ones it registered before: the registry holds one set per distinct
    call, not one per call."""

    def __init__(self, scope: Optional[str] = None) -> None:
        self.tables: Dict[str, Any] = {}
        self._ids: Dict[int, str] = {}
        self.callbacks: Dict[str, _Reply] = {}
        self._scope = scope
        self._names: Dict[str, str] = {}

    def table(self, data: Any) -> dict:
        """The data IR of a chart over ``data``: its table's id, and, for
        rows ``typed(...)``, their column types (``keys``, when declared,
        and ``values``, when any). The types are on the reference, so the
        same rows typed two ways are one table."""
        if isinstance(data, Typed):
            return {
                **self.table(data.rows),
                **({"keys": data.keys} if data.keys is not None else {}),
                **({"values": data.values} if data.values else {}),
            }
        table_id = self._ids.get(id(data))
        if table_id is None:
            table_id = f"t{len(self._ids)}"
            self._ids[id(data)] = table_id
            self.tables[table_id] = data
        return {"type": "table", "id": table_id}

    def callback(self, lambda_id: str, reply: _Reply) -> str:
        """Record the callback named ``lambda_id``; return the id for the
        IR to write: ``lambda_id`` itself, or, in a reply, its name in the
        call's scope."""
        if self._scope is not None:
            lambda_id = self._names.setdefault(
                lambda_id, f"{self._scope}.{len(self._names)}"
            )
        self.callbacks[lambda_id] = reply
        return lambda_id

    def json_tables(self) -> Dict[str, List[dict]]:
        """Each table's rows as dict rows, by id (``None`` data is no rows),
        which the document writes as JSON (``_json_value``)."""
        from .arrow_utils import to_records

        return {
            tid: [] if d is None else to_records(d)
            for tid, d in self.tables.items()
        }


def _table_reply(fn: Callable[[List[Any]], Any]) -> _Reply:
    """The callback of a ``derive`` operator: its reply's root names the
    table of the list ``fn`` returned (its rows, or any other items; see
    ``arrow_utils.to_arrow_table``)."""

    def reply(rows: List[Any], scope: str) -> Tuple[dict, "_Payload"]:
        payload = _Payload(scope)
        return payload.table(fn(rows)), payload

    return reply


def _accessor_reply(fn: Callable[[Any], Any]) -> _Reply:
    """The callback of an accessor: its reply's root names the table of
    ``fn``'s values, one per row it was called with."""
    return _table_reply(lambda rows: [fn(r) for r in rows])


def _mark_fn_reply(fn: Callable[[List[Any]], Any]) -> _Reply:
    """The callback of a mark function: its reply's root is the
    mark-position IR of what ``fn`` drew, and its payload ships that IR's
    tables and callbacks. A ref ``fn`` was handed (``_decode_input_refs``)
    and places in what it drew writes its index, which JS resolves back to
    the live ref."""

    def reply(rows: List[Any], scope: str) -> Tuple[dict, "_Payload"]:
        return _walk(fn(rows), scope)

    return reply


def _decode_input_refs(rows: Any, refs: List[Any]) -> Any:
    """The rows of a call from JS, with each ref in them as an ``_InputRef``.
    A live ``GoFishRef`` cannot cross the bridge, so JS sends each one, at any
    depth of the rows (a mark function's input item, a row's field that
    ``resolve`` filled, a paint-order callback's list of refs), as a
    ``BridgeRef``, its index in the call's refs, and ``refs[i]`` is that
    ref's datum (``encodeInputRefs`` in registry.ts). Each index is one
    node, however many times the rows hold it, so it is one ``_InputRef``.
    So ``d[0].datum`` reads as in JS (#591), and ``r["ref"]`` places the
    node ``resolve`` named."""
    from .arrow_utils import BridgeRef

    nodes = [_InputRef(i, None) for i in range(len(refs))]

    def swap(v: Any) -> Any:
        return nodes[v.index] if isinstance(v, BridgeRef) else KEEP

    # A ref's datum may hold refs of its own.
    for node, datum in zip(nodes, refs):
        node.datum = _nonfinite.walk(datum, swap)
    return _nonfinite.walk(rows, swap)


def _encode_input_refs(value: Any) -> Any:
    """``value``, a list a reply hands back, with each ``_InputRef`` in it
    as the ``BridgeRef`` JS resolves back to the live ref it was handed (a
    ``derive`` that keeps the refs ``resolve`` filled, a mark function's
    chart over such rows). Data that holds no ref is returned as it is."""
    from .arrow_utils import BridgeRef

    def swap(v: Any) -> Any:
        return BridgeRef(v.index) if isinstance(v, _InputRef) else KEEP

    return _nonfinite.walk(value, swap)


def _walk(root: Any, scope: Optional[str] = None) -> Tuple[dict, "_Payload"]:
    """``root``'s IR (a chart, a ``.layer(...)`` chain, or a mark: a root
    holds anything a mark position does), and what the walk collected
    beside it, in ``scope`` for a call's reply (see ``_Payload``)."""
    payload = _Payload(scope)
    return root.to_dict(payload), payload


def _json_value(value: Any) -> Any:
    """``value`` as an IR document's JSON holds it, by one rule for every
    part of the document (an option, a channel value, a row of a JSON
    table): a non-finite float in its tagged form (``_nonfinite``), as JS
    ``toJSON`` writes it; a numpy scalar as the Python value it stands for
    (``.item()``; a ``datetime64`` as a ``datetime``); and a date, a time or
    a datetime (a pandas ``Timestamp`` is one) as its ISO 8601 string, as
    JSON writes a JS ``Date``. Both hosts and ``to_ir()`` write every
    document through it, so a document is JSON wherever it goes."""
    np = sys.modules.get("numpy")

    def swap(v: Any) -> Any:
        if np is not None and isinstance(v, np.generic):
            item = (
                v.astype("datetime64[us]").item()
                if isinstance(v, np.datetime64)
                else v.item()
            )
            out = swap(item)
            return item if out is KEEP else out
        if isinstance(v, float):
            return encode_number(v)
        if isinstance(v, (datetime.date, datetime.time)):
            return v.isoformat()
        return KEEP

    return _nonfinite.walk(value, swap)


def _document(root: dict, tables: Dict[str, Any]) -> dict:
    """The IR document envelope around ``root`` and its ``tables``, written
    as JSON once at its top (``_json_value``), as JS ``toJSON`` writes it."""
    doc: dict = {"irVersion": 0, "ir": "gofish-frontend", "root": root}
    if tables:
        doc["tables"] = tables
    return _json_value(doc)


def _transport(root: dict, payload: "_Payload") -> dict:
    """The document a host ships: ``root`` and its tables as base64 Arrow IPC
    by id (timestamp and date columns cross as Arrow times)."""
    from .arrow_utils import b64_tables

    return _document(root, b64_tables(payload.tables))


def ir_payload(root: Any) -> Tuple[dict, Dict[str, _Reply]]:
    """What a host ships to render ``root``: its document, with the tables as
    base64 Arrow, and the callbacks the IR names, by lambda id, which the
    host answers JS's calls with (``answer``). The notebook widget and the
    parity harness's derive server are the two hosts."""
    root_ir, payload = _walk(root)
    return _transport(root_ir, payload), payload.callbacks


def answer(
    callbacks: Dict[str, _Reply], lambda_id: str, rows_b64: str, refs_b64: str
) -> dict:
    """Answer one call from JS: run the callback named ``lambda_id`` on the
    rows JS sent, with the refs they hold (``_decode_input_refs``; both base64
    Arrow), register the callbacks its reply names, and return the reply's
    document, shipped like a root's: its root (a table reference for a
    derive or an accessor, a mark-position IR for a mark function) and its
    tables as base64 Arrow, each ref in them by its index
    (``_encode_input_refs``).

    The reply's scope is the call itself, the callback and its input, so the
    callbacks a mark function's reply names are named by the call that made
    them (see ``_Payload``): the same call again replaces them, and the
    registry does not grow with each render."""
    import base64

    from .arrow_utils import arrow_to_records

    reply = callbacks.get(lambda_id)
    if reply is None:
        raise KeyError(f"no Python callback is registered as {lambda_id}")
    scope = hashlib.sha256(
        f"{lambda_id}\n{rows_b64}\n{refs_b64}".encode()
    ).hexdigest()[:16]
    rows = _decode_input_refs(
        arrow_to_records(base64.b64decode(rows_b64)),
        arrow_to_records(base64.b64decode(refs_b64)),
    )
    root, payload = reply(rows, scope)
    callbacks.update(payload.callbacks)
    payload.tables = {
        tid: _encode_input_refs(data) for tid, data in payload.tables.items()
    }
    return _transport(root, payload)


def _render_widget(
    root: Any,
    w: int,
    h: int,
    axes: Optional[Any],
    legend: Optional[Any],
    debug: bool,
    strict: bool,
):
    """Render ``root`` as a notebook widget: its document and the callbacks
    it names. The options are the JS ``.render(container, options)``
    options."""
    from .widget import GoFishChartWidget

    doc, callbacks = ir_payload(root)
    return GoFishChartWidget(
        doc=doc,
        callbacks=callbacks,
        width=w,
        height=h,
        axes=axes,
        legend=legend,
        debug=debug,
        strict=strict,
    )


class LayerBuilder(_Root):
    """A ``chart(...).layer(...)`` chain: tiers stacked in order, each offered
    the previous tier's marks as its scope (an empty ``chart()`` tier binds
    them as data). Mirrors the JS ``LayerBuilder``. The chain sits wherever a
    chart can: it renders on its own, or sits in a mark position
    (``.mark(...)``, a ``layer([...])`` child), where an empty ``chart()``
    first tier binds the rows of the partition it sits in."""

    def __init__(self, tiers: List[Any]):
        # A tier is a mark position, so it holds what one holds (`_as_mark`):
        # a callable `(data) -> mark | chart` is a mark function, as in JS.
        self.tiers = [_as_mark(tier) for tier in tiers]

    def layer(self, child: Any) -> "LayerBuilder":
        """Stack another tier; an empty ``chart()`` scope inherits the marks of
        the immediately preceding tier (see ``ChartBuilder.layer`` — the
        auto-naming/``selectAll`` wiring is JS-side, not resolved here)."""
        return LayerBuilder([*self.tiers, child])

    def children(self) -> List[Any]:
        """The mark positions a chain holds: its tiers."""
        return self.tiers

    def to_dict(self, payload: "_Payload") -> dict:
        """The chain's IR, wherever it sits: ``{"type": "layer-chain",
        "tiers": [...]}``, each tier in its mark-position form. JS rebuilds it
        through its own ``LayerBuilder``, which owns the chain's tier wiring
        and render logic (inferred axis titles, the root tier's ``axes``)."""
        return {
            "type": "layer-chain",
            "tiers": [tier.to_dict(payload) for tier in self.tiers],
        }

    def render(
        self,
        w: int = 800,
        h: int = 600,
        axes: Optional[Any] = None,
        legend: Optional[Any] = None,
        debug: bool = False,
        strict: bool = False,
    ):
        """
        Render the chain as an anywidget for Jupyter notebooks.

        The options are the JS ``.render(container, options)`` options.

        Args:
            w: Width of the whole graphic in pixels, axes and legend included
            h: Height of the whole graphic in pixels, axes and legend included
            axes: Draw axes (the JS render option ``axes``). Leave unset to
                use the root tier's own ``axes`` option.
            legend: The legend block (the JS render option ``legend``):
                ``True``, ``False``, or a dict such as
                ``{"side": "top", "title": "Catch"}``.
                Leave unset for the default; a ``chart()`` ``legend`` option
                wins over this one.
            debug: Whether to enable debug mode
            strict: Whether a note the checks find (``widget.diagnostics``),
                such as a sum of a number whose merge is not declared, is
                an error instead (the JS render option ``strict``)

        Returns:
            GoFishChartWidget instance that will display in Jupyter
        """
        return _render_widget(
            self, w=w, h=h, axes=axes, legend=legend, debug=debug, strict=strict
        )

    def save(
        self,
        path,
        w: int = 800,
        h: int = 600,
        axes: Optional[Any] = None,
        legend: Optional[Any] = None,
        debug: bool = False,
        strict: bool = False,
    ):
        """Save the chain's render to ``path`` (see ``ChartBuilder.save``)."""
        widget = self.render(
            w=w, h=h, axes=axes, legend=legend, debug=debug, strict=strict
        )
        widget.save(path)
        return widget

    def _repr_mimebundle_(self, include=None, exclude=None):
        """Auto-display in notebooks (see ChartBuilder._repr_mimebundle_)."""
        return self.render()._repr_mimebundle_(include=include, exclude=exclude)


