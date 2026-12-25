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
 *
 * How much work that is depends on what keeps two starts, and two layouts from
 * one start, apart. It is only what something later reads:
 *
 *   - A start is a part, the left edge and the room it is in, and where the open
 *     row ends. If a term of the cost reads them, also the row's loose gaps, and
 *     what the row before carries on.
 *   - A layout is kept for its cost and for where it leaves off. Its right edge
 *     counts only in a box that something goes next to, and its height only in a
 *     limit that the best layout without it does not keep to ({@link inHeight}).
 *
 * Neither the parts before a start nor a scale is in that list. So for parts in
 * rows, a start is told by the part its row began with, and there are as many
 * starts as parts times the parts in a row, with one or two layouts each. This is
 * the count of Knuth and Plass's algorithm. Where the boxes grow with a scale, it
 * is that for each scale tried ({@link atLargest}). For rows in rows whose widths
 * are whole numbers, each part has at most as many starts and layouts as the room
 * has positions, as in a pretty printer. Widths that are not whole numbers have
 * no such limit there: more parts can end in more places.
 * `choiceSolver.test.ts` holds the first two to it.
 *
 * Sizes are lines in a scale (`line.ts`). Where a scale cannot be searched from
 * outside, a layout is worth having on a range of scales, and the choices and
 * the scale are found together.
 */
import type {
  Charge,
  Cost,
  CostBox,
  CostField,
  CostRow,
  CostTerm,
  Seen,
} from "./cost";
import {
  CannotSettle,
  chargeSeen,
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
      /** What the cost sees in it, where it is a part that is laid out. */
      seen?: readonly Seen[];
    }
  /** `rest`: how many parts of its wrap are after it. `gap`: the pixels between
   *  the two rows. */
  | { t: "br"; rest?: number; gap?: number; picks?: readonly Pick[] }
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
      /** The scale it has, where that is known. */
      scale?: number;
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

/** Parts under each other, from one left edge, `gap` between each two. */
export const column = (parts: readonly Part[], gap = 0): Part =>
  edge(row(parts.flatMap((p, i) => (i === 0 ? [p] : [br({ gap }), p]))));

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

/** What is read, once they are done, of the layouts that go in a place. Only
 *  that keeps two of them apart. */
type Reads = {
  /** The right edge: not at all, how far it is past this, or, past -Infinity,
   *  where it is. */
  right: number | undefined;
  /** The same of where they leave off, which a new row right after them reads
   *  only for how far it is past the room. */
  end: number;
  /** The height, as its rows' heights, or added to a charge (`Heights`). */
  height: "none" | "rows" | "charged";
};
const ALL = -Infinity;

/** A left edge with its room and depth: what a part's layouts depend on
 *  besides where in the row it starts. */
type Place = {
  left: Len;
  room: Len;
  depth: number;
  /** What goes here is the last thing in its box, so it ends its row too. */
  ends: boolean;
  reads: Reads;
  /** The same place, for a part another follows, by whether that is a new
   *  row. */
  followed?: Map<boolean, Place>;
  memo: Map<number, Map<number | string, Remembered[]>>;
};
/** The layouts of a part from one start, once they are worked out. */
type Remembered = {
  gaps: number;
  least: Len;
  prev: unknown;
  found?: Layout[];
};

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

/** The box of a scale that only its scale is known of. */
const NO_BOX = { width: 0, height: 0, root: false };

const NONE: readonly [Len, Len] = [0, 0];
const FREE: readonly Len[] = [];

const addCosts = (p: readonly Len[], q: readonly Len[]): readonly Len[] => {
  if (q.length === 0) return p;
  if (p.length === 0) return q;
  const [more, less] = p.length < q.length ? [q, p] : [p, q];
  const sum = more.slice();
  for (let i = 0; i < less.length; i++) sum[i] = plus(sum[i], less[i]);
  return sum;
};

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
  /** The most layouts of one part, from one start, that were kept. */
  frontier: number;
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

/** Every part of `p`, once each. Nothing in a box with a scale of its own if
 *  not `inScales`. */
function* everyPart(p: Part, inScales = true): Generator<Part> {
  const seen = new Set<Part>([p]);
  for (const q of seen) {
    yield q;
    if (inScales || q.t !== "box" || !q.fit)
      for (const x of subparts(q)) seen.add(x);
  }
}

