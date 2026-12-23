/**
 * Folds over arrays that grow with the data. `Math.max(...xs)` and
 * `out.push(...xs)` pass every item as an argument, and a call takes only so
 * many (about 120,000 in Chromium) before it overflows the stack, so an
 * array with an entry per row, mark or child goes through these instead.
 *
 * `minOf` and `maxOf` read as `Math.min` and `Math.max` do, a NaN or an
 * undefined entry making the result NaN; d3-array's `min` and `max` skip
 * those, and give undefined for no numbers.
 */

/** `Math.min(start, ...xs)`; Infinity for none. */
export function minOf(xs: Iterable<number>, start = Infinity): number {
  let m = start;
  for (const x of xs) m = Math.min(m, x);
  return m;
}

/** `Math.max(start, ...xs)`; -Infinity for none. */
export function maxOf(xs: Iterable<number>, start = -Infinity): number {
  let m = start;
  for (const x of xs) m = Math.max(m, x);
  return m;
}

/** `out.push(...items)`. */
export function pushAll<T>(out: T[], items: Iterable<T>): void {
  for (const item of items) out.push(item);
}
