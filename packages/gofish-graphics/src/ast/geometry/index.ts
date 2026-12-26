// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Overview — /internals/layout/passes
// </gofish-wiki>

/**
 * Shape geometry: what a laid-out node can say about its shape beyond its box.
 * `GoFishNode.geometry()` returns a {@link Geometry} in the node's LOCAL layout
 * frame (the frame of `intrinsicDims`, with no translate applied). Every query
 * except `box` is optional. Consumers call the query's helper (for example
 * {@link enclosingCircle}), which falls back to the box when a shape does not
 * answer. Each query lives in its own file and joins the interface below with
 * `extends`.
 *
 * Geometry is available only after layout. A sizing-time form, so that an
 * operator like `pack` can fit itself to the space it is given, is #967. The
 * cross-section's form before layout, in data units, is a continuous space's
 * `profile` (underlyingSpace.ts).
 */
import type { HasBox } from "./box";
import type { HasCrossSection } from "./crossSection";
import type { HasEnclosingCircle } from "./enclosingCircle";
import type { HasOutline } from "./outline";
import type { HasRowPoints } from "./rowPoints";

export interface Geometry
  extends HasBox,
    HasCrossSection,
    HasEnclosingCircle,
    HasOutline,
    HasRowPoints {}

export type { RowPoint, HasRowPoints } from "./rowPoints";

export { boxOfDims, insetBox, ringExtent } from "./box";
export type { Box, HasBox } from "./box";
export { crossSection, boxCrossSection } from "./crossSection";
export type { HasCrossSection } from "./crossSection";
export {
  enclosingCircle,
  circleAroundBox,
  translateCircle,
  ringsEnclosingCircle,
} from "./enclosingCircle";
export type { Circle, HasEnclosingCircle } from "./enclosingCircle";
export {
  boxOutline,
  ellipseOutline,
  roundedBoxOutline,
  outlinePaint,
  flattenPath,
  translateOutline,
  placedOutlines,
  reflectOutlineY,
  openRing,
  outlineSegments,
  ringOutline,
  simplifyRing,
  pathOutline,
  orderToPixel,
} from "./outline";
export type {
  Outline,
  OutlinePaint,
  OutlinePart,
  OutlinePoint,
  Point,
  HasOutline,
  StrokeAlign,
} from "./outline";
export { insetConvex, intersectRings } from "./clip";
