// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Rendering — /internals/core/rendering
// </gofish-wiki>

/**
 * What a finished layout costs (`cost.ts`): the terms of a solve charge for the
 * rows and boxes read off the laid-out tree, in pixels. It is the meaning of a
 * cost. The solver (`solver.ts`) charges for the same rows and boxes before
 * anything is laid out, and `bestFit.test.ts` compares the two.
 */
import { GoFishNode } from "../_node";
import type { GoFishAST } from "../_ast";
import type { LayoutWarning } from "../layoutWarnings";
import {
  parseLabelPosition,
  type LabelPlacement,
} from "../labels/labelPlacement";
import type { Extent } from "../extent";
import * as Pwl from "../solver/pwl";
import type { Charge, Cost, CostBox, CostRow } from "./cost";
import { defaultCost } from "./cost";
import { WHOLE, type Straightline } from "./firstFit";
import {
  collectLabelBoxes,
  inRootFrame,
  overflowOf,
  scoreLabels,
} from "./score";

/** How a node reads in rows, for the ones whose rows a cost charges for: a
 *  spread, or a wrapped text. */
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
  /** Whether it is a row of a wrapped spread. */
  ofWrap?: boolean;
  /** The spread its children are in, when there are blanks around it
   *  (`Slack.center()`). */
  content?: GoFishNode;
  /** Of a wrap: the names of its decisions, one for each place it can break
   *  at, and the most pixels its rows may take. */
  places?: readonly string[];
  room?: number;
  /** Of an axis's label: the room it has along the axis. */
  labelRoom?: () => number;
  /** Of a wrapped text: how wide each of its rows is. */
  widths?: () => readonly number[];
};

/** A label whose placement was chosen, with the mark it labels. */
export type ChosenLabel = {
  /** The label's node, and the stand-in for its mark beside it. */
  label: GoFishNode;
  stand: GoFishAST;
  target: GoFishNode;
  placement: LabelPlacement | "outline";
  offset: number;
  chosenBy: readonly { id: string; taken: number }[];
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
  const cost = costOf(top, solve);
  const total = cost.map(() => 0);
  const chargeRow = (row: CostRow) =>
    cost.forEach((t, i) => (total[i] += t.row?.(row) ?? 0));
  const chargeBox = (box: CostBox) =>
    cost.forEach((t, i) => (total[i] += t.box?.(box) ?? 0));

  /** Where a node's left edge is in the frame of the whole graphic. */
  const leftOf = (n: GoFishNode): number =>
    (n.parent === undefined
      ? 0
      : inRootFrame(n.parent as GoFishNode, [0, 0])[0]) + (n.dims[0].min ?? 0);

  /** The innermost box around a row that has a width. */
  type Room = { left: number; width: number };
  /** Charge for what is in `n`, a part of the box `within`. */
  const visit = (
    n: GoFishNode,
    room: Room,
    depth: number,
    within: GoFishNode | undefined
  ): void => {
    // A chart's box is the one its axes and its legend are around.
    const box = n.dressedBox();
    let inner = room;
    if (box !== within) {
      const width = givenTo(root, n, 0);
      if (width !== undefined) inner = { left: leftOf(n), width };
      const nested =
        n !== top &&
        box.costBox?.cost !== undefined &&
        box.costBox.solve !== solve;
      const scale = scaleOf(root, n);
      if (n === top || box.costBox !== undefined || scale !== undefined)
        chargeBox({
          width: sizeOf(n, 0),
          height: sizeOf(n, 1),
          room: width,
          tall: givenTo(root, n, 1),
          scale: nested ? undefined : scale,
          root: n === top,
          overlap: n === top ? overlapIn(root, top, warnings) : 0,
        });
      if (n === top) chargeRow(onlyRow(sizeOf(n, 0), width ?? Infinity));
      // Outside a solve only its box is seen.
      if (nested) return;
    }
    const { arrangement } = n;
    if (arrangement !== undefined && !isRowOfWrap(n)) {
      const { room: most = Infinity, labelRoom, widths } = arrangement;
      const start = Math.max(0, leftOf(n) - inner.left);
      if (labelRoom !== undefined) {
        // It is centered on what it labels, and has its own room along the
        // axis, whatever is around it.
        const along = labelRoom();
        const width = Math.min(most, n.axisLabel!.dim === 0 ? along : Infinity);
        inner = { left: leftOf(n), width };
      } else if (inner.width - start > most)
        inner = { left: leftOf(n), width: most };
      const rows =
        widths?.().map((width) => ({ width, gaps: 0, least: 0 })) ??
        (arrangement.dir === "column" ? n.children : [n]).map((r) =>
          sizesOfRow(r as GoFishNode)
        );
      const from = Math.max(0, leftOf(n) - inner.left);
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
      if (n.axisLabel?.dim === 1 && labelRoom !== undefined)
        chargeBox({
          width: sizeOf(n, 0),
          height: sizeOf(n, 1),
          room: undefined,
          tall: labelRoom(),
          scale: undefined,
          root: false,
          overlap: 0,
        });
    }
    const deeper = n.arrangement !== undefined && !isRowOfWrap(n) ? 1 : 0;
    // Of a ring of chrome, what it is around and its category labels: how many
    // ticks an axis draws is no matter of the cost.
    for (const [i, c] of n.children.entries())
      if (
        c instanceof GoFishNode &&
        (n._chromeRing !== true || i === 0 || c.axisLabel !== undefined)
      )
        visit(c, inner, depth + deeper, box);
  };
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
  visit(top, { left: 0, width: Infinity }, 0, undefined);

  let [order, rest] = [0, 0];
  for (const d of line.decisions) {
    if (d.solve !== solve || d.kind !== "bestFit") continue;
    if (d.wrap === undefined) order += d.taken;
    else rest += d.taken * d.wrap;
  }
  return [...total, order, rest];
}

