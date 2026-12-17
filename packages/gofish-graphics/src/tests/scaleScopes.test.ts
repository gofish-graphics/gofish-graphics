/**
 * Scale scopes (`chart({ scales })`): a chart that makes a unit
 * "independent" fits that unit's domain over its own marks. Small figures
 * rendered to a display list, checking where the marks land.
 *
 * Run: `tsx src/tests/scaleScopes.test.ts` (wired as
 * `pnpm test:scale-scopes`).
 */
import {
  chart,
  spread,
  stack,
  scatter,
  rect,
  circle,
  Color,
  join,
  layer,
  line,
  selectAll,
  Pattern,
  datum,
  typed,
  field,
  Domain,
  Unit,
  Trait,
} from "../lib";
import type { TypedOptions } from "../lib";
import { check, items, report } from "./testHelpers";
import { GoFishNode } from "../ast/_node";
import { createGradientScale } from "../ast/colorSchemes";

declare const process: { exit(code: number): never };

const rain = [
  { station: "A", quarter: "Q1", rain: 80, temp: 10 },
  { station: "A", quarter: "Q2", rain: 40, temp: 20 },
  { station: "C", quarter: "Q1", rain: 8, temp: 12 },
  { station: "C", quarter: "Q2", rain: 4, temp: 24 },
];

const fills = (dl: any, fill: string) =>
  items(dl).filter((i: any) => i.style?.fill === fill) as any[];

/** Bars of one station per panel, each panel a nested chart with `opts`. */
const panels = (opts: object) =>
  chart(rain, { h: 160 })
    .flow(spread({ by: "station", dir: "x" }))
    .mark((d: typeof rain) =>
      chart(d, opts)
        .flow(spread({ by: "quarter", dir: "x" }))
        .mark(rect({ h: "rain", fill: d[0].station === "A" ? "a" : "c" }))
    );

