// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Rendering — /internals/core/rendering
// </gofish-wiki>

/**
 * The choice solver: which alternative each choice of a layout takes, and how
 * large its scales are, so the layout costs the least (`cost.ts`). It only
 * picks. The spec with those picks is then laid out as any other
 * (`firstFit.ts`).
 *
 * A layout is described with parts that read like text ({@link Part}): each
 * part goes at the end of the row the last one left open.
 *
 *   - `leaf`: a thing of some width and height, or a gap;
 *   - `br`: ends the row and starts the next one at the left edge;
 *   - `beside`: one part, then another;
 *   - `choose`: any one of its alternatives;
 *   - `edge`: a part, with the left edge moved to where the part starts;
 *   - `box`: a part as one thing. What follows it goes to its right. It can
 *     have a size, and a scale of its own.
 *
 * Everything else is written with these: a column is parts with a `br` between
 * each two inside an `edge`, and a wrap has a choice between a gap and a `br`
 * there.
 *
 * What a part stands for is the list of its layouts that are worth having:
 * the ones no other beats, given where the part starts and the room it has.
 * Sizes are lines in a scale (`line.ts`), so a layout is worth having on a
 * range of scales, and the choices and the scale are found together.
 */
import type { Charge, Cost, CostBox, CostRow, CostTerm } from "./cost";
import {
  CannotSettle,
  checkedCharge,
  compareCharges,
  compareScores,
} from "./cost";
import {
  EPS,
  inside,
  isNumber,
  lenAt,
  max,
  min,
  minus,
  onRange,
  plus,
  readAt,
  same,
  times,
  whereBelow,
  type Len,
  type Range,
} from "./line";

/** Which alternative a decision takes, recorded on the part that says so. */
export type Pick = readonly [decision: string, alternative: number];

type PartOf =
  | {
      t: "leaf";
      w: Len;
      h: Len;
      /** How much of `h` is above the line of its row; half if not given. */
      above?: Len;
      /** Whether it is a loose gap, whose least size is `w`. */
      loose?: boolean;
      /** How many alternatives past the first taking it means. */
      order?: number;
      picks?: readonly Pick[];
    }
  /** `rest`: how many parts of its wrap are after it. */
  | { t: "br"; rest?: number; picks?: readonly Pick[] }
  | { t: "beside"; a: Part; b: Part }
  | { t: "choose"; parts: readonly Part[] }
  | { t: "edge"; a: Part }
  | {
      t: "box";
      a: Part;
      /** Its width, whatever is in it. */
      w?: Len;
      /** The most its rows may take; its width is still what they take. */
      room?: number;
      h?: Len;
      /** Whether it finds a scale of its own, the largest that fits. */
      fit?: boolean;
      /** Whether what is beside it lines up with its middle, not with its
       *  first row. */
      centered?: boolean;
      /** Whether the cost sees it: a chart, a layer, or a box with a scale. */
      counted?: boolean;
    };

/** A part of a description. `id` is its place in the solver's memos. */
export type Part = PartOf & { readonly id: number };

let nextId = 0;
const part = (p: PartOf): Part => ({ ...p, id: nextId++ });

export const leaf = (
  w: Len,
  h: Len = 0,
  more: Omit<Extract<PartOf, { t: "leaf" }>, "t" | "w" | "h"> = {}
): Part => part({ ...more, t: "leaf", w, h });
export const br = (more: Omit<Extract<PartOf, { t: "br" }>, "t"> = {}): Part =>
  part({ ...more, t: "br" });
export const beside = (a: Part, b: Part): Part => part({ t: "beside", a, b });
export const choose = (parts: readonly Part[]): Part =>
  part({ t: "choose", parts });
export const edge = (a: Part): Part => part({ t: "edge", a });
export const box = (
  a: Part,
  more: Omit<Extract<PartOf, { t: "box" }>, "t" | "a"> = {}
): Part => part({ ...more, t: "box", a });

/** Parts one after another. */
export const row = (parts: readonly Part[]): Part =>
  parts.length === 0
    ? leaf(0)
    : parts.reduceRight((rest, first) => beside(first, rest));

/** Parts under each other, from one left edge. */
export const column = (parts: readonly Part[]): Part =>
  edge(row(parts.flatMap((p, i) => (i === 0 ? [p] : [br(), p]))));

