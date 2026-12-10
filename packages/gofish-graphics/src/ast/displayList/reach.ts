// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Labels — /internals/frontend/labels
// </gofish-wiki>

/**
 * What a node drew, read as ink on the page: how far it reaches in a
 * direction (the support function of its display items, `itemsReach`), and
 * whether a point is on it (`itemsContain`). A label under a coordinate
 * transform is placed against what its mark drew (`labels/labelNode.tsx`),
 * and reads it with `itemsContain`; a coord's box reads its labels with
 * `itemsBox`.
 */

import type { DisplayList } from "gofish-ir";
import type { BoundingBox } from "../../util/bbox";
import { outlineOverhang } from "../_node";
import {
  segDist,
  turnedCorners,
  turnPoint,
  windingAt,
} from "../geometry/plane";
import { estimateTextDimensions } from "../shapes/text";

type Pt = readonly [number, number];

const dot = (a: Pt, b: Pt) => a[0] * b[0] + a[1] * b[1];

/**
 * How far the ink of `items` reaches from `p` along the unit vector `u`: the
 * most of `(q - p) · u` over every point `q` they put ink on, or undefined
 * when they put none. Items are read as drawn, in the frame they are in:
 *
 * - A rect (its corners rounded), an ellipse and an image are their shapes.
 * - A path is its segments, its curves exact. A closed subpath is its
 *   geometry, as a rect is: its outline is its edge, whatever pen strokes it.
 *   An open subpath has no inside, so its ink is its stroke: the segments
 *   widened by half the stroke's width, with butt ends (joins are not
 *   mitered out).
 * - A text is the box of its measured glyphs, turned by its rotation.
 * - A group is its children, through its translate and scale; a composite
 *   is its box.
 */
export function itemsReach(
  items: readonly DisplayList.DisplayItem[],
  p: Pt,
  u: Pt
): number | undefined {
  let best: number | undefined;
  for (const item of items) {
    const r = itemReach(item, p, u);
    if (r !== undefined && (best === undefined || r > best)) best = r;
  }
  return best;
}

function itemReach(
  item: DisplayList.DisplayItem,
  p: Pt,
  u: Pt
): number | undefined {
  switch (item.kind) {
    case "rect":
    case "image": {
      const { x, y, w, h } = item;
      const rx = item.kind === "rect" ? Math.min(item.rx ?? 0, w / 2) : 0;
      const ry = item.kind === "rect" ? Math.min(item.ry ?? 0, h / 2) : 0;
      return (
        dot([x + w / 2 - p[0], y + h / 2 - p[1]], u) +
        Math.abs(u[0]) * (w / 2 - rx) +
        Math.abs(u[1]) * (h / 2 - ry) +
        Math.hypot(rx * u[0], ry * u[1])
      );
    }
    case "ellipse":
      return (
        dot([item.cx - p[0], item.cy - p[1]], u) +
        Math.hypot(item.rx * u[0], item.ry * u[1])
      );
    case "path":
      return pathReach(
        item.d,
        p,
        u,
        outlineOverhang(item.style?.stroke, item.style?.strokeWidth)
      );
    case "text":
      return textReach(item, p, u);
    case "group": {
      // A child point q is drawn at translate + scale * q.
      const [tx, ty] = item.transform.translate ?? [0, 0];
      const [sx, sy] = item.transform.scale ?? [1, 1];
      const su: Pt = [sx * u[0], sy * u[1]];
      const len = Math.hypot(su[0], su[1]);
      const base = dot([tx - p[0], ty - p[1]], u);
      if (!(len > 0)) return item.children.length > 0 ? base : undefined;
      const r = itemsReach(item.children, [0, 0], [su[0] / len, su[1] / len]);
      return r === undefined ? undefined : base + len * r;
    }
    case "composite": {
      const { x, y, w, h } = item.bbox;
      return itemReach({ kind: "rect", x, y, w, h }, p, u);
    }
  }
}

/** The reach of a text's glyph box ({@link textBox}), turned about its
 *  anchor by its rotation. */