async function main() {
  // Shared (the default): one rain domain, so C's bars are a tenth of A's.
  {
    const dl = await panels({}).toDisplayList({ w: 300, h: 220 });
    const [a] = fills(dl, "a");
    const [c] = fills(dl, "c");
    check(
      "shared: the panels share one rain domain",
      Math.abs(c.h / a.h - 8 / 80) < 1e-6,
      { a: a.h, c: c.h }
    );
  }

  // Independent: each panel fits rain over its own bars, so each panel's
  // tallest bar fills it, and the two tallest bars are the same height.
  for (const opts of [
    { scales: "independent" },
    { scales: { rain: { domain: "independent" } } },
  ]) {
    const dl = await panels(opts).toDisplayList({ w: 300, h: 220 });
    const a = fills(dl, "a");
    const c = fills(dl, "c");
    const name = JSON.stringify(opts.scales);
    check(
      `independent ${name}: each panel's tallest bar is as tall`,
      Math.abs(
        Math.max(...a.map((r) => r.h)) - Math.max(...c.map((r) => r.h))
      ) < 1e-6,
      { a: a.map((r) => r.h), c: c.map((r) => r.h) }
    );
    check(
      `independent ${name}: a panel keeps its own proportions`,
      Math.abs(c[1].h / c[0].h - 4 / 8) < 1e-6,
      c.map((r) => r.h)
    );
  }

  // A key splits by unit: owning rain leaves temp shared, so the x positions
  // of temp agree across the panels while rain is fit per panel.
  {
    const dl = await chart(rain, { w: 400, h: 160 })
      .flow(spread({ by: "station", dir: "x" }))
      .mark((d: typeof rain) =>
        chart(d, { scales: { rain: { domain: "independent" } } })
          .flow(scatter({ by: "quarter", x: "temp", y: "rain" }))
          .mark(circle({ r: 2, fill: d[0].station === "A" ? "a" : "c" }))
      )
      .toDisplayList({ w: 400, h: 200 });
    const a = fills(dl, "a");
    const c = fills(dl, "c");
    const ys = (cs: any[]) => cs.map((p) => p.cy ?? p.y);
    const xs = (cs: any[]) => cs.map((p) => p.cx ?? p.x);
    // Each panel's rain spans its own height: the low and high points sit
    // the same distance apart in both panels.
    const span = (v: number[]) => Math.abs(v[0] - v[1]);
    check(
      "owned rain: each panel fits its own rain",
      Math.abs(span(ys(a)) - span(ys(c))) < 1e-6,
      { a: ys(a), c: ys(c) }
    );
    // temp is shared: the step from temp 10 to 20 in A is the step from 12
    // to 24 in C scaled by 10/12.
    const dxA = xs(a)[1] - xs(a)[0];
    const dxC = xs(c)[1] - xs(c)[0];
    check(
      "owned rain: temp stays shared across the panels",
      Math.abs(dxC / dxA - 12 / 10) < 1e-6,
      { dxA, dxC }
    );
  }

  // A key that names no unit is a loud error naming the key and the units.
  {
    let message = "";
    try {
      await panels({
        scales: { snow: { domain: "independent" } },
      }).toDisplayList({
        w: 300,
        h: 220,
      });
    } catch (e: any) {
      message = String(e.message);
    }
    check(
      "unknown key: the error names the key and the units",
      message.includes('"snow"') && message.includes('"rain"'),
      message
    );
    // A column the panels only split by has no scale to own, and the error
    // says what can be owned.
    let ordinal = "";
    try {
      await chart(rain, { w: 300, h: 140 })
        .flow(spread({ by: "station", dir: "x" }))
        .mark(
          chart({ scales: { quarter: { domain: "independent" } } })
            .flow(spread({ by: "quarter", dir: "x" }))
            .mark(rect({ h: "rain" }))
        )
        .toDisplayList();
    } catch (e: any) {
      ordinal = String(e.message);
    }
    check(
      "a key that names only a split column: the error says what can be owned",
      ordinal.includes('"quarter"') &&
        ordinal.includes("continuous position or size") &&
        ordinal.includes("color"),
      ordinal
    );
  }

  // The root's `scales` is checked like a nested chart's: an unknown key is
  // an error, and "independent" owns nothing the root does not own already.
  {
    const root = (scales: any) =>
      chart(rain, { w: 300, h: 140, scales })
        .flow(spread({ by: "station", dir: "x" }))
        .mark(rect({ h: "rain" }))
        .toDisplayList({ axes: false });
    let message = "";
    try {
      await root({ snow: { domain: "independent" } });
    } catch (e: any) {
      message = String(e.message);
    }
    check(
      "root: an unknown key is an error",
      message.includes('"snow"') && message.includes('"rain"'),
      message
    );
    const drawn = async (scales: any) =>
      JSON.stringify(items(await root(scales)), (k, v) =>
        k === "id" ? undefined : v
      );
    const same = (await drawn("independent")) === (await drawn(undefined));
    check('root: "independent" draws what the default draws', same);
  }

  // #1422: sibling charts that each state one gradient share one extent,
  // whatever order they are drawn in.
  {
    const blues = Color.gradient(["#ffffff", "#0000ff"]);
    const panel = (s: string) =>
      chart(
        rain.filter((d) => d.station === s),
        { w: 60, h: 60, scales: { continuous: { color: blues } } }
      )
        .flow(spread({ by: "quarter", dir: "x" }))
        .mark(rect({ h: "rain", fill: "rain" }));
    const colors = async (order: string[]) => {
      const dl = await spread(
        { dir: "x", spacing: 10 },
        order.map(panel)
      ).toDisplayList({ w: 200, h: 140 });
      const byRain = new Map<number, string>();
      // The bars: the legend's strip and ticks carry rows of rain too.
      for (const i of items(dl) as any[])
        if (i.kind === "rect" && i.datum?.[0]?.station !== undefined)
          byRain.set(i.datum[0].rain, i.style?.fill);
      return byRain;
    };
    const cFirst = await colors(["C", "A"]);
    const aFirst = await colors(["A", "C"]);
    check(
      "#1422: the colors do not depend on the order of the charts",
      [...cFirst].every(([r, c]) => aFirst.get(r) === c),
      { cFirst: [...cFirst], aFirst: [...aFirst] }
    );
    // The bars occupy 0 to their rain, so the one domain of rain starts at
    // 0 (one domain per field).
    const over = createGradientScale(blues, [0, 80]);
    check(
      "#1422: the extent spans every chart and the bars' 0, 0 to 80",
      cFirst.get(4) === over(4) && cFirst.get(80) === "#0000ff",
      [...cFirst]
    );
  }

  // A circle of `r` is `2r` across, so its keyed width holds twice its
  // value: the gradient reads it back in the field's values, and the
  // largest circle takes the end stop.
  {
    const ramp = Color.gradient(["#000000", "#ffffff"]);
    const dl = await chart(
      [
        { k: "a", v: 10 },
        { k: "b", v: 50 },
      ],
      { w: 200, h: 120, axes: false, scales: { v: { color: ramp } } }
    )
      .flow(spread({ by: "k", dir: "x" }))
      .mark(circle({ r: "v", fill: "v" }))
      .toDisplayList({ legend: false });
    const fillOf = (v: number) =>
      (items(dl) as any[]).find((i) => i.datum?.[0]?.v === v)?.style?.fill;
    check(
      "a circle's radius and fill over one field: 0 to 50, not 0 to 100",
      fillOf(50) === "#ffffff" &&
        fillOf(10) === createGradientScale(ramp, [0, 50])(10),
      [fillOf(10), fillOf(50)]
    );
  }

  // An independent color: each chart maps temp over its own extent.
  {
    const dl = await chart(rain, {
      scales: { continuous: { color: Color.gradient(["#ffffff", "#0000ff"]) } },
    })
      .flow(spread({ by: "station", dir: "y" }))
      .mark(
        chart({ scales: { temp: { domain: "independent" } } })
          .flow(spread({ by: "quarter", dir: "x" }))
          .mark(rect({ w: 10, h: 10, fill: "temp" }))
      )
      .toDisplayList({ w: 100, h: 160 });
    // The marks: the legend's strip and ticks carry rows of temp too.
    const fillOf = (temp: number) =>
      (items(dl) as any[]).find(
        (i) => i.datum?.[0]?.station !== undefined && i.datum[0].temp === temp
      )?.style?.fill;
    check(
      "independent color: each chart's lowest and highest temp end the gradient",
      fillOf(10) === "#ffffff" &&
        fillOf(20) === "#0000ff" &&
        fillOf(12) === "#ffffff" &&
        fillOf(24) === "#0000ff",
      [10, 20, 12, 24].map(fillOf)
    );
  }

  // Sized glyphs placed at datums share one domain, as panels do, and a
  // glyph that owns its unit fits it over its own bars.
  {
    const places = [
      { station: "A", east: 10, north: 10 },
      { station: "C", east: 90, north: 90 },
    ];
    const glyphs = (opts: object) =>
      chart(places, { w: 300, h: 200 })
        .flow(scatter({ by: "station", x: "east", y: "north" }))
        .mark(
          chart({ w: 40, h: 40, axes: false, ...opts })
            .flow(
              join(rain, { on: "station" }),
              spread({ by: "quarter", dir: "x" })
            )
            .mark(rect({ h: "rain" }))
        )
        .toDisplayList();
    // The first bar of a station's glyph.
    const bar = (dl: any, station: string) =>
      (items(dl) as any[]).find(
        (i) => i.kind === "rect" && i.datum?.[0]?.station === station
      );
    const shared = await glyphs({});
    const a = bar(shared, "A");
    const c = bar(shared, "C");
    check(
      "glyphs at datums share one domain: C's bars are a tenth of A's",
      Math.abs(c.h / a.h - 8 / 80) < 1e-6 && Math.abs(a.h - 40) < 1e-6,
      { a: a.h, c: c.h }
    );
    const own = await glyphs({ scales: { rain: { domain: "independent" } } });
    check(
      "a glyph that owns rain fills its 40 px with its own tallest bar",
      Math.abs(bar(own, "A").h - 40) < 1e-6 &&
        Math.abs(bar(own, "C").h - 40) < 1e-6,
      [bar(own, "A").h, bar(own, "C").h]
    );
  }

  // A glyph's stated size is its box whatever its marks cover, so glyphs at
  // one datum height stand on one baseline: a dry station's short bars sit
  // at the bottom of its box, not centered on the datum.
  {
    const level = [
      { station: "A", east: 10, north: 50 },
      { station: "C", east: 90, north: 50 },
    ];
    for (const opts of [{}, { scales: { rain: { domain: "independent" } } }]) {
      const dl = await chart(level, { w: 300, h: 200 })
        .flow(scatter({ by: "station", x: "east", y: "north" }))
        .mark(
          chart({ w: 40, h: 40, axes: false, ...opts })
            .flow(
              join(rain, { on: "station" }),
              spread({ by: "quarter", dir: "x" })
            )
            .mark(rect({ h: "rain" }))
        )
        .layer(
          chart([
            { east: 0, north: 0 },
            { east: 100, north: 100 },
          ])
            .flow(scatter({ x: "east", y: "north" }))
            .mark(rect({ w: 0, h: 0 }))
        )
        .toDisplayList();
      const bottoms = (items(dl) as any[])
        .filter((i) => i.kind === "rect" && i.datum?.[0]?.quarter)
        .map((r) => r.y + r.h);
      check(
        `glyphs at one height stand on one baseline (${JSON.stringify(opts)})`,
        bottoms.length === 4 &&
          bottoms.every((b) => Math.abs(b - bottoms[0]) < 1e-6),
        bottoms
      );
    }
  }

  // A nested chart that owns a color scale draws its own legend beside
  // itself, unless its `legend` turns color off.
  {
    const legends = async (legend: boolean | undefined) => {
      const dl = await chart(rain, { w: 300, h: 140 })
        .flow(spread({ by: "station", dir: "x" }))
        .mark(
          chart({
            scales: {
              quarter: {
                domain: "independent",
                color: Color.palette("tableau10"),
              },
            },
            axes: false,
            ...(legend === undefined ? {} : { legend }),
          })
            .flow(spread({ by: "quarter", dir: "x" }))
            .mark(rect({ h: "rain", fill: "quarter" }))
        )
        .toDisplayList({ axes: false });
      return (items(dl) as any[]).filter(
        (i) => i.kind === "text" && i.text === "Q1"
      ).length;
    };
    check(
      "a nested owner of a color scale draws its own legend",
      (await legends(undefined)) === 2,
      await legends(undefined)
    );
    check(
      "legend: false on the nested chart turns it off",
      (await legends(false)) === 0,
      await legends(false)
    );
    // The render's `legend: false` turns off every legend under it.
    const q1s = (dl: any) =>
      (items(dl) as any[]).filter((i) => i.kind === "text" && i.text === "Q1")
        .length;
    const offAtRoot = await chart(rain, { w: 300, h: 140 })
      .flow(spread({ by: "station", dir: "x" }))
      .mark(
        chart({ scales: { quarter: { domain: "independent" } }, axes: false })
          .flow(spread({ by: "quarter", dir: "x" }))
          .mark(rect({ h: "rain", fill: "quarter" }))
      )
      .toDisplayList({ axes: false, legend: false });
    check(
      "legend: false on the render turns off a nested owner's legend",
      q1s(offAtRoot) === 0,
      q1s(offAtRoot)
    );
    // A layer that owns a color scale has a `legend` option, as a chart has.
    const layers = (legend?: boolean) =>
      spread(
        { dir: "x", spacing: 20 },
        ["A", "C"].map((s) =>
          layer(
            {
              scales: "independent",
              axes: false,
              ...(legend === undefined ? {} : { legend }),
            },
            [
              chart(rain.filter((d) => d.station === s))
                .flow(spread({ by: "quarter", dir: "x" }))
                .mark(rect({ h: "rain", fill: "quarter" })),
            ]
          )
        )
      ).toDisplayList({ w: 300, h: 140, axes: false });
    check(
      "a layer that owns a color scale draws its legend",
      q1s(await layers()) === 2,
      q1s(await layers())
    );
    check(
      "legend: false on the layer turns it off",
      q1s(await layers(false)) === 0,
      q1s(await layers(false))
    );
  }

  // Two levels of owners: a mark's color is mapped by the scale of the
  // nearest chart around it that owns its column, past a chart between
  // them that owns another unit.
  {
    const dl = await chart(rain, { w: 300, h: 160 })
      .flow(spread({ by: "station", dir: "x" }))
      .mark(
        chart({
          scales: {
            temp: {
              domain: "independent",
              color: Color.gradient(["#ffffff", "#0000ff"]),
            },
          },
        })
          .flow(spread({ by: "quarter", dir: "x" }))
          .mark(
            chart({ scales: { rain: { domain: "independent" } } }).mark(
              rect({ h: "rain", fill: "temp" })
            )
          )
      )
      .toDisplayList();
    // The marks: the legend's strip and ticks carry rows of temp too.
    const fillOf = (temp: number) =>
      (items(dl) as any[]).find(
        (i) =>
          i.kind === "rect" &&
          i.datum?.[0]?.station !== undefined &&
          i.datum[0].temp === temp
      )?.style?.fill;
    check(
      "two levels of owners: the outer owner's gradient colors the marks",
      fillOf(10) === "#ffffff" &&
        fillOf(20) === "#0000ff" &&
        fillOf(12) === "#ffffff" &&
        fillOf(24) === "#0000ff",
      [10, 20, 12, 24].map(fillOf)
    );
  }

  // A chart that owns a scale but is given no size on that axis still maps
  // its data, as the same chart without `scales` does.
  {
    const dl = await chart(rain)
      .flow(spread({ by: "station", dir: "x" }))
      .mark(
        chart({ scales: { rain: { domain: "independent" } } })
          .flow(spread({ by: "quarter", dir: "x" }))
          .mark(rect({ h: "rain" }))
      )
      .toDisplayList();
    const h = (r: number) =>
      (items(dl) as any[]).find(
        (i) => i.kind === "rect" && i.datum?.[0]?.rain === r
      )?.h;
    check(
      "an owner with no size maps its data: each panel keeps its proportions",
      Math.abs(h(40) / h(80) - 0.5) < 1e-6 &&
        Math.abs(h(4) / h(8) - 0.5) < 1e-6 &&
        Math.abs(h(80) - h(8)) < 1e-6,
      [80, 40, 8, 4].map(h)
    );
  }

  // Glyphs at datums of an axis that maps their unit share one domain of
  // it, as glyphs over an axis of another unit do.
  {
    const places = [
      { station: "A", east: 10, rain: 2 },
      { station: "C", east: 90, rain: 20 },
    ];
    const dl = await chart(places, { w: 300, h: 200 })
      .flow(scatter({ by: "station", x: "east", y: "rain" }))
      .mark(
        chart({ w: 40, h: 40, axes: false })
          .flow(
            join(rain, { on: "station" }),
            spread({ by: "quarter", dir: "x" })
          )
          .mark(rect({ h: "rain" }))
      )
      .toDisplayList();
    const bar = (station: string) =>
      (items(dl) as any[]).find(
        (i) =>
          i.kind === "rect" &&
          i.datum?.[0]?.station === station &&
          i.datum?.[0]?.quarter === "Q1"
      );
    const a = bar("A");
    const c = bar("C");
    check(
      "glyphs over an axis of their unit share one domain: C's bars are a tenth of A's",
      Math.abs(c.h / a.h - 8 / 80) < 1e-6,
      { a: a.h, c: c.h }
    );
  }

  // Sibling charts that state different gradients on different columns:
  // each gradient maps only the values of the column it reaches, over that
  // column's extent.
  {
    const d = [
      { quarter: "Q1", rain: 4, pop: 1e6 },
      { quarter: "Q2", rain: 80, pop: 9e6 },
    ];
    const dl = await spread({ dir: "x", spacing: 10 }, [
      chart(d, {
        w: 60,
        h: 60,
        scales: {
          continuous: { color: Color.gradient(["#eeeeff", "#0000ff"]) },
        },
      })
        .flow(spread({ by: "quarter", dir: "x" }))
        .mark(rect({ h: 20, fill: "rain" })),
      chart(d, {
        w: 60,
        h: 60,
        scales: {
          continuous: { color: Color.gradient(["#ffeeee", "#ff0000"]) },
        },
      })
        .flow(spread({ by: "quarter", dir: "x" }))
        .mark(rect({ h: 20, fill: "pop" })),
    ]).toDisplayList({ w: 200, h: 100 });
    const fills = (items(dl) as any[])
      .filter((i) => i.kind === "rect" && i.datum?.[0]?.quarter !== undefined)
      .map((i) => i.style?.fill);
    check(
      "sibling gradients on different columns: each maps its own column",
      JSON.stringify(fills) ===
        JSON.stringify(["#eeeeff", "#0000ff", "#ffeeee", "#ff0000"]),
      fills
    );
  }

  // The keys of `scales` are checked once per spec, over every instance
  // of it: a glyph drawn at a station with no rows has no mark, and the
  // spec's other instances read the scale it names. A key no instance
  // reads is still an error.
  {
    const places = [
      { station: "A", east: 10, north: 10 },
      { station: "C", east: 50, north: 50 },
      { station: "D", east: 90, north: 90 },
    ];
    const glyphs = (scales: object) =>
      chart(places, { w: 300, h: 200 })
        .flow(scatter({ by: "station", x: "east", y: "north" }))
        .mark(
          chart({ w: 40, h: 40, axes: false, scales })
            .flow(
              join(rain, { on: "station" }),
              spread({ by: "quarter", dir: "x" })
            )
            .mark(rect({ h: "rain" }))
        )
        .toDisplayList();
    let message = "";
    let bars = 0;
    try {
      bars = items(await glyphs({ rain: { domain: "independent" } })).filter(
        (i) => i.kind === "rect" && i.datum?.[0]?.rain !== undefined
      ).length;
    } catch (e: any) {
      message = String(e.message);
    }
    check(
      "an instance with no rows: the spec's key is checked over every instance",
      message === "" && bars === 4,
      { message, bars }
    );
    let typo = "";
    try {
      await glyphs({ snow: { domain: "independent" } });
    } catch (e: any) {
      typo = String(e.message);
    }
    check(
      "an instance with no rows: a key no instance reads is still an error",
      typo.includes('"snow"') && typo.includes('"rain"'),
      typo
    );
    // Every instance empty: the key names no scale under the spec.
    let empty = "";
    try {
      await chart(places, { w: 300, h: 200 })
        .flow(scatter({ by: "station", x: "east", y: "north" }))
        .mark(
          chart({
            w: 40,
            h: 40,
            axes: false,
            scales: { rain: { domain: "independent" } },
          })
            .flow(
              join(
                rain.filter(() => false),
                { on: "station" }
              ),
              spread({ by: "quarter", dir: "x" })
            )
            .mark(rect({ h: "rain" }))
        )
        .toDisplayList();
    } catch (e: any) {
      empty = String(e.message);
    }
    check(
      "every instance empty: the key is an error",
      empty.includes('"rain"') && empty.includes("no scale under it"),
      empty
    );
  }

  // A root `layer`'s unknown key is reported as a layer's.
  {
    let message = "";
    try {
      await layer({ scales: { snow: { domain: "independent" } } }, [
        chart(rain)
          .flow(spread({ by: "quarter", dir: "x" }))
          .mark(rect({ h: "rain" })),
      ]).toDisplayList({ w: 100, h: 100 });
    } catch (e: any) {
      message = String(e.message);
    }
    check(
      "a root layer's unknown key names the layer",
      message.startsWith("layer:"),
      message
    );
  }

  // A connector that takes its color from marks inside a chart that owns
  // their color scale draws in the color those marks are drawn in: a
  // value is mapped by the scale it was bound to where it was read.
  {
    const dl = await chart(rain, { w: 300, h: 160 })
      .flow(spread({ by: "station", dir: "x" }))
      .mark(
        chart({ scales: "independent", axes: false })
          .flow(spread({ by: "quarter", dir: "x" }))
          .mark(rect({ h: "rain", fill: "quarter" }).name("bars"))
      )
      .layer(chart(selectAll("bars")).mark(line()))
      .toDisplayList({ axes: false, legend: false });
    const strokes = (items(dl) as any[])
      .filter((i) => i.kind === "path")
      .map((i) => i.style?.stroke);
    const q1 = (items(dl) as any[]).find(
      (i) => i.kind === "rect" && i.datum?.[0]?.quarter === "Q1"
    )?.style?.fill;
    check(
      "a connector borrows the color its first mark is drawn in",
      strokes.length > 0 && strokes.every((s) => s === q1),
      { strokes, q1 }
    );
  }

  // A mark whose only data paint is its stroke stands for that stroke: its
  // default fill is a role, written by hand, not data.
  {
    const dl = await chart(
      [
        { k: "a", s: "x" },
        { k: "b", s: "y" },
      ],
      {
        w: 300,
        h: 160,
        scales: { s: { color: Color.palette({ x: "red", y: "blue" }) } },
      }
    )
      .flow(spread({ by: "k", dir: "x" }))
      .mark(circle({ r: 4, stroke: "s" }).name("outlined"))
      .layer(chart(selectAll("outlined")).mark(line()))
      .toDisplayList({ axes: false, legend: false });
    const strokes = (items(dl) as any[])
      .filter((i) => i.kind === "path")
      .map((i) => i.style?.stroke);
    check(
      "a connector borrows a mark's data stroke over its default fill",
      strokes.length > 0 && strokes.every((s) => s === "red"),
      strokes
    );
  }

  // Every data-valued paint takes part in the color pass: a stroke on
  // another column than the fill is mapped by a scale of its own column.
  {
    const dl = await chart(rain, {
      w: 200,
      h: 100,
      scales: { continuous: { color: Color.gradient(["#ffffff", "#0000ff"]) } },
    })
      .flow(spread({ by: "quarter", dir: "x" }))
      .mark(rect({ h: "temp", fill: "temp", stroke: "rain" }))
      .toDisplayList({ legend: false });
    // One bar per quarter: Q1 is the wetter, Q2 the drier. Rain is drawn
    // only as a stroke, so its gradient runs over its own values.
    const strokeOf = (q: string) =>
      (items(dl) as any[]).find(
        (i) => i.kind === "rect" && i.datum?.[0]?.quarter === q
      )?.style?.stroke;
    check(
      "a stroke on another column is mapped by its column's gradient",
      strokeOf("Q1") === "#0000ff" && strokeOf("Q2") === "#ffffff",
      ["Q1", "Q2"].map(strokeOf)
    );
  }

  // A gradient maps numbers: a color scale with no numeric value under it
  // stays categorical, and draws no 0 to 1 colorbar.
  {
    const dl = await chart(rain, {
      w: 200,
      h: 100,
      scales: { continuous: { color: Color.gradient(["#ffffff", "#0000ff"]) } },
    })
      .flow(spread({ by: "quarter", dir: "x" }))
      .mark(rect({ h: "rain", fill: "temp" }))
      .layer(
        chart(rain)
          .flow(scatter({ by: "quarter", x: "temp", y: "rain" }))
          .mark(circle({ r: 3, fill: "quarter" }))
      )
      .toDisplayList({ axes: false });
    const texts = (items(dl) as any[])
      .filter((i) => i.kind === "text")
      .map((i) => i.text);
    check(
      "a gradient over a categorical column adds no 0 to 1 colorbar",
      !texts.includes("0.2") && texts.includes("12"),
      texts
    );
  }

  // A categorical paint under a gradient statement takes the default
  // categorical colors, as it does with no statement: the gradient gives it
  // no range, and its values are not colors.
  {
    const dl = await chart(rain, {
      w: 200,
      h: 100,
      scales: { continuous: { color: Color.gradient(["#ffffff", "#0000ff"]) } },
    })
      .flow(spread({ by: "station", dir: "x" }))
      .mark(rect({ h: "rain", fill: "rain", stroke: "station" }))
      .toDisplayList({ legend: false });
    const strokes = (items(dl) as any[])
      .filter((i) => i.kind === "rect" && i.datum)
      .map((i) => i.style?.stroke);
    check(
      "a categorical stroke under a gradient is drawn in palette colors",
      strokes.length === 2 &&
        strokes.every((s) => typeof s === "string" && s.startsWith("#")) &&
        strokes[0] !== strokes[1],
      strokes
    );
  }

  // Every data paint takes a scale, a fill and a stroke alike, whatever its
  // values are: a function that returns CSS names returns categories, so
  // they take palette colors and legend entries. A literal color is given
  // as a constant.
  {
    const a = rain.filter((d) => d.station === "A");
    const dl = await chart(a, { w: 200, h: 100 })
      .flow(spread({ by: "quarter", dir: "x" }))
      .mark(
        rect({
          h: "rain",
          fill: "quarter",
          stroke: (d: (typeof rain)[number]) =>
            d.rain > 50 ? "black" : "white",
        })
      )
      .toDisplayList({ axes: false });
    // The bars: the legend's swatches carry their rows of the scale too.
    const strokes = (items(dl) as any[])
      .filter((i) => i.kind === "rect" && i.datum?.[0]?.rain !== undefined)
      .map((i) => i.style?.stroke);
    const texts = (items(dl) as any[])
      .filter((i) => i.kind === "text")
      .map((i) => i.text);
    check(
      "a stroke function that returns CSS names takes palette colors",
      strokes.length === 2 &&
        strokes.every((s) => typeof s === "string" && s.startsWith("#")) &&
        strokes[0] !== strokes[1],
      strokes
    );
    check(
      "a stroke function that returns CSS names gets legend entries",
      texts.includes("black") && texts.includes("white"),
      texts
    );
    // A function reads no column, so its values have a scale of their own
    // in the scope (`colorKey`: no unit, no column), apart from a column's
    // even where both return the same categories: two legend entries each.
    const twice = await chart(a, { w: 200, h: 100 })
      .flow(spread({ by: "quarter", dir: "x" }))
      .mark(
        rect({
          h: "rain",
          fill: "quarter",
          stroke: (d: (typeof rain)[number]) => d.quarter,
        })
      )
      .toDisplayList({ axes: false });
    const q1 = (items(twice) as any[]).filter(
      (i) => i.kind === "text" && i.text === "Q1"
    ).length;
    check(
      "a function's values and a column's are two scales, even when equal",
      q1 === 2,
      q1
    );
    // The same stroke read from the column shares the fill's scale.
    const once = await chart(a, { w: 200, h: 100 })
      .flow(spread({ by: "quarter", dir: "x" }))
      .mark(rect({ h: "rain", fill: "quarter", stroke: "quarter" }))
      .toDisplayList({ axes: false });
    const q1once = (items(once) as any[]).filter(
      (i) => i.kind === "text" && i.text === "Q1"
    ).length;
    check(
      "a stroke read from the fill's column shares its scale",
      q1once === 1,
      q1once
    );
  }

  // `scales: "independent"` owns every color scale under the chart, a
  // color read through a function included: each panel restarts the
  // palette, as it does for the same colors read from a column. C's
  // quarters are other values than A's, so a shared scale would give them
  // other colors.
  const halves = rain.map((d) =>
    d.station === "C" ? { ...d, quarter: d.quarter === "Q1" ? "Q3" : "Q4" } : d
  );
  for (const fill of ["quarter", (d: any) => d.quarter]) {
    const dl = await chart(halves, { w: 300, h: 160 })
      .flow(spread({ by: "station", dir: "x" }))
      .mark(
        chart({ scales: "independent", axes: false, legend: false })
          .flow(spread({ by: "quarter", dir: "x" }))
          .mark(rect({ h: "rain", fill: fill as any }))
      )
      .toDisplayList({ legend: false });
    const fillOf = (station: string, quarter: string) =>
      (items(dl) as any[]).find(
        (i) =>
          i.kind === "rect" &&
          i.datum?.[0]?.station === station &&
          i.datum?.[0]?.quarter === quarter
      )?.style?.fill;
    check(
      `"independent" owns a color read ${typeof fill === "string" ? "from a column" : "through a function"}`,
      fillOf("A", "Q1") === fillOf("C", "Q3") &&
        fillOf("A", "Q2") === fillOf("C", "Q4"),
      [
        fillOf("A", "Q1"),
        fillOf("A", "Q2"),
        fillOf("C", "Q3"),
        fillOf("C", "Q4"),
      ]
    );
  }

  // Sibling charts that each state one palette share one assignment: a
  // key's color is its place among every key of the scale, so two keys
  // never take one color.
  {
    const p = (d: { k: string; v: number }[]) =>
      chart(d, {
        w: 60,
        h: 60,
        scales: { discrete: { color: Color.palette("tableau10") } },
      })
        .flow(spread({ by: "k", dir: "x" }))
        .mark(rect({ h: "v", fill: "k" }));
    const dl = await spread({ dir: "x", spacing: 10 }, [
      p([
        { k: "a", v: 1 },
        { k: "b", v: 2 },
      ]),
      p([
        { k: "c", v: 1 },
        { k: "a", v: 2 },
      ]),
    ]).toDisplayList({ w: 200, h: 100, legend: false });
    const fillOf = new Map<string, Set<string>>();
    for (const i of items(dl) as any[])
      if (i.kind === "rect" && i.datum?.[0]?.k !== undefined) {
        const k = i.datum[0].k;
        if (!fillOf.has(k)) fillOf.set(k, new Set());
        fillOf.get(k)!.add(i.style?.fill);
      }
    const colors = [...fillOf.values()].map((s) => [...s]);
    check(
      "sibling palettes: each key has one color, and no two keys share one",
      colors.every((c) => c.length === 1) &&
        new Set(colors.map((c) => c[0])).size === colors.length,
      [...fillOf].map(([k, s]) => [k, [...s]])
    );
  }

  // Where an owner puts its plot (`GoFishNode.rangeOf`), as a matrix: each
  // figure, with the owners' axes on and off, with the sharing sibling's
  // domain from 0 and reaching below it, laid out at a render size and
  // inside a chart with a size of its own. In every cell the owner's plot
  // box is the sharing sibling's where there is one, nothing draws past the
  // canvas, and the layout warns of nothing.
  {
    const from0 = rain;
    const below0 = [
      { station: "A", quarter: "Q1", rain: 80, temp: 10 },
      { station: "A", quarter: "Q2", rain: -20, temp: 20 },
      ...rain.filter((d) => d.station === "C"),
    ];
    const owns = { scales: { rain: { domain: "independent" } } };
    // The rendered display list and what the layout warned.
    const drawn = async (node: any, w: number, h: number) => {
      const warnings: string[] = [];
      const warn = console.warn;
      console.warn = (...a: unknown[]) => void warnings.push(a.join(" "));
      try {
        return { dl: await node.toDisplayList({ w, h }), warnings };
      } finally {
        console.warn = warn;
      }
    };
    // A panel's plot box on y: from the bottom of its lowest bar to the top
    // of its tallest (each panel's extreme values are its domain's ends).
    const plotY = (dl: any, s: string): [number, number] | undefined => {
      const r = fills(dl, s);
      return r.length === 0
        ? undefined
        : [
            Math.min(...r.map((b) => b.y)),
            Math.max(...r.map((b) => b.y + b.h)),
          ];
    };
    // Every box and every text's glyph box (its baseline less the ascent of
    // its font) is inside the canvas.
    const inside = (dl: any, w: number, h: number) =>
      (items(dl) as any[]).every((i) =>
        i.kind === "text"
          ? i.y - 0.8 * i.fontSize >= -0.5 && i.y <= h + 0.5
          : i.kind !== "rect" ||
            (i.x >= -0.5 &&
              i.y >= -0.5 &&
              i.x + i.w <= w + 0.5 &&
              i.y + i.h <= h + 0.5)
      );
    type Cell = {
      // The figure, from the rows and the options its owners get.
      figure: (rows: typeof rain, owner: object) => any;
      // Whether a sharing sibling (station A) sits beside the owner C.
      shared: boolean;
    };
    const bars = (rows: typeof rain, s: string, opts: object = {}) =>
      chart(
        rows.filter((d) => d.station === s),
        opts
      )
        .flow(spread({ by: "quarter", dir: "x" }))
        .mark(rect({ h: "rain", fill: s }));
    const figures: [string, Cell][] = [
      [
        "owner beside a sharing sibling",
        {
          shared: true,
          figure: (rows, owner) =>
            spread({ dir: "x", spacing: 30 }, [
              bars(rows, "A"),
              bars(rows, "C", owner),
            ]),
        },
      ],
      [
        "owner layered over a sharing sibling",
        {
          shared: true,
          figure: (rows, owner) =>
            layer([bars(rows, "A"), bars(rows, "C", owner)]),
        },
      ],
      [
        "all owners",
        {
          shared: false,
          figure: (rows, owner) =>
            spread({ dir: "x", spacing: 30 }, [
              bars(rows, "A", owner),
              bars(rows, "C", owner),
            ]),
        },
      ],
      [
        "owner beside a plain rect",
        {
          shared: false,
          figure: (rows, owner) =>
            spread({ dir: "x", spacing: 20 }, [
              bars(rows, "A", owner),
              rect({ w: 10, h: 10, fill: "zz" }),
            ]),
        },
      ],
      [
        "owner nested under an owner",
        {
          shared: true,
          figure: (rows, owner) =>
            spread({ dir: "y", spacing: 20 }, [
              layer({ ...owner, scales: "independent" } as any, [
                bars(rows, "A"),
                bars(rows, "C", owner),
              ]),
              rect({ w: 10, h: 10, fill: "zz" }),
            ]),
        },
      ],
    ];
    const sizes: [string, (node: any, rows: typeof rain) => any][] = [
      ["render size", (node) => node],
      [
        "chart size",
        (node, rows) => chart(rows, { w: 200, h: 200 }).mark(() => node),
      ],
    ];
    for (const [figure, cell] of figures)
      for (const axes of [true, false])
        for (const [domain, rows] of [
          ["from 0", from0],
          ["below 0", below0],
        ] as const)
          for (const [size, wrap] of sizes) {
            const name = `${figure}, axes ${axes ? "on" : "off"}, domain ${domain}, ${size}`;
            const owner = axes ? owns : { ...owns, axes: false };
            const { dl, warnings } = await drawn(
              wrap(cell.figure(rows, owner), rows),
              300,
              300
            );
            if (cell.shared) {
              const a = plotY(dl, "A")!;
              const c = plotY(dl, "C")!;
              check(
                `${name}: the owner's plot box is its sharing sibling's`,
                Math.abs(a[0] - c[0]) < 1e-6 && Math.abs(a[1] - c[1]) < 1e-6,
                { a, c }
              );
            }
            check(
              `${name}: nothing draws past the canvas`,
              inside(dl, 300, 300),
              items(dl)
            );
            check(
              `${name}: the layout warns of nothing`,
              !warnings.some((m) => m.includes("[gofish:layout]")),
              warnings
            );
          }

    // With only its x axis off, the owner's chrome below its plot is
    // shorter than its siblings': its plot box is still theirs.
    for (const [name, node] of [
      [
        "beside",
        spread({ dir: "x", spacing: 30 }, [
          bars(rain, "A"),
          bars(rain, "C", { ...owns, axes: { x: false, y: true } }),
        ]),
      ],
      [
        "over",
        layer([
          bars(rain, "A"),
          bars(rain, "C", { ...owns, axes: { x: false, y: true } }),
        ]),
      ],
    ] as const) {
      const { dl, warnings } = await drawn(node, 600, 200);
      const a = plotY(dl, "A")!;
      const c = plotY(dl, "C")!;
      check(
        `owner ${name}, no x axis on the owner: its plot box is its sharing sibling's`,
        Math.abs(a[0] - c[0]) < 1e-6 && Math.abs(a[1] - c[1]) < 1e-6,
        { a, c }
      );
      check(
        `owner ${name}, no x axis on the owner: nothing draws past the canvas`,
        inside(dl, 600, 200) &&
          !warnings.some((m) => m.includes("[gofish:layout]")),
        warnings
      );
    }

    // Owners spread along y fill the room their parent gives them, and
    // their chrome is counted in it.
    {
      const { dl, warnings } = await drawn(
        spread({ dir: "y", spacing: 30 }, [
          bars(rain, "A", owns),
          bars(rain, "C", owns),
        ]),
        300,
        300
      );
      check(
        "owners spread on y: nothing draws past the canvas",
        inside(dl, 300, 300) &&
          !warnings.some((m) => m.includes("[gofish:layout]")),
        warnings
      );
    }

    // An owner shares no y domain upward, but its y still grows upward: a
    // layer of bar charts seats its category axis below the bars whether
    // all, one or none of the charts own their rain.
    const below: Record<string, number> = {};
    for (const [name, a, c] of [
      ["all own", owns, owns],
      ["one owns", {}, owns],
      ["none own", {}, {}],
    ] as const) {
      const dl = await layer([
        bars(rain, "A", a),
        bars(rain, "C", c),
      ]).toDisplayList({ w: 300, h: 200, axes: true, legend: false });
      const bottom = Math.max(
        ...[...fills(dl, "A"), ...fills(dl, "C")].map((b) => b.y + b.h)
      );
      const q1 = (items(dl) as any[]).find(
        (i) => i.kind === "text" && i.text === "Q1"
      );
      below[name] = q1.y - bottom;
      check(
        `layer of charts, ${name}: the category axis is below the bars`,
        q1.y > bottom,
        { label: q1.y, bottom }
      );
    }
    check(
      "layer of charts: the category axis sits as far below the bars whoever owns",
      Math.abs(below["all own"] - below["none own"]) < 1e-6 &&
        Math.abs(below["one owns"] - below["none own"]) < 1e-6,
      below
    );
  }

  // A domain key is built from its parts, never edited as a string: glyphs
  // sized by a column whose name holds "/local" share the axis's domain of
  // that column as any other column's glyphs do.
  for (const col of ["v", "v/locale", "price/local_currency"]) {
    const pts = [
      { k: "a", x: 1, [col]: 100 },
      { k: "b", x: 3, [col]: 60 },
    ];
    const parts = [
      { k: "a", q: "Q1", [col]: 10 },
      { k: "a", q: "Q2", [col]: 40 },
      { k: "b", q: "Q1", [col]: 20 },
      { k: "b", q: "Q2", [col]: 5 },
    ];
    const dl = await chart(pts, { w: 300, h: 200 })
      .flow(scatter({ by: "k", x: "x", y: col }))
      .mark(
        chart({ w: 40, h: 40, axes: false })
          .flow(join(parts, { on: "k" }), spread({ by: "q", dir: "x" }))
          .mark(rect({ h: col, fill: "glyph" }))
      )
      .toDisplayList({ w: 300, h: 200 });
    const hs = fills(dl, "glyph").map((r) => r.h);
    check(
      `column ${JSON.stringify(col)}: the glyphs share the axis's domain`,
      [4, 16, 8, 2].every((h, i) => Math.abs(hs[i] - h) < 1e-6),
      hs
    );
  }

  // The color pass reads each scale's values once per render, however many
  // charts state a color: its work grows with the figure, not with the
  // figure times the statements in it. Counted, not timed: the paints the
  // pass reads at n glyphs and at 4n.
  {
    const proto = GoFishNode.prototype as any;
    const resolve = proto.resolveColorScale;
    const dataPaints = proto.dataPaints;
    let inPass = false;
    let reads = 0;
    proto.resolveColorScale = function (...a: unknown[]) {
      inPass = true;
      try {
        return resolve.apply(this, a);
      } finally {
        inPass = false;
      }
    };
    proto.dataPaints = function (...a: unknown[]) {
      if (inPass) reads++;
      return dataPaints.apply(this, a);
    };
    const species = ["s1", "s2", "s3", "s4", "s5"];
    const readsAt = async (n: number) => {
      const pts = Array.from({ length: n }, (_, i) => ({
        id: `p${i}`,
        x: i % 37,
        y: (i * 7) % 41,
      }));
      const rows = pts.flatMap((p, i) =>
        species.map((s, j) => ({
          id: p.id,
          species: s,
          count: 1 + ((i + j) % 5),
        }))
      );
      reads = 0;
      await chart(pts, { w: 600, h: 400 })
        .flow(scatter({ by: "id", x: "x", y: "y" }))
        .mark(
          chart({
            w: 12,
            h: 12,
            axes: false,
            scales: { discrete: { color: Color.palette("tableau10") } },
          })
            .flow(join(rows, { on: "id" }), stack({ by: "species", dir: "x" }))
            .mark(rect({ w: "count", fill: "species" }))
        )
        .toDisplayList({ w: 600, h: 400, axes: false, legend: false });
      return reads;
    };
    try {
      const small = await readsAt(50);
      const large = await readsAt(200);
      check(
        "color pass: the paints read grow with the glyphs, not their square",
        large <= 4.5 * small,
        { small, large }
      );
    } finally {
      proto.resolveColorScale = resolve;
      proto.dataPaints = dataPaints;
    }
  }

  // A sized glyph whose marks lock their aspect (#1087) keeps the tie
  // with glyphs of another unit beside it on the same axis: only the
  // domains the glyph itself maps decide whether its axes are one measure.
  {
    const pts = [
      { id: "a", x: 1, y: 1 },
      { id: "b", x: 5, y: 4 },
    ];
    const sizes = [
      { id: "a", k: "p", km: 10 },
      { id: "a", k: "q", km: 30 },
      { id: "b", k: "p", km: 20 },
      { id: "b", k: "q", km: 5 },
    ];
    const counts = [
      { id: "a", c: "u", count: 3 },
      { id: "a", c: "v", count: 9 },
      { id: "b", c: "u", count: 6 },
      { id: "b", c: "v", count: 2 },
    ];
    const locked = () =>
      chart({ w: 80, h: 30, axes: false })
        .flow(
          join(sizes, { on: "id" }),
          spread({ by: "k", dir: "x", spacing: 0 })
        )
        .mark(rect({ w: "km", aspectRatio: 1, fill: "locked" }));
    const counted = () =>
      chart({ w: 20, h: 20, axes: false })
        .flow(
          join(counts, { on: "id" }),
          spread({ by: "c", dir: "x", spacing: 0 })
        )
        .mark(rect({ w: "count", h: 5, fill: "counted" }));
    const boxes = async (mark: any) =>
      fills(
        await chart(pts, { w: 400, h: 300, axes: false })
          .flow(scatter({ by: "id", x: "x", y: "y" }))
          .mark(mark)
          .toDisplayList({ w: 400, h: 300 }),
        "locked"
      ).map((r) => [r.w, r.h]);
    const alone = await boxes(locked());
    const beside = await boxes(layer([locked(), counted()]));
    check(
      "a tied glyph beside a glyph of another unit keeps its aspect",
      beside.every(([w, h]) => Math.abs(w - h) < 1e-6) &&
        beside.every(
          ([w, h], i) =>
            Math.abs(w - alone[i][0]) < 1e-6 && Math.abs(h - alone[i][1]) < 1e-6
        ),
      { alone, beside }
    );
  }

  // A key may name a column a mark reads only through a pattern: its color
  // or its data background is a color scale under the chart.
  for (const fill of [
    Pattern.lines({ color: "quarter" }),
    Pattern.lines({ background: "quarter" }),
  ]) {
    let message = "";
    try {
      await chart(rain, { w: 300, h: 160 })
        .flow(spread({ by: "station", dir: "x" }))
        .mark(
          chart({ scales: { quarter: { domain: "independent" } } })
            .flow(spread({ by: "quarter", dir: "x" }))
            .mark(rect({ h: "rain", fill }))
        )
        .toDisplayList({ legend: false });
    } catch (e: any) {
      message = String(e.message);
    }
    check(
      "a key may name a column read only through a pattern",
      message === "",
      message
    );
  }

  // A key names its column: an area channel's length is in the root of the
  // column's unit, and a key that names the column owns it.
  {
    const areas = (opts: object) =>
      chart(rain, { w: 300, h: 160 })
        .flow(spread({ by: "station", dir: "x" }))
        .mark((d: typeof rain) =>
          chart(d, { axes: false, ...opts })
            .flow(spread({ by: "quarter", dir: "x" }))
            .mark(
              circle({
                area: "rain",
                fill: d[0].station === "A" ? "a" : "c",
              })
            )
        )
        .toDisplayList({ axes: false, legend: false });
    // Its draw, ids left out.
    const drawn = async (opts: object) =>
      JSON.stringify(items(await areas(opts)), (k, v) =>
        k === "id" ? undefined : v
      );
    let message = "";
    let owned = "";
    try {
      owned = await drawn({ scales: { rain: { domain: "independent" } } });
    } catch (e: any) {
      message = String(e.message);
    }
    check(
      'a key names the column an area channel reads, and owns what "independent" owns',
      message === "" && owned === (await drawn({ scales: "independent" })),
      message
    );
  }

  // A glyph size is owned like a position: each panel that owns rain fits
  // its circles' radii over its own rain.
  {
    const dots = (opts: object) =>
      chart(rain, { w: 300, h: 160 })
        .flow(spread({ by: "station", dir: "x" }))
        .mark((d: typeof rain) =>
          chart(d, opts)
            .flow(scatter({ by: "quarter", x: "temp", y: "temp" }))
            .mark(circle({ r: "rain", fill: d[0].station === "A" ? "a" : "c" }))
        )
        .toDisplayList({ axes: false, legend: false });
    const radii = (dl: any) =>
      ["a", "c"].map((f) =>
        Math.max(
          ...(items(dl) as any[])
            .filter((i) => i.style?.fill === f)
            .map((i) => i.w ?? 2 * i.rx ?? 2 * i.r)
        )
      );
    const shared = radii(await dots({}));
    for (const scales of ["independent", { rain: { domain: "independent" } }]) {
      const own = radii(await dots({ scales }));
      check(
        `glyph sizes: ${JSON.stringify(scales)} fits each panel's radii over its own rain`,
        Math.abs(own[0] - own[1]) < 1e-6 && Math.abs(shared[1] - own[1]) > 1,
        { shared, own }
      );
    }
  }

  // An owner with no size of its own keeps one unit the same length on x
  // and y, as the render root and a sized owner do (#582).
  {
    const sites = [
      { g: "a", id: 1, east: 0, north: 0 },
      { g: "a", id: 2, east: 10, north: 40 },
      { g: "b", id: 3, east: 0, north: 0 },
      { g: "b", id: 4, east: 20, north: 10 },
    ];
    const dl = await chart(
      typed(sites, { values: { east: "km", north: "km" } }),
      { w: 400, h: 300 }
    )
      .flow(spread({ by: "g", dir: "x", spacing: 20 }))
      .mark((d: typeof sites) =>
        chart(d, { scales: "independent", axes: false })
          .flow(scatter({ by: "id", x: "east", y: "north" }))
          .mark(rect({ w: 2, h: 2, fill: d[0].g }))
      )
      .toDisplayList({ axes: false, legend: false });
    const perKm = (g: string) => {
      const [p, q] = (items(dl) as any[])
        .filter((i) => i.kind === "rect" && i.style?.fill === g)
        .sort((u, v) => u.x - v.x);
      const s = sites.filter((r) => r.g === g);
      return [
        Math.abs(q.x - p.x) / Math.abs(s[1].east - s[0].east),
        Math.abs(q.y - p.y) / Math.abs(s[1].north - s[0].north),
      ];
    };
    for (const g of ["a", "b"]) {
      const [x, y] = perKm(g);
      check(
        `an unsized owner keeps one km as long on x as on y (${g})`,
        Math.abs(x - y) < 1e-6,
        { x, y }
      );
    }
  }

  // When two charts state different ranges for one column, each draws its
  // own marks in its own range, a palette and a gradient alike (#1324:
  // the nearest statement around a mark gives its range).
  {
    const two = (first: any, second: any) =>
      layer([
        chart(rain, { w: 100, h: 100, scales: { temp: { color: first } } })
          .flow(spread({ by: "quarter", dir: "y" }))
          .mark(rect({ w: 10, h: 5, fill: "temp" })),
        chart(rain, { w: 100, h: 100, scales: { temp: { color: second } } })
          .flow(spread({ by: "station", dir: "y" }))
          .mark(rect({ w: 20, h: 5, fill: "temp" })),
      ]).toDisplayList({ axes: false, legend: false });
    const palette = Color.palette(["red", "green", "blue", "black"]);
    const gradient = Color.gradient(["#ffffff", "#0000ff"]);
    const fillsOf = (dl: any, w: number) =>
      new Set(
        (items(dl) as any[])
          .filter((i) => i.kind === "rect" && Math.abs(i.w - w) < 1e-6)
          .map((i) => i.style?.fill)
      );
    const named = ["red", "green", "blue", "black"];
    const pg = await two(palette, gradient);
    check(
      "two charts, one column: the palette's chart draws in the palette",
      fillsOf(pg, 10).size > 0 &&
        [...fillsOf(pg, 10)].every((f) => named.includes(f)),
      [...fillsOf(pg, 10)]
    );
    check(
      "two charts, one column: the gradient's chart draws in the gradient",
      fillsOf(pg, 20).size > 0 &&
        [...fillsOf(pg, 20)].every((f) => !named.includes(f)),
      [...fillsOf(pg, 20)]
    );
  }

  // One paint object in two color scopes is mapped in each by that
  // scope's own scale.
  {
    const x = datum("x");
    const dl = await layer([
      chart(rain.slice(0, 2), { w: 100, h: 100, scales: "independent" })
        .flow(spread({ by: "quarter", dir: "x" }))
        .mark(
          layer([
            rect({ w: 10, h: 10, fill: datum("y") }),
            rect({ w: 5, h: 5, fill: x }),
          ])
        ),
      chart(rain.slice(0, 2), { w: 100, h: 100, scales: "independent" })
        .flow(spread({ by: "quarter", dir: "x" }))
        .mark(rect({ w: 5, h: 5, fill: x })),
    ]).toDisplayList({ axes: false, legend: false });
    const small = (items(dl) as any[]).filter(
      (i) => i.kind === "rect" && i.w === 5
    );
    const big = (items(dl) as any[]).find(
      (i) => i.kind === "rect" && i.w === 10
    );
    check(
      "one paint object in two scopes: each scope maps it by its own scale",
      small.length === 4 &&
        new Set(small.map((i) => i.style?.fill)).size === 2 &&
        small.every((i) => i.style?.fill !== undefined) &&
        big?.style?.fill !== undefined,
      small.map((i) => i.style?.fill)
    );
  }

  // #1324 step 1a: an entry of `scales` is a record of the parts it states.
  {
    const errorOf = async (f: () => unknown) => {
      try {
        await f();
        return "";
      } catch (e: any) {
        return String(e.message);
      }
    };
    const bars = (scales: any) =>
      chart(rain, { w: 200, h: 100, scales })
        .flow(spread({ by: "quarter", dir: "x" }))
        .mark(rect({ h: "rain", fill: "station" }))
        .toDisplayList({ axes: false, legend: false });

    const indep = await errorOf(() => bars({ rain: "independent" }));
    check(
      'a string entry "independent" is an error that shows the record',
      indep.includes('scales.rain is the string "independent"') &&
        indep.includes('{ rain: { domain: "independent" } }'),
      indep
    );
    const shared = await errorOf(() => bars({ rain: "shared" }));
    check(
      'a string entry "shared" is an error that says to delete it',
      shared.includes('scales.rain is the string "shared"') &&
        shared.includes("delete the entry"),
      shared
    );
    const unknown = await errorOf(() =>
      bars({ rain: { domain: "independent", width: 3 } })
    );
    check(
      "an unknown key in an entry is an error naming the allowed keys",
      unknown.includes('has the key "width"') &&
        unknown.includes('"domain", "color", "font", "size"'),
      unknown
    );
    const kindDomain = await errorOf(() =>
      bars({ discrete: { domain: "independent" } })
    );
    check(
      "a kind key takes no domain",
      kindDomain.includes("scales.discrete states a domain"),
      kindDomain
    );
    const kindTag = await errorOf(() =>
      bars({ discrete: { color: Color.gradient("blues") } })
    );
    check(
      "discrete takes a palette, continuous a gradient",
      kindTag.includes('"discrete" takes a palette'),
      kindTag
    );
    const nested = await errorOf(() =>
      chart(rain)
        .flow(spread({ by: "station", dir: "x" }))
        .mark(
          chart({ scales: { rain: "independent" } as any })
            .flow(spread({ by: "quarter", dir: "x" }))
            .mark(rect({ h: "rain" }))
        )
        .toDisplayList()
    );
    check(
      "a nested chart's string entry is an error too",
      nested.includes('chart: scales.rain is the string "independent"'),
      nested
    );
    const onLayer = await errorOf(() =>
      layer({ scales: { rain: "independent" } as any }, [
        chart(rain).mark(rect({ h: "rain" })),
      ]).toDisplayList()
    );
    check(
      "a layer's string entry is an error naming the layer",
      onLayer.includes('layer: scales.rain is the string "independent"'),
      onLayer
    );
    const colorOption = await errorOf(() =>
      chart(rain, { color: Color.palette("tableau10") } as any)
    );
    check(
      "the chart's color option is gone, and the error points to scales",
      colorOption.includes("the color option is gone") &&
        colorOption.includes("discrete"),
      colorOption
    );

    // A column named like a kind key makes the key mean two things.
    const kinds = rain.map((d) => ({ ...d, discrete: d.station }));
    const collision = await errorOf(() =>
      chart(kinds, {
        scales: { discrete: { color: Color.palette("tableau10") } },
      })
        .flow(spread({ by: "quarter", dir: "x" }))
        .mark(rect({ h: "rain", fill: "discrete" }))
        .toDisplayList()
    );
    check(
      'a column named "discrete" collides with the kind key',
      collision.includes('names "discrete", which is both a kind of values'),
      collision
    );
    check(
      "a kind key with no column of its name is no error",
      (await errorOf(() =>
        bars({ discrete: { color: Color.palette("tableau10") } })
      )) === ""
    );
  }

  // The kind keys: a bare color range for every unit of that kind of
  // values, and an entry's own color before it.
  {
    const red = Color.palette(["red", "green"]);
    const blue = Color.gradient(["#ffffff", "#0000ff"]);
    const fillsBy = async (scales: any, fill: string) => {
      const dl = await chart(rain, { w: 200, h: 100, scales })
        .flow(
          spread({ by: "station", dir: "x" }),
          stack({ by: "quarter", dir: "y" })
        )
        .mark(rect({ h: "rain", fill }))
        .toDisplayList({ axes: false, legend: false });
      return (items(dl) as any[])
        .filter((i) => i.kind === "rect")
        .map((i) => i.style?.fill);
    };
    const tempFills = (scales: any) => fillsBy(scales, "temp");
    // `discrete` never colors numbers: they are drawn as with no statement.
    const p = await tempFills({ discrete: { color: red } });
    const none = await tempFills(undefined);
    check(
      "discrete alone leaves numbers as no statement draws them",
      JSON.stringify(p) === JSON.stringify(none) &&
        p.every((f) => f !== "red" && f !== "green"),
      { p, none }
    );
    // A field of numbers that wants a palette names itself.
    const named = await tempFills({ temp: { color: red } });
    check(
      "a palette in a numeric field's own entry colors its numbers",
      named.every((f) => f === "red" || f === "green") &&
        named.includes("red") &&
        named.includes("green"),
      named
    );
    const g = await tempFills({ continuous: { color: blue } });
    check(
      "continuous colors numbers along its gradient",
      g.includes("#ffffff") && g.includes("#0000ff"),
      g
    );
    const both = await tempFills({
      discrete: { color: red },
      continuous: { color: blue },
    });
    check(
      "with both, numbers take the continuous range",
      both.includes("#ffffff") && both.includes("#0000ff"),
      both
    );
    const words = await fillsBy(
      { discrete: { color: red }, continuous: { color: blue } },
      "station"
    );
    check(
      "with both, strings take the discrete range",
      words.every((f) => f === "red" || f === "green"),
      words
    );
    const gOnWords = await fillsBy({ continuous: { color: blue } }, "station");
    check(
      "continuous alone leaves strings on the default range",
      gOnWords.every((f) => f !== "red" && f !== "#ffffff"),
      gOnWords
    );
    const own = await tempFills({
      temp: { color: red },
      continuous: { color: blue },
    });
    check(
      "an entry's own color comes before its kind's",
      own.every((f) => f === "red" || f === "green"),
      own
    );
    // A layer states a color as a chart does.
    const dl = await layer({ scales: { temp: { color: blue } } }, [
      chart(rain, { w: 200, h: 100 })
        .flow(spread({ by: "station", dir: "x" }))
        .mark(rect({ w: 10, h: 10, fill: "temp" })),
    ]).toDisplayList({ axes: false, legend: false });
    const layered = (items(dl) as any[])
      .filter((i) => i.kind === "rect")
      .map((i) => i.style?.fill);
    check(
      "a layer's entry gives its unit's color range",
      layered.includes("#ffffff") && layered.includes("#0000ff"),
      layered
    );
  }

  await statedDomains();
  await oneDomainPerField();
  await midpoints();
  await nestedRanges();
  await sizes();
  await literalColors();
  await unitKeys();

  report();
}

