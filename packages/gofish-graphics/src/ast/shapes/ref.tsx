import { GoFishRef } from "../_ref";
import { GoFishNode, type Placeable } from "../_node";
import { isToken, Token } from "../createName";

/**
 * A chainable Ref. Property access (`.foo`, `[2]`) extends the path; `.path()`
 * is the variadic-segments escape hatch. The proxy *is* a GoFishRef
 * (`instanceof GoFishRef` holds), so it can be passed anywhere a Ref is
 * expected.
 *
 * Reserved names that can't be reached via dotted access (use `.path("name")`
 * or the array form `ref([token, "name", ...])` instead): see RESERVED_KEYS.
 */
export type RefProxy = GoFishRef & {
  path(...segments: (string | number)[]): RefProxy;
} & {
  readonly [k: string]: RefProxy;
};

/**
 * The plural of {@link RefProxy}: every node `selectAll(name)` finds, and,
 * with a path, every node the path finds in each of them.
 */
export type SelectAll = GoFishRef & {
  readonly multiplicity: "all";
  path(...segments: (string | number)[]): SelectAll;
} & {
  readonly [k: string]: SelectAll;
};

type Path = (Token | string | number)[];

/**
 * Names that pass through to the underlying GoFishRef instead of being
 * treated as path segments. Children registered with one of these names
 * cannot be reached via dotted access — fall back to `.path("name")` or
 * `ref([token, "name", ...])`.
 *
 * Includes:
 * - All instance fields of GoFishRef (public + private), derived from a
 *   sample instance so this stays in sync if fields are added/removed.
 * - All prototype members (methods, getters, private methods).
 * - Object.prototype names that JS/library code probes.
 * - `then` — must passthrough to undefined so the proxy isn't mistaken
 *   for a Promise by Solid reactivity / test runners.
 *
 * `path` is NOT in this set — it's the escape-hatch method, intercepted
 * before this lookup. Children named "path" need the array form.
 *
 * Built on first use, not when this module loads: an import cycle through
 * `_node.ts` can evaluate this module before `GoFishRef` is defined.
 */
const PLACEABLE_OPTIONAL_KEYS: readonly (keyof Placeable)[] = [
  "transform",
  "projectedTranslate",
  "localAnchor",
  "localSpan",
  "setExtent",
  "pinAnchor",
  "setSizeOnly",
  "spaceOn",
];
let reservedKeys: ReadonlySet<string> | undefined;
const RESERVED_KEYS = (): ReadonlySet<string> =>
  (reservedKeys ??= new Set<string>([
    // Instance fields of GoFishRef (public + private), read off a sample
    ...(Reflect.ownKeys(new GoFishRef({ selection: ["__sample__"] })).filter(
      (k): k is string => typeof k === "string"
    ) as string[]),
    // Prototype methods + getters
    ...(Reflect.ownKeys(GoFishRef.prototype).filter(
      (k): k is string => typeof k === "string"
    ) as string[]),
    // Object.prototype members consulted by language/library code
    "toString",
    "valueOf",
    "hasOwnProperty",
    "isPrototypeOf",
    "propertyIsEnumerable",
    "toLocaleString",
    "__proto__",
    // Thenable-detection probe — must passthrough to undefined so the proxy
    // is never mistaken for a Promise.
    "then",
    // Optional Placeable members a ref does not implement. Layout probes them on
    // whatever a child's `layout()` returns (the proxy, for a chainable ref), so
    // they must read `undefined`, not a path segment.
    ...PLACEABLE_OPTIONAL_KEYS,
  ]));

/** A path as a chainable ref: `ref`'s, or with `multiplicity: "all"`
 *  `selectAll`'s. */
function pathRef(selection: Path): RefProxy;
function pathRef(selection: Path, multiplicity: "all"): SelectAll;
function pathRef(selection: Path, multiplicity?: "all"): GoFishRef {
  const target = new GoFishRef({ selection, multiplicity });
  const extend = (...segments: (string | number)[]) =>
    pathRef([...selection, ...segments], multiplicity as "all");
  return new Proxy(target, {
    get(t, prop, receiver) {
      if (typeof prop === "symbol") return Reflect.get(t, prop, receiver);
      if (prop === "path") return extend;
      if (RESERVED_KEYS().has(prop)) return Reflect.get(t, prop, receiver);
      // Numeric-string keys (proxy[2], proxy["3"]) coerce to number so
      // resolveSelection treats them as positional indices, not scope-tags.
      const seg: string | number = /^\d+$/.test(prop) ? Number(prop) : prop;
      return extend(seg);
    },
  });
}

/**
 * `ref(name)`: one named node, in a layout (looked up at layout time) or as
 * chart data (looked up when the chart is built; an error unless exactly one
 * node matches). A token's ref takes a path. {@link selectAll} is the plural.
 */
export function ref(token: Token): RefProxy;
export function ref(
  selectionOrNode:
    | string
    | (Token | string | number)[]
    | GoFishNode
    | { __ref: GoFishNode }
): GoFishRef;
export function ref(selectionOrNode: any): GoFishRef {
  if (isToken(selectionOrNode)) {
    return pathRef([selectionOrNode]);
  }
  if (typeof selectionOrNode === "string" || Array.isArray(selectionOrNode)) {
    return new GoFishRef({ selection: selectionOrNode });
  } else if ("__ref" in selectionOrNode) {
    return new GoFishRef({ node: selectionOrNode.__ref });
  } else {
    return new GoFishRef({ node: selectionOrNode });
  }
}

/**
 * `selectAll(name)`: every node named `name` (a string, or a `createName`
 * token, which names every node a repeated mark made), as chart data. A path
 * after it (`selectAll("boxes").out`) steps into each of them, as a `ref`'s
 * path steps into one. Names are looked up when the chart is built, so a
 * layer may be named after the selection is written.
 */
export const selectAll = (name: string | Token): SelectAll =>
  pathRef([name], "all");
