// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Rendering — /internals/core/rendering
// </gofish-wiki>

/**
 * What a finished layout costs (`cost.ts`): the terms of a solve charge for the
 * rows and boxes read off the laid-out tree, in pixels. It is the meaning of a
 * cost, and of what fits ({@link scoreLayout}). The solver (`solver.ts`) charges
 * for the same rows and boxes before anything is laid out, and
 * `bestFit.test.ts` compares the two.
 */
import { breadthFirst, GoFishNode } from "../_node";
import type { GoFishAST } from "../_ast";
import { edgeInRoot } from "../_ref";
import { inOneMeasure } from "../solver/scopes";
import { isPositioningSpace } from "../underlyingSpace";
import type { LayoutWarning } from "../layoutWarnings";
import { chosenPastMarks } from "./chosenLabel";
import { scalesWithSigma, type Extent } from "../extent";
import type { Charge, Cost, CostBox, Score, Seen, SeenRow } from "./cost";
import { chargeSeen, defaultCost, FITS, overflow } from "./cost";
import { WHOLE, type Straightline } from "./firstFit";
import { wrapWidth } from "./wrap";
import { collectLabelBoxes, overflowOf, overlapOf } from "./score";

/** How a spread reads in rows, which a cost charges for. */
export type Arrangement = {
  /** A row of its children, or a column of them, each a row. */
  dir: "row" | "column";
  /** Its gaps, where they are pixels: how large one is, or the least it may
   *  be when it is loose (`atLeast(n)`). A gap is between facing edges, or,
   *  for a pitch, from one point `at` on each child to the next. */
  gap?: { size: number; loose: boolean; at?: "start" | "middle" | "end" };
  /** Whether the scale it finds is that of the room it does not need
   *  (`Slack.even()`), which is no scale of what is in it. */
  springs?: boolean;
  /** Whether the spread around it charges for its rows: it is a row of a
   *  wrap, or has blanks around it. */
  inner?: boolean;
  /** The spread its children are in, when there are blanks around it
   *  (`Slack.center()`). */
  content?: GoFishNode;
};

/** What the content of a node claims on an axis, and the scale it was laid out
 *  at. */
export type Fit = { claim: Extent; sigma: number };

/** A laid-out result, as `runLayout` has it. */
export type Finished = {
  child: GoFishNode;
  warnings: readonly LayoutWarning[];
};

/** The cost of the solve named `solve` in a finished layout. A term of
 *  `cost` charges for each of its rows and boxes. Two numbers after them break
 *  a tie: how many alternatives past the first its `bestFit` choices take, and
 *  how many parts are after each break of its wraps, which is least when the
 *  first rows are full. */
export function finishedCharge(
  { child: root, warnings }: Finished,
  line: Straightline,
  solve: string
): Charge {
  const top = solveRoot(root, solve);
  if (top === undefined) return [];
  const total = chargesOf({ child: root, warnings }, top, costOf(top, solve));

  let [order, rest] = [0, 0];
  for (const d of line.decisions) {
    if (d.solve !== solve || d.kind !== "bestFit") continue;
    if (d.wrap === undefined) order += d.taken;
    else rest += d.taken * d.wrap;
  }
  return [...total, order, rest];
}

/** How far a straightline spec's laid-out result is from fitting, which a
 *  `firstFit` reads: what each term of {@link FITS} charges for the graphic,
 *  whose room is the render's size. A spec whose only choice is
 *  `label.angle: "auto"` is checked for overlap alone: its graphic may draw past
 *  its size for a reason no label angle mends, and hiding the labels would then
 *  always score best. */
export function scoreLayout(
  { child: root, warnings }: Finished,
  line: Straightline
): Score {
  const graphic: CostBox = {
    width: sizeOf(root, 0),
    height: sizeOf(root, 1),
    // What is drawn past the size is in `past`.
    room: undefined,
    tall: undefined,
    scale: undefined,
    root: true,
    past: line.authored ? drawnPast(root, root, warnings) : 0,
    overlap: overlapOf(collectLabelBoxes(root)),
  };
  return FITS.map((term) => term.box!(graphic));
}

/** The check of a `firstFit`: nothing past its room, and no two labels over
 *  each other. */
