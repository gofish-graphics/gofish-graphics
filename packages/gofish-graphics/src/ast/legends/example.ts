// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Legends — /internals/frontend/legends
// </gofish-wiki>

/**
 * `legend: { example }` (#1322): a chart's guides hung on one example of
 * its mark. The example is the chart's mark drawn again over the rows of
 * one mark the plot drew (`GoFishNode._drawnMarks`), the first whose rows
 * hold the values of `where`, or the first of all. Each scale the example
 * reads has its guide on the part that reads it:
 *
 *  - a length (`h`, `w`): a bracket of the part's value, as long as the
 *    part, past the edge of the mark;
 *  - an area: its value's text, there too. TODO(#1322): a bracket across it;
 *  - a paint: the guide the block lists, in a column on the other side,
 *    with a leader to the part from the value's row, or from the guide.
 */
import { breadthFirst, GoFishNode, type ColorUnit } from "../_node";
import { layer as Layer } from "../graphicalOperators/layer";
import { Arrow } from "../graphicalOperators/arrow";
import { ref } from "../shapes/ref";
import { findLeastCommonAncestor, findPathToRoot, spacesAbove } from "../_ref";
import { Constraint } from "../constraints";
import { NodeOperand, slotOf } from "../constraints/shared";
import {
  getQuantity,
  getValue,
  getValueScale,
  isValue,
  sameValue,
} from "../data";
import { rowsOfDatum } from "../tooltip/content";
import type { Straightline } from "../choice/firstFit";
import { colorNames, holdsNode } from "../scaleScopes";
import { unitOf, unitVarNames, withUnits } from "../measure";
import { blockNode, seat, type LegendBlock } from "./elaborate";
import { bracket, drawn, guideText } from "./members";
import {
  asGuide,
  listGuides,
  type Guide,
  type LegendSlot,
  type SlotOf,
} from "./guides";

type Row = Record<string, unknown>;

const GUIDE_GAP = 48; // between the example and the guides beside it
const SEAT_GAP = 6; // between a part and the guide seated on it
const TITLE_GAP = 10; // between the block's title and the example
// TODO(#1322, #521): a leader of its own, with no head, in the muted tone.
const LEADER = {
  stroke: "gray",
  strokeWidth: 1,
  bow: 0,
  stretch: 0,
  padStart: 3,
  padEnd: 3,
};
const compact = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumSignificantDigits: 3,
});

const rowsIn = (n: GoFishNode): Row[] => rowsOfDatum(n.datum) as Row[];

/** The part of the example `unit` paints, whole: the node around every
 *  part it paints, outside any coordinate space (a part inside one has no
 *  box on the page, #975). */
function paintedBy(ex: GoFishNode, unit: ColorUnit): GoFishNode | undefined {
  const painted = [...breadthFirst(ex)].filter((n) =>
    n.paints.some(
      (p) => isValue(p as any) && colorNames(p).some((k) => unit.names?.has(k))
    )
  );
  if (painted.length === 0) return undefined;
  const around = painted.reduce(
    (a, b) => findLeastCommonAncestor(a, b) as GoFishNode
  );
  const path = findPathToRoot(around) as GoFishNode[];
  const inside = path.slice(0, path.indexOf(ex));
  return inside.filter((n) => n._space !== undefined).at(-1) ?? around;
}

/** The item of a color's `guide` drawn over the one value of the color that
 *  the example's `rows` hold, if they hold one. */
function rowOf(
  guide: GoFishNode,
  unit: ColorUnit,
  rows: readonly Row[]
): GoFishNode | undefined {
  const column = [...(unit.fields ?? [])][0];
  if (column === undefined) return undefined;
  const value = rows[0][column];
  if (!rows.every((r) => sameValue(r[column], value))) return undefined;
  return [...breadthFirst(guide)].find((n) => {
    const own = rowsIn(n);
    return own.length === 1 && sameValue(own[0][column], value);
  });
}

