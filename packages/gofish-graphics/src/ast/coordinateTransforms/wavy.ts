import { CoordinateTransform, PIXEL_COORDINATES } from "./coord";

export const wavy = (): CoordinateTransform => {
  return {
    type: "wavy",
    coordinates: PIXEL_COORDINATES,
    transform: ([x, y]: [number, number]) => [
      x + 5 * Math.sin(y / 10),
      y + 5 * Math.sin(x / 10),
    ],
    domain: [
      { min: 0, max: 100, size: 100 },
      { min: 0, max: 100, size: 100 },
    ],
  };
};