/** The alternatives of `decision`, in order: taking one after the first counts
 *  against a tie. */
export const alternatives = (
  decision: string,
  parts: readonly (Part | undefined)[]
): Part =>
  choose(
    parts.flatMap((p, i) =>
      p === undefined
        ? []
        : [beside(leaf(0, 0, { order: i, picks: [[decision, i]] }), p)]
    )
  );

/** Parts in rows: between each two a gap, or a new row. `decisions` names the
 *  choice at each place, whose first alternative is the gap. */
export const wrapped = (
  parts: readonly Part[],
  gap: (i: number) => Omit<Extract<PartOf, { t: "leaf" }>, "t" | "h">,
  decisions: readonly string[]
): Part =>
  edge(
    row(
      parts.flatMap((p, i) => {
        if (i === 0) return [p];
        const { w, ...more } = gap(i - 1);
        const d = decisions[i - 1];
        return [
          choose([
            leaf(w, 0, { ...more, picks: [[d, 0]] }),
            br({ rest: parts.length - i, picks: [[d, 1]] }),
          ]),
          p,
        ];
      })
    )
  );

/** `p` with the parts `change` gives another for changed, at any depth. A part
 *  used in two places stays one. */
function rewrite(
  p: Part,
  change: (q: Part, visit: (q: Part) => Part) => Part | undefined
): Part {
  const made = new Map<Part, Part>();
  const visit = (q: Part): Part => {
    let to = made.get(q);
    if (to === undefined) made.set(q, (to = change(q, visit) ?? through(q)));
    return to;
  };
  const through = (q: Part): Part => {
    switch (q.t) {
      case "choose":
        return choose(q.parts.map(visit));
      case "beside":
        return beside(visit(q.a), visit(q.b));
      case "edge":
        return edge(visit(q.a));
      case "box":
        return part({ ...q, a: visit(q.a) });
      default:
        return q;
    }
  };
  return visit(p);
}

/** `p` with only the alternatives `taken` takes. A decision it does not name
 *  keeps all of its own. */
export function taking(p: Part, taken: ReadonlyMap<string, number>): Part {
  const picksIt = (q: Part): boolean =>
    (q.t !== "leaf" && q.t !== "br") ||
    (q.picks ?? []).every(([d, i]) => (taken.get(d) ?? i) === i);
  return rewrite(p, (q, visit) =>
    q.t === "choose"
      ? choose(
          q.parts.filter((x) => picksIt(x.t === "beside" ? x.a : x)).map(visit)
        )
      : undefined
  );
}

/** A left edge with its room and depth: what a part's layouts depend on
 *  besides where in the row it starts. */
type Place = {
  left: Len;
  room: Len;
  depth: number;
  /** What goes here is the last thing in its box, so it ends its row too. */
  ends: boolean;
  /** The same place, for a part another follows. */
  followed?: Place;
  memo: Map<number, Map<string, Remembered[]>>;
};
type Remembered = { gaps: number; least: Len; prev: unknown; found: Layout[] };

/** Where a part starts: the end of the open row, what the row has added up,
 *  and what the row before it carried. */
type Start = {
  end: Len;
  gaps: number;
  least: Len;
  prev: unknown;
  room: Len;
  at: Place;
};

/** How a layout was made, to read its picks from. */
type Trace = Part | readonly [Trace, Trace];

/**
 * One layout of a part. Its rows are kept as few numbers: `first` and `last`
 * are the heights above and below the line of its first row and of its last,
 * which stays open, and `between` the height of the rows between them. While
 * it has one row (`one`), that is `first`. So putting two layouts together
 * joins the last row of one with the first row of the other.
 */
type Layout = {
  lo: number;
  hi: number;
  /** Where it leaves off. */
  end: Len;
  gaps: number;
  least: Len;
  prev: unknown;
  /** Whether its last row has ended. */
  ended: boolean;
  one: boolean;
  /** Its right edge. */
  right: Len;
  first: readonly [Len, Len];
  last: readonly [Len, Len];
  between: Len;
  cost: readonly Len[];
  trace: Trace;
  /** What it is compared by, once it was. */
  sizes?: readonly Len[];
};
type Unranged = Omit<Layout, "lo" | "hi">;

