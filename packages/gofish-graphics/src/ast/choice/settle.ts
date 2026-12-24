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
import { breadthFirst, GoFishNode } from "../_node";
import type { GoFishAST } from "../_ast";
import { labelAlong } from "../labels/labelPlacement";
import { DEFAULT_CANVAS_SIZE } from "../length";
import { largestSize } from "../shapes/text";
import * as Pwl from "../solver/pwl";
import { chosenLabelsIn, roomOfLabel, type ChosenLabel } from "./chosenLabel";
import {
  CannotSettle,
  compareCharges,
  FITS,
  type Charge,
  type Cost,
} from "./cost";
import {
  boxOf,
  claimInScale,
  costOf,
  finishedCharge,
  fitsOf,
  givenTo,
  inOneScale,
  isSolve,
  labelBoxOf,
  plotGivenTo,
  roomOfWrap,
  scaleOf,
  scalesOf,
  seenIn,
  sizedByOne,
  sizeOf,
  solveRoot,
  type Finished,
} from "./finishedCost";
import {
  MAX_TRIES,
  takenBy,
  warnTooMany,
  type Decision,
  type Laid,
  type Reading,
  type Settled,
} from "./firstFit";
import { line, plus, type Len } from "./line";
import { rowsOf } from "./wrap";
import {
  alternatives,
  box,
  column,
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

const cannot = (why: string): never => {
  throw new CannotSettle(why);
};

type LaidOut = Laid<Finished>;
type Settle<R> = ReturnType<NonNullable<Reading<R>["settling"]>>;
type Lay<R> = Parameters<Settle<R>>[1];

/** Settles what the solver can of the decisions that are settled together
 *  (`Reading.settling`). */
export function settling<R extends Finished>(): Settle<R> {
  /** The solves that were not settled, with what the other decisions took. */
  const listed = new Set<string>();
  return (laid, lay, decisions) => settle(laid, lay, decisions, listed);
}

async function settle<R extends Finished>(
  laid: Laid<R>,
  lay: Lay<R>,
  decisions: readonly Decision[],
  listed: Set<string>
): Promise<Settled<R> | undefined> {
  // An outer solve sees what an inner one settled on, so the inner is first.
  const solves = new Set(decisions.map((d) => d.solve));
  const settled = new Set<string>();
  let at = laid;
  for (const name of [...solves].reverse()) {
    const found = await settleOne(at, name, lay, solves, listed);
    if (found === undefined) continue;
    at = found.laid;
    for (const id of found.settled) settled.add(id);
  }
  return settled.size === 0 ? undefined : { laid: at, settled };
}

async function settleOne<R extends Finished>(
  laid: Laid<R>,
  name: string,
  lay: Lay<R>,
  solves: ReadonlySet<string>,
  listed: Set<string>
): Promise<Settled<R> | undefined> {
  /** The decisions of the solve this settles, in one layout: those of a wrap,
   *  and those the tree says it was chosen by. */
  const mine = once((at: LaidOut): Decision[] => {
    const ours = at.line.decisions.filter(
      (d) => d.solve === name && d.kind === "bestFit"
    );
    if (ours.every((d) => d.wrap !== undefined)) return ours;
    const seen = decisionsIn(at.result.child);
    return ours.filter((d) => d.wrap !== undefined || seen.has(d.id));
  });
  const count = mine(laid).reduce((n, d) => n * d.count, 1);
  if (count <= SHORT) return undefined;
  const ids = new Set(mine(laid).map((d) => d.id));
  const given = laid.line.decisions.filter(
    (d) => solves.has(d.solve) && !ids.has(d.id)
  );
  const key = [name, ...given.map((d) => `${d.id}=${d.taken}`)].join(" ");
  if (listed.has(key)) return undefined;
  listed.add(key);

  const builds = await coverAll(laid, mine, lay);
  if (builds === undefined) return undefined;
  const roots = builds.map((b) => solveRoot(b.result.child, name));
  if (roots.some((r) => r === undefined)) return undefined;
  const cost = costOf(roots[0]!, name);

  let described: Described;
  let picks: ReadonlyMap<string, number>;
  try {
    described = describe(builds, roots as GoFishNode[], cost);
    picks = solve(described.part, {
      ...described.given,
      minimize: cost,
    }).picks;
  } catch (e) {
    if (e instanceof CannotSettle) return undefined;
    throw e;
  }

  const settled = new Set(builds.flatMap((b) => mine(b).map((d) => d.id)));
  const best =
    builds.find((b) => mine(b).every((d) => picks.get(d.id) === d.taken)) ??
    (await layOut(laid, picks, lay));
  if (best === undefined) return undefined;
  const charge = once((b: LaidOut) => finishedCharge(b.result, b.line, name));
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
  for (const n of breadthFirst(root))
    for (const d of n.chosenBy ?? []) ids.add(d.id);
  for (const l of chosenLabelsIn(root))
    for (const d of l.chosenBy) ids.add(d.id);
  return ids;
}

/** `laid` with `picks` for the decisions they name. */
async function layOut<R>(
  laid: Laid<R>,
  picks: ReadonlyMap<string, number>,
  lay: Lay<R>
): Promise<Laid<R> | undefined> {
  return lay([...takenBy(laid.line.decisions), ...picks]);
}

/** Layouts that between them take each alternative of each decision `mine`
 *  lists, also of the ones met only in an alternative. */
async function coverAll<R extends Finished>(
  laid: Laid<R>,
  mine: (at: Laid<R>) => Decision[],
  lay: Lay<R>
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
  const wants = (d: Decision, i: number): boolean => {
    if (!seen.has(of(d.id, i))) return true;
    // Nothing is decided inside a gap or a new row.
    if (d.wrap !== undefined) return false;
    const inside = `${of(d.id, i)}/`;
    return [...known.values()].some(
      (e) =>
        e.id.startsWith(inside) &&
        Array.from({ length: e.count }).some((_, j) => wants(e, j))
    );
  };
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
    const built = await layOut(laid, next, lay);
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
  given: {
    room: number;
    tall?: number;
    fit: boolean;
    /** About how large the scale will be. */
    from?: number;
    /** The scales charged for, as multiples of the one it finds. */
    scales?: readonly number[];
    depth: number;
  };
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
  const chosen = roots.map(chosenLabelsIn);
  return labels[0].length > 0 || chosen[0].length > 0
    ? describeChart(builds, roots, labels, chosen, cost)
    : describeFlow(builds, roots, cost, taken);
}

/**
 * Whether the pick costs what the solver said, and no more than anything laid
 * out before it. A description leaves out what every layout has, e.g., the rows
 * of bars that no choice changes, so what is compared is the difference
 * between two layouts. One that does not fit is not compared: how far it runs
 * past its room depends on what it pushes aside.
 *
 * The solver does not know where labels cover each other. A pick whose labels do
 * is wrong if they all have the room they need. If they do not, no breaks would
 * keep them apart.
 */
function agrees(
  best: LaidOut,
  builds: readonly LaidOut[],
  describedAs: (taken: ReadonlyMap<string, number>) => Described,
  cost: Cost,
  charge: (b: LaidOut) => Charge
): boolean {
  const off = (b: LaidOut) => {
    const taken = new Map(takenBy(b.line.decisions));
    const { part, given } = describedAs(taken);
    const said = solve(taking(part, taken), { ...given, minimize: cost }).cost;
    const is = charge(b);
    return is.map((c, i) => ({ is: c, by: c - (said[i] ?? 0) }));
  };
  const [past, over] = FITS.map((f) =>
    cost.findIndex((t) => t.kind === f.kind)
  );
  const isPast = (b: ReturnType<typeof off>) => past >= 0 && b[past].is > 0.01;
  const isOver = (b: ReturnType<typeof off>) => over >= 0 && b[over].is > 0.01;
  const near = (by: number, size: number) =>
    Math.abs(by) <= 0.01 * (1 + Math.abs(size));
  const mine = off(best);
  if (past >= 0 && !near(mine[past].by, mine[past].is)) return false;
  if (isOver(mine) && !isPast(mine)) return false;
  return builds.every((b) => {
    if (b === best) return true;
    if (compareCharges(charge(b), charge(best)) < 0) return false;
    const other = off(b);
    if ([mine, other].some((l) => isPast(l) || isOver(l))) return true;
    return mine.every(({ is, by }, i) =>
      // The charge for a scale is a logarithm, so 0.01 of it is 1% already.
      near(by - other[i].by, cost[i]?.kind === "shrink" ? 0 : is)
    );
  });
}

const lineOf = (v: Pwl.Affine, unit: number): Len =>
  line(v.slope / unit, v.intercept);

// ---- a flow

/** The choices of a layout whose parts keep their sizes: rows of words, blocks
 *  in columns, texts in boxes, and cells that grow with the scale. */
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
    for (const n of breadthFirst(r))
      for (const d of n.chosenBy ?? []) {
        const key = `${d.id}:${d.taken}`;
        if (here.has(key)) cannot("a choice drawn in several places");
        here.set(key, n);
      }
    for (const [key, n] of here) if (!built.has(key)) built.set(key, n);
  }

  /** Whether a part has a size in the scale of the box being described. */
  let scaled = false;
  let ofType = false;
  let from: number | undefined;
  /** Whether something inside a node is chosen. */
  const decided = new Set<GoFishAST>();
  const decides = (n: GoFishAST): boolean => {
    if (!(n instanceof GoFishNode)) return false;
    const below = n.children.map(decides).includes(true);
    if (below) decided.add(n);
    return (
      below ||
      (n.wrapRequest?.places ?? []).length > 0 ||
      (n.chosenBy ?? []).some((d) => d.kind === "bestFit")
    );
  };
  roots.forEach(decides);

  const describeOne = (n: GoFishAST, depth = 0): Part => {
    if (!(n instanceof GoFishNode)) return asItIs(n);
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

  /** A part of a spread that wraps. Where its claim grows, it is in the scale
   *  of the box around it. */
  const describeBlock = (n: GoFishAST): Part => {
    if (!(n instanceof GoFishNode)) return describeOne(n);
    const [w, h] = ([0, 1] as const).map((axis) => {
      if (claimInScale(n, axis) === undefined) return undefined;
      // A row is laid out by the boxes in it, without their outlines.
      const claim = n.resolvePlotExtent()[axis]!.width;
      return Pwl.isAffine(claim)
        ? lineOf(claim, 1)
        : cannot("a claim that is not a line in the scale");
    });
    if (w === undefined && h === undefined) return describeOne(n);
    // The solver has one scale. A part with one on each axis is as it was laid
    // out, which the finished cost checks.
    if (w !== undefined && h !== undefined && !inOneScale(n))
      return describeOne(n);
    if (decided.has(n)) cannot("a choice in a part that grows");
    scaled = true;
    return leaf(w ?? sizeOf(n, 0), h ?? sizeOf(n, 1));
  };

  const describeNode = (n: GoFishNode): Part => {
    if (n.dressedBox() !== n) {
      if (decided.has(n)) cannot("a choice inside a chart");
      return asItIs(n);
    }
    // What a solve inside this one settled is as it is.
    if (n !== top && isSolve(n)) return asItIs(n);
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
          : asItIs(n);
      return box(
        across
          ? spaced(parts, { w: between.size, loose: between.loose })
          : column(parts, between.size),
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
      return box(
        sized(inner, {
          w: less(w, o),
          h: less(h, o),
          counted,
          centered: true,
          fit,
        }),
        { w, h, centered: true }
      );
    }
    if (decided.has(n)) cannot("a choice in a layer of several");
    return asItIs(n);
  };

  /** Whether `n` is in a part whose size is in a scale that is charged for. */
  const isScaled = (n: GoFishNode): boolean => {
    for (let m = n; m !== top && m.parent !== undefined; m = m.parent)
      if (sizedByOne(rootOf(m), m)) return true;
    return false;
  };
  /** The graphic a node is in. */
  const rootOf = (n: GoFishNode): GoFishNode => {
    while (n.parent !== undefined) n = n.parent;
    return n;
  };
  /** A part as it was laid out, with what the cost sees in it. */
  const asItIs = (n: GoFishAST): Part =>
    leaf(sizeOf(n, 0), sizeOf(n, 1), {
      seen:
        n instanceof GoFishNode
          ? seenIn(rootOf(n), n, { scaled: isScaled(n) })
          : undefined,
    });

  /** The sizes a box in the layout is given, and the scale it was laid out at, if
   *  the cost sees it. The root's are the solve's. */
  const sizesOf = (n: GoFishNode) => {
    if (n === top || n === content) return undefined;
    const graphic = rootOf(n);
    const [w, h] = [givenTo(graphic, n, 0), givenTo(graphic, n, 1)];
    const scale = isScaled(n) ? undefined : scaleOf(graphic, n);
    const counted = n.costBox !== undefined || scale !== undefined;
    return w === undefined && h === undefined && !counted
      ? undefined
      : { w, h, counted, scale };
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
      const [room, tall] = ([0, 1] as const).map((axis) =>
        less(givenTo(rootOf(n), n.parent as GoFishNode, axis), outline)
      );
      const found = largestSize(
        (at) =>
          solve(taking(inRows(n, wordsAt(at, at)), taken), {
            room: room ?? Infinity,
            tall,
            fit: true,
            // One pixel of type is one unit, so it is near this size.
            from: at,
            minimize: cost,
          }).scale! / at
      );
      from = found.size;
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
    const room = finite(roomOfWrap(n));
    return box(rowsOfWrap(n, parts, gap), { room, centered: true });
  };

  const part = content === top ? describeOne(top) : describeNode(content);
  // The outlines at its edges are drawn past the boxes, and take room.
  const outlines = 2 * content.outlineReach();
  // What is around the content, e.g., a legend, takes room too. It is read in
  // the layout it is least in.
  const [w, h] = ([0, 1] as const).map((axis) => {
    const sizes = roots.flatMap(
      (r, i) => plotGivenTo(builds[i].result.child, r, axis) ?? []
    );
    return less(sizes.length > 0 ? Math.max(...sizes) : undefined, outlines);
  });
  // A scale on an axis the render gives no size is found in the default canvas.
  const fits = scaled ? fitsOf(root, top) : [];
  const [room = Infinity, tall] = [w, h].map(
    (size, axis) => size ?? (fits[axis] && DEFAULT_CANVAS_SIZE - outlines)
  );
  const given = { room, tall, fit: scaled, from };
  // The root is a box itself. One more around the same thing would only have
  // the solver keep layouts for how wide they are.
  return part.t === "box" &&
    part.w === undefined &&
    part.h === undefined &&
    part.room === undefined
    ? { part: part.a, given: { ...given, depth: 1 }, ofType }
    : { part, given: { ...given, depth: 0 }, ofType };
}

