/**
 * PROTOTYPE (user-space layouts): the outline of `Shape.disc()`, the
 * smallest circle that holds every member grown by `padding`. Pure
 * geometry, no GoFish nodes.
 *
 * Each padded member is held by the hull of a few discs, as for the oval
 * (`discsOf` in `oval.ts`): a disc grown by `padding`, a box's four corners
 * and a segment's two ends as discs, an ellipse that is not a circle as the
 * vertices of the 64-gon around it. The smallest circle around those discs
 * is exact (d3's `packEnclose`, Welzl's algorithm on circles), and the
 * outline is the 128-gon drawn around it, so it holds the circle too.
 */
import { packEnclose } from "d3-hierarchy";
import { discsOf } from "./oval";
import type { Member, Pt } from "./prims";

const LOOP = 128;

/** The smallest circle around `members` grown by `pad`, or undefined for
 *  no members. */
export const enclosingDisc = (
  members: Member[],
  pad: number
): { cx: number; cy: number; r: number } | undefined => {
  const discs = members.flatMap((m) =>
    discsOf(m, pad).map(([x, y, r]) => ({ x, y, r }))
  );
  if (discs.length === 0) return undefined;
  const e = packEnclose(discs)!;
  return { cx: e.x, cy: e.y, r: e.r };
};

/** The outline `Shape.disc()` draws: one loop, the `LOOP`-gon around the
 *  smallest enclosing circle; none for no members. */
export const circleOutline = (members: Member[], pad: number): Pt[][] => {
  const c = enclosingDisc(members, pad);
  if (c === undefined) return [];
  const out = c.r / Math.cos(Math.PI / LOOP);
  return [
    Array.from({ length: LOOP }, (_, i): Pt => {
      const t = (2 * Math.PI * i) / LOOP;
      return [c.cx + out * Math.cos(t), c.cy + out * Math.sin(t)];
    }),
  ];
};
