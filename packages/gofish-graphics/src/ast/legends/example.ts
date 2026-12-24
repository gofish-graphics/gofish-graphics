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
 *  - an area: its value's text there, as a swatch has. TODO(#1322): a
 *    bracket across it;
 *  - a paint: the guide the block lists. Its colors are the link to the
 *    part: no line is drawn between them.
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
import { rowObjectsOf } from "../rowTable";
import { rowsOfDatum } from "../tooltip/content";
import type { Straightline } from "../choice/firstFit";
import { holdsNode } from "../scaleScopes";
import { unitOf, unitVarNames, withUnits } from "../measure";
import { listNode, underTitle, type LegendBlock } from "./elaborate";
import {
  amountText,
  bracket,
  drawn,
  MEMBER_TITLE_GAP,
  titleText,
} from "./members";
import {
  asGuide,
  listGuides,
  type Guide,
  type LegendSlot,
  type SlotOf,
} from "./guides";

type Row = Record<string, unknown>;

const SEAT_GAP = 6; // between a part and the guide seated on it
const compact = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumSignificantDigits: 3,
});

/** The datum of the mark of the plot whose rows all hold the values of
 *  `where`. A node that holds several rows is a mark for each. */
const pickMark = (
  nodes: readonly GoFishNode[],
  where: Record<string, unknown>
): unknown => {
  for (const node of nodes)
    for (let row = 0; row < node.rowCount; row++) {
      const datum = node.rowDatum(row);
      const rows = rowObjectsOf(rowsOfDatum(datum) as Row[]);
      if (
        rows.length > 0 &&
        Object.entries(where).every(([k, v]) =>
          rows.every((r) => sameValue(r[k], v))
        )
      )
        return datum;
    }
  throw new Error(
    `[gofish] legend: { example: { where: ${JSON.stringify(where)} } }: ` +
      `the chart draws no mark over rows that hold those values.`
  );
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

/** A block hung on an example, without its title: `block`'s example with a
 *  guide on each size it reads, and beside it the owner's other `guides`,
 *  listed. `top` is the top of the owner's frame. */
export async function exampleNode(args: {
  owner: GoFishNode;
  block: LegendBlock;
  guides: readonly Guide[];
  slotOf: SlotOf;
  top: "start" | "end";
  line: Straightline | undefined;
}): Promise<GoFishNode> {
  const { owner, block, guides, slotOf: legendOf, top, line } = args;
  const { where = {} } = typeof block.example === "object" ? block.example : {};
  if (owner._drawnMarks === undefined)
    throw new Error(
      "[gofish] legend: { example } draws a chart's own mark again, so it " +
        "is an option of that chart, chart(data, { legend: { example } }), " +
        "and not of a render or a layer."
    );
  const ex = await owner._drawnMarks.again(
    pickMark(owner._drawnMarks.nodes, where)
  );
  const seated = new Set<LegendSlot>();
  const columns = new Set<string>();
  const seats: { node: GoFishNode; at: SizePart }[] = [];
  const headings: GoFishNode[] = [];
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
    const amount = compact.format(at.value);
    const title = stated ? slot.title : undefined;
    // An area is read as a swatch is: its title is above the example, and
    // the amount beside the mark. A length has both beside its bracket.
    const above = at.area && typeof title === "string";
    if (above) headings.push(await drawn(titleText(title)));
    const label = amountText(amount, above ? false : title, at.measure);
    const node = await drawn(
      at.area
        ? label
        : bracket({
            dim: at.axis,
            amount: at.value,
            column: at.column,
            fieldType: undefined,
            label,
          })
    );
    seats.push({ node: asGuide(node), at });
  }
  const read = (await (Layer as any)([
    ex,
    ...seats.map((s) => s.node),
  ])) as GoFishNode;
  const inRead = slotOf(read);
  // Each guide is level with its part and past the whole mark, right of it
  // or, for a width, below it, or past the guide seated there before it.
  const edge = { x: inRead(ex), y: inRead(ex) };
  await read.INTERNAL_relate(
    seats.flatMap(({ node, at }) => {
      const dir = at.axis === 0 && !at.area ? "y" : "x";
      const guide = inRead(node);
      const before = dir === "y" && top === "end";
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
  const example = await headings.reduceRight(
    async (body, title) => underTitle(title, await body, top, MEMBER_TITLE_GAP),
    Promise.resolve(read)
  );
  return listNode([...nodes, example], block.side, top);
}
