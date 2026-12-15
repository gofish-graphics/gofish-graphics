/**
 * Theodor Benfey's periodic snail (1964): the elements in order on a
 * spiral, one period a turn, the transition metals (d block) on a
 * peninsula that bulges out of the coil, and the lanthanides and actinides
 * (f block) on a second peninsula standing on the first. Benfey's picture:
 * https://en.wikipedia.org/wiki/Alternative_periodic_tables. The course
 * here is drawn from that description, not traced.
 *
 * Three tries with today's coords (the snail periodic table, #1347):
 *
 * 1. `OnePathSequence`: the snail as one path, every turn with its
 *    peninsulas, and the elements in order along it, one slot each.
 * 2. `OnePathLengths`: the same path, each element one unit of length.
 * 3. `Pieces`: the coil, the d peninsula and the f peninsula, each a table
 *    (period by place) under `Coord.along` its own guide, the guides drawn
 *    in one frame.
 *
 * Every story computes only the points of guide paths; no element's place
 * is computed by hand.
 */
import type { Meta, StoryObj } from "@storybook/html";
import { initializeContainer } from "../helper";
import {
  chart,
  field,
  layer,
  line,
  rect,
  ref,
  scatter,
  stack,
  table,
  Binning,
  Color,
  Coord,
  createName,
} from "../../src/lib";
import type { Token } from "../../src/lib";

const meta: Meta = {
  title: "Forward Syntax/Benfey Snail",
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

type Element = {
  z: number;
  symbol: string;
  period: number;
  block: "s" | "p" | "d" | "f";
  /** The element's place in its block's row: 1 and 2 in s, 1 to 6 in p,
   *  1 to 10 in d, 1 to 14 in f. Helium, an s element, sits over the noble
   *  gases, as Benfey puts it: place 6 of p. */
  place: number;
};

/** The elements with their period, block and place. A period is s, then
 *  (from period 6) La or Ac as the first of d, the 14 of f, the rest of
 *  d, then p. */
const elements = (): Element[] => {
  const rows: Element[] = [];
  let z = 1;
  [2, 8, 8, 18, 18, 32, 32].forEach((n, i) => {
    const period = i + 1;
    const blocks: [Element["block"], number][] =
      n === 2
        ? [["s", 2]]
        : n === 8
          ? [["s", 2], ["p", 6]]
          : n === 18
            ? [["s", 2], ["d", 10], ["p", 6]]
            : [["s", 2], ["d", 1], ["f", 14], ["d", 9], ["p", 6]];
    let d = 0;
    for (const [block, count] of blocks)
      for (let k = 0; k < count; k++, z++)
        rows.push({
          z,
          symbol: SYMBOLS[z - 1],
          period,
          block,
          place: block === "d" ? ++d : z === 2 ? 6 : k + 1,
        });
  });
  return rows;
};

const BLOCKS = Color.palette({
  s: "#f4a6a6",
  p: "#f7d58b",
  d: "#9ccbe8",
  f: "#b8dca0",
});

const cell = rect({ fill: field("block"), stroke: "white" }).label("symbol", {
  placement: "center",
  fontSize: 9,
});

// ---------------------------------------------------------------------------
// The snail's course: points of guide paths, in pixels, in a frame whose y
// runs up, centered on the spiral. An angle runs clockwise from 12 o'clock.

type Pt = [number, number];

/** One track: how far apart the turns are, and how wide a cell is. */
const W = 26;
/** The radius the coil starts at. */
const R0 = 90;
/** The coil's columns: s's 2, then 2 for the d peninsula to stand in,
 *  then p's 6. */
const S_COLS = 2;
const GAP_COLS = 2;
const COLS = S_COLS + GAP_COLS + 6;
/** The d peninsula's axis: the angle at which the coil's guide (radius
 *  `R0 + W θ / 2π`) has come the share of its length the columns before
 *  the middle of the gap take. */
const PHI = (() => {
  const share = (S_COLS + GAP_COLS / 2) / COLS;
  // R0 θ + W θ² / 4π = share · (2π R0 + π W)
  const a = W / (4 * Math.PI);
  const c = -share * (2 * Math.PI * R0 + Math.PI * W);
  return (-R0 + Math.sqrt(R0 * R0 - 4 * a * c)) / (2 * a);
})();
/** The whole snail turns so the d peninsula points right, as Benfey's
 *  does. */
const ROT = Math.PI / 2 - PHI;

const polar = (r: number, th: number): Pt => [
  r * Math.sin(th + ROT),
  r * Math.cos(th + ROT),
];
const add = (a: Pt, b: Pt, k = 1): Pt => [a[0] + k * b[0], a[1] + k * b[1]];
const neg = (p: Pt): Pt => [-p[0], -p[1]];

/** The inner edge of turn `k` (1 for period 1) at angle `th`. */
const coilR = (k: number, th: number) =>
  R0 + W * (k - 1) + (W * th) / (2 * Math.PI);

/** A run of turn `k`'s inner edge from angle `a` to `b`. */
const coilRun = (k: number, a: number, b: number, n = 90): Pt[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const th = a + ((b - a) * i) / n;
    return polar(coilR(k, th), th);
  });

