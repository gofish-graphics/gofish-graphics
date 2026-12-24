// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Rendering — /internals/core/rendering
// </gofish-wiki>

/**
 * The SVG attribute each field of a primitive is written as: the one table
 * the writer (`render.ts`) and a live chart, which sets a field again when
 * its value changes (gofish-graphics' `paintSVG.ts`), both read.
 */
import type { DisplayItem, Paint, Style } from "./schema.js";
import { paintAttribute } from "./pattern.js";

/** The kinds drawn as one SVG element of their own fields. */
export type PrimitiveKind = Exclude<DisplayItem["kind"], "group" | "composite">;

const BOX = [
  ["x", "x"],
  ["y", "y"],
  ["w", "width"],
  ["h", "height"],
] as const;
const RADII = [
  ["rx", "rx"],
  ["ry", "ry"],
] as const;

/** Each kind's geometry fields and the attributes they are written as. */
export const GEOMETRY_ATTRIBUTES: Record<
  PrimitiveKind,
  ReadonlyMap<string, string>
> = {
  rect: new Map([...BOX, ...RADII]),
  ellipse: new Map([["cx", "cx"], ["cy", "cy"], ...RADII]),
  path: new Map([["d", "d"]]),
  text: new Map([
    ["x", "x"],
    ["y", "y"],
  ]),
  image: new Map(BOX),
};

/** The attribute each style key is written as. */
const STYLE_ATTRIBUTES: ReadonlyMap<string, string> = new Map(
  Object.entries({
    fill: "fill",
    stroke: "stroke",
    strokeWidth: "stroke-width",
    strokeDasharray: "stroke-dasharray",
    opacity: "opacity",
    fillOpacity: "fill-opacity",
    mixBlendMode: "style",
    paintOrder: "paint-order",
    strokeLinejoin: "stroke-linejoin",
    pointerEvents: "pointer-events",
  } satisfies Record<keyof Style, string>)
);

/** A CSS `mix-blend-mode` declaration, as a `style` attribute holds it, or
 *  undefined for no mode. A mode is one CSS word; anything else could
 *  declare a property of its own, so it is left out, as a browser leaves
 *  out a value it cannot read. */
export const blendStyle = (mode: unknown): string | undefined =>
  typeof mode === "string" && /^[a-z-]+$/i.test(mode)
    ? `mix-blend-mode: ${mode};`
    : undefined;

/** The attribute the field `channel` of a `kind` item (a geometry field, or
 *  a style key) is written as, or undefined when `kind` draws no such
 *  field: a group has a style and no geometry, and a composite writes its
 *  own (`compositeToSVG` in render.ts). */
export const channelAttribute = (
  kind: DisplayItem["kind"],
  channel: string
): string | undefined =>
  kind === "composite"
    ? undefined
    : ((kind === "group"
        ? undefined
        : GEOMETRY_ATTRIBUTES[kind].get(channel)) ??
      STYLE_ATTRIBUTES.get(channel));

/** The value of `channel`'s attribute when the field holds `value`; undefined
 *  or null for an attribute that is not there. `patternIds` holds the def
 *  ids a pattern paint refers to. */
export function channelValue(
  channel: string,
  value: unknown,
  patternIds: ReadonlyMap<string, string>
): unknown {
  switch (channel) {
    case "fill":
    case "stroke":
      return paintAttribute(value as Paint | undefined, patternIds);
    case "mixBlendMode":
      return blendStyle(value);
    default:
      return value;
  }
}
