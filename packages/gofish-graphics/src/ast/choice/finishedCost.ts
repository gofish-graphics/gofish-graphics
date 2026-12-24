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
import * as Pwl from "../solver/pwl";
import type { LayoutWarning } from "../layoutWarnings";
import { chosenPastMarks } from "./chosenLabel";
import type { Extent } from "../extent";
import type { Charge, Cost, CostBox, CostRow, Score } from "./cost";
import { defaultCost, FITS } from "./cost";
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

/** What each term of `cost` charges for the rows and boxes under `top` in a
 *  finished layout. Of a solve inside it only the box is charged for. */
function chargesOf(
  { child: root, warnings }: Finished,
  top: GoFishNode,
  cost: Cost
): number[] {
  const total = cost.map(() => 0);
  const chargeRow = (row: CostRow) =>
    cost.forEach((t, i) => (total[i] += t.row?.(row) ?? 0));
  const chargeBox = (box: CostBox) =>
    cost.forEach((t, i) => (total[i] += t.box?.(box) ?? 0));

  /** The innermost box around a row that has a width. */
  type Room = { left: number; width: number };
  /** Charge for what is in `n`, a part of the box `within`. `scaled` is whether
   *  it is in a part of a wrap that grows with a scale, which is charged for
   *  already, so no scale in it is one more. */
  const visit = (
    n: GoFishNode,
    room: Room,
    depth: number,
    within: GoFishNode | undefined,
    scaled: boolean
  ): void => {
    // A chart's box is the one its axes and its legend are around.
    const box = n.dressedBox();
    let inner = room;
    if (box !== within) {
      const plot = plotGivenTo(root, n, 0);
      if (plot !== undefined)
        inner = { left: edgeInRoot(box, 0, "min"), width: plot };
      const nested = n !== top && isSolve(box);
      // Its size is with its chrome, so its room is too.
      const [width, tall] = ([0, 1] as const).map((axis) => {
        const px = plotGivenTo(root, n, axis);
        return px === undefined ? undefined : px + chromeOf(n, axis);
      });
      const scale = scaled ? undefined : scaleOf(root, n);
      // The pixels its size is past its room by.
      const said =
        Math.max(0, sizeOf(n, 0) - (width ?? Infinity)) +
        Math.max(0, sizeOf(n, 1) - (tall ?? Infinity));
      if (n === top || box.costBox !== undefined || scale !== undefined)
        chargeBox({
          width: sizeOf(n, 0),
          height: sizeOf(n, 1),
          room: width,
          tall,
          scale: nested ? undefined : scale,
          root: n === top,
          past: n === top ? drawnPast(root, top, warnings, said) : 0,
          overlap: n === top ? overlapOf(collectLabelBoxes(top)) : 0,
        });
      if (n === top) chargeRow(onlyRow(sizeOf(n, 0), width ?? Infinity));
      // Outside a solve only its box is seen.
      if (nested) return;
    }
    const rows = rowsOf(n);
    if (rows !== undefined) {
      const left = edgeInRoot(n, 0, "min");
      const label = n.axisLabel?.room === undefined ? undefined : labelBoxOf(n);
      const most = roomOfWrap(n);
      // An axis's label is centered on what it labels, and has its own room
      // along the axis, whatever is around it.
      if (label !== undefined) inner = { left: left, width: label.room };
      else if (inner.width - Math.max(0, left - inner.left) > most)
        inner = { left: left, width: most };
      const from = Math.max(0, left - inner.left);
      let prev: unknown;
      rows.forEach(({ width, gaps, least }, i) => {
        const row: CostRow = {
          end: from + width,
          room: inner.width,
          gaps,
          least,
          depth: depth + 1,
          last: i === rows.length - 1,
          prev,
        };
        chargeRow(row);
        prev = carries?.(row);
      });
      if (label !== undefined && label.tall !== Infinity)
        chargeBox({
          width: sizeOf(n, 0),
          height: sizeOf(n, 1),
          room: undefined,
          tall: label.tall,
          scale: undefined,
          root: false,
          past: 0,
          overlap: 0,
        });
    }
    const deeper = rows === undefined ? 0 : 1;
    // Of a ring of chrome, what it is around and its category labels: how many
    // ticks an axis draws is no matter of the cost.
    for (const [i, c] of n.children.entries())
      if (
        c instanceof GoFishNode &&
        (n._chromeRing !== true || i === 0 || c.axisLabel !== undefined)
      )
        visit(c, inner, depth + deeper, box, scaled || grows(c));
  };
  const growing = growingParts(root);
  const grows = (n: GoFishNode) => growing.has(n.dressedBox());
  const carries = cost.find((t) => t.carry !== undefined)?.carry;
  /** How wide a row is with its loose gaps at their least, and how many of
   *  them it has. */
  const sizesOfRow = (r: GoFishNode) => {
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
  };
  /** The rows of a node that reads in rows. */
  const rowsOf = (n: GoFishNode) => {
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
  };
  visit(top, { left: 0, width: Infinity }, 0, undefined, false);
  return total;
}

/** What a node claims on an axis, where that grows with the scale of the box
 *  around it, whatever sizes it: data, an `fr`, or its room. */
export const claimInScale = (
  n: GoFishNode,
  axis: 0 | 1
): Pwl.Value | undefined => {
  const claim = n.resolveExtent()[axis]?.width;
  return claim === undefined || Pwl.isConstant(claim) ? undefined : claim;
};

/** The parts of the wraps of a graphic that grow with the scale around them. */
const growingParts = (root: GoFishNode): Set<GoFishAST> =>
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
  );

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

/** The scale a box found for its content: pixels for one unit of its data or
 *  one `fr`. With one on each axis it is how large one unit by one unit is,
 *  or, where the two are one scale, that scale. */
export function scaleOf(root: GoFishNode, n: GoFishNode): number | undefined {
  const box = n.dressedBox();
  if (box.textScale !== undefined) return box.textScale;
  if (box.arrangement?.springs) return undefined;
  const [x, y] = fitsOf(root, n);
  return bothScales(x?.sigma, y?.sigma);
}

/** The cost of the solve named `solve`, whose root is `top`. */
export const costOf = (top: GoFishNode, solve: string): Cost =>
  (solve === WHOLE ? undefined : top.dressedBox().costBox?.minimize) ??
  defaultCost();

/** The row a whole solve is. */
const onlyRow = (end: number, room: number): CostRow => ({
  end,
  room,
  gaps: 0,
  least: 0,
  depth: 0,
  last: true,
  prev: undefined,
});

/** Whether a cost charges for the box of `n`: a chart's or a layer's, or one
 *  that finds a scale. */
export const isCharged = (root: GoFishNode, n: GoFishNode): boolean =>
  n.dressedBox().costBox !== undefined || scaleOf(root, n) !== undefined;

/** Whether `n` is the box of a solve. The solve around it sees no more of it
 *  than its box. */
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

/** One number for the scales of a box on x and y. */
export const bothScales = (
  x: number | undefined,
  y: number | undefined
): number | undefined =>
  x === undefined
    ? y
    : y === undefined || Math.abs(x - y) < 1e-9 * Math.abs(x)
      ? x
      : x * y;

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
 *  size, less the pixels its own size already says (`said`). */
const drawnPast = (
  root: GoFishNode,
  top: GoFishNode,
  warnings: readonly LayoutWarning[],
  said = 0
): number =>
  chosenPastMarks(top) +
  (top === root ? Math.max(0, overflowOf(warnings) - said) : 0);
