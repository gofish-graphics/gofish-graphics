// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Rendering — /internals/core/rendering
// </gofish-wiki>

/**
 * Lengths in the choice solver (`solver.ts`): a number of pixels, or a line
 * in the scale of the box the length is in, `k · scale + b`. A bar of 46 fish
 * is `line(46)`, and a gap is a number.
 *
 * A comparison of two lines can change sides inside a range of scales, so
 * {@link max} is answered for the range being worked on ({@link onRange}),
 * which is cut wherever an answer changes.
 */

/** Pixels, or `k · scale + b`. */
export type Len = number | { readonly k: number; readonly b: number };

/** A range of scales, from the least to the most. */
export type Range = [number, number];

export const EPS = 1e-9;

export const isNumber = (f: Len): f is number => typeof f === "number";
const slope = (f: Len) => (isNumber(f) ? 0 : f.k);
const offset = (f: Len) => (isNumber(f) ? f : f.b);

/** `k · scale + b`, a number when `k` is 0. */
export const line = (k: number, b = 0): Len => (k === 0 ? b : { k, b });

/** The length at one scale. */
export const lenAt = (f: Len, scale: number): number =>
  isNumber(f) ? f : f.k * scale + f.b;

export const plus = (f: Len, g: Len): Len =>
  isNumber(f) && isNumber(g)
    ? f + g
    : line(slope(f) + slope(g), offset(f) + offset(g));

export const times = (n: number, f: Len): Len =>
  isNumber(f) ? n * f : line(n * f.k, n * f.b);

export const minus = (f: Len, g: Len): Len =>
  isNumber(f) && isNumber(g) ? f - g : plus(f, times(-1, g));

/** Whether two lengths are one, up to rounding. */
export const same = (f: Len, g: Len): boolean => {
  if (isNumber(f) && isNumber(g)) return f === g;
  const d = minus(f, g);
  return isNumber(d) && Math.abs(d) < EPS;
};

/** A scale inside a range, to compare lines at. */
export const inside = (lo: number, hi: number): number =>
  hi === Infinity ? lo + 1 : (lo + hi) / 2;

/** The range {@link max} answers for, and the scales where an answer in it
 *  changed sides. */
let current: { lo: number; hi: number; cuts: number[] } | undefined;

/** The larger of two lengths over the whole range being worked on. Where they
 *  cross inside it, the crossing is recorded, and {@link onRange} asks again on
 *  each side of it. Two numbers need no range. */
export const max = (f: Len, g: Len): Len => {
  if (isNumber(f) && isNumber(g)) return f > g ? f : g;
  const d = minus(f, g);
  if (isNumber(d)) return d >= 0 ? f : g;
  if (current === undefined)
    throw new Error(
      "two lengths with a scale in them are compared in no range"
    );
  const { lo, hi, cuts } = current;
  const crossing = -d.b / d.k;
  if (crossing > lo + EPS * (1 + lo) && crossing < hi - EPS * (1 + crossing))
    cuts.push(crossing);
  return lenAt(d, inside(lo, hi)) >= 0 ? f : g;
};

export const min = (f: Len, g: Len): Len =>
  times(-1, max(times(-1, f), times(-1, g)));

/** Work something out on a range of scales, in pieces: the range is cut
 *  wherever a {@link max} in `work` changes sides, and each piece is worked
 *  out by itself. */
export function onRange<T extends object>(
  lo: number,
  hi: number,
  work: () => T,
  out: (T & { lo: number; hi: number })[] = []
): (T & { lo: number; hi: number })[] {
  const outer = current;
  const mine = (current = { lo, hi, cuts: [] as number[] });
  let result: T;
  try {
    result = work();
  } finally {
    current = outer;
  }
  if (mine.cuts.length === 0) {
    out.push(Object.assign(result, { lo, hi }));
    return out;
  }
  let from = lo;
  for (const to of [...mine.cuts.sort((a, b) => a - b), hi])
    if (to - from > EPS * (1 + from)) {
      onRange(from, to, work, out);
      from = to;
    }
  return out;
}

/** The part of a range where `f <= g`. Both are lines, so it is one range. */
export const whereBelow = (f: Len, g: Len, r: Range): Range | undefined => {
  const d = minus(f, g);
  if (isNumber(d))
    return d <= (isNumber(f) && isNumber(g) ? 0 : EPS) ? r : undefined;
  const crossing = -d.b / d.k;
  const part: Range =
    d.k > 0
      ? [r[0], Math.min(r[1], crossing)]
      : [Math.max(r[0], crossing), r[1]];
  return part[1] >= part[0] ? part : undefined;
};

/** `f` where its scale is itself `g` pixels. */
export const readAt = (f: Len, scale: Len): Len =>
  isNumber(f) ? f : plus(times(f.k, scale), f.b);
