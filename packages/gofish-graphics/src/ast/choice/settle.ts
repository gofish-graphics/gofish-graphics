// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Rendering — /internals/core/rendering
// </gofish-wiki>

/**
 * Settle `bestFit` choices and wraps with the choice solver (`solver.ts`),
 * instead of laying out every straightline spec.
 *
 * The spec is laid out a few times, until each alternative of each decision was
 * built once: a wrap once with every gap and once with every new row. The
 * laid-out trees say how large each part is, and what each axis claims at any
 * scale, so they describe every layout the choices can give. The solver picks
 * the best of those, and the pick is laid out as any other spec is.
 *
 * Two shapes of layout are described. In a flow ({@link describeFlow}), what is
 * chosen is spreads, texts and what is in them, each as large as it was. In a
 * chart ({@link describeChart}), the choices are its axis labels' rows and its
 * marks' label placements, which take room from the scale of the data.
 *
 * A description can leave something out, e.g., labels that push the bars
 * apart. So the pick is only taken when its finished layout costs what the
 * solver said ({@link agrees}). Where it does not, or where a part cannot be
 * described, the straightline specs are laid out one by one (`search`).
 */
import { GoFishNode } from "../_node";
import type { GoFishAST } from "../_ast";
import { frWeight, leastOf } from "../length";
import { largestSize } from "../shapes/text";
import * as Pwl from "../solver/pwl";
import { compareCharges, NoNumber, type Charge, type Cost } from "./cost";
import {
  bothScales,
  costOf,
  finishedCharge,
  fitsOf,
  givenTo,
  insetAxis,
  scaleOf,
  sizeOf,
  solveRoot,
  type ChosenLabel,
  type Finished,
} from "./finishedCost";
import {
  MAX_TRIES,
  warnTooMany,
  type Decision,
  type Laid,
  type Straightline,
} from "./firstFit";
import { line, plus, type Len } from "./line";
import {
  alternatives,
  box,
  column,
  GaveUp,
  leaf,
  row,
  solve,
  taking,
  wrapped,
  type Part,
} from "./solver";

/** A list this short is laid out whole. */
const SHORT = 3;

/** How many layouts are built to see each alternative once, at most. */
const MOST_BUILDS = 12;

/** Something in the layout has no description. */
class CannotDescribe extends Error {}
const cannot = (why: string): never => {
  throw new CannotDescribe(why);
};

type LaidOut = Laid<Finished>;
type Run<R> = (line: Straightline) => Promise<R | undefined>;
type Settled<R> = { laid: Laid<R>; settled: ReadonlySet<string> };
type Settle<R> = (
  laid: Laid<R>,
  run: Run<R>
) => Promise<Settled<R> | undefined>;

/** Settles what the solver can of the decisions of a layout
 *  (`Reading.settle`), for one render. */
export function settling<R extends Finished>(): Settle<R> {
  /** The solves that were not settled, with what the other decisions took. */
  const listed = new Set<string>();
  return (laid, run) => settle(laid, run, listed);
}

async function settle<R extends Finished>(
  laid: Laid<R>,
  run: Run<R>,
  listed: Set<string>
): Promise<Settled<R> | undefined> {
  // An outer solve sees what an inner one settled on, so the inner is first.
  const solves = new Set(laid.line.decisions.map((d) => d.solve));
  const settled = new Set<string>();
  let at = laid;
  for (const name of [...solves].reverse()) {
    const found = await settleOne(at, name, run, listed);
    if (found === undefined) continue;
    at = found.laid;
    for (const id of found.settled) settled.add(id);
  }
  return settled.size === 0 ? undefined : { laid: at, settled };
}

