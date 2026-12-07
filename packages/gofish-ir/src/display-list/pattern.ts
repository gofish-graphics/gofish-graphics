// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Rendering — /internals/core/rendering
// </gofish-wiki>

/**
 * The one place both SVG backends (`render.ts` here, and gofish-graphics'
 * `paintSVG.tsx`) read a pattern paint's `<pattern>` def from, as
 * `compositePlan` is for composites: its attributes, what it draws, and
 * which patterns a document uses.
 */
import type { DisplayItem, PatternPaint } from "./schema.js";
import { isPatternPaint } from "./schema.js";

/** The `<pattern>` attributes of `p`: page-space units, its tile at
 *  `origin`, turned by `angle` about the origin. A positive angle turns
 *  counterclockwise on screen, and SVG's `rotate` turns clockwise in a
 *  y-down frame, so the transform rotates by `-angle`. */
export function patternAttributes(p: PatternPaint): {
  x: number;
  y: number;
  width: number;
  height: number;
  patternTransform?: string;
} {
  const [x, y] = p.origin;
  return {
    x,
    y,
    width: p.w,
    height: p.h,
    ...(p.angle ? { patternTransform: `rotate(${-p.angle} ${x} ${y})` } : {}),
  };
}

/** What one tile of `p` draws, in tile pixels: its background over the
 *  whole tile, when it has one, then its unit. */
export const patternContent = (p: PatternPaint): DisplayItem[] =>
  p.background === undefined
    ? p.unit
    : [
        {
          kind: "rect",
          x: 0,
          y: 0,
          w: p.w,
          h: p.h,
          style: { fill: p.background },
        },
        ...p.unit,
      ];

/** A key equal for equal patterns, so a document writes each once. */
export const patternKey = (p: PatternPaint): string => JSON.stringify(p);

/** Every pattern paint in `items`, nested ones (in groups, composites and
 *  pattern units) included, each once by {@link patternKey}. A pattern
 *  used inside another's unit comes before it. */
export function collectPatterns(
  items: readonly DisplayItem[],
  out: Map<string, PatternPaint> = new Map()
): Map<string, PatternPaint> {
  for (const item of items) {
    for (const p of [item.style?.fill, item.style?.stroke])
      if (isPatternPaint(p)) {
        const key = patternKey(p);
        if (!out.has(key)) {
          collectPatterns(p.unit, out);
          out.set(key, p);
        }
      }
    if (item.kind === "group") collectPatterns(item.children, out);
    if (item.kind === "composite") {
      for (const o of item.operands) {
        collectPatterns(o.paint, out);
        if (o.shape) collectPatterns(o.shape, out);
      }
      if (item.fill) collectPatterns(item.fill, out);
    }
  }
  return out;
}
