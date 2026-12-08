// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Overview — /internals/layout/passes
// </gofish-wiki>

import { packEnclose, packSiblings } from "d3-hierarchy";

import { GoFishNode, circleIn, placedTranslate } from "../_node";
import { GoFishAST } from "../_ast";
import { createNodeOperator } from "../withGoFish";
import { Size } from "../dims";
import type { AxisScale } from "../domain";
import { UNDEFINED, UnderlyingSpace } from "../underlyingSpace";
import {
  createOperator,
  type NameableMark,
  type TranslatableOperator,
} from "../marks/createOperator";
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
};

/** Whether `node` draws a size from data: its claim has σ in it (the
 *  claim walk's `scalesWithSigma`). A size from data below it reaches its
 *  claim unless it has a pixel size of its own, and then it is a pixel
 *  size to a pack. */
const dataSized = (node: GoFishAST): boolean =>
  node instanceof GoFishNode && node.resolveExtent().some(scalesWithSigma);

/** Circles of radius `radii` packed in data order, each grown by `pad`, so
 *  neighbors keep `2 pad` apart (d3's front chain, `packSiblings`), and the
 *  smallest circle around the circles themselves (not their grown ones):
 *  its center `ex, ey` and radius `R`. A pack carries no margin past its
 *  outermost children, and `R` is measured about d3's center rather than
 *  taken from d3, so every circle lies inside it exactly. */
