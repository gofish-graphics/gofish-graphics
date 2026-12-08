// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Piecewise-Linear Values — /internals/core/pwl
// </gofish-wiki>

/**
 * Piecewise-linear values in one variable, the algebra size claims are written
 * in. A claim's side is a function of its scope's scale factor σ ≥ 0: a line
 * `slope·σ + intercept` (an {@link Affine}), or a function that is a line on
 * each of a few segments of σ (a {@link Piecewise}), as the max of claims that
 * cross as σ grows. The algebra is closed: sums, scalings and upper envelopes
 * of piecewise-linear values are piecewise-linear, so a composed claim keeps
 * its closed form (printable, and solved exactly for σ).
 *
 * One more kind is the exception: an {@link Opaque} value is a function of σ
 * with no closed form, read where it is needed and solved by search. It is
 * for a claim that has no closed form at all (a circle pack's diameter), and
 * nothing that can be piecewise linear is made one.
 *
 * Ported from the symbolic layout kernel (layout-engine-prototype `affine.ts`
 * and `piecewise.ts`, #1176), whose layout solve works in the same values.
 */

/** The line `slope·σ + intercept`. */
export type Affine = {
  readonly kind: "affine";
  readonly slope: number;
  readonly intercept: number;
};

/** The line `slope·σ + intercept` on σ in `[from, to]`. */
export type Segment = {
  readonly from: number;
  readonly to: number;
  readonly slope: number;
  readonly intercept: number;
};

/** A function of σ ≥ 0 that is a line on each of its segments. The segments
 *  are in order, the first starts at 0, each starts where the one before it
 *  ends, the last runs to ∞, and two neighbors are never one line (so there
 *  are at least two: one line is an {@link Affine}). */
export type Piecewise = {
  readonly kind: "piecewise";
  readonly segments: readonly Segment[];
};

export type Pwl = Affine | Piecewise;

/**
 * A function of σ ≥ 0 with no closed form, read at each σ where it is needed
 * (`at`). It is the exception: a claim is made one only where none of the
 * other kinds can say it, which today is a `pack` of sizes from data (d3's
 * front chain has no formula in σ). Sums, scalings, shifts and maxes with it
 * are opaque too, and the scope solve searches them for a σ that fits
 * ({@link solve}).
 *
 * It is expected to only grow with σ. One that does not (a pack's diameter
 * drops where d3 rearranges its circles) still solves to a σ that fits, but
 * the search cannot promise the largest one. `below` is a line it never
 * falls below (`v(σ) ≥ below(σ)` for every σ ≥ 0), or undefined when none
 * is known. Past the σ where that line passes the target it does not fit,
 * so the search reads no σ past that one. A value made from opaque ones
 * carries the line that follows from theirs ({@link below}). `label` prints
 * it, worked out only when it is printed.
 */
export type Opaque = {
  readonly kind: "opaque";
  readonly at: (sigma: number) => number;
  readonly below: Affine | undefined;
  readonly label: () => string;
};

export type Value = Pwl | Opaque;

/** A claim with no closed form ({@link Opaque}): the exception, for a size
 *  no piecewise-linear value can say. */
export const opaque = (
  at: (sigma: number) => number,
  below: Affine | undefined,
  label: string | (() => string)
): Opaque => ({
  kind: "opaque",
  at,
  below,
  label: typeof label === "string" ? () => label : label,
});

/** A sum of opaque values times numbers, plus a piecewise remainder: what
 *  {@link add}, {@link addConstant} and {@link scale} make of opaque
 *  values. Each is read in this form, so a sum flattens and its terms
 *  cancel however it was built (`d + 0 − (d + 0)` is `d − d`, which is 0),
 *  as the cancellation rule cancels the slopes of lines. An opaque value
 *  made any other way is its own leaf. */
type Combination = { leaves: Map<Opaque, number>; rest: Pwl };
const combinationOf = new WeakMap<Opaque, Combination>();

/** The parts of an opaque max ({@link envelope}) and of an opaque read
 *  through ({@link through}), so {@link approxEqual} compares two built
 *  apart by their parts. */
const maxOf = new WeakMap<Opaque, readonly Value[]>();
const throughOf = new WeakMap<Opaque, readonly [Value, Value]>();

