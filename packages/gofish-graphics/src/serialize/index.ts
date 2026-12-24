/**
 * Frontend-IR serialization for GoFish: the emitter (`toJSON`), the
 * deserializer (`buildIR`, `renderIR`), and the {@link DeriveBridge} a host
 * supplies to run the Python callbacks a document names.
 *
 * @see {@link ./fromJSON.ts} for the deserializer.
 * @see {@link ./registry.ts} for the factory table and the bridge contract.
 */

export { BridgeRef } from "./bridgeRef";

export {
  FACTORIES,
  OPERATOR_BUILDERS,
  CONSTRAINT_FACTORIES,
  rebuild,
  type BridgeReply,
  type DeriveBridge,
} from "./registry";

// Column types (schema.ts) a host attaches to the rows it decodes, the way
// `typed` attaches them: the Python hosts' Arrow decode marks a
// timestamp or date column as a time (`Unit.time({ zone })`) in its zone.
export {
  getColumnTypes,
  setColumnTypes,
  type ColumnTypes,
} from "../ast/schema";

// Arrow columns as the lists a chart reads: the Python hosts decode their
// tables with the conversion `chart(table)` uses.
export { listOfVector, type ArrowField, type ArrowVector } from "../ast/arrow";

export {
  buildIR,
  readIR,
  renderIR,
  mapOperator,
  unwrapOpts,
  type RenderIROptions,
} from "./fromJSON";

// The chart in the page as one SVG, for a host that saves it.
export { paintedSVG } from "../ast/gofish";

export { toJSON } from "./toJSON";

export { withWire, wireOf } from "../ast/wire";

export { RESOLVE_ROWS } from "../ast/channels";