async function settleOne<R extends Finished>(
  laid: Laid<R>,
  name: string,
  run: Run<R>,
  listed: Set<string>
): Promise<Settled<R> | undefined> {
  const mine = (at: LaidOut): Decision[] => {
    const seen = decisionsIn(at.result.child);
    return at.line.decisions.filter(
      (d) =>
        d.solve === name && d.kind === "bestFit" && (d.wrap || seen.has(d.id))
    );
  };
  const count = mine(laid).reduce((n, d) => n * d.count, 1);
  if (count <= SHORT) return undefined;
  const ids = new Set(mine(laid).map((d) => d.id));
  const given = laid.line.decisions.filter((d) => !ids.has(d.id));
  const key = [name, ...given.map((d) => `${d.id}=${d.taken}`)].join(" ");
  if (listed.has(key)) return undefined;
  listed.add(key);

  const builds = await coverAll(laid, mine, run);
  if (builds === undefined) return undefined;
  const roots = builds.map((b) => solveRoot(b.result.child, name));
  if (roots.some((r) => r === undefined)) return undefined;
  const cost = costOf(roots[0]!, name);

  let described: Described;
  let picks: ReadonlyMap<string, number>;
  try {
    described = describe(builds, roots as GoFishNode[], cost);
    picks = solve(described.part, { ...described.given, cost }).picks;
  } catch (e) {
    if (e instanceof CannotDescribe || e instanceof GaveUp) return undefined;
    // A term of the user's own does not take a length with a scale in it.
    if (e instanceof NoNumber) return undefined;
    throw e;
  }

  const settled = new Set(builds.flatMap((b) => mine(b).map((d) => d.id)));
  const best =
    builds.find((b) => mine(b).every((d) => picks.get(d.id) === d.taken)) ??
    (await layOut(laid, picks, run));
  if (best === undefined) return undefined;
  const charge = (b: LaidOut) => finishedCharge(b.result, b.line, name);
  const describedAs = (taken: ReadonlyMap<string, number>) =>
    described.ofType
      ? describe(builds, roots as GoFishNode[], cost, taken)
      : described;
  if (agrees(best, builds, describedAs, cost, charge))
    return { laid: best, settled };
  if (count <= MAX_TRIES) return undefined;
  // Too many to list, so the best of what is laid out is kept.
  warnTooMany(mine(laid));
  const kept = builds.reduce(
    (a, b) => (compareCharges(charge(b), charge(a)) < 0 ? b : a),
    best
  );
  return { laid: kept, settled };
}

/** The decisions a node of the tree says it was chosen by, and those of its
 *  labels' placements. */
function decisionsIn(root: GoFishNode): Set<string> {
  const ids = new Set<string>();
  const visit = (n: GoFishNode) => {
    for (const d of n.chosenBy ?? []) ids.add(d.id);
    for (const c of n.children) if (c instanceof GoFishNode) visit(c);
  };
  visit(root);
  for (const l of root.tryGetRenderSession()?.chosenLabels ?? [])
    for (const d of l.chosenBy) ids.add(d.id);
  return ids;
}

/** `laid` with `picks` for the decisions they name. */
async function layOut<R>(
  laid: Laid<R>,
  picks: ReadonlyMap<string, number>,
  run: Run<R>
): Promise<Laid<R> | undefined> {
  const line = laid.line.with([
    ...laid.line.decisions.map((d): [string, number] => [d.id, d.taken]),
    ...picks,
  ]);
  const result = await run(line);
  return result && { result, line };
}

/** Layouts that between them take each alternative of each decision `mine`
 *  lists, also of the ones met only in an alternative. */
async function coverAll<R extends Finished>(
  laid: Laid<R>,
  mine: (at: Laid<R>) => Decision[],
  run: Run<R>
): Promise<Laid<R>[] | undefined> {
  const builds = [laid];
  const known = new Map<string, Decision>();
  const seen = new Set<string>();
  const of = (id: string, i: number) => `${id}:${i}`;
  const meet = (at: Laid<R>) => {
    for (const d of mine(at)) {
      known.set(d.id, d);
      seen.add(of(d.id, d.taken));
    }
  };
  meet(laid);
  /** Whether alternative `i` of `d` is not built yet, or something in it. */
  const wants = (d: Decision, i: number): boolean =>
    !seen.has(of(d.id, i)) ||
    [...known.values()].some(
      (e) =>
        e.id.startsWith(`${of(d.id, i)}/`) &&
        Array.from({ length: e.count }).some((_, j) => wants(e, j))
    );
  for (;;) {
    const next = new Map<string, number>();
    let more = false;
    for (const d of known.values()) {
      const i = Array.from({ length: d.count }).findIndex((_, i) =>
        wants(d, i)
      );
      if (i >= 0) more = true;
      next.set(d.id, i >= 0 ? i : d.taken);
    }
    if (!more) return builds;
    if (builds.length === MOST_BUILDS) return undefined;
    const built = await layOut(laid, next, run);
    if (built === undefined) return undefined;
    const before = seen.size;
    builds.push(built);
    meet(built);
    if (seen.size === before) return undefined;
  }
}

