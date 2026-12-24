/**
 * The widget's Arrow decode: Arrow IPC bytes, as Python writes them
 * (`data_to_arrow_bytes` in `gofish/arrow_utils.py`), into the list a chart
 * reads. The notebook widget decodes every table and every callback
 * result with it, and the Python parity harness (`tests/harness/main.ts`)
 * decodes its tables with the same function, so parity tests this transport.
 *
 * A table is a list, one Arrow column of its items (see `arrowTransport.ts`),
 * so the decode is always the same: column 0 is the list. Its values are
 * converted by `Serialize.listOfVector`, the conversion `chart(table)` reads an
 * Arrow table with in JS (`arrow.ts` in gofish-graphics lists its rules), so
 * a column means the same from Python and from JS, and records stay columns
 * until something reads a row.
 *
 * The decode attaches types and leaves converting values to `applySchema`,
 * which every reader of the rows runs first: a table is chart data, and a
 * callback's result goes through `applySchema` where the deserializer reads
 * it (an accessor's values, a `derive`'s rows). A type the rows were typed
 * with (`typed(rows, values=...)`, the `values` on the table reference) wins
 * over the decode's type, except an entry of `{}`, which declares no type and
 * keeps the decode's (`typedRows`).
 */

import * as Arrow from "apache-arrow";
import { Serialize } from "gofish-graphics";

/** Decode base64 Arrow IPC streams, one per table id, into each table's
 *  list (see the module comment): a shipped document's `tables`, and those
 *  of a bridge call's reply. */
export function decodeTables(
  b64s: Record<string, string>
): Record<string, unknown[]> {
  return Object.fromEntries(
    Object.entries(b64s).map(([id, b64]) => [id, arrowB64ToRows(b64)])
  );
}

/** Decode one base64 Arrow IPC stream into its list (see the module
 *  comment). */
export function arrowB64ToRows(b64: string): unknown[] {
  return arrowTableToRows(
    Arrow.tableFromIPC(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)))
  );
}

/** Decode an Arrow table into the list it holds, its column 0 (see the
 *  module comment). */
export function arrowTableToRows(table: Arrow.Table): unknown[] {
  if (table.numCols !== 1) {
    throw new Error(
      `Arrow transport: a table is one column of its items, but this one ` +
        `has ${table.numCols} (${table.schema.fields.map((f) => f.name)})`
    );
  }
  return Serialize.listOfVector(table.getChildAt(0)!, table.schema.fields[0]);
}
