// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Flattening the Scenegraph — /internals/layout/coord-flattening
// </gofish-wiki>

/**
 * The one cutter for what is drawn through a coordinate space: a path keeps
 * only the part inside a region, and a closed path is closed again along the
 * region's edge. A space cuts against two regions, in turn, where a path is
 * resampled through it (`adaptiveResamplePath`):
 *
 * - The part of a surface seen from one side that faces the reader
 *   (`horizon`): a path is cut where `facing` changes sign, the way d3-geo
 *   clips a stream to the front of the sphere inside its projection
 *   (`clipAngle`), and a closed path is joined along the edge of what is
 *   seen (`outline`).
 * - The frame of a space that frames its window (`frame`): the box of the
 *   window's image, as d3-geo's `clipExtent` cuts a map to its extent.
 *
 * For each region:
 *
 * - A path is cut where it crosses the region's edge, and only the runs
 *   inside are drawn: an open path is those runs, with gaps.
 * - A closed path is a shape: its runs are joined along the region's edge,
 *   so a filled shape fills only the part inside. A shape wholly outside
 *   draws nothing, unless it holds the whole region, when it draws its edge.
 *
 * The edge is walked the way that keeps the shape's inside on the same
 * side: a shape that turns the way the edge does is joined forward along
 * it, and one that turns the other way backward.
 *
 * Shortcut, declared: a path is tested at its resampled points, which are
 * at most `minSourceDistance` apart in source units and closer where the
 * path curves on the page, so a path that dips out of a region and back
 * between two of them is not cut there. It only grazes the edge where it
 * does, so the part kept is within a hair of it.
 */

import type { CoordinateTransform } from "./coord";
import type { Sample } from "../../adaptive-resampling";
import type { BoundingBox } from "../../util/bbox";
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

/** Bisection steps that find where a path crosses a region's edge between
 *  two of its points. */
const CROSSING_STEPS = 40;

/** How far past the frame, in pixels, a point still counts as on it: a
 *  line drawn along the frame's edge (a window's side at its widest) is
 *  inside it. */
const ON_FRAME = 1e-6;

/** A piece of a path: its points, threaded with a centripetal Catmull-Rom
 *  as the resampler threads a segment, or, `straight`, joined by straight
 *  lines (a stretch of a region's edge). */
export type Piece<V> = { points: V[]; straight: boolean };

/** A connected run of a path, piece by piece. */
export type Line<V> = Piece<V>[];

/**
 * What a path is cut against, over points of type `V`: a sample of the
 * resampler (its source point and where it is drawn) or a point on the page.
 */
export type Region<V> = {
  /** Where `v` is drawn. */
  page: (v: V) => Point;
  /** Whether `v` is inside the region. */
  inside: (v: V) => boolean;
  /** The point a fraction `t` of the way from `a` to `b`. */
  between: (a: V, b: V, t: number) => V;
  /** The region's edge, a closed ring, in order around it. */
  edge: V[];
  /** Whether a closed path wholly outside the region, whose points are
   *  `ring`, holds the whole of it. */
  holds: (ring: V[]) => boolean;
  /** Which way along the edge a closed path whose points are `ring` is
   *  joined: forward (1) when it turns the way the edge does. */
  direction: (ring: V[]) => 1 | -1;
};

const first = <V>(line: Line<V>): V => line[0].points[0];
const last = <V>(line: Line<V>): V => {
  const piece = line[line.length - 1];
  return piece.points[piece.points.length - 1];
};

/** The point between `a` and `b` where the path crosses the region's edge,
 *  by bisection. */
function crossing<V>(a: V, b: V, region: Region<V>): V {
  const inA = region.inside(a);
  let [lo, hi] = [0, 1];
  for (let i = 0; i < CROSSING_STEPS; i++) {
    const mid = (lo + hi) / 2;
    if (region.inside(region.between(a, b, mid)) === inA) lo = mid;
    else hi = mid;
  }
  return region.between(a, b, (lo + hi) / 2);
}

/** The runs of a line inside a region: each piece's points, split where the
 *  line crosses the region's edge. */
