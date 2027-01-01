"""Equivalent of Cyclic.stories.tsx — Forward Syntax/Cyclic."""

from gofish import (
    chart,
    circle,
    Color,
    Coord,
    Domain,
    fr,
    group,
    line,
    ribbon,
    scatter,
    select_all,
    Spacing,
    spread,
    stack,
    Trait,
    typed,
    Unit,
)

DEGREES = Unit(
    "°", domain=Domain.continuous(min=0, max=360), traits=[Trait.cyclic()]
)
READINGS = typed(
    [
        {"from": 350, "speed": 6},
        {"from": 10, "speed": 6},
        {"from": 100, "speed": 6},
    ],
    values={"from": {"name": "From", "unit": DEGREES}},
)


def story_wind_readings():
    return (
        chart(READINGS, w=320, h=320, coord=Coord.clock(), axes=True)
        .flow(scatter(x="from", y="speed"))
        .mark(circle(r=5, fill="#3d5a80")),
        {},
    )


BEARING = Unit(
    "bearing", domain=Domain.continuous(min=-180, max=180), traits=[Trait.cyclic()]
)


def story_wind_readings_from_south():
    readings = typed(
        [
            {"from": -10, "speed": 6},
            {"from": 10, "speed": 6},
            {"from": 100, "speed": 6},
        ],
        values={"from": BEARING},
    )
    return (
        chart(readings, w=320, h=320, coord=Coord.clock(), axes=True)
        .flow(scatter(x="from", y="speed"))
        .mark(circle(r=5, fill="#3d5a80")),
        {},
    )


SPEEDS = typed(
    [
        {"from": 20, "speed": 5},
        {"from": 75, "speed": 3},
        {"from": 130, "speed": 4},
        {"from": 190, "speed": 8},
        {"from": 240, "speed": 11},
        {"from": 285, "speed": 9},
        {"from": 335, "speed": 7},
    ],
    values={"from": {"name": "From", "unit": DEGREES}, "speed": "m/s"},
)


def story_speed_by_direction():
    return (
        chart(
            SPEEDS,
            w=320,
            h=320,
            coord=Coord.clock(),
            axes=True,
            scales={"m/s": {"domain": [0, 12]}},
        ).mark(line(x="from", y="speed", stroke="#3d5a80", stroke_width=2)),
        {},
    )


def story_speed_by_direction_straight():
    return (
        chart(
            SPEEDS,
            w=420,
            h=240,
            axes=True,
            scales={"m/s": {"domain": [0, 12]}},
        ).mark(line(x="from", y="speed", stroke="#3d5a80", stroke_width=2)),
        {},
    )


POINTS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"]
COMPASS = Unit(domain=Domain.discrete(POINTS), traits=[Trait.cyclic()])
HOURS = Unit("h", traits=[Trait.summable()])
HOURS_BY_SEASON = {
    "winter": [9, 6, 3, 2, 4, 8, 11, 12],
    "summer": [4, 5, 6, 5, 7, 9, 6, 4],
}
ROSE = typed(
    [
        {"season": season, "point": point, "hours": hours[i]}
        for season, hours in HOURS_BY_SEASON.items()
        for i, point in enumerate(POINTS)
    ],
    values={"point": COMPASS, "hours": HOURS},
)
SEASON = {"color": Color.palette({"winter": "#3d5a80", "summer": "#d98f3f"})}


def story_wind_rose():
    return (
        chart(
            ROSE,
            w=360,
            h=360,
            coord=Coord.clock(),
            axes=True,
            grid=True,
            legend=True,
            scales={"season": SEASON, "h": {"domain": [0, 12]}},
        )
        .flow(
            group(by="season"),
            spread(by="point", dir="x", spacing=Spacing.pitch(fr(1), at="middle")),
        )
        .mark(circle(y="hours", r=3.5, fill="season").name("dots"))
        .layer(
            chart(select_all("dots"))
            .flow(group(by="season"))
            .mark(line(stroke="season", stroke_width=2))
        ),
        {},
    )


TURNS = typed(
    [
        {"season": season, "from": 20 + 45 * i, "hours": hours}
        for season, by_point in HOURS_BY_SEASON.items()
        for i, hours in enumerate(by_point)
    ],
    values={"from": {"name": "From", "unit": DEGREES}, "hours": HOURS},
)


def story_stacked_ribbons():
    return (
        chart(
            TURNS,
            w=360,
            h=360,
            coord=Coord.clock(),
            axes=True,
            legend=True,
            scales={"season": SEASON},
        )
        .flow(stack(by="season", dir="y"))
        .mark(ribbon(x="from", h="hours", fill="season")),
        {},
    )
