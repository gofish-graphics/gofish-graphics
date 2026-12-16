// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Legends — /internals/frontend/legends
// </gofish-wiki>

/**
 * What each `Legend` member draws (#1322), and where a field's legend is
 * stated. A member stands for an ordinary node over its field's scale,
 * made once the render has fixed the scale, so its rows read the scale and
 * add nothing to it (`legends/domainSource.ts`):
 *
 *  - `Legend.swatches()` is a chart of `domain(field)`: one item per
 *    value, a sample filled by the field beside the value's text.
 *  - `Legend.ramp()` is today's colorbar over the gradient
 *    (`legendColorbar`).
 *  - `Legend.bracket()` is a bracket of a round amount of a length scale
 *    (`lengthEntryNode`).
 *
 * `legend(field, member?)` is the node a field's legend is, for placing by
 * hand.
 */
import { GoFishNode } from "../_node";
import type { ColorUnit } from "../_node";
import type { Legend } from "../../families/legend";
import type { Scales, ScaleEntry } from "../scaleScopes";
import { chart, RenderableBuilder } from "../marks/chartBuilder";
import { spread } from "../graphicalOperators/spread";
import { Spread } from "../graphicalOperators/spread";
import { rect } from "../shapes/rect";
import { text } from "../shapes/text";
import { Text } from "../shapes/text";
import { DEFAULT_STYLE, DEFAULT_TONE } from "../roles";
import { LayerContext } from "../marks/markResult";
import { domainRows, expandLateNodes, lateNode, scaleAt } from "./domainSource";
import {
  legendColorbar,
  legendOrder,
  asLegendDraws,
  swatchSizeOf,
  lengthEntryNode,
  type LengthEntry,
} from "./elaborate";

/** What the `legend` part of a field's `scales` entry holds: no legend, a
 *  `Legend` member, or any node (a chart, a combinator, a builder). */
export type LegendSlot = false | Legend | RenderableBuilder | GoFishNode;

const ROW_GAP = 8; // between items in a column
const ITEM_GAP = 14; // between items in a row
const SWATCH_LABEL_GAP = 5; // between a sample and its text
const TITLE_GAP = 6; // between a title and the legend under it

/** Whether a slot is a `Legend` member, or left out (the default one),
 *  rather than a node to draw in the member's place. */
export const isLegendMember = (
  slot: LegendSlot | undefined
): slot is Legend | undefined =>
  slot === undefined ||
  (slot !== false &&
    !(slot instanceof GoFishNode) &&
    !(slot instanceof RenderableBuilder) &&
    typeof (slot as { kind?: unknown }).kind === "string");

/** The `legend` the nearest of `records` (nearest first) states for a
 *  field that answers to one of `names`, or undefined where none does. */
export function legendSlot(
  records: readonly (Scales | undefined)[],
  names: Iterable<string>
): LegendSlot | undefined {
  const keys = [...names];
  for (const scales of records) {
    if (typeof scales !== "object" || scales === null) continue;
    for (const key of keys) {
      const entry = (scales as Record<string, ScaleEntry | undefined>)[key];
      if (entry?.legend !== undefined) return entry.legend;
    }
  }
  return undefined;
}

/** The member a color scale's legend is by default: a ramp for a gradient,
 *  swatches for a palette. */
export const defaultColorMember = (unit: ColorUnit): Legend =>
  unit.scaleFn !== undefined ? { kind: "ramp" } : { kind: "swatches" };

/** The name a scale's rows are read under: the first column its values
 *  were read from, else the first name it answers to. Undefined for a
 *  scale of values read through a function, which no name reaches. */
const rowName = (unit: ColorUnit): string | undefined =>
  [...(unit.fields ?? [])][0] ?? [...(unit.names ?? [])][0];