function runsInside<V>(line: Line<V>, region: Region<V>): Line<V>[] {
  const runs: Line<V>[] = [];
  let run: Line<V> | undefined;
  for (const { points, straight } of line) {
    let piece: V[] | undefined;
    let prev: { v: V; inside: boolean } | undefined;
    for (const v of points) {
      const inside = region.inside(v);
      if (prev !== undefined && inside !== prev.inside) {
        const x = crossing(prev.v, v, region);
        if (prev.inside) {
          piece!.push(x);
          run!.push({ points: piece!, straight });
          run = piece = undefined;
        } else {
          run = [];
          runs.push(run);
          piece = [x];
        }
      } else if (prev === undefined && inside) {
        if (run === undefined) runs.push((run = []));
        piece = [];
      } else if (prev === undefined) run = undefined;
      if (inside) piece!.push(v);
      prev = { v, inside };
    }
    if (piece !== undefined && piece.length >= 2)
      run!.push({ points: piece, straight });
  }
  return runs.filter((r) => r.length > 0);
}

/** A closed polyline on the page, walked by length: where a point nearest
 *  it lies along it (`at`), and the indices of the vertices strictly
 *  between two such places, going forward or backward (`between`). */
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
  const between = (from: number, to: number, dir: 1 | -1): number[] => {
    const span = gap(from, to, dir);
    const out: { d: number; i: number }[] = [];
    for (let i = 0; i < n; i++) {
      const d = gap(from, cum[i], dir);
      if (d > 0 && d < span) out.push({ d, i });
    }
    return out.sort((a, b) => a.d - b.d).map((o) => o.i);
  };
  return { at, gap, between };
}

/** The walk of a region's edge, kept per edge: every closed path a space
 *  draws joins along the same edge. */
const walks = new WeakMap<readonly unknown[], ReturnType<typeof edgeWalk>>();
function walkOf<V>(region: Region<V>): ReturnType<typeof edgeWalk> {
  let walk = walks.get(region.edge);
  if (!walk)
    walks.set(region.edge, (walk = edgeWalk(region.edge.map(region.page))));
  return walk;
}

/**
 * The part of a line inside `region`: its runs inside, and, when the path
 * it is part of is `closed`, those runs joined along the region's edge into
 * closed lines.
 */
export function cutLine<V>(
  line: Line<V>,
  closed: boolean,
  region: Region<V>
): Line<V>[] {
  const runs = runsInside(line, region);
  if (!closed || line.length === 0) return runs;
  const start = first(line);
  const end = last(line);

  // A closed line whose start is inside begins its first run and ends its
  // last: they are one run, across the start.
  if (
    runs.length > 1 &&
    first(runs[0]) === start &&
    last(runs[runs.length - 1]) === end
  )
    runs.unshift([...runs.pop()!, ...runs.shift()!]);

  const ring = line.flatMap((p) => p.points);
  // A shape not cut is all inside or all outside. Outside, it shows only
  // if it holds the whole region.
  const cut = runs.some((r) => first(r) !== start || last(r) !== end);
  if (!cut) {
    if (runs.length > 0) return runs;
    if (!region.holds(ring)) return [];
    return [[{ points: [...region.edge, region.edge[0]], straight: true }]];
  }

  const walk = walkOf(region);
  const dir = region.direction(ring);
  const enter = runs.map((r) => walk.at(region.page(first(r))));
  const leave = runs.map((r) => walk.at(region.page(last(r))));
  const used = runs.map(() => false);
  const out: Line<V>[] = [];
  for (let s = 0; s < runs.length; s++) {
    if (used[s]) continue;
    // Follow the runs from `s`: each leaves the region at the edge, and the
    // next is the one the edge, walked `dir`, enters first.
    const loop: Line<V> = [];
    for (let i = s; !used[i]; ) {
      used[i] = true;
      const run = runs[i];
      loop.push(...run);
      let next = s;
      let best = Infinity;
      runs.forEach((_, j) => {
        const d = walk.gap(leave[i], enter[j], dir);
        if ((j === s || !used[j]) && d < best) [best, next] = [d, j];
      });
      loop.push({
        points: [
          last(run),
          ...walk
            .between(leave[i], enter[next], dir)
            .map((k) => region.edge[k]),
          first(runs[next]),
        ],
        straight: true,
      });
      i = next;
    }
    out.push(loop);
  }
  return out;
}

