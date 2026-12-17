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
 *  - `Legend.ramp()` is a strip of the rows of `domain(field).sample(40)`
 *    beside a chart of its ticks, `domain(field).ticks(5)`.
 *  - `Legend.bracket()` is a chart of one round amount of a length scale,
 *    drawn as a bracket of that length through the scale.
 *
 * A member is made by the render's legend step with the scale in hand, so
 * it reads its rows off that scale with the reading `domain(field)` uses
 * (`DomainSource`), and needs no name for it.
 *
 * `legend(field, member?)` is the node a field's legend is, for placing by
 * hand.
 */
import { Frontend } from "gofish-ir";
import { GoFishNode } from "../_node";
import type { ColorUnit } from "../_node";
import type { Bracket, Legend } from "../../families/legend";
import { statedEntry, type Scales } from "../scaleScopes";
import { chart, RenderableBuilder } from "../marks/chartBuilder";
import { layer, rect } from "../marks/chart";
import { spread } from "../graphicalOperators/spread";
import { Spread } from "../graphicalOperators/spread";
import { scatter } from "../graphicalOperators/scatter";
import { text } from "../shapes/text";
import { Constraint } from "../constraints";
import { fmtNum } from "../elaborationUtils";
import { DEFAULT_STYLE, DEFAULT_TONE } from "../roles";
import { LayerContext } from "../marks/markResult";
import {
  colorRead,
  DomainSource,
  domainRows,
  expandLateNodes,
  lateNode,
  scaleAt,
} from "./domainSource";
import type { ColumnType } from "../schema";
import { tickStep } from "d3-array";
import { AXIS_COLOR, TICK_LEN } from "../axes/elaborate";
import { legendOrder, swatchPaint, swatchSizeOf, titleText } from "./elaborate";

/** What the `legend` part of a field's `scales` entry holds: no legend, a
 *  `Legend` member, or any node (a chart, a combinator, a builder). */
export type LegendSlot = false | Legend | RenderableBuilder | GoFishNode;

const ROW_GAP = 8; // between items in a column
const ITEM_GAP = 14; // between items in a row
const SWATCH_LABEL_GAP = 5; // between a sample and its text
const MEMBER_TITLE_GAP = 6; // between a member's title and the legend under it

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
    const stated = statedEntry(scales, keys, "legend");
    if (stated === undefined) continue;
    const { legend } = stated.entry;
    // A member is checked against its family's table (#1011).
    if (legend !== false && isLegendMember(legend))
      Frontend.checkStrategy("Legend", legend, `scales.${stated.name}.legend`);
    return legend;
  }
  return undefined;
}

/** The member a color scale's legend is by default: a ramp for a gradient,
 *  swatches for a palette. */
export const defaultColorMember = (unit: ColorUnit): Legend =>
  unit.scaleFn !== undefined ? { kind: "ramp" } : { kind: "swatches" };

/** The member a color scale's legend draws for what its field's `scales`
 *  entry states: the member stated, or the default where none is, or where
 *  it is a length's (`Legend.bracket()`), which the field's length draws
 *  when the field drives one too. */
export const colorMember = (stated: Legend | undefined, unit: ColorUnit) =>
  stated === undefined || stated.kind === "bracket"
    ? defaultColorMember(unit)
    : stated;

/** The member a length's legend draws for what its field's `scales` entry
 *  states: the `Legend.bracket()` stated, else the default one, also where
 *  a color's member is stated, which the field's color draws when the
 *  field drives one too. */
export const lengthMember = (stated: Legend | undefined): Bracket =>
  stated?.kind === "bracket" ? stated : { kind: "bracket" };

/** The name a scale's rows are read under: the first column its values
 *  were read from, else the first name it answers to. Undefined for a
 *  scale of values read through a function, which no name reaches. */
export const rowName = (unit: ColorUnit): string | undefined =>
  [...(unit.fields ?? [])][0] ?? [...(unit.names ?? [])][0];