/** `v` as a {@link Combination}: its own, or itself once. */
const formOf = (v: Opaque): Combination =>
  combinationOf.get(v) ?? { leaves: new Map([[v, 1]]), rest: ZERO };

const isOpaque = (v: Value): v is Opaque => v.kind === "opaque";

/** A line `v` never falls below, `v(σ) ≥ line(σ)` for every σ ≥ 0, or
 *  undefined when none is known. An opaque value's is its own. A
 *  piecewise value's has its last slope, which it tends to, and the least
 *  intercept that keeps it below every segment: `v − slope·σ` is a line on
 *  each segment, so the least is at a segment's end. */
export const below = (v: Value): Affine | undefined => {
  if (v.kind === "opaque") return v.below;
  const segments = segmentsOf(v);
  const slope = segments[segments.length - 1].slope;
  // Each segment by its own line, so a jump down at a breakpoint counts.
  const ends = segments.flatMap((seg) =>
    (seg.to < Infinity ? [seg.from, seg.to] : [seg.from]).map(
      (x) => seg.slope * x + seg.intercept - slope * x
    )
  );
  return affine(slope, Math.min(...ends));
};

/** A line `v` never rises above: the steepest slope of its segments and
 *  the largest intercept, since each segment is a line of those or less
 *  on σ ≥ 0. */
const above = (v: Pwl): Affine => {
  const segments = segmentsOf(v);
  return affine(
    Math.max(...segments.map((seg) => seg.slope)),
    Math.max(...segments.map((seg) => seg.intercept))
  );
};

/** The lines' sum, or undefined when one is unknown. */
const sumOf = (lines: (Affine | undefined)[]): Affine | undefined =>
  lines.every((l): l is Affine => l !== undefined)
    ? affine(
        lines.reduce((a, l) => a + l.slope, 0),
        lines.reduce((a, l) => a + l.intercept, 0)
      )
    : undefined;

export const affine = (slope: number, intercept: number): Affine => ({
  kind: "affine",
  slope,
  intercept,
});

/** A value that does not depend on σ. */
export const constant = (value: number): Affine => affine(0, value);

/** The zero claim `0σ + 0`: the extent of nothing (e.g. the descent of an
 *  extent that sits wholly above its baseline). */
export const ZERO: Affine = constant(0);

/** σ itself, `1σ + 0`: one share of a scope. */
export const SIGMA: Affine = affine(1, 0);

export const isAffine = (v: Value): v is Affine => v.kind === "affine";

/** The rounding error a sum of numbers can carry, per unit of the sum of
 *  their sizes: a few ulps, allowing for sums of sums. */
const ROUNDING = 16 * Number.EPSILON;

/**
 * The cancellation rule: a sum whose terms cancel to within the rounding
 * error they carry is 0. `magnitude` is the sum of the terms' sizes. Applied
 * to σ's coefficient, it decides whether a sum depends on σ: two claims whose
 * σ parts cancel (a one-value domain's ascent `5σ + 3` and descent `−5σ + 3`,
 * each off by a rounding) sum to a value that does not, rather than one with
 * a slope of 1e-15 that solves σ ≈ 1e16. The terms are in one unit, so the
 * rule is relative to them, and a small slope summed from small terms is kept.
 */
export const cancel = (sum: number, magnitude: number): number =>
  Math.abs(sum) <= ROUNDING * magnitude ? 0 : sum;

/** The segments of a piecewise-linear value; a line is one segment. */
export const segmentsOf = (p: Pwl): readonly Segment[] =>
  p.kind === "affine"
    ? [{ from: 0, to: Infinity, slope: p.slope, intercept: p.intercept }]
    : p.segments;

/** The value with `segments` in normal form: neighbors on one line merged,
 *  a segment narrower than the rounding of its ends merged into the one
 *  before it (two breakpoints a rounding apart are one), and one line an
 *  {@link Affine}. */
