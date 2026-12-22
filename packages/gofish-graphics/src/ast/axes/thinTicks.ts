// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Axes — /internals/frontend/axes
// </gofish-wiki>

/**
 * Tick thinning: a numeric axis is laid out with the ticks of every step it
 * may take (`tickLadder`), and paints those of the densest step whose labels
 * clear each other. It runs once, on the ticks where the layout placed them,
 * and only stops some of them painting, so nothing moves and nothing is laid
 * out again.
 */
import type { GoFishNode } from "../_node";
import { collectLabelBoxes, scoreLabels } from "../choice/score";

/** A numeric axis's ticks: the values of each step it may take, densest
 *  first, and the nodes that draw each value. */
export type TickRow = {
  steps: readonly (readonly number[])[];
  nodes: Map<number, GoFishNode[]>;
};

export function thinTicks({ steps, nodes }: TickRow): void {
  if (steps.length < 2) return;
  const boxes = new Map(
    [...nodes].map(([v, ns]) => [v, ns.flatMap(collectLabelBoxes)] as const)
  );
  const clears = (values: readonly number[]) =>
    scoreLabels(values.flatMap((v) => boxes.get(v)!))[1] === 0;
  const drawn = new Set(steps.find(clears) ?? steps[steps.length - 1]);
  for (const [v, ns] of nodes) if (!drawn.has(v)) ns.forEach((n) => n.hidden());
}
