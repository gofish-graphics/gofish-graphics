"""Equivalent of DeclaredEnds.stories.tsx — Forward Syntax/Bar/Declared Ends.

ProfitOnRadiusRefused is exempt (see tests/.python-sync-exempt): its JS story
shows the error GoFish throws, which a Python spec cannot reproduce.
"""

from gofish import chart, Domain, field, rect, spread, typed, Unit

DAYS = [
    {"day": "Mon", "humidity": 0.42},
    {"day": "Tue", "humidity": 0.55},
    {"day": "Wed", "humidity": 0.61},
    {"day": "Thu", "humidity": 0.38},
    {"day": "Fri", "humidity": 0.47},
]

SHARE = Unit("share", domain=Domain.continuous(min=0, max=1))
HUMIDITY = typed(DAYS, values={"humidity": {"name": "Humidity", "unit": SHARE}})


def story_humidity():
    return (
        chart(HUMIDITY, w=460, h=300)
        .flow(spread(by="day", dir="x"))
        .mark(rect(h=field("humidity").mean())),
        {},
    )


def story_humidity_to_data():
    return (
        chart(
            HUMIDITY,
            w=460,
            h=300,
            scales={"share": {"domain": Domain.extent().nice()}},
        )
        .flow(spread(by="day", dir="x"))
        .mark(rect(h=field("humidity").mean())),
        {},
    )