/** A line on the page: each piece threaded as the resampler threads a
 *  segment, or by straight lines. */
export const threaded = (line: Line<Point>): PathSegment[] =>
  line.flatMap(({ points, straight }): PathSegment[] =>
    straight
      ? points.slice(1).map((p, k) => segment(points[k], p))
      : catmullRomPath(points)
  );

/** The edge of what is seen on the page, kept per outline and transform. */
const horizonEdges = new WeakMap<
  readonly Point[],
  WeakMap<(p: Point) => Point, { edge: Sample[]; area: number }>
>();

/**
 * The part of a surface seen from one side that faces the reader
 * (`facing`), over the resampler's samples: a sample is read at its source
 * point, and the edge of what is seen is `outline`. A shape is joined the
 * way it turns in the source, since the page folds a shape behind the
 * surface onto the one in front.
 */
export function horizon(space: CoordinateTransform): Region<Sample> {
  const { transform } = space;
  const facing = space.facing!;
  const outline = space.outline!;
  let byTransform = horizonEdges.get(outline);
  if (!byTransform) horizonEdges.set(outline, (byTransform = new WeakMap()));
  let e = byTransform.get(transform);
  if (!e) {
    const edge = outline.map((src) => ({ src, out: transform(src) }));
    e = { edge, area: signedArea2(edge.map((s) => s.out)) };
    byTransform.set(transform, e);
  }
  const { edge, area } = e;
  return {
    page: (s) => s.out,
    inside: (s) => facing(s.src) > 0,
    between: (a, b, t) => {
      const src = lerpPoint(a.src, b.src, t);
      return { src, out: transform(src) };
    },
    edge,
    holds: (ring) =>
      pointInRing(
        outline[0],
        ring.map((s) => s.src)
      ),
    direction: (ring) =>
      Math.sign(signedArea2(ring.map((s) => s.src))) === Math.sign(area)
        ? 1
        : -1,
  };
}

/** The frame's edge, kept per frame. */
const frameEdges = new WeakMap<BoundingBox, Point[]>();

/** The frame of a space that frames its window, a box on the page. */
export function frame(box: BoundingBox): Region<Point> {
  const { minX, maxX, minY, maxY } = box;
  let edge = frameEdges.get(box);
  if (!edge) {
    edge = [
      [minX, minY],
      [maxX, minY],
      [maxX, maxY],
      [minX, maxY],
    ];
    frameEdges.set(box, edge);
  }
  const center: Point = [(minX + maxX) / 2, (minY + maxY) / 2];
  return {
    page: (p) => p,
    inside: ([x, y]) =>
      x >= minX - ON_FRAME &&
      x <= maxX + ON_FRAME &&
      y >= minY - ON_FRAME &&
      y <= maxY + ON_FRAME,
    between: lerpPoint,
    edge,
    holds: (ring) => pointInRing(center, ring),
    // The edge turns the way a ring of positive signed area does.
    direction: (ring) => (signedArea2(ring) >= 0 ? 1 : -1),
  };
}

/**
 * The part of a path, sampled as `pieces` (one list of samples per
 * segment), that `space` draws: what faces the reader (`facing`), then what
 * is inside its frame (`frame`).
 */
export function cutPath(pieces: Sample[][], space: CoordinateTransform): Path {
  const start = pieces[0]?.[0];
  const lastPiece = pieces[pieces.length - 1];
  const end = lastPiece?.[lastPiece.length - 1];
  const closed =
    start !== undefined && end !== undefined && samePoint(start.src, end.src);
  let lines: Line<Sample>[] = [
    pieces.map((points) => ({ points, straight: false })),
  ];
  if (space.facing !== undefined)
    lines = lines.flatMap((l) =>
      cutLine(l, closed && space.outline !== undefined, horizon(space))
    );
  let page: Line<Point>[] = lines.map((l) =>
    l.map(({ points, straight }) => ({
      points: points.map((s) => s.out),
      straight,
    }))
  );
  if (space.frame !== undefined) {
    const region = frame(space.frame);
    page = page.flatMap((l) => cutLine(l, closed, region));
  }
  return page.flatMap(threaded);
}