const scores = [
  { task: "Read", pct: 62 },
  { task: "Write", pct: 48 },
  { task: "Count", pct: 35 },
];

/** The height of each bar of `dl`, by its datum's `pct`. */
const heightsByPct = (dl: any): Map<number, number> =>
  new Map(
    (items(dl) as any[])
      .filter((i) => i.kind === "rect" && i.datum?.[0]?.pct !== undefined)
      .map((i) => [i.datum[0].pct, i.h])
  );

/** The fill of each rect of `dl`, by its datum's `key`. */
const fillsByKey = (dl: any, key: string): Map<unknown, string> =>
  new Map(
    (items(dl) as any[])
      .filter((i) => i.kind === "rect" && i.datum?.[0]?.[key] !== undefined)
      .map((i) => [i.datum[0][key], i.style?.fill])
  );

/** The texts `dl` draws. */
const textsOf = (dl: any): string[] =>
  (items(dl) as any[]).filter((i) => i.kind === "text").map((i) => i.text);

/** The message of the error `f` throws, or "" when it throws none. */
const thrown = async (f: () => unknown): Promise<string> => {
  try {
    await f();
  } catch (e: any) {
    return String(e.message);
  }
  return "";
};

const near = (a: number, b: number) => Math.abs(a - b) < 1e-6;

