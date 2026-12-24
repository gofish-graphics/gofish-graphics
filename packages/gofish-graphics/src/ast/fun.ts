// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Underlying Space — /internals/core/underlying-space
// </gofish-wiki>

/**
 * Function values: a function of one parameter, with the interval it is
 * defined over (its domain). A cross-section is a `Fun<Interval>`; an edge, a
 * thickness, a density or an operator's offset is a `Fun<number>`.
 *
 * There are two kinds, and every operation below takes both:
 *
 * - An **exact** function holds its pieces: one polynomial per interval
 *   between knots, as columns with an entry per piece ({@link Pieces}), so a
 *   function through a million rows is a few flat arrays and every operation
 *   on it is a loop over them. A function built from rows ({@link through}) has degree 0
 *   pieces for `Curve.step`, degree 1 for `Curve.linear`, and the cubic
 *   Hermite pieces of `spline.ts` for `Curve.monotone` and `Curve.smooth`. A
 *   constant ({@link constant}) is one piece of degree 0. Sums, scales,
 *   restrictions, envelopes, derivatives and records of exact functions are
 *   exact again, and so are their maxima (at a piece's end or at a root of
 *   its derivative) and integrals (in closed form per piece).
 * - An **opaque** function is only its `at` ({@link opaque}, a user's
 *   `fun()`, or the result of
 *   {@link map} and {@link zip}, which apply a function the module cannot
 *   see into). A query on it is answered to a tolerance, by sampling.
 *
 * A function's values are numbers or flat records of numbers, so a
 * cross-section's two edges travel together ({@link record}, {@link field}).
 * A record holds a function of numbers for each member, all over the same
 * pieces. Only a `Fun<number>` has a maximum, a minimum, an envelope or an
 * integral.
 *
 * Nothing here samples an exact function, and nothing here reads pixels:
 * the parameter is in data units.
 */
import type { Curve } from "../families/curve";
import { channelSpline } from "../spline";
import { maxOf } from "../util/arrays";

export type Interval = { readonly min: number; readonly max: number };

/** The `Curve` values that are read over a parameter: `Curve.linear()`,
 *  `.step()`, `.monotone()` and `.smooth()`, the same values a ribbon's
 *  `curve` option takes. */
export type ParameterCurve = Extract<
  Curve,
  { kind: "linear" | "step" | "monotone" | "smooth" }
>;

/** What a function that adds and scales gives: a number, or a flat record of
 *  numbers (an interval, a pair of sides). */
export type Linear = number | { readonly [key: string]: number };

/**
 * The pieces of an exact function of numbers, as columns with one entry per
 * piece. Piece `i` is a polynomial over `[from[i], to[i])`: its value at `t`
 * is `Σ coeffs[k][i] · (t − at0[i])^k`, over `k` below `terms[i]`. A piece
 * whose `from` is its `to` holds the value at one point (the last knot of a
 * row-built function). Pieces are sorted, do not overlap, and cover the
 * domain. Columns are never written after they are made, so functions share
 * the ones they have in common.
 */
export type Pieces = {
  readonly from: Float64Array;
  readonly to: Float64Array;
  readonly at0: Float64Array;
  /** How many coefficients each piece has, at least one. */
  readonly terms: Uint8Array;
  /** The coefficients, the constants first. A piece reads 0 past its
   *  `terms`. */
  readonly coeffs: readonly Float64Array[];
};

/** Where the pieces are, without their polynomials. */
type Spans = Pick<Pieces, "from" | "to" | "at0">;

/** A function of one parameter, with the interval it is defined over. */
export type Fun<T> = {
  readonly domain: Interval;
  /** The value at `t`, for `t` in the domain. */
  readonly at: (t: number) => T;
  /** Where a new piece starts. A function built from rows has one knot per
   *  row. */
  readonly knots?: readonly number[];
  /** How a function built from rows runs between its knots. A sum of two
   *  `linear` functions is `linear`, and of two `step` functions `step`; any
   *  other combination has none, but stays exact through its pieces. */
  readonly curve?: ParameterCurve;
  /** The exact form of a function of numbers, when there is one. */
  readonly pieces?: Pieces;
  /** The exact form of a function of records: each member, all of them over
   *  the same pieces. */
  readonly members?: { readonly [key: string]: Fun<number> };
};

/** The default tolerance of a query on an opaque function, relative to the
 *  width of its domain (for a place) or absolute (for a value). */
const TOLERANCE = 1e-9;

const SAMPLES = 512;

// ---------------------------------------------------------------------------
// Values: numbers and records of numbers.

const isNumber = (v: Linear): v is number => typeof v === "number";

const vadd = <T extends Linear>(a: T, b: T): T => {
  if (isNumber(a)) return (a + (b as number)) as T;
  const out: Record<string, number> = {};
  const ra = a as Record<string, number>;
  for (const k in ra) out[k] = ra[k] + (b as Record<string, number>)[k];
  return out as T;
};

const vscale = <T extends Linear>(a: T, k: number): T => {
  if (isNumber(a)) return (k * a) as T;
  const out: Record<string, number> = {};
  const ra = a as Record<string, number>;
  for (const key in ra) out[key] = k * ra[key];
  return out as T;
};

const zeroLike = <T extends Linear>(a: T): T => {
  if (isNumber(a)) return 0 as T;
  const out: Record<string, number> = {};
  for (const k in a) out[k] = 0;
  return out as T;
};

// ---------------------------------------------------------------------------
// Polynomials, the constant first.

/** Horner's rule. A degree 0 polynomial is its coefficient, at any `s`, so a
 *  constant over the whole line reads the same everywhere. */
const evalPoly = (c: readonly number[], s: number): number => {
  let r = c[c.length - 1];
  for (let i = c.length - 2; i >= 0; i--) r = c[i] + s * r;
  return r;
};

/** The same polynomial expanded about `at0 + d` (a Taylor shift). */
export const shiftPoly = (c: readonly number[], d: number): number[] => {
  const out = [...c];
  if (d === 0) return out;
  const n = out.length;
  for (let i = 0; i < n - 1; i++)
    for (let j = n - 2; j >= i; j--) out[j] += d * out[j + 1];
  return out;
};

const derivePoly = (c: readonly number[]): number[] =>
  c.length < 2 ? [0] : c.slice(1).map((ck, k) => (k + 1) * ck);

/** Drop trailing zero coefficients, keeping at least one. */
const trim = (c: readonly number[]): number[] => {
  let n = c.length;
  while (n > 1 && c[n - 1] === 0) n--;
  return c.slice(0, n);
};

