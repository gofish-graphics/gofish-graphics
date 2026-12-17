/**
 * Anchors (#47): the flow end of them. The mark, `attach` and `.anchors`
 * are in attach.ts.
 *
 * - `flow(...ops)` is `chart().flow(...ops)`: a chart with no data of its
 *   own, which takes the rows of the place it sits in.
 * - `flow(...).anchor({ at, size, alignment })` ends a flow in anchors, for
 *   `.anchors` (`ChartBuilder.anchor`). Its chart draws no axes
 *   (`axes: false`): hidden marks have nothing to label.
 * - `anchors(name?)` is a flow step from marks to their anchors: for each
 *   item, a ref to a mark built with `.anchors`, the refs to the anchors in
 *   that mark's scope (all of them, or the set `name`). As the `from` of a
 *   `resolve` it reads the marks the `.layer(...)` tier was given.
 */
import { applySchema } from "../schema";
import { rowsReached } from "../datumProjection";
import { withWire } from "../wire";
import type { Mark, Operator } from "../types";
import { chart, type ChartBuilder } from "./chartBuilder";
import { anchorsOf, type AnchorsStep } from "./anchorRefs";
import { LayerContext, markContext, resolveMarkResult } from "./markResult";

/* ---- flow ---- */

/** `flow(...ops)` is `chart().flow(...ops)`: a chart with no data of its
 *  own, which takes the rows of the place it sits in. */
export function flow(...ops: Operator<any, any>[]): ChartBuilder<any, any> {
  return (chart() as any).flow(...ops);
}

/* ---- anchors(name?) ---- */

/**
 * `anchors(name?)`: from each incoming mark, the refs to its anchors (all
 * of them, or the set `name`, `anchorsOf`), typed as a selection's refs are:
 * their columns are the rows of the anchors. As the `from` of a `resolve`,
 * the anchors of the marks the `.layer(...)` tier was given.
 */
export function anchors(name?: string): AnchorsStep {
  const where = name === undefined ? "anchors()" : `anchors("${name}")`;
  const op = (async (mark: Mark<any>) =>
    (async (d: unknown[], key?: string | number, given?: LayerContext) => {
      const refs = anchorsOf(d, name, where);
      const typed = await applySchema(
        refs as any,
        undefined,
        rowsReached(refs)
      );
      return resolveMarkResult(mark, markContext(given), typed, key);
    }) as Mark<any>) as AnchorsStep;
  Object.defineProperty(op, "anchorsName", { value: name });
  withWire(op, { type: "anchors", opts: name === undefined ? {} : { name } });
  return op;
}