const NONE: readonly [Len, Len] = [0, 0];
const FREE: readonly Len[] = [];

const addCosts = (p: readonly Len[], q: readonly Len[]): readonly Len[] => {
  if (q.length === 0) return p;
  if (p.length === 0) return q;
  return Array.from({ length: Math.max(p.length, q.length) }, (_, i) =>
    plus(p[i] ?? 0, q[i] ?? 0)
  );
};

/** Text is as deep as it is long. Past this many parts the search stops, and
 *  works out what it needs next on a fresh stack. */
const DEEPEST = 400;
class TooDeep {
  constructor(
    readonly p: Part,
    readonly start: Start
  ) {}
}

/** The most starts {@link solve} works out before it gives up. It bounds the
 *  work, counted and not timed, so a spec is laid out the same on every
 *  machine. */
const MAX_STEPS = 200_000;

/** What {@link solve} found: the alternative of each decision that was met,
 *  the cost, and how many starts it worked out. */
export type Solved = {
  picks: Map<string, number>;
  cost: Charge;
  steps: number;
  /** The scale, if it finds one. */
  scale?: number;
};

const subparts = (p: Part): readonly Part[] =>
  p.t === "choose"
    ? p.parts
    : p.t === "beside"
      ? [p.a, p.b]
      : p.t === "edge" || p.t === "box"
        ? [p.a]
        : [];

/** What of the cost the search needs to know, from what its terms promise. */
function readCost(cost: Cost) {
  const reads = (field: string) =>
    cost.some((t) => t.reads === undefined || t.reads.includes(field as never));
  const first: CostTerm | undefined = cost[0];
  return {
    monotone: cost.every((t) => t.monotone === true),
    width: reads("width"),
    height: reads("height"),
    sums: reads("gaps") || reads("least"),
    carries: cost.find((t) => t.carry !== undefined),
    /** The first charge is never negative, so layouts are searched with little
     *  of it first. */
    budgeted: first?.nonneg === true,
    /** What the open row will cost at least. */
    bound: first?.monotone && first.nonneg ? first.row : undefined,
  };
}

/**
 * The layout of `root` that costs the least in `room` pixels of width, under
 * `cost`. `tall` is its height, if it has one, and `fit` whether it finds a
 * scale. Exact: it is the least over every way to take the choices. On a tie,
 * the one that takes fewer alternatives past the first, and then the one whose
 * first rows are the fullest.
 */
export function solve(root: Part, given: Given): Solved {
  if (!given.fit) return solveOnce(root, given);
  // How full the rows are is settled once the scale is known. Before, it would
  // keep layouts that are only better at another scale.
  const { scale, cost, steps } = solveOnce(root, given, false);
  const full = solveOnce(atScale(root, scale!), { ...given, fit: false });
  return {
    picks: full.picks,
    cost: [...cost.slice(0, -1), full.cost[full.cost.length - 1]],
    steps: steps + full.steps,
    scale,
  };
}

/** `p` with its lengths in pixels, at a scale of `s`. A box that finds a scale
 *  has its own. */
function atScale(p: Part, s: number): Part {
  const read = (f: Len | undefined) =>
    f === undefined ? undefined : lenAt(f, s);
  return rewrite(p, (q, visit) =>
    q.t === "leaf"
      ? part({ ...q, w: read(q.w)!, h: read(q.h)!, above: read(q.above) })
      : q.t === "box"
        ? part({
            ...q,
            a: q.fit ? q.a : visit(q.a),
            w: read(q.w),
            h: read(q.h),
          })
        : undefined
  );
}

/** What a layout is given, and what is best. */
type Given = {
  room: number;
  tall?: number;
  fit?: boolean;
  cost: Cost;
  /** How deep the root is. */
  depth?: number;
  /** Whether it is the whole layout. */
  root?: boolean;
};

/** {@link solve} in one go. `full`: whether how full the rows are breaks a
 *  tie. */