/** A finite point to expand a piece over `[a, b)` about. */
const originOf = (a: number, b: number): number =>
  Number.isFinite(a) ? a : Number.isFinite(b) ? b : 0;

/** The real roots of `c0 + c1·s + c2·s²`, which is not a constant. */
const quadraticRoots = (c0: number, c1: number, c2: number): number[] => {
  if (c2 === 0) return [-c0 / c1];
  const disc = c1 * c1 - 4 * c2 * c0;
  if (disc < 0) return [];
  if (disc === 0) return [-c1 / (2 * c2)];
  const q = -0.5 * (c1 + Math.sign(c1 || 1) * Math.sqrt(disc));
  return [q / c2, q === 0 ? 0 : c0 / q];
};

/** The real roots of the polynomial `c` (in `s`) strictly inside `(lo, hi)`,
 *  sorted. Closed form up to degree 2; above it, the roots of the
 *  derivative split the interval into monotone runs, each bisected to the
 *  last bit. */
function realRoots(c: readonly number[], lo: number, hi: number): number[] {
  const p = trim(c);
  const deg = p.length - 1;
  if (deg < 1) return [];
  const inside = (r: number) => r > lo && r < hi;
  if (deg <= 2)
    return quadraticRoots(p[0], p[1], p[2] ?? 0)
      .filter(inside)
      .sort((a, b) => a - b);
  // A polynomial too far from 0 at the origin to reach it has none here. Most
  // pairs of a stack's edges are apart like this.
  const far = Math.max(Math.abs(lo), Math.abs(hi));
  let reach = 0;
  for (let k = deg; k > 0; k--) reach = (reach + Math.abs(p[k])) * far;
  if (Math.abs(p[0]) > reach) return [];
  // Every root lies within the Cauchy bound, so an infinite end is clamped.
  const bound =
    1 + Math.max(...p.slice(0, deg).map((ck) => Math.abs(ck / p[deg])));
  const a = Math.max(lo, -bound);
  const b = Math.min(hi, bound);
  const crit = realRoots(derivePoly(p), a, b);
  const ends = [a, ...crit, b];
  const value = (s: number) => evalPoly(p, s);
  const roots: number[] = [];
  for (let i = 0; i + 1 < ends.length; i++) {
    let l = ends[i];
    let r = ends[i + 1];
    let vl = value(l);
    const vr = value(r);
    if (vl === 0 && i > 0) roots.push(l);
    if (Math.sign(vl) * Math.sign(vr) >= 0) continue;
    for (let k = 0; k < 200; k++) {
      const m = (l + r) / 2;
      if (m <= l || m >= r) break;
      const vm = value(m);
      if (vm === 0) {
        l = r = m;
        break;
      }
      if (Math.sign(vm) === Math.sign(vl)) {
        l = m;
        vl = vm;
      } else r = m;
    }
    roots.push((l + r) / 2);
  }
  return roots.filter(inside);
}

// ---------------------------------------------------------------------------
// Building functions.

const hull = (a: Interval, b: Interval): Interval => ({
  min: Math.min(a.min, b.min),
  max: Math.max(a.max, b.max),
});

/** Whether `t` is in the domain of `f`. */
const inside = (f: Fun<unknown>, t: number): boolean =>
  t >= f.domain.min && t <= f.domain.max;

/** One piece by itself, for a function that is built or read a piece at a
 *  time. */
type Piece = {
  from: number;
  to: number;
  at0: number;
  coeffs: readonly number[];
};

/** The columns of a list of pieces. */
const columnsOf = (list: readonly Piece[]): Pieces => {
  const degrees = list.reduce((k, p) => Math.max(k, p.coeffs.length), 1);
  return {
    from: Float64Array.from(list, (p) => p.from),
    to: Float64Array.from(list, (p) => p.to),
    at0: Float64Array.from(list, (p) => p.at0),
    terms: Uint8Array.from(list, (p) => p.coeffs.length),
    coeffs: Array.from({ length: degrees }, (_, k) =>
      Float64Array.from(list, (p) => p.coeffs[k] ?? 0)
    ),
  };
};

/** The coefficients of piece `i`. */
export const polyOf = (
  { terms, coeffs }: Pick<Pieces, "terms" | "coeffs">,
  i: number
): number[] => {
  const c: number[] = [];
  for (let k = 0; k < terms[i]; k++) c.push(coeffs[k][i]);
  return c;
};

const isPoint = (p: Pieces, i: number): boolean => p.from[i] === p.to[i];

/** The index of the last piece that starts at or before `t` (the first
 *  piece when `t` is before every piece). */
const lastStartingBy = (from: Float64Array, t: number): number => {
  let lo = 0;
  let hi = from.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (from[mid] <= t) lo = mid;
    else hi = mid - 1;
  }
  return lo;
};

/** The index of the piece that holds `t`, given the last one that starts by
 *  it. A point piece sorts before the span that starts at its point, and
 *  holds its point: it is the value there when the function jumps (a step's
 *  last knot, or an envelope where one member's domain ends). */
const holding = (p: Pieces, last: number, t: number): number =>
  last > 0 && isPoint(p, last - 1) && p.from[last - 1] === t ? last - 1 : last;

/** The value of piece `i` at `s`, measured from its origin. */
const evalPiece = ({ terms, coeffs }: Pieces, i: number, s: number): number => {
  let k = terms[i] - 1;
  let r = coeffs[k][i];
  while (--k >= 0) r = coeffs[k][i] + s * r;
  return r;
};

/** The value of piece `i` at `t`. */
const readPiece = (p: Pieces, i: number, t: number): number =>
  evalPiece(p, i, t - p.at0[i]);

/** An exact function from its pieces: it reads its pieces, and its knots
 *  are where they start. A class, so the functions a fold over many boxes
 *  makes are small objects of one shape. */
class ExactFun implements Fun<number> {
  constructor(
    readonly domain: Interval,
    readonly pieces: Pieces,
    readonly curve?: ParameterCurve
  ) {}
  readonly at = (t: number): number => {
    const { pieces } = this;
    return readPiece(
      pieces,
      holding(pieces, lastStartingBy(pieces.from, t), t),
      t
    );
  };
  get knots(): number[] {
    return [...new Set(this.pieces.from.filter(Number.isFinite))];
  }
}

const exact = (
  domain: Interval,
  pieces: Pieces,
  curve?: ParameterCurve
): Fun<number> => new ExactFun(domain, pieces, curve);

/** An exact function of records from its members, which are over the same
 *  pieces. */
