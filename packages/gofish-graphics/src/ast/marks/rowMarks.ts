// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki The Mark Factory — /internals/frontend/mark-factory
// </gofish-wiki>

/**
 * One node for all the rows a mark is drawn for.
 *
 * `chart(rows).flow(scatter({ x, y })).mark(circle({ r }))` draws the circle
 * once per row. A node per row is a tree of a hundred thousand nodes, each of
 * which every pass visits and the layout places. So where nothing asks for
 * the rows one by one, the mark is one node that holds them all
 * (`GoFishNode.rowCount`): its channels are columns (`columns.ts`), and the
 * operator gives it its positions as columns too, so it is the mark
 * `circle({ cx, cy, r })` over many rows, which its own data places.
 *
 * It is the same mark by the same rules, so it draws the same picture, and
 * nothing in a spec says which it is. {@link oneMark} decides.
 */
import { isValue, type MaybeValue } from "../data";
import { channelOver, DISAGREE, rangeOf, type PerGroup } from "../columns";
import { subset, type Split } from "../rowTable";
import type { SplitKey } from "../datumProjection";
import { copyColumnTypes } from "../schema";
import type { GoFishNode } from "../_node";
import type { Diagnostic } from "../diagnostics";
import type { LayerContext } from "./markResult";
import { step } from "../../interaction/steps";

/** Why a mark is drawn with a node per row ({@link oneMark}). */
export type NeedsNodes = { readonly needsNodes: string };

export const needsNodes = (why: string): NeedsNodes => ({ needsNodes: why });

export const isNeedsNodes = (v: object): v is NeedsNodes => "needsNodes" in v;

/** The groups a mark is drawn for, one mark for each: a row of the mark is one
 *  of them. The list of a group is made when something asks for it (a
 *  function, a hit's datum), so most are never made. */
export type RowGroups = Split<SplitKey, any>;

/**
 * A shape that can hold rows, as the mark factory leaves it on the mark it
 * makes (`createMark`'s `overRows`): it reads the mark's channels over a
 * list of groups, each the rows one mark is drawn for, and builds the one
 * node over them. A modifier wraps the mark in a new one, which has such a record when
 * the modifier can be applied to that node ({@link modifiedLeaf}).
 */
export type RowLeaf = {
  node(
    groups: RowGroups,
    data: unknown[],
    context: LayerContext
  ): Promise<GoFishNode | NeedsNodes>;
};

/** What a mark over rows is made of: how many it holds, its channels
 *  over them, and what reading them found. A step of the chart's run gives it
 *  (`interaction/steps.ts`), so in a live chart it stands for the mark from run to run: the
 *  steps of the mark's layout and drawing are steps of it. */
export class HeldRows {
  /** The uid of the first node that held them, which every later one takes:
   *  the ids of what they are drawn as stay. */
  uid?: string;
  constructor(
    readonly count: number,
    /** The datum of a row. */
    readonly datum: (row: number) => any,
    readonly columns: Readonly<Record<string, unknown>>,
    readonly notes: readonly Diagnostic[],
    /** The rows that some channel of the mark has no value in: they keep
     *  their place and draw nothing. */
    readonly silent: Uint32Array
  ) {}

  /** `count` rows with no data of their own (labels, whose data is their
   *  marks'). */
  static withoutData(count: number): HeldRows {
    return new HeldRows(count, () => undefined, {}, [], new Uint32Array());
  }
}

const ROW_LEAF = Symbol("gofish.rowLeaf");

export const withRowLeaf = <M extends object>(mark: M, leaf: RowLeaf): M =>
  Object.assign(mark, { [ROW_LEAF]: leaf });

export const rowLeafOf = (mark: unknown): RowLeaf | undefined =>
  (mark as { [ROW_LEAF]?: RowLeaf })[ROW_LEAF];

/**
 * `leaf` with a modifier (`.name`, `.tooltip`, ...) on its mark: the one node
 * the mark makes, with `apply` done to it over the `groups` it was made for.
 * `apply` may answer why it needs the node of each row instead.
 */
export const modifiedLeaf = (
  leaf: RowLeaf,
  apply: (
    node: GoFishNode,
    context: LayerContext,
    groups: RowGroups
  ) => NeedsNodes | void | Promise<NeedsNodes | void>
): RowLeaf => ({
  async node(groups, data, context) {
    const node = await leaf.node(groups, data, context);
    if (isNeedsNodes(node)) return node;
    return (await apply(node, context, groups)) ?? node;
  },
});

/**
 * How an operator places the marks of a split, one for each group, when it
 * does it by data alone (`OperatorConfig.placesRows`): the values it centers
 * them at, on each of the two axes, and the node it builds around
 * the one mark that holds the rows that have a place.
 */
export type RowPlaces = {
  centers: Pair<PerGroup<MaybeValue<number>>>;
  arrange(mark: GoFishNode, placed: PlacedRows): Promise<GoFishNode>;
};

type Pair<T> = readonly [T, T];

/** The rows of a split that have a place: a row with no value in a position
 *  has none, so it is not drawn. */
export class PlacedRows {
  constructor(
    readonly groups: RowGroups,
    readonly data: unknown[],
    /** Each of `RowPlaces.centers`, over these rows, as a column. */
    readonly columns: Pair<MaybeValue<number>>
  ) {}
}