function textReach(item: DisplayList.TextItem, p: Pt, u: Pt): number {
  return Math.max(
    ...turnedCorners(textBox(item), item.rotate ?? 0, [item.x, item.y]).map(
      (q) => dot([q[0] - p[0], q[1] - p[1]], u)
    )
  );
}

/** A text's glyph box about its anchor, before its rotation: its measured
 *  width and line, placed by its anchor and baseline. */
function textBox(item: DisplayList.TextItem): BoundingBox {
  const m = estimateTextDimensions(
    item.text,
    item.fontSize ?? 12,
    item.fontFamily ?? "sans-serif",
    item.fontStyle,
    item.fontWeight
  );
  const x0 =
    item.textAnchor === "middle"
      ? -m.width / 2
      : item.textAnchor === "end"
        ? -m.width
        : 0;
  const base = item.dominantBaseline;
  const y0 =
    base === "hanging"
      ? 0
      : base === "central" || base === "middle"
        ? -m.height / 2
        : -m.ascent;
  return { minX: x0, minY: y0, maxX: x0 + m.width, maxY: y0 + m.height };
}

/** The SVG path commands and how many numbers each takes. */
const ARITY: Record<string, number> = {
  m: 2,
  l: 2,
  h: 1,
  v: 1,
  c: 6,
  s: 4,
  q: 4,
  t: 2,
  a: 7,
  z: 0,
};

/** What {@link walkPath} hands on, segment by segment. */
type PathVisitor = {
  line: (a: Pt, b: Pt) => void;
  cubic: (a: Pt, c1: Pt, c2: Pt, b: Pt) => void;
  /** The current subpath ends, closed by a `Z` or left open. */
  end: (closed: boolean) => void;
};

/**
 * Walk a path's `d` as its segments: lines and cubic curves (a quadratic is
 * raised to a cubic); an arc is read as a line to its end, as GoFish draws
 * none. A `Z` hands on the closing line, then ends the subpath closed; a
 * moveto or the end of the data ends it open. An unknown command stops the
 * walk, its subpath not ended.
 */
