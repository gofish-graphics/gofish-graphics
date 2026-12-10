// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Labels — /internals/frontend/labels
// </gofish-wiki>

/**
 * How far what a node drew reaches in a direction on the page: the support
 * function of its display items. A label under a coordinate transform is
 * placed against the outline its mark drew (`labels/labelNode.tsx`), and this
 * is how it reads that outline.
 */

import type { DisplayList } from "gofish-ir";
import type { BoundingBox } from "../../util/bbox";
import { outlineOverhang } from "../_node";
import { turnedCorners } from "../geometry/plane";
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

/** The reach of a text's glyph box: its measured width and line, placed by
 *  its anchor and baseline, turned about its anchor by its rotation. */
function textReach(item: DisplayList.TextItem, p: Pt, u: Pt): number {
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
  const box = {
    minX: x0,
    minY: y0,
    maxX: x0 + m.width,
    maxY: y0 + m.height,
  };
  return Math.max(
    ...turnedCorners(box, item.rotate ?? 0, [item.x, item.y]).map((q) =>
      dot([q[0] - p[0], q[1] - p[1]], u)
    )
  );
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

/**
 * The reach of a path's `d`. Segments are lines and cubic curves (a
 * quadratic is raised to a cubic); an arc is read as a line to its end, as
 * GoFish draws none. `half` is half the stroke's width, which an open
 * subpath's reach takes on.
 */
function pathReach(d: string, p: Pt, u: Pt, half: number): number | undefined {
  const tokens = d.match(/[a-zA-Z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g);
  if (tokens === null) return undefined;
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
    if (!(lower in ARITY)) return best;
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
