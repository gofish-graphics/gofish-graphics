// Costs to give to `solve`. See solver.mjs for what each part of a cost means.
import { max, minus, plus } from "./solver.mjs";
// squared overflow past what the row can shrink, a piece at a time
const past = (row, room) =>
  Math.max(0, row.end - (row.shrink ?? 0) - room) ** 2;
const squared = (r) => [past(r.to, r.room) - past(r.from, r.room)];
// PEP: then fewer lines
export const pep = {
  monotone: true,
  nonneg: true,
  extend: squared,
  row: () => [0, 1],
};
// Railroads: then fewer, shallower wraps, then height
export const railroad = {
  monotone: true,
  nonneg: true,
  reads: ["height"],
  extend: squared,
  row: (r) => [0, 16 ** r.depth],
  box: (b) => (b.root ? [0, 0, b.height] : []),
};
// Then the least squared empty room, the last row free
export const even = {
  nonneg: true,
  extend: squared,
  row: (r) => [0, r.last ? 0 : Math.max(0, r.room - r.end) ** 2],
};
// Charts: overflow in either direction, then the prices in the description, then the largest scale. `worth` instead weighs
// the scale against the prices.
export const chart = ({ worth } = {}) => {
  const over = (f, room) => max(0, minus(f, plus(room, 1e-9)));
  return {
    monotone: true,
    nonneg: true,
    extend: ({ from, to, room }) => [
      minus(over(to.end, room), over(from.end, room)),
    ],
    box: ({ height, tall, scale }) => [
      tall === undefined ? 0 : over(height, tall),
      ...(scale === undefined
        ? []
        : worth
          ? [worth(scale)]
          : [0, minus(0, scale)]),
    ],
  };
};
// Knuth and Plass, with the arithmetic and defaults of TeX. Lengths are in TeX's units (sp).
// The last line is free because the paragraph ends with a spring that fills it (TeX's \parfillskip).
// fit: 0 very loose, 1 loose, 2 decent, 3 tight
export function knuthPlass({
  tolerance = 200,
  line = 10,
  clash = 10000,
  twoHyphens = 10000,
  endHyphen = 5000,
} = {}) {
  const badness = (t, s) => {
    if (!t) return 0;
    if (s <= 0) return 10000;
    const r =
      t <= 7230584
        ? Math.floor((t * 297) / s)
        : s >= 1663497
          ? Math.floor(t / Math.floor(s / 297))
          : t;
    return r > 1290 ? 10000 : Math.floor((r ** 3 + 131072) / 262144);
  };
  const look = (r) => {
    const gap = r.room - r.end;
    const b =
      gap >= 0
        ? badness(gap, r.stretch)
        : badness(Math.min(-gap, r.shrink), r.shrink);
    return { b, fit: b <= 12 ? 2 : gap < 0 ? 3 : b > 99 ? 0 : 1 };
  };
  return {
    nonneg: true,
    extend: squared,
    carry: (r) => look(r).fit + (r.broke?.hyphen ? 4 : 0),
    row: (r) => {
      const { b, fit } = look(r),
        before = (r.prev ?? 2) % 4,
        hyphens = (r.prev ?? 2) >= 4;
      return [
        0,
        Math.max(0, b - tolerance), // looser than TeX accepts
        (line + b >= 10000 ? 1e8 : (line + b) ** 2) +
          (r.broke?.penalty ?? 0) ** 2 +
          (hyphens && r.last
            ? endHyphen
            : hyphens && r.broke?.hyphen
              ? twoHyphens
              : 0) +
          (Math.abs(fit - before) > 1 ? clash : 0),
      ];
    },
  };
}
// Typst's cost, from its source (crates/typst-layout/src/inline/linebreak.rs). `spaces` counts what can be stretched past the
// normal limit, shared out and measured against half the font size. `gaps` counts the places the row could have broken: a
// last row without any is a lone word. A row that cannot shrink enough costs the same however
// much it runs over, and must break at the first chance.
export function typst({ size = 11, hyphen = 135, lone = 100 } = {}) {
  const over = (row, room) => row.end - row.shrink > room + 1e-6;
  const ratio = (r) => {
    const gap = Math.abs(r.room - r.end) < 1e-6 ? 0 : r.room - r.end;
    if (!gap) return 0;
    const q = gap / Math.max(0, gap > 0 ? r.stretch : r.shrink);
    return q > 1
      ? Math.min(10, 1 + (gap - r.stretch) / Math.max(1, r.spaces) / (size / 2))
      : q;
  };
  return {
    nonneg: true,
    sums: ["spaces", "gaps"],
    extend: ({ from, to, room }) => [
      over(from, room) && to.gaps > from.gaps
        ? Infinity
        : over(to, room) - over(from, room),
    ],
    carry: (r) => (r.broke?.dash ? 1 : 0),
    row: (r) => {
      const q = ratio(r),
        bad = over(r, r.room) ? 1e6 : 100 * Math.abs(q) ** 3;
      const { dash, before = 5, after = 5 } = r.broke ?? {};
      const edge = Math.max(0, 5 - before) + Math.max(0, 5 - after);
      const penalty =
        (r.last && !r.gaps ? lone : 0) +
        (dash ? (1 + 0.15 * edge) * hyphen : 0) +
        (dash && r.prev ? hyphen : 0);
      return [0, (1 + bad + penalty) ** 2];
    },
  };
}
// ---------------- the proposed syntax: a cost is a list of terms, compared in order
// Each term charges one number, with the same functions as above: `row` when a row ends, `box` when a box is done, `extend` as a
// row grows. `carry` tells the next row something.
export const inOrder = (terms) => {
  const has = (k) => terms.some((t) => t[k]),
    all = (k) => terms.every((t) => t[k]);
  const charge = (k) =>
    has(k) ? (a) => terms.map((t) => t[k]?.(a) ?? 0) : undefined;
  const carriers = terms.filter((t) => t.carry);
  if (carriers.length > 1) throw Error("two terms with a carry");
  return {
    monotone: all("monotone"),
    nonneg: !!terms[0]?.nonneg,
    sums: [...new Set(terms.flatMap((t) => t.sums ?? []))],
    reads: [...new Set(terms.flatMap((t) => t.reads ?? []))],
    extend: charge("extend"),
    row: charge("row"),
    box: charge("box"),
    carry: carriers[0]?.carry,
  };
};
const beyond = (f, room) => max(0, minus(f, plus(room, 1e-9)));
export const overflow = () => ({
  monotone: true,
  nonneg: true,
  extend: ({ from, to, room }) =>
    minus(beyond(to.end, room), beyond(from.end, room)),
  box: ({ height, tall }) => (tall === undefined ? 0 : beyond(height, tall)),
});
// what can shrink does not overflow until it has
export const tightOverflow = () => ({
  nonneg: true,
  extend: ({ from, to, room }) =>
    Math.max(0, to.end - to.shrink - room) -
    Math.max(0, from.end - from.shrink - room),
});
export const largest = () => ({
  monotone: true,
  box: ({ scale }) => (scale === undefined ? 0 : minus(0, scale)),
});
export const rows = () => ({
  monotone: true,
  nonneg: true,
  row: ({ last }) => (last ? 0 : 1),
});
export const depth = () => ({
  monotone: true,
  nonneg: true,
  row: ({ depth }) => 16 ** depth,
});
export const height = () => ({
  monotone: true,
  nonneg: true,
  reads: ["height"],
  box: ({ root, height }) => (root ? height : 0),
});
export const badness = (options) => {
  const kp = knuthPlass({ tolerance: 10000, ...options });
  return { nonneg: true, carry: kp.carry, row: (r) => kp.row(r)[2] };
};
// The same badness with the size a gap would like to be in the cost, not in the gap. A loose gap is then only its least size,
// and carries `gaps: 1` and `least`. The row is overfull when its gaps at their least still do not fit
export const badnessFrom = (ideal) => {
  const kp = knuthPlass({ tolerance: 10000 });
  const seen = (r) => {
    const shrink = r.gaps * ideal - r.least;
    return {
      ...r,
      end: r.end + shrink,
      shrink,
      stretch: r.last ? 1e15 : r.gaps * Math.round(ideal / 2),
    };
  };
  return {
    nonneg: true,
    sums: ["gaps", "least"],
    carry: (r) => kp.carry(seen(r)),
    row: (r) => kp.row(seen(r))[2],
  };
};
