// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Frontend IR — /internals/frontend/serialization
// </gofish-wiki>

/**
 * A ref as data crossing the bridge: its index in the call's refs. A live
 * `GoFishRef` is a class instance over the render's nodes, so it cannot
 * cross as data; this stands in for it, in a call's rows and in a reply's
 * tables alike. A transport carries it as a value of its own type (the Arrow
 * codec: the extension type `gofish.ref`), never as a row that looks like
 * one, so no data can be read as a ref, and no ref adds keys to data.
 */
export class BridgeRef {
  constructor(readonly index: number) {}
}
