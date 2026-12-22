import { CoordinateTransform } from "./coord";
import { RADIAN } from "../measure";

export const polar_DEPRECATED = (): CoordinateTransform => {
  return {
    type: "polar_DEPRECATED",
    // The radius first, in pixels, then the angle, in radians.
    coordinates: [{ name: "x" }, { name: "y", unit: RADIAN }],
    transform: ([r, theta]: [number, number]) => [
      r * Math.cos(theta),
      r * Math.sin(theta),
    ],
    domain: [
      { min: 0, max: 100, size: 100 },
      { min: 0, max: 2 * Math.PI, size: 2 * Math.PI },
    ],
  };
};
