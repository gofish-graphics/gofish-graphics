// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Flattening the Scenegraph — /internals/layout/coord-flattening
// </gofish-wiki>

import { CoordinateTransform } from "./coord";
import { PIXEL, RADIAN } from "../measure";
import type { ScopeSolution } from "../solver/scopes";
import { withWire, type CoordWire } from "../wire";
import { placePlane, planeImage } from "./operand";

export type SpiralOptions = {
  /**
   * How far apart the turns are, in data units of `y`: one turn moves
   * `pitch` out. Default: the whole budget on `y`, so a turn's band sits
   * just outside the turn before it.
   */
  pitch?: number;
  /**
   * How much of `x` one turn is, in data units. Default: the whole of `x`
   * is one turn.
   */
  period?: number;
};

/**
 * An Archimedean spiral: `x` runs clockwise from 12 o'clock, `period` of
 * it to a turn, and `y` runs out from the center, each turn `pitch`
 * farther out than the one before.
 *
 * Its options are in data units, read from the scopes its content is fit
 * with. The spiral is never scaled, so a pixel on `y` stays a pixel: its
 * radial budget is the largest whose whole spiral fits the room.
 */
export const spiral = (opts: SpiralOptions = {}): CoordinateTransform => {
  const { pitch, period } = opts;
  for (const [name, v] of [
    ["pitch", pitch],
    ["period", period],
  ] as const)
    if (v !== undefined && !(v > 0))
      throw new Error(
        `Coord.spiral({ ${name} }): ${name} is a length in data units ` +
          `greater than 0, but it is ${String(v)}.`
      );
  return withWire<CoordinateTransform, CoordWire>(
    {
      type: "spiral",
      // `x` is the turn, in radians (a turn's budget is 2π, whatever its
      // `period`), and `y` the distance out, in pixels: the spiral is
      // never scaled.
      coordinates: [
        { name: "x", unit: RADIAN },
        { name: "y", unit: PIXEL },
      ],
      // Used only before `fit` runs.
      transform: (p) => p,
      domain: [
        { min: 0, max: 2 * Math.PI, size: 2 * Math.PI },
        { min: 0, max: 100, size: 100 },
      ],
      fit: ({ size, padding, scopes }) => {
        const room: [number, number] = [
          Math.max(size[0] - 2 * padding, 1),
          Math.max(size[1] - 2 * padding, 1),
        ];
        /** The σ the content is fit with on `axis`, which an option in
         *  data units is scaled by. */
        const sigma = (
          solved: ScopeSolution | undefined,
          axis: 0 | 1,
          option: string
        ): number => {
          if (solved?.sigma === undefined)
            throw new Error(
              `Coord.spiral({ ${option} }): ${option} is in data units, but ` +
                `nothing in the spiral places data on ${axis === 0 ? "x" : "y"}.`
            );
          return solved.sigma;
        };
        // A turn, in budget units. The angle's budget is always a turn, so
        // its scope is fit once.
        const turn =
          period === undefined
            ? 2 * Math.PI
            : period * sigma(scopes([2 * Math.PI, 1])[0], 0, "period");
        /** The spiral whose radial budget is `radius`: its budget, and its
         *  map. */
        const at = (radius: number) => {
          const budget: [number, number] = [2 * Math.PI, radius];
          // The distance between turns, in budget units.
          const out =
            pitch === undefined
              ? radius
              : pitch * sigma(scopes(budget)[1], 1, "pitch");
          const map = (u: number, v: number): [number, number] => {
            const turns = u / turn;
            const r = v + out * turns;
            const a = 2 * Math.PI * turns;
            return [r * Math.sin(a), r * Math.cos(a)];
          };
          return { budget, map };
        };
        // The spiral is not scaled to fit, so a pixel on y stays a pixel:
        // its radial budget is the largest whose whole spiral fits the
        // room, found by bisection (the spiral grows with its budget).
        const fits = (radius: number) => {
          const { budget, map } = at(radius);
          const b = planeImage(map, budget, { N: 48 });
          return b.maxX - b.minX <= room[0] && b.maxY - b.minY <= room[1];
        };
        let lo = 0;
        let hi = Math.min(room[0], room[1]) / 2;
        if (fits(hi)) lo = hi;
        else
          for (let i = 0; i < 30 && hi - lo > 1e-3; i++) {
            const mid = (lo + hi) / 2;
            if (fits(mid)) lo = mid;
            else hi = mid;
          }
        const { budget, map } = at(Math.max(lo, 1e-3));
        return { budget, ...placePlane(map, budget) };
      },
    },
    { kind: "coord", type: "spiral", opts }
  );
};