/** What of the cost the search needs to know, from what its terms promise. */
function readCost(cost: Cost) {
  const readers = (...fields: CostField[]) =>
    cost.filter(
      (t) => t.reads === undefined || fields.some((f) => t.reads!.includes(f))
    );
  /** Whether less of what `fields` say never costs more. */
  const lessIsBest = (...fields: CostField[]) =>
    readers(...fields).every((t) => t.monotone === true);
  const first: CostTerm | undefined = cost[0];
  // A scale is as large as what is in its box lets it be.
  const scales = lessIsBest("scale");
  const ends = lessIsBest("end", "room");
  return {
    width: readers("width").length > 0,
    height: readers("height").length > 0,
    /** Whether a smaller end, right edge or height is as good or better. A
     *  right edge can be where the row around it ends. */
    lessEnd: ends,
    lessRight: ends && scales && lessIsBest("width"),
    lessHeight: scales && lessIsBest("height", "tall"),
    /** Where a row ends is read only for how far it is past its room. */
    onlyPast: readers("end").every((t) => t.kind === "overflow"),
    /** The first charge is for that, so it is least from the left edge on. */
    pastFirst: first?.kind === "overflow",
    sums: readers("gaps", "least").length > 0,
    carries: cost.find((t) => t.carry !== undefined),
    /** The first charge is never negative, so layouts are searched with little
     *  of it first. */
    budgeted: first?.nonneg === true,
    /** What the open row will cost at least. */
    bound: first?.monotone && first.nonneg ? first.row : undefined,
  };
}

/**
 * The layout of `root` that costs the least in `room` pixels of width, by
 * `minimize`. `tall` is its height, if it has one, and `fit` whether it finds a
 * scale. Exact: it is the least over every way to take the choices. On a tie,
 * the one that takes fewer alternatives past the first, and then the one whose
 * first rows are the fullest.
 *
 * A scale and a limit on the height would each be one more thing to keep partial
 * layouts apart by. The terms are compared in order, so they are settled one at
 * a time instead: the scale from outside ({@link atLargest}), and then the
 * height ({@link inHeight}). The way of the whole search is left for where that
 * is not exact.
 */
export function solve(root: Part, given: Given): Solved {
  const search = { given, steps: 0, frontier: 0, boxes: new Map() };
  const found = given.fit
    ? (atLargest(root, search) ?? atOnce(root, search))
    : inHeight(root, search);
  return { ...found, steps: search.steps, frontier: search.frontier };
}

/** One {@link solve}: what it was asked, how much it took, and the boxes in it
 *  that are solves of their own. */
type Search = {
  given: Given;
  steps: number;
  frontier: number;
  boxes: Map<string, Solved>;
};
type Found = Omit<Solved, "steps" | "frontier"> & { height: number };

/** Every scale at once, with lengths that are lines in the scale. */
function atOnce(root: Part, search: Search): Found {
  // How full the rows are is settled once the scale is known. Before, it would
  // keep layouts that are only better at another scale.
  const { scale, cost } = solveOnce(root, search, { ties: "order" });
  const full = inHeight(atScale(root, scale!), search);
  return {
    ...full,
    cost: [...cost.slice(0, -1), full.cost[full.cost.length - 1]],
    scale,
  };
}

/** The kinds of terms whose charge can only grow with the scale: the room gets
 *  no larger, and a row stays a row. */
const GROWS: readonly CostTerm["kind"][] = [
  "overflow",
  "overlap",
  "rows",
  "depth",
];

/**
 * The largest scale first, searched from outside, and then the best layout at
 * it. At one scale every length is a number of pixels.
 *
 * Nothing in a layout gets smaller as its scale grows, and its room stays, so
 * what the terms before `Cost.shrink()` charge at least can only grow too: a
 * scale is either small enough for the least they can be, or too large. The
 * search halves what is between the two. A scale that is small enough comes with
 * a layout, and the largest scale of that layout is known exactly, so the search
 * ends at the exact scale: the first one that is too large just past it.
 *
 * Undefined where that does not hold: where a room grows with the scale, e.g.,
 * a label in a bar, where the scale is not what is best next, where a choice
 * has other scales in it, which count as much, or where nothing fits at any
 * scale.
 */
