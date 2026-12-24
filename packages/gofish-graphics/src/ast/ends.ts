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

/** How far past an end a number may be and still be at it, as a share of the
 *  size of the numbers: far more than the rounding error of a computed value
 *  (a share of 1 - 0.9 - 0.1), and far less than a real one. */
const ROUNDING = 1e-12;

/** Whether `v` is within `ends`, its ends included, up to {@link ROUNDING}.
 *  `size` is the size of the largest number `v` is read with (or was computed
 *  from), which an end at 0 does not tell. */
export const inEnds = (
  { min, max }: HasEnds,
  v: unknown,
  size: number = 0
): boolean => {
  if (typeof v !== "number") return true;
  if (!((min !== undefined && v < min) || (max !== undefined && v > max)))
    return true;
  const slack =
    ROUNDING *
    Math.max(size, Math.abs(v), Math.abs(min ?? 0), Math.abs(max ?? 0));
  return !(
    (min !== undefined && v < min - slack) ||
    (max !== undefined && v > max + slack)
  );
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