const exactRecord = <T>(members: {
  readonly [key: string]: Fun<number>;
}): Fun<T> => {
  const keys = Object.keys(members);
  const [first] = Object.values(members);
  return {
    domain: first.domain,
    at: (t) => {
      const out: Record<string, number> = {};
      for (const k of keys) out[k] = members[k].at(t);
      return out as T;
    },
    get knots() {
      return first.knots;
    },
    members,
  };
};

/** An operation on an exact function of numbers, applied to one of either
 *  kind: to its pieces, or to each member of a record. Undefined for an
 *  opaque function. */
const onExact = <T>(
  f: Fun<T>,
  op: (f: Fun<number>, pieces: Pieces, key: string) => Fun<number>
): Fun<T> | undefined => {
  if (f.pieces) return op(f as Fun<any>, f.pieces, "") as Fun<any>;
  if (f.members)
    return exactRecord(
      Object.fromEntries(
        Object.entries(f.members).map(([k, m]) => [k, op(m, m.pieces!, k)])
      )
    );
  return undefined;
};

/** The columns of one piece over all of `domain`. */
const spanOf = ({ min, max }: Interval): Spans => ({
  from: Float64Array.of(min),
  to: Float64Array.of(max),
  at0: Float64Array.of(originOf(min, max)),
});

/** The one piece of every constant over the whole line, so boxes share it
 *  and their sums and envelopes need no aligning ({@link align}). */
const WHOLE_LINE = spanOf({ min: -Infinity, max: Infinity });

/** The terms of one piece that is a constant. */
const ONE_TERM = Uint8Array.of(1);

/** A function with the value `value` everywhere in `domain` (the whole line
 *  by default): what a box answers for its cross-section. */
export const constant = <T extends Linear>(
  value: T,
  domain: Interval = { min: -Infinity, max: Infinity }
): Fun<T> => {
  const span =
    domain.min === -Infinity && domain.max === Infinity
      ? WHOLE_LINE
      : spanOf(domain);
  const of = (v: number) =>
    exact(
      domain,
      { ...span, terms: ONE_TERM, coeffs: [Float64Array.of(v)] },
      { kind: "linear" }
    );
  if (isNumber(value)) return of(value) as Fun<any>;
  return exactRecord(
    Object.fromEntries(Object.entries(value).map(([k, v]) => [k, of(v)]))
  );
};

/** Whether `f` is one value over its whole domain, as {@link constant}
 *  makes it. */
export const isConstant = (f: Fun<Linear>): boolean => {
  if (f.members) return Object.values(f.members).every(isConstant);
  if (f.pieces === undefined) return false;
  const { terms, coeffs } = f.pieces;
  return (
    terms.every((n) => n === 1) &&
    coeffs[0].every((c) => Object.is(c, coeffs[0][0]))
  );
};

/**
 * The function through `values` at `knots` (strictly ascending), running
 * between them as `curve` says: a function built from rows, one knot per row.
 * Its domain is from the first knot to the last. It is exact: it holds the
 * pieces `curve` draws (for `monotone` and `smooth`, the cubics of
 * `spline.ts`), and it reads each value at its knot exactly.
 */
export function through(
  knots: ArrayLike<number>,
  values: ArrayLike<number>,
  curve: ParameterCurve
): Fun<number> {
  const n = knots.length;
  if (n === 0) throw new Error("through: a function needs at least one knot.");
  if (values.length !== n)
    throw new Error(
      `through: ${n} knots but ${values.length} values; give one value per knot.`
    );
  for (let i = 1; i < n; i++)
    if (!(knots[i] > knots[i - 1]))
      throw new Error(
        `through: the knots must be strictly ascending, but knot ${i} ` +
          `(${knots[i]}) is not after knot ${i - 1} (${knots[i - 1]}).`
      );
  // One piece per interval, from its knot to the next, and one for the last
  // knot's own value, read exactly. A piece starts at its own origin.
  const ends = new Float64Array(n + 1);
  ends.set(knots);
  ends[n] = knots[n - 1];
  const from = ends.subarray(0, n);
  const to = ends.subarray(1);
  const cubic = curve.kind === "monotone" || curve.kind === "smooth";
  const degree = curve.kind === "step" ? 0 : cubic ? 3 : 1;
  const coeffs = [Float64Array.from(values)];
  for (let k = 1; k <= degree; k++) coeffs.push(new Float64Array(n));
  if (cubic) {
    const { bezier } = channelSpline(curve.kind, knots, values);
    const [, c1, c2, c3] = coeffs;
    for (let i = 0; i + 1 < n; i++) {
      // A Bézier segment over u = (t − t0) / h, in powers of (t − t0).
      const h = to[i] - from[i];
      const [b0, b1, b2, b3] = bezier(i);
      c1[i] = (3 * (b1 - b0)) / h;
      c2[i] = (3 * (b0 - 2 * b1 + b2)) / (h * h);
      c3[i] = (b3 - 3 * b2 + 3 * b1 - b0) / (h * h * h);
    }
  } else if (degree === 1) {
    const [v, slope] = coeffs;
    for (let i = 0; i + 1 < n; i++)
      slope[i] = (v[i + 1] - v[i]) / (to[i] - from[i]);
  }
  const terms = new Uint8Array(n).fill(degree + 1);
  terms[n - 1] = 1;
  return exact(
    { min: knots[0], max: knots[n - 1] },
    { from, to, at0: from, terms, coeffs },
    curve
  );
}

/** Make an opaque function: only its `at` and its domain. `knots` are places
 *  where it may bend sharply; every query is answered to a tolerance and
 *  splits there. A spec makes one with `fun` (groupExpr.ts). */
export const opaque = <T>(
  at: (t: number) => T,
  o: { domain: Interval; knots?: readonly number[] }
): Fun<T> => ({ at, domain: o.domain, ...(o.knots ? { knots: o.knots } : {}) });

/** The function `make` builds, built when it is first read. A function that
 *  only some charts read (a cross-section, which a stack reads and an overlay
 *  does not) costs nothing in the others. */
export function deferred<T>(make: () => Fun<T>): Fun<T> {
  let made: Fun<T> | undefined;
  const f = () => (made ??= make());
  return {
    get domain() {
      return f().domain;
    },
    at: (t) => f().at(t),
    get knots() {
      return f().knots;
    },
    get curve() {
      return f().curve;
    },
    get pieces() {
      return f().pieces;
    },
    get members() {
      return f().members;
    },
  };
}

/** The identity `t ↦ t` over `domain`: what `domain()` gives, the
 *  parameter itself, for a mark's position channel. It is exact (one
 *  linear piece). */