function fromSegments(segments: Segment[]): Pwl {
  const merged: Segment[] = [];
  for (const s of segments) {
    const last = merged[merged.length - 1];
    if (
      last !== undefined &&
      ((last.slope === s.slope && last.intercept === s.intercept) ||
        (s.to < Infinity && cancel(s.to - s.from, s.to + s.from) === 0))
    )
      merged[merged.length - 1] = { ...last, to: s.to };
    else merged.push(s);
  }
  return merged.length === 1
    ? affine(merged[0].slope, merged[0].intercept)
    : { kind: "piecewise", segments: merged };
}

/** The segment of `segments` that holds `x` (the first one below 0). */
function segmentAt(segments: readonly Segment[], x: number): Segment {
  let lo = 0;
  let hi = segments.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (segments[mid].to < x) lo = mid + 1;
    else hi = mid;
  }
  return segments[lo];
}

/** `v` at σ = `x`. */
export function at(v: Value, x: number): number {
  switch (v.kind) {
    case "affine":
      return v.slope * x + v.intercept;
    case "piecewise": {
      const s = segmentAt(v.segments, x);
      return s.slope * x + s.intercept;
    }
    case "opaque":
      return v.at(x);
  }
}

/** `a + b`, segment by segment over both breakpoints. */
function sum2(a: Pwl, b: Pwl): Pwl {
  const as = segmentsOf(a);
  const bs = segmentsOf(b);
  const out: Segment[] = [];
  let i = 0;
  let j = 0;
  let from = 0;
  for (;;) {
    const sa = as[i];
    const sb = bs[j];
    const to = Math.min(sa.to, sb.to);
    out.push({
      from,
      to,
      slope: cancel(
        sa.slope + sb.slope,
        Math.abs(sa.slope) + Math.abs(sb.slope)
      ),
      intercept: sa.intercept + sb.intercept,
    });
    if (to === Infinity) break;
    if (sa.to === to) i++;
    if (sb.to === to) j++;
    from = to;
  }
  return fromSegments(out);
}

/** The sum of `vs`; σ's coefficient follows the cancellation rule
 *  ({@link cancel}). */
export function add(...vs: Value[]): Value {
  let affines = true;
  for (const v of vs) if (v.kind !== "affine") affines = false;
  if (affines) {
    let slope = 0;
    let intercept = 0;
    let magnitude = 0;
    for (const v of vs as Affine[]) {
      slope += v.slope;
      intercept += v.intercept;
      magnitude += Math.abs(v.slope);
    }
    return affine(cancel(slope, magnitude), intercept);
  }
  if (vs.some(isOpaque)) {
    const leaves = new Map<Opaque, number>();
    const magnitudes = new Map<Opaque, number>();
    let rest: Pwl = ZERO;
    for (const v of vs) {
      if (!isOpaque(v)) {
        rest = sum2(rest, v);
        continue;
      }
      const c = formOf(v);
      rest = sum2(rest, c.rest);
      for (const [leaf, k] of c.leaves) {
        leaves.set(leaf, (leaves.get(leaf) ?? 0) + k);
        magnitudes.set(leaf, (magnitudes.get(leaf) ?? 0) + Math.abs(k));
      }
    }
    // Each leaf's number follows the cancellation rule, as σ's does.
    for (const [leaf, k] of leaves)
      leaves.set(leaf, cancel(k, magnitudes.get(leaf)!));
    return combine(leaves, rest);
  }
  return (vs as Pwl[]).reduce<Pwl>(sum2, ZERO);
}

/** `v + c`. */
export function addConstant(v: Value, c: number): Value {
  switch (v.kind) {
    case "affine":
      return affine(v.slope, v.intercept + c);
    case "piecewise":
      return fromSegments(
        v.segments.map((s) => ({ ...s, intercept: s.intercept + c }))
      );
    case "opaque":
      return c === 0 ? v : add(v, constant(c));
  }
}

/** `k·v`. */
export function scale(k: number, v: Value): Value {
  switch (v.kind) {
    case "affine":
      return affine(k * v.slope, k * v.intercept);
    case "piecewise":
      return fromSegments(
        v.segments.map((s) => ({
          ...s,
          slope: k * s.slope,
          intercept: k * s.intercept,
        }))
      );
    case "opaque": {
      const c = formOf(v);
      return combine(
        new Map([...c.leaves].map(([leaf, m]) => [leaf, k * m])),
        scale(k, c.rest) as Pwl
      );
    }
  }
}