/** A size in a box, less what is taken from it. */
const less = (size: number | undefined, taken: number): number | undefined =>
  size === undefined ? undefined : size - taken;

/** A limit, or none for one that is not finite. */
const finite = (px: number): number | undefined =>
  Number.isFinite(px) ? px : undefined;

/** `f`, worked out once for each layout. */
function once<T>(f: (at: LaidOut) => T): (at: LaidOut) => T {
  const known = new Map<LaidOut, T>();
  return (at) => {
    if (!known.has(at)) known.set(at, f(at));
    return known.get(at)!;
  };
}

/** Parts in a row, `gap` between each two. */
const spaced = (
  parts: readonly Part[],
  { w, ...more }: { w: Len; loose?: boolean }
): Part =>
  row(parts.flatMap((p, i) => (i === 0 ? [p] : [leaf(w, 0, more), p])));

/** The parts of the wrap `n` in rows: any, or of so many parts each. */
const rowsOfWrap = (
  n: GoFishNode,
  parts: readonly Part[],
  gap: Blocks["gap"]
): Part => {
  const { wrap, places = [] } = n.wrapRequest!;
  return wrap !== true && "cols" in wrap
    ? column(
        rowsOf(parts.length, wrap.cols).map(([start, end]) =>
          spaced(parts.slice(start, end), gap)
        )
      )
    : wrapped(parts, () => gap, places);
};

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
const axisLabelsIn = (root: GoFishNode): GoFishNode[] =>
  [...breadthFirst(root)].filter(
    (n) => n.axisLabel !== undefined && n.wrapRequest !== undefined
  );

