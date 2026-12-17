import { CoordinateTransform, PIXEL_COORDINATES } from "./coord";

export const linear = (): CoordinateTransform => {
  return {
    type: "linear",
    coordinates: PIXEL_COORDINATES,
    transform: ([x, y]: [number, number]) => [x, y],
    domain: [
      { min: 0, max: 100, size: 100 },
      { min: 0, max: 100, size: 100 },
    ],
  };
};
