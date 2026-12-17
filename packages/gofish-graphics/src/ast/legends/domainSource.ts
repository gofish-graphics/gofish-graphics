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
 * That order is the read-only rule. The rows join no scale's domain, its
 * level order or a fit, because every pass that collects them ran before
 * the rows exist. The chart's channels are bound to the scales of the
 * scopes around it (`GoFishNode.bindLateChannels`), which reads them and
 * adds nothing: its paints are drawn with the color scales the pass made,
 * and its glyphs (a circle at a point, sized by `area`) at the σ the plot's
 * glyphs fit, to which they add no room.
 *
 * A scale is read by name ({@link scaleAt}): a color scale the scope
 * draws, else the keyed domain of a length or a position in the nearest
 * space root around the chart. A guide takes no seat in the keyed domains,
 * so it adds no axis demand. TODO(#1322): a guide's lengths (a circle
 * that is no glyph, a bar's `h`) are still sized by its own place in the
 * layout, and its units still join the type walk of the tree around it.
 */
import { ticks as d3Ticks } from "d3-array";
import { breadthFirst, type ColorUnit, GoFishNode } from "../_node";
import { layer } from "../graphicalOperators/layer";
import { setColumnTypes, type ColumnType } from "../schema";
import { DEFAULT_AXIS_TICKS } from "../underlyingSpace";

/** How a continuous scale's values are read as rows. */
type Reading =
  | { kind: "ticks"; count: number }
  | { kind: "sample"; count: number };

/**
 * The rows of the scale that the scope around a chart owns for one key of
 * `scales`. A discrete scale gives one row per value, in the scale's order.
 * A continuous one gives rows at its ticks (`.ticks(n)`, about `n` nice
 * values inside the domain, by default about as many as an axis draws) or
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
  values(scale: ScaleRead): unknown[] {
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
    if (reading.kind === "ticks") return d3Ticks(lo, hi, reading.count);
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
 *  stand-in (whose scopes it reads). */
export type LateBuild = (stand: GoFishNode) => Promise<GoFishNode>;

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

/** `node`, then each node around it, nearest first. */
function* andAncestors(node: GoFishNode): Generator<GoFishNode> {
  for (let n: GoFishNode | undefined = node; n !== undefined; n = n.parent)
    yield n;
}

/** What `domain(name)` reads of a scale: a discrete scale's `values` in
 *  its order, or a continuous one's `interval`; the type of the column its
 *  values were read from; the scope that owns it; and the color scale,
 *  when the scale is one. */
export type ScaleRead = {
  owner: GoFishNode;
  values?: readonly unknown[];
  interval?: readonly [number, number];
  fieldType?: ColumnType;
  color?: ColorUnit;
};

/** A color scale as {@link ScaleRead} reads it. */
export const colorRead = (unit: ColorUnit, owner: GoFishNode): ScaleRead => ({
  owner,
  color: unit,
  fieldType: unit.fieldType,
  ...(unit.color !== undefined
    ? { values: [...unit.color.keys()] }
    : { interval: unit.domain! }),
});

/**
 * The scale a stand-in reads for `name`, and the scope that owns it: the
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
  for (const n of andAncestors(stand)) {
    const iv = keyed.unitDomain(n, new Set([name]));
    if (iv === undefined) continue;
    return {
      owner: n,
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
 * Fill every stand-in under `root` ({@link lateNode}), outermost first, and
 * bind the channels of what it holds to the scales of the scopes around
 * the stand-in (`bindLateChannels`), or around the node a guide it is in
 * is read at. A
 * node a stand-in is filled with may hold stand-ins of its own, which are
 * filled in turn. Returns whether any was filled, so the caller resolves
 * the tree again.
 */
export async function expandLateNodes(root: GoFishNode): Promise<boolean> {
  let any = false;
  for (;;) {
    const stands = [...breadthFirst(root)].filter(
      (n) => n._lateBuild !== undefined
    );
    if (stands.length === 0) return any;
    for (const stand of stands) {
      const build = stand._lateBuild!;
      stand._lateBuild = undefined;
      const node = await build(stand);
      stand.children = [node];
      node.parent = stand;
      node.bindLateChannels(stand._sizesReadAt ?? stand);
      any = true;
    }
  }
}
