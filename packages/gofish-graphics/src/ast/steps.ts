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
 * The step is the unit's step nearest to the span over the tick count on a
 * log scale, as d3 picks the nearest of 1, 2 and 5. Finer than the unit's
 * first step, the decimal steps apply: degrees below 1 go by 0.5, 0.2, 0.1.
 * Coarser than its last, the steps are the last one times 1, 2, 5, 10 and
 * so on: degrees go by 90, then 180, 450, 900.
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
  if (Math.abs(tickStep(lo, hi, count)) < steps[0]) return undefined;
  const last = steps[steps.length - 1];
  if (raw > last) return last * Math.abs(tickStep(0, raw / last, 1));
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
  let previous: number | undefined;
  for (let k = 0; k < 10; k++) {
    const step = steps && unitStep(lo, hi, count, steps);
    if (step === undefined) return d3Nice(lo, hi, count) as [number, number];
    if (step === previous) break;
    [lo, hi] = [Math.floor(lo / step) * step, Math.ceil(hi / step) * step];
    previous = step;
  }
  return [lo, hi];
}

/** d3's decimal step for `count` ticks over `[lo, hi]`, as a length (d3's
 *  `tickStep` gives a step below 1 as its negative inverse). */
function decimalStep(lo: number, hi: number, count: number): number {
  const s = tickStep(lo, hi, count);
  return s < 0 ? -1 / s : s;
}

/** The multiples of `step` in `[lo, hi]`. */
export function ticksAtStep(lo: number, hi: number, step: number): number[] {
  const out: number[] = [];
  const last = Math.floor(hi / step + 1e-9);
  for (let k = Math.ceil(lo / step - 1e-9); k <= last; k++)
    out.push(+(k * step).toPrecision(12));
  return out;
}

/**
 * The decimal steps a numeric axis over `[lo, hi]` may tick at, densest
 * first: the step d3 takes for `count` ticks, then each next step of 1, 2
 * and 5 times a power of ten, while at least two ticks fall in `[lo, hi]`.
 * The axis's range stays as it is: a coarser step draws fewer of the ticks
 * in it, and the marks do not move.
 */
export function tickLadder(lo: number, hi: number, count: number): number[] {
  const first = decimalStep(lo, hi, count);
  if (!(first > 0) || !Number.isFinite(first)) return [];
  const out = [first];
  for (let s = first; ; ) {
    const e = Math.floor(Math.log10(s) + 1e-9);
    const m = Math.round(s / 10 ** e);
    s = +((m === 1 ? 2 : m === 2 ? 5 : 10) * 10 ** e).toPrecision(12);
    if (ticksAtStep(lo, hi, s).length < 2) return out;
    out.push(s);
  }
}