/** The d peninsula's axis, out from the center, and across it toward p. */
const U: Pt = polar(1, PHI);
const L: Pt = polar(1, PHI + Math.PI / 2);
/** The point `t` out along the d axis and `c` across it. */
const onAxis = (t: number, c: number): Pt => add(polar(t, PHI), L, c);

/** Where turn `k`'s inner edge crosses the line `c` across the d axis:
 *  its angle and how far out along the axis. */
const crossing = (k: number, c: number) => {
  // r sin(th - PHI) = c rises with th near the axis.
  let lo = PHI - Math.PI / 2;
  let hi = PHI + Math.PI / 2;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (coilR(k, mid) * Math.sin(mid - PHI) < c) lo = mid;
    else hi = mid;
  }
  const th = (lo + hi) / 2;
  return { th, t: coilR(k, th) * Math.cos(th - PHI) };
};

/** Half a turn round `center`, radius `r`, from the unit vector `from` to
 *  `-from` by way of `mid`. */
const halfTurn = (center: Pt, r: number, from: Pt, mid: Pt, n = 24): Pt[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = (Math.PI * i) / n;
    return add(add(center, from, r * Math.cos(a)), mid, r * Math.sin(a));
  });

/** The d peninsula's legs run `A` either side of its axis for the
 *  innermost track, out to `dTip`. The f peninsula stands on the d
 *  peninsula's s side `fAt` out along the d axis, its own axis reaching
 *  `F_TIP` across the d axis, its legs `B` either side of it. */
const A = 14;
const B = 14;
const F_TIP = A + 4 * W + 5 * W;
type Reach = { dTip: number; fAt: number };

/** The f peninsula of the track that runs `c` across the d axis, `h` the
 *  half width of what it goes round: out, round to the right, back. */
const fFinger = (c: number, h: number, fAt: number): Pt[] => [
  onAxis(fAt - h, c),
  ...halfTurn(onAxis(fAt, -F_TIP), h, neg(U), neg(L)),
  onAxis(fAt + h, c),
];

/** The d peninsula of the track `c` across the d axis, from `t0` to `t1`
 *  along it: out the s-side leg (round an f peninsula of half width
 *  `fHalf` on it, if any), round, back down the p-side leg. */
const dFinger = (
  c: number,
  t0: number,
  t1: number,
  { dTip, fAt }: Reach,
  fHalf?: number
): Pt[] => [
  onAxis(t0, -c),
  ...(fHalf === undefined ? [] : fFinger(-c, fHalf, fAt)),
  onAxis(dTip, -c),
  ...halfTurn(onAxis(dTip, 0), c, neg(L), U),
  onAxis(t1, c),
];

/** Turn `k` of the snail as one path: the coil, and from period 4 the d
 *  peninsula, from period 6 with the f peninsula on it. Turn 8 is the
 *  outer edge of turn 7. */
const snailTurn = (k: number, reach: Reach): Pt[] => {
  if (k < 4) return coilRun(k, 0, 2 * Math.PI);
  const c = A + (k - 4) * W;
  const start = crossing(k, -c);
  const end = crossing(k, c);
  return [
    ...coilRun(k, 0, start.th, 60),
    ...dFinger(c, start.t, end.t, reach, k >= 6 ? B + (k - 6) * W : undefined),
    ...coilRun(k, end.th, 2 * Math.PI, 60),
  ];
};

/** A line through `pts`, in order: a guide, named so a coord can read it. */
const guide = (pts: Pt[], name?: Token) => {
  const stroke = line({ stroke: "#bbb" });
  return chart(
    pts.map(([x, y]) => ({ x, y })),
    { axes: false }
  )
    .flow(scatter({ x: "x", y: "y" }))
    .mark(name === undefined ? stroke : stroke.name(name));
};

/** The size of the frame the guides are drawn in, one unit a pixel. */
const spanOf = (pts: Pt[]) => {
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  return {
    w: Math.max(...xs) - Math.min(...xs),
    h: Math.max(...ys) - Math.min(...ys),
  };
};

// ---------------------------------------------------------------------------
// 1 and 2. One path. Its f peninsulas stand out along the d peninsula past
// where turn 7 comes into it, so the path never runs back over itself. Its
// outline, turn 8, is drawn too: the canvas is sized by the guides alone,
// and would cut the outer track.

