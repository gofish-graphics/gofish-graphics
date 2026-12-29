/**
 * Regression test for #1551: a coordinate space rendered without an explicit
 * `w` or `h` receives `UNSIZED` (`NaN`) from the root layout pass and must
 * fall back to `DEFAULT_CANVAS_SIZE` instead of drawing its marks at `NaN`.
 */

// @ts-ignore -- dist may not exist at typecheck time; the test script builds first.
import * as GoFish from "../../dist/index.js";
import { check, items, report } from "./testHelpers";

const { chart, scatter, circle, Coord } = GoFish as any;

async function main() {
  // Exact reproduction from #1551: geo chart with no w or h
  const geoDl = await chart(
    [
      { lon: 10, lat: 20 },
      { lon: 30, lat: 40 },
    ],
    { coord: Coord.geo("equalEarth") }
  )
    .flow(scatter({ x: "lon", y: "lat" }))
    .mark(circle({ r: 3 }))
    .toDisplayList({});

  const geoDots = items(geoDl).filter((it) => it.kind === "ellipse");
  check("geo without w/h draws both dots", geoDots.length === 2, geoDots.length);
  check(
    "geo without w/h draws dots at finite coordinates",
    geoDots.every((d) => Number.isFinite(d.cx) && Number.isFinite(d.cy)),
    geoDots.map((d) => [d.cx, d.cy])
  );
  check(
    "geo without w/h separates distinct data points",
    geoDots.length === 2 &&
      Math.hypot(geoDots[1].cx - geoDots[0].cx, geoDots[1].cy - geoDots[0].cy) > 1,
    geoDots.map((d) => [d.cx, d.cy])
  );

  // Only w provided, h omitted
  const geoOnlyW = await chart(
    [
      { lon: 10, lat: 20 },
      { lon: 30, lat: 40 },
    ],
    { coord: Coord.geo("equalEarth") }
  )
    .flow(scatter({ x: "lon", y: "lat" }))
    .mark(circle({ r: 3 }))
    .toDisplayList({ w: 600 });

  const geoOnlyWDots = items(geoOnlyW).filter((it) => it.kind === "ellipse");
  check(
    "geo with only w draws dots at finite coordinates",
    geoOnlyWDots.length === 2 &&
      geoOnlyWDots.every((d) => Number.isFinite(d.cx) && Number.isFinite(d.cy)),
    geoOnlyWDots.map((d) => [d.cx, d.cy])
  );

  // Ternary without w or h
  const ternaryDl = await chart(
    [
      { a: 30, b: 40, c: 30 },
      { a: 60, b: 20, c: 20 },
    ],
    { coord: Coord.ternary() }
  )
    .flow(scatter({ x: "a", y: "b" }))
    .mark(circle({ r: 3 }))
    .toDisplayList({});

  const ternaryDots = items(ternaryDl).filter((it) => it.kind === "ellipse");
  check(
    "ternary without w/h draws dots at finite, distinct coordinates",
    ternaryDots.length === 2 &&
      ternaryDots.every((d) => Number.isFinite(d.cx) && Number.isFinite(d.cy)) &&
      Math.hypot(
        ternaryDots[1].cx - ternaryDots[0].cx,
        ternaryDots[1].cy - ternaryDots[0].cy
      ) > 1,
    ternaryDots.map((d) => [d.cx, d.cy])
  );

  report("coordUnsized");
}

main();
