// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Flattening the Scenegraph — /internals/layout/coord-flattening
// </gofish-wiki>

/**
 * The cut at the horizon: what is drawn through a space that faces the
 * reader on one side only (a geo projection onto a solid, `facing`) keeps
 * only the part seen. One rule for every path the space draws, content and
 * grid lines alike, applied where a path is resampled through the space
 * (`adaptiveResamplePath`), the way d3-geo clips a stream to the front of
 * the sphere inside its projection (`clipAngle`).
 *
 * - A path is cut where `facing` changes sign, and only the runs where it
 *   is positive are drawn: an open path is those runs, with gaps.
 * - A closed path is a shape: its runs are joined along the edge of what is
 *   seen (`outline`), as d3-geo rejoins a clipped polygon along the
 *   sphere's edge, so a filled shape fills only the part seen. A shape
 *   wholly on the far side draws nothing, unless it holds the whole of what
 *   is seen (its outline), when it draws that.
 *
 * The edge is walked the way that keeps the shape's inside on the same
 * side: a map that faces the reader keeps a shape's turning sense, so a
 * shape that turns the way the outline does is joined forward along it, and
 * one that turns the other way backward.
 *
 * Shortcut, declared: the sign is read at the resampled points, which are
 * at most `minSourceDistance` apart in source units and closer where the
 * path curves on the page, so a path that dips behind the surface and back
 * between two of them is not cut there. It only grazes the edge where it
 * does, so the part kept is within a hair of it.
 */

import type { CoordinateTransform } from "./coord";
import type { Sample } from "../../adaptive-resampling";
import { catmullRomPath } from "../../spline";
import { pointInRing, signedArea2 } from "../geometry/plane";
import {
  lerpPoint,
  samePoint,
  segment,
  type Path,
  type PathSegment,
  type Point,
} from "../../path";

/** Bisection steps that find a crossing of the horizon between two
 *  samples. */
const CROSSING_STEPS = 40;

/** A run of a path on the side seen: its pieces, one per source segment
 *  it passes through, each the samples to thread. */
type Run = Sample[][];

/** The point between samples `a` and `b`, by bisection on the source chord
 *  between them, where `facing` changes sign. */
function crossing(
  a: Sample,
  b: Sample,
  facing: (p: Point) => number,
  transform: (p: Point) => Point
): Sample {
  const seen = facing(a.src) > 0;
  let [lo, hi] = [0, 1];
  for (let i = 0; i < CROSSING_STEPS; i++) {
    const mid = (lo + hi) / 2;
    if (facing(lerpPoint(a.src, b.src, mid)) > 0 === seen) lo = mid;
    else hi = mid;
  }
  const src = lerpPoint(a.src, b.src, (lo + hi) / 2);
  return { src, out: transform(src) };
}

/** The runs of a path seen: each source segment's samples, split where
 *  `facing` changes sign. */
function runsSeen(
  pieces: Sample[][],
  facing: (p: Point) => number,
  transform: (p: Point) => Point
): Run[] {
  const runs: Run[] = [];
  let run: Run | undefined;
  for (const samples of pieces) {
    let piece: Sample[] | undefined;
    let prev: { s: Sample; seen: boolean } | undefined;
    for (const s of samples) {
      const seen = facing(s.src) > 0;
      if (prev !== undefined && seen !== prev.seen) {
        const x = crossing(prev.s, s, facing, transform);
        if (prev.seen) {
          piece!.push(x);
          run!.push(piece!);
          run = piece = undefined;
        } else {
          run = [];
          runs.push(run);
          piece = [x];
        }
      } else if (prev === undefined && seen) {
        if (run === undefined) runs.push((run = []));
        piece = [];
      } else if (prev === undefined) run = undefined;
      if (seen) piece!.push(s);
      prev = { s, seen };
    }
    if (piece !== undefined && piece.length >= 2) run!.push(piece);
  }
  return runs.filter((r) => r.length > 0);
}

/** The run threaded as the resampler threads a segment, piece by piece. */
const threaded = (run: Run): PathSegment[] =>
  run.flatMap((piece) => catmullRomPath(piece.map((s) => s.out)));

const first = (run: Run): Sample => run[0][0];
const last = (run: Run): Sample => {
  const piece = run[run.length - 1];
  return piece[piece.length - 1];
};

/** A closed polyline on the page, walked by length: where a point nearest
 *  it lies along it (`at`), and the vertices strictly between two such
 *  places, going forward or backward (`between`). */
