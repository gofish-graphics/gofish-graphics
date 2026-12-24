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
 * declares (`HasOrder`, `HasMidpoint`, `HasCycle`, `CanSum`, a unit's
 * `difference`;
 * `unitTypeOf` in `ast/schema.ts`), and that trait is what the wire carries. So the traits
 * are not in gofish-ir's `STRATEGIES` table.
 *
 * A trait may imply another, as a Swift protocol or a Lean class implies
 * its parents: `Trait.diverging()` implies `Trait.ordered()`, since a
 * midpoint is a point along an order, and over numbers `Trait.cyclic()`
 * implies `Trait.point()`, since a loop has no zero. Listing both is allowed.
 *
 *  - `ordered()`: the unit's levels are ordered, first to last (`HasOrder`).
 *    It needs a domain of levels, `Domain.discrete(levels)`.
 *  - `diverging(midpoint?)`: the values diverge from a midpoint
 *    (`HasMidpoint`). Over levels it is in edge coordinates over them,
 *    `n / 2` for `n` levels by default, and it implies `ordered()`. Over
 *    numbers it is a value between their ends, `diverging(0)`, and a
 *    gradient puts its middle stop there.
 *  - `summable()`: the unit's amounts add up (`CanSum`). It needs a name.
 *  - `point({ difference? })`: the unit's values are points with no real
 *    zero (`HasUnit.difference`). It needs a name, and excludes
 *    `summable()`, since two points do not add up.
 *  - `cyclic()`: the two ends of the unit's domain are joined (`HasCycle`).
 *    It needs a domain of levels, or of numbers with both ends, and excludes
 *    `ordered()`, `diverging()` and `summable()`.
 */
import type {
  CyclicTrait,
  DivergingTrait,
  OrderedTrait,
  PointTrait,
  SummableTrait,
  Unit,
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
 *  with no domain, or with `Domain.continuous({ min, max })`), `midpoint` is
 *  the value they diverge from, between the ends, and is required:
 *  `Unit({ traits: [Trait.diverging(0)] })`. A gradient over a column in the
 *  unit puts its middle stop there, with the same change of color per unit of
 *  data on both sides. */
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

/** The unit's values are points, with no zero of their own: 0 °C is a place
 *  on the scale, not no temperature, and 20 °C is not twice 10 °C. A size
 *  channel (`h`, `w`, `r`, ...) draws from 0, so it refuses a column in the
 *  unit; a position, or a mark between two points, takes one. The
 *  differences of points are amounts, in a unit of their own: "Δ°C", which
 *  adds up, for `Unit("°C", { traits: [Trait.point()] })`, or `difference`,
 *  a `Unit` whose amounts add up. */
export const point = ({ difference }: { difference?: Unit } = {}): PointTrait =>
  Object.freeze(
    difference === undefined
      ? { kind: "point" as const }
      : { kind: "point" as const, difference }
  );

/** The two ends of the unit's domain are joined: north-northwest is next to
 *  north, and 360° is 0°. The domain is one turn, so it is a list of levels
 *  or numbers with both ends, and it says where the loop is cut on a straight
 *  axis: 0 to 360, or -180 to 180. Numbers are read in one turn, `min` up to
 *  but not including `max`, so 370 is 10 and 360 is 0. A mean of them is the
 *  mean direction, and a sum, a median, a largest and a smallest are errors.
 *  Numbers on a loop have no zero, so the trait implies `Trait.point()`. A
 *  line that runs along the loop closes where its axis is a full turn, and a
 *  `time.sequence` by it repeats. */
export const cyclic = (): CyclicTrait => Object.freeze({ kind: "cyclic" });