/** A stated domain: a pair, `Domain.extent()` and `.nice()`. */
async function statedDomains() {
  const bars = (scales: any, extra?: (c: any) => any) => {
    let c = chart(scores, { w: 240, h: 160, scales })
      .flow(spread({ by: "task", dir: "x" }))
      .mark(rect({ h: "pct" }));
    if (extra) c = extra(c);
    return c.toDisplayList({ w: 240, h: 160 });
  };
  // A pair: the axis runs over exactly it. A hidden bar at 93 widens the
  // domain to 93 too, but is then rounded to the axis's ticks (to 100).
  {
    const stated = await bars({ pct: { domain: [0, 93] } });
    const hidden = await bars(undefined, (c) =>
      c.layer(chart([{ pct: 93 }]).mark(rect({ w: 1, h: "pct" }).hidden()))
    );
    check(
      "a stated domain: the axis runs exactly over it, not rounded",
      !textsOf(stated).includes("100") && textsOf(hidden).includes("100"),
      { stated: textsOf(stated), hidden: textsOf(hidden) }
    );
    const s = heightsByPct(stated);
    const d = heightsByPct(await bars(undefined));
    check(
      "a stated domain: the bars keep their proportions, shorter than over the data",
      near(s.get(48)! / s.get(62)!, 48 / 62) && s.get(62)! < d.get(62)!,
      { stated: [...s], data: [...d] }
    );
  }
  // A value past the stated domain is drawn past the axis end, and is no
  // error.
  {
    const message = await thrown(() => bars({ pct: { domain: [0, 50] } }));
    check("a value past a stated domain is no error", message === "", message);
    const s = heightsByPct(await bars({ pct: { domain: [0, 50] } }));
    check(
      "a value past a stated domain is drawn as long as it says",
      near(s.get(62)! / s.get(35)!, 62 / 35),
      [...s]
    );
    check(
      "a value past a stated domain does not round the axis past it",
      !textsOf(await bars({ pct: { domain: [0, 50] } })).includes("60")
    );
  }
  // A stated domain on a color: the gradient spans it, and a value past an
  // end takes that end's color.
  {
    const blue = Color.gradient(["#ffffff", "#0000ff"]);
    const cells = (domain: unknown) =>
      chart(scores, {
        scales: { pct: { domain, color: blue } },
      })
        .flow(spread({ by: "task", dir: "x" }))
        .mark(rect({ w: 10, h: 10, fill: "pct" }))
        .toDisplayList({ legend: false, axes: false });
    const f = fillsByKey(await cells([0, 100]), "pct");
    const over = createGradientScale(blue, [0, 100]);
    check(
      "a stated domain on a color: the gradient spans it",
      f.get(62) === over(62) && f.get(35) === over(35),
      [...f]
    );
    const past = fillsByKey(await cells([40, 50]), "pct");
    check(
      "a color past a stated domain takes the end color",
      past.get(62) === "#0000ff" && past.get(35) === "#ffffff",
      [...past]
    );
    const legend = textsOf(
      await chart(scores, {
        scales: { pct: { domain: [0, 100], color: blue } },
      })
        .flow(spread({ by: "task", dir: "x" }))
        .mark(rect({ w: 10, h: 10, fill: "pct" }))
        .toDisplayList({ axes: false })
    );
    check(
      "the colorbar shows the stated domain",
      legend.includes("0") && legend.includes("100"),
      legend
    );
  }
  // A nested chart that states a domain owns the field, as "independent"
  // does.
  {
    const panelsOf = (domain: unknown) =>
      chart(rain, { h: 160 })
        .flow(spread({ by: "station", dir: "x" }))
        .mark((d: typeof rain) =>
          chart(d, { scales: { rain: { domain } } })
            .flow(spread({ by: "quarter", dir: "x" }))
            .mark(rect({ h: "rain", fill: d[0].station === "A" ? "a" : "c" }))
        )
        .toDisplayList({ w: 300, h: 220, axes: false });
    const dl = await panelsOf([0, 10]);
    const a = fills(dl, "a").map((r) => r.h);
    const c = fills(dl, "c").map((r) => r.h);
    // C's 8 in its own [0, 10] is A's 80 in rain shared with A: each panel
    // maps its own domain.
    check(
      "a nested chart that states a domain owns the field there",
      near(c[0] / c[1], 2) && c[0] > a[1] / 2,
      { a, c }
    );
    const extent = items(await panelsOf(Domain.extent()));
    const independent = items(await panelsOf("independent"));
    check(
      'Domain.extent() with no axis draws what "independent" draws',
      JSON.stringify(extent, (k, v) => (k === "id" ? undefined : v)) ===
        JSON.stringify(independent, (k, v) => (k === "id" ? undefined : v))
    );
  }
  // Domain.extent() is not rounded, even under an axis; .nice() is, as
  // the default is.
  {
    const def = heightsByPct(await bars(undefined));
    const extent = heightsByPct(
      await bars({ pct: { domain: Domain.extent() } })
    );
    const nice = heightsByPct(
      await bars({ pct: { domain: Domain.extent().nice() } })
    );
    check(
      "Domain.extent() under an axis is not rounded: the tallest bar is taller",
      extent.get(62)! > def.get(62)!,
      { def: [...def], extent: [...extent] }
    );
    check(
      "Domain.extent().nice() under an axis rounds as the default does",
      near(nice.get(62)!, def.get(62)!),
      { def: [...def], nice: [...nice] }
    );
    // With no axis drawn, .nice() still rounds, to about 10 ticks.
    const noAxis = async (domain: unknown) =>
      heightsByPct(
        await chart(scores, { w: 240, h: 160, scales: { pct: { domain } } })
          .flow(spread({ by: "task", dir: "x" }))
          .mark(rect({ h: "pct" }))
          .toDisplayList({ w: 240, h: 160, axes: false })
      );
    const plain = await noAxis(Domain.extent());
    const rounded = await noAxis(Domain.extent().nice());
    check(
      "Domain.extent().nice() rounds with no axis: 62 of 65",
      near(rounded.get(62)! / plain.get(62)!, 62 / 65),
      { plain: [...plain], rounded: [...rounded] }
    );
    // On a color, .nice() rounds the gradient's domain.
    const blue = Color.gradient(["#ffffff", "#0000ff"]);
    const cells = await chart(scores, {
      scales: { pct: { domain: Domain.extent().nice(), color: blue } },
    })
      .flow(spread({ by: "task", dir: "x" }))
      .mark(rect({ w: 10, h: 10, fill: "pct" }))
      .toDisplayList({ legend: false, axes: false });
    const f = fillsByKey(cells, "pct");
    // 35 to 62 at about 10 ticks steps by 2: 34 to 62.
    const over = createGradientScale(blue, [34, 62]);
    check(
      "Domain.extent().nice() on a color rounds its domain",
      f.get(48) === over(48) && f.get(62) === over(62),
      [...f]
    );
  }
  // The values Domain.extent() makes, as they cross the wire.
  check(
    "Domain.extent() is { kind: extent } on the wire, .nice() adds rounded",
    JSON.stringify(Domain.extent()) === '{"kind":"extent"}' &&
      JSON.stringify(Domain.extent().nice()) ===
        '{"kind":"extent","rounded":true}'
  );
  // A malformed domain is an error naming what a domain takes.
  for (const domain of [
    [100, 0],
    [0],
    [0, 1, 2],
    ["a", 1],
    [0, Infinity],
    { kind: "extent", rounded: "yes" },
    { kind: "extent", nice: true },
    "shared",
  ]) {
    const message = await thrown(() => bars({ pct: { domain } }));
    check(
      `a malformed domain ${JSON.stringify(domain)} is an error`,
      message.includes("scales.pct.domain is") &&
        message.includes("A domain takes"),
      message
    );
  }
  check(
    "a kind key's domain is an error",
    (await thrown(() => bars({ continuous: { domain: [0, 100] } }))).includes(
      '"continuous" names a kind of values'
    )
  );
}

