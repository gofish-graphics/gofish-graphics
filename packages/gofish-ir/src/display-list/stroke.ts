// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Rendering — /internals/core/rendering
// </gofish-wiki>

/**
 * How an inside pen is drawn, for both SVG backends (`render.ts` here, and
 * gofish-graphics' `paintSVG.tsx`). SVG centers every stroke on its path, so
 * a pen inside the edge ({@link Style.strokeAlign}) is a stroke twice as wide,
 * clipped to the item's own outline: a `<clipPath>` def beside the item, at
 * any opacity.
 */
import type { DisplayItem, Style } from "./schema.js";

/** The items a pen can draw inside of. */
export type ClosedItem = Extract<
  DisplayItem,
  { kind: "rect" | "ellipse" | "path" }
>;

const isClosedItem = (item: DisplayItem): item is ClosedItem =>
  item.kind === "rect" || item.kind === "ellipse" || item.kind === "path";

/** `item`, when it is drawn with a pen inside its edge, and so needs a clip.
 *  One with no pen (no stroke, or no width) needs none, unless the part it
 *  lacks is `live`: a live channel may give it one after it is painted. */
export const insidePen = (
  item: DisplayItem,
  live: { stroke?: unknown; strokeWidth?: unknown } = {}
): ClosedItem | undefined => {
  const { strokeAlign, stroke, strokeWidth = 1 } = item.style ?? {};
  const inks =
    live.stroke !== undefined ||
    (stroke !== undefined && stroke !== "none" && stroke !== "transparent");
  const wide = live.strokeWidth !== undefined || strokeWidth > 0;
  return strokeAlign === "inside" && isClosedItem(item) && inks && wide
    ? item
    : undefined;
};

/** Half the shorter side of a rect or an ellipse: a pen inside its edge that
 *  wide fills it, so a wider one draws the same. */
export const halfAcross = (item: ClosedItem): number => {
  switch (item.kind) {
    case "rect":
      return Math.min(item.w, item.h) / 2;
    case "ellipse":
      return Math.min(item.rx, item.ry);
    case "path":
      return Infinity;
  }
};

/** An item's SVG `stroke-width`. For a pen inside its edge (`inside`, the
 *  item, {@link insidePen}) it is doubled, and its outer half is clipped away.
 *  A pen wider than {@link halfAcross} is drawn at that width: past the center
 *  of a curve, every browser draws a stroke with a hole in it.
 *  TODO(#1431): a path has no such limit here, so a smooth closed path (a
 *  blob's outline) with a pen wider than half of it shows its fill. */
export const strokeWidthAttribute = (
  style: Style | undefined,
  inside: ClosedItem | undefined
): number | undefined =>
  inside === undefined
    ? style?.strokeWidth
    : 2 * Math.min(style?.strokeWidth ?? 1, halfAcross(inside));