/** What the solver is asked. */
type Described = {
  part: Part;
  given: { room: number; tall?: number; fit: boolean; depth: number };
  /** Whether it has type as large as fits, whose measurements are those of
   *  its best rows, or of the rows `taken`. */
  ofType?: boolean;
};

function describe(
  builds: readonly LaidOut[],
  roots: readonly GoFishNode[],
  cost: Cost,
  taken: ReadonlyMap<string, number> = new Map()
): Described {
  const labels = roots.map((r) => axisLabelsIn(r));
  const chosen = builds.map(
    (b) => b.result.child.tryGetRenderSession()?.chosenLabels ?? []
  );
  return labels[0].length > 0 || chosen[0].length > 0
    ? describeChart(builds, roots, labels, chosen, cost)
    : describeFlow(builds, roots, cost, taken);
}

/**
 * Whether the pick costs what the solver said, and no more than anything laid
 * out before it. A description leaves out what every layout has, e.g., the rows
 * of bars that no choice changes, so what is compared is the difference
 * between two layouts. One that runs past its room is not compared: how far it
 * does depends on what it pushes aside.
 */
function agrees(
  best: LaidOut,
  builds: readonly LaidOut[],
  describedAs: (taken: ReadonlyMap<string, number>) => Described,
  cost: Cost,
  charge: (b: LaidOut) => Charge
): boolean {
  const off = (b: LaidOut) => {
    const taken = new Map(b.line.decisions.map((d) => [d.id, d.taken]));
    const { part, given } = describedAs(taken);
    const said = solve(taking(part, taken), { ...given, cost }).cost;
    const is = charge(b);
    return is.map((c, i) => ({ is: c, by: c - (said[i] ?? 0) }));
  };
  const past = cost.findIndex((t) => t.kind === "overflow");
  const near = (by: number, size: number) =>
    Math.abs(by) <= 0.01 * (1 + Math.abs(size));
  const mine = off(best);
  if (past >= 0 && !near(mine[past].by, mine[past].is)) return false;
  return builds.every((b) => {
    if (b === best) return true;
    if (compareCharges(charge(b), charge(best)) < 0) return false;
    const other = off(b);
    if (past >= 0 && Math.max(other[past].is, mine[past].is) > 0.01)
      return true;
    return mine.every(({ is, by }, i) => near(by - other[i].by, is));
  });
}

const lineOf = (v: Pwl.Affine, unit: number): Len =>
  line(v.slope / unit, v.intercept);

// ---- a flow

/** The choices of a layout whose parts keep their sizes: rows of words, blocks
 *  in columns, texts in boxes, and cells of `fr` by `fr`. */
