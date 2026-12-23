// Sample data + color scale shared by the GoTree gallery stories. Kept as a
// standalone module (not in `src/`) so the docs example scanner treats it as a
// dataset: gallery snippets import `{ flareVis, byDepth }` and the module's
// contents are shown alongside the example. See apps/docs CLAUDE.md.

// The flare-vis hierarchy: the classic Flare "vis" package tree (its util
// subtree), vendored from BIT-VIS/gotree (app/hierarchicalData/flare-vis.json,
// MIT). 47 nodes: 1 root, 19 children and 27 grandchildren, in uneven fans, with
// a numeric `value` on every leaf. Every picture in the GoTree gallery draws
// this tree, so the gallery ports draw it too.
export type FlareNode = {
  name: string;
  class?: string;
  value?: number;
  children?: FlareNode[];
};

export const flareVis: FlareNode = {
  name: "util",
  class: "O",
  children: [
    { name: "Arrays", class: "O", value: 8258 },
    {
      name: "Colors",
      class: "B",
      children: [
        { name: "red", class: "B", value: 6001 },
        { name: "green", class: "B", value: 4000 },
      ],
    },
    {
      name: "Dates",
      class: "C",
      children: [
        { name: "Spring", class: "C", value: 4000 },
        { name: "autumn", class: "C", value: 4217 },
      ],
    },
    { name: "Displays", class: "O", value: 12555 },
    { name: "Filter", class: "O", value: 2324 },
    {
      name: "Geometry",
      class: "D",
      children: [
        { name: "rect", class: "D", value: 4000 },
        { name: "rect", class: "D", value: 6993 },
      ],
    },
    {
      name: "heap",
      class: "E",
      children: [
        { name: "FibonacciHeap", class: "E", value: 9354 },
        { name: "HeapNode", class: "E", value: 1233 },
      ],
    },
    { name: "IEvaluable", class: "O", value: 3335 },
    { name: "IPredicate", class: "O", value: 5383 },
    { name: "IValueProxy", class: "O", value: 2874 },
    {
      name: "math",
      class: "F",
      children: [
        { name: "DenseMatrix", class: "F", value: 3165 },
        { name: "IMatrix", class: "F", value: 2815 },
        { name: "SparseMatrix", class: "F", value: 3366 },
      ],
    },
    {
      name: "Maths",
      class: "G",
      children: [
        { name: "Algebra", class: "G", value: 4000 },
        { name: "Numerical", class: "G", value: 10000 },
        { name: "Fundamental", class: "G", value: 2000 },
        { name: "Quantification", class: "G", value: 1705 },
      ],
    },
    { name: "Orientation", class: "O", value: 3486 },
    {
      name: "palette",
      class: "H",
      children: [
        { name: "ColorPalette", class: "H", value: 6367 },
        { name: "Palette", class: "H", value: 1229 },
        { name: "ShapePalette", class: "H", value: 2059 },
        { name: "SizePalette", class: "H", value: 2291 },
      ],
    },
    { name: "Property", class: "O", value: 5559 },
    {
      name: "Shapes",
      class: "I",
      children: [
        { name: "Triangle", class: "I", value: 4000 },
        { name: "Rectangle", class: "I", value: 3000 },
        { name: "Circle", class: "I", value: 5000 },
        { name: "Ellipse", class: "I", value: 7000 },
      ],
    },
    { name: "Sort", class: "O", value: 6887 },
    { name: "Stats", class: "O", value: 6557 },
    {
      name: "Strings",
      class: "J",
      children: [
        { name: "SingleChar", class: "J", value: 2026 },
        { name: "Length20", class: "J", value: 6000 },
        { name: "Length50", class: "J", value: 5000 },
        { name: "Length100", class: "J", value: 8000 },
      ],
    },
  ],
};

// A small sample tree (13 nodes, 3 levels, uneven) with leaf `value`s. Only
// the gallery ports that wait on library work still draw it (see GALLERY.md).
export const sampleTree = {
  name: "root",
  children: [
    {
      name: "A",
      children: [
        { name: "A1", value: 4 },
        { name: "A2", value: 2 },
        { name: "A3", value: 3 },
      ],
    },
    {
      name: "B",
      children: [
        { name: "B1", value: 5 },
        {
          name: "B2",
          children: [
            { name: "B2a", value: 2 },
            { name: "B2b", value: 1 },
          ],
        },
      ],
    },
    {
      name: "C",
      children: [
        { name: "C1", value: 3 },
        { name: "C2", value: 2 },
      ],
    },
  ],
};

// Sequential blue ramp, dark at the root → light at the leaves.
export const depthBlues = [
  "#08306b",
  "#2171b5",
  "#6baed6",
  "#c6dbef",
  "#deebf7",
];

// GoTree's default color range, #2171b5 → #deebf7, sampled at flare-vis's three
// depths: the root, its children and its grandchildren.
export const gotreeBlues = ["#2171b5", "#84aed8", "#deebf7"];

export const byDepth =
  (range: string[] = depthBlues) =>
  (d: any) =>
    range[Math.min(d.depth, range.length - 1)];
