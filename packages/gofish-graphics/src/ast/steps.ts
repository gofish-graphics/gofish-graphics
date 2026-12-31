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

/** The multiples of a decimal `step` in `[lo, hi]`, computed as d3 computes
 *  its ticks: below 1 by dividing by the whole number `1 / step`, so a tick is
 *  the float nearest its decimal, however large it is beside the step. */
export function ticksAtStep(lo: number, hi: number, step: number): number[] {
  const inverse = step < 1 ? Math.round(1 / step) : undefined;
  const at = (k: number) => (inverse === undefined ? k * step : k / inverse);
  const out: number[] = [];
  const end = Math.round(hi / step);
  for (let k = Math.round(lo / step); k <= end; k++)
    if (at(k) >= lo && at(k) <= hi) out.push(at(k));
  return out;
}

/** The next coarser step, following the same scale as `unitStep`. */
function nextStep(step: number, steps?: readonly number[]): number {
  // d3's one tick over twice a decimal step is the next step.
  if (!steps?.length) return tickStep(0, 2 * step, 1);
  if (step < steps[0]) return Math.min(tickStep(0, 2 * step, 1), steps[0]);
  const next = steps.find((s) => s > step);
  if (next !== undefined) return next;
  const last = steps[steps.length - 1];
  return last * tickStep(0, 2 * (step / last), 1);
}

/**
 * The steps a numeric axis over `[lo, hi]` may tick at, densest first:
 * the step `ticksIn` takes for `count` ticks, then each coarser step of
 * the unit or decimal scale while at least two ticks fall in `[lo, hi]`.
 * The axis's range stays as it is: a coarser step draws fewer of the ticks
 * in it, and the marks do not move.
 */
export function tickLadder(
  lo: number,
  hi: number,
  count: number,
  steps?: readonly number[]
): number[] {
  const first =
    (steps && unitStep(lo, hi, count, steps)) ?? tickStep(lo, hi, count);
  if (!(first > 0) || !Number.isFinite(first)) return [];
  const out: number[] = [first];
  for (let s = nextStep(first, steps); ; s = nextStep(s, steps)) {
    if (ticksAtStep(lo, hi, s).length < 2) return out;
    out.push(s);
  }
}