/** One row per value of the scale `unit`, under its name (`rowName`) and
 *  typed as its column. A scale of values read through a function answers
 *  to no name, so its rows are read under one of their own, `"value"`, and
 *  drawn through a function. */
const rowsOf = (unit: ColorUnit, values: readonly unknown[]) => {
  const name = rowName(unit);
  return domainRows(
    name ?? "value",
    values,
    name === undefined ? undefined : unit.fieldType
  );
};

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
  const data = rowsOf(unit, legendOrder(unit, owner));
  const size = swatchSizeOf(unit);
  // A palette of patterns fills each sample with its value's pattern
  // anchored to the sample's box (`swatchPaint`); any other is filled by
  // the field, through the scale.
  const fill =
    (unit.patterns?.size ?? 0) > 0
      ? (d: Record<string, unknown>) => swatchPaint(unit, d[column])
      : (name ?? ((d: Record<string, unknown>) => d.value));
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
    { dir: "y", spacing: MEMBER_TITLE_GAP, alignment: "start" },
    [titleText(title), node]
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
      return titled(
        await rampNode(unit, owner, member.dir ?? "y"),
        member.title
      );
    case "bracket":
      throw new Error(
        "[gofish] Legend.bracket() draws a length scale; this field's scale " +
          "is a color."
      );
  }
}

// The ramp's strip and ticks.
const RAMP_LENGTH = 120; // along the strip
const RAMP_WIDTH = 14; // across it
const RAMP_SAMPLES = 40; // ≈3 px apart: reads smooth
const RAMP_OVERLAP = 1; // px each sample overhangs the next: no seam
const RAMP_TICKS = 5;
const TICK_LABEL_GAP = 4;

/**
 * `Legend.ramp()` over the gradient `unit`, which `owner` holds: a strip of
 * samples of the scale and the scale's ticks beside it, two charts of the
 * rows `domain(field)` reads, in a spread across the strip, so they share
 * the position along it, which runs over the scale's domain. `dir` is the
 * direction the strip runs: `"y"`, up the screen with its ticks on its
 * right, or `"x"`, with its ticks below. Spelled out, the vertical one is:
 *
 * ```js
 * spread({ dir: "x", h: 120, spacing: 0, alignment: "start" }, [
 *   chart(domain("count").sample(40), { axes: false })
 *     .flow(scatter({ y: "count" }))
 *     .mark(rect({ w: 14, h: 4, fill: "count" })),
 *   chart(domain("count").ticks(5), { axes: false })
 *     .flow(scatter({ y: "count" }))
 *     .mark(spread({ dir: "x", spacing: 4, alignment: "middle" }, [
 *       rect({ w: 4, h: 1, fill: Tone("muted") }),
 *       text({ text: "count", font: TextStyle("caption"), fill: Tone("muted") }),
 *     ])),
 * ]);
 * ```
 *
 * The ticks are the scale's round values inside its domain, as an axis over
 * it draws them; its two ends are labeled only where they are round.
 */
