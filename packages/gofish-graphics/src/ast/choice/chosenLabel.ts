// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Rendering — /internals/core/rendering
// </gofish-wiki>

/**
 * The labels whose placement a choice decided (`.label(f, { placement:
 * bestFit([...]) })`), which the check, a cost and the choice solver read.
 */
import type { GoFishNode } from "../_node";
import type { GoFishAST } from "../_ast";
import { labelAlong, type LabelPlacement } from "../labels/labelPlacement";
import type { Decision } from "./firstFit";

/** A label whose placement was chosen, with the mark it labels. */
export type ChosenLabel = {
  /** The label's node, and the stand-in for its mark beside it. */
  label: GoFishNode;
  stand: GoFishAST;
  target: GoFishNode;
  placement: LabelPlacement | "outline";
  offset: number;
  chosenBy: readonly Decision[];
};

/** How long a label is along the axis it is placed on, with its distance from
 *  each edge of its mark that it keeps one from. */
export const roomOfLabel = (
  { label, offset }: ChosenLabel,
  { axis, inset }: { axis: 0 | 1; inset: boolean }
): number => (label.dims[axis].size ?? 0) + (inset ? 2 : 1) * offset;

/** The labels under `top` whose placement was chosen. */
export const chosenLabelsIn = (top: GoFishNode): ChosenLabel[] =>
  (top.tryGetRenderSession()?.chosenLabels ?? []).filter((l) => {
    let n: GoFishNode | undefined = l.label;
    while (n !== undefined && n !== top) n = n.parent;
    return n === top;
  });

/** How far the labels under `top` whose placement was chosen run past the marks
 *  they are put in. */
export function chosenPastMarks(top: GoFishNode): number {
  let past = 0;
  for (const l of chosenLabelsIn(top)) {
    const along = labelAlong(l.placement);
    if (!along?.inset) continue;
    const room = l.stand.dims[along.axis].size ?? 0;
    past += Math.max(0, roomOfLabel(l, along) - room);
  }
  return past;
}