/** The mark of the plot whose rows all hold the values of `where`. */
const pickMark = (
  marks: readonly GoFishNode[],
  where: Record<string, unknown>
): GoFishNode => {
  const mark = marks.find((n) => {
    const rows = rowsIn(n);
    return (
      rows.length > 0 &&
      Object.entries(where).every(([k, v]) =>
        rows.every((r) => sameValue(r[k], v))
      )
    );
  });
  if (mark === undefined)
    throw new Error(
      `[gofish] legend: { example: { where: ${JSON.stringify(where)} } }: ` +
        `the chart draws no mark over rows that hold those values.`
    );
  return mark;
};

/** A size a field drives in the example: the part, the axis, the column
 *  and the measure it is read from, and the names of its unit. */
type SizePart = {
  part: GoFishNode;
  axis: 0 | 1;
  area: boolean;
  column: string;
  measure: string;
  names: string[];
  value: number;
};

/** Each column's first size in the example, outermost first. A part that
 *  never shows (an anchor of `.anchors`) has no size to read. A part inside
 *  a coordinate space has its size in the space's units, not in pixels of
 *  the page, so it is left out. A size may hold a multiple of its channel's
 *  value (`getValueScale`: a circle's box is `2r` wide), and an area's holds
 *  the value's square root. */
function sizeParts(ex: GoFishNode): SizePart[] {
  const out = new Map<string, SizePart>();
  const visit = (part: GoFishNode): void => {
    const shows = part.visibility() !== "none";
    for (const axis of shows ? ([0, 1] as const) : []) {
      const size = part.ownDims?.[axis]?.size;
      const q = isValue(size as any) ? getQuantity(size as any) : undefined;
      if (q === undefined) continue;
      const area = q.rootOf !== undefined;
      const { column: from, name: measure } = q.rootOf ?? q;
      const column = from ?? measure;
      if (column === undefined || out.has(column)) continue;
      const held = (getValue(size as any) as number) / getValueScale(size);
      out.set(column, {
        part,
        axis,
        area,
        column,
        measure: measure ?? column,
        names: [...unitVarNames(unitOf(q)), column],
        value: area ? held ** 2 : held,
      });
    }
    if (part._space === undefined)
      for (const c of part.children) if (c instanceof GoFishNode) visit(c);
  };
  visit(ex);
  return [...out.values()];
}

/** What a constraint outside every coordinate space can place `part` by: the
 *  outermost space inside `top` that draws it, since no translate reaches a
 *  mark through a transform, else the part itself. */
const placeable = (part: GoFishNode, top: GoFishNode): GoFishNode =>
  spacesAbove(part, top).at(-1) ?? part;

/** The example and the guides hung on it, as one node: `block`'s example,
 *  its title above it, a guide on each size it reads, and beside it the
 *  owner's other `guides`, listed. `top` is the top of the owner's frame. */