function atLargest(root: Part, search: Search): Found | undefined {
  const { minimize, tall, from } = search.given;
  const at = minimize.findIndex((t) => t.kind === "shrink");
  const before = minimize.slice(0, at);
  if (
    at < 0 ||
    !before.every((t) => GROWS.includes(t.kind)) ||
    !minimize
      .slice(at + 1)
      .every((t) => t.reads?.includes("scale") === false) ||
    !growsWithScale(root) ||
    choosesScales(root) ||
    !oneLimit(minimize, tall)
  )
    return undefined;

  const good = (cost: Charge) => least.every((c, i) => cost[i] <= c + ROUNDING);
  /** A layout at the largest scale it fits at. */
  const grown = (picks: ReadonlyMap<string, number> = new Map()): Found =>
    solveOnce(taking(root, picks), search, { ties: "all" });
  // With nothing to choose, its largest scale is all there is to find.
  if (!hasChoice(root)) return grown();
  /** The layout that is best at a scale by the terms before it, and then the
   *  least high. None where even that is past its width. */
  const bestAt = (s: number, most?: number) =>
    solveOnce(atScale(root, s), search, {
      minimize: before,
      ties: "none",
      heights: tall === undefined ? "free" : before.length,
      most,
    });
  const smallest = bestAt(0);
  if (smallest === undefined) return undefined;
  const least = smallest.cost.slice(0, at);
  if (before.some((t, i) => t.kind === "overflow" && least[i] > ROUNDING))
    return undefined;
  const first = grown(smallest.picks);
  let fits = first.scale!;
  let over = Infinity;
  if (!(fits > 0 && fits < Infinity)) return undefined;
  // In twice as many rows, a layout is twice as large. How that comes out is
  // where the search starts.
  let s =
    from ?? fits * Math.max(1, Math.sqrt((tall ?? Infinity) / first.height));
  if (!(s > fits && s < Infinity)) s = 2 * fits;
  for (let asked = 0; ; ) {
    const found = bestAt(s, least[0]);
    const fitting =
      found !== undefined &&
      good(found.cost) &&
      found.height <= (tall ?? Infinity) + ROUNDING;
    if (!fitting) over = Math.min(over, s);
    // A layout that is too high here is a good one a little smaller.
    if (found !== undefined && good(found.cost)) {
      const own = grown(found.picks);
      if (good(own.cost)) fits = Math.max(fits, own.scale!);
    }
    if (fitting) fits = Math.max(fits, s);
    if (over <= fits * NEXT) break;
    // Is anything past the largest scale so far too large? Asked only every
    // other time, since many layouts can each be a little larger.
    if (fits !== asked && s !== asked * NEXT) s = (asked = fits) * NEXT;
    else s = over === Infinity ? 2 * fits : Math.sqrt(fits * over);
  }
  const best = grown(inHeight(atScale(root, fits), search).picks);
  return best.scale! * NEXT >= fits && good(best.cost) ? best : undefined;
}
/** How much larger the next scale is that is told apart from one. */
const NEXT = 1 + 1e-7;
/** Less than this is rounding, as in a charge. */
const ROUNDING = 1e-6;

/** Whether there is more than one layout of `p`. */
function hasChoice(p: Part): boolean {
  for (const q of everyPart(p))
    if (q.t === "choose" && q.parts.length > 1) return true;
  return false;
}

/** Whether a choice in `p` has a scale in one of its alternatives that is not the
 *  one of `p`. */
function choosesScales(p: Part): boolean {
  const hasScale = (q: Part): boolean =>
    (q.t === "box" && (q.fit === true || q.scale !== undefined)) ||
    (q.t === "leaf" &&
      q.seen?.some((s) => "box" in s && s.box.scale !== undefined) === true);
  for (const q of everyPart(p, false))
    if (
      q.t === "choose" &&
      q.parts.some((a) => [...everyPart(a)].some(hasScale))
    )
      return true;
  return false;
}

/** Whether what is in `p` can only get larger with the scale, in rooms that
 *  stay as they are. */
function growsWithScale(p: Part): boolean {
  const grows = (f: Len) => isNumber(f) || f.k >= 0;
  const stays = (f: Len | undefined) => f === undefined || isNumber(f);
  for (const q of everyPart(p, false)) {
    if (q.t === "leaf") {
      const above = q.above ?? times(0.5, q.h);
      if (![q.w, above, minus(q.h, above)].every(grows)) return false;
    }
    if (q.t === "box") {
      if (!stays(q.w) || !stays(q.h)) return false;
      if (q.fit && (q.w === undefined || q.h === undefined)) return false;
    }
  }
  return true;
}

/** Whether only `Cost.overflow()` reads the limit `tall` on the height, and
 *  nothing reads the height itself. */
const oneLimit = (minimize: Cost, tall: number | undefined): boolean =>
  tall === undefined ||
  (!readCost(minimize).height &&
    minimize.filter((t) => t.reads === undefined || t.reads.includes("tall"))
      .length === 1 &&
    minimize.some((t) => t.kind === "overflow"));

/**
 * The best layout at one scale, in a height. `Cost.overflow()` charges for what
 * is past the height, which would keep partial layouts apart by how high they
 * are. Two solves that do not are tried first, and each says whether it is
 * exact:
 *
 *   - With no limit. A limit only adds to a cost, so if the best layout is
 *     within it, it is still the best.
 *   - With every pixel of the height charged for, and not only the ones past the
 *     limit. That is the limit too much for every layout that reaches it, and
 *     more than that for the ones that do not. So if the best layout reaches the
 *     limit, it is the best.
 *
 * What is left is a height some layout fits in, but not the one that is best
 * otherwise. That is a choice by two measures, and there the partial layouts are
 * kept apart by their heights.
 */