export const identity = (domain: Interval): Fun<number> =>
  domain.min === domain.max
    ? through([domain.min], [domain.min], { kind: "linear" })
    : through([domain.min, domain.max], [domain.min, domain.max], {
        kind: "linear",
      });

// ---------------------------------------------------------------------------
// Combining exact functions piece by piece.

/** Two ascending columns merged into one, each value once. */
const mergeAscending = (a: Float64Array, b: Float64Array): Float64Array => {
  const out = new Float64Array(a.length + b.length);
  let [i, j, n] = [0, 0, 0];
  while (i < a.length || j < b.length) {
    const t = j === b.length || a[i] <= b[j] ? a[i++] : b[j++];
    if (n === 0 || out[n - 1] !== t) out[n++] = t;
  }
  return out.subarray(0, n);
};

/** The places where any of `fs` starts a new piece or ends its domain,
 *  within `domain`, sorted. */
const boundaries = (
  fs: readonly Fun<unknown>[],
  domain: Interval
): Float64Array => {
  const all = (columns: readonly Float64Array[]): Float64Array => {
    if (columns.length === 1) return columns[0];
    const half = columns.length >> 1;
    return mergeAscending(
      all(columns.slice(0, half)),
      all(columns.slice(half))
    );
  };
  const ts = all([
    Float64Array.of(domain.min, domain.max),
    ...fs.flatMap((f) => [
      Float64Array.of(f.domain.min, f.domain.max),
      f.pieces!.from,
    ]),
  ]);
  return ts.filter((t) => t >= domain.min && t <= domain.max);
};

/** Functions over common pieces: the pieces' columns, and each function's
 *  terms and coefficients in them. A function has 0 terms, and reads 0, in a
 *  piece outside its domain. */
type Aligned = Spans & {
  polys: Pick<Pieces, "terms" | "coeffs">[];
};

/** The exact functions `fs` over the common pieces of `domain`: one for each
 *  span `[a, b)` between neighboring boundaries, and one for the point at
 *  the last. Each function's polynomials are expanded about the common
 *  pieces' origins. Functions that already share their pieces' columns (the
 *  constants over the whole line, the members of a record, a function and
 *  its scale) are over common pieces as they are. */
function align(fs: readonly Fun<number>[], domain: Interval): Aligned {
  const { from: from0, to: to0, at0: origins } = fs[0].pieces!;
  if (
    fs.every(
      ({ pieces: p }) =>
        p!.from === from0 && p!.to === to0 && p!.at0 === origins
    )
  )
    return {
      from: from0,
      to: to0,
      at0: origins,
      polys: fs.map((f) => f.pieces!),
    };
  const bs = boundaries(fs, domain);
  // A point needs a piece of its own where a member's value there is not
  // the one its span goes on with: where its domain ends, or where it has
  // a point piece.
  const points = new Set<number>();
  for (const f of fs) {
    points.add(f.domain.max);
    const p = f.pieces!;
    for (let i = 0; i < p.from.length; i++)
      if (isPoint(p, i)) points.add(p.from[i]);
  }
  const room = bs.length + points.size + 1;
  const from = new Float64Array(room);
  const to = new Float64Array(room);
  let n = 0;
  const span = (a: number, b: number) => {
    from[n] = a;
    to[n++] = b;
  };
  for (let i = 0; i < bs.length; i++) {
    const t = bs[i];
    const last = i + 1 === bs.length;
    if (Number.isFinite(t) && (last || points.has(t))) span(t, t);
    if (!last) span(t, bs[i + 1]);
  }
  if (n === 0) span(bs[0], bs[0]);
  const at0 = new Float64Array(n);
  for (let i = 0; i < n; i++) at0[i] = originOf(from[i], to[i]);
  const polys = fs.map(({ domain: own, pieces }) => {
    const p = pieces!;
    const terms = new Uint8Array(n);
    const coeffs = p.coeffs.map(() => new Float64Array(n));
    // The last piece of `p` that starts by the place read, which only moves
    // on.
    let last = 0;
    for (let i = 0; i < n; i++) {
      const [a, b] = [from[i], to[i]];
      // A finite point inside the span, to find which piece holds it.
      const t = Number.isFinite(a)
        ? a
        : Number.isFinite(b)
          ? b - (Math.abs(b) + 1)
          : 0;
      while (last + 1 < p.from.length && p.from[last + 1] <= t) last++;
      let j = last;
      if (a === b) {
        if (!(a >= own.min && a <= own.max)) continue;
        j = holding(p, last, t);
      } else {
        while (j >= 0 && isPoint(p, j)) j--;
        if (j < 0 || !(p.from[j] <= t && t < p.to[j])) continue;
      }
      const m = (terms[i] = p.terms[j]);
      for (let k = 0; k < m; k++) coeffs[k][i] = p.coeffs[k][j];
      const d = at0[i] - p.at0[j];
      if (d === 0) continue;
      // The Taylor shift of `shiftPoly`, in place.
      for (let l = 0; l < m - 1; l++)
        for (let k = m - 2; k >= l; k--) coeffs[k][i] += d * coeffs[k + 1][i];
    }
    return { terms, coeffs };
  });
  return { from: from.subarray(0, n), to: to.subarray(0, n), at0, polys };
}

/** The most terms any of `polys` has in each piece, at least one. */
const mostTerms = (polys: Aligned["polys"]): Uint8Array => {
  if (polys.every((p) => p.terms === polys[0].terms)) return polys[0].terms;
  const out = new Uint8Array(polys[0].terms.length).fill(1);
  for (const { terms } of polys)
    for (let i = 0; i < out.length; i++)
      if (terms[i] > out[i]) out[i] = terms[i];
  return out;
};

/** The curve of a sum: linear plus linear is linear, step plus step is
 *  step. */
const sumCurve = (
  a?: ParameterCurve,
  b?: ParameterCurve
): ParameterCurve | undefined =>
  a && b && a.kind === b.kind && (a.kind === "linear" || a.kind === "step")
    ? a
    : undefined;

// ---------------------------------------------------------------------------
// The operations.

/** Apply `g` to every value. The result is opaque: `g` may be any function.
 *  For an exact result use {@link add}, {@link scale}, {@link field} and
 *  {@link record}. */
export const map = <A, B>(f: Fun<A>, g: (a: A) => B): Fun<B> => ({
  domain: f.domain,
  at: (t) => g(f.at(t)),
  ...(f.knots ? { knots: f.knots } : {}),
});

/** Combine two functions pointwise over the hull of their domains; outside
 *  its own domain each reads its `zero`. The result is opaque. */
