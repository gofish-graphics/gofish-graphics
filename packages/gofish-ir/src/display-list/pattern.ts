// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Rendering — /internals/core/rendering
// </gofish-wiki>

/**
 * The one place both SVG backends (`render.ts` here, and gofish-graphics'
 * `paintSVG.tsx`) read a pattern paint's `<pattern>` def from, as
 * `compositePlan` is for composites: its attributes, what it draws, its
 * key, and the `fill` / `stroke` value that refers to it.
 */
import type { DisplayItem, Paint, PatternPaint } from "./schema.js";
import { memoKey } from "./markup.js";

/** The `<pattern>` attributes of `p`, less its id: page-space units, its tile at
 *  `origin`, turned by `angle` about the origin. A positive angle turns
 *  counterclockwise on screen, and SVG's `rotate` turns clockwise in a
 *  y-down frame, so the transform rotates by `-angle`. */
export function patternAttributes(p: PatternPaint): {
  patternUnits: "userSpaceOnUse";
  x: number;
  y: number;
  width: number;
  height: number;
  patternTransform?: string;
} {
  const [x, y] = p.origin;
  return {
    patternUnits: "userSpaceOnUse",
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

/** A unit's items as JSON, computed once per unit array, which every
 *  mark painted with one tile shares. */
const unitKey = memoKey((unit: DisplayItem[]) => JSON.stringify(unit));

/** A key equal for equal patterns, so a document writes each once. */
export const patternKey = memoKey(
  ({ unit, ...rest }: PatternPaint) => JSON.stringify(rest) + unitKey(unit)
);

/** A paint as an SVG `fill` / `stroke` value: a color as itself, a
 *  pattern as a reference to its def, whose id `ids` holds by
 *  {@link patternKey}. */
export function paintAttribute(
  p: Paint,
  ids: ReadonlyMap<string, string>
): string;
export function paintAttribute(
  p: Paint | undefined,
  ids: ReadonlyMap<string, string>
): string | undefined;
export function paintAttribute(
  p: Paint | undefined,
  ids: ReadonlyMap<string, string>
): string | undefined {
  return p === undefined || typeof p === "string"
    ? p
    : `url(#${ids.get(patternKey(p))})`;
}