/**
 * `Legend.swatches()` over the scale `unit`: a chart of `domain(name)`,
 * one row per value, in the order `owner` lays its series down the screen
 * when it does (`legendOrder`), else the scale's. Each item is the sample
 * (the member's `mark`, or a square filled by the field) and the value's
 * text, in the caption style and the muted tone. Spelled out, the default
 * is:
 *
 * ```js
 * chart(domain("species"), { axes: false })
 *   .flow(spread({ dir: "y", spacing: 8, alignment: "start" }))
 *   .mark(spread({ dir: "x", spacing: 5, alignment: "middle" }, [
 *     rect({ w: 10, h: 10, fill: "species" }),
 *     text({ text: "species", font: TextStyle("caption"), fill: Tone("muted") }),
 *   ]));
 * ```
 *
 * The square grows to show two tiles of a palette's coarsest pattern
 * (`swatchSizeOf`).
 */
async function swatchesNode(
  member: Extract<Legend, { kind: "swatches" }>,
  unit: ColorUnit,
  owner: GoFishNode,
  blockDir: "x" | "y"
): Promise<GoFishNode> {
  const name = rowName(unit);
  // A scale of values read through a function answers to no name, so its
  // rows are read under one of their own, and drawn through a function.
  const column = name ?? "value";
  const data = domainRows(
    column,
    legendOrder(unit, owner),
    name === undefined ? {} : unit
  );
  const size = swatchSizeOf(unit);
  const fill = name ?? ((d: Record<string, unknown>) => d.value);
  const sample =
    member.mark ?? rect({ w: size.w, h: size.h, fill: fill as any });
  const dir = member.dir ?? blockDir;
  return chart(data, { axes: false })
    .flow(
      spread({
        dir,
        spacing: dir === "y" ? ROW_GAP : ITEM_GAP,
        alignment: "start",
      })
    )
    .mark(
      spread({ dir: "x", spacing: SWATCH_LABEL_GAP, alignment: "middle" }, [
        sample,
        text({
          text: name ?? ((d: Record<string, unknown>) => String(d.value)),
          font: DEFAULT_STYLE.caption,
          fill: DEFAULT_TONE.muted,
        } as any),
      ]) as any
    )
    .withLayerContext(new LayerContext())
    .resolve();
}

/** `node` with `title` above it, start-aligned. */
async function titled(
  node: GoFishNode,
  title: string | false | undefined
): Promise<GoFishNode> {
  if (title === undefined || title === false) return node;
  return (await (Spread as any)(
    { dir: "y", spacing: TITLE_GAP, alignment: "start" },
    [
      Text({
        text: title,
        font: DEFAULT_STYLE.label,
        fill: DEFAULT_TONE.muted,
      }),
      node,
    ]
  )) as GoFishNode;
}

/** The node `member` draws for the color scale `unit`, which `owner`
 *  holds. `blockDir` is the direction of the legend block it sits in. */
export async function colorMemberNode(
  member: Legend,
  unit: ColorUnit,
  owner: GoFishNode,
  blockDir: "x" | "y"
): Promise<GoFishNode> {
  switch (member.kind) {
    case "swatches":
      if (unit.color === undefined)
        throw new Error(
          "[gofish] Legend.swatches() lists a discrete scale's values; " +
            "this field's scale is a gradient, whose legend is Legend.ramp()."
        );
      return titled(
        await swatchesNode(member, unit, owner, blockDir),
        member.title
      );
    case "ramp":
      if (unit.scaleFn === undefined)
        throw new Error(
          "[gofish] Legend.ramp() draws a gradient; this field's scale is a " +
            "palette, whose legend is Legend.swatches()."
        );
      // TODO(#1322): the ramp keeps today's colorbar body. As a chart of
      // `domain(field).sample(n)` with an ordinary axis it would need the
      // legend's position scale to be the color scale's domain, which a
      // node made after the keyed domains are built has no seat in; and
      // its pictures would change (endpoint ticks, pinned bands). It has
      // no `dir` yet: it is drawn vertical.
      return titled(
        await legendColorbar(unit.scaleFn, unit.domain!),
        member.title
      );
    case "bracket":
      throw new Error(
        "[gofish] Legend.bracket() draws a length scale; this field's scale " +
          "is a color."
      );
  }
}

