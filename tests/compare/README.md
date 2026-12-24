# Comparison with other tools

This benchmark draws the same four charts with GoFish and with other visualization tools, on 10 thousand to 10 million rows, and times each one. All charts are static, 800 by 600 pixels, with axes.

| Chart       | What it draws                             | Rows          | Tools                                                      |
| ----------- | ----------------------------------------- | ------------- | ---------------------------------------------------------- |
| `histogram` | Counts of one number in 40 bins           | 100k, 1M, 10M | GoFish, Mosaic, Vega-Lite, Observable Plot                 |
| `density`   | Counts in 40 by 26 cells, as colors       | 100k, 1M, 5M  | GoFish, Mosaic, Vega-Lite, Observable Plot                 |
| `scatter`   | One dot of radius 2 per row, in one color | 10k, 100k, 1M | GoFish, GenomeSpy, Vega-Lite, Observable Plot, fastplotlib |
| `lines`     | 10 lines of `n / 10` points each          | 10k, 100k, 1M | GoFish, uPlot, Vega-Lite, Observable Plot, fastplotlib     |

## Running it

This folder is not part of the pnpm workspace. It has its own lockfile, so the monorepo's install stays small. It needs an install of the monorepo, to build GoFish, and [uv](https://docs.astral.sh/uv/), which installs fastplotlib when it first runs.

```bash
pnpm install # at the root of the repository
cd tests/compare
pnpm install
pnpm exec playwright install chromium
pnpm compare
```

The command is the same on Linux and on a Mac. It never opens a window. It builds GoFish and the page, then draws one chart at a time. A full run takes about 15 minutes, so close other programs first.

- `--chart`, `--tool` and `--n` limit the run, e.g., `pnpm compare --chart scatter --tool gofish --tool plot --n 100000`. Each may be repeated.
- `--skip-build` uses the build of GoFish that is already in `packages/gofish-graphics/dist`.
- `--gl` sets the graphics backend of the browser (Chrome's `--use-angle`). It is `metal` on a Mac. Elsewhere Chrome picks one.

The results are in `tests/tmp/compare/`: `results.md`, `results.json`, and in `screenshots/` one picture per tool and chart at the smallest size.

Check the `webgl` and `wgpu` lines at the top of the results before you read the times. If they say SwiftShader or llvmpipe, there was no GPU, and GenomeSpy and fastplotlib ran on the processor. Those times say little about what they do on a real GPU. On a Mac both lines should name the Apple GPU.

On a Linux machine with no GPU, fastplotlib needs a software Vulkan driver, e.g., `apt-get install mesa-vulkan-drivers`.

## What is timed

The time starts when the tool is called with its data in memory. It ends when the browser puts the first frame with the chart on the screen. The browser reports that moment itself, through the Element Timing API, so turning a large SVG into pixels is part of the time. For a canvas, the time ends when a pixel has been read back from it after that, so all of its drawing is done.

Every tool has a new browser for every chart and size. It draws once to warm up, then 5 times, or 3 times if the warmup took over 2 seconds, or once if it took over 10. The table shows the median, the fastest, and the number of samples.

After each sample, the benchmark checks that the chart is there: an SVG must have enough marks, and the picture must be colored. A chart that is empty, throws an error, runs out of memory or takes over 60 seconds is reported as failed, with the reason, and is not tried at larger sizes.

Loading the tool's code, making the data, and turning the data into the tool's own input are not part of the time. The last one is in a second table.

| Tool            | Input, ready before the time starts                               | What the time covers                                                       |
| --------------- | ----------------------------------------------------------------- | -------------------------------------------------------------------------- |
| GoFish          | An array of row objects, or an Arrow table for `gofish-arrow`     | Building the spec, layout, and drawing the SVG or the canvas               |
| Mosaic          | A table in DuckDB-WASM                                            | The queries to the database, and drawing the SVG with Observable Plot      |
| Vega-Lite       | An array of row objects                                           | Compiling the spec, running it on the rows, and drawing the canvas         |
| Observable Plot | One array per column                                              | Binning, scales, and drawing the SVG                                       |
| GenomeSpy       | One array of 32-bit floats per column                             | Setting up WebGL and its shaders, copying the data to the GPU, and drawing |
| uPlot           | One array of x values that all lines share, and one of y per line | Setting up, and drawing the canvas                                         |
| fastplotlib     | NumPy arrays of 32-bit floats                                     | Making the figure, copying the data to the GPU, drawing, and reading back  |

## What is not equal

- Mosaic's data is already loaded in its database, which a user would also wait for. The load is the `mosaic` row of the second table. Starting the database is `startMs` in `results.json`. Mosaic keeps the results of its queries, so each sample starts with an empty cache.
- `gofish` and Vega-Lite get rows. The other tools get columns, which are faster to read. `gofish-arrow` draws the same charts as `gofish` from an Apache Arrow table, except `lines`.
- GoFish draws `scatter` on a canvas, and `lines` too from 100k rows on, where a line has 5,000 points or more. `gofish-svg` draws the same two charts as SVG (`renderer: "svg"`).
- Vega-Lite draws on a canvas. It can also draw SVG, which is slower with many marks and is not measured.
- GenomeSpy's method for setting columns, `setColumns`, is marked experimental.
- GenomeSpy fades its chart in when it has loaded. The page turns that off.
- fastplotlib runs in Python and draws into memory, not in a browser, so its time has no browser in it. Importing it and setting up the GPU device are not timed. GenomeSpy sets up its WebGL context in every sample.
- The browser shows a frame at most every 16 ms, so times below about 30 ms are mostly waiting.
- GoFish draws a cell for every bin of `density`, also the empty ones. The other tools skip empty cells.
- uPlot draws only the highest and lowest points of a line in each column of pixels. The other tools draw every point.
- GoFish has two ways to write `lines`, and both are measured. `gofish` is the one its documentation recommends, `line({ x, y })`. `gofish-scatter-line` places every row with `scatter` and connects the places with `line()`.
- GoFish works its axes out from the data. The other tools are told the domains, except where the domain is a count.

All tools get the same numbers. `data.ts` makes them from a fixed seed and writes them to a file, which the page and the Python script read. The bins are 2.5 wide and start at 0 in every tool. The versions are pinned in `package.json` and `tools/fastplotlib_bench.py`. Playwright is pinned to the version that the rest of the repository uses, so that both use one browser.