function describeFlow(
  builds: readonly LaidOut[],
  roots: readonly GoFishNode[],
  cost: Cost,
  taken: ReadonlyMap<string, number>
): Described {
  const root = builds[0].result.child;
  const top = roots[0];
  const content = top.dressedBox();

  /** The node each alternative was built as. */
  const built = new Map<string, GoFishNode>();
  for (const r of roots) {
    const here = new Map<string, GoFishNode>();
    const visit = (n: GoFishNode) => {
      for (const d of n.chosenBy ?? []) {
        const key = `${d.id}:${d.taken}`;
        if (here.has(key)) cannot("a choice drawn in several places");
        here.set(key, n);
      }
      for (const c of n.children) if (c instanceof GoFishNode) visit(c);
    };
    visit(r);
    for (const [key, n] of here) if (!built.has(key)) built.set(key, n);
  }

  /** Whether a part has a size in the scale of the box being described. */
  let scaled = false;
  let ofType = false;
  /** Whether something inside a node is chosen. */
  const decided = new Set<GoFishAST>();
  const decides = (n: GoFishAST): boolean => {
    if (!(n instanceof GoFishNode)) return false;
    const below = n.children.map(decides).includes(true);
    if (below) decided.add(n);
    return (
      below ||
      (n.arrangement?.places ?? []).length > 0 ||
      (n.chosenBy ?? []).some((d) => d.kind === "bestFit")
    );
  };
  roots.forEach(decides);

  const describeOne = (n: GoFishAST, depth = 0): Part => {
    if (!(n instanceof GoFishNode)) return leaf(sizeOf(n, 0), sizeOf(n, 1));
    const d = n.chosenBy?.[depth];
    if (d === undefined) return describeNode(n);
    if (d.kind !== "bestFit") return describeOne(n, depth + 1);
    return alternatives(
      d.id,
      Array.from({ length: d.count }, (_, i) => {
        const other = built.get(`${d.id}:${i}`);
        return other === undefined ? undefined : describeOne(other, depth + 1);
      })
    );
  };

  /** A part of a spread that wraps. One of `fr` is in the scale of the box
   *  around it. */
  const describeBlock = (n: GoFishAST): Part => {
    if (!(n instanceof GoFishNode)) return describeOne(n);
    const [w, h] = ([0, 1] as const).map((axis) => {
      const length = n.lengthOn(axis);
      const k = length === undefined ? undefined : frWeight(length);
      return k === undefined ? undefined : line(k, leastOf(length) ?? 0);
    });
    if (w === undefined && h === undefined) return describeOne(n);
    if (decided.has(n)) cannot("a choice in a part of fr");
    scaled = true;
    return leaf(w ?? sizeOf(n, 0), h ?? sizeOf(n, 1));
  };

  const describeNode = (n: GoFishNode): Part => {
    if (n.dressedBox() !== n) {
      if (decided.has(n)) cannot("a choice inside a chart");
      return leaf(sizeOf(n, 0), sizeOf(n, 1));
    }
    if (n !== top && n.costBox?.cost !== undefined)
      return box(leaf(sizeOf(n, 0), sizeOf(n, 1)), { counted: true });
    const { wrapRequest: request, arrangement } = n;
    if (request !== undefined) return inRows(n, blocksOf(n));
    if (arrangement !== undefined) {
      const inner = arrangement.content;
      const across = arrangement.dir === "row";
      const parts = (inner ?? n).children.map((c) => describeOne(c));
      const between = (inner?.arrangement ?? arrangement).gap;
      if (between === undefined || between.at !== undefined)
        return decided.has(n) || !across
          ? cannot("a gap that is not between facing edges")
          : leaf(sizeOf(n, 0), sizeOf(n, 1));
      return box(
        across
          ? spaced(parts, { w: between.size, loose: between.loose })
          : under(parts, between.size),
        { centered: true, ...sizesOf(n) }
      );
    }
    const [only] = n.children;
    if (n.children.length === 1 && only instanceof GoFishNode) {
      const sizes = sizesOf(n);
      if (sizes === undefined) {
        if (only.textScale !== undefined) scaled = true;
        return describeOne(only);
      }
      // A box with sizes finds the scale of what is in it.
      const outside = scaled;
      scaled = only.textScale !== undefined;
      const inner = describeOne(only);
      const fit = scaled && (sizes.w !== undefined || sizes.h !== undefined);
      scaled = outside || (scaled && !fit);
      const o = fit ? 2 * only.outlineReach() : 0;
      if (o === 0) return sized(inner, { ...sizes, centered: true, fit });
      // The outlines at its edges take room, as at the root's.
      const { w, h, counted } = sizes;
      const less = (px?: number) => (px === undefined ? undefined : px - o);
      return box(
        sized(inner, {
          w: less(w),
          h: less(h),
          counted,
          centered: true,
          fit,
        }),
        { w, h, centered: true }
      );
    }
    if (decided.has(n)) cannot("a choice in a layer of several");
    return leaf(sizeOf(n, 0), sizeOf(n, 1));
  };

  /** The sizes a box in the layout is given, if the cost sees it. The root's
   *  are the solve's. */
  const sizesOf = (n: GoFishNode) => {
    if (n === top || n === content) return undefined;
    const [w, h] = [givenTo(root, n, 0), givenTo(root, n, 1)];
    const counted = n.costBox !== undefined || scaleOf(root, n) !== undefined;
    return w === undefined && h === undefined && !counted
      ? undefined
      : { w, h, counted };
  };

  /** The parts of a wrap, and the gap between two of them. */
  const blocksOf = (n: GoFishNode): Blocks => {
    const { blocks } = n.wrapRequest!;
    if ("words" in blocks) {
      const wordsAt = (at?: number, per?: number) => {
        const { widths, space, line: height } = blocks.words(at);
        const size = (px: number): Len =>
          per === undefined ? px : line(px / per, 0);
        return {
          parts: widths.map((w) => leaf(size(w), size(height))),
          gap: { w: size(space) },
        };
      };
      if (n.textScale === undefined) return wordsAt();
      // Type is not measured in proportion to its size, so its words are
      // measured at the largest size any rows of them fit at.
      ofType = true;
      const outline = 2 * n.outlineReach();
      const [room, tall] = ([0, 1] as const).map((axis) => {
        const size = givenTo(root, n.parent as GoFishNode, axis);
        return size === undefined ? undefined : size - outline;
      });
      const found = largestSize(
        (at) =>
          solve(taking(inRows(n, wordsAt(at, at)), taken), {
            room: room ?? Infinity,
            tall,
            fit: true,
            cost,
          }).scale! / at
      );
      // What is left there does not let it grow, so it is not room.
      return wordsAt(found.size, found.size / found.growth);
    }
    const { nodes, gap } = blocks;
    if (gap === undefined || gap.at !== undefined)
      return cannot("a gap that is not between facing edges");
    return {
      parts: nodes.map(describeBlock),
      gap: { w: gap.size, loose: gap.loose },
    };
  };
  /** The parts of a wrap in any rows, or in rows of so many. */
  const inRows = (n: GoFishNode, { parts, gap }: Blocks): Part => {
    const { room, places = [] } = n.arrangement!;
    if (places.length > 0)
      return box(
        wrapped(parts, () => gap, places),
        { room, centered: true }
      );
    const { cols } = n.wrapRequest!.wrap as { cols: number };
    const rows: Part[] = [];
    for (let i = 0; i < parts.length; i += cols)
      rows.push(spaced(parts.slice(i, i + cols), gap));
    return box(column(rows), { room, centered: true });
  };

  const part = content === top ? describeOne(top) : describeNode(content);
  // What is around the content, e.g., a legend, in the layout it is least in.
  const around = ([0, 1] as const).map((axis) =>
    Math.min(
      ...roots.map((r) => sizeOf(r, axis) - sizeOf(r.dressedBox(), axis))
    )
  );
  // The outlines at its edges are drawn past the boxes, and take room.
  const outlines = 2 * content.outlineReach();
  const [w, h] = ([0, 1] as const).map((axis) => {
    const size = givenTo(root, top, axis);
    return size === undefined ? undefined : size - around[axis] - outlines;
  });
  const given = { room: w ?? Infinity, tall: h, fit: scaled };
  // The root is a box itself. One more around the same thing would only have
  // the solver keep layouts for how wide they are.
  return part.t === "box" &&
    part.w === undefined &&
    part.h === undefined &&
    part.room === undefined
    ? { part: part.a, given: { ...given, depth: 1 }, ofType }
    : { part, given: { ...given, depth: 0 }, ofType };
}