/** `Σ k·leaf + rest` as a value: leaves whose numbers are 0 dropped, the
 *  remainder alone when none is left, and the leaf itself when it is all
 *  there is. Its line is the sum of its terms' lines; a leaf times a
 *  negative number has none, so neither does the sum. */
function combine(leaves: Map<Opaque, number>, rest: Pwl): Value {
  const terms = [...leaves].filter(([, k]) => k !== 0);
  if (terms.length === 0) return rest;
  if (terms.length === 1 && terms[0][1] === 1 && isZero(rest))
    return terms[0][0];
  const v = opaque(
    (x) => terms.reduce((sum, [leaf, k]) => sum + k * leaf.at(x), at(rest, x)),
    sumOf([
      ...terms.map(([leaf, k]) =>
        k > 0 && leaf.below
          ? affine(k * leaf.below.slope, k * leaf.below.intercept)
          : undefined
      ),
      below(rest),
    ]),
    () =>
      [
        ...terms.map(([leaf, k]) => [k, leaf.label(), true] as const),
        ...(isZero(rest)
          ? []
          : // A remainder that prints with a minus sign is taken away.
            print(rest).startsWith("-")
            ? [[-1, print(negate(rest)), !isConstant(rest)] as const]
            : [[1, print(rest), false] as const]),
      ]
        .map(([k, label, parens], i) => {
          const sign = k < 0 ? (i === 0 ? "-" : " - ") : i === 0 ? "" : " + ";
          const m = Math.abs(k);
          // A label may be a sum, so one taken away is in
          // parentheses.
          if (m === 1) return sign + (k < 0 && parens ? `(${label})` : label);
          return `${sign}${m}·(${label})`;
        })
        .join("")
  );
  combinationOf.set(v, { leaves: new Map(terms), rest });
  return v;
}

/** `−v`. */
export const negate = (v: Value): Value => scale(-1, v);

/**
 * `f` read through `g`: the value `h` of `t` with `h(g(σ)) = f(σ)`, for a
 * `g` that never decreases. It reads a claim in a scope of its own in the
 * σ of the scope around it, where `g` is how long that scope's room is at
 * its own σ (a facet panel's plot, `aroundShare`). Below `g(0)` no σ
 * makes `g` that short, so `h` is `f(0)` there; where `g` is flat, `h`
 * takes `f` past the flat stretch, as {@link solve} takes the largest σ.
 * With an opaque `f` or `g`, `h` is opaque: at `t` it reads `f` at the σ
 * that `g` solves to for `t`, the last one before `g` stops rising.
 */