/** What a chart's cost can be about for its description to hold: how long its
 *  bars are, and how many rows its labels take. */
const OF_A_CHART = new Set([
  "end",
  "room",
  "tall",
  "past",
  "overlap",
  "scale",
  "last",
]);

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
    ...chosen.flat().map((l) => labelAlong(l.placement)?.axis),
  ]);
  const [axis] = axes;
  if (axes.size !== 1 || axis === undefined)
    return cannot("choices that take room on both axes");
  const size = givenTo(root, top, axis);
  if (size === undefined) return cannot("a chart with no size");

  /** The scale the cost reads is of both axes, so lengths are in that. */
  const unit = roots.map((r, i) => {
    const graphic = builds[i].result.child;
    const mine = fitsOf(graphic, r)[axis];
    const { x, y, one } = scalesOf(graphic, r);
    if (mine === undefined) return cannot("a chart with no scale");
    return {
      claim: mine.claim.width,
      sigma: mine.sigma,
      by: one ? 1 : ((axis === 0 ? y : x) ?? 1),
      counts: (axis === 0 ? x : y) !== undefined,
      // The scales inside it.
      inside: seenIn(graphic, r, {
        top: { ...boxOf(graphic, r), root: true },
      }).flatMap((s) =>
        "box" in s && !s.box.root && s.box.scale !== undefined
          ? [s.box.scale]
          : []
      ),
    };
  });
  // Labels past the ends of the axis they are on take room from its bands, so
  // the layout where they take the least is read.
  const by = Math.max(...unit.map((u) => u.by));
  const widest = unit.findIndex((u) => u.by === by);
  // Most scales inside grow in proportion to the chart's, e.g., of an `fr` as
  // long as a bar. The others are left out: if the choices change them, the pick
  // does not cost what is said here (`agrees`).
  const scales = [
    ...(unit[0].counts ? [1] : []),
    ...unit[0].inside.flatMap((_, k) => {
      const ratios = unit.map((u) => u.inside[k] / (u.sigma * by));
      return ratios.every((r) => Math.abs(r / ratios[0] - 1) < 1e-6)
        ? [ratios[0]]
        : [];
    }),
  ];
  if (scales.length === 0) return cannot("a chart with no scale");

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

  const parts = [
    sideBySide(
      pieces.map((p) => long(lineOf({ kind: "affine", ...p }, by), axis)),
      axis
    ),
  ];
  if (labels[0].length > 0)
    parts.push(sideBySide(labels[widest].map(describeLabel), axis));
  if (bars !== undefined) parts.push(describeBars(bars, axis, by));
  return {
    part: axis === 0 ? row(parts) : column(parts),
    given: {
      room: axis === 0 ? size : Infinity,
      tall: axis === 1 ? size : undefined,
      fit: true,
      scales,
      depth: 0,
    },
  };
}