function edgeWalk(edge: Point[]) {
  const n = edge.length;
  const cum: number[] = [0];
  for (let i = 0; i < n; i++) {
    const [a, b] = [edge[i], edge[(i + 1) % n]];
    cum.push(cum[i] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const length = cum[n];
  const at = (p: Point): number => {
    let best = { d: Infinity, s: 0 };
    for (let i = 0; i < n; i++) {
      const [a, b] = [edge[i], edge[(i + 1) % n]];
      const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
      const l2 = dx * dx + dy * dy;
      const t =
        l2 === 0
          ? 0
          : Math.max(
              0,
              Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)
            );
      const d = Math.hypot(a[0] + t * dx - p[0], a[1] + t * dy - p[1]);
      if (d < best.d) best = { d, s: cum[i] + t * (cum[i + 1] - cum[i]) };
    }
    return best.s;
  };
  /** How far from `from` to `to` going `dir` (1 forward, -1 backward). */
  const gap = (from: number, to: number, dir: 1 | -1): number => {
    const d = (dir * (to - from)) % length;
    return d < 0 ? d + length : d;
  };
  const between = (from: number, to: number, dir: 1 | -1): Point[] => {
    const span = gap(from, to, dir);
    const out: { d: number; p: Point }[] = [];
    for (let i = 0; i < n; i++) {
      const d = gap(from, cum[i], dir);
      if (d > 0 && d < span) out.push({ d, p: edge[i] });
    }
    return out.sort((a, b) => a.d - b.d).map((o) => o.p);
  };
  return { at, gap, between };
}

/** The outline on the page, its walk and its signed area, kept per outline
 *  and transform: every closed path a space draws joins along the same
 *  edge. */
type PageEdge = {
  edge: Point[];
  walk: ReturnType<typeof edgeWalk>;
  area: number;
};
const pageEdges = new WeakMap<
  readonly Point[],
  WeakMap<(p: Point) => Point, PageEdge>
>();
function pageEdge(
  outline: readonly Point[],
  transform: (p: Point) => Point
): PageEdge {
  let byTransform = pageEdges.get(outline);
  if (!byTransform) pageEdges.set(outline, (byTransform = new WeakMap()));
  let e = byTransform.get(transform);
  if (!e) {
    const edge = outline.map(transform);
    e = { edge, walk: edgeWalk(edge), area: signedArea2(edge) };
    byTransform.set(transform, e);
  }
  return e;
}

/**
 * The part of a path, sampled as `pieces` (one list of samples per
 * segment), that `space` shows: cut where its `facing` changes sign, and,
 * for a closed path, joined along its `outline`.
 */
export function cutAtHorizon(
  pieces: Sample[][],
  space: CoordinateTransform,
  transform: (p: Point) => Point
): Path {
  const facing = space.facing!;
  const runs = runsSeen(pieces, facing, transform);
  const start = pieces[0]?.[0];
  const lastPiece = pieces[pieces.length - 1];
  const end = lastPiece?.[lastPiece.length - 1];
  const closed =
    start !== undefined && end !== undefined && samePoint(start.src, end.src);
  if (!closed || space.outline === undefined) return runs.flatMap(threaded);

  // A closed path whose start is seen begins its first run and ends its
  // last: they are one run, across the start.
  if (
    runs.length > 1 &&
    samePoint(first(runs[0]).src, start.src) &&
    samePoint(last(runs[runs.length - 1]).src, end.src)
  )
    runs.unshift([...runs.pop()!, ...runs.shift()!]);

  const ring = pieces.map((samples) => samples[0].src);
  const { edge, walk, area } = pageEdge(space.outline, space.transform);
  // A shape not cut is all seen or all behind. Behind, it shows only if it
  // holds the whole of what is seen.
  const cut = runs.some((r) => !samePoint(first(r).src, last(r).src));
  if (!cut) {
    if (runs.length > 0) return runs.flatMap(threaded);
    if (!pointInRing(space.outline[0], ring)) return [];
    return edge.map((p, i) => segment(p, edge[(i + 1) % edge.length]));
  }

  const dir: 1 | -1 = Math.sign(signedArea2(ring)) === Math.sign(area) ? 1 : -1;
  const enter = runs.map((r) => walk.at(first(r).out));
  const leave = runs.map((r) => walk.at(last(r).out));
  const used = runs.map(() => false);
  const out: PathSegment[] = [];
  for (let s = 0; s < runs.length; s++) {
    if (used[s]) continue;
    // Follow the runs from `s`: each leaves the side seen at the edge, and
    // the next is the one the edge, walked `dir`, enters first.
    for (let i = s; !used[i]; ) {
      used[i] = true;
      const run = runs[i];
      out.push(...threaded(run));
      let next = s;
      let best = Infinity;
      runs.forEach((_, j) => {
        const d = walk.gap(leave[i], enter[j], dir);
        if ((j === s || !used[j]) && d < best) [best, next] = [d, j];
      });
      const arc = [
        last(run).out,
        ...walk.between(leave[i], enter[next], dir),
        first(runs[next]).out,
      ];
      for (let k = 1; k < arc.length; k++)
        out.push(segment(arc[k - 1], arc[k]));
      i = next;
    }
  }
  return out;
}
