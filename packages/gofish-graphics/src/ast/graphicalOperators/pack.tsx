// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Overview — /internals/layout/passes
// </gofish-wiki>

import { packEnclose, packSiblings } from "d3-hierarchy";

import { GoFishNode, circleIn, placedTranslate, sigmaScales } from "../_node";
import { GoFishAST } from "../_ast";
import { createNodeOperator } from "../withGoFish";
import { Size } from "../dims";
import type { AxisScale } from "../domain";
import { UNDEFINED, UnderlyingSpace } from "../underlyingSpace";
import {
  createFlowOperator,
  type NameableMark,
  type TranslatableOperator,
} from "../marks/createFlowOperator";
import type { MarkChild } from "../types";
import { SplitBy, splitEntries } from "../datumProjection";
import { boxOfDims, enclosingCircle, translateOutline } from "../geometry";
import { scalesWithSigma } from "../extent";
import { warnLayout } from "../layoutWarnings";

type PackProps = {
  key?: string;
  /** Pixels between sibling circles. Default 0. */
  spacing?: number;
};

/** PROTOTYPE: how many times a `pack` has packed its circles, for a story
 *  to report. */
export const packRuns = { count: 0 };

/** Whether `node` draws a size from data: its claim, or one below it, has
 *  σ in it (the claim walk's `scalesWithSigma`). */
const dataSized = (node: GoFishAST): boolean =>
  node instanceof GoFishNode &&
  (node.resolveExtent().some(scalesWithSigma) || node.children.some(dataSized));

/** Circles of radius `radii` packed in data order, each grown by `pad`, so
 *  neighbors keep `2 pad` apart (d3's front chain, `packSiblings`), and the
 *  smallest circle around the circles themselves (not their grown ones):
 *  its center `ex, ey` and radius `R`, measured about d3's center so every
 *  circle lies inside it exactly. */
const packCircles = (radii: number[], pad: number) => {
  packRuns.count++;
  const packed = packSiblings(radii.map((r) => ({ r: r + pad })));
  const at = packed.map((c, i) => ({ x: c.x, y: c.y, r: radii[i] }));
  // (d3 encloses no circles in nothing; an empty pack is a point.)
  const { x: ex, y: ey } = packEnclose(at) ?? { x: 0, y: 0 };
  const R = at.reduce(
    (m, c) => Math.max(m, Math.hypot(c.x - ex, c.y - ey) + c.r),
    0
  );
  return { at, ex, ey, R };
};

/** How close, in pixels, a fitted pack's diameter comes to its room. */
const FIT_TOLERANCE = 0.5;
/** The most packs one fit runs. */
const FIT_PACKS = 32;

/**
 * The largest σ at which a pack of diameter `size(σ)` fits `side`, as #967
 * searches it: from the linear guess, double until it no longer fits, then
 * halve the bracket (whose lower end, σ = 0, fits whenever anything does)
 * until it is within {@link FIT_TOLERANCE}, at most {@link FIT_PACKS}
 * packs in all. The result is the lower end, which fits; undefined when
 * not even σ = 0 fits.
 */
const fitSigma = (
  side: number,
  size: (sigma: number) => number
): number | undefined => {
  let [lo, loSize, hi, packs] = [0, -Infinity, side / size(1), 1];
  if (!(hi > 0 && Number.isFinite(hi))) hi = 1;
  for (let s = size(hi); s <= side && packs < FIT_PACKS; s = size(hi)) {
    if (s === loSize) return hi; // nothing grows past here
    [lo, loSize, hi, packs] = [hi, s, 2 * hi, packs + 1];
  }
  for (; packs < FIT_PACKS && !(side - loSize <= FIT_TOLERANCE); packs++) {
    const mid = (lo + hi) / 2;
    const s = size(mid);
    if (s <= side) [lo, loSize] = [mid, s];
    else hi = mid;
  }
  if (lo > 0) return lo;
  return size(0) <= side ? 0 : undefined;
};

/**
 * pack: place children so their enclosing circles touch and do not overlap,
 * then report the smallest circle around them as this node's box.
 *
 * A foreign layout, like `tile`: it lays out each child, reads the child's
 * geometry, runs d3, and `place()`s each child. It packs each child's
 * enclosing circle with d3's front-chain algorithm (`packSiblings`, Wang et
 * al. 2006), each grown by `spacing / 2`, so neighbors keep `spacing`
 * pixels apart; the pack's circle is the smallest around the children
 * themselves, so the gap is only between siblings. There is one packing
 * strategy, so there is no option to choose one (#1013).
 *
 * PROTOTYPE (#967): children with pixel sizes keep them, and the pack's
 * size follows from them, as before. When a child draws a size from data
 * (`circle({ r: "count" })`, or an `enclose` around a pack of such), the
 * pack fits the room it is given: it finds the largest σ (pixels per data
 * unit) whose pack fits, reading each child's circle at σ before layout
 * (`circleIn`), and lays its children out at that σ; `spacing` stays in
 * pixels. A pack inside one that fits is handed that σ and draws at it, so
 * every data size in the tree is on one scale. It claims nothing in the
 * measure pass, so it fills the room it is given, as `tile` does.
 *
 * Its outline is its children's outlines, so an `enclose` around a pack hugs
 * what it packed, not the pack's box. TODO(#1233): every node with children
 * should answer its outline this way; only pack does so far.
 */
