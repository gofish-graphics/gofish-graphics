// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Rendering — /internals/core/rendering
// </gofish-wiki>

/**
 * What is best (`bestFit`, `wrap`): a cost is a list of terms, compared in
 * order, so a later term only breaks the ties of the ones before it. After the
 * last term, the earlier alternative wins, and then the rows of a wrap whose
 * first are the fullest.
 *
 * A term charges for a row when it ends, and for a box when it is done. The
 * same terms are read by the solver (`solver.ts`), which may give a term
 * lengths with a scale in them, and by the finished layout
 * (`finishedCost.ts`), which gives it numbers.
 */
import type { Frontend } from "gofish-ir";
import { withKindValues } from "../strategyKind";
import { lenAt, isNumber, max, minus, plus, type Len } from "./line";

/** A row that has ended: a row of a wrapped spread or text, or a child of a
 *  spread along y. */
export type CostRow = {
  /** Where it ends, from the left edge of the box it is in. */
  end: number;
  /** The width of that box. Infinity where nothing gives it one. */
  room: number;
  /** How many of its gaps are loose (`atLeast(n)`), and their least sizes
   *  added up. */
  gaps: number;
  least: number;
  /** How many blocks it is inside. */
  depth: number;
  /** Whether it is the last row of its block. */
  last: boolean;
  /** What `carry` said about the row before it, in the same block. */
  prev: unknown;
};

/** A box that is done: the whole layout, a chart or a layer, or anything that
 *  finds a scale of its own. One in a solve of its own is seen from the solves
 *  around it too. */
export type CostBox = {
  /** How large what is in it is. */
  width: number;
  height: number;
  /** The width and the height it was given, if any. */
  room: number | undefined;
  tall: number | undefined;
  /** The scale it found: pixels for one unit of its data, or for `fr(1)`. None
   *  where that says nothing of how large anything is (`scaleOf`). */
  scale: number | undefined;
  /** Whether it is the root of the solve. */
  root: boolean;
  /** Pixels drawn past where they may be that no size says, e.g., a stroke past
   *  the render's size, or a label past the mark it is put in. Only a finished
   *  layout knows them, and the overlap. */
  past: number;
  /** The area its labels cover each other by, in square pixels, each with the
   *  least spacing it asks for. */
  overlap: number;
};

/** A row of a part that is laid out, with its loose gaps at their least. */
export type SeenRow = { width: number; gaps: number; least: number };

/**
 * What a cost sees in a part that is laid out: the boxes in it, and the blocks
 * of rows. A block with no `room` is in the room the part is in, `from` pixels
 * to the right of where the part starts.
 */
export type Seen =
  | { box: CostBox }
  | {
      rows: readonly SeenRow[];
      from: number;
      room?: number;
      depth: number;
    };

/** What a term may read of a row or a box. */
export type CostField = keyof CostRow | keyof CostBox;

/**
 * One term of a cost. `row` and `box` say what it charges. The rest are
 * promises that make the search faster. A term that makes none is exact all
 * the same.
 */
export type CostTerm = {
  /** Of a term of the `Cost` family: which one. */
  kind?: Frontend.CostIR["kind"];
  row?: (row: CostRow) => number;
  box?: (box: CostBox) => number;
  /** What the next row of the block reads as `prev`: a number or a string. */
  carry?: (row: CostRow) => number | string;
  /** A longer row, and a larger box, never cost less. */
  monotone?: boolean;
  /** It never charges less than 0. */
  nonneg?: boolean;
  /** The only fields its functions read. */
  reads?: readonly CostField[];
};

/** A cost: terms, the first compared first. */
export type Cost = readonly CostTerm[];

/** A cost worked out: a number for each term, then the two that break a tie
 *  (`finishedCharge`). */
export type Charge = readonly number[];

/** A lexicographic score: compare the first entry, then the second, and so
 *  on. Lower is better. */
export type Score = readonly number[];

