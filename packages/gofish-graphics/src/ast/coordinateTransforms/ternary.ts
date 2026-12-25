import { CoordinateTransform } from "./coord";
import { interval } from "../../util/interval";
import { PERCENT } from "../measure";

/** The whole the three shares add to: they are percents. */
const WHOLE = 100;
/** The height of the unit equilateral triangle. */
const H = Math.sqrt(3) / 2;

/** What `fit` returns: the budget plus the budget-to-pixels map. */
type Fitted = ReturnType<NonNullable<CoordinateTransform["fit"]>>;

/**
 * The unit triangle a point of shares maps to (y up): `a` at the top corner
 * (1/2, √3/2), `b` at the bottom left (0, 0) and `c` at the bottom right
 * (1, 0). The box's axes are `a` and `b`, and `c` is the whole less them.
 * The map is affine, so nothing bends.
 */
const unitPoint = ([a, b]: [number, number]): [number, number] => {
  const c = WHOLE - a - b;
  return [(a / 2 + c) / WHOLE, (a * H) / WHOLE];
};

/**
 * Ternary coordinates: three shares of a whole, `a` at the top corner, `b`
 * at the bottom left and `c` at the bottom right, the letters Plotly uses.
 * A point is written in all three (`scatter({ dims: { a, b, c } })`) and is
 * divided by its own sum, so its shares add to 100 percent: percents and raw
 * counts both work, with no option.
 *
 * The box has two dimensions and three names. Its axes are `a` and `b`, in
 * percent, and `c` is 100 less them; `x` and `y` are those two axes, as in
 * every space. Like `geo`, the space frames its own window, its coordinate
 * units are its data units (percent), and `fit` puts the triangle in the
 * pixel box with one scale factor, so the triangle stays equilateral.
 */
export const ternary = (): CoordinateTransform => {
  const window = interval(0, WHOLE);
  // A share of a whole is never below 0. That none is above the whole then
  // follows, as the three add to it.
  const traits = { HasEnds: { min: 0 } };
  let memo: { key: string; value: Fitted } | undefined;
  return {
    type: "ternary",
    coordinates: [
      { name: "a", window, unit: PERCENT, traits },
      { name: "b", window, unit: PERCENT, traits },
      // c is the whole less a and b.
      {
        name: "c",
        window,
        unit: PERCENT,
        traits,
        of: { gradient: [-1, -1], offset: WHOLE },
      },
    ],
    // Used only before `fit` has run: the unit triangle.
    transform: unitPoint,
    domain: [
      { min: 0, max: WHOLE, size: WHOLE },
      { min: 0, max: WHOLE, size: WHOLE },
    ],
    fit: ({ size, padding }) => {
      const key = `${size[0]},${size[1]},${padding}`;
      if (memo?.key === key) return memo.value;
      const boxW = Math.max(size[0] - 2 * padding, 1);
      const boxH = Math.max(size[1] - 2 * padding, 1);
      // The triangle's extent is its corners': one side wide, H high.
      const scale = Math.min(boxW, boxH / H);
      const value = {
        budget: [WHOLE, WHOLE] as [number, number],
        transform: (p: [number, number]): [number, number] => {
          const [x, y] = unitPoint(p);
          return [x * scale, y * scale];
        },
        extent: { width: scale, height: H * scale },
      };
      memo = { key, value };
      return value;
    },
  };
};
