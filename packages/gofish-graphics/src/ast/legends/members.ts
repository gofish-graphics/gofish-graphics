// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Legends — /internals/frontend/legends
// </gofish-wiki>

/**
 * What each `Legend` member draws (#1322): an ordinary chart of
 * `domain(field)`, written with the public operators and marks. The render
 * makes it once the domains are final (`legends/guides.ts`), with the scale
 * in hand, so a member reads its rows and paints off the scale itself. A
 * scale of values read through a function answers to no name, so its rows
 * hold the value under `"value"`.
 */
import type { ColorUnit, GoFishNode } from "../_node";
import type { Legend } from "../../families/legend";
import { chart } from "../marks/chartBuilder";
import { layer, rect } from "../marks/chart";
import { spread } from "../graphicalOperators/spread";
import { scatter } from "../graphicalOperators/scatter";
import { text } from "../shapes/text";
import { Constraint } from "../constraints";
import { fmtNum } from "../elaborationUtils";
import { DEFAULT_STYLE, DEFAULT_TONE } from "../roles";
import { LayerContext, resolveMarkResult } from "../marks/markResult";
import { DomainSource, domainRows, type ScaleRead } from "./domainSource";
import type { ColumnType } from "../schema";
import type { Straightline } from "../choice/firstFit";
import { AXIS_COLOR, TICK_LEN } from "../axes/elaborate";
import { sampleOf } from "./samples";
import { swatchPaint } from "./elaborate";

type Row = Record<string, unknown>;

const ROW_GAP = 8; // between items in a column
const ITEM_GAP = 14; // between items in a row
const SWATCH_LABEL_GAP = 5; // between a sample and its text
const MEMBER_TITLE_GAP = 10; // between a field's title and the legend under it
const AMOUNT_GAP = 3; // between a field's title and the one amount under it
const RAMP_LENGTH = 120; // along the strip
const RAMP_WIDTH = 14; // across it
const RAMP_SAMPLES = 40; // ≈3 px apart: reads smooth
const RAMP_OVERLAP = 1; // px each sample overhangs the next: no seam
const RAMP_TICKS = 5;
const TICK_LABEL_GAP = 4;
const BRACKET_TICK = 6; // length of the tick at each end of a bracket
const BRACKET_LABEL_GAP = 4; // between the bracket and its text

/** Text of a guide's item, tick or value, small and in the muted tone. */
export const guideText = (value: string | ((d: Row) => string)) =>
  text({
    text: value,
    font: DEFAULT_STYLE.caption,
    fill: DEFAULT_TONE.muted,
  } as any);

/** What a guide of one amount says: the `amount` as text, under its field's
 *  `title` when the field states one, else beside the `measure`'s name.
 *  `align` is the side of the guide it is on. */
export const amountText = (
  amount: string,
  title: string | false | undefined,
  measure: string | undefined,
  align: "start" | "end" = "start"
) =>
  typeof title === "string"
    ? spread({ dir: "y", spacing: AMOUNT_GAP, alignment: align }, [
        heading(title),
        guideText(amount),
      ] as any)
    : guideText(
        title === undefined && measure ? `${amount} ${measure}` : amount
      );

/** A heading of a legend, in ink, in one of the theme's text styles: a
 *  field's `heading`, or the `subtitle` of the whole block. */
export const heading = (
  value: string,
  style: "heading" | "subtitle" = "heading"
) =>
  text({
    text: value,
    font: DEFAULT_STYLE[style],
    fill: DEFAULT_TONE.ink,
  } as any);

/** A chart, a mark drawn once with no data, or a node, as a node. What the
 *  author wrote is drawn in the straightline spec of the render (`line`), as
 *  the plot is: a `firstFit` in it takes the alternative of that spec. */
export const drawn = (
  mark: unknown,
  line?: Straightline
): Promise<GoFishNode> =>
  resolveMarkResult(mark as any, new LayerContext(undefined, undefined, line), [
    {},
  ]);

const untitled = { axes: false } as const;

/** `Legend.swatches()`: one item per value, a sample beside its text. */
const swatches = (
  { dir, mark }: Extract<Legend, { kind: "swatches" }>,
  { read, unit, column, blockDir, marks }: ColorScaleOf
) => {
  const along = dir ?? blockDir;
  return chart(new DomainSource(column).rows(read), untitled)
    .flow(
      spread({
        dir: along,
        spacing: along === "y" ? ROW_GAP : ITEM_GAP,
        alignment: "start",
      })
    )
    .mark(
      spread({ dir: "x", spacing: SWATCH_LABEL_GAP, alignment: "middle" }, [
        mark ??
          sampleOf(marks, unit, column, (d) => swatchPaint(unit, d[column])),
        guideText((d) => String(d[column])),
      ]) as any
    );
};

/** `Legend.ramp()`: a strip of samples of the gradient, and its ticks, on
 *  one axis. */
