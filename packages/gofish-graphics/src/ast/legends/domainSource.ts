// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Legends — /internals/frontend/legends
// </gofish-wiki>

/**
 * `domain(name)`: a data source whose rows are a scale's values (#1322).
 *
 * `chart(domain("species"))` is a chart like any other, except that its
 * rows are not known when the tree is built: they are the values of the
 * scale that the scope around the chart owns for the `scales` key `name`,
 * and a scale is made only when the figure is rendered. So such a chart
 * builds to a stand-in node, {@link lateNode}, which the render fills
 * once its scales are fixed ({@link expandLateNodes}): after the color
 * pass and the gradients' fit, before the chrome is elaborated.
 *
 * That order is the rule axes follow too: the data marks fix each field's
 * domain and order first, and a guide is made from the domains (an axis's
 * ticks, a legend's rows). Its rows are inside the domain, so they cannot
 * change it. Once filled, the stand-in's contents are ordinary nodes of
 * the scope they sit in: their paints are drawn with the color scales
 * that scope has (`GoFishNode.bindLatePaints`), and their lengths and
 * glyph sizes join that scope's layout as any sibling's do, sharing its
 * pixels per unit and taking room in it.
 *
 * A scale is read by name ({@link scaleAt}): a color scale the scope
 * draws, else the keyed domain of a length or a position in the nearest
 * space root around the chart. A guide takes no seat in the keyed domains
 * (they are the domains, fixed before it is made), so it adds no axis
 * demand, as an axis's ticks add none.
 */
import { breadthFirst, type ColorUnit, GoFishNode } from "../_node";
import { layer } from "../graphicalOperators/layer";
import { findPathToRoot } from "../_ref";
import { applyWraps, placeInTree } from "../choice/wrap";
import { setColumnTypes, type ColumnType } from "../schema";
import { DEFAULT_AXIS_TICKS } from "../underlyingSpace";
import { ticksIn } from "../steps";
import { legendOrder } from "./elaborate";
import type { GuideContext } from "./guides";

/** How a continuous scale's values are read as rows. */
type Reading =
  | { kind: "ticks"; count: number }
  | { kind: "sample"; count: number };

/**
 * The rows of the scale that the scope around a chart owns for one key of
 * `scales`. A discrete scale gives one row per value, in the scale's order.
 * A continuous one gives rows at its ticks (`.ticks(n)`, about `n` round
 * values inside the domain, on its unit's steps as an axis over it ticks,
 * by default about as many as an axis draws) or
 * at `n` evenly spaced values from its low end to its high end
 * (`.sample(n)`). Each row holds the value under `name`, typed as the
 * column it was read from, so `fill: name` draws it through the scale.
 */
export class DomainSource {
  constructor(
    readonly name: string,
    readonly reading?: Reading
  ) {}

  /** About `count` nice values inside a continuous domain. */
  ticks(count: number = DEFAULT_AXIS_TICKS.count): DomainSource {
    return new DomainSource(this.name, { kind: "ticks", count });
  }

  /** `count` evenly spaced values from a continuous domain's low end to its
   *  high end, both ends included. */
  sample(count: number): DomainSource {
    if (!Number.isInteger(count) || count < 2)
      throw new Error(
        `[gofish] domain("${this.name}").sample(${count}): a sample takes ` +
          `a whole number of values, 2 or more (both ends of the domain).`
      );
    return new DomainSource(this.name, { kind: "sample", count });
  }

  /** The rows this source reads off `scale`. */
  rows(scale: ScaleRead): Record<string, unknown>[] {
    return domainRows(this.name, this.values(scale), scale.fieldType);
  }

  /** The values this source reads off `scale`, in order. */
  private values(scale: ScaleRead): unknown[] {
    if (scale.values !== undefined) {
      if (this.reading !== undefined)
        throw new Error(
          `[gofish] domain("${this.name}").${this.reading.kind}(...): the ` +
            `scale of "${this.name}" is discrete, so its rows are its ` +
            `values; ticks and samples read a continuous scale.`
        );
      return [...scale.values];
    }
    const [lo, hi] = scale.interval!;
    const reading = this.reading ?? {
      kind: "ticks",
      count: DEFAULT_AXIS_TICKS.count,
    };
    // As an axis over the field ticks: on its unit's steps, if it has any.
    if (reading.kind === "ticks")
      return ticksIn(lo, hi, reading.count, scale.fieldType?.HasUnit?.steps);
    const step = (hi - lo) / (reading.count - 1);
    return Array.from({ length: reading.count }, (_, i) =>
      i === reading.count - 1 ? hi : lo + i * step
    );
  }
}