export async function exampleNode(args: {
  owner: GoFishNode;
  block: LegendBlock;
  guides: readonly Guide[];
  slotOf: SlotOf;
  top: "start" | "end";
  line: Straightline | undefined;
}): Promise<GoFishNode> {
  const { owner, block, guides, slotOf: legendOf, top, line } = args;
  const {
    where = {},
    w,
    h,
  } = typeof block.example === "object" ? block.example : {};
  if (owner._drawnMarks === undefined)
    throw new Error(
      "[gofish] legend: { example } draws a chart's own mark again, so it " +
        "is an option of that chart, chart(data, { legend: { example } }), " +
        "and not of a render or a layer."
    );
  const mark = pickMark(owner._drawnMarks.nodes, where);
  const rows = rowsIn(mark);
  const ex = await owner._drawnMarks.again(mark.datum);
  // The listed guides are on the side of the example away from the plot,
  // and the guides of its sizes on the other, or below it for a width.
  const listLeft = block.side === "left";

  const seated = new Set<LegendSlot>();
  const columns = new Set<string>();
  const seats: { node: GoFishNode; at: SizePart }[] = [];
  const sizes = withUnits(owner.getRenderSession().units!, () => sizeParts(ex));
  for (const at of sizes) {
    const slot = legendOf(at.names);
    if (slot === false) continue;
    const stated = !holdsNode(slot) && slot?.kind === "bracket";
    // A field that states another legend has it in the list, when one of
    // its scales is listed here, and no bracket.
    if (
      slot !== undefined &&
      !stated &&
      guides.some((g) => g.names.some((n) => at.names.includes(n)))
    )
      continue;
    columns.add(at.column);
    if (stated) seated.add(slot);
    const title = stated ? slot.title : undefined;
    const value = compact.format(at.value);
    const label =
      title === false
        ? value
        : title === undefined
          ? `${value} ${at.measure}`
          : `${title}: ${value}`;
    const node = await drawn(
      at.area
        ? guideText(label)
        : bracket({
            dim: at.axis,
            amount: at.value,
            column: at.column,
            fieldType: undefined,
            label,
            mirrored: at.axis === 1 && !listLeft,
          })
    );
    seats.push({ node: asGuide(node), at });
  }
  // A room stated is a chart with a size, and scales of its own for the
  // lengths the example names, which fill it.
  const scales = Object.fromEntries(
    sizes
      .filter((at) => !at.area)
      .map((at) => [at.names[0], { domain: "independent" }])
  );
  let room = (await (Layer as any)(
    w !== undefined || h !== undefined ? { w, h, scales } : {},
    [ex, ...seats.map((s) => s.node)]
  )) as GoFishNode;
  const inRoom = slotOf(room);
  // Each guide is level with its part and past the whole mark, or past the
  // guide seated there before it.
  const edge = { x: inRoom(ex), y: inRoom(ex) };
  await room.INTERNAL_relate(
    seats.flatMap(({ node, at }) => {
      const dir = at.axis === 0 && !at.area ? "y" : "x";
      const guide = inRoom(node);
      const before = dir === "y" ? top === "end" : !listLeft;
      const pair = before ? [guide, edge[dir]] : [edge[dir], guide];
      edge[dir] = guide;
      return [
        Constraint.distribute({ dir, spacing: SEAT_GAP }, pair),
        Constraint.align(
          { [dir === "x" ? "y" : "x"]: at.area ? "middle" : "start" } as any,
          [new NodeOperand(at.part), guide]
        ),
      ];
    })
  );
  if (block.title !== undefined) {
    const title = await drawn(guideText(block.title, "label"));
    room = await seat([title, room], {
      dir: "y",
      spacing: TITLE_GAP,
      align: "middle",
      top,
    });
  }

  // The other guides, each color's led to the part it paints.
  const leaders: { from: GoFishNode; to: GoFishNode }[] = [];
  const nodes = await listGuides(
    guides
      .filter(
        (g) => g.color !== undefined || !g.names.some((n) => columns.has(n))
      )
      .map((g) => ({
        ...g,
        draw: async (member) => {
          const node = await g.draw(member);
          const to = g.color && paintedBy(ex, g.color);
          if (to !== undefined)
            leaders.push({ from: rowOf(node, g.color!, rows) ?? node, to });
          return node;
        },
      })),
    legendOf,
    line,
    seated
  );
  if (nodes.length === 0) return room;
  const list = await blockNode(nodes, listLeft ? "left" : "right", top);
  const node = (await (Layer as any)({}, [room, list])) as GoFishNode;
  const at = slotOf(node);
  await node.INTERNAL_relate([
    Constraint.distribute(
      { dir: "x", spacing: GUIDE_GAP },
      listLeft ? [at(list), at(room)] : [at(room), at(list)]
    ),
    leaders.length === 0
      ? Constraint.align({ y: top }, [at(room), at(list)])
      : Constraint.align({ y: "middle" }, [
          new NodeOperand(placeable(leaders[0].to, node)),
          at(list),
        ]),
    // A leader is laid out after the solve, so it reads where the guide
    // and the part were placed.
    ...(await Promise.all(
      leaders.map(({ from, to }) =>
        (Arrow as any)(LEADER, [ref(from), ref(to)])
      )
    )),
  ]);
  return node;
}
