// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Axes — /internals/frontend/axes
// </gofish-wiki>

import { ticks as d3Ticks, nice as d3Nice, tickStep } from "d3-array";

/**
 * Ticks and nicing on a unit's own steps (`HasUnit.steps`, measure.ts): the
 * round steps an amount in the unit takes, as degrees go by 15 and 30 and a
 * time axis goes by days and months. A unit with no steps takes the decimal
 * ones, 1, 2 and 5 times a power of ten, which is d3's rule, and these
 * functions are then exactly d3's `ticks` and `nice`.
 *
 * A unit's steps cover a range of sizes. A span whose decimal step falls
 * outside it (finer than the unit's first step, or coarser than its last)
 * takes the decimal step: degrees below 1 go by 0.5, 0.2, 0.1. Inside it,
 * the step is the unit's step nearest to the span over the tick count on a
 * log scale, as d3 picks the nearest of 1, 2 and 5.
 */

/** The unit's step for `count` ticks over `[lo, hi]`, or undefined where
 *  the decimal step applies. */
function unitStep(
  lo: number,
  hi: number,
  count: number,
  steps: readonly number[]
): number | undefined {
  const raw = (hi - lo) / count;
  if (!(raw > 0) || !Number.isFinite(raw)) return undefined;
  const decimal = Math.abs(tickStep(lo, hi, count));
  if (decimal < steps[0] || decimal > steps[steps.length - 1]) return undefined;
  return steps.reduce((best, s) =>
    Math.abs(Math.log(s / raw)) < Math.abs(Math.log(best / raw)) ? s : best
  );
}

/** About `count` round values in `[lo, hi]` (`lo <= hi`), on `steps`. */
export function ticksIn(
  lo: number,
  hi: number,
  count: number,
  steps?: readonly number[]
): number[] {
  const step = steps && unitStep(lo, hi, count, steps);
  if (step === undefined) return d3Ticks(lo, hi, count);
  const out: number[] = [];
  for (let i = Math.ceil(lo / step); i * step <= hi; i++) out.push(i * step);
  return out;
}

/** `[lo, hi]` widened to the ticks {@link ticksIn} takes for `count`, as
 *  d3's `nice` widens it: repeated until the step settles. */
export function niceIn(
  lo: number,
  hi: number,
  count: number,
  steps?: readonly number[]
): [number, number] {
  if (steps === undefined) return d3Nice(lo, hi, count) as [number, number];
  let previous: number | undefined;
  for (let k = 0; k < 10; k++) {
    const step = unitStep(lo, hi, count, steps);
    if (step === undefined) return d3Nice(lo, hi, count) as [number, number];
    if (step === previous) break;
    [lo, hi] = [Math.floor(lo / step) * step, Math.ceil(hi / step) * step];
    previous = step;
  }
  return [lo, hi];
}