function walkPath(d: string, { line, cubic, end }: PathVisitor): void {
  const tokens = d.match(/[a-zA-Z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g);
  if (tokens === null) return;
  let cur: [number, number] = [0, 0];
  let start: [number, number] = [0, 0];
  // The last control point, which `S` and `T` reflect.
  let ctrl: [number, number] | undefined;
  let cmd = "";
  let i = 0;
  const num = () => Number(tokens[i++]);
  while (i < tokens.length) {
    if (/[a-zA-Z]/.test(tokens[i])) cmd = tokens[i++];
    const lower = cmd.toLowerCase();
    if (!(lower in ARITY)) return;
    const rel = cmd !== cmd.toUpperCase();
    const pt = (): [number, number] => {
      const x = num();
      const y = num();
      return rel ? [cur[0] + x, cur[1] + y] : [x, y];
    };
    if (lower === "z") {
      line(cur, start);
      end(true);
      cur = start;
      ctrl = undefined;
      continue;
    }
    if (i + ARITY[lower] > tokens.length) break;
    switch (lower) {
      case "m": {
        end(false);
        cur = start = pt();
        // Pairs after a moveto are linetos.
        cmd = rel ? "l" : "L";
        ctrl = undefined;
        break;
      }
      case "l":
      case "t": {
        const b = pt();
        if (lower === "t") {
          const c: Pt = ctrl
            ? [2 * cur[0] - ctrl[0], 2 * cur[1] - ctrl[1]]
            : cur;
          cubic(cur, lerp(cur, c, 2 / 3), lerp(b, c, 2 / 3), b);
          ctrl = [c[0], c[1]];
        } else {
          line(cur, b);
          ctrl = undefined;
        }
        cur = b;
        break;
      }
      case "h":
      case "v": {
        const v = num();
        const b: [number, number] =
          lower === "h"
            ? [rel ? cur[0] + v : v, cur[1]]
            : [cur[0], rel ? cur[1] + v : v];
        line(cur, b);
        cur = b;
        ctrl = undefined;
        break;
      }
      case "c": {
        const c1 = pt();
        const c2 = pt();
        const b = pt();
        cubic(cur, c1, c2, b);
        cur = b;
        ctrl = c2;
        break;
      }
      case "s": {
        const c1: Pt = ctrl
          ? [2 * cur[0] - ctrl[0], 2 * cur[1] - ctrl[1]]
          : cur;
        const c2 = pt();
        const b = pt();
        cubic(cur, c1, c2, b);
        cur = b;
        ctrl = c2;
        break;
      }
      case "q": {
        const c = pt();
        const b = pt();
        cubic(cur, lerp(cur, c, 2 / 3), lerp(b, c, 2 / 3), b);
        cur = b;
        ctrl = c;
        break;
      }
      case "a": {
        i += 5;
        const b = pt();
        line(cur, b);
        cur = b;
        ctrl = undefined;
        break;
      }
    }
  }
  end(false);
}

/**
 * The reach of a path's `d` ({@link walkPath}). `half` is half the stroke's
 * width, which an open subpath's reach takes on.
 */
function pathReach(d: string, p: Pt, u: Pt, half: number): number | undefined {
  // The reach of one point, of one segment's geometry, and of a subpath.
  const at = (q: Pt) => dot([q[0] - p[0], q[1] - p[1]], u);
  let best: number | undefined;
  let sub: { geometry: number; stroke: number } | undefined;
  const end = (closed: boolean) => {
    if (sub === undefined) return;
    const r = closed ? sub.geometry : sub.stroke;
    if (best === undefined || r > best) best = r;
    sub = undefined;
  };
  const add = (geometry: number, stroke: number) => {
    sub ??= { geometry: -Infinity, stroke: -Infinity };
    sub.geometry = Math.max(sub.geometry, geometry);
    sub.stroke = Math.max(sub.stroke, stroke);
  };
  // The stroke's half width measured along u, square to a segment running
  // from `a` toward `b` (all of it where the segment has no direction).
  const across = (a: Pt, b: Pt) => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return len > 0
      ? (half * Math.abs((b[1] - a[1]) * u[0] - (b[0] - a[0]) * u[1])) / len
      : half;
  };
  const line = (a: Pt, b: Pt) => {
    const w = across(a, b);
    add(Math.max(at(a), at(b)), Math.max(at(a), at(b)) + w);
  };
  // A curve's stroke reaches furthest at an end (its butt square to the
  // curve there) or where the curve itself turns back along u (the stroke
  // square to u there, so all of its half width).
  const cubic = (a: Pt, c1: Pt, c2: Pt, b: Pt) => {
    const inner = cubicTurns(at(a), at(c1), at(c2), at(b));
    const same = (q: Pt, r: Pt) => q[0] === r[0] && q[1] === r[1];
    const start = same(c1, a) ? c2 : c1;
    const end = same(c2, b) ? c1 : c2;
    add(
      Math.max(at(a), at(b), inner),
      Math.max(at(a) + across(a, start), at(b) + across(end, b), inner + half)
    );
  };

  walkPath(d, { line, cubic, end });
  return best;
}

const lerp = (a: Pt, b: Pt, t: number): Pt => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
];

/** The most a cubic Bézier with these values at its four control points
 *  takes strictly inside (0, 1), where its derivative is zero; -Infinity
 *  where it does not turn. */
function cubicTurns(p0: number, p1: number, p2: number, p3: number): number {
  let best = -Infinity;
  // The derivative over 3: a t² + b t + c.
  const a = p1 - p0 - 2 * (p2 - p1) + (p3 - p2);
  const b = 2 * (p2 - p1 - (p1 - p0));
  const c = p1 - p0;
  const value = (t: number) => {
    const s = 1 - t;
    return (
      s * s * s * p0 + 3 * s * s * t * p1 + 3 * s * t * t * p2 + t * t * t * p3
    );
  };
  const roots: number[] = [];
  if (Math.abs(a) < 1e-12) {
    if (Math.abs(b) > 1e-12) roots.push(-c / b);
  } else {
    const disc = b * b - 4 * a * c;
    if (disc >= 0) {
      const r = Math.sqrt(disc);
      roots.push((-b + r) / (2 * a), (-b - r) / (2 * a));
    }
  }
  for (const t of roots) if (t > 0 && t < 1) best = Math.max(best, value(t));
  return best;
}