const ONE_PATH: Reach = { dTip: R0 + 13.5 * W, fAt: R0 + 10.5 * W };
const snailPath = () =>
  [1, 2, 3, 4, 5, 6, 7].flatMap((k) => snailTurn(k, ONE_PATH));

/** Each element a slot along the whole snail, one track wide: one row of
 *  a table. */
export const OnePathSequence: StoryObj = {
  render: () => {
    const container = initializeContainer();
    const path = snailPath();
    const outline = snailTurn(8, ONE_PATH);
    const snail = createName("benfey-snail");
    layer(spanOf([...path, ...outline]), [
      guide(outline),
      guide(path, snail),
      chart(
        elements().map((e) => ({ ...e, track: 1 })),
        {
          coord: Coord.along(ref(snail), { width: W }),
          color: BLOCKS,
          axes: false,
        }
      )
        .flow(table({ by: { x: "z", y: "track" } }))
        .mark(cell),
    ]).render(container);
    return container;
  },
};

/** Each element one unit long: x holds lengths, so each line across the
 *  track is measured by its own length. */
export const OnePathLengths: StoryObj = {
  render: () => {
    const container = initializeContainer();
    const path = snailPath();
    const outline = snailTurn(8, ONE_PATH);
    const snail = createName("benfey-snail-lengths");
    layer(spanOf([...path, ...outline]), [
      guide(outline),
      guide(path, snail),
      chart(
        elements().map((e) => ({ ...e, one: 1 })),
        {
          coord: Coord.along(ref(snail), { width: W }),
          color: BLOCKS,
          axes: false,
        }
      )
        .flow(stack({ by: "z", dir: "x" }))
        .mark(
          rect({ w: "one", fill: field("block"), stroke: "white" }).label(
            "symbol",
            { placement: "center", fontSize: 9 }
          )
        ),
    ]).render(container);
    return container;
  },
};

// ---------------------------------------------------------------------------
// 3. Three pieces, each a table of period by place under `Coord.along` its
// own guide: the coil's guide is the inner edge of period 1's turn, once
// round, and the periods are tracks out from it, so each runs on into the
// next; the d peninsula's is the inner edge of period 4's; the f
// peninsula's stands on the d peninsula's outer edge. The f peninsula
// stands as near La as it can and stay clear of the coil. The outer edges
// are drawn too, for the canvas, as in the one path.

const PIECES: Reach = { dTip: R0 + 9.5 * W, fAt: R0 + 6.2 * W };

/** The d peninsula's guide, `out` tracks out from period 4's. */
const dGuide = (out: number) => {
  const c = A + out * W;
  return dFinger(
    c,
    crossing(4, -A).t,
    crossing(4, A).t,
    PIECES
  );
};

/** The coil's columns: s, then the d peninsula's gap, then p. */
const coilColumn = (e: Element) =>
  e.block === "s" && e.z !== 2 ? e.place : S_COLS + GAP_COLS + e.place;

/** A table of period by `x`. */
const periods = (x: string) =>
  table({
    by: {
      x: field(x).bin(Binning.step(1)),
      y: field("period").bin(Binning.step(1)),
    },
  });

export const Pieces: StoryObj = {
  render: () => {
    const container = initializeContainer();
    const all = elements();
    const coil = coilRun(1, 0, 2 * Math.PI, 360);
    const d = dGuide(0);
    const f = fFinger(-(A + 4 * W), B, PIECES.fAt);
    const outlines = [
      coilRun(8, 0, 2 * Math.PI, 360),
      dGuide(4),
      fFinger(-(A + 4 * W), B + 2 * W, PIECES.fAt),
    ];
    const [coilName, dName, fName] = ["coil", "d", "f"].map((n) =>
      createName(`benfey-${n}`)
    );
    const piece = (name: Token, tracks: number) => ({
      coord: Coord.along(ref(name), { width: tracks * W }),
      color: BLOCKS,
      axes: false,
    });
    layer(spanOf([coil, d, f, ...outlines].flat()), [
      ...outlines.map((o) => guide(o)),
      guide(coil, coilName),
      guide(d, dName),
      guide(f, fName),
      chart(
        all
          .filter((e) => e.block === "s" || e.block === "p")
          .map((e) => ({ ...e, col: coilColumn(e) })),
        piece(coilName, 7)
      )
        .flow(periods("col"))
        .mark(cell),
      chart(
        all.filter((e) => e.block === "d"),
        piece(dName, 4)
      )
        .flow(periods("place"))
        .mark(cell),
      chart(
        all.filter((e) => e.block === "f"),
        piece(fName, 2)
      )
        .flow(periods("place"))
        .mark(cell),
    ]).render(container);
    return container;
  },
};