export const layoutPasses = (score: Score): boolean =>
  score.every((c) => c <= 1e-6);

/**
 * What a cost sees of `n`, a part of the finished graphic `root`: the boxes and
 * the rows drawn in it, also those a solve inside it settled. `scaled` is whether
 * `n` is in a part whose size is in a scale that is charged for
 * ({@link sizedByOne}), so no scale in it is one more.
 */
export function seenIn(
  root: GoFishNode,
  n: GoFishNode,
  { scaled = false, top }: { scaled?: boolean; top?: CostBox } = {}
): Seen[] {
  const seen: Seen[] = [];
  /** The innermost box around a row: where it starts, and its width. With none,
   *  it is the one `n` is in. */
  type Room = { left: number; width?: number };
  const visit = (
    m: GoFishNode,
    room: Room,
    depth: number,
    within: GoFishNode | undefined,
    scaled: boolean
  ): void => {
    // A chart's box is the one its axes and its legend are around.
    const box = m.dressedBox();
    let inner = room;
    if (box !== within) {
      const plot = plotGivenTo(root, m, 0);
      if (plot !== undefined)
        inner = { left: edgeInRoot(box, 0, "min"), width: plot };
      const scale = scaled ? undefined : scaleOf(root, m);
      if (m === n && top !== undefined) seen.push({ box: { ...top, scale } });
      else if (box.costBox !== undefined || scale !== undefined)
        seen.push({ box: { ...boxOf(root, m), scale } });
    }
    const rows = rowsOf(m);
    if (rows !== undefined) {
      const left = edgeInRoot(m, 0, "min");
      const label = m.axisLabel?.room === undefined ? undefined : labelBoxOf(m);
      const most = roomOfWrap(m);
      const offset = Math.max(0, left - inner.left);
      // An axis's label is centered on what it labels, and has its own room
      // along the axis, whatever is around it.
      if (label !== undefined) inner = { left, width: label.room };
      else if ((inner.width ?? Infinity) - offset > most)
        inner = { left, width: most };
      seen.push({
        rows,
        from: Math.max(0, left - inner.left),
        room: inner.width,
        depth: depth + 1,
      });
      if (label !== undefined && label.tall !== Infinity)
        seen.push({
          box: { ...boxOf(root, m), room: undefined, tall: label.tall },
        });
    }
    const deeper = rows === undefined ? 0 : 1;
    // Of a ring of chrome, what it is around and its category labels: how many
    // ticks an axis draws is no matter of the cost.
    for (const [i, c] of m.children.entries())
      if (
        c instanceof GoFishNode &&
        (m._chromeRing !== true || i === 0 || c.axisLabel !== undefined)
      )
        visit(c, inner, depth + deeper, box, scaled || sizedByOne(root, c));
  };
  visit(n, { left: edgeInRoot(n, 0, "min") }, 0, undefined, scaled);
  return seen;
}

/** The box of `n` as a cost sees it, but for its scale. Its size is with its
 *  chrome, so its room is too. */
export function boxOf(root: GoFishNode, n: GoFishNode): CostBox {
  const [room, tall] = ([0, 1] as const).map((axis) => {
    const px = plotGivenTo(root, n, axis);
    return px === undefined ? undefined : px + chromeOf(n, axis);
  });
  return {
    width: sizeOf(n, 0),
    height: sizeOf(n, 1),
    room,
    tall,
    scale: undefined,
    root: false,
    past: 0,
    overlap: 0,
  };
}

/** What each term of `cost` charges for the solve whose root is `top` in a
 *  finished layout. */
function chargesOf(
  { child: root, warnings }: Finished,
  top: GoFishNode,
  cost: Cost
): number[] {
  const box = {
    ...boxOf(root, top),
    root: true,
    overlap: overlapOf(collectLabelBoxes(top)),
  };
  const seen: Seen[] = [
    ...seenIn(root, top, { top: box }),
    // The row a whole solve is, where it is not rows itself.
    ...(isRows(root, top)
      ? []
      : [
          {
            rows: [{ width: box.width, gaps: 0, least: 0 }],
            from: 0,
            room: box.room,
            depth: 0,
          },
        ]),
  ];
  const charge = (by: Cost) =>
    chargeSeen(by, seen, { end: 0, room: Infinity, depth: 0 }) as number[];
  // Its rows and boxes say themselves how far they are past their room.
  const [said] = charge([overflow()]);
  const past = drawnPast(root, top, warnings, said);
  // It is the first box seen.
  const [first] = seen;
  if ("box" in first) first.box.past = past;
  return charge(cost);
}