/** Parts in a row, `gap` between each two. */
const spaced = (
  parts: readonly Part[],
  { w, ...more }: { w: Len; loose?: boolean }
): Part =>
  row(parts.flatMap((p, i) => (i === 0 ? [p] : [leaf(w, 0, more), p])));

/** Parts under each other, `gap` between each two. */
const under = (parts: readonly Part[], gap: number): Part =>
  column(
    parts.flatMap((p, i) => (i === 0 || gap === 0 ? [p] : [leaf(0, gap), p]))
  );

/** `p` in a box with these sizes. A box of its own content is that box. */
const sized = (
  p: Part,
  sizes: Omit<Partial<BoxPart>, "t" | "a" | "id">
): Part => {
  if (p.t !== "box" || p.w !== undefined || p.h !== undefined)
    return box(p, sizes);
  const { t: _t, id: _id, a, ...own } = p;
  return box(a, { ...own, ...sizes });
};
type BoxPart = Extract<Part, { t: "box" }>;
/** The parts of a wrap, and the gap between two of them. */
type Blocks = { parts: Part[]; gap: { w: Len; loose?: boolean } };

// ---- a chart

/** The labels of the axes in a tree that wrap. */
function axisLabelsIn(root: GoFishNode): GoFishNode[] {
  const out: GoFishNode[] = [];
  const visit = (n: GoFishNode) => {
    if (n.axisLabel !== undefined && n.wrapRequest !== undefined) out.push(n);
    for (const c of n.children) if (c instanceof GoFishNode) visit(c);
  };
  visit(root);
  return out;
}