/** A field has one domain in a scope: what its marks occupy on every
 *  channel. */
async function oneDomainPerField() {
  const blue = Color.gradient(["#ffffff", "#0000ff"]);
  const values = [62, 40, 95].map((v, i) => ({ k: `k${i}`, v, u: 100 - v }));
  const draw = (mark: any) =>
    chart(values, { scales: { continuous: { color: blue } } })
      .flow(spread({ by: "k", dir: "x" }))
      .mark(mark)
      .toDisplayList({ w: 200, h: 100, legend: false });
  {
    const f = fillsByKey(await draw(rect({ h: "v", fill: "v" })), "v");
    const over = createGradientScale(blue, [0, 95]);
    check(
      "a field on a bar's height and its fill: the gradient starts at 0",
      f.get(40) === over(40) &&
        f.get(95) === "#0000ff" &&
        f.get(40) !== "#ffffff",
      [...f]
    );
  }
  {
    const f = fillsByKey(await draw(rect({ w: 10, h: 10, fill: "v" })), "v");
    check(
      "a field only on a fill keeps its own smallest to largest",
      f.get(40) === "#ffffff" && f.get(95) === "#0000ff",
      [...f]
    );
  }
  {
    const f = fillsByKey(await draw(rect({ h: "v", fill: "u" })), "u");
    check(
      "a bar of one field filled by another: the fill keeps its own extent",
      f.get(5) === "#ffffff" && f.get(60) === "#0000ff",
      [...f]
    );
  }
  {
    // The colorbar shows the one domain: it starts at 0.
    const dl = await chart(values, { scales: { continuous: { color: blue } } })
      .flow(spread({ by: "k", dir: "x" }))
      .mark(rect({ h: "v", fill: "v" }))
      .toDisplayList({ w: 200, h: 100, axes: false });
    const texts = textsOf(dl);
    // The strip: the legend's rows of v, which the bars' rows (with k) are not.
    const strip = (items(dl) as any[])
      .filter((i) => i.kind === "rect" && i.datum?.[0]?.k === undefined)
      .map((i) => i.datum?.[0]?.v)
      .filter((v) => typeof v === "number");
    // ramp ticks: round ticks only (#1322)
    check(
      "the colorbar of a field on a bar starts at 0",
      texts.includes("0") &&
        texts.every((t) => Number(t) >= 0 && Number(t) <= 95) &&
        Math.min(...strip) === 0 &&
        Math.max(...strip) === 95,
      { texts, strip: [Math.min(...strip), Math.max(...strip)] }
    );
  }
}

