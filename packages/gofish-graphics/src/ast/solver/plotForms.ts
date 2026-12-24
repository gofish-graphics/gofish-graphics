// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Overview — /internals/layout/passes
// </gofish-wiki>

import { Extent } from "../extent";
import * as Pwl from "./pwl";
import { values } from "./arith";
import { room } from "../../util";

/**
 * A node's claim and its plot's on one axis, both widened to the keyed
 * domain it maps (`KeyedDomains.scope`): what it draws, and the part of it
 * a size of its own measures (#1032). A node's own `w`/`h` is its plot, so
 * what its dressing (a value label beside a bar, an outline, the rows of a
 * nested chart's labels) reaches past the plot adds around that size: the
 * difference of the two, a PWL in σ ({@link reachPast}). A plot with no
 * claim is a point at its 0 ({@link plotForms}).
 */
export type PlotForms = { whole: Extent; plot: Extent };

/** The claim of a plot with no claim: a point at its 0. */
const POINT: Extent = Extent(Pwl.ZERO);

/** The forms of a node whose claim is `whole` and whose plot's is `plot`,
 *  each widened by `wide`; undefined where it has no claim. */
export const plotForms = (
  whole: Extent | undefined,
  plot: Extent | undefined,
  wide: (claim: Extent) => Extent
): PlotForms | undefined =>
  whole === undefined
    ? undefined
    : { whole: wide(whole), plot: wide(plot ?? POINT) };

/** How far `f.whole` reaches past `f.plot` at σ, `[start, end]`. */
export const reachPast = (f: PlotForms, sigma: number): [number, number] => [
  room(Pwl.at(f.whole.descent, sigma) - Pwl.at(f.plot.descent, sigma)),
  room(Pwl.at(f.whole.ascent, sigma) - Pwl.at(f.plot.ascent, sigma)),
];

/**
 * The claim of a node that is a σ-scope of its own and is given its plot
 * by the scope around it, by its chrome forms `f` in its own σ: a facet
 * panel, whose plot is one share of that scope (#1176 step 5), or a chart
 * that owns a scale on an axis that runs across its siblings, whose plot
 * is theirs (`GoFishNode.rangeOf`). `plot` is that plot, about the origin
 * its parent seats the node at, in the σ of the scope around it. What its
 * chrome and dressing reach past its plot is read through the length its
 * plot has at its own σ (`Pwl.through`), at the length `plot` has
 * (`Pwl.compose`), so at each outer σ the node claims what a node of that
 * plot lays out at (`ScopeRegistry.fixedBox`).
 */
export function aroundPlot(f: PlotForms, plot: Extent): PlotForms {
  const reach = (whole: Pwl.Value, own: Pwl.Value) =>
    Pwl.compose(
      Pwl.through(
        Pwl.envelope([values.sub(whole, own), Pwl.ZERO]),
        f.plot.width
      ),
      plot.width
    );
  return {
    whole: Extent(
      Pwl.add(plot.ascent, reach(f.whole.ascent, f.plot.ascent)),
      Pwl.add(plot.descent, reach(f.whole.descent, f.plot.descent))
    ),
    plot,
  };
}

/** {@link aroundPlot} for a plot that is one share of the scope around
 *  it: one σ by default, `kσ` for `fr(k)` (#1176 step 6). */
export const aroundShare = (
  f: PlotForms,
  share: Pwl.Affine = Pwl.SIGMA
): PlotForms => aroundPlot(f, Extent(share));
