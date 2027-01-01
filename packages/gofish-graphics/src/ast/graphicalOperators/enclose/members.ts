// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Enclose and the Shape Family — /internals/frontend/enclose
// </gofish-wiki>

/**
 * How `enclose` reads a placed node as blob geometry (internal; see
 * `blob.ts`). It reads the node's outlines (`geometry/outline.ts`) in the
 * enclosure's own frame, the frame its children's `dims` are read in, and
 * takes each outline's exact form where it gives one:
 *
 *  - An ellipse is a disc. One that is not a circle is the disc of its
 *    enclosing circle (its larger radius) and carries its semi-axes: the
 *    blob reads the disc, so it pads the ellipse a little more along its
 *    short axis, and the oval samples the ellipse itself.
 *  - A box (a rect's outline, or that of a node with none of its own) is a
 *    box.
 *  - An open outline (a line, an arrow to its head's tip) is its pieces.
 *  - A closed outline that is not filled (a polygon with fill "none") is
 *    its loop's pieces: a ring, whose inside is not part of the member.
 *  - A filled closed outline with no exact form (a polygon, a ribbon's band,
 *    a rotated text's glyph box) is its bounding box.
 *
 * Each is grown by its stroke's `reach` (`outlinePaint`), how far its ink is
 * drawn past its outline, so the padding is between the enclosure and the
 * ink: half of an open path's width, and nothing for a pen inside a closed
 * edge.
 *
 * TODO(#1207): the last rule is a declared shortcut. A filled closed outline
 * is a filled region, and the blob should hug it, but the blob has no
 * filled-ring primitive. Reading the ring as its edges hugs the shape only
 * through hole filling: with `holes: true` a large polygon's inside stays a
 * hole, and an avoided polygon keeps out only a band along its edges. The
 * fix is a filled-ring member kind in `blob.ts` (its distance, sites, link
 * widths, keep-out polygon and avoidance pivots).
 */
import type { Placeable } from "../../_node";
import {
  outlineSegments,
  placedOutlines,
  ringExtent,
  type Outline,
} from "../../geometry";
import type { Member } from "./prims";

/** How far the samples of a curved outline may stray from it, in pixels.
 *  An enclosure's own outline is read through this too (an outer `enclose`
 *  of inner ones), and the outer outline keeps every chord it is given: at
 *  0.5 px a ring of radius 64 read as 16 px chords, drawn again as straight
 *  runs one padding out. 0.1 px keeps the outer outline within 0.2 px of the
 *  closing of the unthinned rings. */
const TOLERANCE = 0.1;

/** An outline as members. */
function membersOfOutline(o: Outline): Member[] {
  const past = o.reach ?? 0;
  if (o.ellipse !== undefined) {
    const { cx, cy } = o.ellipse;
    const [rx, ry] = [o.ellipse.rx + past, o.ellipse.ry + past];
    const disc: Member = { kind: "disc", cx, cy, r: Math.max(rx, ry) };
    return [rx === ry ? disc : { ...disc, axes: [rx, ry] }];
  }
  if (o.box !== undefined || (o.closed && o.filled)) {
    const e = ringExtent(o.box ? [o.box.min, o.box.max] : o.points);
    const [x, y] = [e.minX - past, e.minY - past];
    const [w, h] = [e.maxX + past - x, e.maxY + past - y];
    return [{ kind: "box", x, y, w, h }];
  }
  // An open path, or the loop of an unfilled closed one: its pieces.
  return outlineSegments(o).map(
    ([a, b]): Member => ({
      kind: "segment",
      a,
      b,
      w: 2 * past,
    })
  );
}

/**
 * The blob members a placed child stands for. `placed` is the child as the
 * enclosure's layout got it back (its view of the child), so its geometry
 * and `dims` are both in the enclosure's frame.
 */
export const membersOf = (placed: Placeable): Member[] =>
  placedOutlines(placed, TOLERANCE).flatMap(membersOfOutline);