export const zip = <A, B, C>(
  f: Fun<A>,
  g: Fun<B>,
  h: (a: A, b: B) => C,
  zero: readonly [A, B]
): Fun<C> => ({
  domain: hull(f.domain, g.domain),
  at: (t) =>
    h(inside(f, t) ? f.at(t) : zero[0], inside(g, t) ? g.at(t) : zero[1]),
  knots: [...new Set([...(f.knots ?? []), ...(g.knots ?? [])])].sort(
    (a, b) => a - b
  ),
});

/** Evaluate at `u`. Outside its domain a function of numbers reads 0 (a
 *  thickness of 0). */
const evaluate = (f: Fun<number>, u: number): number =>
  inside(f, u) ? f.at(u) : 0;

/** Add two pointwise, over the hull of their domains. Outside its own
 *  domain each reads 0. Exact when both are. */
export function add<T extends Linear>(f: Fun<T>, g: Fun<T>): Fun<T> {
  if (f.members && g.members)
    return onExact(f, (m, _, key) => add(m, g.members![key]))!;
  const domain = hull(f.domain, g.domain);
  if (f.pieces && g.pieces) {
    const { polys, ...spans } = align([f, g] as Fun<any>[], domain);
    const [p, q] = polys.map((poly) => poly.coeffs);
    const [long, short] = p.length >= q.length ? [p, q] : [q, p];
    const coeffs = long.map((c, k) => {
      if (k >= short.length) return c;
      const [d, sum] = [short[k], new Float64Array(c.length)];
      for (let i = 0; i < sum.length; i++) sum[i] = c[i] + d[i];
      return sum;
    });
    return exact(
      domain,
      { ...spans, terms: mostTerms(polys), coeffs },
      sumCurve(f.curve, g.curve)
    ) as Fun<any>;
  }
  return {
    domain,
    at: (t) => {
      const inF = inside(f, t);
      const inG = inside(g, t);
      if (inF && inG) return vadd(f.at(t), g.at(t));
      if (inF) return f.at(t);
      if (inG) return g.at(t);
      return zeroLike(f.at(f.domain.min));
    },
    knots: [...new Set([...(f.knots ?? []), ...(g.knots ?? [])])].sort(
      (a, b) => a - b
    ),
  };
}

/** Read every value `v` as `k·v + c`: a value in data units in pixels, or
 *  a box moved to another place. */
export const affine = <T extends Linear>(f: Fun<T>, k: number, c: T): Fun<T> =>
  onExact(f, ({ domain, curve }, p, key) => {
    const by = isNumber(c) ? c : c[key];
    const coeffs = p.coeffs.map((column, i) =>
      moved(column, k, i === 0 ? by : 0)
    );
    return exact(domain, { ...p, coeffs }, curve);
  }) ?? { ...f, at: (t) => vadd(vscale(f.at(t), k), c) };

/** Multiply every value by `k`. */
export const scale = <T extends Linear>(f: Fun<T>, k: number): Fun<T> =>
  onExact(f, ({ domain, curve }, p) =>
    exact(domain, { ...p, coeffs: p.coeffs.map((c) => moved(c, k, 0)) }, curve)
  ) ?? { ...f, at: (t) => vscale(f.at(t), k) };

/** A column with every number `v` read as `k·v + c`. */
const moved = (column: Float64Array, k: number, c: number): Float64Array => {
  if (k === 1 && c === 0) return column;
  const out = new Float64Array(column.length);
  for (let i = 0; i < out.length; i++) out[i] = k * column[i] + c;
  return out;
};

/** `f − g`, as `f + (−1)·g`, which is the same number in floating point. */
export const subtract = <T extends Linear>(f: Fun<T>, g: Fun<T>): Fun<T> =>
  add(f, scale(g, -1));

/** `f` read over the parameter `u = a·t + b`, with `a > 0`: the function
 *  `u ↦ f((u − b) / a)`. This is how a function in data units is read in
 *  pixels along its parameter's axis. Exact when `f` is: each piece is the
 *  same polynomial, its `k`th coefficient divided by `aᵏ`. */
export function reparameterize<T extends Linear>(
  f: Fun<T>,
  a: number,
  b: number
): Fun<T> {
  if (!(a > 0 && Number.isFinite(a)) || !Number.isFinite(b))
    throw new Error(
      `reparameterize: the map u = a·t + b must be increasing and finite, ` +
        `but a = ${a} and b = ${b}.`
    );
  const u = (t: number) => a * t + b;
  const domain = { min: u(f.domain.min), max: u(f.domain.max) };
  const exactly = onExact(f, ({ curve }, p) => {
    const from = moved(p.from, a, b);
    return exact(
      domain,
      {
        from,
        to: moved(p.to, a, b),
        at0: p.at0 === p.from ? from : moved(p.at0, a, b),
        terms: p.terms,
        coeffs: p.coeffs.map((c, k) => moved(c, a ** -k, 0)),
      },
      curve
    );
  });
  if (exactly !== undefined) return exactly;
  return {
    domain,
    at: (s) => f.at((s - b) / a),
    ...(f.knots ? { knots: f.knots.map(u) } : {}),
  };
}

/** Restrict to `cell`: the same function over the part of its domain inside
 *  the cell. This is what `partition` does. */
export function restrict<T>(f: Fun<T>, cell: Interval): Fun<T> {
  const domain = {
    min: Math.max(f.domain.min, cell.min),
    max: Math.min(f.domain.max, cell.max),
  };
  if (domain.min > domain.max)
    throw new Error(
      `restrict: the cell [${cell.min}, ${cell.max}] does not meet the ` +
        `domain [${f.domain.min}, ${f.domain.max}].`
    );
  const cut = onExact(f, ({ curve }, p) => {
    // The pieces that hold some of the cell are neighbors, so their columns
    // are views of the whole's.
    let end = p.from.length;
    while (end > 0 && p.from[end - 1] > domain.max) end--;
    let start = 0;
    while (
      start < end &&
      !(p.to[start] > domain.min || p.from[start] >= domain.min)
    )
      start++;
    const part = <C extends Float64Array | Uint8Array>(column: C): C =>
      column.subarray(start, end) as C;
    return exact(
      domain,
      {
        from: part(p.from).map((t) => Math.max(t, domain.min)),
        to: part(p.to).map((t) => Math.min(t, domain.max)),
        at0: part(p.at0),
        terms: part(p.terms),
        coeffs: p.coeffs.map(part),
      },
      curve
    );
  });
  if (cut !== undefined) return cut;
  return {
    ...f,
    domain,
    ...(f.knots
      ? { knots: f.knots.filter((k) => k >= domain.min && k <= domain.max) }
      : {}),
  };
}

