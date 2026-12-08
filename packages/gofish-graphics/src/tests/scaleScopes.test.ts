/**
 * Scale scopes (`chart({ scales })`): a chart that makes a unit
 * "independent" fits that unit's domain over its own marks. Small figures
 * rendered to a display list, checking where the marks land.
 *
 * Run: `tsx src/tests/scaleScopes.test.ts` (wired as
 * `pnpm test:scale-scopes`).
 */
import { chart, spread, scatter, rect, circle } from "../lib";
import { check, items, report } from "./testHelpers";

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
    { scales: { rain: "independent" } },
  ]) {
    const dl = await panels(opts).toDisplayList({ w: 300, h: 220 });
    const a = fills(dl, "a");
    const c = fills(dl, "c");
    const name = JSON.stringify(opts.scales);
    check(
      `independent ${name}: each panel's tallest bar is as tall`,
      Math.abs(Math.max(...a.map((r) => r.h)) - Math.max(...c.map((r) => r.h))) <
        1e-6,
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
        chart(d, { scales: { rain: "independent" } })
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
      await panels({ scales: { snow: "independent" } }).toDisplayList({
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
  }

  report();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
