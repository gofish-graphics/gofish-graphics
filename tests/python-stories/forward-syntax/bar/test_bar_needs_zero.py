"""Equivalent of BarNeedsZero.stories.tsx — Forward Syntax/Bar/Bar Needs Zero.

BarFromZeroRefused is exempt (see tests/.python-sync-exempt): its JS story
shows the error GoFish throws, which a Python spec cannot reproduce.
"""

from gofish import chart, spread, rect, Unit, Trait, typed

DAYS = [
    {"day": "Mon", "low": 4, "high": 13},
    {"day": "Tue", "low": 7, "high": 18},
    {"day": "Wed", "low": 9, "high": 16},
    {"day": "Thu", "low": -2, "high": 8},
    {"day": "Fri", "low": 1, "high": 12},
]

CELSIUS = Unit("°C", traits=[Trait.point()])


def story_low_to_high():
    return (
        chart(typed(DAYS, values={"low": CELSIUS, "high": CELSIUS}), w=460, h=300)
        .flow(spread(by="day", dir="x"))
        .mark(rect(y="low", y2="high")),
        {},
    )