const ramp = (
  { dir = "y" }: Extract<Legend, { kind: "ramp" }>,
  { read, unit, column }: ColorScaleOf
) => {
  const [long, wide, across] =
    dir === "y" ? (["h", "w", "x"] as const) : (["w", "h", "y"] as const);
  const step = RAMP_LENGTH / (RAMP_SAMPLES - 1) + RAMP_OVERLAP;
  const along = (source: DomainSource, from = read) =>
    chart(source.rows(from), untitled).flow(scatter({ [dir]: column } as any));
  const source = new DomainSource(column);
  // A domain of one value is a strip of its one color, ticked at the value.
  const [lo, hi] = read.interval!;
  const span: ScaleRead =
    lo === hi ? { ...read, interval: [lo - 0.5, hi + 0.5] } : read;
  return spread(
    { dir: across, [long]: RAMP_LENGTH, spacing: 0, alignment: "start" } as any,
    [
      along(source.sample(RAMP_SAMPLES), span).mark(
        rect({
          [wide]: RAMP_WIDTH,
          [long]: step,
          fill: (d: Row) => unit.scaleFn!(d[column] as number),
        } as any) as any
      ),
      along(source.ticks(RAMP_TICKS)).mark(
        spread({ dir: across, spacing: TICK_LABEL_GAP, alignment: "middle" }, [
          rect({ [wide]: TICK_LEN, [long]: 1, fill: AXIS_COLOR } as any),
          guideText((d) => fmtNum(d[column] as number)),
        ]) as any
      ),
    ] as any
  );
};

/** `Legend.bracket()`: `amount` of a length, a line that long with a tick
 *  at each end, and its text. */
export const bracket = ({
  dim,
  amount,
  column,
  fieldType,
  label,
  mirrored = false,
}: {
  dim: 0 | 1;
  amount: number;
  /** The name the row holds the amount under, which its unit answers to. */
  column: string;
  fieldType: ColumnType | undefined;
  /** What it says ({@link amountText}). */
  label: unknown;
  /** The text before the line, for a bracket on the start side of a part. */
  mirrored?: boolean;
}) => {
  const [along, across, long, wide] =
    dim === 1
      ? (["y", "x", "h", "w"] as const)
      : (["x", "y", "w", "h"] as const);
  const box = (l: string | number, w: number) =>
    rect({ [long]: l, [wide]: w, fill: DEFAULT_TONE.muted } as any);
  const line = layer([
    box(column, 1).name("line"),
    box(1, BRACKET_TICK).name("lo"),
    box(1, BRACKET_TICK).name("hi"),
  ]).relate(({ line, lo, hi }: any) => [
    Constraint.align({ [across]: mirrored ? "end" : "start" } as any, [
      line,
      lo,
      hi,
    ]),
    Constraint.align({ [along]: "start" } as any, [line, lo]),
    Constraint.align({ [along]: "end" } as any, [line, hi]),
  ]);
  const parts = [line, label];
  return chart(domainRows(column, [amount], fieldType), untitled).mark(
    spread(
      { dir: "x", spacing: BRACKET_LABEL_GAP, alignment: "middle" },
      (mirrored ? parts.reverse() : parts) as any
    ) as any
  );
};

/** `body` with `title` above it, start-aligned. */
export const titled = (body: unknown, title: string | false | undefined) =>
  title === undefined || title === false
    ? body
    : spread({ dir: "y", spacing: MEMBER_TITLE_GAP, alignment: "start" }, [
        heading(title),
        body,
      ] as any);

/** A color scale as its members read it. */
type ColorScaleOf = {
  read: ScaleRead;
  unit: ColorUnit;
  column: string;
  blockDir: "x" | "y";
  /** The plot's marks it paints. */
  marks: readonly GoFishNode[];
};

/** The node `member`, by default the one its scale's kind draws (a ramp
 *  for a gradient, swatches for a palette), draws for a color scale. */
export function colorGuide(
  member: Legend | undefined,
  read: ScaleRead,
  blockDir: "x" | "y",
  marks: readonly GoFishNode[],
  line: Straightline | undefined
): Promise<GoFishNode> {
  const unit = read.color!;
  const kind = unit.scaleFn !== undefined ? "ramp" : "swatches";
  const m = member ?? ({ kind } as Legend);
  if (m.kind !== kind)
    throw new Error(
      `[gofish] Legend.${m.kind}() cannot draw this field's color scale, ` +
        `a ${kind === "ramp" ? "gradient" : "palette"}: use Legend.${kind}().`
    );
  const column =
    [...(unit.fields ?? [])][0] ?? [...(unit.names ?? [])][0] ?? "value";
  const scale = { read, unit, column, blockDir, marks };
  return drawn(
    titled(
      m.kind === "ramp" ? ramp(m, scale) : swatches(m as any, scale),
      m.title
    ),
    line
  );
}