/** Whether all a solve holds is the rows of one wrap or one spread, in the room
 *  of the solve, whatever is chosen. Those rows then say how far it is past
 *  that room. */
export function isRows(root: GoFishNode, top: GoFishNode): boolean {
  const content = top.dressedBox();
  for (let n: GoFishAST = content; n instanceof GoFishNode; ) {
    if (n.chosenBy?.some((d) => d.kind === "bestFit")) return false;
    if (n.wrapRequest !== undefined) return roomOfWrap(n) === Infinity;
    // A box with sizes of its own is a thing in a row.
    if (
      n !== content &&
      (n.costBox !== undefined ||
        givenTo(root, n, 0) !== undefined ||
        givenTo(root, n, 1) !== undefined)
    )
      return false;
    if (n.arrangement !== undefined) return true;
    if (n.children.length !== 1) return false;
    n = n.children[0];
  }
  return false;
}

/** The rows of a node that reads in rows. */
function rowsOf(n: GoFishNode): SeenRow[] | undefined {
  const { arrangement, wrapRequest } = n;
  const wrapped = wrapRequest?.places !== undefined;
  if (arrangement?.inner || (arrangement === undefined && !wrapped))
    return undefined;
  if (wrapped && "words" in wrapRequest.blocks)
    return textWidths(n).map((width) => ({ width, gaps: 0, least: 0 }));
  const rows =
    wrapped || arrangement?.dir === "column"
      ? (arrangement?.content ?? n).children
      : [n];
  return rows.map((r) => sizesOfRow(r as GoFishNode));
}

/** How wide a row is with its loose gaps at their least, and how many of them
 *  it has. */
function sizesOfRow(r: GoFishNode): SeenRow {
  const at = r.arrangement?.content ?? r;
  const width = sizeOf(at, 0);
  const { gap } = at.arrangement ?? {};
  const gaps = at.children.length - 1;
  // A row of one part can be a box as wide as its room.
  if (gaps === 0) return { width: sizeOf(at.children[0], 0), gaps, least: 0 };
  if (!gap?.loose || gaps < 0) return { width, gaps: 0, least: 0 };
  // How large its gaps are, all together.
  const [first, last] = [at.children[0].dims[0], at.children[gaps].dims[0]];
  const point = { start: "min", middle: "center", end: "max" } as const;
  const side = gap.at && point[gap.at];
  const taken =
    side !== undefined
      ? last[side]! - first[side]!
      : width - at.children.reduce((sum, c) => sum + sizeOf(c, 0), 0);
  const least = gaps * gap.size;
  return { width: width - taken + least, gaps, least };
}

/** Whether what a node claims on an axis grows with the scale of the box around
 *  it, whatever sizes it: data, an `fr`, or its room. */
export const claimInScale = (n: GoFishNode, axis: 0 | 1): boolean =>
  scalesWithSigma(n.resolveExtent()[axis]);

/** `read`, asked once of each node of a finished graphic. */
const once = <T>(read: (n: GoFishNode) => T): ((n: GoFishNode) => T) => {
  const known = new WeakMap<GoFishNode, T>();
  return (n) => {
    if (!known.has(n)) known.set(n, read(n));
    return known.get(n)!;
  };
};

/** The parts of the wraps of a finished graphic that grow with the scale around
 *  them. */
const growingParts = once(
  (root): ReadonlySet<GoFishAST> =>
    new Set(
      (root.tryGetRenderSession()?.wraps ?? []).flatMap(({ wrapRequest }) =>
        "nodes" in wrapRequest!.blocks
          ? wrapRequest!.blocks.nodes.filter(
              (n) =>
                n instanceof GoFishNode &&
                ([0, 1] as const).some((axis) => claimInScale(n, axis))
            )
          : []
      )
    )
);