const packCircles = (radii: number[], pad: number) => {
  if (radii.some((r) => r < 0)) throw notASize();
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

/** How far the outlines in `node` can reach past its paths on each side:
 *  its own, and the furthest a chain of them below it reaches (siblings sit
 *  side by side, so their outlines do not add up). */
const outlinesIn = (node: GoFishAST): number =>
  node instanceof GoFishNode
    ? node.claimedOverhang + Math.max(0, ...node.children.map(outlinesIn))
    : 0;

/**
 * The diameter of a pack of `children` at each σ: `f`, with no closed form in
 * σ, as the claim the scope solve searches ({@link Pwl.opaque}), each σ read
 * once. The line it never falls below is its widest child's: a pack is at
 * least as wide as each child, and a child's circle at least as wide as its
 * claim, which never falls below its own line ({@link Pwl.below}). It is read
 * off the claims, not off a layout, and the search reads no σ past the one
 * at which that child alone would fill the room, so no child is laid out
 * wider than the room (a layout at σ = 1 could draw a child millions of
 * pixels wide when the data values are large).
 */
const searchedClaim = (
  children: readonly GoFishAST[],
  f: (sigma: number) => number
): Pwl.Value => {
  const read = new Map<number, number>();
  const at = (sigma: number) => {
    let v = read.get(sigma);
    if (v === undefined) read.set(sigma, (v = f(sigma)));
    return v;
  };
  // A pack is at least as wide as its widest child: the steepest of the
  // lines below its children's claims. A claim reaches past the child's
  // path by the outlines in it, and the pack reads paths, so each line is
  // lowered by all of them.
  const lines = children.flatMap((c) =>
    c
      .resolveExtent()
      .flatMap((e) => (e === undefined ? [] : [Pwl.below(e.width)]))
      .filter((l): l is Pwl.Affine => l !== undefined)
      .map((l) => Pwl.affine(l.slope, l.intercept - 2 * outlinesIn(c)))
  );
  const widest = lines.reduce<Pwl.Affine | undefined>(
    (best, l) => (best === undefined || l.slope > best.slope ? l : best),
    undefined
  );
  return Pwl.opaque(at, widest, `pack(${children.length})(σ)`);
};

/** The room a pack of data sizes reads its children's circles in. A data
 *  size does not depend on the room, so any room gives the same circle. */
const ANY_ROOM: Size = [1e9, 1e9];

/** Whether `child` fills the room it is handed: its circle at σ = 0, where
 *  every data size is 0, grows with the room. Such a child has no size of
 *  its own and none from data, so a pack cannot claim one for it. Reading
 *  it at σ = 0 lays no data size out large, however large its values. */
const fillsRoom = (child: GoFishAST): boolean => {
  const r = circleIn(child, ANY_ROOM, 0);
  const wider = circleIn(child, [2 * ANY_ROOM[0], 2 * ANY_ROOM[1]], 0);
  // A child that fills its room grows with it, by about half the room;
  // one that does not differs only by rounding at coordinates this large.
  return wider - r > 1e-6 * ANY_ROOM[0];
};

/** The error for a radius that is no size (negative or not a number), or
 *  for a pack of data sizes that no size scale fits in its room. */
const notASize = () =>
  new Error(
    "[gofish] pack: a radius is negative or not a number, or no size scale " +
      "fits the pack in its room (a room with no size, or sizes that stop " +
      "growing short of it)."
  );

const noSize = () =>
  new Error(
    "[gofish] pack: a child has no size: it fills the room it is given, " +
      "with no pixel size of its own and no size from data on this pack's " +
      "scale (a pack that is its own scope fits its room), so pack cannot " +
      "tell how large to draw it."
  );

/**
 * The σ `node`, whose claim is `claim` on both axes, draws at when laid out
 * in `size` handed `scales`: the smaller of the two it is handed (a circle
 * has one size), unless it is handed none or is a scope of its own
 * (`isScope`). Then it is the root of its scope and solves its own claim in
 * its room, on the shorter side, as any scope does (`ScopeRegistry.fit`).
 * `solved` says which.
 */
const sigmaFor = (
  node: GoFishNode,
  claim: Extent,
  size: Size,
  scales: Size<AxisScale | undefined>
): { sigma: number; solved: boolean } => {
  const handed = [scales[0]?.sigma, scales[1]?.sigma].filter(
    (s): s is number => s !== undefined
  );
  if (handed.length > 0 && !node.isScope(0) && !node.isScope(1)) {
    // SHORTCUT (TODO #1433): a scope that is a data space places things by
    // data positions or lengths, in a unit its σ is pixels of, which the
    // pack's sizes may not share (a scatter of lon and lat). The right
    // version gives the pack a size scale of its own, as #972 does a circle.
    for (const axis of [0, 1] as const)
      if (node.scopeOf(axis)._underlyingSpace?.[axis]?.kind === "continuous")
        throw new Error(
          "[gofish] pack: a pack of sizes from data cannot yet share a size " +
            "scale with data positions or lengths (a scatter, a bar), whose " +
            "unit may differ (#1433)."
        );
    return { sigma: Math.min(...handed), solved: false };
  }
  // The shorter of its sides that have a size (a NaN side has no room);
  // with neither, the search finds no σ and the pack throws.
  const sized = ([0, 1] as const).filter((a) => Number.isFinite(size[a]));
  const axis =
    sized.length === 2 ? (size[0] <= size[1] ? 0 : 1) : (sized[0] ?? 0);
  const fitted = getScopeRegistry(node.tryGetRenderSession()).fit(
    { kind: "sized", rootKey: node.key ?? node.type, axis },
    node,
    UNDEFINED,
    node.widenToDomain(axis, UNDEFINED, claim),
    { px: size[axis], limit: true }
  );
  const sigma = fitted?.scope?.sigma;
  // A claim that grows with σ always solves, or overflows at the σ of what
  // grows: no σ means a size read as no finite number (a negative or
  // non-finite data value), which would draw every circle at 0 px.
  if (sigma === undefined) throw notASize();
  return { sigma, solved: true };
};

/**
 * pack: place children so their enclosing circles touch and do not overlap,
 * then report the smallest circle around them as this node's box.
 *
 * A foreign layout, like `tile`: it lays out each child, reads the child's
 * geometry, runs d3, and `place()`s each child. It packs each child's
 * enclosing circle with d3's front-chain algorithm (`packSiblings`, Wang et
 * al. 2006), each grown by `spacing / 2`, so neighbors keep `spacing` pixels
 * apart; the pack's circle is the smallest around the children themselves,
 * so the gap is only between siblings. There is one packing strategy, so
 * there is no option to choose one (#1013).
 *
 * Children with pixel sizes keep them, and the pack's size follows from
 * them. When a child draws a size from data (`circle({ r: "count" })`, or an
 * `enclose` around a pack of such), its circle grows with σ, so the pack's
 * diameter is a claim in σ on both axes, as a bar's data height is one on
 * y: the pack of its children's circles at σ (`circleIn`), with `spacing`
 * in pixels (#967). The scope the pack is in solves σ from that claim
 * (`ScopeRegistry.fit`), as it solves a bar chart's, and hands it down; the
 * pack draws at that σ, and a pack inside it draws at the same σ, so every
 * data size in the scope is on one scale. A pack handed no σ, or a scope
 * of its own, solves its claim in its room ({@link sigmaFor}) and fills the
 * room, its circle in the middle.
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
    // Its diameter at each σ: the claim it reports, and the one it solves
    // when it is the root of its scope. It is worked out once a render,
    // kept with the node's other claims (`_claimMemo`, fresh each render),
    // so its reads do not pile up across renders. A child that fills its
    // room has no size it can claim.
    const diameters = new WeakMap<object, Extent>();
    const contentClaim = () => {
      const memo = node._claimMemo;
      const known = diameters.get(memo);
      if (known !== undefined) return known;
      // Its children now: elaboration may have wrapped them since it was
      // built.
      const kids = node.children;
      if (kids.some(fillsRoom)) throw noSize();
      const diameter = Extent(
        searchedClaim(kids, (s) => 2 * packAt(kids, ANY_ROOM, s).R)
      );
      diameters.set(memo, diameter);
      return diameter;
    };
    const node: GoFishNode = new GoFishNode(
      {
        type: "pack",
        args: { key },
        key,
        // Its type says nothing of its children's data: it places none of
        // it. Its claim carries their sizes, in σ.
        resolveUnderlyingSpace: (): Size<UnderlyingSpace> => [
          UNDEFINED,
          UNDEFINED,
        ],
        // A pack of data sizes claims its diameter on both axes. A pack of
        // pixel sizes claims nothing: it is its own size.
        resolveExtent: () => {
          if (!node.children.some(dataSized)) return [undefined, undefined];
          const d = contentClaim();
          return [d, d];
        },
        layout: (size, scales, childAsts) => {
          let childScales = scales;
          let fills = false;
          // Handed a larger σ on one axis than it draws at (its parent
          // solved the two axes apart, and a circle has one size), it takes
          // there what it claimed at that σ, its circle in the middle.
          let claimed: Size<number | undefined> = [undefined, undefined];
          if (childAsts.some(dataSized)) {
            const claim = contentClaim();
            const { sigma, solved } = sigmaFor(node, claim, size, scales);
            fills = solved;
            childScales = scales.map((s) => ({ ...s, sigma })) as Size<
              AxisScale | undefined
            >;
            if (!solved)
              claimed = ([0, 1] as const).map((d) => {
                const s = scales[d]?.sigma;
                return s !== undefined && s > sigma
                  ? Pwl.at(claim.width, s)
                  : undefined;
              }) as Size<number | undefined>;
          }
          const placed = childAsts.map((child) =>
            child.layout(size, childScales)
          );
          const local = placed.map((p) => enclosingCircle(p.geometry()));
          if (local.some((c) => !Number.isFinite(c.r))) throw noSize();

          // Circles in data order; packCircles writes their x, y.
          const { at, ex, ey, R } = packCircles(
            local.map((c) => c.r),
            pad
          );
          // A pack that solves its own σ takes its room, or its circle where
          // that is larger (its gaps alone overflow the room); on a side with
          // no room (NaN or ∞), its circle.
          const side = (a: 0 | 1) =>
            Number.isFinite(size[a]) ? Math.max(size[a], 2 * R) : 2 * R;
          const [w, h] = fills
            ? [side(0), side(1)]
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
        // Before layout: a pack of data sizes that solves its own σ (handed
        // none, or a scope of its own, as in `sigmaFor`) fills its room, so
        // it has the circle of the room; any other, the circle its
        // children's circles pack into.
        circleIn: (room, sigma, kids, self) =>
          (sigma === undefined || self.isScope(0) || self.isScope(1)) &&
          kids.some(dataSized)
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

const packOperator = createOperator<any, PackOptions>(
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