/** The node `member` draws for a length scale: a bracket of the entry's
 *  amount (TODO(#1322): today's bracket body, not yet a chart of the
 *  scale). The member's `title` names the amount, as "20 fish"; `false`
 *  leaves the amount alone. */
export async function lengthMemberNode(
  member: Legend,
  entry: Omit<LengthEntry, "label"> & { inferred: string | undefined },
  fmt: (n: number) => string
): Promise<GoFishNode> {
  if (member.kind !== "bracket")
    throw new Error(
      `[gofish] Legend.${member.kind}() draws a color; a length with no ` +
        `origin is drawn as Legend.bracket().`
    );
  const title =
    member.title === false ? undefined : (member.title ?? entry.inferred);
  const amount = fmt(entry.amount);
  return lengthEntryNode({
    dim: entry.dim,
    amount: entry.amount,
    label: title === undefined ? amount : `${amount} ${title}`,
  });
}

/** A legend slot that is a node or a builder, as a node (bound where it
 *  is drawn, `bindIn`). */
export async function slotNode(
  slot: RenderableBuilder | GoFishNode
): Promise<GoFishNode> {
  return slot instanceof RenderableBuilder
    ? slot.withLayerContext(new LayerContext()).resolve()
    : slot;
}

/** `node`, made after the color pass, read in `owner`'s scopes: its
 *  stand-ins filled and its paints bound to the scales there (to `drawn`,
 *  the scale it is the legend of, where it is given, as a legend draws
 *  it: `asLegendDraws`). It is
 *  attached under `owner` while it reads them; the ring it is placed in
 *  attaches it for good. */
export async function bindIn(
  node: GoFishNode,
  owner: GoFishNode,
  drawn?: ColorUnit
): Promise<GoFishNode> {
  node.parent = owner;
  await expandLateNodes(node);
  node.bindLatePaints(drawn, drawn && asLegendDraws(drawn));
  return node;
}

/**
 * `legend(field, member?)`: the legend `field` would have, as a node to
 * place by hand (`.relate`, a `spread` beside the plot). It reads the
 * scale of the scope around it, as a chart of `domain(field)` does, and
 * draws `member`, by default the field's default member. Its name, set
 * with `.name()`, is a `.relate` operand.
 */
export function legend(field: string, member?: Legend): LegendBuilder {
  return new LegendBuilder(field, member);
}

/** What `legend(field, member?)` returns: a node that is made once the
 *  render fixes the scale it reads. */
export class LegendBuilder extends RenderableBuilder {
  constructor(
    private readonly field: string,
    private readonly member?: Legend,
    private readonly nodeName?: string,
    private readonly layerContext?: LayerContext
  ) {
    super();
  }

  /** Name the node, for `.relate(...)` on a layer around it. */
  name(name: string): LegendBuilder {
    return new LegendBuilder(this.field, this.member, name, this.layerContext);
  }

  async resolve(): Promise<GoFishNode> {
    const node = await lateNode(async (stand) => {
      const { unit, owner } = scaleAt(stand, this.field);
      return colorMemberNode(
        this.member ?? defaultColorMember(unit),
        unit,
        owner,
        "y"
      );
    });
    if (this.nodeName !== undefined) {
      node.name(this.nodeName);
      this.layerContext?.register(this.nodeName, node);
    }
    return node;
  }

  renderMeta() {
    return {
      axes: false as const,
      legend: undefined,
      coord: undefined,
      padding: undefined,
    };
  }
  usesPreviousLayerMarks(): boolean {
    return false;
  }
  withData(): RenderableBuilder {
    throw new Error("[gofish] legend(field) takes no data.");
  }
  withLayerContext(layerContext: LayerContext): LegendBuilder {
    return new LegendBuilder(
      this.field,
      this.member,
      this.nodeName,
      layerContext
    );
  }
  inScope(): RenderableBuilder {
    return this;
  }
}