/**
 * The one node that holds every row a mark is drawn for (`leaf`, the mark's
 * record over rows), or why there must be a node for each. This is the one
 * place that is decided, and every case is here or in the answers it asks
 * for. A name, a label, a tooltip, an order, a later tier and a legend need no
 * node per row: they read a row of the node as they read a mark (`MarkAt` in
 * `_ref.tsx`). A row here is one group of the operator's split, which holds
 * several rows of the data when the split has a `by`. A node per row is
 * needed when:
 *
 * - The mark is not a bare shape that holds rows (`circle`, `ellipse`,
 *   `rect`, `blank`, `text`). A function, a chart or a combinator can build
 *   anything for a row, a connector has no form over many, and some
 *   modifiers (`.transition`, `.translate`, `.cut`, and others with no
 *   `ModifierConfig.applyRows`) are applied to the node of each row. The
 *   mark carries no {@link RowLeaf}.
 * - The marks are matched one by one by something further out
 *   (`LayerContext.oneByOne`): a `time.sequence` around them, which moves
 *   each mark from one keyframe to the next, or a `.transition()` on their
 *   operator or on what they are part of, which animates each from its own
 *   place.
 * - The operator does not place each row at one datum on both axes
 *   (`places`, from the operator): it moves marks apart (`overlap`) or
 *   aligns them on an axis with no field, which reads each mark's box; it
 *   stretches them across a span; or it writes a point in three coordinates.
 * - A position is not a finite number of one quantity: a literal pixel; a
 *   value moved by pixels; or a category, which is no datum of an axis today.
 *   The operator divides its own box by the number of rows and puts row `i`
 *   at `i` of the parts (`DiscretePosition`), whatever its category is, and
 *   draws no axis. TODO: columns can hold a category once an axis can place
 *   one, which is a design question and changes the picture.
 * - A channel of the mark needs its row's own node (the mark's own answer,
 *   `RowLeaf.node`): an `effect`, a `live()` value, a callback in
 *   Python, a pattern, or a position of its own. A row that some channel has
 *   no value in needs none: its mark keeps its place and draws nothing
 *   ({@link HeldRows.silent}).
 * - The rows disagree about what a channel is: data in one row and a literal
 *   in another, or literal numbers that differ, which no column holds
 *   (`channelOver`). Literal colors may differ, but not where a color is `none`
 *   in only some rows: whether a shape has a fill is one answer for all.
 * - The mark's size on an axis is no number of its own: a percent or `fr` is
 *   a share of a room, and a mark with no size, or with a size that has no
 *   value in any row, fills the room it is given, so each is laid out where
 *   the row is placed. A size in pixels, or in data of any unit, is a
 *   number: a glyph's (`GoFishNode.isGlyph`) or a length of the axis, half on
 *   each side of the row's datum.
 *   A text has the size of its glyphs (`GoFishNode.measuredBox`), unless it is
 *   given one in data, which is its type and not the size it draws.
 * - The font of a text differs between rows (a `font` read from a column): the
 *   item that draws many texts has one font.
 * - A size in data is less than 0 in some row.
 *   TODO: an ellipse with a negative radius lays out a box of negative size,
 *   which a parent and its own center place apart. Once it keeps a box of
 *   positive size, as a rect does, a negative size can be held too.
 */
export async function oneMark(q: {
  leaf: RowLeaf | undefined;
  groups: RowGroups;
  data: unknown[];
  places: () => Promise<RowPlaces | NeedsNodes>;
  context: LayerContext;
}): Promise<GoFishNode | NeedsNodes> {
  const { leaf } = q;
  if (leaf === undefined) return needsNodes("the mark holds one row");
  if (q.context.oneByOne) return needsNodes("the marks are matched one by one");
  const places = await q.places();
  if (isNeedsNodes(places)) return places;
  const placed = step(
    q.context.registrar?.steps,
    places,
    "placed",
    [q.groups, q.data],
    () => placedRows(places, q.groups, q.data)
  );
  if (isNeedsNodes(placed)) return placed;
  const node = await leaf.node(placed.groups, placed.data, q.context);
  if (isNeedsNodes(node)) return node;
  const unsized = sizesNeedNodes(node);
  if (unsized !== undefined) return unsized;
  return places.arrange(node, placed);
}

/** The {@link PlacedRows} of a split into `groups`, or why its rows need a
 *  node each. */
function placedRows(
  { centers }: RowPlaces,
  groups: RowGroups,
  data: unknown[]
): PlacedRows | NeedsNodes {
  const [x, y] = centers;
  let kept = new Uint32Array(groups.size);
  let count = 0;
  for (let i = 0; i < kept.length; i++)
    if (x.has(i) && y.has(i)) kept[count++] = i;
  if (count === 0) return needsNodes("there are no rows to draw");
  const all = count === groups.size;
  kept = kept.subarray(0, count);
  const [cx, cy] = centers.map((values) =>
    channelOver(all ? values : values.picked(kept), true)
  );
  if (![cx, cy].every((c) => c !== DISAGREE && isValue(c)))
    return needsNodes("a position is no number of data");
  const placed = all ? groups : groups.picked(kept);
  const rowsOf = ({ list, at }: ReturnType<RowGroups["rows"]>) =>
    copyColumnTypes(subset(list, at), data);
  return new PlacedRows(placed, all ? data : rowsOf(placed.rows()), [
    cx as MaybeValue<number>,
    cy as MaybeValue<number>,
  ]);
}

/** Why the sizes of `node`, a mark over rows, need a node per row
 *  ({@link oneMark}), if they do. */
function sizesNeedNodes(node: GoFishNode): NeedsNodes | undefined {
  for (const axis of [0, 1] as const) {
    if (node.measuredBox !== undefined) {
      if (isValue(node.ownDims?.[axis].size))
        return needsNodes("a size it measures itself is given as data");
      continue;
    }
    const size = node.dataSize(axis);
    if (typeof size === "number" && Number.isFinite(size)) continue;
    if (!isValue(size as MaybeValue<number>))
      return needsNodes("a size is no number of its own");
    if (rangeOf(size as MaybeValue<number>).min < 0)
      return needsNodes("a size is less than 0");
  }
  return undefined;
}