export function through(f: Value, g: Value): Value {
  if (isOpaque(f) || isOpaque(g)) {
    // A constant read at any σ is itself.
    if (isConstant(f)) return f;
    const g0 = at(g, 0);
    // Where a piecewise g jumps past t, the σ where it does; where it ends
    // flat below t, the σ where it stops rising. An opaque g is a size that
    // grows with σ, so it reaches every t; one that does not is an error,
    // not a value.
    const passes = (t: number): number | undefined => {
      if (isOpaque(g)) return undefined;
      const segments = segmentsOf(g);
      return (
        segments.find((s) => s.slope * s.from + s.intercept >= t)?.from ??
        segments[segments.length - 1].from
      );
    };
    // Each t is solved once: with an opaque g, a solve is a search.
    const solved = new Map<number, number | undefined>();
    const sigmaAt = (t: number): number => {
      if (t <= g0) return 0;
      if (!solved.has(t)) solved.set(t, solve(g, t));
      const sigma = solved.get(t) ?? passes(t);
      if (sigma === undefined)
        throw new Error(
          `[gofish] a claim read through ${print(g)} at ${t}, which it ` +
            `never reaches, or reads as no finite number (a size from ` +
            `data that is not a finite, non-negative number).`
        );
      return sigma;
    };
    // g(σ) ≤ a·σ + b, so the σ g solves to for t is at least (t − b) / a,
    // and f there is at least its line there. Only a piecewise g that
    // keeps rising has such a line, and only an f whose line rises.
    const fl = below(f);
    const gl = isOpaque(g) || !rising(g) ? undefined : above(g);
    const line =
      fl && gl && fl.slope >= 0 && gl.slope > 0
        ? affine(
            fl.slope / gl.slope,
            fl.intercept - (fl.slope * gl.intercept) / gl.slope
          )
        : undefined;
    const read = opaque(
      (t) => at(f, sigmaAt(t)),
      line,
      () => `(${print(f)}) through (${print(g)})`
    );
    throughOf.set(read, [f, g]);
    return read;
  }
  const out: Segment[] = [];
  const push = (from: number, to: number, slope: number, intercept: number) => {
    const lo = Math.max(0, from);
    if (to > lo) out.push({ from: lo, to, slope, intercept });
  };
  const g0 = at(g, 0);
  push(0, g0, 0, at(f, 0));
  const fs = segmentsOf(f);
  for (const s of segmentsOf(g)) {
    if (!(s.slope > 0)) continue;
    // σ = (t − intercept) / slope on this stretch of g; f's breakpoints
    // inside it cut it.
    const cuts = [
      s.from,
      ...fs.map((x) => x.to).filter((x) => x > s.from && x < s.to),
      s.to,
    ];
    for (let k = 0; k + 1 < cuts.length; k++) {
      const seg = segmentAt(
        fs,
        (cuts[k] + Math.min(cuts[k + 1], cuts[k] + 1)) / 2
      );
      push(
        s.slope * cuts[k] + s.intercept,
        cuts[k + 1] === Infinity
          ? Infinity
          : s.slope * cuts[k + 1] + s.intercept,
        seg.slope / s.slope,
        seg.intercept - (seg.slope * s.intercept) / s.slope
      );
    }
  }
  // Past a g that ends flat, f stays where g left it.
  const last = out[out.length - 1];
  if (last === undefined) return constant(at(f, 0));
  if (last.to < Infinity)
    out.push({
      from: last.to,
      to: Infinity,
      slope: 0,
      intercept: last.slope * last.to + last.intercept,
    });
  return fromSegments(out);
}

/** The upper envelope of `lines` on `[lo, hi]`, as segments in order. In
 *  slope order each line enters and leaves the envelope once, so one pass
 *  over a stack keeps the lines that bound it (a monotone hull). */
function hull(lines: readonly Segment[], lo: number, hi: number): Segment[] {
  const sorted = [...lines].sort(
    (a, b) => a.slope - b.slope || b.intercept - a.intercept
  );
  const stack: { line: Segment; start: number }[] = [];
  for (const line of sorted) {
    const top = stack[stack.length - 1];
    if (top !== undefined && top.line.slope === line.slope) continue;
    let start = -Infinity;
    while (stack.length > 0) {
      const prev = stack[stack.length - 1];
      start =
        (prev.line.intercept - line.intercept) / (line.slope - prev.line.slope);
      if (start > prev.start) break;
      stack.pop();
    }
    stack.push({ line, start: stack.length > 0 ? start : -Infinity });
  }
  const out: Segment[] = [];
  for (let k = 0; k < stack.length; k++) {
    const from = Math.max(lo, stack[k].start);
    const to = Math.min(hi, stack[k + 1]?.start ?? Infinity);
    if (to > from) {
      const { slope, intercept } = stack[k].line;
      out.push({ from, to, slope, intercept });
    }
  }
  return out;
}

/**
 * The upper envelope `max_i vs_i(σ)`. Lines with a negative slope or a zero
 * line are kept (a union's lower reach needs them; {@link max} drops zero
 * claims). Lines are one monotone hull; piecewise values take one hull per
 * stretch between their breakpoints. The max of nothing is −∞.
 */