export const sizeOf = (n: GoFishAST, axis: 0 | 1): number =>
  n.dims[axis].size ?? 0;

/** The size a box of the graphic `root` was given on an axis, if any. */
export function givenTo(
  root: GoFishNode,
  n: GoFishNode,
  axis: 0 | 1
): number | undefined {
  const box = n.dressedBox();
  const size = box.fixedSize(axis);
  if (typeof size === "number") return size;
  const canvas = root.tryGetRenderSession()?.canvas?.[axis];
  if (n === root && canvas !== undefined) return canvas;
  const share = box.shareOf(axis);
  if (share === undefined) return undefined;
  // What it holds may run past its share, so it is read off the scale.
  const scope = box.parent!.scopeOf(axis);
  const fit =
    scope.parent === undefined
      ? fitsOf(root, root)[axis]
      : fitsOf(root, scope)[axis];
  return fit === undefined ? sizeOf(box, axis) : Pwl.at(share, fit.sigma);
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
    const solve = session?.scopes?.fixedSolve(box, axis);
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
  (solve === WHOLE ? undefined : top.dressedBox().costBox?.cost) ??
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

/** Whether a spread is one row of a wrap, which charges for it. */
const isRowOfWrap = (n: GoFishNode): boolean =>
  n.arrangement?.dir === "row" && n.arrangement.ofWrap === true;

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
  const look = (n: GoFishNode): GoFishNode | undefined => {
    const { costBox } = n.dressedBox();
    if (costBox?.solve === solve && costBox.cost !== undefined) return n;
    for (const c of n.children) {
      const found = c instanceof GoFishNode ? look(c) : undefined;
      if (found !== undefined) return found;
    }
    return undefined;
  };
  return look(root);
}

/** What only a finished layout knows is past its room: labels over each other,
 *  a chosen label past the mark it is put in, and what the graphic draws past
 *  the render's size. */
function overlapIn(
  root: GoFishNode,
  top: GoFishNode,
  warnings: readonly LayoutWarning[]
): number {
  // The labels of an axis that wrap are charged for their room.
  const [area, pairs] = scoreLabels(
    collectLabelBoxes(top),
    (a, b) => a.wraps !== undefined && a.wraps === b.wraps
  );
  return (
    area +
    pairs +
    chosenPastMarks(root) +
    (top === root ? overflowOf(warnings) : 0)
  );
}

/** How far the labels whose placement was chosen run past the marks they are
 *  put in. */
export function chosenPastMarks(root: GoFishNode): number {
  let past = 0;
  for (const l of root.tryGetRenderSession()?.chosenLabels ?? []) {
    const axis = insetAxis(l.placement);
    if (axis === undefined) continue;
    const needed = (l.label.dims[axis].size ?? 0) + 2 * l.offset;
    past += Math.max(0, needed - (l.stand.dims[axis].size ?? 0));
  }
  return past;
}

/** The axis a label put in its mark is along, if it is put in it. */
export function insetAxis(
  placement: LabelPlacement | "outline"
): 0 | 1 | undefined {
  if (typeof placement !== "string" || placement === "outline")
    return undefined;
  if (placement === "center") return 0;
  const { side, edge } = parseLabelPosition(placement);
  if (side !== "inset") return undefined;
  return edge === "left" || edge === "right" ? 0 : 1;
}
