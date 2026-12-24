/**
 * The left-step periodic table (Janet, 1928), drawn flat, wound on a
 * spiral and laid along a race track. The layout is the ordinary `table`
 * in all three; only the coord differs (the snail periodic table, #1347).
 *
 * Benfey's snail, whose lobes bulge out for the d and f blocks, needs a
 * path made of pieces and is not drawn here.
 */
import type { Meta, StoryObj } from "@storybook/html";
import { initializeContainer } from "../helper";
import {
  chart,
  field,
  rect,
  table,
  Binning,
  Color,
  Coord,
} from "../../src/lib";

const meta: Meta = {
  title: "Forward Syntax/Periodic Snail",
};
export default meta;

// prettier-ignore
const SYMBOLS = [
  "H", "He", "Li", "Be", "B", "C", "N", "O", "F", "Ne",
  "Na", "Mg", "Al", "Si", "P", "S", "Cl", "Ar", "K", "Ca",
  "Sc", "Ti", "V", "Cr", "Mn", "Fe", "Co", "Ni", "Cu", "Zn",
  "Ga", "Ge", "As", "Se", "Br", "Kr", "Rb", "Sr", "Y", "Zr",
  "Nb", "Mo", "Tc", "Ru", "Rh", "Pd", "Ag", "Cd", "In", "Sn",
  "Sb", "Te", "I", "Xe", "Cs", "Ba", "La", "Ce", "Pr", "Nd",
  "Pm", "Sm", "Eu", "Gd", "Tb", "Dy", "Ho", "Er", "Tm", "Yb",
  "Lu", "Hf", "Ta", "W", "Re", "Os", "Ir", "Pt", "Au", "Hg",
  "Tl", "Pb", "Bi", "Po", "At", "Rn", "Fr", "Ra", "Ac", "Th",
  "Pa", "U", "Np", "Pu", "Am", "Cm", "Bk", "Cf", "Es", "Fm",
  "Md", "No", "Lr", "Rf", "Db", "Sg", "Bh", "Hs", "Mt", "Ds",
  "Rg", "Cn", "Nh", "Fl", "Mc", "Lv", "Ts", "Og",
];

/** The left-step table: row n + l, and in each row the f, d, p and s
 *  blocks from left to right, 14, 10, 6 and 2 columns wide. Elements fill
 *  the subshells in Madelung order, which within a row is f, d, p, s. */
const leftStepTable = () => {
  const blocks = ["s", "p", "d", "f"] as const;
  const firstCol = { f: 1, d: 15, p: 25, s: 31 };
  const rows: {
    z: number;
    symbol: string;
    block: string;
    row: number;
    col: number;
  }[] = [];
  let z = 1;
  for (let row = 1; z <= SYMBOLS.length; row++) {
    for (let l = 3; l >= 0; l--) {
      if (row - l < l + 1) continue; // no such subshell: n must exceed l
      const block = blocks[l];
      for (let k = 0; k < 4 * l + 2 && z <= SYMBOLS.length; k++, z++)
        rows.push({
          z,
          symbol: SYMBOLS[z - 1],
          block,
          row,
          col: firstCol[block] + k,
        });
    }
  }
  return rows;
};

const BLOCKS = Color.palette({
  s: "#f4a6a6",
  p: "#f7d58b",
  d: "#9ccbe8",
  f: "#b8dca0",
});

const grid = table({
  by: {
    x: field("col").bin(Binning.step(1)),
    y: field("row").bin(Binning.step(1)),
  },
});
// `field("block")`, not the bare `"block"`: the table makes a cell for every
// column and row, and over a cell with no element a bare string cannot be
// told from a color name, so it would be drawn in the color "block" (black).
const cell = rect({ fill: field("block"), stroke: "white" }).label("symbol", {
  placement: "center",
  font: { size: 9 },
});

/** The flat table: the spec the coords below wind. */
export const Flat: StoryObj = {
  render: () => {
    const container = initializeContainer();
    chart(leftStepTable(), { scales: { discrete: { color: BLOCKS } }, axes: false, w: 800, h: 240 })
      .flow(grid)
      .mark(cell)
      .render(container);
    return container;
  },
};

// One row a turn: the end of each row meets the start of the next.
export const Spiral: StoryObj = {
  tags: ["gallery"],
  parameters: {
    gallery: {
      title: "Periodic Spiral",
      description:
        "The 118 elements in Janet's left-step periodic table wound on a spiral, one row a turn, so each row runs on into the next and the s, p, d and f blocks form colored sectors.",
    },
  },
  render: () => {
    const container = initializeContainer();
    chart(leftStepTable(), {
      coord: Coord.spiral({ pitch: 1 }),
      scales: { discrete: { color: BLOCKS } },
      axes: false,
      w: 600,
      h: 600,
    })
      .flow(
        table({
          by: {
            x: field("col").bin(Binning.step(1)),
            y: field("row").bin(Binning.step(1)),
          },
        })
      )
      .mark(
        rect({ fill: field("block"), stroke: "white" }).label("symbol", {
          placement: "center",
          font: { size: 9 },
        })
      )
      .render(container);
    return container;
  },
};

// The table laid along a rounded rectangle: each row a lane, each column a
// step along the track. `along` needs `{ width }` when y holds data.
export const RaceTrack: StoryObj = {
  tags: ["gallery"],
  parameters: {
    gallery: {
      title: "Periodic Race Track",
      description:
        "The 118 elements in Janet's left-step periodic table, laid along a rounded race track with one lane per row and colored by the s, p, d and f blocks.",
    },
  },
  render: () => {
    const container = initializeContainer();
    chart(leftStepTable(), {
      coord: Coord.along(rect({ w: 480, h: 160, rx: 80 }), { width: 120 }),
      scales: { discrete: { color: BLOCKS } },
      axes: false,
      w: 760,
      h: 440,
    })
      .flow(
        table({
          by: {
            x: field("col").bin(Binning.step(1)),
            y: field("row").bin(Binning.step(1)),
          },
        })
      )
      .mark(
        rect({ fill: field("block"), stroke: "white" }).label("symbol", {
          placement: "center",
          font: { size: 9 },
        })
      )
      .render(container);
    return container;
  },
};
