// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Legends — /internals/frontend/legends
// </gofish-wiki>

/**
 * The step of the render that makes guides from the final domains (#1322).
 * It fills every stand-in the figure holds (`chart(domain(f))`,
 * `legend(f)`), then makes the legend block of each node that owns color
 * scales, and of the render root, which also owns the length scales. It
 * runs before axes are assigned, so a guide is an ordinary node from then
 * on: it draws its own axes, and it is laid out as any node is.
 */
import { createMark } from "../withGoFish";
import { tickStep } from "d3-array";
import { Frontend } from "gofish-ir";
import { breadthFirst, GoFishNode, type ColorUnit } from "../_node";
import type { Legend } from "../../families/legend";
import type { KeyedDomains } from "../keyedDomains";
import { statedEntry, type Scales } from "../scaleScopes";
import { spaceTitle, spaceUnit } from "../underlyingSpace";
import { width } from "../../util/interval";
import { fmtNum } from "../elaborationUtils";
import { RenderableBuilder } from "../marks/chartBuilder";
import { orientSide, wrapperDirection } from "../axisDirection";
import { paintedMarks, type PaintedMarks } from "./samples";
import { colorRead, expandLateNodes, lateNode, scaleAt } from "./domainSource";
import { bracket, colorGuide, drawn, guideText, slotNode } from "./members";
import { blockDir, blockNode, type LegendBlock } from "./elaborate";
import { exampleNode } from "./example";

/** What the `legend` part of a field's `scales` entry holds: no legend, a
 *  `Legend` member, or any node (a chart, a combinator, a builder). */
export type LegendSlot = false | Legend | RenderableBuilder | GoFishNode;

const isNode = (slot: LegendSlot): slot is RenderableBuilder | GoFishNode =>
  slot instanceof GoFishNode || slot instanceof RenderableBuilder;

/** The `legend` stated for the field that answers to one of `names`. */
export type SlotOf = (names: Iterable<string>) => LegendSlot | undefined;

/** Reads `legend` from the `scales` records around `owner`, nearest first,
 *  the render root's own (`rootScales`) last. */
const slotsAround =
  (owner: GoFishNode, rootScales: Scales | undefined): SlotOf =>
  (names) => {
    const keys = [...names];
    const records: (Scales | undefined)[] = [];
    for (let n: GoFishNode | undefined = owner; n; n = n.parent)
      records.push(n._scales);
    for (const scales of [...records, rootScales]) {
      const stated = statedEntry(scales, keys, "legend");
      if (stated === undefined) continue;
      const slot = stated.entry.legend as LegendSlot;
      // A member is checked against its family's table (#1011).
      if (slot !== false && !isNode(slot))
        Frontend.checkStrategy("Legend", slot, `scales.${stated.name}.legend`);
      return slot;
    }
    return undefined;
  };

/** The guide of one scale with no place in the plot. */
export type Guide = {
  /** The names its field answers to as a key of `scales`. */
  names: readonly string[];
  kind: "color" | "length";
  color?: ColorUnit;
  /** Whether it is drawn where its field states no legend. */
  byDefault: boolean;
  /** The node a member draws, by default its scale kind's. */
  draw: (member: Legend | undefined) => Promise<GoFishNode>;
};

/** Whether `member` draws a scale of `kind`. */
const drawsKind = (member: Legend, kind: Guide["kind"]): boolean =>
  (member.kind === "bracket") === (kind === "length");

/**
 * The legends of `guides`, one node each. A field states at most one
 * legend: with nothing stated, each of its scales draws its default; a
 * member draws the field's scale of its kind; a node is drawn once; and
 * `false` draws none. A member with no scale of its kind to draw is an
 * error. `seated` holds the slots an example has drawn already.
 */
export async function listGuides(
  guides: readonly Guide[],
  slotOf: SlotOf,
  seated: ReadonlySet<LegendSlot> = new Set()
): Promise<GoFishNode[]> {
  const nodes: GoFishNode[] = [];
  const met = new Set(seated);
  const unmet = new Map<Legend, string>();
  for (const g of guides) {
    const slot = slotOf(g.names);
    if (slot === false) continue;
    if (slot === undefined) {
      if (g.byDefault) nodes.push(await g.draw(undefined));
    } else if (isNode(slot)) {
      if (!met.has(slot)) nodes.push(await slotNode(slot));
      met.add(slot);
    } else if (drawsKind(slot, g.kind)) {
      nodes.push(await g.draw(slot));
      met.add(slot);
    } else unmet.set(slot, g.names[0]);
  }
  for (const [member, name] of unmet)
    if (!met.has(member))
      throw new Error(
        `[gofish] scales.${name}.legend: Legend.${member.kind}() draws ` +
          `${member.kind === "bracket" ? "a length that has no axis" : "a color"}, ` +
          `and no such scale is read from "${name}" here.`
      );
  return nodes;
}

/** The guides of the length scales the render root maps. By default one is
 *  drawn where the root draws that dim's axes (`axisOn`), since it stands
 *  in for the axis. It is a bracket of a round amount near a quarter of the
 *  scale's width. */
