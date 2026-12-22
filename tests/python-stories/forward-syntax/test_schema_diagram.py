"""Equivalent of SchemaDiagram.stories.tsx — Forward Syntax/Schema Diagram."""

from gofish import (
    Curve,
    chart,
    flow,
    line,
    rect,
    resolve,
    select_all,
    spread,
)

# A shop's tables, each { table, depth, columns: [name, type] }.
TABLES = [
    {
        "table": "payments",
        "depth": 0,
        "columns": [
            ("id", "int"),
            ("order_id", "int"),
            ("amount", "decimal"),
            ("paid_at", "timestamp"),
        ],
    },
    {
        "table": "order_items",
        "depth": 0,
        "columns": [
            ("id", "int"),
            ("order_id", "int"),
            ("product_id", "int"),
            ("quantity", "int"),
            ("unit_price", "decimal"),
        ],
    },
    {
        "table": "orders",
        "depth": 1,
        "columns": [
            ("id", "int"),
            ("customer_id", "int"),
            ("status", "text"),
            ("ordered_at", "timestamp"),
        ],
    },
    {
        "table": "products",
        "depth": 1,
        "columns": [
            ("id", "int"),
            ("category_id", "int"),
            ("name", "text"),
            ("price", "decimal"),
        ],
    },
    {
        "table": "customers",
        "depth": 2,
        "columns": [
            ("id", "int"),
            ("name", "text"),
            ("email", "text"),
            ("city", "text"),
        ],
    },
    {
        "table": "categories",
        "depth": 2,
        "columns": [("id", "int"), ("name", "text")],
    },
]

# One row per column: { key, table, depth, column, type }.
COLUMNS = [
    {
        "key": f"{t['table']}.{column}",
        "table": t["table"],
        "depth": t["depth"],
        "column": column,
        "type": type_,
    }
    for t in TABLES
    for column, type_ in t["columns"]
]

FOREIGN_KEYS = [
    {"from": "payments.order_id", "to": "orders.id"},
    {"from": "order_items.order_id", "to": "orders.id"},
    {"from": "order_items.product_id", "to": "products.id"},
    {"from": "orders.customer_id", "to": "customers.id"},
    {"from": "products.category_id", "to": "categories.id"},
]


def story_shop():
    header = rect(w=190, h=30, fill="#33475b").label(
        "table",
        placement="inset-left",
        offset=12,
        font={"size": 14, "weight": 600},
    )
    row = (
        rect(w=190, h=26, fill="#eef2f6")
        .anchors(
            in_=flow().anchor(at="x-start", alignment="middle"),
            out=flow().anchor(at="x-end", alignment="middle"),
        )
        .label("column", placement="inset-left", offset=12, font={"size": 13})
        .label(
            "type",
            placement="inset-right",
            offset=12,
            font={"size": 12},
            color="#8291a1",
        )
        .name("columns")
    )
    cols = select_all("columns")

    return (
        chart(COLUMNS, axes=False)
        .flow(
            spread(by="depth", dir="x", spacing=110, alignment="middle"),
            spread(by="table", dir="y", spacing=36),
        )
        .mark(
            spread(
                [
                    header,
                    chart(axes=False)
                    .flow(spread(by="column", dir="y", spacing=1))
                    .mark(row),
                ],
                dir="y",
                spacing=1,
            )
        )
        .layer(
            chart(FOREIGN_KEYS)
            .flow(
                resolve(["from"], from_=cols, anchors="out", key="key"),
                resolve(["to"], from_=cols, anchors="in", key="key"),
            )
            .mark(
                line(
                    from_="from",
                    to="to",
                    curve=Curve.bezier(),
                    stroke="#e07a3f",
                    stroke_width=2,
                )
            )
        ),
        {"w": 800, "h": 340},
    )
