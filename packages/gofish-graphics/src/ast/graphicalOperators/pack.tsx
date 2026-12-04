// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Overview — /internals/layout/passes
// </gofish-wiki>

import { packEnclose, packSiblings } from "d3-hierarchy";

import {
  GoFishNode,
  circleIn,
  placedTranslate,
  shareAll,
  sigmaScales,
  withScaleSharing,
  type ScaleSharing,
} from "../_node";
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
import { Extent, scalesWithSigma } from "../extent";
import * as Pwl from "../solver/pwl";
import { getScopeRegistry } from "../solver/scopes";

type PackProps = {
  key?: string;
  /** Pixels between sibling circles. Default 0. */
  spacing?: number;
  /** PROTOTYPE: whether its children share its scale (`ScaleSharing`). */
  scales?: ScaleSharing;
};

/** PROTOTYPE: how many times a `pack` has packed its circles, for a story
 *  to report. */
export const packRuns = { count: 0 };

/** Whether `node` draws a size from data: its claim, or one below it, has
 *  σ in it (the claim walk's `scalesWithSigma`). */
export const dataSized = (node: GoFishAST): boolean =>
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

/**
 * PROTOTYPE: the σ samples a claim that is not piecewise linear is drawn
 * through ({@link Pwl.sampled}): 0, then doubling from where the part that
 * grows with σ (`slope` pixels per unit of σ near σ = 1) is a quarter pixel,
 * to 2^30 times that.
 */
export const claimSamples = (slope: number): number[] => {
  const s0 = 0.25 / (slope > 0 && Number.isFinite(slope) ? slope : 1);
  return [0, ...Array.from({ length: 31 }, (_, k) => s0 * 2 ** k)];
};

/** `f`, a size in pixels at each σ that is not piecewise linear in it, as
 *  the claim the scope solve inverts ({@link Pwl.sampled}). */
export const sampledClaim = (f: (sigma: number) => number): Pwl.Value =>
  Pwl.sampled(f, claimSamples(f(1) - f(0)));

/** A room so large no data-sized child reads it: a data size does not
 *  depend on the room, and a child that does (it fills) has no size a pack
 *  can claim. */
export const ANY_ROOM: Size = [1e9, 1e9];

/** `scales` with `sigma` handed down on both axes (each keeps its map), or
 *  with no σ at all (`undefined`), for children that solve their own. */
export const withSigma = (
  scales: Size<AxisScale | undefined>,
  sigma: number | undefined
): Size<AxisScale | undefined> => {
  const given = sigmaScales(sigma);
  return ([0, 1] as const).map((d) =>
    sigma === undefined
      ? scales[d] && { ...scales[d], sigma: undefined }
      : { ...scales[d], ...given[d] }
  ) as Size<AxisScale | undefined>;
};

/**
 * The σ `node`, whose claim is `claim` on both axes, draws at when laid out
 * in `size` handed `scales`: the smaller of the two it is handed (a circle
 * has one size), unless it is handed none or is a scope of its own
 * (`isScope`), when it is the root of its scope and solves its own claim in
 * its room, on the shorter side, as any scope does (`ScopeRegistry.fit`).
 * `solved` says which.
 */
