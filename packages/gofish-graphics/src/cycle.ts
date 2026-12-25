// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Underlying Space — /internals/core/underlying-space
// </gofish-wiki>

/**
 * A line of numbers whose two ends are joined, a loop: a day of the year, an
 * hour of the day, a direction in degrees. One turn is `period` long and
 * starts at `origin`, and a number and the same number a period later are one
 * value.
 *
 * A column of numbers says its line is a loop with `Trait.cyclic()` (`HasCycle`
 * in ast/schema.ts, read with {@link cycleOf}). What the loop means for each
 * reader is here: which number names a value ({@link foldInto}), the run that
 * goes on past its last point to its first ({@link unrollRun}), and the mean
 * of several values ({@link circularMean}).
 */
import type { ColumnType } from "./ast/schema";

/** `a % n` with the sign of `n`, so a negative `a` wraps around to the top of
 *  the range; 0 on a loop of no length. */
const mod = (a: number, n: number): number => (n === 0 ? 0 : ((a % n) + n) % n);

/** One turn of a loop: the numbers in `[origin, origin + period)`. */
export type Cycle = { origin: number; period: number };

/** The turn a column of numbers is read in, when its type says its line is a
 *  loop: from one end of the column's domain to the other. Undefined for a
 *  column on a line, and for a loop of levels, which are no numbers. */
export const cycleOf = (
  type: Pick<ColumnType, "HasCycle" | "HasEnds"> | undefined
): Cycle | undefined => {
  const { min, max } = type?.HasEnds ?? {};
  return type?.HasCycle === undefined || min === undefined || max === undefined
    ? undefined
    : { origin: min, period: max - min };
};

/** The number in `[origin, origin + period)` that names the value `v`: `v`
 *  itself on a line that is no loop. */
export function foldInto(cycle: Cycle | undefined, v: number): number {
  if (cycle === undefined) return v;
  const { origin, period } = cycle;
  if (v >= origin && v < origin + period) return v;
  return origin + mod(v - origin, period);
}

/**
 * A run of points on a line (sorted, distinct): the run itself on a line that
 * is no loop, and on a loop the run unrolled over the turn before it, its own
 * turn, and the first two points of the turn after it. So the step from the
 * last point back to the first (the seam) is a step of the run like any
 * other, and a smooth curve through the run has neighbors on both sides of
 * the seam. `index[k]` is the run position `knots[k]` repeats.
 */
export function unrollRun(
  run: number[],
  cycle: Pick<Cycle, "period"> | undefined
): { knots: number[]; index: number[] } {
  const n = run.length;
  const own = run.map((_, i) => i);
  if (cycle === undefined || n === 0) return { knots: run, index: own };
  const { period } = cycle;
  const after = own.slice(0, Math.min(2, n));
  return {
    knots: [
      ...run.map((t) => t - period),
      ...run,
      ...after.map((i) => run[i] + period),
    ],
    index: [...own, ...own, ...after],
  };
}

/** A turn's fraction is rounded to this many parts, so the mean of 350 and 10
 *  is 0 and not the largest number below 360. */
const PARTS = 1e12;

/**
 * The mean of `values` on a loop, each weighted by its `weights` (1 without
 * them): the direction of the sum of one arrow per value, so the mean of 350
 * and 10 degrees is 0. The weights add to more than 0. When the arrows cancel
 * (north and south) there is no mean direction, an error that names `what`.
 */
export function circularMean(
  cycle: Cycle,
  values: readonly number[],
  what: string,
  weights?: readonly number[]
): number {
  // The angle of one value is that value only up to rounding error.
  if (values.length === 1) return foldInto(cycle, values[0]);
  const { origin, period } = cycle;
  let x = 0;
  let y = 0;
  let total = 0;
  values.forEach((v, i) => {
    const angle = (2 * Math.PI * (v - origin)) / period;
    const w = weights?.[i] ?? 1;
    x += w * Math.cos(angle);
    y += w * Math.sin(angle);
    total += Math.abs(w);
  });
  if (Math.hypot(x, y) <= 1e-9 * total) {
    const shown = values.slice(0, 5).join(", ");
    throw new Error(
      `${what} has no mean here: its values are directions on a loop ` +
        `(Trait.cyclic()), and ${shown}${values.length > 5 ? ", ..." : ""} ` +
        `cancel out, as north and south do. Group the rows so each group's ` +
        `values point one way, or draw each value.`
    );
  }
  const turn = Math.round((PARTS * Math.atan2(y, x)) / (2 * Math.PI)) / PARTS;
  return foldInto(cycle, origin + turn * period);
}