/** Negative when `a` is better than `b`, positive when worse, 0 when equal. */
export function compareScores(a: Score, b: Score): number {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const d = (a[i] ?? 0) - (b[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}

/** Negative when `a` costs less than `b`. Differences of rounding are none. */
export function compareCharges(a: Charge, b: Charge): number {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const [p, q] = [a[i] ?? 0, b[i] ?? 0];
    if (Math.abs(p - q) > 1e-6 * (1 + Math.min(Math.abs(p), Math.abs(q))))
      return p - q;
  }
  return 0;
}

// The built-in terms take lengths with a scale in them, so their arithmetic is
// the solver's. A term's fields are typed as numbers, which is what one
// written outside is given or is refused.
const len = (f: number | undefined) => f as unknown as Len;
const charge = (f: Len) => f as number;
const past = (f: number, room: number): Len => {
  if (room === Infinity) return 0;
  const over = minus(len(f), len(room));
  // Rounding is not an overflow.
  return isNumber(over) && over < 1e-6 ? 0 : max(0, over);
};

/** How many pixels the layout runs past its room: each row past the width it is
 *  given, and each box past its height. */
export const overflow = (): CostTerm => ({
  kind: "overflow",
  monotone: true,
  nonneg: true,
  reads: ["end", "room", "tall", "past"],
  row: ({ end, room }) => charge(past(end, room)),
  box: ({ height, tall, past: drawn }) =>
    tall === undefined
      ? drawn
      : drawn === 0
        ? charge(past(height, tall))
        : charge(past(height, tall)) + drawn,
});

/** The area the labels of the layout cover each other by. */
export const overlap = (): CostTerm => ({
  kind: "overlap",
  monotone: true,
  nonneg: true,
  reads: ["overlap"],
  box: ({ overlap }) => overlap,
});

/** How much the layout had to shrink: less for a larger scale, i.e., longer
 *  bars, a larger `fr`, larger cells. Scales are compared by ratio, since a
 *  pixel of type and a pixel of a bar are not alike: twice as large counts the
 *  same for any of them, so the charge is -log(scale). It has no lengths with a
 *  scale in them, so it is only for a scale that is found. One of 0 is charged
 *  as the least number above it, so that what is beside it still counts. */
export const shrink = (): CostTerm => ({
  kind: "shrink",
  monotone: true,
  reads: ["scale"],
  box: ({ scale }) =>
    scale === undefined ? 0 : -Math.log(Math.max(scale, Number.MIN_VALUE)),
});

/** 1 for each new row. */
export const rows = (): CostTerm => ({
  kind: "rows",
  monotone: true,
  nonneg: true,
  reads: ["last"],
  row: ({ last }) => (last ? 0 : 1),
});

/** 16 for a row one block deep, 256 for one two deep, and so on, so a layout
 *  breaks near the outside first. */
export const depth = (): CostTerm => ({
  kind: "depth",
  monotone: true,
  nonneg: true,
  reads: ["depth"],
  row: ({ depth }) => 16 ** depth,
});

/** The height of the layout. */
export const height = (): CostTerm => ({
  kind: "height",
  monotone: true,
  nonneg: true,
  reads: ["root", "height"],
  box: ({ root, height }) => (root ? height : 0),
});

/** Knuth and Plass's badness of a row whose gaps can stretch by `can` and have
 *  to stretch by `by`, with the arithmetic of TeX. */
const texBadness = (by: number, can: number): number => {
  if (by === 0) return 0;
  if (can <= 0) return 10000;
  // `by` and `can` are whole scaled points, so the divisions are TeX's.
  const r =
    by <= 7230584
      ? Math.floor((by * 297) / can)
      : can >= 1663497
        ? Math.floor(by / Math.floor(can / 297))
        : by;
  return r > 1290 ? 10000 : Math.floor((r ** 3 + 131072) / 262144);
};

/** TeX's scaled points in a pixel. Badness is a ratio, so any unit would do;
 *  this one makes the rounding TeX's. */
const SP = 65536;

/** What TeX charges to start a row, and for two rows in a row whose gaps
 *  differ by more than one step from tight to very loose. */
const LINE_PENALTY = 10;
const ADJACENT_DEMERITS = 10000;

/**
 * Knuth and Plass's charge for tight and loose rows, which TeX sets its
 * paragraphs by. It charges for how far the loose gaps of a row are from
 * `ideal`. A tight row is measured against how far its gaps can shrink, down to
 * their least, and a loose one against half of `ideal`. The last row is free
 * to be short.
 */
export const badness = ({ ideal }: { ideal: number }): CostTerm => {
  if (!(Number.isFinite(ideal) && ideal > 0))
    throw new Error(
      `Cost.badness({ ideal }): ideal must be a finite number above 0, got ${ideal}.`
    );
  const look = (r: CostRow) => {
    const shrink = Math.round((r.gaps * ideal - r.least) * SP);
    const gap = Math.round((r.room - r.end) * SP) - shrink;
    const b =
      gap < 0
        ? texBadness(Math.min(-gap, shrink), shrink)
        : r.last
          ? 0
          : texBadness(gap, r.gaps * Math.round((ideal / 2) * SP));
    // TeX's four fits: tight, decent, loose, very loose.
    return { b, fit: b <= 12 ? 1 : gap < 0 ? 0 : b > 99 ? 3 : 2 };
  };
  return {
    kind: "badness",
    nonneg: true,
    reads: ["end", "room", "gaps", "least", "last", "prev"],
    carry: (r) => look(r).fit,
    row: (r) => {
      const { b, fit } = look(r);
      const before = (r.prev as number | undefined) ?? 1;
      return (
        (LINE_PENALTY + b >= 10000 ? 1e8 : (LINE_PENALTY + b) ** 2) +
        (Math.abs(fit - before) > 1 ? ADJACENT_DEMERITS : 0)
      );
    },
  };
};

/** What the terms of `cost` charge for what is `seen` in a part that starts at
 *  `end` in a row of `room` pixels, inside `depth` blocks. */
export function chargeSeen(
  cost: Cost,
  seen: readonly Seen[],
  { end, room, depth }: { end: Len; room: Len; depth: number }
): Len[] {
  const total: Len[] = cost.map(() => 0);
  const add = (chargedBy: (t: CostTerm) => number | undefined) =>
    cost.forEach((t, i) => {
      total[i] = plus(total[i], len(chargedBy(t) ?? 0));
    });
  const carries = cost.find((t) => t.carry !== undefined);
  for (const s of seen) {
    if ("box" in s) {
      add((t) => t.box?.(s.box));
      continue;
    }
    const start = s.room === undefined ? plus(end, s.from) : s.from;
    let prev: unknown;
    s.rows.forEach(({ width, gaps, least }, i) => {
      const row: CostRow = {
        end: charge(plus(start, width)),
        room: s.room ?? charge(room),
        gaps,
        least,
        depth: depth + s.depth,
        last: i === s.rows.length - 1,
        prev,
      };
      add((t) => t.row?.(row));
      prev = carries?.carry!(row);
    });
  }
  return total;
}

/** What it is to fit: a layout fits when neither term charges for it. It is the
 *  check of a `firstFit`, and what the default cost compares first. */
export const FITS: Cost = [overflow(), overlap()];

/** The cost of a solve that states none. */
export const defaultCost = (): Cost => [...FITS, shrink(), rows()];

/** The terms of the `Cost` family, by kind. */
const TERMS: Record<
  Frontend.CostIR["kind"],
  (params: { ideal: number }) => CostTerm
> = { overflow, overlap, shrink, rows, badness, depth, height };

/** A cost as it is on the wire: a term of the `Cost` family is its own wire
 *  form, and one with functions has none. */
export const costToIR = (cost: readonly object[]): Frontend.CostIR[] =>
  cost.map((term) => {
    if ("row" in term || "box" in term)
      throw new Error(
        "toJSON: a term of a cost is an object with functions, which has no " +
          "IR form. Only the terms of the Cost family do."
      );
    return term as Frontend.CostIR;
  });

/** Check a `minimize` option: a list of terms, each a plain object with a `row` or
 *  a `box` function, or one of the `Cost` family, which gets the functions of
 *  its kind. */
export function checkMinimize(cost: unknown, what: string): Cost | undefined {
  if (cost === undefined) return undefined;
  cost = withKindValues(cost);
  if (Array.isArray(cost))
    cost = cost.map((t) =>
      t?.row === undefined &&
      t?.box === undefined &&
      Object.hasOwn(TERMS, t?.kind)
        ? TERMS[t.kind as Frontend.CostIR["kind"]](t)
        : t
    );
  const isTerm = (t: unknown): t is CostTerm => {
    if (typeof t !== "object" || t === null) return false;
    const { row, box } = t as CostTerm;
    return (
      (row !== undefined || box !== undefined) &&
      [row, box].every((f) => f === undefined || typeof f === "function")
    );
  };
  if (!Array.isArray(cost) || cost.length === 0 || !cost.every(isTerm))
    throw new Error(
      `${what}: minimize is a list of terms, e.g. [Cost.overflow(), Cost.rows()]. ` +
        `A term is a Cost, or an object with a row or a box function.`
    );
  if (cost.filter((t: CostTerm) => t.carry !== undefined).length > 1)
    throw new Error(`${what}: only one term of minimize can have a carry.`);
  return cost as Cost;
}

/** The solver has no answer: something in the layout has no description, there
 *  are too many layouts to compare, or a term of the cost cannot take a length
 *  with a scale in it. The straightline specs are then laid out one by one. */
export class CannotSettle extends Error {}

/** A charge that may have a scale in it, checked: a term that did arithmetic
 *  on such a length got no number. */
export const checkedCharge = (f: Len): Len => {
  const bad = isNumber(f) ? Number.isNaN(f) : Number.isNaN(lenAt(f, 1));
  if (bad || (!isNumber(f) && typeof f !== "object") || f === undefined)
    throw new CannotSettle(
      "a term of the cost cannot take a length with a scale in it"
    );
  return f;
};