export const sigmaFor = (
  node: GoFishNode,
  claim: Extent,
  size: Size,
  scales: Size<AxisScale | undefined>
): { sigma: number; solved: boolean } => {
  const handed = [scales[0]?.sigma, scales[1]?.sigma].filter(
    (s): s is number => s !== undefined
  );
  if (handed.length > 0 && !node.isScope(0) && !node.isScope(1))
    return { sigma: Math.min(...handed), solved: false };
  const axis = size[0] <= size[1] ? 0 : 1;
  const fitted = getScopeRegistry(node.tryGetRenderSession()).fit(
    { kind: "sized", rootKey: node.key ?? node.type, axis },
    node,
    UNDEFINED,
    node.widenToDomain(axis, UNDEFINED, claim),
    { px: size[axis], limit: true }
  );
  return { sigma: fitted?.scope?.sigma ?? 0, solved: true };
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
 * PROTOTYPE (#967, scale scopes): children with pixel sizes keep them, and
 * the pack's size follows from them, as before. When a child draws a size
 * from data (`circle({ r: "count" })`, or an `enclose` around a pack of
 * such), its circle grows with σ, so the pack's diameter is a claim in σ on
 * both axes, as a bar's data height is one on y: the pack of its children's
 * circles at σ (`circleIn`), `spacing` in pixels. The scope the pack is in
 * solves σ from that claim (`ScopeRegistry.fit`), as it solves a bar
 * chart's, and hands it down; the pack draws at that σ, and a pack inside it
 * draws at the same σ, so every data size in the scope is on one scale. A
 * pack handed no σ, or a scope of its own, solves its claim in its room
 * ({@link sigmaFor}) and fills the room, its circle in the middle.
 *
 * `scales: "independent"` makes each child a space of its own
 * (`withScaleSharing`): each is handed an equal room, the largest whose pack
 * fits the pack's own room, and solves its own σ there, so each child fills
 * its room and its sizes compare only with each other.
 *
 * Its outline is its children's outlines, so an `enclose` around a pack hugs
 * what it packed, not the pack's box. TODO(#1233): every node with children
 * should answer its outline this way; only pack does so far.
 */
export const Pack = createNodeOperator(
  (opts: PackProps, children: GoFishAST[]) => {
    const { key, spacing = 0, scales: sharing } = opts;
    if (typeof spacing !== "number" || !Number.isFinite(spacing) || spacing < 0)
      throw new Error(
        `[gofish] pack({ spacing }): ${JSON.stringify(spacing)} is not a ` +
          `number of pixels at least 0.`
      );
    const pad = spacing / 2;
    const independent = sharing === "independent";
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
    // Whether it draws its children at one σ: some child draws a size from
    // data, and it does not give each child a scale of its own.
    const sized = (kids: readonly GoFishAST[]) =>
      !independent && kids.some(dataSized);
    // Its diameter at each σ: the claim it reports, and the one it solves
    // when it is the root of its scope (a scope reports outward only the
    // share it takes, so it solves its content's claim, as a layer does).
    const contentClaim = () =>
      Extent(sampledClaim((s) => 2 * packAt(children, ANY_ROOM, s).R));
    const node: GoFishNode = new GoFishNode(
      {
        type: "pack",
        args: { key },
        key,
        resolveSharing: withScaleSharing(shareAll, sharing),
        // The σ in its claim is its children's data sizes.
        claimsDataSizes: true,
        // Its type says nothing of its children's data: it places none of
        // it. Its claim carries their sizes, in σ.
        resolveUnderlyingSpace: (): Size<UnderlyingSpace> => [
          UNDEFINED,
          UNDEFINED,
        ],
        // A pack of data sizes claims its diameter on both axes. Any other
        // claims nothing: a pack of pixel sizes is its own size, and one
        // whose children have scales of their own fills its room.
        resolveExtent: () => {
          if (!sized(children)) return [undefined, undefined];
          const d = contentClaim();
          return [d, d];
        },
        layout: (size, scales, childAsts) => {
          let childScales = scales;
          let fills = false;
          let room: Size = size;
          // Handed a larger σ on one axis than it draws at (its parent
          // solved the two axes apart, and a circle has one size), it takes
          // there what it claimed at that σ, its circle in the middle.
          let claimed: Size<number | undefined> = [undefined, undefined];
          if (independent) {
            // An equal room per child: the largest radius whose pack of
            // equal circles fits the pack's room. Each child is handed no
            // σ, so it solves its own there.
            fills = true;
            const n = childAsts.length;
            const rho =
              Pwl.fill(
                sampledClaim((r) => 2 * packCircles(Array(n).fill(r), pad).R),
                Math.min(size[0], size[1])
              ) ?? 0;
            room = [2 * rho, 2 * rho];
            childScales = withSigma(scales, undefined);
          } else if (sized(childAsts)) {
            const claim = contentClaim();
            const { sigma, solved } = sigmaFor(node, claim, size, scales);
            fills = solved;
            childScales = withSigma(scales, sigma);
            if (!solved)
              claimed = ([0, 1] as const).map((d) => {
                const s = scales[d]?.sigma;
                return s !== undefined && s > sigma
                  ? Pwl.at(claim.width, s)
                  : undefined;
              }) as Size<number | undefined>;
          }
          const placed = childAsts.map((child) =>
            child.layout(room, childScales)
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
          // A pack that solves its own scale, or divides its room, fills
          // the room, its circle in the middle.
          const [w, h] = fills
            ? size
            : [
                Math.max(2 * R, claimed[0] ?? 0),
                Math.max(2 * R, claimed[1] ?? 0),
              ];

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
        // Before layout: a pack that fills its room has the circle of the
        // room; any other, the circle its children's circles pack into.
        circleIn: (room, sigma, kids) =>
          independent || (sigma === undefined && kids.some(dataSized))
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
  /** PROTOTYPE: `"shared"` (the default): every data size below it is on
   *  one scale. `"independent"`: each child has a scale of its own, fit to
   *  an equal room (`ScaleSharing`). */
  scales?: ScaleSharing;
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
