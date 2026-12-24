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
  /** The least size of its gaps, when they are loose (`atLeast(n)`). */
  loose?: number;
  /** Whether it is a row of a wrapped spread. */
  ofWrap?: boolean;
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

/** A laid-out result, as `runLayout` has it. */
export type Finished = {
  child: GoFishNode;
  warnings: readonly LayoutWarning[];
};

/** The cost of the solve named `solve` in a finished layout. A term of
 *  `cost` charges for each of its rows and boxes, and the last number is how
 *  many alternatives past the first its `bestFit` choices take. */
export function finishedCharge(
  { child: root, warnings }: Finished,
  line: Straightline,
  solve: string
): Charge {
  const top = solve === WHOLE ? root : solveRoot(root, solve);
  if (top === undefined) return [];
  const cost: Cost =
    top.costBox?.cost && solve !== WHOLE ? top.costBox.cost : defaultCost();
  const total = cost.map(() => 0);
  const chargeRow = (row: CostRow) =>
    cost.forEach((t, i) => (total[i] += t.row?.(row) ?? 0));
  const chargeBox = (box: CostBox) =>
    cost.forEach((t, i) => (total[i] += t.box?.(box) ?? 0));

  const session = root.tryGetRenderSession();
  const canvas = session?.canvas ?? [undefined, undefined];
  const sizeOf = (n: GoFishAST, axis: 0 | 1): number => n.dims[axis].size ?? 0;
  /** Where a node's left edge is in the frame of the whole graphic. */
  const leftOf = (n: GoFishNode): number =>
    (n.parent === undefined
      ? 0
      : inRootFrame(n.parent as GoFishNode, [0, 0])[0]) + (n.dims[0].min ?? 0);
  /** The size a box was given on an axis, if any. */
  const givenTo = (n: GoFishNode, axis: 0 | 1): number | undefined => {
    if (n === root && canvas[axis] !== undefined) return canvas[axis];
    const size = n.dressedBox().fixedSize(axis);
    return typeof size === "number" ? size : undefined;
  };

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
      const width = givenTo(n, 0);
      if (width !== undefined) inner = { left: leftOf(n), width };
      const nested =
        n !== top &&
        box.costBox?.cost !== undefined &&
        box.costBox.solve !== solve;
      const scale =
        scaleOf(box) ?? (n === root ? session?.rootScale : undefined);
      if (n === top || box.costBox !== undefined || scale !== undefined)
        chargeBox({
          width: sizeOf(n, 0),
          height: sizeOf(n, 1),
          room: width,
          tall: givenTo(n, 1),
          scale: nested ? undefined : scale,
          root: n === top,
          overlap: n === top ? overlapIn(root, top, warnings) : 0,
        });
      if (n === top) chargeRow(onlyRow(sizeOf(n, 0), width ?? Infinity));
      // Outside a solve only its box is seen.
      if (nested) return;
    }
    if (n.arrangement?.dir === "column") {
      let prev: unknown;
      n.children.forEach((child, i) => {
        const row: CostRow = {
          ...rowOf(child as GoFishNode, inner),
          depth: depth + 1,
          last: i === n.children.length - 1,
          prev,
        };
        chargeRow(row);
        prev = carries?.(row);
      });
    } else if (n.arrangement !== undefined && !isRowOfWrap(n))
      chargeRow({
        ...rowOf(n, inner),
        depth: depth + 1,
        last: true,
        prev: undefined,
      });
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
  /** Where a row ends in its room, with its loose gaps at their least. */
  const rowOf = (r: GoFishNode, room: Room) => {
    const loose = r.arrangement?.loose;
    const start = Math.max(0, leftOf(r) - room.left);
    if (loose === undefined)
      return { end: start + sizeOf(r, 0), room: room.width, gaps: 0, least: 0 };
    const gaps = r.children.length - 1;
    const words = r.children.reduce((sum, c) => sum + sizeOf(c, 0), 0);
    return {
      end: start + words + gaps * loose,
      room: room.width,
      gaps,
      least: gaps * loose,
    };
  };
  visit(top, { left: 0, width: canvas[0] ?? Infinity }, 0, undefined);

  const order = line.decisions.reduce(
    (sum, d) =>
      d.solve === solve && d.kind === "bestFit" && !d.wrap
        ? sum + d.taken
        : sum,
    0
  );
  return [...total, order];

  /** The scale a node found for its content: pixels for one unit of its data or
   *  one `fr`. With one on each axis it is how large one unit by one unit is,
   *  or, where the two are one scale, that scale. */
  function scaleOf(n: GoFishNode): number | undefined {
    if (n.textScale !== undefined) return n.textScale;
    const scopes = session?.scopes;
    const [x, y] = ([0, 1] as const).map(
      (axis) => scopes?.fixedSolve(n, axis)?.solution.sigma
    );
    return bothScales(x, y);
  }
}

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
function solveRoot(root: GoFishNode, solve: string): GoFishNode | undefined {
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
  const [area, pairs] = scoreLabels(collectLabelBoxes(top));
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
