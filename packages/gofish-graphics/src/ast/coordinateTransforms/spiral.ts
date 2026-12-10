// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Flattening the Scenegraph — /internals/layout/coord-flattening
// </gofish-wiki>

import { CoordinateTransform } from "./coord";
import { withWire, type CoordWire } from "../wire";
import { fitPlane } from "./operand";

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
 * with, so its map is built after they are solved. The whole spiral is
 * then fit into the room.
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
      // Used only before `fit` runs.
      transform: (p) => p,
      domain: [
        { min: 0, max: 2 * Math.PI, size: 2 * Math.PI },
        { min: 0, max: 100, size: 100 },
      ],
      fit: ({ size, padding, scopes }) => {
        const radius = Math.max(Math.min(size[0], size[1]) / 2 - padding, 1);
        const budget: [number, number] = [2 * Math.PI, radius];
        // The scopes the content is fit to the budget with: an option in
        // data units reads its axis's scale from data units to the
        // budget's.
        const solved =
          period === undefined && pitch === undefined
            ? undefined
            : scopes(budget);
        const sigma = (axis: 0 | 1, option: string): number => {
          const s = solved?.[axis]?.sigma;
          if (s === undefined)
            throw new Error(
              `Coord.spiral({ ${option} }): ${option} is in data units, but ` +
                `nothing in the spiral places data on ${axis === 0 ? "x" : "y"}.`
            );
          return s;
        };
        // A turn and the distance between turns, in budget units.
        const turn =
          period === undefined ? 2 * Math.PI : period * sigma(0, "period");
        const out = pitch === undefined ? radius : pitch * sigma(1, "pitch");
        const map = (u: number, v: number): [number, number] => {
          const turns = u / turn;
          const r = v + out * turns;
          const a = 2 * Math.PI * turns;
          return [r * Math.sin(a), r * Math.cos(a)];
        };
        return { budget, ...fitPlane(map, budget, size, padding, false) };
      },
    },
    { kind: "coord", type: "spiral", opts }
  );
};