/** The box of what `items` put ink on, in their pixels (y down): how far
 *  they reach each way along the axes (`itemsReach`). Empty items give the
 *  empty box. */
export function itemsBox(items: DisplayList.DisplayItem[]): BoundingBox {
  const reach = (u: [number, number]) =>
    itemsReach(items, [0, 0], u) ?? -Infinity;
  return {
    minX: -reach([-1, 0]),
    maxX: reach([1, 0]),
    minY: -reach([0, -1]),
    maxY: reach([0, 1]),
  };
}

/** How far outside an edge, in pixels, a point is still read as on it, so a
 *  point computed onto an edge counts as inside whatever the rounding. */
const ON_EDGE = 1e-9;

/** The pixels a curve is cut into, at most, where a containment test
 *  flattens it. */
const FLATTEN_STEP = 0.25;

/**
 * Whether a point is on the ink of `items`: the inside test of the shapes
 * {@link itemsReach} reads, read the same way (a closed subpath is its
 * geometry, filled by the nonzero rule; an open one is its stroke, butt
 * ended, its joins round; a text is its turned glyph box). A point on an
 * edge is inside. The items are read once, when this is called; the test it
 * returns is cheap to call many times.
 */
export function itemsContain(
  items: readonly DisplayList.DisplayItem[]
): (q: Pt) => boolean {
  const tests = items.map(itemContains);
  return (q) => tests.some((test) => test(q));
}

function itemContains(item: DisplayList.DisplayItem): (q: Pt) => boolean {
  switch (item.kind) {
    case "rect":
    case "image": {
      const { x, y, w, h } = item;
      const rx = item.kind === "rect" ? Math.min(item.rx ?? 0, w / 2) : 0;
      const ry = item.kind === "rect" ? Math.min(item.ry ?? 0, h / 2) : 0;
      return ([qx, qy]) => {
        // How far the point is outside the box less its rounded corners.
        const dx = Math.max(x + rx - qx, 0, qx - (x + w - rx));
        const dy = Math.max(y + ry - qy, 0, qy - (y + h - ry));
        if (dx > rx + ON_EDGE || dy > ry + ON_EDGE) return false;
        if (!(rx > 0 && ry > 0) || dx === 0 || dy === 0) return true;
        return Math.hypot(dx / rx, dy / ry) <= 1 + ON_EDGE / Math.min(rx, ry);
      };
    }
    case "ellipse": {
      const { cx, cy, rx, ry } = item;
      return ([qx, qy]) =>
        rx > 0 && ry > 0
          ? Math.hypot((qx - cx) / rx, (qy - cy) / ry) <=
            1 + ON_EDGE / Math.min(rx, ry)
          : Math.hypot(qx - cx, qy - cy) <= ON_EDGE;
    }
    case "path":
      return pathContains(
        item.d,
        outlineOverhang(item.style?.stroke, item.style?.strokeWidth)
      );
    case "text": {
      const b = textBox(item);
      const deg = item.rotate ?? 0;
      return ([qx, qy]) => {
        // The point in the text's own frame, its rotation undone.
        const [lx, ly] = turnPoint([qx - item.x, qy - item.y], -deg);
        return (
          lx >= b.minX - ON_EDGE &&
          lx <= b.maxX + ON_EDGE &&
          ly >= b.minY - ON_EDGE &&
          ly <= b.maxY + ON_EDGE
        );
      };
    }
    case "group": {
      // A child point q is drawn at translate + scale * q.
      const [tx, ty] = item.transform.translate ?? [0, 0];
      const [sx, sy] = item.transform.scale ?? [1, 1];
      const inner = itemsContain(item.children);
      return ([qx, qy]) =>
        sx !== 0 && sy !== 0 && inner([(qx - tx) / sx, (qy - ty) / sy]);
    }
    case "composite": {
      const { x, y, w, h } = item.bbox;
      return itemContains({ kind: "rect", x, y, w, h });
    }
  }
}

