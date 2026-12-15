// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Underlying Space — /internals/core/underlying-space
// </gofish-wiki>

/**
 * The `Merge` family: how the entries of a value column from two cells of a
 * key combine. It is the value of a `typed` value's `merge` option, one
 * Merge for every key or a record of them by key name
 * (`merge: { month: Merge.none("overlapping") }`). A key the record does not
 * name sums.
 *
 * `lib.ts` binds this module as `Merge` (`Merge.max`), and
 * `gofish-graphics/merge` exports the same module. A member with no required
 * option is a value as it is, and calling it sets options: `Merge.mean` is
 * `Merge.mean()`, and `Merge.mean({ weight: "sold" })` sets its weight
 * (#1133, `ast/strategyKind.ts`). `Merge.none` takes its reason as an
 * argument: `Merge.none("overlapping")`. A Merge is a plain object,
 * `{ kind, ...params }`, and that object is also its wire form. The kinds and
 * their params are declared once, in gofish-ir's `STRATEGIES` table.
 * `ast/merge.ts` checks a table's merges, resolves them, and folds entries
 * by them.
 */
import type { Frontend } from "gofish-ir";
import { bareKind, given } from "../ast/strategyKind";

/** A Merge: what a value's `merge` option takes, alone or per key. */
export type Merge = Frontend.MergeIR;

/** The Merge of kind `K`. */
type Kind<K extends Merge["kind"]> = Extract<Merge, { kind: K }>;

/** The sum of the entries. The default. */
export const sum = bareKind("Merge.sum", (): Kind<"sum"> => ({ kind: "sum" }));

/** The largest entry. The values must be ordered. */
export const max = bareKind("Merge.max", (): Kind<"max"> => ({ kind: "max" }));

/** The smallest entry. The values must be ordered. */
export const min = bareKind("Merge.min", (): Kind<"min"> => ({ kind: "min" }));

/** The entry of the earliest cell along the key. The key must be ordered. */
export const first = bareKind(
  "Merge.first",
  (): Kind<"first"> => ({ kind: "first" })
);

/** The entry of the latest cell along the key. The key must be ordered. */
export const last = bareKind(
  "Merge.last",
  (): Kind<"last"> => ({ kind: "last" })
);

/** The value every cell holds. The rows must agree, which `typed` data
 *  checks. */
export const constant = bareKind(
  "Merge.constant",
  (): Kind<"constant"> => ({ kind: "constant" })
);

/**
 * The mean of the entries. Bare, each cell counts once.
 *
 * @param weight A value column of the same table to weight each entry by.
 */
export const mean = bareKind(
  "Merge.mean",
  (opts: Omit<Kind<"mean">, "kind"> = {}): Kind<"mean"> => ({
    kind: "mean",
    ...given(opts),
  })
);

/**
 * No combination: combining the entries is an error.
 *
 * @param reason Why, for the error: `"overlapping"`, the same things are in
 *   more than one cell; `"holistic"`, the combination needs the raw rows.
 */
export const none = bareKind(
  "Merge.none",
  (reason?: Kind<"none">["reason"]): Kind<"none"> =>
    reason === undefined ? { kind: "none" } : { kind: "none", reason }
);
