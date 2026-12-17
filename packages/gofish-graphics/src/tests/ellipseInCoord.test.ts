/**
 * A circle sized by data is a length of the space it is in, on both axes
 * (`ellipse.tsx`). Inside a coordinate space the two sizes need not be in
 * units that compare (radians and pixels in polar), so its aspect lock
 * compares nothing: each axis maps its own size, and the ellipse's outline
 * bends with the map. Outside one, both axes are pixels, and the lock keeps
 * the circle round where the axes' σ differ. A circle sized in pixels is
 * drawn flat at its mapped center, as before.
 *
 * Run: `tsx src/tests/ellipseInCoord.test.ts` (wired as
 * `pnpm test:ellipse-in-coord`).
 */
import * as GoFish from "../lib";
import { check, items, report } from "./testHelpers";

const { circle, Coord, fr, layer, spread, value } = GoFish as any;

/** Three circles with data radii 1, 2 and 3, side by side on x. */
const circles = (coord?: unknown) =>
  layer({ coord, w: 300, h: 300 }, [
    spread(
      { dir: "x", spacing: fr(1) },
      [1, 2, 3].map((r) => circle({ r: value(r), fill: "black" }))
    ),
  ]);

/** The [x, y] pairs of a path's `d`. */
const pointsOf = (d: string): [number, number][] => {
  const nums = (d.match(/-?\d+(\.\d+)?(e-?\d+)?/g) ?? []).map(Number);
  const out: [number, number][] = [];
  for (let i = 0; i + 1 < nums.length; i += 2) out.push([nums[i], nums[i + 1]]);
  return out;
};

async function main() {
  console.log("\n# a circle sized by data is a length of its space");

  // In polar: each circle is drawn as its outline bent through the map, a
  // closed path of many points, never a box's four corners (a wedge) and
  // never an ellipse shrunk to the smaller of radians and pixels.
  {
    const dl = await circles(Coord.polar()).toDisplayList();
    const paths = items(dl).filter((it: any) => it.kind === "path");
    const ellipses = items(dl).filter((it: any) => it.kind === "ellipse");
    const sizes = paths.map((it: any) => {
      const ps = pointsOf(it.d);
      const xs = ps.map((p) => p[0]);
      const ys = ps.map((p) => p[1]);
      return {
        n: ps.length,
        w: Math.max(...xs) - Math.min(...xs),
        h: Math.max(...ys) - Math.min(...ys),
      };
    });
    check(
      "data circles in polar draw bent outlines of their own size",
      ellipses.length === 0 &&
        sizes.length === 3 &&
        sizes.every((s) => s.n >= 300 && s.w > 10 && s.h > 10),
      JSON.stringify(sizes)
    );
  }

  // Out of a coordinate space the σ of x (three circles and their gaps
  // across 300 px) and of y (the tallest circle) differ: the lock keeps
  // each circle round.
  {
    const dl = await circles().toDisplayList();
    const radii = items(dl)
      .filter((it: any) => it.kind === "ellipse")
      .map((it: any) => [it.rx, it.ry]);
    check(
      "data circles out of a coordinate space stay round when σ differ",
      radii.length === 3 &&
        radii.every(([rx, ry]: number[]) => Math.abs(rx - ry) < 1e-6) &&
        radii[2][0] > radii[0][0],
      JSON.stringify(radii)
    );
  }

  // A circle sized in pixels in polar is drawn flat, at its pixel radius.
  {
    const dl = await layer({ coord: Coord.polar(), w: 300, h: 300 }, [
      circle({ r: 6, fill: "black" }),
    ]).toDisplayList();
    const radii = items(dl)
      .filter((it: any) => it.kind === "ellipse")
      .map((it: any) => [it.rx, it.ry]);
    check(
      "a pixel circle in polar is drawn flat at its radius",
      radii.length === 1 && radii[0][0] === 6 && radii[0][1] === 6,
      JSON.stringify(radii)
    );
  }

  report();
}

main().catch((e) => {
  console.error(e);
  (globalThis as any).process.exit(1);
});