/** A field whose type diverges from a value (#1324 step 2d): a gradient
 *  over it puts its middle stop at the midpoint. */
async function midpoints() {
  const stops = ["#2166ac", "#f7f7f7", "#b2182b"];
  const anomalies = [-1.2, -0.5, 0, 0.5].map((a, i) => ({ year: `y${i}`, a }));
  const diverging = { a: Unit({ traits: [Trait.diverging(0)] }) };
  const cells = (
    gradient: any,
    values?: TypedOptions["values"],
    legend = false
  ) =>
    chart(typed(anomalies, { values }), {
      scales: { a: { color: gradient } },
    })
      .flow(spread({ by: "year", dir: "x" }))
      .mark(rect({ w: 10, h: 10, fill: "a" }))
      .toDisplayList({ legend, axes: false });
  const f = fillsByKey(await cells(Color.gradient(stops), diverging), "a");
  const plain = fillsByKey(await cells(Color.gradient(stops)), "a");
  check(
    "a diverging field: the middle stop sits at the midpoint",
    f.get(0) === "#f7f7f7",
    [...f]
  );
  check(
    "a field with no trait: the gradient spans the domain end to end",
    plain.get(0) !== "#f7f7f7" &&
      plain.get(-1.2) === "#2166ac" &&
      plain.get(0.5) === "#b2182b",
    [...plain]
  );
  // Equal strength per unit on asymmetric data: the side reaching farther
  // (-1.2) ends at its end stop, and +0.5 stops short.
  const over = createGradientScale({ _tag: "gradient", stops }, [-1.2, 0.5], 0);
  check(
    "asymmetric data: the farther side reaches its end stop, the nearer stops short",
    f.get(-1.2) === "#2166ac" &&
      f.get(0.5) !== "#b2182b" &&
      f.get(0.5) === over(0.5),
    [...f]
  );
  const mirrored = createGradientScale(
    { _tag: "gradient", stops: ["#000000", "#808080", "#000000"] },
    [-1.2, 0.5],
    0
  );
  check(
    "a unit of data is the same change of color on both sides",
    mirrored(0.5) === mirrored(-0.5),
    [mirrored(0.5), mirrored(-0.5)]
  );
  const withLegend = await cells(Color.gradient(stops), diverging, true);
  const texts = textsOf(withLegend);
  // The strip: the legend's rows of a, which the cells' rows (with year) are not.
  const strip = (items(withLegend) as any[])
    .filter((i) => i.kind === "rect" && i.datum?.[0]?.year === undefined)
    .map((i) => i.datum?.[0]?.a)
    .filter((v) => typeof v === "number");
  // ramp ticks: round ticks only (#1322)
  check(
    "the colorbar shows only the domain",
    texts.every((t) => Number(t) >= -1.2 && Number(t) <= 0.5) &&
      texts.includes("0.5") &&
      Math.min(...strip) === -1.2 &&
      Math.max(...strip) === 0.5,
    { texts, strip: [Math.min(...strip), Math.max(...strip)] }
  );
  const shifted = fillsByKey(
    await cells(Color.gradient(stops), {
      a: Unit({ traits: [Trait.diverging(-0.5)] }),
    }),
    "a"
  );
  check("a midpoint other than 0", shifted.get(-0.5) === "#f7f7f7", [
    ...shifted,
  ]);
  check(
    "a diverging field with a named scheme",
    (await cells(Color.gradient("blues"), diverging)) !== undefined
  );
  const kindKey = fillsByKey(
    await chart(typed(anomalies, { values: diverging }), {
      scales: { continuous: { color: Color.gradient(stops) } },
    })
      .flow(spread({ by: "year", dir: "x" }))
      .mark(rect({ w: 10, h: 10, fill: "a" }))
      .toDisplayList({ legend: false, axes: false }),
    "a"
  );
  check(
    "a gradient under the continuous kind key reads the trait too",
    kindKey.get(0) === "#f7f7f7",
    [...kindKey]
  );
  const removed = await thrown(() =>
    (Color.gradient as any)(stops, { midpoint: 0 })
  );
  check(
    "Color.gradient's removed midpoint option is an error that shows the type spelling",
    removed.includes("Color.gradient takes only its stops") &&
      removed.includes("Unit({ traits: [Trait.diverging(0)] })"),
    removed
  );
  const noValue = await thrown(() => Unit({ traits: [Trait.diverging()] }));
  check(
    "a unit of numbers that diverges needs its midpoint",
    noValue.includes("needs the value they diverge from: Trait.diverging(0)"),
    noValue
  );
  // A diverging unit of levels still centers a stack on its order.
  const likert = Unit({
    domain: Domain.discrete(["no", "meh", "yes"]),
    traits: [Trait.diverging()],
  });
  const votes = [
    { q: "A", r: "no", n: 2 },
    { q: "A", r: "meh", n: 2 },
    { q: "A", r: "yes", n: 4 },
  ];
  const bars = (
    items(
      await chart(typed(votes, { values: { r: likert } }), { w: 200, h: 100 })
        .flow(stack({ by: "r", dir: "x" }))
        .mark(rect({ w: "n", h: 10 }))
        .toDisplayList({ legend: false, axes: false })
    ) as any[]
  ).filter((i) => i.kind === "rect" && i.datum?.[0]?.r !== undefined);
  const meh = bars.find((b) => b.datum[0].r === "meh");
  const no = bars.find((b) => b.datum[0].r === "no");
  check(
    "a diverging unit of levels still puts a stack's 0 at its midpoint",
    meh !== undefined && no !== undefined && meh.x + meh.w / 2 > no.x,
    bars.map((b) => [b.datum[0].r, b.x, b.w])
  );
}