const lengthGuides = (
  root: GoFishNode,
  keyed: KeyedDomains,
  axisOn: (dim: 0 | 1) => boolean
): Guide[] =>
  ([0, 1] as const).flatMap((dim) =>
    keyed.lengthScales(root, dim).map(({ interval, space, names }): Guide => {
      const column = names[0] ?? "value";
      const w = width(interval);
      const amount = w > 0 ? tickStep(0, w, 4) : 0;
      return {
        names: [...names, ...(spaceUnit(space)?.titles ?? [])],
        kind: "length",
        byDefault: axisOn(dim),
        draw: (member) => {
          const title = member?.title ?? spaceTitle(space);
          return drawn(
            bracket({
              dim,
              amount,
              column,
              fieldType: keyed.columnType(root, column),
              label: title ? `${fmtNum(amount)} ${title}` : fmtNum(amount),
            })
          );
        },
      };
    })
  );

/** Whether a color scale has anything for a legend to show: keys, or a
 *  gradient's extent, over a domain that came from data (a scale of only
 *  values of a unit written by hand, `Tone("muted")`, gets no legend). */
const showsColors = (scale: ColorUnit): boolean =>
  scale.declared !== true &&
  ((scale.color !== undefined && scale.color.size > 0) ||
    scale.scaleFn !== undefined);

/** The guides of the color scales `owner` owns, in first-seen order. */
const colorGuides = (
  owner: GoFishNode,
  dir: "x" | "y",
  painted: PaintedMarks
): Guide[] =>
  owner
    .ownColorScales()
    .filter(showsColors)
    .map((unit) => ({
      names: [...(unit.names ?? [])],
      kind: "color",
      color: unit,
      byDefault: unit.handPlaced !== true,
      draw: (member) =>
        colorGuide(
          member,
          colorRead(unit, owner),
          dir,
          painted.get(unit) ?? []
        ),
    }));

/** A legend block, made and not yet placed beside its owner. */
export type MadeBlock = {
  owner: GoFishNode;
  node: GoFishNode;
  block: LegendBlock;
};

/**
 * Make every guide of the figure (see the top of this file). `blockOf`
 * reads a node's `legend` option: where its block goes, or `false`. Returns
 * whether the tree changed, the blocks to place, and the fields a color
 * legend shows. A block's node is parented to its owner, whose scales it is
 * drawn with, until chrome elaboration seats it.
 */
export async function makeGuides(args: {
  root: GoFishNode;
  blockOf: (node: GoFishNode) => LegendBlock | false;
  keyed: KeyedDomains;
  axisOn: (dim: 0 | 1) => boolean;
  rootScales: Scales | undefined;
}): Promise<{
  filled: boolean;
  blocks: MadeBlock[];
  fields: ReadonlySet<string>;
}> {
  const { root, blockOf, keyed, axisOn, rootScales } = args;
  // Read before any guide is made, so a guide's marks are none of them.
  const painted = paintedMarks(root);
  const filled = await expandLateNodes(root, painted);
  const blocks: MadeBlock[] = [];
  const fields = new Set<string>();
  // The render's `legend: false` turns every block off. TODO(#1322):
  // whether panels that own one scale share one legend, and a nested
  // chart's `legend: false` for a scale the root owns.
  const owners = blockOf(root) === false ? [] : [...breadthFirst(root)];
  for (const owner of owners) {
    const block = blockOf(owner);
    if (block === false) continue;
    const guides = [
      ...(owner === root ? lengthGuides(root, keyed, axisOn) : []),
      ...colorGuides(owner, blockDir(block.side), painted),
    ];
    if (guides.length === 0 && block.example === undefined) continue;
    const slotOf = slotsAround(owner, rootScales);
    for (const g of guides)
      if (g.color !== undefined && slotOf(g.names) !== false)
        for (const f of g.color.fields ?? []) fields.add(f);
    const top = orientSide<"start" | "end">("start", wrapperDirection(owner));
    let node: GoFishNode;
    if (block.example !== undefined)
      node = await exampleNode({ owner, block, guides, slotOf, top });
    else {
      const nodes = await listGuides(guides, slotOf);
      if (nodes.length === 0) continue;
      if (block.title !== undefined)
        nodes.unshift(await drawn(guideText(block.title, "label")));
      node = await blockNode(nodes, block.side, top);
    }
    node.parent = owner;
    await expandLateNodes(node, painted);
    blocks.push({ owner, node, block });
  }
  return { filled, blocks, fields };
}

const legendMark = createMark(
  ({ field, legend: member }: { field: string; legend?: Legend }) =>
    lateNode(async (stand, painted) => {
      const read = scaleAt(stand, field);
      // TODO(#1322): legend(field) of a length.
      if (read.color === undefined)
        throw new Error(
          `[gofish] legend("${field}") draws a color's legend, and no mark ` +
            `around it is colored by "${field}".`
        );
      read.color.handPlaced = true;
      return colorGuide(member, read, "y", painted.get(read.color) ?? []);
    }),
  undefined,
  "legend"
);

/**
 * `legend(field, legend?)`: the field's legend as a node to place by hand
 * (`.relate`, a `spread` beside the plot): the member given, by default the one the
 * field's scale draws. It is the field's one legend, so the chart's block
 * does not draw it again.
 */
export const legend = (field: string, member?: Legend) =>
  legendMark({ field, legend: member });