export function envelope(all: readonly Value[]): Value {
  // An opaque part equal to one before it adds nothing: max(d, d) is d, so
  // the two compare equal. Equal, not near: dropping a part a rounding
  // away would move the max. Lines and piecewise values need no such
  // step: their hull drops a part that is never on top.
  const vs = all.some(isOpaque)
    ? all.filter(
        (v, i) =>
          !isOpaque(v) || !all.slice(0, i).some((u) => approxEqual(u, v, 0))
      )
    : all;
  if (vs.length === 1) return vs[0];
  if (vs.length === 0) return constant(-Infinity);
  if (vs.some(isOpaque)) {
    const top = opaque(
      (x) => Math.max(...vs.map((v) => at(v, x))),
      // max ≥ each, so any one's line is below it: the steepest.
      vs
        .map(below)
        .filter((l): l is Affine => l !== undefined)
        .reduce<Affine | undefined>(
          (best, l) =>
            best === undefined ||
            l.slope > best.slope ||
            (l.slope === best.slope && l.intercept > best.intercept)
              ? l
              : best,
          undefined
        ),
      () => `max(${vs.map(print).join(", ")})`
    );
    maxOf.set(top, vs);
    return top;
  }
  const inputs = (vs as Pwl[]).map(segmentsOf);
  if (vs.every(isAffine))
    return fromSegments(
      hull(
        inputs.map((s) => s[0]),
        0,
        Infinity
      )
    );
  const cuts = [...new Set(inputs.flatMap((s) => s.map((seg) => seg.to)))].sort(
    (a, b) => a - b
  );
  const next = inputs.map(() => 0);
  const out: Segment[] = [];
  let from = 0;
  for (const to of cuts) {
    if (to <= from) continue;
    const active = inputs.map((segments, i) => {
      while (segments[next[i]].to <= from) next[i]++;
      return segments[next[i]];
    });
    out.push(...hull(active, from, to));
    from = to;
  }
  return fromSegments(out);
}

/** The max of claims, ignoring zero claims: the {@link envelope} of the
 *  non-zero arguments, or the zero claim when none remain. */
export const max = (...vs: Value[]): Value => {
  const kept = vs.filter((v) => !isZero(v));
  return kept.length === 0 ? ZERO : envelope(kept);
};

/** `|v|`: the envelope of `v` and `−v`. */
export const abs = (v: Value): Value => envelope([v, negate(v)]);

/** Whether `v` does not depend on σ. An opaque value does: one is made
 *  only for a size that grows with σ, and reading it to check would lay
 *  out what it measures at sizes no layout asked for. */
export const isConstant = (v: Value): boolean =>
  v.kind === "affine"
    ? v.slope === 0
    : v.kind === "piecewise" && v.segments.every((s) => s.slope === 0);

export const isZero = (v: Value): boolean =>
  v.kind === "affine" && v.slope === 0 && v.intercept === 0;

/**
 * The σ at which `v(σ) = target`: the largest such σ ≥ 0, or undefined when
 * there is none or the solutions run on to ∞ (`v` flat at the target leaves σ
 * undetermined). On a value that rises it is the one solution; on the max of
 * claims that dips and then rises, it is where it rises through the target.
 * `target − intercept` follows the cancellation rule ({@link cancel}), so a
 * value that reaches the target at σ = 0 up to rounding solves 0, not a σ
 * just below it.
 *
 * An opaque value is solved by search ({@link searchFit}): a σ at which it
 * fits the target, not one at which it equals it.
 */
export function solve(v: Value, target: number): number | undefined {
  if (v.kind === "opaque") return searchFit(v, target);
  const segments = segmentsOf(v);
  for (let k = segments.length - 1; k >= 0; k--) {
    const s = segments[k];
    const gap = cancel(
      target - s.intercept,
      Math.abs(target) + Math.abs(s.intercept)
    );
    if (s.slope === 0) {
      if (gap === 0) return s.to === Infinity ? undefined : s.to;
      continue;
    }
    const x = gap / s.slope;
    // A root at a breakpoint may land a rounding past either segment.
    const slack = ROUNDING * Math.max(s.from, Number.isFinite(s.to) ? s.to : 0);
    if (x >= s.from - slack && x <= s.to + slack)
      return Math.min(Math.max(x, s.from), s.to);
  }
  return undefined;
}

/**
 * How many times the search for a σ that fits ({@link searchFit}) halves
 * the interval it searches: 52, to the precision of a double. Exported for
 * the test that counts its reads.
 */
export const SEARCH_STEPS = 52;