/** A nested definition is honored for its own subtree (#1324 step 2b):
 *  a part it leaves out is the one around it. */
async function nestedRanges() {
  // Three panels share one species domain; the panels list their species
  // in different orders. The middle panel states one palette, the others
  // another: each panel is drawn in its own, and a species has one slot in
  // both, its place in the shared domain.
  const lakes = [
    { lake: "A", species: "Bass", n: 3 },
    { lake: "A", species: "Trout", n: 5 },
    { lake: "A", species: "Perch", n: 2 },
    { lake: "B", species: "Perch", n: 4 },
    { lake: "B", species: "Bass", n: 1 },
    { lake: "B", species: "Trout", n: 6 },
    { lake: "C", species: "Trout", n: 2 },
    { lake: "C", species: "Perch", n: 3 },
    { lake: "C", species: "Bass", n: 4 },
  ];
  const hues = ["#ff0000", "#00ff00", "#0000ff"];
  const grays = ["#111111", "#555555", "#999999"];
  const highlight = (middle: any, others: any, legend = false) =>
    chart(lakes, { w: 300, h: 100 })
      .flow(spread({ by: "lake", dir: "x", spacing: 10 }))
      .mark((d: typeof lakes) =>
        chart(d, {
          scales: { species: { color: d[0].lake === "B" ? middle : others } },
        })
          .flow(spread({ by: "species", dir: "x" }))
          .mark(rect({ h: "n", fill: "species" }))
      )
      .toDisplayList({ axes: false, legend });
  {
    const dl = await highlight(Color.palette(hues), Color.palette(grays));
    const fillOf = (lake: string, species: string) =>
      (items(dl) as any[]).find(
        (i) =>
          i.kind === "rect" &&
          i.datum?.[0]?.lake === lake &&
          i.datum?.[0]?.species === species
      )?.style?.fill;
    // The domain is Bass, Trout, Perch: first seen in lake A.
    const order = ["Bass", "Trout", "Perch"];
    check(
      "nested palette: the middle panel is drawn in its own palette",
      order.every((s, i) => fillOf("B", s) === hues[i]),
      order.map((s) => fillOf("B", s))
    );
    check(
      "nested palette: the other panels in theirs, each species in its slot",
      order.every(
        (s, i) => fillOf("A", s) === grays[i] && fillOf("C", s) === grays[i]
      ),
      order.map((s) => [fillOf("A", s), fillOf("C", s)])
    );
  }
  // The domain stays the outer one: the panels' bars share one height
  // scale and one legend's keys, unlike a panel that owns its species.
  {
    // The panels' own axis labels name each species too: count what the
    // legend adds.
    const bass = async (legend: boolean) =>
      textsOf(
        await highlight(Color.palette(hues), Color.palette(grays), legend)
      ).filter((t) => t === "Bass").length;
    const entries = (await bass(true)) - (await bass(false));
    check(
      "nested palette: the owner draws one entry per range, over one domain",
      entries === 2,
      entries
    );
  }

  // A statement equal to the one it would inherit changes nothing: no
  // second legend entry, the same colors. Two statements of equal value
  // are one range, though they are two objects.
  {
    const legendKeys = async (inner: any) => {
      const bass = async (legend: boolean) =>
        textsOf(await drawn(inner, legend)).filter((t) => t === "Bass").length;
      return (await bass(true)) - (await bass(false));
    };
    const drawn = (inner: any, legend: boolean) =>
      chart(lakes, {
        w: 300,
        h: 100,
        scales: { species: { color: Color.palette(hues) } },
      })
        .flow(spread({ by: "lake", dir: "x", spacing: 10 }))
        .mark((d: typeof lakes) =>
          chart(
            d,
            inner === undefined || d[0].lake !== "B"
              ? {}
              : { scales: { species: { color: inner } } }
          )
            .flow(spread({ by: "species", dir: "x" }))
            .mark(rect({ h: "n", fill: "species" }))
        )
        .toDisplayList({ axes: false, legend });
    check(
      "a restatement equal by value adds no legend",
      (await legendKeys(Color.palette([...hues]))) === 1 &&
        (await legendKeys(undefined)) === 1
    );
    check(
      "a restatement that differs adds a legend entry over the same domain",
      (await legendKeys(Color.palette(grays))) === 2
    );
    // A range no mark is drawn with has no entry: every panel restating
    // grays leaves the root's palette unused.
    const everyPanel = async (legend: boolean) =>
      textsOf(
        await chart(lakes, {
          w: 300,
          h: 100,
          scales: { species: { color: Color.palette(hues) } },
        })
          .flow(spread({ by: "lake", dir: "x", spacing: 10 }))
          .mark(
            chart({ scales: { species: { color: Color.palette(grays) } } })
              .flow(spread({ by: "species", dir: "x" }))
              .mark(rect({ h: "n", fill: "species" }))
          )
          .toDisplayList({ axes: false, legend })
      ).filter((t) => t === "Bass").length;
    check(
      "a range no mark is drawn with draws no legend entry",
      (await everyPanel(true)) - (await everyPanel(false)) === 1
    );
  }

  // Two gradients over one field: each group is drawn in its own, and both
  // span the field's one domain, 0 (the bars) to the largest value of
  // either group.
  {
    const groups = [
      { g: "warm", k: "a", value: 20 },
      { g: "warm", k: "b", value: 40 },
      { g: "cold", k: "a", value: 60 },
      { g: "cold", k: "b", value: 80 },
    ];
    const warm = Color.gradient(["#ffffff", "#ff0000"]);
    const cold = Color.gradient(["#ffffff", "#0000ff"]);
    const draw = (legend: boolean) =>
      chart(groups, { w: 200, h: 100 })
        .flow(spread({ by: "g", dir: "x", spacing: 10 }))
        .mark((d: typeof groups) =>
          chart(d, {
            scales: { value: { color: d[0].g === "warm" ? warm : cold } },
          })
            .flow(spread({ by: "k", dir: "x" }))
            .mark(rect({ h: "value", fill: "value" }))
        )
        .toDisplayList({ axes: false, legend });
    const f = fillsByKey(await draw(false), "value");
    const w = createGradientScale(warm, [0, 80]);
    const c = createGradientScale(cold, [0, 80]);
    check(
      "nested gradients over one field: each group in its own, one domain",
      f.get(20) === w(20) &&
        f.get(40) === w(40) &&
        f.get(60) === c(60) &&
        f.get(80) === "#0000ff",
      [...f]
    );
    const texts = textsOf(await draw(true));
    check(
      "nested gradients: two colorbars, each over the one domain",
      texts.filter((t) => t === "0").length === 2 &&
        texts.filter((t) => t === "80").length === 2,
      texts
    );
  }

  // A kind key follows the same walk: a nested `discrete` colors its own
  // subtree, the outer one the rest.
  {
    const dl = await chart(lakes, {
      w: 300,
      h: 100,
      scales: { discrete: { color: Color.palette(grays) } },
    })
      .flow(spread({ by: "lake", dir: "x", spacing: 10 }))
      .mark((d: typeof lakes) =>
        chart(
          d,
          d[0].lake === "B"
            ? { scales: { discrete: { color: Color.palette(hues) } } }
            : {}
        )
          .flow(spread({ by: "species", dir: "x" }))
          .mark(rect({ h: "n", fill: "species" }))
      )
      .toDisplayList({ axes: false, legend: false });
    const fillOf = (lake: string) =>
      (items(dl) as any[]).find(
        (i) =>
          i.kind === "rect" &&
          i.datum?.[0]?.lake === lake &&
          i.datum?.[0]?.species === "Trout"
      )?.style?.fill;
    check(
      "a nested kind key colors its own subtree",
      fillOf("B") === hues[1] &&
        fillOf("A") === grays[1] &&
        fillOf("C") === grays[1],
      ["A", "B", "C"].map(fillOf)
    );
  }

  // A field's own entry comes before a kind key, however near the key.
  {
    const dl = await chart(lakes, {
      w: 300,
      h: 100,
      scales: { species: { color: Color.palette(grays) } },
    })
      .flow(spread({ by: "lake", dir: "x", spacing: 10 }))
      .mark(
        chart({ scales: { discrete: { color: Color.palette(hues) } } })
          .flow(spread({ by: "species", dir: "x" }))
          .mark(rect({ h: "n", fill: "species" }))
      )
      .toDisplayList({ axes: false, legend: false });
    const fill = (items(dl) as any[]).find(
      (i) => i.kind === "rect" && i.datum?.[0]?.species === "Bass"
    )?.style?.fill;
    check(
      "a field's own entry comes before a nearer kind key",
      fill === grays[0],
      fill
    );
  }
}

/** A `scales` entry's `size`: the top of the field's domain is drawn that
 *  many pixels long, at a point, with a stated domain, on a row and on
 *  bars, and the errors. */