export const Pack = createNodeOperator(
  (opts: PackProps, children: GoFishAST[]) => {
    const { key, spacing = 0 } = opts;
    if (typeof spacing !== "number" || !Number.isFinite(spacing) || spacing < 0)
      throw new Error(
        `[gofish] pack({ spacing }): ${JSON.stringify(spacing)} is not a ` +
          `number of pixels at least 0.`
      );
    const pad = spacing / 2;
    // The pack of its children's circles before layout, in `room` at σ.
    const packAt = (
      kids: readonly GoFishAST[],
      room: Size,
      sigma: number | undefined
    ) =>
      packCircles(
        kids.map((c) => circleIn(c, room, sigma)),
        pad
      );
    const node: GoFishNode = new GoFishNode(
      {
        type: "pack",
        args: { key },
        key,
        // Its type says nothing of its children's data, so no scale above it
        // maps their sizes: it sizes them itself (#967).
        resolveUnderlyingSpace: (): Size<UnderlyingSpace> => [
          UNDEFINED,
          UNDEFINED,
        ],
        layout: (size, scales, childAsts) => {
          // A child that draws a size from data is drawn at a σ: the one
          // handed down, else the largest whose pack fits the room.
          let childScales = scales;
          let fits = false;
          if (childAsts.some(dataSized)) {
            let sigma = scales[0]?.sigma ?? scales[1]?.sigma;
            if (sigma === undefined) {
              fits = true;
              const side = Math.min(size[0], size[1]);
              sigma = fitSigma(side, (s) => 2 * packAt(childAsts, size, s).R);
              if (sigma === undefined) {
                const needed = 2 * packAt(childAsts, size, 0).R;
                warnLayout(node, {
                  kind: "fixed-overflow",
                  node: "pack",
                  axis: size[0] <= size[1] ? "x" : "y",
                  needed,
                  available: side,
                  parts: [],
                  message:
                    `pack: its children's pixel sizes and spacing alone ` +
                    `need ${needed.toFixed(1)} px, more than the ` +
                    `${side.toFixed(1)} px it is given, so it draws its ` +
                    `data sizes at 0 (#967).`,
                });
                sigma = 0;
              }
            }
            const given = sigmaScales(sigma);
            childScales = ([0, 1] as const).map((d) => ({
              ...scales[d],
              ...given[d],
            })) as Size<AxisScale | undefined>;
          }
          const placed = childAsts.map((child) =>
            child.layout(size, childScales)
          );
          const local = placed.map((p) => enclosingCircle(p.geometry()));
          for (const c of local) {
            if (!Number.isFinite(c.r) || c.r < 0)
              throw new Error(
                "[gofish] pack: a child has no size: no pixel size of its " +
                  "own and no size from data, so pack cannot tell how " +
                  "large to draw it."
              );
          }

          // Circles in data order; packCircles writes their x, y.
          const { at, ex, ey, R } = packCircles(
            local.map((c) => c.r),
            pad
          );
          // A pack that fits its room fills it, its circle in the middle.
          const [w, h] = fits ? size : [2 * R, 2 * R];

          placed.forEach((p, i) => {
            const box = p.geometry().box;
            // Land the child's circle center at (w / 2 + x, h / 2 + y)
            // about that center: place the child's box min at that point
            // less the center's offset from it.
            const [cx, cy] = [w / 2 + at[i].x - ex, h / 2 + at[i].y - ey];
            p.place(0, cx - (local[i].cx - box.min[0]), "min");
            p.place(1, cy - (local[i].cy - box.min[1]), "min");
          });

          return {
            intrinsicDims: [
              { min: 0, size: w },
              { min: 0, size: h },
            ],
            transform: { translate: [undefined, undefined] },
            renderData: { R },
          };
        },
        // Before layout: a pack that fits its room has the circle of the
        // room; any other, the circle its children's circles pack into.
        circleIn: (room, sigma, kids) =>
          sigma === undefined && kids.some(dataSized)
            ? Math.min(room[0], room[1]) / 2
            : packAt(kids, room, sigma).R,
        // The circle pack already found, in the middle of its box; the
        // default (the smallest circle around the placed children) gives
        // the same one.
        geometry: ({ intrinsicDims, renderData }, _children, node) => {
          const box = boxOfDims(intrinsicDims, node.type);
          return {
            box,
            enclosingCircle: () => ({
              cx: (box.min[0] + box.max[0]) / 2,
              cy: (box.min[1] + box.max[1]) / 2,
              r: renderData.R,
            }),
            // Its children's outlines, each moved by the child's translate
            // into the pack's frame.
            outline: (tolerance: number) =>
              _children.flatMap((child) => {
                const t = placedTranslate(child, node);
                return child
                  .geometry()
                  .outline(tolerance)
                  .map((o) => translateOutline(o, t));
              }),
          };
        },
      },
      children
    );
    return node;
  }
);

export type PackOptions = {
  /** Pixels between sibling circles. Default 0. */
  spacing?: number;
  /** Field to partition rows by (like `spread`/`scatter`); also accepts a
   *  `field(...)` accessor. Without `by`, one child per row. */
  by?: SplitBy;
};

const packOperator = createFlowOperator<any, PackOptions>(
  ((props: PackProps, children: GoFishAST[]) => Pack(props, children)) as any,
  {
    split: ({ by }, d) => splitEntries(by, d),
    serialize: "pack",
  }
);

/**
 * Pack the flow's groups (or rows, without `by`) by their enclosing circles.
 * Every option is optional, so `pack()` alone packs one child per row.
 */
export function pack(
  opts: PackOptions,
  marks: MarkChild[] | Promise<MarkChild[]>
): NameableMark<any>;
export function pack(opts?: PackOptions): TranslatableOperator<any[], any[]>;
export function pack(
  opts: PackOptions = {},
  marks?: MarkChild[] | Promise<MarkChild[]>
): NameableMark<any> | TranslatableOperator<any[], any[]> {
  return marks === undefined ? packOperator(opts) : packOperator(opts, marks);
}
