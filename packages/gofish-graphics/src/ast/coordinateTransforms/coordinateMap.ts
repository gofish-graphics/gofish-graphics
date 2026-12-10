// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Flattening the Scenegraph — /internals/layout/coord-flattening
// </gofish-wiki>

/**
 * The map between a coordinate space's coordinates and its box: the one place
 * that knows how the coordinates sit in the box, read by the placement of a
 * point (`dims.ts`), a polygon's data ring and the coord's guides.
 *
 * The box has two axes, and a space's first two coordinates ARE them, in
 * order: that is what the space's transform takes. A space may declare a
 * third coordinate, an affine function of the box point (a ternary space's
 * `c` is 100 less `a` and `b`). Three coordinates of a plane are not
 * independent, so they satisfy one linear relation, `weights · c = total`
 * at every point ({@link CoordinateMap.dependency}); a point is written in
 * all three and scaled so that it holds. Two coordinates are the identity
 * case, with no relation.
 *
 * The map is declared in data units. The coord's guides read it in the box's
 * coordinate units through the scopes' maps (`frameOf`): the same gradient
 * and offset hold there, and a third coordinate's own data-to-coordinate map
 * follows from the axes it reads, which must share their scale.
 */
import { getValue, isValue, scaleValue, type MaybeValue } from "../data";

type Pt = [number, number];

/** A coordinate as an affine function of a point `p` of the box:
 *  `gradient · p + offset`. */
export type Affine = { gradient: Pt; offset: number };

/** A space's coordinates as functions of its box (see the module comment). */
export type CoordinateMap = {
  /** Each coordinate as an affine function of the box point: the first two
   *  are the axes. */
  readonly coordinates: readonly Affine[];
  /** The relation three coordinates satisfy, `weights · c = total`; absent
   *  for two. */
  readonly dependency?: { weights: number[]; total: number };
};

const AXES: readonly Affine[] = [
  { gradient: [1, 0], offset: 0 },
  { gradient: [0, 1], offset: 0 },
];

/** The map of a space whose coordinates past the box's two axes are `more`
 *  (none, or one). */
export const coordinateMap = (more: readonly Affine[]): CoordinateMap => {
  const coordinates = [...AXES, ...more];
  if (more.length === 0) return { coordinates };
  if (more.length > 1)
    throw new Error(
      "[gofish] a coordinate space has at most three coordinates: more " +
        "than one relation among them has no one way to scale a point."
    );
  // The relation is the null vector of the 2x3 matrix of gradients: the
  // cross product of its two rows.
  const [gx, gy] = more[0].gradient;
  const weights = [-gx, -gy, 1];
  const total = weights.reduce((s, w, k) => s + w * coordinates[k].offset, 0);
  return { coordinates, dependency: { weights, total } };
};

/** The axis of the box coordinate `k` is, or undefined for a coordinate
 *  past the two. */
export const axisOfCoordinate = (k: number): 0 | 1 | undefined =>
  k === 0 || k === 1 ? k : undefined;

/** The box point where coordinate `i` is `ci` and coordinate `j` is `cj`. */
export const pointWhere = (
  map: CoordinateMap,
  i: number,
  ci: number,
  j: number,
  cj: number
): Pt =>
  solve(
    map,
    i,
    ci - map.coordinates[i].offset,
    j,
    cj - map.coordinates[j].offset
  );

/** The direction in the box in which coordinate `i` stays and coordinate
 *  `j` grows by `s`. */
export const stepWhere = (
  map: CoordinateMap,
  i: number,
  j: number,
  s: number
): Pt => solve(map, i, 0, j, s);

/** The `p` with `gradient_i · p = ri` and `gradient_j · p = rj`. */
const solve = (
  map: CoordinateMap,
  i: number,
  ri: number,
  j: number,
  rj: number
): Pt => {
  const [ax, ay] = map.coordinates[i].gradient;
  const [bx, by] = map.coordinates[j].gradient;
  const det = ax * by - ay * bx;
  if (det === 0)
    throw new Error(
      `[gofish] coordinates ${i} and ${j} of a space run the same way, so ` +
        `no one point has both values.`
    );
  return [(ri * by - ay * rj) / det, (ax * rj - ri * bx) / det];
};

/** Coordinate `k` at the box point `p`. */
export const coordinateAt = (map: CoordinateMap, k: number, p: Pt): number => {
  const { gradient, offset } = map.coordinates[k];
  return gradient[0] * p[0] + gradient[1] * p[1] + offset;
};

/**
 * A point written in all of a space's coordinates, as a point of the box:
 * scaled so its coordinates satisfy the space's relation (for a ternary
 * space, so its three shares add to 100: percents and raw counts both
 * work), and its first two, which are the box's axes. A data value keeps
 * its quantity and field (`scaleValue`). A point whose weighted sum is 0,
 * or no finite number, has no such scale.
 */
export const pointOf = (
  map: CoordinateMap,
  values: readonly MaybeValue<number>[],
  where: string
): [MaybeValue<number>, MaybeValue<number>] => {
  const { weights, total } = map.dependency!;
  const sum = values.reduce<number>(
    (s, v, k) => s + weights[k] * (isValue(v) ? (getValue(v) as number) : v),
    0
  );
  if (!(Number.isFinite(sum) && sum !== 0))
    throw new Error(
      `${where}: the coordinates of a point weigh ${sum} in all, so no ` +
        `scale puts them in this space.`
    );
  const k = total / sum;
  return [scaleValue(k, values[0]), scaleValue(k, values[1])];
};