/**
 * The inside test of a path's `d` ({@link walkPath}), its curves cut into
 * lines. `half` is half the stroke's width, an open subpath's ink.
 */
function pathContains(d: string, half: number): (q: Pt) => boolean {
  const rings: Pt[][] = [];
  const strokes: Pt[][] = [];
  let sub: Pt[] | undefined;
  const to = (a: Pt, b: Pt) => {
    sub ??= [a];
    sub.push(b);
  };
  walkPath(d, {
    line: to,
    cubic: (a, c1, c2, b) => {
      const span =
        Math.hypot(c1[0] - a[0], c1[1] - a[1]) +
        Math.hypot(c2[0] - c1[0], c2[1] - c1[1]) +
        Math.hypot(b[0] - c2[0], b[1] - c2[1]);
      const n = Math.max(1, Math.min(64, Math.ceil(span / FLATTEN_STEP)));
      let prev = a;
      for (let k = 1; k <= n; k++) {
        const t = k / n;
        const s = 1 - t;
        const q: Pt = [
          s * s * s * a[0] +
            3 * s * s * t * c1[0] +
            3 * s * t * t * c2[0] +
            t * t * t * b[0],
          s * s * s * a[1] +
            3 * s * s * t * c1[1] +
            3 * s * t * t * c2[1] +
            t * t * t * b[1],
        ];
        to(prev, q);
        prev = q;
      }
    },
    end: (closed) => {
      if (sub !== undefined) (closed ? rings : strokes).push(sub);
      sub = undefined;
    },
  });
  if (rings.length === 0 && strokes.length === 0) return () => false;
  // The box of the ink, to turn most points away at once.
  let [minX, minY, maxX, maxY] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const line of [...rings, ...strokes])
    for (const [x, y] of line) {
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    }
  const pad = half + ON_EDGE;
  const onRing = (q: Pt, ring: Pt[]) =>
    ring.some(
      (b, i) =>
        i > 0 &&
        segDist(q[0], q[1], ring[i - 1][0], ring[i - 1][1], b[0], b[1]) <=
          ON_EDGE
    );
  return (q) => {
    if (
      q[0] < minX - pad ||
      q[0] > maxX + pad ||
      q[1] < minY - pad ||
      q[1] > maxY + pad
    )
      return false;
    if (windingAt(q, rings) !== 0) return true;
    if (rings.some((ring) => onRing(q, ring))) return true;
    return strokes.some((line) => inStroke(q, line, half));
  };
}

/** Whether `q` is on the stroke of the open polyline `line`, `half` wide on
 *  each side: within it of a segment, square across it (so the two ends are
 *  butt), or in the round join between two segments, on the outer side of
 *  their turn. A line of no length is its point. */
function inStroke(q: Pt, line: Pt[], half: number): boolean {
  const within = half + ON_EDGE;
  let long = false;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1];
    const b = line[i];
    const ex = b[0] - a[0];
    const ey = b[1] - a[1];
    const len = Math.hypot(ex, ey);
    if (len > 0) {
      long = true;
      // Along the segment from a, and square off it, in pixels.
      const along = ((q[0] - a[0]) * ex + (q[1] - a[1]) * ey) / len;
      const off = Math.abs((q[0] - a[0]) * ey - (q[1] - a[1]) * ex) / len;
      if (along >= -ON_EDGE && along <= len + ON_EDGE && off <= within)
        return true;
    }
    // The join at b: the round wedge past this segment's end and before
    // the next one's start, on the outer side of the turn.
    const c = line[i + 1];
    if (
      c !== undefined &&
      Math.hypot(q[0] - b[0], q[1] - b[1]) <= within &&
      (q[0] - b[0]) * ex + (q[1] - b[1]) * ey >= 0 &&
      (q[0] - b[0]) * (c[0] - b[0]) + (q[1] - b[1]) * (c[1] - b[1]) <= 0
    )
      return true;
  }
  return !long && Math.hypot(q[0] - line[0][0], q[1] - line[0][1]) <= within;
}