/** A record of functions as one function of records: `record({ min, max })`
 *  is a cross-section from its two edges. The domain is the hull of theirs;
 *  outside its own domain each reads 0. Exact when every member is. */
export function record<K extends string>(fields: {
  readonly [key in K]: Fun<number>;
}): Fun<{ readonly [key in K]: number }> {
  const keys = Object.keys(fields) as K[];
  const fs = keys.map((k) => fields[k]);
  const domain = fs.slice(1).reduce((d, f) => hull(d, f.domain), fs[0].domain);
  if (fs.every((f) => f.pieces)) {
    const { polys, ...spans } = align(fs, domain);
    const terms = mostTerms(polys);
    const most = Math.max(...polys.map((p) => p.coeffs.length));
    let zeros: Float64Array | undefined;
    return exactRecord(
      Object.fromEntries(
        keys.map((key, j) => {
          const coeffs = Array.from(
            { length: most },
            (_, k) =>
              polys[j].coeffs[k] ?? (zeros ??= new Float64Array(terms.length))
          );
          return [key, exact(domain, { ...spans, terms, coeffs }, fs[j].curve)];
        })
      )
    );
  }
  return {
    domain,
    at: (t) => {
      const out = {} as Record<K, number>;
      keys.forEach((k) => (out[k] = evaluate(fields[k], t)));
      return out;
    },
  };
}

/** One member of a function of records, as a function of numbers. Exact
 *  when `f` is. */
export function field<
  R extends { readonly [key: string]: number },
  K extends keyof R & string,
>(f: Fun<R>, key: K): Fun<number> {
  if (f.members) return f.members[key];
  return {
    domain: f.domain,
    at: (t) => f.at(t)[key],
    ...(f.knots ? { knots: f.knots } : {}),
  };
}

/** The places an exact rule reads: the domain's ends and every place a
 *  piece starts (for a function built from rows, its knots), or, for an
 *  opaque function, its domain's ends and its knots. */
export const breakpoints = <T>(f: Fun<T>): number[] => {
  const ts = new Set<number>([f.domain.min, f.domain.max]);
  for (const k of f.knots ?? []) ts.add(k);
  return [...ts].filter((t) => inside(f, t)).sort((a, b) => a - b);
};

/** Whether piece `i` is followed by a piece that starts where it ends, so
 *  the value at its end is read by the next piece. */
const continued = ({ from, to }: Pieces, i: number): boolean =>
  i + 1 < from.length && from[i + 1] === to[i];

/** The least and the greatest value of an exact function: at a piece's ends
 *  or at a root of its derivative, or the limit at an infinite end. A
 *  piece's end counts only when no piece goes on from it. */
function exactExtent(p: Pieces): Interval {
  const { from, to, at0, terms, coeffs } = p;
  let [min, max] = [Infinity, -Infinity];
  const meet = (v: number) => {
    min = Math.min(min, v);
    max = Math.max(max, v);
  };
  for (let i = 0; i < from.length; i++) {
    let n = terms[i];
    while (n > 1 && coeffs[n - 1][i] === 0) n--;
    if (n === 1) {
      meet(coeffs[0][i]);
      continue;
    }
    /** The value at the infinite end on the side `dir`. */
    const limit = (dir: 1 | -1) =>
      Math.sign(coeffs[n - 1][i]) *
      (dir === -1 && n % 2 === 0 ? -1 : 1) *
      Infinity;
    const [a, b] = [from[i], to[i]];
    meet(Number.isFinite(a) ? readPiece(p, i, a) : limit(-1));
    if (!continued(p, i))
      meet(Number.isFinite(b) ? readPiece(p, i, b) : limit(1));
    // A straight piece turns nowhere.
    if (n === 2) continue;
    const turns =
      n > 4
        ? realRoots(derivePoly(polyOf(p, i)), a - at0[i], b - at0[i])
        : quadraticRoots(
            coeffs[1][i],
            2 * coeffs[2][i],
            n === 4 ? 3 * coeffs[3][i] : 0
          );
    for (const s of turns)
      if (s > a - at0[i] && s < b - at0[i]) meet(evalPiece(p, i, s));
  }
  return { min, max };
}

/** Golden-section search for the largest value of `g` in `[a, b]`. */
function goldenMax(
  g: (t: number) => number,
  a: number,
  b: number,
  tol: number
): number {
  const phi = (Math.sqrt(5) - 1) / 2;
  let x1 = b - phi * (b - a);
  let x2 = a + phi * (b - a);
  let f1 = g(x1);
  let f2 = g(x2);
  while (b - a > tol) {
    if (f1 < f2) {
      a = x1;
      x1 = x2;
      f1 = f2;
      x2 = a + phi * (b - a);
      f2 = g(x2);
    } else {
      b = x2;
      x2 = x1;
      f2 = f1;
      x1 = b - phi * (b - a);
      f1 = g(x1);
    }
  }
  return Math.max(f1, f2);
}

const finiteDomain = (f: Fun<unknown>, what: string): void => {
  if (!Number.isFinite(f.domain.min) || !Number.isFinite(f.domain.max))
    throw new Error(
      `${what}: an opaque function over an unbounded domain ` +
        `[${f.domain.min}, ${f.domain.max}] cannot be read to a tolerance.`
    );
};

/** Even samples over the domain, with its knots. */
const samples = (f: Fun<unknown>): number[] => {
  const { min, max } = f.domain;
  const ts = new Set<number>((f.knots ?? []).filter((k) => inside(f, k)));
  for (let i = 0; i <= SAMPLES; i++) ts.add(min + ((max - min) * i) / SAMPLES);
  return [...ts].sort((a, b) => a - b);
};

/** The largest value over the domain: exact for an exact function (at a
 *  piece's end or a root of its derivative), and to `tolerance` (relative to
 *  the domain's width, in the place) for an opaque one. */
export function maximum(f: Fun<number>, tolerance = TOLERANCE): number {
  if (f.pieces) return exactExtent(f.pieces).max;
  finiteDomain(f, "maximum");
  const ts = samples(f);
  const vs = ts.map((t) => f.at(t));
  let best = 0;
  for (let i = 1; i < vs.length; i++) if (vs[i] > vs[best]) best = i;
  const a = ts[Math.max(0, best - 1)];
  const b = ts[Math.min(ts.length - 1, best + 1)];
  const tol = tolerance * Math.max(f.domain.max - f.domain.min, 1e-300);
  return Math.max(vs[best], goldenMax(f.at, a, b, tol));
}

