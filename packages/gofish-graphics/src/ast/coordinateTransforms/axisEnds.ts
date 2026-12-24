// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Flattening the Scenegraph — /internals/layout/coord-flattening
// </gofish-wiki>

/**
 * The ends of an axis of a coordinate space (`HasEnds` in its `AxisTraits`,
 * the record a column of numbers declares its own ends in): the values drawn
 * from the axis's 0 must lie within them. Polar's radius ends at the center,
 * so no size on it is below 0, and no share of a ternary space is.
 */
import { endsText, inEnds, type HasEnds } from "../schema";
import { whoOf, type Quantity } from "../measure";
import { hasVector } from "../underlyingSpace";
import { childRole } from "../constraints/compose";
import { scopeSpaceOf } from "../scaleScopes";
import { GoFishNode } from "../_node";
import type { GoFishAST } from "../_ast";

/** An axis with ends: the name of its coordinate, and the type of its
 *  space. */
export type EndedAxis = { ends: HasEnds; name: string; space: string };

/** The error for the value `v` of quantity `q` when it is past an axis's
 *  ends. `fix` says what to draw instead. */
export const checkAxisEnds = (
  v: number,
  q: Quantity | undefined,
  { ends, name, space }: EndedAxis,
  fix: string
): void => {
  if (inEnds(ends, v)) return;
  const who = q === undefined ? "A mark" : whoOf(q).replace(/^t/, "T");
  throw new Error(
    `${who} has the value ${v} on the ${name} axis of a ${space} space, ` +
      `which is outside the ends of the axis: its values are ` +
      `${endsText(ends)}. ${fix}`
  );
};

/**
 * Check every length under `node` that is drawn from the 0 of `axis` against
 * the axis's ends. It reads the value each mark draws, not the reach of what
 * holds it: a centered stack reaches below its 0 with no part below 0. What
 * is measured from somewhere else is not checked: a position (the fit puts
 * its least value at the axis's start), a mark in a slot, or placed at a
 * pixel or a datum, a glyph, and the content of a nested space, which reports
 * no data on the axis.
 */
export const checkLengths = (
  node: GoFishAST,
  axis: 0 | 1,
  on: EndedAxis
): void => {
  if (!(node instanceof GoFishNode) || node.isGlyph(axis)) return;
  const space = scopeSpaceOf(node, axis);
  if (space === undefined || space.kind !== "continuous") return;
  const { min, max } = space.dataInterval;
  if (inEnds(on.ends, min) && inEnds(on.ends, max)) return;
  const plan = node.sharing();
  const parts = node.children.filter(
    (c, i) =>
      c instanceof GoFishNode &&
      childRole(plan, i, axis) === "shared" &&
      scopeSpaceOf(c, axis)?.kind === "continuous"
  );
  // An offset in data moves its content off the axis's 0.
  if (parts.length > 0) {
    if (node.type !== "position")
      for (const part of parts) checkLengths(part, axis, on);
    return;
  }
  if (!hasVector(space) || space.origin === "none") return;
  const fix =
    `A size is drawn from 0, and the axis has nothing past its ends: place ` +
    `a mark at the value instead of sizing it, or draw the chart on a ` +
    `straight axis.`;
  const q = space.measure?.summands?.[0];
  for (const v of [min, max]) checkAxisEnds(v, q, on, fix);
};