/** What a chart's cost can be about for its description to hold: how long its
 *  bars are, and how many rows its labels take. */
const OF_A_CHART = new Set(["end", "room", "tall", "overlap", "scale", "last"]);

/** The choices of a chart: how its axis labels wrap, and where its marks'
 *  labels go. Both take room from one axis, whose scale finds what is left. */
function describeChart(
  builds: readonly LaidOut[],
  roots: readonly GoFishNode[],
  labels: readonly GoFishNode[][],
  chosen: readonly (readonly ChosenLabel[])[],
  cost: Cost
): Described {
  if (cost.some((t) => t.reads?.every((f) => OF_A_CHART.has(f)) !== true))
    cannot("a cost that reads more of a chart than its scale");
  const root = builds[0].result.child;
  const top = roots[0];

  // The axis whose scale the choices take room from.
  const axes = new Set<0 | 1 | undefined>([
    ...labels[0].map((l) => (1 - l.axisLabel!.dim) as 0 | 1),
    ...chosen.flat().map((l) => alongOf(l)),
  ]);
  const [axis] = axes;
  if (axes.size !== 1 || axis === undefined)
    return cannot("choices that take room on both axes");
  const size = givenTo(root, top, axis);
  if (size === undefined) return cannot("a chart with no size");

  /** The scale the cost reads is of both axes, so lengths are in that. */
  const unit = roots.map((r, i) => {
    const fits = fitsOf(builds[i].result.child, r);
    const [mine, other] = [fits[axis], fits[1 - axis]];
    if (mine === undefined) return cannot("a chart with no scale");
    const both = bothScales(
      axis === 0 ? mine.sigma : other?.sigma,
      axis === 0 ? other?.sigma : mine.sigma
    )!;
    return {
      claim: mine.claim.width,
      sigma: mine.sigma,
      by: both / mine.sigma,
    };
  });
  // Labels past the ends of the axis they are on take room from its bands, so
  // the layout where they take the least is read.
  const by = Math.max(...unit.map((u) => u.by));
  const widest = unit.findIndex((u) => u.by === by);

  /** How deep the row of axis labels is in each layout. */
  const deep = labels.map((ls) =>
    Math.max(0, ...ls.map((l) => sizeOf(l, axis)))
  );
  const bars = barsOf(chosen, axis);

  // What the axis claims besides the labels and the bars. It is the same in
  // every layout, or the description is wrong. Bars are read where the scale is
  // large: where it is small, a label in its bar runs past it, and claims more.
  const rest = unit.map(({ claim }, i) => {
    const besides = Pwl.addConstant(claim, -deep[i]);
    if (bars === undefined) return besides;
    const ends = Pwl.max(...bars.map((b) => b.ends[i]));
    const [all, longest] = [besides, ends].map(
      (v) => Pwl.segmentsOf(v).at(-1)!
    );
    return Pwl.affine(
      all.slope - longest.slope,
      all.intercept - longest.intercept
    );
  });
  if (rest.some((r) => !Pwl.approxEqual(r, rest[0], 1e-3)))
    return cannot("a claim the choices change in another way");
  // As the longest of its lines, which a claim that bends up is.
  const pieces = Pwl.segmentsOf(rest[0]);
  if (pieces.some((p, i) => i > 0 && p.slope < pieces[i - 1].slope))
    return cannot("a claim that bends down");

  const along = (length: Len): Part =>
    axis === 0 ? leaf(length) : leaf(0, length);
  /** Parts the longest of which says how long they are together. */
  const longest = (parts: Part[]): Part =>
    axis === 0 ? box(column(parts), { centered: true }) : row(parts);
  /** Parts that add up. */
  const total = (parts: Part[]): Part =>
    axis === 0 ? row(parts) : column(parts);

  const parts = [
    longest(pieces.map((p) => along(lineOf({ kind: "affine", ...p }, by)))),
  ];
  if (labels[0].length > 0)
    parts.push(longest(labels[widest].map((l) => describeLabel(l))));
  if (bars !== undefined) parts.push(describeBars(bars, axis, by));
  return {
    part: total(parts),
    given: {
      room: axis === 0 ? size : Infinity,
      tall: axis === 1 ? size : undefined,
      fit: true,
      depth: 0,
    },
  };
}

