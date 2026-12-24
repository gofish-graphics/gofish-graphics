import { Frontend } from "gofish-ir";
import { CoordinateTransform } from "./coord";
import { RADIAN } from "../measure";
import { emSize, isFr, isLength, printLength } from "../length";

export type PolarOptions = {
  /** Hole radius in pixels or percent(n) of the outer radius. Default 0 (filled disc). */
  innerRadius?: CoordinateTransform["innerRadius"];
  /** Total angular sweep in radians. Default 2π (full circle). */
  centralAngle?: number;
  /**
   * The angle where the angular axis's 0 sits: radians, measured
   * counter-clockwise from 3 o'clock. Data 0 on θ always maps here, whatever
   * the θ range and `centralAngle` (a centered stack centers on it). Default
   * 0 for `polar()` (3 o'clock) and π/2 for `clock()` (12 o'clock).
   */
  baselineAngle?: number;
  /**
   * +1 counter-clockwise, -1 clockwise. Default +1 for `polar()` and -1 for
   * `clock()`.
   */
  direction?: 1 | -1;
  /** Screen-space center offset. Default [0,0]. */
  center?: [number, number];
};

/** Reject a hole that fits a plot of no size: a length that is no pixels or
 *  percent, a negative radius, or one as large as the outer radius. A hole too
 *  large for the plot it is given is a layout warning (`noRing`). */
const checkInnerRadius = (r: NonNullable<PolarOptions["innerRadius"]>) => {
  const given = isLength(r) ? printLength(r) : String(r);
  if (isLength(r) && (isFr(r) || emSize(r) !== undefined))
    throw new Error(`innerRadius takes pixels or percent(n), not ${given}.`);
  const { percent = 0, px = 0 } = isLength(r)
    ? (r as { percent?: number; px?: number })
    : { px: r };
  const negative = Math.max(percent, px) <= 0 && Math.min(percent, px) < 0;
  if (!Number.isFinite(percent + px) || negative || (percent >= 100 && px >= 0))
    throw new Error(
      `innerRadius must be nonnegative and smaller than the outer radius, ` +
        `got ${given}.`
    );
};

/**
 * The polar family: one transform, (θ, r) → plane, whose presets differ only
 * in the angular convention they default to (`baselineAngle`, `direction`).
 * θ is axis 0 (`x`, or the declared name `theta`), r is axis 1 (`y`, or `r`).
 * See `dims` in dims.ts. The plane is y-up, so a positive `direction` turns
 * counter-clockwise on screen. The options expose GoTree's `StartAngle` /
 * `CentralAngle` / `Direction` / `InnerRadius` / `PolarCenter`.
 *
 * A preset's defaults are the ones its descriptor declares (gofish-ir's
 * `COORDS`), which Python's `Coord.polar()` / `Coord.clock()` and the API
 * reference are generated from, so the two languages default alike.
 */
export const polarPreset = (type: "polar" | "clock") => {
  const defaults = Object.fromEntries(
    Object.entries(Frontend.resolveFields(Frontend.COORDS[type])).map(
      ([key, field]) => [key, field.default]
    )
  ) as Required<PolarOptions>;
  return (opts: PolarOptions = {}): CoordinateTransform => {
    const {
      innerRadius = defaults.innerRadius,
      centralAngle = defaults.centralAngle,
      baselineAngle = defaults.baselineAngle,
      direction = defaults.direction,
      center = defaults.center,
    } = opts;
    checkInnerRadius(innerRadius);
    return {
      type,
      polar: true,
      transform: ([theta, r]: [number, number]) => [
        center[0] + r * Math.cos(baselineAngle + direction * theta),
        center[1] + r * Math.sin(baselineAngle + direction * theta),
      ],
      coordinates: [
        // The angle is in radians, and the radius in pixels (no unit): a pixel size
        // is a length on r, and a point on θ.
        {
          name: "theta",
          unit: RADIAN,
          traits: { HasCycle: { period: 2 * Math.PI } },
        },
        // The radius ends at the center: nothing is below it.
        { name: "r", traits: { HasZero: {}, HasEnds: { min: 0 } } },
      ],
      innerRadius,
      // domain[0] is the angular budget (CentralAngle); coord.layout reads its
      // `size` as the θ space children are allotted, replacing the old 2π literal.
      // domain[1].max (radius) is still a placeholder used only by the debug grid;
      // axis ticks read the resolved underlying space, not this.
      domain: [
        { min: 0, max: centralAngle, size: centralAngle },
        { min: 0, max: 100, size: 100 },
      ],
    };
  };
};

/**
 * Polar coordinates in the math convention: θ=0 at 3 o'clock (+x), increasing
 * counter-clockwise. For θ=0 at 12 o'clock increasing clockwise, use
 * `clock()`.
 */
export const polar = polarPreset("polar");
