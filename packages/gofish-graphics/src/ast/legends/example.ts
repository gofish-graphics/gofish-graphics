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
 *  - a paint: the guide the block lists, in a column on the other side. Its
 *    colors are the link to the part: no line is drawn between them.
 */
import { GoFishNode } from "../_node";
import { layer as Layer } from "../graphicalOperators/layer";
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
import { holdsNode } from "../scaleScopes";
import { unitOf, unitVarNames, withUnits } from "../measure";
import {
  blockDir,
  blockNode,
  seat,
  type LegendBlock,
  type LegendParts,
} from "./elaborate";
import { amountText, bracket, drawn, heading } from "./members";
import {
  asGuide,
  listGuides,
  type Guide,
  type LegendSlot,
  type SlotOf,
} from "./guides";

type Row = Record<string, unknown>;

const SEAT_GAP = 6; // between a part and the guide seated on it
const TITLE_GAP = 14; // between the title of a block and what is under it
const compact = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumSignificantDigits: 3,
});

const rowsIn = (n: GoFishNode): Row[] => rowsOfDatum(n.datum) as Row[];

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

/** The parts of a block hung on an example ({@link LegendParts}): `block`'s
 *  example with a guide on each size it reads, the owner's other `guides`,
 *  listed, and the block's title. `top` is the top of the owner's frame.
 *
 *  In a block beside the plot the ring seats each part by the plot
 *  (`legendRings`). A block above or below has no plot beside it to stand
 *  on, so its parts are one row, their tops level, under the title. */
export async function exampleParts(args: {
  owner: GoFishNode;
  block: LegendBlock;
  guides: readonly Guide[];
  slotOf: SlotOf;
  top: "start" | "end";
  line: Straightline | undefined;
}): Promise<{ parts: LegendParts; mark: GoFishNode }> {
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
    // Left of the part it is on, its text ends there.
    const mirrored = (at.area || at.axis === 1) && !listLeft;
    const label = amountText(
      compact.format(at.value),
      stated ? slot.title : undefined,
      at.measure,
      mirrored ? "end" : "start"
    );
    const node = await drawn(
      at.area
        ? label
        : bracket({
            dim: at.axis,
            amount: at.value,
            column: at.column,
            fieldType: undefined,
            label,
            mirrored,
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
  const room = (await (Layer as any)(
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
  // The other guides, listed.
  const nodes = await listGuides(
    guides.filter(
      (g) => g.color !== undefined || !g.names.some((n) => columns.has(n))
    ),
    legendOf,
    line,
    seated
  );
  const parts: LegendParts = { example: room };
  if (nodes.length > 0)
    parts.list = await blockNode(nodes, listLeft ? "left" : "right", top);
  const titleNode = () => drawn(heading(block.title!, "subtitle"));
  const under = async (line: GoFishNode, node: GoFishNode) =>
    seat([line, node], { dir: "y", spacing: TITLE_GAP, align: "start", top });
  if (blockDir(block.side) === "x") {
    const row = await blockNode(Object.values(parts), block.side, top);
    return {
      parts: {
        list:
          block.title === undefined ? row : await under(await titleNode(), row),
      },
      mark: ex,
    };
  }
  if (block.title !== undefined) {
    // A hidden empty line of the title's font keeps its height free over
    // each part.
    const free = async () =>
      (await drawn(heading("", "subtitle"))).hidden() as GoFishNode;
    parts.example = await under(await free(), room);
    if (parts.list !== undefined)
      parts.list = await under(await free(), parts.list);
    parts.title = await titleNode();
  }
  return { parts, mark: ex };
}
