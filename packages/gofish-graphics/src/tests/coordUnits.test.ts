/**
 * A coordinate of a space says what it is measured in (`Coordinate.unit`,
 * coord.tsx), pixels when it says nothing. A pixel size is a length only on a
 * coordinate measured in pixels; on any other a mark sized in pixels is a
 * point of the space (`GoFishNode.pointOn`): it claims nothing there, and is
 * drawn at its pixel size at the mapped point. A box's aspect lock holds
 * only between sizes in one unit (`lockAspect` in dims.ts).
 *
 * Run: `tsx src/tests/coordUnits.test.ts` (wired as `pnpm test:coord-units`).
 */
import * as GoFish from "../lib";
import { coordinatesOf } from "../ast/coordinateTransforms/coord";
import { lockAspect } from "../ast/dims";
import { DEGREE, PIXEL, RADIAN } from "../ast/measure";
import { check, items, report, type Pt } from "./testHelpers";

const { circle, Coord, fr, layer, rect, spread, value } = GoFish as any;

const N = 6;
const TURN = 2 * Math.PI;

/** The clock angle of `p` about the center of a 300 x 300 canvas: 0 at
 *  12 o'clock, clockwise. */
const clockAngle = ([x, y]: Pt): number =>
  (Math.atan2(x - 150, 150 - y) + TURN) % TURN;

/** Whether `angles` step by a turn / N from 0: `N` points and `N` equal gaps
 *  fill the turn, one gap closing it. */
const evenSteps = (angles: number[]): boolean =>
  angles.every(
    (a, i) =>
      Math.abs(
        ((a - (i * TURN) / angles.length + TURN + 1e-9) % TURN) - 1e-9
      ) < 1e-6
  );

/** `N` marks made by `mark`, a share apart around a clock. */
const around = (mark: (i: number) => unknown) =>
  layer({ coord: Coord.clock(), w: 300, h: 300 }, [
    spread(
      { dir: "x", spacing: fr(1) },
      Array.from({ length: N }, (_, i) => mark(i))
    ),
  ]).toDisplayList();

async function main() {
  console.log("\n# a coordinate not in pixels says what it is measured in");

  {
    const units = (t: any) =>
      coordinatesOf(t).map((c) => (c.unit ?? PIXEL).unit);
    const shape = rect({ w: 100, h: 100 });
    const declared: [string, string[]][] = [
      ["polar", units(Coord.polar())],
      ["clock", units(Coord.clock())],
      ["wavy", units(Coord.wavy())],
      ["spiral", units(Coord.spiral())],
      ["along", units(Coord.along(shape))],
      ["envelope", units(Coord.envelope(shape))],
      ["geo", units(Coord.geo("equalEarth"))],
      ["ternary", units(Coord.ternary())],
    ];
    const expected: Record<string, string[]> = {
      polar: ["radian", "pixel"],
      clock: ["radian", "pixel"],
      wavy: ["pixel", "pixel"],
      spiral: ["radian", "pixel"],
      along: ["pixel", "pixel"],
      envelope: ["share of a span", "pixel"],
      geo: ["degree", "degree"],
      ternary: ["percent", "percent", "percent"],
    };
    check(
      "every space's coordinates are in the right units",
      declared.every(
        ([name, u]) => JSON.stringify(u) === JSON.stringify(expected[name])
      ),
      JSON.stringify(declared)
    );
  }

  console.log("\n# a pixel size is a point on an axis not in pixels");

  // On θ (radians) a mark sized in pixels claims nothing, so with a gap of
  // one share between neighbors the coord fits N shares to the turn: the
  // marks are a turn / N apart, whatever their size. The rule is the
  // node's, so a circle and a rect both keep it.
  {
    const dl = await around((i) =>
      circle({ r: 4 + 3 * i, y: 60, fill: "black" })
    );
    const centers = items(dl)
      .filter((it) => it.kind === "ellipse")
      .map((it) => [it.cx, it.cy] as Pt);
    const radii = items(dl)
      .filter((it) => it.kind === "ellipse")
      .map((it) => it.rx);
    check(
      "pixel circles a share apart in polar are a turn / N apart",
      centers.length === N && evenSteps(centers.map(clockAngle)),
      JSON.stringify(centers.map(clockAngle))
    );
    check(
      "a point is drawn at its pixel size",
      radii.every((r, i) => r === 4 + 3 * i),
      JSON.stringify(radii)
    );
  }
  {
    const dl = await around((i) =>
      rect({ w: 6 + 4 * i, h: 10, y: 60, fill: "black" })
    );
    const rects = items(dl).filter(
      (it) => it.kind === "rect" || it.kind === "path"
    );
    const centers = rects.map((it) =>
      it.kind === "rect"
        ? ([it.x! + it.w! / 2, it.y! + it.h! / 2] as Pt)
        : ([NaN, NaN] as Pt)
    );
    check(
      "pixel rects a share apart in polar are a turn / N apart",
      centers.length === N && evenSteps(centers.map(clockAngle)),
      JSON.stringify(centers.map(clockAngle))
    );
  }
  // On r (pixels) a pixel size is a length: circles spread out from the
  // center with no gap sit at r = 10, 40 and 90, on one spoke.
  {
    const dl = await layer({ coord: Coord.clock(), w: 300, h: 300 }, [
      spread(
        { dir: "y", spacing: 0 },
        [10, 20, 30].map((r) => circle({ r, fill: "black" }))
      ),
    ]).toDisplayList();
    const cs = items(dl)
      .filter((it) => it.kind === "ellipse")
      .map((it) => [it.cx, it.cy] as Pt);
    const out = cs.map(([x, y]) => Math.hypot(x - 150, y - 150));
    check(
      "pixel circles spread on r keep their pixels",
      out.length === 3 &&
        [10, 40, 90].every((r, i) => Math.abs(out[i] - r) < 1e-6) &&
        cs.every(([x]) => Math.abs(x - 150) < 1e-6),
      JSON.stringify(cs)
    );
  }

  console.log("\n# the aspect lock holds between sizes in one unit");

  const data = { size: value(1), embedded: true };
  const ink = { size: 10, embedded: false };
  check(
    "two data sizes in pixels are contained in the ratio",
    JSON.stringify(lockAspect([40, 20], 1, [data, data], [PIXEL, PIXEL])) ===
      "[20,20]"
  );
  check(
    "two data sizes in one data unit are contained in the ratio",
    JSON.stringify(
      lockAspect([40, 20], 1, [data, data], [DEGREE, DEGREE])
    ) === "[20,20]"
  );
  check(
    "a data size in radians and one in pixels are each kept",
    JSON.stringify(lockAspect([0.3, 20], 1, [data, data], [RADIAN, PIXEL])) ===
      "[0.3,20]"
  );
  check(
    "a data size in radians does not set a size in pixels",
    JSON.stringify(
      lockAspect([0.3, 20], 1, [data, { embedded: true }], [RADIAN, PIXEL])
    ) === "[0.3,20]"
  );
  check(
    "ink is pixels on any axis, so two inks are held",
    JSON.stringify(lockAspect([40, 20], 1, [ink, ink], [RADIAN, PIXEL])) ===
      "[20,20]"
  );

  report();
}

main().catch((e) => {
  console.error(e);
  (globalThis as any).process.exit(1);
});