/** Whether x and y are one scale in the scope `n`. */
const isTied = once((n): boolean => {
  const [onX, onY] = ([0, 1] as const).map((axis) => ({
    space: n.scopeSpace(axis),
    tiedUnit: () => n.tiedUnit(axis),
  }));
  return inOneMeasure(onX, onY);
});

/** Whether what the part `n` claims on both axes is in one scale. */
export const inOneScale = (n: GoFishNode): boolean => {
  const [x, y] = ([0, 1] as const).map((axis) => n.parent!.scopeOf(axis));
  return x === y && isTied(x);
};

/**
 * Whether the size of `n` is in a scale that says how large all that is in it is:
 * one that x and y share, e.g., of an `fr` with an `aspectRatio`, or one its wrap
 * is broken for. That scale is charged for, so none in `n` is.
 */
export const sizedByOne = (root: GoFishNode, n: GoFishNode): boolean => {
  const box = n.dressedBox();
  return (
    growingParts(root).has(box) ||
    (([0, 1] as const).some((axis) => box.sizedInScale(axis)) && inOneScale(n))
  );
};

/**
 * Whether the scale of the box `n` on an axis says how large something is: a
 * part sized in it, or how far apart two parts are that data places. It does
 * not where all it sizes are boxes whose content finds a scale of its own there:
 * how high a box is that holds type as large as fits says nothing of how large
 * the type is. Nor does it where nothing is in it, e.g., around a box of a fixed
 * size with data of its own.
 */
function saysSize(root: GoFishNode, n: GoFishNode, axis: 0 | 1): boolean {
  const scopes = root.tryGetRenderSession()?.scopes;
  const findsItsOwn = (part: GoFishNode): boolean => {
    if (growingParts(root).has(part)) return false;
    for (const m of breadthFirst(part))
      if (m.textScale !== undefined || scopes?.solveOf(m, axis) !== undefined)
        return true;
    return false;
  };
  const says = (m: GoFishNode): boolean =>
    m.children.some((c, i) => {
      if (!(c instanceof GoFishNode)) return false;
      if (m.placesByDatum(i, axis)) return true;
      const box = c.dressedBox();
      if (box.ownDatum(axis)) return true;
      if (box.isScope(axis)) return box.sizedInScale(axis) && !findsItsOwn(box);
      if (box.children.length > 0) return says(box);
      return (
        isPositioningSpace(box.resolveUnderlyingSpace()[axis]) ||
        (claimInScale(box, axis) && !findsItsOwn(box))
      );
    });
  return says(n);
}

export const sizeOf = (n: GoFishAST, axis: 0 | 1): number =>
  n.dims[axis].size ?? 0;

/** How far the chrome of `n` reaches past the box it is around. */
const chromeOf = (n: GoFishNode, axis: 0 | 1): number =>
  sizeOf(n, axis) - sizeOf(n.dressedBox(), axis);

/** The size a box of the graphic `root` was given on an axis, if any, without
 *  the chrome around it: a chart's own size is its plot's, and the render's
 *  size is what its chrome leaves of it. */
export function plotGivenTo(
  root: GoFishNode,
  n: GoFishNode,
  axis: 0 | 1
): number | undefined {
  const size = givenTo(root, n, axis);
  return size === undefined || !isWhole(root, n, axis)
    ? size
    : size - chromeOf(n, axis);
}

/** Whether the size `n` was given on an axis is the render's, which its chrome
 *  is part of. */
const isWhole = (root: GoFishNode, n: GoFishNode, axis: 0 | 1): boolean =>
  n === root && typeof n.dressedBox().fixedSize(axis) !== "number";

/** The size a box of the graphic `root` was given on an axis, if any. */
export function givenTo(
  root: GoFishNode,
  n: GoFishNode,
  axis: 0 | 1
): number | undefined {
  const box = n.dressedBox();
  const size = box.fixedSize(axis);
  if (typeof size === "number") return size;
  const session = root.tryGetRenderSession();
  // The size of the render is the root's, and a share of it is no other size.
  if (n === root) return session?.canvas?.[axis];
  if (box.shareOf(axis) === undefined) return undefined;
  const room = session?.scopes?.roomOf(box, axis);
  return Number.isFinite(room) ? room : undefined;
}

