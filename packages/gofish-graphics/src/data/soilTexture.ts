/**
 * The USDA soil texture triangle: the 12 texture classes as polygons, and 25
 * soil samples. Every composition is in percent, clay + sand + silt = 100.
 *
 * A class's `ring` lists its vertices as [clay, sand, silt], the order of
 * `Coord.ternary()`'s coordinates a, b, c (clay at the top corner, sand at
 * the bottom left, silt at the bottom right). The boundaries are the USDA
 * class definitions in the Soil Survey Manual: clay 7/12/20/27/35/40, silt
 * 28/40/50/80, sand 20/45/52, and the two sloped lines silt + 1.5 clay = 15
 * and silt + 2 clay = 30. A class's `clay`, `sand` and `silt` are where
 * its name sits, the USDA figure's placements.
 *
 * The samples are synthetic, clustered the way field soils are (most are
 * loams, few are near the corners), each tagged with the class it falls in.
 */

export type SoilClass = {
  texture: string;
  ring: [number, number, number][];
  clay: number;
  sand: number;
  silt: number;
};

export type SoilSample = {
  clay: number;
  sand: number;
  silt: number;
  texture: string;
};

export const soilClasses: SoilClass[] = [
  {
    texture: "clay",
    ring: [
      [100, 0, 0],
      [55, 45, 0],
      [40, 45, 15],
      [40, 20, 40],
      [60, 0, 40],
    ],
    clay: 60,
    sand: 20,
    silt: 20,
  },
  {
    texture: "sandy clay",
    ring: [
      [55, 45, 0],
      [35, 65, 0],
      [35, 45, 20],
    ],
    clay: 42,
    sand: 51,
    silt: 7,
  },
  {
    texture: "silty clay",
    ring: [
      [60, 0, 40],
      [40, 20, 40],
      [40, 0, 60],
    ],
    clay: 47,
    sand: 7,
    silt: 46,
  },
  {
    texture: "sandy clay loam",
    ring: [
      [35, 65, 0],
      [20, 80, 0],
      [20, 52, 28],
      [27, 45, 28],
      [35, 45, 20],
    ],
    clay: 28,
    sand: 60,
    silt: 12,
  },
  {
    texture: "clay loam",
    ring: [
      [40, 45, 15],
      [27, 45, 28],
      [27, 20, 53],
      [40, 20, 40],
    ],
    clay: 34,
    sand: 32,
    silt: 34,
  },
  {
    texture: "silty clay loam",
    ring: [
      [40, 20, 40],
      [27, 20, 53],
      [27, 0, 73],
      [40, 0, 60],
    ],
    clay: 33,
    sand: 9,
    silt: 58,
  },
  {
    texture: "loam",
    ring: [
      [27, 45, 28],
      [20, 52, 28],
      [7, 52, 41],
      [7, 43, 50],
      [27, 23, 50],
    ],
    clay: 19,
    sand: 41,
    silt: 40,
  },
  {
    texture: "silt loam",
    ring: [
      [27, 23, 50],
      [7, 43, 50],
      [0, 50, 50],
      [0, 20, 80],
      [12, 8, 80],
      [12, 0, 88],
      [27, 0, 73],
    ],
    clay: 13,
    sand: 22,
    silt: 65,
  },
  {
    texture: "silt",
    ring: [
      [12, 8, 80],
      [0, 20, 80],
      [0, 0, 100],
      [12, 0, 88],
    ],
    clay: 5,
    sand: 7,
    silt: 88,
  },
  {
    texture: "sandy loam",
    ring: [
      [20, 80, 0],
      [15, 85, 0],
      [0, 70, 30],
      [0, 50, 50],
      [7, 43, 50],
      [7, 52, 41],
      [20, 52, 28],
    ],
    clay: 12,
    sand: 63,
    silt: 25,
  },
  {
    texture: "loamy sand",
    ring: [
      [15, 85, 0],
      [10, 90, 0],
      [0, 85, 15],
      [0, 70, 30],
    ],
    clay: 6,
    sand: 80,
    silt: 14,
  },
  {
    texture: "sand",
    ring: [
      [10, 90, 0],
      [0, 100, 0],
      [0, 85, 15],
    ],
    clay: 3,
    sand: 92,
    silt: 5,
  },
];

export const soilSamples: SoilSample[] = [
  { clay: 18.5, sand: 41.2, silt: 40.3, texture: "loam" },
  { clay: 16.6, sand: 18.8, silt: 64.6, texture: "silt loam" },
  { clay: 32.7, sand: 28.9, silt: 38.4, texture: "clay loam" },
  { clay: 45.5, sand: 42.6, silt: 11.9, texture: "clay" },
  { clay: 29.1, sand: 13.3, silt: 57.6, texture: "silty clay loam" },
  { clay: 16.2, sand: 69.3, silt: 14.5, texture: "sandy loam" },
  { clay: 11.1, sand: 48.8, silt: 40.1, texture: "loam" },
  { clay: 11.9, sand: 43.7, silt: 44.4, texture: "loam" },
  { clay: 11, sand: 34.7, silt: 54.3, texture: "silt loam" },
  { clay: 29.8, sand: 42.7, silt: 27.5, texture: "clay loam" },
  { clay: 38.3, sand: 37.7, silt: 24, texture: "clay loam" },
  { clay: 31.4, sand: 11.3, silt: 57.3, texture: "silty clay loam" },
  { clay: 16.2, sand: 70.8, silt: 13, texture: "sandy loam" },
  { clay: 12.8, sand: 37.9, silt: 49.3, texture: "loam" },
  { clay: 20.2, sand: 44.2, silt: 35.6, texture: "loam" },
  { clay: 7, sand: 37, silt: 56, texture: "silt loam" },
  { clay: 40.6, sand: 23.6, silt: 35.8, texture: "clay" },
  { clay: 38.6, sand: 44.3, silt: 17.1, texture: "clay loam" },
  { clay: 27.2, sand: 12, silt: 60.8, texture: "silty clay loam" },
  { clay: 11.4, sand: 72.3, silt: 16.3, texture: "sandy loam" },
  { clay: 2, sand: 47.7, silt: 50.3, texture: "silt loam" },
  { clay: 23.8, sand: 27.8, silt: 48.4, texture: "loam" },
  { clay: 6.5, sand: 34.3, silt: 59.2, texture: "silt loam" },
  { clay: 38.1, sand: 42.1, silt: 19.8, texture: "clay loam" },
  { clay: 45.5, sand: 32.6, silt: 21.9, texture: "clay" },
];
