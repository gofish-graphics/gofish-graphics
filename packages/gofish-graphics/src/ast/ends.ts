// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Underlying Space — /internals/core/underlying-space
// </gofish-wiki>

/**
 * The ends of a line of numbers (`HasEnds` in schema.ts): a column's, which
 * its values lie between, and an axis's of a coordinate space, which the
 * values drawn on it do. The error for a value past an axis's ends is
 * `checkAxisEnds` in measure.ts.
 */
import type { HasEnds } from "./schema";

/** A line with no ends. */
export const NO_ENDS: HasEnds = Object.freeze({});

/** How far past an end a number may be and still be at it: a share of the
 *  end, more than the rounding error of a long sum that should reach it (the
 *  shares of a thousand rows add to 1.000000000000002), and far less than a
 *  real difference. */
const OF_END = 1e-12;

/** The same, as a share of the largest number read with it: a few units in
 *  its last place. A difference of two numbers is off by that much however
 *  small it is, so this is what an end at 0 gives way by (1 - 0.9 - 0.1). */
const OF_LARGEST = 4 * Number.EPSILON;

/** Whether `v` is within `ends`, its ends included, up to rounding: past an
 *  end by at most {@link OF_END} of that end, or {@link OF_LARGEST} of the
 *  largest of the two ends and `size`. `size` is the largest finite number
 *  `v` is drawn with, for the values of an axis; a column's values are judged
 *  by its ends alone, so no value of the column excuses another. */
export const inEnds = (
  { min, max }: HasEnds,
  v: unknown,
  size: number = 0
): boolean => {
  if (typeof v !== "number") return true;
  const largest = Math.max(size, Math.abs(min ?? 0), Math.abs(max ?? 0));
  const slack = (end: number) =>
    Math.max(OF_END * Math.abs(end), OF_LARGEST * largest);
  return !(
    (min !== undefined && v < min - slack(min)) ||
    (max !== undefined && v > max + slack(max))
  );
};

/** The largest finite size of a number in `values`, 0 when there is none. */
export const largestOf = (values: readonly number[]): number =>
  Math.max(0, ...values.map(Math.abs).filter(Number.isFinite));

/** The values among `values` that are outside `ends`, each once, as a message
 *  lists them. Undefined when there are none. */
export const outsideEnds = (
  ends: HasEnds,
  values: Iterable<unknown>
): { one: boolean; shown: string } | undefined => {
  const strays = new Set<unknown>();
  for (const v of values) if (!inEnds(ends, v)) strays.add(v);
  if (strays.size === 0) return undefined;
  const shown = [...strays].slice(0, 5).map(String).join(", ");
  return {
    one: strays.size === 1,
    shown: `${shown}${strays.size > 5 ? ", ..." : ""}`,
  };
};

/** `ends` in a message: "from 0 to 1", "at least 0", "at most 100". */
export const endsText = ({ min, max }: HasEnds): string =>
  min === undefined
    ? `at most ${max}`
    : max === undefined
      ? `at least ${min}`
      : `from ${min} to ${max}`;

/** How `Domain.continuous` writes `ends`, in a message. */
export const domainText = (ends: HasEnds): string =>
  `Domain.continuous({ ${(["min", "max"] as const)
    .filter((k) => ends[k] !== undefined)
    .map((k) => `${k}: ${ends[k]}`)
    .join(", ")} })`;
