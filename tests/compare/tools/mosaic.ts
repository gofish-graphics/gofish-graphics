import * as duckdb from "@duckdb/duckdb-wasm";
import workerUrl from "@duckdb/duckdb-wasm/dist/duckdb-browser-base.worker.js?url";
import wasmUrl from "@duckdb/duckdb-wasm/dist/duckdb-base.wasm?url";
import { tableFromArrays, tableToIPC } from "@uwdata/flechette";
import * as vg from "@uwdata/vgplot";
import {
  BIN,
  COLOR,
  HEIGHT,
  MARGIN,
  RAMP,
  WIDTH,
  X_DOMAIN,
  Y_DOMAIN,
  type Tool,
} from "../charts";

let db: duckdb.AsyncDuckDB;
let connection: duckdb.AsyncDuckDBConnection;

export const tool: Tool = {
  // The bundle Mosaic loads by default, from node_modules and not from a CDN.
  async start() {
    db = new duckdb.AsyncDuckDB(new duckdb.VoidLogger(), new Worker(workerUrl));
    await db.instantiate(wasmUrl);
    connection = await db.connect();
  },

  async prepare(chart, columns) {
    const ipc = tableToIPC(tableFromArrays(columns), { format: "stream" })!;
    await connection.insertArrowFromIPCStream(ipc, { name: "points" });

    return async (container) => {
      // A new coordinator has an empty query cache, so every sample queries.
      const context = vg.createAPIContext({
        coordinator: new vg.Coordinator(
          vg.wasmConnector({ duckdb: db, connection }) as any,
          {
            logger: {
              ...console,
              log() {},
              info() {},
              debug() {},
              groupCollapsed() {},
              groupEnd() {},
            } as any,
          }
        ),
      }) as any;
      const x = vg.bin("x", { step: BIN });
      const y = vg.bin("y", { step: BIN });
      const element = context.plot(
        ...(chart === "histogram"
          ? [
              vg.rectY(vg.from("points"), { x, y: vg.count(), fill: COLOR }),
              vg.yNice(true),
            ]
          : [
              vg.rect(vg.from("points"), { x, y, fill: vg.count(), inset: 0 }),
              vg.yDomain(Y_DOMAIN),
              vg.colorScale("linear"),
              vg.colorRange(RAMP),
              vg.colorZero(true),
              vg.colorInterpolate("lab"),
            ]),
        vg.xDomain(X_DOMAIN),
        vg.width(WIDTH),
        vg.height(HEIGHT),
        vg.marginTop(MARGIN.top),
        vg.marginRight(MARGIN.right),
        vg.marginBottom(MARGIN.bottom),
        vg.marginLeft(MARGIN.left)
      );
      container.append(element);
      await element.value.synch.promise;
      return {
        marks: () => element.querySelectorAll("[aria-label=rect] rect").length,
        destroy: () => context.coordinator().clear(),
      };
    };
  },
};