function solveOnce(
  root: Part,
  { room, tall, fit = false, cost, depth = 1, root: whole = true }: Given,
  full = true
): Solved {
  const knows = readCost(cost);
  const { monotone } = knows;

  // A part used in two places is worked out once for each start.
  const seen = new Set<Part>();
  const shared = new Set<Part>();
  let boxesHaveHeights = tall !== undefined;
  let boxesHaveWidths = fit;
  const look = [root];
  for (let p = look.pop(); p !== undefined; p = look.pop()) {
    if (p.t === "box") {
      if (p.h !== undefined) boxesHaveHeights = true;
      if (p.fit || p.w === undefined) boxesHaveWidths = true;
    }
    for (const q of subparts(p)) {
      if (seen.has(q)) shared.add(q);
      else {
        seen.add(q);
        look.push(q);
      }
    }
  }

  // Layouts are compared only by what something later reads.
  const high = knows.height || boxesHaveHeights;
  const wide = knows.width || boxesHaveWidths;
  /** What must be no larger for one layout to beat another. */
  const sizesOf = (m: Layout): readonly Len[] =>
    (m.sizes ??= [
      ...(wide && (monotone || !knows.width) ? [m.right] : []),
      ...(high
        ? [m.first[0], m.first[1], m.between, m.last[0], m.last[1]]
        : []),
      ...(monotone ? [m.end] : []),
    ]);
  /** What must be equal. */
  const equalsOf = (m: Layout): Len[] => [
    ...(monotone ? [] : [m.end]),
    ...(wide && !monotone && knows.width ? [m.right] : []),
    ...(knows.sums ? [m.gaps, m.least] : []),
  ];
  const alike = (p: Layout, q: Layout): boolean => {
    if (p.prev !== q.prev || (high && p.one !== q.one)) return false;
    const b = equalsOf(q);
    return equalsOf(p).every((f, i) => same(f, b[i]));
  };

  let budget = 0;
  /** The least first charge the budget turned away. */
  let refused = Infinity;
  let places = new Map<string, Place>();
  /** What the boxes that have a size and find their own scale came to. */
  const solved = new Map<string, Solved>();
  let depthNow = 0;
  let steps = 0;

  // ---- the charges
  /** A charge in the cost's own list, with 0 for a term that charges none. */
  const chargeRow = (r: Start, last: boolean) => {
    const event = {
      end: r.end,
      room: r.room,
      gaps: r.gaps,
      least: r.least,
      depth: r.at.depth,
      last,
      prev: r.prev,
      // A length with a scale in it is refused by a term that cannot take it
      // (`checkedCharge`).
    } as unknown as CostRow;
    return {
      cost: cost.map((t) => checkedCharge(t.row?.(event) ?? 0)),
      prev: knows.carries?.carry!(event),
    };
  };
  const chargeBox = (b: {
    width: Len;
    height: Len;
    room?: Len;
    tall?: Len;
    scale?: Len;
    root: boolean;
  }) => {
    const event = { ...b, past: 0, overlap: 0 } as unknown as CostBox;
    return cost.map((t) => checkedCharge(t.box?.(event) ?? 0));
  };
  /** What breaks a tie, after the terms: see `finishedCharge`. */
  const tieCost = (order = 0, rest = 0): readonly Len[] =>
    order || (rest && full) ? [...cost.map(() => 0), order, rest] : FREE;

  // ---- which layouts are worth having
  /** `m` on the scales where its first charge, and what its open row adds at
   *  least, are within the budget. */
  const within = (m: Layout, room: Len, out: Layout[]): void => {
    if (budget === Infinity) {
      if (m.cost[0] !== Infinity) out.push(m);
      return;
    }
    const charged = m.cost[0] ?? 0;
    const pieces =
      knows.bound === undefined || m.ended
        ? [{ least: charged, lo: m.lo, hi: m.hi }]
        : onRange(m.lo, m.hi, () => ({
            least: plus(charged, openRowCosts(m, room)),
          }));
    // The kept parts of the range, those that meet as one.
    const kept: Range[] = [];
    for (const { least, lo, hi } of pieces) {
      if (least === Infinity) continue;
      const r = whereBelow(least, budget, [lo, hi]);
      if (r === undefined || r[0] !== lo || r[1] !== hi) {
        const over = lenAt(least, inside(lo, hi));
        refused = Math.min(refused, over > budget ? over : budget + 1e-6);
      }
      if (r === undefined) continue;
      const last = kept[kept.length - 1];
      if (last !== undefined && last[1] === r[0]) last[1] = r[1];
      else kept.push([r[0], r[1]]);
    }
    if (kept.length === 1 && kept[0][0] === m.lo && kept[0][1] === m.hi)
      out.push(m);
    else for (const [lo, hi] of kept) out.push({ ...m, lo, hi });
  };
  /** The least the first term will charge for the row `m` leaves open. */
  const openRowCosts = (m: Layout, room: Len): Len =>
    checkedCharge(
      knows.bound!({
        end: m.end,
        room,
        gaps: m.gaps,
        least: m.least,
        depth: 0,
        last: true,
        prev: m.prev,
      } as unknown as CostRow) as Len
    );
  /** The scales where `p` is at least as good as `q`. */
  const beats = (p: Layout, q: Layout): Range | undefined => {
    let r: Range | undefined = [Math.max(p.lo, q.lo), Math.min(p.hi, q.hi)];
    if (r[1] < r[0]) return undefined;
    const [ps, qs] = [sizesOf(p), sizesOf(q)];
    for (let i = 0; i < ps.length; i++)
      if (monotone) {
        r = whereBelow(ps[i], qs[i], r);
        if (r === undefined) return undefined;
      } else if (!same(ps[i], qs[i])) return undefined;
    for (let i = 0; i < Math.max(p.cost.length, q.cost.length); i++) {
      const [f, g] = [p.cost[i] ?? 0, q.cost[i] ?? 0];
      if (!same(f, g)) return whereBelow(f, g, r);
    }
    return r;
  };
  /** What is left of `q` where nothing in `by` beats it. */
  const leftOf = (by: readonly Layout[], q: Layout): Layout[] => {
    let left = [q];
    for (const p of by) {
      left = left.flatMap((m) => {
        const r = beats(p, m);
        if (r === undefined) return [m];
        const out: Layout[] = [];
        if (r[0] - m.lo > EPS * (1 + m.lo)) out.push({ ...m, hi: r[0] });
        if (m.hi - r[1] > EPS * (1 + r[1])) out.push({ ...m, lo: r[1] });
        return out;
      });
      if (left.length === 0) break;
    }
    return left;
  };
  const prune = (all: readonly Layout[], room: Len): Layout[] => {
    const kept: Layout[] = [];
    for (const m of all) within(m, room, kept);
    if (kept.length < 2) return kept;
    const groups: Layout[][] = [];
    for (const m of kept) {
      const group = groups.find((g) => alike(g[0], m));
      if (group) group.push(m);
      else groups.push([m]);
    }
    return groups.flatMap((group) => {
      if (group.length < 2) return group;
      const varies = group.some(
        (m) =>
          m.lo > 0 ||
          m.hi < Infinity ||
          !isNumber(m.end) ||
          !sizesOf(m).every(isNumber) ||
          !m.cost.every(isNumber)
      );
      // The cheapest first, then the smallest. The sort keeps the order they
      // were found in on a tie, which is the order they are written in.
      const inOrder = group
        .map((m) => {
          const s = inside(m.lo, m.hi);
          return {
            m,
            cost: m.cost.map((f) => lenAt(f, s)),
            sizes: sizesOf(m).map((f) => lenAt(f, s)),
          };
        })
        .sort(
          (a, b) =>
            compareScores(a.cost, b.cost) || compareScores(a.sizes, b.sizes)
        );
      let best: Layout[] = [];
      for (const { m } of inOrder) {
        const left = leftOf(best, m);
        if (left.length === 0) continue;
        // In this order a later layout beats an earlier one only where
        // something varies with the scale.
        if (varies) best = best.flatMap((b) => leftOf(left, b));
        best.push(...left);
      }
      return best;
    });
  };

  // ---- putting layouts together
  const placeAt = (
    left: Len,
    room: Len,
    depth: number,
    ends: boolean
  ): Place => {
    const key = `${nameOf(left)},${nameOf(room)},${depth},${ends}`;
    let p = places.get(key);
    if (p === undefined)
      places.set(key, (p = { left, room, depth, ends, memo: new Map() }));
    return p;
  };
  const startOf = (end: Len, room: Len, depth: number): Start => ({
    end,
    gaps: 0,
    least: 0,
    prev: undefined,
    room,
    at: placeAt(end, room, depth, true),
  });
  const thing = (
    r: Start,
    w: Len,
    above: Len,
    below: Len,
    cost: readonly Len[],
    trace: Trace,
    loose = false
  ): Unranged => {
    const end = plus(r.end, w);
    return {
      end,
      gaps: r.gaps + (loose ? 1 : 0),
      least: loose ? plus(r.least, w) : r.least,
      prev: r.prev,
      ended: false,
      one: true,
      right: end,
      first: [above, below],
      last: NONE,
      between: 0,
      cost,
      trace,
    };
  };
  const join = (a: Layout, b: Layout): Unranged => {
    const m = {
      end: b.end,
      gaps: b.gaps,
      least: b.least,
      prev: b.prev,
      ended: b.ended,
      one: a.one && b.one,
      right: wide ? max(a.right, b.right) : b.right,
      first: a.first,
      last: b.last,
      between: b.between,
      cost: addCosts(a.cost, b.cost),
      trace: [a.trace, b.trace] as const,
    };
    if (!high) return m;
    const merged = (
      p: readonly [Len, Len],
      q: readonly [Len, Len]
    ): readonly [Len, Len] => [max(p[0], q[0]), max(p[1], q[1])];
    if (a.one) m.first = merged(a.first, b.first);
    else if (b.one) {
      m.last = merged(a.last, b.first);
      m.between = a.between;
    } else {
      const [above, below] = merged(a.last, b.first);
      m.between = plus(plus(a.between, b.between), plus(above, below));
    }
    return m;
  };

  /** The layouts of `p` worth having from `r` on. They are remembered where two
   *  ways can come to the same start: after another part, and for a part used
   *  in two places. */
  const layoutsOf = (p: Part, r: Start, meets: boolean): Layout[] => {
    if (!meets && !shared.has(p)) return prune(madeOf(p, r), r.room);
    let ends = r.at.memo.get(p.id);
    if (ends === undefined) r.at.memo.set(p.id, (ends = new Map()));
    const key = nameOf(r.end);
    let known = ends.get(key);
    if (known === undefined) ends.set(key, (known = []));
    for (const q of known)
      if (q.prev === r.prev && q.gaps === r.gaps && same(q.least, r.least))
        return q.found;
    if (++steps > MAX_STEPS)
      throw new CannotSettle("too many layouts to compare");
    if (depthNow === DEEPEST) throw new TooDeep(p, r);
    depthNow++;
    const found = prune(madeOf(p, r), r.room);
    depthNow--;
    known.push({ prev: r.prev, gaps: r.gaps, least: r.least, found });
    return found;
  };
  /** Work out what `p` needs from `start`, deepest first where it is too deep
   *  to do in one go. */
  const workOut = (p: Part, start: Start): void => {
    const todo = [new TooDeep(p, start)];
    while (todo.length > 0) {
      const next = todo[todo.length - 1];
      try {
        depthNow = 0;
        layoutsOf(next.p, next.start, true);
        todo.pop();
      } catch (e) {
        if (!(e instanceof TooDeep)) throw e;
        todo.push(e);
      }
    }
    depthNow = 0;
  };

  type Inside = {
    m: Layout;
    cost: readonly Len[];
    up: Len;
    down: Len;
    width: Len;
  };
  /** The size of a finished layout whose left edge is at `left`. */
  const sizeOf = (m: Layout, left: Len): Inside => ({
    m,
    cost: m.cost,
    up: m.first[0],
    down: m.one
      ? m.first[1]
      : plus(plus(m.first[1], m.between), plus(m.last[0], m.last[1])),
    width: minus(m.right, left),
  });
  const boxed = (p: Extract<Part, { t: "box" }>, r: Start): Layout[] => {
    const { w, h } = p;
    if (p.fit && w !== undefined && h !== undefined) {
      if (!isNumber(w) || !isNumber(h))
        throw new CannotSettle(
          "a scale inside a box whose size depends on a scale"
        );
      // Nothing around it sees more of it than its cost, so it is a solve like
      // the whole.
      const { depth } = r.at;
      const key = `${p.id},${depth}`;
      let found = solved.get(key);
      if (found === undefined) {
        found = solve(p.a, {
          room: Math.min(w, p.room ?? Infinity),
          tall: h,
          fit: true,
          cost,
          depth: depth + 1,
          root: false,
        });
        solved.set(key, found);
        steps += found.steps;
      }
      const { picks, cost: charged } = found;
      const half = h / 2;
      const taken = leaf(w, h, { picks: [...picks] });
      return onRange(0, Infinity, () =>
        thing(r, w, half, half, charged, taken)
      );
    }
    const fromZero =
      p.fit === true || p.w !== undefined || p.room !== undefined;
    const most = p.room ?? Infinity;
    const given = p.w ?? (p.fit ? minus(r.room, r.end) : r.room);
    if (p.fit && !isNumber(given))
      throw new CannotSettle(
        "a scale inside a box whose size depends on a scale"
      );
    const start = fromZero
      ? startOf(
          0,
          isNumber(given) ? Math.min(given, most) : given,
          r.at.depth + 1
        )
      : startOf(r.end, r.room, r.at.depth + 1);
    const insides = layoutsOf(p.a, start, true).flatMap((m) =>
      onRange(m.lo, m.hi, () => sizeOf(m, fromZero ? 0 : r.end))
    );
    const out: Layout[] = [];
    for (const q of insides) {
      const done = (): Unranged => {
        const { up, down, width, cost } = finished(q, {
          fit: p.fit,
          most: given,
          room: p.w ?? p.room,
          tall: p.h,
          counted: p.counted || p.fit || p.h !== undefined,
          root: false,
        });
        const half =
          p.h !== undefined
            ? times(0.5, p.h)
            : p.centered
              ? times(0.5, plus(up, down))
              : undefined;
        return thing(
          r,
          p.w ?? width,
          half ?? up,
          half ?? down,
          cost,
          q.m.trace
        );
      };
      if (p.fit) onRange(0, Infinity, done, out);
      else onRange(q.lo, q.hi, done, out);
    }
    return out;
  };
  /** The largest scale of its range at which `q` stays in its box. */
  const largestIn = (
    q: Inside & { lo: number; hi: number },
    w: Len,
    h: Len | undefined
  ): Len => {
    let s: Len = q.hi;
    const limit = (size: Len, most: Len) => {
      if (!isNumber(size)) s = min(s, times(1 / size.k, minus(most, size.b)));
    };
    limit(q.width, w);
    if (h !== undefined) limit(plus(q.up, q.down), h);
    return s === Infinity ? q.lo : max(q.lo, s);
  };

  /** What is in a box, once the box is done: at the scale it finds, if it
   *  finds one, with what it is charged for. */
  const finished = (
    q: Inside & { lo: number; hi: number },
    b: {
      fit?: boolean;
      /** The width what is in it may take, which finds the scale. */
      most: Len;
      room?: Len;
      tall?: Len;
      counted?: boolean;
      root: boolean;
    }
  ) => {
    const scale = b.fit ? largestIn(q, b.most, b.tall) : undefined;
    const read = (f: Len) => (scale === undefined ? f : readAt(f, scale));
    const [up, down, width] = [read(q.up), read(q.down), read(q.width)];
    let cost: readonly Len[] = q.cost.map((f) => settled(read(f)));
    if (b.counted)
      cost = addCosts(
        cost,
        chargeBox({
          width,
          height: plus(up, down),
          room: b.room,
          tall: b.tall,
          scale,
          root: b.root,
        })
      );
    return { scale, up, down, width, cost };
  };

  /** Every layout of `p` from `r` on. The last thing in its box ends its row
   *  too, and where it leaves off is then forgotten. */
  const madeOf = (p: Part, r: Start): Layout[] => {
    const all = joined(p, r);
    if (!r.at.ends || (p.t !== "leaf" && p.t !== "br" && p.t !== "box"))
      return all;
    return all.flatMap((m) =>
      onRange(m.lo, m.hi, () => ({
        ...m,
        end: 0,
        gaps: 0,
        least: 0,
        prev: undefined,
        ended: true,
        sizes: undefined,
        cost: addCosts(
          m.cost,
          chargeRow(
            { ...r, end: m.end, gaps: m.gaps, least: m.least, prev: m.prev },
            true
          ).cost
        ),
      }))
    );
  };
  const joined = (p: Part, r: Start): Layout[] => {
    switch (p.t) {
      case "leaf":
        return onRange(0, Infinity, () => {
          const above = p.above ?? times(0.5, p.h);
          return thing(
            r,
            p.w,
            above,
            minus(p.h, above),
            tieCost(p.order),
            p,
            p.loose
          );
        });
      case "br":
        return onRange(0, Infinity, () => {
          const row = chargeRow(r, false);
          return {
            end: r.at.left,
            gaps: 0,
            least: 0,
            prev: row.prev,
            ended: false,
            one: false,
            right: r.at.left,
            first: NONE,
            last: NONE,
            between: 0,
            cost: addCosts(row.cost, tieCost(0, p.rest)),
            trace: p,
          };
        });
      case "beside": {
        const { left, room, depth, ends } = r.at;
        const followed = ends
          ? (r.at.followed ??= placeAt(left, room, depth, false))
          : r.at;
        const out: Layout[] = [];
        for (const a of layoutsOf(p.a, { ...r, at: followed }, false)) {
          const next: Start = {
            end: a.end,
            gaps: a.gaps,
            least: a.least,
            prev: a.prev,
            room: r.room,
            at: r.at,
          };
          for (const b of layoutsOf(p.b, next, true)) {
            const lo = Math.max(a.lo, b.lo);
            const hi = Math.min(a.hi, b.hi);
            // A range can be one scale: the two just fit there.
            if (hi >= lo) onRange(lo, hi, () => join(a, b), out);
          }
        }
        return out;
      }
      case "choose":
        return p.parts.flatMap((q) => layoutsOf(q, r, false));
      case "edge":
        return layoutsOf(
          p.a,
          { ...r, at: placeAt(r.end, r.room, r.at.depth, r.at.ends) },
          false
        );
      case "box":
        return boxed(p, r);
    }
  };

  // Raise the budget until some layout is within it. What it turned away then
  // costs more than that layout.
  budget = knows.budgeted ? 0 : Infinity;
  for (;;) {
    places = new Map();
    refused = Infinity;
    const start = startOf(0, room, depth);
    workOut(root, start);
    let best: { cost: number[]; m: Layout; scale?: number } | undefined;
    for (const m of layoutsOf(root, start, true)) {
      for (const q of onRange(m.lo, m.hi, () => sizeOf(m, 0)))
        for (const f of onRange(q.lo, q.hi, () =>
          finished(q, {
            fit,
            most: room,
            room,
            tall,
            counted: true,
            root: whole,
          })
        )) {
          const total = f.cost.map((c) => lenAt(c, f.lo));
          if ((total[0] ?? 0) > budget + 1e-9) {
            refused = Math.min(refused, total[0]);
            continue;
          }
          if (best === undefined || compareCharges(total, best.cost) < 0)
            best = {
              cost: total,
              m,
              scale: f.scale === undefined ? undefined : lenAt(f.scale, f.lo),
            };
        }
    }
    if (best === undefined && refused < Infinity) {
      budget = Math.max(2 * refused, 4 * budget);
      continue;
    }
    if (best === undefined) throw new CannotSettle("no layout");
    return {
      picks: picksOf(best.m.trace),
      cost: Array.from(
        { length: cost.length + 2 },
        (_, i) => best.cost[i] ?? 0
      ),
      steps,
      scale: best.scale,
    };
  }
}

const nameOf = (f: Len): string => (isNumber(f) ? `${f}` : `${f.k}s${f.b}`);

/** Rounding left over where two lines cross. */
const settled = (f: Len): Len => (isNumber(f) && Math.abs(f) < 1e-7 ? 0 : f);

/** The picks of a layout, read off how it was made. */
function picksOf(trace: Trace): Map<string, number> {
  const picks = new Map<string, number>();
  const todo: Trace[] = [trace];
  while (todo.length > 0) {
    const t = todo.pop()!;
    if (Array.isArray(t)) todo.push(...(t as readonly [Trace, Trace]));
    else
      for (const [decision, alternative] of (
        t as Extract<Part, { t: "leaf" | "br" }>
      ).picks ?? [])
        picks.set(decision, alternative);
  }
  return picks;
}
