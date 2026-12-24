// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Rendering — /internals/core/rendering
// </gofish-wiki>

/**
 * Lowered items as plain display items. A mark's rows, its labels and a
 * straight path lower to items that hold their numbers in typed arrays
 * (`RowsItem`, `LabelsItem`, `PolylineItem`), which a painter reads as they
 * are. Whatever reads or changes items one by one takes the plain items they
 * stand for: a document, a group and a composite, an animation, a live
 * channel.
 */
import { DisplayList } from "gofish-ir";
import { moveDrawnRowPoints } from "./drawnRowPoints";

/** The plain items `items` stand for, `items` itself when all of them are. */
export function plainItems(
  items: DisplayList.PaintItem[]
): DisplayList.DisplayItem[] {
  if (items.every((i): i is DisplayList.DisplayItem => !isTyped(i)))
    return items;
  return items.flatMap((item) => {
    const plain = DisplayList.toDisplayItems(item);
    // A line's row points are kept beside its item, so they move with it.
    if (item.kind === "polyline") moveDrawnRowPoints(item, plain[0]);
    return plain;
  });
}

const isTyped = (
  item: DisplayList.PaintItem
): item is DisplayList.InstancesItem | DisplayList.PolylineItem =>
  DisplayList.hasInstances(item) || item.kind === "polyline";