/**
 * A σ ≥ 0 at which the opaque `v` is at most `target`: undefined when `v`
 * at σ = 0 is already more, or when it never passes the target (a value
 * that stops growing leaves σ undetermined, as a flat line does in
 * {@link solve}). With a line below it that rises, it bisects between 0
 * and the σ where that line passes the target, where `v` does not fit;
 * with none, it doubles up from the least σ until it does not fit and
 * bisects there. When `v` only grows, that is the largest σ that fits, to
 * a double's precision; when it does not, it is a σ that fits, which may
 * not be the largest. With a line, it reads no σ past where the line
 * passes the target, so a pack lays out no child wider than the room it
 * is solved for. A read that is not a finite number ends it with no σ.
 */
function searchFit(v: Opaque, target: number): number | undefined {
  const v0 = v.at(0);
  // At σ = 0 up to rounding, as in `solve`: 0, not a σ just past it.
  const room = cancel(target - v0, Math.abs(target) + Math.abs(v0));
  // No finite target, or none it fits (a NaN room is neither): no σ.
  if (!Number.isFinite(target) || !(room >= 0)) return undefined;
  if (room === 0) return 0;
  let broken = false;
  const fits = (x: number) => {
    const y = v.at(x);
    if (!Number.isFinite(y)) broken = true;
    return y <= target;
  };
  let lo = 0;
  const line = v.below;
  // Past where its line passes the target it does not fit. A line so
  // shallow that this is past the largest double bounds nothing.
  let hi =
    line !== undefined && line.slope > 0
      ? (target - line.intercept) / line.slope
      : Infinity;
  if (!Number.isFinite(hi)) {
    // No line: double up from the least σ until it does not fit, so no σ
    // read is more than twice one that fits. Slow (about 1100 reads for a
    // σ near 1, and about 2100 for a value that never passes the target),
    // and taken only by a value with no line below it that rises.
    hi = Number.MIN_VALUE;
    while (fits(hi)) {
      lo = hi;
      hi *= 2;
      // It has stopped growing.
      if (!Number.isFinite(hi)) return undefined;
    }
    if (broken) return undefined;
  } else {
    // A loose line puts the bound far past the answer, more than the
    // bisection's steps can close: halve it down to a σ that fits, reading
    // only σs below it.
    while (!fits(hi / 2)) {
      if (broken) return undefined;
      hi /= 2;
    }
    lo = hi / 2;
  }
  for (let k = 0; k < SEARCH_STEPS; k++) {
    const mid = (lo + hi) / 2;
    if (mid <= lo || mid >= hi) break;
    if (fits(mid)) lo = mid;
    else hi = mid;
  }
  return broken ? undefined : lo;
}

/** The part of a claim that grows with σ, alone: `s·σ` for the slope `s`
 *  it tends to as σ grows (its last segment's), or undefined when that does
 *  not rise. Solving it against a slot the fixed parts overfill gives the σ
 *  at which what scales fills the slot, drawn as if the fixed parts took no
 *  room. An opaque value has no last segment: what grows of it is the
 *  value less its value at σ = 0, an opaque value solved by search. */
export const rising = (v: Value): Value | undefined => {
  if (v.kind === "opaque") return addConstant(v, -v.at(0));
  const segments = segmentsOf(v);
  const slope = segments[segments.length - 1].slope;
  return slope > 0 && Number.isFinite(slope) ? affine(slope, 0) : undefined;
};

/** Pixels a layout reads as the same when they differ by rounding. */
const ROUNDING_PX = 0.5;

/** Whether `needed` pixels are more than `px` by more than rounding: a
 *  claim past its slot, the one test of an overflow. */
export const overflows = (needed: number, px: number): boolean =>
  needed > px + ROUNDING_PX;

/**
 * The σ ≥ 0 at which a claim `v` fills a slot of `target` pixels: the one
 * rule for a claim in its slot, which `ScopeRegistry.fit` and `ScopeRegistry.solveFixed`
 * both take.
 *
 *   1. The σ at which `v` is `target` ({@link solve}).
 *   2. Else, where `v` at σ = 0, its fixed parts, already fills the slot
 *      up to rounding ({@link overflows}), σ = 0: nothing is left for what
 *      grows with σ.
 *   3. Else, where its fixed parts are longer than the slot, the σ at which
 *      the part of `v` that grows with σ alone fills it ({@link rising}):
 *      `v` drawn as if its fixed parts took no room.
 *
 * Undefined when none of these does (a claim that does not grow and is
 * shorter than the slot).
 */