/** A label of an axis, in its room along the axis. */
function describeLabel(label: GoFishNode): Part {
  const { blocks } = label.wrapRequest!;
  if (!("words" in blocks)) return cannot("a label that is not a text");
  const { widths, space, line: height } = blocks.words();
  const { room = Infinity, labelRoom, places = [] } = label.arrangement!;
  const mine = labelRoom!();
  const onX = label.axisLabel!.dim === 0;
  const words = widths.map((w) => leaf(w, height));
  const inside =
    places.length > 0 || words.length < 2
      ? wrapped(words, () => ({ w: space }), places)
      : cannot("words in rows of so many");
  const wide = onX ? Math.min(room, mine) : room;
  return box(inside, {
    room: Number.isFinite(wide) ? wide : undefined,
    h: onX || !Number.isFinite(mine) ? undefined : mine,
    centered: true,
  });
}

/** The axis a label beside or in its mark is along. */
function alongOf({ placement }: ChosenLabel): 0 | 1 | undefined {
  if (typeof placement !== "string") return undefined;
  const inset = insetAxis(placement);
  if (inset !== undefined) return inset;
  const side = /^outset-(left|right|top|bottom)$/.exec(placement)?.[1];
  return side === undefined
    ? undefined
    : side === "left" || side === "right"
      ? 0
      : 1;
}

/** A mark whose label's placement is chosen. */
type Bar = {
  decision: string;
  /** How long it is, as a line in the scale. */
  bar: Pwl.Affine;
  /** Where it and its label end, in each layout. */
  ends: Pwl.Value[];
  /** Each alternative that was built: what the label needs, and whether it is
   *  in the mark. */
  taken: Map<number, { needs: number; inset: boolean }>;
};

/** The marks whose labels' placements are chosen, each read in every layout. */
function barsOf(
  chosen: readonly (readonly ChosenLabel[])[],
  axis: 0 | 1
): Bar[] | undefined {
  if (chosen[0].length === 0) return undefined;
  const bars: Bar[] = [];
  chosen.forEach((labels, i) => {
    if (labels.length !== chosen[0].length)
      cannot("labels that are not in every layout");
    labels.forEach((l, k) => {
      const [d, ...more] = l.chosenBy;
      const claim = l.target.resolveExtent()[axis]?.width;
      if (more.length > 0 || claim === undefined || !Pwl.isAffine(claim))
        return cannot("a mark that is not as long as its value");
      const inset = insetAxis(l.placement) !== undefined;
      const needs = sizeOf(l.label, axis) + (inset ? 2 : 1) * l.offset;
      const b = (bars[k] ??= {
        decision: d.id,
        bar: claim,
        ends: [],
        taken: new Map(),
      });
      if (b.decision !== d.id) cannot("labels in another order");
      b.taken.set(d.taken, { needs, inset });
      b.ends[i] = inset ? claim : Pwl.addConstant(claim, needs);
    });
  });
  return bars;
}

/** The bars side by side. The ones that share a decision change together. */
function describeBars(bars: readonly Bar[], axis: 0 | 1, by: number): Part {
  const together = (parts: Part[]): Part =>
    axis === 0 ? column(parts) : row(parts);
  const groups = new Map<string, Bar[]>();
  for (const b of bars)
    groups.set(b.decision, [...(groups.get(b.decision) ?? []), b]);
  const described = [...groups].map(([decision, group]) => {
    const count = 1 + Math.max(...group.flatMap((b) => [...b.taken.keys()]));
    return alternatives(
      decision,
      Array.from({ length: count }, (_, i) => {
        const parts = group.flatMap((b) => {
          const t = b.taken.get(i);
          if (t === undefined) return [];
          const length = lineOf(b.bar, by);
          if (!t.inset) {
            const end = plus(length, t.needs);
            return [axis === 0 ? leaf(end) : leaf(0, end)];
          }
          // A label past its mark is past its room.
          return [
            axis === 0
              ? box(leaf(t.needs), { w: length })
              : box(leaf(0, t.needs), { h: length }),
          ];
        });
        return parts.length < group.length ? undefined : together(parts);
      })
    );
  });
  return box(together(described), { centered: true });
}