/** The smallest value over the domain ({@link maximum} of `−f`). */
export const minimum = (f: Fun<number>, tolerance = TOLERANCE): number =>
  f.pieces ? exactExtent(f.pieces).min : -maximum(scale(f, -1), tolerance);

/** The {@link minimum} and the {@link maximum} together: the interval the
 *  function's values are in. */
export const extent = (f: Fun<number>, tolerance = TOLERANCE): Interval =>
  f.pieces
    ? exactExtent(f.pieces)
    : { min: minimum(f, tolerance), max: maximum(f, tolerance) };

/** The pointwise maximum of `fs` over the hull of their domains: the upper
 *  envelope. A function reads nothing outside its domain, and where none is
 *  defined the envelope is −∞ (the upper edge of nothing). Exact when every
 *  one is: each piece is split where two cross. */
export function upperEnvelope(fs: readonly Fun<number>[]): Fun<number> {
  if (fs.length === 0) throw new Error("upperEnvelope: no functions.");
  const domain = fs.slice(1).reduce((d, f) => hull(d, f.domain), fs[0].domain);
  if (fs.every((f) => f.pieces)) {
    const { from, to, at0, polys } = align(fs, domain);
    const out: Piece[] = [];
    for (let i = 0; i < from.length; i++) {
      const [a, b, o] = [from[i], to[i], at0[i]];
      const live = polys.filter((p) => p.terms[i] > 0).map((p) => polyOf(p, i));
      if (live.length === 0) {
        out.push({ from: a, to: b, at0: o, coeffs: [-Infinity] });
        continue;
      }
      if (a === b) {
        const vs = live.map((p) => p[0]);
        const top = maxOf(vs);
        out.push({
          from: a,
          to: b,
          at0: o,
          coeffs: [vs.find((v) => Object.is(v, top)) ?? top],
        });
        continue;
      }
      // Split where any two cross, then take the one on top in each part.
      // Two constants never cross, so only a pair with a slope can.
      const sloped = live.map((p) => trim(p).length > 1);
      const cuts = new Set<number>();
      for (let j = 0; j < live.length; j++) {
        if (!sloped[j]) continue;
        for (let l = 0; l < live.length; l++) {
          if (l === j || (sloped[l] && l < j)) continue;
          const [p, q] = [live[j], live[l]];
          const diff = Array.from(
            { length: Math.max(p.length, q.length) },
            (_, k) => (p[k] ?? 0) - (q[k] ?? 0)
          );
          for (const r of realRoots(diff, a - o, b - o)) cuts.add(r + o);
        }
      }
      const ends = [a, ...[...cuts].sort((x, y) => x - y), b];
      for (let j = 0; j + 1 < ends.length; j++) {
        const [l, r] = [ends[j], ends[j + 1]];
        const mid =
          Number.isFinite(l) && Number.isFinite(r)
            ? (l + r) / 2
            : Number.isFinite(l)
              ? l + 1
              : Number.isFinite(r)
                ? r - 1
                : 0;
        const vs = live.map((p) => evalPoly(p, mid - o));
        const top = maxOf(vs);
        const winner =
          live[vs.findIndex((v) => Object.is(v, top))] ?? live[vs.indexOf(top)];
        const own = originOf(l, r);
        out.push({
          from: l,
          to: r,
          at0: own,
          coeffs: shiftPoly(winner, own - o),
        });
      }
    }
    return exact(domain, columnsOf(out));
  }
  return {
    domain,
    at: (t) => maxOf(fs.map((f) => (inside(f, t) ? f.at(t) : -Infinity))),
    knots: [...new Set(fs.flatMap((f) => f.knots ?? []))].sort((a, b) => a - b),
  };
}

/** The pointwise minimum of `fs`: the lower envelope, +∞ where none is
 *  defined. */
export const lowerEnvelope = (fs: readonly Fun<number>[]): Fun<number> =>
  scale(upperEnvelope(fs.map((f) => scale(f, -1))), -1);

/** Adaptive Simpson's rule over `[a, b]` to `eps`. */
function simpson(
  g: (t: number) => number,
  a: number,
  b: number,
  eps: number
): number {
  const whole = (l: number, r: number, fl: number, fm: number, fr: number) =>
    ((r - l) / 6) * (fl + 4 * fm + fr);
  const rec = (
    l: number,
    r: number,
    fl: number,
    fm: number,
    fr: number,
    s: number,
    e: number,
    depth: number
  ): number => {
    const m = (l + r) / 2;
    const flm = g((l + m) / 2);
    const fmr = g((m + r) / 2);
    const left = whole(l, m, fl, flm, fm);
    const right = whole(m, r, fm, fmr, fr);
    if (depth <= 0 || Math.abs(left + right - s) <= 15 * e)
      return left + right + (left + right - s) / 15;
    return (
      rec(l, m, fl, flm, fm, left, e / 2, depth - 1) +
      rec(m, r, fm, fmr, fr, right, e / 2, depth - 1)
    );
  };
  const fa = g(a);
  const fb = g(b);
  const fm = g((a + b) / 2);
  return rec(a, b, fa, fm, fb, whole(a, b, fa, fm, fb), eps, 40);
}

/** The integral over the domain: exact, in closed form per piece, for an
 *  exact function (a step holds each value to the next knot), and to
 *  `tolerance` (absolute) for an opaque one. */
export function integrate(f: Fun<number>, tolerance = TOLERANCE): number {
  if (f.pieces) {
    let s = 0;
    const { from, to, at0 } = f.pieces;
    for (let i = 0; i < from.length; i++) {
      if (isPoint(f.pieces, i)) continue;
      const c = trim(polyOf(f.pieces, i));
      if (!Number.isFinite(from[i]) || !Number.isFinite(to[i])) {
        if (c.length === 1 && c[0] === 0) continue;
        return c.length === 1 ? Math.sign(c[0]) * Infinity : NaN; // only constants extend past every knot
      }
      const sa = from[i] - at0[i];
      const sb = to[i] - at0[i];
      let pa = sa;
      let pb = sb;
      for (let k = 0; k < c.length; k++) {
        s += (c[k] * (pb - pa)) / (k + 1);
        pa *= sa;
        pb *= sb;
      }
    }
    return s;
  }
  finiteDomain(f, "integrate");
  const ts = breakpoints(f);
  let s = 0;
  for (let i = 0; i + 1 < ts.length; i++)
    s += simpson(
      f.at,
      ts[i],
      ts[i + 1],
      tolerance / Math.max(1, ts.length - 1)
    );
  return s;
}