export const fill = (v: Value, target: number): number | undefined => {
  const sigma = solve(v, target);
  if (sigma !== undefined) return sigma;
  const fixed = at(v, 0);
  if (fixed >= target && !overflows(fixed, target)) return 0;
  const grows = rising(v);
  return grows && solve(grows, target);
};

/**
 * Whether `a` and `b` are the same function of σ within an absolute
 * `tolerance`. Two lines agree everywhere when they agree at σ = 0 and 1.
 * Their difference is a line between breakpoints, so two piecewise values
 * agree everywhere when they agree at 0, 1, every breakpoint of either, and
 * once past the last. Opaque values are compared by their forms (the same
 * leaves times the same numbers, plus remainders that agree), not read:
 * reading them at σs of our choosing would lay out what they measure at
 * sizes no layout asked for.
 */
export const approxEqual = (a: Value, b: Value, tolerance = 1e-6): boolean => {
  if (a === b) return true;
  if (a.kind === "opaque" || b.kind === "opaque") {
    if (a.kind !== "opaque" || b.kind !== "opaque") return false;
    // Leaves are the same when they are one value, or a max or a read
    // through of parts that are.
    const same = (x: Opaque, y: Opaque): boolean => {
      if (x === y) return true;
      const [mx, my] = [maxOf.get(x), maxOf.get(y)];
      if (mx && my)
        return (
          mx.every((u) => my.some((w) => approxEqual(u, w, tolerance))) &&
          my.every((w) => mx.some((u) => approxEqual(u, w, tolerance)))
        );
      const [tx, ty] = [throughOf.get(x), throughOf.get(y)];
      return (
        tx !== undefined &&
        ty !== undefined &&
        approxEqual(tx[0], ty[0], tolerance) &&
        approxEqual(tx[1], ty[1], tolerance)
      );
    };
    const [fa, fb] = [formOf(a), formOf(b)];
    // Pair the leaves one to one: each of b's matches at most one of a's.
    const unmatched = [...fb.leaves];
    return (
      fa.leaves.size === fb.leaves.size &&
      [...fa.leaves].every(([leaf, k]) => {
        const i = unmatched.findIndex(
          ([other, m]) => Math.abs(m - k) <= tolerance && same(leaf, other)
        );
        if (i < 0) return false;
        unmatched.splice(i, 1);
        return true;
      }) &&
      approxEqual(fa.rest, fb.rest, tolerance)
    );
  }
  const close = (x: number): boolean =>
    Math.abs(at(a, x) - at(b, x)) <= tolerance;
  if (a.kind === "affine" && b.kind === "affine") return close(0) && close(1);
  const breaks = [...segmentsOf(a), ...segmentsOf(b)]
    .map((s) => s.to)
    .filter(Number.isFinite);
  const last = Math.max(1, ...breaks);
  return [0, 1, ...breaks, last + 1].every(close);
};

/** `v` as the equation it is: `40σ + 16`; `max(160σ + 16, 90)` for a
 *  piecewise value that bends upward (the max of its lines), else its
 *  segments, `{2σ on [0, 5], 15 − σ on [5, ∞)}`. */
export const print = (v: Value): string => {
  const line = (s: { slope: number; intercept: number }): string => {
    if (s.slope === 0) return `${s.intercept}`;
    const term = `${s.slope}σ`;
    if (s.intercept === 0) return term;
    return s.intercept > 0
      ? `${term} + ${s.intercept}`
      : `${term} - ${-s.intercept}`;
  };
  switch (v.kind) {
    case "affine":
      return line(v);
    case "opaque":
      return v.label();
    case "piecewise": {
      const s = v.segments;
      const convex = s.every(
        (seg, k) => k === 0 || seg.slope >= s[k - 1].slope
      );
      return convex
        ? `max(${s.map(line).join(", ")})`
        : `{${s.map((seg) => `${line(seg)} on [${seg.from}, ${seg.to === Infinity ? "∞" : seg.to})`).join(", ")}}`;
    }
  }
};