function inHeight(root: Part, search: Search): Found {
  const { minimize, tall } = search.given;
  if (tall === undefined || !oneLimit(minimize, tall))
    return solveOnce(root, search, {});
  const free = solveOnce(root, search, { heights: "free" });
  if (free.height <= tall + ROUNDING) return free;
  const slot = minimize.findIndex((t) => t.kind === "overflow");
  const charged = solveOnce(root, search, { heights: slot });
  if (charged.height >= tall)
    return {
      ...charged,
      cost: charged.cost.map((c, i) => (i === slot ? c - tall : c)),
    };
  return solveOnce(root, search, {});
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
export type Given = {
  room: number;
  tall?: number;
  fit?: boolean;
  minimize: Cost;
  /** A scale near the one it finds, if that is known. */
  from?: number;
  /** The scale it has, where it finds none. */
  scale?: number;
  /** The scales charged for in it, each as a multiple of the one it finds. Only
   *  that one, if omitted. */
  scales?: readonly number[];
  /** How deep the root is. */
  depth?: number;
  /** Whether it is the whole layout. */
  root?: boolean;
};

/** How one search goes. */
type Way = {
  /** The terms, if not the ones asked for. */
  minimize?: Cost;
  /** What breaks a tie: nothing, how many alternatives past the first are
   *  taken, and then how full the first rows are. */
  ties?: "none" | "order" | "all";
  /** What the height of the whole does: it is past its limit, or nothing, or it
   *  is added to the charge of this index. After the last term, it breaks their
   *  ties. */
  heights?: "limited" | "free" | number;
  /** Stop where the first charge has to be more than this. */
  most?: number;
};

/** {@link solve} in one go. Undefined only with a `most`. */
function solveOnce(
  root: Part,
  search: Search,
  way: Way & { most: number | undefined }
): Found | undefined;
function solveOnce(root: Part, search: Search, way: Way): Found;
function solveOnce(root: Part, search: Search, way: Way): Found | undefined {
  const { given } = search;
  const { room, fit: fits = false, depth = 1, root: whole = true } = given;
  const {
    minimize: cost = given.minimize,
    ties = "all",
    heights = "limited",
    most,
  } = way;
  // At one scale, nothing is left to find.
  const fit = fits && heights === "limited";
  const tall = heights === "limited" ? given.tall : undefined;
  const knows = readCost(cost);
  // A length with a scale in it is refused by a term that cannot take it.
  const terms = cost.map((t) => ({
    ...t,
    row: t.row && ((r: CostRow) => checkedCharge(t.row!(r)) as number),
    box: t.box && ((b: CostBox) => checkedCharge(t.box!(b)) as number),
  }));

  // A part used in two places is worked out once for each start.
  const seen = new Set<Part>();
  const shared = new Set<Part>();
  const look = [root];
  for (let p = look.pop(); p !== undefined; p = look.pop())
    for (const q of subparts(p)) {
      if (seen.has(q)) shared.add(q);
      else {
        seen.add(q);
        look.push(q);
      }
    }

  // Layouts are compared only by what something later reads.
  /** What must be no larger for one layout to beat another. */
  const lessOf = (m: Layout, { reads }: Place): readonly Len[] => {
    if (m.sizes !== undefined) return m.sizes;
    const sizes: Len[] = [];
    if (knows.lessRight && reads.right !== undefined)
      sizes.push(pastOf(m.right, reads.right));
    if (knows.lessHeight && reads.height !== "none") addRows(m, reads, sizes);
    if (knows.lessEnd) sizes.push(pastOf(m.end, reads.end));
    return (m.sizes = sizes);
  };
  /** What must be equal. */
  const equalsOf = (m: Layout, { reads }: Place): Len[] => {
    const equal: Len[] = [];
    if (!knows.lessRight && reads.right !== undefined) equal.push(m.right);
    if (!knows.lessHeight && reads.height !== "none") addRows(m, reads, equal);
    if (!knows.lessEnd) equal.push(m.end);
    if (knows.sums) equal.push(m.gaps, m.least);
    return equal;
  };
  /** The heights of the rows of a layout. What is between the first and the last
   *  may be in a charge. */
  const addRows = (m: Layout, { height }: Reads, to: Len[]): void => {
    to.push(m.first[0], m.first[1]);
    if (!m.one && height !== "charged") to.push(m.between);
    if (!m.one) to.push(m.last[0], m.last[1]);
  };
  const pastOf = (f: Len, room: number): Len =>
    room === ALL || !isNumber(f) ? f : Math.max(f, room);
  const alike = (p: Layout, q: Layout, at: Place): boolean => {
    if (p.prev !== q.prev || (at.reads.height !== "none" && p.one !== q.one))
      return false;
    const b = equalsOf(q, at);
    return equalsOf(p, at).every((f, i) => same(f, b[i]));
  };

  let budget = 0;
  /** The least first charge the budget turned away. */
  let refused = Infinity;
  let places = new Map<string, Place>();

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
    } as unknown as CostRow;
    return {
      cost: terms.map((t) => t.row?.(event) ?? 0),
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
    return terms.map((t) => t.box?.(event) ?? 0);
  };
  /** What is charged for what is seen in a part that is laid out. What of it is
   *  in no room of its own depends on where the part starts. */
  const chargeLaidOut = (
    { seen = [], id }: Extract<Part, { t: "leaf" }>,
    { end, room, at: { depth } }: Start
  ): readonly Len[] => {
    if (seen.length === 0) return FREE;
    const charged = () => chargeSeen(terms, seen, { end, room, depth });
    if (seen.some((s) => "rows" in s && s.room === undefined)) return charged();
    const key = `${id},${depth}`;
    let known = laidOut.get(key);
    if (known === undefined) laidOut.set(key, (known = charged()));
    return known;
  };
  const laidOut = new Map<string, readonly Len[]>();
  /** What breaks a tie, after the terms: see `finishedCharge`. */
  const tieCost = (order = 0, rest = 0): readonly Len[] =>
    (order && ties !== "none") || (rest && ties === "all")
      ? [...cost.map(() => 0), order, rest]
      : FREE;

  // ---- which layouts are worth having
  /** `m` on the scales where its first charge, and what its open row adds at
   *  least, are within the budget. */
  const within = (m: Layout, room: Len, out: Layout[]): void => {
    if (budget === Infinity) {
      if (m.cost[0] !== Infinity) out.push(m);
      return;
    }
    const charged = m.cost[0] ?? 0;
    if (isNumber(charged) && isNumber(m.end) && isNumber(m.least)) {
      // No scale is in it, so it is all within the budget or none of it is.
      const open = m.ended ? 0 : openRowCosts(m, room);
      const least = plus(plus(charged, open), pastHeight(m));
      if (isNumber(least)) {
        if (least <= budget) out.push(m);
        else refused = Math.min(refused, least);
        return;
      }
    }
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
  /** What the first term will charge for how high `m` is by itself, where that
   *  is known in pixels. */
  const pastHeight = (m: Layout): number => {
    if (tall === undefined || !knows.pastFirst) return 0;
    const { up, down } = sizeOf(m, 0);
    const height = plus(up, down);
    return isNumber(height) ? Math.max(0, height - tall) : 0;
  };
  /** The least the first term will charge for the row `m` leaves open. */
  const openRowCosts = (m: Layout, room: Len): Len =>
    checkedCharge(
      (knows.bound ?? noCharge)({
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
  const beats = (p: Layout, q: Layout, at: Place): Range | undefined => {
    let r: Range | undefined = [Math.max(p.lo, q.lo), Math.min(p.hi, q.hi)];
    if (r[1] < r[0]) return undefined;
    const [ps, qs] = [lessOf(p, at), lessOf(q, at)];
    for (let i = 0; i < ps.length; i++) {
      r = whereBelow(ps[i], qs[i], r);
      if (r === undefined) return undefined;
    }
    for (let i = 0; i < Math.max(p.cost.length, q.cost.length); i++) {
      const [f, g] = [p.cost[i] ?? 0, q.cost[i] ?? 0];
      if (!same(f, g)) return whereBelow(f, g, r);
    }
    return r;
  };
  /** What is left of `q` where nothing in `by` beats it. */
  const leftOf = (by: readonly Layout[], q: Layout, at: Place): Layout[] => {
    let left = [q];
    for (const p of by) {
      left = left.flatMap((m) => {
        const r = beats(p, m, at);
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
  const prune = (all: readonly Layout[], at: Place, room: Len): Layout[] => {
    const kept: Layout[] = [];
    for (const m of all) within(m, room, kept);
    if (kept.length < 2) return kept;
    const groups: Layout[][] = [];
    for (const m of kept) {
      const group = groups.find((g) => alike(g[0], m, at));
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
          !lessOf(m, at).every(isNumber) ||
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
            sizes: lessOf(m, at).map((f) => lenAt(f, s)),
          };
        })
        .sort(
          (a, b) =>
            compareScores(a.cost, b.cost) || compareScores(a.sizes, b.sizes)
        );
      let best: Layout[] = [];
      for (const { m } of inOrder) {
        const left = leftOf(best, m, at);
        if (left.length === 0) continue;
        // In this order a later layout beats an earlier one only where
        // something varies with the scale.
        if (varies) best = best.flatMap((b) => leftOf(left, b, at));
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
    ends: boolean,
    reads: Reads
  ): Place => {
    const { right, end, height } = reads;
    const key = `${nameOf(left)},${nameOf(room)},${depth},${ends},${right},${end},${height}`;
    let p = places.get(key);
    if (p === undefined)
      places.set(
        key,
        (p = { left, room, depth, ends, reads, memo: new Map() })
      );
    return p;
  };
  /** The place of a part of `at` that another follows. */
  const followedAt = (at: Place, byRow: boolean): Place => {
    if (!at.ends && at.reads.end === ALL && !byRow) return at;
    const known = (at.followed ??= new Map<boolean, Place>());
    let p = known.get(byRow);
    if (p === undefined) {
      const { left, room, depth, reads } = at;
      const end = byRow && knows.onlyPast && isNumber(room) ? room : ALL;
      p = placeAt(left, room, depth, false, { ...reads, end });
      known.set(byRow, p);
    }
    return p;
  };
  const startOf = (
    end: Len,
    room: Len,
    depth: number,
    reads: Reads
  ): Start => ({
    end,
    gaps: 0,
    least: 0,
    prev: undefined,
    room,
    at: placeAt(end, room, depth, true, reads),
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
  const join = (a: Layout, b: Layout, { reads }: Place): Unranged => {
    const m = {
      end: b.end,
      gaps: b.gaps,
      least: b.least,
      prev: b.prev,
      ended: b.ended,
      one: a.one && b.one,
      right: reads.right === undefined ? b.right : max(a.right, b.right),
      first: a.first,
      last: b.last,
      between: b.between,
      cost: addCosts(a.cost, b.cost),
      trace: [a.trace, b.trace] as const,
    };
    if (reads.height === "none" && heights === "limited") return m;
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
      const ended = plus(above, below);
      m.between = plus(plus(a.between, b.between), ended);
      if (reads.height === "charged")
        m.cost = addCosts(m.cost, heightCost(ended));
    }
    return m;
  };

  const free = typeof heights === "number" ? Array(heights).fill(0) : [];
  const heightCost = (h: Len): Len[] => [...free, h];

  /** At most how high a row is, when the height is in the first charge. */
  const tallest = heights === 0 ? tallestIn(root) : 0;
  /**
   * The layouts of `all` that are worth going on from with `next`, where the
   * first charge is for what is past the room. With a new row, `next` starts at
   * the left edge. That is the least it can charge for from anywhere, since each
   * layout of it is as good there, with a shorter first row. And a new row makes
   * the whole higher by one row at most (`tallest`). So a row is not made
   * longer once it is further past its room than that. The rest of the text says
   * nothing about it, so the starts of a part are as many as fit in a row.
   */
  const worthStarting = (all: Layout[], next: Part, r: Start): Layout[] => {
    if (all.length < 2 || !knows.pastFirst) return all;
    const { height } = r.at.reads;
    if (height === "rows" || (height === "charged" && heights !== 0))
      return all;
    const { left } = r.at;
    const first = leastStart(next);
    const pastWith = (m: Layout, end: Len): Len =>
      openRowCosts({ ...m, end: plus(end, first) }, r.room);
    let least = Infinity;
    for (const m of all) {
      const charged = m.cost[0] ?? 0;
      if (!m.one && m.end === left && isNumber(charged))
        least = Math.min(least, charged);
    }
    if (least === Infinity) return all;
    return all.filter((m) => {
      const more = minus(pastWith(m, m.end), pastWith(m, left));
      const charged = plus(m.cost[0] ?? 0, more);
      return !isNumber(charged) || charged <= least + tallest + ROUNDING;
    });
  };
  /** What is known of `p` from `r` on. A start is worked out once. */
  const remembered = (p: Part, r: Start): Remembered => {
    let ends = r.at.memo.get(p.id);
    if (ends === undefined) r.at.memo.set(p.id, (ends = new Map()));
    const key = isNumber(r.end) ? r.end : nameOf(r.end);
    let known = ends.get(key);
    if (known === undefined) ends.set(key, (known = []));
    const { prev, gaps, least } = r;
    for (const q of known)
      if (q.prev === prev && q.gaps === gaps && same(q.least, least)) return q;
    if (++search.steps > MAX_STEPS)
      throw new CannotSettle("too many layouts to compare");
    const made: Remembered = { prev, gaps, least };
    known.push(made);
    return made;
  };
  /** The layouts of `p` worth having from `r` on. They are remembered where two
   *  ways can come to the same start: after another part, and for a part used
   *  in two places. */
  const layoutsOf = (p: Part, r: Start, meets: boolean): Layout[] => {
    if (meets || shared.has(p)) {
      const known = remembered(p, r);
      return (known.found ??= inTurn(p, r));
    }
    return inTurn(p, r);
  };
  /**
   * {@link layoutsOf} what is one part after another. Text is as deep as it is
   * long, so its parts are not worked out one inside the other: first every
   * start each of them has, from the first part to the last, and then the
   * layouts from each start on, from the last to the first.
   */
  const inTurn = (p: Part, r: Start): Layout[] => {
    type Turn = { r: Start; first: Layout[]; rest: Remembered[] };
    const turns: { into: Remembered[]; turns: Turn[] }[] = [];
    const whole: Remembered = { gaps: 0, least: 0, prev: undefined };
    let starts = [r];
    let into = [whole];
    let q = p;
    for (; q.t === "beside"; q = q.b) {
      const { a, b } = q;
      const now = { into, turns: [] as Turn[] };
      const [next, nextInto]: [Start[], Remembered[]] = [[], []];
      const opened = new Set<Remembered>();
      for (const r of starts) {
        const at = followedAt(r.at, startsRow(b));
        const first = worthStarting(layoutsOf(a, { ...r, at }, false), b, r);
        const rest = first.map(({ end, gaps, least, prev }) => {
          const start = { end, gaps, least, prev, room: r.room, at: r.at };
          const known = remembered(b, start);
          if (known.found === undefined && !opened.has(known)) {
            opened.add(known);
            next.push(start);
            nextInto.push(known);
          }
          return known;
        });
        now.turns.push({ r, first, rest });
      }
      turns.push(now);
      starts = next;
      into = nextInto;
    }
    const keep = (known: Remembered, r: Start, all: Layout[]) => {
      known.found = prune(all, r.at, r.room);
      search.frontier = Math.max(search.frontier, known.found.length);
    };
    starts.forEach((r, i) => keep(into[i], r, madeOf(q, r)));
    for (const { into, turns: these } of turns.reverse())
      these.forEach(({ r, first, rest }, i) => {
        const all: Layout[] = [];
        first.forEach((a, k) => {
          for (const b of rest[k].found!) {
            const lo = Math.max(a.lo, b.lo);
            const hi = Math.min(a.hi, b.hi);
            // A range can be one scale: the two just fit there.
            if (hi >= lo) onRange(lo, hi, () => join(a, b, r.at), all);
          }
        });
        keep(into[i], r, all);
      });
    return whole.found!;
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
  /** What is read of the layouts in the box `p`. */
  const readsIn = (
    p: Extract<Part, { t: "box" }>,
    { at, end, room }: Start,
    fromZero: boolean
  ): Reads => {
    // Its right edge is where its row then is.
    let right: number | undefined = ALL;
    if (!knows.width && !p.fit) {
      if (p.w !== undefined) right = undefined;
      else if (
        knows.onlyPast &&
        at.reads.right !== ALL &&
        (at.ends || at.reads.end !== ALL) &&
        isNumber(room) &&
        isNumber(end)
      )
        right =
          Math.min(room, at.reads.right ?? Infinity) - (fromZero ? end : 0);
    }
    const height =
      knows.height || p.fit || p.h !== undefined || at.reads.height !== "none"
        ? "rows"
        : "none";
    return { right, end: ALL, height };
  };
  const boxed = (p: Extract<Part, { t: "box" }>, r: Start): Layout[] => {
    const { w, h } = p;
    if (w !== undefined && h !== undefined) {
      if (!isNumber(w) || !isNumber(h)) {
        if (p.fit)
          throw new CannotSettle(
            "a scale inside a box whose size depends on a scale"
          );
      } else if (p.fit || heights !== "limited" || !fit) {
        // Nothing around it sees more of it than its cost, so it is a solve like
        // the whole. The least cost is also the least by the first terms alone.
        const { depth } = r.at;
        const key = `${p.a.id},${depth}`;
        let found = search.boxes.get(key);
        if (found === undefined) {
          found = solve(p.a, {
            room: Math.min(w, p.room ?? Infinity),
            tall: h,
            fit: p.fit,
            scale: p.scale,
            minimize: given.minimize,
            depth: depth + 1,
            root: false,
          });
          search.boxes.set(key, found);
          search.steps += found.steps;
          search.frontier = Math.max(search.frontier, found.frontier);
        }
        const { picks, cost: all } = found;
        const n = given.minimize.length;
        const charged =
          ties === "none"
            ? all.slice(0, cost.length)
            : ties === "order"
              ? all.slice(0, n + 1)
              : all;
        const half = h / 2;
        const taken = leaf(w, h, { picks: [...picks] });
        return onRange(0, Infinity, () =>
          thing(r, w, half, half, charged, taken)
        );
      }
    }
    const fromZero =
      p.fit === true || p.w !== undefined || p.room !== undefined;
    const most = p.room ?? Infinity;
    const offered = p.w ?? (p.fit ? minus(r.room, r.end) : r.room);
    if (p.fit && !isNumber(offered))
      throw new CannotSettle(
        "a scale inside a box whose size depends on a scale"
      );
    const start = fromZero
      ? startOf(
          0,
          isNumber(offered) ? Math.min(offered, most) : offered,
          r.at.depth + 1,
          readsIn(p, r, true)
        )
      : startOf(r.end, r.room, r.at.depth + 1, readsIn(p, r, false));
    const insides = layoutsOf(p.a, start, true).flatMap((m) =>
      onRange(m.lo, m.hi, () => sizeOf(m, fromZero ? 0 : r.end))
    );
    const out: Layout[] = [];
    for (const q of insides) {
      const done = (): Unranged => {
        const { up, down, width, cost } = finished(q, {
          fit: p.fit,
          scale: p.scale,
          most: offered,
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
      scale?: number;
      scales?: readonly number[];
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
    const found = scale ?? b.scale;
    const [own, ...others] =
      found === undefined
        ? []
        : (b.scales ?? [1]).map((by) => times(by, found));
    if (b.counted)
      cost = addCosts(
        cost,
        chargeBox({
          width,
          height: plus(up, down),
          room: b.room,
          tall: b.tall,
          scale: own,
          root: b.root,
        })
      );
    for (const s of others)
      cost = addCosts(cost, chargeBox({ ...NO_BOX, scale: s }));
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
            addCosts(chargeLaidOut(p, r), tieCost(p.order)),
            p,
            p.loose
          );
        });
      case "br":
        return onRange(0, Infinity, () => {
          const row = chargeRow(r, false);
          const { gap = 0 } = p;
          const cost = addCosts(row.cost, tieCost(0, p.rest));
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
            between: gap,
            cost:
              gap && r.at.reads.height === "charged"
                ? addCosts(cost, heightCost(gap))
                : cost,
            trace: p,
          };
        });
      case "beside":
        return inTurn(p, r);
      case "choose":
        return p.parts.flatMap((q) => layoutsOf(q, r, false));
      case "edge":
        return layoutsOf(
          p.a,
          {
            ...r,
            at: placeAt(r.end, r.room, r.at.depth, r.at.ends, r.at.reads),
          },
          false
        );
      case "box":
        return boxed(p, r);
    }
  };

  // Raise the budget until some layout is within it. What it turned away then
  // costs more than that layout.
  // The least height is far from 0, and its charge needs no such search.
  budget = knows.budgeted && heights !== 0 ? (most ?? 0) : Infinity;
  const reads: Reads = {
    right: knows.width || fit ? ALL : undefined,
    end: ALL,
    height:
      typeof heights === "number"
        ? "charged"
        : knows.height || tall !== undefined || fit
          ? "rows"
          : "none",
  };
  for (;;) {
    places = new Map();
    refused = Infinity;
    const start = startOf(0, room, depth, reads);
    let best:
      | { cost: number[]; m: Layout; height: number; scale?: number }
      | undefined;
    for (const m of layoutsOf(root, start, true)) {
      for (const q of onRange(m.lo, m.hi, () => sizeOf(m, 0)))
        for (const f of onRange(q.lo, q.hi, () =>
          finished(q, {
            fit,
            scale: given.scale,
            scales: given.scales,
            most: room,
            room,
            tall,
            counted: true,
            root: whole,
          })
        )) {
          const total = f.cost.map((c) => lenAt(c, f.lo));
          const last = lenAt(plus(f.up, f.down), f.lo);
          if (typeof heights === "number")
            total[heights] =
              (total[heights] ?? 0) + last - lenAt(m.between, f.lo);
          if ((total[0] ?? 0) > budget + 1e-9) {
            refused = Math.min(refused, total[0]);
            continue;
          }
          if (best === undefined || compareCharges(total, best.cost) < 0)
            best = {
              cost: total,
              m,
              height: last,
              scale: f.scale === undefined ? undefined : lenAt(f.scale, f.lo),
            };
        }
    }
    if (best === undefined && most !== undefined) return undefined;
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
      height: best.height,
      scale: best.scale,
    };
  }
}

/** How wide `p` is at least before it can start a new row. */
const leastStart = (p: Part): number =>
  p.t === "leaf"
    ? isNumber(p.w)
      ? p.w
      : 0
    : p.t === "beside" || p.t === "edge"
      ? leastStart(p.a)
      : p.t === "choose"
        ? Math.min(...p.parts.map(leastStart))
        : 0;

/** At most how much higher a new row in `p` makes the whole: the gap before it,
 *  and the most above the line of a row and the most below it. A box is as high as what is in it, which is not
 *  known yet, unless it has a height. */
function tallestIn(p: Part): number {
  let [above, below, gap] = [0, 0, 0];
  for (const q of everyPart(p)) {
    if (q.t === "br") gap = Math.max(gap, q.gap ?? 0);
    if (q.t !== "leaf" && q.t !== "box") continue;
    if (q.h === undefined) return Infinity;
    const up = (q.t === "leaf" ? q.above : undefined) ?? times(0.5, q.h);
    const down = minus(q.h, up);
    if (!isNumber(up) || !isNumber(down)) return Infinity;
    above = Math.max(above, up);
    below = Math.max(below, down);
  }
  return gap + above + below;
}

/** Whether `p` starts with a new row. */
const startsRow = (p: Part): boolean =>
  p.t === "br" || (p.t === "beside" && startsRow(p.a));

const noCharge = () => 0;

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
