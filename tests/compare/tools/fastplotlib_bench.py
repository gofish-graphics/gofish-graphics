# /// script
# requires-python = ">=3.12"
# dependencies = [
#   "fastplotlib==0.7.0",
#   "rendercanvas==3.1.2",
#   "wgpu==0.33.0",
#   "numpy==2.5.3",
# ]
# ///
"""Times fastplotlib drawing one chart into an offscreen canvas.

run.ts starts it with a JSON object of what to draw. It prints one line of JSON
when it is ready to draw, then one per render. The last frame is written as raw
RGBA pixels.
"""

import json
import os
import sys
import time

# Draw without a window. fastplotlib looks for a canvas when it is imported.
os.environ["RENDERCANVAS_FORCE_OFFSCREEN"] = "1"

import fastplotlib as fpl  # noqa: E402
import numpy as np  # noqa: E402
import wgpu  # noqa: E402

job = json.loads(sys.argv[1])
chart, n, size = job["chart"], job["n"], (job["width"], job["height"])


def say(**message):
    print(json.dumps(message), flush=True)


def render(points):
    figure = fpl.Figure(size=size)
    plot = figure[0, 0]
    if chart == "scatter":
        # "simple" draws plain dots. The default draws markers with an outline.
        plot.add_scatter(
            points, mode="simple", sizes=2 * job["radius"], colors=job["color"]
        )
    else:
        for line, color in zip(points, job["lineColors"]):
            plot.add_line(line, thickness=1, colors=color)
    figure.show(autoscale=False)
    (left, right), (bottom, top) = job["xDomain"], job["yDomain"]
    plot.camera.maintain_aspect = False
    plot.camera.show_rect(left, right, bottom, top)
    # Draws the frame and reads its pixels back.
    pixels = np.asarray(figure.canvas.draw())
    figure.canvas.close()
    return pixels


t0 = time.perf_counter()
render_adapter = wgpu.gpu.request_adapter_sync(power_preference="high-performance")
columns = np.fromfile(job["file"], dtype=np.float64).reshape(-1, n)
points = columns[-2:].T.astype(np.float32)
if chart == "lines":
    points = np.split(points, len(job["lineColors"]))
prepare_ms = (time.perf_counter() - t0) * 1000

# The first figure sets the GPU device up, so it is a small one, not timed.
t0 = time.perf_counter()
render(points[:10] if chart == "scatter" else [line[:10] for line in points])
say(
    startMs=(time.perf_counter() - t0) * 1000,
    prepareMs=prepare_ms,
    adapter=render_adapter.summary,
)

# run.ts writes a line for each render that it wants.
for _ in sys.stdin:
    t0 = time.perf_counter()
    pixels = render(points)
    ms = (time.perf_counter() - t0) * 1000
    pixels.tofile(job["pixels"])
    say(ms=ms, height=pixels.shape[0], width=pixels.shape[1])