/** One row per value, the value under `name`, typed as the column the
 *  scale read it from (`fieldType`). */
export function domainRows(
  name: string,
  values: readonly unknown[],
  fieldType: ColumnType | undefined
): Record<string, unknown>[] {
  const rows = values.map((v) => ({ [name]: v }));
  return fieldType === undefined
    ? rows
    : setColumnTypes(rows, { [name]: fieldType });
}

/** The rows of the scale named `name` in the scales of the scope around
 *  the chart (see {@link DomainSource}). `domain("species")` is one row per
 *  species; `domain("count").ticks(5)` about five rows of nice counts. */
export function domain(name: string): DomainSource {
  if (typeof name !== "string" || name === "")
    throw new Error(
      `[gofish] domain(${JSON.stringify(name)}): name a key of \`scales\`, ` +
        `a unit's name or a column's.`
    );
  return new DomainSource(name);
}

/** What fills a stand-in once its scales are fixed: the node, given the
 *  stand-in (whose scopes it reads) and what the figure's guides share. */
export type LateBuild = (
  stand: GoFishNode,
  context: GuideContext
) => Promise<GoFishNode>;

/** A stand-in for a node made once the scales are fixed: an empty `layer`,
 *  filled with the node `build` makes ({@link expandLateNodes}). It is a
 *  node from the start, so a name, a place among its siblings and the
 *  constraints that read it are its own, and the node it holds inherits
 *  them. */
export async function lateNode(build: LateBuild): Promise<GoFishNode> {
  const stand = (await (layer as any)({}, [])) as GoFishNode;
  stand._lateBuild = build;
  return stand;
}

/** What `domain(name)` reads of a scale: a discrete scale's `values` in
 *  its order, or a continuous one's `interval`; the type of the column its
 *  values were read from; and the color scale, when the scale is one. */
export type ScaleRead = {
  values?: readonly unknown[];
  interval?: readonly [number, number];
  fieldType?: ColumnType;
  color?: ColorUnit;
};

/** A color scale of the scope `owner`, as {@link ScaleRead} reads it. */
export const colorRead = (unit: ColorUnit, owner: GoFishNode): ScaleRead => ({
  color: unit,
  fieldType: unit.fieldType,
  ...(unit.color !== undefined
    ? { values: legendOrder(unit, owner) }
    : { interval: unit.domain! }),
});

/**
 * The scale a stand-in reads for `name`: the
 * color scale the nearest color scope around it draws for `name`, else the
 * domain the nearest scope around it that maps `name` holds of it on any
 * channel, a length, a size or a position (`KeyedDomains.unitDomain`). A
 * field has one domain in a scope, so the two agree where both exist. An
 * error when no scope around it has a scale for `name`.
 */
export function scaleAt(stand: GoFishNode, name: string): ScaleRead {
  const color = stand.colorScaleNamed(name);
  if (color !== undefined) return colorRead(color.unit, color.owner);
  const keyed = stand.getRenderSession().keyedDomains!;
  for (const n of findPathToRoot(stand) as GoFishNode[]) {
    const iv = keyed.unitDomain(n, new Set([name]));
    if (iv === undefined) continue;
    return {
      interval: [iv.min, iv.max],
      fieldType: keyed.columnType(n, name),
    };
  }
  throw new Error(
    `[gofish] domain("${name}"): no scope around this chart has a scale ` +
      `for "${name}". It names a key of \`scales\` (a unit's name, or a ` +
      `column's), and is read from the nearest chart or layer whose marks ` +
      `draw it.`
  );
}

/**
 * Fill every stand-in under `root` ({@link lateNode}), outermost first. A
 * node a stand-in is filled with may hold stand-ins of its own, which are
 * filled in turn. Returns whether any was filled, so the caller resolves
 * the tree again.
 */
export async function expandLateNodes(
  root: GoFishNode,
  context: GuideContext
): Promise<boolean> {
  let any = false;
  // Only the nodes just filled in can hold stand-ins not yet seen.
  let under = [root];
  for (;;) {
    const stands = under.flatMap((r) =>
      [...breadthFirst(r)].filter((n) => n._lateBuild !== undefined)
    );
    if (stands.length === 0) return any;
    under = [];
    for (const stand of stands) {
      const build = stand._lateBuild!;
      stand._lateBuild = undefined;
      const node = await build(stand, context);
      stand.children = [node];
      node.parent = stand;
      await applyWraps(node, stand.getRenderSession(), placeInTree(stand));
      under.push(node);
      any = true;
    }
  }
}
