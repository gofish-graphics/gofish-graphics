import { GoFishNode } from "../_node";
import { GoFishAST } from "../_ast";
import { createNodeOperator } from "../withGoFish";
import { createOperator } from "../marks/createOperator";
import { layer } from "./layer";
import { createGridConstraint } from "../constraints/grid";
import type { Gap } from "../constraints/gap";
import { childSlots } from "../constraints/shared";
import { rowIdsOf, Split } from "../rowTable";
import { splitEntries, type SplitBy } from "../datumProjection";
import { fieldNameOf } from "../data";
import type { OrdinalKey } from "../underlyingSpace";

/**
 * `Table` arranges cells in a `numCols`-wide grid. It elaborates to a flat
 * `layer` of the cells plus a single symmetric `grid` constraint — the grid owns
 * both partitions (columns on x, rows on y), sizes each cell to its flex track,
 * and centers it. See `constraints/grid.ts`.
 */
const Table = createNodeOperator(
  async (
    {
      key,
      numCols: numColsOpt,
      spacing = 0,
      colKeys,
      rowKeys,
      colHasOrder,
      rowHasOrder,
      axisMeasures,
    }: {
      key?: string;
      numCols?: number;
      spacing?: Gap | [Gap, Gap];
      /** The column and row keys the split found, in order (cells for a
       *  binned key), and whether each key's column has an order. */
      colKeys?: OrdinalKey[];
      rowKeys?: OrdinalKey[];
      colHasOrder?: boolean;
      rowHasOrder?: boolean;
      /** Resolved grouping fields per axis, injected by createOperator (table's
       *  `by.x`/`by.y`) → the col/row ORDINAL measures. */
      axisMeasures?: { x?: string; y?: string };
    },
    children: GoFishAST[]
  ) => {
    // Prefer explicit numCols; fall back to colKeys.length; finally a single row.
    const numCols = numColsOpt ?? colKeys?.length ?? children.length;

    // The grid refers to the cells by slot, as spread does.

    const node = (await layer(children)) as GoFishNode;
    await node.INTERNAL_relate([
      // grid is table's private elaboration target — not part of the public
      // `Constraint` factory (see constraints/index.ts).
      createGridConstraint(
        {
          numCols,
          spacing,
          colKeys,
          rowKeys,
          colMeasure: axisMeasures?.x,
          rowMeasure: axisMeasures?.y,
          colHasOrder,
          rowHasOrder,
        },
        childSlots(node)
      ),
    ]);

    // `_ordinalKeyMap`: axis elaboration runs BEFORE layout and needs the
    // representative cell for each col/row key — first-row cells for columns,
    // first-column cells for rows.
    const keyMap: Record<string, GoFishNode> = {};
    colKeys?.forEach((k, j) => {
      const c = children[j];
      if (c instanceof GoFishNode) keyMap[String(k)] = c;
    });
    rowKeys?.forEach((k, i) => {
      const c = children[i * numCols];
      if (c instanceof GoFishNode) keyMap[String(k)] = c;
    });
    node._ordinalKeyMap = keyMap;

    if (key !== undefined) node.key = key;
    return node;
  }
);

export type TableOptions = {
  /** The column key (`x`) and row key (`y`): each anything `spread`'s `by`
   *  takes, a field name or a `field(...)` key (binned, chained, a product,
   *  a part of a cycle). */
  by?: { x: SplitBy; y: SplitBy };
  /** The gap between columns and rows: pixels, a percent of the table's
   *  room, or an `fr` weight of its scope's share, one for both axes or
   *  `[x, y]` (#1176 step 6). */
  spacing?: Gap | [Gap, Gap];
  numCols?: number;
};

export const table = createOperator<any, TableOptions>(Table, {
  // The columns are the split of the rows by `by.x`, and the rows the split
  // by `by.y`, each as `spread` splits (`splitEntries`: a binned key's groups
  // are its cells, empty ones included). Each cell of the table holds the
  // rows in both its column's group and its row's group.
  split: ({ by }, d) => {
    if (by?.x === undefined || by?.y === undefined)
      throw new Error(
        "table operator form requires opts.by = { x, y }: a key for the " +
          "columns and one for the rows (field names or field(...) keys, " +
          'e.g. { x: "month", y: field("date").bin(Calendar.weekday) })'
      );
    const cols = splitEntries(by.x, d);
    const rows = splitEntries(by.y, d);
    // Each row's place among the row keys, then each column's rows divided
    // by it. There is a cell for every pair, in row-major order, keyed by its
    // place in that order, never by a string of its two keys: keys may hold
    // any text ("6-15", "-5").
    const colGroups = [...cols.values()];
    const ids = rowIdsOf([...colGroups, ...rows.values()]);
    const rowOf = new Map<unknown, number>();
    ids.slice(colGroups.length).forEach((group, i) => {
      for (let j = 0; j < group.length; j++) rowOf.set(group[j], i);
    });
    const cellsOf = colGroups.map((group, c) =>
      Split.by(
        group,
        Int32Array.from(ids[c], (id) => rowOf.get(id) ?? -1),
        [...rows.keys()]
      )
    );
    const entries: [number, any[]][] = [];
    for (let r = 0; r < rows.size; r++)
      for (const cells of cellsOf) entries.push([entries.length, cells.at(r)]);
    return {
      entries: Split.of(entries),
      layoutOpts: {
        colKeys: [...cols.keys()],
        rowKeys: [...rows.keys()],
        colHasOrder: cols.hasOrder,
        rowHasOrder: rows.hasOrder,
      },
    };
  },
  axisFields: ({ by }) =>
    by ? { x: fieldNameOf(by.x), y: fieldNameOf(by.y) } : undefined,
  serialize: "table",
});