/** What the content of a box claims on each axis, and the scales it was laid
 *  out at. */
export function fitsOf(
  root: GoFishNode,
  n: GoFishNode
): readonly [Fit | undefined, Fit | undefined] {
  const session = root.tryGetRenderSession();
  const box = n.dressedBox();
  const own = ([0, 1] as const).map((axis) => {
    const solve = session?.scopes?.solveOf(box, axis);
    return solve && { claim: solve.claim, sigma: solve.solution.sigma };
  }) as [Fit | undefined, Fit | undefined];
  return own[0] === undefined && own[1] === undefined && n === root
    ? (session?.rootFit ?? own)
    : own;
}

/** The scale a box found for its content, pixels for one unit of its data or one
 *  `fr`, where it says how large something is ({@link saysSize}). With one on
 *  each axis it is how large one unit by one unit is, or, where the two are one
 *  scale, that scale. */
export function scaleOf(root: GoFishNode, n: GoFishNode): number | undefined {
  const box = n.dressedBox();
  if (box.textScale !== undefined) return box.textScale;
  if (box.arrangement?.springs) return undefined;
  const { x, y, one } = scalesOf(root, n);
  return one || y === undefined ? x : x === undefined ? y : x * y;
}

/** The scales a box found on x and on y that say how large something is, and
 *  whether they are one. */
export function scalesOf(
  root: GoFishNode,
  n: GoFishNode
): { x?: number; y?: number; one: boolean } {
  const [x, y] = fitsOf(root, n).map((f) => f?.sigma);
  const box = n.dressedBox();
  if (x !== undefined && y !== undefined && isTied(box))
    return { x, y, one: true };
  const said = (scale: number | undefined, axis: 0 | 1) =>
    scale !== undefined && saysSize(root, box, axis) ? scale : undefined;
  return { x: said(x, 0), y: said(y, 1), one: false };
}

/** The cost of the solve named `solve`, whose root is `top`. */
export const costOf = (top: GoFishNode, solve: string): Cost =>
  (solve === WHOLE ? undefined : top.dressedBox().costBox?.minimize) ??
  defaultCost();

/** Whether `n` is the box of a solve, which settles what is in it. */
export const isSolve = (n: GoFishNode): boolean =>
  n.costBox?.solve !== undefined;

/** The most pixels a row of the wrap `n` may take. */
export const roomOfWrap = (n: GoFishNode): number =>
  (n.wrapRequest && wrapWidth(n.wrapRequest.wrap)) ?? Infinity;

/** The box of an axis's label that wraps. It has room along the axis, which on
 *  y is for its height. */
export function labelBoxOf(label: GoFishNode): { room: number; tall: number } {
  const { dim, room } = label.axisLabel!;
  const [most, along] = [roomOfWrap(label), room!()];
  return dim === 0
    ? { room: Math.min(most, along), tall: Infinity }
    : { room: most, tall: along };
}

/** How wide each row of a laid-out text is. */
const textWidths = (n: GoFishNode): readonly number[] =>
  (n.renderData as { layout: { dims: { widths: number[] } } }).layout.dims
    .widths;

/** The box, its chrome included, of the chart or layer that is the root of
 *  the solve named `solve`. */
export function solveRoot(
  root: GoFishNode,
  solve: string
): GoFishNode | undefined {
  if (solve === WHOLE) return root;
  for (const n of breadthFirst(root))
    if (n.dressedBox().costBox?.solve === solve) return n;
  return undefined;
}

/** The size the root of the solve named `solve` was given on each axis. */
export function roomOfSolve(
  { child: root }: Finished,
  solve: string
): (number | undefined)[] {
  const top = solveRoot(root, solve);
  return top === undefined
    ? []
    : [givenTo(root, top, 0), givenTo(root, top, 1)];
}

/** The pixels past its room that only a finished layout knows: a chosen label
 *  past the mark it is put in, and what the graphic draws past the render's
 *  size, less the pixels its rows and boxes already say (`said`). */
const drawnPast = (
  root: GoFishNode,
  top: GoFishNode,
  warnings: readonly LayoutWarning[],
  said = 0
): number =>
  chosenPastMarks(top) +
  (top === root ? Math.max(0, overflowOf(warnings) - said) : 0);
