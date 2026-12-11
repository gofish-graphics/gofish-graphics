/**
 * The edge of what is opaque in a picture: the rings where its alpha, read
 * between pixel centers, crosses a threshold (marching squares). An image's
 * outline is traced this way (`shapes/imageOutline.ts`).
 *
 * The alpha of pixel `(i, j)` sits at its center `(i + 0.5, j + 0.5)`, and
 * the picture is read as clear past its edge, so every ring closes. Between
 * centers the alpha is read linearly, so with the threshold half way, a
 * picture's opaque edge is traced where it is drawn: a pixel that is fully
 * opaque next to one that is fully clear meets it on their shared edge.
 */
import type { OutlinePoint } from "./outline";
import { pointInRing, signedArea2 } from "./plane";

/**
 * The outer rings of the region where `alpha` (one value per pixel, row by
 * row, `w` by `h`) is at least `threshold`, in pixels with y down and the
 * picture's top-left corner at 0, the largest first. A ring is not closed by
 * a repeated point. A hole in the region is not kept, so a region is read
 * as filled through its holes (an outline holds one loop, TODO(#1201)), and
 * a ring inside another's hole is dropped with it.
 */
export function traceAlpha(
  alpha: ArrayLike<number>,
  w: number,
  h: number,
  threshold: number
): OutlinePoint[][] {
  // The samples, with a clear border one sample wide around the picture:
  // sample (i, j) of the padded grid is pixel (i - 1, j - 1).
  const gw = w + 2;
  const gh = h + 2;
  const at = (i: number, j: number): number =>
    i < 1 || j < 1 || i > w || j > h ? 0 : alpha[(j - 1) * w + (i - 1)];
  // Whether each sample of the padded grid is inside, read once.
  const ins = new Uint8Array(gw * gh);
  for (let j = 1; j <= h; j++)
    for (let i = 1; i <= w; i++)
      ins[j * gw + i] = at(i, j) >= threshold ? 1 : 0;
  // Where the threshold crosses the edge from sample a to sample b, at the
  // centers of their pixels.
  const cross = (
    ai: number,
    aj: number,
    bi: number,
    bj: number
  ): OutlinePoint => {
    const va = at(ai, aj);
    const vb = at(bi, bj);
    const t = va === vb ? 0.5 : (threshold - va) / (vb - va);
    return [ai - 0.5 + t * (bi - ai), aj - 0.5 + t * (bj - aj)];
  };
  // A crossing is named by the grid edge it is on: 2·(sample index) for the
  // edge to the right of a sample, plus 1 for the edge below it.
  const right = (i: number, j: number) => 2 * (j * gw + i);
  const below = (i: number, j: number) => 2 * (j * gw + i) + 1;
  const point = new Map<number, OutlinePoint>();
  // Each segment of the contour, from one crossing to the next, so that the
  // region is always on the same side of it.
  const next = new Map<number, number>();

  for (let j = 0; j < gh - 1; j++)
    for (let i = 0; i < gw - 1; i++) {
      // The cell's corners, clockwise on the screen from its top-left.
      const s = j * gw + i;
      const all = ins[s] + ins[s + 1] + ins[s + gw + 1] + ins[s + gw];
      // Most cells are wholly inside or wholly clear.
      if (all === 0 || all === 4) continue;
      const corner = [ins[s], ins[s + 1], ins[s + gw + 1], ins[s + gw]];
      // Edge k runs from corner k to corner k + 1.
      const corners: [number, number][] = [
        [i, j],
        [i + 1, j],
        [i + 1, j + 1],
        [i, j + 1],
      ];
      const edges = [
        right(i, j),
        below(i + 1, j),
        right(i, j + 1),
        below(i, j),
      ];
      // Each edge the threshold crosses, and whether it leaves the region
      // going clockwise.
      const crossings: { key: number; leaves: boolean }[] = [];
      for (let k = 0; k < 4; k++) {
        const a = corner[k] === 1;
        const b = corner[(k + 1) % 4] === 1;
        if (a === b) continue;
        const key = edges[k];
        if (!point.has(key)) {
          const [ai, aj] = corners[k];
          const [bi, bj] = corners[(k + 1) % 4];
          // Name each point from the same end of its edge, whichever cell
          // reads it, so both cells agree on it exactly.
          point.set(
            key,
            ai < bi || aj < bj ? cross(ai, aj, bi, bj) : cross(bi, bj, ai, aj)
          );
        }
        crossings.push({ key, leaves: a });
      }
      // A segment runs from where the region is left to where it is
      // entered next, clockwise: it cuts off the clear corners. At a saddle
      // (two crossings each way), the cell's middle decides: when it is
      // clear, the region's corners are cut off instead, so the segment
      // runs back to where the region was last entered.
      const n = crossings.length;
      const apart =
        n === 4 &&
        (at(i, j) + at(i + 1, j) + at(i + 1, j + 1) + at(i, j + 1)) / 4 <
          threshold;
      for (let k = 0; k < n; k++) {
        if (!crossings[k].leaves) continue;
        const step = apart ? n - 1 : 1;
        next.set(crossings[k].key, crossings[(k + step) % n].key);
      }
    }

  // Chain the segments into rings.
  const rings: OutlinePoint[][] = [];
  const seen = new Set<number>();
  for (const start of next.keys()) {
    if (seen.has(start)) continue;
    const ring: OutlinePoint[] = [];
    let k: number | undefined = start;
    while (k !== undefined && !seen.has(k)) {
      seen.add(k);
      ring.push(point.get(k)!);
      k = next.get(k);
    }
    if (ring.length >= 3) rings.push(ring);
  }
  if (rings.length === 0) return [];

  // Every ring winds with the region on the same side, so the outer rings
  // wind one way and the holes the other. The largest ring is outer: a hole
  // is smaller than the ring it is in.
  const sized = rings
    .map((ring) => ({ ring, area: signedArea2(ring) }))
    .sort((a, b) => Math.abs(b.area) - Math.abs(a.area));
  const outer = Math.sign(sized[0].area);
  const kept: OutlinePoint[][] = [];
  for (const { ring, area } of sized) {
    if (Math.sign(area) !== outer) continue;
    if (kept.some((k) => pointInRing(ring[0], k))) continue;
    kept.push(ring);
  }
  return kept;
}