async function rampNode(
  unit: ColorUnit,
  owner: GoFishNode,
  dir: "x" | "y"
): Promise<GoFishNode> {
  const name = rowName(unit);
  // A scale of values read through a function answers to no name, so its
  // rows are read under one of their own, and drawn through a function.
  const column = name ?? "value";
  const read = colorRead(unit, owner);
  const rows = (source: DomainSource) => rowsOf(unit, source.values(read));
  const fill = name ?? ((d: Record<string, unknown>) => d.value);
  const across = dir === "y" ? "x" : "y";
  const step = RAMP_LENGTH / (RAMP_SAMPLES - 1) + RAMP_OVERLAP;
  const sample = rect(
    dir === "y"
      ? { w: RAMP_WIDTH, h: step, fill: fill as any }
      : { w: step, h: RAMP_WIDTH, fill: fill as any }
  );
  const mark = rect(
    dir === "y"
      ? { w: TICK_LEN, h: 1, fill: AXIS_COLOR }
      : { w: 1, h: TICK_LEN, fill: AXIS_COLOR }
  );
  const label = text({
    text: (d: Record<string, unknown>) => fmtNum(d[column] as number),
    font: DEFAULT_STYLE.caption,
    fill: DEFAULT_TONE.muted,
  } as any);
  const along = (rowsOf: Record<string, unknown>[]) =>
    chart(rowsOf, { axes: false }).flow(scatter({ [dir]: column } as any));
  const strip = await along(rows(new DomainSource(column).sample(RAMP_SAMPLES)))
    .mark(sample as any)
    .withLayerContext(new LayerContext())
    .resolve();
  const ticks = await along(rows(new DomainSource(column).ticks(RAMP_TICKS)))
    .mark(
      spread({ dir: across, spacing: TICK_LABEL_GAP, alignment: "middle" }, [
        mark,
        label,
      ]) as any
    )
    .withLayerContext(new LayerContext())
    .resolve();
  return (await (Spread as any)(
    {
      dir: across,
      [dir === "y" ? "h" : "w"]: RAMP_LENGTH,
      spacing: 0,
      alignment: "start",
    },
    [strip, ticks]
  )) as GoFishNode;
}

const BRACKET_TICK = 6; // length of the tick at each end of the bracket
const BRACKET_LABEL_GAP = 4; // between the bracket and its text

/**
 * `Legend.bracket()` over a length scale along `dim`: a chart of one round
 * amount of it, drawn as a bracket of that length (a line with a short
 * tick at each end) through the scale, and its text, `lines` one under
 * the other. The row holds the amount under `column`, a name its unit
 * answers to (`"value"` for a scale no name reaches), typed as that column
 * (`fieldType`). Spelled out, along y, for a scale of `count`:
 *
 * ```js
 * chart([{ count: 20 }])
 *   .mark(spread({ dir: "x", spacing: 4, alignment: "middle" }, [
 *     layer([
 *       rect({ w: 1, h: "count" }).name("line"),
 *       rect({ w: 6, h: 1 }).name("lo"),
 *       rect({ w: 6, h: 1 }).name("hi"),
 *     ]).relate(({ line, lo, hi }) => [
 *       Constraint.align({ x: "start" }, [line, lo, hi]),
 *       Constraint.align({ y: "start" }, [line, lo]),
 *       Constraint.align({ y: "end" }, [line, hi]),
 *     ]),
 *     text({ text: "20 count" }),
 *   ]));
 * ```
 */
export async function bracketNode(
  dim: 0 | 1,
  amount: number,
  column: string,
  fieldType: ColumnType | undefined,
  lines: readonly string[],
  /** Mirrored: the text before the line and the ticks toward the end of
   *  the axis across it, for a bracket on the start side of what it
   *  measures. */
  mirrored = false
): Promise<GoFishNode> {
  const along = dim === 1 ? "y" : "x";
  const across = dim === 1 ? "x" : "y";
  const line = rect(
    dim === 1
      ? { w: 1, h: column, fill: DEFAULT_TONE.muted }
      : { w: column, h: 1, fill: DEFAULT_TONE.muted }
  );
  const tick = () =>
    rect(
      dim === 1
        ? { w: BRACKET_TICK, h: 1, fill: DEFAULT_TONE.muted }
        : { w: 1, h: BRACKET_TICK, fill: DEFAULT_TONE.muted }
    );
  // The ticks hang from the line, one at each end, toward the start of
  // the axis across it (the end, mirrored).
  const toward = mirrored ? "end" : "start";
  const bracket = (layer as any)([
    line.name("line"),
    tick().name("lo"),
    tick().name("hi"),
  ]).relate(({ line, lo, hi }: any) => [
    Constraint.align({ [across]: toward } as any, [line, lo, hi]),
    Constraint.align({ [along]: "start" } as any, [line, lo]),
    Constraint.align({ [along]: "end" } as any, [line, hi]),
  ]);
  return chart(domainRows(column, [amount], fieldType), { axes: false })
    .mark(
      spread(
        { dir: "x", spacing: BRACKET_LABEL_GAP, alignment: "middle" },
        mirrored
          ? [captionLines(lines, "end"), bracket]
          : [bracket, captionLines(lines)]
      ) as any
    )
    .withLayerContext(new LayerContext())
    .resolve();
}

