"""Equivalent of Merges.stories.tsx — Forward Syntax/Bar/Merges.

StockStackedByMonthRefused and OneBarOfHighsRefused are exempt (see
tests/.python-sync-exempt): their JS stories show the error GoFish throws,
which a Python spec cannot reproduce.
"""

from gofish import Calendar, Cell, Merge, Trait, Unit, chart, rect, spread, stack, typed

ROWS = [
    {"warehouse": "North", "month": "2026-01", "stock": 400, "sold": 100, "price": 10},
    {"warehouse": "North", "month": "2026-02", "stock": 300, "sold": 300, "price": 12},
    {"warehouse": "North", "month": "2026-03", "stock": 350, "sold": 90, "price": 11},
    {"warehouse": "South", "month": "2026-01", "stock": 200, "sold": 50, "price": 8},
    {"warehouse": "South", "month": "2026-02", "stock": 250, "sold": 50, "price": 9},
    {"warehouse": "South", "month": "2026-03", "stock": 150, "sold": 30, "price": 8},
]

ITEMS = Unit("items", traits=[Trait.summable()])

KEYS = {
    "warehouse": {},
    "month": Cell([Calendar.year, Calendar.month]),
}


def _inventory():
    return typed(
        ROWS,
        keys=KEYS,
        values={
            "sold": ITEMS,
            "stock": {"unit": ITEMS, "merge": {"month": Merge.none("overlapping")}},
            "price": {"unit": Unit("USD"), "per": "sold"},
        },
    )


def _highs():
    return typed(
        [
            {"station": "A", "day": 1, "high": 10},
            {"station": "A", "day": 2, "high": 20},
            {"station": "B", "day": 1, "high": 22},
            {"station": "B", "day": 2, "high": 12},
        ],
        keys={"station": {}, "day": {}},
        values={
            "high": {
                "unit": Unit("°C"),
                "merge": {"day": Merge.max(), "station": Merge.mean()},
            },
        },
    )


def story_sold_stacked_by_month():
    return (
        chart(_inventory(), w=360, h=300)
        .flow(
            spread(by="warehouse", dir="x"),
            stack(by="month", dir="y"),
        )
        .mark(rect(h="sold", stroke="white", stroke_width=2)),
        {},
    )


def story_price_per_month():
    return (
        chart(_inventory(), w=360, h=300)
        .flow(spread(by="month", dir="x"))
        .mark(rect(h="price")),
        {},
    )


def story_stock_at_quarter_end():
    return (
        chart(
            typed(
                ROWS,
                keys=KEYS,
                values={"stock": {"unit": ITEMS, "merge": {"month": Merge.last()}}},
            ),
            w=300,
            h=300,
        )
        .flow(spread(by="warehouse", dir="x"))
        .mark(rect(h="stock")),
        {},
    )


def story_highest_per_station():
    return (
        chart(_highs(), w=300, h=300)
        .flow(spread(by="station", dir="x"))
        .mark(rect(h="high")),
        {},
    )
