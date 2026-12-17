// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Rendering — /internals/core/rendering
// </gofish-wiki>

/**
 * The choices of axis labels: a choice that changes nothing but how one
 * axis's labels are drawn, so the render can test its alternatives on the
 * labels of one layout (`choice/labelRows.ts`) instead of laying each out.
 *
 * - An angle for label rows: `label.angle: "auto"` on a category row (one
 *   choice per row), or a `firstFit` given as an axis's `label.angle`, or as
 *   its `label` when every alternative sets only `angle` and `hidden` (one
 *   choice for every row of the axis).
 * - A step for a numeric axis's ticks (`tickLadder`): one choice per drawn
 *   axis, so panels with different ranges choose apart.
 */
import type { LabelChoice } from "./firstFit";

/** A choice of angle for label rows on `dim`: the rows at `depth`, or, with
 *  no depth, every row of the axis. */
export type AngleChoice = LabelChoice & {
  kind: "angle";
  dim: 0 | 1;
  depth?: number;
};

/** A numeric axis's choice of tick step: its labels are the ones tagged
 *  with `key`, its ticks are the multiples of each step in `[lo, hi]`, and
 *  over a `mirrored` space each is labeled with its distance from 0. */
export type TickChoice = LabelChoice & {
  kind: "ticks";
  key: string;
  dim: 0 | 1;
  lo: number;
  hi: number;
  mirrored: boolean;
};

export type AxisLabelChoice = AngleChoice | TickChoice;

/** Whether one alternative of an axis's `label` (`whole`) or `label.angle`
 *  sets its rows to one angle, or hidden, and nothing else. */
function setsRowAngle(alternative: unknown, whole: boolean): boolean {
  const isAngle = (a: unknown) => a === undefined || typeof a === "number";
  if (!whole) return isAngle(alternative);
  if (alternative === undefined) return true;
  if (alternative === null || typeof alternative !== "object") return false;
  const { angle, hidden, ...rest } = alternative as Record<string, unknown>;
  return (
    Object.keys(rest).length === 0 &&
    (hidden === undefined || typeof hidden === "boolean") &&
    isAngle(angle)
  );
}

/**
 * Whether a choice met at `path` in a spec's options is a choice of angle
 * for an axis's label rows: it sits at `axes.<x|y>.label.angle`, or at
 * `axes.<x|y>.label` with alternatives that set only `angle` and `hidden`,
 * and every alternative is one angle (or hidden) for all the rows.
 */
export function labelsAt(
  path: readonly (string | number)[],
  alternatives: readonly unknown[]
): AngleChoice | undefined {
  const whole = path[path.length - 1] === "label";
  const tail = path.slice(whole ? -3 : -4);
  if (tail.length < 3 || tail[0] !== "axes" || tail[2] !== "label")
    return undefined;
  if (!whole && tail[3] !== "angle") return undefined;
  const dim = tail[1] === "x" ? 0 : tail[1] === "y" ? 1 : undefined;
  if (dim === undefined) return undefined;
  if (!alternatives.every((a) => setsRowAngle(a, whole))) return undefined;
  return { kind: "angle", dim };
}