const LINE_GAP = 2; // between the lines of a guide's text

/** A guide's text: `lines` one under the other, aligned at `edge`, in the
 *  caption style and the muted tone. */
const captionLines = (
  lines: readonly string[],
  edge: "start" | "end" = "start"
) => {
  const one = (line: string) =>
    text({
      text: line,
      font: DEFAULT_STYLE.caption,
      fill: DEFAULT_TONE.muted,
    } as any);
  return lines.length === 1
    ? one(lines[0])
    : spread({ dir: "y", spacing: LINE_GAP, alignment: edge }, lines.map(one));
};

/** A guide's text alone (`captionLines`), as a node. */
export async function captionNode(
  lines: readonly string[]
): Promise<GoFishNode> {
  return chart([{}], { axes: false })
    .mark(captionLines(lines) as any)
    .withLayerContext(new LayerContext())
    .resolve();
}

/** The amount a length's bracket shows for a length scale of width
 *  `width`: a round number near a quarter of it, the step d3 ticks the
 *  width at in about four steps (`tickStep`, the nicing numeric ticks
 *  use). */
export const entryAmount = (width: number): number =>
  width > 0 ? tickStep(0, width, 4) : 0;

/** The node `member` draws for a length scale along `dim`: a bracket of
 *  its round `amount` (`Legend.bracket()`), read under `column`. The
 *  member's `title` names the amount, as "20 fish"; omitted, the scale's
 *  own title, `inferred`, does; `false` leaves the amount alone. */
export async function lengthMemberNode(
  member: Bracket,
  scale: {
    dim: 0 | 1;
    amount: number;
    column: string;
    fieldType: ColumnType | undefined;
    inferred: string | undefined;
  }
): Promise<GoFishNode> {
  const title =
    member.title === false ? undefined : (member.title ?? scale.inferred);
  const amount = fmtNum(scale.amount);
  return bracketNode(scale.dim, scale.amount, scale.column, scale.fieldType, [
    title === undefined ? amount : `${amount} ${title}`,
  ]);
}

/** A legend slot that is a node or a builder, as a node (bound where it
 *  is drawn, `guideIn`). */
export async function slotNode(
  slot: RenderableBuilder | GoFishNode
): Promise<GoFishNode> {
  return slot instanceof RenderableBuilder
    ? slot.withLayerContext(new LayerContext()).resolve()
    : slot;
}

/** `node`, a guide made once the domains are fixed, set in `owner`'s
 *  scopes: attached under `owner` while its stand-ins are filled (they
 *  read the scales of the scopes around them), until the ring of
 *  `owner`'s chrome it is placed in, which is drawn in `owner`'s scopes,
 *  attaches it for good. `shows`, when given, is the color scale it is the
 *  legend of: the node states that scale's range for its field, as a
 *  chart drawn in that range would, so its paints are drawn with it where
 *  its scope draws the field's domain in more than one range. */
export async function guideIn(
  node: GoFishNode,
  owner: GoFishNode,
  shows?: ColorUnit
): Promise<GoFishNode> {
  node.parent = owner;
  const name = shows && [...(shows.names ?? [])][0];
  if (name !== undefined && shows!.colorConfig !== undefined)
    node._scales = {
      ...(node._scales as object | undefined),
      [name]: {
        ...((node._scales as Record<string, object> | undefined)?.[name] ?? {}),
        color: shows!.colorConfig,
      },
    } as Scales;
  await expandLateNodes(node);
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
      const { color: unit, owner } = scaleAt(stand, this.field);
      // TODO(#1322): legend(field) of a length.
      if (unit === undefined)
        throw new Error(
          `[gofish] legend("${this.field}") draws a color's legend.`
        );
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