/** A thing this long on `axis`. */
const long = (length: Len, axis: 0 | 1): Part =>
  axis === 0 ? leaf(length) : leaf(0, length);

/** Things side by side across `axis`: the longest says how long they are. */
const sideBySide = (parts: Part[], axis: 0 | 1): Part =>
  axis === 0 ? box(column(parts), { centered: true }) : row(parts);

/** A label of an axis, in its room along the axis. */
function describeLabel(label: GoFishNode): Part {
  const { blocks } = label.wrapRequest!;
  if (!("words" in blocks)) return cannot("a label that is not a text");
  const { widths, space, line: height } = blocks.words();
  const { room, tall } = labelBoxOf(label);
  const words = widths.map((w) => leaf(w, height));
  return box(rowsOfWrap(label, words, { w: space }), {
    room: finite(room),
    h: finite(tall),
    centered: true,
  });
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
      const { inset } = labelAlong(l.placement)!;
      const needs = roomOfLabel(l, { axis, inset });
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
  const together = axis === 0 ? column : row;
  const groups = Map.groupBy(bars, (b) => b.decision);
  const described = [...groups].map(([decision, group]) => {
    const count = 1 + Math.max(...group.flatMap((b) => [...b.taken.keys()]));
    return alternatives(
      decision,
      Array.from({ length: count }, (_, i) => {
        const parts = group.flatMap((b) => {
          const t = b.taken.get(i);
          if (t === undefined) return [];
          const length = lineOf(b.bar, by);
          if (!t.inset) return [long(plus(length, t.needs), axis)];
          // A label past its mark is past its room.
          const room = axis === 0 ? { w: length } : { h: length };
          return [box(long(t.needs, axis), room)];
        });
        return parts.length < group.length ? undefined : together(parts);
      })
    );
  });
  return sideBySide(described, axis);
}