/** The derivative: exact for an exact function (where a step jumps, it is
 *  the derivative on either side, 0); a central difference to a tolerance
 *  for an opaque one. */
export function derivative(f: Fun<number>, tolerance = TOLERANCE): Fun<number> {
  if (f.pieces) {
    const { terms, coeffs } = f.pieces;
    return exact(f.domain, {
      ...f.pieces,
      terms: terms.map((n) => Math.max(1, n - 1)),
      coeffs:
        coeffs.length < 2
          ? [new Float64Array(terms.length)]
          : coeffs.slice(1).map((c, k) => moved(c, k + 1, 0)),
    });
  }
  finiteDomain(f, "derivative");
  const { min, max } = f.domain;
  const h = Math.cbrt(tolerance) * Math.max(max - min, 1e-300);
  return {
    domain: f.domain,
    at: (t) => {
      const l = Math.max(min, t - h);
      const r = Math.min(max, t + h);
      return (f.at(r) - f.at(l)) / (r - l);
    },
    ...(f.knots ? { knots: f.knots } : {}),
  };
}

/** Multiply two functions of numbers pointwise, over the hull of their
 *  domains. Outside its own domain each reads 0. Exact when both are: the
 *  product of two polynomials on each common piece. */
export function multiply(f: Fun<number>, g: Fun<number>): Fun<number> {
  const domain = hull(f.domain, g.domain);
  if (f.pieces && g.pieces) {
    const { polys, ...spans } = align([f, g], domain);
    const [p, q] = polys;
    const n = spans.from.length;
    const terms = new Uint8Array(n).fill(1);
    const coeffs = Array.from(
      { length: p.coeffs.length + q.coeffs.length - 1 },
      () => new Float64Array(n)
    );
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < p.terms[i]; j++)
        for (let k = 0; k < q.terms[i]; k++)
          coeffs[j + k][i] += p.coeffs[j][i] * q.coeffs[k][i];
      for (let k = 1; k < coeffs.length; k++)
        if (coeffs[k][i] !== 0) terms[i] = k + 1;
    }
    return exact(domain, { ...spans, terms, coeffs });
  }
  return zip(f, g, (a, b) => a * b, [0, 0]);
}

/**
 * The running integral of `f` from `from`: the function whose value at `t`
 * is the integral of `f` from `from` to `t`, and whose derivative is `f`.
 * Exact for an exact function: each piece's polynomial integrated in closed
 * form, each piece continuing from where the one before it ends. For an
 * opaque function its domain must be finite, and the result holds cubic
 * pieces that match the integral to `tolerance` (absolute), with `f` as
 * their slope at their ends; they split at `f`'s knots and wherever the
 * integral bends, so the result follows the function, not the places it was
 * sampled.
 */
export function antiderivative(
  f: Fun<number>,
  from: number = f.domain.min,
  tolerance = TOLERANCE
): Fun<number> {
  if (!Number.isFinite(from))
    throw new Error(
      `antiderivative: the integral runs from ${from}; give a finite start.`
    );
  if (f.pieces) {
    // Each span's integral as a polynomial about its own origin, plus a
    // constant that makes it start where the span before it ends. A point
    // piece holds the value the span before it reaches there.
    const out: Piece[] = [];
    let reached = 0;
    for (let i = 0; i < f.pieces.from.length; i++) {
      const p = {
        from: f.pieces.from[i],
        to: f.pieces.to[i],
        at0: f.pieces.at0[i],
      };
      if (isPoint(f.pieces, i)) {
        out.push({ ...p, coeffs: [reached] });
        continue;
      }
      const coeffs = [0, ...polyOf(f.pieces, i).map((c, k) => c / (k + 1))];
      if (out.length > 0 && Number.isFinite(p.from))
        coeffs[0] = reached - evalPoly(coeffs, p.from - p.at0);
      out.push({ ...p, coeffs });
      if (Number.isFinite(p.to)) reached = evalPoly(coeffs, p.to - p.at0);
    }
    // Then the whole is moved so it reads 0 at `from`. A piece of 0 slope
    // keeps one coefficient, so the integral of 0 is a constant.
    const zero = exact(f.domain, columnsOf(out)).at(from);
    return exact(
      f.domain,
      columnsOf(
        out.map((p) => ({
          ...p,
          coeffs: trim([p.coeffs[0] - zero, ...p.coeffs.slice(1)]),
        }))
      )
    );
  }
  finiteDomain(f, "antiderivative");
  const ts = [...new Set([...breakpoints(f), from])].sort((a, b) => a - b);
  // The integral at every breakpoint, from the first.
  const values = new Map<number, number>([[ts[0], 0]]);
  for (let i = 0; i + 1 < ts.length; i++)
    values.set(
      ts[i + 1],
      values.get(ts[i])! + simpson(f.at, ts[i], ts[i + 1], tolerance / 4)
    );
  const zero = values.get(from)!;
  // Cubic Hermite pieces through the integral, with `f` as the slope at
  // each end, bisected until they match the integral inside.
  const pieces: Piece[] = [];
  const fit = (
    a: number,
    b: number,
    Fa: number,
    Fb: number,
    depth: number
  ): void => {
    const h = b - a;
    const da = f.at(a);
    const db = f.at(b);
    const coeffs = [
      Fa,
      da,
      (3 * (Fb - Fa)) / (h * h) - (2 * da + db) / h,
      (da + db) / (h * h) - (2 * (Fb - Fa)) / (h * h * h),
    ];
    // A cubic can match the middle and miss elsewhere (a sine's integral
    // over a half period, say), so the check reads the quarters too.
    const m = (a + b) / 2;
    const Fm = Fa + simpson(f.at, a, m, tolerance / 4);
    const misses = [h / 4, h / 2, (3 * h) / 4].some(
      (t) =>
        Math.abs(
          evalPoly(coeffs, t) -
            (t === h / 2 ? Fm : Fa + simpson(f.at, a, a + t, tolerance / 4))
        ) > tolerance
    );
    if (depth > 0 && misses) {
      fit(a, m, Fa, Fm, depth - 1);
      fit(m, b, Fm, Fb, depth - 1);
    } else pieces.push({ from: a, to: b, at0: a, coeffs });
  };
  for (let i = 0; i + 1 < ts.length; i++)
    fit(
      ts[i],
      ts[i + 1],
      values.get(ts[i])! - zero,
      values.get(ts[i + 1])! - zero,
      24
    );
  const last = ts[ts.length - 1];
  pieces.push({
    from: last,
    to: last,
    at0: last,
    coeffs: [values.get(last)! - zero],
  });
  return exact(f.domain, columnsOf(pieces));
}
