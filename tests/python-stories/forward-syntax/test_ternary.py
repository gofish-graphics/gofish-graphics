"""Equivalent of Ternary.stories.tsx — Forward Syntax/Ternary."""

from gofish import chart, circle, polygon, scatter, text, Color, Coord
from python_stories.data import SOIL_CLASSES, SOIL_SAMPLES


def story_scatter():
    return (
        chart(SOIL_SAMPLES, coord=Coord.ternary(), axes=True, grid=True, w=420, h=380)
        .flow(scatter(dims={"a": "clay", "b": "sand", "c": "silt"}))
        .mark(circle(r=3, fill="texture")),
        {},
    )


_TEXTURE_COLORS = {
    "clay": "#e8c4a0",
    "sandy clay": "#f3d9b1",
    "silty clay": "#dcc7e6",
    "sandy clay loam": "#f7e3a3",
    "clay loam": "#d9e3b0",
    "silty clay loam": "#c8dcea",
    "loam": "#e2efc8",
    "silt loam": "#cfe6d6",
    "silt": "#bfe0e0",
    "sandy loam": "#fbeec6",
    "loamy sand": "#fdf3d8",
    "sand": "#fff7e6",
}


def story_soil_texture():
    at = {"a": "clay", "b": "sand", "c": "silt"}
    return (
        chart(
            SOIL_CLASSES,
            coord=Coord.ternary(),
            axes={
                "a": {"title": "Clay (%)"},
                "b": {"title": "Sand (%)"},
                "c": {"title": "Silt (%)"},
            },
            grid=True,
            scales={"discrete": {"color": Color.palette(_TEXTURE_COLORS)}},
            legend=False,
            w=600,
            h=540,
        )
        .mark(
            polygon(
                points="ring",
                fill="texture",
                stroke="#999",
                stroke_width=1,
                opacity=0.85,
            )
        )
        .layer(
            chart(SOIL_CLASSES)
            .flow(scatter(by="texture", dims=at))
            .mark(text(text="texture", font={"size": 10}, fill="#555"))
        )
        .layer(
            chart(SOIL_SAMPLES)
            .flow(scatter(dims=at))
            .mark(circle(r=2.5, fill="#333"))
        ),
        {},
    )