async function sizes() {
  const towns = [
    { town: "A", x: 1, y: 1, pop: 100 },
    { town: "B", x: 2, y: 3, pop: 400 },
    { town: "C", x: 3, y: 2, pop: 25 },
  ];
  const bubbles = (scales?: any, mark: any = circle({ area: "pop" })) =>
    chart(towns, { w: 300, h: 200, scales })
      .flow(scatter({ by: "town", x: "x", y: "y" }))
      .mark(mark)
      .toDisplayList({ axes: false, legend: false });
  const diameters = (dl: any): Map<string, number> =>
    new Map(
      (items(dl) as any[])
        .filter((i) => i.kind === "ellipse")
        .map((i) => [i.datum[0].town, 2 * i.rx])
    );

  const fit = diameters(await bubbles());
  check(
    "with no size the largest glyph at a point is 30 pixels wide",
    near(fit.get("B")!, 30),
    fit
  );
  const sized = diameters(await bubbles({ pop: { size: 60 } }));
  check(
    "size: 60 draws the top of the domain 60 pixels wide",
    near(sized.get("B")!, 60),
    sized
  );
  check(
    "other values keep area semantics: a quarter of the area, half as wide",
    near(sized.get("A")!, 30) && near(sized.get("C")!, 15),
    sized
  );
  const stated = diameters(
    await bubbles({ pop: { domain: [0, 1600], size: 60 } })
  );
  check(
    "with a stated domain the stated top is drawn 60 wide, past the data",
    near(stated.get("B")!, 30) && near(stated.get("A")!, 15),
    stated
  );
  const statedOnly = diameters(await bubbles({ pop: { domain: [0, 400] } }));
  check(
    "a stated domain equal to the data's draws what the collected one does",
    near(statedOnly.get("B")!, fit.get("B")!),
    statedOnly
  );
  const radii = diameters(
    await bubbles({ pop: { domain: [0, 800], size: 60 } }, circle({ r: "pop" }))
  );
  check(
    "a circle's r: the top of the domain is the diameter that size",
    near(radii.get("B")!, 30),
    radii
  );

  const lakes = [
    { lake: "A", count: 10 },
    { lake: "B", count: 40 },
    { lake: "C", count: 20 },
  ];
  const row = (scales: any, size: object = { w: 400, h: 200 }) =>
    chart(lakes, { ...size, scales })
      .flow(spread({ by: "lake", dir: "x", spacing: 8 }))
      .mark(circle({ area: "count" }))
      .toDisplayList({ axes: false, legend: false });
  const rowSizes = (dl: any) =>
    (items(dl) as any[])
      .filter((i) => i.kind === "ellipse")
      .map((i) => 2 * i.rx);
  const sizedRow = rowSizes(await row({ count: { size: 40 } }));
  check(
    "on a row of circles the largest is size wide, in a chart with a size",
    near(Math.max(...sizedRow), 40) && near(Math.min(...sizedRow), 20),
    sizedRow
  );
  const freeRow = rowSizes(await row({ count: { size: 40 } }, {}));
  check("and in a chart with none", near(Math.max(...freeRow), 40), freeRow);
  const statedRow = rowSizes(
    await row({ count: { domain: [0, 160], size: 40 } })
  );
  check(
    "on a row with a stated domain the stated top is size wide: 40 of 160 is half",
    near(Math.max(...statedRow), 20) && near(Math.min(...statedRow), 10),
    statedRow
  );
  const statedRowR = rowSizes(
    await chart(lakes, {
      w: 400,
      h: 200,
      scales: { count: { domain: [0, 80], size: 40 } },
    })
      .flow(spread({ by: "lake", dir: "x", spacing: 8 }))
      .mark(circle({ r: "count" }))
      .toDisplayList({ axes: false, legend: false })
  );
  check(
    "and with r: a circle of the stated top is size across",
    near(Math.max(...statedRowR), 20),
    statedRowR
  );

  const bars = (scales: any, size: object = { w: 300, h: 200 }) =>
    chart(lakes, { ...size, scales })
      .flow(spread({ by: "lake", dir: "x", spacing: 8 }))
      .mark(rect({ h: "count" }))
      .toDisplayList({ axes: false, legend: false });
  const heights = (dl: any) =>
    (items(dl) as any[])
      .filter((i) => i.kind === "rect" && i.datum?.[0]?.lake !== undefined)
      .map((i) => i.h);
  const sizedBars = heights(await bars({ count: { size: 40 } }));
  check(
    "on bars the top of the domain is size tall: count 40 is 40 pixels",
    near(sizedBars[0], 10) && near(sizedBars[1], 40),
    sizedBars
  );
  const warned: string[] = [];
  const warn = console.warn;
  console.warn = (...args: unknown[]) => void warned.push(args.join(" "));
  let tall: number[];
  try {
    tall = heights(await bars({ count: { size: 400 } }));
  } finally {
    console.warn = warn;
  }
  check(
    "a size longer than the chart's room draws past it, and the layout warns",
    near(Math.max(...tall), 400) &&
      warned.some((w) => w.includes("overflows on y")),
    { tall, warned }
  );

  const kindSize = await thrown(() =>
    bars({ continuous: { size: 40 } } as any)
  );
  check(
    "a size under a kind key is an error",
    kindSize.includes('"continuous" names a kind of values') &&
      kindSize.includes("{ <field>: { size: 40 } }"),
    kindSize
  );
  const badSize = await thrown(() => bars({ count: { size: 0 } }));
  check(
    "a size that is not a number above 0 is an error",
    badSize.includes("scales.count.size is 0"),
    badSize
  );
  const nested = await thrown(() =>
    chart(lakes, { w: 300, h: 200 })
      .flow(spread({ by: "lake", dir: "x" }))
      .mark(
        chart({ scales: { count: { size: 40 } } }).mark(rect({ h: "count" }))
      )
      .toDisplayList({ axes: false, legend: false })
  );
  check(
    "a nested size over the domain around it is an error",
    nested.includes("states a size but no domain") &&
      nested.includes("State `size` on the chart that owns the field's values"),
    nested
  );
  for (const panel of [{}, { w: 50, h: 100 }]) {
    const owned = heights(
      await chart(lakes, { w: 300, h: 200 })
        .flow(spread({ by: "lake", dir: "x" }))
        .mark(
          chart({
            ...panel,
            scales: { count: { domain: "independent", size: 40 } },
          }).mark(rect({ h: "count" }))
        )
        .toDisplayList({ axes: false, legend: false })
    );
    check(
      `a nested chart that owns the domain states its own size (${"w" in panel ? "sized" : "unsized"})`,
      owned.every((h) => near(h, 40)),
      owned
    );
  }
  const shared = heights(
    await bars({
      count: {
        domain: [0, 80],
        size: 40,
        color: Color.gradient(["#fff", "#000"]),
      },
    })
  );
  check("size, domain and color share one entry", near(shared[1], 20), shared);
}

/** A value that is a literal color is drawn as itself under every range,
 *  and takes no palette slot. */
async function literalColors() {
  const flags = [
    { team: "Reds", wins: 12, hex: "#e15759", kind: "a" },
    { team: "Blues", wins: 15, hex: "#4e79a7", kind: "b" },
    { team: "Plain", wins: 9, hex: "plain", kind: "c" },
  ];
  const bars = (scales?: object) =>
    chart(flags, { w: 200, h: 100, ...(scales ? { scales } : {}) })
      .flow(spread({ by: "team", dir: "x" }))
      .mark(rect({ h: "wins", fill: "hex" }))
      .toDisplayList({ axes: false, legend: false });
  const gold = Color.palette(["gold", "silver"]);
  for (const [what, scales] of [
    ["the default range", undefined],
    ["a discrete palette", { discrete: { color: gold } }],
  ] as const) {
    const f = fillsByKey(await bars(scales), "hex");
    check(
      `literal colors under ${what}: drawn as themselves, the rest take the first slot`,
      f.get("#e15759") === "#e15759" &&
        f.get("#4e79a7") === "#4e79a7" &&
        f.get("plain") === (scales ? "gold" : "#4190c5"),
      [...f]
    );
  }
  // A mixed field may state a palette of its own: the colors keep theirs.
  const mixed = fillsByKey(await bars({ hex: { color: gold } }), "hex");
  check(
    "a field of some literal colors under its own palette",
    mixed.get("#e15759") === "#e15759" && mixed.get("plain") === "gold",
    [...mixed]
  );
  // A field whose values are all colors cannot state a color of its own.
  const message = await thrown(() =>
    chart(flags.slice(0, 2), { scales: { hex: { color: gold } } })
      .flow(spread({ by: "team", dir: "x" }))
      .mark(rect({ h: "wins", fill: "hex" }))
      .toDisplayList({ w: 200, h: 100 })
  );
  check(
    "a palette on a field of colors is an error",
    message.includes(
      "the values of `hex` are colors and are drawn as themselves"
    ),
    message
  );
  // A literal color starts as one and parses as one: "#1" and "#2" are
  // categories, which take palette slots.
  const numbered = fillsByKey(
    await chart(
      [
        { team: "#1", wins: 12 },
        { team: "#2", wins: 15 },
        { team: "#e15759", wins: 9 },
      ],
      { w: 200, h: 100 }
    )
      .flow(spread({ by: "team", dir: "x" }))
      .mark(rect({ h: "wins", fill: "team" }))
      .toDisplayList({ axes: false, legend: false }),
    "team"
  );
  check(
    'categories "#1" and "#2" take palette colors; "#e15759" is drawn as itself',
    numbered.get("#1") === "#4190c5" &&
      numbered.get("#2") === "#f2cf57" &&
      numbered.get("#e15759") === "#e15759",
    [...numbered]
  );
}

/** A key of `scales` is always a unit's name: a declared unit's, or a
 *  plain column's, which is its own unit. */
async function unitKeys() {
  const prices = [
    { item: "a", price: 40, cost: 10, qty: 3 },
    { item: "b", price: 60, cost: 30, qty: 5 },
  ];
  const twoCharts = (scales: object, values: object) =>
    spread({ dir: "x" }, [
      chart(typed(prices, { values } as any), { w: 120, h: 100, scales })
        .flow(spread({ by: "item", dir: "x" }))
        .mark(rect({ h: "price" })),
      chart(typed(prices, { values } as any), { w: 120, h: 100, scales })
        .flow(spread({ by: "item", dir: "x" }))
        .mark(rect({ h: "cost" })),
    ]).toDisplayList({ w: 300, h: 140 });
  const usd = { price: "usd", cost: "usd" };
  // The unit's name covers every column in it.
  const byUnit = textsOf(await twoCharts({ usd: { domain: [0, 200] } }, usd));
  check(
    "a unit's key covers every column in it",
    byUnit.filter((t) => t === "200").length === 2,
    byUnit
  );
  // A column in a declared unit is reached through the unit only.
  const byColumn = await thrown(() =>
    twoCharts({ price: { domain: [0, 200] } }, usd)
  );
  check(
    "a key that names a column in a unit is an error that names the unit",
    byColumn.includes(`scales names "price", which is in the unit "usd"`) &&
      byColumn.includes("scales: { usd: ... }"),
    byColumn
  );
  const byColor = await thrown(() =>
    chart(typed(prices, { values: { qty: "pieces" } }), {
      scales: { qty: { color: Color.gradient("blues") } },
    })
      .flow(spread({ by: "item", dir: "x" }))
      .mark(rect({ h: 10, fill: "qty" }))
      .toDisplayList({ w: 200, h: 100 })
  );
  check(
    "a color key that names a column in a unit is an error too",
    byColor.includes(`which is in the unit "pieces"`),
    byColor
  );
  // A declared quantity name is a title, not a unit: the column keys it.
  const named = { price: { name: "Pay" } };
  const byQuantity = await thrown(() =>
    twoCharts({ Pay: { domain: [0, 200] } }, named)
  );
  check(
    "a quantity's name is not a key",
    byQuantity.includes(`scales names "Pay", which is no scale under it`),
    byQuantity
  );
  check(
    "a plain column is its own unit, even with a quantity name",
    textsOf(await twoCharts({ price: { domain: [0, 200] } }, named)).includes(
      "200"
    )
  );
  // A plain column named as a unit it is not in would make a key name both.
  const flags = [
    { team: "Reds", wins: 12, tone: "warm" },
    { team: "Blues", wins: 15, tone: "cool" },
  ];
  const toneBars = (values?: TypedOptions["values"]) =>
    chart(typed(flags, { values }), { w: 200, h: 100 })
      .flow(spread({ by: "team", dir: "x" }))
      .mark(rect({ h: "wins", fill: "tone" }))
      .toDisplayList({ axes: false, legend: false });
  const clash = await thrown(() => toneBars());
  check(
    "a plain column named as a unit is an error",
    clash.includes(
      `The column "tone" has the same name as the unit "tone", and the theme states scales.tone, which would name both; give the column a unit of its own`
    ),
    clash
  );
  const mood = fillsByKey(await toneBars({ tone: Unit("mood") }), "tone");
  check(
    "a column named tone in a unit of its own draws the default colors",
    mood.get("warm") === "#4190c5" && mood.get("cool") === "#f2cf57",
    [...mood]
  );
  // A column only split by, never drawn through a range, may share a name.
  const splitOnly = await thrown(() =>
    chart(flags)
      .flow(spread({ by: "tone", dir: "x" }))
      .mark(rect({ h: "wins" }))
      .toDisplayList({ w: 200, h: 100 })
  );
  check(
    "a column named tone that is only split by is fine",
    splitOnly === "",
    splitOnly
  );
  // The theme's tone entry states a color only, so a plain tone column
  // drawn as a position is no ambiguity.
  const tonePosition = await thrown(() =>
    chart([
      { team: "Reds", tone: 3 },
      { team: "Blues", tone: 5 },
    ])
      .flow(spread({ by: "team", dir: "x" }))
      .mark(rect({ h: "tone" }))
      .toDisplayList({ w: 200, h: 100 })
  );
  check(
    "a plain tone column drawn as a height is fine: the theme states only its color",
    tonePosition === "",
    tonePosition
  );
  // An ambiguity exists only where a key exists: a plain column named as a
  // declared unit is fine until a key of that name is stated around it.
  const cats = [
    { c: "a", count: 3, w: 1 },
    { c: "a", count: 3, w: 2 },
    { c: "b", count: 5, w: 3 },
  ];
  const countBars = (scales?: object) =>
    chart(cats, scales ? { scales } : {})
      .flow(spread({ by: "c", dir: "x" }))
      .mark(rect({ h: "count", w: field("w").count() }))
      .toDisplayList({ w: 200, h: 100 });
  const noKey = await thrown(() => countBars());
  check(
    "a plain count column beside .count() is fine with no count key",
    noKey === "",
    noKey
  );
  const countKey = await thrown(() =>
    countBars({ count: { domain: [0, 10] } })
  );
  check(
    "a stated count key over a plain count column and .count() is an error",
    countKey.includes(
      `The column "count" has the same name as the unit "count", and the chart states scales.count`
    ),
    countKey
  );
  const times = [
    { t: "2024-01-01", instant: 1 },
    { t: "2024-02-01", instant: 4 },
  ];
  const instant = await thrown(() =>
    chart(typed(times, { values: { t: Unit.time() } }))
      .flow(scatter({ x: "t", y: "instant" }))
      .mark(circle({ r: 3 }))
      .toDisplayList({ w: 200, h: 100 })
  );
  check(
    "a plain instant column beside a time column is fine",
    instant === "",
    instant
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
