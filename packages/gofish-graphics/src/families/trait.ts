// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Underlying Space — /internals/core/underlying-space
// </gofish-wiki>

/**
 * The `Trait` family: the traits a unit's values have, listed in a
 * unit definition's `traits`
 * (`Unit("USD", { traits: [Trait.summable()] })`).
 *
 * `lib.ts` binds this module as `Trait` (`Trait.summable()`), and
 * `gofish-graphics/trait` exports the same module. Unlike the strategy
 * families, a unit takes a set of traits, not one choice from them, and a
 * `Trait` value never reaches the wire: `Unit` turns each into the trait it
 * declares (`HasOrder`, `HasMidpoint`, `CanSum`; `unitTypeOf` in
 * `ast/schema.ts`), and that trait is what the wire carries. So the traits
 * are not in gofish-ir's `STRATEGIES` table.
 *
 * A trait may imply another, as a Swift protocol or a Lean class implies
 * its parents: `Trait.diverging()` implies `Trait.ordered()`, since a
 * midpoint is a point along an order. Listing both is allowed.
 *
 *  - `ordered()`: the unit's levels are ordered, first to last (`HasOrder`).
 *    It needs a domain of levels, `Domain.discrete(levels)`.
 *  - `diverging(midpoint?)`: the values diverge from a midpoint
 *    (`HasMidpoint`). Over levels it is in edge coordinates over them,
 *    `n / 2` for `n` levels by default, and it implies `ordered()`. Over
 *    numbers it is a value, `diverging(0)`, and a gradient puts its middle
 *    stop there.
 *  - `summable()`: the unit's amounts add up (`CanSum`). It needs a name.
 */
import type {
  DivergingTrait,
  OrderedTrait,
  SummableTrait,
} from "../ast/schema";

export type { Trait } from "../ast/schema";

/** The unit's levels are ordered, first to last, in the order the domain
 *  lists them (`HasOrder`): an ordinal axis over a column in the unit reads
 *  its groups as ordered. It needs a domain of levels,
 *  `Domain.discrete(levels)`. */
export const ordered = (): OrderedTrait => Object.freeze({ kind: "ordered" });

/** The unit's values diverge from a midpoint. Over a domain of levels
 *  (`Domain.discrete(levels)`), `midpoint` is in edge coordinates over
 *  them: 0 is the first level's leading edge, `n` the last level's trailing
 *  edge, and level `i` spans `[i, i + 1]`. The default, `n / 2`, is the
 *  middle of the middle level when `n` is odd, the boundary between the
 *  two middle levels when it is even. A stack over a column in the unit
 *  puts its 0 there, and it implies `Trait.ordered()`. Over numbers (a unit
 *  with no domain), `midpoint` is the value they diverge from, and is
 *  required: `Unit({ traits: [Trait.diverging(0)] })`. A gradient over a
 *  column in the unit puts its middle stop there, with the same change of
 *  color per unit of data on both sides. */
export const diverging = (midpoint?: number): DivergingTrait =>
  Object.freeze(
    midpoint === undefined
      ? { kind: "diverging" as const }
      : { kind: "diverging" as const, midpoint }
  );

/** The unit's amounts add up (`CanSum`): a sum of them means something
 *  (money, counts, lengths), so a `size` channel, `stack`, `tile`'s `size`
 *  and `.sum()` may sum a column in the unit. Amounts that do not add up
 *  (temperatures, prices, rates) are in a unit without it. */
export const summable = (): SummableTrait =>
  Object.freeze({ kind: "summable" });
